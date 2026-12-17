import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Download,
  Layers,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  ToggleLeft,
  X,
} from 'lucide-react';
import { StatusBadge, SERVICE_META } from './ResourceTable.jsx';
import { getWorkloadTheme } from './ProductPortfolioCards.jsx';

export default function CommandPalette({
  open,
  onClose,
  resources = [],
  demoMode,
  onInspectResource,
  onFilterService,
  onToggleMode,
  onRefresh,
  onExport,
  onJumpToAi,
  onOpenLearningCenter,
  onSelectProduct,
  availableWorkloads = ['LeadX', 'Voiz', 'Kollect', 'Extras'],
  groupingMode = 'predixion',
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [];

    const commands = [
      {
        id: 'cmd-sync',
        group: 'Quick Actions',
        label: demoMode ? 'Refresh Demo Simulation State' : 'Sync Live AWS Fleet & Costs',
        subtitle: 'Runs full discovery, AWS Cost Explorer & Budgets sync',
        icon: RefreshCw,
        run: () => onRefresh?.(),
      },
      {
        id: 'cmd-mode',
        group: 'Quick Actions',
        label: demoMode ? 'Switch to Live AWS Mode' : 'Switch to Demo Simulation Mode',
        subtitle: demoMode ? 'Connect via local AWS credentials/SSO' : 'Explore sample multi-product topology',
        icon: ToggleLeft,
        run: () => onToggleMode?.(),
      },
      {
        id: 'cmd-ai',
        group: 'Quick Actions',
        label: 'Open AI FinOps Copilot',
        subtitle: 'Ask optimization & cloud spend questions',
        icon: Sparkles,
        run: () => onJumpToAi?.(),
      },
      {
        id: 'cmd-learn',
        group: 'Quick Actions',
        label: 'Open AWS Cloud Learning Center',
        subtitle: 'Browse offline AWS guides & ask gated LLM doubts',
        icon: BookOpen,
        run: () => onOpenLearningCenter?.(),
      },
      {
        id: 'cmd-csv',
        group: 'Quick Actions',
        label: 'Export Fleet Inventory as CSV',
        subtitle: 'Download spreadsheet report of current resources',
        icon: Download,
        run: () => onExport?.('csv'),
      },
      {
        id: 'cmd-json',
        group: 'Quick Actions',
        label: 'Export Telemetry Snapshot as JSON',
        subtitle: 'Download structured cost + inventory JSON payload',
        icon: Download,
        run: () => onExport?.('json'),
      },
    ];

    for (const cmd of commands) {
      if (!q || cmd.label.toLowerCase().includes(q) || cmd.subtitle.toLowerCase().includes(q)) {
        list.push(cmd);
      }
    }

    const workloads =
      Array.isArray(availableWorkloads) && availableWorkloads.length > 0
        ? availableWorkloads
        : ['LeadX', 'Voiz', 'Kollect', 'Extras'];

    for (const wl of workloads) {
      const label =
        groupingMode === 'workload'
          ? `Filter Workload: ${wl}`
          : `Filter Product: ${wl}`;
      if (!q || wl.toLowerCase().includes(q) || label.toLowerCase().includes(q)) {
        const theme = getWorkloadTheme(wl);
        list.push({
          id: `wl-${wl}`,
          group: groupingMode === 'workload' ? 'Workloads' : 'Products',
          label: wl,
          subtitle: 'Filter inventory & cost charts',
          dotColor: theme.hex || '#422AFB',
          icon: Layers,
          run: () => onSelectProduct?.(wl),
        });
      }
    }

    const svcSet = new Set();
    for (const r of resources) {
      if (r.service) svcSet.add(String(r.service).toLowerCase());
    }
    for (const svc of Array.from(svcSet).sort()) {
      const meta = SERVICE_META[svc] || { label: svc.toUpperCase(), icon: Server };
      if (!q || svc.includes(q) || meta.label.toLowerCase().includes(q)) {
        list.push({
          id: `svc-${svc}`,
          group: 'AWS Services',
          label: meta.label,
          subtitle: `Filter table to ${svc.toUpperCase()} resources`,
          icon: meta.icon || Server,
          run: () => onFilterService?.(svc),
        });
      }
    }

    const matchedResources = resources
      .filter((r) => {
        if (!q) return true;
        return [r.name, r.id, r.service, r.region, r.product, r.workload, r.privateIp, r.publicIp]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .slice(0, q ? 12 : 6);

    for (const r of matchedResources) {
      const svcKey = String(r.service || '').toLowerCase();
      const meta = SERVICE_META[svcKey] || { shortLabel: svcKey.toUpperCase(), icon: Server };
      list.push({
        id: `res-${r.id}`,
        group: 'Resources',
        label: r.name || r.id,
        subtitle: `${meta.shortLabel} · ${r.region || 'global'} · ${r.id}`,
        status: r.status,
        icon: meta.icon || Server,
        run: () => onInspectResource?.(r),
      });
    }

    return list;
  }, [
    query,
    demoMode,
    resources,
    availableWorkloads,
    groupingMode,
    onRefresh,
    onToggleMode,
    onJumpToAi,
    onOpenLearningCenter,
    onExport,
    onSelectProduct,
    onFilterService,
    onInspectResource,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          items.length ? (prev - 1 + items.length) % items.length : 0
        );
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].run();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, items, activeIndex, onClose]);

  if (!open) return null;

  let currentGroup = null;

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh]">
      <div
        className="fixed inset-0 bg-navy-900/60 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="hz-card relative z-10 w-full max-w-xl overflow-hidden">
        <div className="flex items-center gap-3 border-b border-slate-200/80 px-4 py-3.5 dark:border-white/10">
          <Search className="h-4 w-4 shrink-0 text-brand-500 dark:text-brand-300" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a resource, workload, AWS service, or command..."
            className="w-full bg-transparent text-sm font-medium text-navy-700 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-navy-200"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-lightPrimary hover:text-navy-700 dark:hover:bg-navy-700 dark:hover:text-white"
            aria-label="Close command palette"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-2.5">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-navy-200">
              No matching commands, services, or AWS resources found.
            </div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon || Server;
              const isSelected = idx === activeIndex;
              const showGroup = item.group !== currentGroup;
              currentGroup = item.group;

              return (
                <div key={item.id}>
                  {showGroup && (
                    <div className="px-2.5 pb-1 pt-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-navy-200">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      item.run();
                      onClose?.();
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition ${
                      isSelected
                        ? 'bg-brand-500 text-white shadow-sm dark:bg-brand-400'
                        : 'text-navy-700 hover:bg-lightPrimary dark:text-white dark:hover:bg-navy-700'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : 'bg-lightPrimary text-brand-500 dark:bg-navy-900 dark:text-brand-300'
                        }`}
                      >
                        {item.dotColor ? (
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: item.dotColor }}
                          />
                        ) : (
                          <Icon className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold">{item.label}</div>
                        <div
                          className={`truncate text-[11px] ${
                            isSelected
                              ? 'text-white/80'
                              : 'text-slate-500 dark:text-navy-200'
                          }`}
                        >
                          {item.subtitle}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {item.status && !isSelected && <StatusBadge status={item.status} />}
                      <ArrowRight
                        className={`h-3.5 w-3.5 ${
                          isSelected ? 'text-white' : 'text-slate-300 dark:text-navy-300'
                        }`}
                      />
                    </div>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200/80 bg-lightPrimary/60 px-4 py-2 text-[11px] text-slate-500 dark:border-white/10 dark:bg-navy-900/60 dark:text-navy-200">
          <span>↑↓ Navigate · ↵ Run · Esc Close</span>
          <span className="font-mono font-semibold">Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
