/**
 * Knowledge Base screen.
 * Search bar, category filter pills (All, Hardware, Software, Network, Security),
 * concise article cards, reader modal, and Admin-only Create / Edit / Delete controls.
 */
import React, { useEffect, useState } from 'react';
import {
  Search,
  BookOpen,
  Plus,
  Edit3,
  Trash2,
  X,
  HardDrive,
  AppWindow,
  Wifi,
  ShieldAlert,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Common/Toast';

const CATEGORY_PILLS = ['All', 'Hardware', 'Software', 'Network', 'Security'];
const CATEGORY_ICONS = {
  Hardware: HardDrive,
  Software: AppWindow,
  Network: Wifi,
  Security: ShieldAlert,
};

export default function KnowledgeBasePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'Admin';

  const [articles, setArticles] = useState([]);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [readingArticle, setReadingArticle] = useState(null);

  // Admin Create/Edit modal state
  const [editingArticle, setEditingArticle] = useState(null); // null | {} | existing
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState('Hardware');
  const [formSummary, setFormSummary] = useState('');
  const [formBody, setFormBody] = useState('');
  const [saving, setSaving] = useState(false);

  const loadArticles = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (category !== 'All') params.set('category', category);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiRequest(`/api/kb?${params.toString()}`);
      setArticles(res.articles || []);
    } catch (err) {
      showToast(err.message || 'Failed to load Knowledge Base.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadArticles();
  }, [category]);

  const openEditor = (article = null) => {
    if (article) {
      setEditingArticle(article);
      setFormTitle(article.title);
      setFormCategory(article.category);
      setFormSummary(article.summary);
      setFormBody(article.body);
    } else {
      setEditingArticle({});
      setFormTitle('');
      setFormCategory('Hardware');
      setFormSummary('');
      setFormBody('');
    }
  };

  const handleSaveArticle = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: formTitle,
        category: formCategory,
        summary: formSummary,
        body: formBody,
      };
      if (editingArticle?._id) {
        await apiRequest(`/api/kb/${editingArticle._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast('Knowledge Base article updated.', 'success');
      } else {
        await apiRequest('/api/kb', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Knowledge Base article published.', 'success');
      }
      setEditingArticle(null);
      loadArticles();
    } catch (err) {
      showToast(err.message || 'Failed to save article.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteArticle = async (article) => {
    if (!window.confirm(`Move "${article.title}" to Recycle Bin? You can restore it within 30 days from Settings → Recycle Bin.`)) return;
    try {
      await apiRequest(`/api/kb/${article._id}`, { method: 'DELETE' });
      showToast('Article moved to Recycle Bin.', 'success');
      loadArticles();
    } catch (err) {
      showToast(err.message || 'Failed to delete article.', 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 700 }}>Knowledge Base</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: 3 }}>
            Find quick solutions to common issues
          </p>
        </div>

        {isAdmin && (
          <button type="button" className="btn-neon" onClick={() => openEditor(null)}>
            <Plus size={16} /> New Article
          </button>
        )}
      </div>

      {/* Search & Category Pills */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadArticles();
          }}
          style={{ position: 'relative', maxWidth: 460 }}
        >
          <Search size={16} color="#64748b" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            className="nexus-input"
            placeholder="Search articles..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ paddingLeft: 40 }}
          />
        </form>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {CATEGORY_PILLS.map((pill) => {
            const active = category === pill;
            return (
              <button
                key={pill}
                type="button"
                onClick={() => setCategory(pill)}
                style={{
                  padding: '8px 16px',
                  borderRadius: 999,
                  border: active ? '1px solid rgba(0, 210, 255, 0.7)' : '1px solid rgba(56, 189, 248, 0.22)',
                  background: active ? 'linear-gradient(135deg, #0ea5e9, #2563eb)' : 'rgba(11, 20, 46, 0.8)',
                  color: active ? '#fff' : '#cbd5e1',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: active ? '0 0 16px rgba(14, 165, 233, 0.4)' : 'none',
                }}
              >
                {pill}
              </button>
            );
          })}
        </div>
      </div>

      {/* Article Cards Grid */}
      {loading ? (
        <div className="grid-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={`kb-sk-${idx}`} className="nexus-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="nexus-skeleton" style={{ width: 40, height: 40, borderRadius: 10 }} />
              <div className="nexus-skeleton" style={{ width: '75%', height: 18 }} />
              <div className="nexus-skeleton" style={{ width: '100%', height: 44 }} />
            </div>
          ))}
        </div>
      ) : articles.length === 0 ? (
        <div className="nexus-card" style={{ padding: 30, textAlign: 'center', color: 'var(--text-muted)' }}>
          No articles match your search.
        </div>
      ) : (
        <div className="grid-3 stagger-in">
          {articles.map((art, idx) => {
            const CatIcon = CATEGORY_ICONS[art.category] || BookOpen;
            return (
              <div
                key={art._id}
                className="nexus-card nexus-card-hover"
                style={{
                  '--i': Math.min(idx, 12),
                  padding: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 14,
                  cursor: 'pointer',
                }}
                onClick={() => setReadingArticle(art)}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        background: 'rgba(14, 165, 233, 0.14)',
                        border: '1px solid rgba(56, 189, 248, 0.35)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--accent-cyan-text)',
                      }}
                    >
                      <CatIcon size={20} />
                    </div>
                    <span
                      className="badge"
                      style={{
                        background: 'rgba(37, 99, 235, 0.18)',
                        color: 'var(--accent-blue-text)',
                        border: '1px solid rgba(59, 130, 246, 0.35)',
                      }}
                    >
                      {art.category}
                    </span>
                  </div>

                  <h3 style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--text-primary)' }}>{art.title}</h3>
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 6, lineHeight: 1.5 }}>
                    {art.summary}
                  </p>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingTop: 10,
                    borderTop: '1px solid var(--border-soft)',
                    fontSize: '0.76rem',
                    color: 'var(--text-muted)',
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <span>{art.views || 0} views</span>
                  {isAdmin && (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn-outline"
                        style={{ padding: '4px 9px', fontSize: '0.75rem' }}
                        onClick={() => openEditor(art)}
                      >
                        <Edit3 size={12} /> Edit
                      </button>
                      <button
                        type="button"
                        className="btn-danger"
                        style={{ padding: '4px 8px' }}
                        onClick={() => handleDeleteArticle(art)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Article Reader Modal */}
      {readingArticle && (
        <div
          className="nexus-backdrop-pop"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.78)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
            zIndex: 80,
          }}
        >
          <div className="nexus-card nexus-popup" style={{ width: '100%', maxWidth: 560, padding: 24, background: 'var(--surface-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span className="badge" style={{ background: 'rgba(14,165,233,0.18)', color: 'var(--accent-cyan-text)' }}>
                {readingArticle.category}
              </span>
              <button
                type="button"
                onClick={() => setReadingArticle(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: 8 }}>{readingArticle.title}</h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 16 }}>{readingArticle.summary}</p>
            <div
              style={{
                padding: 14,
                borderRadius: 10,
                background: 'var(--surface-subtle)',
                border: '1px solid var(--border-soft)',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
                lineHeight: 1.65,
                whiteSpace: 'pre-wrap',
              }}
            >
              {readingArticle.body}
            </div>
          </div>
        </div>
      )}

      {/* Admin Article Create/Edit Modal */}
      {editingArticle && (
        <div
          className="nexus-backdrop-pop"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.78)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
            zIndex: 80,
          }}
        >
          <div className="nexus-card nexus-popup" style={{ width: '100%', maxWidth: 540, padding: 24, background: 'var(--surface-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                {editingArticle._id ? 'Edit Knowledge Base Article' : 'New Knowledge Base Article'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingArticle(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveArticle} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 5 }}>Title *</label>
                <input
                  type="text"
                  required
                  className="nexus-input"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 5 }}>Category *</label>
                <select
                  className="nexus-select"
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                >
                  {CATEGORY_PILLS.filter((p) => p !== 'All').map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 5 }}>Short Summary *</label>
                <input
                  type="text"
                  required
                  className="nexus-input"
                  value={formSummary}
                  onChange={(e) => setFormSummary(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 5 }}>Article Steps / Body *</label>
                <textarea
                  required
                  rows={4}
                  className="nexus-textarea"
                  value={formBody}
                  onChange={(e) => setFormBody(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn-outline" onClick={() => setEditingArticle(null)}>Cancel</button>
                <button type="submit" className="btn-neon" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Article'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
