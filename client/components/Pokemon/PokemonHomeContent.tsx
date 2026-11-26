// components/Pokemon/PokemonHomeContent.tsx
import React, { useMemo, useState, useRef } from "react";
import { useBannerClearance } from "@/lib/useBannerClearance";
import { View, Text, Pressable, TextInput, ScrollView, type ScrollViewInstance } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Image as ExpoImage } from "expo-image";

import PageWrapper from "@/components/PageWrapper";
import { useDuoRail } from "@/lib/useDuoRail";
import PokemonNationalDex, { type DexViewMode } from "@/components/Pokemon/PokemonNationalDex";
import { games } from "@/lib/pokemon/gameFilters";
import LiquidGlass from "../ui/LiquidGlass";

import PokemonMapsTab, {
  PokemonMapsIndex,
  type PokemonMapKey,
  type MapGameKey,
  type PokemonMapsTabHandle,
} from "@/components/Pokemon/PokemonMapsTab";
import PokemonMapsOverlay from "@/components/Pokemon/PokemonMapsOverlay";
import AppImages from "@/constants/images";

type PokemonHomeContentProps = {
  onBackToCollections: () => void;
};

const NATIONAL_VIEW_MODE: DexViewMode = "national";

type ActiveTab = "dex" | "maps" | "games";
type GameSectionKey = `gen-${number}` | "pokopia" | "tcg";

function getGameSectionKey(game: (typeof games)[number]): GameSectionKey {
  return game.id === "pokopia" ? "pokopia" : `gen-${game.generationId}`;
}

function getGameSectionLabel(sectionKey: GameSectionKey): string {
  if (sectionKey === "pokopia") return "Pokopia";
  if (sectionKey === "tcg") return "Pokemon TCG";
  return `Generation ${sectionKey.replace("gen-", "")}`;
}

function getGameSectionBadge(sectionKey: GameSectionKey): string {
  if (sectionKey === "pokopia") return "P";
  if (sectionKey === "tcg") return "T";
  return sectionKey.replace("gen-", "");
}

const PokemonHomeContent: React.FC<PokemonHomeContentProps> = ({ onBackToCollections }) => {
  const router = useRouter();

  const gamesScrollRef = useRef<ScrollViewInstance | null>(null);
  const sectionOffsetsRef = useRef<Record<string, number>>({});

  const [activeTab, setActiveTab] = useState<ActiveTab>("dex");
  const duoRail = useDuoRail();
  const bannerClearance = useBannerClearance();
  const mapsTabRef = useRef<PokemonMapsTabHandle | null>(null);
  const [mapIndexKeys, setMapIndexKeys] = useState<MapGameKey[]>([]);
  const [search, setSearch] = useState("");
  const [selectedMap, setSelectedMap] = useState<PokemonMapKey | null>(null);

  const normalizedSearch = search.trim().toLowerCase();

  const pageTitle = useMemo(() => {
    switch (activeTab) {
      case "dex":
        return "National Pokédex";
      case "maps":
        return "Interactive Maps";
      case "games":
        return "Game Pokédexes";
      default:
        return "Pokémon";
    }
  }, [activeTab]);

  const pageSubtitle = useMemo(() => {
    switch (activeTab) {
      case "dex":
        return "Browse every Pokémon by National Dex number.";
      case "maps":
        return "Explore full region maps";
      case "games":
        return "Pick a specific game to view its in-game Pokédex and completion.";
      default:
        return "";
    }
  }, [activeTab]);

  // Games list, filtered by search
  const filteredGames = useMemo(() => {
    if (!normalizedSearch) return games;

    return games.filter((game) => {
      const haystack = (
        game.title +
        " " +
        (game.subtitle ?? "") +
        " " +
        `generation ${(game as any).generationId}` +
        " " +
        (Array.isArray((game as any).shortCode) ? (game as any).shortCode.join(" ") : (game as any).shortCode ?? "")
      )
        .toString()
        .toLowerCase();

      return haystack.includes(normalizedSearch);
    });
  }, [normalizedSearch]);

  // Group filtered games into sections by generation for the index
  const generationSections = useMemo(() => {
    const map: Record<string, any[]> = {};

    filteredGames.forEach((game) => {
      const genKey = getGameSectionKey(game as (typeof games)[number]);
      if (!map[genKey]) map[genKey] = [];
      map[genKey].push(game);
    });

    return Object.entries(map)
      .sort((a, b) => {
        if (a[0] === "pokopia") return -1;
        if (b[0] === "pokopia") return 1;
        return Number(a[0].replace("gen-", "")) - Number(b[0].replace("gen-", ""));
      })
      .map(([sectionKey, sectionGames]) => ({
        sectionKey: sectionKey as GameSectionKey,
        games: sectionGames,
      }));
  }, [filteredGames]);

  const showTcgSection = true;

  const gamesIndexSections = useMemo(() => {
    const sections = generationSections.map((section) => section.sectionKey);
    if (!showTcgSection) return sections;

    const pokopiaIndex = sections.indexOf("pokopia");
    if (pokopiaIndex === -1) {
      return ["tcg", ...sections] as GameSectionKey[];
    }

    return [...sections.slice(0, pokopiaIndex + 1), "tcg", ...sections.slice(pokopiaIndex + 1)] as GameSectionKey[];
  }, [generationSections, showTcgSection]);

  const scrollToSection = (sectionKey: GameSectionKey) => {
    const y = sectionOffsetsRef.current[sectionKey];
    if (y != null && gamesScrollRef.current) {
      gamesScrollRef.current.scrollTo({ y: Math.max(y - 40, 0), animated: true });
    }
  };

  const gamesIndex =
    gamesIndexSections.length > 0 ? (
      <View
        style={{
          alignSelf: duoRail.active ? "center" : "flex-end",
          paddingVertical: duoRail.active ? 8 : 4,
          paddingHorizontal: 4,
          borderRadius: 999,
          backgroundColor: "rgba(15,23,42,0.96)",
          borderWidth: 1,
          borderColor: "rgba(51,65,85,1)",
        }}
      >
        {gamesIndexSections.map((sectionKey) => (
          <Pressable
            key={sectionKey}
            onPress={() => scrollToSection(sectionKey)}
            hitSlop={{ left: 12, right: 12 }}
            style={{ paddingVertical: duoRail.active ? 5 : 4, paddingHorizontal: duoRail.active ? 10 : 6, alignItems: "center" }}
          >
            <Text className={duoRail.active ? "text-[15px] font-semibold text-slate-300" : "text-[13px] text-slate-400"}>
              {getGameSectionBadge(sectionKey)}
            </Text>
          </Pressable>
        ))}
      </View>
    ) : null;

  return (
    <>
      <PageWrapper
      hideBackButton
      title={pageTitle}
      subtitle={pageSubtitle}
      rail={
        activeTab === "games" ? (
          gamesIndex
        ) : activeTab === "maps" && mapIndexKeys.length > 0 ? (
          <PokemonMapsIndex
            vertical
            keys={mapIndexKeys}
            onSelect={(key) => mapsTabRef.current?.scrollToGroup(key)}
          />
        ) : undefined
      }
      leftActions={
        <LiquidGlass
          glassEffectStyle="clear"
          interactive={false}
          tinted
          tintColor="rgba(239,68,68,0.22)"
          showFallbackBackground
          style={{
            borderRadius: 999,
            borderWidth: 1,
            borderColor: "rgba(148,163,184,0.14)",
          }}
        >
          <View style={{ paddingHorizontal: 10, paddingVertical: 6 }}>
            <Text className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-300">Pokémon</Text>
          </View>
        </LiquidGlass>
      }
      rightActions={
        <Pressable onPress={onBackToCollections} hitSlop={{ top: 8, bottom: 16, left: 12, right: 12 }} accessibilityRole="button" className="px-3.5 py-2 rounded-full bg-slate-900 border border-slate-700">
          <Text className="text-[11px] text-slate-300 font-semibold">Change Collection</Text>
        </Pressable>
      }
    >
      {/* Shared search bar */}
      <View className="mt-4 mb-2">
        <View className="flex-row items-center rounded-2xl bg-slate-900 px-3 py-2 border border-slate-800">
          <Feather name="search" size={18} color="#9CA3AF" />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={
              activeTab === "maps"
                ? "Search maps (region, area, town…)"
                : activeTab === "games"
                  ? "Search games (title, gen, short code…)"
                  : "Search Pokémon (name or number…)"
            }
            placeholderTextColor="#6B7280"
            className="flex-1 ml-2 text-[13px] text-slate-100"
          />

          {search.trim().length > 0 && (
            <Pressable onPress={() => setSearch("")} hitSlop={10} className="ml-1 rounded-full p-1 bg-slate-800/80">
              <Feather name="x" size={14} color="#9CA3AF" />
            </Pressable>
          )}
        </View>

        {/* Sub-tabs: Maps / Games / Dex */}
        <View className="flex-row items-center rounded-full bg-slate-900/80 border border-slate-700 p-1 mt-2">
          <Pressable
            onPress={() => setActiveTab("maps")}
            className={`flex-1 rounded-full px-3 py-1.5 items-center justify-center ${activeTab === "maps" ? "bg-slate-800" : ""}`}
          >
            <Text className={`text-[11px] font-semibold ${activeTab === "maps" ? "text-slate-50" : "text-slate-400"}`}>
              Maps
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActiveTab("dex")}
            className={`flex-1 rounded-full px-3 py-1.5 items-center justify-center ${activeTab === "dex" ? "bg-slate-800" : ""}`}
          >
            <Text className={`text-[11px] font-semibold ${activeTab === "dex" ? "text-slate-50" : "text-slate-400"}`}>
              Full Dex
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActiveTab("games")}
            className={`flex-1 rounded-full px-3 py-1.5 items-center justify-center ${activeTab === "games" ? "bg-slate-800" : ""}`}
          >
            <Text className={`text-[11px] font-semibold ${activeTab === "games" ? "text-slate-50" : "text-slate-400"}`}>
              Games
            </Text>
          </Pressable>
        </View>
      </View>

      {activeTab === "maps" && (
        <PokemonMapsTab
          ref={mapsTabRef}
          search={search}
          onOpenMap={setSelectedMap}
          hideIndex={duoRail.active}
          onSectionsChange={setMapIndexKeys}
        />
      )}

      {activeTab === "games" && (
        <View className="flex-1" style={{ position: "relative" }}>
          <ScrollView ref={gamesScrollRef} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 4, paddingBottom: bannerClearance }}>
            <View className="w-full">
              <View className="mt-1 mb-1 px-1" />

              {filteredGames.length === 0 && !showTcgSection ? (
                <View className="mt-6 items-center">
                  <Text className="text-sm text-slate-400 text-center px-4">
                    No games match this search. Try searching by title, generation, short code, or TCG.
                  </Text>
                </View>
              ) : (
                <>
                  {generationSections.map((section) => (
                    <React.Fragment key={section.sectionKey}>
                      <View
                        onLayout={(e) => {
                          sectionOffsetsRef.current[section.sectionKey] = e.nativeEvent.layout.y;
                        }}
                        className="mb-2"
                      >
                        <View className="flex-row items-center mb-1 px-1 mt-2">
                          <View className="w-1.5 h-5 rounded-full mr-2 bg-slate-700" />
                          <Text className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                            {getGameSectionLabel(section.sectionKey)}
                          </Text>
                        </View>

                        {section.games.map((game: any) => {
                          const accent = Array.isArray(game.accentColor) ? game.accentColor[0] : game.accentColor ?? "#38bdf8";
                          const speciesCount = game.speciesCount ?? undefined;
                          const coverUrl: string | undefined = typeof game.coverImageUrl === "string" ? game.coverImageUrl : undefined;

                          return (
                            <Pressable
                              key={game.id}
                              onPress={() =>
                                router.push({
                                  pathname: "/game/[id]",
                                  params: { id: game.id },
                                })
                              }
                              className="rounded-3xl bg-slate-950/80 border mb-3 overflow-hidden"
                              style={{ borderColor: accent }}
                            >
                              <View className="flex-row items-center px-4 pt-3 pb-2">
                                {coverUrl ? (
                                  <ExpoImage
                                    source={{ uri: coverUrl }}
                                    contentFit="cover"
                                    transition={120}
                                    style={{
                                      width: 54,
                                      height: 72,
                                      borderRadius: 14,
                                      marginRight: 12,
                                      backgroundColor: "rgba(2,6,23,0.7)",
                                      borderWidth: 1,
                                      borderColor: "rgba(51,65,85,0.6)",
                                    }}
                                  />
                                ) : (
                                  <View
                                    style={{
                                      width: 54,
                                      height: 72,
                                      borderRadius: 14,
                                      marginRight: 12,
                                      backgroundColor: "rgba(2,6,23,0.7)",
                                      borderWidth: 1,
                                      borderColor: "rgba(51,65,85,0.6)",
                                      alignItems: "center",
                                      justifyContent: "center",
                                    }}
                                  >
                                    <Feather name="image" size={16} color="#64748B" />
                                  </View>
                                )}

                                <View className="flex-1">
                                  <Text className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                                    {game.id === "pokopia" ? "Pokopia" : `Gen ${game.generationId}`}
                                  </Text>
                                  <Text className="text-[15px] font-semibold text-slate-50 mt-0.5">{game.title}</Text>
                                  {game.subtitle ? <Text className="text-[12px] text-slate-400 mt-0.5">{game.subtitle}</Text> : null}
                                </View>

                                <View className="items-end ml-3">
                                  <View className="flex-row items-center px-2.5 py-1 rounded-full bg-slate-950 border border-slate-700">
                                    <Text className="text-[10px] font-semibold text-slate-200 mr-1">View Pokédex</Text>
                                    <Feather name="chevron-right" size={14} color="#E5E7EB" />
                                  </View>
                                  {speciesCount ? <Text className="text-[11px] text-slate-400 mt-1">{speciesCount} species</Text> : null}
                                </View>
                              </View>

                              <View className="px-4 pb-3 pt-1 border-t border-slate-800/80 bg-slate-950/80">
                                <View className="flex-row items-center justify-between">
                                  <View className="flex-row items-center">
                                    <View className="w-1.5 h-6 rounded-full mr-2" style={{ backgroundColor: accent }} />
                                    <Text className="text-[11px] text-slate-400">
                                      {game.id === "pokopia" ? (
                                        <>
                                          <Text className="text-slate-200 font-semibold">Pokopia</Text>
                                        </>
                                      ) : (
                                        <>
                                          Generation <Text className="text-slate-200 font-semibold">{game.generationId}</Text>
                                        </>
                                      )}
                                      {speciesCount ? (
                                        <>
                                          {" • "}
                                          <Text className="text-slate-200 font-semibold">{speciesCount}</Text> species
                                        </>
                                      ) : null}
                                    </Text>
                                  </View>
                                </View>

                                {Array.isArray(game.shortCode) && game.shortCode.length > 0 ? (
                                  <View className="flex-row flex-wrap mt-2 -mr-1">
                                    {game.shortCode.map((code: string) => (
                                      <View key={code} className="px-2 py-1 rounded-full bg-slate-900/90 border border-slate-700 mr-2 mt-1">
                                        <Text className="text-[10px] text-slate-300">{code}</Text>
                                      </View>
                                    ))}
                                  </View>
                                ) : null}
                              </View>
                            </Pressable>
                          );
                        })}
                      </View>

                      {showTcgSection && section.sectionKey === "pokopia" ? (
                        <View
                          key="tcg"
                          onLayout={(e) => {
                            sectionOffsetsRef.current.tcg = e.nativeEvent.layout.y;
                          }}
                          className="mb-2"
                        >
                          <View className="flex-row items-center mb-1 px-1 mt-2">
                            <View className="w-1.5 h-5 rounded-full mr-2 bg-amber-400" />
                            <Text className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                              {getGameSectionLabel("tcg")}
                            </Text>
                          </View>

                          <Pressable
                            onPress={() => router.push("/tcg")}
                            className="rounded-3xl bg-slate-950/80 border mb-3 overflow-hidden"
                            style={{ borderColor: "#f59e0b" }}
                          >
                            <View className="flex-row items-center px-4 pt-3 pb-2">
                              <ExpoImage
                                source={AppImages.crPack}
                                contentFit="cover"
                                transition={120}
                                style={{
                                  width: 54,
                                  height: 72,
                                  borderRadius: 14,
                                  marginRight: 12,
                                  backgroundColor: "rgba(120,53,15,0.22)",
                                  borderWidth: 1,
                                  borderColor: "rgba(245,158,11,0.35)",
                                }}
                              />

                              <View className="flex-1">
                                <Text className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                                  Physical/Digital Sets
                                </Text>
                                <Text className="text-[15px] font-semibold text-slate-50 mt-0.5">Pokemon TCG</Text>
                                <Text className="text-[12px] text-slate-400 mt-0.5">
                                  Browse official sets, filter cards, and track owned or wanted pulls.
                                </Text>
                              </View>

                              <View className="items-end ml-3">
                                <View className="flex-row items-center px-2.5 py-1 rounded-full bg-slate-950 border border-slate-700">
                                  <Text className="text-[10px] font-semibold text-slate-200 mr-1">Open Cards</Text>
                                  <Feather name="chevron-right" size={14} color="#E5E7EB" />
                                </View>
                                <Text className="text-[11px] text-slate-400 mt-1">Foundation</Text>
                              </View>
                            </View>

                            <View className="px-4 pb-3 pt-1 border-t border-slate-800/80 bg-slate-950/80">
                              <View className="flex-row flex-wrap mt-2 -mr-1">
                                <View className="w-1.5 h-6 rounded-full mr-2 bg-amber-400" />
                                {["Sets", "Cards", "Wanted", "Owned"].map((label) => (
                                  <View
                                    key={label}
                                    className="px-2 py-1 rounded-full bg-slate-900/90 border border-slate-700 mr-2 mt-1 flex-row items-center"
                                  >
                                    {label === "Wanted" ? (
                                      <Feather name="heart" size={12} color="#fca5a5" />
                                    ) : label === "Owned" ? (
                                      <Feather name="check-circle" size={12} color="#86efac" />
                                    ) : (
                                      <Text className="text-[10px] text-slate-300">{label}</Text>
                                    )}
                                  </View>
                                ))}
                              </View>
                            </View>
                          </Pressable>
                        </View>
                      ) : null}
                    </React.Fragment>
                  ))}

                  {showTcgSection && !generationSections.some((section) => section.sectionKey === "pokopia") ? (
                    <View
                      key="tcg-fallback"
                      onLayout={(e) => {
                        sectionOffsetsRef.current.tcg = e.nativeEvent.layout.y;
                      }}
                      className="mb-2"
                    >
                      <View className="flex-row items-center mb-1 px-1 mt-2">
                        <View className="w-1.5 h-5 rounded-full mr-2 bg-amber-400" />
                        <Text className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                          {getGameSectionLabel("tcg")}
                        </Text>
                      </View>

                      <Pressable
                        onPress={() => router.push("/tcg")}
                        className="rounded-3xl bg-slate-950/80 border mb-3 overflow-hidden"
                        style={{ borderColor: "#f59e0b" }}
                      >
                        <View className="flex-row items-center px-4 pt-3 pb-2">
                          <ExpoImage
                            source={AppImages.crPack}
                            contentFit="cover"
                            transition={120}
                            style={{
                              width: 54,
                              height: 72,
                              borderRadius: 14,
                              marginRight: 12,
                              backgroundColor: "rgba(120,53,15,0.22)",
                              borderWidth: 1,
                              borderColor: "rgba(245,158,11,0.35)",
                            }}
                          />

                          <View className="flex-1">
                            <Text className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                              Physical/Digital Sets
                            </Text>
                            <Text className="text-[15px] font-semibold text-slate-50 mt-0.5">Pokemon TCG</Text>
                            <Text className="text-[12px] text-slate-400 mt-0.5">
                              Browse official sets, filter cards, and track owned or wanted pulls.
                            </Text>
                          </View>

                          <View className="items-end ml-3">
                            <View className="flex-row items-center px-2.5 py-1 rounded-full bg-slate-950 border border-slate-700">
                              <Text className="text-[10px] font-semibold text-slate-200 mr-1">Open Cards</Text>
                              <Feather name="chevron-right" size={14} color="#E5E7EB" />
                            </View>
                            <Text className="text-[11px] text-slate-400 mt-1">Foundation</Text>
                          </View>
                        </View>
                      </Pressable>
                    </View>
                  ) : null}
                </>
              )}
            </View>
          </ScrollView>

          {/* Generation index on the right side (moves into the Duo rail when available) */}
          {gamesIndex && !duoRail.active && (
            <View pointerEvents="box-none" style={{ position: "absolute", right: 0, top: 4, bottom: 16, justifyContent: "center", paddingRight: 2 }}>
              {gamesIndex}
            </View>
          )}
        </View>
      )}

      {activeTab === "dex" && (
        <View className="flex-1 mt-2">
          <PokemonNationalDex search={search} from={undefined} to={undefined} viewMode={NATIONAL_VIEW_MODE} />
        </View>
      )}
      </PageWrapper>

      <PokemonMapsOverlay
        selectedMap={selectedMap}
        onClose={() => setSelectedMap(null)}
      />
    </>
  );
};

export default PokemonHomeContent;
