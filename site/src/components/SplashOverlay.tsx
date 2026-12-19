import React, { useEffect, useState } from 'react';
import { useTheme } from '../context/ThemeContext';

const SESSION_KEY = 'kairoos_splash_seen_v2';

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
    const fadeTimer = window.setTimeout(() => setLeaving(true), 900);
    const hideTimer = window.setTimeout(() => setVisible(false), 1280);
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
      <div className="kairo-splash-aura" aria-hidden="true" />
      <div className="kairo-splash-center">
        <img src={logoSrc} alt="KairoOS" className="kairo-splash-mark" />
      </div>
    </div>
  );
};
