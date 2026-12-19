import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  BookOpen,
  Compass,
  FileText,
  FolderKanban,
  KeyRound,
  Layers,
  ShieldCheck,
  Smartphone,
  Sparkles,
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

    <section className="container" style={{ padding: '80px 24px 56px' }}>
      <div style={{ maxWidth: 860 }}>
        <div style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 24 }}>
          <span className="badge badge-accent">Web Workspace + Android Companion</span>
          <span className="badge">User-Controlled BYOK AI</span>
          <span className="badge">Zero Simulated Metrics</span>
        </div>

        <h1
          style={{
            fontSize: 'clamp(2.5rem, 5.8vw, 4.4rem)',
            lineHeight: 1.03,
            letterSpacing: '-0.035em',
            margin: '0 0 22px',
            fontWeight: 700,
          }}
        >
          One Environment. Every Workflow.
        </h1>

        <p
          style={{
            fontSize: '1.18rem',
            color: 'var(--text-secondary)',
            maxWidth: 660,
            margin: '0 0 32px',
            lineHeight: 1.6,
          }}
        >
          Work. Research. Create. Think. KairoOS brings multi-model AI conversations, versioned
          notes, grounded research, documents, projects, and permissioned agents into a single
          workspace shared across Web and Android.
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <Link to="/register" className="btn btn-primary">
            Create Workspace <ArrowRight size={16} />
          </Link>
          <Link to="/features" className="btn">
            Explore Architecture
          </Link>
          <Link to="/login" className="btn btn-ghost">
            Sign in to existing workspace
          </Link>
        </div>
      </div>

      {/* Architectural pillars */}
      <div
        className="card"
        style={{
          marginTop: 56,
          padding: 28,
          background: 'var(--surface)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 22,
        }}
      >
        <div>
          <div className="badge" style={{ marginBottom: 12 }}>
            <Sparkles size={14} /> AI Command Center
          </div>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>Bring Your Own Key & Strict Routing</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Encrypted backend vault for OpenAI-compatible, Anthropic-compatible, and custom HTTPS
            endpoints. Explicit routing with no silent provider switching.
          </div>
        </div>
        <div>
          <div className="badge" style={{ marginBottom: 12 }}>
            <FileText size={14} /> Notes & Documents
          </div>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>Revision-Safe Sync & Citations</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Markdown notes with immutable version history, conflict detection, and page-grounded
            PDF/text annotations.
          </div>
        </div>
        <div>
          <div className="badge" style={{ marginBottom: 12 }}>
            <Bot size={14} /> Permissioned Agents
          </div>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>Human-Approved Actions</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            12 specialized roles plus custom agent builder with separated read/write permissions,
            handoff chaining, and audit logs.
          </div>
        </div>
        <div>
          <div className="badge" style={{ marginBottom: 12 }}>
            <Smartphone size={14} /> Android Native
          </div>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>Share Sheet, Focus & Browser</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Flutter + Kotlin companion source with Kairo Browser capture, quick tile, and offline
            SQLite note editing.
          </div>
        </div>
      </div>
    </section>

    <hr className="editorial-rule" />

    {/* How the unified workflow operates */}
    <section className="container" style={{ padding: '56px 24px' }}>
      <div style={{ maxWidth: 620, marginBottom: 28 }}>
        <div className="step-index" style={{ marginBottom: 6 }}>WORKFLOW LOOP</div>
        <h2 style={{ fontSize: '1.9rem', letterSpacing: '-0.025em', margin: '0 0 8px' }}>
          From raw capture to verified output.
        </h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.96rem' }}>
          Every module shares the same workspace ID, revision guards, and trust tags so external web
          captures never masquerade as verified research.
        </p>
      </div>

      <div className="grid-2">
        {[
          {
            idx: '01',
            title: 'Capture & Import',
            desc: 'Save excerpts from Kairo Browser (tagged untrusted external web), upload PDF/Markdown/Text documents, or paste lecture transcripts.',
          },
          {
            idx: '02',
            title: 'Structure & Version',
            desc: 'Organize ideas in notebooks, projects, and subtasks with immutable note revisions and offline conflict protection.',
          },
          {
            idx: '03',
            title: 'Synthesize with Grounded AI',
            desc: 'Attach explicit notes, documents, or research sources to your chosen provider. Inspect contradiction cues and page references.',
          },
          {
            idx: '04',
            title: 'Automate Under Approval',
            desc: 'Run automation templates and multi-agent handoffs with write-action approval gates and recorded execution histories.',
          },
        ].map((step) => (
          <div key={step.idx} className="card" style={{ display: 'grid', gap: 8 }}>
            <span className="step-index">STEP {step.idx}</span>
            <h3 style={{ margin: 0, fontSize: '1.15rem' }}>{step.title}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.92rem' }}>{step.desc}</p>
          </div>
        ))}
      </div>
    </section>

    <hr className="editorial-rule" />

    {/* Honest Release Status Matrix */}
    <section className="container" style={{ padding: '56px 24px 40px' }}>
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
    <section className="container" style={{ padding: '24px 24px 16px' }}>
      <div
        className="card"
        style={{
          padding: '36px 32px',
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
          <Link to="/register" className="btn btn-primary">
            Create Workspace <ArrowRight size={16} />
          </Link>
          <Link to="/contact" className="btn">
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
