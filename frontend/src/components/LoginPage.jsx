import { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { login } from '../api/client.js';

export default function LoginPage({ onSuccess, loginConfigured = true }) {
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    if (!loginConfigured) {
      setError('Sign-in is not configured on this server.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await login(password);
      setPassword('');
      onSuccess?.();
    } catch (err) {
      setError(err?.message || 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--cp-bg)] px-4 py-10">
      <div className="w-full max-w-md rounded-[24px] border border-slate-200 bg-white p-8 shadow-horizon dark:border-white/10 dark:bg-navy-800">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-500 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-500">CloudPulse</p>
            <h1 className="text-xl font-bold text-navy-700 dark:text-white">Sign in</h1>
          </div>
        </div>
        <p className="mb-6 text-sm text-slate-500 dark:text-navy-200">
          Enter the CloudPulse password to open the dashboard and resource actions.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            name="username"
            autoComplete="username"
            value="cloudpulse"
            readOnly
            tabIndex={-1}
            aria-hidden="true"
            style={{ position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0,0,0,0)", whiteSpace: "nowrap", border: 0 }}
          />
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-navy-200">
              Password
            </span>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="h-11 w-full rounded-2xl border border-slate-200 bg-lightPrimary pl-10 pr-3 text-sm text-navy-700 outline-none ring-brand-500 focus:ring-2 dark:border-white/10 dark:bg-navy-900 dark:text-white"
                required
                disabled={submitting || !loginConfigured}
              />
            </div>
          </label>
          {error ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </p>
          ) : null}
          {!loginConfigured ? (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-200">
              Sign-in is unavailable until the server password is configured.
            </p>
          ) : null}
          <button
            type="submit"
            disabled={submitting || !loginConfigured || password.length === 0}
            className="inline-flex h-11 w-full items-center justify-center rounded-2xl bg-brand-500 text-sm font-bold text-white transition hover:bg-brand-600 disabled:opacity-50"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
