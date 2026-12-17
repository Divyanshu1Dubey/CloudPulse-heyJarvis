import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { BarChart3, TrendingUp, ChevronDown, ChevronUp, Sparkles, Server, Activity, Layers } from 'lucide-react';
import { PRODUCT_ORDER, PRODUCT_THEME, getWorkloadTheme } from './ProductPortfolioCards.jsx';

const SERVICE_COLORS = ['#422AFB', '#6AD2FF', '#05CD99', '#FFB547', '#7551FF', '#EE5D50'];

function mapAwsServiceToPluginId(awsServiceName = '') {
  const lower = awsServiceName.toLowerCase();
  if (lower.includes('container service') || lower === 'ecs') return 'ecs';
  if (lower.includes('container registry') || lower === 'ecr') return 'ecr';
  if (lower.includes('load balancing') || lower === 'elb') return 'elb';
  if (lower.includes('virtual private cloud') || lower === 'vpc') return 'nat';
  if (lower.includes('elasticache')) return 'elasticache';
  if (lower.includes('dynamodb')) return 'dynamodb';
  if (lower.includes('sagemaker')) return 'sagemaker';
  if (lower.includes('secrets manager')) return 'secretsmanager';
  if (lower.includes('key management') || lower === 'kms') return 'kms';
  if (lower.includes('waf')) return 'wafv2';
  if (lower.includes('cloudtrail')) return 'cloudtrail';
  if (lower.includes('bedrock')) return 'bedrock';
  if (lower.includes('codepipeline')) return 'codepipeline';
  if (lower.includes('ec2')) return 'ec2';
  if (lower.includes('s3') || lower.includes('simple storage')) return 's3';
  if (lower.includes('rds') || lower.includes('relational database')) return 'rds';
  if (lower.includes('lambda')) return 'lambda';
  return null;
}

function formatSignedUsd(value) {
  const num = Number(value || 0);
  return num < 0 ? `-$${Math.abs(num).toFixed(2)}` : `$${num.toFixed(2)}`;
}

function DailySpendTooltip({
  active,
  payload,
  label,
  chartMode,
  workloadOrder = PRODUCT_ORDER,
  workloadThemeMap = {},
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  const productEntries = workloadOrder
    .filter((p) => row?.[p] !== undefined)
    .map((p) => [p, Number(row[p] || 0)]);

  if (chartMode === 'forecast') {
    return (
      <div className="rounded-2xl border border-slate-100 bg-white p-3.5 text-xs text-navy-700 shadow-horizon dark:border-white/10 dark:bg-navy-800 dark:text-white dark:shadow-2xl">
        <div className="mb-2 flex items-center justify-between gap-4 border-b border-slate-100 pb-1.5 dark:border-white/10">
          <span className="font-mono font-bold">{row?.date || label}</span>
          <span className="rounded-full bg-lightPrimary px-2 py-0.5 font-mono text-[10px] font-bold text-brand-500 dark:bg-navy-700 dark:text-brand-300">
            {row?.isFuture ? 'Predicted' : 'Actual'}
          </span>
        </div>
        {row?.actualCumulative !== null && row?.actualCumulative !== undefined && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-navy-200">Actual MTD:</span>
            <span className="font-mono font-bold text-brand-500 dark:text-brand-300">
              {formatSignedUsd(row.actualCumulative)}
            </span>
          </div>
        )}
        {row?.predictedCumulative !== null && row?.predictedCumulative !== undefined && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-navy-200">Projected Trajectory:</span>
            <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">
              {formatSignedUsd(row.predictedCumulative)}
            </span>
          </div>
        )}
        {Array.isArray(row?.predictedRange) && row?.isFuture && (
          <div className="mt-1 flex items-center justify-between gap-4 text-[11px] text-slate-400 dark:text-navy-200">
            <span>Confidence Band:</span>
            <span className="font-mono">
              ${row.predictedRange[0].toFixed(2)} – ${row.predictedRange[1].toFixed(2)}
            </span>
          </div>
        )}
      </div>
    );
  }

  const entriesAlt = Object.entries(row?.services || {}).sort((a, b) => b[1] - a[1]);
  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-3.5 text-xs text-navy-700 shadow-horizon dark:border-white/10 dark:bg-navy-800 dark:text-white dark:shadow-2xl">
      <div className="mb-2 flex items-center justify-between gap-4 border-b border-slate-100 pb-1.5 dark:border-white/10">
        <span className="font-mono font-bold">{row?.date || label}</span>
        <span className="font-mono font-bold text-brand-500 dark:text-brand-300">
          {chartMode === 'cumulative'
            ? `MTD ${formatSignedUsd(row?.cumulativeTotal)}`
            : formatSignedUsd(row?.total)}
        </span>
      </div>
      {chartMode === 'cumulative' && (
        <div className="mb-1.5 flex items-center justify-between gap-4 text-slate-500 dark:text-navy-200">
          <span>Day Spend</span>
          <span className="font-mono font-semibold text-navy-700 dark:text-white">
            {formatSignedUsd(row?.total)}
          </span>
        </div>
      )}
      {productEntries.length > 0 && row?._byProduct ? (
        <div className="space-y-1">
          {productEntries.map(([prodName, amt]) => (
            <div key={prodName} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor:
                      workloadThemeMap[prodName]?.hex || PRODUCT_THEME[prodName]?.hex || '#422AFB',
                  }}
                />
                <span>
                  {workloadThemeMap[prodName]?.label || PRODUCT_THEME[prodName]?.label || prodName}
                </span>
              </span>
              <span className="font-mono font-semibold tabular-nums">{formatSignedUsd(amt)}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-1">
          {entriesAlt.slice(0, 6).map(([svc, amt]) => (
            <div key={svc} className="flex items-center justify-between gap-4">
              <span className="truncate">{svc}</span>
              <span className="font-mono font-semibold tabular-nums">{formatSignedUsd(amt)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CostCharts({
  costs,
  insights,
  resources = [],
  productSummary = null,
  selectedProduct = 'all',
  onSelectProduct,
  excludeCredits = true,
  onToggleExcludeCredits,
  activeServiceFilter,
  onSelectServiceFilter,
  isDark = false,
}) {
  const [chartMode, setChartMode] = useState('daily'); // 'daily' | 'cumulative' | 'forecast'
  const [stackDimension, setStackDimension] = useState('product'); // 'product' | 'service'
  const [rangeWindow, setRangeWindow] = useState('30d'); // '7d' | '14d' | '30d'
  const [showAllServices, setShowAllServices] = useState(false);

  const axisColor = isDark ? '#A3AED0' : '#707EAE';
  const gridColor = isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0';
  const tooltipStyle = {
    backgroundColor: isDark ? '#111C44' : '#FFFFFF',
    borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#E2E8F0',
    borderRadius: '14px',
    fontSize: '12px',
    color: isDark ? '#FFFFFF' : '#1B254B',
    boxShadow: isDark ? '0 20px 40px rgba(0,0,0,0.45)' : '14px 17px 40px 4px rgba(112, 144, 176, 0.12)',
  };

  const selectedProdBucket = useMemo(() => {
    if (selectedProduct === 'all') return null;
    return (productSummary?.products || []).find((p) => p.id === selectedProduct) || null;
  }, [productSummary, selectedProduct]);

  const serviceBreakdown = useMemo(() => {
    if (selectedProdBucket?.services?.length) {
      return selectedProdBucket.services.map((s) => ({
        service: s.service,
        serviceId: s.serviceId,
        instanceCount: s.instanceCount,
        cost: Number(s.mtdCost || 0),
        sharePercent: Number(s.sharePercent || 0),
        estimatedMonthlyUsd: Number(s.estimatedMonthlyUsd || 0),
      }));
    }
    return costs?.serviceBreakdown || [];
  }, [selectedProdBucket, costs?.serviceBreakdown]);

  const positiveBreakdown = useMemo(
    () => serviceBreakdown.filter((item) => item.cost > 0),
    [serviceBreakdown]
  );
  const positiveTotal = useMemo(
    () => positiveBreakdown.reduce((sum, item) => sum + item.cost, 0),
    [positiveBreakdown]
  );

  const dailySpendAll =
    productSummary?.dailyProductSpend?.length > 0
      ? productSummary.dailyProductSpend
      : costs?.dailyProductSpend?.length > 0
        ? costs.dailyProductSpend
        : costs?.dailySpend || [];

  const dailySpend = useMemo(() => {
    const sliced =
      rangeWindow === '7d'
        ? dailySpendAll.slice(-7)
        : rangeWindow === '14d'
          ? dailySpendAll.slice(-14)
          : dailySpendAll;
    if (selectedProduct === 'all') return sliced;
    return sliced.map((d) => ({
      ...d,
      total: Number((d[selectedProduct] !== undefined ? d[selectedProduct] : d.total) || 0),
    }));
  }, [dailySpendAll, rangeWindow, selectedProduct]);

  const dailyAverage = useMemo(() => {
    if (dailySpend.length === 0) return costs?.dailyAverage || 0;
    const sum = dailySpend.reduce((acc, d) => acc + Number(d.total || 0), 0);
    return Number((sum / dailySpend.length).toFixed(2));
  }, [dailySpend, costs?.dailyAverage]);

  const pluginCounts = useMemo(() => {
    const counts = {};
    for (const r of resources) {
      counts[r.service] = (counts[r.service] || 0) + 1;
    }
    return counts;
  }, [resources]);

  const fleetAnalyticsData = useMemo(() => {
    const map = {};
    for (const r of resources) {
      const label = r.serviceName || String(r.service || 'AWS').toUpperCase();
      if (!map[r.service]) {
        map[r.service] = { service: label, active: 0, stopped: 0, monthlyEst: 0 };
      }
      const st = String(r.status || '').toLowerCase();
      if (['running', 'available', 'active'].includes(st)) {
        map[r.service].active += 1;
      } else {
        map[r.service].stopped += 1;
      }
      map[r.service].monthlyEst = Number(
        (map[r.service].monthlyEst + Number(r.estimatedMonthlyUsd || 0)).toFixed(2)
      );
    }
    return Object.values(map).sort((a, b) => b.active + b.stopped - (a.active + a.stopped));
  }, [resources]);

  const serviceDayLookup = useMemo(() => {
    const m = new Map();
    for (const d of costs?.dailySpend || []) {
      m.set(d.date, d.services || {});
    }
    return m;
  }, [costs?.dailySpend]);

  const workloadKeys = useMemo(() => {
    if (productSummary?.products?.length > 0) {
      return productSummary.products.map((p) => p.id);
    }
    return PRODUCT_ORDER;
  }, [productSummary?.products]);

  const workloadThemeMap = useMemo(() => {
    const map = {};
    for (const p of productSummary?.products || []) {
      map[p.id] = getWorkloadTheme(p);
    }
    return map;
  }, [productSummary?.products]);

  const { barKeys, barColors, chartData } = useMemo(() => {
    if (stackDimension === 'product') {
      const keys = selectedProduct !== 'all' ? [selectedProduct] : workloadKeys;
      const colors = keys.map(
        (k, idx) => workloadThemeMap[k]?.hex || PRODUCT_THEME[k]?.hex || SERVICE_COLORS[idx % SERVICE_COLORS.length]
      );
      let runningCumulative = 0;
      const rows = dailySpend.map((day) => {
        runningCumulative = Number((runningCumulative + Number(day.total || 0)).toFixed(2));
        return {
          ...day,
          _byProduct: true,
          services: day.services || serviceDayLookup.get(day.date) || {},
          cumulativeTotal: runningCumulative,
        };
      });
      return { barKeys: keys, barColors: colors, chartData: rows };
    }

    const baseServices = costs?.serviceBreakdown || [];
    const topServices = baseServices.slice(0, 4).map((s) => s.service);
    const hasOther = baseServices.length > 4;
    const keys = hasOther ? [...topServices, 'Other'] : topServices;
    const colors = keys.map((_, idx) => SERVICE_COLORS[idx % SERVICE_COLORS.length]);

    let runningCumulative = 0;
    const rows = dailySpend.map((day) => {
      const svcMap = day.services || serviceDayLookup.get(day.date) || {};
      runningCumulative = Number((runningCumulative + Number(day.total || 0)).toFixed(2));
      const flat = { ...day, _byProduct: false, services: svcMap, cumulativeTotal: runningCumulative };
      let otherSum = 0;
      for (const [svc, amt] of Object.entries(svcMap)) {
        if (topServices.includes(svc)) {
          flat[svc] = amt;
        } else {
          otherSum += amt;
        }
      }
      if (hasOther) {
        flat.Other = Number(otherSum.toFixed(2));
      }
      return flat;
    });

    return { barKeys: keys, barColors: colors, chartData: rows };
  }, [dailySpend, stackDimension, selectedProduct, costs?.serviceBreakdown, serviceDayLookup, workloadKeys, workloadThemeMap]);

  const forecastSeries = insights?.forecastSeries || [];
  const anomalies = insights?.anomalies || [];
  const burnPattern = insights?.burnPattern || { weekdayAvg: 0, weekendAvg: 0 };

  const displayedServices = showAllServices ? serviceBreakdown : serviceBreakdown.slice(0, 6);
  const daysElapsed = Math.max(1, costs?.daysElapsed || dailySpendAll.length || 1);
  const daysInMonth = costs?.daysInMonth || 30;

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left (~66%): Horizon Total Spent / Cumulative / AI Forecast */}
        <div className="hz-card p-6 lg:col-span-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-poppins text-lg font-bold text-navy-700 dark:text-white">
                {chartMode === 'forecast'
                  ? 'Actual MTD vs. Forecasted Trajectory'
                  : chartMode === 'cumulative'
                    ? `Cumulative Spend (${
                        selectedProduct === 'all'
                          ? 'All Workloads'
                          : workloadThemeMap[selectedProduct]?.label ||
                            PRODUCT_THEME[selectedProduct]?.label ||
                            selectedProduct
                      })`
                    : stackDimension === 'product'
                      ? productSummary?.groupingMode === 'workload'
                        ? `Daily Spend by Workload (${
                            selectedProduct === 'all' ? 'All Active Workloads' : selectedProduct
                          })`
                        : `Daily Spend by Product (${
                            selectedProduct === 'all'
                              ? 'LEADX · VOIZ · KOLLECT · EXTRAS'
                              : PRODUCT_THEME[selectedProduct]?.label || selectedProduct
                          })`
                      : 'Daily Spend by AWS Service'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-navy-200">
                {chartMode === 'forecast' ? (
                  <>Solid indigo = actual cumulative · Dashed cyan = projected EOM trajectory</>
                ) : (
                  <>
                    {dailySpend[0]?.date || costs?.periodStart} to{' '}
                    {dailySpend[dailySpend.length - 1]?.date || costs?.periodEnd} · Avg{' '}
                    <span className="font-mono font-bold text-brand-500 dark:text-brand-300">
                      {formatSignedUsd(dailyAverage)}/day
                    </span>
                  </>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {chartMode === 'daily' && (
                <div className="inline-flex items-center rounded-xl bg-lightPrimary p-1 text-[11px] dark:bg-navy-900">
                  <button
                    type="button"
                    onClick={() => setStackDimension('product')}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition ${
                      stackDimension === 'product'
                        ? 'bg-white text-brand-500 shadow-sm dark:bg-navy-700 dark:text-white'
                        : 'text-slate-500 hover:text-navy-700 dark:text-navy-200 dark:hover:text-white'
                    }`}
                  >
                    <Layers className="h-3 w-3" />
                    <span>By Workload</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStackDimension('service')}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                      stackDimension === 'service'
                        ? 'bg-white text-brand-500 shadow-sm dark:bg-navy-700 dark:text-white'
                        : 'text-slate-500 hover:text-navy-700 dark:text-navy-200 dark:hover:text-white'
                    }`}
                  >
                    <span>By Service</span>
                  </button>
                </div>
              )}

              {chartMode !== 'forecast' && (
                <div className="inline-flex items-center rounded-xl bg-lightPrimary p-1 text-[11px] dark:bg-navy-900">
                  {[
                    { id: '7d', label: '7D' },
                    { id: '14d', label: '14D' },
                    { id: '30d', label: 'MTD' },
                  ].map((rng) => (
                    <button
                      key={rng.id}
                      type="button"
                      onClick={() => setRangeWindow(rng.id)}
                      className={`rounded-lg px-2.5 py-1 font-mono font-semibold transition ${
                        rangeWindow === rng.id
                          ? 'bg-white text-brand-500 shadow-sm dark:bg-navy-700 dark:text-white'
                          : 'text-slate-500 hover:text-navy-700 dark:text-navy-200 dark:hover:text-white'
                      }`}
                    >
                      {rng.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="inline-flex items-center rounded-xl bg-lightPrimary p-1 text-[11px] dark:bg-navy-900">
                <button
                  type="button"
                  onClick={() => setChartMode('daily')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition ${
                    chartMode === 'daily'
                      ? 'bg-white text-navy-700 shadow-sm dark:bg-navy-700 dark:text-white'
                      : 'text-slate-500 hover:text-navy-700 dark:text-navy-200 dark:hover:text-white'
                  }`}
                >
                  <BarChart3 className="h-3 w-3" />
                  <span>Daily</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('cumulative')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition ${
                    chartMode === 'cumulative'
                      ? 'bg-white text-brand-500 shadow-sm dark:bg-navy-700 dark:text-brand-300'
                      : 'text-slate-500 hover:text-navy-700 dark:text-navy-200 dark:hover:text-white'
                  }`}
                >
                  <TrendingUp className="h-3 w-3" />
                  <span>Cumulative</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('forecast')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition ${
                    chartMode === 'forecast'
                      ? 'bg-brand-500 text-white shadow-sm dark:bg-brand-400'
                      : 'text-slate-500 hover:text-navy-700 dark:text-navy-200 dark:hover:text-white'
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>AI Forecast</span>
                </button>
              </div>

              {onToggleExcludeCredits && (
                <div className="inline-flex items-center rounded-xl bg-lightPrimary p-1 text-[11px] dark:bg-navy-900">
                  <button
                    type="button"
                    onClick={() => onToggleExcludeCredits(true)}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                      excludeCredits
                        ? 'bg-aws-orange text-white shadow-sm'
                        : 'text-slate-500 hover:text-navy-700 dark:text-navy-200 dark:hover:text-white'
                    }`}
                  >
                    Excl. Credits
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleExcludeCredits(false)}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                      !excludeCredits
                        ? 'bg-cyan-600 text-white shadow-sm'
                        : 'text-slate-500 hover:text-navy-700 dark:text-navy-200 dark:hover:text-white'
                    }`}
                  >
                    Net Total
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="h-[300px] w-full">
            {chartMode === 'forecast' ? (
              forecastSeries.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={forecastSeries} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                    <defs>
                      <linearGradient id="actualBrandGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#422AFB" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#422AFB" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={{ stroke: gridColor }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `$${v}`}
                    />
                    <Tooltip
                      content={
                        <DailySpendTooltip
                          chartMode="forecast"
                          workloadOrder={workloadKeys}
                          workloadThemeMap={workloadThemeMap}
                        />
                      }
                    />
                    <Area
                      type="monotone"
                      dataKey="predictedRange"
                      stroke="none"
                      fill="#6AD2FF"
                      fillOpacity={0.18}
                      connectNulls
                    />
                    <Area
                      type="monotone"
                      dataKey="actualCumulative"
                      stroke="#422AFB"
                      strokeWidth={2.5}
                      fill="url(#actualBrandGrad)"
                      connectNulls={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="predictedCumulative"
                      stroke="#06B6D4"
                      strokeWidth={2.5}
                      strokeDasharray="6 4"
                      dot={false}
                      connectNulls
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-400">
                  Loading forecast projection...
                </div>
              )
            ) : chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                {chartMode === 'cumulative' ? (
                  <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                    <defs>
                      <linearGradient id="horizonAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#422AFB" stopOpacity={0.38} />
                        <stop offset="95%" stopColor="#7551FF" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={{ stroke: gridColor }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `$${v}`}
                    />
                    <Tooltip
                      content={
                        <DailySpendTooltip
                          chartMode="cumulative"
                          workloadOrder={workloadKeys}
                          workloadThemeMap={workloadThemeMap}
                        />
                      }
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulativeTotal"
                      stroke="#422AFB"
                      strokeWidth={2.5}
                      fill="url(#horizonAreaGrad)"
                    />
                  </ComposedChart>
                ) : (
                  <BarChart
                    data={chartData}
                    stackOffset="sign"
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={{ stroke: gridColor }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `$${v}`}
                    />
                    <Tooltip
                      content={
                        <DailySpendTooltip
                          chartMode="daily"
                          workloadOrder={workloadKeys}
                          workloadThemeMap={workloadThemeMap}
                        />
                      }
                      cursor={{ fill: isDark ? 'rgba(117, 81, 255, 0.1)' : 'rgba(66, 42, 251, 0.06)' }}
                    />
                    {dailyAverage > 0 && (
                      <ReferenceLine
                        y={dailyAverage}
                        stroke="#FF9900"
                        strokeDasharray="4 4"
                        strokeWidth={1.5}
                      />
                    )}
                    {barKeys.map((key, idx) => (
                      <Bar
                        key={key}
                        name={workloadThemeMap[key]?.label || PRODUCT_THEME[key]?.label || key}
                        dataKey={key}
                        stackId="spend"
                        fill={barColors[idx % barColors.length]}
                        radius={idx === barKeys.length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]}
                      />
                    ))}
                  </BarChart>
                )}
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No daily cost data available for this period.
              </div>
            )}
          </div>
        </div>

        {/* Right (~33%): Horizon PieChartCard Style Active Services Breakdown */}
        <div className="hz-card flex flex-col justify-between p-6 lg:col-span-4">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-poppins text-base font-bold text-navy-700 dark:text-white">
                  {selectedProduct !== 'all'
                    ? `Services · ${selectedProduct}`
                    : 'Active Services Breakdown'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-navy-200">
                  {serviceBreakdown.length} AWS services · Click to filter
                </p>
              </div>
              <div className="flex items-center gap-2">
                {selectedProduct !== 'all' && onSelectProduct && (
                  <button
                    type="button"
                    onClick={() => onSelectProduct('all')}
                    className="text-xs font-bold text-brand-500 hover:underline dark:text-brand-300"
                  >
                    All
                  </button>
                )}
                {activeServiceFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => onSelectServiceFilter('all')}
                    className="text-xs font-bold text-aws-orange hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="relative mx-auto my-2 h-36 w-36">
              {positiveBreakdown.length > 0 ? (
                <>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={positiveBreakdown}
                        dataKey="cost"
                        nameKey="service"
                        innerRadius={42}
                        outerRadius={64}
                        paddingAngle={2}
                        stroke="none"
                      >
                        {positiveBreakdown.map((entry, idx) => (
                          <Cell
                            key={entry.service}
                            fill={SERVICE_COLORS[idx % SERVICE_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => [`$${Number(value).toFixed(2)}`, 'MTD Spend']}
                        contentStyle={tooltipStyle}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-bold uppercase text-slate-400 dark:text-navy-200">
                      MTD
                    </span>
                    <span className="font-mono text-sm font-bold text-navy-700 tabular-nums dark:text-white">
                      ${positiveTotal >= 100 ? positiveTotal.toFixed(0) : positiveTotal.toFixed(2)}
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-400">
                  No data
                </div>
              )}
            </div>

            {/* Horizon PieCard Signature 2-Column Summary Box */}
            <div className="my-3 grid grid-cols-2 divide-x divide-slate-200 rounded-2xl bg-lightPrimary px-4 py-2.5 text-center shadow-sm dark:divide-white/10 dark:bg-navy-700">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-500 dark:text-navy-200">
                  MTD Total
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold text-navy-700 tabular-nums dark:text-white">
                  ${positiveTotal.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-500 dark:text-navy-200">
                  Monthly Pace
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold text-brand-500 tabular-nums dark:text-brand-300">
                  ${((positiveTotal / daysElapsed) * daysInMonth).toFixed(2)}
                </div>
              </div>
            </div>
          </div>

          <div>
            <div className={`space-y-1.5 ${showAllServices ? 'max-h-[210px] overflow-y-auto pr-1' : ''}`}>
              {displayedServices.map((item, idx) => {
                const pluginId = item.serviceId || mapAwsServiceToPluginId(item.service);
                const isSelected = pluginId && activeServiceFilter === pluginId;
                const isCredit = item.cost < 0;
                const color = isCredit ? '#05CD99' : SERVICE_COLORS[idx % SERVICE_COLORS.length];
                const resCount = item.instanceCount ?? (pluginId ? pluginCounts[pluginId] : null);

                return (
                  <button
                    key={item.service}
                    type="button"
                    disabled={!pluginId}
                    onClick={() => {
                      if (!pluginId) return;
                      onSelectServiceFilter(isSelected ? 'all' : pluginId);
                    }}
                    className={`w-full rounded-xl border px-3 py-1.5 text-left transition ${
                      isSelected
                        ? 'border-brand-500 bg-brand-500/10 dark:border-brand-400 dark:bg-brand-400/15'
                        : 'border-transparent bg-lightPrimary/70 hover:bg-lightPrimary dark:bg-navy-900/70 dark:hover:bg-navy-700'
                    } ${!pluginId ? 'cursor-default' : 'cursor-pointer'}`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex min-w-0 items-center gap-2 font-semibold text-navy-700 dark:text-white">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        <span className="truncate">{item.service}</span>
                        {resCount !== null && (
                          <span className="rounded-full bg-white px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-500 dark:bg-navy-800 dark:text-navy-200">
                            {resCount}
                          </span>
                        )}
                      </span>
                      <span
                        className={`ml-2 font-mono font-bold tabular-nums ${
                          isCredit ? 'text-emerald-500' : 'text-navy-700 dark:text-white'
                        }`}
                      >
                        {formatSignedUsd(item.cost)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-navy-700">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(2, item.sharePercent))}%`,
                            backgroundColor: color,
                          }}
                        />
                      </div>
                      <span className="font-mono text-[10px] font-medium text-slate-500 tabular-nums dark:text-navy-200">
                        {item.sharePercent}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {serviceBreakdown.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAllServices((v) => !v)}
                className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl bg-lightPrimary py-1.5 text-[11px] font-bold text-navy-700 transition hover:bg-slate-200/70 dark:bg-navy-900 dark:text-navy-100 dark:hover:bg-navy-700"
              >
                {showAllServices ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    <span>Show top 6 services</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    <span>Show all {serviceBreakdown.length} services</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Sub-Row Analytics: Fleet State & Spend Velocity */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="hz-card p-6 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-lightPrimary text-brand-500 dark:bg-navy-700 dark:text-brand-300">
                <Server className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-poppins text-sm font-bold text-navy-700 dark:text-white">
                  Fleet State Across Discovered Services
                </h3>
                <p className="text-xs text-slate-500 dark:text-navy-200">
                  Active vs. stopped resources across {fleetAnalyticsData.length} AWS service plugins
                </p>
              </div>
            </div>
          </div>
          <div className="h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={fleetAnalyticsData} layout="vertical" margin={{ top: 4, right: 16, left: 6, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                <XAxis type="number" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  dataKey="service"
                  type="category"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={84}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="active" name="Active / Running" stackId="fleet" fill="#05CD99" radius={[0, 0, 0, 0]} />
                <Bar dataKey="stopped" name="Stopped / Inactive" stackId="fleet" fill="#94A3B8" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="hz-card p-6 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-lightPrimary text-cyan-600 dark:bg-navy-700 dark:text-cyan-400">
                <Activity className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-poppins text-sm font-bold text-navy-700 dark:text-white">
                  Spend Velocity &amp; Anomaly Radar
                </h3>
                <p className="text-xs text-slate-500 dark:text-navy-200">
                  Weekday vs. weekend burn &amp; Z-score spike watch
                </p>
              </div>
            </div>
            <span className="rounded-full bg-lightPrimary px-3 py-1 font-mono text-[11px] font-bold text-navy-700 dark:bg-navy-700 dark:text-white">
              {anomalies.length} spike{anomalies.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="hz-subcard p-4">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-navy-200">
                Weekday Avg Burn
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-navy-700 tabular-nums dark:text-white">
                ${Number(burnPattern.weekdayAvg || 0).toFixed(2)}/d
              </div>
              <div className="mt-1 text-[11px] text-slate-400 dark:text-navy-200">
                Mon–Fri workload baseline
              </div>
            </div>
            <div className="hz-subcard p-4">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-navy-200">
                Weekend Avg Burn
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-brand-500 tabular-nums dark:text-brand-300">
                ${Number(burnPattern.weekendAvg || 0).toFixed(2)}/d
              </div>
              <div className="mt-1 text-[11px] text-slate-400 dark:text-navy-200">
                Sat–Sun baseline comparison
              </div>
            </div>
          </div>

          <div className="mt-3 space-y-2">
            {anomalies.length === 0 ? (
              <div className="hz-subcard px-4 py-3 text-xs text-slate-500 dark:text-navy-200">
                No significant daily spend spikes above rolling baseline detected this month.
              </div>
            ) : (
              anomalies.slice(0, 2).map((a) => (
                <div
                  key={a.date}
                  className="flex items-center justify-between rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-300">{a.date}</span>
                    <span className="ml-2 text-navy-700 dark:text-white">
                      +{a.pctAbove}% ({a.topService})
                    </span>
                  </div>
                  <span className="ml-2 shrink-0 font-mono font-bold text-rose-600 dark:text-rose-300">
                    ${a.amount.toFixed(2)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
