import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import initSqlJs from 'sql.js';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_SQLITE_PATH = path.resolve(__dirname, '../data/cloudpulse.db');

function toPostgresSql(sql) {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

function safeJsonParse(raw, fallback) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS sync_runs (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    mode TEXT NOT NULL,
    regions_json TEXT NOT NULL,
    resource_count INTEGER NOT NULL DEFAULT 0,
    mtd_total DOUBLE PRECISION,
    errors_json TEXT NOT NULL DEFAULT '[]',
    duration_ms INTEGER NOT NULL DEFAULT 0,
    synced_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS resources (
    account_id TEXT NOT NULL,
    mode TEXT NOT NULL,
    service TEXT NOT NULL,
    region TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    service_name TEXT NOT NULL,
    type TEXT NOT NULL,
    status TEXT NOT NULL,
    launch_time TEXT,
    workload TEXT NOT NULL,
    classification_source TEXT NOT NULL,
    tags_json TEXT NOT NULL DEFAULT '{}',
    metadata_json TEXT NOT NULL DEFAULT '{}',
    estimated_hourly_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
    estimated_monthly_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
    untagged INTEGER NOT NULL DEFAULT 0,
    last_synced_at TEXT NOT NULL,
    PRIMARY KEY (account_id, mode, service, region, id)
  )`,
  `CREATE TABLE IF NOT EXISTS cost_snapshots (
    cache_key TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    mode TEXT NOT NULL,
    exclude_credits INTEGER NOT NULL,
    period_start TEXT NOT NULL,
    period_end TEXT NOT NULL,
    mtd_total DOUBLE PRECISION NOT NULL DEFAULT 0,
    forecasted_total DOUBLE PRECISION NOT NULL DEFAULT 0,
    remaining_forecast DOUBLE PRECISION NOT NULL DEFAULT 0,
    budget_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
    budget_name TEXT,
    budget_source TEXT,
    forecast_source TEXT,
    payload_json TEXT NOT NULL,
    cached_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS resource_metrics (
    account_id TEXT NOT NULL,
    service TEXT NOT NULL,
    region TEXT NOT NULL,
    resource_id TEXT NOT NULL,
    metric_key TEXT NOT NULL,
    namespace TEXT NOT NULL,
    metric_name TEXT NOT NULL,
    unit TEXT,
    latest_value DOUBLE PRECISION,
    avg_value DOUBLE PRECISION,
    max_value DOUBLE PRECISION,
    datapoints_json TEXT NOT NULL DEFAULT '[]',
    fetched_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    PRIMARY KEY (account_id, service, region, resource_id, metric_key)
  )`,
  `CREATE TABLE IF NOT EXISTS workload_overrides (
    account_id TEXT NOT NULL,
    resource_key TEXT NOT NULL,
    workload TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (account_id, resource_key)
  )`,
  `CREATE TABLE IF NOT EXISTS events_log (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    service TEXT,
    resource_id TEXT,
    region TEXT,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_resources_account_mode ON resources (account_id, mode)`,
  `CREATE INDEX IF NOT EXISTS idx_events_created_at ON events_log (created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_sync_runs_synced_at ON sync_runs (synced_at DESC)`,
];

/**
 * Dual-dialect relational persistence layer for CloudPulse.
 * Uses SQLite (`backend/data/cloudpulse.db` via portable sql.js WASM) by default,
 * and PostgreSQL (`pg`) when `DATABASE_URL` is configured (e.g., Render/Neon).
 */
export class CloudPulseDatabase {
  constructor({
    sqlitePath = process.env.SQLITE_DB_PATH || DEFAULT_SQLITE_PATH,
    databaseUrl = process.env.DATABASE_URL || '',
  } = {}) {
    this.sqlitePath = sqlitePath;
    this.databaseUrl = String(databaseUrl || '').trim();
    this.dialect = this.databaseUrl ? 'postgres' : 'sqlite';
    this.sqlite = null;
    this.pool = null;
    this.initPromise = null;
  }

  async init() {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      if (this.dialect === 'postgres') {
        const useSsl = !/localhost|127\.0\.0\.1/i.test(this.databaseUrl);
        this.pool = new pg.Pool({
          connectionString: this.databaseUrl,
          ssl: useSsl ? { rejectUnauthorized: false } : false,
          max: 5,
        });
        for (const stmt of SCHEMA_STATEMENTS) {
          await this.pool.query(stmt);
        }
      } else {
        const SQL = await initSqlJs();
        if (this.sqlitePath !== ':memory:' && fs.existsSync(this.sqlitePath)) {
          const buf = fs.readFileSync(this.sqlitePath);
          this.sqlite = new SQL.Database(buf);
        } else {
          this.sqlite = new SQL.Database();
        }
        for (const stmt of SCHEMA_STATEMENTS) {
          this.sqlite.run(stmt);
        }
        this.#persistSqlite();
      }
      return this;
    })();
    return this.initPromise;
  }

  #persistSqlite() {
    if (this.dialect !== 'sqlite' || !this.sqlite || this.sqlitePath === ':memory:') return;
    try {
      fs.mkdirSync(path.dirname(this.sqlitePath), { recursive: true });
      const data = Buffer.from(this.sqlite.export());
      const tmp = `${this.sqlitePath}.tmp`;
      fs.writeFileSync(tmp, data);
      fs.renameSync(tmp, this.sqlitePath);
    } catch {
      // Non-fatal on read-only filesystems
    }
  }

  async #run(sql, params = [], { skipPersist = false } = {}) {
    await this.init();
    if (this.dialect === 'postgres') {
      return this.pool.query(toPostgresSql(sql), params);
    }
    this.sqlite.run(sql, params);
    if (!skipPersist) this.#persistSqlite();
  }

  async #all(sql, params = []) {
    await this.init();
    if (this.dialect === 'postgres') {
      const res = await this.pool.query(toPostgresSql(sql), params);
      return res.rows;
    }
    const stmt = this.sqlite.prepare(sql);
    try {
      stmt.bind(params);
      const rows = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  async #get(sql, params = []) {
    const rows = await this.#all(sql, params);
    return rows[0] || null;
  }

  async recordSyncRun({
    accountId = 'default',
    mode = 'demo',
    regions = [],
    resourceCount = 0,
    mtdTotal = null,
    errors = [],
    durationMs = 0,
    syncedAt = new Date().toISOString(),
  }) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await this.#run(
      `INSERT INTO sync_runs (id, account_id, mode, regions_json, resource_count, mtd_total, errors_json, duration_ms, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        accountId,
        mode,
        JSON.stringify(regions),
        Number(resourceCount || 0),
        mtdTotal === null || mtdTotal === undefined ? null : Number(mtdTotal),
        JSON.stringify(errors || []),
        Math.max(0, Math.round(durationMs)),
        syncedAt,
      ]
    );
    return id;
  }

  async getLatestSyncRun({ accountId = null, mode = null } = {}) {
    let row;
    if (accountId && mode) {
      row = await this.#get(
        `SELECT * FROM sync_runs WHERE account_id = ? AND mode = ? ORDER BY synced_at DESC LIMIT 1`,
        [accountId, mode]
      );
    } else if (mode) {
      row = await this.#get(
        `SELECT * FROM sync_runs WHERE mode = ? ORDER BY synced_at DESC LIMIT 1`,
        [mode]
      );
    } else {
      row = await this.#get(`SELECT * FROM sync_runs ORDER BY synced_at DESC LIMIT 1`);
    }
    if (!row) return null;
    return {
      id: row.id,
      accountId: row.account_id,
      mode: row.mode,
      regions: safeJsonParse(row.regions_json, []),
      resourceCount: Number(row.resource_count || 0),
      mtdTotal: row.mtd_total,
      errors: safeJsonParse(row.errors_json, []),
      durationMs: Number(row.duration_ms || 0),
      syncedAt: row.synced_at,
    };
  }

  async saveResources({
    accountId = 'default',
    mode = 'demo',
    regions = [],
    resources = [],
    syncedAt = new Date().toISOString(),
  }) {
    await this.init();
    const regionSet = new Set(regions.filter(Boolean));
    const upsertSql = `INSERT INTO resources (
        account_id, mode, service, region, id, name, service_name, type, status,
        launch_time, workload, classification_source, tags_json, metadata_json,
        estimated_hourly_usd, estimated_monthly_usd, untagged, last_synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (account_id, mode, service, region, id) DO UPDATE SET
        name = excluded.name,
        service_name = excluded.service_name,
        type = excluded.type,
        status = excluded.status,
        launch_time = excluded.launch_time,
        workload = excluded.workload,
        classification_source = excluded.classification_source,
        tags_json = excluded.tags_json,
        metadata_json = excluded.metadata_json,
        estimated_hourly_usd = excluded.estimated_hourly_usd,
        estimated_monthly_usd = excluded.estimated_monthly_usd,
        untagged = excluded.untagged,
        last_synced_at = excluded.last_synced_at`;

    const buildParams = (res) => [
      accountId,
      mode,
      res.service,
      res.region || 'global',
      res.id,
      res.name || res.id,
      res.serviceName || String(res.service || '').toUpperCase(),
      res.type || 'Unknown',
      res.status || 'unknown',
      res.launchTime || null,
      res.product || res.workload || 'Extras',
      res.classificationSource || 'fallback',
      JSON.stringify(res.tags || {}),
      JSON.stringify(res.metadata || {}),
      Number(res.estimatedHourlyUsd || 0),
      Number(res.estimatedMonthlyUsd || 0),
      res.untagged ? 1 : 0,
      syncedAt,
    ];

    if (this.dialect === 'sqlite') {
      this.sqlite.run('BEGIN TRANSACTION');
      try {
        if (regionSet.size > 0) {
          const placeholders = Array.from(regionSet).map(() => '?').join(', ');
          this.sqlite.run(
            `DELETE FROM resources WHERE account_id = ? AND mode = ? AND region IN (${placeholders})`,
            [accountId, mode, ...regionSet]
          );
        }
        for (const res of resources) {
          this.sqlite.run(upsertSql, buildParams(res));
        }
        this.sqlite.run('COMMIT');
        this.#persistSqlite();
      } catch (err) {
        try {
          this.sqlite.run('ROLLBACK');
        } catch {
          // Ignore rollback error
        }
        throw err;
      }
      return;
    }

    if (regionSet.size > 0) {
      const placeholders = Array.from(regionSet).map(() => '?').join(', ');
      await this.#run(
        `DELETE FROM resources WHERE account_id = ? AND mode = ? AND region IN (${placeholders})`,
        [accountId, mode, ...regionSet]
      );
    }
    for (const res of resources) {
      await this.#run(upsertSql, buildParams(res));
    }
  }

  async getResources({ accountId = 'default', mode = 'demo', regions = [] } = {}) {
    await this.init();
    const regionFilter = (regions || []).filter(Boolean);
    let rows;
    if (regionFilter.length > 0) {
      const placeholders = regionFilter.map(() => '?').join(', ');
      rows = await this.#all(
        `SELECT * FROM resources WHERE account_id = ? AND mode = ? AND region IN (${placeholders}) ORDER BY estimated_monthly_usd DESC, name ASC`,
        [accountId, mode, ...regionFilter]
      );
    } else {
      rows = await this.#all(
        `SELECT * FROM resources WHERE account_id = ? AND mode = ? ORDER BY estimated_monthly_usd DESC, name ASC`,
        [accountId, mode]
      );
    }

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      service: row.service,
      serviceName: row.service_name,
      type: row.type,
      region: row.region,
      status: row.status,
      launchTime: row.launch_time || null,
      tags: safeJsonParse(row.tags_json, {}),
      actions: row.service === 'ec2' ? ['start', 'stop', 'reboot'] : [],
      metadata: safeJsonParse(row.metadata_json, {}),
      untagged: Boolean(row.untagged),
      estimatedHourlyUsd: Number(row.estimated_hourly_usd || 0),
      estimatedMonthlyUsd: Number(row.estimated_monthly_usd || 0),
      product: row.workload || 'Extras',
      classificationSource: row.classification_source || 'db-cache',
      lastSyncedAt: row.last_synced_at || null,
    }));
  }

  async getCostSnapshot(cacheKey) {
    const row = await this.#get(`SELECT * FROM cost_snapshots WHERE cache_key = ?`, [cacheKey]);
    if (!row) return null;
    const payload = safeJsonParse(row.payload_json, null);
    if (!payload) return null;
    return {
      cachedAt: Number(row.cached_at),
      expiresAt: Number(row.expires_at),
      payload,
    };
  }

  async listValidCostSnapshots(now = Date.now()) {
    const rows = await this.#all(`SELECT * FROM cost_snapshots WHERE expires_at > ?`, [now]);
    return rows
      .map((row) => ({
        cacheKey: row.cache_key,
        cachedAt: Number(row.cached_at),
        expiresAt: Number(row.expires_at),
        payload: safeJsonParse(row.payload_json, null),
      }))
      .filter((item) => item.payload);
  }

  async saveCostSnapshot({
    cacheKey,
    accountId = 'default',
    mode = 'demo',
    excludeCredits = true,
    cachedAt,
    expiresAt,
    payload,
  }) {
    await this.#run(
      `INSERT INTO cost_snapshots (
        cache_key, account_id, mode, exclude_credits, period_start, period_end,
        mtd_total, forecasted_total, remaining_forecast, budget_usd, budget_name,
        budget_source, forecast_source, payload_json, cached_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (cache_key) DO UPDATE SET
        period_start = excluded.period_start,
        period_end = excluded.period_end,
        mtd_total = excluded.mtd_total,
        forecasted_total = excluded.forecasted_total,
        remaining_forecast = excluded.remaining_forecast,
        budget_usd = excluded.budget_usd,
        budget_name = excluded.budget_name,
        budget_source = excluded.budget_source,
        forecast_source = excluded.forecast_source,
        payload_json = excluded.payload_json,
        cached_at = excluded.cached_at,
        expires_at = excluded.expires_at`,
      [
        cacheKey,
        accountId,
        mode,
        excludeCredits ? 1 : 0,
        payload.periodStart || '',
        payload.periodEnd || '',
        Number(payload.mtdTotal || 0),
        Number(payload.forecastedTotal || 0),
        Number(payload.remainingForecast || 0),
        Number(payload.budgetUsd || 0),
        payload.budgetName || null,
        payload.budgetSource || null,
        payload.forecastSource || null,
        JSON.stringify(payload),
        Number(cachedAt),
        Number(expiresAt),
      ]
    );
  }

  async deleteCostSnapshots() {
    await this.#run(`DELETE FROM cost_snapshots`);
  }

  async getResourceMetrics({ accountId = 'default', service, region, resourceId }) {
    const rows = await this.#all(
      `SELECT * FROM resource_metrics WHERE account_id = ? AND service = ? AND region = ? AND resource_id = ?`,
      [accountId, service, region || 'global', resourceId]
    );
    return rows.map((row) => ({
      metricKey: row.metric_key,
      namespace: row.namespace,
      metricName: row.metric_name,
      unit: row.unit,
      latestValue: row.latest_value,
      avgValue: row.avg_value,
      maxValue: row.max_value,
      datapoints: safeJsonParse(row.datapoints_json, []),
      fetchedAt: Number(row.fetched_at),
      expiresAt: Number(row.expires_at),
    }));
  }

  async saveResourceMetric({
    accountId = 'default',
    service,
    region,
    resourceId,
    metricKey,
    namespace,
    metricName,
    unit = '',
    latestValue = null,
    avgValue = null,
    maxValue = null,
    datapoints = [],
    fetchedAt = Date.now(),
    expiresAt = Date.now() + 300_000,
  }) {
    await this.#run(
      `INSERT INTO resource_metrics (
        account_id, service, region, resource_id, metric_key, namespace, metric_name,
        unit, latest_value, avg_value, max_value, datapoints_json, fetched_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (account_id, service, region, resource_id, metric_key) DO UPDATE SET
        namespace = excluded.namespace,
        metric_name = excluded.metric_name,
        unit = excluded.unit,
        latest_value = excluded.latest_value,
        avg_value = excluded.avg_value,
        max_value = excluded.max_value,
        datapoints_json = excluded.datapoints_json,
        fetched_at = excluded.fetched_at,
        expires_at = excluded.expires_at`,
      [
        accountId,
        service,
        region || 'global',
        resourceId,
        metricKey,
        namespace,
        metricName,
        unit,
        latestValue,
        avgValue,
        maxValue,
        JSON.stringify(datapoints || []),
        Number(fetchedAt),
        Number(expiresAt),
      ]
    );
  }

  async getWorkloadOverrides(accountId = 'default') {
    const rows = await this.#all(
      `SELECT resource_key, workload, updated_at FROM workload_overrides WHERE account_id = ?`,
      [accountId]
    );
    const map = {};
    for (const row of rows) {
      map[row.resource_key] = {
        product: row.workload,
        workload: row.workload,
        updatedAt: row.updated_at,
      };
    }
    return map;
  }

  async setWorkloadOverride({
    accountId = 'default',
    resourceKey,
    workload,
    updatedAt = new Date().toISOString(),
  }) {
    await this.#run(
      `INSERT INTO workload_overrides (account_id, resource_key, workload, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (account_id, resource_key) DO UPDATE SET
         workload = excluded.workload,
         updated_at = excluded.updated_at`,
      [accountId, resourceKey, workload, updatedAt]
    );
  }

  async appendEvent(entry, accountId = 'default') {
    await this.#run(
      `INSERT INTO events_log (id, account_id, event_type, service, resource_id, region, payload_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO NOTHING`,
      [
        entry.id,
        accountId,
        entry.event || 'event',
        entry.service || null,
        entry.resourceId || null,
        entry.region || null,
        JSON.stringify(entry),
        entry.timestamp || new Date().toISOString(),
      ]
    );
  }

  async getRecentEvents(limit = 30) {
    const rows = await this.#all(
      `SELECT payload_json FROM events_log ORDER BY created_at DESC LIMIT ?`,
      [Math.max(1, Number(limit || 30))]
    );
    return rows.map((r) => safeJsonParse(r.payload_json, null)).filter(Boolean);
  }

  async getDbStats() {
    await this.init();
    const [resCountRow, syncCountRow, costCountRow, metricsCountRow, eventsCountRow, latestSync] =
      await Promise.all([
        this.#get(`SELECT COUNT(*) AS cnt FROM resources`),
        this.#get(`SELECT COUNT(*) AS cnt FROM sync_runs`),
        this.#get(`SELECT COUNT(*) AS cnt FROM cost_snapshots`),
        this.#get(`SELECT COUNT(*) AS cnt FROM resource_metrics`),
        this.#get(`SELECT COUNT(*) AS cnt FROM events_log`),
        this.getLatestSyncRun(),
      ]);

    return {
      engine: this.dialect === 'postgres' ? 'PostgreSQL' : 'SQLite (sql.js)',
      location: this.dialect === 'postgres' ? 'DATABASE_URL' : path.basename(this.sqlitePath),
      counts: {
        resources: Number(resCountRow?.cnt || 0),
        syncRuns: Number(syncCountRow?.cnt || 0),
        costSnapshots: Number(costCountRow?.cnt || 0),
        resourceMetrics: Number(metricsCountRow?.cnt || 0),
        events: Number(eventsCountRow?.cnt || 0),
      },
      latestSync,
    };
  }

  async close() {
    this.#persistSqlite();
    if (this.sqlite) {
      this.sqlite.close();
      this.sqlite = null;
    }
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
    this.initPromise = null;
  }
}

export const defaultDatabase = new CloudPulseDatabase();
