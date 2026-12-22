/**
 * Create New Ticket screen.
 * Features the 3-step indicator, exact 4 categories (Hardware, Software, Network, Security),
 * priority & department selectors, drag-and-drop attachment uploader (images & PDFs <= 5 MB),
 * and the AI Assistant side card.
 */
import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  FileText,
  Image as ImageIcon,
  X,
  ArrowRight,
  Bot,
  Sparkles,
  Send,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Common/Toast';

const CATEGORIES = ['Hardware', 'Software', 'Network', 'Security'];
const PRIORITIES = ['High', 'Medium', 'Low'];
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/gif',
  'image/webp',
  'application/pdf',
]);

export default function CreateTicketPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const fileInputRef = useRef(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState('High');
  const [departmentId, setDepartmentId] = useState(user?.departmentId || '');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Interactive AI Assistant chat state (integrated with Gemini + MongoDB persistence)
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiMessages, setAiMessages] = useState([]);
  const [aiSuggestions, setAiSuggestions] = useState([]);
  const [aiChatInput, setAiChatInput] = useState('');
  const [aiChatReply, setAiChatReply] = useState('');
  const [aiTriage, setAiTriage] = useState(null);
  const [aiMeta, setAiMeta] = useState({ provider: null, fallbackUsed: false, fallbackReason: '' });
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    apiRequest('/api/departments')
      .then((res) => {
        const list = res.departments || [];
        setDepartments(list);
        if (!departmentId && list.length > 0) {
          setDepartmentId(user?.departmentId || list[0]._id);
        }
      })
      .catch(() => {});

    apiRequest('/api/ai/history?channel=create-ticket')
      .then((res) => {
        const msgs = res?.messages || [];
        if (msgs.length > 0) {
          setAiMessages(msgs);
          setShowAiPanel(true);
          const lastAssistant = [...msgs].reverse().find((m) => m.role === 'assistant');
          if (lastAssistant) {
            setAiChatReply(lastAssistant.content || '');
            setAiMeta({
              provider: lastAssistant.provider || null,
              fallbackUsed: Boolean(lastAssistant.fallbackUsed),
              fallbackReason: lastAssistant.fallbackReason || '',
            });
            if (lastAssistant.suggestedCategory || lastAssistant.suggestedPriority) {
              setAiTriage({
                category: lastAssistant.suggestedCategory,
                priority: lastAssistant.suggestedPriority,
              });
            }
          }
        }
      })
      .catch(() => {});
  }, [user?.departmentId]);

  const validateAndAddFiles = (incomingFiles) => {
    setError('');
    const accepted = [];
    for (const file of incomingFiles) {
      if (!ALLOWED_TYPES.has(file.type)) {
        setError(`"${file.name}" rejected. Only images (PNG, JPG, GIF, WEBP) and PDFs are allowed.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setError(`"${file.name}" exceeds the 5 MB per-file size limit.`);
        continue;
      }
      accepted.push(file);
    }
    if (accepted.length > 0) {
      setFiles((prev) => [...prev, ...accepted].slice(0, 5));
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer?.files?.length) {
      validateAndAddFiles(Array.from(e.dataTransfer.files));
    }
  };

  const removeFile = (idx) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!category) {
      setError('Please select a Category (Hardware, Software, Network, or Security).');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', title);
      formData.append('category', category);
      formData.append('priority', priority);
      if (departmentId) formData.append('departmentId', departmentId);
      formData.append('description', description);
      for (const file of files) {
        formData.append('attachments', file);
      }

      const res = await apiRequest('/api/tickets', {
        method: 'POST',
        body: formData,
      });

      showToast(`Ticket ${res.ticket.ticketNumber} created successfully!`, 'success');
      navigate(`/tickets/${res.ticket.ticketNumber}`);
    } catch (err) {
      setError(err.message || 'Failed to create ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  const askNexusAi = async (promptText) => {
    setShowAiPanel(true);
    setAiLoading(true);
    const query = (promptText || `${title} ${description}`.trim() || 'How should I categorize my issue?').trim();
    try {
      const res = await apiRequest('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: query,
          channel: 'create-ticket',
          context: { source: 'create-ticket', title, description },
        }),
      });
      if (Array.isArray(res.messages)) {
        setAiMessages(res.messages);
      }
      setAiChatReply(res.reply || '');
      setAiSuggestions(res.relatedArticles || []);
      setAiMeta({
        provider: res.provider || 'nexus-live-ai',
        fallbackUsed: Boolean(res.fallbackUsed),
        fallbackReason: res.fallbackReason || '',
      });
      if (res.suggestedCategory || res.suggestedPriority) {
        setAiTriage({
          category: res.suggestedCategory,
          priority: res.suggestedPriority,
        });
      }
    } catch {
      setAiChatReply('Include error codes or affected application names for faster triage.');
      setAiSuggestions([]);
    } finally {
      setAiLoading(false);
    }
  };

  const clearAiHistory = async () => {
    try {
      await apiRequest('/api/ai/history?channel=create-ticket', { method: 'DELETE' });
      setAiMessages([]);
      setAiChatReply('');
      setAiSuggestions([]);
      setAiTriage(null);
      setAiMeta({ provider: null, fallbackUsed: false, fallbackReason: '' });
      showToast('AI triage conversation cleared', 'info');
    } catch (err) {
      showToast(err.message || 'Failed to clear AI history', 'error');
    }
  };

  const openAiAssistant = () => {
    askNexusAi(`${title} ${description}`.trim());
  };

  const currentStep = !title.trim() ? 1 : !category ? 2 : 3;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 style={{ fontSize: '1.65rem', fontWeight: 700 }}>Create New Ticket</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: 3 }}>
          Get help with your issue
        </p>
      </div>

      {/* Stepper */}
      <div className="nexus-card" style={{ padding: '14px 22px', display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
        {[
          { num: 1, label: 'Issue Details' },
          { num: 2, label: 'Category' },
          { num: 3, label: 'Review' },
        ].map((step, idx) => {
          const active = currentStep >= step.num;
          return (
            <React.Fragment key={step.num}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: '50%',
                    background: active ? 'linear-gradient(135deg, #00d2ff, #2563eb)' : 'rgba(15,23,42,0.9)',
                    border: active ? 'none' : '1px solid rgba(56,189,248,0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    color: '#fff',
                  }}
                >
                  {step.num}
                </div>
                <span style={{ fontSize: '0.88rem', fontWeight: active ? 600 : 400, color: active ? '#f8fafc' : '#64748b' }}>
                  {step.label}
                </span>
              </div>
              {idx < 2 && (
                <div style={{ flex: 1, minWidth: 32, height: 1, background: 'rgba(56, 189, 248, 0.22)' }} />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Main Grid: Form (Left) + AI Assistant (Right) */}
      <div
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2.3fr) minmax(260px, 1fr)', gap: 20 }}
        className="create-ticket-grid"
      >
        <form onSubmit={handleSubmit} className="nexus-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
          {error && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 10,
                background: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.45)',
                color: 'var(--accent-red-text)',
                fontSize: '0.85rem',
              }}
            >
              {error}
            </div>
          )}

          <div className="grid-2">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: 6 }}>
                  Issue Title *
                </label>
                <input
                  type="text"
                  required
                  className="nexus-input"
                  placeholder="Enter issue title..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: 6 }}>
                  Category *
                </label>
                <select
                  required
                  className="nexus-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="">Select Category</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid-2" style={{ gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: 6 }}>
                    Priority *
                  </label>
                  <select
                    className="nexus-select"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: 6 }}>
                    Department
                  </label>
                  <select
                    className="nexus-select"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                  >
                    {departments.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: 6 }}>
                  Description *
                </label>
                <textarea
                  required
                  rows={5}
                  className="nexus-textarea"
                  placeholder="Describe your issue in detail..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              {/* Drag and Drop Upload (Available ONLY on Create Ticket form) */}
              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: 6 }}>
                  Attachments (Images &amp; PDFs only, max 5 MB each)
                </label>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    border: `2px dashed ${dragActive ? '#00d2ff' : 'rgba(56, 189, 248, 0.32)'}`,
                    background: dragActive ? 'rgba(0, 210, 255, 0.08)' : 'rgba(6, 12, 30, 0.7)',
                    borderRadius: 12,
                    padding: '18px 14px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <UploadCloud size={26} color="#00d2ff" style={{ marginBottom: 6 }} />
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                    Drag &amp; drop files here
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--accent-cyan-text)', marginTop: 2 }}>
                    or click to browse (PNG, JPG, GIF, WEBP, PDF • max 5 MB)
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,image/*,application/pdf"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        validateAndAddFiles(Array.from(e.target.files));
                        e.target.value = '';
                      }
                    }}
                  />
                </div>

                {files.length > 0 && (
                  <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {files.map((file, idx) => (
                      <div
                        key={`${file.name}-${idx}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '7px 10px',
                          borderRadius: 8,
                          background: 'var(--surface-subtle)',
                          border: '1px solid rgba(56, 189, 248, 0.2)',
                          fontSize: '0.8rem',
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                          {file.type === 'application/pdf' ? (
                            <FileText size={15} color="#f87171" />
                          ) : (
                            <ImageIcon size={15} color="#38bdf8" />
                          )}
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {file.name}
                          </span>
                          <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>
                            ({(file.size / 1024).toFixed(0)} KB)
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => removeFile(idx)}
                          style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: 14,
              borderTop: '1px solid var(--border-soft)',
            }}
          >
            <button
              type="button"
              className="btn-outline"
              onClick={() => navigate(user?.role === 'Employee' ? '/my-tickets' : '/tickets')}
            >
              Cancel
            </button>
            <button type="submit" className="btn-neon" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create Ticket'} <ArrowRight size={16} />
            </button>
          </div>
        </form>

        {/* Right AI Assistant Card */}
        <div
          className="nexus-card"
          style={{
            padding: 24,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            gap: 14,
          }}
        >
          <img
            src="/assets/robot-assistant-3d.png"
            alt="Nexus AI 3D Assistant"
            className="robot-float-assistant"
            style={{
              width: 180,
              height: 180,
              objectFit: 'contain',
              display: 'block',
              background: 'transparent',
              userSelect: 'none',
              pointerEvents: 'none',
            }}
          />
          <div style={{ fontSize: '1rem', fontWeight: 700, lineHeight: 1.4 }}>
            Our AI Assistant<br />is here to help!
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Get instant Knowledge Base suggestions or auto-triage tips before submitting.
          </p>
          <button type="button" className="btn-neon" onClick={openAiAssistant}>
            <Bot size={16} /> Chat with AI
          </button>

          {showAiPanel && (
            <div
              className="nexus-popup"
              style={{
                width: '100%',
                marginTop: 8,
                padding: 12,
                borderRadius: 10,
                background: 'var(--surface-subtle)',
                border: '1px solid rgba(0, 210, 255, 0.35)',
                textAlign: 'left',
                fontSize: '0.8rem',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--accent-cyan-text)', fontWeight: 700 }}>
                  <Sparkles size={14} /> NEXUS AI Live Triage
                </span>
                {aiMessages.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAiHistory}
                    className="btn-outline"
                    style={{ padding: '2px 7px', fontSize: '0.68rem', gap: 4 }}
                    title="Clear persisted conversation"
                  >
                    <Trash2 size={11} /> Clear
                  </button>
                )}
              </div>

              {aiMessages.length > 0 ? (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    maxHeight: 190,
                    overflowY: 'auto',
                    paddingRight: 2,
                  }}
                >
                  {aiMessages.slice(-6).map((m) => (
                    <div
                      key={m.id}
                      style={{
                        padding: '6px 8px',
                        borderRadius: 8,
                        background:
                          m.role === 'user'
                            ? 'rgba(37, 99, 235, 0.2)'
                            : 'rgba(15, 23, 42, 0.72)',
                        border:
                          m.role === 'user'
                            ? '1px solid rgba(59, 130, 246, 0.3)'
                            : '1px solid rgba(56, 189, 248, 0.16)',
                        color: 'var(--text-secondary)',
                        fontSize: '0.76rem',
                        lineHeight: 1.4,
                      }}
                    >
                      <span style={{ fontWeight: 700, color: m.role === 'user' ? '#93c5fd' : '#38bdf8', marginRight: 5 }}>
                        {m.role === 'user' ? 'You:' : 'AI:'}
                      </span>
                      <span>{m.content}</span>
                    </div>
                  ))}
                  {aiLoading && (
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Thinking...</div>
                  )}
                </div>
              ) : (
                <div style={{ color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  {aiLoading ? 'Thinking...' : aiChatReply || 'Ask me anything about your issue.'}
                </div>
              )}

              {aiMeta.provider && !aiLoading && (
                <div
                  style={{ fontSize: '0.67rem', color: aiMeta.fallbackUsed ? '#fbbf24' : '#34d399' }}
                  title={aiMeta.fallbackReason || undefined}
                >
                  Engine: {aiMeta.provider === 'gemini' ? 'Gemini AI' : aiMeta.provider}
                  {aiMeta.fallbackUsed ? ' (Auto Fallback)' : ''}
                </div>
              )}

              {aiTriage?.category && !aiLoading && (
                <button
                  type="button"
                  className="btn-outline"
                  style={{ padding: '6px 10px', fontSize: '0.75rem', width: '100%' }}
                  onClick={() => {
                    if (aiTriage.category) setCategory(aiTriage.category);
                    if (aiTriage.priority) setPriority(aiTriage.priority);
                    showToast(`Applied ${aiTriage.category} (${aiTriage.priority} priority)`, 'success');
                  }}
                >
                  Apply {aiTriage.category} • {aiTriage.priority} Priority
                </button>
              )}

              {aiSuggestions.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {aiSuggestions.map((art) => (
                    <div
                      key={art._id}
                      onClick={() => navigate('/knowledge-base')}
                      style={{
                        padding: '6px 8px',
                        borderRadius: 7,
                        background: 'rgba(14, 165, 233, 0.1)',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>{art.title}</div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>{art.summary}</div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  className="nexus-input"
                  placeholder="Ask AI about your issue..."
                  value={aiChatInput}
                  disabled={aiLoading}
                  onChange={(e) => setAiChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (aiChatInput.trim()) {
                        const msg = aiChatInput.trim();
                        setAiChatInput('');
                        askNexusAi(msg);
                      }
                    }
                  }}
                  style={{ padding: '7px 10px', fontSize: '0.78rem' }}
                />
                <button
                  type="button"
                  className="btn-neon"
                  disabled={aiLoading || !aiChatInput.trim()}
                  style={{ padding: '7px 10px' }}
                  onClick={() => {
                    const msg = aiChatInput.trim();
                    if (!msg) return;
                    setAiChatInput('');
                    askNexusAi(msg);
                  }}
                  aria-label="Ask AI"
                >
                  <Send size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <style>{`
        @media (max-width: 960px) {
          .create-ticket-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}
