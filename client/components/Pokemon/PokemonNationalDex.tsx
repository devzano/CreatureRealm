// components/Pokemon/PokemonNationalDex.tsx
import React, { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useDuoSplit, usePaneSize } from "@/lib/duoSplit";
import { useBannerClearance } from "@/lib/useBannerClearance";
import { View, Text, FlatList, ActivityIndicator, Pressable, useWindowDimensions } from "react-native";
import { Image as ExpoImage } from "expo-image";
import { useRouter } from "expo-router";
import { getPokemonList, extractPokemonIdFromUrl, type PokemonListResult, type PokemonListResponse } from "@/lib/pokemon/index";

export type DexViewMode = "national" | "generation" | "region" | "game";

type ListItem = {
  id: number;
  name: string;
};

type PokemonNationalDexProps = {
  search: string;
  from?: number; // National Dex start (inclusive)
  to?: number; // National Dex end (inclusive)
  viewMode: DexViewMode; // currently only "national"
};

const PAGE_SIZE = 2000;

let NATIONAL_DEX_CACHE: ListItem[] | null = null;

function transformResponse(res: PokemonListResponse): ListItem[] {
  return res.results
    .map((p: PokemonListResult) => {
      const id = extractPokemonIdFromUrl(p.url);
      if (id == null) return null;
      return { id, name: p.name };
    })
    .filter(Boolean) as ListItem[];
}

type DexTileProps = {
  numCols?: number;
  item: ListItem;
  onPress: (name: string) => void;
  /** Showing in the iPhone Duo detail pane. */
  selected?: boolean;
};

const DexTile: React.FC<DexTileProps> = React.memo(({ item, onPress, numCols = 3, selected = false }) => {
  const spriteUrl =
    "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/" + item.id + ".png";

  return (
    <Pressable
      onPress={() => onPress(item.name)}
      style={{ width: `${100 / numCols}%` as any }}
      className="p-1"
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <View
        className="rounded-3xl p-3 border mb-1 bg-slate-900/80 border-slate-700 items-center"
        style={selected ? { borderColor: "rgba(34,211,238,0.85)", backgroundColor: "rgba(8,47,73,0.85)", borderWidth: 2 } : undefined}
      >
        <ExpoImage
          source={{ uri: spriteUrl }}
          style={{ width: 60, height: 60 }}
          contentFit="contain"
          transition={120}
          cachePolicy="disk"
        />
        <Text className="text-[11px] text-slate-400 mt-1">#{String(item.id).padStart(3, "0")}</Text>
        <Text className="text-xs font-semibold text-slate-50 text-center" numberOfLines={1}>
          {item.name.charAt(0).toUpperCase() + item.name.slice(1)}
        </Text>
      </View>
    </Pressable>
  );
});

DexTile.displayName = "DexTile";

const PokemonNationalDex: React.FC<PokemonNationalDexProps> = ({ search, from, to, viewMode }) => {
  void viewMode;
  const { width } = usePaneSize();
  const numCols = width >= 540 ? 4 : 3;
  const duoSplit = useDuoSplit();
  const selectedName = duoSplit?.selection?.kind === "pokemon" ? duoSplit.selection.id : null;
  const openInSplit = duoSplit?.open; // stable; avoids re-rendering every tile on selection
  const router = useRouter();
  const bannerClearance = useBannerClearance();

  const [allItems, setAllItems] = useState<ListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const deferredSearch = useDeferredValue(search);
  const normalizedQuery = deferredSearch.trim().toLowerCase();

  useEffect(() => {
    let cancelled = false;

    const loadAllPokemon = async () => {
      try {
        setError(null);

        if (NATIONAL_DEX_CACHE && !cancelled) {
          setAllItems(NATIONAL_DEX_CACHE);
          setLoading(false);
          return;
        }

        setLoading(true);
        const res = await getPokemonList(PAGE_SIZE, 0);
        const aggregated = transformResponse(res);

        if (cancelled) return;

        const seen = new Set<number>();
        const deduped: ListItem[] = [];
        for (const item of aggregated) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            deduped.push(item);
          }
        }

        NATIONAL_DEX_CACHE = deduped;
        setAllItems(deduped);
        setLoading(false);
      } catch (e) {
        console.error("Failed to fetch full Pokémon list", e);
        if (!cancelled) {
          setError("Failed to load the National Pokédex.");
          setLoading(false);
        }
      }
    };

    loadAllPokemon();

    return () => {
      cancelled = true;
    };
  }, []);

  const rangedItems = useMemo(() => {
    let base = allItems;

    if (typeof from === "number") base = base.filter((item) => item.id >= from);
    if (typeof to === "number") base = base.filter((item) => item.id <= to);

    return base;
  }, [allItems, from, to]);

  const filteredItems = useMemo(() => {
    if (!normalizedQuery) return rangedItems;

    return rangedItems.filter((item) => {
      const nameMatch = item.name.toLowerCase().includes(normalizedQuery);
      const idMatch = String(item.id).includes(normalizedQuery);
      return nameMatch || idMatch;
    });
  }, [rangedItems, normalizedQuery]);

  const handlePress = useCallback((name: string) => {
    // iPhone Duo unfolded: show the detail in the other half of the screen.
    if (openInSplit) {
      openInSplit({ kind: "pokemon", id: name });
      return;
    }
    router.push({
      pathname: "/pokemon/[id]",
      params: { id: name },
    } as any);
  }, [router, openInSplit]);

  const renderItem = useCallback(
    ({ item }: { item: ListItem }) => (
      <DexTile item={item} onPress={handlePress} numCols={numCols} selected={item.name === selectedName} />
    ),
    [handlePress, numCols, selectedName]
  );

  if (loading && allItems.length === 0) {
    return (
      <View className="flex-1 items-center justify-center mt-4">
        <ActivityIndicator />
        <Text className="mt-2 text-sm text-slate-300">Loading National Pokédex…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View className="flex-1 items-center justify-center mt-4 px-4">
        <Text className="text-sm text-rose-300 text-center">{error}</Text>
      </View>
    );
  }

  if (!loading && filteredItems.length === 0) {
    return (
      <View className="flex-1 items-center justify-center mt-4 px-4">
        <Text className="text-sm text-slate-400 text-center">No Pokémon found in this view. Try a different search.</Text>
      </View>
    );
  }

  return (
    <FlatList
      key={numCols}
      data={filteredItems}
      keyExtractor={(item) => String(item.id)}
      renderItem={renderItem}
      extraData={`${numCols}:${selectedName ?? ""}`}
      numColumns={numCols}
      contentContainerStyle={{ paddingHorizontal: 4, paddingBottom: bannerClearance }}
      initialNumToRender={24}
      maxToRenderPerBatch={24}
      windowSize={12}
      updateCellsBatchingPeriod={32}
      removeClippedSubviews
    />
  );
};

export default PokemonNationalDex;
