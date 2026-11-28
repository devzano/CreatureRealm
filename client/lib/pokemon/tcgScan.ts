// lib/pokemon/tcgScan.ts
// Turns the text read off a photographed Pokémon card into card matches from the TCG API.
// The text itself is read on-device (expo-text-extractor → Apple Vision / ML Kit).
import { searchPokemonTCGCards, type PokemonTCGCard } from "@/lib/pokemon/tcg";

export type ParsedCardScan = {
  /** Likely card names, best first (e.g. "Charizard ex"). */
  nameCandidates: string[];
  /** Collector number as the API stores it ("4", "199", "TG05"). */
  number: string | null;
  /** Printed set size from "199/165" (165), when the card shows one. */
  printedTotal: number | null;
};

export type CardScanResult = {
  parsed: ParsedCardScan;
  /** Best match first. */
  matches: PokemonTCGCard[];
  /** True when exactly one match fits both the number and the name. */
  confident: boolean;
};

// Words that appear on cards but are never the card's name.
const NOT_A_NAME = new Set([
  "basic", "stage", "stage 1", "stage 2", "stage1", "stage2", "restored", "mega", "level-up", "break",
  "pokemon", "pokémon", "trainer", "item", "supporter", "stadium", "tool", "pokemon tool", "energy",
  "special energy", "basic energy", "ability", "poke-power", "poké-power", "poke-body", "poké-body",
  "weakness", "resistance", "retreat", "retreat cost", "hp", "tera", "ace spec", "rule", "evolves from",
  "put", "illus", "nintendo", "creatures", "game freak", "lv", "lv.", "radiant", "prism star",
]);

const NAME_SUFFIX = /\s+(ex|EX|GX|V|VMAX|VSTAR|V-UNION|LV\.?\s*X|BREAK|δ|Prime|LEGEND|◇|☆)$/;

function stripAccents(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function normalizeName(value: string) {
  return stripAccents(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Fix the usual OCR digit mix-ups inside something we already know is a number. */
function ocrDigits(value: string) {
  return value.replace(/[Oo]/g, "0").replace(/[Il|]/g, "1").replace(/S/g, "5");
}

function parseCollectorNumber(lines: string[]): { number: string | null; printedTotal: number | null } {
  // "199/165", "005/195", "TG05/TG30", "GG44/GG70", "SV107/SV122" — usually near the bottom.
  const slash = /(?:^|[^A-Za-z0-9])([A-Z]{0,3}[0-9OoIl|]{1,3}[a-z]?)\s*\/\s*([A-Z]{0,3}[0-9OoIl|S]{1,3})(?![0-9])/;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const m = slash.exec(lines[i]!);
    if (!m) continue;

    // "OO1" is a misread "001", not a prefix; real prefixes are TG, GG, SV, RC, H…
    const letters = /^[A-Z]+/.exec(m[1]!)?.[0] ?? "";
    const prefix = /^[OIl]+$/.test(letters) ? "" : letters;
    const rawNumber = ocrDigits(m[1]!.slice(prefix.length));
    const rawTotal = ocrDigits(m[2]!.replace(/^[A-Z]+/, ""));
    const totalNum = Number(rawTotal);
    if (!rawNumber || !Number.isFinite(totalNum) || totalNum <= 0) continue;

    // The API stores plain numbers without leading zeros ("5"), prefixed ones as printed ("TG05").
    const number = prefix ? `${prefix}${rawNumber}` : String(Number(rawNumber.replace(/[a-z]$/, ""))) + (/[a-z]$/.exec(rawNumber)?.[0] ?? "");
    return { number, printedTotal: totalNum };
  }
  return { number: null, printedTotal: null };
}

function parseNameCandidates(lines: string[]): string[] {
  const out: string[] = [];
  for (const raw of lines.slice(0, 12)) {
    if (/\d\s*\/\s*[A-Z]{0,3}[0-9O]/.test(raw)) continue; // the collector-number line
    // Drop HP figures and stray symbols: "Charizard ex 330 HP" → "Charizard ex"
    const line = raw
      .replace(/\b(HP|PV|KP)\s*\d{2,3}\b/gi, "")
      .replace(/\b\d{2,3}\s*(HP|PV|KP)\b/gi, "")
      .replace(/[^\p{L}\p{N}\s'.\-δ♀♂]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (line.length < 3 || line.length > 28) continue;
    const letters = line.replace(/[^\p{L}]/gu, "").length;
    if (letters < 3 || letters < line.replace(/\s/g, "").length * 0.6) continue;
    const lower = normalizeName(line);
    if (NOT_A_NAME.has(lower) || [...NOT_A_NAME].some((w) => lower.startsWith(`${w} `) && w.length > 3)) continue;
    if (/^(evolves|put |once during|when you|attach|flip|discard|search|draw)/i.test(line)) continue;
    // Attack lines end in damage ("Brave Wing 60", "Fire Spin 100+")
    if (/\s\d{2,3}\s*[+×x-]?$/.test(line)) continue;
    if (!out.some((existing) => normalizeName(existing) === lower)) out.push(line);
    if (out.length >= 4) break;
  }
  return out;
}

export function parseCardText(lines: string[]): ParsedCardScan {
  const cleaned = lines.map((l) => String(l ?? "").trim()).filter(Boolean);
  const { number, printedTotal } = parseCollectorNumber(cleaned);
  return { nameCandidates: parseNameCandidates(cleaned), number, printedTotal };
}

/** 0–1: how well a card's name matches what we read. */
function nameScore(cardName: string, candidates: string[]): number {
  const card = normalizeName(cardName);
  let best = 0;
  for (const candidate of candidates) {
    const read = normalizeName(candidate);
    if (!read) continue;
    if (card === read) return 1;
    if (card.includes(read) || read.includes(card)) best = Math.max(best, 0.85);
    const cardTokens = new Set(card.split(" "));
    const overlap = read.split(" ").filter((t) => t.length > 2 && cardTokens.has(t)).length;
    if (overlap) best = Math.max(best, 0.5 + 0.1 * overlap);
  }
  return best;
}

/** The searchable core of a name: "Charizard ex" → "Charizard". */
function baseName(name: string) {
  return name.replace(NAME_SUFFIX, "").replace(/["\\]/g, "").trim();
}

function newestFirst(a: PokemonTCGCard, b: PokemonTCGCard) {
  return String(b.set?.releaseDate ?? "").localeCompare(String(a.set?.releaseDate ?? ""));
}

function dedupe(cards: PokemonTCGCard[]) {
  const seen = new Set<string>();
  return cards.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}

/**
 * Find the printed card(s) a scan could be. Tries the collector number first
 * (it pins down the set), then falls back to the name.
 */
export async function findCardMatches(parsed: ParsedCardScan): Promise<CardScanResult> {
  const { nameCandidates, number, printedTotal } = parsed;
  const primaryName = nameCandidates[0] ? baseName(nameCandidates[0]) : "";
  let matches: PokemonTCGCard[] = [];

  if (number && printedTotal) {
    matches = await searchPokemonTCGCards(`number:"${number}" set.printedTotal:${printedTotal}`, { pageSize: 40 });
    if (!matches.length) {
      matches = await searchPokemonTCGCards(`number:"${number}" set.total:${printedTotal}`, { pageSize: 40 });
    }
  }

  if (!matches.length && number && primaryName) {
    matches = await searchPokemonTCGCards(`name:"${primaryName}*" number:"${number}"`, { pageSize: 40 });
  }

  if (!matches.length && primaryName) {
    matches = await searchPokemonTCGCards(`name:"${primaryName}"`, { pageSize: 60, orderBy: "-set.releaseDate" });
    if (!matches.length) {
      matches = await searchPokemonTCGCards(`name:"${primaryName}*"`, { pageSize: 60, orderBy: "-set.releaseDate" });
    }
  }

  matches = dedupe(matches);

  if (nameCandidates.length) {
    const scored = matches.map((card) => ({ card, score: nameScore(card.name, nameCandidates) }));
    // When the number gave several sets, drop the ones whose name clearly doesn't match.
    const strong = scored.filter((s) => s.score >= 0.5);
    const pool = strong.length ? strong : scored;
    pool.sort((a, b) => b.score - a.score || newestFirst(a.card, b.card));
    matches = pool.map((s) => s.card);
    const top = pool[0];
    const confident = !!top && !!number && top.score >= 0.85 && pool.filter((s) => s.score >= 0.85).length === 1;
    return { parsed, matches, confident };
  }

  matches.sort(newestFirst);
  return { parsed, matches, confident: matches.length === 1 && !!number };
}

/** Manual search from the scanner's "Fix details" form. */
export function findCardMatchesManual(name: string, numberText: string): Promise<CardScanResult> {
  const parsedNumber = parseCollectorNumber([numberText.includes("/") ? numberText : `${numberText}/999`]);
  const hasTotal = numberText.includes("/");
  return findCardMatches({
    nameCandidates: name.trim() ? [name.trim()] : [],
    number: numberText.trim() ? parsedNumber.number ?? numberText.trim() : null,
    printedTotal: hasTotal ? parsedNumber.printedTotal : null,
  });
}
