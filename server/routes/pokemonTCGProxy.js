import express from "express";

const router = express.Router();

const POKEMON_TCG_BASE = "https://api.pokemontcg.io/v2";

function getApiKey() {
  const key = String(
    process.env.POKEMONTCG_API_KEY ??
      process.env.POKEMON_TCG_API_KEY ??
      process.env.EXPO_POKEMON_TCG_API_KEY ??
      process.env.EXPO_POKEMONTCG_API_KEY ??
      ""
  ).trim();

  if (!key) {
    throw new Error("Missing POKEMONTCG_API_KEY on server.");
  }

  return key;
}

const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);
const ATTEMPTS = 5;
const TIMEOUT_MS = 20000;

// Card data barely changes, so successful responses are kept for a while. This both speeds things up
// and shields users from api.pokemontcg.io, which currently fails roughly every other request.
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const CACHE_MAX_BYTES = 60 * 1024 * 1024;
const cache = new Map(); // url -> { body, contentType, bytes, expiresAt }
let cacheBytes = 0;
const inFlight = new Map(); // url -> Promise<{ status, body, contentType }>

function cacheGet(url) {
  const entry = cache.get(url);
  if (!entry) return null;
  // Refresh recency (Map keeps insertion order → oldest first for eviction).
  cache.delete(url);
  cache.set(url, entry);
  return entry;
}

function cacheSet(url, body, contentType) {
  const bytes = Buffer.byteLength(body);
  if (bytes > CACHE_MAX_BYTES / 4) return;
  const previous = cache.get(url);
  if (previous) {
    cacheBytes -= previous.bytes;
    cache.delete(url);
  }
  cache.set(url, { body, contentType, bytes, expiresAt: Date.now() + CACHE_TTL_MS });
  cacheBytes += bytes;
  for (const [key, entry] of cache) {
    if (cacheBytes <= CACHE_MAX_BYTES) break;
    cache.delete(key);
    cacheBytes -= entry.bytes;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// api.pokemontcg.io intermittently answers 500/502 — retry those with a short backoff.
async function fetchWithRetry(url, headers) {
  let lastResult = null;
  let lastError = null;

  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
      const result = {
        status: response.status,
        body: await response.text(),
        contentType: response.headers.get("content-type") || "application/json",
      };
      if (response.ok || !RETRYABLE_STATUS.has(response.status)) return result;
      lastResult = result;
    } catch (error) {
      lastError = error;
    }
    if (attempt < ATTEMPTS) await sleep(250 * attempt);
  }

  if (lastResult) return lastResult;
  throw lastError ?? new Error("Pokemon TCG upstream failed.");
}

/** One upstream call per URL at a time; concurrent callers share it. */
function fetchShared(url, headers) {
  const pending = inFlight.get(url);
  if (pending) return pending;
  const promise = fetchWithRetry(url, headers).finally(() => inFlight.delete(url));
  inFlight.set(url, promise);
  return promise;
}

router.use(async (req, res) => {
  try {
    if (req.method !== "GET") {
      return res.status(405).json({
        title: "Method Not Allowed",
        details: "Only GET is supported.",
      });
    }

    const apiKey = getApiKey();
    const tail = req.originalUrl.slice(req.baseUrl.length);
    const url = `${POKEMON_TCG_BASE}${tail}`;

    const cached = cacheGet(url);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader("content-type", cached.contentType);
      res.setHeader("x-proxy-cache", "hit");
      return res.status(200).send(cached.body);
    }

    let result;
    try {
      result = await fetchShared(url, { Accept: "application/json", "X-Api-Key": apiKey });
    } catch (error) {
      result = null;
      if (!cached) throw error;
    }

    if (result && result.status >= 200 && result.status < 300) {
      cacheSet(url, result.body, result.contentType);
    } else if (cached) {
      // Upstream is down but we have an older copy — better than an error.
      res.setHeader("content-type", cached.contentType);
      res.setHeader("x-proxy-cache", "stale");
      return res.status(200).send(cached.body);
    }

    res.status(result.status);
    res.setHeader("content-type", result.contentType);
    res.setHeader("x-proxy-cache", "miss");
    res.send(result.body);
  } catch (error) {
    console.warn("[pokemontcg-proxy] Error:", error);
    res.status(502).json({
      title: "Proxy Error",
      details: String(error?.message ?? error),
    });
  }
});

export default router;
