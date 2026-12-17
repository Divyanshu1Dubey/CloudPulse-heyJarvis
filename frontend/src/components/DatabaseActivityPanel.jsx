import {
  Activity,
  CheckCircle2,
  Clock,
  Database,
  HardDrive,
  Layers,
  RefreshCw,
  Server,
} from 'lucide-react';
import EventStream from './EventStream.jsx';

export default function DatabaseActivityPanel({
  dbStatus,
  events = [],
  onClearEvents,
  onRefresh,
  refreshing = false,
}) {
  const counts = dbStatus?.counts || {};
  const latestSync = dbStatus?.latestSync || null;
  const statsCards = [
    {
      label: 'Cached Resources',
      value: Number(counts.resources || 0).toLocaleString(),
      icon: Server,
    },
    {
      label: 'Sync Runs Logged',
      value: Number(counts.syncRuns || 0).toLocaleString(),
      icon: RefreshCw,
    },
    {
      label: 'Cost Snapshots',
      value: Number(counts.costSnapshots || 0).toLocaleString(),
      icon: Layers,
    },
    {
      label: 'CloudWatch Samples',
      value: Number(counts.resourceMetrics || 0).toLocaleString(),
      icon: Activity,
    },
    {
      label: 'Persisted Events',
      value: Number(counts.events || 0).toLocaleString(),
      icon: HardDrive,
    },
  ];

  const syncTimestamp = latestSync?.finishedAt || latestSync?.startedAt || latestSync?.created_at;

  return (
    <div className="space-y-5">
      {/* Database Engine Overview Card */}
      <section className="hz-card p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-400/15 dark:text-brand-300">
              <Database className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold tracking-tight text-navy-700 dark:text-white">
                  Telemetry Persistence & Sync Audit
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25">
                  <CheckCircle2 className="h-3 w-3" />
                  {dbStatus?.engine || 'Initializing DB...'}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-navy-200">
                Storage location:{' '}
                <code className="rounded bg-lightPrimary px-1.5 py-0.5 font-mono text-[11px] text-navy-700 dark:bg-navy-700 dark:text-white">
                  {dbStatus?.location || 'cloudpulse.db'}
                </code>
                {syncTimestamp ? (
                  <>
                    {' '}
                    · Last sync completed{' '}
                    <span className="font-semibold text-navy-700 dark:text-white">
                      {new Date(syncTimestamp).toLocaleString()}
                    </span>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={onRefresh}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-50 dark:bg-brand-400"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Syncing Fleet...' : 'Run Full Sync'}
          </button>
        </div>

        {/* Record Counts Grid */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {statsCards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="hz-subcard p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-navy-200">
                    {card.label}
                  </span>
                  <Icon className="h-3.5 w-3.5 text-brand-500 dark:text-brand-300" />
                </div>
                <p className="mt-1.5 text-xl font-extrabold tabular-nums text-navy-700 dark:text-white">
                  {card.value}
                </p>
              </div>
            );
          })}
        </div>

        {/* Latest Sync Run Summary */}
        {latestSync && (
          <div className="hz-subcard mt-4 flex flex-wrap items-center justify-between gap-4 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-bold text-navy-700 dark:text-white">
                <Clock className="h-3.5 w-3.5 text-brand-500 dark:text-brand-300" />
                Latest Sync Run
              </span>
              {latestSync.mode && (
                <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-slate-600 dark:bg-navy-800 dark:text-navy-200">
                  {latestSync.mode}
                </span>
              )}
              {latestSync.accountId && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-navy-200">
                  Account: {latestSync.accountId}
                </span>
              )}
              {latestSync.regions && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-navy-200">
                  Regions:{' '}
                  {Array.isArray(latestSync.regions)
                    ? latestSync.regions.join(', ')
                    : String(latestSync.regions)}
                </span>
              )}
            </div>
            {latestSync.resourceCount != null && (
              <span className="font-bold tabular-nums text-navy-700 dark:text-white">
                {latestSync.resourceCount} resources persisted
              </span>
            )}
          </div>
        )}
      </section>

      {/* Real-time SSE Log */}
      <EventStream events={events} onClear={onClearEvents} />
    </div>
  );
}
