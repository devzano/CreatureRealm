import { absUrl, cleanKey, firstMatch, htmlToText } from "@/lib/palworld/palworldDB";

export type StatuePowerAbilityItem = {
  id: string;
  ability: string;
  effect: string;
  bonus: string;
  requiredText: string;
  effigyName: string;
  effigySlug: string | null;
  iconUrl: string | null;
};

export type StatuePowerIndex = {
  count: number | null;
  note: string;
  items: StatuePowerAbilityItem[];
};

const STATUE_POWER_URL = "https://paldb.cc/en/Statue_of_Power";
const TTL_MS = 1000 * 60 * 10;

let cache: StatuePowerIndex | null = null;
let cacheAt = 0;
let pending: Promise<StatuePowerIndex> | null = null;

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

function safeText(value: unknown) {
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

function splitTableRows(html: string) {
  return Array.from(String(html ?? "").matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)).map((match) => match[1] ?? "");
}

function splitCells(rowHtml: string) {
  return Array.from(String(rowHtml ?? "").matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)).map((match) => match[1] ?? "");
}

function parseAbilityCell(cellHtml: string) {
  const anchor =
    firstMatch(cellHtml, /<a\b[^>]*class=["'][^"']*\bitemname\b[^"']*["'][^>]*>([\s\S]*?)<\/a>/i) ??
    "";
  const effigyName = safeText(anchor) || "Pal Effigy";
  const href = firstMatch(cellHtml, /<a\b[^>]*href=["']([^"']+)["']/i);

  const ability = safeText(cellHtml.replace(/<div>[\s\S]*?<\/div>/gi, "")) || effigyName;

  return {
    ability,
    effigyName,
    effigySlug: normalizeSlug(href),
  };
}

export function parseStatuePowerIndex(pageHtml: string): StatuePowerIndex {
  const pane = extractTabPaneHtml(pageHtml, "EnhancePlayerAbility");
  if (!pane) return { count: null, note: "", items: [] };

  const count = toIntOrNull(firstMatch(pane, /Enhance\s+Player\s+Ability\s*\/\s*([0-9]+)/i));
  const note = safeText(firstMatch(pane, /<\/h5>\s*<div[^>]*>\s*([\s\S]*?)<div\s+class=["']table-responsive/i)) ||
    "Offer Pal Effigies to enhance the player's stats.";

  const items: StatuePowerAbilityItem[] = [];

  for (const [index, rowHtml] of splitTableRows(pane).entries()) {
    const cells = splitCells(rowHtml);
    if (cells.length < 5) continue;

    const iconUrl = firstMatch(cells[0], /<img\b[^>]*src=["']([^"']+)["']/i);
    const ability = parseAbilityCell(cells[1]);
    const effect = safeText(cells[2]);
    const bonus = safeText(cells[3]);
    const requiredText = safeText(cells[4]);

    if (!ability.ability || !effect) continue;

    const id = ability.effigySlug ? `statue-power-${ability.effigySlug}` : `statue-power-${ability.ability}-${index}`;

    items.push({
      id,
      ability: ability.ability,
      effect,
      bonus,
      requiredText,
      effigyName: ability.effigyName,
      effigySlug: ability.effigySlug,
      iconUrl: iconUrl ? absUrl(iconUrl) : null,
    });
  }

  return {
    count,
    note,
    items: Array.from(new Map(items.map((item) => [item.id, item])).values()),
  };
}

export async function fetchStatuePowerIndex(opts?: { force?: boolean }): Promise<StatuePowerIndex> {
  if (!opts?.force && isFresh()) return cache!;
  if (!opts?.force && pending) return pending;

  pending = (async () => {
    const response = await fetch(STATUE_POWER_URL, {
      method: "GET",
      headers: { accept: "text/html" },
    });
    if (!response.ok) throw new Error(`Failed to fetch ${STATUE_POWER_URL}: ${response.status}`);

    const html = await response.text();
    const next = parseStatuePowerIndex(html);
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
