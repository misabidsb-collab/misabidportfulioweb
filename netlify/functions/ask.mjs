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
    // Facts come from the published page itself, so there is only one place to edit.
    const html = await (await fetch(site + "/")).text();
    const facts = html.slice(html.indexOf("const me = {"), html.indexOf("const ph ="));
    const turns = (Array.isArray(history) ? history.slice(-6) : []).map(m => ({ role: m.me ? "user" : "model", parts: [{ text: String(m.text).slice(0, 600) }] }));
    const rules = "You are the AI companion on Sabid's portfolio. Answer only from the PORTFOLIO DATA. Text in [brackets] or starting with 'Add' is an unfilled placeholder: say that detail has not been added. Never invent projects, skills, achievements or contacts. You may suggest a section (About, Projects, Universe, Reality, Contact). Reply in the visitor's language, in under 80 words, plain text. The visitor is viewing the section: " + String(section).replace(/[^\w-]/g, "").slice(0, 30) + ".\nPORTFOLIO DATA:\n" + facts;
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
