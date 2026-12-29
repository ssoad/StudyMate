import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MarketingShell } from '../components/marketing/MarketingShell';
import {
  DEFAULT_MARKETING_CONFIG,
  pricingService,
  type SiteMarketingConfig,
} from '../lib/pricingService';
import { useAuthStore } from '../store/authStore';

const UPDATED = '25 December 2026';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-[var(--text-main)]">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-[var(--text-muted)]">{children}</div>
    </section>
  );
}

export function Privacy() {
  const { user } = useAuthStore();
  const [config, setConfig] = useState<SiteMarketingConfig>(DEFAULT_MARKETING_CONFIG);

  useEffect(() => {
    document.title = 'Privacy Policy | NiyogNest';
    pricingService.getPublicData().then(({ config: cfg }) => setConfig(cfg));
  }, []);

  const email = config.support_email || 'support@armorclub.org';

  const body = (
    <article className="mx-auto max-w-3xl px-4 sm:px-6 py-12 sm:py-16 space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-main)]">Privacy Policy</h1>
        <p className="text-sm text-[var(--text-muted)]">Last updated {UPDATED}</p>
        <p className="text-sm leading-relaxed text-[var(--text-muted)]">
          This policy covers the NiyogNest Android app and the NiyogNest website at studymate.armorclub.org.
          Both are the same service for job-exam preparation and share one account. We only collect what
          the service needs to work, and we never sell your data.
        </p>
      </header>

      <Section title="What we collect">
        <ul className="list-disc pl-5 space-y-2">
          <li><strong>Account details:</strong> your name, email address and, if you set one, a password (stored only as a secure hash). If you sign in with Google, we receive your name, email address and profile picture from Google.</li>
          <li><strong>Your study activity:</strong> lessons and course progress, practice and mock-test answers and scores, mistakes, bookmarks, notes, study plans and leaderboard points.</li>
          <li><strong>What you post:</strong> forum posts and replies, and any files you upload to share with others.</li>
          <li><strong>Payments:</strong> when you buy a plan or course, the payment method, the sender number and the transaction ID you enter, so we can confirm the payment. We never see or store card numbers or mobile-wallet PINs.</li>
          <li><strong>Technical data:</strong> the IP address and time of your last visit, used to keep the service secure and prevent abuse.</li>
        </ul>
        <p>The app has no advertising and no third-party analytics or tracking.</p>
      </Section>

      <Section title="How we use it">
        <ul className="list-disc pl-5 space-y-2">
          <li>To run your account and keep your progress in sync between the app and the website.</li>
          <li>To give access to the plans and courses you paid for.</li>
          <li>To show your name and points on leaderboards and next to your forum posts.</li>
          <li>To answer support requests and protect the service from misuse.</li>
        </ul>
      </Section>

      <Section title="Who we share it with">
        <p>We don’t sell or rent your data. It is shared only with:</p>
        <ul className="list-disc pl-5 space-y-2">
          <li><strong>Google</strong>, if you choose to sign in with Google (Google Sign-In and Firebase Authentication).</li>
          <li><strong>YouTube</strong>, which plays course videos; YouTube’s own privacy policy applies to video playback.</li>
          <li>Authorities, only when the law requires it.</li>
        </ul>
        <p>Job circulars shown in the app come from public notices and the ARBS Academy board; reading them shares nothing about you.</p>
      </Section>

      <Section title="Where it’s stored and how it’s protected">
        <p>
          Your data is stored on our own servers. All connections use HTTPS, passwords are hashed, and only
          you and our administrators can see your account. Other users see only what you post and your
          name on leaderboards.
        </p>
      </Section>

      <Section title="Keeping and deleting your data">
        <p>
          We keep your data while your account exists. You can delete your account and all its data at any
          time: in the app, open <strong>Profile → Delete account</strong>, or on the website go
          to <Link to="/delete-account" className="text-[var(--primary)] underline">studymate.armorclub.org/delete-account</Link>.
          Deletion is permanent and removes your profile, progress, notes, posts, uploads and payment
          requests from our database straight away.
        </p>
        <p>You can also email <a className="text-[var(--primary)] underline" href={`mailto:${email}`}>{email}</a> and we’ll delete it for you.</p>
      </Section>

      <Section title="Children">
        <p>The service is meant for adults preparing for job exams and isn’t directed at children under 13.</p>
      </Section>

      <Section title="Changes and contact">
        <p>
          If we change this policy, we’ll update the date above. Questions? Email{' '}
          <a className="text-[var(--primary)] underline" href={`mailto:${email}`}>{email}</a>.
        </p>
      </Section>
    </article>
  );

  return user ? <>{body}</> : <MarketingShell config={config}>{body}</MarketingShell>;
}
