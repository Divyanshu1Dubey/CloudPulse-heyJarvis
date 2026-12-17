import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CostExplorerClient,
  GetCostAndUsageCommand,
  GetCostForecastCommand,
} from '@aws-sdk/client-cost-explorer';
import { BudgetsClient, DescribeBudgetsCommand } from '@aws-sdk/client-budgets';
import { awsClientConfig } from './awsCredentials.js';
import { generateDemoCosts } from './demoData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CACHE_FILE = path.resolve(__dirname, '../data/cost-cache.json');

function formatDateYYYYMMDD(date) {
  return date.toISOString().slice(0, 10);
}

/**
 * Wraps AWS Cost Explorer & AWS Budgets queries with dual-layer (memory + SQLite/Postgres DB
 * or fallback JSON) caching to eliminate throttling and unnecessary $0.01/call charges.
 */
export class CostService {
  constructor({
    ttlSeconds = Number(process.env.COST_CACHE_TTL_SECONDS || 300),
    cacheFilePath = DEFAULT_CACHE_FILE,
    database = null,
    ceClientFactory = null,
    budgetsClientFactory = null,
  } = {}) {
    this.ttlMs = Math.max(10, ttlSeconds) * 1000;
    this.cacheFilePath = cacheFilePath;
    this.database = database;
    this.customCeFactory = Boolean(ceClientFactory);
    this.ceClientFactory =
      ceClientFactory || (() => new CostExplorerClient(awsClientConfig('us-east-1')));
    this.budgetsClientFactory =
      budgetsClientFactory ||
      (this.customCeFactory
        ? null
        : () => new BudgetsClient(awsClientConfig('us-east-1')));
    this.memoryCache = new Map();
    this.inFlight = new Map();
    this.diskLoaded = false;
  }

  async getCosts({
    demoMode = true,
    accountId = 'default',
    forceRefresh = false,
    excludeCredits = process.env.COST_EXCLUDE_CREDITS !== 'false',
  } = {}) {
    const scope = excludeCredits ? 'gross' : 'net';
    const cacheKey = demoMode ? `demo:${scope}` : `live:${accountId || 'default'}:${scope}`;

    await this.#ensureCacheLoaded(cacheKey);

    if (!forceRefresh) {
      const cached = this.memoryCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return this.#withCacheMetadata(cached.payload, {
          hit: true,
          cachedAt: cached.cachedAt,
          expiresAt: cached.expiresAt,
        });
      }
    }

    if (this.inFlight.has(cacheKey)) {
      return this.inFlight.get(cacheKey);
    }

    const job = (async () => {
      const payload = demoMode
        ? {
            ...generateDemoCosts(),
            excludeCredits,
            budgetName: 'Demo Organization Monthly Budget',
            budgetSource: 'demo-simulated',
          }
        : await this.#fetchLiveAwsCosts({ accountId, excludeCredits });

      const cachedAt = Date.now();
      const expiresAt = cachedAt + this.ttlMs;

      this.memoryCache.set(cacheKey, { cachedAt, expiresAt, payload });
      await this.#persistCache({
        cacheKey,
        accountId,
        mode: demoMode ? 'demo' : 'live',
        excludeCredits,
        cachedAt,
        expiresAt,
        payload,
      });

      return this.#withCacheMetadata(payload, {
        hit: false,
        cachedAt,
        expiresAt,
      });
    })().finally(() => {
      this.inFlight.delete(cacheKey);
    });

    this.inFlight.set(cacheKey, job);
    return job;
  }

  async clearCache() {
    this.memoryCache.clear();
    if (this.database) {
      await this.database.deleteCostSnapshots().catch(() => {});
    }
    try {
      await fs.unlink(this.cacheFilePath);
    } catch {
      // Ignore missing cache file
    }
  }

  #withCacheMetadata(payload, { hit, cachedAt, expiresAt }) {
    const now = Date.now();
    const ageSeconds = Math.max(0, Math.floor((now - cachedAt) / 1000));
    const remainingSeconds = Math.max(0, Math.floor((expiresAt - now) / 1000));
    return {
      ...payload,
      cache: {
        hit,
        cachedAt: new Date(cachedAt).toISOString(),
        expiresAt: new Date(expiresAt).toISOString(),
        ttlSeconds: Math.floor(this.ttlMs / 1000),
        ageSeconds,
        remainingSeconds,
      },
    };
  }

  async #fetchAwsBudget(accountId) {
    if (!this.budgetsClientFactory || !accountId || accountId === 'default' || accountId === 'demo') {
      return null;
    }
    try {
      const client = this.budgetsClientFactory();
      const resp = await client.send(
        new DescribeBudgetsCommand({ AccountId: accountId, MaxResults: 20 }),
        { abortSignal: AbortSignal.timeout(5000) }
      );
      const costBudget = (resp.Budgets || []).find(
        (b) => b.BudgetType === 'COST' && Number(b.BudgetLimit?.Amount) > 0
      );
      if (!costBudget) return null;
      return {
        budgetUsd: Number(Number(costBudget.BudgetLimit.Amount).toFixed(2)),
        budgetName: costBudget.BudgetName || 'AWS Budget',
        budgetSource: 'aws-budgets',
        budgetActualSpend:
          costBudget.CalculatedSpend?.ActualSpend?.Amount !== undefined
            ? Number(Number(costBudget.CalculatedSpend.ActualSpend.Amount).toFixed(2))
            : null,
        budgetForecastedSpend:
          costBudget.CalculatedSpend?.ForecastedSpend?.Amount !== undefined
            ? Number(Number(costBudget.CalculatedSpend.ForecastedSpend.Amount).toFixed(2))
            : null,
      };
    } catch {
      return null;
    }
  }

  async #fetchLiveAwsCosts({ accountId = 'default', excludeCredits = true } = {}) {
    const client = this.ceClientFactory();
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth();
    const currentDay = Math.max(1, now.getUTCDate());
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

    const periodStart = formatDateYYYYMMDD(new Date(Date.UTC(year, month, 1)));
    const todayStr = formatDateYYYYMMDD(new Date(Date.UTC(year, month, currentDay)));
    const tomorrowStr = formatDateYYYYMMDD(new Date(Date.UTC(year, month, currentDay + 1)));
    const nextMonthStartStr = formatDateYYYYMMDD(new Date(Date.UTC(year, month + 1, 1)));

    const creditFilter = excludeCredits
      ? {
          Not: {
            Dimensions: {
              Key: 'RECORD_TYPE',
              Values: ['Credit', 'Refund'],
            },
          },
        }
      : undefined;

    let usageResponse;
    try {
      usageResponse = await client.send(
        new GetCostAndUsageCommand({
          TimePeriod: { Start: periodStart, End: tomorrowStr },
          Granularity: 'DAILY',
          Metrics: ['UnblendedCost'],
          GroupBy: [{ Type: 'DIMENSION', Key: 'SERVICE' }],
          ...(creditFilter ? { Filter: creditFilter } : {}),
        })
      );
    } catch (err) {
      const msg = err?.message || 'Cost Explorer query failed.';
      const wrapped = new Error(
        `AWS Cost Explorer query failed in us-east-1 (${msg}). Confirm Cost Explorer is activated in the AWS Console and, for Control Tower / Organizations member accounts, that Linked Account billing access is enabled.`
      );
      wrapped.statusCode = err?.name === 'AccessDeniedException' ? 403 : 503;
      throw wrapped;
    }

    // Fetch regional cost breakdown in parallel when using real AWS client (non-blocking)
    const regionBreakdownPromise = this.customCeFactory
      ? Promise.resolve([])
      : client
          .send(
            new GetCostAndUsageCommand({
              TimePeriod: { Start: periodStart, End: tomorrowStr },
              Granularity: 'MONTHLY',
              Metrics: ['UnblendedCost'],
              GroupBy: [{ Type: 'DIMENSION', Key: 'REGION' }],
              ...(creditFilter ? { Filter: creditFilter } : {}),
            }),
            { abortSignal: AbortSignal.timeout(6000) }
          )
          .then((resp) => {
            const groups = resp.ResultsByTime?.[0]?.Groups || [];
            return groups
              .map((g) => ({
                region: g.Keys?.[0] || 'global',
                cost: Number(Number(g.Metrics?.UnblendedCost?.Amount || 0).toFixed(2)),
              }))
              .filter((r) => Math.abs(r.cost) >= 0.01)
              .sort((a, b) => b.cost - a.cost);
          })
          .catch(() => []);

    const budgetPromise = this.#fetchAwsBudget(accountId);

    const dailySpend = [];
    const serviceTotals = {};
    let mtdTotal = 0;

    for (const dayBucket of usageResponse.ResultsByTime || []) {
      const date = dayBucket.TimePeriod?.Start || '';
      const dayServices = {};
      let daySum = 0;

      for (const group of dayBucket.Groups || []) {
        const serviceName = group.Keys?.[0] || 'Other';
        const amount = Number(group.Metrics?.UnblendedCost?.Amount || 0);
        if (Math.abs(amount) >= 0.0001) {
          const rounded = Number(amount.toFixed(3));
          if (rounded !== 0) {
            dayServices[serviceName] = Number(((dayServices[serviceName] || 0) + rounded).toFixed(3));
          }
          serviceTotals[serviceName] = (serviceTotals[serviceName] || 0) + amount;
          daySum += amount;
        }
      }

      if ((dayBucket.Groups || []).length === 0 && dayBucket.Total?.UnblendedCost?.Amount) {
        daySum = Number(dayBucket.Total.UnblendedCost.Amount);
      }

      const roundedDaySum = Number(daySum.toFixed(2));
      mtdTotal += daySum;
      dailySpend.push({
        date,
        label: date.slice(5),
        total: roundedDaySum,
        estimated: Boolean(dayBucket.Estimated),
        services: dayServices,
      });
    }

    mtdTotal = Number(mtdTotal.toFixed(2));
    const dailyAverage = Number((mtdTotal / Math.max(1, dailySpend.length || currentDay)).toFixed(2));
    const previousDaySpend =
      dailySpend.length >= 2
        ? dailySpend[dailySpend.length - 2].total
        : dailySpend[0]?.total || 0;

    // Smart baseline: if spend started mid-month (like newly deployed staging stack), use active burn rate
    const activeDays = dailySpend.filter((d) => Math.abs(d.total) > 0.05);
    const recentActive = activeDays.slice(-3);
    const recentBurnRate =
      recentActive.length > 0
        ? recentActive.reduce((s, d) => s + d.total, 0) / recentActive.length
        : dailyAverage;
    const remainingDays = Math.max(0, daysInMonth - currentDay);

    let forecastedTotal = Number(Math.max(mtdTotal, mtdTotal + recentBurnRate * remainingDays).toFixed(2));
    let forecastSource =
      recentActive.length > 0 && recentBurnRate > dailyAverage * 1.25
        ? 'recent-burn-projection'
        : 'run-rate-fallback';
    if (recentActive.length === 0) {
      forecastedTotal = Number(Math.max(0, dailyAverage * daysInMonth).toFixed(2));
      forecastSource = 'run-rate-fallback';
    }

    if (todayStr < nextMonthStartStr) {
      try {
        const forecastResp = await client.send(
          new GetCostForecastCommand({
            TimePeriod: { Start: todayStr, End: nextMonthStartStr },
            Metric: 'UNBLENDED_COST',
            Granularity: 'MONTHLY',
            ...(creditFilter ? { Filter: creditFilter } : {}),
          })
        );
        const rawForecast = Number(forecastResp.Total?.Amount || 0);
        if (Number.isFinite(rawForecast) && rawForecast > 0) {
          const pastSettled = dailySpend
            .filter((d) => d.date < todayStr)
            .reduce((acc, d) => acc + d.total, 0);
          forecastedTotal = Number(Math.max(mtdTotal, pastSettled + rawForecast).toFixed(2));
          forecastSource = 'aws-cost-explorer';
        }
      } catch {
        // Common on brand-new workloads / sparse months (DataUnavailableException)
      }
    }

    const [regionBreakdown, awsBudget] = await Promise.all([regionBreakdownPromise, budgetPromise]);

    const grossPositiveTotal = Object.values(serviceTotals)
      .filter((v) => v > 0)
      .reduce((acc, v) => acc + v, 0);

    const serviceBreakdown = Object.entries(serviceTotals)
      .map(([service, rawCost]) => {
        const cost = Number(rawCost.toFixed(2));
        const denominator = grossPositiveTotal > 0 ? grossPositiveTotal : Math.abs(mtdTotal);
        return {
          service,
          cost,
          sharePercent:
            denominator > 0 ? Number(((Math.abs(rawCost) / denominator) * 100).toFixed(1)) : 0,
        };
      })
      .filter((item) => Math.abs(item.cost) >= 0.01)
      .sort((a, b) => b.cost - a.cost);

    const remainingForecast = Number(Math.max(0, forecastedTotal - mtdTotal).toFixed(2));
    const budgetUsd =
      awsBudget?.budgetUsd ??
      Number(
        process.env.MONTHLY_BUDGET_USD ||
          Math.max(500, Math.ceil((forecastedTotal * 1.15) / 100) * 100)
      );

    return {
      currency: 'USD',
      excludeCredits,
      periodStart,
      periodEnd: tomorrowStr,
      mtdTotal,
      forecastedTotal,
      remainingForecast,
      budgetUsd,
      budgetName: awsBudget?.budgetName || (process.env.MONTHLY_BUDGET_USD ? 'Configured Env Budget' : 'Estimated Target'),
      budgetSource: awsBudget?.budgetSource || (process.env.MONTHLY_BUDGET_USD ? 'env-config' : 'auto-target'),
      forecastSource,
      dailyAverage,
      recentBurnRate: Number(recentBurnRate.toFixed(2)),
      previousDaySpend,
      daysElapsed: currentDay,
      daysInMonth,
      dailySpend,
      serviceBreakdown,
      regionBreakdown,
    };
  }

  async #ensureCacheLoaded(cacheKey) {
    if (this.database) {
      if (this.memoryCache.has(cacheKey)) return;
      const snapshot = await this.database.getCostSnapshot(cacheKey).catch(() => null);
      if (snapshot && snapshot.expiresAt > Date.now()) {
        this.memoryCache.set(cacheKey, snapshot);
      }
      return;
    }

    if (this.diskLoaded) return;
    this.diskLoaded = true;
    try {
      const raw = await fs.readFile(this.cacheFilePath, 'utf8');
      const parsed = JSON.parse(raw);
      const now = Date.now();
      for (const [key, entry] of Object.entries(parsed)) {
        if (entry?.expiresAt && entry.expiresAt > now && entry.payload) {
          this.memoryCache.set(key, entry);
        }
      }
    } catch {
      // Cache file does not exist yet
    }
  }

  async #persistCache({ cacheKey, accountId, mode, excludeCredits, cachedAt, expiresAt, payload }) {
    if (this.database) {
      await this.database
        .saveCostSnapshot({
          cacheKey,
          accountId,
          mode,
          excludeCredits,
          cachedAt,
          expiresAt,
          payload,
        })
        .catch(() => {});
      return;
    }

    try {
      await fs.mkdir(path.dirname(this.cacheFilePath), { recursive: true });
      const serializable = Object.fromEntries(this.memoryCache.entries());
      await fs.writeFile(this.cacheFilePath, JSON.stringify(serializable, null, 2), 'utf8');
    } catch {
      // Non-fatal if filesystem is read-only
    }
  }
}

export const costService = new CostService();
