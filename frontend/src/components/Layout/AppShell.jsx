/**
 * Main authenticated application shell wrapping Sidebar, TopBar, active page, and Footer.
 * Triggers a smooth page-reload transition and scrolls smoothly to top whenever navigating between pages.
 */
import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import Footer from './Footer';

export default function AppShell({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const routeKey = `${location.pathname}${location.search}`;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [routeKey]);

  return (
    <div className="app-shell">
      <div key={`reload-${routeKey}`} className="nexus-reload-bar" aria-hidden="true" />
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="nexus-backdrop-pop"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.65)',
            zIndex: 25,
          }}
        />
      )}
      <div className="app-main-column">
        <TopBar onOpenMobileNav={() => setMobileOpen(true)} />
        <main key={routeKey} className="app-content nexus-page-transition">
          {children}
        </main>
        <Footer />
      </div>
    </div>
  );
}
