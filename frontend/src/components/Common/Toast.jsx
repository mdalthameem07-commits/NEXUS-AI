/**
 * Non-blocking slide-in glass toast notification provider anchored top-right.
 */
import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = 'info', durationMs = 3800) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => dismiss(id), durationMs);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        role="region"
        aria-live="polite"
        aria-label="Notifications"
        style={{
          position: 'fixed',
          top: 76,
          right: 22,
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          maxWidth: 380,
          width: 'calc(100vw - 44px)',
          pointerEvents: 'none',
        }}
      >
        {toasts.map((t) => {
          const border =
            t.type === 'success'
              ? 'rgba(16, 185, 129, 0.55)'
              : t.type === 'error'
                ? 'rgba(239, 68, 68, 0.55)'
                : 'rgba(0, 210, 255, 0.5)';
          const tint =
            t.type === 'success'
              ? 'rgba(16, 185, 129, 0.14)'
              : t.type === 'error'
                ? 'rgba(239, 68, 68, 0.14)'
                : 'rgba(0, 210, 255, 0.12)';
          const Icon =
            t.type === 'success' ? CheckCircle2 : t.type === 'error' ? AlertTriangle : Info;
          const iconColor =
            t.type === 'success' ? '#34d399' : t.type === 'error' ? '#f87171' : '#00d2ff';

          return (
            <div
              key={t.id}
              className="nexus-card nexus-popup toast-enter"
              style={{
                pointerEvents: 'auto',
                padding: '12px 14px',
                borderColor: border,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                background: `linear-gradient(135deg, ${tint}, var(--glass-bg-strong))`,
                animation: 'toastSlideIn 260ms var(--ease-out) backwards',
              }}
            >
              <Icon size={18} color={iconColor} style={{ flexShrink: 0 }} />
              <span style={{ fontSize: '0.86rem', color: 'var(--text-primary)', flex: 1 }}>
                {t.message}
              </span>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                }}
              >
                <X size={15} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
