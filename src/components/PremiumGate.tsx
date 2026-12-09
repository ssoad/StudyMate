import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Gift, Lock, Sparkles, X } from 'lucide-react';
import { Button, buttonClass } from './Button';
import { LEVEL_LABEL, accessService, formatEnds, useAccessStore, useCanUse, useRedeemDialog, type AccessLevel, type FeatureKey } from '../lib/access';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';

/**
 * Shown at the top of a premium section for users without access: explains the free
 * preview limit and offers upgrade / redeem. Renders nothing for users who have access.
 */
export function UpgradeBanner({ feature, className = '' }: { feature: FeatureKey; className?: string }) {
  const allowed = useCanUse(feature);
  const { loaded, rules, totals } = useAccessStore();
  const { show } = useRedeemDialog();
  if (!loaded || allowed) return null;

  const rule = rules[feature];
  const needed = (rule?.required_level ?? 1) as AccessLevel;
  const total = totals[feature];
  const limit = rule?.free_limit;
  const preview =
    limit && limit > 0
      ? `You're seeing a free preview: ${limit} ${rule?.limit_unit ? rule.limit_unit.replace(/^per /, 'per ') : ''}`.trim() +
        (total ? ` of ${total.toLocaleString()}.` : '.')
      : `${rule?.label ?? 'This section'} is part of ${LEVEL_LABEL[needed]}.`;

  return (
    <div className={`flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--primary)]/30 bg-[var(--primary-soft)] p-4 sm:flex-row sm:items-center ${className}`}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--primary)] text-[var(--on-primary)]">
        <Sparkles size={18} />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">{preview}</p>
        <p className="text-[var(--text-muted)]">Upgrade to {LEVEL_LABEL[needed]} to unlock everything here.</p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Link to="/pricing" className={buttonClass('primary', 'sm')}>
          See plans
        </Link>
        <Button size="sm" variant="secondary" onClick={show} icon={<Gift size={14} />}>
          Redeem code
        </Button>
      </div>
    </div>
  );
}

/** Full replacement for a section that has no free preview at all. */
export function LockedSection({ feature, children }: { feature: FeatureKey; children: React.ReactNode }) {
  const allowed = useCanUse(feature);
  const { loaded, rules } = useAccessStore();
  const { show } = useRedeemDialog();
  if (!loaded) return null;
  if (allowed) return <>{children}</>;
  const rule = rules[feature];
  const needed = (rule?.required_level ?? 1) as AccessLevel;
  return (
    <div className="mx-auto max-w-md py-12 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
        <Lock size={22} />
      </span>
      <h2 className="mt-4 text-lg font-semibold">{rule?.label ?? 'This section'} is a {LEVEL_LABEL[needed]} feature</h2>
      <p className="mt-1 text-sm text-[var(--text-muted)]">{rule?.description}</p>
      <div className="mt-5 flex justify-center gap-2">
        <Link to="/pricing" className={buttonClass('primary')}>
          See plans
        </Link>
        <Button variant="secondary" onClick={show} icon={<Gift size={16} />}>
          Redeem code
        </Button>
      </div>
    </div>
  );
}

/**
 * Locked item notice that also works for signed-out visitors (the access store only
 * loads after sign-in). Used for single locked items such as a study plan day.
 */
export function LockedItem({ feature, title, children }: { feature: FeatureKey; title: string; children?: React.ReactNode }) {
  const { rules } = useAccessStore();
  const { user } = useAuthStore();
  const { show } = useRedeemDialog();
  const needed = (rules[feature]?.required_level ?? 1) as AccessLevel;
  return (
    <div className="mx-auto max-w-md py-12 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
        <Lock size={22} />
      </span>
      <h2 className="mt-4 text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        {user ? `Upgrade to ${LEVEL_LABEL[needed]} to unlock it.` : 'Sign in and upgrade to unlock it.'}
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link to="/pricing" className={buttonClass('primary')}>
          See plans
        </Link>
        {user && (
          <Button variant="secondary" onClick={show} icon={<Gift size={16} />}>
            Redeem code
          </Button>
        )}
        {children}
      </div>
    </div>
  );
}

/** Global "redeem a code" dialog. Mounted once in the layout. */
export function RedeemDialog() {
  const { open, hide } = useRedeemDialog();
  const { user } = useAuthStore();
  const refresh = useAccessStore((s) => s.refresh);
  const addToast = useToastStore((s) => s.addToast);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ plan: string; ends: string | null } | null>(null);

  if (!open) return null;

  const close = () => {
    hide();
    setCode('');
    setError(null);
    setDone(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError('Sign in first to redeem a code.');
      return;
    }
    if (code.trim().length < 6) {
      setError('Enter the full code.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await accessService.redeem(code);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'This code is invalid, expired or already used.');
      return;
    }
    await refresh();
    setDone({ plan: res.plan_name ?? 'Premium', ends: res.ends_at ?? null });
    addToast(`${res.plan_name} unlocked`, 'success');
  };

  return (
    <div className="menu-sheet-backdrop" onClick={close}>
      <div className="menu-sheet !max-w-md" role="dialog" aria-modal="true" aria-labelledby="redeem-title" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 pb-1 pt-4">
          <h3 id="redeem-title" className="text-lg font-semibold">
            Redeem a code
          </h3>
          <button type="button" className="btn btn-ghost btn-sm !p-2" onClick={close} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="menu-sheet-body">
          {done ? (
            <div className="space-y-3 py-2 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
                <Sparkles size={22} />
              </span>
              <p className="text-base font-semibold">{done.plan} is active</p>
              <p className="text-sm text-[var(--text-muted)]">{formatEnds(done.ends)}</p>
              <Button className="w-full" onClick={close}>
                Start studying
              </Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              <p className="text-sm text-[var(--text-muted)]">Enter a code from StudyMate or your institute to unlock premium.</p>
              <input
                className="input text-center font-mono text-lg uppercase tracking-wider"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="SM-XXXXXXXXXX"
                autoFocus
                autoComplete="off"
                spellCheck={false}
                maxLength={40}
                aria-label="Coupon code"
              />
              {error && <p className="text-sm text-[var(--error)]">{error}</p>}
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? 'Checking…' : 'Redeem'}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
