import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Cpu,
  Flame,
  Send,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import { askFinOpsAi } from '../api/client.js';

const QUICK_PROMPTS = [
  'Predict my end-of-month AWS spend & run-rate',
  'Where are my biggest idle & cost savings opportunities?',
  'Detect any billing spikes or anomalies this month',
  'Audit untagged resources for Cost Explorer attribution',
];

function getImpactBadge(impact) {
  const level = String(impact || 'medium').toLowerCase();
  if (level === 'high') {
    return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
  }
  if (level === 'low') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
  }
  return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
}

export default function AiInsightsPanel({
  insights,
  resources = [],
  selectedRegions = [],
  excludeCredits = true,
  onInspectResource,
}) {
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Ask me about forecasted end-of-month AWS spend, idle EC2/EBS waste, daily spend anomalies, or untagged cost allocation gaps.',
      source: 'predictive-engine',
      timestamp: new Date().toISOString(),
    },
  ]);

  const recommendations = insights?.recommendations || [];
  const anomalies = insights?.anomalies || [];
  const savingsUsd = Number(insights?.savingsOpportunityUsd || 0);
  const burnPattern = insights?.burnPattern || { weekdayAvg: 0, weekendAvg: 0 };
  const llmStatus = insights?.llmStatus || { enabled: false, mode: 'predictive-statistical-engine' };

  const resourceById = useMemo(() => {
    const map = new Map();
    for (const r of resources) {
      map.set(r.id, r);
    }
    return map;
  }, [resources]);

  const handleAsk = async (promptText) => {
    const clean = String(promptText ?? question).trim();
    if (!clean || asking) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    if (promptText == null) setQuestion('');
    setAsking(true);

    try {
      const resp = await askFinOpsAi({
        prompt: clean,
        regions: selectedRegions,
        excludeCredits,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: resp.answer || 'No response returned.',
          source: resp.source || 'finops-advisor',
          timestamp: resp.timestamp || new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          error: true,
          content: err.message || 'Failed to reach FinOps AI advisor.',
          source: 'error',
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <section id="ai-copilot" className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Left: FinOps Recommendations & Burn Pattern */}
      <div className="hz-card flex flex-col justify-between p-6 xl:col-span-7">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-400/15 dark:text-brand-300">
                <TrendingDown className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-navy-700 dark:text-white">
                  FinOps Recommendations & Optimization
                </h2>
                <p className="text-xs text-slate-500 dark:text-navy-200">
                  Live heuristic + telemetry findings across {resources.length} discovered resource
                  {resources.length === 1 ? '' : 's'}.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold tabular-nums text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                Est. Savings: ${savingsUsd.toFixed(2)}/mo
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-lightPrimary px-2.5 py-1 text-[11px] font-bold text-navy-700 dark:bg-navy-700 dark:text-white">
                <Cpu className="h-3 w-3 text-brand-500 dark:text-brand-300" />
                {llmStatus.enabled ? `LLM: ${llmStatus.provider}` : 'Statistical Engine'}
              </span>
            </div>
          </div>

          {/* Weekday vs Weekend Burn Strip */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="hz-subcard px-4 py-3">
              <span className="text-[11px] font-bold text-slate-500 dark:text-navy-200">
                Weekday Avg Burn
              </span>
              <p className="mt-1 text-base font-extrabold tabular-nums text-navy-700 dark:text-white">
                ${Number(burnPattern.weekdayAvg || 0).toFixed(2)}/day
              </p>
            </div>
            <div className="hz-subcard px-4 py-3">
              <span className="text-[11px] font-bold text-slate-500 dark:text-navy-200">
                Weekend Avg Burn
              </span>
              <p className="mt-1 text-base font-extrabold tabular-nums text-navy-700 dark:text-white">
                ${Number(burnPattern.weekendAvg || 0).toFixed(2)}/day
              </p>
            </div>
            <div className="hz-subcard px-4 py-3">
              <span className="text-[11px] font-bold text-slate-500 dark:text-navy-200">
                Spend Spikes Flagged
              </span>
              <p className="mt-1 flex items-center gap-1.5 text-base font-extrabold tabular-nums text-navy-700 dark:text-white">
                <Flame
                  className={`h-4 w-4 ${
                    anomalies.length > 0 ? 'text-rose-500' : 'text-emerald-500'
                  }`}
                />
                {anomalies.length}
              </p>
            </div>
          </div>

          {/* Recommendations List */}
          <div className="mt-5 space-y-3">
            {recommendations.length === 0 ? (
              <div className="hz-subcard flex items-center gap-3 px-4 py-6">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                <div>
                  <p className="text-sm font-bold text-navy-700 dark:text-white">
                    Fleet looks lean and well-governed
                  </p>
                  <p className="text-xs text-slate-500 dark:text-navy-200">
                    No immediate idle compute, orphaned storage, or untagged resource alerts detected.
                  </p>
                </div>
              </div>
            ) : (
              recommendations.map((rec, idx) => {
                const targetRes = rec.resourceId ? resourceById.get(rec.resourceId) : null;
                return (
                  <div
                    key={rec.id || `${rec.category}-${idx}`}
                    className="hz-subcard flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${getImpactBadge(
                            rec.impact
                          )}`}
                        >
                          {rec.impact || 'medium'} impact
                        </span>
                        <span className="text-[11px] font-bold text-brand-500 dark:text-brand-300">
                          {rec.category}
                        </span>
                        {Number(rec.monthlySavingsUsd) > 0 && (
                          <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                            Save ~${Number(rec.monthlySavingsUsd).toFixed(2)}/mo
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-navy-700 dark:text-white">
                        {rec.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-navy-200">
                        {rec.detail}
                      </p>
                    </div>

                    {targetRes && (
                      <button
                        type="button"
                        onClick={() => onInspectResource?.(targetRes)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-bold text-brand-500 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 dark:border-white/10 dark:bg-navy-800 dark:text-brand-300 dark:hover:bg-navy-700"
                      >
                        Inspect
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Right: Ask FinOps AI Copilot */}
      <div className="hz-card flex flex-col justify-between p-6 xl:col-span-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brandLinear text-white shadow-sm">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-navy-700 dark:text-white">
                  FinOps AI Copilot
                </h2>
                <p className="text-xs text-slate-500 dark:text-navy-200">
                  Grounded on live Cost Explorer & inventory context
                </p>
              </div>
            </div>
          </div>

          {/* Starter Prompt Pills */}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                disabled={asking}
                onClick={() => handleAsk(qp)}
                className="rounded-xl border border-slate-200/80 bg-lightPrimary px-2.5 py-1.5 text-left text-[11px] font-semibold text-navy-700 transition hover:border-brand-300 hover:text-brand-500 disabled:opacity-50 dark:border-white/10 dark:bg-navy-900 dark:text-navy-200 dark:hover:text-white"
              >
                {qp}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div className="mt-4 max-h-[340px] space-y-3 overflow-y-auto pr-1">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'ml-8 bg-brand-500 text-white shadow-sm dark:bg-brand-400'
                    : msg.error
                      ? 'border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
                      : 'mr-4 bg-lightPrimary text-navy-700 dark:bg-navy-900 dark:text-white'
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold uppercase opacity-75">
                  <span className="inline-flex items-center gap-1">
                    {msg.role === 'assistant' && !msg.error && <Bot className="h-3 w-3" />}
                    {msg.error && <AlertTriangle className="h-3 w-3" />}
                    {msg.role === 'user' ? 'You' : msg.source || 'FinOps AI'}
                  </span>
                  <span>
                    {msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString() : ''}
                  </span>
                </div>
                <p className="whitespace-pre-line">{msg.content}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Prompt Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk(null);
          }}
          className="mt-4 flex items-center gap-2 border-t border-slate-200/70 pt-4 dark:border-white/10"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about forecasts, credits, anomalies, or waste..."
            className="hz-control flex-1 px-3.5 py-2.5 text-xs"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-brand-400"
          >
            <Send className="h-3.5 w-3.5" />
            {asking ? 'Thinking...' : 'Ask'}
          </button>
        </form>
      </div>
    </section>
  );
}
