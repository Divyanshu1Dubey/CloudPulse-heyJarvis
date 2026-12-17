import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_RULES_PATH = path.resolve(__dirname, '../config/product-rules.json');
const DEFAULT_OVERRIDES_PATH = path.resolve(__dirname, '../data/product-overrides.json');

export const VALID_PRODUCTS = ['LeadX', 'Voiz', 'Kollect', 'Extras'];

const DYNAMIC_PALETTE = [
  { color: 'amber', accentHex: '#FF9900' },
  { color: 'cyan', accentHex: '#06B6D4' },
  { color: 'indigo', accentHex: '#6366F1' },
  { color: 'violet', accentHex: '#8B5CF6' },
  { color: 'emerald', accentHex: '#10B981' },
  { color: 'rose', accentHex: '#F43F5E' },
];

function loadRulesSync(rulesPath = DEFAULT_RULES_PATH) {
  const raw = fs.readFileSync(rulesPath, 'utf8');
  return JSON.parse(raw);
}

function resourceKey(resource) {
  return `${resource.service}:${resource.region || 'global'}:${resource.id}`;
}

/**
 * Maps AWS Cost Explorer `SERVICE` display names to CloudPulse plugin/service IDs.
 */
export function mapCostExplorerServiceToId(awsServiceName = '') {
  const lower = String(awsServiceName).toLowerCase();
  if (lower.includes('elastic compute cloud') || lower === 'ec2 - other' || lower === 'ec2') return 'ec2';
  if (lower.includes('virtual private cloud') || lower === 'vpc') return 'nat';
  if (lower.includes('simple storage service') || lower === 's3') return 's3';
  if (lower.includes('relational database') || lower === 'rds') return 'rds';
  if (lower.includes('elastic container service') || lower === 'ecs') return 'ecs';
  if (lower.includes('elastic container registry') || lower === 'ecr') return 'ecr';
  if (lower.includes('elastic load balancing') || lower === 'elb') return 'elb';
  if (lower.includes('elasticache')) return 'elasticache';
  if (lower.includes('lambda')) return 'lambda';
  if (lower.includes('dynamodb')) return 'dynamodb';
  if (lower.includes('sagemaker')) return 'sagemaker';
  if (lower.includes('secrets manager')) return 'secretsmanager';
  if (lower.includes('key management service') || lower === 'kms') return 'kms';
  if (lower.includes('waf')) return 'wafv2';
  if (lower.includes('cloudtrail')) return 'cloudtrail';
  if (lower.includes('bedrock')) return 'bedrock';
  if (lower.includes('codepipeline')) return 'codepipeline';
  return null;
}

/**
 * Infers a real-world AWS workload/cost center name from tags & resource identity
 * when running against a non-Predixion AWS account (e.g., heyjarvis, open-dental, SageMaker).
 */
function inferDynamicWorkload(resource) {
  const tags = resource.tags || {};
  const tagMap = {};
  for (const [k, v] of Object.entries(tags)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      tagMap[k.toLowerCase()] = String(v).trim();
    }
  }

  const app = tagMap.product || tagMap.project || tagMap.application || tagMap.app || tagMap.workload || tagMap.costcenter;
  const env = tagMap.environment || tagMap.env || tagMap.stage;

  if (app) {
    const label = env && !app.toLowerCase().includes(env.toLowerCase()) ? `${app}-${env}` : app;
    return { workload: label, source: `tag:${tagMap.product ? 'Product' : tagMap.project ? 'Project' : tagMap.application ? 'Application' : 'Workload'}` };
  }

  const text = [
    resource.name,
    resource.id,
    resource.metadata?.clusterName,
    resource.metadata?.alias,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (resource.service === 'sagemaker' || text.includes('sagemaker') || text.includes('quicksetupdomain') || text.includes('ministral')) {
    return { workload: 'SageMaker ML', source: 'service:sagemaker' };
  }
  if (text.includes('cloudtrail') || text.includes('tfstate') || resource.service === 'cloudtrail') {
    return { workload: 'Account & Audit Infra', source: 'service:governance' };
  }
  if (text.includes('heyjarvis')) {
    return { workload: text.includes('prod') ? 'heyjarvis-prod' : 'heyjarvis-staging', source: 'name-prefix:heyjarvis' };
  }
  if (text.includes('open-dental') || text.includes('opendental')) {
    return { workload: 'open-dental-sandbox', source: 'name-prefix:open-dental' };
  }
  if (env) {
    return { workload: `env-${env}`, source: 'tag:Environment' };
  }
  if (['kms', 'secretsmanager', 'eip'].includes(resource.service) && !text.includes('heyjarvis')) {
    return { workload: 'Account & Audit Infra', source: 'service:shared' };
  }
  return { workload: 'Unassigned / Shared', source: 'fallback' };
}

export class ProductClassifier {
  constructor({
    rulesPath = DEFAULT_RULES_PATH,
    overridesPath = DEFAULT_OVERRIDES_PATH,
    database = null,
  } = {}) {
    this.rulesPath = rulesPath;
    this.overridesPath = overridesPath;
    this.database = database;
    this.rules = loadRulesSync(rulesPath);
    this.overrides = {};
    this.#loadOverridesSync();
  }

  async loadOverrides(accountId = 'default') {
    if (!this.database) return this.overrides;
    try {
      const dbMap = await this.database.getWorkloadOverrides(accountId);
      this.overrides = { ...this.overrides, ...dbMap };
    } catch {
      // Ignore DB read error
    }
    return this.overrides;
  }

  #loadOverridesSync() {
    try {
      if (fs.existsSync(this.overridesPath)) {
        const raw = fs.readFileSync(this.overridesPath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          this.overrides = parsed;
        }
      }
    } catch {
      this.overrides = {};
    }
  }

  async #persistOverrides(accountId = 'default', key = null, workload = null) {
    if (this.database && key && workload) {
      await this.database
        .setWorkloadOverride({ accountId, resourceKey: key, workload })
        .catch(() => {});
      return;
    }
    try {
      await fsPromises.mkdir(path.dirname(this.overridesPath), { recursive: true });
      await fsPromises.writeFile(
        this.overridesPath,
        JSON.stringify(this.overrides, null, 2),
        'utf8'
      );
    } catch {
      // Non-fatal in read-only filesystems
    }
  }

  getRules() {
    return this.rules;
  }

  normalizeProductName(value, { allowDynamic = false } = {}) {
    if (!value || typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    const lower = trimmed.toLowerCase();
    for (const prod of this.rules.products || []) {
      if (prod.id.toLowerCase() === lower || prod.name.toLowerCase() === lower) {
        return prod.id;
      }
      if ((prod.tagValues || []).some((tv) => tv.toLowerCase() === lower)) {
        return prod.id;
      }
    }
    return allowDynamic ? trimmed : null;
  }

  async setOverride(resource, product, { accountId = 'default', allowDynamic = false } = {}) {
    const canonical = this.normalizeProductName(product, { allowDynamic });
    if (!canonical) {
      const err = new Error(
        `Invalid product "${product}". Must be one of: ${VALID_PRODUCTS.join(', ')}.`
      );
      err.statusCode = 400;
      throw err;
    }

    const key = resourceKey(resource);
    const updatedAt = new Date().toISOString();
    this.overrides[key] = {
      product: canonical,
      workload: canonical,
      updatedAt,
    };
    await this.#persistOverrides(accountId, key, canonical);
    return canonical;
  }

  classifyResource(resource, { dynamicMode = false } = {}) {
    const tags = resource.tags || {};
    const key = resourceKey(resource);
    const defaultProduct = this.rules.defaultProduct || 'Extras';
    const coreProducts = (this.rules.products || []).filter((p) => p.id !== defaultProduct);
    const fallbackProducts = (this.rules.products || []).filter((p) => p.id === defaultProduct);

    // Priority 0: Explicit manual override recorded via dashboard "Reassign"
    const override = this.overrides[key];
    if (override?.product && (dynamicMode || VALID_PRODUCTS.includes(override.product))) {
      return {
        ...resource,
        product: override.product,
        productColor:
          (this.rules.products || []).find((p) => p.id === override.product)?.color || 'amber',
        classificationSource: 'manual-override',
      };
    }

    const tagEntries = Object.entries(tags).map(([k, v]) => [
      String(k),
      String(v || '').trim().toLowerCase(),
    ]);
    const findTagMatch = (productsList) => {
      for (const tagKey of this.rules.tagKeysPriority || ['Product', 'Project', 'App', 'CostCenter']) {
        const matchedEntry = tagEntries.find(([k]) => k.toLowerCase() === tagKey.toLowerCase());
        if (!matchedEntry || !matchedEntry[1]) continue;

        const rawVal = matchedEntry[1];
        for (const prod of productsList) {
          const directMatch =
            prod.id.toLowerCase() === rawVal ||
            prod.name.toLowerCase() === rawVal ||
            (prod.tagValues || []).some((tv) => rawVal === tv.toLowerCase() || rawVal.includes(tv.toLowerCase()));
          if (directMatch) {
            return { prod, tagKey: matchedEntry[0] };
          }
        }
      }
      return null;
    };

    // Priority 1: Core Predixion AI Product AWS Tags
    const coreTagHit = findTagMatch(coreProducts);
    if (coreTagHit) {
      return {
        ...resource,
        product: coreTagHit.prod.id,
        productColor: coreTagHit.prod.color,
        classificationSource: `tag:${coreTagHit.tagKey}`,
      };
    }

    // Priority 2: Core Predixion AI Naming / ARN Conventions
    const candidateStrings = [
      resource.name,
      resource.id,
      resource.metadata?.arn,
      resource.metadata?.endpoint,
      resource.metadata?.clusterName,
    ]
      .filter(Boolean)
      .map((s) => String(s).toLowerCase());

    for (const prod of coreProducts) {
      const prefixHit = (prod.namePrefixes || []).find((prefix) =>
        candidateStrings.some((str) => str.startsWith(prefix.toLowerCase()) || str.includes(`/${prefix.toLowerCase()}`))
      );
      if (prefixHit) {
        return {
          ...resource,
          product: prod.id,
          productColor: prod.color,
          classificationSource: `name-prefix:${prefixHit}`,
        };
      }

      const keywordHit = (prod.keywords || []).find((kw) =>
        candidateStrings.some((str) => str.includes(kw.toLowerCase()))
      );
      if (keywordHit) {
        return {
          ...resource,
          product: prod.id,
          productColor: prod.color,
          classificationSource: `name-keyword:${keywordHit}`,
        };
      }
    }

    // Dynamic AWS Workload grouping for non-Predixion Live AWS accounts
    if (dynamicMode) {
      const dyn = inferDynamicWorkload(resource);
      return {
        ...resource,
        product: dyn.workload,
        productColor: 'amber',
        classificationSource: dyn.source,
      };
    }

    // Priority 3: Explicit Extras tags or shared infra naming conventions, then fallback
    const extrasTagHit = findTagMatch(fallbackProducts);
    if (extrasTagHit) {
      return {
        ...resource,
        product: extrasTagHit.prod.id,
        productColor: extrasTagHit.prod.color,
        classificationSource: `tag:${extrasTagHit.tagKey}`,
      };
    }

    for (const prod of fallbackProducts) {
      const prefixHit = (prod.namePrefixes || []).find((prefix) =>
        candidateStrings.some((str) => str.startsWith(prefix.toLowerCase()) || str.includes(`/${prefix.toLowerCase()}`))
      );
      if (prefixHit) {
        return {
          ...resource,
          product: prod.id,
          productColor: prod.color,
          classificationSource: `name-prefix:${prefixHit}`,
        };
      }
    }

    const fallbackMeta = fallbackProducts[0];
    return {
      ...resource,
      product: defaultProduct,
      productColor: fallbackMeta?.color || 'amber',
      classificationSource: 'fallback',
    };
  }

  /**
   * Reconciles discovered resources and real AWS Cost Explorer service spend into
   * either Predixion AI Product buckets (Demo / Predixion tags) or real AWS Workloads.
   */
  summarizeByProduct({ resources = [], costData = null, demoMode = true } = {}) {
    const hasPredixionResources = resources.some((r) =>
      ['LeadX', 'Voiz', 'Kollect'].includes(r.product)
    );
    const isDynamicAccount = !demoMode && !hasPredixionResources && resources.length > 0;

    if (isDynamicAccount) {
      return this.#summarizeDynamicWorkloads({ resources, costData });
    }

    return this.#summarizeFixedProducts({ resources, costData });
  }

  #summarizeDynamicWorkloads({ resources, costData }) {
    const classified = resources.map((r) =>
      VALID_PRODUCTS.includes(r.product) && r.product !== 'Extras'
        ? r
        : this.classifyResource(r, { dynamicMode: true })
    );

    const grouped = new Map();
    let paletteIdx = 0;

    for (const res of classified) {
      const wid = res.product || 'Unassigned / Shared';
      if (!grouped.has(wid)) {
        const pal = DYNAMIC_PALETTE[paletteIdx % DYNAMIC_PALETTE.length];
        paletteIdx += 1;
        grouped.set(wid, {
          id: wid,
          name: wid,
          subtitle: res.classificationSource?.startsWith('tag:')
            ? 'Grouped by AWS tag'
            : res.classificationSource?.startsWith('service:')
              ? 'Grouped by AWS service'
              : 'Grouped by workload naming',
          color: pal.color,
          accentHex: pal.accentHex,
          totalResources: 0,
          runningCount: 0,
          stoppedCount: 0,
          serviceCounts: {},
          estimatedMonthlyRunRate: 0,
          estimatedHourlyRate: 0,
          mtdSpend: 0,
          projectedMonthlyUsd: 0,
          sharePercent: 0,
          servicesBreakdown: {},
        });
      }

      const bucket = grouped.get(wid);
      bucket.totalResources += 1;
      const st = String(res.status || '').toLowerCase();
      if (['running', 'available', 'active'].includes(st)) {
        bucket.runningCount += 1;
      } else {
        bucket.stoppedCount += 1;
      }

      const svcLabel = res.serviceName || String(res.service || 'AWS').toUpperCase();
      bucket.serviceCounts[svcLabel] = (bucket.serviceCounts[svcLabel] || 0) + 1;

      const mo = Number(res.estimatedMonthlyUsd || 0);
      const hr = Number(res.estimatedHourlyUsd || 0);
      bucket.estimatedMonthlyRunRate = Number((bucket.estimatedMonthlyRunRate + mo).toFixed(2));
      bucket.estimatedHourlyRate = Number((bucket.estimatedHourlyRate + hr).toFixed(4));

      if (!bucket.servicesBreakdown[svcLabel]) {
        bucket.servicesBreakdown[svcLabel] = {
          service: svcLabel,
          serviceId: res.service,
          instanceCount: 0,
          estimatedMonthlyUsd: 0,
          mtdCost: 0,
        };
      }
      bucket.servicesBreakdown[svcLabel].instanceCount += 1;
      bucket.servicesBreakdown[svcLabel].estimatedMonthlyUsd = Number(
        (bucket.servicesBreakdown[svcLabel].estimatedMonthlyUsd + mo).toFixed(2)
      );
    }

    const totalRunRateAll = classified.reduce(
      (sum, r) => sum + Number(r.estimatedMonthlyUsd || 0),
      0
    );
    const totalMtd = Number(costData?.mtdTotal || 0);
    const totalForecast = Number(costData?.forecastedTotal || 0);
    const ceServices = costData?.serviceBreakdown || [];

    // Reconcile actual Cost Explorer service lines onto matching workloads (no invented Lambda spend!)
    if (ceServices.length > 0 && grouped.size > 0) {
      for (const ceItem of ceServices) {
        const ceCost = Number(ceItem.cost || 0);
        const mappedSvcId = mapCostExplorerServiceToId(ceItem.service);
        const matchingBuckets = Array.from(grouped.values()).filter((b) =>
          Object.values(b.servicesBreakdown).some((s) => s.serviceId === mappedSvcId)
        );

        let targetBuckets = matchingBuckets;
        if (targetBuckets.length === 0) {
          const fallbackBucket =
            grouped.get('Account & Audit Infra') ||
            Array.from(grouped.values()).sort((a, b) => b.totalResources - a.totalResources)[0];
          targetBuckets = fallbackBucket ? [fallbackBucket] : [];
        }

        const weightSum = targetBuckets.reduce(
          (sum, b) =>
            sum +
            Object.values(b.servicesBreakdown)
              .filter((s) => s.serviceId === mappedSvcId)
              .reduce((sSum, s) => sSum + Math.max(0.01, s.estimatedMonthlyUsd), 0),
          0
        );

        for (const b of targetBuckets) {
          const matchingSvcCost = Object.values(b.servicesBreakdown)
            .filter((s) => s.serviceId === mappedSvcId)
            .reduce((sSum, s) => sSum + Math.max(0.01, s.estimatedMonthlyUsd), 0);
          const w =
            weightSum > 0
              ? matchingSvcCost / weightSum
              : 1 / targetBuckets.length;
          const share = ceCost * w;
          b.mtdSpend = Number((b.mtdSpend + share).toFixed(2));

          // Record exact Cost Explorer service line in that workload's services list
          if (!b.servicesBreakdown[ceItem.service]) {
            const matchedCount = Object.values(b.servicesBreakdown)
              .filter((s) => s.serviceId === mappedSvcId)
              .reduce((cnt, s) => cnt + s.instanceCount, 0);
            b.servicesBreakdown[ceItem.service] = {
              service: ceItem.service,
              serviceId: mappedSvcId,
              instanceCount: matchedCount || null,
              estimatedMonthlyUsd: 0,
              mtdCost: 0,
              fromCostExplorer: true,
            };
          }
          b.servicesBreakdown[ceItem.service].mtdCost = Number(
            (b.servicesBreakdown[ceItem.service].mtdCost + share).toFixed(2)
          );
          b.servicesBreakdown[ceItem.service].fromCostExplorer = true;
        }
      }
    } else {
      for (const bucket of grouped.values()) {
        const w = totalRunRateAll > 0 ? bucket.estimatedMonthlyRunRate / totalRunRateAll : 1 / grouped.size;
        bucket.mtdSpend = Number((totalMtd * w).toFixed(2));
      }
    }

    const totalProductMtd = Array.from(grouped.values()).reduce(
      (s, b) => s + Math.max(0, b.mtdSpend),
      0
    );

    const products = Array.from(grouped.values())
      .map((bucket) => {
        const mtdRatio = totalProductMtd > 0 && bucket.mtdSpend > 0 ? bucket.mtdSpend / totalProductMtd : 0;
        const projectedMonthlyUsd =
          totalForecast > 0 && totalProductMtd > 0
            ? Number((totalForecast * mtdRatio).toFixed(2))
            : bucket.estimatedMonthlyRunRate;

        const services = Object.values(bucket.servicesBreakdown)
          .filter((svc) => svc.fromCostExplorer || svc.estimatedMonthlyUsd > 0 || (svc.instanceCount || 0) > 0)
          .map((svc) => ({
            ...svc,
            sharePercent:
              bucket.mtdSpend > 0 && svc.mtdCost > 0
                ? Number(((svc.mtdCost / bucket.mtdSpend) * 100).toFixed(1))
                : 0,
          }))
          .sort((a, b) => b.mtdCost - a.mtdCost || b.estimatedMonthlyUsd - a.estimatedMonthlyUsd);

        return {
          ...bucket,
          projectedMonthlyUsd,
          sharePercent: Number((mtdRatio * 100).toFixed(1)),
          services,
        };
      })
      .sort((a, b) => b.mtdSpend - a.mtdSpend || b.estimatedMonthlyRunRate - a.estimatedMonthlyRunRate);

    const dailyProductSpend = (costData?.dailySpend || []).map((day) => {
      const row = {
        date: day.date,
        label: day.label,
        total: day.total,
      };
      for (const p of products) {
        const w = totalProductMtd > 0 ? p.mtdSpend / totalProductMtd : 1 / Math.max(1, products.length);
        row[p.id] = Number((Number(day.total || 0) * w).toFixed(2));
      }
      return row;
    });

    return {
      groupingMode: 'workload',
      products,
      dailyProductSpend,
      totalMtd: Number(totalMtd.toFixed(2)),
      totalProjectedRunRate: Number(
        products.reduce((s, p) => s + p.projectedMonthlyUsd, 0).toFixed(2)
      ),
    };
  }

  #summarizeFixedProducts({ resources, costData }) {
    const productDefs = this.rules.products || [];
    const grouped = new Map();

    for (const def of productDefs) {
      grouped.set(def.id, {
        id: def.id,
        name: def.name,
        subtitle: def.subtitle,
        color: def.color,
        accentHex: def.accentHex,
        totalResources: 0,
        runningCount: 0,
        stoppedCount: 0,
        serviceCounts: {},
        estimatedMonthlyRunRate: 0,
        estimatedHourlyRate: 0,
        mtdSpend: 0,
        projectedMonthlyUsd: 0,
        sharePercent: 0,
        servicesBreakdown: {},
      });
    }

    const totalRunRateAll = resources.reduce(
      (sum, r) => sum + Number(r.estimatedMonthlyUsd || 0),
      0
    );

    for (const res of resources) {
      const pid = VALID_PRODUCTS.includes(res.product) ? res.product : 'Extras';
      const bucket = grouped.get(pid);
      if (!bucket) continue;

      bucket.totalResources += 1;
      const st = String(res.status || '').toLowerCase();
      if (['running', 'available', 'active'].includes(st)) {
        bucket.runningCount += 1;
      } else {
        bucket.stoppedCount += 1;
      }

      const svcLabel = res.serviceName || String(res.service || 'AWS').toUpperCase();
      bucket.serviceCounts[svcLabel] = (bucket.serviceCounts[svcLabel] || 0) + 1;

      const mo = Number(res.estimatedMonthlyUsd || 0);
      const hr = Number(res.estimatedHourlyUsd || 0);
      bucket.estimatedMonthlyRunRate = Number((bucket.estimatedMonthlyRunRate + mo).toFixed(2));
      bucket.estimatedHourlyRate = Number((bucket.estimatedHourlyRate + hr).toFixed(4));

      if (!bucket.servicesBreakdown[svcLabel]) {
        bucket.servicesBreakdown[svcLabel] = {
          service: svcLabel,
          serviceId: res.service,
          instanceCount: 0,
          estimatedMonthlyUsd: 0,
          mtdCost: 0,
        };
      }
      bucket.servicesBreakdown[svcLabel].instanceCount += 1;
      bucket.servicesBreakdown[svcLabel].estimatedMonthlyUsd = Number(
        (bucket.servicesBreakdown[svcLabel].estimatedMonthlyUsd + mo).toFixed(2)
      );
    }

    const hasExplicitProductCosts =
      Array.isArray(costData?.productBreakdown) && costData.productBreakdown.length > 0;
    const totalMtd = Number(costData?.mtdTotal || 0);
    const totalForecast = Number(costData?.forecastedTotal || 0);

    if (hasExplicitProductCosts) {
      for (const entry of costData.productBreakdown) {
        const bucket = grouped.get(entry.product);
        if (!bucket) continue;
        bucket.mtdSpend = Number((entry.cost || 0).toFixed(2));
        bucket.projectedMonthlyUsd = Number((entry.projectedMonthlyUsd || bucket.estimatedMonthlyRunRate).toFixed(2));
      }
    } else {
      for (const bucket of grouped.values()) {
        const weight =
          totalRunRateAll > 0
            ? bucket.estimatedMonthlyRunRate / totalRunRateAll
            : bucket.id === 'Extras'
              ? 1
              : 0;
        bucket.mtdSpend = Number((totalMtd * weight).toFixed(2));
        bucket.projectedMonthlyUsd = Number(
          (totalForecast > 0 ? totalForecast * weight : bucket.estimatedMonthlyRunRate).toFixed(2)
        );
      }
    }

    const totalProductMtd = Array.from(grouped.values()).reduce(
      (sum, b) => sum + Math.max(0, b.mtdSpend),
      0
    );

    const products = Array.from(grouped.values()).map((bucket) => {
      const mtdRatio =
        totalProductMtd > 0 && bucket.mtdSpend > 0 ? bucket.mtdSpend / totalProductMtd : 0;

      const svcRunRateTotal = Object.values(bucket.servicesBreakdown).reduce(
        (s, item) => s + item.estimatedMonthlyUsd,
        0
      );
      const services = Object.values(bucket.servicesBreakdown)
        .map((svc) => {
          const w = svcRunRateTotal > 0 ? svc.estimatedMonthlyUsd / svcRunRateTotal : 0;
          const explicitCost = costData?.productServiceTotals?.[bucket.id]?.[svc.service];
          const mtdCost =
            explicitCost !== undefined
              ? Number(explicitCost.toFixed(2))
              : Number((bucket.mtdSpend * w).toFixed(2));
          return {
            ...svc,
            mtdCost,
            sharePercent:
              bucket.mtdSpend > 0 ? Number(((mtdCost / bucket.mtdSpend) * 100).toFixed(1)) : 0,
          };
        })
        .sort((a, b) => b.mtdCost - a.mtdCost || b.estimatedMonthlyUsd - a.estimatedMonthlyUsd);

      return {
        ...bucket,
        sharePercent: Number((mtdRatio * 100).toFixed(1)),
        services,
      };
    });

    const dailyProductSpend =
      Array.isArray(costData?.dailyProductSpend) && costData.dailyProductSpend.length > 0
        ? costData.dailyProductSpend
        : (costData?.dailySpend || []).map((day) => {
            const row = {
              date: day.date,
              label: day.label,
              total: day.total,
            };
            for (const p of products) {
              const w = totalProductMtd > 0 ? p.mtdSpend / totalProductMtd : p.id === 'Extras' ? 1 : 0;
              row[p.id] = Number((Number(day.total || 0) * w).toFixed(2));
            }
            return row;
          });

    return {
      groupingMode: 'predixion',
      products,
      dailyProductSpend,
      totalMtd: Number(totalMtd.toFixed(2)),
      totalProjectedRunRate: Number(
        products.reduce((s, p) => s + p.projectedMonthlyUsd, 0).toFixed(2)
      ),
    };
  }
}

export const defaultProductClassifier = new ProductClassifier();
