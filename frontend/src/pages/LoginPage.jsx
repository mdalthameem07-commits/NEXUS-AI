/**
 * Dedicated Sign-In page (/login) preserving the existing Nexus AI auth card
 * without altering its fields, behavior, or dark-neon styling.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, ArrowRight, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Footer from '../components/Layout/Footer';
import { useToast } from '../components/Common/Toast';
import GlassBackdrop from '../components/Common/GlassBackdrop';

const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();

export default function LoginPage() {
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const googleBtnRef = useRef(null);
  const rememberRef = useRef(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    rememberRef.current = rememberMe;
  }, [rememberMe]);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return undefined;

    let cancelled = false;
    let pollTimer = null;

    const initGoogleButton = () => {
      if (cancelled) return;
      const gsi = window.google?.accounts?.id;
      if (!gsi || !googleBtnRef.current) {
        pollTimer = setTimeout(initGoogleButton, 250);
        return;
      }

      gsi.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (response) => {
          if (!response?.credential) {
            setError('Google sign-in did not return a credential.');
            return;
          }
          setError('');
          setSubmitting(true);
          try {
            const data = await loginWithGoogle(response.credential, rememberRef.current);
            const welcomeMsg = data.isNewUser
              ? `Welcome ${data.user.name}! Account created with Employee role.`
              : `Signed in as ${data.user.name} (${data.user.role})`;
            showToast(welcomeMsg, 'success');
            navigate('/dashboard');
          } catch (err) {
            setError(err.message || 'Google sign-in failed.');
          } finally {
            setSubmitting(false);
          }
        },
      });

      googleBtnRef.current.innerHTML = '';
      gsi.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        shape: 'pill',
        text: 'signin_with',
        width: 396,
      });
      setGoogleReady(true);
    };

    initGoogleButton();

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [loginWithGoogle, navigate, showToast]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const signedIn = await login(email, password, rememberMe);
      showToast(`Signed in as ${signedIn.name} (${signedIn.role})`, 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ position: 'relative', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <GlassBackdrop />
      <header
        style={{
          position: 'relative',
          zIndex: 2,
          maxWidth: 1320,
          width: '100%',
          margin: '0 auto',
          padding: '20px 28px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: 'linear-gradient(135deg, #00d2ff 0%, #2563eb 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '1.1rem',
              boxShadow: '0 0 20px rgba(0, 210, 255, 0.5)',
            }}
          >
            N
          </div>
          <span style={{ fontWeight: 800, fontSize: '1.15rem', letterSpacing: '0.04em' }}>
            NEXUS <span style={{ color: '#00d2ff' }}>AI</span>
          </span>
        </Link>

        <Link to="/" className="btn-outline">
          <ArrowLeft size={15} /> Back to Home
        </Link>
      </header>

      <main style={{ position: 'relative', zIndex: 2, flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px 24px 48px' }}>
        <div
          className="nexus-card nexus-popup nexus-gradient-border"
          style={{
            padding: 32,
            maxWidth: 460,
            width: '100%',
          }}
        >
          <h1 style={{ fontSize: '1.55rem', fontWeight: 700, textAlign: 'center' }}>Welcome Back</h1>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', textAlign: 'center', marginTop: 4 }}>
            Sign in to your account
          </p>

          {error && (
            <div
              style={{
                marginTop: 14,
                padding: '10px 12px',
                borderRadius: 9,
                background: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.45)',
                color: 'var(--accent-red-text)',
                fontSize: '0.83rem',
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ position: 'relative' }}>
              <Mail
                size={16}
                color="#64748b"
                style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                id="auth-email-input"
                type="email"
                required
                className="nexus-input"
                placeholder="Email Address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{ paddingLeft: 38 }}
              />
            </div>

            <div style={{ position: 'relative' }}>
              <Lock
                size={16}
                color="#64748b"
                style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                className="nexus-input"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ paddingLeft: 38, paddingRight: 38 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                style={{
                  position: 'absolute',
                  right: 11,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                }}
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  style={{ accentColor: '#00d2ff' }}
                />
                Remember me
              </label>
              <button
                type="button"
                onClick={() => showToast('Seeded accounts all share default password: Password123!', 'info')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--accent-cyan-text)',
                  cursor: 'pointer',
                  fontSize: '0.82rem',
                }}
              >
                Forgot Password?
              </button>
            </div>

            <button type="submit" className="btn-neon" disabled={submitting} style={{ width: '100%', padding: '12px' }}>
              {submitting ? 'Please wait...' : 'Sign In'} <ArrowRight size={16} />
            </button>
          </form>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              margin: '18px 0 14px',
              color: 'var(--text-muted)',
              fontSize: '0.78rem',
            }}
          >
            <div style={{ flex: 1, height: 1, background: 'rgba(56, 189, 248, 0.16)' }} />
            <span>or continue with</span>
            <div style={{ flex: 1, height: 1, background: 'rgba(56, 189, 248, 0.16)' }} />
          </div>

          {GOOGLE_CLIENT_ID && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                marginBottom: 10,
                minHeight: googleReady ? 44 : 0,
              }}
            >
              <div ref={googleBtnRef} />
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: GOOGLE_CLIENT_ID ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)', gap: 10 }}>
            {[
              ...(!GOOGLE_CLIENT_ID ? [{ name: 'Google', symbol: 'G' }] : []),
              { name: 'Microsoft', symbol: '⊞' },
              { name: 'GitHub', symbol: '⌘' },
            ].map((provider) => (
              <button
                key={provider.name}
                type="button"
                className="btn-outline"
                style={{ justifyContent: 'center', fontWeight: 700, fontSize: '1rem', padding: '10px' }}
                title={
                  provider.name === 'Google'
                    ? 'Google Sign-In (set VITE_GOOGLE_CLIENT_ID in frontend/.env)'
                    : `${provider.name} (visual placeholder)`
                }
                onClick={() =>
                  showToast(
                    provider.name === 'Google'
                      ? 'Set VITE_GOOGLE_CLIENT_ID in frontend/.env and GOOGLE_CLIENT_ID in backend/.env to enable Google Sign-In.'
                      : `${provider.name} SSO is visual-only in this build. Please sign in with email and password.`,
                    'info'
                  )
                }
              >
                {provider.symbol}
              </button>
            ))}
          </div>

          <div style={{ marginTop: 18, textAlign: 'center', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Don&apos;t have an account?{' '}
            <Link to="/signup" style={{ color: 'var(--accent-cyan-text)', fontWeight: 600 }}>
              Sign Up
            </Link>
          </div>
        </div>
      </main>

      <div style={{ position: 'relative', zIndex: 2 }}>
        <Footer />
      </div>
    </div>
  );
}
