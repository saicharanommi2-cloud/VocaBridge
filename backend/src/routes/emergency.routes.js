import express from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db, nowIso } from '../db.js';
import { newId, hashToken, signShortToken, verifyShortToken } from '../security.js';
import { requireAuth, getOwnedProfile } from '../middleware/auth.js';
import {
  getEmailProvider,
  sendVerificationCodeEmail,
  sendCaretakerUserInfoEmail,
  sendEmergencyAlertEmail,
} from '../mailer.js';
import { saveAlertConfig, getMaskedAlertConfig } from '../config.js';

const router = express.Router();
router.use(requireAuth);

const alertSchema = z.object({
  profileId: z.string().min(1),
  callerName: z.string().trim().min(1).max(100),
  callerEmail: z.string().trim().email().or(z.literal('')).optional().default(''),
  callerPhone: z.string().trim().max(30).optional().default(''),
  callerAddress: z.string().trim().max(240).optional().default(''),
  caretakerName: z.string().trim().max(100).optional().default(''),
  caretakerPhone: z.string().trim().max(30).optional().default(''),
  caretakerEmail: z.string().trim().email().or(z.literal('')).optional().default(''),
  sendToAll: z.boolean().optional().default(true),
  message: z.string().trim().min(1).max(600),
  locationLat: z.number().min(-90).max(90).nullable().optional(),
  locationLng: z.number().min(-180).max(180).nullable().optional(),
});

const sendVerifySchema = z.object({
  profileId: z.string().min(1),
  contactId: z.string().min(1),
  email: z.string().trim().email('Please enter a valid caretaker email address.').max(180),
  name: z.string().trim().max(120).optional(),
  relationship: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(40).optional(),
  isPrimary: z.boolean().optional(),
});

const verifyCodeSchema = z.object({
  profileId: z.string().min(1),
  contactId: z.string().min(1),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code.'),
  verifyToken: z.string().optional(),
});

// Normalize real phone numbers safely (defaults 10-digit numbers to India +91)
function normalizePhone(raw) {
  const s = String(raw || '').trim();
  const hasPlus = s.startsWith('+');
  const digits = s.replace(/\D/g, '');
  if (!digits) return { e164: '', tenDigit: '' };
  if (hasPlus) {
    return {
      e164: `+${digits}`,
      tenDigit: digits.length > 10 ? digits.slice(-10) : digits,
    };
  }
  if (digits.length === 10) {
    return { e164: `+91${digits}`, tenDigit: digits };
  }
  return { e164: `+${digits}`, tenDigit: digits.slice(-10) };
}

function getConfiguredSmsProvider() {
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER) {
    return 'twilio';
  }
  if (process.env.FAST2SMS_API_KEY) {
    return 'fast2sms';
  }
  return 'device';
}

async function sendRealSms(rawPhone, bodyText) {
  const { e164, tenDigit } = normalizePhone(rawPhone);
  if (!e164) {
    return { status: 'device_ready', provider: 'device', reason: 'No caretaker phone number provided.' };
  }

  const provider = getConfiguredSmsProvider();

  if (provider === 'twilio') {
    try {
      const sid = process.env.TWILIO_ACCOUNT_SID.trim();
      const token = process.env.TWILIO_AUTH_TOKEN.trim();
      const from = process.env.TWILIO_FROM_NUMBER.trim();
      const auth = Buffer.from(`${sid}:${token}`).toString('base64');
      const form = new URLSearchParams({ To: e164, From: from, Body: bodyText });
      const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return { status: 'sms_failed', provider: 'twilio', reason: json?.message || `Twilio error HTTP ${resp.status}` };
      }
      return { status: 'sms_sent', provider: 'twilio', reason: `Real SMS sent via Twilio to ${e164}.` };
    } catch (err) {
      return { status: 'sms_failed', provider: 'twilio', reason: err.message || 'Twilio unreachable.' };
    }
  }

  if (provider === 'fast2sms') {
    try {
      const resp = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: process.env.FAST2SMS_API_KEY.trim(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'q',
          message: bodyText.slice(0, 480),
          language: 'english',
          flash: 0,
          numbers: tenDigit,
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || json?.return === false) {
        return {
          status: 'sms_failed',
          provider: 'fast2sms',
          reason: (Array.isArray(json?.message) ? json.message.join(', ') : json?.message) || `Fast2SMS error HTTP ${resp.status}`,
        };
      }
      return { status: 'sms_sent', provider: 'fast2sms', reason: `Real SMS sent via Fast2SMS to +91${tenDigit}.` };
    } catch (err) {
      return { status: 'sms_failed', provider: 'fast2sms', reason: err.message || 'Fast2SMS unreachable.' };
    }
  }

  return {
    status: 'device_ready',
    provider: 'device',
    reason: 'Direct device mode ready.',
  };
}

function formatAlert(a) {
  return {
    id: a.id,
    profileId: a.profile_id,
    callerName: a.caller_name,
    callerEmail: a.caller_email || '',
    callerPhone: a.caller_phone || '',
    callerAddress: a.caller_address || '',
    caretakerName: a.caretaker_name || '',
    caretakerPhone: a.caretaker_phone || '',
    caretakerEmail: a.caretaker_email || '',
    message: a.message,
    locationLat: a.location_lat ?? null,
    locationLng: a.location_lng ?? null,
    smsStatus: a.sms_status,
    emailStatus: a.email_status || 'not_configured',
    acknowledged: Boolean(a.acknowledged),
    acknowledgedAt: a.acknowledged_at || null,
    createdAt: a.created_at,
  };
}

// GET /api/emergency/status — tells UI which automatic alert channels are configured
router.get('/status', (_req, res) => {
  const smsProvider = getConfiguredSmsProvider();
  const emailProvider = getEmailProvider();
  return res.json({
    provider: smsProvider,
    smsProvider,
    autoSmsConfigured: smsProvider !== 'device',
    emailProvider,
    autoEmailConfigured: emailProvider !== 'not_configured',
  });
});

const configSchema = z.object({
  RESEND_API_KEY: z.string().max(240).optional(),
  ALERT_FROM_EMAIL: z.string().max(180).optional(),
  SMTP_HOST: z.string().max(180).optional(),
  SMTP_PORT: z.string().max(10).optional(),
  SMTP_SECURE: z.string().max(10).optional(),
  SMTP_USER: z.string().max(180).optional(),
  SMTP_PASS: z.string().max(240).optional(),
  FAST2SMS_API_KEY: z.string().max(240).optional(),
});

// GET /api/emergency/config — returns masked status (never returns raw API keys!)
router.get('/config', (_req, res) => {
  return res.json({ config: getMaskedAlertConfig() });
});

// PUT /api/emergency/config — save real API keys locally on server (takes effect immediately)
router.put('/config', (req, res) => {
  const parsed = configSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid configuration values.' });
  }
  const config = saveAlertConfig(parsed.data);
  return res.json({ ok: true, config });
});

// POST /api/emergency/test-email — sends a real test alert email to ALL verified caretakers
router.post('/test-email', async (req, res) => {
  const profileId = String(req.body?.profileId || '');
  const profile = getOwnedProfile(profileId, req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const targets = db
    .prepare(
      "SELECT * FROM emergency_contacts WHERE profile_id = ? AND is_deleted = 0 AND email != '' AND email_verified = 1 ORDER BY is_primary DESC"
    )
    .all(profile.id);

  if (!targets.length) {
    return res.status(400).json({
      error: 'No verified caretaker email found. Add and verify at least one caretaker email first.',
    });
  }

  const results = await Promise.all(
    targets.map(async (target) => {
      const r = await sendEmergencyAlertEmail({
        to: target.email,
        caretakerName: target.name,
        callerName: profile.display_name || 'VocaBridge User',
        callerEmail: req.body?.callerEmail || req.user.email || '',
        callerPhone: req.body?.callerPhone || '',
        callerAddress: req.body?.callerAddress || '',
        bloodGroup: profile.blood_group || '',
        allergies: profile.allergies || '',
        message: 'This is a TEST emergency alert from VocaBridge to confirm all verified caretakers receive notifications.',
        locationLat: typeof req.body?.locationLat === 'number' ? req.body.locationLat : null,
        locationLng: typeof req.body?.locationLng === 'number' ? req.body.locationLng : null,
      });
      return { name: target.name, email: target.email, status: r.status, reason: r.reason };
    })
  );

  const sent = results.filter((r) => r.status === 'email_sent');
  if (!sent.length) {
    return res.status(400).json({
      error: results[0]?.reason || 'Test emails failed.',
      emailStatus: results[0]?.status || 'email_failed',
      results,
    });
  }

  return res.json({
    ok: true,
    sentCount: sent.length,
    totalCount: results.length,
    message: `Test alert sent to ${sent.length} of ${results.length} verified caretaker(s): ${sent.map((s) => s.email).join(', ')}`,
    emailStatus: 'email_sent',
    to: sent.map((s) => s.email).join(', '),
    results,
  });
});

// POST /api/emergency/caretaker/send-verification
router.post('/caretaker/send-verification', async (req, res) => {
  const parsed = sendVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid verification request.' });
  }

  const { profileId, contactId, email, name, relationship, phone, isPrimary } = parsed.data;
  const profile = getOwnedProfile(profileId, req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const normalizedEmail = email.toLowerCase();
  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashToken(code);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const now = nowIso();

  let existing = db
    .prepare('SELECT * FROM emergency_contacts WHERE id = ? AND profile_id = ?')
    .get(contactId, profileId);

  if (!existing) {
    db.prepare(
      `INSERT INTO emergency_contacts (id, profile_id, name, relationship, phone, email, email_verified, is_primary, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(
      contactId,
      profileId,
      name || 'Caretaker',
      relationship || '',
      phone || '',
      normalizedEmail,
      isPrimary ? 1 : 0,
      now
    );
    existing = db
      .prepare('SELECT * FROM emergency_contacts WHERE id = ? AND profile_id = ?')
      .get(contactId, profileId);
  }

  db.prepare(
    `UPDATE emergency_contacts
     SET email = ?, email_verified = 0, email_verify_token_hash = ?, email_verify_expires_at = ?, updated_at = ?
     WHERE id = ? AND profile_id = ?`
  ).run(normalizedEmail, codeHash, expiresAt, now, contactId, profileId);

  const sendResult = await sendVerificationCodeEmail({
    to: normalizedEmail,
    caretakerName: existing.name,
    code,
  });

  const isDevFallback = sendResult.status !== 'email_sent';
  const verifyToken = signShortToken({
    contactId,
    profileId,
    email: normalizedEmail,
    codeHash,
    name: existing.name || name || 'Caretaker',
    relationship: existing.relationship || relationship || '',
    phone: existing.phone || phone || '',
    isPrimary: Boolean(existing.is_primary),
  });

  return res.json({
    ok: true,
    email: normalizedEmail,
    emailStatus: sendResult.status,
    verifyToken,
    message:
      sendResult.status === 'email_sent'
        ? `Verification code sent to ${normalizedEmail}. Check the inbox.`
        : `SMTP/Resend is not configured yet (${sendResult.reason}). Use the local verification code below to verify.`,
    ...(isDevFallback ? { devVerifyCode: code } : {}),
  });
});

// POST /api/emergency/caretaker/verify-email
router.post('/caretaker/verify-email', async (req, res) => {
  const parsed = verifyCodeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid code.' });
  }

  const { profileId, contactId, code, verifyToken } = parsed.data;
  const profile = getOwnedProfile(profileId, req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  let contact = db
    .prepare('SELECT * FROM emergency_contacts WHERE id = ? AND profile_id = ?')
    .get(contactId, profileId);

  let verifiedViaToken = false;
  if (!contact || !contact.email_verify_token_hash) {
    if (verifyToken) {
      try {
        const tp = verifyShortToken(verifyToken);
        if (tp.contactId === contactId && tp.profileId === profileId) {
          if (hashToken(code) !== tp.codeHash) {
            return res.status(400).json({ error: 'Incorrect 6-digit verification code.' });
          }
          const now = nowIso();
          if (!contact) {
            db.prepare(
              `INSERT INTO emergency_contacts (id, profile_id, name, relationship, phone, email, email_verified, is_primary, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
            ).run(
              contactId,
              profileId,
              tp.name || 'Caretaker',
              tp.relationship || '',
              tp.phone || '',
              tp.email,
              tp.isPrimary ? 1 : 0,
              now
            );
            contact = db
              .prepare('SELECT * FROM emergency_contacts WHERE id = ? AND profile_id = ?')
              .get(contactId, profileId);
          } else {
            db.prepare(
              `UPDATE emergency_contacts
               SET email = ?, email_verified = 1, email_verify_token_hash = NULL, email_verify_expires_at = NULL, updated_at = ?
               WHERE id = ? AND profile_id = ?`
            ).run(tp.email, now, contactId, profileId);
            contact = db
              .prepare('SELECT * FROM emergency_contacts WHERE id = ? AND profile_id = ?')
              .get(contactId, profileId);
          }
          verifiedViaToken = true;
        }
      } catch {
        return res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
      }
    }
  }

  if (!verifiedViaToken) {
    if (!contact) return res.status(404).json({ error: 'Caretaker contact not found.' });

    if (
      !contact.email_verify_token_hash ||
      !contact.email_verify_expires_at ||
      new Date(contact.email_verify_expires_at).getTime() < Date.now()
    ) {
      return res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
    }

    if (hashToken(code) !== contact.email_verify_token_hash) {
      return res.status(400).json({ error: 'Incorrect 6-digit verification code.' });
    }
  }

  const now = nowIso();
  db.prepare(
    `UPDATE emergency_contacts
     SET email_verified = 1, email_verify_token_hash = NULL, email_verify_expires_at = NULL, updated_at = ?
     WHERE id = ? AND profile_id = ?`
  ).run(now, contactId, profileId);

  const qrRow = db.prepare('SELECT token FROM qr_profiles WHERE profile_id = ?').get(profileId);
  const baseAppUrl =
    process.env.PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
    (req.headers.origin || '').replace(/\/$/, '') ||
    'https://vocabridge-aac.vercel.app';
  const qrShareUrl = qrRow?.token ? `${baseAppUrl.replace(/\/$/, '')}/qr/${qrRow.token}` : '';

  const infoResult = await sendCaretakerUserInfoEmail({
    to: contact.email,
    caretakerName: contact.name,
    userName: profile.display_name || req.user.full_name || 'VocaBridge User',
    userEmail: req.user.email || '',
    preferredLanguage: profile.preferred_language || 'en',
    bloodGroup: profile.blood_group || '',
    allergies: profile.allergies || '',
    medicalNotes: profile.medical_notes || '',
    qrShareUrl,
  });

  return res.json({
    ok: true,
    infoEmailStatus: infoResult.status,
    infoEmailMessage:
      infoResult.status === 'sent'
        ? `Caretaker email verified and user info sent to ${contact.email}.`
        : `Caretaker email verified. (${infoResult.reason})`,
    contact: {
      id: contact.id,
      name: contact.name,
      relationship: contact.relationship,
      phone: contact.phone,
      email: contact.email,
      emailVerified: true,
      isPrimary: Boolean(contact.is_primary),
      updatedAt: now,
    },
  });
});

// POST /api/emergency/alert — logs alert, dispatches real SMS (if configured) & REAL EMAIL to VERIFIED caretaker email(s)
router.post('/alert', async (req, res) => {
  const parsed = alertSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid alert payload.' });
  }

  const d = parsed.data;
  const profile = getOwnedProfile(d.profileId, req.user.id);
  if (!profile) {
    return res.status(404).json({ error: 'Profile not found.' });
  }

  const callerNorm = normalizePhone(d.callerPhone);
  const caretakerNorm = normalizePhone(d.caretakerPhone);
  const effectiveCallerEmail = d.callerEmail || req.user.email || '';
  const mapsLink =
    typeof d.locationLat === 'number' && typeof d.locationLng === 'number'
      ? ` Map: https://maps.google.com/?q=${d.locationLat},${d.locationLng}`
      : '';
  const smsText = `EMERGENCY ALERT (VocaBridge)\nCaller: ${d.callerName}${effectiveCallerEmail ? ` (${effectiveCallerEmail})` : ''}${callerNorm.e164 ? ` ${callerNorm.e164}` : ''}${d.callerAddress ? `\nAddress: ${d.callerAddress}` : ''}\nMessage: ${d.message}${mapsLink}`;

  const smsResult = await sendRealSms(d.caretakerPhone, smsText);

  // Determine verified caretaker email recipient(s)
  const allContacts = db
    .prepare('SELECT * FROM emergency_contacts WHERE profile_id = ? AND is_deleted = 0 ORDER BY is_primary DESC')
    .all(profile.id);

  let verifiedTargets = allContacts.filter((c) => c.email && Boolean(c.email_verified));
  if (!d.sendToAll && d.caretakerEmail) {
    const requested = d.caretakerEmail.toLowerCase();
    const match = verifiedTargets.filter((c) => c.email.toLowerCase() === requested);
    if (match.length) verifiedTargets = match;
  }

  // Deduplicate emails so no caretaker receives duplicates
  const seenEmails = new Set();
  verifiedTargets = verifiedTargets.filter((c) => {
    const low = c.email.toLowerCase();
    if (seenEmails.has(low)) return false;
    seenEmails.add(low);
    return true;
  });

  const unverifiedCount = allContacts.filter((c) => c.email && !c.email_verified).length;
  let emailResults = [];
  let emailStatus = 'no_email';
  let emailNote = 'No verified caretaker email added yet.';

  if (verifiedTargets.length > 0) {
    emailResults = await Promise.all(
      verifiedTargets.map(async (target) => {
        const res = await sendEmergencyAlertEmail({
          to: target.email,
          caretakerName: target.name || 'Caretaker',
          callerName: d.callerName,
          callerEmail: effectiveCallerEmail,
          callerPhone: callerNorm.e164 || d.callerPhone,
          callerAddress: d.callerAddress,
          bloodGroup: profile.blood_group || '',
          allergies: profile.allergies || '',
          message: d.message,
          locationLat: d.locationLat ?? null,
          locationLng: d.locationLng ?? null,
        });
        return { name: target.name, email: target.email, status: res.status, reason: res.reason };
      })
    );

    const sent = emailResults.filter((r) => r.status === 'email_sent');
    const notCfg = emailResults.filter((r) => r.status === 'not_configured');
    const failed = emailResults.filter((r) => r.status === 'email_failed');

    if (sent.length === emailResults.length) {
      emailStatus = 'email_sent';
      emailNote = `Alert email sent to all ${sent.length} verified caretaker(s): ${sent.map((s) => s.email).join(', ')}`;
    } else if (sent.length > 0) {
      emailStatus = 'partial_sent';
      emailNote = `Sent to ${sent.length}/${emailResults.length} verified caretaker(s).`;
    } else if (notCfg.length > 0) {
      emailStatus = 'not_configured';
      emailNote = `Email API keys not set yet. Open Caregiver → SOS Contacts → Email & Alert API Keys.`;
    } else if (failed.length > 0) {
      emailStatus = 'email_failed';
      emailNote = failed[0].reason || 'Email delivery failed.';
    }
  } else if (unverifiedCount > 0) {
    emailStatus = 'unverified';
    emailNote = `${unverifiedCount} caretaker email(s) are not verified yet. Verify them to enable alerts.`;
  }

  const targetEmailsJoined = verifiedTargets.map((t) => t.email).join(', ');
  const targetNamesJoined = verifiedTargets.length
    ? verifiedTargets.map((t) => t.name).join(', ')
    : d.caretakerName;
  const id = newId('alert');
  const now = nowIso();

  db.prepare(
    `INSERT INTO emergency_alerts
      (id, profile_id, caller_name, caller_email, caller_phone, caller_address, caretaker_name, caretaker_phone, caretaker_email, message, location_lat, location_lng, sms_status, email_status, acknowledged, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    id,
    profile.id,
    d.callerName,
    effectiveCallerEmail,
    callerNorm.e164 || d.callerPhone,
    d.callerAddress,
    targetNamesJoined,
    caretakerNorm.e164 || d.caretakerPhone,
    targetEmailsJoined,
    d.message,
    d.locationLat ?? null,
    d.locationLng ?? null,
    smsResult.status,
    emailStatus,
    now
  );

  const saved = db.prepare('SELECT * FROM emergency_alerts WHERE id = ?').get(id);
  return res.status(201).json({
    alert: formatAlert(saved),
    smsStatus: smsResult.status,
    smsNote: smsResult.reason,
    emailStatus,
    emailNote,
    verifiedEmail: targetEmailsJoined,
    sentCount: emailResults.filter((r) => r.status === 'email_sent').length,
    totalVerified: verifiedTargets.length,
    unverifiedCount,
    emailResults,
  });
});

// GET /api/emergency/alerts?profileId=...
router.get('/alerts', (req, res) => {
  const profileId = String(req.query.profileId || '');
  const profile = getOwnedProfile(profileId, req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const rows = db
    .prepare('SELECT * FROM emergency_alerts WHERE profile_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(profile.id);
  return res.json({ alerts: rows.map(formatAlert) });
});

// PATCH /api/emergency/alerts/:alertId/ack
router.patch('/alerts/:alertId/ack', (req, res) => {
  const alert = db
    .prepare(
      `SELECT a.* FROM emergency_alerts a
       JOIN profiles p ON p.id = a.profile_id
       WHERE a.id = ? AND p.owner_user_id = ?`
    )
    .get(req.params.alertId, req.user.id);
  if (!alert) return res.status(404).json({ error: 'Alert not found.' });

  const now = nowIso();
  db.prepare('UPDATE emergency_alerts SET acknowledged = 1, acknowledged_at = ? WHERE id = ?').run(
    now,
    alert.id
  );
  const updated = db.prepare('SELECT * FROM emergency_alerts WHERE id = ?').get(alert.id);
  return res.json({ alert: formatAlert(updated) });
});

export default router;
