import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Loader2, Trash2 } from 'lucide-react';
import { MarketingShell } from '../components/marketing/MarketingShell';
import { buttonClass } from '../components/Button';
import { supabase } from '../lib/supabase';
import {
  DEFAULT_MARKETING_CONFIG,
  pricingService,
  type SiteMarketingConfig,
} from '../lib/pricingService';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';

/** Public page Google Play links to: lets a user permanently delete their account. */
export function DeleteAccount() {
  const { user, signOut } = useAuthStore();
  const navigate = useNavigate();
  const toast = useToastStore();
  const [config, setConfig] = useState<SiteMarketingConfig>(DEFAULT_MARKETING_CONFIG);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Delete your account | NiyogNest';
    pricingService.getPublicData().then(({ config: cfg }) => setConfig(cfg));
  }, []);

  const email = config.support_email || 'support@armorclub.org';

  const deleteAccount = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('Please sign in again to delete your account.');
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: 'DELETE' }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Couldn’t delete your account. Please try again.');
      await supabase.auth.signOut().catch(() => undefined);
      signOut();
      toast.addToast('Your account has been deleted', 'success');
      navigate('/', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const body = (
    <div className="mx-auto max-w-xl px-4 sm:px-6 py-12 sm:py-16 space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-main)]">Delete your account</h1>
        <p className="text-sm leading-relaxed text-[var(--text-muted)]">
          This permanently deletes your NiyogNest account (formerly StudyMate) and everything in it: your profile,
          course and study progress, test results, notes, study plans, forum posts, uploaded files,
          subscriptions and payment requests. It can’t be undone.
        </p>
      </header>

      {user ? (
        <div className="card p-5 space-y-4">
          <div className="flex gap-3 text-sm text-[var(--text-main)]">
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-500" />
            <p>
              You’re signed in as <strong>{user.email}</strong>. Any plan you paid for ends now and isn’t refunded.
            </p>
          </div>
          <label className="block space-y-1.5 text-sm">
            <span className="text-[var(--text-muted)]">Type <strong>DELETE</strong> to confirm</span>
            <input
              className="input w-full"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="off"
              placeholder="DELETE"
            />
          </label>
          {error && <p className="text-sm text-red-500">{error}</p>}
          <button
            type="button"
            disabled={confirm.trim() !== 'DELETE' || busy}
            onClick={deleteAccount}
            className={`${buttonClass('primary')} w-full justify-center !bg-red-600 hover:!bg-red-700 disabled:opacity-50`}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            Permanently delete my account
          </button>
        </div>
      ) : (
        <div className="card p-5 space-y-3 text-sm text-[var(--text-muted)]">
          <p>Sign in to the account you want to delete, and you’ll come straight back here.</p>
          <Link to="/login?redirect=/delete-account" className={`${buttonClass('primary')} w-full justify-center`}>
            Sign in to continue
          </Link>
        </div>
      )}

      <p className="text-sm text-[var(--text-muted)]">
        Can’t sign in? Email <a className="text-[var(--primary)] underline" href={`mailto:${email}`}>{email}</a> from
        the address on your account and we’ll delete it within 7 days. In the NiyogNest app you can also
        use <strong>Profile → Delete account</strong>. See our <Link to="/privacy" className="text-[var(--primary)] underline">privacy policy</Link>.
      </p>
    </div>
  );

  return user ? <>{body}</> : <MarketingShell config={config}>{body}</MarketingShell>;
}
