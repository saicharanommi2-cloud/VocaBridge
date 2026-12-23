// VocaBridge IndexedDB Storage Service v2 (Offline-First)
// Migrates legacy `speakeasy_aac_db` data automatically so no user phrases are lost.
// Adds routines, emergency contacts, medical info, pinned favorites, voice clips,
// and sync metadata (updatedAt, isDeleted) for cloud sync with SQLite.

const DB_NAME = 'vocabridge_aac_db';
const DB_VERSION = 2;
const LEGACY_DB_NAME = 'speakeasy_aac_db';

const STORES = {
  categories: 'categories',
  vocabulary: 'vocabulary',
  settings: 'settings',
  history: 'history',
  evaluations: 'evaluations',
  routines: 'routines',
  contacts: 'contacts',
  meta: 'meta',
};

export const DEFAULT_SETTINGS = {
  id: 'user_settings',
  userName: '',
  language: 'en', // 'en' | 'te' | 'hi'
  theme: 'calm', // 'calm' | 'sand' | 'slate' | 'contrast' | 'system'
  textSize: 'medium', // 'small' | 'medium' | 'large' | 'xlarge'
  buttonSize: 'large', // 'normal' | 'large' | 'xlarge'
  speechRate: 0.9,
  speechPitch: 1.0,
  voiceURI: '',
  autoSpeak: true,
  dualLanguage: false,
  hapticsEnabled: true,
  emergencyTone: true,
  saveHistory: true,
  scanMode: false,
  scanIntervalMs: 2200,
  dwellMs: 0,
  caregiverPin: '', // legacy fallback cleared once hashed
  caregiverPinHash: '', // salted SHA-256 hash stored offline
  showQuickLabels: true,
  callerEmail: '',
  callerPhone: '',
  callerAddress: '',
  medicalBloodGroup: '',
  medicalAllergies: '',
  medicalNotes: '',
  onboardingDone: false,
  updatedAt: new Date(0).toISOString(),
};

let dbPromise = null;

function nowIso() {
  return new Date().toISOString();
}

function openDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORES.categories)) {
        db.createObjectStore(STORES.categories, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.vocabulary)) {
        const vocabStore = db.createObjectStore(STORES.vocabulary, { keyPath: 'id' });
        vocabStore.createIndex('category', 'category', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.settings)) {
        db.createObjectStore(STORES.settings, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.history)) {
        const histStore = db.createObjectStore(STORES.history, { keyPath: 'id' });
        histStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.evaluations)) {
        const evalStore = db.createObjectStore(STORES.evaluations, { keyPath: 'id' });
        evalStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.routines)) {
        db.createObjectStore(STORES.routines, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.contacts)) {
        db.createObjectStore(STORES.contacts, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

function txRequest(storeName, mode, operation) {
  return openDatabase().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let result;
        try {
          const req = operation(store);
          if (req && typeof req.onsuccess !== 'undefined') {
            req.onsuccess = () => {
              result = req.result;
            };
            req.onerror = () => reject(req.error);
          }
        } catch (err) {
          reject(err);
          return;
        }
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
      })
  );
}

function readLocalFallback(key, fallback) {
  try {
    const raw = localStorage.getItem(`vocabridge_${key}`) || localStorage.getItem(`speakeasy_${key}`);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalFallback(key, value) {
  try {
    localStorage.setItem(`vocabridge_${key}`, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

// One-time non-destructive migration from legacy `speakeasy_aac_db`
async function tryMigrateLegacyDb() {
  try {
    const alreadyMigrated = await getMeta('legacy_migrated');
    if (alreadyMigrated) return null;
    if (typeof indexedDB.databases === 'function') {
      const list = await indexedDB.databases();
      if (!list.some((d) => d.name === LEGACY_DB_NAME)) {
        await setMeta('legacy_migrated', true);
        return null;
      }
    }
    const legacy = await new Promise((resolve) => {
      const req = indexedDB.open(LEGACY_DB_NAME);
      req.onupgradeneeded = () => {
        // Did not actually exist previously
        req.transaction.abort();
        resolve(null);
      };
      req.onsuccess = () => {
        const ldb = req.result;
        const readStore = (name) =>
          new Promise((r) => {
            if (!ldb.objectStoreNames.contains(name)) return r([]);
            const tx = ldb.transaction(name, 'readonly');
            const get = tx.objectStore(name).getAll();
            get.onsuccess = () => r(get.result || []);
            get.onerror = () => r([]);
          });
        Promise.all([
          readStore('categories'),
          readStore('vocabulary'),
          readStore('settings'),
          readStore('history'),
          readStore('evaluations'),
        ]).then(([categories, vocabulary, settingsArr, history, evaluations]) => {
          ldb.close();
          resolve({ categories, vocabulary, settings: settingsArr[0] || null, history, evaluations });
        });
      };
      req.onerror = () => resolve(null);
    });
    await setMeta('legacy_migrated', true);
    return legacy;
  } catch {
    return null;
  }
}

async function bulkPut(storeName, items) {
  if (!items?.length) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    items.forEach((item) => store.put(item));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Meta helpers (sync cursor, active profile, migration flag)
export async function getMeta(key, fallback = null) {
  try {
    const res = await txRequest(STORES.meta, 'readonly', (s) => s.get(key));
    return res ? res.value : fallback;
  } catch {
    return readLocalFallback(`meta_${key}`, fallback);
  }
}

export async function setMeta(key, value) {
  writeLocalFallback(`meta_${key}`, value);
  try {
    await txRequest(STORES.meta, 'readwrite', (s) => s.put({ key, value }));
  } catch {
    // fallback already written
  }
}

// Offline Caregiver PIN hashing (salted SHA-256 via Web Crypto API)
export async function hashLocalPin(pin) {
  const clean = String(pin || '').trim();
  if (!clean) return '';
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const salt = 'vocabridge-local-pin-v1:';
    const encoded = new TextEncoder().encode(salt + clean);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return clean;
}

export async function verifyLocalPin(inputPin, settings) {
  if (!settings?.caregiverPinHash && !settings?.caregiverPin) return true;
  if (settings.caregiverPinHash) {
    const hashed = await hashLocalPin(inputPin);
    return hashed === settings.caregiverPinHash;
  }
  return String(inputPin) === String(settings.caregiverPin);
}

export async function initializeData(seedCategories, seedVocabulary) {
  try {
    let existingCats = await getAllCategories(true);
    let existingVocab = await getAllVocabulary(true);
    let existingSettings = await getSettings();

    if (!existingCats.length && !existingVocab.length) {
      const legacy = await tryMigrateLegacyDb();
      if (legacy && (legacy.categories?.length || legacy.vocabulary?.length)) {
        const ts = nowIso();
        await bulkPut(
          STORES.categories,
          legacy.categories.map((c) => ({ ...c, isDeleted: false, updatedAt: c.updatedAt || ts }))
        );
        await bulkPut(
          STORES.vocabulary,
          legacy.vocabulary.map((v) => ({ ...v, isDeleted: false, updatedAt: v.updatedAt || ts }))
        );
        if (legacy.settings) {
          const pinHash = legacy.settings.caregiverPin
            ? await hashLocalPin(legacy.settings.caregiverPin)
            : '';
          await saveSettings({
            ...legacy.settings,
            caregiverPin: '',
            caregiverPinHash: legacy.settings.caregiverPinHash || pinHash,
          });
        }
        await bulkPut(STORES.history, legacy.history || []);
        await bulkPut(STORES.evaluations, legacy.evaluations || []);
        existingCats = await getAllCategories(true);
        existingVocab = await getAllVocabulary(true);
        existingSettings = await getSettings();
      }
    }

    const seedTs = nowIso();
    if (!existingCats.length) {
      const seeded = seedCategories.map((c) => ({ ...c, isDeleted: false, updatedAt: seedTs }));
      await bulkPut(STORES.categories, seeded);
      existingCats = seeded;
    }
    if (!existingVocab.length) {
      const seeded = seedVocabulary.map((v, idx) => ({
        ...v,
        order: idx + 1,
        isPinned: false,
        isDeleted: false,
        updatedAt: seedTs,
      }));
      await bulkPut(STORES.vocabulary, seeded);
      existingVocab = seeded;
    }
    if (!existingSettings) {
      existingSettings = await saveSettings(DEFAULT_SETTINGS);
    }

    const [routines, contacts] = await Promise.all([getAllRoutines(), getAllContacts()]);

    return {
      categories: existingCats.filter((c) => !c.isDeleted).sort((a, b) => (a.order ?? 99) - (b.order ?? 99)),
      vocabulary: existingVocab.filter((v) => !v.isDeleted).sort((a, b) => (a.order ?? 99) - (b.order ?? 99)),
      settings: { ...DEFAULT_SETTINGS, ...existingSettings },
      routines,
      contacts,
    };
  } catch {
    const cats = readLocalFallback('categories', seedCategories);
    const vocab = readLocalFallback('vocabulary', seedVocabulary);
    const settings = { ...DEFAULT_SETTINGS, ...readLocalFallback('settings', {}) };
    return { categories: cats, vocabulary: vocab, settings, routines: [], contacts: [] };
  }
}

// Categories
export async function getAllCategories(includeDeleted = false) {
  try {
    const list = await txRequest(STORES.categories, 'readonly', (s) => s.getAll());
    return (list || [])
      .filter((c) => includeDeleted || !c.isDeleted)
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  } catch {
    return readLocalFallback('categories', []).filter((c) => includeDeleted || !c.isDeleted);
  }
}

export async function putCategory(category) {
  const stamped = { ...category, isDeleted: Boolean(category.isDeleted), updatedAt: category.updatedAt || nowIso() };
  try {
    await txRequest(STORES.categories, 'readwrite', (s) => s.put(stamped));
  } catch {
    const list = readLocalFallback('categories', []);
    writeLocalFallback('categories', [...list.filter((c) => c.id !== stamped.id), stamped]);
  }
  return stamped;
}

export async function deleteCategory(id) {
  const existing = (await getAllCategories(true)).find((c) => c.id === id);
  if (!existing) return;
  await putCategory({ ...existing, isDeleted: true, updatedAt: nowIso() });
}

// Vocabulary
export async function getAllVocabulary(includeDeleted = false) {
  try {
    const list = await txRequest(STORES.vocabulary, 'readonly', (s) => s.getAll());
    return (list || [])
      .filter((v) => includeDeleted || !v.isDeleted)
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  } catch {
    return readLocalFallback('vocabulary', []).filter((v) => includeDeleted || !v.isDeleted);
  }
}

export async function putVocabularyItem(item) {
  const stamped = { ...item, isDeleted: Boolean(item.isDeleted), updatedAt: item.updatedAt || nowIso() };
  try {
    await txRequest(STORES.vocabulary, 'readwrite', (s) => s.put(stamped));
  } catch {
    const list = readLocalFallback('vocabulary', []);
    writeLocalFallback('vocabulary', [...list.filter((v) => v.id !== stamped.id), stamped]);
  }
  return stamped;
}

export async function deleteVocabularyItem(id) {
  const existing = (await getAllVocabulary(true)).find((v) => v.id === id);
  if (!existing) return;
  await putVocabularyItem({ ...existing, isDeleted: true, updatedAt: nowIso() });
}

// Settings
export async function getSettings() {
  try {
    const res = await txRequest(STORES.settings, 'readonly', (s) => s.get('user_settings'));
    return res || null;
  } catch {
    return readLocalFallback('settings', null);
  }
}

export async function saveSettings(settings) {
  const merged = {
    ...DEFAULT_SETTINGS,
    ...settings,
    id: 'user_settings',
    updatedAt: settings.updatedAt || nowIso(),
  };
  writeLocalFallback('settings', merged);
  try {
    await txRequest(STORES.settings, 'readwrite', (s) => s.put(merged));
  } catch {
    // localStorage backup already saved
  }
  return merged;
}

// Daily Routines (Now / Next visual schedule)
export async function getAllRoutines(includeDeleted = false) {
  try {
    const list = await txRequest(STORES.routines, 'readonly', (s) => s.getAll());
    return (list || [])
      .filter((r) => includeDeleted || !r.isDeleted)
      .sort((a, b) => String(a.timeSlot || '').localeCompare(String(b.timeSlot || '')) || (a.order ?? 1) - (b.order ?? 1));
  } catch {
    return readLocalFallback('routines', []).filter((r) => includeDeleted || !r.isDeleted);
  }
}

export async function putRoutine(routine) {
  const stamped = { ...routine, isDeleted: Boolean(routine.isDeleted), updatedAt: routine.updatedAt || nowIso() };
  try {
    await txRequest(STORES.routines, 'readwrite', (s) => s.put(stamped));
  } catch {
    const list = readLocalFallback('routines', []);
    writeLocalFallback('routines', [...list.filter((r) => r.id !== stamped.id), stamped]);
  }
  return stamped;
}

export async function deleteRoutine(id) {
  const existing = (await getAllRoutines(true)).find((r) => r.id === id);
  if (!existing) return;
  await putRoutine({ ...existing, isDeleted: true, updatedAt: nowIso() });
}

// Emergency Contacts
export async function getAllContacts(includeDeleted = false) {
  try {
    const list = await txRequest(STORES.contacts, 'readonly', (s) => s.getAll());
    return (list || [])
      .filter((c) => includeDeleted || !c.isDeleted)
      .sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0));
  } catch {
    return readLocalFallback('contacts', []).filter((c) => includeDeleted || !c.isDeleted);
  }
}

export async function putContact(contact) {
  const stamped = { ...contact, isDeleted: Boolean(contact.isDeleted), updatedAt: contact.updatedAt || nowIso() };
  try {
    await txRequest(STORES.contacts, 'readwrite', (s) => s.put(stamped));
  } catch {
    const list = readLocalFallback('contacts', []);
    writeLocalFallback('contacts', [...list.filter((c) => c.id !== stamped.id), stamped]);
  }
  return stamped;
}

export async function deleteContact(id) {
  const existing = (await getAllContacts(true)).find((c) => c.id === id);
  if (!existing) return;
  await putContact({ ...existing, isDeleted: true, updatedAt: nowIso() });
}

// Communication History (Privacy-first local storage)
export async function getHistory(limit = 50) {
  try {
    const list = await txRequest(STORES.history, 'readonly', (s) => s.getAll());
    return (list || []).sort((a, b) => b.timestamp - a.timestamp).slice(0, limit);
  } catch {
    return readLocalFallback('history', []).slice(0, limit);
  }
}

export async function addHistoryEntry(entry) {
  const item = {
    id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    ...entry,
  };
  try {
    await txRequest(STORES.history, 'readwrite', (s) => s.put(item));
  } catch {
    const list = readLocalFallback('history', []);
    writeLocalFallback('history', [item, ...list].slice(0, 100));
  }
  return item;
}

export async function clearHistory() {
  try {
    await txRequest(STORES.history, 'readwrite', (s) => s.clear());
  } catch {
    writeLocalFallback('history', []);
  }
}

// Pilot Usability Evaluations
export async function getEvaluations() {
  try {
    const list = await txRequest(STORES.evaluations, 'readonly', (s) => s.getAll());
    return (list || []).sort((a, b) => b.timestamp - a.timestamp);
  } catch {
    return readLocalFallback('evaluations', []);
  }
}

export async function addEvaluation(evaluation) {
  const item = {
    id: `eval_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    ...evaluation,
  };
  try {
    await txRequest(STORES.evaluations, 'readwrite', (s) => s.put(item));
  } catch {
    const list = readLocalFallback('evaluations', []);
    writeLocalFallback('evaluations', [item, ...list]);
  }
  return item;
}

export async function deleteEvaluation(id) {
  try {
    await txRequest(STORES.evaluations, 'readwrite', (s) => s.delete(id));
  } catch {
    const list = readLocalFallback('evaluations', []);
    writeLocalFallback('evaluations', list.filter((e) => e.id !== id));
  }
}

export async function clearEvaluations() {
  try {
    await txRequest(STORES.evaluations, 'readwrite', (s) => s.clear());
  } catch {
    writeLocalFallback('evaluations', []);
  }
}

// Full snapshot export for JSON backup & cloud sync
export async function getSyncSnapshot() {
  const [categories, vocabulary, settings, routines, contacts, history, evaluations] =
    await Promise.all([
      getAllCategories(true),
      getAllVocabulary(true),
      getSettings(),
      getAllRoutines(true),
      getAllContacts(true),
      getHistory(100),
      getEvaluations(),
    ]);
  return { categories, vocabulary, settings, routines, contacts, history, evaluations };
}

export async function applySyncPull(pulled) {
  if (!pulled) return;
  if (pulled.categories?.length) await bulkPut(STORES.categories, pulled.categories);
  if (pulled.vocabulary?.length) await bulkPut(STORES.vocabulary, pulled.vocabulary);
  if (pulled.routines?.length) await bulkPut(STORES.routines, pulled.routines);
  if (pulled.contacts?.length) await bulkPut(STORES.contacts, pulled.contacts);
  if (pulled.settings) {
    const current = await getSettings();
    await saveSettings({ ...(current || DEFAULT_SETTINGS), ...pulled.settings });
  }
  if (pulled.evaluations?.length) await bulkPut(STORES.evaluations, pulled.evaluations);
}

export async function exportAllData() {
  const snap = await getSyncSnapshot();
  return {
    app: 'VocaBridge AAC',
    version: 2,
    exportedAt: nowIso(),
    categories: snap.categories.filter((c) => !c.isDeleted),
    vocabulary: snap.vocabulary.filter((v) => !v.isDeleted),
    settings: snap.settings || DEFAULT_SETTINGS,
    routines: snap.routines.filter((r) => !r.isDeleted),
    contacts: snap.contacts.filter((c) => !c.isDeleted),
    evaluations: snap.evaluations,
  };
}

export async function importAllData(payload, mode = 'replace') {
  if (!payload || !Array.isArray(payload.vocabulary) || !Array.isArray(payload.categories)) {
    throw new Error('Invalid backup file format.');
  }
  const ts = nowIso();
  const db = await openDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(
      [STORES.categories, STORES.vocabulary, STORES.settings, STORES.routines, STORES.contacts],
      'readwrite'
    );
    if (mode === 'replace') {
      tx.objectStore(STORES.categories).clear();
      tx.objectStore(STORES.vocabulary).clear();
      tx.objectStore(STORES.routines).clear();
      tx.objectStore(STORES.contacts).clear();
    }
    payload.categories.forEach((c) =>
      tx.objectStore(STORES.categories).put({ ...c, isDeleted: false, updatedAt: c.updatedAt || ts })
    );
    payload.vocabulary.forEach((v) =>
      tx.objectStore(STORES.vocabulary).put({ ...v, isDeleted: false, updatedAt: v.updatedAt || ts })
    );
    if (Array.isArray(payload.routines)) {
      payload.routines.forEach((r) =>
        tx.objectStore(STORES.routines).put({ ...r, isDeleted: false, updatedAt: r.updatedAt || ts })
      );
    }
    if (Array.isArray(payload.contacts)) {
      payload.contacts.forEach((c) =>
        tx.objectStore(STORES.contacts).put({ ...c, isDeleted: false, updatedAt: c.updatedAt || ts })
      );
    }
    if (payload.settings) {
      tx.objectStore(STORES.settings).put({ ...DEFAULT_SETTINGS, ...payload.settings, id: 'user_settings', updatedAt: ts });
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function resetToDefaults(seedCategories, seedVocabulary) {
  const ts = nowIso();
  const db = await openDatabase();
  const cats = seedCategories.map((c) => ({ ...c, isDeleted: false, updatedAt: ts }));
  const vocab = seedVocabulary.map((v, idx) => ({
    ...v,
    order: idx + 1,
    isPinned: false,
    isDeleted: false,
    updatedAt: ts,
  }));
  await new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.categories, STORES.vocabulary, STORES.settings], 'readwrite');
    tx.objectStore(STORES.categories).clear();
    cats.forEach((c) => tx.objectStore(STORES.categories).put(c));
    tx.objectStore(STORES.vocabulary).clear();
    vocab.forEach((v) => tx.objectStore(STORES.vocabulary).put(v));
    tx.objectStore(STORES.settings).put({ ...DEFAULT_SETTINGS, onboardingDone: true, updatedAt: ts });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return {
    categories: cats,
    vocabulary: vocab,
    settings: { ...DEFAULT_SETTINGS, onboardingDone: true, updatedAt: ts },
  };
}

// Image resize helper so uploaded custom photos stay lightweight in IndexedDB & SQLite
export function compressImageFile(file, maxSize = 360, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else if (height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
