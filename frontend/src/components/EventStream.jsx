import { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';

function classifyEvent(ev) {
  const type = String(ev?.type || '').toLowerCase();
  if (type.includes('error') || type.includes('fail')) {
    return {
      label: 'Error',
      badge:
        'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
      icon: ShieldAlert,
      category: 'transitions',
    };
  }
  if (type.includes('resource') || type.includes('state') || type.includes('action')) {
    return {
      label: 'State',
      badge:
        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
      icon: Activity,
      category: 'transitions',
    };
  }
  if (type.includes('sync') || type.includes('mode')) {
    return {
      label: 'Sync',
      badge:
        'bg-brand-50 text-brand-500 border-brand-200 dark:bg-brand-400/15 dark:text-brand-200 dark:border-brand-400/30',
      icon: RefreshCw,
      category: 'syncs',
    };
  }
  return {
    label: 'Stream',
    badge:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    icon: CheckCircle2,
    category: 'syncs',
  };
}

export default function EventStream({ events = [], onClear }) {
  const [filter, setFilter] = useState('all');

  const visibleEvents = useMemo(() => {
    if (filter === 'all') return events;
    return events.filter((ev) => classifyEvent(ev).category === filter);
  }, [events, filter]);

  return (
    <div className="hz-card flex flex-col overflow-hidden p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-navy-700 dark:text-white">
            Live SSE Telemetry Stream
          </h3>
          <p className="text-xs text-slate-500 dark:text-navy-200">
            Real-time resource transitions, mode toggles, and AWS sync events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-lightPrimary p-1 dark:bg-navy-900">
            {[
              { id: 'all', label: 'All' },
              { id: 'transitions', label: 'Transitions' },
              { id: 'syncs', label: 'Syncs' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  filter === tab.id
                    ? 'bg-white text-navy-700 shadow-sm dark:bg-navy-700 dark:text-white'
                    : 'text-slate-500 hover:text-navy-700 dark:text-navy-200 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {events.length > 0 && onClear && (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 dark:border-white/10 dark:bg-navy-700 dark:text-navy-200 dark:hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      {visibleEvents.length === 0 ? (
        <div className="hz-subcard flex flex-col items-center justify-center px-6 py-10 text-center">
          <Activity className="mb-2 h-6 w-6 text-brand-500 dark:text-brand-300" />
          <p className="text-xs font-bold text-navy-700 dark:text-white">
            No events captured in this filter yet
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-navy-200">
            Trigger a Sync or EC2 state change to observe live Server-Sent Events.
          </p>
        </div>
      ) : (
        <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
          {visibleEvents.map((ev, idx) => {
            const meta = classifyEvent(ev);
            const Icon = meta.icon;
            return (
              <div
                key={ev.id || `${ev.timestamp}-${idx}`}
                className="hz-subcard flex items-start justify-between gap-3 px-4 py-3"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={`mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold uppercase ${meta.badge}`}
                  >
                    <Icon className="h-3 w-3" />
                    {meta.label}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-navy-700 dark:text-white">
                      {ev.message || ev.type || 'Telemetry event'}
                    </p>
                    {(ev.resourceId || ev.status || ev.region) && (
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-navy-200">
                        {[ev.resourceId, ev.status, ev.region].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                </div>

                <span className="shrink-0 font-mono text-[11px] text-slate-400 dark:text-navy-200">
                  {ev.timestamp ? new Date(ev.timestamp).toLocaleTimeString() : 'now'}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
