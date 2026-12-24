import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';

// Avoid Windows Node 22 IPv6/IPv4 dual-stack stalls on cold AWS SDK STS/SSO requests
dns.setDefaultResultOrder('ipv4first');

import { detectAwsCredentials, clearCredentialCache } from './core/awsCredentials.js';
import { CloudPulseDatabase, defaultDatabase } from './core/database.js';
import { SseEmitter, sseEmitter as defaultSseEmitter } from './core/sseEmitter.js';
import { CostService, costService as defaultCostService } from './core/costService.js';
import { mockStore as defaultMockStore } from './core/demoData.js';
import { pluginRegistry as defaultPluginRegistry } from './core/pluginRegistry.js';
import { formatResourcesCsv } from './core/exportFormatter.js';
import { buildFinOpsInsights, answerFinOpsQuestion } from './core/aiAdvisor.js';
import { defaultLearningService } from './core/learningCenter.js';
import { ProductClassifier, defaultProductClassifier } from './core/productClassifier.js';
import { enrichResourceWithCost } from './core/pricingEstimator.js';
import { applyLiveAwsProductTag } from './core/awsTagUpdater.js';
import { TelemetryService } from './core/telemetryService.js';
import { discoverActiveRegions } from './core/regionDiscovery.js';
import {
  clearSessionCookieHeader,
  createSessionToken,
  getConfiguredPassword,
  isAuthenticated,
  isSecureRequest,
  passwordsMatch,
  requireSession,
  sessionCookieHeader,
} from './core/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load root .env first if present, then backend/.env
const rootEnv = path.resolve(__dirname, '../.env');
const localEnv = path.resolve(__dirname, '.env');
if (fs.existsSync(rootEnv)) dotenv.config({ path: rootEnv });
if (fs.existsSync(localEnv)) dotenv.config({ path: localEnv, override: true });
if (process.env.AWS_PROFILE === '') delete process.env.AWS_PROFILE;

export const DEFAULT_REGIONS = [
  'us-east-2',
  'us-east-1',
  'us-west-2',
  'eu-west-1',
  'ap-south-1',
  'eu-central-1',
  'ap-southeast-1',
];

function parseCommaList(value) {
  if (!value || typeof value !== 'string') return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function filterResources(resources, { search = '', status = '', product = '' } = {}) {
  const q = search.trim().toLowerCase();
  const s = status.trim().toLowerCase();
  const p = product.trim().toLowerCase();

  return resources.filter((item) => {
    if (p && p !== 'all' && String(item.product || 'Extras').toLowerCase() !== p) {
      return false;
    }

    if (s && s !== 'all') {
      if (s === 'transitional') {
        if (!['pending', 'stopping', 'rebooting', 'starting', 'modifying'].includes(item.status.toLowerCase())) {
          return false;
        }
      } else if (item.status.toLowerCase() !== s) {
        return false;
      }
    }

    if (!q) return true;

    const tagMatch = Object.entries(item.tags || {}).some(
      ([k, v]) => k.toLowerCase().includes(q) || String(v).toLowerCase().includes(q)
    );
    return (
      item.name.toLowerCase().includes(q) ||
      item.id.toLowerCase().includes(q) ||
      item.region.toLowerCase().includes(q) ||
      item.type.toLowerCase().includes(q) ||
      item.service.toLowerCase().includes(q) ||
      String(item.product || '').toLowerCase().includes(q) ||
      tagMatch
    );
  });
}

export async function createApp({
  initialDemoMode = process.env.DEMO_MODE !== 'false',
  defaultRegions = null,
  pluginRegistry = defaultPluginRegistry,
  costService = defaultCostService,
  sseEmitter = defaultSseEmitter,
  mockStore = defaultMockStore,
  credentialDetector = detectAwsCredentials,
  learningService = defaultLearningService,
  productClassifier = defaultProductClassifier,
  database = null,
  telemetryService = null,
} = {}) {
  if (database) {
    await database.init();
  }
  const activeTelemetry = telemetryService || new TelemetryService({ database });

  if (productClassifier && pluginRegistry) {
    pluginRegistry.productClassifier = productClassifier;
  }
  await pluginRegistry.loadPlugins();

  const app = express();
  app.set('trust proxy', 1);
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json());

  app.post('/api/login', (req, res) => {
    const password = getConfiguredPassword();
    if (!password) {
      return res.status(503).json({
        error: 'Login is not configured',
        authenticated: false,
      });
    }
    const provided = req.body?.password;
    if (typeof provided !== 'string' || !passwordsMatch(provided, password)) {
      return res.status(401).json({
        error: 'Invalid password',
        authenticated: false,
      });
    }
    const token = createSessionToken(password);
    res.setHeader('Set-Cookie', sessionCookieHeader(token, { secure: isSecureRequest(req) }));
    return res.json({ authenticated: true });
  });

  app.post('/api/logout', (req, res) => {
    res.setHeader('Set-Cookie', clearSessionCookieHeader({ secure: isSecureRequest(req) }));
    return res.json({ authenticated: false });
  });

  app.get('/api/session', (req, res) => {
    const configured = Boolean(getConfiguredPassword());
    return res.json({
      authenticated: configured && isAuthenticated(req),
      loginConfigured: configured,
    });
  });

  app.use(requireSession);

  const configuredRegions = parseCommaList(process.env.AWS_REGIONS).filter((r) => r !== 'auto');
  const activeDefaultRegions =
    defaultRegions?.length > 0
      ? defaultRegions
      : configuredRegions.length > 0
        ? configuredRegions
        : [process.env.AWS_REGION || 'us-east-2', 'us-east-1'];

  const state = {
    demoMode: initialDemoMode,
    inventoryCache: new Map(),
    inFlightInventory: new Map(),
    discoveredRegions: new Set(activeDefaultRegions),
  };

  async function resolveAccountId() {
    if (state.demoMode) return 'demo';
    const creds = await credentialDetector().catch(() => null);
    return creds?.accountId || 'default';
  }

  async function getCachedInventory({ regions, services = [], forceRefresh = false }) {
    const key = `${state.demoMode ? 'demo' : 'live'}:${regions.slice().sort().join(',')}:${services.slice().sort().join(',')}`;
    const existing = state.inventoryCache.get(key);
    if (!forceRefresh && existing && existing.expiresAt > Date.now()) {
      return existing.value;
    }

    if (!forceRefresh && state.inFlightInventory.has(key)) {
      return state.inFlightInventory.get(key);
    }

    const job = (async () => {
      const startedAt = Date.now();
      const accountId = await resolveAccountId();
      if (database && productClassifier && services.length === 0) {
        await productClassifier.loadOverrides(accountId).catch(() => {});
      }

      const value = await pluginRegistry.listAllResources({
        regions,
        services,
        demoMode: state.demoMode,
        mockStore,
      });
      state.inventoryCache.set(key, { value, expiresAt: Date.now() + 90_000 });

      if (database && services.length === 0) {
        const syncedAt = new Date().toISOString();
        await database
          .saveResources({
            accountId,
            mode: state.demoMode ? 'demo' : 'live',
            regions,
            resources: value.resources || [],
            syncedAt,
          })
          .catch(() => {});
        await database
          .recordSyncRun({
            accountId,
            mode: state.demoMode ? 'demo' : 'live',
            regions,
            resourceCount: (value.resources || []).length,
            errors: value.errors || [],
            durationMs: Date.now() - startedAt,
            syncedAt,
          })
          .catch(() => {});
      }

      return value;
    })().finally(() => {
      state.inFlightInventory.delete(key);
    });

    state.inFlightInventory.set(key, job);
    return job;
  }

  app.get('/api/health', async (_req, res) => {
    const credentials = await credentialDetector();
    const dbStats = database ? await database.getDbStats().catch(() => null) : null;
    res.json({
      status: 'ok',
      app: 'CloudPulse',
      demoMode: state.demoMode,
      credentials,
      plugins: pluginRegistry.getPlugins(),
      defaultRegions: activeDefaultRegions,
      availableRegions: Array.from(
        new Set([...activeDefaultRegions, ...state.discoveredRegions, ...DEFAULT_REGIONS])
      ),
      sseClients: sseEmitter.getClientCount(),
      learningCenterLlm: learningService.getStatus(),
      database: dbStats,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/db/status', async (_req, res) => {
    if (!database) {
      return res.json({ engine: 'In-Memory', counts: {}, latestSync: null });
    }
    const stats = await database.getDbStats();
    res.json(stats);
  });

  /**
   * Instant dashboard bootstrap endpoint: serves persisted DB/memory snapshot immediately when available
   * so the UI paints in <50ms, letting the client trigger a background live sync cleanly.
   */
  app.get('/api/dashboard', async (req, res, next) => {
    try {
      const regions = parseCommaList(req.query.regions);
      const effectiveRegions = regions.length > 0 ? regions : activeDefaultRegions;
      const excludeCredits =
        req.query.excludeCredits !== undefined
          ? req.query.excludeCredits === 'true'
          : process.env.COST_EXCLUDE_CREDITS !== 'false';
      const refresh = req.query.refresh === 'true';

      const credentials = await credentialDetector();
      const accountId = state.demoMode ? 'demo' : credentials?.accountId || 'default';
      const mode = state.demoMode ? 'demo' : 'live';

      let rawResources = null;
      let errors = [];
      let fromDbCache = false;

      if (!refresh && database) {
        const dbRows = await database
          .getResources({ accountId, mode, regions: effectiveRegions })
          .catch(() => []);
        if (dbRows.length > 0) {
          rawResources = dbRows;
          fromDbCache = true;
        }
      }

      const [inventoryData, costs, latestSync, dbStats] = await Promise.all([
        rawResources
          ? Promise.resolve({ resources: rawResources, errors: [] })
          : getCachedInventory({ regions: effectiveRegions, forceRefresh: refresh }),
        costService
          .getCosts({
            demoMode: state.demoMode,
            accountId,
            forceRefresh: refresh,
            excludeCredits,
          })
          .catch((err) => ({ error: err?.message || 'Unable to load AWS Cost Explorer', mtdTotal: 0, forecastedTotal: 0, dailySpend: [], serviceBreakdown: [] })),
        database ? database.getLatestSyncRun({ accountId, mode }).catch(() => null) : Promise.resolve(null),
        database ? database.getDbStats().catch(() => null) : Promise.resolve(null),
      ]);

      const finalResources = inventoryData.resources || [];
      errors = inventoryData.errors || [];

      const productSummary = productClassifier.summarizeByProduct({
        resources: finalResources,
        costData: costs,
        demoMode: state.demoMode,
      });
      const insights = buildFinOpsInsights({ resources: finalResources, costData: costs });

      res.json({
        demoMode: state.demoMode,
        credentials,
        defaultRegions: activeDefaultRegions,
        availableRegions: Array.from(
          new Set([...activeDefaultRegions, ...state.discoveredRegions, ...DEFAULT_REGIONS])
        ),
        learningCenterLlm: learningService.getStatus(),
        resources: finalResources,
        errors,
        productSummary,
        costs,
        insights,
        db: dbStats,
        fromDbCache,
        syncedAt: latestSync?.syncedAt || finalResources[0]?.lastSyncedAt || new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/regions/discover', async (_req, res, next) => {
    try {
      const regions = await discoverActiveRegions({
        demoMode: state.demoMode,
        seedRegions: activeDefaultRegions,
      });
      for (const r of regions) state.discoveredRegions.add(r);
      res.json({
        activeRegions: regions,
        availableRegions: Array.from(
          new Set([...regions, ...activeDefaultRegions, ...DEFAULT_REGIONS])
        ),
        demoMode: state.demoMode,
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/events', (req, res) => {
    sseEmitter.addClient(req, res, {
      demoMode: state.demoMode,
      plugins: pluginRegistry.getPlugins().map((p) => p.id),
    });
  });

  app.get('/api/stream', (req, res) => {
    sseEmitter.addClient(req, res, {
      demoMode: state.demoMode,
      plugins: pluginRegistry.getPlugins().map((p) => p.id),
    });
  });

  app.get('/api/events/recent', async (_req, res) => {
    const events = await sseEmitter.getRecentEvents(30);
    res.json({ events });
  });

  app.get('/api/plugins', (_req, res) => {
    res.json({
      plugins: pluginRegistry.getPlugins(),
      availableRegions: Array.from(
        new Set([...activeDefaultRegions, ...state.discoveredRegions, ...DEFAULT_REGIONS])
      ),
      defaultRegions: activeDefaultRegions,
    });
  });

  app.post('/api/mode', async (req, res, next) => {
    try {
      const requestedDemo = Boolean(req.body?.demoMode);
      clearCredentialCache();
      const credentials = await credentialDetector({ forceCheck: true });

      if (!requestedDemo && !credentials.detected) {
        return res.status(400).json({
          error:
            'No valid AWS credentials detected via standard SDK chain (~/.aws/credentials, environment variables, or IAM role). Configure credentials or keep Demo Mode enabled.',
          credentials,
          demoMode: state.demoMode,
        });
      }

      state.demoMode = requestedDemo;
      state.inventoryCache.clear();
      sseEmitter.emit('mode:changed', {
        demoMode: state.demoMode,
        accountId: credentials.accountId,
        source: state.demoMode ? 'Simulated Environment' : credentials.source,
      });

      res.json({
        demoMode: state.demoMode,
        credentials,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/sync', async (req, res, next) => {
    try {
      state.inventoryCache.clear();
      const requestedRegions = parseCommaList(
        Array.isArray(req.body?.regions) ? req.body.regions.join(',') : req.body?.regions || ''
      );
      const excludeCredits =
        req.body?.excludeCredits !== undefined
          ? Boolean(req.body.excludeCredits)
          : process.env.COST_EXCLUDE_CREDITS !== 'false';

      let effectiveRegions = requestedRegions.length > 0 ? requestedRegions : activeDefaultRegions;
      if (req.body?.discoverRegions) {
        effectiveRegions = await discoverActiveRegions({
          demoMode: state.demoMode,
          seedRegions: effectiveRegions,
        });
        for (const r of effectiveRegions) state.discoveredRegions.add(r);
      }

      const accountId = await resolveAccountId();
      const [inventory, costs, credentials] = await Promise.all([
        getCachedInventory({ regions: effectiveRegions, forceRefresh: true }),
        costService
          .getCosts({
            demoMode: state.demoMode,
            accountId,
            forceRefresh: true,
            excludeCredits,
          })
          .catch(() => null),
        credentialDetector({ forceCheck: false }).catch(() => null),
      ]);

      const rawResources = inventory.resources || [];
      const productSummary = productClassifier.summarizeByProduct({
        resources: rawResources,
        costData: costs,
        demoMode: state.demoMode,
      });
      const insights = buildFinOpsInsights({ resources: rawResources, costData: costs });
      const db = database ? await database.getDbStats().catch(() => null) : null;
      const syncedAt = new Date().toISOString();

      sseEmitter.emit('inventory:synced', {
        count: rawResources.length,
        regions: effectiveRegions,
        demoMode: state.demoMode,
        accountId,
        syncedAt,
      });

      res.json({
        syncedAt,
        regionsScanned: effectiveRegions,
        resources: rawResources,
        errors: inventory.errors || [],
        productSummary,
        costs,
        insights,
        db,
        credentials,
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/resources', async (req, res, next) => {
    try {
      const regions = parseCommaList(req.query.regions);
      const services = parseCommaList(req.query.services);
      const effectiveRegions = regions.length > 0 ? regions : activeDefaultRegions;
      const forceRefresh = req.query.forceRefresh === 'true' || req.query.notify === 'true';

      const { resources: rawResources, errors } = await getCachedInventory({
        regions: effectiveRegions,
        services,
        forceRefresh,
      });

      const filtered = filterResources(rawResources, {
        search: req.query.search || '',
        status: req.query.status || '',
        product: req.query.product || '',
      });

      const syncedAt = new Date().toISOString();
      if (req.query.notify === 'true') {
        sseEmitter.emit('inventory:synced', {
          count: filtered.length,
          regions: effectiveRegions,
          demoMode: state.demoMode,
          syncedAt,
        });
      }

      res.json({
        resources: filtered,
        totalDiscovered: rawResources.length,
        productSummary: productClassifier.summarizeByProduct({
          resources: rawResources,
          demoMode: state.demoMode,
        }),
        meta: {
          count: filtered.length,
          demoMode: state.demoMode,
          regionsScanned: effectiveRegions,
          pluginsLoaded: pluginRegistry.getPlugins().map((p) => p.id),
          errors,
          syncedAt,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/resources/:service/:id/metrics', async (req, res, next) => {
    try {
      const { service, id } = req.params;
      const region = String(req.query.region || activeDefaultRegions[0] || 'us-east-2');
      const forceRefresh = req.query.forceRefresh === 'true';
      const accountId = await resolveAccountId();

      const { resources: rawResources } = await getCachedInventory({
        regions: [region],
      });
      const resource =
        rawResources.find((r) => r.service === service && r.id === id && r.region === region) ||
        rawResources.find((r) => r.service === service && r.id === id) || {
          id,
          name: id,
          service,
          region,
          status: 'active',
          metadata: {},
        };

      const metrics = await activeTelemetry.getResourceMetrics({
        resource,
        accountId,
        demoMode: state.demoMode,
        forceRefresh,
      });

      res.json(metrics);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/resources/:service/:id/action', async (req, res, next) => {
    try {
      const { service, id } = req.params;
      const { action, region } = req.body || {};

      if (!action) {
        return res.status(400).json({ error: 'Action is required in request body.' });
      }

      const result = await pluginRegistry.performAction({
        serviceId: service,
        resourceId: id,
        action,
        region,
        demoMode: state.demoMode,
        mockStore,
        sseEmitter,
      });
      state.inventoryCache.clear();

      res.status(202).json({
        accepted: true,
        action,
        resource: result,
        demoMode: state.demoMode,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/resources/:service/:id/product', async (req, res, next) => {
    try {
      const { service, id } = req.params;
      const { product, region } = req.body || {};
      const accountId = await resolveAccountId();

      const canonical = productClassifier.normalizeProductName(product, {
        allowDynamic: !state.demoMode,
      });
      if (!canonical) {
        return res.status(400).json({
          error: 'Valid product is required (LeadX, Kollect, Voiz, or Extras).',
        });
      }

      let target = null;
      if (state.demoMode) {
        const updatedMock = mockStore.updateResourceProductTag(service, id, canonical);
        if (!updatedMock) {
          return res.status(404).json({ error: `Resource ${service}/${id} not found.` });
        }
        target = updatedMock;
      } else {
        const { resources: rawResources } = await getCachedInventory({
          regions: region ? [region] : activeDefaultRegions,
        });
        target = rawResources.find((r) => r.service === service && r.id === id) || null;
        if (!target) {
          target = {
            id,
            name: id,
            service,
            serviceName: service.toUpperCase(),
            region: region || activeDefaultRegions[0],
            tags: {},
          };
        }
      }

      let syncedToAws = false;
      let awsTagWarning = null;
      if (!state.demoMode) {
        const liveResult = await applyLiveAwsProductTag({ resource: target, product: canonical });
        syncedToAws = liveResult.syncedToAws;
        awsTagWarning = liveResult.warning;
      } else {
        syncedToAws = true;
      }

      await productClassifier.setOverride(target, canonical, {
        accountId,
        allowDynamic: !state.demoMode,
      });
      const updatedTags = { ...(target.tags || {}), Product: canonical };
      const reclassified = productClassifier.classifyResource(
        enrichResourceWithCost({ ...target, tags: updatedTags }),
        { dynamicMode: !state.demoMode }
      );

      state.inventoryCache.clear();
      sseEmitter.emit('resource:updated', {
        service,
        resourceId: id,
        region: reclassified.region,
        action: 'reassign-product',
        product: canonical,
        status: reclassified.status,
        resource: reclassified,
        accountId,
      });

      res.json({
        updated: true,
        product: canonical,
        syncedToAws,
        awsTagWarning,
        resource: reclassified,
        demoMode: state.demoMode,
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/products', async (req, res, next) => {
    try {
      const regions = parseCommaList(req.query.regions);
      const effectiveRegions = regions.length > 0 ? regions : activeDefaultRegions;
      const forceRefresh = req.query.forceRefresh === 'true';
      const excludeCredits =
        req.query.excludeCredits !== undefined
          ? req.query.excludeCredits === 'true'
          : process.env.COST_EXCLUDE_CREDITS !== 'false';
      const accountId = await resolveAccountId();

      const [{ resources }, costData] = await Promise.all([
        getCachedInventory({ regions: effectiveRegions, forceRefresh }),
        costService
          .getCosts({
            demoMode: state.demoMode,
            accountId,
            forceRefresh,
            excludeCredits,
          })
          .catch(() => null),
      ]);

      res.json({
        ...productClassifier.summarizeByProduct({
          resources,
          costData,
          demoMode: state.demoMode,
        }),
        rules: productClassifier.getRules(),
        demoMode: state.demoMode,
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/costs', async (req, res, next) => {
    try {
      const forceRefresh = req.query.forceRefresh === 'true';
      const excludeCredits =
        req.query.excludeCredits !== undefined
          ? req.query.excludeCredits === 'true'
          : process.env.COST_EXCLUDE_CREDITS !== 'false';
      const accountId = await resolveAccountId();
      const costs = await costService.getCosts({
        demoMode: state.demoMode,
        accountId,
        forceRefresh,
        excludeCredits,
      });
      res.json({
        ...costs,
        demoMode: state.demoMode,
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/insights', async (req, res, next) => {
    try {
      const regions = parseCommaList(req.query.regions);
      const effectiveRegions = regions.length > 0 ? regions : activeDefaultRegions;
      const forceRefresh = req.query.forceRefresh === 'true';
      const excludeCredits =
        req.query.excludeCredits !== undefined
          ? req.query.excludeCredits === 'true'
          : process.env.COST_EXCLUDE_CREDITS !== 'false';
      const accountId = await resolveAccountId();

      const [{ resources }, costData] = await Promise.all([
        getCachedInventory({ regions: effectiveRegions, forceRefresh }),
        costService
          .getCosts({
            demoMode: state.demoMode,
            accountId,
            forceRefresh,
            excludeCredits,
          })
          .catch(() => null),
      ]);

      res.json({
        ...buildFinOpsInsights({ resources, costData }),
        demoMode: state.demoMode,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/ai/ask', async (req, res, next) => {
    try {
      const prompt = req.body?.prompt;
      if (!prompt || typeof prompt !== 'string') {
        return res.status(400).json({ error: 'Prompt string is required.' });
      }
      const regions = parseCommaList(req.body?.regions?.join?.(',') || '');
      const effectiveRegions = regions.length > 0 ? regions : activeDefaultRegions;
      const excludeCredits =
        req.body?.excludeCredits !== undefined
          ? Boolean(req.body.excludeCredits)
          : process.env.COST_EXCLUDE_CREDITS !== 'false';
      const accountId = await resolveAccountId();

      const [{ resources }, costData] = await Promise.all([
        getCachedInventory({ regions: effectiveRegions }),
        costService
          .getCosts({
            demoMode: state.demoMode,
            accountId,
            excludeCredits,
          })
          .catch(() => null),
      ]);

      const reply = await answerFinOpsQuestion({ prompt, resources, costData });
      res.json(reply);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/learning/status', (_req, res) => {
    res.json(learningService.getStatus());
  });

  app.post('/api/learning/reload-env', (_req, res) => {
    if (learningService === defaultLearningService && fs.existsSync(rootEnv)) {
      const parsed = dotenv.parse(fs.readFileSync(rootEnv, 'utf8'));
      const llmKeys = [
        'OPENAI_API_KEY',
        'OPENAI_MODEL',
        'OPENAI_BASE_URL',
        'ANTHROPIC_API_KEY',
        'ANTHROPIC_MODEL',
        'GEMINI_API_KEY',
        'GOOGLE_API_KEY',
        'GEMINI_MODEL',
        'LLM_API_KEY',
        'LLM_BASE_URL',
        'LLM_MODEL',
        'LLM_PROVIDER',
        'LLM_ENABLED',
        'LEARNING_CENTER_LLM_ENABLED',
        'NVIDIA_API_KEY',
        'NVIDIA_MODEL',
        'NVIDIA_BASE_URL',
      ];
      for (const key of llmKeys) {
        if (parsed[key] !== undefined && parsed[key] !== '') {
          process.env[key] = parsed[key];
        } else {
          delete process.env[key];
        }
      }
    }
    res.json(learningService.getStatus());
  });

  app.get('/api/learning/topics', (req, res) => {
    const result = learningService.listTopics({
      q: req.query.q || '',
      category: req.query.category || 'all',
    });
    res.json({
      ...result,
      llmStatus: learningService.getStatus(),
    });
  });

  app.post('/api/learning/ask', async (req, res, next) => {
    try {
      const prompt = req.body?.prompt;
      const history = req.body?.history || [];
      const reply = await learningService.ask({ prompt, history });
      res.json(reply);
    } catch (err) {
      if (err.requiresApiKey) {
        return res.status(err.statusCode || 503).json({
          error: err.message,
          code: err.code || 'LLM_API_KEY_REQUIRED',
          requiresApiKey: true,
          llmStatus: err.status || learningService.getStatus(),
        });
      }
      next(err);
    }
  });

  app.get('/api/export', async (req, res, next) => {
    try {
      const format = (req.query.format || 'json').toString().toLowerCase();
      const regions = parseCommaList(req.query.regions);
      const services = parseCommaList(req.query.services);
      const effectiveRegions = regions.length > 0 ? regions : activeDefaultRegions;
      const accountId = await resolveAccountId();

      const [{ resources: rawResources }, costs] = await Promise.all([
        pluginRegistry.listAllResources({
          regions: effectiveRegions,
          services,
          demoMode: state.demoMode,
          mockStore,
        }),
        costService.getCosts({ demoMode: state.demoMode, accountId }).catch(() => null),
      ]);

      const filtered = filterResources(rawResources, {
        search: req.query.search || '',
        status: req.query.status || '',
        product: req.query.product || '',
      });
      const productSummary = productClassifier.summarizeByProduct({
        resources: rawResources,
        costData: costs,
        demoMode: state.demoMode,
      });

      const dateSlug = new Date().toISOString().slice(0, 10);
      if (format === 'csv') {
        const csv = formatResourcesCsv(filtered, costs, productSummary);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="cloudpulse-product-report-${dateSlug}.csv"`
        );
        return res.send(csv);
      }

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="cloudpulse-product-report-${dateSlug}.json"`
      );
      return res.send(
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            accountId,
            demoMode: state.demoMode,
            regions: effectiveRegions,
            count: filtered.length,
            productSummary,
            resources: filtered,
            costSummary: costs,
          },
          null,
          2
        )
      );
    } catch (err) {
      next(err);
    }
  });

  const frontendDistDir = path.resolve(__dirname, '../frontend/dist');
  const frontendIndexHtml = path.join(frontendDistDir, 'index.html');
  if (fs.existsSync(frontendIndexHtml)) {
    app.use(express.static(frontendDistDir));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(frontendIndexHtml);
    });
  }

  app.use((err, _req, res, _next) => {
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
      error: err.message || 'Internal server error',
      code: err.name || 'Error',
    });
  });

  return app;
}

const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  await defaultDatabase.init();
  const dbCostService = new CostService({ database: defaultDatabase });
  const dbSseEmitter = new SseEmitter({ database: defaultDatabase });
  const dbProductClassifier = new ProductClassifier({ database: defaultDatabase });
  const dbTelemetryService = new TelemetryService({ database: defaultDatabase });

  const port = Number(process.env.PORT || 4000);
  const app = await createApp({
    database: defaultDatabase,
    costService: dbCostService,
    sseEmitter: dbSseEmitter,
    productClassifier: dbProductClassifier,
    telemetryService: dbTelemetryService,
  });
  app.listen(port, () => {
    const dbKind = defaultDatabase.dialect === 'postgres' ? 'PostgreSQL' : 'SQLite';
    console.log(
      `[aws-manager-backend] Listening on http://localhost:${port} (DEMO_MODE=${process.env.DEMO_MODE !== 'false'}, DB=${dbKind})`
    );
    detectAwsCredentials().catch(() => {});
  });
}
