import React from 'react';
import { PhoneCall, Landmark, Mic, Layers, CheckCircle2, RotateCcw, Box, Cpu, Shield } from 'lucide-react';

export const PRODUCT_ORDER = ['LeadX', 'Voiz', 'Kollect', 'Extras'];

const COLOR_STYLES = {
  indigo: {
    hex: '#422AFB',
    pill: 'bg-brand-500/10 text-brand-500 dark:bg-brand-400/20 dark:text-brand-200',
    ring: 'ring-2 ring-brand-500 dark:ring-brand-400',
    bar: 'bg-brand-500 dark:bg-brand-400',
    iconBox: 'bg-lightPrimary text-brand-500 dark:bg-navy-700 dark:text-brand-300',
  },
  violet: {
    hex: '#7551FF',
    pill: 'bg-violet-500/10 text-violet-600 dark:bg-violet-400/20 dark:text-violet-300',
    ring: 'ring-2 ring-violet-500 dark:ring-violet-400',
    bar: 'bg-violet-500 dark:bg-violet-400',
    iconBox: 'bg-lightPrimary text-violet-600 dark:bg-navy-700 dark:text-violet-300',
  },
  cyan: {
    hex: '#06B6D4',
    pill: 'bg-cyan-500/10 text-cyan-600 dark:bg-cyan-400/20 dark:text-cyan-300',
    ring: 'ring-2 ring-cyan-500 dark:ring-cyan-400',
    bar: 'bg-cyan-500 dark:bg-cyan-400',
    iconBox: 'bg-lightPrimary text-cyan-600 dark:bg-navy-700 dark:text-cyan-300',
  },
  emerald: {
    hex: '#05CD99',
    pill: 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/20 dark:text-emerald-300',
    ring: 'ring-2 ring-emerald-500 dark:ring-emerald-400',
    bar: 'bg-emerald-500 dark:bg-emerald-400',
    iconBox: 'bg-lightPrimary text-emerald-600 dark:bg-navy-700 dark:text-emerald-300',
  },
  rose: {
    hex: '#EE5D50',
    pill: 'bg-rose-500/10 text-rose-600 dark:bg-rose-400/20 dark:text-rose-300',
    ring: 'ring-2 ring-rose-500 dark:ring-rose-400',
    bar: 'bg-rose-500 dark:bg-rose-400',
    iconBox: 'bg-lightPrimary text-rose-600 dark:bg-navy-700 dark:text-rose-300',
  },
  amber: {
    hex: '#FF9900',
    pill: 'bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
    ring: 'ring-2 ring-aws-orange',
    bar: 'bg-aws-orange',
    iconBox: 'bg-lightPrimary text-aws-orange dark:bg-navy-700 dark:text-aws-orange',
  },
};

export const PRODUCT_THEME = {
  LeadX: {
    id: 'LeadX',
    label: 'LEADX',
    subtitle: 'Automated calling & lead ingestion',
    icon: PhoneCall,
    ...COLOR_STYLES.indigo,
  },
  Voiz: {
    id: 'Voiz',
    label: 'VOIZ',
    subtitle: 'Conversational & voice AI infra',
    icon: Mic,
    ...COLOR_STYLES.violet,
  },
  Kollect: {
    id: 'Kollect',
    label: 'KOLLECT',
    subtitle: 'Collections & recovery suite',
    icon: Landmark,
    ...COLOR_STYLES.cyan,
  },
  Extras: {
    id: 'Extras',
    label: 'EXTRAS',
    subtitle: 'Shared infra, staging & untagged',
    icon: Layers,
    ...COLOR_STYLES.amber,
  },
};

export function getWorkloadTheme(prodOrName, colorOverride = null) {
  if (typeof prodOrName === 'string' && PRODUCT_THEME[prodOrName]) {
    return PRODUCT_THEME[prodOrName];
  }
  const prod = typeof prodOrName === 'object' && prodOrName ? prodOrName : { id: String(prodOrName || 'Extras') };
  if (PRODUCT_THEME[prod.id]) return PRODUCT_THEME[prod.id];

  const colorKey = colorOverride || prod.color || 'indigo';
  const palette = COLOR_STYLES[colorKey] || COLOR_STYLES.indigo;
  const lower = String(prod.id || prod.name || '').toLowerCase();
  const icon = lower.includes('sagemaker') || lower.includes('ml')
    ? Cpu
    : lower.includes('audit') || lower.includes('account')
      ? Shield
      : Box;

  return {
    id: prod.id,
    label: prod.name || prod.id,
    subtitle: prod.subtitle || 'AWS Workload',
    icon,
    ...palette,
  };
}

export function ProductBadge({ product = 'Extras', size = 'sm' }) {
  const theme = getWorkloadTheme(product);
  const Icon = theme.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-mono font-semibold ${theme.pill} ${
        size === 'xs' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
      }`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span className="max-w-[140px] truncate">{theme.label || theme.id}</span>
    </span>
  );
}

function formatUsd(val) {
  return `$${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function ProductPortfolioCards({
  productSummary,
  selectedProduct = 'all',
  onSelectProduct,
}) {
  const products = productSummary?.products || [];
  if (products.length === 0) return null;

  const isDynamicWorkloadMode = productSummary?.groupingMode === 'workload';
  let orderedProducts;
  if (isDynamicWorkloadMode) {
    orderedProducts = products;
  } else {
    const productMap = new Map(products.map((p) => [p.id, p]));
    orderedProducts = PRODUCT_ORDER.map((id) => productMap.get(id)).filter(Boolean);
    for (const p of products) {
      if (!PRODUCT_ORDER.includes(p.id)) orderedProducts.push(p);
    }
  }

  return (
    <section id="product-portfolio" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className="font-poppins text-base font-bold text-navy-700 dark:text-white">
            {isDynamicWorkloadMode
              ? 'AWS Workloads & Cost Centers'
              : 'Predixion AI Product Cost Centers'}
          </h2>
          <span className="text-xs text-slate-500 dark:text-navy-200">
            Click any workload card to filter analytics &amp; inventory
          </span>
        </div>

        {selectedProduct !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectProduct('all')}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand-500/10 px-3 py-1 text-xs font-bold text-brand-500 transition hover:bg-brand-500/20 dark:bg-brand-400/20 dark:text-brand-200"
          >
            <RotateCcw className="h-3 w-3" />
            <span>
              Filtered: {getWorkloadTheme(selectedProduct).label || selectedProduct} · Reset
            </span>
          </button>
        )}
      </div>

      <div
        className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${
          orderedProducts.length === 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'
        }`}
      >
        {orderedProducts.map((prod) => {
          const theme = getWorkloadTheme(prod);
          const Icon = theme.icon;
          const isSelected = selectedProduct === prod.id;
          const isDimmed = selectedProduct !== 'all' && !isSelected;
          const svcEntries = Object.entries(prod.serviceCounts || {});

          return (
            <button
              key={prod.id}
              type="button"
              onClick={() => onSelectProduct(isSelected ? 'all' : prod.id)}
              className={`hz-card group flex flex-col justify-between p-5 text-left transition ${
                isSelected
                  ? theme.ring
                  : isDimmed
                    ? 'opacity-55 hover:-translate-y-0.5 hover:opacity-95'
                    : 'hover:-translate-y-0.5'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${theme.iconBox}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-navy-700 dark:text-white">
                          {theme.label || prod.name}
                        </span>
                        {isSelected && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />}
                      </div>
                      <p className="truncate text-[11px] text-slate-500 dark:text-navy-200">
                        {theme.subtitle}
                      </p>
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${theme.pill}`}>
                    {prod.sharePercent}%
                  </span>
                </div>

                {/* MTD Spend & Est Rate */}
                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-navy-200">
                      MTD Spend
                    </div>
                    <div className="font-mono text-2xl font-bold tracking-tight text-navy-700 tabular-nums dark:text-white">
                      {formatUsd(prod.mtdSpend)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-navy-200">
                      Est. Fleet Rate
                    </div>
                    <div className="font-mono text-xs font-bold text-brand-500 tabular-nums dark:text-brand-300">
                      {formatUsd(prod.estimatedMonthlyRunRate)}/mo
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-navy-700">
                  <div
                    className={`h-full rounded-full transition-all ${theme.bar}`}
                    style={{ width: `${Math.min(100, Math.max(4, prod.sharePercent))}%` }}
                  />
                </div>
              </div>

              {/* Service Counts & Status Footer */}
              <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3 dark:border-white/10">
                <div className="flex flex-wrap gap-1">
                  {svcEntries.length === 0 ? (
                    <span className="font-mono text-[10px] text-slate-400 dark:text-navy-200">
                      No resources in active regions
                    </span>
                  ) : (
                    <>
                      {svcEntries.slice(0, 4).map(([svcName, count]) => (
                        <span
                          key={svcName}
                          className="rounded-lg bg-lightPrimary px-2 py-0.5 font-mono text-[10px] font-semibold text-navy-700 dark:bg-navy-900 dark:text-navy-100"
                        >
                          {svcName} ({count})
                        </span>
                      ))}
                      {svcEntries.length > 4 && (
                        <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-500 dark:bg-navy-700 dark:text-navy-200">
                          +{svcEntries.length - 4}
                        </span>
                      )}
                    </>
                  )}
                </div>

                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{prod.runningCount} active</span>
                  </span>
                  <span className="text-slate-500 tabular-nums dark:text-navy-200">
                    {prod.totalResources} total · proj {formatUsd(prod.projectedMonthlyUsd)}/mo
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
