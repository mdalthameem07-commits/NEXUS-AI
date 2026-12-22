/**
 * Main authenticated application shell wrapping GlassBackdrop, Sidebar, TopBar, active page, and Footer.
 * Uses native View Transitions API when available (keeping Sidebar & TopBar static)
 * with a keyed CSS blur/fade entrance fallback.
 */
import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import Footer from './Footer';
import GlassBackdrop from '../Common/GlassBackdrop';

export default function AppShell({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const routeKey = `${location.pathname}${location.search}`;
  const [displayKey, setDisplayKey] = useState(routeKey);
  const prevRouteRef = useRef(routeKey);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (prevRouteRef.current !== routeKey) {
      prevRouteRef.current = routeKey;
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (typeof document.startViewTransition === 'function' && !prefersReduced) {
        document.startViewTransition(() => {
          setDisplayKey(routeKey);
        });
      } else {
        setDisplayKey(routeKey);
      }
    }
  }, [routeKey]);

  return (
    <div className="app-shell">
      <GlassBackdrop />
      <div key={`reload-${displayKey}`} className="nexus-reload-bar" aria-hidden="true" />
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="nexus-backdrop-pop"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 25,
          }}
        />
      )}
      <div className="app-main-column">
        <TopBar onOpenMobileNav={() => setMobileOpen(true)} />
        <main key={displayKey} className="app-content nexus-page-transition">
          {children}
        </main>
        <Footer />
      </div>
    </div>
  );
}
