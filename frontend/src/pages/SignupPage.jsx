/**
 * Dedicated Sign-Up page (/signup) preserving the existing Nexus AI registration flow
 * (Employee role default, department selector, duplicate email rejection).
 */
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, ArrowRight, ArrowLeft, User, Building2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import Footer from '../components/Layout/Footer';
import { useToast } from '../components/Common/Toast';
import GlassBackdrop from '../components/Common/GlassBackdrop';

export default function SignupPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/auth/departments')
      .then((res) => {
        const list = res.departments || [];
        setDepartments(list);
        if (list.length > 0) setDepartmentId(list[0]._id);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const registered = await register({
        name: fullName,
        email,
        password,
        departmentId,
      });
      showToast(`Welcome ${registered.name}! Account created with Employee role.`, 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Registration failed.');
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
          <h1 style={{ fontSize: '1.55rem', fontWeight: 700, textAlign: 'center' }}>Create Account</h1>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', textAlign: 'center', marginTop: 4 }}>
            Register as a Nexus AI Employee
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
              <User
                size={16}
                color="#64748b"
                style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                type="text"
                required
                className="nexus-input"
                placeholder="Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                style={{ paddingLeft: 38 }}
              />
            </div>

            <div style={{ position: 'relative' }}>
              <Building2
                size={16}
                color="#64748b"
                style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)' }}
              />
              <select
                className="nexus-select"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                style={{ paddingLeft: 38 }}
              >
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ position: 'relative' }}>
              <Mail
                size={16}
                color="#64748b"
                style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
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

            <button type="submit" className="btn-neon" disabled={submitting} style={{ width: '100%', padding: '12px' }}>
              {submitting ? 'Please wait...' : 'Sign Up'} <ArrowRight size={16} />
            </button>
          </form>

          <div style={{ marginTop: 18, textAlign: 'center', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Already have an account?{' '}
            <Link to="/login" style={{ color: 'var(--accent-cyan-text)', fontWeight: 600 }}>
              Sign In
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
