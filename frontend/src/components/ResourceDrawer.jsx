import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Clock,
  Copy,
  DollarSign,
  ExternalLink,
  Globe,
  Info,
  Layers,
  Play,
  RefreshCw,
  RotateCw,
  Server,
  Square,
  Tag,
  X,
} from 'lucide-react';
import { fetchResourceMetrics } from '../api/client.js';
import { StatusBadge, formatUptime, SERVICE_META } from './ResourceTable.jsx';
import { PRODUCT_ORDER, getWorkloadTheme } from './ProductPortfolioCards.jsx';

export function buildAwsConsoleUrl(resource) {
  if (!resource) return null;
  const region = resource.region && resource.region !== 'global' ? resource.region : 'us-east-1';
  const id = encodeURIComponent(resource.id || '');
  const name = encodeURIComponent(resource.name || resource.id || '');
  const svc = String(resource.service || '').toLowerCase();

  switch (svc) {
    case 'ec2':
      return `https://${region}.console.aws.amazon.com/ec2/home?region=${region}#InstanceDetails:instanceId=${id}`;
    case 'ecs':
      return `https://${region}.console.aws.amazon.com/ecs/v2/clusters/${name}?region=${region}`;
    case 'rds':
      return `https://${region}.console.aws.amazon.com/rds/home?region=${region}#database:id=${name}`;
    case 's3':
      return `https://s3.console.aws.amazon.com/s3/buckets/${name}?region=${region}`;
    case 'lambda':
      return `https://${region}.console.aws.amazon.com/lambda/home?region=${region}#/functions/${name}`;
    case 'elb':
      return `https://${region}.console.aws.amazon.com/ec2/home?region=${region}#LoadBalancers:`;
    case 'nat':
      return `https://${region}.console.aws.amazon.com/vpc/home?region=${region}#NatGateways:natGatewayId=${id}`;
    case 'eip':
      return `https://${region}.console.aws.amazon.com/ec2/home?region=${region}#Addresses:AllocationId=${id}`;
    case 'elasticache':
      return `https://${region}.console.aws.amazon.com/elasticache/home?region=${region}#/redis`;
    case 'dynamodb':
      return `https://${region}.console.aws.amazon.com/dynamodbv2/home?region=${region}#table?name=${name}`;
    case 'ebs':
      return `https://${region}.console.aws.amazon.com/ec2/home?region=${region}#VolumeDetails:volumeId=${id}`;
    case 'sagemaker':
      return `https://${region}.console.aws.amazon.com/sagemaker/home?region=${region}#/notebook-instances`;
    case 'secretsmanager':
      return `https://${region}.console.aws.amazon.com/secretsmanager/secret?name=${name}&region=${region}`;
    case 'kms':
      return `https://${region}.console.aws.amazon.com/kms/home?region=${region}#/kms/keys/${id}`;
    case 'wafv2':
      return `https://${region}.console.aws.amazon.com/wafv2/homev2/web-acls?region=${region}`;
    case 'cloudtrail':
      return `https://${region}.console.aws.amazon.com/cloudtrailv2/home?region=${region}#/trails`;
    case 'ecr':
      return `https://${region}.console.aws.amazon.com/ecr/repositories/private/${encodeURIComponent(
        resource.accountId || ''
      )}/${name}?region=${region}`;
    case 'bedrock':
      return `https://${region}.console.aws.amazon.com/bedrock/home?region=${region}`;
    case 'codepipeline':
      return `https://${region}.console.aws.amazon.com/codesuite/codepipeline/pipelines/${name}/view?region=${region}`;
    default:
      return `https://${region}.console.aws.amazon.com/console/home?region=${region}`;
  }
}

function formatMetricValue(value, unit = '') {
  if (value == null || Number.isNaN(Number(value))) return '—';
  const n = Number(value);
  const u = String(unit || '').trim();
  const ul = u.toLowerCase();
  if (ul.includes('percent') || u === '%') return `${n.toFixed(2)}%`;
  if (ul.includes('byte') || ul === 'b' || u === ' B') {
    if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GB`;
    if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`;
    if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${Math.round(n)} B`;
  }
  if (ul === 'ms' || ul.includes('milli')) return `${n.toFixed(1)} ms`;
  if (ul === 's' || ul.includes('second')) return `${n.toFixed(2)} s`;
  const formatted = Number.isInteger(n) ? n.toLocaleString() : n.toFixed(2);
  return u ? `${formatted}${u}` : formatted;
}

export default function ResourceDrawer({
  resource,
  demoMode,
  events = [],
  availableWorkloads = PRODUCT_ORDER,
  onClose,
  onOpenActionModal,
  onReassignProduct,
}) {
  const [metricsState, setMetricsState] = useState({
    loading: false,
    error: null,
    data: null,
  });
  const [copiedKey, setCopiedKey] = useState(null);

  const loadMetrics = useCallback(
    async (forceRefresh = false) => {
      if (!resource?.id || !resource?.service) return;
      setMetricsState((prev) => ({ ...prev, loading: true, error: null }));
      try {
        const res = await fetchResourceMetrics({
          service: resource.service,
          id: resource.id,
          region: resource.region,
          forceRefresh,
        });
        setMetricsState({ loading: false, error: null, data: res });
      } catch (err) {
        setMetricsState({
          loading: false,
          error: err.message || 'Unable to load CloudWatch telemetry',
          data: null,
        });
      }
    },
    [resource?.service, resource?.id, resource?.region]
  );

  useEffect(() => {
    if (!resource?.id || !resource?.service) return undefined;
    let active = true;
    setMetricsState({ loading: true, error: null, data: null });
    fetchResourceMetrics({
      service: resource.service,
      id: resource.id,
      region: resource.region,
      forceRefresh: false,
    })
      .then((res) => {
        if (active) setMetricsState({ loading: false, error: null, data: res });
      })
      .catch((err) => {
        if (active) {
          setMetricsState({
            loading: false,
            error: err.message || 'Unable to load CloudWatch telemetry',
            data: null,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [resource?.service, resource?.id, resource?.region]);

  useEffect(() => {
    if (!resource) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resource, onClose]);

  const resourceEvents = useMemo(() => {
    if (!resource?.id) return [];
    return events.filter((ev) => ev.resourceId === resource.id).slice(0, 10);
  }, [events, resource?.id]);

  if (!resource) return null;

  const svcKey = String(resource.service || '').toLowerCase();
  const svcMeta = SERVICE_META[svcKey] || {
    label: svcKey.toUpperCase() || 'AWS',
    shortLabel: svcKey.toUpperCase() || 'AWS',
    icon: Server,
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/10 dark:text-slate-200 dark:border-white/15',
  };
  const ServiceIcon = svcMeta.icon;
  const consoleUrl = buildAwsConsoleUrl(resource);
  const currentWorkload = resource.product || resource.workload || 'Extras';
  const wlTheme = getWorkloadTheme(currentWorkload);
  const workloadOptions = Array.from(
    new Set([...(availableWorkloads || PRODUCT_ORDER), currentWorkload])
  );
  const normStatus = String(resource.status || '').toLowerCase();
  const isEc2 = svcKey === 'ec2';
  const uptime = formatUptime(resource.launchTime, resource.status);

  const metricsList = metricsState.data?.metrics || [];
  const meta = resource.metadata || {};
  const monthlyUsd = Number(
    resource.estimatedMonthlyUsd ?? resource.estimatedMonthlyCost ?? 0
  );
  const hourlyUsd = Number(
    resource.estimatedHourlyUsd ?? resource.hourlyCost ?? 0
  );
  const envLabel =
    resource.tags?.Environment ||
    resource.tags?.Env ||
    resource.tags?.Stage ||
    resource.env ||
    resource.environment ||
    '';
  const tagsList = Object.entries(resource.tags || {});
  const specRows = [
    { label: 'Resource ID', value: resource.id, copyable: true },
    { label: 'Service', value: svcMeta.label },
    { label: 'Region', value: resource.region || 'global' },
    { label: 'Availability Zone', value: meta.availabilityZone || resource.availabilityZone || '—' },
    { label: 'Environment', value: envLabel || '—' },
    { label: 'Account ID', value: resource.accountId || meta.accountId || '—' },
    {
      label: 'Instance Type / Class',
      value:
        resource.instanceType ||
        meta.instanceClass ||
        resource.instanceClass ||
        resource.dbInstanceClass ||
        (resource.type && resource.type !== resource.service ? resource.type : '—'),
    },
    { label: 'Engine / Runtime', value: meta.engine || resource.engine || meta.runtime || resource.runtime || '—' },
    { label: 'Platform / Arch', value: [meta.platform, meta.architecture].filter(Boolean).join(' · ') || '—' },
    { label: 'Private IP', value: meta.privateIp || resource.privateIp || '—', copyable: Boolean(meta.privateIp || resource.privateIp) },
    { label: 'Public IP', value: meta.publicIp || resource.publicIp || '—', copyable: Boolean(meta.publicIp || resource.publicIp) },
    { label: 'VPC ID', value: meta.vpcId || resource.vpcId || '—', copyable: Boolean(meta.vpcId || resource.vpcId) },
    { label: 'Subnet ID', value: meta.subnetId || resource.subnetId || '—' },
    { label: 'ARN', value: meta.arn || resource.arn || '—', copyable: Boolean(meta.arn || resource.arn) },
  ].filter((row) => row.value && row.value !== '—');

  const handleCopy = (label, value) => {
    if (!value) return;
    navigator.clipboard?.writeText(String(value)).catch(() => {});
    setCopiedKey(label);
    setTimeout(() => setCopiedKey((prev) => (prev === label ? null : prev)), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-navy-900/50 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col overflow-hidden bg-lightPrimary shadow-2xl dark:bg-navy-900">
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 bg-white px-6 py-5 dark:border-white/10 dark:bg-navy-800">
          <div className="flex min-w-0 items-start gap-3.5">
            <div
              className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${svcMeta.badgeClass}`}
            >
              <ServiceIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-extrabold tracking-tight text-navy-700 dark:text-white">
                  {resource.name || resource.id}
                </h2>
                <StatusBadge status={resource.status} />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-navy-200">
                <code className="rounded bg-lightPrimary px-2 py-0.5 font-mono text-[11px] text-navy-700 dark:bg-navy-700 dark:text-white">
                  {resource.id}
                </code>
                <span className="inline-flex items-center gap-1">
                  <Globe className="h-3.5 w-3.5 text-slate-400" />
                  {resource.region || 'global'}
                </span>
                {envLabel && (
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:bg-navy-700 dark:text-navy-200">
                    {envLabel}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {consoleUrl && !demoMode && (
              <a
                href={consoleUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-lightPrimary px-3 py-2 text-xs font-bold text-brand-500 transition hover:bg-brand-50 dark:bg-navy-700 dark:text-white dark:hover:bg-navy-600"
              >
                AWS Console
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-400 transition hover:bg-lightPrimary hover:text-navy-700 dark:hover:bg-navy-700 dark:hover:text-white"
              aria-label="Close resource inspector"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Quick Summary KPI Row */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="hz-card p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 dark:text-navy-200">
                <DollarSign className="h-3.5 w-3.5 text-brand-500 dark:text-brand-300" />
                Est. Monthly Cost
              </div>
              <p className="mt-1 text-xl font-extrabold tabular-nums text-navy-700 dark:text-white">
                ${monthlyUsd.toFixed(2)}
                <span className="text-xs font-medium text-slate-400">/mo</span>
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-slate-500 dark:text-navy-200">
                {hourlyUsd > 0
                  ? `$${hourlyUsd.toFixed(4)}/hr`
                  : 'Usage / storage billed'}
              </p>
            </div>

            <div className="hz-card p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 dark:text-navy-200">
                <Clock className="h-3.5 w-3.5 text-emerald-500" />
                Continuous Uptime
              </div>
              <p className="mt-1 text-xl font-extrabold tabular-nums text-navy-700 dark:text-white">
                {uptime}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-navy-200">
                {resource.launchTime
                  ? new Date(resource.launchTime).toLocaleDateString()
                  : 'No launch timestamp'}
              </p>
            </div>

            <div className="hz-card p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 dark:text-navy-200">
                <Layers className="h-3.5 w-3.5 text-brand-500 dark:text-brand-300" />
                Workload Allocation
              </div>
              <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200/80 bg-lightPrimary px-2.5 py-1.5 dark:border-white/10 dark:bg-navy-900">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: wlTheme.hex || '#422AFB' }}
                />
                <select
                  value={currentWorkload}
                  onChange={(e) => onReassignProduct?.(resource.id, e.target.value)}
                  className="w-full bg-transparent text-xs font-bold text-navy-700 focus:outline-none dark:text-white"
                >
                  {workloadOptions.map((w) => (
                    <option key={w} value={w} className="dark:bg-navy-800">
                      {w}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* EC2 Lifecycle Controls */}
          {isEc2 && (
            <div className="hz-card flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <h3 className="text-sm font-bold text-navy-700 dark:text-white">
                  EC2 Instance Lifecycle Control
                </h3>
                <p className="text-xs text-slate-500 dark:text-navy-200">
                  {demoMode
                    ? 'Demo mode simulates lifecycle state transitions safely.'
                    : 'Executes live AWS EC2 API actions against this instance.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {normStatus === 'stopped' && (
                  <button
                    type="button"
                    onClick={() => onOpenActionModal?.('start', resource)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-600"
                  >
                    <Play className="h-3.5 w-3.5" /> Start
                  </button>
                )}
                {normStatus === 'running' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenActionModal?.('reboot', resource)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-700 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                    >
                      <RotateCw className="h-3.5 w-3.5" /> Reboot
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenActionModal?.('stop', resource)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-rose-600"
                    >
                      <Square className="h-3.5 w-3.5" /> Stop
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Live CloudWatch Telemetry Section */}
          <div className="hz-card p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-lightPrimary text-brand-500 dark:bg-navy-700 dark:text-brand-300">
                  <Activity className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-navy-700 dark:text-white">
                    Live CloudWatch Telemetry
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-navy-200">
                    {metricsState.data?.source
                      ? `Source: ${metricsState.data.source}${
                          metricsState.data.fetchedAt
                            ? ` · Updated ${new Date(metricsState.data.fetchedAt).toLocaleTimeString()}`
                            : ''
                        }`
                      : 'Real-time AWS CloudWatch metric datapoints'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={metricsState.loading}
                onClick={() => loadMetrics(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-lightPrimary px-3 py-1.5 text-xs font-bold text-navy-700 transition hover:border-brand-300 disabled:opacity-50 dark:border-white/10 dark:bg-navy-700 dark:text-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${metricsState.loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {metricsState.loading && !metricsState.data ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-28 animate-pulse rounded-2xl bg-lightPrimary dark:bg-navy-700/60"
                  />
                ))}
              </div>
            ) : metricsState.error ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {metricsState.error}
              </div>
            ) : metricsList.length === 0 ? (
              <div className="flex items-start gap-2.5 rounded-2xl bg-lightPrimary px-4 py-3.5 text-xs text-slate-600 dark:bg-navy-900/70 dark:text-navy-200">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-500 dark:text-brand-300" />
                <span>
                  {metricsState.data?.note ||
                    'No CloudWatch datapoints were returned for this resource in the active time window.'}
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {metricsList.map((m) => {
                  const pts = Array.isArray(m.datapoints) ? m.datapoints : [];
                  const maxVal = Math.max(
                    ...pts.map((p) => Number(p.value ?? p.average ?? p.sum ?? 0)),
                    1e-6
                  );
                  const unitStr = m.unitSuffix ?? m.unit ?? '';
                  const latestVal = m.latestValue ?? m.latest ?? m.average ?? m.value;
                  const avgVal = m.avgValue ?? m.average;
                  return (
                    <div
                      key={`${m.namespace || ''}-${m.key || m.metricName || m.label}`}
                      className="hz-subcard p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-slate-500 dark:text-navy-200">
                          {m.label || m.metricName}
                        </span>
                        {unitStr && (
                          <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:bg-navy-800">
                            {unitStr.trim()}
                          </span>
                        )}
                      </div>
                      {m.error ? (
                        <p className="mt-2 text-[11px] text-amber-600 dark:text-amber-300">
                          {m.error}
                        </p>
                      ) : (
                        <>
                          <div className="mt-1.5 flex items-baseline justify-between gap-2">
                            <span className="text-lg font-extrabold tabular-nums text-navy-700 dark:text-white">
                              {formatMetricValue(latestVal, unitStr)}
                            </span>
                            {avgVal != null && (
                              <span className="text-[11px] tabular-nums text-slate-400 dark:text-navy-200">
                                Avg: {formatMetricValue(avgVal, unitStr)}
                              </span>
                            )}
                          </div>

                          {pts.length > 0 && (
                            <div className="mt-3 flex h-10 items-end gap-1">
                              {pts.slice(-20).map((pt, idx) => {
                                const val = Number(pt.value ?? pt.average ?? pt.sum ?? 0);
                                const pct = Math.max(8, Math.round((val / maxVal) * 100));
                                return (
                                  <div
                                    key={`${pt.timestamp || idx}-${idx}`}
                                    title={`${pt.timestamp ? new Date(pt.timestamp).toLocaleTimeString() : ''}: ${formatMetricValue(val, unitStr)}`}
                                    className="flex-1 rounded-t bg-brand-500/80 transition-all hover:bg-brand-500 dark:bg-brand-400/80 dark:hover:bg-brand-300"
                                    style={{ height: `${pct}%` }}
                                  />
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Resource Metadata */}
          <div className="hz-card p-5">
            <h3 className="mb-3 text-sm font-bold text-navy-700 dark:text-white">
              Configuration & Identifiers
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-white/5">
              {specRows.map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-4 py-2.5 text-xs"
                >
                  <span className="shrink-0 font-semibold text-slate-500 dark:text-navy-200">
                    {row.label}
                  </span>
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-mono font-medium text-navy-700 dark:text-white">
                      {row.value}
                    </span>
                    {row.copyable && (
                      <button
                        type="button"
                        onClick={() => handleCopy(row.label, row.value)}
                        className="rounded p-1 text-slate-400 hover:bg-lightPrimary hover:text-navy-700 dark:hover:bg-navy-700 dark:hover:text-white"
                        title={`Copy ${row.label}`}
                      >
                        {copiedKey === row.label ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* AWS Tags */}
          <div className="hz-card p-5">
            <div className="mb-3 flex items-center gap-2">
              <Tag className="h-4 w-4 text-brand-500 dark:text-brand-300" />
              <h3 className="text-sm font-bold text-navy-700 dark:text-white">
                AWS Tags ({tagsList.length})
              </h3>
            </div>
            {tagsList.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-navy-200">
                No tags detected on this resource.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {tagsList.map(([k, v]) => (
                  <span
                    key={k}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-lightPrimary px-2.5 py-1 text-xs dark:border-white/10 dark:bg-navy-900"
                  >
                    <span className="font-bold text-slate-500 dark:text-navy-200">{k}:</span>
                    <span className="font-mono font-semibold text-navy-700 dark:text-white">
                      {String(v)}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Resource Activity History */}
          {resourceEvents.length > 0 && (
            <div className="hz-card p-5">
              <h3 className="mb-3 text-sm font-bold text-navy-700 dark:text-white">
                Recent Events for this Resource
              </h3>
              <div className="space-y-2">
                {resourceEvents.map((ev, idx) => (
                  <div
                    key={ev.id || `${ev.timestamp}-${idx}`}
                    className="hz-subcard flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-medium text-navy-700 dark:text-white">
                      {ev.message || ev.type}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-slate-400">
                      {ev.timestamp ? new Date(ev.timestamp).toLocaleTimeString() : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
