import express from 'express';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { z } from 'zod';
import { db, nowIso } from '../db.js';
import { newId } from '../security.js';
import { requireAuth, getOwnedProfile } from '../middleware/auth.js';
import { verifyAccessToken } from '../security.js';
import { sendEmergencyAlertEmail } from '../mailer.js';

const router = express.Router();

// ==================== In-Memory Real-Time SSE Hub ====================
const ownerStreams = new Map(); // qrProfileId -> Set(res)
const visitorStreams = new Map(); // requestId -> Set(res)

function addStream(map, key, res) {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(res);
}

function removeStream(map, key, res) {
  const set = map.get(key);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) map.delete(key);
}

function emitEvent(map, key, eventName, payload) {
  const set = map.get(key);
  if (!set) return;
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) {
    try {
      res.write(frame);
    } catch {
      set.delete(res);
    }
  }
}

function setupSse(res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(': connected\n\n');
}

// ==================== Defaults ====================
export const DEFAULT_QUICK_BUTTONS = [
  { id: 'qb_hello', text: 'Hello!', icon: 'hand' },
  { id: 'qb_help', text: 'I need help.', icon: 'help' },
  { id: 'qb_water', text: 'I want water.', icon: 'water' },
  { id: 'qb_hungry', text: 'I am hungry.', icon: 'food' },
  { id: 'qb_unwell', text: 'I am not feeling well.', icon: 'fever' },
  { id: 'qb_wait', text: 'Please wait.', icon: 'wait' },
  { id: 'qb_washroom', text: 'I need to go to the washroom.', icon: 'toilet' },
  { id: 'qb_thanks', text: 'Thank you.', icon: 'happy' },
  { id: 'qb_yes', text: 'Yes.', icon: 'yes' },
  { id: 'qb_no', text: 'No.', icon: 'no' },
];

const DEFAULT_COMM_GUIDE = {
  attention: 'Gently tap my shoulder or wave in front of me before speaking.',
  responseTime: 'Please wait 5–10 seconds for me to respond.',
  simpleQuestions: 'Ask one short yes/no or simple question at a time.',
  preferredMethods: 'I use picture buttons, short typed messages, and text-to-speech.',
  avoid: 'Avoid speaking loudly, rushing me, or finishing my sentences.',
  support: 'Stay calm, show this screen, and notify my caretaker if I seem distressed.',
};

const DEFAULT_PRIVACY = {
  showName: true,
  showPhoto: true,
  showMethod: true,
  showNeeds: true,
  showLanguage: true,
  showGuide: true,
  showQuickButtons: true,
  showEmergency: true,
  requireApproval: false,
};

function safeJsonParse(str, fallback) {
  try {
    return str ? { ...fallback, ...JSON.parse(str) } : fallback;
  } catch {
    return fallback;
  }
}

function safeJsonArray(str, fallback) {
  try {
    const parsed = str ? JSON.parse(str) : null;
    return Array.isArray(parsed) && parsed.length ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function makeSecureToken() {
  return crypto.randomBytes(24).toString('base64url');
}

function logActivity(qrProfileId, eventType, summary) {
  const id = newId('qract');
  const createdAt = nowIso();
  db.prepare(
    'INSERT INTO qr_activity (id, qr_profile_id, event_type, summary, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, qrProfileId, eventType, summary, createdAt);
  const item = { id, eventType, summary, createdAt };
  emitEvent(ownerStreams, qrProfileId, 'activity', item);
  return item;
}

function ensureQrProfile(profile) {
  let row = db.prepare('SELECT * FROM qr_profiles WHERE profile_id = ?').get(profile.id);
  if (!row) {
    const now = nowIso();
    const id = newId('qrp');
    const token = makeSecureToken();
    db.prepare(
      `INSERT INTO qr_profiles
        (id, profile_id, owner_user_id, token, is_active, expires_at, display_name, preferred_language, comm_guide_json, privacy_json, quick_buttons_json, scan_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, NULL, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(
      id,
      profile.id,
      profile.owner_user_id,
      token,
      profile.display_name || 'VocaBridge User',
      profile.preferred_language || 'en',
      JSON.stringify(DEFAULT_COMM_GUIDE),
      JSON.stringify(DEFAULT_PRIVACY),
      JSON.stringify(DEFAULT_QUICK_BUTTONS),
      now,
      now
    );
    row = db.prepare('SELECT * FROM qr_profiles WHERE id = ?').get(id);
  }
  return row;
}

function formatOwnerQrProfile(row) {
  return {
    id: row.id,
    profileId: row.profile_id,
    token: row.token,
    isActive: Boolean(row.is_active),
    expiresAt: row.expires_at || null,
    displayName: row.display_name || '',
    avatarUrl: row.avatar_url || '',
    preferredMethod: row.preferred_method || '',
    difficulties: row.difficulties || '',
    specificNeeds: row.specific_needs || '',
    preferredLanguage: row.preferred_language || 'en',
    emergencyInstructions: row.emergency_instructions || '',
    commGuide: safeJsonParse(row.comm_guide_json, DEFAULT_COMM_GUIDE),
    privacy: safeJsonParse(row.privacy_json, DEFAULT_PRIVACY),
    quickButtons: safeJsonArray(row.quick_buttons_json, DEFAULT_QUICK_BUTTONS),
    scanCount: row.scan_count || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatPublicQrProfile(row) {
  const privacy = safeJsonParse(row.privacy_json, DEFAULT_PRIVACY);
  const guide = safeJsonParse(row.comm_guide_json, DEFAULT_COMM_GUIDE);
  const buttons = safeJsonArray(row.quick_buttons_json, DEFAULT_QUICK_BUTTONS);
  const med = privacy.showEmergency
    ? db.prepare('SELECT blood_group, allergies, medical_notes FROM profiles WHERE id = ?').get(row.profile_id)
    : null;

  // Strictly privacy-filtered: NEVER returns email, phone, password, or DB IDs!
  return {
    displayName: privacy.showName ? row.display_name || 'VocaBridge User' : 'VocaBridge User',
    avatarUrl: privacy.showPhoto ? row.avatar_url || '' : '',
    preferredMethod: privacy.showMethod ? row.preferred_method || '' : '',
    difficulties: privacy.showNeeds ? row.difficulties || '' : '',
    specificNeeds: privacy.showNeeds ? row.specific_needs || '' : '',
    preferredLanguage: privacy.showLanguage ? row.preferred_language || 'en' : 'en',
    commGuide: privacy.showGuide ? guide : null,
    quickButtons: privacy.showQuickButtons ? buttons : [],
    emergencyInstructions: privacy.showEmergency ? row.emergency_instructions || '' : '',
    bloodGroup: privacy.showEmergency ? med?.blood_group || '' : '',
    allergies: privacy.showEmergency ? med?.allergies || '' : '',
    medicalNotes: privacy.showEmergency ? med?.medical_notes || '' : '',
    requireApproval: Boolean(privacy.requireApproval),
    showEmergency: Boolean(privacy.showEmergency),
    expiresAt: row.expires_at || null,
  };
}

function checkQrAccessible(token) {
  const row = db.prepare('SELECT * FROM qr_profiles WHERE token = ?').get(token);
  if (!row) return { ok: false, status: 404, error: 'QR profile not found or link has been regenerated.' };
  if (!row.is_active) return { ok: false, status: 403, error: 'This QR communication profile has been deactivated by the owner.' };
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false, status: 410, error: 'This QR link has expired. Please ask the user or caretaker for a fresh QR code.' };
  }
  return { ok: true, row };
}

function getBaseClientUrl(req) {
  if (process.env.PUBLIC_APP_URL) return process.env.PUBLIC_APP_URL.replace(/\/$/, '');
  const origin = req.headers.origin;
  if (origin) return origin.replace(/\/$/, '');

  const forwardedHost = (req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (forwardedHost && !forwardedHost.startsWith('localhost') && !forwardedHost.startsWith('127.0.0.1')) {
    const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    return `${proto}://${forwardedHost}`.replace(/\/$/, '');
  }

  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`.replace(/\/$/, '');
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`.replace(/\/$/, '');
  }

  return (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, '');
}

function buildShareUrl(req, row) {
  const pub = formatPublicQrProfile(row);
  // Keep QR URL ultra-compact so phone cameras scan it effortlessly
  const compact = {
    n: pub.displayName || '',
    m: pub.preferredMethod || '',
    d: pub.difficulties || '',
    s: pub.specificNeeds || '',
    l: pub.preferredLanguage || 'en',
    e: pub.emergencyInstructions || '',
    bg: pub.bloodGroup || '',
    al: pub.allergies || '',
    mn: pub.medicalNotes || '',
    sg: pub.commGuide !== null ? 1 : 0,
    sq: pub.quickButtons && pub.quickButtons.length > 0 ? 1 : 0,
    se: pub.showEmergency ? 1 : 0,
  };
  const encoded = Buffer.from(JSON.stringify(compact), 'utf8').toString('base64url');
  return `${getBaseClientUrl(req)}/qr/${row.token}#d=${encoded}`;
}

// =====================================================================
// AUTHENTICATED ENDPOINTS (User Dashboard & Caretaker Dashboard)
// =====================================================================

// GET /api/qr/profile?profileId=...
router.get('/profile', requireAuth, async (req, res) => {
  const profileId = String(req.query.profileId || '');
  const profile = getOwnedProfile(profileId, req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const row = ensureQrProfile(profile);
  const shareUrl = buildShareUrl(req, row);
  const qrDataUrl = await QRCode.toDataURL(shareUrl, {
    width: 400,
    margin: 2,
    errorCorrectionLevel: 'L',
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });

  return res.json({
    qrProfile: formatOwnerQrProfile(row),
    shareUrl,
    qrDataUrl,
  });
});

// PUT /api/qr/profile
const updateSchema = z.object({
  profileId: z.string().min(1),
  displayName: z.string().trim().max(100).optional(),
  avatarUrl: z.string().max(400_000).optional(),
  preferredMethod: z.string().trim().max(200).optional(),
  difficulties: z.string().trim().max(500).optional(),
  specificNeeds: z.string().trim().max(500).optional(),
  preferredLanguage: z.enum(['en', 'te', 'hi']).optional(),
  emergencyInstructions: z.string().trim().max(500).optional(),
  expiresAt: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  commGuide: z.record(z.string(), z.string().max(400)).optional(),
  privacy: z.record(z.string(), z.boolean()).optional(),
  quickButtons: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        text: z.string().trim().min(1).max(160),
        icon: z.string().max(40).optional().default('message'),
      })
    )
    .max(24)
    .optional(),
});

router.put('/profile', requireAuth, async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid QR profile update.' });
  }

  const d = parsed.data;
  const profile = getOwnedProfile(d.profileId, req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const row = ensureQrProfile(profile);
  const nextGuide = { ...safeJsonParse(row.comm_guide_json, DEFAULT_COMM_GUIDE), ...(d.commGuide || {}) };
  const nextPrivacy = { ...safeJsonParse(row.privacy_json, DEFAULT_PRIVACY), ...(d.privacy || {}) };
  const nextButtons = d.quickButtons || safeJsonArray(row.quick_buttons_json, DEFAULT_QUICK_BUTTONS);

  db.prepare(
    `UPDATE qr_profiles
     SET display_name=?, avatar_url=?, preferred_method=?, difficulties=?, specific_needs=?,
         preferred_language=?, emergency_instructions=?, expires_at=?, is_active=?,
         comm_guide_json=?, privacy_json=?, quick_buttons_json=?, updated_at=?
     WHERE id=?`
  ).run(
    d.displayName ?? row.display_name,
    d.avatarUrl ?? row.avatar_url,
    d.preferredMethod ?? row.preferred_method,
    d.difficulties ?? row.difficulties,
    d.specificNeeds ?? row.specific_needs,
    d.preferredLanguage ?? row.preferred_language,
    d.emergencyInstructions ?? row.emergency_instructions,
    d.expiresAt !== undefined ? d.expiresAt : row.expires_at,
    d.isActive !== undefined ? (d.isActive ? 1 : 0) : row.is_active,
    JSON.stringify(nextGuide),
    JSON.stringify(nextPrivacy),
    JSON.stringify(nextButtons),
    nowIso(),
    row.id
  );

  const updated = db.prepare('SELECT * FROM qr_profiles WHERE id = ?').get(row.id);
  const shareUrl = buildShareUrl(req, updated);
  const qrDataUrl = await QRCode.toDataURL(shareUrl, {
    width: 400,
    margin: 2,
    errorCorrectionLevel: 'L',
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });

  return res.json({ qrProfile: formatOwnerQrProfile(updated), shareUrl, qrDataUrl });
});

// POST /api/qr/profile/regenerate
router.post('/profile/regenerate', requireAuth, async (req, res) => {
  const profile = getOwnedProfile(String(req.body?.profileId || ''), req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const row = ensureQrProfile(profile);
  const newToken = makeSecureToken();
  db.prepare('UPDATE qr_profiles SET token=?, is_active=1, updated_at=? WHERE id=?').run(
    newToken,
    nowIso(),
    row.id
  );
  logActivity(row.id, 'regenerated', 'QR code link regenerated — previous link invalidated.');

  const updated = db.prepare('SELECT * FROM qr_profiles WHERE id = ?').get(row.id);
  const shareUrl = buildShareUrl(req, updated);
  const qrDataUrl = await QRCode.toDataURL(shareUrl, {
    width: 400,
    margin: 2,
    errorCorrectionLevel: 'L',
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });

  return res.json({ qrProfile: formatOwnerQrProfile(updated), shareUrl, qrDataUrl });
});

// PATCH /api/qr/profile/status
router.patch('/profile/status', requireAuth, (req, res) => {
  const profile = getOwnedProfile(String(req.body?.profileId || ''), req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const row = ensureQrProfile(profile);
  const active = Boolean(req.body?.isActive);
  db.prepare('UPDATE qr_profiles SET is_active=?, updated_at=? WHERE id=?').run(
    active ? 1 : 0,
    nowIso(),
    row.id
  );
  logActivity(
    row.id,
    active ? 'activated' : 'deactivated',
    active ? 'Public QR profile access enabled.' : 'Public QR profile access disabled immediately.'
  );

  const updated = db.prepare('SELECT * FROM qr_profiles WHERE id = ?').get(row.id);
  return res.json({ qrProfile: formatOwnerQrProfile(updated) });
});

// GET /api/qr/requests?profileId=...
router.get('/requests', requireAuth, (req, res) => {
  const profile = getOwnedProfile(String(req.query.profileId || ''), req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const row = ensureQrProfile(profile);
  const requests = db
    .prepare('SELECT id, visitor_name, visitor_note, status, created_at, updated_at FROM qr_requests WHERE qr_profile_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(row.id)
    .map((r) => ({
      id: r.id,
      visitorName: r.visitor_name,
      visitorNote: r.visitor_note || '',
      status: r.status,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

  const activity = db
    .prepare('SELECT id, event_type, summary, created_at FROM qr_activity WHERE qr_profile_id = ? ORDER BY created_at DESC LIMIT 60')
    .all(row.id)
    .map((a) => ({
      id: a.id,
      eventType: a.event_type,
      summary: a.summary,
      createdAt: a.created_at,
    }));

  return res.json({ requests, activity });
});

// PATCH /api/qr/requests/:requestId
router.patch('/requests/:requestId', requireAuth, (req, res) => {
  const status = req.body?.status;
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status must be approved or rejected.' });
  }

  const reqRow = db
    .prepare(
      `SELECT r.*, q.owner_user_id FROM qr_requests r
       JOIN qr_profiles q ON q.id = r.qr_profile_id
       WHERE r.id = ? AND q.owner_user_id = ?`
    )
    .get(req.params.requestId, req.user.id);
  if (!reqRow) return res.status(404).json({ error: 'Request not found.' });

  const now = nowIso();
  db.prepare('UPDATE qr_requests SET status=?, updated_at=? WHERE id=?').run(status, now, reqRow.id);
  logActivity(reqRow.qr_profile_id, status, `Communication request from ${reqRow.visitor_name} ${status}.`);

  const payload = {
    id: reqRow.id,
    visitorName: reqRow.visitor_name,
    visitorNote: reqRow.visitor_note || '',
    status,
    updatedAt: now,
  };
  emitEvent(visitorStreams, reqRow.id, 'status', payload);
  emitEvent(ownerStreams, reqRow.qr_profile_id, 'request', payload);

  return res.json({ request: payload });
});

// GET /api/qr/messages?profileId=...&requestId=...
router.get('/messages', requireAuth, (req, res) => {
  const profile = getOwnedProfile(String(req.query.profileId || ''), req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });
  const row = ensureQrProfile(profile);
  const requestId = String(req.query.requestId || '');

  const rows = requestId
    ? db
        .prepare('SELECT * FROM qr_messages WHERE qr_profile_id = ? AND request_id = ? ORDER BY created_at ASC LIMIT 200')
        .all(row.id, requestId)
    : db
        .prepare('SELECT * FROM qr_messages WHERE qr_profile_id = ? ORDER BY created_at DESC LIMIT 100')
        .all(row.id)
        .reverse();

  return res.json({
    messages: rows.map((m) => ({
      id: m.id,
      requestId: m.request_id,
      senderRole: m.sender_role,
      senderName: m.sender_name,
      text: m.text,
      language: m.language,
      createdAt: m.created_at,
    })),
  });
});

// POST /api/qr/messages (User or Caretaker reply)
router.post('/messages', requireAuth, (req, res) => {
  const schema = z.object({
    profileId: z.string().min(1),
    requestId: z.string().min(1),
    text: z.string().trim().min(1).max(600),
    senderRole: z.enum(['user', 'caretaker']).optional().default('user'),
    language: z.enum(['en', 'te', 'hi']).optional().default('en'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid message.' });

  const profile = getOwnedProfile(parsed.data.profileId, req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const row = ensureQrProfile(profile);
  const reqRow = db
    .prepare('SELECT * FROM qr_requests WHERE id = ? AND qr_profile_id = ?')
    .get(parsed.data.requestId, row.id);
  if (!reqRow) return res.status(404).json({ error: 'Conversation not found.' });

  const msg = {
    id: newId('qrm'),
    requestId: reqRow.id,
    senderRole: parsed.data.senderRole,
    senderName: parsed.data.senderRole === 'caretaker' ? 'Caretaker' : (row.display_name || profile.display_name || 'User'),
    text: parsed.data.text,
    language: parsed.data.language,
    createdAt: nowIso(),
  };

  db.prepare(
    'INSERT INTO qr_messages (id, qr_profile_id, request_id, sender_role, sender_name, text, language, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(msg.id, row.id, msg.requestId, msg.senderRole, msg.senderName, msg.text, msg.language, msg.createdAt);

  emitEvent(ownerStreams, row.id, 'message', msg);
  emitEvent(visitorStreams, reqRow.id, 'message', msg);
  return res.status(201).json({ message: msg });
});

// GET /api/qr/events?profileId=...&token=... (SSE live stream for User/Caretaker)
router.get('/events', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const rawToken = bearer || String(req.query.token || '').trim();
  if (!rawToken) return res.status(401).json({ error: 'Authentication required.' });

  let userId;
  try {
    userId = verifyAccessToken(rawToken).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid session token.' });
  }

  const profile = getOwnedProfile(String(req.query.profileId || ''), userId);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });
  const row = ensureQrProfile(profile);

  setupSse(res);
  addStream(ownerStreams, row.id, res);
  const ping = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { clearInterval(ping); }
  }, 25000);

  req.on('close', () => {
    clearInterval(ping);
    removeStream(ownerStreams, row.id, res);
  });
});

// =====================================================================
// PUBLIC QR PORTAL ENDPOINTS (New Person Scans the QR Code)
// =====================================================================

// GET /api/qr/public/:token
router.get('/public/:token', (req, res) => {
  const check = checkQrAccessible(req.params.token);
  if (!check.ok) return res.status(check.status).json({ error: check.error });

  const row = check.row;
  db.prepare('UPDATE qr_profiles SET scan_count = scan_count + 1, updated_at = ? WHERE id = ?').run(
    nowIso(),
    row.id
  );
  logActivity(row.id, 'scan', 'A new person scanned your QR code.');
  emitEvent(ownerStreams, row.id, 'scan', { scanCount: (row.scan_count || 0) + 1 });

  return res.json({ profile: formatPublicQrProfile(row) });
});

// POST /api/qr/public/:token/request
router.post('/public/:token/request', (req, res) => {
  const check = checkQrAccessible(req.params.token);
  if (!check.ok) return res.status(check.status).json({ error: check.error });

  const schema = z.object({
    visitorName: z.string().trim().min(1).max(80).default('Visitor'),
    visitorNote: z.string().trim().max(300).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Please enter your name.' });

  const row = check.row;
  const privacy = safeJsonParse(row.privacy_json, DEFAULT_PRIVACY);
  const status = privacy.requireApproval ? 'pending' : 'approved';
  const sessionToken = makeSecureToken();
  const id = newId('qrr');
  const now = nowIso();

  db.prepare(
    'INSERT INTO qr_requests (id, qr_profile_id, visitor_name, visitor_note, status, session_token, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, row.id, parsed.data.visitorName, parsed.data.visitorNote, status, sessionToken, now, now);

  logActivity(
    row.id,
    'request',
    `${parsed.data.visitorName} requested to communicate (${status}).`
  );

  const reqPayload = {
    id,
    visitorName: parsed.data.visitorName,
    visitorNote: parsed.data.visitorNote,
    status,
    createdAt: now,
    updatedAt: now,
  };
  emitEvent(ownerStreams, row.id, 'request', reqPayload);

  return res.status(201).json({ request: reqPayload, sessionToken });
});

// POST /api/qr/public/:token/quick-tap — sends Quick Conversation Button tap directly to user Notification Portal
router.post('/public/:token/quick-tap', (req, res) => {
  const check = checkQrAccessible(req.params.token);
  if (!check.ok) return res.status(check.status).json({ error: check.error });

  const schema = z.object({
    text: z.string().trim().min(1).max(300),
    language: z.enum(['en', 'te', 'hi']).optional().default('en'),
    sessionToken: z.string().optional().default(''),
    visitorName: z.string().trim().max(80).optional().default('QR Visitor'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid quick message.' });

  const row = check.row;
  const now = nowIso();
  let reqRow = parsed.data.sessionToken
    ? db
        .prepare('SELECT * FROM qr_requests WHERE qr_profile_id = ? AND session_token = ?')
        .get(row.id, parsed.data.sessionToken)
    : null;

  let activeSessionToken = reqRow?.session_token || '';
  if (!reqRow) {
    activeSessionToken = makeSecureToken();
    const reqId = newId('qrr');
    const vName = parsed.data.visitorName || 'QR Visitor';
    db.prepare(
      'INSERT INTO qr_requests (id, qr_profile_id, visitor_name, visitor_note, status, session_token, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(reqId, row.id, vName, 'Quick Conversation Button', 'approved', activeSessionToken, now, now);
    reqRow = db.prepare('SELECT * FROM qr_requests WHERE id = ?').get(reqId);
    emitEvent(ownerStreams, row.id, 'request', {
      id: reqId,
      visitorName: vName,
      visitorNote: 'Quick Conversation Button',
      status: 'approved',
      createdAt: now,
      updatedAt: now,
    });
  } else if (reqRow.status !== 'approved') {
    db.prepare("UPDATE qr_requests SET status = 'approved', updated_at = ? WHERE id = ?").run(now, reqRow.id);
  }

  const msgId = newId('qrm');
  db.prepare(
    'INSERT INTO qr_messages (id, qr_profile_id, request_id, sender_role, text, language, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(msgId, row.id, reqRow.id, 'visitor', parsed.data.text, parsed.data.language, now);

  logActivity(row.id, 'quick_tap', `${reqRow.visitor_name} tapped: "${parsed.data.text}"`);

  const msgPayload = {
    id: msgId,
    requestId: reqRow.id,
    senderRole: 'visitor',
    text: parsed.data.text,
    language: parsed.data.language,
    createdAt: now,
  };
  emitEvent(ownerStreams, row.id, 'message', msgPayload);
  emitEvent(visitorStreams, reqRow.id, 'message', msgPayload);

  return res.status(201).json({
    ok: true,
    requestId: reqRow.id,
    sessionToken: activeSessionToken,
    status: 'approved',
    message: msgPayload,
  });
});

// POST /api/qr/public/:token/assist — notifies caretaker immediately (SSE + SQLite + verified email!)
router.post('/public/:token/assist', async (req, res) => {
  const check = checkQrAccessible(req.params.token);
  if (!check.ok) return res.status(check.status).json({ error: check.error });

  const row = check.row;
  const visitorName = String(req.body?.visitorName || 'QR Portal Visitor').trim().slice(0, 80);
  const note = String(req.body?.note || 'A visitor requested caretaker assistance via the QR portal.').trim().slice(0, 400);
  const lat = typeof req.body?.locationLat === 'number' ? req.body.locationLat : null;
  const lng = typeof req.body?.locationLng === 'number' ? req.body.locationLng : null;

  logActivity(row.id, 'assistance', `${visitorName} requested caretaker assistance: ${note}`);

  // Save to emergency_alerts so it appears in Caregiver -> Recent Emergency Alerts
  const alertId = newId('alert');
  const now = nowIso();
  const profile = db.prepare('SELECT * FROM profiles WHERE id = ?').get(row.profile_id);
  const verifiedContacts = db
    .prepare("SELECT * FROM emergency_contacts WHERE profile_id = ? AND is_deleted = 0 AND email != '' AND email_verified = 1")
    .all(row.profile_id);

  let emailStatus = 'no_email';
  let notifiedEmails = [];

  if (verifiedContacts.length > 0) {
    const results = await Promise.all(
      verifiedContacts.map(async (c) => {
        const r = await sendEmergencyAlertEmail({
          to: c.email,
          caretakerName: c.name,
          callerName: row.display_name || profile?.display_name || 'VocaBridge User',
          message: `QR Portal Assistance Request from ${visitorName}: ${note}`,
          locationLat: lat,
          locationLng: lng,
        });
        return { email: c.email, status: r.status };
      })
    );
    notifiedEmails = results.filter((r) => r.status === 'email_sent').map((r) => r.email);
    emailStatus = notifiedEmails.length
      ? 'email_sent'
      : results.some((r) => r.status === 'not_configured')
      ? 'not_configured'
      : 'email_failed';
  }

  db.prepare(
    `INSERT INTO emergency_alerts
      (id, profile_id, caller_name, caller_email, caretaker_name, caretaker_email, message, location_lat, location_lng, sms_status, email_status, acknowledged, created_at)
     VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, 'qr_portal', ?, 0, ?)`
  ).run(
    alertId,
    row.profile_id,
    row.display_name || profile?.display_name || 'VocaBridge User',
    verifiedContacts.map((c) => c.name).join(', '),
    verifiedContacts.map((c) => c.email).join(', '),
    `QR Assistance (${visitorName}): ${note}`,
    lat,
    lng,
    emailStatus,
    now
  );

  emitEvent(ownerStreams, row.id, 'assistance', { alertId, visitorName, note, emailStatus, createdAt: now });

  return res.status(201).json({
    ok: true,
    emailStatus,
    message:
      emailStatus === 'email_sent'
        ? `Caretaker notified immediately (${notifiedEmails.length} email sent).`
        : 'Assistance request sent to caretaker dashboard.',
  });
});

function resolveVisitorRequest(token, sessionToken) {
  const check = checkQrAccessible(token);
  if (!check.ok) return check;
  const reqRow = db
    .prepare('SELECT * FROM qr_requests WHERE qr_profile_id = ? AND session_token = ?')
    .get(check.row.id, String(sessionToken || ''));
  if (!reqRow) return { ok: false, status: 401, error: 'Chat session not found. Please start a request first.' };
  return { ok: true, row: check.row, reqRow };
}

// GET /api/qr/public/:token/messages?sessionToken=...
router.get('/public/:token/messages', (req, res) => {
  const resolved = resolveVisitorRequest(req.params.token, req.query.sessionToken);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });

  const messages = db
    .prepare('SELECT * FROM qr_messages WHERE request_id = ? ORDER BY created_at ASC LIMIT 200')
    .all(resolved.reqRow.id)
    .map((m) => ({
      id: m.id,
      requestId: m.request_id,
      senderRole: m.sender_role,
      senderName: m.sender_name,
      text: m.text,
      language: m.language,
      createdAt: m.created_at,
    }));
  return res.json({ status: resolved.reqRow.status, messages });
});

// POST /api/qr/public/:token/messages
router.post('/public/:token/messages', (req, res) => {
  const resolved = resolveVisitorRequest(req.params.token, req.body?.sessionToken);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });

  if (resolved.reqRow.status !== 'approved') {
    return res.status(403).json({ error: 'Waiting for caretaker approval before sending messages.' });
  }

  const text = String(req.body?.text || '').trim().slice(0, 600);
  if (!text) return res.status(400).json({ error: 'Message cannot be empty.' });

  const msg = {
    id: newId('qrm'),
    requestId: resolved.reqRow.id,
    senderRole: 'visitor',
    senderName: resolved.reqRow.visitor_name || 'Visitor',
    text,
    language: ['en', 'te', 'hi'].includes(req.body?.language) ? req.body.language : 'en',
    createdAt: nowIso(),
  };

  db.prepare(
    'INSERT INTO qr_messages (id, qr_profile_id, request_id, sender_role, sender_name, text, language, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(msg.id, resolved.row.id, msg.requestId, msg.senderRole, msg.senderName, msg.text, msg.language, msg.createdAt);

  emitEvent(ownerStreams, resolved.row.id, 'message', msg);
  emitEvent(visitorStreams, resolved.reqRow.id, 'message', msg);

  return res.status(201).json({ message: msg });
});

// GET /api/qr/public/:token/stream?sessionToken=... (SSE real-time chat stream for visitor)
router.get('/public/:token/stream', (req, res) => {
  const resolved = resolveVisitorRequest(req.params.token, req.query.sessionToken);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });

  setupSse(res);
  addStream(visitorStreams, resolved.reqRow.id, res);
  const ping = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { clearInterval(ping); }
  }, 25000);

  req.on('close', () => {
    clearInterval(ping);
    removeStream(visitorStreams, resolved.reqRow.id, res);
  });
});

export default router;
