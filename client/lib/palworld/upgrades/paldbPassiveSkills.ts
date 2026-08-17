// lib/palworld/paldbPassiveSkills.ts
//
// Passive Skills page parser (/en/Passive_Skills)
//
// Parses the #PalPassiveSkills tab-pane which is a grid of cards, not a table.
// Each card includes:
// - rank (from passive_banner_rankN / passive-rankN)
// - name
// - tooltip meta (Weight + tags like Pal/RarePal) from data-bs-title (HTML-escaped)
// - effects text from the card body
// - optional "only on these pals" icon links in the body
//
// Depends on your existing primitives from palworldDB:
//   absUrl, cleanKey, firstMatch, htmlToText
//

import { absUrl, cleanKey, firstMatch, htmlToText } from "@/lib/palworld/palworldDB";

// -----------------------------
// Types
// -----------------------------

export type PassiveSkillTag = "Pal" | "RarePal" | "World Tree" | "Mutation" | "Unknown";

export type PassiveSkillPalRef = {
  slug: string;
  iconUrl: string | null;
};

export type PassiveSkillRow = {
  name: string;
  rank: number; // 1..4 (or 0 if unknown)
  rankArrowIconUrl: string | null;

  weight: number | null;
  tags: PassiveSkillTag[];

  // Main text in the card body (includes +/-% lines, notes, etc)
  effectsText: string | null;

  // Tooltip text (decoded + htmlToText). Sometimes includes extra effect lines.
  tooltipText: string | null;

  // Pals shown as small icons in the card body (Legend, etc)
  pals: PassiveSkillPalRef[];
};

export type PassiveSkillIndex = {
  count: number | null; // from the "<small>92</small>" header if present
  items: PassiveSkillRow[];
};

// -----------------------------
// Small helpers
// -----------------------------

function decodeHtmlEntities(s: string) {
  // keep it simple + consistent with your other parsers
  return String(s ?? "")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;/g, "’")
    .replace(/&lsquo;/g, "‘")
    .replace(/&rdquo;/g, "”")
    .replace(/&ldquo;/g, "“")
    .replace(/&amp;/g, "&")
    .replace(/&#38;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&#60;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#62;/g, ">")
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(String(hex), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#([0-9]+);/g, (_, num) => {
      const code = Number.parseInt(String(num), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    });
}

function normalizeTooltipText(s: string) {
  return String(s ?? "")
    // collapse extra whitespace that can result
    .replace(/\s+/g, " ")
    .trim();
}

function stripNoisyAttributes(html: string) {
  return String(html ?? "")
    .replace(/\sdata-bs-title="[^"]*"/gi, "")
    .replace(/\sdata-bs-title='[^']*'/gi, "")
    .replace(/\sdata-hover="[^"]*"/gi, "")
    .replace(/\sdata-hover='[^']*'/gi, "")
    .replace(/\stitle="[^"]*"/gi, "")
    .replace(/\stitle='[^']*'/gi, "");
}

function cleanVisibleEffectText(bodyHtml: string) {
  const normalizedHtml = stripNoisyAttributes(decodeHtmlEntities(bodyHtml))
    .replace(/<NumBlue_\d+>/gi, " ")
    .replace(/<\/>/g, " ")
    .replace(/<\/a>/gi, "</span>");

  return cleanKey(htmlToText(normalizedHtml).replace(/\n{2,}/g, "\n"));
}

function humanizePassiveStatName(value: string) {
  const raw = String(value ?? "").trim();
  const withoutScope = raw.replace(/\s*\((?:ToSelf|None|ToTrainer|ToPal)\)\s*/gi, " ").trim();

  const overrides: Array<[RegExp, string]> = [
    [/^FullStomatch[_\s]+Decrease$/i, "Hunger"],
    [/^Sanity[_\s]+Decrease$/i, "SAN loss"],
    [/^MoveSpeed$/i, "Movement Speed"],
    [/^WorkSpeed$/i, "Work Speed"],
    [/^LifeSteal$/i, "Life Steal"],
    [/^RideJumpCount[_\s]+Increase$/i, "Mounted Jump Count"],
    [/^DropItem[_\s]+Boost$/i, "Drop Items"],
    [/^ElementBoost[_\s]+(.+)$/i, "$1 attack damage"],
    [/^ElementResist[_\s]+(.+)$/i, "$1 resistance"],
    [/^WorkSuitabilityAdd[_\s]+Rank[_\s]+(.+)$/i, "$1 Work Suitability"],
  ];

  for (const [pattern, replacement] of overrides) {
    if (pattern.test(withoutScope)) {
      return cleanKey(withoutScope.replace(pattern, replacement).replace(/_/g, " "));
    }
  }

  return cleanKey(
    withoutScope
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/_/g, " ")
  );
}

function cleanTooltipEffectText(tooltipText: string | null) {
  const source = String(tooltipText ?? "").trim();
  if (!source) return null;

  const normalized = source
    .replace(/\bWorldTreeDecayImmunity\s*[+-]?\d+(?:\.\d+)?%?\s*\([^)]*\)/gi, "")
    .replace(/\bWeight\s+[0-9][0-9,]*\b/gi, "")
    .replace(/\bRarePal\b|\bWorld Tree\b|\bMutation\b|\bPal\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return null;

  const effectMatches = Array.from(
    normalized.matchAll(/([A-Za-z][A-Za-z0-9_]*(?:\s*\([^)]*\))?)\s*([+-]?\d+(?:\.\d+)?%?)/g)
  );

  if (!effectMatches.length) {
    return cleanKey(normalized.replace(/_/g, " ")) || null;
  }

  const lines = effectMatches
    .map((match) => {
      const label = humanizePassiveStatName(match[1] ?? "");
      const amount = cleanKey(match[2] ?? "");
      return label && amount ? `${label} ${amount}` : "";
    })
    .filter(Boolean);

  return lines.length ? lines.join("\n") : null;
}

function toIntOrNull(v: string | null | undefined): number | null {
  const s = cleanKey(String(v ?? ""));
  if (!s) return null;
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function extractTabPaneHtml(src: string, paneId: string): string | null {
  // Slice between sibling tab-panes (same strategy you used for Mounts)
  const startNeedle = `<div id="${paneId}"`;
  const s = String(src ?? "");
  const startIdx = s.indexOf(startNeedle);
  if (startIdx < 0) return null;

  const after = s.slice(startIdx + startNeedle.length);
  const nextIdxRel = after.search(/<div\s+id="[^"]+"\s+class="tab-pane\b/i);

  if (nextIdxRel < 0) {
    const endIdx = s.indexOf(`</div class="tab-content">`, startIdx);
    return endIdx >= 0 ? s.slice(startIdx, endIdx) : s.slice(startIdx);
  }

  const endIdx = startIdx + startNeedle.length + nextIdxRel;
  return s.slice(startIdx, endIdx);
}

function splitCols(gridHtml: string): string[] {
  const s = String(gridHtml ?? "");
  if (!s) return [];
  // Safe-ish split: each skill is in <div class="col"> ... </div>
  // We'll keep the chunk raw until the next <div class="col">
  return s.split(/<div\s+class=["']col["']>/i).slice(1).map((chunk) => `<div class="col">${chunk}`);
}

function extractCardBodyHtml(colHtml: string): string | null {
  const match = colHtml.match(/<div\s+class=["'][^"']*\bp-2\b[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*<\/div>\s*<\/div>/i);
  if (match?.[1]) return match[1];

  return firstMatch(colHtml, /<div\s+class=["'][^"']*\bp-2\b[^"']*["'][^>]*>([\s\S]*)/i);
}

function parseRank(colHtml: string): number {
  const m = colHtml.match(/\bpassive_banner_rank-?([0-9]+)/i);
  const n = Number(m?.[1] ?? "");
  return Number.isFinite(n) ? n : 0;
}

function parseName(colHtml: string, rank: number): string | null {
  const re = new RegExp(
    `<div\\s+class="[^"]*\\bpassive-rank-?${rank}\\b[^"]*"[^>]*>\\s*([^<]+?)\\s*<\\/div>`,
    "i"
  );
  return cleanKey(firstMatch(colHtml, re) ?? "") || null;
}

function parseNameAnyRank(colHtml: string): string | null {
  // Try to grab any passive-rankX / passive-rank-X
  const raw =
    firstMatch(colHtml, /<div\s+class="[^"]*\bpassive-rank-?\d+\b[^"]*"[^>]*>\s*([^<]+?)\s*<\/div>/i) ?? null;
  return raw ? cleanKey(raw) : null;
}

function parseRankArrowIconUrl(colHtml: string): string | null {
  const src =
    firstMatch(colHtml, /<img\b[^>]*class="[^"]*\bpassive_img_rank\b[^"]*"[^>]*\bsrc="([^"]+)"/i) ??
    firstMatch(colHtml, /<img\b[^>]*class='[^']*\bpassive_img_rank\b[^']*'[^>]*\bsrc='([^']+)'/i) ??
    null;
  return src ? absUrl(src) : null;
}

function parseTooltipText(colHtml: string): string | null {
  const rawTitles = [
    ...Array.from(colHtml.matchAll(/\bdata-bs-title="([\s\S]*?)"/gi)).map((m) => m[1] ?? ""),
    ...Array.from(colHtml.matchAll(/\bdata-bs-title='([\s\S]*?)'/gi)).map((m) => m[1] ?? ""),
  ].filter(Boolean);

  if (!rawTitles.length) return null;

  const titles = rawTitles
    .map((raw) => {
      const decoded = decodeHtmlEntities(raw);
      const plain = htmlToText(decoded);
      return cleanKey(normalizeTooltipText(plain));
    })
    .filter(Boolean);

  if (!titles.length) return null;

  const effectLike = titles.find((txt) => /\bWeight\s*[0-9]/i.test(txt));
  if (effectLike) return effectLike;

  return (
    titles.find((txt) =>
      /Attack|Defense|Work|Speed|Health|Hunger|damage|MoveSpeed|Mounted|ElementBoost|Stomach|Stomatch|Nocturnal|LifeSteal|Sanity/i.test(
        txt
      )
    ) ??
    titles[0] ??
    null
  );
}

function parseWeightAndTags(
  tooltipText: string | null,
  colHtml: string
): { weight: number | null; tags: PassiveSkillTag[]; } {
  const source = `${tooltipText ?? ""} ${htmlToText(stripNoisyAttributes(colHtml))}`;
  const rawHtml = String(colHtml ?? "");
  if (!source.trim()) return { weight: null, tags: [] };

  const weight = toIntOrNull(source.match(/\bWeight\s*([0-9][0-9,]*)\b/i)?.[1] ?? null);

  const tags: PassiveSkillTag[] = [];
  // PalDB tooltip typically includes "Pal" or "RarePal"
  if (/\bRarePal\b/i.test(source)) tags.push("RarePal");
  if (/\bPal\b/i.test(source)) tags.push("Pal");
  if (/World_Tree_Passive_Skills|World Tree/i.test(`${source} ${rawHtml}`)) tags.push("World Tree");
  if (/Mutation|T_icon_enemy_Mutant/i.test(`${source} ${rawHtml}`)) tags.push("Mutation");

  return { weight, tags: Array.from(new Set(tags)) };
}

function parsePalsFromBody(bodyHtml: string): PassiveSkillPalRef[] {
  const s = String(bodyHtml ?? "");
  if (!s) return [];

  // Match anchors that contain an <img ... size32 ... src="...">
  const matches = Array.from(
    s.matchAll(
      /<a\b[^>]*\bhref="([^"]+)"[^>]*>\s*<img\b[^>]*\bsrc="([^"]+)"[^>]*\bsize32\b[^>]*>\s*<\/a>/gi
    )
  );

  const out: PassiveSkillPalRef[] = [];
  for (const m of matches) {
    const href = cleanKey(m[1] ?? "");
    const img = cleanKey(m[2] ?? "");
    if (!href) continue;

    // Pal pages here are like href="Paladius" (no /en/)
    out.push({
      slug: href,
      iconUrl: img ? absUrl(img) : null,
    });
  }

  // dedupe by slug, keep first
  const map = new Map<string, PassiveSkillPalRef>();
  for (const p of out) if (!map.has(p.slug)) map.set(p.slug, p);
  return Array.from(map.values());
}

function rankSortKey(rank: number) {
  // Unknown rank (0) goes last
  const r = Number(rank);
  if (!Number.isFinite(r) || r <= 0) return 999;
  return r;
}

// -----------------------------
// Main parse
// -----------------------------

export function parsePassiveSkillIndex(pageHtml: string): PassiveSkillIndex {
  const pane = extractTabPaneHtml(pageHtml, "PalPassiveSkills");
  if (!pane) return { count: null, items: [] };

  const count = toIntOrNull(
    firstMatch(pane, /Pal Passive Skills\s*\/\s*([0-9][0-9,]*)/i) ??
      firstMatch(pane, /<h2>\s*Pal Passive Skills[\s\S]*?<small>\s*([0-9]+)\s*<\/small>/i)
  );

  const cols = splitCols(pane);
  const items: PassiveSkillRow[] = [];

  for (const colHtml of cols) {
    const rank = parseRank(colHtml);
    const name = parseName(colHtml, rank) ?? parseNameAnyRank(colHtml);
    if (!name) continue;

    const rankArrowIconUrl = parseRankArrowIconUrl(colHtml);
    const tooltipText = parseTooltipText(colHtml);
    const { weight, tags } = parseWeightAndTags(tooltipText, colHtml);

    const bodyHtml = extractCardBodyHtml(colHtml) ?? "";
    const effectsText = cleanVisibleEffectText(bodyHtml) || cleanTooltipEffectText(tooltipText);

    const pals = parsePalsFromBody(bodyHtml);

    items.push({
      name,
      rank,
      rankArrowIconUrl,
      weight,
      tags,
      effectsText,
      tooltipText,
      pals,
    });
  }

  // dedupe by name (keep first)
  const map = new Map<string, PassiveSkillRow>();
  for (const it of items) if (!map.has(it.name)) map.set(it.name, it);

  const deduped = Array.from(map.values());

  deduped.sort((a, b) => {
    const ra = rankSortKey(a.rank);
    const rb = rankSortKey(b.rank);
    if (ra !== rb) return ra - rb;

    // deterministic within each rank
    return String(a.name).localeCompare(String(b.name), "en", { sensitivity: "base" });
  });

  return { count, items: deduped };
}

// -----------------------------
// Fetch
// -----------------------------

export async function fetchPassiveSkillIndex(): Promise<PassiveSkillIndex> {
  const url = absUrl("/en/Passive_Skills");
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetchPassiveSkillIndex failed: ${res.status} ${res.statusText}`);
  const html = await res.text();
  return parsePassiveSkillIndex(html);
}
