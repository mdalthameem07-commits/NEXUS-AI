/**
 * Knowledge Base routes.
 * All authenticated roles can read and search articles across Hardware, Software,
 * Network, and Security. Create, edit, and delete are strictly Admin-only.
 */
import express from 'express';
import { getDB } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { archiveKbToRecycleBin } from '../services/recycleBin.service.js';
import { toObjectId, validateKbArticleInput } from '../services/validation.service.js';

const router = express.Router();

/**
 * GET /api/kb
 * Lists or filters Knowledge Base articles by category and search text.
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const { category, search } = req.query;
    const filter = {};

    if (category && category !== 'All') {
      filter.category = category;
    }

    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: regex }, { summary: regex }, { body: regex }];
    }

    const articles = await db
      .collection('kb_articles')
      .find(filter)
      .sort({ updatedAt: -1 })
      .toArray();

    res.json({
      articles: articles.map((a) => ({
        _id: a._id.toString(),
        title: a.title,
        category: a.category,
        summary: a.summary,
        body: a.body,
        views: a.views || 0,
        authorName: a.authorName || 'IT Support Team',
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/kb
 * Admin-only: creates a new Knowledge Base article.
 */
router.post('/', authenticate, requireRole('Admin'), async (req, res, next) => {
  try {
    const { title, category, summary, body } = req.body || {};
    const errors = validateKbArticleInput({ title, category, summary, body });
    if (errors.length > 0) {
      return res.status(400).json({ error: errors[0], errors });
    }

    const db = getDB();
    const now = new Date();
    const doc = {
      title: String(title).trim(),
      category,
      summary: String(summary).trim(),
      body: String(body).trim(),
      views: 0,
      authorId: req.user._id,
      authorName: req.user.name,
      createdAt: now,
      updatedAt: now,
    };

    const result = await db.collection('kb_articles').insertOne(doc);
    res.status(201).json({
      article: {
        ...doc,
        _id: result.insertedId.toString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/kb/:id
 * Admin-only: updates an existing Knowledge Base article.
 */
router.patch('/:id', authenticate, requireRole('Admin'), async (req, res, next) => {
  try {
    const objId = toObjectId(req.params.id);
    if (!objId) {
      return res.status(400).json({ error: 'Invalid article ID.' });
    }

    const db = getDB();
    const existing = await db.collection('kb_articles').findOne({ _id: objId });
    if (!existing) {
      return res.status(404).json({ error: 'Knowledge Base article not found.' });
    }

    const { title, category, summary, body } = req.body || {};
    const merged = {
      title: title !== undefined ? String(title).trim() : existing.title,
      category: category !== undefined ? category : existing.category,
      summary: summary !== undefined ? String(summary).trim() : existing.summary,
      body: body !== undefined ? String(body).trim() : existing.body,
    };

    const errors = validateKbArticleInput(merged);
    if (errors.length > 0) {
      return res.status(400).json({ error: errors[0], errors });
    }

    const updatedAt = new Date();
    await db.collection('kb_articles').updateOne(
      { _id: objId },
      { $set: { ...merged, updatedAt } }
    );

    res.json({
      article: {
        _id: existing._id.toString(),
        ...merged,
        views: existing.views || 0,
        authorName: existing.authorName || 'IT Support Team',
        createdAt: existing.createdAt,
        updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/kb/:id
 * Admin-only: moves a Knowledge Base article into the Admin Recycle Bin (30-day recovery).
 */
router.delete('/:id', authenticate, requireRole('Admin'), async (req, res, next) => {
  try {
    const objId = toObjectId(req.params.id);
    if (!objId) {
      return res.status(400).json({ error: 'Invalid article ID.' });
    }

    const db = getDB();
    const article = await db.collection('kb_articles').findOne({ _id: objId });
    if (!article) {
      return res.status(404).json({ error: 'Knowledge Base article not found.' });
    }

    const archived = await archiveKbToRecycleBin(db, article, req.user);
    res.json({
      deleted: true,
      recycled: true,
      recycleId: archived.recycleId,
      expiresAt: archived.expiresAt,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
