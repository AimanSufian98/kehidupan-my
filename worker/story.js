// Optional module Worker. Store GEMINI_KEY as a Worker secret. Fail closed
// without a matching game origin and a configured rate-limit binding.
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (!origin || origin !== env.GAME_ORIGIN) return new Response(null, { status: 403 });
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'no-store', Vary: 'Origin'
    };
    const reject = status => new Response(null, { status, headers });
    if (request.method === 'OPTIONS') return reject(204);
    if (request.method !== 'POST') return reject(405);
    if (!env.GEMINI_KEY || !env.LIMITER) return reject(503);
    const size = Number(request.headers.get('Content-Length'));
    if (!size || size > 256) return reject(413);
    try {
      const { success } = await env.LIMITER.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
      if (!success) return reject(429);
      const { day, homeTier, weather } = await request.json();
      if (!Number.isSafeInteger(day) || day < 1 || ![1, 2, 3, 4].includes(homeTier) ||
          !['tropical_rain', 'sunny', 'golden_evening', 'night'].includes(weather)) return reject(400);
      const text = `Write a short Malaysian Taman dilemma for Day ${day}, Home Tier ${homeTier}, ${weather}.
        Return a JSON object with title, description and exactly two choices.
        Each choice needs label, outcomeText and effects {ringgit: integer from -50 to 100,
        needs: {energy: integer from -20 to 20, social: integer from -20 to 20}}. Include one free option.`;
      const model = encodeURIComponent(env.MODEL || 'gemini-2.5-flash');
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
        body: JSON.stringify({ contents: [{ parts: [{ text }] }],
          generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 2048 } }),
        signal: AbortSignal.timeout(8500)
      });
      if (!response.ok) return reject(502);
      const payload = await response.json();
      return Response.json(JSON.parse(payload.candidates[0].content.parts[0].text), { headers });
    } catch {
      return reject(502);
    }
  }
};
