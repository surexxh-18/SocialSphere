import React, { useEffect, useState } from 'react';
import { MeshlyLogoMark } from './MeshlyLogo';

const SPLASH_STORAGE_KEY = 'meshly:splash-seen:v1';

const shouldShowSplash = (() => {
  try {
    if (sessionStorage.getItem(SPLASH_STORAGE_KEY)) return false;
    sessionStorage.setItem(SPLASH_STORAGE_KEY, '1');
  } catch {
    // Continue with the splash if session storage is unavailable.
  }
  return true;
})();

export function SplashScreen() {
  const [visible, setVisible] = useState(shouldShowSplash);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!visible) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const exitTimer = window.setTimeout(
      () => setExiting(true),
      reducedMotion ? 650 : 2200
    );
    const removeTimer = window.setTimeout(
      () => setVisible(false),
      reducedMotion ? 850 : 2550
    );

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(removeTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      aria-label="Meshly"
      className={`meshly-splash${exiting ? ' meshly-splash-exiting' : ''}`}
      role="status"
    >
      <div className="meshly-splash-glow" />
      <div className="meshly-splash-content">
        <MeshlyLogoMark className="meshly-splash-mark" />
        <p className="meshly-splash-wordmark">Meshly</p>
        <p className="meshly-splash-tagline">Bring what matters together.</p>
      </div>
    </div>
  );
}
