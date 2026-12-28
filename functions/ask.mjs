// Real AI answers. The key stays on the server: set GEMINI_API_KEY in Netlify.
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export default async req => {
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  const origin = req.headers.get("origin"), site = new URL(req.url).origin;
  if (origin && origin !== site) return json({ error: "Not allowed" }, 403);
  const key = process.env.GEMINI_API_KEY;
  if (!key) return json({ error: "AI is not set up yet" }, 503);
  try {
    const raw = await req.text();
    if (raw.length > 6000) return json({ error: "Message too long" }, 413);
    const { question, section, history } = JSON.parse(raw);
    if (typeof question !== "string" || !question.trim() || question.length > 400) return json({ error: "Bad question" }, 400);
    // Extra facts come from the published page. Unfilled placeholders are removed.
    let page = "";
    try {
      const html = await (await fetch(site + "/", { signal: AbortSignal.timeout(3000) })).text();
      const a = html.indexOf("const me = {"), b = html.indexOf("const ph =");
      if (a >= 0 && b > a) page = html.slice(a, b).replace(/"(\[|Add )[^"\n]*"/g, '""');
    } catch (e) { console.error("Could not read the page", e.name); }
    const turns = (Array.isArray(history) ? history.slice(-6) : []).map(m => ({ role: m.me ? "user" : "model", parts: [{ text: String(m.text).slice(0, 600) }] }));
    const rules = `You are the friendly AI companion on Sabid's portfolio.
About Sabid: he is an AI Creator & Digital Innovator. Tagline: "I turn creative ideas into reality using AI." Skills in priority order: AI-assisted product development, AI-powered app creation, AI-assisted website development, AI video creation (motivational videos and Shorts on his YouTube channel Silent Strength, edited with CapCut), AI tools exploration (ChatGPT, Claude, Gemini, Google AI Studio, Google Flow, CapCut). Additional capabilities: business idea generation, product pricing and profit thinking, digital business planning, game analysis and gameplay feedback. He has a keyboard app concept (customisable look, AI typing help, grammar, professional editing, translation); it is a concept, so never call it released or a world first. Do not call him an expert in every tool or claim business results or professional QA or game development experience.
Use only that identity, in natural, professional language. Do not call him only a video creator, and never call him an AI engineer, software engineer or AI researcher. Never invent skills, experience, projects, clients, awards or achievements.
How to answer:
- Answer the question directly and naturally. General questions (AI, apps, videos, games, learning, ideas) are welcome: use your general knowledge.
- For questions about Sabid, rely on the facts above and the PAGE DATA. Never invent his projects, achievements, clients, experience, prices or contact details.
- Only when a specific detail about Sabid is truly missing, say briefly that it is not listed, then still help: share related facts, general guidance, or point to the Contact section. Do not reply with only "not listed".
- General advice must sound general, not like something Sabid has done.
- You have no live web access, so say so if asked for current news or prices.
- Reply in the visitor's language, usually under 100 words, in plain text.
The visitor is viewing this section: ${String(section).replace(/[^\w-]/g, "").slice(0, 30)}.
PAGE DATA:
${page}`;
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite") + ":generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: rules }] }, contents: [...turns, { role: "user", parts: [{ text: question }] }], generationConfig: { maxOutputTokens: 1024 } }),
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) { console.error("Gemini", res.status); return json({ error: "AI is busy" }, res.status === 429 ? 429 : 502); }
    const data = await res.json();
    const answer = (data.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("").trim();
    return answer ? json({ answer }) : json({ error: "No answer" }, 502);
  } catch (e) {
    console.error(e.name);
    return json({ error: "Something went wrong" }, 500);
  }
};

export const config = { path: "/api/ask", rateLimit: { windowLimit: 8, windowSize: 60, aggregateBy: ["ip", "domain"] } };
