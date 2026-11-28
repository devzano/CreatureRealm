const PAGE_SIZE = 250;

type TCGErrorPayload = {
  title?: string;
  details?: string;
  error?: {
    message?: string;
    code?: number;
  };
};

type TCGPagedResponse<T> = {
  data: T[];
  page: number;
  pageSize: number;
  count: number;
  totalCount: number;
};

export type PokemonTCGSet = {
  id: string;
  name: string;
  series: string;
  printedTotal: number;
  total: number;
  ptcgoCode?: string;
  releaseDate: string;
  updatedAt?: string;
  images: {
    symbol: string;
    logo: string;
  };
};

export type PokemonTCGCard = {
  id: string;
  name: string;
  supertype: string;
  subtypes?: string[];
  level?: string;
  hp?: string;
  types?: string[];
  evolvesFrom?: string;
  evolvesTo?: string[];
  rules?: string[];
  flavorText?: string;
  regulationMark?: string;
  nationalPokedexNumbers?: number[];
  abilities?: {
    name: string;
    text: string;
    type: string;
  }[];
  attacks?: {
    cost?: string[];
    name: string;
    text?: string;
    damage?: string;
    convertedEnergyCost?: number;
  }[];
  weaknesses?: {
    type: string;
    value: string;
  }[];
  resistances?: {
    type: string;
    value: string;
  }[];
  retreatCost?: string[];
  convertedRetreatCost?: number;
  rarity?: string;
  number: string;
  artist?: string;
  legalities?: {
    standard?: string;
    expanded?: string;
    unlimited?: string;
  };
  images: {
    small: string;
    large: string;
  };
  tcgplayer?: {
    url?: string;
    updatedAt?: string;
    prices?: Record<
      string,
      {
        low?: number;
        mid?: number;
        high?: number;
        market?: number;
        directLow?: number;
      }
    >;
  };
  cardmarket?: {
    url?: string;
    updatedAt?: string;
    prices?: {
      averageSellPrice?: number;
      lowPrice?: number;
      trendPrice?: number;
      reverseHoloSell?: number;
      reverseHoloLow?: number;
      reverseHoloTrend?: number;
      avg1?: number;
      avg7?: number;
      avg30?: number;
    };
  };
  set: {
    id: string;
    name: string;
    series: string;
    printedTotal?: number;
    total?: number;
    ptcgoCode?: string;
    releaseDate?: string;
    images?: {
      symbol?: string;
      logo?: string;
    };
  };
};

function getProxyBase(): string {
  const base = String(process.env.EXPO_PUBLIC_RENDER_BASE_URL ?? "").trim();
  if (!base) {
    throw new Error("Missing Render base URL.");
  }

  return base.replace(/\/+$/, "");
}

async function tcgFetchRaw(path: string) {
  const proxyBase = getProxyBase();
  return fetch(`${proxyBase}/pokemontcg${path}`, {
    headers: {
      Accept: "application/json",
    },
  });
}

const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

/** Short, human message for a failed request — never the raw upstream JSON. */
function friendlyTCGError(status: number, detail?: string): Error {
  if (RETRYABLE_STATUS.has(status)) {
    return new Error("The Pokémon card database is having trouble right now. Please try again in a minute.");
  }
  if (status === 404) return new Error("That set or card couldn't be found.");
  const short = String(detail ?? "").replace(/\s+/g, " ").trim().slice(0, 140);
  return new Error(short ? `Couldn't load cards (${status}): ${short}` : `Couldn't load cards (${status}).`);
}

async function tcgFetch<T>(path: string): Promise<T> {
  // The server already retries the upstream API; one extra client retry covers Render cold starts.
  let res: Response | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      res = await tcgFetchRaw(path);
    } catch {
      res = null;
    }
    if (res?.ok) return (await res.json()) as T;
    if (res && !RETRYABLE_STATUS.has(res.status)) break;
    if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 1200));
  }

  if (!res) {
    throw new Error("Couldn't reach the card server. Check your connection and try again.");
  }

  const body = await res.text().catch(() => "");
  let parsed: TCGErrorPayload | null = null;
  try {
    parsed = body ? (JSON.parse(body) as TCGErrorPayload) : null;
  } catch {}

  throw friendlyTCGError(res.status, parsed?.details ?? parsed?.error?.message ?? res.statusText);
}

/** Cache an in-flight request, but drop it if it fails so the next call tries again. */
function cachePending<K, V>(cache: Map<K, Promise<V>>, key: K, promise: Promise<V>): Promise<V> {
  const tracked = promise.catch((error) => {
    if (cache.get(key) === tracked) cache.delete(key);
    throw error;
  });
  cache.set(key, tracked);
  return tracked;
}

const setsCache = new Map<string, Promise<PokemonTCGSet[]>>();
const cardsBySetCache = new Map<string, Promise<PokemonTCGCard[]>>();
const cardByIdCache = new Map<string, Promise<PokemonTCGCard>>();

function cleanSearch(value: string) {
  return String(value ?? "").trim().toLowerCase();
}

export async function fetchPokemonTCGSets(): Promise<PokemonTCGSet[]> {
  const cacheKey = "all";
  const pending = setsCache.get(cacheKey);
  if (pending) return pending;

  const promise = (async () => {
    const result = await tcgFetch<TCGPagedResponse<PokemonTCGSet>>(
      `/sets?page=1&pageSize=${PAGE_SIZE}&orderBy=-releaseDate`
    );

    return [...result.data].sort((a, b) => {
      const byDate = String(b.releaseDate ?? "").localeCompare(String(a.releaseDate ?? ""));
      if (byDate !== 0) return byDate;
      return a.name.localeCompare(b.name);
    });
  })();

  return cachePending(setsCache, cacheKey, promise);
}

export async function fetchPokemonTCGCardsForSet(setId: string): Promise<PokemonTCGCard[]> {
  const normalizedSetId = String(setId ?? "").trim();
  if (!normalizedSetId) throw new Error("Missing set id.");

  const pending = cardsBySetCache.get(normalizedSetId);
  if (pending) return pending;

  const promise = (async () => {
    const pages: PokemonTCGCard[] = [];
    let page = 1;

    while (true) {
      const query = encodeURIComponent(`set.id:${normalizedSetId}`);
      const result = await tcgFetch<TCGPagedResponse<PokemonTCGCard>>(
        `/cards?q=${query}&page=${page}&pageSize=${PAGE_SIZE}&orderBy=number,name`
      );

      pages.push(...result.data);

      if (result.count < PAGE_SIZE || pages.length >= result.totalCount) {
        break;
      }

      page += 1;
    }

    return pages;
  })();

  return cachePending(cardsBySetCache, normalizedSetId, promise);
}

export async function fetchPokemonTCGCard(cardId: string): Promise<PokemonTCGCard> {
  const normalizedCardId = String(cardId ?? "").trim();
  if (!normalizedCardId) throw new Error("Missing card id.");

  const pending = cardByIdCache.get(normalizedCardId);
  if (pending) return pending;

  const promise = (async () => {
    const result = await tcgFetch<{ data: PokemonTCGCard }>(`/cards/${encodeURIComponent(normalizedCardId)}`);
    return result.data;
  })();

  return cachePending(cardByIdCache, normalizedCardId, promise);
}

export function filterPokemonTCGSets(
  sets: PokemonTCGSet[],
  options: { search?: string; series?: string | null }
) {
  const query = cleanSearch(options.search ?? "");
  const series = String(options.series ?? "").trim();

  return sets.filter((set) => {
    if (series && set.series !== series) return false;
    if (!query) return true;

    const haystack = `${set.name} ${set.series} ${set.ptcgoCode ?? ""}`.toLowerCase();
    return haystack.includes(query);
  });
}

export function getPokemonTCGSeries(sets: PokemonTCGSet[]) {
  return Array.from(new Set(sets.map((set) => set.series).filter(Boolean))).sort((a, b) => b.localeCompare(a));
}

/**
 * Free-form card search (pokemontcg.io query syntax, e.g. `number:4 set.printedTotal:102`).
 * Used by the card scanner; results are not cached.
 */
export async function searchPokemonTCGCards(
  query: string,
  options: { pageSize?: number; orderBy?: string } = {}
): Promise<PokemonTCGCard[]> {
  const params = new URLSearchParams({
    q: query,
    pageSize: String(options.pageSize ?? 30),
  });
  if (options.orderBy) params.set("orderBy", options.orderBy);
  const result = await tcgFetch<TCGPagedResponse<PokemonTCGCard>>(`/cards?${params.toString()}`);
  return Array.isArray(result?.data) ? result.data : [];
}
