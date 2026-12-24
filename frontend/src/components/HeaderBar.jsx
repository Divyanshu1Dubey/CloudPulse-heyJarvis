import React, { useEffect, useRef, useState } from 'react';
import {
  RefreshCw,
  Download,
  Globe,
  Check,
  ShieldCheck,
  FlaskConical,
  ChevronDown,
  Search,
  Building2,
  Menu,
  Sun,
  Moon,
  Bell,
  Radar,
  LogOut,
} from 'lucide-react';
import { NAV_ITEMS } from './Sidebar.jsx';

export default function HeaderBar({
  onOpenSidebar,
  isDark = false,
  onToggleTheme,
  demoMode,
  credentials,
  modeSwitching,
  onToggleMode,
  availableRegions,
  selectedRegions,
  onChangeRegions,
  onDiscoverRegions,
  discoveringRegions = false,
  accountFilter,
  onChangeAccountFilter,
  availableEnvs,
  refreshing,
  backgroundSyncing = false,
  onRefresh,
  exporting,
  onExport,
  onOpenCommandPalette,
  activeView = 'command-center',
  onChangeView,
  events = [],
  onLogout,
}) {
  const [regionOpen, setRegionOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const regionRef = useRef(null);
  const exportRef = useRef(null);
  const accountRef = useRef(null);
  const notifRef = useRef(null);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (regionRef.current && !regionRef.current.contains(e.target)) setRegionOpen(false);
      if (exportRef.current && !exportRef.current.contains(e.target)) setExportOpen(false);
      if (accountRef.current && !accountRef.current.contains(e.target)) setAccountOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  function toggleRegion(region) {
    if (selectedRegions.includes(region)) {
      if (selectedRegions.length === 1) return;
      onChangeRegions(selectedRegions.filter((r) => r !== region));
    } else {
      onChangeRegions([...selectedRegions, region]);
    }
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeView) || NAV_ITEMS[0];
  const activeAccountLabel = demoMode
    ? 'Demo Org'
    : `Acct ${credentials?.accountId || 'AWS'}`;

  return (
    <header className="sticky top-3 z-30 flex flex-col gap-2.5 rounded-[20px] border border-slate-200/70 bg-white/85 px-5 py-3.5 backdrop-blur-xl shadow-horizon-sm dark:border-white/10 dark:bg-navy-900/85 dark:shadow-[0_14px_34px_rgba(2,6,23,0.38)]">
      {/* Row 1: Breadcrumb & Title on Left + Compact Horizon Pill on Right */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lightPrimary text-navy-700 transition hover:bg-slate-200/70 dark:bg-navy-800 dark:text-white dark:hover:bg-navy-700 xl:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-navy-200">
              <button
                type="button"
                onClick={() => onChangeView?.('command-center')}
                className="hover:underline"
              >
                CloudPulse
              </button>
              <span>/</span>
              <span className="truncate">{currentNav.breadcrumb}</span>
              {backgroundSyncing && !refreshing && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-brand-500 dark:bg-brand-400/15 dark:text-brand-200">
                  <RefreshCw className="h-2.5 w-2.5 animate-spin" />
                  Syncing live...
                </span>
              )}
            </div>
            <h1 className="whitespace-nowrap font-poppins text-xl font-bold tracking-tight text-navy-700 dark:text-white sm:text-[24px]">
              {currentNav.label}
            </h1>
          </div>
        </div>

        {/* Right: Primary Horizon Floating Pill (Search, Mode, Sync, Notifications, Export, Theme) */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-lightPrimary/90 p-1.5 dark:bg-navy-800 sm:rounded-full">
          {/* Search / Command Palette Trigger */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="flex h-9 min-w-[165px] items-center justify-between gap-2 rounded-full bg-white px-3.5 text-xs font-medium text-slate-500 shadow-sm transition hover:text-navy-700 dark:bg-navy-900 dark:text-navy-200 dark:hover:text-white"
            title="Open Command Palette (Ctrl+K)"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-navy-700 dark:text-white" />
              <span>Search...</span>
            </span>
            <kbd className="rounded-full bg-lightPrimary px-2 py-0.5 font-mono text-[10px] font-semibold text-navy-700 dark:bg-navy-700 dark:text-navy-100">
              Ctrl+K
            </kbd>
          </button>

          {/* Demo / Live AWS Mode Pill */}
          <div className="inline-flex h-9 items-center rounded-full bg-white p-1 shadow-sm dark:bg-navy-900">
            <button
              type="button"
              disabled={modeSwitching}
              onClick={() => onToggleMode(true)}
              className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition ${
                demoMode
                  ? 'bg-amber-50 text-aws-orange shadow-sm dark:bg-navy-700'
                  : 'text-slate-500 hover:text-navy-700 dark:text-navy-200 dark:hover:text-white'
              }`}
            >
              <FlaskConical className="h-3 w-3" />
              <span>Demo</span>
            </button>
            <button
              type="button"
              disabled={modeSwitching}
              onClick={() => onToggleMode(false)}
              className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition ${
                !demoMode
                  ? 'bg-brand-500 text-white shadow-sm dark:bg-brand-400'
                  : 'text-slate-500 hover:text-navy-700 dark:text-navy-200 dark:hover:text-white'
              }`}
            >
              <ShieldCheck className="h-3 w-3" />
              <span>{modeSwitching ? 'Checking...' : 'Live AWS'}</span>
            </button>
          </div>

          {/* Refresh / Sync */}
          <button
            type="button"
            disabled={refreshing}
            onClick={onRefresh}
            title="Sync Live AWS Resources, Costs & Budgets"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-navy-700 shadow-sm transition hover:bg-brand-500 hover:text-white disabled:opacity-50 dark:bg-navy-900 dark:text-white dark:hover:bg-brand-500"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden md:inline">{refreshing ? 'Syncing' : 'Sync'}</span>
          </button>

          {/* Notifications / Recent SSE Events Popover */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setAccountOpen(false);
                setRegionOpen(false);
                setExportOpen(false);
                setNotifOpen((v) => !v);
              }}
              title="Live SSE Activity"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-navy-700 shadow-sm transition hover:bg-slate-100 dark:bg-navy-900 dark:text-white dark:hover:bg-navy-700"
            >
              <Bell className="h-4 w-4" />
              {events.length > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-brand-500 dark:bg-brand-300" />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 z-50 mt-2 w-80 rounded-[20px] border border-slate-100 bg-white p-3.5 shadow-horizon dark:border-white/10 dark:bg-navy-800 dark:shadow-2xl">
                <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-white/10">
                  <span className="text-sm font-bold text-navy-700 dark:text-white">Live Events</span>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onChangeView?.('activity');
                    }}
                    className="text-xs font-semibold text-brand-500 hover:underline dark:text-brand-300"
                  >
                    View all
                  </button>
                </div>
                {events.length === 0 ? (
                  <p className="py-3 text-center text-xs text-slate-400 dark:text-navy-200">
                    No recent events recorded yet.
                  </p>
                ) : (
                  <div className="max-h-60 space-y-2 overflow-y-auto">
                    {events.slice(0, 5).map((ev, i) => (
                      <div
                        key={ev.id || i}
                        className="rounded-xl bg-lightPrimary px-3 py-2 text-xs dark:bg-navy-900"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-bold uppercase text-brand-500 dark:text-brand-300">
                            {ev.type || ev.event || 'stream'}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {ev.timestamp ? new Date(ev.timestamp).toLocaleTimeString() : ''}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-navy-700 dark:text-white">
                          {ev.message ||
                            (ev.resourceId
                              ? `${ev.resourceId} → ${ev.status || ev.product || ''}`
                              : ev.count !== undefined
                                ? `Synced ${ev.count} resources`
                                : ev.demoMode !== undefined
                                  ? `Mode: ${ev.demoMode ? 'Demo' : 'Live AWS'}`
                                  : 'Stream connected')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Export Dropdown */}
          <div className="relative" ref={exportRef}>
            <button
              type="button"
              disabled={exporting}
              onClick={() => {
                setAccountOpen(false);
                setRegionOpen(false);
                setNotifOpen(false);
                setExportOpen((v) => !v);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-500 px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-50 dark:bg-brand-400 dark:hover:bg-brand-300"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Export</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-80" />
            </button>

            {exportOpen && (
              <div className="absolute right-0 z-50 mt-2 w-44 rounded-[20px] border border-slate-100 bg-white p-2 shadow-horizon dark:border-white/10 dark:bg-navy-800 dark:shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    onExport('csv');
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium text-navy-700 transition hover:bg-lightPrimary dark:text-white dark:hover:bg-navy-700"
                >
                  <span>Export CSV</span>
                  <span className="font-mono text-[10px] text-slate-400">.csv</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    onExport('json');
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium text-navy-700 transition hover:bg-lightPrimary dark:text-white dark:hover:bg-navy-700"
                >
                  <span>Export JSON</span>
                  <span className="font-mono text-[10px] text-slate-400">.json</span>
                </button>
              </div>
            )}
          </div>

          {onLogout ? (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold text-navy-700 transition hover:bg-lightPrimary dark:border-white/10 dark:bg-navy-800 dark:text-white dark:hover:bg-navy-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          ) : null}

          {/* Light / Dark Mode Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            title={isDark ? 'Switch to Horizon Light Mode' : 'Switch to Horizon Dark Navy'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-navy-700 shadow-sm transition hover:bg-slate-100 dark:bg-navy-900 dark:text-white dark:hover:bg-navy-700"
          >
            {isDark ? <Sun className="h-4 w-4 text-aws-orange" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Row 2: Account Environment Scope + AWS Region Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-white/10">
        <div className="flex flex-wrap items-center gap-2">
          {/* Account & Environment Filter */}
          <div className="relative" ref={accountRef}>
            <button
              type="button"
              onClick={() => {
                setRegionOpen(false);
                setExportOpen(false);
                setNotifOpen(false);
                setAccountOpen((v) => !v);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200/80 bg-lightPrimary/70 px-3 text-xs font-semibold text-navy-700 transition hover:border-brand-300 dark:border-white/10 dark:bg-navy-800 dark:text-white"
            >
              <Building2 className="h-3.5 w-3.5 text-brand-500 dark:text-brand-300" />
              <span className="font-mono text-[11px]">{activeAccountLabel}</span>
              {accountFilter !== 'all' && (
                <span className="rounded-full bg-brand-500/15 px-1.5 py-0.5 font-mono text-[10px] text-brand-500 dark:text-brand-200">
                  {accountFilter}
                </span>
              )}
              <ChevronDown className="h-3.5 w-3.5 opacity-70" />
            </button>

            {accountOpen && (
              <div className="absolute left-0 z-50 mt-2 w-72 rounded-[20px] border border-slate-100 bg-white p-3 shadow-horizon dark:border-white/10 dark:bg-navy-800 dark:shadow-2xl">
                <div className="border-b border-slate-100 px-2 pb-2 dark:border-white/10">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-navy-200">
                    Account / Environment Scope
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] text-navy-700 dark:text-white">
                    {demoMode
                      ? 'Simulated Organization Sandbox'
                      : credentials?.source || 'SDK Default Credential Chain'}
                  </div>
                </div>
                <div className="mt-2 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeAccountFilter('all');
                      setAccountOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition hover:bg-lightPrimary dark:hover:bg-navy-700 ${
                      accountFilter === 'all' ? 'font-bold text-brand-500 dark:text-brand-300' : 'text-navy-700 dark:text-white'
                    }`}
                  >
                    <span>All Environments ({activeAccountLabel})</span>
                    {accountFilter === 'all' && <Check className="h-3.5 w-3.5" />}
                  </button>
                  {availableEnvs.map((envName) => (
                    <button
                      key={envName}
                      type="button"
                      onClick={() => {
                        onChangeAccountFilter(envName);
                        setAccountOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition hover:bg-lightPrimary dark:hover:bg-navy-700 ${
                        accountFilter === envName ? 'font-bold text-brand-500 dark:text-brand-300' : 'text-navy-700 dark:text-white'
                      }`}
                    >
                      <span className="font-mono">{envName}</span>
                      {accountFilter === envName && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Regions Dropdown */}
          <div className="relative" ref={regionRef}>
            <button
              type="button"
              onClick={() => {
                setAccountOpen(false);
                setExportOpen(false);
                setNotifOpen(false);
                setRegionOpen((v) => !v);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200/80 bg-lightPrimary/70 px-3 text-xs font-semibold text-navy-700 transition hover:border-brand-300 dark:border-white/10 dark:bg-navy-800 dark:text-white"
            >
              <Globe className="h-3.5 w-3.5 text-cyan-500" />
              <span className="font-mono text-[11px]">
                {selectedRegions.length === 1
                  ? selectedRegions[0]
                  : `Regions (${selectedRegions.length}/${availableRegions.length})`}
              </span>
              <ChevronDown className="h-3.5 w-3.5 opacity-70" />
            </button>

            {regionOpen && (
              <div className="absolute left-0 z-50 mt-2 w-72 rounded-[20px] border border-slate-100 bg-white p-3 shadow-horizon dark:border-white/10 dark:bg-navy-800 dark:shadow-2xl">
                <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-100 px-1 pb-2 dark:border-white/10">
                  <span className="text-xs font-bold text-navy-700 dark:text-white">AWS Regions</span>
                  <div className="flex items-center gap-2.5">
                    {onDiscoverRegions && (
                      <button
                        type="button"
                        disabled={discoveringRegions}
                        onClick={onDiscoverRegions}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-500 hover:underline disabled:opacity-50 dark:text-brand-300"
                      >
                        <Radar className={`h-3 w-3 ${discoveringRegions ? 'animate-spin' : ''}`} />
                        <span>{discoveringRegions ? 'Scanning...' : 'Auto-Detect'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onChangeRegions(availableRegions)}
                      className="text-[11px] font-bold text-aws-orange hover:underline"
                    >
                      Select All
                    </button>
                  </div>
                </div>
                <div className="max-h-60 space-y-1 overflow-y-auto">
                  {availableRegions.map((region) => {
                    const active = selectedRegions.includes(region);
                    return (
                      <button
                        key={region}
                        type="button"
                        onClick={() => toggleRegion(region)}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs text-navy-700 transition hover:bg-lightPrimary dark:text-white dark:hover:bg-navy-700"
                      >
                        <span className="font-mono">{region}</span>
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded border ${
                            active
                              ? 'border-brand-500 bg-brand-500 text-white'
                              : 'border-slate-300 dark:border-white/20'
                          }`}
                        >
                          {active && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="hidden items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-navy-200 sm:flex">
          <span>
            {demoMode
              ? 'Demo sandbox · simulated metrics'
              : credentials?.source || 'SDK credential chain'}
          </span>
        </div>
      </div>
    </header>
  );
}
