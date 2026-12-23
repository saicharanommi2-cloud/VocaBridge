// VocaBridge Gemini AI Client Service
// Calls local backend proxy (/api/ai/*) so the API key is NEVER exposed in browser code.

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

async function aiPost(path, body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `AI request failed (${res.status})`);
  }
  return data;
}

export async function getAiStatus() {
  try {
    const res = await fetch(`${API_BASE}/ai/status`);
    if (!res.ok) return { configured: false, model: '' };
    return await res.json();
  } catch {
    return { configured: false, model: '' };
  }
}

export async function expandPhraseWithAi(input, language = 'en') {
  return aiPost('/ai/expand', { input, language });
}

export async function generateSmartReplies(question, language = 'en') {
  return aiPost('/ai/replies', { question, language });
}

export async function translateCardWithAi(label, phrase) {
  return aiPost('/ai/translate', { label, phrase });
}
