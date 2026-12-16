/**
 * Authentication and Role-Based Access Control (RBAC) middleware.
 * Verifies JWT Bearer tokens and enforces role permissions on the server.
 */
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { getDB } from '../config/db.js';
import { toObjectId } from '../services/validation.service.js';

/**
 * Generates a signed JWT containing user identity and role claims.
 */
export function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      name: user.name,
      tv: typeof user.tokenVersion === 'number' ? user.tokenVersion : 0,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

/**
 * Verifies the Authorization: Bearer <token> header (or ?token= for attachment previews),
 * attaches the full user record (without passwordHash) to req.user.
 */
export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    let token = null;

    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (typeof req.query.token === 'string' && req.query.token.trim()) {
      // Allow token query param solely for direct browser attachment preview/download links
      token = req.query.token.trim();
    }

    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const userId = toObjectId(decoded.sub);
    if (!userId) {
      return res.status(401).json({ error: 'Invalid authentication token.' });
    }

    const db = getDB();
    const user = await db.collection('users').findOne(
      { _id: userId },
      { projection: { passwordHash: 0 } }
    );

    if (!user) {
      return res.status(401).json({ error: 'User account no longer exists.' });
    }

    if (user.status !== 'Active') {
      return res.status(403).json({ error: 'Account is inactive. Contact an administrator.' });
    }

    const decodedTv = typeof decoded.tv === 'number' ? decoded.tv : 0;
    const userTv = typeof user.tokenVersion === 'number' ? user.tokenVersion : 0;
    if (decodedTv !== userTv) {
      return res.status(401).json({ error: 'Session expired or revoked. Please sign in again.' });
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }
    return res.status(401).json({ error: 'Invalid or malformed authentication token.' });
  }
}

/**
 * Restricts route access to one or more allowed roles.
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    next();
  };
}
