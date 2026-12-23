/**
 * Authentication routes: login, register (Employee default, duplicate-email rejection),
 * current-user profile lookup, and seeded-account listing for the role switcher.
 */
import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import env from '../config/env.js';
import { getDB } from '../config/db.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { toObjectId, validateUserInput } from '../services/validation.service.js';

const router = express.Router();

const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `login:${req.ip}:${String(req.body?.email || '').trim().toLowerCase()}`,
  message: 'Too many failed login attempts. Please wait 15 minutes and try again.',
});

const registerRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyGenerator: (req) => `register:${req.ip}`,
  message: 'Too many registration attempts from this IP. Please try again later.',
});

/**
 * Helper to enrich a user document with its department name and strip passwordHash.
 */
async function formatUserResponse(db, userDoc) {
  const dept = userDoc.departmentId
    ? await db.collection('departments').findOne({ _id: userDoc.departmentId })
    : null;

  return {
    _id: userDoc._id.toString(),
    name: userDoc.name,
    email: userDoc.email,
    role: userDoc.role,
    status: userDoc.status,
    departmentId: userDoc.departmentId ? userDoc.departmentId.toString() : null,
    departmentName: dept?.name || 'IT Support',
    notifications: userDoc.notifications || {
      emailOnReply: true,
      statusChanges: true,
      ticketAssigned: true,
      weeklyDigest: false,
    },
    createdAt: userDoc.createdAt,
  };
}

/**
 * GET /api/auth/seeded-accounts
 * Returns public metadata for seeded accounts so the Landing screen role switcher
 * displays Employee, Technician(s), and Admin one-click options.
 */
router.get('/seeded-accounts', async (_req, res, next) => {
  try {
    const db = getDB();
    const departments = await db.collection('departments').find({}).toArray();
    const deptMap = new Map(departments.map((d) => [d._id.toString(), d.name]));

    const seededUsers = await db
      .collection('users')
      .find(
        { isSeeded: true, status: 'Active' },
        { projection: { name: 1, email: 1, role: 1, departmentId: 1 } }
      )
      .sort({ role: 1, name: 1 })
      .toArray();

    res.json({
      accounts: seededUsers.map((u) => ({
        _id: u._id.toString(),
        name: u.name,
        email: u.email,
        role: u.role,
        departmentName: u.departmentId ? (deptMap.get(u.departmentId.toString()) || 'IT Support') : 'IT Support',
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/departments
 * Public endpoint returning managed departments for the Sign Up form dropdown.
 */
router.get('/departments', async (_req, res, next) => {
  try {
    const db = getDB();
    const departments = await db
      .collection('departments')
      .find({}, { projection: { name: 1 } })
      .sort({ name: 1 })
      .toArray();

    res.json({
      departments: departments.map((d) => ({ _id: d._id.toString(), name: d.name })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/login
 * Authenticates any user (seeded or registered) via email + bcrypt password.
 */
router.post('/login', loginRateLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const db = getDB();
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await db.collection('users').findOne({ email: normalizedEmail });

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.status !== 'Active') {
      return res.status(403).json({ error: 'Your account is inactive. Contact an administrator.' });
    }

    const passwordMatches = await bcrypt.compare(String(password), user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(user);
    const formattedUser = await formatUserResponse(db, user);
    res.json({ token, user: formattedUser });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/google
 * Verifies a Google Identity Services ID token cryptographically on the server.
 * Existing Active users keep their role; brand-new emails auto-register as Employee.
 */
router.post('/google', loginRateLimiter, async (req, res, next) => {
  try {
    if (!env.googleClientId) {
      return res.status(503).json({
        error: 'Google Sign-In is not configured. Set GOOGLE_CLIENT_ID in backend/.env.',
      });
    }

    const { credential } = req.body || {};
    if (!credential || typeof credential !== 'string') {
      return res.status(400).json({ error: 'Missing Google ID token credential.' });
    }

    const googleClient = new OAuth2Client(env.googleClientId);
    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: env.googleClientId,
      });
      payload = ticket.getPayload();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired Google sign-in token.' });
    }

    const email = String(payload?.email || '').trim().toLowerCase();
    if (!email || !payload?.email_verified) {
      return res.status(401).json({ error: 'Google account email must be verified.' });
    }

    const db = getDB();
    let user = await db.collection('users').findOne({ email });
    let isNewUser = false;

    if (user) {
      if (user.status !== 'Active') {
        return res.status(403).json({ error: 'Your account is inactive. Contact an administrator.' });
      }
    } else {
      const defaultDept =
        (await db.collection('departments').findOne({ name: 'IT Support' })) ||
        (await db.collection('departments').findOne({}, { sort: { name: 1 } }));
      if (!defaultDept) {
        return res.status(400).json({ error: 'No departments exist. Run seed script first.' });
      }

      const now = new Date();
      const randomPasswordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
      const displayName =
        String(payload?.name || '').trim() ||
        email.split('@')[0].replace(/[._-]+/g, ' ').trim();

      const newUserDoc = {
        name: displayName,
        email,
        passwordHash: randomPasswordHash,
        role: 'Employee',
        departmentId: defaultDept._id,
        status: 'Active',
        authProvider: 'google',
        tokenVersion: 0,
        isSeeded: false,
        notifications: {
          emailOnReply: true,
          statusChanges: true,
          ticketAssigned: true,
          weeklyDigest: false,
        },
        createdAt: now,
        updatedAt: now,
      };

      const insertResult = await db.collection('users').insertOne(newUserDoc);
      user = { ...newUserDoc, _id: insertResult.insertedId };
      isNewUser = true;
    }

    const token = signToken(user);
    const formattedUser = await formatUserResponse(db, user);
    res.status(isNewUser ? 201 : 200).json({ token, user: formattedUser, isNewUser });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/register
 * Registers a new user with the Employee role (enforced server-side).
 * Rejects duplicate emails with 409 Conflict and hashes password with bcrypt.
 */
router.post('/register', registerRateLimiter, async (req, res, next) => {
  try {
    const db = getDB();
    const { name, email, password, departmentId } = req.body || {};

    // Resolve department: use provided departmentId or fall back to first seeded department
    let resolvedDeptId = toObjectId(departmentId);
    if (!resolvedDeptId) {
      const defaultDept = await db.collection('departments').findOne({}, { sort: { name: 1 } });
      if (!defaultDept) {
        return res.status(400).json({ error: 'No departments are configured yet. Run the seed script first.' });
      }
      resolvedDeptId = defaultDept._id;
    } else {
      const deptExists = await db.collection('departments').findOne({ _id: resolvedDeptId });
      if (!deptExists) {
        return res.status(400).json({ error: 'Selected department does not exist.' });
      }
    }

    const validationErrors = validateUserInput({
      name,
      email,
      password,
      role: 'Employee',
      departmentId: resolvedDeptId,
    });

    if (validationErrors.length > 0) {
      return res.status(400).json({ error: validationErrors[0], errors: validationErrors });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existingUser = await db.collection('users').findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({
        error: 'An account with this email address already exists.',
      });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const now = new Date();
    const newUserDoc = {
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'Employee', // Always default to Employee; never trust client-supplied role
      departmentId: resolvedDeptId,
      status: 'Active',
      isSeeded: false,
      tokenVersion: 0,
      notifications: {
        emailOnReply: true,
        statusChanges: true,
        ticketAssigned: true,
        weeklyDigest: false,
      },
      createdAt: now,
      updatedAt: now,
    };

    const insertResult = await db.collection('users').insertOne(newUserDoc);
    const createdUser = { ...newUserDoc, _id: insertResult.insertedId };
    const token = signToken(createdUser);
    const formattedUser = await formatUserResponse(db, createdUser);

    res.status(201).json({ token, user: formattedUser });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({
        error: 'An account with this email address already exists.',
      });
    }
    next(err);
  }
});

/**
 * GET /api/auth/me
 * Returns the authenticated user's profile and role claims.
 */
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const formattedUser = await formatUserResponse(db, req.user);
    res.json({ user: formattedUser });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/logout
 * Revokes all active JWT sessions for the caller by incrementing tokenVersion.
 */
router.post('/logout', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    await db
      .collection('users')
      .updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 }, $set: { updatedAt: new Date() } });
    res.json({ loggedOut: true });
  } catch (err) {
    next(err);
  }
});

export default router;
