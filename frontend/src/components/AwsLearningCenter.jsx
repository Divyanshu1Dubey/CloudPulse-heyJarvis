import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import {
  askLearningAssistant,
  fetchLearningTopics,
  reloadLearningEnv,
} from '../api/client.js';

const STARTER_DOUBTS = [
  'Do I still pay AWS charges when an EC2 instance is stopped?',
  'Why does "EC2 - Other" spike with NAT Gateways and how do I fix it?',
  'Explain gp2 vs gp3 EBS volumes and zero-downtime migration',
  'How does CloudPulse exclude AWS Credits from net invoice billing?',
];

const ENV_SNIPPET = `# Add any ONE of these keys inside CloudPulse/.env
OPENAI_API_KEY=sk-...
# or
ANTHROPIC_API_KEY=sk-ant-...
# or
GEMINI_API_KEY=AIza...`;

function FormattedAnswer({ text }) {
  const blocks = String(text || '').split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2 text-xs leading-relaxed">
      {blocks.map((block, idx) => {
        if (block.startsWith('```') && block.endsWith('```')) {
          const code = block.replace(/^```[^\n]*\n?/, '').replace(/```$/, '').trim();
          return (
            <pre
              key={idx}
              className="overflow-x-auto rounded-xl bg-navy-900 p-3 font-mono text-[11px] text-emerald-300"
            >
              <code>{code}</code>
            </pre>
          );
        }
        return (
          <p key={idx} className="whitespace-pre-line">
            {block.split(/(`[^`]+`)/g).map((part, pIdx) =>
              part.startsWith('`') && part.endsWith('`') ? (
                <code
                  key={pIdx}
                  className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[11px] text-navy-700 dark:bg-navy-700 dark:text-brand-200"
                >
                  {part.slice(1, -1)}
                </code>
              ) : (
                part
              )
            )}
          </p>
        );
      })}
    </div>
  );
}

export default function AwsLearningCenter({ initialStatus = null, onStatusChange }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [topics, setTopics] = useState([]);
  const [categories, setCategories] = useState([]);
  const [libraryTotal, setLibraryTotal] = useState(0);
  const [loadingTopics, setLoadingTopics] = useState(true);
  const [activeTopicId, setActiveTopicId] = useState(null);

  const [llmStatus, setLlmStatus] = useState(initialStatus);
  const [reloadingEnv, setReloadingEnv] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [copiedCliId, setCopiedCliId] = useState(null);

  const [prompt, setPrompt] = useState('');
  const [asking, setAsking] = useState(false);
  const [apiKeyGateError, setApiKeyGateError] = useState(null);
  const [messages, setMessages] = useState([
    {
      id: 'learn-welcome',
      role: 'assistant',
      content:
        'Ask any Amazon Web Services (AWS) architecture, CLI, IAM, networking, or FinOps doubt. Non-AWS questions are politely declined by policy.',
      timestamp: new Date().toISOString(),
    },
  ]);

  const chatEndRef = useRef(null);

  const loadTopics = useCallback(
    async (q = searchQuery, category = selectedCategory) => {
      setLoadingTopics(true);
      try {
        const res = await fetchLearningTopics({ q, category });
        setTopics(res.topics || []);
        setCategories(res.categories || []);
        setLibraryTotal(res.libraryTotal || res.topics?.length || 0);
        if (res.llmStatus) {
          setLlmStatus(res.llmStatus);
          onStatusChange?.(res.llmStatus);
        }
        if (!activeTopicId && res.topics?.length > 0) {
          setActiveTopicId(res.topics[0].id);
        }
      } finally {
        setLoadingTopics(false);
      }
    },
    [searchQuery, selectedCategory, activeTopicId, onStatusChange]
  );

  useEffect(() => {
    loadTopics(searchQuery, selectedCategory).catch(() => {});
  }, [searchQuery, selectedCategory]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const activeTopic =
    topics.find((t) => t.id === activeTopicId) || topics[0] || null;

  const handleReloadEnv = async () => {
    setReloadingEnv(true);
    try {
      const next = await reloadLearningEnv();
      setLlmStatus(next);
      onStatusChange?.(next);
      if (next.enabled) setApiKeyGateError(null);
    } finally {
      setReloadingEnv(false);
    }
  };

  const handleCopySnippet = () => {
    navigator.clipboard?.writeText(ENV_SNIPPET).catch(() => {});
    setCopiedEnv(true);
    setTimeout(() => setCopiedEnv(false), 1500);
  };

  const handleCopyCli = (topic) => {
    if (!topic?.cliOrCodeExample) return;
    navigator.clipboard?.writeText(topic.cliOrCodeExample).catch(() => {});
    setCopiedCliId(topic.id);
    setTimeout(() => setCopiedCliId(null), 1500);
  };

  const handleAsk = async (questionOverride) => {
    const clean = String(questionOverride ?? prompt).trim();
    if (!clean || asking) return;

    const history = messages
      .filter((m) => m.id !== 'learn-welcome' && !m.error)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        role: 'user',
        content: clean,
        timestamp: new Date().toISOString(),
      },
    ]);
    if (questionOverride == null) setPrompt('');
    setAsking(true);
    setApiKeyGateError(null);

    try {
      const res = await askLearningAssistant({ prompt: clean, history });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.answer || 'No response generated.',
          refused: Boolean(res.refused),
          source: res.source || `${res.provider}:${res.model}`,
          relatedTopicIds: res.relatedTopicIds || [],
          timestamp: res.timestamp || new Date().toISOString(),
        },
      ]);
    } catch (err) {
      if (err.requiresApiKey || err.status === 503) {
        setApiKeyGateError(err.message || 'Configure an LLM API key in .env to enable AI doubts.');
        if (err.data?.llmStatus) {
          setLlmStatus(err.data.llmStatus);
          onStatusChange?.(err.data.llmStatus);
        }
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          error: true,
          content:
            err.message ||
            'Unable to reach AWS Learning Assistant. Offline Knowledge Base search below remains 100% available.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const llmConnected = Boolean(llmStatus?.enabled && llmStatus?.configured);

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Left: Curated Offline AWS Knowledge Base */}
      <section className="hz-card flex flex-col p-6 xl:col-span-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-400/15 dark:text-brand-300">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold tracking-tight text-navy-700 dark:text-white">
                  AWS Architecture & FinOps Guides
                </h2>
                <span className="rounded-full bg-lightPrimary px-2.5 py-0.5 text-[11px] font-bold text-brand-500 dark:bg-navy-700 dark:text-brand-300">
                  {libraryTotal} Offline Guides
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-navy-200">
                Always available locally — zero API key required to study AWS patterns & CLI recipes.
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search EC2, gp3, NAT..."
              className="hz-control w-full py-1.5 pl-8 pr-7 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy-700 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {['all', ...categories].map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                  active
                    ? 'border-brand-500 bg-brand-500 text-white shadow-sm dark:border-brand-400 dark:bg-brand-400'
                    : 'border-slate-200/80 bg-lightPrimary text-slate-600 hover:text-navy-700 dark:border-white/10 dark:bg-navy-900 dark:text-navy-200 dark:hover:text-white'
                }`}
              >
                {cat === 'all' ? 'All Topics' : cat}
              </button>
            );
          })}
        </div>

        {/* Split Topic List & Reader */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-5">
            {loadingTopics && topics.length === 0 ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-14 animate-pulse rounded-xl bg-lightPrimary dark:bg-navy-700" />
                ))}
              </div>
            ) : topics.length === 0 ? (
              <div className="hz-subcard p-4 text-center text-xs text-slate-500 dark:text-navy-200">
                No topics matched "{searchQuery}".
              </div>
            ) : (
              topics.map((topic) => {
                const selected = activeTopic?.id === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => setActiveTopicId(topic.id)}
                    className={`w-full rounded-2xl border p-3 text-left transition ${
                      selected
                        ? 'border-brand-500 bg-brand-50/60 shadow-sm dark:border-brand-400 dark:bg-brand-400/15'
                        : 'border-slate-200/70 bg-lightPrimary/60 hover:bg-lightPrimary dark:border-white/10 dark:bg-navy-900/60 dark:hover:bg-navy-700/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-white px-2 py-0.5 text-[10px] font-extrabold uppercase text-brand-500 dark:bg-navy-800 dark:text-brand-300">
                        {topic.serviceTag}
                      </span>
                      <span className="truncate text-[10px] font-semibold text-slate-400">
                        {topic.category}
                      </span>
                    </div>
                    <h3 className="mt-1.5 line-clamp-2 text-xs font-bold text-navy-700 dark:text-white">
                      {topic.title}
                    </h3>
                  </button>
                );
              })
            )}
          </div>

          {/* Selected Topic Reader */}
          <div className="lg:col-span-7">
            {activeTopic ? (
              <div className="hz-subcard space-y-4 p-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-brand-500 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white dark:bg-brand-400">
                      {activeTopic.serviceTag}
                    </span>
                    {activeTopic.docsUrl && (
                      <a
                        href={activeTopic.docsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-500 hover:underline dark:text-brand-300"
                      >
                        AWS Docs <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <h3 className="mt-2 text-base font-extrabold text-navy-700 dark:text-white">
                    {activeTopic.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-navy-200">
                    {activeTopic.summary}
                  </p>
                </div>

                {activeTopic.keyConcepts?.length > 0 && (
                  <div>
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-navy-200">
                      Key Engineering Points
                    </h4>
                    <ul className="mt-2 space-y-1.5">
                      {activeTopic.keyConcepts.map((kc, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 text-xs text-navy-700 dark:text-white"
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          <span>{kc}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeTopic.costOptimizationTip && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200">
                    <span className="font-extrabold">FinOps Tip: </span>
                    {activeTopic.costOptimizationTip}
                  </div>
                )}

                {activeTopic.cliOrCodeExample && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-navy-200">
                        <Terminal className="h-3.5 w-3.5" /> AWS CLI Recipe
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyCli(activeTopic)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-500 hover:underline dark:text-brand-300"
                      >
                        {copiedCliId === activeTopic.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-500" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy CLI
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="overflow-x-auto rounded-xl bg-navy-900 p-3 font-mono text-[11px] text-emerald-300">
                      <code>{activeTopic.cliOrCodeExample}</code>
                    </pre>
                  </div>
                )}

                {activeTopic.sampleDoubts?.length > 0 && (
                  <div>
                    <h4 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-navy-200">
                      Ask Tutor About This Topic
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {activeTopic.sampleDoubts.map((doubt) => (
                        <button
                          key={doubt}
                          type="button"
                          onClick={() => handleAsk(doubt)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-left text-[11px] font-semibold text-navy-700 hover:border-brand-300 hover:text-brand-500 dark:border-white/10 dark:bg-navy-800 dark:text-white"
                        >
                          {doubt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Right: Gated AWS-Only LLM Assistant */}
      <section className="hz-card flex flex-col justify-between p-6 xl:col-span-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brandLinear text-white shadow-sm">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-navy-700 dark:text-white">
                  AWS Tutor Assistant
                </h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-lightPrimary px-2 py-0.5 text-[10px] font-bold text-navy-700 dark:bg-navy-700 dark:text-white">
                    <ShieldCheck className="h-3 w-3 text-emerald-500" />
                    AWS-Only Guarded
                  </span>
                  {llmConnected ? (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      {llmStatus.provider}:{llmStatus.model}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                      <Lock className="h-3 w-3" /> API Key Needed
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={reloadingEnv}
              onClick={handleReloadEnv}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-lightPrimary px-2.5 py-1.5 text-[11px] font-bold text-navy-700 hover:border-brand-300 disabled:opacity-50 dark:border-white/10 dark:bg-navy-700 dark:text-white"
            >
              <RefreshCw className={`h-3 w-3 ${reloadingEnv ? 'animate-spin' : ''}`} />
              Reload .env
            </button>
          </div>

          {/* Gated LLM Key Banner when missing */}
          {(!llmConnected || apiKeyGateError) && (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-amber-800 dark:text-amber-300">
                  <KeyRound className="h-4 w-4 shrink-0" />
                  <span>Optional LLM Key Required for Interactive AI Doubts</span>
                </div>
                <button
                  type="button"
                  onClick={handleCopySnippet}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-amber-800 shadow-sm dark:bg-navy-800 dark:text-amber-200"
                >
                  {copiedEnv ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedEnv ? 'Copied' : 'Copy .env'}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-amber-800/90 dark:text-amber-200">
                {apiKeyGateError ||
                  llmStatus?.message ||
                  'Add an OpenAI, Anthropic, or Gemini key to .env, then click Reload .env.'}
              </p>
              <pre className="mt-2 overflow-x-auto rounded-xl bg-navy-900 p-2.5 font-mono text-[10px] text-amber-200">
                <code>{ENV_SNIPPET}</code>
              </pre>
            </div>
          )}

          {/* Starter Questions */}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {STARTER_DOUBTS.map((sq) => (
              <button
                key={sq}
                type="button"
                disabled={asking}
                onClick={() => handleAsk(sq)}
                className="rounded-xl border border-slate-200/80 bg-lightPrimary px-2.5 py-1.5 text-left text-[11px] font-semibold text-navy-700 transition hover:border-brand-300 hover:text-brand-500 disabled:opacity-50 dark:border-white/10 dark:bg-navy-900 dark:text-navy-200 dark:hover:text-white"
              >
                {sq}
              </button>
            ))}
          </div>

          {/* Chat Thread */}
          <div className="mt-4 max-h-[360px] space-y-3 overflow-y-auto pr-1">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-2xl px-4 py-3 ${
                  m.role === 'user'
                    ? 'ml-8 bg-brand-500 text-white shadow-sm dark:bg-brand-400'
                    : m.error
                      ? 'border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
                      : 'mr-4 bg-lightPrimary text-navy-700 dark:bg-navy-900 dark:text-white'
                }`}
              >
                <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase opacity-75">
                  <span className="inline-flex items-center gap-1">
                    {m.role === 'assistant' && <Bot className="h-3 w-3" />}
                    {m.role === 'user' ? 'You' : m.source || 'AWS Tutor'}
                  </span>
                  <span>
                    {m.timestamp ? new Date(m.timestamp).toLocaleTimeString() : ''}
                  </span>
                </div>
                <FormattedAnswer text={m.content} />

                {Array.isArray(m.relatedTopicIds) && m.relatedTopicIds.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {m.relatedTopicIds.map((tid) => (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => setActiveTopicId(tid)}
                        className="rounded-lg bg-white px-2 py-0.5 text-[10px] font-bold text-brand-500 shadow-sm hover:underline dark:bg-navy-800 dark:text-brand-300"
                      >
                        Guide: {tid}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk(null);
          }}
          className="mt-4 flex items-center gap-2 border-t border-slate-200/70 pt-4 dark:border-white/10"
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask an AWS question..."
            className="hz-control flex-1 px-3.5 py-2.5 text-xs"
          />
          <button
            type="submit"
            disabled={asking || !prompt.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-brand-400"
          >
            <Send className="h-3.5 w-3.5" />
            {asking ? 'Asking...' : 'Ask'}
          </button>
        </form>
      </section>
    </div>
  );
}
