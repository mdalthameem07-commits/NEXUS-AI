/**
 * NEXUS AI Chat Assistant routes:
 *  - Gemini API integration (multi-turn with live MongoDB helpdesk systemInstruction)
 *  - Automatic fallback (OpenAI if configured -> built-in live MongoDB Nexus AI engine)
 *  - Persistent per-user conversation history stored in MongoDB (`ai_conversations`)
 */
import express from 'express';
import crypto from 'crypto';
import { getDB } from '../config/db.js';
import env from '../config/env.js';
import { authenticate } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

const router = express.Router();
const ALLOWED_CHANNELS = new Set(['dashboard', 'create-ticket', 'assistant']);
const aiChatLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  keyGenerator: (req) => `ai:${req.user?._id?.toString() || req.ip}`,
  message: 'AI Assistant rate limit reached. Please wait a minute before sending more prompts.',
});

function normalizeChannel(raw) {
  return ALLOWED_CHANNELS.has(raw) ? raw : 'dashboard';
}

function getRoleFilter(user) {
  if (user.role === 'Admin') return {};
  if (user.role === 'Technician') return { assignedTo: user._id };
  return { createdBy: user._id };
}

function inferTicketTriage(text) {
  const q = text.toLowerCase();
  let suggestedCategory = null;
  if (/(laptop|battery|monitor|keyboard|mouse|printer|dock|screen|projector|fan|hardware)/.test(q)) {
    suggestedCategory = 'Hardware';
  } else if (/(vpn|wifi|wi-fi|network|dns|ip|router|internet|packet|latency|connection)/.test(q)) {
    suggestedCategory = 'Network';
  } else if (/(mfa|password|phish|security|access|login|auth|lockout|permission|token)/.test(q)) {
    suggestedCategory = 'Security';
  } else if (/(outlook|email|excel|software|app|license|install|update|adobe|slack|erp)/.test(q)) {
    suggestedCategory = 'Software';
  }

  let suggestedPriority = 'Medium';
  if (/(urgent|down|crash|critical|locked|phish|outage|cannot|unable|high|broken)/.test(q)) {
    suggestedPriority = 'High';
  } else if (/(question|request|minor|low|whenever)/.test(q)) {
    suggestedPriority = 'Low';
  }

  return { suggestedCategory, suggestedPriority };
}

/**
 * Calls Google Gemini API with multi-turn history and strict timeout.
 * Returns { reply, provider: 'gemini' } or { errorReason } to trigger fallback.
 */
async function callGemini(systemPrompt, historyTurns, userMessage) {
  if (!env.ai.geminiApiKey) {
    return { errorReason: 'GEMINI_API_KEY not configured' };
  }

  const contents = [
    ...historyTurns.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    {
      role: 'user',
      parts: [{ text: userMessage }],
    },
  ];

  const modelsToTry = [env.ai.geminiModel, 'gemini-3.5-flash-lite'].filter(
    (m, idx, arr) => m && arr.indexOf(m) === idx
  );

  let lastError = 'Gemini request failed';
  for (const model of modelsToTry) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.ai.geminiApiKey)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.3, maxOutputTokens: 450 },
        }),
      });

      if (!res.ok) {
        lastError = `Gemini HTTP ${res.status}`;
        if (res.status === 404 && model !== modelsToTry[modelsToTry.length - 1]) {
          continue;
        }
        return { errorReason: lastError };
      }

      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) {
        return { errorReason: 'Gemini returned an empty response' };
      }
      return { reply: text, provider: 'gemini' };
    } catch (err) {
      return { errorReason: err.name === 'AbortError' ? 'Gemini request timed out' : err.message };
    } finally {
      clearTimeout(timer);
    }
  }

  return { errorReason: lastError };
}

/**
 * Optional secondary OpenAI fallback before local live MongoDB engine.
 */
async function callOpenAIFallback(systemPrompt, historyTurns, userMessage) {
  if (!env.ai.openaiApiKey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.ai.openaiApiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: env.ai.openaiModel,
        messages: [
          { role: 'system', content: systemPrompt },
          ...historyTurns.map((m) => ({
            role: m.role === 'assistant' ? 'assistant' : 'user',
            content: m.content,
          })),
          { role: 'user', content: userMessage },
        ],
        temperature: 0.3,
        max_tokens: 320,
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const text = json?.choices?.[0]?.message?.content?.trim();
    return text ? { reply: text, provider: 'openai' } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * GET /api/ai/history?channel=dashboard|create-ticket
 * Loads persisted AI chat conversation for the signed-in user from MongoDB.
 */
router.get('/history', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const channel = normalizeChannel(req.query.channel);
    const doc = await db.collection('ai_conversations').findOne({
      userId: req.user._id,
      channel,
    });

    res.json({
      channel,
      geminiConfigured: Boolean(env.ai.geminiApiKey),
      messages: doc?.messages || [],
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/ai/history?channel=dashboard|create-ticket
 * Clears persisted AI chat conversation for the signed-in user.
 */
router.delete('/history', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const channel = normalizeChannel(req.query.channel);
    await db.collection('ai_conversations').deleteOne({
      userId: req.user._id,
      channel,
    });
    res.json({ cleared: true, channel });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/ai/chat
 * Runs Gemini with automatic fallback to OpenAI / live MongoDB Nexus AI engine,
 * and persists both user and assistant messages in MongoDB `ai_conversations`.
 */
router.post('/chat', authenticate, aiChatLimiter, async (req, res, next) => {
  try {
    const db = getDB();
    const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const channel = normalizeChannel(req.body?.channel || req.body?.context?.source);
    const extraContext = req.body?.context || {};

    if (!rawMessage) {
      return res.status(400).json({ error: 'Please enter a message for NEXUS AI.' });
    }

    const scopeMatch = getRoleFilter(req.user);
    const words = rawMessage
      .replace(/[^a-zA-Z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
      .slice(0, 4);

    const kbQuery = words.length > 0
      ? {
          $or: words.map((w) => {
            const rx = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
            return { $or: [{ title: rx }, { summary: rx }, { body: rx }, { category: rx }] };
          }),
        }
      : {};

    const ticketNumMatch = rawMessage.match(/TK-\d+/i);

    const [existingConvo, statsAgg, recentTickets, relatedArticles, specificTicket] = await Promise.all([
      db.collection('ai_conversations').findOne({ userId: req.user._id, channel }),
      db.collection('tickets')
        .aggregate([
          { $match: scopeMatch },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              open: { $sum: { $cond: [{ $in: ['$status', ['Open', 'In Progress', 'On Hold']] }, 1, 0] } },
              resolved: { $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] } },
              slaMet: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $in: ['$status', ['Resolved', 'Closed']] },
                        { $ne: ['$resolvedAt', null] },
                        { $lte: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 24 * 60 * 60 * 1000] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ])
        .toArray(),
      db.collection('tickets')
        .find(scopeMatch, { projection: { ticketNumber: 1, title: 1, status: 1, priority: 1, category: 1 } })
        .sort({ updatedAt: -1 })
        .limit(5)
        .toArray(),
      db.collection('kb_articles')
        .find(kbQuery, { projection: { title: 1, category: 1, summary: 1, body: 1 } })
        .limit(3)
        .toArray(),
      ticketNumMatch
        ? db.collection('tickets').findOne({
            ...scopeMatch,
            ticketNumber: ticketNumMatch[0].toUpperCase(),
          })
        : Promise.resolve(null),
    ]);

    const s = statsAgg[0] || { total: 0, open: 0, resolved: 0, slaMet: 0 };
    const slaPct = s.resolved > 0 ? Number(((s.slaMet / s.resolved) * 100).toFixed(1)) : 0;
    const { suggestedCategory, suggestedPriority } = inferTicketTriage(
      `${rawMessage} ${extraContext.title || ''} ${extraContext.description || ''}`
    );

    const qLower = rawMessage.toLowerCase();
    let suggestedRoute = null;
    if (qLower.includes('create') || qLower.includes('new ticket') || qLower.includes('submit')) {
      suggestedRoute = '/tickets/new';
    } else if (qLower.includes('knowledge') || qLower.includes('kb') || qLower.includes('guide')) {
      suggestedRoute = '/knowledge-base';
    } else if (qLower.includes('analytic') || qLower.includes('report')) {
      suggestedRoute = req.user.role === 'Employee' ? '/my-tickets' : '/analytics';
    } else if (qLower.includes('setting')) {
      suggestedRoute = '/settings';
    } else if (specificTicket) {
      suggestedRoute = `/tickets/${specificTicket.ticketNumber}`;
    } else if (qLower.includes('remote') && req.user.role === 'Technician') {
      suggestedRoute = '/tickets?tool=remote';
    } else if (qLower.includes('diagnostic') && req.user.role === 'Technician') {
      suggestedRoute = '/tickets?tool=diagnostics';
    }

    const systemPrompt = [
      `You are NEXUS AI, an IT Helpdesk assistant helping ${req.user.name} (Role: ${req.user.role}).`,
      `Live user-scoped metrics: Total=${s.total}, Open=${s.open}, Resolved=${s.resolved}, SLA=${slaPct}%.`,
      recentTickets.length > 0
        ? `Recent tickets: ${recentTickets.map((t) => `#${t.ticketNumber} (${t.status}, ${t.priority}) ${t.title}`).join('; ')}.`
        : 'No tickets in current scope.',
      relatedArticles.length > 0
        ? `Relevant KB articles: ${relatedArticles.map((a) => `${a.title}: ${a.summary}`).join(' | ')}.`
        : '',
      extraContext.title ? `Draft ticket title: "${extraContext.title}".` : '',
      'Reply concisely in 2-4 sentences using these live facts and practical IT troubleshooting advice.',
    ].filter(Boolean).join('\n');

    const recentTurns = (existingConvo?.messages || []).slice(-10);

    // 1. Primary: Google Gemini Integration
    let reply = null;
    let provider = 'gemini';
    let fallbackUsed = false;
    let fallbackReason = null;

    const geminiRes = await callGemini(systemPrompt, recentTurns, rawMessage);
    if (geminiRes.reply) {
      reply = geminiRes.reply;
      provider = 'gemini';
    } else {
      // 2. Automatic Fallback
      fallbackUsed = true;
      fallbackReason = geminiRes.errorReason || 'Gemini unavailable';

      const openaiRes = await callOpenAIFallback(systemPrompt, recentTurns, rawMessage);
      if (openaiRes) {
        reply = openaiRes.reply;
        provider = 'openai';
      } else {
        provider = 'nexus-live-ai';
        if (specificTicket) {
          reply = `Ticket #${specificTicket.ticketNumber} ("${specificTicket.title}") is currently ${specificTicket.status} with ${specificTicket.priority} priority in ${specificTicket.category}.`;
        } else if (qLower.includes('sla') || qLower.includes('analytic') || qLower.includes('metric') || qLower.includes('status')) {
          reply = `Scoped to your ${req.user.role} view: ${s.total.toLocaleString()} total tickets, ${s.open.toLocaleString()} open, ${s.resolved.toLocaleString()} resolved, and ${slaPct}% SLA compliance.`;
        } else if (relatedArticles.length > 0) {
          const top = relatedArticles[0];
          reply = `Recommended fix from Knowledge Base — "${top.title}" (${top.category}): ${top.summary}${suggestedCategory ? ` | Suggested category: ${suggestedCategory} (${suggestedPriority} priority).` : ''}`;
        } else if (suggestedCategory) {
          reply = `Based on your description, I recommend filing this under ${suggestedCategory} with ${suggestedPriority} priority. Include any error codes or device names for faster resolution.`;
        } else {
          const latestLine = recentTickets[0]
            ? ` Latest ticket in your queue: #${recentTickets[0].ticketNumber} (${recentTickets[0].status}).`
            : '';
          reply = `You currently have ${s.open.toLocaleString()} open tickets out of ${s.total.toLocaleString()} total (${slaPct}% SLA).${latestLine} Try asking about a ticket (e.g. TK-1007), SLA metrics, or an IT issue like VPN or Outlook.`;
        }
      }
    }

    // 3. Persist both turns in MongoDB `ai_conversations`
    const now = new Date();
    const userMsgDoc = {
      id: crypto.randomUUID(),
      role: 'user',
      content: rawMessage,
      createdAt: now,
    };
    const assistantMsgDoc = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: reply,
      provider,
      fallbackUsed,
      suggestedRoute,
      suggestedCategory,
      suggestedPriority,
      createdAt: new Date(now.getTime() + 1),
    };

    await db.collection('ai_conversations').updateOne(
      { userId: req.user._id, channel },
      {
        $push: {
          messages: {
            $each: [userMsgDoc, assistantMsgDoc],
            $slice: -50,
          },
        },
        $set: { updatedAt: now },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true }
    );

    const updatedConvo = await db.collection('ai_conversations').findOne({
      userId: req.user._id,
      channel,
    });

    res.json({
      reply,
      provider,
      fallbackUsed,
      fallbackReason,
      suggestedRoute,
      suggestedCategory,
      suggestedPriority,
      relatedArticles: relatedArticles.map((a) => ({
        _id: a._id.toString(),
        title: a.title,
        category: a.category,
        summary: a.summary,
      })),
      messages: updatedConvo?.messages || [userMsgDoc, assistantMsgDoc],
    });
  } catch (err) {
    next(err);
  }
});

export default router;
