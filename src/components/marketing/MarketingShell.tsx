import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Download, GraduationCap, Menu, Sparkles, X } from 'lucide-react';
import { APK_URL, useAndroidRelease } from '../../lib/appRelease';
import type { SiteMarketingConfig } from '../../lib/pricingService';
import { useCanSeeVideoCourses } from '../../lib/access';
import { useAuthStore } from '../../store/authStore';
import { buttonClass } from '../Button';
import { ThemeToggle } from '../ThemeToggle';

interface MarketingShellProps {
  config?: SiteMarketingConfig;
  children: ReactNode;
  promoDismissible?: boolean;
}

const BASE_NAV_LINKS = [
  { label: 'Features', to: '/features' },
  { label: 'Study Plans', to: '/study-plan' },
  { label: 'Pricing', to: '/pricing' },
  { label: 'FAQ', to: '/faq' },
];

export function MarketingShell({ config, children }: MarketingShellProps) {
  const { user, role } = useAuthStore();
  const canSeeVideoCourses = useCanSeeVideoCourses();
  const navLinks = canSeeVideoCourses
    ? [BASE_NAV_LINKS[0], BASE_NAV_LINKS[1], { label: 'Courses', to: '/courses' }, BASE_NAV_LINKS[2], BASE_NAV_LINKS[3]]
    : BASE_NAV_LINKS;
  const { pathname } = useLocation();
  const release = useAndroidRelease();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [promoDismissed, setPromoDismissed] = useState(false);
  const [isStuck, setIsStuck] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  // Fallback for browsers without CSS scroll-state queries
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => setIsStuck(!entry.isIntersecting),
      { threshold: [1] }
    );
    obs.observe(sentinel);
    return () => obs.disconnect();
  }, []);

  const showPromo = Boolean(config?.promo_enabled && config?.promo_text && !promoDismissed);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--background)] text-[var(--text-main)] selection:bg-[var(--primary)] selection:text-[var(--on-primary)]">
      <a
        href="#main-content"
        className="visually-hidden fixed left-3 top-3 z-[60] rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--on-primary)] shadow-lg"
      >
        Skip to main content
      </a>

      {/* Admin-Configurable Top Promo Strip */}
      {showPromo && config && (
        <div className="border-b border-[var(--primary)]/20 bg-gradient-to-r from-[var(--primary)]/12 via-[var(--primary)]/8 to-emerald-500/10 px-4 py-2 text-xs">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <Link
              to={config.promo_href || '/pricing'}
              className="mx-auto flex flex-wrap items-center justify-center gap-2 text-center font-medium text-[var(--text-main)] hover:text-[var(--primary)]"
            >
              {config.promo_badge && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--on-primary)]">
                  <Sparkles size={10} /> {config.promo_badge}
                </span>
              )}
              <span>{config.promo_text}</span>
              <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--primary)]">
                View plans <ArrowRight size={12} />
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setPromoDismissed(true)}
              aria-label="Dismiss announcement"
              className="shrink-0 rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-main)]"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Sentinel watched by IntersectionObserver for sticky elevation fallback */}
      <div ref={sentinelRef} aria-hidden="true" className="h-px w-full pointer-events-none" />

      <div className={`mwg-sticky-wrap ${isStuck ? 'is-stuck' : ''}`}>
        <header className="mwg-sticky-bar border-b border-[var(--border)]/75 bg-[var(--background)]/82 backdrop-blur-md transition-all">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
            <Link
              to={user ? '/landing' : '/'}
              className="flex items-center gap-2.5 text-[var(--text-main)] hover:text-[var(--text-main)] shrink-0"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-[var(--primary)] to-indigo-400 text-white shadow-sm">
                <GraduationCap size={20} />
              </span>
              <span className="text-base font-bold tracking-tight">StudyMate</span>
            </Link>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
              {navLinks.map((item) => {
                const isCur = pathname === item.to || (item.to !== '/' && pathname.startsWith(`${item.to}/`));
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={isCur ? 'page' : undefined}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                      isCur
                        ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                        : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <ThemeToggle />
              {user ? (
                <>
                  {role === 'admin' && (
                    <Link to="/admin/pricing" className={buttonClass('secondary', 'sm', 'hidden sm:inline-flex')}>
                      Configure Pricing
                    </Link>
                  )}
                  <Link to="/" className={buttonClass('primary', 'sm')}>
                    Dashboard <ArrowRight size={14} />
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/login" className={buttonClass('ghost', 'sm', 'hidden sm:inline-flex')}>
                    Sign in
                  </Link>
                  <Link to="/login?mode=signup" className={buttonClass('primary', 'sm')}>
                    Start Free <ArrowRight size={14} />
                  </Link>
                </>
              )}

              <button
                type="button"
                onClick={() => setMobileOpen((v) => !v)}
                aria-expanded={mobileOpen}
                aria-controls="marketing-mobile-nav"
                aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-main)] md:hidden"
              >
                {mobileOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </div>

          {/* Responsive Mobile Drawer inside Header Nav */}
          {mobileOpen && (
            <nav
              id="marketing-mobile-nav"
              aria-label="Mobile"
              className="border-t border-[var(--border)] bg-[var(--surface)] px-4 py-4 md:hidden space-y-1.5"
            >
              {navLinks.map((item) => {
                const isCur = pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={isCur ? 'page' : undefined}
                    className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                      isCur
                        ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                        : 'text-[var(--text-main)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <div className="pt-3 mt-2 border-t border-[var(--border)] flex flex-col gap-2">
                {user ? (
                  <Link to="/" className={buttonClass('primary', 'md', 'w-full justify-center')}>
                    Open Workspace Dashboard
                  </Link>
                ) : (
                  <>
                    <Link to="/login" className={buttonClass('secondary', 'md', 'w-full justify-center')}>
                      Sign in
                    </Link>
                    <Link to="/login?mode=signup" className={buttonClass('primary', 'md', 'w-full justify-center')}>
                      Create Free Account
                    </Link>
                  </>
                )}
              </div>
            </nav>
          )}
        </header>
      </div>

      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface)]/60">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3 sm:col-span-2 lg:col-span-1">
              <Link to={user ? '/landing' : '/'} className="flex items-center gap-2 text-[var(--text-main)]">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--primary)] text-white">
                  <GraduationCap size={17} />
                </span>
                <span className="font-bold text-base">StudyMate</span>
              </Link>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Complete IT, Bank, BPSC & Govt recruitment exam workspace for Bangladesh — daily roadmaps, verified MCQ & written banks, and Android companion app.
              </p>
              {release && (
                <a
                  href={APK_URL}
                  download
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold text-[var(--text-main)] hover:border-[var(--primary)]"
                >
                  <Download size={14} className="text-[var(--primary)]" />
                  Android APK · v{release.versionName}
                </a>
              )}
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Platform</h2>
              <ul className="space-y-2 text-sm">
                <li><Link to="/features" className="text-[var(--text-muted)] hover:text-[var(--text-main)]">All Features</Link></li>
                <li><Link to="/study-plan" className="text-[var(--text-muted)] hover:text-[var(--text-main)]">21 Study Plans</Link></li>
                {canSeeVideoCourses && (
                  <li><Link to="/courses" className="text-[var(--text-muted)] hover:text-[var(--text-main)]">Video Courses</Link></li>
                )}
                <li><Link to="/login" className="text-[var(--text-muted)] hover:text-[var(--text-main)]">Practice Bank & Mocks</Link></li>
              </ul>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Plans & Help</h2>
              <ul className="space-y-2 text-sm">
                <li><Link to="/pricing" className="text-[var(--text-muted)] hover:text-[var(--text-main)]">Pricing & Bundles</Link></li>
                <li><Link to="/faq" className="text-[var(--text-muted)] hover:text-[var(--text-main)]">FAQ</Link></li>
                <li><Link to="/login?mode=signup" className="text-[var(--text-muted)] hover:text-[var(--text-main)]">Create Free Account</Link></li>
                <li><Link to="/study-plan" className="text-[var(--text-muted)] hover:text-[var(--text-main)]">Join via Share Code</Link></li>
              </ul>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Support</h2>
              <ul className="space-y-2 text-xs text-[var(--text-muted)]">
                <li>Email: <span className="text-[var(--text-main)] font-medium">{config?.support_email || 'support@armorclub.org'}</span></li>
                {config?.support_phone && (
                  <li>Hotline / WhatsApp: <span className="text-[var(--text-main)] font-medium">{config.support_phone}</span></li>
                )}
                {config?.support_telegram && (
                  <li>Community: <span className="text-[var(--text-main)] font-medium">{config.support_telegram}</span></li>
                )}
                <li className="pt-1">Payment verification & cohort support everyday 10 AM – 10 PM BST.</li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[var(--border)] pt-6 text-xs text-[var(--text-muted)]">
            <p>© {new Date().getFullYear()} StudyMate. Built for focused exam mastery.</p>
            <div className="flex items-center gap-4">
              <Link to="/features" className="hover:text-[var(--text-main)]">Features</Link>
              <Link to="/pricing" className="hover:text-[var(--text-main)]">Pricing</Link>
              <Link to="/faq" className="hover:text-[var(--text-main)]">FAQ</Link>
              <Link to="/privacy" className="hover:text-[var(--text-main)]">Privacy</Link>
              <Link to="/delete-account" className="hover:text-[var(--text-main)]">Delete account</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
