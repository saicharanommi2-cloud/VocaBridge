import express from 'express';
import { z } from 'zod';
import { db, nowIso, runTransaction } from '../db.js';
import { requireAuth, getOwnedProfile } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

const syncSchema = z.object({
  profileId: z.string().min(1),
  lastSyncedAt: z.string().nullable().optional(),
  changes: z
    .object({
      categories: z.array(z.any()).optional().default([]),
      vocabulary: z.array(z.any()).optional().default([]),
      settings: z.any().nullable().optional(),
      routines: z.array(z.any()).optional().default([]),
      contacts: z.array(z.any()).optional().default([]),
      history: z.array(z.any()).optional().default([]),
      evaluations: z.array(z.any()).optional().default([]),
    })
    .optional()
    .default({}),
});

function newerOrEqual(incoming, existing) {
  if (!existing) return true;
  if (!incoming) return false;
  return new Date(incoming).getTime() >= new Date(existing).getTime();
}

// POST /api/sync — Delta push & pull with LWW + MAX(usageCount)
router.post('/', (req, res) => {
  const parsed = syncSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid sync payload.' });
  }

  const { profileId, lastSyncedAt, changes } = parsed.data;
  const profile = getOwnedProfile(profileId, req.user.id);
  if (!profile) {
    return res.status(404).json({ error: 'Profile not found.' });
  }

  const serverTime = nowIso();
  const since = lastSyncedAt || '1970-01-01T00:00:00.000Z';

  runTransaction(() => {
    // 1. Categories
    for (const c of changes.categories || []) {
      if (!c?.id || !c?.name?.en) continue;
      const incomingTs = c.updatedAt || serverTime;
      const existing = db
        .prepare('SELECT updated_at FROM categories WHERE id = ? AND profile_id = ?')
        .get(c.id, profileId);
      if (newerOrEqual(incomingTs, existing?.updated_at)) {
        db.prepare(
          `INSERT INTO categories (id, profile_id, name_en, name_te, name_hi, icon, color, bg, border_color, sort_order, is_deleted, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name_en=excluded.name_en, name_te=excluded.name_te, name_hi=excluded.name_hi,
             icon=excluded.icon, color=excluded.color, bg=excluded.bg, border_color=excluded.border_color,
             sort_order=excluded.sort_order, is_deleted=excluded.is_deleted, updated_at=excluded.updated_at`
        ).run(
          String(c.id),
          profileId,
          String(c.name.en),
          String(c.name.te || c.name.en),
          String(c.name.hi || c.name.en),
          String(c.icon || 'star'),
          String(c.color || '#0F766E'),
          String(c.bg || '#F0FDFA'),
          String(c.border || '#14B8A6'),
          Number(c.order ?? 99),
          c.isDeleted ? 1 : 0,
          incomingTs
        );
      }
    }

    // 2. Vocabulary (merge usageCount by MAX so taps across devices combine)
    for (const v of changes.vocabulary || []) {
      if (!v?.id || !v?.label?.en) continue;
      const incomingTs = v.updatedAt || serverTime;
      const existing = db
        .prepare('SELECT updated_at, usage_count FROM vocabulary WHERE id = ? AND profile_id = ?')
        .get(v.id, profileId);
      const mergedUsage = Math.max(Number(v.usageCount || 0), Number(existing?.usage_count || 0));

      if (newerOrEqual(incomingTs, existing?.updated_at)) {
        db.prepare(
          `INSERT INTO vocabulary (id, profile_id, category_id, label_en, label_te, label_hi, phrase_en, phrase_te, phrase_hi, icon, image_url, audio_data, is_emergency, is_pinned, usage_count, sort_order, is_deleted, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             category_id=excluded.category_id, label_en=excluded.label_en, label_te=excluded.label_te, label_hi=excluded.label_hi,
             phrase_en=excluded.phrase_en, phrase_te=excluded.phrase_te, phrase_hi=excluded.phrase_hi,
             icon=excluded.icon, image_url=excluded.image_url, audio_data=excluded.audio_data,
             is_emergency=excluded.is_emergency, is_pinned=excluded.is_pinned, usage_count=excluded.usage_count,
             sort_order=excluded.sort_order, is_deleted=excluded.is_deleted, updated_at=excluded.updated_at`
        ).run(
          String(v.id),
          profileId,
          String(v.category || 'daily'),
          String(v.label.en),
          String(v.label.te || v.label.en),
          String(v.label.hi || v.label.en),
          String(v.phrase?.en || v.label.en),
          String(v.phrase?.te || v.phrase?.en || v.label.en),
          String(v.phrase?.hi || v.phrase?.en || v.label.en),
          String(v.icon || 'message'),
          String(v.imageUrl || ''),
          String(v.audioData || ''),
          v.isEmergency ? 1 : 0,
          v.isPinned ? 1 : 0,
          mergedUsage,
          Number(v.order ?? 99),
          v.isDeleted ? 1 : 0,
          incomingTs
        );
      } else if (existing && mergedUsage > Number(existing.usage_count || 0)) {
        db.prepare('UPDATE vocabulary SET usage_count = ?, updated_at = ? WHERE id = ? AND profile_id = ?').run(
          mergedUsage,
          serverTime,
          v.id,
          profileId
        );
      }
    }

    // 3. Settings
    if (changes.settings && typeof changes.settings === 'object') {
      const s = changes.settings;
      const incomingTs = s.updatedAt || serverTime;
      const existing = db
        .prepare('SELECT updated_at FROM user_settings WHERE profile_id = ?')
        .get(profileId);
      if (newerOrEqual(incomingTs, existing?.updated_at)) {
        db.prepare(
          `INSERT INTO user_settings (profile_id, theme, text_size, button_size, speech_rate, speech_pitch, voice_uri, auto_speak, dual_language, haptics_enabled, emergency_tone, save_history, scan_mode, scan_interval_ms, dwell_ms, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(profile_id) DO UPDATE SET
             theme=excluded.theme, text_size=excluded.text_size, button_size=excluded.button_size,
             speech_rate=excluded.speech_rate, speech_pitch=excluded.speech_pitch, voice_uri=excluded.voice_uri,
             auto_speak=excluded.auto_speak, dual_language=excluded.dual_language,
             haptics_enabled=excluded.haptics_enabled, emergency_tone=excluded.emergency_tone,
             save_history=excluded.save_history, scan_mode=excluded.scan_mode,
             scan_interval_ms=excluded.scan_interval_ms, dwell_ms=excluded.dwell_ms, updated_at=excluded.updated_at`
        ).run(
          profileId,
          String(s.theme || 'calm'),
          String(s.textSize || 'medium'),
          String(s.buttonSize || 'large'),
          Number(s.speechRate ?? 0.9),
          Number(s.speechPitch ?? 1.0),
          String(s.voiceURI || ''),
          s.autoSpeak === false ? 0 : 1,
          s.dualLanguage ? 1 : 0,
          s.hapticsEnabled === false ? 0 : 1,
          s.emergencyTone === false ? 0 : 1,
          s.saveHistory === false ? 0 : 1,
          s.scanMode ? 1 : 0,
          Number(s.scanIntervalMs ?? 2200),
          Number(s.dwellMs ?? 0),
          incomingTs
        );
      }
      if (
        s.medicalBloodGroup !== undefined ||
        s.medicalAllergies !== undefined ||
        s.medicalNotes !== undefined
      ) {
        const curProf = db
          .prepare('SELECT blood_group, allergies, medical_notes FROM profiles WHERE id = ?')
          .get(profileId);
        db.prepare(
          'UPDATE profiles SET blood_group = ?, allergies = ?, medical_notes = ?, updated_at = ? WHERE id = ?'
        ).run(
          s.medicalBloodGroup !== undefined ? String(s.medicalBloodGroup || '') : (curProf?.blood_group || ''),
          s.medicalAllergies !== undefined ? String(s.medicalAllergies || '') : (curProf?.allergies || ''),
          s.medicalNotes !== undefined ? String(s.medicalNotes || '') : (curProf?.medical_notes || ''),
          incomingTs,
          profileId
        );
      }
    }

    // 4. Routines
    for (const r of changes.routines || []) {
      if (!r?.id || !r?.title) continue;
      const incomingTs = r.updatedAt || serverTime;
      const existing = db
        .prepare('SELECT updated_at FROM routines WHERE id = ? AND profile_id = ?')
        .get(r.id, profileId);
      if (newerOrEqual(incomingTs, existing?.updated_at)) {
        db.prepare(
          `INSERT INTO routines (id, profile_id, title, time_slot, icon, completed, sort_order, is_deleted, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             title=excluded.title, time_slot=excluded.time_slot, icon=excluded.icon,
             completed=excluded.completed, sort_order=excluded.sort_order, is_deleted=excluded.is_deleted, updated_at=excluded.updated_at`
        ).run(
          String(r.id),
          profileId,
          String(r.title),
          String(r.timeSlot || '08:00'),
          String(r.icon || 'clock'),
          r.completed ? 1 : 0,
          Number(r.order ?? 1),
          r.isDeleted ? 1 : 0,
          incomingTs
        );
      }
    }

    // 5. Emergency Contacts (preserve server-side email_verified flag when email unchanged)
    for (const c of changes.contacts || []) {
      if (!c?.id || !c?.name || !c?.phone) continue;
      const incomingTs = c.updatedAt || serverTime;
      const incomingEmail = String(c.email || '').trim().toLowerCase();
      const existing = db
        .prepare('SELECT updated_at, email, email_verified FROM emergency_contacts WHERE id = ? AND profile_id = ?')
        .get(c.id, profileId);
      if (newerOrEqual(incomingTs, existing?.updated_at)) {
        const emailChanged = existing && String(existing.email || '').toLowerCase() !== incomingEmail;
        const keepVerified = existing && !emailChanged ? existing.email_verified : 0;
        db.prepare(
          `INSERT INTO emergency_contacts (id, profile_id, name, relationship, phone, email, email_verified, is_primary, sort_order, is_deleted, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name=excluded.name, relationship=excluded.relationship, phone=excluded.phone,
             email=excluded.email, email_verified=?, is_primary=excluded.is_primary,
             sort_order=excluded.sort_order, is_deleted=excluded.is_deleted, updated_at=excluded.updated_at`
        ).run(
          String(c.id),
          profileId,
          String(c.name),
          String(c.relationship || ''),
          String(c.phone),
          incomingEmail,
          c.isPrimary ? 1 : 0,
          Number(c.sortOrder ?? 1),
          c.isDeleted ? 1 : 0,
          incomingTs,
          keepVerified
        );
      }
    }

    // 6. History (append-only)
    for (const h of changes.history || []) {
      if (!h?.id || !h?.text) continue;
      db.prepare(
        `INSERT OR IGNORE INTO history (id, profile_id, spoken_text, language, icon, is_emergency, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        String(h.id),
        profileId,
        String(h.text),
        String(h.language || 'en'),
        String(h.icon || 'message'),
        h.isEmergency ? 1 : 0,
        new Date(h.timestamp || Date.now()).toISOString()
      );
    }

    // 7. Evaluations (append-only)
    for (const ev of changes.evaluations || []) {
      if (!ev?.id || !ev?.task) continue;
      db.prepare(
        `INSERT OR IGNORE INTO evaluations (id, profile_id, participant, role, task, completed, duration_sec, taps, satisfaction, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        String(ev.id),
        profileId,
        String(ev.participant || 'Participant'),
        String(ev.role || 'User'),
        String(ev.task),
        ev.completed ? 1 : 0,
        Number(ev.durationSec || 0),
        Number(ev.taps || 1),
        Math.min(5, Math.max(1, Number(ev.satisfaction || 3))),
        String(ev.notes || ''),
        new Date(ev.timestamp || Date.now()).toISOString()
      );
    }
  });

  // Pull delta records updated since `lastSyncedAt`
  const categories = db
    .prepare('SELECT * FROM categories WHERE profile_id = ? AND updated_at > ?')
    .all(profileId, since)
    .map((c) => ({
      id: c.id,
      name: { en: c.name_en, te: c.name_te, hi: c.name_hi },
      icon: c.icon,
      color: c.color,
      bg: c.bg,
      border: c.border_color,
      order: c.sort_order,
      isDeleted: Boolean(c.is_deleted),
      updatedAt: c.updated_at,
    }));

  const vocabulary = db
    .prepare('SELECT * FROM vocabulary WHERE profile_id = ? AND updated_at > ?')
    .all(profileId, since)
    .map((v) => ({
      id: v.id,
      category: v.category_id,
      label: { en: v.label_en, te: v.label_te, hi: v.label_hi },
      phrase: { en: v.phrase_en, te: v.phrase_te, hi: v.phrase_hi },
      icon: v.icon,
      imageUrl: v.image_url || '',
      audioData: v.audio_data || '',
      isEmergency: Boolean(v.is_emergency),
      isPinned: Boolean(v.is_pinned),
      usageCount: v.usage_count,
      order: v.sort_order,
      isDeleted: Boolean(v.is_deleted),
      updatedAt: v.updated_at,
    }));

  const settRow = db
    .prepare('SELECT * FROM user_settings WHERE profile_id = ? AND updated_at > ?')
    .get(profileId, since);

  const profMed = db
    .prepare('SELECT blood_group, allergies, medical_notes, updated_at FROM profiles WHERE id = ?')
    .get(profileId);

  const settings = settRow
    ? {
        theme: settRow.theme,
        textSize: settRow.text_size,
        buttonSize: settRow.button_size,
        speechRate: settRow.speech_rate,
        speechPitch: settRow.speech_pitch,
        voiceURI: settRow.voice_uri || '',
        autoSpeak: Boolean(settRow.auto_speak),
        dualLanguage: Boolean(settRow.dual_language),
        hapticsEnabled: Boolean(settRow.haptics_enabled),
        emergencyTone: Boolean(settRow.emergency_tone),
        saveHistory: Boolean(settRow.save_history),
        scanMode: Boolean(settRow.scan_mode),
        scanIntervalMs: settRow.scan_interval_ms,
        dwellMs: settRow.dwell_ms,
        medicalBloodGroup: profMed?.blood_group || '',
        medicalAllergies: profMed?.allergies || '',
        medicalNotes: profMed?.medical_notes || '',
        updatedAt: settRow.updated_at,
      }
    : null;

  const routines = db
    .prepare('SELECT * FROM routines WHERE profile_id = ? AND updated_at > ?')
    .all(profileId, since)
    .map((r) => ({
      id: r.id,
      title: r.title,
      timeSlot: r.time_slot,
      icon: r.icon,
      completed: Boolean(r.completed),
      order: r.sort_order,
      isDeleted: Boolean(r.is_deleted),
      updatedAt: r.updated_at,
    }));

  const contacts = db
    .prepare('SELECT * FROM emergency_contacts WHERE profile_id = ? AND updated_at > ?')
    .all(profileId, since)
    .map((c) => ({
      id: c.id,
      name: c.name,
      relationship: c.relationship,
      phone: c.phone,
      email: c.email || '',
      emailVerified: Boolean(c.email_verified),
      isPrimary: Boolean(c.is_primary),
      sortOrder: c.sort_order,
      isDeleted: Boolean(c.is_deleted),
      updatedAt: c.updated_at,
    }));

  const evaluations = db
    .prepare('SELECT * FROM evaluations WHERE profile_id = ? AND created_at > ? ORDER BY created_at DESC LIMIT 200')
    .all(profileId, since)
    .map((ev) => ({
      id: ev.id,
      participant: ev.participant,
      role: ev.role,
      task: ev.task,
      completed: Boolean(ev.completed),
      durationSec: ev.duration_sec,
      taps: ev.taps,
      satisfaction: ev.satisfaction,
      notes: ev.notes,
      timestamp: new Date(ev.created_at).getTime(),
    }));

  return res.json({
    serverTime,
    pulled: { categories, vocabulary, settings, routines, contacts, evaluations },
  });
});

// GET /api/sync/evaluations/:profileId/export
router.get('/evaluations/:profileId/export', (req, res) => {
  const profile = getOwnedProfile(req.params.profileId, req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const rows = db
    .prepare('SELECT * FROM evaluations WHERE profile_id = ? ORDER BY created_at DESC')
    .all(profile.id);

  const header = 'Timestamp,Participant,Role,Task,Completed,DurationSec,Taps,Satisfaction,Notes\n';
  const body = rows
    .map((ev) =>
      [
        ev.created_at,
        `"${(ev.participant || '').replace(/"/g, '""')}"`,
        ev.role,
        `"${(ev.task || '').replace(/"/g, '""')}"`,
        ev.completed ? 'Yes' : 'No',
        ev.duration_sec,
        ev.taps,
        ev.satisfaction,
        `"${(ev.notes || '').replace(/"/g, '""')}"`,
      ].join(',')
    )
    .join('\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="vocabridge-evaluations-${profile.id}.csv"`);
  return res.send(header + body);
});

export default router;
