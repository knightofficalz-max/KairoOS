import React, { useEffect, useState } from 'react';
import { useTheme } from '../context/ThemeContext';

const SESSION_KEY = 'kairoos_splash_seen_v1';

export const SplashOverlay: React.FC = () => {
  const { logoSrc } = useTheme();
  const [visible, setVisible] = useState<boolean>(() => {
    try {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
      return !sessionStorage.getItem(SESSION_KEY);
    } catch {
      return false;
    }
  });
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // ignore storage restrictions
    }
    const fadeTimer = window.setTimeout(() => setLeaving(true), 950);
    const hideTimer = window.setTimeout(() => setVisible(false), 1320);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className={`kairo-splash ${leaving ? 'leaving' : ''}`}
      role="status"
      aria-label="Loading KairoOS"
    >
      <div className="kairo-splash-glow" aria-hidden="true" />
      <div className="kairo-splash-inner">
        <div className="kairo-splash-emblem">
          <div className="kairo-splash-orbit" aria-hidden="true" />
          <div className="kairo-splash-logo-box">
            <img src={logoSrc} alt="KairoOS" />
          </div>
        </div>
        <div className="kairo-splash-eyebrow">
          <span className="kairo-pulse-dot" />
          OPERATING ENVIRONMENT
        </div>
        <div className="kairo-splash-title">KairoOS</div>
        <div className="kairo-splash-sub">One Environment. Every Workflow.</div>
        <div className="kairo-splash-track">
          <div className="kairo-splash-bar" />
        </div>
      </div>
    </div>
  );
};
