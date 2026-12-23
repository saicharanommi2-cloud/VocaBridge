import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const configPath = process.env.VERCEL
  ? '/tmp/alert_config.json'
  : path.resolve(__dirname, '../data/alert_config.json');

const ALLOWED_KEYS = [
  'RESEND_API_KEY',
  'ALERT_FROM_EMAIL',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_SECURE',
  'SMTP_USER',
  'SMTP_PASS',
  'FAST2SMS_API_KEY',
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
];

export function loadSavedAlertConfig() {
  try {
    if (!fs.existsSync(configPath)) return {};
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    for (const key of ALLOWED_KEYS) {
      if (parsed[key]) {
        process.env[key] = String(parsed[key]);
      }
    }
    return parsed;
  } catch {
    return {};
  }
}

export function saveAlertConfig(patch = {}) {
  const dir = path.dirname(configPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  let existing = {};
  try {
    if (fs.existsSync(configPath)) {
      existing = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    }
  } catch {
    existing = {};
  }

  const next = { ...existing };
  for (const key of ALLOWED_KEYS) {
    if (Object.prototype.hasOwnProperty.call(patch, key)) {
      const val = String(patch[key] ?? '').trim();
      if (val) {
        next[key] = val;
        process.env[key] = val;
      } else if (patch[key] === '') {
        delete next[key];
        delete process.env[key];
      }
    }
  }

  fs.writeFileSync(configPath, JSON.stringify(next, null, 2), { mode: 0o600 });
  return getMaskedAlertConfig();
}

export function getMaskedAlertConfig() {
  const emailProvider =
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
      ? 'smtp'
      : process.env.RESEND_API_KEY
      ? 'resend'
      : 'not_configured';

  return {
    emailProvider,
    autoEmailConfigured: emailProvider !== 'not_configured',
    hasResendKey: Boolean(process.env.RESEND_API_KEY),
    hasSmtpPass: Boolean(process.env.SMTP_PASS),
    hasFast2SmsKey: Boolean(process.env.FAST2SMS_API_KEY),
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    alertFromEmail: process.env.ALERT_FROM_EMAIL || process.env.SMTP_USER || '',
    smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
    smtpPort: process.env.SMTP_PORT || '465',
    smtpUser: process.env.SMTP_USER || '',
  };
}
