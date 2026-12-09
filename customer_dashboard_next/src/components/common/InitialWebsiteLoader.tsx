'use client';

import React, { useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AuthContext } from '@/contexts/AuthContext';
import BrandedLoader from './BrandedLoader';

const SESSION_SPLASH_KEY = 'faazo_initial_splash_shown';
const MIN_DISPLAY_MS = 1500;
const MAX_WAIT_MS = 2800;
const FADE_DURATION_MS = 350;

export const InitialWebsiteLoader: React.FC = () => {
  const pathname = usePathname();
  const isAdminRoute = pathname?.startsWith('/admin') ?? false;
  const auth = useContext(AuthContext);
  const isAuthLoading = auth?.isLoading ?? false;

  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    if (isAdminRoute) {
      return;
    }

    setMounted(true);
    try {
      if (sessionStorage.getItem(SESSION_SPLASH_KEY)) {
        return;
      }
    } catch {
      return;
    }

    startedAtRef.current = Date.now();
    setVisible(true);

    // Safety cap: never block entry past MAX_WAIT_MS on slow connections
    let safetyFadeTimer: ReturnType<typeof setTimeout> | undefined;
    const safetyTimer = setTimeout(() => {
      try {
        sessionStorage.setItem(SESSION_SPLASH_KEY, '1');
      } catch {
        // ignore
      }
      setFadingOut(true);
      safetyFadeTimer = setTimeout(() => setVisible(false), FADE_DURATION_MS);
    }, MAX_WAIT_MS);

    return () => {
      clearTimeout(safetyTimer);
      if (safetyFadeTimer) clearTimeout(safetyFadeTimer);
    };
  }, [isAdminRoute]);

  useEffect(() => {
    if (!mounted || !visible || isAuthLoading || fadingOut) {
      return;
    }

    const elapsed = Date.now() - startedAtRef.current;
    const remaining = Math.max(0, MIN_DISPLAY_MS - elapsed);

    let fadeTimer: ReturnType<typeof setTimeout> | undefined;
    const hideTimer = setTimeout(() => {
      try {
        sessionStorage.setItem(SESSION_SPLASH_KEY, '1');
      } catch {
        // ignore
      }
      setFadingOut(true);
      fadeTimer = setTimeout(() => setVisible(false), FADE_DURATION_MS);
    }, remaining);

    return () => {
      clearTimeout(hideTimer);
      if (fadeTimer) clearTimeout(fadeTimer);
    };
  }, [mounted, visible, isAuthLoading, fadingOut]);

  if (!mounted || !visible) {
    return null;
  }

  return <BrandedLoader fadingOut={fadingOut} />;
};

export default InitialWebsiteLoader;
