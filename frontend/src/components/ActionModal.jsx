import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Play,
  RotateCw,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react';
import { StatusBadge } from './ResourceTable.jsx';

const ACTION_CONFIG = {
  start: {
    title: 'Start EC2 Instance',
    buttonLabel: 'Start Instance',
    icon: Play,
    iconWrap:
      'bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    buttonClass:
      'bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm',
    summary:
      'Boots the EC2 instance and resumes compute hourly billing in AWS.',
  },
  stop: {
    title: 'Stop EC2 Instance',
    buttonLabel: 'Stop Instance',
    icon: Square,
    iconWrap:
      'bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    buttonClass:
      'bg-rose-500 hover:bg-rose-600 text-white shadow-sm',
    summary:
      'Gracefully shuts down the EC2 instance and halts compute charges (EBS storage charges remain).',
  },
  reboot: {
    title: 'Reboot EC2 Instance',
    buttonLabel: 'Reboot Instance',
    icon: RotateCw,
    iconWrap:
      'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    buttonClass:
      'bg-amber-500 hover:bg-amber-600 text-white shadow-sm',
    summary:
      'Performs an OS-level reboot without altering public/private IP associations or EBS mounts.',
  },
};

export default function ActionModal({
  modalState,
  demoMode,
  submitting = false,
  onClose,
  onConfirm,
}) {
  const [confirmText, setConfirmText] = useState('');

  useEffect(() => {
    setConfirmText('');
  }, [modalState?.action, modalState?.resource?.id]);

  useEffect(() => {
    if (!modalState) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [modalState, submitting, onClose]);

  if (!modalState?.resource || !modalState?.action) return null;

  const { action, resource } = modalState;
  const cfg = ACTION_CONFIG[action] || ACTION_CONFIG.stop;
  const ActionIcon = cfg.icon;

  const envVal = String(
    resource.env ||
      resource.environment ||
      resource.tags?.Environment ||
      resource.tags?.Env ||
      ''
  ).toLowerCase();
  const requiresTypedConfirm = ['prod', 'production', 'prd'].includes(envVal) && action !== 'start';
  const expectedMatch =
    confirmText.trim() === String(resource.id || '').trim() ||
    (resource.name && confirmText.trim() === String(resource.name).trim());
  const confirmDisabled = submitting || (requiresTypedConfirm && !expectedMatch);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-navy-900/60 backdrop-blur-sm"
        onClick={() => !submitting && onClose?.()}
      />

      <div className="hz-card relative z-10 w-full max-w-md overflow-hidden p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${cfg.iconWrap}`}
            >
              <ActionIcon className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-navy-700 dark:text-white">
                {cfg.title}
              </h3>
              <p className="text-xs font-medium text-slate-500 dark:text-navy-200">
                {demoMode ? 'Demo Simulation Action' : 'Live AWS EC2 API Action'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-lightPrimary hover:text-navy-700 disabled:opacity-40 dark:hover:bg-navy-700 dark:hover:text-white"
            aria-label="Close confirmation dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-600 dark:text-navy-200">
          {cfg.summary}
        </p>

        {/* Target Resource Summary Card */}
        <div className="hz-subcard mt-4 space-y-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-bold text-navy-700 dark:text-white">
              {resource.name || resource.id}
            </span>
            <StatusBadge status={resource.status} />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-navy-200">
            <code className="rounded bg-white px-2 py-0.5 font-mono text-navy-700 dark:bg-navy-800 dark:text-white">
              {resource.id}
            </code>
            <span>·</span>
            <span>{resource.region || 'us-east-1'}</span>
            {resource.instanceType && (
              <>
                <span>·</span>
                <span className="font-mono">{resource.instanceType}</span>
              </>
            )}
          </div>
        </div>

        {requiresTypedConfirm && (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
            <div className="flex items-start gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Production Safety Guard Active</span>
            </div>
            <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-200">
              Type <code className="font-mono font-bold">{resource.id}</code>
              {resource.name ? (
                <>
                  {' '}
                  or <code className="font-mono font-bold">{resource.name}</code>
                </>
              ) : null}{' '}
              to confirm this production change.
            </p>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={resource.id}
              className="hz-control mt-2.5 w-full px-3 py-2 font-mono text-xs"
              autoFocus
            />
          </div>
        )}

        {!demoMode && !requiresTypedConfirm && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-lightPrimary px-3 py-2 text-[11px] text-slate-600 dark:bg-navy-900 dark:text-navy-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span>Live AWS credentials active — real AWS EC2 state will change.</span>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl border border-slate-200/80 bg-white px-4 py-2 text-xs font-bold text-slate-600 transition hover:bg-lightPrimary disabled:opacity-40 dark:border-white/10 dark:bg-navy-700 dark:text-navy-200 dark:hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={confirmDisabled}
            onClick={() => onConfirm?.(action, resource)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${cfg.buttonClass}`}
          >
            <ActionIcon className="h-3.5 w-3.5" />
            {submitting ? 'Executing...' : cfg.buttonLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
