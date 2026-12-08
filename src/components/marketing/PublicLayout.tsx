import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { pricingService, type SiteMarketingConfig } from '../../lib/pricingService';
import { Layout } from '../Layout';
import { ToastContainer } from '../Toast';
import { MarketingShell } from './MarketingShell';

let cachedConfig: SiteMarketingConfig | undefined;

/**
 * Pages anyone can open (courses, study plans). Signed-out visitors get the same
 * header and footer as the landing page; signed-in users get the app with the sidebar.
 */
export function PublicLayout() {
  const user = useAuthStore((s) => s.user);
  const [config, setConfig] = useState<SiteMarketingConfig | undefined>(cachedConfig);

  useEffect(() => {
    if (user || cachedConfig) return;
    let alive = true;
    pricingService.getPublicData().then(({ config: cfg }) => {
      cachedConfig = cfg;
      if (alive) setConfig(cfg);
    });
    return () => {
      alive = false;
    };
  }, [user]);

  if (user) return <Layout />;

  return (
    <MarketingShell config={config}>
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-8 sm:py-10 animate-fade-in">
        <Outlet />
      </div>
      <ToastContainer />
    </MarketingShell>
  );
}
