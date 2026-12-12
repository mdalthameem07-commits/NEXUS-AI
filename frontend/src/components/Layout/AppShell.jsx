/**
 * Main authenticated application shell wrapping Sidebar, TopBar, active page, and Footer.
 */
import React, { useState } from 'react';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import Footer from './Footer';

export default function AppShell({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="app-shell">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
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
        <main className="app-content">{children}</main>
        <Footer />
      </div>
    </div>
  );
}
