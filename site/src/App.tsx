import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { SplashOverlay } from './components/SplashOverlay';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import {
  AboutPage,
  ContactPage,
  FeatureDetailPage,
  HomePage,
  NotFoundPage,
  PrivacyPage,
  TermsPage,
} from './pages/PublicPages';
import {
  AICommandCenterPage,
  DocumentsStudioPage,
  NotesStudioPage,
  ProjectsTasksPage,
  ResearchStudioPage,
  WorkspaceHomePage,
} from './pages/WorkspaceModules';
import {
  AIProvidersPage,
  AgentsCenterPage,
  AnalyticsPage,
  AutomationsPage,
  BrowserCapturesPage,
  KnowledgeLibraryPage,
  SettingsPage,
  VideoIntelligencePage,
} from './pages/WorkspaceModulesAdvanced';

const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading KairoOS workspace...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

export const App: React.FC = () => (
  <ThemeProvider>
    <AuthProvider>
      <SplashOverlay />
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route
            path="/features"
            element={
              <FeatureDetailPage
                title="Every Workflow in One Cohesive Environment"
                subtitle="Explore how KairoOS connects notes, tasks, research, documents, AI providers, and Android native tools."
                badge="Platform Architecture"
                statusLabel="Web & API Live"
                points={[
                  'Unified FastAPI backend with normalized relational schema and workspace isolation.',
                  'Versioned notes and offline-safe revision sync between Web and Android.',
                  'Encrypted backend AI provider vault supporting OpenAI-compatible, Anthropic-compatible, custom HTTPS, and Bedrock-ready adapters.',
                  'Automation Studio templates, Video Intelligence transcripts, and strictly measured UTC productivity analytics.',
                ]}
                relatedLinks={[
                  { to: '/agents', label: 'AI Agents' },
                  { to: '/research', label: 'Research Studio' },
                ]}
              />
            }
          />
          <Route
            path="/agents"
            element={
              <FeatureDetailPage
                title="Multi-Agent Center with Permission Boundaries"
                subtitle="12 built-in specialized agents plus custom agent definitions under explicit read/write governance."
                badge="AI Agents"
                statusLabel="Live (Approval Gated)"
                points={[
                  'Agents cannot self-grant permissions; write-capable workflows pause for human approval.',
                  'Supports tool registry enforcement, multi-agent handoff chaining, cancel/retry controls, and audit logs.',
                  'Connects to your configured provider or runs sandboxed local context scans without silent fallback.',
                ]}
                relatedLinks={[
                  { to: '/features', label: 'Architecture' },
                  { to: '/research', label: 'Research Studio' },
                ]}
              />
            }
          />
          <Route
            path="/research"
            element={
              <FeatureDetailPage
                title="Evidence-First Research Studio"
                subtitle="Collect sources, extract content, and separate sourced facts from user claims and AI drafts."
                badge="Research Studio"
                statusLabel="Web & API Live"
                points={[
                  'Preserves source URL, title, capture timestamp, and page references.',
                  'Cross-source Q&A, contradiction/negation cue checks, and structured Markdown report export.',
                  'Pairs directly with Document Studio and Knowledge Library normalized term-vector backlinks.',
                ]}
                relatedLinks={[
                  { to: '/notes', label: 'Notes Studio' },
                  { to: '/agents', label: 'AI Agents' },
                ]}
              />
            }
          />
          <Route
            path="/notes"
            element={
              <FeatureDetailPage
                title="Notes Studio with Immutable Version History"
                subtitle="Write in Markdown with automatic revision tracking, restore points, and conflict-safe sync."
                badge="Notes Studio"
                statusLabel="Web & API Live"
                points={[
                  'Notebooks, templates, trash restore, duplication, Markdown import/export, and AI note actions.',
                  'Every saved edit increments version history with side-by-side comparison and restore points.',
                  'Offline Android edits carry base revision tokens so newer server notes are never silently overwritten.',
                ]}
                relatedLinks={[
                  { to: '/research', label: 'Research Studio' },
                  { to: '/browser', label: 'Kairo Browser' },
                ]}
              />
            }
          />
          <Route
            path="/browser"
            element={
              <FeatureDetailPage
                title="Kairo Browser & Explicit Capture"
                subtitle="Android WebView browsing paired with Kairo Clip to save excerpts into your workspace."
                badge="Android + Web"
                statusLabel="API Live · CI APK Pending"
                points={[
                  'Built on native Android WebView source with tabs, bookmarks, reader controls, and private mode isolation.',
                  'Bookmark CRUD and capture-to-Note / capture-to-Knowledge (SHA-256 deduplicated) are live in Web & API.',
                  'All captured web content is tagged as untrusted external data and unverified until reviewed.',
                ]}
                relatedLinks={[
                  { to: '/notes', label: 'Notes Studio' },
                  { to: '/privacy', label: 'Privacy Policy' },
                ]}
              />
            }
          />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            path="/app"
            element={
              <RequireAuth>
                <WorkspaceLayout />
              </RequireAuth>
            }
          >
            <Route index element={<WorkspaceHomePage />} />
            <Route path="ai" element={<AICommandCenterPage />} />
            <Route path="notes" element={<NotesStudioPage />} />
            <Route path="research" element={<ResearchStudioPage />} />
            <Route path="documents" element={<DocumentsStudioPage />} />
            <Route path="projects" element={<ProjectsTasksPage />} />
            <Route path="knowledge" element={<KnowledgeLibraryPage />} />
            <Route path="agents" element={<AgentsCenterPage />} />
            <Route path="automations" element={<AutomationsPage />} />
            <Route path="browser" element={<BrowserCapturesPage />} />
            <Route path="video" element={<VideoIntelligencePage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="providers" element={<AIProvidersPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </ThemeProvider>
);

export default App;
