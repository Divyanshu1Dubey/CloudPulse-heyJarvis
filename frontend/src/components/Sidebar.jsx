import React from 'react';
import {
  LayoutDashboard,
  Server,
  Sparkles,
  GraduationCap,
  Activity,
  X,
  RefreshCw,
  ShieldCheck,
  FlaskConical,
  Database,
} from 'lucide-react';

function CloudPulseLogo() {
  return (
    <svg
      viewBox="0 0 36 36"
      className="h-6 w-6"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M9.5 20.5h17a4.2 4.2 0 0 0 .6-8.35A6.3 6.3 0 0 0 13.8 10a4.8 4.8 0 0 0-4.3 10.5Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12.5 16h2.8l1.6-3.2 2.2 5.6 1.7-2.4h2.7"
        stroke="#FF9900"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 25.2c5.3 3.2 11.7 3.2 17 0"
        stroke="#FF9900"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export const NAV_ITEMS = [
  {
    id: 'command-center',
    label: 'Main Dashboard',
    breadcrumb: 'Main Dashboard',
    icon: LayoutDashboard,
  },
  {
    id: 'inventory',
    label: 'Resource Inventory',
    breadcrumb: 'Resource Inventory',
    icon: Server,
  },
  {
    id: 'finops',
    label: 'FinOps & AI Copilot',
    breadcrumb: 'FinOps & AI Copilot',
    icon: Sparkles,
  },
  {
    id: 'learning-center',
    label: 'AWS Learning Center',
    breadcrumb: 'AWS Learning Center',
    icon: GraduationCap,
  },
  {
    id: 'activity',
    label: 'Database & Events',
    breadcrumb: 'Database & Events',
    icon: Activity,
  },
];

export default function Sidebar({
  open,
  onClose,
  activeView,
  onChangeView,
  demoMode,
  credentials,
  sseStatus,
  secondsAgo,
  resourceCount = 0,
  learningStatus = null,
  dbStatus = null,
  refreshing = false,
  onRefresh,
}) {
  const sseBadge =
    sseStatus === 'connected'
      ? {
          dot: 'bg-emerald-500',
          ping: true,
          label: secondsAgo <= 2 ? 'Live SSE' : `Live · ${secondsAgo}s`,
          cls: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        }
      : sseStatus === 'connecting'
        ? {
            dot: 'bg-amber-500',
            ping: true,
            label: 'Connecting',
            cls: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
          }
        : {
            dot: 'bg-rose-500',
            ping: false,
            label: 'Reconnecting',
            cls: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
          };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-navy-900/50 backdrop-blur-sm xl:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-screen w-[268px] flex-col justify-between overflow-y-auto bg-white px-4 pb-5 pt-6 shadow-horizon transition-transform duration-200 dark:border-r dark:border-white/10 dark:bg-navy-800 dark:shadow-none xl:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-navy-700 dark:hover:bg-navy-700 dark:hover:text-white xl:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>

          {/* Brand Header */}
          <div className="flex items-center justify-between px-2">
            <button
              type="button"
              onClick={() => {
                onChangeView('command-center');
                onClose?.();
              }}
              className="flex items-center gap-3 text-left"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-brandLinear to-brand-500 text-white shadow-md shadow-brand-500/25">
                <CloudPulseLogo />
              </div>
              <div>
                <div className="font-poppins text-xl font-bold tracking-tight text-navy-700 dark:text-white">
                  CLOUD<span className="font-medium text-brand-500 dark:text-brand-300">PULSE</span>
                </div>
                <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-navy-200">
                  AWS FinOps Suite
                </div>
              </div>
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between px-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${sseBadge.cls}`}>
              <span className="relative flex h-2 w-2">
                {sseBadge.ping && (
                  <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${sseBadge.dot}`} />
                )}
                <span className={`relative inline-flex h-2 w-2 rounded-full ${sseBadge.dot}`} />
              </span>
              <span>{sseBadge.label}</span>
            </span>
            <span className="font-mono text-[10px] font-semibold text-slate-400 dark:text-navy-200">
              v2.0
            </span>
          </div>

          <div className="my-4 h-px bg-slate-200/80 dark:bg-white/10" />

          {/* Navigation Links */}
          <nav className="space-y-1.5" aria-label="Sidebar Navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onChangeView(item.id);
                    onClose?.();
                  }}
                  className={`relative flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm transition ${
                    isActive
                      ? 'bg-lightPrimary/90 font-bold text-navy-700 dark:bg-navy-700/70 dark:text-white'
                      : 'font-medium text-slate-500 hover:bg-slate-50 hover:text-navy-700 dark:text-navy-200 dark:hover:bg-navy-700/40 dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3.5">
                    <Icon
                      className={`h-[18px] w-[18px] shrink-0 ${
                        isActive ? 'text-brand-500 dark:text-brand-300' : 'text-slate-400 dark:text-navy-200'
                      }`}
                    />
                    <span>{item.label}</span>
                  </span>

                  {item.id === 'inventory' && resourceCount > 0 && (
                    <span className="rounded-full bg-brand-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-brand-500 dark:bg-brand-400/20 dark:text-brand-200">
                      {resourceCount}
                    </span>
                  )}

                  {item.id === 'learning-center' && (
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${
                        learningStatus?.enabled
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : 'bg-slate-200/80 text-slate-600 dark:bg-navy-900 dark:text-navy-200'
                      }`}
                    >
                      {learningStatus?.enabled ? 'LLM' : 'Docs'}
                    </span>
                  )}

                  {isActive && (
                    <span className="absolute right-0 top-1/2 h-7 w-1 -translate-y-1/2 rounded-l-lg bg-brand-500 dark:bg-brand-400" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Horizon Gradient Status Card */}
        <div className="relative mt-8 shrink-0 rounded-[20px] bg-gradient-to-br from-[#868CFF] via-[#432CF3] to-brand-500 px-4 pb-4 pt-9 text-white shadow-lg shadow-brand-500/25">
          <div className="absolute -top-6 left-1/2 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full border-4 border-white bg-gradient-to-b from-[#868CFF] to-brand-500 shadow-md dark:border-navy-800">
            {demoMode ? (
              <FlaskConical className="h-5 w-5 text-white" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-white" />
            )}
          </div>

          <div className="text-center">
            <div className="text-xs font-bold uppercase tracking-wider text-white/85">
              {demoMode ? 'Demo Sandbox' : 'Live AWS Connected'}
            </div>
            <div className="mt-1 font-mono text-sm font-bold text-white">
              {demoMode ? 'Simulated Fleet' : `Acct ${credentials?.accountId || 'AWS'}`}
            </div>
            <p className="mt-1 truncate text-[11px] text-white/80" title={credentials?.source || ''}>
              {demoMode ? 'Offline simulated telemetry' : credentials?.source || 'SDK Default Chain'}
            </p>
          </div>

          {dbStatus?.engine && (
            <div className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-white/15 px-2.5 py-1.5 font-mono text-[10px] text-white/95">
              <Database className="h-3 w-3 shrink-0" />
              <span>{dbStatus.engine}</span>
            </div>
          )}

          <button
            type="button"
            disabled={refreshing}
            onClick={onRefresh}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-white/20 py-2 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/30 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Syncing AWS...' : 'Sync AWS Now'}</span>
          </button>
        </div>
      </aside>
    </>
  );
}
