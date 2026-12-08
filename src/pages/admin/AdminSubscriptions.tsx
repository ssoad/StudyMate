import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Crown, Download, Gift, Plus, Search, ShieldCheck, Ticket, Users, X } from 'lucide-react';
import { Button } from '../../components/Button';
import {
  LEVEL_LABEL,
  accessService,
  formatEnds,
  useAccessStore,
  type AccessLevel,
  type Coupon,
  type FeatureRule,
  type SubscriptionRow,
} from '../../lib/access';
import { dataService, type UserProfile } from '../../lib/dataService';
import { formatMoney, pricingService, type PlanSubscriptionRequest, type PricingPlan } from '../../lib/pricingService';
import { useToastStore } from '../../store/toastStore';

type Tab = 'requests' | 'members' | 'coupons' | 'rules';

const DURATIONS: { label: string; days: number | null }[] = [
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: '1 year', days: 365 },
  { label: 'Lifetime', days: null },
];

const SOURCE_LABEL = { payment: 'Payment', admin: 'Admin', coupon: 'Coupon' } as const;

function isActive(s: SubscriptionRow) {
  return s.status === 'active' && (!s.ends_at || new Date(s.ends_at) > new Date());
}

export function AdminSubscriptions() {
  const [tab, setTab] = useState<Tab>('requests');
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [requests, setRequests] = useState<PlanSubscriptionRequest[] | null>(null);
  const [subs, setSubs] = useState<SubscriptionRow[] | null>(null);
  const [coupons, setCoupons] = useState<Coupon[] | null>(null);
  const [rules, setRules] = useState<FeatureRule[] | null>(null);

  const paidPlans = useMemo(() => plans.filter((p) => (p.access_level ?? 1) > 0 && p.is_active), [plans]);

  const load = async () => {
    const [admin, reqs, s, c, r] = await Promise.all([
      pricingService.getAdminData(),
      pricingService.listSubscriptionRequests(),
      accessService.listSubscriptions(),
      accessService.listCoupons(),
      accessService.rules(),
    ]);
    setPlans(admin.plans);
    setRequests(reqs);
    setSubs(s);
    setCoupons(c);
    setRules(r);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pending = requests?.filter((r) => r.status === 'pending').length ?? 0;
  const activeCount = subs?.filter(isActive).length ?? 0;

  const tabs: { id: Tab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'requests', label: 'Payment requests', icon: <ShieldCheck size={16} />, badge: pending },
    { id: 'members', label: `Members (${activeCount})`, icon: <Users size={16} /> },
    { id: 'coupons', label: 'Coupons', icon: <Ticket size={16} /> },
    { id: 'rules', label: 'Access rules', icon: <Crown size={16} /> },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Crown size={22} className="text-[var(--primary)]" /> Subscriptions
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Approve manual payments, give premium to students, generate coupon codes, and decide what free users can see.
        </p>
      </header>

      <div className="flex flex-wrap gap-2" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 rounded-[var(--radius-md)] border px-3 py-2 text-sm font-medium transition-colors ${
              tab === t.id
                ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--text-main)]'
                : 'border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            {t.icon}
            {t.label}
            {!!t.badge && <span className="rounded-full bg-amber-500 px-1.5 text-xs font-semibold text-white">{t.badge}</span>}
          </button>
        ))}
      </div>

      {tab === 'requests' && <RequestsTab requests={requests} onChanged={load} />}
      {tab === 'members' && <MembersTab subs={subs} plans={paidPlans} onChanged={load} />}
      {tab === 'coupons' && <CouponsTab coupons={coupons} plans={paidPlans} onChanged={load} />}
      {tab === 'rules' && <RulesTab rules={rules} onChanged={load} />}

      {(requests === null || subs === null) && <p className="text-sm text-[var(--text-muted)]">Loading…</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Payment requests

function RequestsTab({ requests, onChanged }: { requests: PlanSubscriptionRequest[] | null; onChanged: () => void }) {
  const addToast = useToastStore((s) => s.addToast);
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [busy, setBusy] = useState<string | null>(null);
  if (!requests) return null;
  const list = filter === 'pending' ? requests.filter((r) => r.status === 'pending') : requests;

  const act = async (r: PlanSubscriptionRequest, status: 'approved' | 'rejected') => {
    if (status === 'rejected' && r.status === 'approved' && !window.confirm('This removes the premium access this payment granted. Continue?')) return;
    setBusy(r.id);
    const { error } = await pricingService.updateSubscriptionRequestStatus(r.id, status);
    setBusy(null);
    if (error) addToast(`Couldn't update: ${error}`, 'error');
    else {
      addToast(status === 'approved' ? `Approved. ${r.plan_name} is now active for the student.` : 'Request rejected', 'success');
      onChanged();
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-[var(--text-muted)]">
          Check the TrxID in your bKash/Nagad/bank account, then approve. Approval starts the plan immediately (monthly 30 days, quarterly 90 days, lifetime forever).
        </p>
        <select className="input !w-auto !py-1.5 text-sm" value={filter} onChange={(e) => setFilter(e.target.value as 'pending' | 'all')}>
          <option value="pending">Pending</option>
          <option value="all">All</option>
        </select>
      </div>
      {list.length === 0 ? (
        <p className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--text-muted)]">
          {filter === 'pending' ? 'No payments waiting for review.' : 'No payment requests yet.'}
        </p>
      ) : (
        <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)]">
          {list.map((r, i) => (
            <div key={r.id} className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center ${i ? 'border-t border-[var(--border)]' : ''}`}>
              <div className="min-w-0 flex-1 space-y-1 text-sm">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{r.user?.full_name || r.user?.email || r.user_id}</span>
                  <span className="text-[var(--text-muted)]">{r.user?.email}</span>
                </p>
                <p className="text-[var(--text-muted)]">
                  {r.plan_name} · {r.billing_cycle} · <span className="font-medium text-[var(--text-main)]">{formatMoney(r.amount, r.currency)}</span>
                </p>
                <p className="text-[var(--text-muted)]">
                  {r.payment_method} from <span className="font-mono">{r.sender_number}</span> · TrxID <span className="font-mono text-[var(--text-main)]">{r.transaction_id}</span>
                </p>
                {r.notes && <p className="text-[var(--text-muted)]">“{r.notes}”</p>}
                <p className="text-xs text-[var(--text-muted)]">{new Date(r.created_at).toLocaleString()}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {r.status === 'pending' ? (
                  <>
                    <Button size="sm" disabled={busy === r.id} onClick={() => act(r, 'approved')} icon={<Check size={14} />}>
                      Approve
                    </Button>
                    <Button size="sm" variant="secondary" disabled={busy === r.id} onClick={() => act(r, 'rejected')}>
                      Reject
                    </Button>
                  </>
                ) : (
                  <>
                    <span className={`badge ${r.status === 'approved' ? 'badge-secondary' : ''}`}>{r.status}</span>
                    {r.status === 'approved' && (
                      <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => act(r, 'rejected')}>
                        Undo
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- Members

function MembersTab({ subs, plans, onChanged }: { subs: SubscriptionRow[] | null; plans: PricingPlan[]; onChanged: () => void }) {
  const addToast = useToastStore((s) => s.addToast);
  const [query, setQuery] = useState('');
  const [showGrant, setShowGrant] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  if (!subs) return null;

  const q = query.trim().toLowerCase();
  const list = subs.filter(
    (s) => (showInactive || isActive(s)) && (!q || `${s.user?.email ?? ''} ${s.user?.full_name ?? ''} ${s.plan_name}`.toLowerCase().includes(q))
  );

  const revoke = async (s: SubscriptionRow) => {
    if (!window.confirm(`Revoke ${s.plan_name} for ${s.user?.email ?? 'this user'}? They lose access immediately.`)) return;
    const err = await accessService.revoke(s.id);
    if (err) addToast(`Couldn't revoke: ${err}`, 'error');
    else {
      addToast('Subscription revoked', 'success');
      onChanged();
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input className="input !pl-9" placeholder="Search by email, name or plan" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show expired & revoked
        </label>
        <Button onClick={() => setShowGrant(true)} icon={<Plus size={16} />}>
          Give premium
        </Button>
      </div>

      {list.length === 0 ? (
        <p className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--text-muted)]">
          No subscriptions {q ? 'match your search' : 'yet'}.
        </p>
      ) : (
        <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)]">
          {list.map((s, i) => {
            const active = isActive(s);
            return (
              <div key={s.id} className={`flex flex-col gap-2 p-4 sm:flex-row sm:items-center ${i ? 'border-t border-[var(--border)]' : ''} ${active ? '' : 'opacity-60'}`}>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate font-medium">{s.user?.full_name || s.user?.email || s.user_id}</p>
                  <p className="truncate text-[var(--text-muted)]">{s.user?.email}</p>
                </div>
                <div className="text-sm sm:w-64">
                  <p className="font-medium">
                    {s.plan_name} <span className="text-xs text-[var(--text-muted)]">({LEVEL_LABEL[s.access_level as AccessLevel]})</span>
                  </p>
                  <p className="text-[var(--text-muted)]">
                    {s.status === 'revoked' ? 'Revoked' : active ? formatEnds(s.ends_at) : 'Expired'} · {SOURCE_LABEL[s.source]}
                  </p>
                </div>
                <div className="shrink-0">
                  {s.status === 'active' && (
                    <Button size="sm" variant="ghost" onClick={() => revoke(s)} className="!text-[var(--error)]">
                      Revoke
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showGrant && <GrantDialog plans={plans} onClose={() => setShowGrant(false)} onDone={onChanged} />}
    </section>
  );
}

function GrantDialog({ plans, onClose, onDone }: { plans: PricingPlan[]; onClose: () => void; onDone: () => void }) {
  const addToast = useToastStore((s) => s.addToast);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [query, setQuery] = useState('');
  const [userId, setUserId] = useState<string | null>(null);
  const [planId, setPlanId] = useState(plans[0]?.id ?? '');
  const [days, setDays] = useState<number | null>(30);
  const [custom, setCustom] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    dataService.getAllUsers().then(({ data }) => setUsers((data as UserProfile[]) ?? []));
  }, []);

  const q = query.trim().toLowerCase();
  const matches = q ? users.filter((u) => `${u.email} ${u.full_name ?? ''}`.toLowerCase().includes(q)).slice(0, 8) : [];
  const chosen = users.find((u) => u.id === userId);
  const customDays = custom ? Math.max(1, Math.min(3650, parseInt(custom, 10) || 0)) : null;
  const effectiveDays = custom ? customDays : days;

  const submit = async () => {
    if (!userId || !planId) return;
    setBusy(true);
    const err = await accessService.grant(userId, planId, effectiveDays, note.trim());
    setBusy(false);
    if (err) {
      addToast(`Couldn't grant: ${err}`, 'error');
      return;
    }
    addToast(`Premium given to ${chosen?.email}`, 'success');
    onDone();
    onClose();
  };

  return (
    <div className="menu-sheet-backdrop" onClick={onClose}>
      <div className="menu-sheet !max-w-lg" role="dialog" aria-modal="true" aria-label="Give premium" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 pb-1 pt-4">
          <h3 className="text-lg font-semibold">Give premium</h3>
          <button type="button" className="btn btn-ghost btn-sm !p-2" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="menu-sheet-body space-y-4">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-muted)]">Student</span>
            {chosen ? (
              <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border)] p-3 text-sm">
                <span>
                  <span className="font-medium">{chosen.full_name || chosen.email}</span>
                  <span className="block text-[var(--text-muted)]">{chosen.email}</span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => setUserId(null)}>
                  Change
                </Button>
              </div>
            ) : (
              <>
                <input className="input" placeholder="Search email or name" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
                {matches.length > 0 && (
                  <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)]">
                    {matches.map((u) => (
                      <button key={u.id} type="button" className="menu-row" onClick={() => setUserId(u.id)}>
                        <span className="min-w-0 flex-1 text-left text-sm">
                          <span className="block truncate">{u.full_name || u.email}</span>
                          <span className="block truncate text-xs text-[var(--text-muted)]">{u.email}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-muted)]">Plan</span>
            <select className="input" value={planId} onChange={(e) => setPlanId(e.target.value)}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-muted)]">Duration</span>
            <div className="flex flex-wrap gap-2">
              {DURATIONS.map((d) => (
                <button
                  key={d.label}
                  type="button"
                  onClick={() => {
                    setDays(d.days);
                    setCustom('');
                  }}
                  className={`rounded-full border px-3 py-1.5 text-sm ${
                    !custom && days === d.days ? 'border-[var(--primary)] bg-[var(--primary-soft)]' : 'border-[var(--border)] text-[var(--text-muted)]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
              <input className="input !w-28 !py-1.5" inputMode="numeric" placeholder="Custom days" value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, ''))} />
            </div>
            <p className="text-xs text-[var(--text-muted)]">If they already have time left on this tier, the new days are added after it.</p>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-muted)]">Note (optional, only admins see it)</span>
            <input className="input" maxLength={200} value={note} placeholder="e.g. Scholarship, cash payment at office" onChange={(e) => setNote(e.target.value)} />
          </label>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={!userId || !planId || busy} onClick={submit}>
              {busy ? 'Giving…' : 'Give premium'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Coupons

function CouponsTab({ coupons, plans, onChanged }: { coupons: Coupon[] | null; plans: PricingPlan[]; onChanged: () => void }) {
  const addToast = useToastStore((s) => s.addToast);
  const [showCreate, setShowCreate] = useState(false);
  const [created, setCreated] = useState<string[] | null>(null);
  const [query, setQuery] = useState('');
  if (!coupons) return null;

  const q = query.trim().toUpperCase();
  const list = coupons.filter((c) => !q || c.code.includes(q) || c.note.toUpperCase().includes(q) || c.plan_name.toUpperCase().includes(q));

  const toggle = async (c: Coupon) => {
    const err = await accessService.setCouponActive(c.id, !c.is_active);
    if (err) addToast(`Couldn't update: ${err}`, 'error');
    else onChanged();
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input className="input !pl-9" placeholder="Search code, plan or note" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <Button onClick={() => setShowCreate(true)} icon={<Gift size={16} />}>
          Create codes
        </Button>
      </div>

      {created && <CreatedCodes codes={created} onClose={() => setCreated(null)} />}

      {list.length === 0 ? (
        <p className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--text-muted)]">
          No coupons {q ? 'match' : 'yet'}.
        </p>
      ) : (
        <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)]">
          {list.map((c, i) => {
            const expired = c.expires_at && new Date(c.expires_at) <= new Date();
            const usedUp = c.max_redemptions !== null && c.redemption_count >= c.max_redemptions;
            return (
              <div key={c.id} className={`flex flex-col gap-2 p-4 sm:flex-row sm:items-center ${i ? 'border-t border-[var(--border)]' : ''} ${c.is_active && !expired && !usedUp ? '' : 'opacity-60'}`}>
                <div className="min-w-0 flex-1">
                  <p className="font-mono font-medium">{c.code}</p>
                  <p className="text-sm text-[var(--text-muted)]">
                    {c.plan_name} · {c.duration_days ? `${c.duration_days} days` : 'Lifetime'}
                    {c.note && ` · ${c.note}`}
                  </p>
                </div>
                <div className="text-sm text-[var(--text-muted)] sm:w-56">
                  <p>
                    Used {c.redemption_count}
                    {c.max_redemptions !== null ? ` of ${c.max_redemptions}` : ' (no limit)'}
                  </p>
                  <p>{!c.is_active ? 'Deactivated' : expired ? 'Expired' : usedUp ? 'Used up' : c.expires_at ? `Expires ${new Date(c.expires_at).toLocaleDateString()}` : 'No expiry'}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => navigator.clipboard.writeText(c.code).then(() => addToast('Code copied', 'success'))}
                    aria-label={`Copy ${c.code}`}
                    icon={<Copy size={14} />}
                  >
                    Copy
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => toggle(c)}>
                    {c.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showCreate && (
        <CreateCouponsDialog
          plans={plans}
          onClose={() => setShowCreate(false)}
          onCreated={(codes) => {
            setCreated(codes);
            onChanged();
          }}
        />
      )}
    </section>
  );
}

function CreatedCodes({ codes, onClose }: { codes: string[]; onClose: () => void }) {
  const addToast = useToastStore((s) => s.addToast);
  const text = codes.join('\n');
  const download = () => {
    const url = URL.createObjectURL(new Blob([`code\n${text}\n`], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `studymate-coupons-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="space-y-3 rounded-[var(--radius-lg)] border border-emerald-500/40 bg-emerald-500/5 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">
          {codes.length} {codes.length === 1 ? 'code' : 'codes'} created
        </p>
        <div className="flex gap-1">
          <Button size="sm" variant="secondary" icon={<Copy size={14} />} onClick={() => navigator.clipboard.writeText(text).then(() => addToast('Codes copied', 'success'))}>
            Copy all
          </Button>
          <Button size="sm" variant="secondary" icon={<Download size={14} />} onClick={download}>
            CSV
          </Button>
          <Button size="sm" variant="ghost" onClick={onClose} aria-label="Dismiss">
            <X size={14} />
          </Button>
        </div>
      </div>
      <pre className="max-h-48 overflow-auto rounded-[var(--radius-md)] bg-[var(--surface)] p-3 font-mono text-sm">{text}</pre>
    </div>
  );
}

function CreateCouponsDialog({ plans, onClose, onCreated }: { plans: PricingPlan[]; onClose: () => void; onCreated: (codes: string[]) => void }) {
  const addToast = useToastStore((s) => s.addToast);
  const [planId, setPlanId] = useState(plans[0]?.id ?? '');
  const [days, setDays] = useState<number | null>(30);
  const [mode, setMode] = useState<'batch' | 'custom'>('batch');
  const [count, setCount] = useState('10');
  const [customCode, setCustomCode] = useState('');
  const [uses, setUses] = useState('1');
  const [expires, setExpires] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const n = mode === 'custom' ? 1 : Math.max(1, Math.min(500, parseInt(count, 10) || 0));
    const code = mode === 'custom' ? customCode.trim().toUpperCase() : null;
    if (mode === 'custom' && !/^[A-Z0-9-]{6,32}$/.test(code ?? '')) {
      addToast('Custom codes use 6–32 letters, numbers or dashes', 'error');
      return;
    }
    setBusy(true);
    const { codes, error } = await accessService.createCoupons({
      planId,
      days,
      count: n,
      maxRedemptions: uses ? Math.max(1, parseInt(uses, 10) || 1) : null,
      expiresAt: expires ? new Date(`${expires}T23:59:59`).toISOString() : null,
      code,
      note: note.trim(),
    });
    setBusy(false);
    if (error) {
      addToast(`Couldn't create: ${error}`, 'error');
      return;
    }
    onCreated(codes);
    onClose();
  };

  return (
    <div className="menu-sheet-backdrop" onClick={onClose}>
      <div className="menu-sheet !max-w-lg" role="dialog" aria-modal="true" aria-label="Create coupon codes" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 pb-1 pt-4">
          <h3 className="text-lg font-semibold">Create coupon codes</h3>
          <button type="button" className="btn btn-ghost btn-sm !p-2" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="menu-sheet-body space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-muted)]">Unlocks</span>
            <select className="input" value={planId} onChange={(e) => setPlanId(e.target.value)}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-muted)]">For</span>
            <div className="flex flex-wrap gap-2">
              {DURATIONS.map((d) => (
                <button
                  key={d.label}
                  type="button"
                  onClick={() => setDays(d.days)}
                  className={`rounded-full border px-3 py-1.5 text-sm ${days === d.days ? 'border-[var(--primary)] bg-[var(--primary-soft)]' : 'border-[var(--border)] text-[var(--text-muted)]'}`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div className="inline-flex rounded-[var(--radius-md)] bg-[var(--surface-hover)] p-1">
            {(['batch', 'custom'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-[calc(var(--radius-md)-2px)] px-3 py-1.5 text-sm ${mode === m ? 'bg-[var(--surface)] font-medium shadow-sm' : 'text-[var(--text-muted)]'}`}
              >
                {m === 'batch' ? 'Random codes' : 'Custom code'}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {mode === 'batch' ? (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-muted)]">How many codes (max 500)</span>
                <input className="input" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, ''))} />
              </label>
            ) : (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-muted)]">Code</span>
                <input className="input font-mono uppercase" value={customCode} placeholder="WELCOME2027" maxLength={32} onChange={(e) => setCustomCode(e.target.value.toUpperCase())} />
              </label>
            )}
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-muted)]">Uses per code (blank = unlimited)</span>
              <input className="input" inputMode="numeric" value={uses} onChange={(e) => setUses(e.target.value.replace(/\D/g, ''))} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-muted)]">Redeem by (optional)</span>
              <input className="input" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-muted)]">Note (optional)</span>
              <input className="input" maxLength={200} value={note} placeholder="e.g. Dhaka seminar Jan" onChange={(e) => setNote(e.target.value)} />
            </label>
          </div>
          <p className="text-xs text-[var(--text-muted)]">Each student can redeem a code once. "Uses per code" limits how many different students can use it.</p>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={!planId || busy} onClick={submit}>
              {busy ? 'Creating…' : 'Create'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Access rules

function RulesTab({ rules, onChanged }: { rules: FeatureRule[] | null; onChanged: () => void }) {
  const addToast = useToastStore((s) => s.addToast);
  const refreshAccess = useAccessStore((s) => s.refresh);
  const [drafts, setDrafts] = useState<Record<string, { level: AccessLevel; limit: string }>>({});
  const [saving, setSaving] = useState<string | null>(null);
  if (!rules) return null;

  const draftFor = (r: FeatureRule) => drafts[r.key] ?? { level: r.required_level, limit: r.free_limit === null ? '' : String(r.free_limit) };
  const changed = (r: FeatureRule) => {
    const d = draftFor(r);
    return d.level !== r.required_level || (d.limit === '' ? null : Number(d.limit)) !== r.free_limit;
  };

  const save = async (r: FeatureRule) => {
    const d = draftFor(r);
    setSaving(r.key);
    const err = await accessService.updateRule(r.key, { required_level: d.level, free_limit: d.limit === '' ? null : Math.max(0, Number(d.limit)) });
    setSaving(null);
    if (err) addToast(`Couldn't save: ${err}`, 'error');
    else {
      addToast(`${r.label} updated`, 'success');
      setDrafts(({ [r.key]: _, ...rest }) => rest);
      onChanged();
      refreshAccess();
    }
  };

  return (
    <section className="space-y-3">
      <p className="text-sm text-[var(--text-muted)]">
        Choose which plan each section needs. For premium sections, "Free preview" is how many items free users can still open; the server enforces it.
      </p>
      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)]">
        {rules.map((r, i) => {
          const d = draftFor(r);
          return (
            <div key={r.key} className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center ${i ? 'border-t border-[var(--border)]' : ''}`}>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{r.label}</p>
                <p className="text-sm text-[var(--text-muted)]">{r.description}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  className="input !w-auto !py-1.5 text-sm"
                  value={d.level}
                  aria-label={`${r.label} needs`}
                  onChange={(e) => setDrafts({ ...drafts, [r.key]: { ...d, level: Number(e.target.value) as AccessLevel } })}
                >
                  <option value={0}>Free</option>
                  <option value={1}>Pro</option>
                  <option value={2}>All-Access</option>
                </select>
                {r.limit_unit && d.level > 0 && (
                  <label className="flex items-center gap-1.5 text-sm text-[var(--text-muted)]">
                    Free preview
                    <input
                      className="input !w-20 !py-1.5"
                      inputMode="numeric"
                      value={d.limit}
                      onChange={(e) => setDrafts({ ...drafts, [r.key]: { ...d, limit: e.target.value.replace(/\D/g, '') } })}
                    />
                    {r.limit_unit}
                  </label>
                )}
                <Button size="sm" disabled={!changed(r) || saving === r.key} onClick={() => save(r)}>
                  {saving === r.key ? 'Saving…' : 'Save'}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
