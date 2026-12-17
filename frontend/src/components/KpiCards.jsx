import React from 'react';
import {
  DollarSign,
  TrendingUp,
  Server,
  Flame,
  RefreshCw,
  CalendarClock,
  AlertTriangle,
  Wallet,
  Gauge,
} from 'lucide-react';

function formatUsd(value) {
  const num = Number(value || 0);
  const formatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(num));
  return num < 0 ? `-${formatted}` : formatted;
}

function formatCacheTtl(cache) {
  if (!cache) return 'TTL 60m';
  const mins = Math.ceil((cache.remainingSeconds || 0) / 60);
  return cache.hit ? `Cache · ${mins}m` : `Fresh · ${mins}m`;
}

const SERVICE_SHORT_LABELS = {
  ec2: 'EC2',
  ecs: 'ECS',
  rds: 'RDS',
  s3: 'S3',
  lambda: 'λ',
  elb: 'ELB',
  nat: 'NAT',
  eip: 'EIP',
  elasticache: 'Cache',
  ebs: 'EBS',
  sagemaker: 'SageMaker',
  secretsmanager: 'Secrets',
  kms: 'KMS',
  wafv2: 'WAF',
  cloudtrail: 'CloudTrail',
  ecr: 'ECR',
  dynamodb: 'DDB',
  bedrock: 'Bedrock',
  codepipeline: 'Pipeline',
};

export default function KpiCards({ costs, resources, selectedRegions, refreshingCosts, onForceRefreshCosts }) {
  const mtdTotal = costs?.mtdTotal ?? 0;
  const forecastedTotal = costs?.forecastedTotal ?? 0;
  const remainingForecast =
    costs?.remainingForecast ?? Number(Math.max(0, forecastedTotal - mtdTotal).toFixed(2));
  const budgetUsd = costs?.budgetUsd ?? Math.max(500, Math.ceil((forecastedTotal * 1.15) / 100) * 100);
  const budgetName =
    costs?.budgetSource === 'aws-budgets' && costs?.budgetName
      ? costs.budgetName
      : 'Monthly Target';
  const dailyAvg = costs?.dailyAverage ?? 0;
  const topService = costs?.serviceBreakdown?.[0];
  const daysElapsed = costs?.daysElapsed ?? 1;
  const daysInMonth = costs?.daysInMonth ?? 30;
  const daysRemaining = Math.max(0, daysInMonth - daysElapsed);

  const dailySpend = costs?.dailySpend || [];
  const latestDay = dailySpend.length >= 1 ? dailySpend[dailySpend.length - 1]?.total ?? 0 : 0;
  const prevDay = dailySpend.length >= 2 ? dailySpend[dailySpend.length - 2]?.total ?? 0 : 0;
  const dayDeltaPct = prevDay > 0 ? Math.round(((latestDay - prevDay) / prevDay) * 100) : 0;

  const totalResources = resources.length;
  const activeCount = resources.filter((r) =>
    ['running', 'available', 'active'].includes(String(r.status).toLowerCase())
  ).length;
  const stoppedCount = resources.filter((r) =>
    ['stopped', 'inactive'].includes(String(r.status).toLowerCase())
  ).length;

  const activeHourlyRunRate = resources.reduce(
    (sum, r) => sum + Number(r.estimatedHourlyUsd || 0),
    0
  );
  const activeMonthlyEst = resources.reduce(
    (sum, r) => sum + Number(r.estimatedMonthlyUsd || 0),
    0
  );

  const serviceCountEntries = Object.entries(
    resources.reduce((acc, r) => {
      acc[r.service] = (acc[r.service] || 0) + 1;
      return acc;
    }, {})
  ).sort((a, b) => b[1] - a[1]);

  const budgetUtilizationPct =
    budgetUsd > 0 ? Math.min(100, Math.round((forecastedTotal / budgetUsd) * 100)) : 0;
  const overBudget = forecastedTotal > budgetUsd;

  const forecastSourceLabel =
    costs?.forecastSource === 'aws-cost-explorer'
      ? 'Cost Explorer'
      : costs?.forecastSource === 'recent-burn-projection'
        ? `Burn ~$${Number(costs?.recentBurnRate || 0).toFixed(2)}/d`
        : costs?.forecastSource === 'run-rate-fallback'
          ? 'Run-Rate'
          : 'Simulated';

  return (
    <div className="space-y-4">
      {/* Horizon Mini-Statistics 6-Widget Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {/* 1. Used Till Date (MTD) */}
        <div className="hz-card flex items-center justify-between gap-3 p-4 transition hover:-translate-y-0.5">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-lightPrimary text-brand-500 dark:bg-navy-700 dark:text-white">
              <DollarSign className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-500 dark:text-navy-200">
                MTD Spend
              </p>
              <h3 className="font-mono text-xl font-bold text-navy-700 tabular-nums dark:text-white">
                {formatUsd(mtdTotal)}
              </h3>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                <span className="font-mono text-slate-400 dark:text-navy-200">
                  {formatUsd(dailyAvg)}/d
                </span>
                {dailySpend.length >= 2 && prevDay > 0 && (
                  <span
                    className={`font-mono font-bold ${
                      dayDeltaPct <= 0 ? 'text-emerald-500' : 'text-amber-500'
                    }`}
                  >
                    {dayDeltaPct > 0 ? `+${dayDeltaPct}%` : `${dayDeltaPct}%`}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onForceRefreshCosts}
            disabled={refreshingCosts}
            title={`Refresh Cost Explorer (${formatCacheTtl(costs?.cache)})`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-lightPrimary text-slate-500 transition hover:bg-brand-500 hover:text-white disabled:opacity-50 dark:bg-navy-700 dark:text-navy-200 dark:hover:bg-brand-400"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshingCosts ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* 2. Forecasted EOM */}
        <div className="hz-card flex items-center gap-3.5 p-4 transition hover:-translate-y-0.5">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${
              overBudget
                ? 'bg-rose-500/15 text-rose-500'
                : 'bg-lightPrimary text-brand-500 dark:bg-navy-700 dark:text-cyan-400'
            }`}
          >
            {overBudget ? <AlertTriangle className="h-5 w-5" /> : <TrendingUp className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-500 dark:text-navy-200">
              Forecasted EOM
            </p>
            <h3 className="font-mono text-xl font-bold text-navy-700 tabular-nums dark:text-white">
              {formatUsd(forecastedTotal)}
            </h3>
            <p className="mt-0.5 truncate font-mono text-[11px] font-semibold text-cyan-600 dark:text-cyan-400">
              +{formatUsd(remainingForecast)} · {forecastSourceLabel}
            </p>
          </div>
        </div>

        {/* 3. AWS Budget */}
        <div className="hz-card flex items-center gap-3.5 p-4 transition hover:-translate-y-0.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-lightPrimary text-brand-500 dark:bg-navy-700 dark:text-brand-300">
            <Wallet className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-slate-500 dark:text-navy-200" title={budgetName}>
              {budgetName}
            </p>
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-mono text-xl font-bold text-navy-700 tabular-nums dark:text-white">
                {formatUsd(budgetUsd)}
              </h3>
              <span
                className={`font-mono text-[11px] font-bold ${
                  overBudget ? 'text-rose-500' : 'text-emerald-500'
                }`}
              >
                {budgetUtilizationPct}%
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-navy-700">
              <div
                className={`h-full rounded-full transition-all ${
                  overBudget ? 'bg-rose-500' : 'bg-brand-500 dark:bg-brand-400'
                }`}
                style={{ width: `${budgetUtilizationPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* 4. Active Fleet */}
        <div className="hz-card flex items-center gap-3.5 p-4 transition hover:-translate-y-0.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500 dark:bg-navy-700 dark:text-emerald-400">
            <Server className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-500 dark:text-navy-200">
              Active Fleet
            </p>
            <h3 className="font-mono text-xl font-bold text-navy-700 tabular-nums dark:text-white">
              {activeCount}
              <span className="ml-1 text-sm font-medium text-slate-400 dark:text-navy-200">
                / {totalResources}
              </span>
            </h3>
            <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-navy-200">
              {stoppedCount} stopped · {selectedRegions.length} region{selectedRegions.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        {/* 5. Top Cost Driver */}
        <div className="hz-card flex items-center gap-3.5 p-4 transition hover:-translate-y-0.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-aws-orange dark:bg-navy-700">
            <Flame className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-500 dark:text-navy-200">
              Top Cost Driver
            </p>
            <h3
              className="truncate text-base font-bold text-navy-700 dark:text-white"
              title={topService?.service}
            >
              {topService ? topService.service : '—'}
            </h3>
            <p className="mt-0.5 font-mono text-[11px] font-semibold text-aws-orange tabular-nums">
              {topService ? `${formatUsd(topService.cost)} (${topService.sharePercent}%)` : '$0.00'}
            </p>
          </div>
        </div>

        {/* 6. Est. Fleet Run-Rate */}
        <div className="hz-card flex items-center gap-3.5 p-4 transition hover:-translate-y-0.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brandLinear to-brand-500 text-white shadow-sm">
            <Gauge className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-500 dark:text-navy-200">
              Est. Fleet Rate
            </p>
            <h3 className="font-mono text-xl font-bold text-navy-700 tabular-nums dark:text-white">
              ${activeMonthlyEst.toFixed(2)}
              <span className="text-xs font-medium text-slate-400">/mo</span>
            </h3>
            <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-navy-200 tabular-nums">
              ~${activeHourlyRunRate.toFixed(2)}/hr · {costs?.serviceBreakdown?.length || serviceCountEntries.length} billed svcs
            </p>
          </div>
        </div>
      </section>

      {/* Horizon Summary & Service Chips Strip */}
      <div className="hz-card flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <CalendarClock className="h-4 w-4 shrink-0 text-brand-500 dark:text-brand-300" />
          <span className="font-bold text-navy-700 dark:text-white">
            {costs?.excludeCredits !== false ? 'Gross Usage' : 'Net After Credits'}:
          </span>
          <span className="text-slate-500 dark:text-navy-200">
            <strong className="font-mono text-navy-700 dark:text-white">{formatUsd(mtdTotal)}</strong> over{' '}
            {daysElapsed}/{daysInMonth}d ({costs?.periodStart} → today, {daysRemaining}d left)
          </span>
          <span className="rounded-full bg-lightPrimary px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-navy-700 dark:text-navy-100">
            {formatCacheTtl(costs?.cache)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          {serviceCountEntries.slice(0, 8).map(([svc, count]) => (
            <span
              key={svc}
              className="rounded-lg bg-lightPrimary px-2 py-0.5 font-semibold text-navy-700 dark:bg-navy-700 dark:text-navy-100"
            >
              {count} {SERVICE_SHORT_LABELS[svc] || svc.toUpperCase()}
            </span>
          ))}
          {serviceCountEntries.length > 8 && (
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-slate-500 dark:bg-navy-900 dark:text-navy-200">
              +{serviceCountEntries.length - 8} more
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
