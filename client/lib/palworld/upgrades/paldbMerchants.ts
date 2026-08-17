// lib/palworld/upgrades/paldbMerchants.ts
//
// Parses current PalDB merchant pages into structured rows for the Upgrades dashboard.
// PalDB no longer exposes one aggregate /Merchant table, so this fetches each merchant page.

import { absUrl, cleanKey, firstMatch, htmlToText } from "@/lib/palworld/palworldDB";

export type MerchantOfferType = "item" | "pal";

export type MerchantOfferRow = {
  merchantName: string;
  merchantCount: number | null;
  merchantSlug?: string;

  shopId: string;
  shopName?: string;
  shopLocation?: string | null;
  levelRange?: string | null;
  offerType?: MerchantOfferType;

  itemName: string;
  itemSlug: string;
  iconUrl: string | null;
  hoverRef: string | null;
  quantity: number | null;
  quantityText?: string | null;
  stock: number | null;

  price: number | null;
  currencyName?: string | null;
  currencySlug?: string | null;
  currencyIconUrl?: string | null;
  currencyHoverRef?: string | null;
  currencyQuantity?: number | null;
  currencyQuantityText?: string | null;
};

export type MerchantBlock = {
  merchantName: string;
  merchantCount: number | null;
  merchantSlug?: string;
  shopId?: string;
  shopName?: string;
  shopLocation?: string | null;
  levelRange?: string | null;
  offers: MerchantOfferRow[];
};

type MerchantPageDescriptor = {
  slug: string;
  merchantName: string;
  offerType: MerchantOfferType;
};

const MERCHANT_BASE_URL = "https://paldb.cc/en";

const MERCHANT_PAGES: MerchantPageDescriptor[] = [
  { slug: "Pal_Merchant", merchantName: "Pal Merchant", offerType: "pal" },
  { slug: "Black_Marketeer", merchantName: "Black Marketeer", offerType: "pal" },
  { slug: "Wandering_Merchant", merchantName: "Wandering Merchant", offerType: "item" },
  { slug: "Caravan_Merchant", merchantName: "Caravan Merchant", offerType: "item" },
  { slug: "Medal_Merchant", merchantName: "Medal Merchant", offerType: "item" },
  { slug: "Bounty_Merchant", merchantName: "Bounty Merchant", offerType: "item" },
  { slug: "Arena_Merchant", merchantName: "Arena Merchant", offerType: "item" },
];

function safeStr(v: unknown): string {
  return cleanKey(String(v ?? ""));
}

function safeNum(v: unknown): number | null {
  const s = safeStr(v);
  if (!s) return null;

  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

function parseLeadingNumber(v: unknown): number | null {
  const s = safeStr(v).replace(/,/g, "");
  const m = s.match(/^([0-9]+(?:\.[0-9]+)?)/);
  if (!m) return null;

  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

function parseHeader(headerHtml: string, fallbackName = "Merchant"): { name: string; count: number | null } {
  const text = safeStr(htmlToText(headerHtml ?? ""));
  const m = text.match(/^(.+?)(?:\s*\/\s*(\d+))?\s*$/);
  if (!m) return { name: text || fallbackName, count: null };

  return {
    name: safeStr(m[1]) || fallbackName,
    count: m[2] ? safeNum(m[2]) : null,
  };
}

function prettyShopId(name: string): string {
  return safeStr(name)
    .replace(/\s+Shop$/i, "")
    .replace(/\s+/g, "_");
}

function displayShopName(name: string, descriptor: MerchantPageDescriptor): string {
  let s = safeStr(name)
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+Shop$/i, "")
    .replace(/\s+00$/i, "")
    .replace(/\s+0([1-9])$/i, " $1")
    .trim();

  if (descriptor.merchantName === "Pal Merchant") {
    s = s.replace(/^Black Marketeer\s+/i, "").trim();
  } else if (descriptor.merchantName === "Black Marketeer") {
    s = s.replace(/^Black Marketeer\s+/i, "").trim();
  }

  return s || descriptor.merchantName;
}

function extractTabPane(html: string, id: string): string | null {
  const startRe = new RegExp(`<div\\s+id=["']${id}["'][^>]*class=["'][^"']*\\btab-pane\\b[^"']*["'][^>]*>`, "i");
  const start = html.search(startRe);
  if (start < 0) return null;

  const rest = html.slice(start);
  const next = rest.slice(1).search(/<div\s+id=["'][^"']+["'][^>]*class=["'][^"']*\btab-pane\b[^"']*["'][^>]*>/i);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

function preferredTabId(html: string, descriptor: MerchantPageDescriptor): string | null {
  const tabs = Array.from(
    html.matchAll(/<button[^>]*data-bs-target=["']#([^"']+)["'][\s\S]*?<\/button>/gi)
  ).map((m) => safeStr(m[1]));

  const byType = descriptor.offerType === "pal" ? tabs.find((id) => /shop$/i.test(id)) : tabs.find((id) => /shop/i.test(id));
  return byType || tabs[0] || null;
}

function getRelevantHtml(html: string, descriptor: MerchantPageDescriptor): string {
  const tabId = preferredTabId(html, descriptor);
  if (!tabId) return html;

  return extractTabPane(html, tabId) ?? html;
}

function splitCardHeaderSections(html: string): Array<{ headerHtml: string; chunk: string }> {
  const headerRe = /<h5\s+[^>]*class=["'][^"']*\bcard-header\b[^"']*["'][^>]*>([\s\S]*?)<\/h5>/gi;
  const headers = Array.from(html.matchAll(headerRe));
  const out: Array<{ headerHtml: string; chunk: string }> = [];

  for (let i = 0; i < headers.length; i++) {
    const h = headers[i];
    const start = typeof h.index === "number" ? h.index : 0;
    const end = i + 1 < headers.length && typeof headers[i + 1].index === "number" ? (headers[i + 1].index as number) : html.length;
    out.push({ headerHtml: h[1] ?? "", chunk: html.slice(start, end) });
  }

  return out;
}

function splitColBlocks(html: string): string[] {
  const starts = Array.from(html.matchAll(/<div\s+class=["']col["'][^>]*>/gi))
    .map((m) => m.index ?? -1)
    .filter((idx) => idx >= 0);

  if (!starts.length) return [];

  return starts.map((start, idx) => html.slice(start, starts[idx + 1] ?? html.length));
}

function parseAnchor(html: string): {
  slug: string;
  name: string;
  iconUrl: string | null;
  hoverRef: string | null;
} | null {
  const aHtml =
    firstMatch(html, /(<a[^>]*class=["'][^"']*\bitemname\b[^"']*["'][\s\S]*?<\/a>)/i) ??
    firstMatch(html, /(<a[^>]*data-pal-id=["'][^"']+["'][\s\S]*?<\/a>)/i) ??
    firstMatch(html, /(<a[^>]*>[\s\S]*?<\/a>)/i);

  if (!aHtml) return null;

  const href = firstMatch(aHtml, /\bhref=["']([^"']+)["']/i) ?? "";
  const hoverRef = firstMatch(aHtml, /\bdata-hover=["']([^"']+)["']/i);
  const imgSrc =
    firstMatch(aHtml, /\bsrc=["']([^"']+)["']/i) ??
    firstMatch(aHtml, /\bdata-src=["']([^"']+)["']/i) ??
    null;

  const name = safeStr(htmlToText(aHtml));
  if (!name && !href) return null;

  return {
    slug: safeStr(href),
    name,
    iconUrl: imgSrc ? absUrl(imgSrc) : null,
    hoverRef: hoverRef ? safeStr(hoverRef) : null,
  };
}

function parseQuantityText(html: string): string | null {
  const raw = firstMatch(
    html,
    /<small[^>]*class=["'][^"']*\bitemQuantity\b[^"']*["'][^>]*>\s*([\s\S]*?)\s*<\/small>/i
  );
  const text = raw ? safeStr(htmlToText(raw)) : "";
  return text || null;
}

function firstImageUrl(html: string): string | null {
  const imgSrc =
    firstMatch(html, /\bsrc=["']([^"']+)["']/i) ??
    firstMatch(html, /\bdata-src=["']([^"']+)["']/i) ??
    null;

  return imgSrc ? absUrl(imgSrc) : null;
}

function removeFirstQuantity(html: string): string {
  return html.replace(/<small[^>]*class=["'][^"']*\bitemQuantity\b[^"']*["'][^>]*>[\s\S]*?<\/small>/i, "");
}

function parseShopLocation(chunk: string): string | null {
  const beforeForm = chunk.split(/<form\b/i)[0] ?? chunk;
  const bodies = Array.from(beforeForm.matchAll(/<div[^>]*class=["'][^"']*\bcard-body\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi))
    .map((m) => safeStr(htmlToText(m[1] ?? "")))
    .filter(Boolean);

  const location = bodies.find((text) => !/^search$/i.test(text) && !/^stats$/i.test(text));
  return location ?? null;
}

function parseLevelRange(chunk: string): string | null {
  const text = safeStr(htmlToText(chunk));
  const m = text.match(/\bLevel\s+[0-9]+(?:\s*[–-]\s*[0-9]+)?\b/i);
  return m ? safeStr(m[0]) : null;
}

function parseOfferCol(
  colHtml: string,
  descriptor: MerchantPageDescriptor,
  shop: { shopId: string; shopName: string; shopCount: number | null; shopLocation: string | null; levelRange: string | null }
): MerchantOfferRow | null {
  const priceSpan = firstMatch(colHtml, /(<span[^>]*class=["'][^"']*\bfloat-end\b[^"']*["'][\s\S]*?<\/span>)/i);
  const mainHtml = priceSpan ? colHtml.replace(priceSpan, "") : colHtml;
  const itemAnchor = parseAnchor(mainHtml);

  if (!itemAnchor?.name) return null;

  const quantityText = parseQuantityText(mainHtml);
  const currencyAnchor = priceSpan ? parseAnchor(removeFirstQuantity(priceSpan)) : null;
  const currencyQuantityText = priceSpan ? parseQuantityText(priceSpan) : null;

  return {
    merchantName: descriptor.merchantName,
    merchantCount: shop.shopCount,
    merchantSlug: descriptor.slug,
    shopId: shop.shopId,
    shopName: shop.shopName,
    shopLocation: shop.shopLocation,
    levelRange: shop.levelRange,
    offerType: descriptor.offerType,
    itemName: itemAnchor.name,
    itemSlug: itemAnchor.slug,
    iconUrl: itemAnchor.iconUrl ?? firstImageUrl(colHtml),
    hoverRef: itemAnchor.hoverRef,
    quantity: parseLeadingNumber(quantityText),
    quantityText,
    stock: null,
    price: parseLeadingNumber(currencyQuantityText),
    currencyName: currencyAnchor?.name ?? null,
    currencySlug: currencyAnchor?.slug ?? null,
    currencyIconUrl: currencyAnchor?.iconUrl ?? null,
    currencyHoverRef: currencyAnchor?.hoverRef ?? null,
    currencyQuantity: parseLeadingNumber(currencyQuantityText),
    currencyQuantityText,
  };
}

function dedupeRows(rows: MerchantOfferRow[]): MerchantOfferRow[] {
  const seen = new Set<string>();
  const out: MerchantOfferRow[] = [];

  for (const row of rows) {
    const key = [
      row.merchantName,
      row.shopId,
      row.itemSlug,
      row.itemName,
      row.quantityText ?? "",
      row.currencySlug ?? "",
      row.currencyQuantityText ?? "",
    ].join("||");

    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }

  return out;
}

export function parsePaldbMerchantPageHtml(html: string, descriptor?: MerchantPageDescriptor): MerchantBlock[] {
  const src = String(html ?? "");
  if (!src.trim()) return [];

  const page = descriptor ?? {
    slug: "Merchant",
    merchantName: "Merchant",
    offerType: "item" as MerchantOfferType,
  };
  const relevant = getRelevantHtml(src, page);
  const sections = splitCardHeaderSections(relevant);
  const blocks: MerchantBlock[] = [];

  for (const section of sections) {
    const { name: parsedShopName, count } = parseHeader(section.headerHtml, page.merchantName);
    const colBlocks = splitColBlocks(section.chunk);
    if (!colBlocks.length) continue;

    const shopNameRaw = safeStr(parsedShopName) || page.merchantName;
    const shop = {
      shopId: prettyShopId(shopNameRaw),
      shopName: displayShopName(shopNameRaw, page),
      shopCount: count,
      shopLocation: page.offerType === "item" ? parseShopLocation(section.chunk) : null,
      levelRange: page.offerType === "pal" ? parseLevelRange(section.chunk) : null,
    };

    const rows = dedupeRows(
      colBlocks
        .map((col) => parseOfferCol(col, page, shop))
        .filter((row): row is MerchantOfferRow => Boolean(row))
    );

    if (!rows.length) continue;

    blocks.push({
      merchantName: page.merchantName,
      merchantCount: count,
      merchantSlug: page.slug,
      shopId: shop.shopId,
      shopName: shop.shopName,
      shopLocation: shop.shopLocation,
      levelRange: shop.levelRange,
      offers: rows,
    });
  }

  return blocks;
}

export function parsePaldbMerchantOffers(html: string, descriptor?: MerchantPageDescriptor): MerchantOfferRow[] {
  return parsePaldbMerchantPageHtml(html, descriptor).flatMap((block) => block.offers);
}

async function fetchMerchantPage(descriptor: MerchantPageDescriptor): Promise<MerchantBlock[]> {
  const url = `${MERCHANT_BASE_URL}/${descriptor.slug}`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "text/html,application/xhtml+xml",
    },
  });

  if (!res.ok) {
    throw new Error(`paldbMerchants: HTTP ${res.status} fetching ${url}`);
  }

  const html = await res.text();
  return parsePaldbMerchantPageHtml(html, descriptor);
}

export async function fetchMerchantBlocks(): Promise<MerchantBlock[]> {
  const results = await Promise.all(
    MERCHANT_PAGES.map(async (descriptor) => {
      try {
        return await fetchMerchantPage(descriptor);
      } catch (error) {
        if (__DEV__) {
          console.warn(`[PalDB Merchants] Failed ${descriptor.slug}`, error);
        }
        return [] as MerchantBlock[];
      }
    })
  );

  return results.flat();
}

export async function fetchMerchantOffers(): Promise<MerchantOfferRow[]> {
  const blocks = await fetchMerchantBlocks();
  return dedupeRows(blocks.flatMap((block) => block.offers));
}
