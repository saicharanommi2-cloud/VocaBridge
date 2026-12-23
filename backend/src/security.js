import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const IS_PROD = process.env.NODE_ENV === 'production';

// Generate stable process-wide fallback secrets in local dev if env vars are unset.
// In production, always set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET via environment.
const ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || crypto.randomBytes(48).toString('hex');
const REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || crypto.randomBytes(48).toString('hex');

export const ACCESS_TOKEN_TTL = process.env.VERCEL ? '24h' : '15m';
export const REFRESH_TOKEN_TTL_DAYS = 30;
export const REFRESH_COOKIE_NAME = 'vb_refresh';

export function newId(prefix = '') {
  const id = crypto.randomUUID();
  return prefix ? `${prefix}_${id}` : id;
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password, hash) {
  if (!hash) return false;
  return bcrypt.compare(password, hash);
}

export function signAccessToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, fullName: user.full_name || '' },
    ACCESS_SECRET,
    { expiresIn: ACCESS_TOKEN_TTL }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, ACCESS_SECRET);
}

export function signShortToken(payload, expiresIn = '15m') {
  return jwt.sign(payload, ACCESS_SECRET, { expiresIn });
}

export function verifyShortToken(token) {
  return jwt.verify(token, ACCESS_SECRET);
}

export function createRefreshToken() {
  return crypto.randomBytes(48).toString('base64url');
}

export function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}

export function clearRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: 'lax',
    path: '/api/auth',
  };
}
