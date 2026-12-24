import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FlaskConical,
  RefreshCw,
  Terminal,
  X,
} from 'lucide-react';
import {
  discoverActiveRegions,
  fetchCosts,
  fetchDashboard,
  fetchInsights,
  fetchProducts,
  fetchRecentEvents,
  reassignResourceProduct,
  setAppMode,
  logout,
  syncAll,
  triggerResourceAction,
} from './api/client.js';
import { useCloudPulseStream } from './hooks/useCloudPulseStream.js';
import { downloadExport } from './utils/exportUtils.js';
import Sidebar from './components/Sidebar.jsx';
import HeaderBar from './components/HeaderBar.jsx';
import KpiCards from './components/KpiCards.jsx';
import ProductPortfolioCards, {
  PRODUCT_ORDER,
} from './components/ProductPortfolioCards.jsx';
import CostCharts from './components/CostCharts.jsx';
import ResourceTable from './components/ResourceTable.jsx';
import AiInsightsPanel from './components/AiInsightsPanel.jsx';
import AwsLearningCenter from './components/AwsLearningCenter.jsx';
import DatabaseActivityPanel from './components/DatabaseActivityPanel.jsx';
import ResourceDrawer from './components/ResourceDrawer.jsx';
import ActionModal from './components/ActionModal.jsx';
import CommandPalette from './components/CommandPalette.jsx';

function getResourceEnv(r) {
  const raw =
    r?.tags?.Environment ||
    r?.tags?.Env ||
    r?.tags?.Stage ||
    r?.env ||
    r?.environment ||
    '';
  return String(raw).trim();
}

function extractSsoProfile(credentials) {
  const src = String(credentials?.source || '');
  const match = src.match(/AWS Profile \(([^·)]+)/i);
  return match ? match[1].trim() : '';
}

function isSsoErrorMessage(msg = '') {
  return /sso|token|expired|unauthorized|re-authenticate|login/i.test(String(msg));
}

export default function App() {
  const [isDark, setIsDark] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('cloudpulse-theme') === 'dark';
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeView, setActiveView] = useState('command-center');

  const [demoMode, setDemoMode] = useState(true);
  const [credentials, setCredentials] = useState(null);
  const [availableRegions, setAvailableRegions] = useState([
    'us-east-2',
    'us-east-1',
    'us-west-2',
    'eu-west-1',
    'ap-south-1',
  ]);
  const [selectedRegions, setSelectedRegions] = useState(['us-east-2']);

  const [resources, setResources] = useState([]);
  const [productSummary, setProductSummary] = useState(null);
  const [costs, setCosts] = useState(null);
  const [insights, setInsights] = useState(null);
  const [learningStatus, setLearningStatus] = useState(null);
  const [dbStatus, setDbStatus] = useState(null);
  const [events, setEvents] = useState([]);

  const [accountFilter, setAccountFilter] = useState('all');
  const [productFilter, setProductFilter] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [regionFilter, setRegionFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [quickFilter, setQuickFilter] = useState(null);
  const [excludeCredits, setExcludeCredits] = useState(true);

  const [bootstrapping, setBootstrapping] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [backgroundSyncing, setBackgroundSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [refreshingCosts, setRefreshingCosts] = useState(false);
  const [modeSwitching, setModeSwitching] = useState(false);
  const [discoveringRegions, setDiscoveringRegions] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [inspectedResource, setInspectedResource] = useState(null);
  const [actionModal, setActionModal] = useState(null);
  const [actionSubmitting, setActionSubmitting] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  const [banner, setBanner] = useState(null);
  const [copiedSsoCmd, setCopiedSsoCmd] = useState(false);
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('cloudpulse-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('cloudpulse-theme', 'light');
    }
  }, [isDark]);

  const handleToggleTheme = useCallback(() => {
    setIsDark((prev) => !prev);
  }, []);

  const pushToast = useCallback((message, tone = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const pushEvent = useCallback((ev) => {
    setEvents((prev) => [ev, ...prev].slice(0, 120));
  }, []);

  const refreshDataBundle = useCallback(
    async ({ regions, excludeCreds = excludeCredits, forceRefresh = false } = {}) => {
      const targetRegions =
        regions && regions.length > 0 ? regions : selectedRegions;

      const [dashResult, evtResult] = await Promise.allSettled([
        fetchDashboard({
          regions: targetRegions,
          excludeCredits: excludeCreds,
          refresh: forceRefresh,
        }),
        fetchRecentEvents(),
      ]);

      if (dashResult.status === 'fulfilled') {
        const dash = dashResult.value;
        setDemoMode(Boolean(dash.demoMode));
        setCredentials(dash.credentials || null);
        if (dash.learningCenterLlm) setLearningStatus(dash.learningCenterLlm);
        if (dash.db) setDbStatus(dash.db);
        if (dash.availableRegions?.length) setAvailableRegions(dash.availableRegions);
        if (Array.isArray(dash.resources)) {
          setResources(dash.resources);
          setInspectedResource((curr) =>
            curr ? dash.resources.find((item) => item.id === curr.id) || curr : null
          );
        }
        if (dash.productSummary) setProductSummary(dash.productSummary);
        if (dash.costs) setCosts(dash.costs);
        if (dash.insights) setInsights(dash.insights);
        if (dash.syncedAt) setLastSyncedAt(dash.syncedAt);
      }

      if (evtResult.status === 'fulfilled' && Array.isArray(evtResult.value?.events)) {
        setEvents(evtResult.value.events);
      }
    },
    [excludeCredits, selectedRegions]
  );

  const bootstrap = useCallback(async () => {
    setBootstrapping(true);
    try {
      const dash = await fetchDashboard({ excludeCredits: true, refresh: false });
      setDemoMode(Boolean(dash.demoMode));
      setCredentials(dash.credentials || null);
      if (dash.learningCenterLlm) setLearningStatus(dash.learningCenterLlm);
      if (dash.db) setDbStatus(dash.db);

      const avail =
        dash.availableRegions?.length > 0
          ? dash.availableRegions
          : availableRegions;
      setAvailableRegions(avail);

      const initialRegions =
        dash.defaultRegions?.length > 0
          ? dash.defaultRegions
          : [avail[0] || 'us-east-2'];
      setSelectedRegions(initialRegions);

      if (Array.isArray(dash.resources)) setResources(dash.resources);
      if (dash.productSummary) setProductSummary(dash.productSummary);
      if (dash.costs) setCosts(dash.costs);
      if (dash.insights) setInsights(dash.insights);
      if (dash.syncedAt) setLastSyncedAt(dash.syncedAt);

      fetchRecentEvents()
        .then((evtRes) => {
          if (Array.isArray(evtRes?.events)) setEvents(evtRes.events);
        })
        .catch(() => {});

      if (!dash.demoMode && dash.credentials && !dash.credentials.detected) {
        setBanner({
          tone: 'amber',
          ssoExpired: isSsoErrorMessage(dash.credentials.error),
          profile: extractSsoProfile(dash.credentials),
          message:
            dash.credentials.error ||
            'AWS credentials could not be validated. Run aws sso login or switch to Demo Mode.',
        });
      } else {
        setBanner(null);
      }

      // When initial load served cached DB state in Live AWS mode, quietly refresh live AWS telemetry in the background
      if (dash.fromDbCache && !dash.demoMode && dash.credentials?.detected) {
        setBackgroundSyncing(true);
        syncAll({
          regions: initialRegions,
          excludeCredits: true,
          discoverRegions: false,
        })
          .then((live) => {
            if (Array.isArray(live.resources)) setResources(live.resources);
            if (live.productSummary) setProductSummary(live.productSummary);
            if (live.costs) setCosts(live.costs);
            if (live.insights) setInsights(live.insights);
            if (live.db) setDbStatus(live.db);
            if (live.credentials) setCredentials(live.credentials);
            if (live.syncedAt) setLastSyncedAt(live.syncedAt);
          })
          .catch(() => {})
          .finally(() => setBackgroundSyncing(false));
      }
    } catch (err) {
      setBanner({
        tone: 'rose',
        message: err.message || 'Unable to connect to CloudPulse backend API.',
      });
    } finally {
      setBootstrapping(false);
    }
  }, []);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const { sseStatus, secondsAgo } = useCloudPulseStream({
    onConnected: (payload) => {
      pushEvent({
        id: `sse-conn-${Date.now()}`,
        type: 'connected',
        message: payload?.message || 'Connected to CloudPulse SSE telemetry stream',
        timestamp: payload?.timestamp || new Date().toISOString(),
      });
    },
    onResourceUpdated: (payload) => {
      if (payload?.resource) {
        setResources((prev) => {
          const exists = prev.some((r) => r.id === payload.resource.id);
          return exists
            ? prev.map((r) => (r.id === payload.resource.id ? payload.resource : r))
            : prev;
        });
        setInspectedResource((curr) =>
          curr?.id === payload.resource.id ? payload.resource : curr
        );
      }
      pushEvent({
        id: `sse-res-${Date.now()}`,
        type: 'resource_updated',
        resourceId: payload?.resourceId,
        status: payload?.status,
        region: payload?.region,
        message: `${payload?.service?.toUpperCase() || 'AWS'} ${payload?.resourceId || ''} → ${
          payload?.status || payload?.product || payload?.action || 'updated'
        }`,
        timestamp: new Date().toISOString(),
      });
    },
    onInventorySynced: (payload) => {
      pushEvent({
        id: `sse-sync-${Date.now()}`,
        type: 'inventory_synced',
        region: Array.isArray(payload?.regions) ? payload.regions.join(', ') : '',
        message: `Synced ${payload?.count ?? 0} AWS resource(s)`,
        timestamp: payload?.syncedAt || new Date().toISOString(),
      });
    },
    onModeChanged: (payload) => {
      pushEvent({
        id: `sse-mode-${Date.now()}`,
        type: 'mode_changed',
        message: `Switched to ${payload?.demoMode ? 'Demo Simulation' : 'Live AWS'} mode`,
        timestamp: new Date().toISOString(),
      });
    },
  });

  const handleFullSync = useCallback(async () => {
    setRefreshing(true);
    try {
      const result = await syncAll({
        regions: selectedRegions,
        excludeCredits,
        discoverRegions: false,
      });
      if (Array.isArray(result.resources)) setResources(result.resources);
      if (result.productSummary) setProductSummary(result.productSummary);
      if (result.costs) setCosts(result.costs);
      if (result.insights) setInsights(result.insights);
      if (result.db) setDbStatus(result.db);
      if (result.credentials) setCredentials(result.credentials);
      if (result.syncedAt) setLastSyncedAt(result.syncedAt);
      setBanner(null);

      pushToast(
        `Synced ${result.resources?.length ?? 0} resource(s) across ${
          result.regionsScanned?.length || selectedRegions.length
        } region(s).`,
        'success'
      );
    } catch (err) {
      pushToast(err.message || 'Sync failed.', 'error');
    } finally {
      setRefreshing(false);
    }
  }, [selectedRegions, excludeCredits, pushToast]);

  const handleForceRefreshCosts = useCallback(async () => {
    setRefreshingCosts(true);
    try {
      const [nextCosts, nextProducts, nextInsights] = await Promise.all([
        fetchCosts({ forceRefresh: true, excludeCredits }),
        fetchProducts({
          regions: selectedRegions,
          excludeCredits,
          forceRefresh: true,
        }),
        fetchInsights({
          regions: selectedRegions,
          excludeCredits,
          forceRefresh: true,
        }),
      ]);
      setCosts(nextCosts);
      setProductSummary(nextProducts);
      setInsights(nextInsights);
      pushToast('Billing & Cost Explorer cache refreshed.', 'success');
    } catch (err) {
      pushToast(err.message || 'Cost refresh failed.', 'error');
    } finally {
      setRefreshingCosts(false);
    }
  }, [excludeCredits, selectedRegions, pushToast]);

  const handleDiscoverRegions = useCallback(async () => {
    setDiscoveringRegions(true);
    try {
      const data = await discoverActiveRegions();
      const active =
        data.activeRegions?.length > 0 ? data.activeRegions : selectedRegions;
      const mergedAvailable = Array.from(
        new Set([...(data.availableRegions || []), ...availableRegions, ...active])
      );
      setAvailableRegions(mergedAvailable);
      setSelectedRegions(active);
      await refreshDataBundle({ regions: active });
      pushToast(`Auto-detected ${active.length} active region(s).`, 'success');
    } catch (err) {
      pushToast(err.message || 'Region auto-detection failed.', 'error');
    } finally {
      setDiscoveringRegions(false);
    }
  }, [availableRegions, selectedRegions, refreshDataBundle, pushToast]);

  const handleToggleMode = useCallback(
    async (nextDemoMode) => {
      const targetDemo =
        typeof nextDemoMode === 'boolean' ? nextDemoMode : !demoMode;
      setModeSwitching(true);
      try {
        const res = await setAppMode(targetDemo);
        setDemoMode(Boolean(res.demoMode));
        setCredentials(res.credentials || null);
        setAccountFilter('all');
        setProductFilter('all');
        setServiceFilter('all');
        setStatusFilter('all');
        setRegionFilter('all');
        setBanner(null);
        await refreshDataBundle({ regions: selectedRegions, forceRefresh: true });
        pushToast(
          res.demoMode
            ? 'Switched to Demo Simulation mode.'
            : `Connected Live AWS (${res.credentials?.accountId || 'verified'}).`,
          'success'
        );
      } catch (err) {
        const creds = err.data?.credentials || credentials;
        setBanner({
          tone: 'amber',
          ssoExpired: isSsoErrorMessage(err.message || creds?.error),
          profile: extractSsoProfile(creds),
          message: err.message || 'Unable to switch to Live AWS mode.',
        });
        pushToast(err.message || 'Mode switch failed.', 'error');
      } finally {
        setModeSwitching(false);
      }
    },
    [demoMode, credentials, selectedRegions, refreshDataBundle, pushToast]
  );

  const handleChangeRegions = useCallback(
    async (nextRegions) => {
      setSelectedRegions(nextRegions);
      await refreshDataBundle({ regions: nextRegions });
    },
    [refreshDataBundle]
  );

  const handleToggleExcludeCredits = useCallback(
    async (nextExcludeCredits) => {
      setExcludeCredits(nextExcludeCredits);
      await refreshDataBundle({
        regions: selectedRegions,
        excludeCreds: nextExcludeCredits,
        forceRefresh: true,
      });
    },
    [selectedRegions, refreshDataBundle]
  );

  const handleReassignProduct = useCallback(
    async (idOrResource, newProduct) => {
      const target =
        typeof idOrResource === 'object' && idOrResource !== null
          ? idOrResource
          : resources.find((r) => r.id === idOrResource) || inspectedResource;
      if (!target) return;

      try {
        const res = await reassignResourceProduct({
          service: target.service,
          id: target.id,
          product: newProduct,
          region: target.region,
        });
        if (res.resource) {
          setResources((prev) =>
            prev.map((r) => (r.id === res.resource.id ? res.resource : r))
          );
          setInspectedResource((curr) =>
            curr?.id === res.resource.id ? res.resource : curr
          );
        }
        const [nextProducts, nextInsights] = await Promise.all([
          fetchProducts({ regions: selectedRegions, excludeCredits }),
          fetchInsights({ regions: selectedRegions, excludeCredits }),
        ]);
        setProductSummary(nextProducts);
        setInsights(nextInsights);

        pushToast(
          res.awsTagWarning
            ? `Reassigned ${target.name || target.id} to ${res.product} locally (${res.awsTagWarning}).`
            : `Assigned ${target.name || target.id} to ${res.product}.`,
          res.awsTagWarning ? 'info' : 'success'
        );
      } catch (err) {
        pushToast(err.message || 'Workload reassignment failed.', 'error');
      }
    },
    [resources, inspectedResource, selectedRegions, excludeCredits, pushToast]
  );

  const handleConfirmAction = useCallback(
    async (actionArg, resourceArg) => {
      const action = actionArg || actionModal?.action;
      const target = resourceArg || actionModal?.resource;
      if (!action || !target) return;

      setActionSubmitting(true);
      try {
        const res = await triggerResourceAction({
          service: target.service,
          id: target.id,
          action,
          region: target.region,
        });
        if (res.resource) {
          setResources((prev) =>
            prev.map((r) => (r.id === res.resource.id ? res.resource : r))
          );
          setInspectedResource((curr) =>
            curr?.id === res.resource.id ? res.resource : curr
          );
        }
        setActionModal(null);
        pushToast(
          `${action.toUpperCase()} accepted for ${target.name || target.id}.`,
          'success'
        );
      } catch (err) {
        pushToast(err.message || `Failed to ${action} resource.`, 'error');
      } finally {
        setActionSubmitting(false);
      }
    },
    [actionModal, pushToast]
  );

  const handleExport = useCallback(
    async (format) => {
      setExporting(true);
      try {
        await downloadExport({
          format,
          regions: regionFilter !== 'all' ? [regionFilter] : selectedRegions,
          services: serviceFilter !== 'all' ? [serviceFilter] : [],
          product: productFilter,
          search: searchQuery,
          status: statusFilter,
        });
        pushToast(`Exported telemetry report (${format.toUpperCase()}).`, 'success');
      } catch (err) {
        pushToast(err.message || 'Export failed.', 'error');
      } finally {
        setExporting(false);
      }
    },
    [
      regionFilter,
      selectedRegions,
      serviceFilter,
      productFilter,
      searchQuery,
      statusFilter,
      pushToast,
    ]
  );

  const availableEnvs = useMemo(() => {
    const envs = new Set();
    for (const r of resources) {
      const env = getResourceEnv(r);
      if (env) envs.add(env);
    }
    return Array.from(envs).sort();
  }, [resources]);

  const scopedResources = useMemo(() => {
    if (!accountFilter || accountFilter === 'all') return resources;
    const wanted = accountFilter.toLowerCase();
    return resources.filter((r) => getResourceEnv(r).toLowerCase() === wanted);
  }, [resources, accountFilter]);

  const availableWorkloads = useMemo(() => {
    if (productSummary?.products?.length > 0) {
      return productSummary.products.map((p) => p.product || p.name).filter(Boolean);
    }
    return PRODUCT_ORDER;
  }, [productSummary]);

  const ssoCommand = banner?.profile
    ? `aws sso login --profile ${banner.profile}`
    : 'aws sso login';

  return (
    <div className="min-h-screen bg-lightPrimary text-navy-700 transition-colors duration-200 dark:bg-navy-900 dark:text-white">
      {/* Horizon Fixed Sidebar */}
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeView={activeView}
        onChangeView={(view) => {
          setActiveView(view);
          setSidebarOpen(false);
        }}
        demoMode={demoMode}
        credentials={credentials}
        sseStatus={sseStatus}
        secondsAgo={secondsAgo}
        resourceCount={scopedResources.length}
        learningStatus={learningStatus}
        dbStatus={dbStatus}
        refreshing={refreshing}
        onRefresh={handleFullSync}
      />

      {/* Main Content Shell */}
      <div className="min-h-screen xl:pl-[268px]">
        <div className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6">
          <HeaderBar
            onOpenSidebar={() => setSidebarOpen(true)}
            isDark={isDark}
            onToggleTheme={handleToggleTheme}
            demoMode={demoMode}
            credentials={credentials}
            modeSwitching={modeSwitching}
            onToggleMode={handleToggleMode}
            availableRegions={availableRegions}
            selectedRegions={selectedRegions}
            onChangeRegions={handleChangeRegions}
            onDiscoverRegions={handleDiscoverRegions}
            discoveringRegions={discoveringRegions}
            accountFilter={accountFilter}
            onChangeAccountFilter={setAccountFilter}
            availableEnvs={availableEnvs}
            refreshing={refreshing}
            backgroundSyncing={backgroundSyncing}
            onRefresh={handleFullSync}
            exporting={exporting}
            onExport={handleExport}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            activeView={activeView}
            onChangeView={setActiveView}
            events={events}
            onLogout={async () => {
              try {
                await logout();
              } finally {
                window.location.reload();
              }
            }}
          />

          {/* Connection / SSO Alert Banner */}
          {banner && (
            <div
              className={`mt-5 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                banner.tone === 'rose'
                  ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'
                  : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200'
              }`}
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="text-xs font-extrabold">
                    {banner.ssoExpired
                      ? 'AWS SSO Session Needs Refresh'
                      : 'AWS Connectivity Notice'}
                  </p>
                  <p className="mt-0.5 text-xs opacity-90">{banner.message}</p>
                  {banner.ssoExpired && (
                    <div className="mt-2 inline-flex items-center gap-2 rounded-xl bg-navy-900 px-3 py-1.5 font-mono text-[11px] text-amber-200">
                      <Terminal className="h-3.5 w-3.5 shrink-0" />
                      <span>{ssoCommand}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {banner.ssoExpired && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(ssoCommand).catch(() => {});
                      setCopiedSsoCmd(true);
                      setTimeout(() => setCopiedSsoCmd(false), 1500);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-navy-700 shadow-sm dark:bg-navy-800 dark:text-white"
                  >
                    {copiedSsoCmd ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedSsoCmd ? 'Copied CLI' : 'Copy CLI'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={bootstrap}
                  className="inline-flex items-center gap-1 rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-brand-600 dark:bg-brand-400"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry
                </button>
                {!demoMode && (
                  <button
                    type="button"
                    onClick={() => handleToggleMode(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-800 dark:border-white/15 dark:bg-navy-800 dark:text-amber-200"
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    Demo Mode
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setBanner(null)}
                  className="rounded-lg p-1 opacity-70 hover:opacity-100"
                  aria-label="Dismiss alert"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Routed Horizon Main Dashboard */}
          <main className="mt-5 space-y-5 pb-10">
            {activeView === 'command-center' && (
              <>
                <KpiCards
                  costs={costs}
                  resources={scopedResources}
                  selectedRegions={selectedRegions}
                  refreshingCosts={refreshingCosts}
                  onForceRefreshCosts={handleForceRefreshCosts}
                  lastSyncedAt={lastSyncedAt}
                  backgroundSyncing={backgroundSyncing}
                />

                <ProductPortfolioCards
                  productSummary={productSummary}
                  selectedProduct={productFilter}
                  onSelectProduct={(prod) =>
                    setProductFilter((prev) => (prev === prod ? 'all' : prod))
                  }
                />

                <CostCharts
                  costs={costs}
                  insights={insights}
                  resources={scopedResources}
                  productSummary={productSummary}
                  selectedProduct={productFilter}
                  onSelectProduct={(prod) =>
                    setProductFilter((prev) => (prev === prod ? 'all' : prod))
                  }
                  excludeCredits={excludeCredits}
                  onToggleExcludeCredits={handleToggleExcludeCredits}
                  activeServiceFilter={serviceFilter}
                  onSelectServiceFilter={(svc) =>
                    setServiceFilter((prev) => (prev === svc ? 'all' : svc))
                  }
                  isDark={isDark}
                />

                <ResourceTable
                  resources={scopedResources}
                  loading={bootstrapping || refreshing}
                  availableWorkloads={availableWorkloads}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  productFilter={productFilter}
                  onProductFilterChange={setProductFilter}
                  serviceFilter={serviceFilter}
                  onServiceFilterChange={setServiceFilter}
                  statusFilter={statusFilter}
                  onStatusFilterChange={setStatusFilter}
                  regionFilter={regionFilter}
                  onRegionFilterChange={setRegionFilter}
                  quickFilter={quickFilter}
                  onQuickFilterChange={setQuickFilter}
                  onOpenActionModal={(action, res) =>
                    setActionModal({ action, resource: res })
                  }
                  onInspectResource={setInspectedResource}
                  onReassignProduct={handleReassignProduct}
                />

                <AiInsightsPanel
                  insights={insights}
                  resources={scopedResources}
                  selectedRegions={selectedRegions}
                  excludeCredits={excludeCredits}
                  onInspectResource={setInspectedResource}
                />
              </>
            )}

            {activeView === 'inventory' && (
              <>
                <KpiCards
                  costs={costs}
                  resources={scopedResources}
                  selectedRegions={selectedRegions}
                  refreshingCosts={refreshingCosts}
                  onForceRefreshCosts={handleForceRefreshCosts}
                  lastSyncedAt={lastSyncedAt}
                  backgroundSyncing={backgroundSyncing}
                />

                <ProductPortfolioCards
                  productSummary={productSummary}
                  selectedProduct={productFilter}
                  onSelectProduct={(prod) =>
                    setProductFilter((prev) => (prev === prod ? 'all' : prod))
                  }
                />

                <ResourceTable
                  resources={scopedResources}
                  loading={bootstrapping || refreshing}
                  availableWorkloads={availableWorkloads}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  productFilter={productFilter}
                  onProductFilterChange={setProductFilter}
                  serviceFilter={serviceFilter}
                  onServiceFilterChange={setServiceFilter}
                  statusFilter={statusFilter}
                  onStatusFilterChange={setStatusFilter}
                  regionFilter={regionFilter}
                  onRegionFilterChange={setRegionFilter}
                  quickFilter={quickFilter}
                  onQuickFilterChange={setQuickFilter}
                  onOpenActionModal={(action, res) =>
                    setActionModal({ action, resource: res })
                  }
                  onInspectResource={setInspectedResource}
                  onReassignProduct={handleReassignProduct}
                />
              </>
            )}

            {activeView === 'finops' && (
              <>
                <KpiCards
                  costs={costs}
                  resources={scopedResources}
                  selectedRegions={selectedRegions}
                  refreshingCosts={refreshingCosts}
                  onForceRefreshCosts={handleForceRefreshCosts}
                  lastSyncedAt={lastSyncedAt}
                  backgroundSyncing={backgroundSyncing}
                />

                <CostCharts
                  costs={costs}
                  insights={insights}
                  resources={scopedResources}
                  productSummary={productSummary}
                  selectedProduct={productFilter}
                  onSelectProduct={(prod) =>
                    setProductFilter((prev) => (prev === prod ? 'all' : prod))
                  }
                  excludeCredits={excludeCredits}
                  onToggleExcludeCredits={handleToggleExcludeCredits}
                  activeServiceFilter={serviceFilter}
                  onSelectServiceFilter={(svc) =>
                    setServiceFilter((prev) => (prev === svc ? 'all' : svc))
                  }
                  isDark={isDark}
                />

                <AiInsightsPanel
                  insights={insights}
                  resources={scopedResources}
                  selectedRegions={selectedRegions}
                  excludeCredits={excludeCredits}
                  onInspectResource={setInspectedResource}
                />
              </>
            )}

            {activeView === 'learning-center' && (
              <AwsLearningCenter
                initialStatus={learningStatus}
                onStatusChange={setLearningStatus}
              />
            )}

            {activeView === 'activity' && (
              <DatabaseActivityPanel
                dbStatus={dbStatus}
                events={events}
                onClearEvents={() => setEvents([])}
                onRefresh={handleFullSync}
                refreshing={refreshing}
              />
            )}
          </main>
        </div>
      </div>

      {/* Resource Slide-Over Drawer */}
      <ResourceDrawer
        resource={inspectedResource}
        demoMode={demoMode}
        events={events}
        availableWorkloads={availableWorkloads}
        onClose={() => setInspectedResource(null)}
        onOpenActionModal={(action, res) =>
          setActionModal({ action, resource: res })
        }
        onReassignProduct={handleReassignProduct}
      />

      {/* EC2 Action Confirmation Modal */}
      <ActionModal
        modalState={actionModal}
        demoMode={demoMode}
        submitting={actionSubmitting}
        onClose={() => setActionModal(null)}
        onConfirm={handleConfirmAction}
      />

      {/* Ctrl+K Command Palette */}
      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        resources={scopedResources}
        demoMode={demoMode}
        onInspectResource={setInspectedResource}
        onFilterService={(svc) => {
          setServiceFilter(svc);
          if (activeView !== 'command-center' && activeView !== 'inventory') {
            setActiveView('inventory');
          }
        }}
        onToggleMode={() => handleToggleMode(!demoMode)}
        onRefresh={handleFullSync}
        onExport={handleExport}
        onJumpToAi={() => {
          setActiveView('finops');
          setTimeout(() => {
            document
              .getElementById('ai-copilot')
              ?.scrollIntoView({ behavior: 'smooth' });
          }, 80);
        }}
        onOpenLearningCenter={() => setActiveView('learning-center')}
        onSelectProduct={(prod) => {
          setProductFilter(prod);
          if (activeView !== 'command-center' && activeView !== 'inventory') {
            setActiveView('inventory');
          }
        }}
        availableWorkloads={availableWorkloads}
        groupingMode={
          productSummary?.groupingMode || (demoMode ? 'predixion' : 'workload')
        }
      />

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-[80] flex max-w-sm flex-col gap-2">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`hz-card flex items-center gap-2.5 border px-4 py-3 text-xs font-bold ${
                toast.tone === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-navy-800 dark:text-rose-300'
                  : toast.tone === 'success'
                    ? 'border-emerald-200 bg-white text-navy-700 dark:border-emerald-500/30 dark:bg-navy-800 dark:text-white'
                    : 'border-slate-200 bg-white text-navy-700 dark:border-white/10 dark:bg-navy-800 dark:text-white'
              }`}
            >
              {toast.tone === 'error' ? (
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              )}
              <span className="flex-1">{toast.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
