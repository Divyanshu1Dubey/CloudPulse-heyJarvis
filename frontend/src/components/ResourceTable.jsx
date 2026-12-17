import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  Database,
  Eye,
  FileText,
  Filter,
  GitBranch,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  Lock,
  Network,
  Package,
  Play,
  RotateCw,
  Search,
  Server,
  Share2,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Square,
  X,
  Zap,
} from 'lucide-react';
import { PRODUCT_ORDER, getWorkloadTheme } from './ProductPortfolioCards.jsx';

export const TRANSITIONAL_STATES = new Set([
  'pending',
  'stopping',
  'shutting-down',
  'initializing',
  'creating',
  'modifying',
  'rebooting',
  'provisioning',
  'updating',
]);

export const SERVICE_META = {
  ec2: {
    label: 'EC2 Instances',
    shortLabel: 'EC2',
    icon: Server,
    badgeClass:
      'bg-orange-50 text-orange-700 border-orange-200/80 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/25',
  },
  ecs: {
    label: 'ECS Clusters',
    shortLabel: 'ECS',
    icon: Box,
    badgeClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/25',
  },
  s3: {
    label: 'S3 Buckets',
    shortLabel: 'S3',
    icon: HardDrive,
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25',
  },
  rds: {
    label: 'RDS Databases',
    shortLabel: 'RDS',
    icon: Database,
    badgeClass:
      'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/25',
  },
  lambda: {
    label: 'Lambda Functions',
    shortLabel: 'Lambda',
    icon: Zap,
    badgeClass:
      'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/25',
  },
  elb: {
    label: 'Load Balancers',
    shortLabel: 'ELB',
    icon: Network,
    badgeClass:
      'bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/25',
  },
  nat: {
    label: 'NAT Gateways',
    shortLabel: 'NAT',
    icon: Share2,
    badgeClass:
      'bg-cyan-50 text-cyan-700 border-cyan-200/80 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/25',
  },
  eip: {
    label: 'Elastic IPs',
    shortLabel: 'EIP',
    icon: Globe,
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/25',
  },
  elasticache: {
    label: 'ElastiCache',
    shortLabel: 'Cache',
    icon: Cpu,
    badgeClass:
      'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200/80 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:border-fuchsia-500/25',
  },
  dynamodb: {
    label: 'DynamoDB Tables',
    shortLabel: 'DynamoDB',
    icon: Layers,
    badgeClass:
      'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/25',
  },
  ebs: {
    label: 'EBS Volumes',
    shortLabel: 'EBS',
    icon: HardDrive,
    badgeClass:
      'bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/25',
  },
  sagemaker: {
    label: 'SageMaker',
    shortLabel: 'SageMaker',
    icon: Sparkles,
    badgeClass:
      'bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/25',
  },
  secretsmanager: {
    label: 'Secrets Manager',
    shortLabel: 'Secrets',
    icon: Lock,
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/25',
  },
  kms: {
    label: 'KMS Keys',
    shortLabel: 'KMS',
    icon: KeyRound,
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-white/10 dark:text-slate-200 dark:border-white/15',
  },
  wafv2: {
    label: 'WAFv2 ACLs',
    shortLabel: 'WAFv2',
    icon: Shield,
    badgeClass:
      'bg-red-50 text-red-700 border-red-200/80 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/25',
  },
  cloudtrail: {
    label: 'CloudTrail',
    shortLabel: 'CloudTrail',
    icon: FileText,
    badgeClass:
      'bg-lime-50 text-lime-700 border-lime-200/80 dark:bg-lime-500/15 dark:text-lime-300 dark:border-lime-500/25',
  },
  ecr: {
    label: 'ECR Repositories',
    shortLabel: 'ECR',
    icon: Package,
    badgeClass:
      'bg-orange-50 text-orange-700 border-orange-200/80 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/25',
  },
  bedrock: {
    label: 'Amazon Bedrock',
    shortLabel: 'Bedrock',
    icon: Sparkles,
    badgeClass:
      'bg-brand-50 text-brand-500 border-brand-200 dark:bg-brand-400/15 dark:text-brand-200 dark:border-brand-400/30',
  },
  codepipeline: {
    label: 'CodePipeline',
    shortLabel: 'Pipeline',
    icon: GitBranch,
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/25',
  },
};

export function StatusBadge({ status }) {
  const normalized = String(status || 'unknown').toLowerCase();
  const isTransitional = TRANSITIONAL_STATES.has(normalized);

  let toneClass =
    'bg-slate-100 text-slate-600 border-slate-200 dark:bg-white/10 dark:text-slate-300 dark:border-white/10';
  let dotClass = 'bg-slate-400';

  if (
    ['running', 'active', 'available', 'enabled', 'online', 'healthy', 'in-use', 'allocated', 'succeeded'].includes(
      normalized
    )
  ) {
    toneClass =
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25';
    dotClass = 'bg-emerald-500';
  } else if (isTransitional) {
    toneClass =
      'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/25';
    dotClass = 'bg-amber-500 animate-ping';
  } else if (['stopped', 'inactive', 'disabled', 'paused'].includes(normalized)) {
    toneClass =
      'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/25';
    dotClass = 'bg-rose-500';
  } else if (['terminated', 'deleted', 'failed'].includes(normalized)) {
    toneClass =
      'bg-red-50 text-red-700 border-red-200/80 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/25';
    dotClass = 'bg-red-500';
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold capitalize tracking-tight ${toneClass}`}
    >
      <span className="relative flex h-1.5 w-1.5">
        <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
      </span>
      {status || 'unknown'}
    </span>
  );
}

export function formatUptime(launchTime, status, nowMs = Date.now()) {
  if (!launchTime) return '—';
  const normalized = String(status || '').toLowerCase();
  if (['stopped', 'terminated', 'deleted', 'inactive'].includes(normalized)) {
    return '—';
  }
  const launched = new Date(launchTime).getTime();
  if (!Number.isFinite(launched) || launched <= 0 || launched > nowMs) return '—';

  const diffSec = Math.floor((nowMs - launched) / 1000);
  if (diffSec < 60) return '<1m';
  const mins = Math.floor(diffSec / 60);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ${hours % 24}h`;
  if (hours > 0) return `${hours}h ${mins % 60}m`;
  return `${mins}m`;
}

function getMonthlyUsd(resource) {
  return Number(resource?.estimatedMonthlyUsd ?? resource?.estimatedMonthlyCost ?? 0) || 0;
}

function getHourlyUsd(resource) {
  return Number(resource?.estimatedHourlyUsd ?? resource?.hourlyCost ?? 0) || 0;
}

function getEnvLabel(resource) {
  return (
    resource?.tags?.Environment ||
    resource?.tags?.Env ||
    resource?.tags?.Stage ||
    resource?.env ||
    resource?.environment ||
    ''
  );
}

function getSpecLine(resource) {
  if (!resource) return '';
  const meta = resource.metadata || {};
  const privIp = meta.privateIp || resource.privateIp;
  const pubIp = meta.publicIp || resource.publicIp;
  const instType = resource.instanceType || (resource.type && resource.type !== resource.service ? resource.type : null);
  if (instType) {
    return [instType, privIp || pubIp, meta.availabilityZone].filter(Boolean).join(' · ');
  }
  const engine = meta.engine || resource.engine;
  if (engine) {
    return [engine, meta.instanceClass || resource.instanceClass || resource.dbInstanceClass].filter(Boolean).join(' · ');
  }
  const runtime = meta.runtime || resource.runtime;
  if (runtime) {
    return [runtime, meta.memorySize || resource.memorySize ? `${meta.memorySize || resource.memorySize}MB` : null].filter(Boolean).join(' · ');
  }
  const sizeGb = meta.sizeGb || resource.sizeGb;
  if (sizeGb) return `${sizeGb} GB${meta.volumeType || resource.volumeType ? ` · ${meta.volumeType || resource.volumeType}` : ''}`;
  if (resource.detail) return resource.detail;
  return meta.arn || resource.arn || resource.id || '';
}

function formatMoney(v) {
  const n = Number(v) || 0;
  if (n >= 1000) return `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  if (n >= 10) return `$${n.toFixed(0)}`;
  return `$${n.toFixed(2)}`;
}

function isResourceIdle(resource) {
  const cpu = resource.cpuUtilization ?? resource.metrics?.cpuUtilization;
  const st = String(resource.status || '').toLowerCase();
  return (
    Boolean(resource.isIdle || resource.idle) ||
    (typeof cpu === 'number' && cpu < 5 && ['running', 'active', 'available'].includes(st))
  );
}

function isResourceUntagged(resource) {
  if (resource?.untagged) return true;
  const tags = resource?.tags || {};
  return Object.keys(tags).length === 0;
}

export default function ResourceTable({
  resources = [],
  loading = false,
  availableWorkloads = PRODUCT_ORDER,
  searchQuery = '',
  onSearchChange,
  productFilter = 'all',
  onProductFilterChange,
  serviceFilter = 'all',
  onServiceFilterChange,
  statusFilter = 'all',
  onStatusFilterChange,
  regionFilter = 'all',
  onRegionFilterChange,
  quickFilter = null,
  onQuickFilterChange,
  onOpenActionModal,
  onInspectResource,
  onReassignProduct,
}) {
  const [sortKey, setSortKey] = useState('cost');
  const [sortDir, setSortDir] = useState('desc');
  const [groupBy, setGroupBy] = useState('product');
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const workloadOptions = useMemo(() => {
    const base = Array.isArray(availableWorkloads) && availableWorkloads.length > 0 ? [...availableWorkloads] : [...PRODUCT_ORDER];
    for (const r of resources) {
      const p = r.product || r.workload;
      if (p && !base.includes(p)) base.push(p);
    }
    return base;
  }, [availableWorkloads, resources]);

  const serviceOptions = useMemo(() => {
    const set = new Set();
    for (const r of resources) {
      if (r.service) set.add(String(r.service).toLowerCase());
    }
    return Array.from(set).sort();
  }, [resources]);

  const statusOptions = useMemo(() => {
    const set = new Set();
    for (const r of resources) {
      if (r.status) set.add(String(r.status).toLowerCase());
    }
    return Array.from(set).sort();
  }, [resources]);

  const regionOptions = useMemo(() => {
    const set = new Set();
    for (const r of resources) {
      if (r.region) set.add(r.region);
    }
    return Array.from(set).sort();
  }, [resources]);

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resources.filter((r) => {
      const rProduct = r.product || r.workload || 'Extras';
      const rService = String(r.service || '').toLowerCase();
      const rStatus = String(r.status || '').toLowerCase();
      const rRegion = r.region || '';

      if (productFilter && productFilter !== 'all' && rProduct !== productFilter) return false;
      if (serviceFilter && serviceFilter !== 'all' && rService !== String(serviceFilter).toLowerCase()) return false;
      if (statusFilter && statusFilter !== 'all' && rStatus !== String(statusFilter).toLowerCase()) return false;
      if (regionFilter && regionFilter !== 'all' && rRegion !== regionFilter) return false;

      if (quickFilter) {
        if (quickFilter === 'idle' && !isResourceIdle(r)) return false;
        if (quickFilter === 'untagged' && !isResourceUntagged(r)) return false;
        if (quickFilter === 'stopped' && !['stopped', 'inactive', 'disabled'].includes(rStatus)) return false;
        if (
          quickFilter === 'running' &&
          !['running', 'active', 'available', 'online', 'enabled'].includes(rStatus)
        )
          return false;
        if (quickFilter === 'high-cost' && getMonthlyUsd(r) < 20) return false;
      }

      if (q) {
        const tagBlob = r.tags ? Object.entries(r.tags).flat().join(' ') : '';
        const meta = r.metadata || {};
        const haystack = [
          r.id,
          r.name,
          r.service,
          rProduct,
          r.region,
          getEnvLabel(r),
          r.instanceType,
          r.type,
          meta.privateIp || r.privateIp,
          meta.publicIp || r.publicIp,
          meta.engine || r.engine,
          tagBlob,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [resources, searchQuery, productFilter, serviceFilter, statusFilter, regionFilter, quickFilter]);

  const sortedResources = useMemo(() => {
    const list = [...filteredResources];
    const dir = sortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let va;
      let vb;
      switch (sortKey) {
        case 'name':
          va = (a.name || a.id || '').toLowerCase();
          vb = (b.name || b.id || '').toLowerCase();
          return va.localeCompare(vb) * dir;
        case 'service':
          va = String(a.service || '').toLowerCase();
          vb = String(b.service || '').toLowerCase();
          return va.localeCompare(vb) * dir;
        case 'product':
          va = String(a.product || a.workload || 'Extras').toLowerCase();
          vb = String(b.product || b.workload || 'Extras').toLowerCase();
          return va.localeCompare(vb) * dir;
        case 'status':
          va = String(a.status || '').toLowerCase();
          vb = String(b.status || '').toLowerCase();
          return va.localeCompare(vb) * dir;
        case 'region':
          va = String(a.region || '').toLowerCase();
          vb = String(b.region || '').toLowerCase();
          return va.localeCompare(vb) * dir;
        case 'uptime':
          va = a.launchTime ? new Date(a.launchTime).getTime() : 0;
          vb = b.launchTime ? new Date(b.launchTime).getTime() : 0;
          return (va - vb) * dir;
        case 'cost':
        default:
          va = getMonthlyUsd(a);
          vb = getMonthlyUsd(b);
          return (va - vb) * dir;
      }
    });
    return list;
  }, [filteredResources, sortKey, sortDir]);

  const groupedSections = useMemo(() => {
    if (groupBy === 'flat') {
      return [{ key: 'all', label: 'All Resources', items: sortedResources }];
    }

    const map = new Map();
    for (const r of sortedResources) {
      let key;
      if (groupBy === 'product') key = r.product || r.workload || 'Extras';
      else if (groupBy === 'service') key = String(r.service || 'other').toLowerCase();
      else if (groupBy === 'region') key = r.region || 'global';
      else key = String(r.status || 'unknown').toLowerCase();

      if (!map.has(key)) map.set(key, []);
      map.get(key).push(r);
    }

    const entries = Array.from(map.entries()).map(([key, items]) => {
      const subtotal = items.reduce((s, x) => s + getMonthlyUsd(x), 0);
      const label =
        groupBy === 'service'
          ? SERVICE_META[key]?.label || key.toUpperCase()
          : key;
      return { key, label, items, subtotal };
    });

    entries.sort((a, b) => b.subtotal - a.subtotal || b.items.length - a.items.length);
    return entries;
  }, [sortedResources, groupBy]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    (productFilter && productFilter !== 'all') ||
    (serviceFilter && serviceFilter !== 'all') ||
    (statusFilter && statusFilter !== 'all') ||
    (regionFilter && regionFilter !== 'all') ||
    Boolean(quickFilter);

  const clearAllFilters = () => {
    onSearchChange?.('');
    onProductFilterChange?.('all');
    onServiceFilterChange?.('all');
    onStatusFilterChange?.('all');
    onRegionFilterChange?.('all');
    onQuickFilterChange?.(null);
  };

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'cost' ? 'desc' : 'asc');
    }
  };

  const handleCopyId = (e, id) => {
    e.stopPropagation();
    if (!id) return;
    navigator.clipboard?.writeText(id).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  };

  const renderSortIcon = (key) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-brand-500 dark:text-brand-400" />
    ) : (
      <ArrowDown className="h-3 w-3 text-brand-500 dark:text-brand-400" />
    );
  };

  const totalFilteredMonthly = useMemo(
    () => sortedResources.reduce((acc, r) => acc + getMonthlyUsd(r), 0),
    [sortedResources]
  );

  return (
    <section className="hz-card overflow-hidden">
      {/* Top Header & Quick Filter Bar */}
      <div className="border-b border-slate-200/70 px-5 py-4 dark:border-white/10">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-bold tracking-tight text-navy-700 dark:text-white">
                Resource Inventory
              </h2>
              <span className="rounded-full bg-lightPrimary px-2.5 py-0.5 text-xs font-bold text-brand-500 dark:bg-navy-700 dark:text-brand-300">
                {sortedResources.length} of {resources.length}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-600 dark:bg-navy-700 dark:text-navy-200">
                Est. {formatMoney(totalFilteredMonthly)}/mo
              </span>
              {quickFilter && (
                <button
                  type="button"
                  onClick={() => onQuickFilterChange?.(null)}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700 border border-amber-200 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
                >
                  <Filter className="h-3 w-3" />
                  Filter: {quickFilter}
                  <X className="h-3 w-3" />
                </button>
              )}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-xs font-semibold text-brand-500 hover:underline dark:text-brand-300"
                >
                  Reset filters
                </button>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-navy-200">
              Click any resource row to inspect live CloudWatch metrics, tags, and AWS Console deep links.
            </p>
          </div>

          {/* Search & Group Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-navy-200" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange?.(e.target.value)}
                placeholder="Search ID, name, IP, tag..."
                className="hz-control w-full py-1.5 pl-8 pr-7 text-xs sm:w-56"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange?.('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy-700 dark:hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 rounded-xl bg-lightPrimary px-2.5 py-1.5 dark:bg-navy-900">
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400 dark:text-navy-200" />
              <span className="text-[11px] font-semibold text-slate-500 dark:text-navy-200">Group:</span>
              <select
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value)}
                className="bg-transparent text-xs font-bold text-navy-700 focus:outline-none dark:text-white"
              >
                <option value="product" className="dark:bg-navy-800">Workload</option>
                <option value="service" className="dark:bg-navy-800">Service</option>
                <option value="region" className="dark:bg-navy-800">Region</option>
                <option value="status" className="dark:bg-navy-800">Status</option>
                <option value="flat" className="dark:bg-navy-800">Flat list</option>
              </select>
            </div>
          </div>
        </div>

        {/* Multi-Filter Strip */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            value={productFilter || 'all'}
            onChange={(e) => onProductFilterChange?.(e.target.value)}
            className="hz-control px-2.5 py-1.5 text-xs font-semibold"
            aria-label="Filter by workload"
          >
            <option value="all" className="dark:bg-navy-800">All Workloads</option>
            {workloadOptions.map((w) => (
              <option key={w} value={w} className="dark:bg-navy-800">
                {w}
              </option>
            ))}
          </select>

          <select
            value={serviceFilter || 'all'}
            onChange={(e) => onServiceFilterChange?.(e.target.value)}
            className="hz-control px-2.5 py-1.5 text-xs font-semibold"
            aria-label="Filter by service"
          >
            <option value="all" className="dark:bg-navy-800">All Services</option>
            {serviceOptions.map((svc) => (
              <option key={svc} value={svc} className="dark:bg-navy-800">
                {SERVICE_META[svc]?.label || svc.toUpperCase()}
              </option>
            ))}
          </select>

          <select
            value={statusFilter || 'all'}
            onChange={(e) => onStatusFilterChange?.(e.target.value)}
            className="hz-control px-2.5 py-1.5 text-xs font-semibold"
            aria-label="Filter by status"
          >
            <option value="all" className="dark:bg-navy-800">All Statuses</option>
            {statusOptions.map((st) => (
              <option key={st} value={st} className="dark:bg-navy-800">
                {st}
              </option>
            ))}
          </select>

          <select
            value={regionFilter || 'all'}
            onChange={(e) => onRegionFilterChange?.(e.target.value)}
            className="hz-control px-2.5 py-1.5 text-xs font-semibold"
            aria-label="Filter by region"
          >
            <option value="all" className="dark:bg-navy-800">All Regions</option>
            {regionOptions.map((reg) => (
              <option key={reg} value={reg} className="dark:bg-navy-800">
                {reg}
              </option>
            ))}
          </select>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {[
              { id: 'running', label: 'Running' },
              { id: 'stopped', label: 'Stopped' },
              { id: 'idle', label: 'Low CPU / Idle' },
              { id: 'untagged', label: 'Untagged' },
            ].map((chip) => {
              const active = quickFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => onQuickFilterChange?.(active ? null : chip.id)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                    active
                      ? 'border-brand-500 bg-brand-500 text-white shadow-sm dark:border-brand-400 dark:bg-brand-400'
                      : 'border-slate-200/80 bg-white text-slate-600 hover:border-brand-300 hover:text-navy-700 dark:border-white/10 dark:bg-navy-700 dark:text-navy-200 dark:hover:text-white'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && resources.length === 0 ? (
        <div className="space-y-3 p-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-14 animate-pulse rounded-xl bg-lightPrimary dark:bg-navy-700/60"
            />
          ))}
        </div>
      ) : sortedResources.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-lightPrimary text-brand-500 dark:bg-navy-700 dark:text-brand-300">
            <Server className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-bold text-navy-700 dark:text-white">
            No matching resources
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-navy-200">
            {hasActiveFilters
              ? 'Adjust your workload, service, region, or search filters to view resources.'
              : 'Run Sync to discover AWS infrastructure across your selected regions.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="mt-4 rounded-xl bg-brand-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-600 dark:bg-brand-400"
            >
              Clear All Filters
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200/70 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:border-white/10 dark:bg-navy-900/50 dark:text-navy-200">
                <th className="py-3 pl-5 pr-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-navy-700 dark:hover:text-white"
                  >
                    Resource {renderSortIcon('name')}
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('service')}
                    className="inline-flex items-center gap-1 hover:text-navy-700 dark:hover:text-white"
                  >
                    Service & Region {renderSortIcon('service')}
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('product')}
                    className="inline-flex items-center gap-1 hover:text-navy-700 dark:hover:text-white"
                  >
                    Workload {renderSortIcon('product')}
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('status')}
                    className="inline-flex items-center gap-1 hover:text-navy-700 dark:hover:text-white"
                  >
                    Status {renderSortIcon('status')}
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('uptime')}
                    className="inline-flex items-center gap-1 hover:text-navy-700 dark:hover:text-white"
                  >
                    Uptime / Telemetry {renderSortIcon('uptime')}
                  </button>
                </th>
                <th className="px-3 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('cost')}
                    className="inline-flex items-center justify-end gap-1 hover:text-navy-700 dark:hover:text-white"
                  >
                    Est. Monthly {renderSortIcon('cost')}
                  </button>
                </th>
                <th className="py-3 pl-3 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {groupedSections.map((group) => {
                const isCollapsed = Boolean(collapsedGroups[group.key]);
                const showGroupHeader = groupBy !== 'flat';
                const theme =
                  groupBy === 'product' ? getWorkloadTheme(group.key) : null;

                return (
                  <GroupFragment
                    key={group.key}
                    group={group}
                    showGroupHeader={showGroupHeader}
                    isCollapsed={isCollapsed}
                    theme={theme}
                    onToggleGroup={() =>
                      setCollapsedGroups((prev) => ({
                        ...prev,
                        [group.key]: !prev[group.key],
                      }))
                    }
                    workloadOptions={workloadOptions}
                    copiedId={copiedId}
                    nowMs={nowMs}
                    onCopyId={handleCopyId}
                    onInspectResource={onInspectResource}
                    onOpenActionModal={onOpenActionModal}
                    onReassignProduct={onReassignProduct}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function GroupFragment({
  group,
  showGroupHeader,
  isCollapsed,
  theme,
  onToggleGroup,
  workloadOptions,
  copiedId,
  nowMs,
  onCopyId,
  onInspectResource,
  onOpenActionModal,
  onReassignProduct,
}) {
  return (
    <>
      {showGroupHeader && (
        <tr
          onClick={onToggleGroup}
          className="cursor-pointer bg-lightPrimary/70 transition hover:bg-lightPrimary dark:bg-navy-900/60 dark:hover:bg-navy-700/70"
        >
          <td colSpan={7} className="px-5 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {isCollapsed ? (
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
                {theme && (
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: theme.hex || '#422AFB' }}
                  />
                )}
                <span className="text-xs font-extrabold tracking-tight text-navy-700 dark:text-white">
                  {group.label}
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-600 shadow-sm dark:bg-navy-800 dark:text-navy-200">
                  {group.items.length}
                </span>
              </div>
              <span className="text-xs font-bold tabular-nums text-navy-700 dark:text-white">
                {formatMoney(group.subtotal)}/mo
              </span>
            </div>
          </td>
        </tr>
      )}

      {!isCollapsed &&
        group.items.map((r) => {
          const svcKey = String(r.service || '').toLowerCase();
          const svcMeta = SERVICE_META[svcKey] || {
            label: svcKey.toUpperCase() || 'AWS',
            shortLabel: svcKey.toUpperCase() || 'AWS',
            icon: Server,
            badgeClass:
              'bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/10 dark:text-slate-200 dark:border-white/15',
          };
          const ServiceIcon = svcMeta.icon;
          const workloadName = r.product || r.workload || 'Extras';
          const wlTheme = getWorkloadTheme(workloadName);
          const normStatus = String(r.status || '').toLowerCase();
          const isEc2 = svcKey === 'ec2';
          const isRunning = normStatus === 'running';
          const isStopped = normStatus === 'stopped';
          const isTransitional = TRANSITIONAL_STATES.has(normStatus);
          const cpuVal =
            r.cpuUtilization ??
            r.metrics?.cpuUtilization ??
            r.cloudwatch?.cpuUtilization;
          const uptime = formatUptime(r.launchTime, r.status, nowMs);
          const envBadge = getEnvLabel(r);
          const monthlyUsd = getMonthlyUsd(r);
          const hourlyUsd = getHourlyUsd(r);

          return (
            <tr
              key={r.id}
              onClick={() => onInspectResource?.(r)}
              className="group cursor-pointer bg-white transition hover:bg-lightPrimary/50 dark:bg-navy-800 dark:hover:bg-navy-700/40"
            >
              {/* Resource Name + ID + Spec */}
              <td className="py-3.5 pl-5 pr-3 align-middle">
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${svcMeta.badgeClass}`}
                  >
                    <ServiceIcon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-navy-700 group-hover:text-brand-500 dark:text-white dark:group-hover:text-brand-300">
                        {r.name || r.id}
                      </span>
                      {envBadge && (
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600 dark:bg-navy-700 dark:text-navy-200">
                          {envBadge}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <code className="max-w-[200px] truncate font-mono text-[11px] text-slate-500 dark:text-navy-200">
                        {r.id}
                      </code>
                      <button
                        type="button"
                        onClick={(e) => onCopyId(e, r.id)}
                        className="rounded p-0.5 text-slate-400 opacity-70 transition hover:bg-slate-100 hover:text-navy-700 group-hover:opacity-100 dark:hover:bg-navy-700 dark:hover:text-white"
                        title="Copy resource ID"
                      >
                        {copiedId === r.id ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                    <p className="mt-0.5 max-w-[260px] truncate text-[11px] text-slate-400 dark:text-navy-300">
                      {getSpecLine(r)}
                    </p>
                  </div>
                </div>
              </td>

              {/* Service & Region */}
              <td className="px-3 py-3.5 align-middle">
                <div className="flex flex-col items-start gap-1">
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${svcMeta.badgeClass}`}
                  >
                    {svcMeta.shortLabel}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-navy-200">
                    <Globe className="h-3 w-3 text-slate-400" />
                    {r.region || 'global'}
                  </span>
                </div>
              </td>

              {/* Inline Workload Assignment */}
              <td
                className="px-3 py-3.5 align-middle"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-lightPrimary/60 px-2 py-1 dark:border-white/10 dark:bg-navy-900/70">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: wlTheme.hex || '#422AFB' }}
                  />
                  <select
                    value={workloadName}
                    onChange={(e) => onReassignProduct?.(r.id, e.target.value)}
                    className="max-w-[140px] cursor-pointer truncate bg-transparent text-xs font-bold text-navy-700 focus:outline-none dark:text-white"
                    aria-label={`Assign workload for ${r.name || r.id}`}
                  >
                    {workloadOptions.map((opt) => (
                      <option key={opt} value={opt} className="dark:bg-navy-800">
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </td>

              {/* Status */}
              <td className="px-3 py-3.5 align-middle">
                <StatusBadge status={r.status} />
              </td>

              {/* Uptime / CloudWatch Telemetry */}
              <td className="px-3 py-3.5 align-middle">
                <div className="flex flex-col gap-1">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-navy-700 dark:text-white">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    {uptime}
                  </span>
                  {typeof cpuVal === 'number' ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium tabular-nums text-slate-500 dark:text-navy-200">
                      <Activity className="h-3 w-3 text-brand-500 dark:text-brand-300" />
                      CPU {cpuVal.toFixed(1)}%
                    </span>
                  ) : r.metricSummary ? (
                    <span className="max-w-[140px] truncate text-[11px] text-slate-400 dark:text-navy-300">
                      {r.metricSummary}
                    </span>
                  ) : null}
                </div>
              </td>

              {/* Cost */}
              <td className="px-3 py-3.5 text-right align-middle">
                <div className="text-sm font-extrabold tabular-nums text-navy-700 dark:text-white">
                  {formatMoney(monthlyUsd)}
                  <span className="text-[11px] font-medium text-slate-400">/mo</span>
                </div>
                {hourlyUsd > 0 && (
                  <div className="text-[11px] font-medium tabular-nums text-slate-400 dark:text-navy-200">
                    ${hourlyUsd.toFixed(4)}/hr
                  </div>
                )}
              </td>

              {/* Actions */}
              <td
                className="py-3.5 pl-3 pr-5 text-right align-middle"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="inline-flex items-center justify-end gap-1">
                  {isEc2 && isStopped && (
                    <button
                      type="button"
                      disabled={isTransitional}
                      onClick={() => onOpenActionModal?.('start', r)}
                      title="Start EC2 instance"
                      className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-40 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                    >
                      <Play className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {isEc2 && isRunning && (
                    <>
                      <button
                        type="button"
                        disabled={isTransitional}
                        onClick={() => onOpenActionModal?.('reboot', r)}
                        title="Reboot EC2 instance"
                        className="rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-700 transition hover:bg-amber-100 disabled:opacity-40 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isTransitional}
                        onClick={() => onOpenActionModal?.('stop', r)}
                        title="Stop EC2 instance"
                        className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 transition hover:bg-rose-100 disabled:opacity-40 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        <Square className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onInspectResource?.(r)}
                    title="Inspect resource & CloudWatch metrics"
                    className="rounded-lg border border-slate-200/80 bg-lightPrimary p-1.5 text-slate-600 transition hover:border-brand-300 hover:text-brand-500 dark:border-white/10 dark:bg-navy-700 dark:text-navy-200 dark:hover:text-white"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          );
        })}
    </>
  );
}
