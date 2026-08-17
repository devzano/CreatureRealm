import { absUrl, cleanKey, firstMatch, htmlToText } from "@/lib/palworld/palworldDB";

export type SurgeryItem = {
  id: string;
  name: string;
  rank: number;
  rankArrowIconUrl: string | null;
  weight: number | null;
  effectsText: string | null;
  tooltipText: string | null;
  implantName: string | null;
  implantSlug: string | null;
  implantIconUrl: string | null;
  source: string | null;
};

export type SurgeryIndex = {
  count: number | null;
  items: SurgeryItem[];
};

const SURGERY_URL = "https://paldb.cc/en/Pal_Surgery_Table";
const TTL_MS = 1000 * 60 * 10;

let cache: SurgeryIndex | null = null;
let cacheAt = 0;
let pending: Promise<SurgeryIndex> | null = null;

function now() {
  return Date.now();
}

function isFresh() {
  return cache != null && now() - cacheAt < TTL_MS;
}

function decodeHtmlEntities(s: string) {
  return String(s ?? "")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&#38;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&#60;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#62;/g, ">")
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—");
}

function normalizeText(value: unknown) {
  return cleanKey(htmlToText(decodeHtmlEntities(String(value ?? ""))));
}

function toIntOrNull(value: unknown): number | null {
  const n = Number(cleanKey(String(value ?? "")).replace(/,/g, ""));
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function normalizeSlug(href: string | null | undefined) {
  const raw = cleanKey(String(href ?? ""));
  if (!raw) return null;

  const noHash = raw.split("#")[0] ?? raw;
  const last = noHash.match(/(?:\/en\/)?([^/?#]+)$/i)?.[1] ?? noHash.replace(/^\/+/, "");

  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

function extractTabPaneHtml(src: string, paneId: string): string | null {
  const s = String(src ?? "");
  const start = s.search(new RegExp(`<div\\s+id=["']${paneId}["']`, "i"));
  if (start < 0) return null;

  const after = s.slice(start + 1);
  const next = after.search(/<div\s+id=["'][^"']+["']\s+class=["'][^"']*\btab-pane\b/i);
  if (next < 0) return s.slice(start);

  return s.slice(start, start + 1 + next);
}

function splitCols(html: string) {
  return String(html ?? "")
    .split(/<div class=["']col["']>/i)
    .slice(1)
    .map((chunk) => `<div class="col">${chunk}`);
}

function parseRank(colHtml: string) {
  const fromBanner = firstMatch(colHtml, /\bpassive_banner_rank-?([0-9]+)/i);
  const fromName = firstMatch(colHtml, /\bpassive-rank-?([0-9]+)/i);
  return toIntOrNull(fromBanner ?? fromName) ?? 0;
}

function parseName(colHtml: string) {
  const raw = firstMatch(
    colHtml,
    /<div\s+class=["'][^"']*\bpassive-rank-?\d+\b[^"']*["'][^>]*>\s*([^<]+?)\s*<\/div>/i
  );
  return raw ? normalizeText(raw) : null;
}

function parseRankArrowIconUrl(colHtml: string) {
  const img =
    firstMatch(colHtml, /<img\b[^>]*class=["'][^"']*\bpassive_img_rank\b[^"']*["'][^>]*>/i) ??
    firstMatch(colHtml, /<img\b[^>]*class='[^']*\bpassive_img_rank\b[^']*'[^>]*>/i);
  if (!img) return null;

  const src = firstMatch(img, /\bsrc=["']([^"']+)["']/i);
  return src ? absUrl(src) : null;
}

function parseTooltipText(colHtml: string) {
  const rankImg =
    firstMatch(colHtml, /<img\b[^>]*class=["'][^"']*\bpassive_img_rank\b[^"']*["'][^>]*>/i) ??
    firstMatch(colHtml, /<img\b[^>]*class='[^']*\bpassive_img_rank\b[^']*'[^>]*>/i);
  const raw =
    (rankImg ? firstMatch(rankImg, /\bdata-bs-title=["']([\s\S]*?)["']/i) : null) ??
    firstMatch(colHtml, /\bdata-bs-title=["']([\s\S]*?)["']/i);

  return raw ? normalizeText(raw.replace(/_/g, " ")) || null : null;
}

function parseSource(colHtml: string) {
  const icon =
    firstMatch(colHtml, /<i\b[^>]*class=["'][^"']*\bbanner-passive-desc\b[^"']*["'][^>]*>/i) ??
    firstMatch(colHtml, /<i\b[^>]*class='[^']*\bbanner-passive-desc\b[^']*'[^>]*>/i);
  const source = icon ? firstMatch(icon, /\bdata-bs-title=["']([^"']+)["']/i) : null;
  return source ? normalizeText(source) || null : null;
}

function parseEffectsText(colHtml: string) {
  const body =
    firstMatch(colHtml, /<div\s+class=["']p-2["'][^>]*>\s*<div>([\s\S]*?)<\/div>\s*<div>\s*<\/div>/i) ??
    firstMatch(colHtml, /<div\s+class=["']p-2["'][^>]*>([\s\S]*?)<\/div>\s*<\/div>/i);
  if (!body) return null;

  const text = normalizeText(body);
  return text || null;
}

function parseImplant(colHtml: string) {
  const anchors = Array.from(
    colHtml.matchAll(/<a\b[^>]*class=["'][^"']*\bitemname\b[^"']*["'][^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)
  );
  const anchor = anchors[anchors.length - 1];
  if (!anchor) {
    return { implantName: null, implantSlug: null, implantIconUrl: null };
  }

  const href = anchor[1] ?? "";
  const body = anchor[2] ?? "";
  const iconSrc = firstMatch(body, /<img\b[^>]*src=["']([^"']+)["']/i);
  const implantName = normalizeText(body) || null;

  return {
    implantName,
    implantSlug: normalizeSlug(href),
    implantIconUrl: iconSrc ? absUrl(iconSrc) : null,
  };
}

function parseWeight(tooltipText: string | null) {
  return toIntOrNull(tooltipText?.match(/\bWeight\s*([0-9][0-9,]*)\b/i)?.[1] ?? null);
}

export function parseSurgeryIndex(pageHtml: string): SurgeryIndex {
  const pane = extractTabPaneHtml(pageHtml, "Surgery");
  if (!pane) return { count: null, items: [] };

  const count = toIntOrNull(firstMatch(pane, /<h5[^>]*>\s*Surgery\s*\/\s*([0-9]+)\s*<\/h5>/i));
  const items: SurgeryItem[] = [];

  for (const [index, colHtml] of splitCols(pane).entries()) {
    const name = parseName(colHtml);
    if (!name) continue;

    const rank = parseRank(colHtml);
    const tooltipText = parseTooltipText(colHtml);
    const implant = parseImplant(colHtml);
    const id = implant.implantSlug ? `surgery-${implant.implantSlug}` : `surgery-${name}-${index}`;

    items.push({
      id,
      name,
      rank,
      rankArrowIconUrl: parseRankArrowIconUrl(colHtml),
      weight: parseWeight(tooltipText),
      effectsText: parseEffectsText(colHtml),
      tooltipText,
      source: parseSource(colHtml),
      ...implant,
    });
  }

  const deduped = Array.from(new Map(items.map((item) => [item.id, item])).values());
  deduped.sort((a, b) => {
    if (a.rank !== b.rank) return b.rank - a.rank;
    return a.name.localeCompare(b.name, "en", { sensitivity: "base" });
  });

  return { count, items: deduped };
}

export async function fetchSurgeryIndex(opts?: { force?: boolean }): Promise<SurgeryIndex> {
  if (!opts?.force && isFresh()) return cache!;
  if (!opts?.force && pending) return pending;

  pending = (async () => {
    const response = await fetch(SURGERY_URL, {
      method: "GET",
      headers: { accept: "text/html" },
    });
    if (!response.ok) throw new Error(`Failed to fetch ${SURGERY_URL}: ${response.status}`);

    const html = await response.text();
    const next = parseSurgeryIndex(html);
    cache = next;
    cacheAt = now();
    pending = null;
    return next;
  })().catch((error) => {
    pending = null;
    throw error;
  });

  return pending;
}
