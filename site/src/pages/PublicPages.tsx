import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Compass,
  FolderKanban,
  KeyRound,
  Layers,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { PageMeta } from '../components/PageMeta';

export const HomePage: React.FC = () => (
  <PublicLayout>
    <PageMeta
      title="KairoOS — One Environment. Every Workflow."
      description="Personal AI operating environment unifying multi-model AI conversations, versioned notes, evidence-first research, documents, projects, and permissioned agents across Web and Android."
    />

    {/* Hero Section matching Reference 1 center showcase */}
    <section className="container" style={{ padding: '44px 24px 28px' }}>
      <div className="ref-hero-card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            marginBottom: 28,
          }}
        >
          <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 8 }}>
            <span className="badge badge-accent">Web Workspace + Android Companion</span>
            <span className="badge">BYOK Vault · Zero Simulated Metrics</span>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Link to="/register" className="btn btn-primary btn-sm">
              Create Workspace
            </Link>
            <Link to="/login" className="btn btn-sm">
              Log in
            </Link>
          </div>
        </div>

        <div className="ref-hero-grid">
          <div>
            <h1 className="ref-hero-display">
              Next-
              <br />
              Work.
              <br />
              Stay
            </h1>
          </div>

          <div className="ref-phone-shell" aria-label="KairoOS mobile preview">
            <div className="ref-phone-screen">
              <div className="ref-phone-island" />
              <div className="ref-phone-aura" />
              <img
                src={`${import.meta.env.BASE_URL}lightthemelogo.png`}
                alt="KairoOS"
                style={{ width: 58, height: 58, objectFit: 'contain', position: 'relative', zIndex: 1 }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gap: 16 }}>
            <div className="ref-hero-display">
              Gen.
              <br />
              Smart.
              <br />
              Calm.
            </div>
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.92rem', maxWidth: 320 }}>
              KairoOS empowers clarity across AI conversations, versioned notes, grounded research,
              and permissioned multi-agent workflows.
            </p>
          </div>
        </div>
      </div>
    </section>

    {/* Full-bleed Signal Orange Showcase Band (Reference 1 top-left card) */}
    <section className="container" style={{ padding: '12px 24px 28px' }}>
      <div className="ref-orange-band">
        <div className="ref-tilted-preview">
          <div style={{ fontSize: '0.72rem', fontWeight: 600, marginBottom: 8 }}>
            Achieve your goals
          </div>
          <div
            style={{
              fontSize: '1.65rem',
              fontWeight: 600,
              letterSpacing: '-0.04em',
              lineHeight: 1.05,
              marginBottom: 18,
            }}
          >
            Simplify your workflows. Master your day
          </div>
          <Link
            to="/register"
            style={{
              display: 'block',
              textAlign: 'center',
              padding: '10px 14px',
              borderRadius: 999,
              background: '#101010',
              color: '#FFFCFA',
              fontSize: '0.82rem',
              fontWeight: 600,
            }}
          >
            Get Started
          </Link>
        </div>

        <div style={{ display: 'grid', gap: 16, justifyItems: 'start' }}>
          <div className="mono" style={{ fontSize: '0.76rem', fontWeight: 600, letterSpacing: '0.08em' }}>
            ONE ENVIRONMENT. EVERY WORKFLOW.
          </div>
          <h2
            style={{
              margin: 0,
              fontSize: 'clamp(1.7rem, 3.2vw, 2.5rem)',
              lineHeight: 1.08,
              letterSpacing: '-0.03em',
              color: '#101010',
            }}
          >
            KairoOS helps you unify research, notes, tasks, and encrypted BYOK AI — zero overwhelm.
          </h2>
          <p style={{ margin: 0, fontSize: '0.98rem', color: 'rgba(16,16,16,0.82)', maxWidth: 480 }}>
            Every key stays Fernet-encrypted on the backend. Every web capture stays tagged as
            untrusted external data until you verify it.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <Link to="/register" className="pill-dark-cta">
              Launch Web Workspace <ArrowRight size={15} />
            </Link>
            <Link
              to="/browser"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '12px 20px',
                borderRadius: 999,
                border: '1px solid rgba(16,16,16,0.35)',
                color: '#101010',
                fontWeight: 600,
                fontSize: '0.9rem',
              }}
            >
              Android Companion
            </Link>
          </div>
        </div>
      </div>
    </section>

    {/* Matte Black 01-04 Numbered Editorial Loop (Reference 1 bottom-left card) */}
    <section className="container" style={{ padding: '12px 24px 36px' }}>
      <div className="ref-dark-band">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 16,
            marginBottom: 24,
          }}
        >
          <div>
            <div className="step-index" style={{ marginBottom: 6 }}>WORKFLOW SYSTEM</div>
            <h2 style={{ margin: 0, fontSize: 'clamp(1.7rem, 3vw, 2.4rem)', letterSpacing: '-0.03em' }}>
              From raw capture to verified output.
            </h2>
          </div>
          <p style={{ margin: 0, color: '#9A9A9A', fontSize: '0.9rem', maxWidth: 380 }}>
            Shared workspace ID, revision guards, and transparent trust levels across Web and Android.
          </p>
        </div>

        {[
          {
            idx: '01',
            title: 'Capture & Import',
            desc: 'Clip excerpts from Android Kairo Browser (tagged untrusted external web), upload PDF/Markdown/Text documents, or segment video transcripts.',
          },
          {
            idx: '02',
            title: 'Structure & Version',
            desc: 'Organize ideas in notebooks, projects, and subtasks with immutable note revisions and offline conflict protection.',
          },
          {
            idx: '03',
            title: 'Synthesize with Grounded AI',
            desc: 'Dispatch prompts strictly to your chosen provider with explicit notes, documents, or research citations attached.',
          },
          {
            idx: '04',
            title: 'Automate Under Approval',
            desc: 'Chain custom agents and workflow templates with human approval gates on write actions and measured UTC analytics.',
          },
        ].map((step) => (
          <div key={step.idx} className="ref-num-row">
            <div className="ref-big-num">{step.idx}</div>
            <div>
              <h3 style={{ margin: '0 0 4px', fontSize: '1.15rem', color: '#FFFCFA' }}>{step.title}</h3>
              <p style={{ margin: 0, color: '#9A9A9A', fontSize: '0.92rem' }}>{step.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </section>

    {/* Honest Release Status Matrix */}
    <section className="container" style={{ padding: '20px 24px 40px' }}>
      <div style={{ marginBottom: 24 }}>
        <div className="step-index" style={{ marginBottom: 6 }}>TRANSPARENCY</div>
        <h2 style={{ fontSize: '1.9rem', letterSpacing: '-0.025em', margin: 0 }}>
          Core Modules & Honest Release Status
        </h2>
      </div>
      <div className="grid-3">
        {[
          {
            icon: <KeyRound size={18} />,
            title: 'Encrypted AI Provider Vault',
            status: 'Live in Web & API',
            tone: 'badge-ok',
            desc: 'Fernet-encrypted keys stored only on backend, SSRF-checked URLs, masked key display, key rotation, and real connection tests.',
            href: '/features',
          },
          {
            icon: <FolderKanban size={18} />,
            title: 'Projects, Tasks & Notes',
            status: 'Live in Web & API',
            tone: 'badge-ok',
            desc: 'Notebooks, templates, trash restore, version diffing, goal breakdown, subtasks, Kanban/List/Schedule views, and conflict-safe sync.',
            href: '/notes',
          },
          {
            icon: <BookOpen size={18} />,
            title: 'Research & Document Studio',
            status: 'Live in Web & API',
            tone: 'badge-ok',
            desc: 'In-document search, grounded AI actions, document comparison, cross-source Q&A, claim contradiction checks, and Knowledge backlinks.',
            href: '/research',
          },
          {
            icon: <Workflow size={18} />,
            title: 'Agents, Automations & Video',
            status: 'Live (Approval Gated)',
            tone: 'badge-ok',
            desc: 'Custom agent builder, handoff chaining, workflow templates with pause/resume, transcript chapters, flip flashcards, and measured UTC analytics.',
            href: '/agents',
          },
          {
            icon: <Compass size={18} />,
            title: 'Kairo Browser & Android App',
            status: 'Source Ready (CI APK)',
            tone: 'badge-warn',
            desc: 'Bookmark CRUD and untrusted capture conversions are live in Web & API. Native Android APK builds run via GitHub Actions CI.',
            href: '/browser',
          },
          {
            icon: <ShieldCheck size={18} />,
            title: 'Amazon Bedrock & OAuth Apps',
            status: 'Adapter Ready',
            tone: '',
            desc: 'Safe IAM/STS adapter checks prepared; never displays connected status until real runtime credentials pass validation.',
            href: '/features',
          },
        ].map((item) => (
          <Link key={item.title} to={item.href} className="card" style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ color: 'var(--accent)' }}>{item.icon}</span>
              <span className={`badge ${item.tone}`}>{item.status}</span>
            </div>
            <h3 style={{ margin: 0, fontSize: '1.08rem' }}>{item.title}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>{item.desc}</p>
          </Link>
        ))}
      </div>
    </section>

    {/* Closing CTA */}
    <section className="container" style={{ padding: '12px 24px 16px' }}>
      <div
        className="card"
        style={{
          padding: '36px 32px',
          borderRadius: 28,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 20,
          borderColor: 'var(--border-strong)',
        }}
      >
        <div style={{ maxWidth: 560 }}>
          <h2 style={{ margin: '0 0 8px', fontSize: '1.65rem', letterSpacing: '-0.02em' }}>
            Own your notes, your context, and your AI routing.
          </h2>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.95rem' }}>
            Start with a local SQLite workspace or connect your own PostgreSQL and HTTPS AI endpoints.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <Link to="/register" className="btn btn-primary" style={{ borderRadius: 999 }}>
            Create Workspace <ArrowRight size={16} />
          </Link>
          <Link to="/contact" className="btn" style={{ borderRadius: 999 }}>
            View Source & Docs
          </Link>
        </div>
      </div>
    </section>
  </PublicLayout>
);

export const FeatureDetailPage: React.FC<{
  title: string;
  subtitle: string;
  badge: string;
  statusLabel?: string;
  points: string[];
  relatedLinks?: { to: string; label: string }[];
}> = ({ title, subtitle, badge, statusLabel, points, relatedLinks }) => (
  <PublicLayout>
    <PageMeta title={badge} description={subtitle} />
    <section className="container" style={{ padding: '64px 24px', maxWidth: 880 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
        <span className="badge badge-accent">{badge}</span>
        {statusLabel && <span className="badge">{statusLabel}</span>}
      </div>
      <h1 style={{ fontSize: 'clamp(2rem, 4.2vw, 3.2rem)', margin: '0 0 14px', letterSpacing: '-0.03em', lineHeight: 1.08 }}>
        {title}
      </h1>
      <p style={{ fontSize: '1.12rem', color: 'var(--text-secondary)', margin: '0 0 32px', lineHeight: 1.6 }}>
        {subtitle}
      </p>
      <div className="card" style={{ display: 'grid', gap: 16, padding: 24 }}>
        {points.map((pt) => (
          <div key={pt} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <Layers size={16} style={{ color: 'var(--accent)', marginTop: 4, flexShrink: 0 }} />
            <span>{pt}</span>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 28, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <Link to="/register" className="btn btn-primary">
          Launch Workspace <ArrowRight size={16} />
        </Link>
        {relatedLinks?.map((rl) => (
          <Link key={rl.to} to={rl.to} className="btn">
            {rl.label}
          </Link>
        ))}
      </div>
    </section>
  </PublicLayout>
);

export const AboutPage: React.FC = () => (
  <FeatureDetailPage
    title="Built for Ownership, Clarity, and Real Workflows"
    subtitle="KairoOS unifies personal AI intelligence with strict privacy boundaries, verifiable research sourcing, and cross-platform synchronization."
    badge="About KairoOS"
    statusLabel="Active Development"
    points={[
      'Shared identity and workspace isolation across React Web and Flutter Android.',
      'Transparent AI usage: you choose which provider receives explicitly attached context.',
      'Measured productivity analytics only — no fabricated metrics or simulated connected states.',
      'Open data portability: export your workspace records as JSON or Markdown notes at any time.',
    ]}
    relatedLinks={[
      { to: '/features', label: 'Explore Architecture' },
      { to: '/privacy', label: 'Privacy Policy' },
    ]}
  />
);

export const PrivacyPage: React.FC = () => (
  <FeatureDetailPage
    title="Privacy Policy"
    subtitle="How KairoOS stores workspace data and dispatches requests to user-configured third-party AI providers."
    badge="Privacy & Security"
    points={[
      'Account credentials are hashed using bcrypt; refresh tokens are rotated and stored as SHA-256 hashes.',
      'AI provider API keys are encrypted at rest with Fernet on the backend and never exposed to browser JavaScript or mobile clients.',
      'Workspace data is only sent to external AI providers when you explicitly start a conversation or attach context items.',
      'Private browsing sessions in Android Kairo Browser are excluded from automatic cloud sync and AI history.',
      'Outbound URL validation blocks loopback, private-network, and cloud metadata destinations to mitigate SSRF.',
    ]}
    relatedLinks={[{ to: '/terms', label: 'Terms of Use' }]}
  />
);

export const TermsPage: React.FC = () => (
  <FeatureDetailPage
    title="Terms of Use"
    subtitle="Guidelines for operating KairoOS workspaces, custom AI providers, and automated agents."
    badge="Terms"
    points={[
      'You retain ownership of notes, documents, research projects, and knowledge entries created in your workspace.',
      'You are responsible for compliance with the terms of any third-party AI provider endpoints you connect.',
      'Captured web content and uploaded files are treated as untrusted inputs and must not be used to bypass security controls.',
      'Write-capable AI agents and automation workflows operate under workspace permission boundaries and human review.',
    ]}
    relatedLinks={[{ to: '/privacy', label: 'Privacy Policy' }]}
  />
);

export const ContactPage: React.FC = () => (
  <PublicLayout>
    <PageMeta
      title="Contact & Source"
      description="Repository location, architecture documentation, and security disclosure guidance for KairoOS."
    />
    <section className="container" style={{ padding: '64px 24px', maxWidth: 720 }}>
      <span className="badge badge-accent" style={{ marginBottom: 14 }}>
        Contact & Source
      </span>
      <h1 style={{ fontSize: 'clamp(2rem, 4vw, 2.6rem)', margin: '0 0 12px', letterSpacing: '-0.025em' }}>
        Reach the KairoOS Team
      </h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: 24, lineHeight: 1.6 }}>
        Questions about self-hosting, security disclosures, or Android/Web sync? Review the
        repository documentation or open an issue directly. No fake contact forms or dropped
        submissions.
      </p>
      <div className="card" style={{ display: 'grid', gap: 14, padding: 24 }}>
        <div>
          <strong>Repository:</strong>{' '}
          <span className="mono">github.com/knightofficalz-max/KairoOS</span>
        </div>
        <div>
          <strong>Documentation:</strong>{' '}
          <span className="mono">docs/ARCHITECTURE.md</span>,{' '}
          <span className="mono">docs/SECURITY_AND_PRIVACY.md</span>,{' '}
          <span className="mono">docs/DEPLOYMENT_GUIDE.md</span>
        </div>
        <div>
          <strong>Android Builds:</strong> Source lives in <span className="mono">Android/</span>;
          automated APK builds run via <span className="mono">.github/workflows/ci.yml</span>.
        </div>
      </div>
    </section>
  </PublicLayout>
);

export const NotFoundPage: React.FC = () => (
  <PublicLayout>
    <PageMeta title="Page Not Found" description="The requested KairoOS page could not be found." />
    <section className="container" style={{ padding: '96px 24px', maxWidth: 620, textAlign: 'center' }}>
      <div className="step-index" style={{ marginBottom: 10 }}>ERROR 404</div>
      <h1 style={{ fontSize: '2.4rem', margin: '0 0 12px', letterSpacing: '-0.025em' }}>
        Page not found
      </h1>
      <p style={{ color: 'var(--text-muted)', margin: '0 0 28px' }}>
        That route does not exist in KairoOS. Return to the homepage or open your workspace.
      </p>
      <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 10 }}>
        <Link to="/" className="btn btn-primary">
          Back to Home
        </Link>
        <Link to="/app" className="btn">
          Open Workspace
        </Link>
      </div>
    </section>
  </PublicLayout>
);
