import express from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db, nowIso, runTransaction } from '../db.js';
import {
  newId,
  hashToken,
  hashPassword,
  verifyPassword,
  signAccessToken,
  createRefreshToken,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_TTL_DAYS,
  refreshCookieOptions,
  clearRefreshCookieOptions,
} from '../security.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

const registerSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(180),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  fullName: z.string().trim().min(1, 'Please enter your name.').max(100),
  preferredLanguage: z.enum(['en', 'te', 'hi']).optional().default('en'),
  role: z.enum(['caregiver', 'clinician']).optional().default('caregiver'),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(180),
  password: z.string().min(1).max(128),
  deviceLabel: z.string().trim().max(80).optional(),
});

const pinSchema = z.object({
  pin: z.union([
    z.literal(''),
    z.string().regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits.'),
  ]),
});

const verifyPinSchema = z.object({
  pin: z.string().min(4).max(6),
});

const forgotSchema = z.object({
  email: z.string().trim().email(),
});

const resetSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

function formatUser(u) {
  return {
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    role: u.role,
    hasCaregiverPin: Boolean(u.caregiver_pin_hash),
    createdAt: u.created_at,
  };
}

function getUserProfiles(userId) {
  return db
    .prepare(
      `SELECT id, display_name, preferred_language, blood_group, allergies, medical_notes, is_default, created_at, updated_at
       FROM profiles WHERE owner_user_id = ? ORDER BY is_default DESC, created_at ASC`
    )
    .all(userId)
    .map((p) => ({
      id: p.id,
      displayName: p.display_name,
      preferredLanguage: p.preferred_language,
      bloodGroup: p.blood_group || '',
      allergies: p.allergies || '',
      medicalNotes: p.medical_notes || '',
      isDefault: Boolean(p.is_default),
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    }));
}

function issueSession(user, deviceLabel = 'Web Browser') {
  const refreshToken = createRefreshToken();
  const expiresAt = new Date(
    Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  db.prepare(
    `INSERT INTO sessions (id, user_id, refresh_token_hash, device_label, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(newId('sess'), user.id, hashToken(refreshToken), deviceLabel, expiresAt, nowIso());

  const accessToken = signAccessToken(user);
  return { accessToken, refreshToken };
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input.' });
  }

  const email = parsed.data.email.toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const now = nowIso();
  const userId = newId('usr');
  const profileId = newId('prof');

  runTransaction(() => {
    db.prepare(
      `INSERT INTO users (id, email, password_hash, role, full_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(userId, email, passwordHash, parsed.data.role, parsed.data.fullName, now, now);

    db.prepare(
      `INSERT INTO profiles (id, owner_user_id, display_name, preferred_language, is_default, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)`
    ).run(profileId, userId, parsed.data.fullName, parsed.data.preferredLanguage, now, now);

    db.prepare(
      `INSERT INTO user_settings (profile_id, updated_at) VALUES (?, ?)`
    ).run(profileId, now);
  });

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const { accessToken, refreshToken } = issueSession(user, req.body.deviceLabel || 'Web Browser');

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions());
  return res.status(201).json({
    accessToken,
    user: formatUser(user),
    profiles: getUserProfiles(userId),
  });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please enter a valid email and password.' });
  }

  const email = parsed.data.email.toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const valid = user ? await verifyPassword(parsed.data.password, user.password_hash) : false;

  if (!user || !valid) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const { accessToken, refreshToken } = issueSession(user, parsed.data.deviceLabel || 'Web Browser');
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions());

  return res.json({
    accessToken,
    user: formatUser(user),
    profiles: getUserProfiles(user.id),
  });
});

// POST /api/auth/refresh (rotates refresh token cookie)
router.post('/refresh', (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
  if (!rawToken) {
    return res.status(401).json({ error: 'No active session.' });
  }

  const tokenHash = hashToken(rawToken);
  const session = db
    .prepare('SELECT * FROM sessions WHERE refresh_token_hash = ?')
    .get(tokenHash);

  if (!session || new Date(session.expires_at).getTime() < Date.now()) {
    if (session) db.prepare('DELETE FROM sessions WHERE id = ?').run(session.id);
    res.clearCookie(REFRESH_COOKIE_NAME, clearRefreshCookieOptions());
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id);
  if (!user) {
    res.clearCookie(REFRESH_COOKIE_NAME, clearRefreshCookieOptions());
    return res.status(401).json({ error: 'Account not found.' });
  }

  // Rotate token
  db.prepare('DELETE FROM sessions WHERE id = ?').run(session.id);
  const { accessToken, refreshToken } = issueSession(user, session.device_label || 'Web Browser');
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions());

  return res.json({
    accessToken,
    user: formatUser(user),
    profiles: getUserProfiles(user.id),
  });
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
  if (rawToken) {
    db.prepare('DELETE FROM sessions WHERE refresh_token_hash = ?').run(hashToken(rawToken));
  }
  res.clearCookie(REFRESH_COOKIE_NAME, clearRefreshCookieOptions());
  return res.json({ ok: true });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  return res.json({
    user: formatUser(req.user),
    profiles: getUserProfiles(req.user.id),
  });
});

// POST /api/auth/forgot-password (local-safe reset code flow; email delivery hooks in production)
router.post('/forgot-password', (req, res) => {
  const parsed = forgotSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  const email = parsed.data.email.toLowerCase();
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  let devResetToken = null;

  if (user) {
    const rawReset = crypto.randomBytes(16).toString('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    db.prepare('UPDATE users SET reset_token_hash = ?, reset_expires_at = ?, updated_at = ? WHERE id = ?').run(
      hashToken(rawReset),
      expiresAt,
      nowIso(),
      user.id
    );
    if (process.env.NODE_ENV !== 'production') {
      devResetToken = rawReset;
    }
  }

  return res.json({
    message: 'If an account exists for that email, a password reset code has been generated.',
    ...(devResetToken ? { devResetToken } : {}),
  });
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request.' });
  }

  const tokenHash = hashToken(parsed.data.token.trim());
  const user = db.prepare('SELECT * FROM users WHERE reset_token_hash = ?').get(tokenHash);

  if (!user || !user.reset_expires_at || new Date(user.reset_expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Reset token is invalid or expired.' });
  }

  const newHash = await hashPassword(parsed.data.newPassword);
  runTransaction(() => {
    db.prepare(
      'UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_expires_at = NULL, updated_at = ? WHERE id = ?'
    ).run(newHash, nowIso(), user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
  });

  return res.json({ message: 'Password updated successfully. You can now sign in.' });
});

// PUT /api/auth/caregiver-pin
router.put('/caregiver-pin', requireAuth, async (req, res) => {
  const parsed = pinSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid PIN.' });
  }
  const pinHash = parsed.data.pin ? await hashPassword(parsed.data.pin) : null;
  db.prepare('UPDATE users SET caregiver_pin_hash = ?, updated_at = ? WHERE id = ?').run(
    pinHash,
    nowIso(),
    req.user.id
  );
  return res.json({ ok: true, hasCaregiverPin: Boolean(pinHash) });
});

// POST /api/auth/verify-pin
router.post('/verify-pin', requireAuth, async (req, res) => {
  const parsed = verifyPinSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Enter a valid PIN.' });
  }
  if (!req.user.caregiver_pin_hash) {
    return res.json({ valid: true });
  }
  const valid = await verifyPassword(parsed.data.pin, req.user.caregiver_pin_hash);
  return res.json({ valid });
});

// DELETE /api/auth/account
router.delete('/account', requireAuth, (req, res) => {
  db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
  res.clearCookie(REFRESH_COOKIE_NAME, clearRefreshCookieOptions());
  return res.json({ ok: true, message: 'Account and synced data deleted.' });
});

export default router;
