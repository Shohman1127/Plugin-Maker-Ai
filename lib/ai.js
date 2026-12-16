// Talks to the site's own AI through any OpenAI-compatible /chat/completions endpoint.

const BASE = (process.env.AI_BASE_URL || "").replace(/\/+$/, "");
const KEY = process.env.AI_API_KEY || "";
const MODEL = process.env.AI_MODEL || "";
const MAX_TOKENS = Number(process.env.AI_MAX_TOKENS || 16000);
const DEFAULT_TEMPERATURE = Number(process.env.AI_TEMPERATURE ?? 0.2);
const TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || 15 * 60 * 1000);
const MAX_CONTINUATIONS = Number(process.env.AI_MAX_CONTINUATIONS || 4);

export const AI_INFO = { model: MODEL };
export const aiConfigured = () => Boolean(BASE && MODEL);

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); reject(signal.reason); }, { once: true });
  });

async function chatOnce(messages, { onDelta, signal, temperature }) {
  const headers = { "Content-Type": "application/json" };
  if (KEY) headers.Authorization = `Bearer ${KEY}`;
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers,
    signal,
    body: JSON.stringify({
      model: MODEL,
      messages,
      temperature: temperature ?? DEFAULT_TEMPERATURE,
      max_tokens: MAX_TOKENS,
      stream: true,
    }),
  });
  if (!res.ok) {
    const err = new Error(`AI server returned ${res.status}: ${(await res.text()).slice(0, 400)}`);
    err.status = res.status;
    throw err;
  }

  const type = res.headers.get("content-type") || "";
  if (!type.includes("text/event-stream")) {
    const data = await res.json();
    const choice = data.choices?.[0];
    const text = choice?.message?.content || "";
    if (text) onDelta?.(text);
    return { text, finish: choice?.finish_reason };
  }

  const decoder = new TextDecoder();
  let buf = "";
  let text = "";
  let finish = null;
  for await (const chunk of res.body) {
    buf += decoder.decode(chunk, { stream: true });
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const json = JSON.parse(payload);
        const choice = json.choices?.[0];
        const delta = choice?.delta?.content || "";
        if (delta) {
          text += delta;
          onDelta?.(delta);
        }
        if (choice?.finish_reason) finish = choice.finish_reason;
      } catch {
        // ignore keep-alive or malformed lines
      }
    }
  }
  return { text, finish };
}

async function chatWithRetry(messages, opts) {
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    let received = false;
    try {
      return await chatOnce(messages, {
        ...opts,
        onDelta: (d) => { received = true; opts.onDelta?.(d); },
      });
    } catch (err) {
      lastErr = err;
      if (opts.signal?.aborted || received) throw err;
      const retryable = !err.status || err.status === 429 || err.status >= 500;
      if (!retryable) throw err;
      await sleep([2000, 6000, 12000][attempt], opts.signal);
    }
  }
  throw lastErr;
}

// Calls the AI and automatically continues when the output hits the token limit.
export async function callAI(messages, { onDelta, signal, temperature } = {}) {
  const combined = AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)].filter(Boolean));
  let full = "";
  let msgs = messages;
  for (let i = 0; i <= MAX_CONTINUATIONS; i++) {
    const { text, finish } = await chatWithRetry(msgs, { onDelta, signal: combined, temperature });
    full += text;
    if (finish !== "length") break;
    msgs = [
      ...messages,
      { role: "assistant", content: full },
      { role: "user", content: "Your output was cut off. Continue exactly from the last character you wrote. Do not repeat anything and do not add commentary." },
    ];
  }
  return full.replace(/<think>[\s\S]*?<\/think>/g, "");
}
