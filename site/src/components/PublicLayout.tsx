import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/features', label: 'Features' },
  { to: '/agents', label: 'AI Agents' },
  { to: '/research', label: 'Research' },
  { to: '/notes', label: 'Notes' },
  { to: '/browser', label: 'Kairo Browser' },
  { to: '/about', label: 'About' },
];

export const PublicLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { theme, toggleTheme, logoSrc } = useTheme();
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <header className="pub-header">
        <div className="container pub-header-inner">
          <Link to="/" className="brand-mark" onClick={closeMenu}>
            <img src={logoSrc} alt="KairoOS Logo" />
            <span>KairoOS</span>
          </Link>

          <nav className="pub-nav" aria-label="Primary">
            {NAV_ITEMS.map((item) => (
              <NavLink key={item.to} to={item.to}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <div className="pub-desktop-actions" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {user ? (
                <Link to="/app" className="btn btn-primary btn-sm">
                  Open Workspace
                </Link>
              ) : (
                <>
                  <Link to="/login" className="btn btn-sm">
                    Log in
                  </Link>
                  <Link to="/register" className="btn btn-primary btn-sm">
                    Get started
                  </Link>
                </>
              )}
            </div>

            <button
              type="button"
              className="btn btn-ghost btn-sm mobile-only"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        <nav className={`pub-mobile-drawer ${menuOpen ? 'open' : ''}`} aria-label="Mobile navigation">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} onClick={closeMenu}>
              {item.label}
            </NavLink>
          ))}
          <div style={{ display: 'flex', gap: 10, paddingTop: 10 }}>
            {user ? (
              <Link to="/app" className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={closeMenu}>
                Open Workspace
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-sm" style={{ flex: 1 }} onClick={closeMenu}>
                  Log in
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={closeMenu}>
                  Get started
                </Link>
              </>
            )}
          </div>
        </nav>
      </header>

      <main id="main-content" style={{ flex: 1 }}>
        {children}
      </main>

      <footer
        style={{
          borderTop: '1px solid var(--border)',
          padding: '48px 0 40px',
          marginTop: 72,
          color: 'var(--text-muted)',
          fontSize: '0.88rem',
        }}
      >
        <div className="container pub-footer-grid">
          <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
            <div className="brand-mark" style={{ color: 'var(--text-primary)' }}>
              <img src={logoSrc} alt="KairoOS" />
              <span>KairoOS</span>
            </div>
            <div style={{ maxWidth: 280, lineHeight: 1.5 }}>
              One Environment. Every Workflow. Work. Research. Create. Think.
            </div>
            <div className="mono" style={{ fontSize: '0.78rem' }}>
              Web Workspace + Android Companion
            </div>
          </div>

          <div className="pub-footer-col">
            <h4>Modules</h4>
            <Link to="/features">Platform Architecture</Link>
            <Link to="/agents">Multi-Agent Center</Link>
            <Link to="/research">Research Studio</Link>
            <Link to="/notes">Notes Studio</Link>
          </div>

          <div className="pub-footer-col">
            <h4>Platform</h4>
            <Link to="/browser">Kairo Browser</Link>
            <Link to="/login">Log in</Link>
            <Link to="/register">Create Workspace</Link>
            <Link to="/about">About</Link>
          </div>

          <div className="pub-footer-col">
            <h4>Legal & Docs</h4>
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/terms">Terms of Use</Link>
            <Link to="/contact">Contact & Source</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
