// components/Palworld/PaldeckGrid.tsx
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useDuoSplit, usePaneSize } from "@/lib/duoSplit";
import { useBannerClearance } from "@/lib/useBannerClearance";
import { View, Text, FlatList, Pressable, Alert, ScrollView, TextInput, useWindowDimensions } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

import type { PalListItem } from "@/lib/palworld/paldbDeck";
import { fetchPalDetail } from "@/lib/palworld/pal/paldbDetails";
import { usePalworldCollectionStore } from "@/store/palworldCollectionStore";
import AppImages from "@/constants/images";
import RemoteIcon from "./RemoteIcon";
import { Image } from "expo-image";
import GlassBadge from "../ui/helpers/GlassBadge";
import BottomSheetModal from "../ui/BottomSheetModal";
import LiquidGlass from "../ui/LiquidGlass";
import { useDuoRail } from "@/lib/useDuoRail";

export type PalDexFilter = "all" | "caught" | "lucky" | "alpha";

const EMPTY_ENTRY = Object.freeze({
  caught: false,
  lucky: false,
  alpha: false,
  luckyHuntCount: 0,
  luckyHuntMethod: "none" as const,
  notes: "",
});

const ACTIVE_HIGHLIGHT = "#0cd3f1";
const ALPHA_HIGHLIGHT = "#ef4444";
const PARTY_MAX_MEMBERS = 5;
type PartnerSkillPreview = {
  name: string;
  description: string;
};
const partnerSkillPreviewCache = new Map<string, PartnerSkillPreview>();
const FILTER_ICONS: Record<Exclude<PalDexFilter, "all">, any> = {
  alpha: AppImages.alphaPalworldIcon,
  lucky: AppImages.luckyPalworldIcon,
  caught: AppImages.caughtPalworldIcon,
};

type PaldeckGridProps = {
  pals: PalListItem[];
  search: string;
  dexFilter: PalDexFilter;
  onChangeDexFilter: (next: PalDexFilter) => void;
};

function palDexId(p: PalListItem): string {
  const nr = String((p as any)?.numberRaw ?? "").trim();
  if (nr) return nr;

  const n = String((p as any)?.number ?? "").trim();
  if (n) return n;

  const id = String((p as any)?.id ?? "").trim();
  return id || "unknown";
}

const FILTER_CHIPS: { id: PalDexFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "caught", label: "Caught" },
  { id: "lucky", label: "Lucky" },
  { id: "alpha", label: "Alpha" },
];

function FilterChip({
  id,
  label,
  active,
  size,
  onPress,
}: {
  id: PalDexFilter;
  label: string;
  active: boolean;
  size: number;
  onPress: () => void;
}) {
  const iconSize = Math.round(size * (id === "lucky" ? 0.7 : 0.53));
  const activeTint = id === "alpha" ? ALPHA_HIGHLIGHT : ACTIVE_HIGHLIGHT;

  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Show ${label}`}
      accessibilityState={{ selected: active }}
      style={{ width: size, height: size, borderRadius: 999, overflow: "hidden" }}
    >
      <LiquidGlass
        glassEffectStyle="clear"
        interactive={false}
        tinted
        tintColor={active ? `${activeTint}22` : "rgba(148,163,184,0.08)"}
        showFallbackBackground
        style={{
          width: size,
          height: size,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: active ? `${activeTint}99` : "rgba(148,163,184,0.16)",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        {id === "all" ? (
          <Text
            style={{
              fontSize: size >= 40 ? 12 : 10,
              fontWeight: "700",
              color: active ? "rgba(229,250,255,1)" : "rgba(226,232,240,0.75)",
              textAlign: "center",
              includeFontPadding: false,
            }}
          >
            {label}
          </Text>
        ) : (
          <Image
            source={FILTER_ICONS[id]}
            style={{
              width: iconSize,
              height: iconSize,
              tintColor: active ? activeTint : "rgba(226,232,240,0.75)",
            }}
            contentFit="contain"
          />
        )}
      </LiquidGlass>
    </Pressable>
  );
}

export function PaldeckFilterChips({
  dexFilter,
  onChangeDexFilter,
  vertical = false,
}: {
  dexFilter: PalDexFilter;
  onChangeDexFilter: (next: PalDexFilter) => void;
  vertical?: boolean;
}) {
  return (
    <View style={{ flexDirection: vertical ? "column" : "row", alignItems: "center", gap: vertical ? 14 : 6 }}>
      {FILTER_CHIPS.map((chip) => (
        <FilterChip
          key={chip.id}
          id={chip.id}
          label={chip.label}
          active={dexFilter === chip.id}
          size={vertical ? 44 : 34}
          onPress={() => onChangeDexFilter(chip.id)}
        />
      ))}
    </View>
  );
}

function normalizePartyMemberIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const out: string[] = [];
  const seen = new Set<string>();

  for (const raw of ids) {
    const key = String(raw ?? "").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
    if (out.length >= PARTY_MAX_MEMBERS) break;
  }

  return out;
}

const PaldeckGrid: React.FC<PaldeckGridProps> = ({
  pals,
  search,
  dexFilter,
  onChangeDexFilter,
}) => {
  const { width } = usePaneSize();
  const numCols = width >= 540 ? 4 : 3;
  const duoRail = useDuoRail();
  const duoSplit = useDuoSplit();
  const selectedPalId = duoSplit?.selection?.kind === "pal" ? duoSplit.selection.id : null;
  const openInSplit = duoSplit?.open; // stable; avoids re-rendering every tile on selection
  const bannerClearance = useBannerClearance();
  const router = useRouter();
  const collectionEntries = usePalworldCollectionStore((s) => s.entries);
  const teams = usePalworldCollectionStore((s) => s.teams);
  const activeTeamId = usePalworldCollectionStore((s) => s.activeTeamId);
  const createPartyPreset = usePalworldCollectionStore((s) => s.createPartyPreset);
  const renamePartyPreset = usePalworldCollectionStore((s) => s.renamePartyPreset);
  const setActivePartyPreset = usePalworldCollectionStore((s) => s.setActivePartyPreset);
  const togglePartyMember = usePalworldCollectionStore((s) => s.togglePartyMember);
  const clearPartyPreset = usePalworldCollectionStore((s) => s.clearPartyPreset);
  const deleteTeam = usePalworldCollectionStore((s) => s.deleteTeam);
  const partyRowVisible = usePalworldCollectionStore((s) => s.partyRowVisible);
  const setPartyRowVisible = usePalworldCollectionStore((s) => s.setPartyRowVisible);

  const normalizedSearch = search.trim().toLowerCase();
  const clearPaldeckSelections = usePalworldCollectionStore((s) => s.clearPaldeckSelections);
  const [partyOpen, setPartyOpen] = useState(false);
  const [partySearch, setPartySearch] = useState("");
  const [partyNameDraft, setPartyNameDraft] = useState("");

  const filteredPals = useMemo(() => {
    let base = pals;

    if (normalizedSearch) {
      base = base.filter((p) => {
        const elementStr = (p.elements ?? []).join(" ");
        const haystack =
          `${(p as any).numberRaw ?? ""} ${p.number} ${p.name} ${p.id} ${elementStr}`.toLowerCase();
        return haystack.includes(normalizedSearch);
      });
    }

    if (dexFilter !== "all") {
      base = base.filter((p) => {
        const dexId = palDexId(p);
        const entry = (collectionEntries[dexId] as any) ?? EMPTY_ENTRY;

        if (dexFilter === "caught") return !!entry.caught;
        if (dexFilter === "lucky") return !!entry.lucky;
        if (dexFilter === "alpha") return !!entry.alpha;
        return true;
      });
    }

    return base;
  }, [pals, normalizedSearch, dexFilter, collectionEntries]);

  const collectedCount = useMemo(() => {
    return pals.reduce((count, pal) => {
      const dexId = palDexId(pal);
      const entry = (collectionEntries[dexId] as any) ?? EMPTY_ENTRY;
      return entry.caught ? count + 1 : count;
    }, 0);
  }, [pals, collectionEntries]);

  const partyPresets = useMemo(() => Object.values(teams), [teams]);
  const activeParty = useMemo(() => {
    if (activeTeamId && teams[activeTeamId]) return teams[activeTeamId];
    return partyPresets[0] ?? null;
  }, [activeTeamId, partyPresets, teams]);

  const activePartyMembers = useMemo(
    () => normalizePartyMemberIds(activeParty?.memberIds),
    [activeParty?.memberIds]
  );

  const palByDexId = useMemo(() => {
    const map = new Map<string, PalListItem>();
    for (const pal of pals) {
      const dexId = palDexId(pal);
      if (dexId && !map.has(dexId)) map.set(dexId, pal);
    }
    return map;
  }, [pals]);

  const partyPals = useMemo(() => {
    const q = partySearch.trim().toLowerCase();
    const base = q
      ? pals.filter((pal) => {
        const haystack = [
          pal.name,
          pal.id,
          pal.numberRaw,
          String(pal.number || ""),
          ...(pal.elements ?? []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return haystack.includes(q);
      })
      : pals;

    if (!activePartyMembers.length) return base;

    const selectedOrder = new Map(activePartyMembers.map((dexId, index) => [dexId, index]));
    return base.slice().sort((a, b) => {
      const aOrder = selectedOrder.get(palDexId(a));
      const bOrder = selectedOrder.get(palDexId(b));
      const aSelected = aOrder != null;
      const bSelected = bOrder != null;

      if (aSelected && bSelected) return aOrder - bOrder;
      if (aSelected) return -1;
      if (bSelected) return 1;
      return 0;
    });
  }, [activePartyMembers, pals, partySearch]);

  useEffect(() => {
    if (!partyOpen) return;
    setPartyNameDraft(activeParty?.name ?? "");
  }, [activeParty?.id, activeParty?.name, partyOpen]);

  const onOpenDetails = useCallback(
    (palId: string) => {
      // iPhone Duo unfolded: show the detail in the other half of the screen.
      if (openInSplit) {
        openInSplit({ kind: "pal", id: palId });
        return;
      }
      router.push({
        pathname: "/pal/[id]",
        params: { id: palId },
      } as any);
    },
    [router, openInSplit]
  );

  const renderDexItem = useCallback(
    ({ item }: { item: PalListItem; }) => (
      <PalDexTile pal={item} onOpen={onOpenDetails} selected={item.id === selectedPalId} numCols={numCols} />
    ),
    [onOpenDetails, selectedPalId, numCols]
  );

  const keyExtractor = useCallback((item: PalListItem) => {
    const nr = String((item as any)?.numberRaw ?? "").trim();
    const n = String((item as any)?.number ?? "").trim();
    return `${String(item.id)}:${nr || n || palDexId(item)}`;
  }, []);

  const ListEmpty = useCallback(() => {
    return (
      <View className="flex-1 items-center justify-center mt-6 px-4">
        <Text className="text-sm text-slate-400 text-center">
          No pals found in this view. Try a different search or filter.
        </Text>
      </View>
    );
  }, []);

  const onLongPressCount = useCallback(() => {
    Alert.alert(
      "Reset Paldeck Selection",
      "Clear all caught, lucky, and alpha marks in this Paldeck?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: () => clearPaldeckSelections(),
        },
      ]
    );
  }, [clearPaldeckSelections]);

  const onOpenParty = useCallback((partyId?: string) => {
    const requestedId = String(partyId ?? "").trim();
    const existingId =
      requestedId && teams[requestedId]
        ? requestedId
        : activeTeamId && teams[activeTeamId]
          ? activeTeamId
          : Object.keys(teams)[0];

    if (existingId) setActivePartyPreset(existingId);
    else createPartyPreset();
    setPartyOpen(true);
  }, [activeTeamId, createPartyPreset, setActivePartyPreset, teams]);

  const onCreateParty = useCallback(() => {
    createPartyPreset();
  }, [createPartyPreset]);

  const onRenameParty = useCallback(() => {
    if (!activeParty) return;
    renamePartyPreset(activeParty.id, partyNameDraft);
  }, [activeParty, partyNameDraft, renamePartyPreset]);

  const onClearParty = useCallback(() => {
    if (!activeParty) return;
    Alert.alert("Clear Party", `Remove all pals from ${activeParty.name}?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: () => clearPartyPreset(activeParty.id) },
    ]);
  }, [activeParty, clearPartyPreset]);

  const onDeleteParty = useCallback(() => {
    if (!activeParty) return;
    Alert.alert("Delete Party", `Delete ${activeParty.name}?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => deleteTeam(activeParty.id) },
    ]);
  }, [activeParty, deleteTeam]);

  return (
    <>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 6,
          marginTop: 8,
          marginBottom: 8,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}>
          <Pressable onLongPress={onLongPressCount} delayLongPress={350} hitSlop={8}>
            <GlassBadge
              label={`Collected ${collectedCount} / ${pals.length} pals`}
              subLabel="hold to reset"
              tintColor="rgba(148,163,184,0.08)"
            />
          </Pressable>

          <Pressable
            onPress={() => {
              // No presets yet: open the manager so there is something to show.
              if (!partyPresets.length) {
                onOpenParty();
                setPartyRowVisible(true);
                return;
              }
              setPartyRowVisible(!partyRowVisible);
            }}
            onLongPress={() => onOpenParty()}
            delayLongPress={350}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityState={{ expanded: partyRowVisible }}
            accessibilityLabel={partyRowVisible ? "Hide parties" : "Show parties"}
            accessibilityHint="Long press to manage parties"
            style={{ borderRadius: 999, overflow: "hidden" }}
          >
            <LiquidGlass
              glassEffectStyle="clear"
              interactive={false}
              tinted
              tintColor={partyRowVisible ? "rgba(34,211,238,0.12)" : "rgba(148,163,184,0.06)"}
              showFallbackBackground
              style={{
                borderRadius: 999,
                borderWidth: 1,
                borderColor: partyRowVisible ? "rgba(34,211,238,0.35)" : "rgba(148,163,184,0.18)",
              }}
            >
              <View style={{ paddingHorizontal: 14, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text className={partyRowVisible ? "text-[11px] font-bold text-cyan-100" : "text-[11px] font-bold text-slate-400"}>
                  Party
                </Text>
                <MaterialCommunityIcons
                  name={partyRowVisible ? "chevron-up" : "chevron-down"}
                  size={14}
                  color={partyRowVisible ? "#a5f3fc" : "#94a3b8"}
                />
              </View>
            </LiquidGlass>
          </Pressable>
        </View>

        {!duoRail.active && (
          <PaldeckFilterChips dexFilter={dexFilter} onChangeDexFilter={onChangeDexFilter} />
        )}
      </View>

      {partyRowVisible && partyPresets.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mb-3"
          style={{ flexGrow: 0, height: 112, maxHeight: 112 }}
          contentContainerStyle={{ paddingHorizontal: 4, gap: 10 }}
        >
          {partyPresets.map((party) => (
            <PartyPreview
              key={party.id}
              name={party.name}
              memberIds={normalizePartyMemberIds(party.memberIds)}
              palByDexId={palByDexId}
              onOpenManage={() => onOpenParty(party.id)}
              onOpenPal={onOpenDetails}
            />
          ))}
        </ScrollView>
      ) : null}

      <FlatList
        key={numCols}
        data={filteredPals}
        keyExtractor={keyExtractor}
        renderItem={renderDexItem}
        numColumns={numCols}
        extraData={selectedPalId}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 4,
          paddingBottom: Math.max(80, bannerClearance),
        }}
        removeClippedSubviews={false}
        initialNumToRender={24}
        maxToRenderPerBatch={24}
        windowSize={12}
        updateCellsBatchingPeriod={32}
        ListEmptyComponent={ListEmpty}
      />

      <BottomSheetModal
        visible={partyOpen}
        onRequestClose={() => setPartyOpen(false)}
        sheetStyle={{ maxHeight: "88%", minHeight: 620, paddingBottom: 12 }}
      >
        <View className="px-4 pt-4">
          <View className="flex-row items-start justify-between gap-x-3">
            <View className="flex-1">
              <Text className="text-[17px] font-bold text-slate-100">Party Presets</Text>
              <Text className="mt-1 text-[12px] text-slate-400">
                Save and swap 5-Pal parties from your Paldeck.
              </Text>
            </View>

            <Pressable
              onPress={() => setPartyOpen(false)}
              className="h-10 w-10 items-center justify-center rounded-full bg-white/10"
            >
              <MaterialCommunityIcons name="close" size={22} color="#e5e7eb" />
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-4">
            <View className="flex-row gap-x-2">
              {partyPresets.map((team) => {
                const selected = activeParty?.id === team.id;
                const count = normalizePartyMemberIds(team.memberIds).length;

                return (
                  <Pressable
                    key={team.id}
                    onPress={() => setActivePartyPreset(team.id)}
                    className="rounded-full border px-3 py-2"
                    style={{
                      borderColor: selected ? "rgba(34,211,238,0.65)" : "rgba(148,163,184,0.22)",
                      backgroundColor: selected ? "rgba(34,211,238,0.16)" : "rgba(15,23,42,0.72)",
                    }}
                  >
                    <Text
                      className="text-[12px] font-bold"
                      style={{ color: selected ? "#cffafe" : "#cbd5e1" }}
                      numberOfLines={1}
                    >
                      {team.name} - {count}/{PARTY_MAX_MEMBERS}
                    </Text>
                  </Pressable>
                );
              })}

              <Pressable
                onPress={onCreateParty}
                className="flex-row items-center rounded-full border border-slate-600 bg-slate-900 px-3 py-2"
              >
                <MaterialCommunityIcons name="plus" size={16} color="#cbd5e1" />
                <Text className="ml-1 text-[12px] font-bold text-slate-200">New</Text>
              </Pressable>
            </View>
          </ScrollView>

          {activeParty ? (
            <>
              <View className="mt-4 flex-row items-center gap-x-2">
                <View className="flex-1 flex-row items-center rounded-2xl border border-slate-700 bg-slate-950/70 px-3 py-2">
                  <MaterialCommunityIcons name="pencil-outline" size={18} color="#94a3b8" />
                  <TextInput
                    value={partyNameDraft}
                    onChangeText={setPartyNameDraft}
                    onSubmitEditing={onRenameParty}
                    placeholder="Party name"
                    placeholderTextColor="#64748b"
                    className="ml-2 flex-1 text-[13px] text-slate-100"
                  />
                </View>
                <Pressable
                  onPress={onRenameParty}
                  className="h-10 items-center justify-center rounded-2xl border border-cyan-300/25 bg-cyan-300/10 px-3"
                >
                  <Text className="text-[12px] font-bold text-cyan-100">Save</Text>
                </Pressable>
              </View>

              <View className="mt-3 flex-row items-center justify-between">
                <Text className="text-[11px] text-slate-500">
                  {activePartyMembers.length}/{PARTY_MAX_MEMBERS} selected
                </Text>
                <View className="flex-row items-center gap-x-3">
                  {activePartyMembers.length ? (
                    <Pressable onPress={onClearParty}>
                      <Text className="text-[11px] font-semibold text-slate-300">Clear</Text>
                    </Pressable>
                  ) : null}
                  {partyPresets.length > 1 ? (
                    <Pressable onPress={onDeleteParty}>
                      <Text className="text-[11px] font-semibold text-red-200">Delete</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>

              <View className="mt-3 flex-row items-center rounded-2xl border border-slate-700 bg-slate-950/70 px-3 py-2">
                <MaterialCommunityIcons name="magnify" size={20} color="#94a3b8" />
                <TextInput
                  value={partySearch}
                  onChangeText={setPartySearch}
                  placeholder="Search pals..."
                  placeholderTextColor="#64748b"
                  autoCapitalize="none"
                  autoCorrect={false}
                  className="ml-2 flex-1 text-[13px] text-slate-100"
                />
                {partySearch.trim() ? (
                  <Pressable onPress={() => setPartySearch("")}>
                    <MaterialCommunityIcons name="close-circle" size={18} color="#64748b" />
                  </Pressable>
                ) : null}
              </View>
            </>
          ) : null}
        </View>

        <View className="mt-2 flex-1">
          {activeParty ? (
            <FlatList
              data={partyPals}
              keyExtractor={(pal) => `${pal.id}:${palDexId(pal)}`}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              renderItem={({ item: pal }) => {
                const dexId = palDexId(pal);
                const isSelected = activePartyMembers.includes(dexId);
                const atLimit = activePartyMembers.length >= PARTY_MAX_MEMBERS;

                return (
                  <PartyPickerRow
                    key={`${pal.id}:${dexId}`}
                    pal={pal}
                    selected={isSelected}
                    disabled={atLimit && !isSelected}
                    onPress={() => togglePartyMember(activeParty.id, dexId)}
                  />
                );
              }}
              ListEmptyComponent={
                <View className="px-6 py-10">
                  <Text className="text-center text-[13px] text-slate-300">No pals found.</Text>
                </View>
              }
            />
          ) : (
            <View className="items-center justify-center px-6 py-10">
              <Pressable
                onPress={onCreateParty}
                className="rounded-2xl border border-cyan-300/25 bg-cyan-300/10 px-4 py-3"
              >
                <Text className="text-[13px] font-bold text-cyan-100">Create Party</Text>
              </Pressable>
            </View>
          )}
        </View>
      </BottomSheetModal>
    </>
  );
};

type PalDexTileProps = {
  pal: PalListItem;
  onOpen: (palId: string) => void;
  /** Showing in the iPhone Duo detail pane. */
  selected?: boolean;
  /** Columns in the grid; the tile takes 1/numCols of the row. */
  numCols?: number;
};

// Selected-tile highlight (iPhone Duo split view).
const SELECTED_BORDER = "rgba(34,211,238,0.85)";
const SELECTED_BG = "rgba(8,47,73,0.85)";

function PartyPreview({
  name,
  memberIds,
  palByDexId,
  onOpenManage,
  onOpenPal,
}: {
  name: string;
  memberIds: string[];
  palByDexId: Map<string, PalListItem>;
  onOpenManage: () => void;
  onOpenPal: (palId: string) => void;
}) {
  const slots = Array.from({ length: PARTY_MAX_MEMBERS }, (_, index) => {
    const dexId = memberIds[index] ?? "";
    return dexId ? palByDexId.get(dexId) ?? null : null;
  });

  return (
    <View
      className="rounded-3xl border border-cyan-300/25 bg-slate-950/70 px-4 py-3"
      style={{ width: 270, height: 104, boxShadow: "0 1px 2px rgba(0, 0, 0, 0.18)" }}
    >
      <Pressable
        onPress={onOpenManage}
        hitSlop={8}
        className="flex-row items-center justify-between gap-x-3"
      >
        <Text className="min-w-0 flex-1 text-[14px] font-bold text-slate-100" numberOfLines={1}>
          {name}
        </Text>
        <MaterialCommunityIcons name="playlist-edit" size={18} color="#67e8f9" />
      </Pressable>

      <View className="mt-3 flex-row items-center justify-between">
        {slots.map((pal, index) => (
          <Pressable
            key={`${pal?.id ?? "empty"}:${index}`}
            onPress={() => {
              if (pal) onOpenPal(pal.id);
              else onOpenManage();
            }}
            hitSlop={8}
            className="items-center justify-center overflow-hidden rounded-full border"
            style={{
              width: 46,
              height: 46,
              borderColor: pal ? "rgba(34,211,238,0.5)" : "rgba(148,163,184,0.28)",
              backgroundColor: pal ? "rgba(15,23,42,0.92)" : "rgba(148,163,184,0.08)",
            }}
          >
            {pal ? (
              <RemoteIcon
                uri={pal.iconUrl ?? null}
                size={42}
                roundedClassName="rounded-full"
                placeholderClassName="bg-slate-900"
                style={{ borderRadius: 999 }}
              />
            ) : (
              <MaterialCommunityIcons name="plus" size={22} color="#94a3b8" />
            )}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function PartyPickerRow({ pal, selected, disabled, onPress }: {
  pal: PalListItem;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const [partnerSkill, setPartnerSkill] = useState<PartnerSkillPreview>(() => {
    return partnerSkillPreviewCache.get(pal.id) ?? { name: "", description: "" };
  });
  const [partnerSkillLoaded, setPartnerSkillLoaded] = useState(() => partnerSkillPreviewCache.has(pal.id));
  const dexId = palDexId(pal);
  const numberLabel =
    String((pal as any)?.numberRaw ?? "").trim() ||
    String((pal as any)?.number ?? "").trim() ||
    String(dexId ?? "").trim();

  useEffect(() => {
    let mounted = true;
    const cached = partnerSkillPreviewCache.get(pal.id);

    if (cached && (cached.name || cached.description)) {
      setPartnerSkill(cached);
      setPartnerSkillLoaded(true);
      return () => {
        mounted = false;
      };
    }

    setPartnerSkillLoaded(false);
    fetchPalDetail(pal.id)
      .then((detail) => {
        const preview = {
          name: String(detail.partnerSkillName ?? "").trim(),
          description: String(detail.partnerSkillDescription ?? "").trim(),
        };
        partnerSkillPreviewCache.set(pal.id, preview);
        if (!mounted) return;
        setPartnerSkill(preview);
        setPartnerSkillLoaded(true);
      })
      .catch(() => {
        const preview = { name: "", description: "" };
        if (!mounted) return;
        setPartnerSkill(preview);
        setPartnerSkillLoaded(true);
      });

    return () => {
      mounted = false;
    };
  }, [pal.id]);

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className="flex-row items-center gap-x-3 border-b border-slate-800 px-4 py-3"
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      <RemoteIcon uri={pal.iconUrl ?? null} size={40} roundedClassName="rounded-xl" />

      <View className="min-w-0 flex-1">
        <Text className="text-[13px] font-bold text-slate-100" numberOfLines={1}>
          {pal.name}
        </Text>
        <Text className="mt-1 text-[11px] text-slate-500" numberOfLines={1}>
          #{numberLabel} {pal.elements?.length ? `- ${pal.elements.join(" / ")}` : ""}
        </Text>
        <Text className="mt-1 text-[11px] text-slate-400" numberOfLines={1}>
          Partner Skill: {partnerSkillLoaded ? partnerSkill.name || "Unknown" : "Loading..."}
        </Text>
        {partnerSkillLoaded && partnerSkill.description ? (
          <Text className="mt-1 text-[11px] leading-4 text-slate-500" numberOfLines={2}>
            {partnerSkill.description}
          </Text>
        ) : null}
      </View>

      <MaterialCommunityIcons
        name={selected ? "check-circle" : "plus-circle-outline"}
        size={23}
        color={selected ? "#22d3ee" : "#64748b"}
      />
    </Pressable>
  );
}

const PalDexTile: React.FC<PalDexTileProps> = React.memo(({ pal, onOpen, selected = false, numCols = 3 }) => {
  const dexId = palDexId(pal);
  const numLabel =
    String((pal as any)?.numberRaw ?? "").trim() ||
    String((pal as any)?.number ?? "").trim() ||
    String(dexId ?? "").trim();
  const displayNum = numLabel ? `#${numLabel}` : "";

  const entry = usePalworldCollectionStore((s) => {
    return (s.entries[dexId] as any) ?? EMPTY_ENTRY;
  });

  const toggleCaught = usePalworldCollectionStore((s) => s.toggleCaught);
  const toggleLucky = usePalworldCollectionStore((s) => (s as any).toggleLucky);
  const toggleAlpha = usePalworldCollectionStore((s) => s.toggleAlpha);

  const caught = !!entry.caught;
  const lucky = !!entry.lucky;
  const alpha = !!entry.alpha;

  const goDetails = useCallback(() => onOpen(pal.id), [onOpen, pal.id]);

  const onToggleCaught = useCallback(() => {
    if (!dexId) return;
    toggleCaught(dexId);
  }, [dexId, toggleCaught]);

  const onToggleLucky = useCallback(() => {
    if (!dexId || !toggleLucky) return;
    toggleLucky(dexId);
  }, [dexId, toggleLucky]);

  const onToggleAlpha = useCallback(() => {
    if (!dexId) return;
    toggleAlpha(dexId);
  }, [dexId, toggleAlpha]);

  const IconToggle = ({
    active,
    iconOn,
    iconOff,
    imageSource,
    imageSize = 14,
    onPress,
    activeTintColor,
  }: {
    active: boolean;
    iconOn: string;
    iconOff: string;
    imageSource?: any;
    imageSize?: number;
    onPress: () => void;
    activeTintColor?: string;
  }) => {
    const tint = active ? (activeTintColor ?? ACTIVE_HIGHLIGHT) : "#6b7280";

    return (
      <Pressable
        onPress={onPress}
        hitSlop={8}
        className="mr-1.5 rounded-full border items-center justify-center"
        style={{
          width: 26,
          height: 26,
          borderColor: active ? `${tint}99` : "rgba(55,65,81,0.9)",
          backgroundColor: active ? `${tint}22` : "rgba(15,23,42,0.9)",
        }}
      >
        {imageSource ? (
          <Image
            source={imageSource}
            style={{
              width: imageSize,
              height: imageSize,
              tintColor: tint,
              opacity: active ? 1 : 0.95,
            }}
            contentFit="contain"
          />
        ) : (
          <MaterialCommunityIcons
            name={(active ? iconOn : iconOff) as any}
            size={14}
            color={tint}
          />
        )}
      </Pressable>
    );
  };

  return (
    <View className="p-1" style={{ width: `${100 / numCols}%` as any }}>
      <View
        className="rounded-3xl p-3 border mb-1 bg-slate-900/80 border-slate-700 items-center"
        style={selected ? { borderColor: SELECTED_BORDER, backgroundColor: SELECTED_BG, borderWidth: 2 } : undefined}
      >
        <Pressable
          onPress={goDetails}
          className="items-center"
          accessibilityRole="button"
          accessibilityState={{ selected }}
        >
          <RemoteIcon uri={pal.iconUrl ?? null} size={60} roundedClassName="rounded-2xl" />

          {!!displayNum && (
            <Text className="text-[11px] text-slate-400 mt-1">{displayNum}</Text>
          )}
          <Text className="text-xs font-semibold text-slate-50 text-center">
            {pal.name}
          </Text>
        </Pressable>

        <View className="flex-row items-center mt-2">
          <IconToggle
            active={caught}
            iconOn="pokeball"
            iconOff="pokeball"
            imageSource={AppImages.caughtPalworldIcon}
            onPress={onToggleCaught}
            activeTintColor={ACTIVE_HIGHLIGHT}
          />

          <IconToggle
            active={lucky}
            iconOn="star-four-points"
            iconOff="star-four-points-outline"
            imageSource={AppImages.luckyPalworldIcon}
            imageSize={20}
            onPress={onToggleLucky}
            activeTintColor={ACTIVE_HIGHLIGHT}
          />

          <IconToggle
            active={alpha}
            iconOn="alpha-a-circle"
            iconOff="alpha-a-circle-outline"
            imageSource={AppImages.alphaPalworldIcon}
            onPress={onToggleAlpha}
            activeTintColor={ALPHA_HIGHLIGHT}
          />
        </View>
      </View>
    </View>
  );
}, arePalDexTilePropsEqual);

PalDexTile.displayName = "PalDexTile";

function arePalDexTilePropsEqual(prev: PalDexTileProps, next: PalDexTileProps) {
  return (
    prev.pal.id === next.pal.id &&
    prev.pal.iconUrl === next.pal.iconUrl &&
    prev.selected === next.selected &&
    prev.numCols === next.numCols &&
    prev.onOpen === next.onOpen
  );
}

export default PaldeckGrid;
