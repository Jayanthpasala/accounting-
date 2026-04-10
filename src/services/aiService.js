const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : window;
const GEMINI_API_KEY = env.VITE_GEMINI_API_KEY || '';
const GEMINI_MODEL = 'gemini-1.5-flash';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

async function callGemini(prompt) {
  if (!GEMINI_API_KEY) throw new Error('Gemini API key is not configured.');

  const response = await fetch(`${GEMINI_URL}?key=${encodeURIComponent(GEMINI_API_KEY)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 180 }
    })
  });

  if (!response.ok) {
    throw new Error(`Gemini request failed (${response.status})`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return text.trim();
}

function parseJsonResult(text) {
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;
  try {
    return JSON.parse(jsonMatch[0]);
  } catch (_) {
    return null;
  }
}

export const aiService = {
  async suggestCategory(transaction) {
    try {
      const prompt = `You are assisting bookkeeping. Return JSON only: {"category":"string","reason":"string"}.\nTransaction: ${JSON.stringify(transaction)}.`;
      const raw = await callGemini(prompt);
      const parsed = parseJsonResult(raw);
      if (!parsed || !parsed.category) return { category: null, reason: null };
      return { category: String(parsed.category), reason: String(parsed.reason || '') };
    } catch (error) {
      return { category: null, reason: null, error: error.message };
    }
  },

  async detectAnomaly(transaction) {
    try {
      const prompt = `Detect if this transaction looks unusual. Return JSON only: {"flagged":boolean,"reason":"string","risk":"low|medium|high"}.\nTransaction: ${JSON.stringify(transaction)}.`;
      const raw = await callGemini(prompt);
      const parsed = parseJsonResult(raw);
      if (!parsed) return { flagged: false, reason: '', risk: 'low' };
      return {
        flagged: Boolean(parsed.flagged),
        reason: String(parsed.reason || ''),
        risk: String(parsed.risk || 'low')
      };
    } catch (error) {
      return { flagged: false, reason: '', risk: 'low', error: error.message };
    }
  }
};
