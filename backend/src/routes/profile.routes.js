import express from 'express';
import { z } from 'zod';
import { db, nowIso } from '../db.js';
import { newId } from '../security.js';
import { requireAuth, getOwnedProfile } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

const createProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
  preferredLanguage: z.enum(['en', 'te', 'hi']).optional().default('en'),
  bloodGroup: z.string().trim().max(15).optional().default(''),
  allergies: z.string().trim().max(240).optional().default(''),
  medicalNotes: z.string().trim().max(500).optional().default(''),
});

const updateProfileSchema = createProfileSchema.partial();

const contactSchema = z.object({
  id: z.string().trim().max(100).optional(),
  name: z.string().trim().min(1).max(80),
  relationship: z.string().trim().max(60).optional().default(''),
  phone: z.string().trim().min(4).max(30),
  isPrimary: z.boolean().optional().default(false),
});

function formatProfile(p) {
  return {
    id: p.id,
    displayName: p.display_name,
    preferredLanguage: p.preferred_language,
    bloodGroup: p.blood_group || '',
    allergies: p.allergies || '',
    medicalNotes: p.medical_notes || '',
    isDefault: Boolean(p.is_default),
    createdAt: p.created_at,
    updatedAt: p.updated_at,
  };
}

// GET /api/profiles
router.get('/', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM profiles WHERE owner_user_id = ? ORDER BY is_default DESC, created_at ASC')
    .all(req.user.id);
  return res.json({ profiles: rows.map(formatProfile) });
});

// POST /api/profiles
router.post('/', (req, res) => {
  const parsed = createProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data.' });
  }
  const now = nowIso();
  const id = newId('prof');
  db.prepare(
    `INSERT INTO profiles (id, owner_user_id, display_name, preferred_language, blood_group, allergies, medical_notes, is_default, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
  ).run(
    id,
    req.user.id,
    parsed.data.displayName,
    parsed.data.preferredLanguage,
    parsed.data.bloodGroup,
    parsed.data.allergies,
    parsed.data.medicalNotes,
    now,
    now
  );
  db.prepare('INSERT INTO user_settings (profile_id, updated_at) VALUES (?, ?)').run(id, now);
  const created = db.prepare('SELECT * FROM profiles WHERE id = ?').get(id);
  return res.status(201).json({ profile: formatProfile(created) });
});

// PATCH /api/profiles/:profileId
router.patch('/:profileId', (req, res) => {
  const profile = getOwnedProfile(req.params.profileId, req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid profile update.' });
  }

  const next = {
    displayName: parsed.data.displayName ?? profile.display_name,
    preferredLanguage: parsed.data.preferredLanguage ?? profile.preferred_language,
    bloodGroup: parsed.data.bloodGroup ?? profile.blood_group ?? '',
    allergies: parsed.data.allergies ?? profile.allergies ?? '',
    medicalNotes: parsed.data.medicalNotes ?? profile.medical_notes ?? '',
  };

  db.prepare(
    `UPDATE profiles SET display_name = ?, preferred_language = ?, blood_group = ?, allergies = ?, medical_notes = ?, updated_at = ?
     WHERE id = ?`
  ).run(next.displayName, next.preferredLanguage, next.bloodGroup, next.allergies, next.medicalNotes, nowIso(), profile.id);

  const updated = db.prepare('SELECT * FROM profiles WHERE id = ?').get(profile.id);
  return res.json({ profile: formatProfile(updated) });
});

// DELETE /api/profiles/:profileId
router.delete('/:profileId', (req, res) => {
  const profile = getOwnedProfile(req.params.profileId, req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const total = db
    .prepare('SELECT COUNT(*) as cnt FROM profiles WHERE owner_user_id = ?')
    .get(req.user.id).cnt;
  if (total <= 1) {
    return res.status(400).json({ error: 'You must keep at least one profile.' });
  }

  db.prepare('DELETE FROM profiles WHERE id = ?').run(profile.id);
  return res.json({ ok: true });
});

// Emergency contacts
router.get('/:profileId/contacts', (req, res) => {
  const profile = getOwnedProfile(req.params.profileId, req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const contacts = db
    .prepare('SELECT * FROM emergency_contacts WHERE profile_id = ? AND is_deleted = 0 ORDER BY is_primary DESC, sort_order ASC')
    .all(profile.id)
    .map((c) => ({
      id: c.id,
      name: c.name,
      relationship: c.relationship,
      phone: c.phone,
      isPrimary: Boolean(c.is_primary),
      sortOrder: c.sort_order,
      updatedAt: c.updated_at,
    }));
  return res.json({ contacts });
});

router.post('/:profileId/contacts', (req, res) => {
  const profile = getOwnedProfile(req.params.profileId, req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid contact.' });
  }
  const id = parsed.data.id || newId('ec');
  const now = nowIso();
  db.prepare(
    `INSERT INTO emergency_contacts (id, profile_id, name, relationship, phone, is_primary, sort_order, is_deleted, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, relationship=excluded.relationship, phone=excluded.phone, is_primary=excluded.is_primary, is_deleted=0, updated_at=excluded.updated_at`
  ).run(id, profile.id, parsed.data.name, parsed.data.relationship, parsed.data.phone, parsed.data.isPrimary ? 1 : 0, now);

  return res.status(201).json({
    contact: { id, ...parsed.data, updatedAt: now },
  });
});

router.delete('/:profileId/contacts/:contactId', (req, res) => {
  const profile = getOwnedProfile(req.params.profileId, req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  db.prepare('UPDATE emergency_contacts SET is_deleted = 1, updated_at = ? WHERE id = ? AND profile_id = ?').run(
    nowIso(),
    req.params.contactId,
    profile.id
  );
  return res.json({ ok: true });
});

export default router;
