import express from 'express';
import { z } from 'zod';

const router = express.Router();

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

function getGeminiKey() {
  return (process.env.GEMINI_API_KEY || '').trim();
}

function getGeminiModel() {
  return (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
}

async function callGemini(prompt, { json = false, maxOutputTokens = 300 } = {}) {
  const key = getGeminiKey();
  if (!key) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    err.status = 503;
    throw err;
  }

  const model = getGeminiModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens,
      ...(json ? { responseMimeType: 'application/json' } : {}),
    },
  };

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const message = data?.error?.message || `Gemini API returned HTTP ${resp.status}`;
    const err = new Error(message);
    err.status = resp.status >= 400 && resp.status < 600 ? resp.status : 502;
    throw err;
  }

  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return text.trim();
}

const langName = (code) =>
  code === 'te' ? 'Telugu' : code === 'hi' ? 'Hindi' : 'English';

// GET /api/ai/status
router.get('/status', (_req, res) => {
  const configured = Boolean(getGeminiKey());
  return res.json({
    configured,
    model: getGeminiModel(),
  });
});

// POST /api/ai/expand — Expand rough keywords into 3 natural, polite AAC sentences
const expandSchema = z.object({
  input: z.string().trim().min(1).max(300),
  language: z.enum(['en', 'te', 'hi']).optional().default('en'),
});

router.post('/expand', async (req, res) => {
  const parsed = expandSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please enter words or a short phrase.' });
  }
  const { input, language } = parsed.data;
  const target = langName(language);

  try {
    const raw = await callGemini(
      `You help a person with speech disabilities using an AAC app communicate clearly.\n` +
        `Given these rough words or partial message: "${input}"\n` +
        `Return a JSON array of exactly 3 short, natural, polite spoken sentences in ${target} that express what they mean.\n` +
        `Output ONLY a valid JSON array of strings.`,
      { json: true, maxOutputTokens: 250 }
    );
    let suggestions = [];
    try {
      const parsedJson = JSON.parse(raw);
      if (Array.isArray(parsedJson)) {
        suggestions = parsedJson.map((s) => String(s).trim()).filter(Boolean).slice(0, 4);
      }
    } catch {
      suggestions = raw
        .split('\n')
        .map((l) => l.replace(/^[-*\d.)\s"]+/, '').replace(/["',]+$/, '').trim())
        .filter(Boolean)
        .slice(0, 3);
    }
    return res.json({ suggestions, model: getGeminiModel() });
  } catch (err) {
    return res.status(err.status || 502).json({ error: err.message });
  }
});

// POST /api/ai/replies — Generate 4 quick tap-to-speak replies to what someone just asked
const repliesSchema = z.object({
  question: z.string().trim().min(1).max(300),
  language: z.enum(['en', 'te', 'hi']).optional().default('en'),
});

router.post('/replies', async (req, res) => {
  const parsed = repliesSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Enter what the other person asked.' });
  }
  const { question, language } = parsed.data;
  const target = langName(language);

  try {
    const raw = await callGemini(
      `Someone just said/asked this to a speech-disabled AAC user: "${question}"\n` +
        `Provide a JSON array of exactly 4 short, practical, everyday tap-to-speak reply options in ${target} (include positive, negative, and clarifying replies, each under 10 words).\n` +
        `Output ONLY a valid JSON array of strings.`,
      { json: true, maxOutputTokens: 220 }
    );
    let replies = [];
    try {
      const parsedJson = JSON.parse(raw);
      if (Array.isArray(parsedJson)) {
        replies = parsedJson.map((s) => String(s).trim()).filter(Boolean).slice(0, 4);
      }
    } catch {
      replies = raw.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 4);
    }
    return res.json({ replies, model: getGeminiModel() });
  } catch (err) {
    return res.status(err.status || 502).json({ error: err.message });
  }
});

// POST /api/ai/translate — Translate an English phrase to Telugu + Hindi cleanly for Caregiver vocab
const translateSchema = z.object({
  label: z.string().trim().min(1).max(80),
  phrase: z.string().trim().min(1).max(240),
});

router.post('/translate', async (req, res) => {
  const parsed = translateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide both label and phrase to translate.' });
  }
  const { label, phrase } = parsed.data;

  try {
    const raw = await callGemini(
      `Translate this AAC communication card from English into natural, simple Telugu and Hindi.\n` +
        `Label: "${label}"\nPhrase: "${phrase}"\n` +
        `Return ONLY a JSON object with exact keys: {"labelTe":"","labelHi":"","phraseTe":"","phraseHi":""}`,
      { json: true, maxOutputTokens: 260 }
    );
    const data = JSON.parse(raw);
    return res.json({
      labelTe: String(data.labelTe || '').trim(),
      labelHi: String(data.labelHi || '').trim(),
      phraseTe: String(data.phraseTe || '').trim(),
      phraseHi: String(data.phraseHi || '').trim(),
      model: getGeminiModel(),
    });
  } catch (err) {
    return res.status(err.status || 502).json({ error: err.message });
  }
});

export default router;
