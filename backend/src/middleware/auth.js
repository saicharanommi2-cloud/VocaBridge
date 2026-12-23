import { verifyAccessToken } from '../security.js';
import { db } from '../db.js';

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  try {
    const payload = verifyAccessToken(token);
    let user = db
      .prepare('SELECT id, email, role, full_name, caregiver_pin_hash, created_at FROM users WHERE id = ?')
      .get(payload.sub);

    if (!user && process.env.VERCEL && payload.sub && payload.email) {
      const now = new Date().toISOString();
      db.prepare(
        'INSERT OR IGNORE INTO users (id, email, password_hash, role, full_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(payload.sub, payload.email, '', payload.role || 'caregiver', payload.fullName || '', now, now);
      user = db
        .prepare('SELECT id, email, role, full_name, caregiver_pin_hash, created_at FROM users WHERE id = ?')
        .get(payload.sub);
    }

    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired. Please refresh or sign in again.' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission for this action.' });
    }
    next();
  };
}

export function getOwnedProfile(profileId, userId) {
  let row = db
    .prepare('SELECT * FROM profiles WHERE id = ? AND owner_user_id = ?')
    .get(profileId, userId);

  if (!row && process.env.VERCEL && profileId && userId) {
    const existingAny = db.prepare('SELECT id FROM profiles WHERE id = ?').get(profileId);
    if (!existingAny) {
      const user = db.prepare('SELECT full_name FROM users WHERE id = ?').get(userId);
      const now = new Date().toISOString();
      db.prepare(
        'INSERT OR IGNORE INTO profiles (id, owner_user_id, display_name, is_default, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)'
      ).run(profileId, userId, user?.full_name || 'VocaBridge User', now, now);
      row = db
        .prepare('SELECT * FROM profiles WHERE id = ? AND owner_user_id = ?')
        .get(profileId, userId);
    }
  }

  return row;
}
