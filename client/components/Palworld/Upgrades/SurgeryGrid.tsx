import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import RemoteIcon, { prefetchRemoteIcons } from "@/components/Palworld/RemoteIcon";
import BottomSheetModal from "@/components/ui/BottomSheetModal";
import { clamp, safeText } from "@/components/Palworld/Construction/palGridKit";
import type { SurgeryItem } from "@/lib/palworld/upgrades/paldbSurgery";

type SurgeryGridProps = {
  items: SurgeryItem[];
  emptyText?: string;
  numColumns?: number;
  prefetchIcons?: boolean;
};

function rankLabel(rank: number) {
  return rank > 0 ? `Rank ${rank}` : "Rank —";
}

function ringForRank(rank: number) {
  if (rank >= 5) return "rgba(250, 204, 21, 0.70)";
  if (rank === 4) return "rgba(167, 139, 250, 0.60)";
  if (rank === 3) return "rgba(56, 189, 248, 0.58)";
  return "rgba(148, 163, 184, 0.45)";
}

function SheetRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <View className="flex-row items-center justify-between border-b border-white/10 px-3 py-2.5">
      <Text className="text-[12px] text-white/45">{label}</Text>
      <View className="ml-4 flex-1 items-end">{typeof value === "string" ? <Text className="text-[12px] text-white/80 text-right">{value}</Text> : value}</View>
    </View>
  );
}

function SurgeryTile({
  item,
  cols,
  onPress,
}: {
  item: SurgeryItem;
  cols: number;
  onPress: (item: SurgeryItem) => void;
}) {
  const borderColor = ringForRank(item.rank);

  return (
    <View className="px-2 mb-4" style={{ width: `${100 / cols}%` as any }}>
      <Pressable
        onPress={() => onPress(item)}
        className="rounded-3xl bg-white/[0.03] px-3 py-3 border active:opacity-90"
        style={{ minHeight: 172, borderColor }}
      >
        <View className="flex-row items-start justify-between">
          <RemoteIcon
            uri={item.implantIconUrl ?? item.rankArrowIconUrl}
            size={34}
            roundedClassName="rounded-xl"
            placeholderClassName="bg-white/5 border border-white/10"
            contentFit="contain"
          />

          <View className="px-2 py-1 rounded-full border" style={{ borderColor, backgroundColor: "rgba(255,255,255,0.04)" }}>
            <Text className="text-[10px] font-semibold text-white/85">{rankLabel(item.rank)}</Text>
          </View>
        </View>

        <Text className="mt-3 text-[13px] font-semibold text-white" numberOfLines={2}>
          {safeText(item.name) || "Unknown Surgery"}
        </Text>

        <Text className="mt-1 text-[10px] text-white/45" numberOfLines={2}>
          {safeText(item.implantName) || "Disposable Implant"}
        </Text>

        <View className="flex-1" />

        <Text className="mt-3 text-[10px] leading-4 text-white/58" numberOfLines={3}>
          {safeText(item.effectsText ?? item.tooltipText) || "Tap for details."}
        </Text>

        <View className="mt-3 flex-row items-center justify-between">
          <Text className="text-[10px] text-white/40" numberOfLines={1}>
            {safeText(item.source) || "Surgery"}
          </Text>
          <Text className="text-[10px] text-white/45">{item.weight != null ? `W ${item.weight}` : "W -"}</Text>
        </View>
      </Pressable>
    </View>
  );
}

export default function SurgeryGrid({
  items,
  emptyText = "No surgery entries found.",
  numColumns = 3,
  prefetchIcons = true,
}: SurgeryGridProps) {
  const cols = clamp(numColumns, 2, 4);
  const rows = useMemo(() => (Array.isArray(items) ? items : []), [items]);

  const [sheetVisible, setSheetVisible] = useState(false);
  const [selected, setSelected] = useState<SurgeryItem | null>(null);

  const openSheet = useCallback((item: SurgeryItem) => {
    setSelected(item);
    setSheetVisible(true);
  }, []);

  const closeSheet = useCallback(() => setSheetVisible(false), []);

  useEffect(() => {
    if (!prefetchIcons) return;
    prefetchRemoteIcons(rows.flatMap((item) => [item.implantIconUrl, item.rankArrowIconUrl]));
  }, [prefetchIcons, rows]);

  if (!rows.length) {
    return (
      <View className="py-10 items-center">
        <Text className="text-white/70 text-sm text-center">{emptyText}</Text>
      </View>
    );
  }

  const sel = selected;

  return (
    <>
      <View className="px-4">
        <View className="flex-row flex-wrap -mx-2">
          {rows.map((item) => (
            <SurgeryTile key={item.id} item={item} cols={cols} onPress={openSheet} />
          ))}
        </View>
      </View>

      <BottomSheetModal
        visible={sheetVisible}
        onRequestClose={closeSheet}
        sheetStyle={{ maxHeight: "92%", minHeight: 260, paddingBottom: 10 }}
      >
        <ScrollView showsVerticalScrollIndicator={false} bounces contentContainerStyle={{ paddingBottom: 26 }}>
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center flex-1 pr-3">
              <RemoteIcon
                uri={sel?.implantIconUrl ?? sel?.rankArrowIconUrl}
                size={46}
                roundedClassName="rounded-xl"
                placeholderClassName="bg-white/5 border border-white/10"
                contentFit="contain"
              />

              <View className="ml-3 flex-1">
                <Text className="text-white text-[16px] font-semibold" numberOfLines={2}>
                  {sel?.name ?? "Surgery"}
                </Text>
                <Text className="text-white/55 text-[12px] mt-0.5" numberOfLines={2}>
                  {sel ? rankLabel(sel.rank) : "Rank —"} <Text className="text-white/35">•</Text>{" "}
                  {sel?.weight != null ? `Weight ${sel.weight}` : "Weight —"} <Text className="text-white/35">•</Text>{" "}
                  {safeText(sel?.source) || "Surgery"}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={closeSheet}
              className="h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.06]"
            >
              <Ionicons name="close" size={20} color="white" />
            </Pressable>
          </View>

          <View className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden">
            <SheetRow
              label="Implant"
              value={
                <View className="flex-row items-center justify-end">
                  <RemoteIcon
                    uri={sel?.implantIconUrl}
                    size={22}
                    roundedClassName="rounded-md"
                    placeholderClassName="bg-white/5 border border-white/10"
                    contentFit="contain"
                  />
                  <Text className="ml-2 text-[12px] text-white/80 text-right" numberOfLines={2}>
                    {safeText(sel?.implantName) || "—"}
                  </Text>
                </View>
              }
            />
            <SheetRow label="Source" value={safeText(sel?.source) || "—"} />
            <SheetRow label="Weight" value={sel?.weight != null ? String(sel.weight) : "—"} />
          </View>

          {!!sel?.effectsText && (
            <View className="mt-5">
              <Text className="text-white/80 text-[12px] mb-2">Effects</Text>
              <View className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-3">
                <Text className="text-white/75 text-[12px] leading-5">{sel.effectsText}</Text>
              </View>
            </View>
          )}

          {!!sel?.tooltipText && sel.tooltipText !== sel.effectsText && (
            <View className="mt-4">
              <Text className="text-white/80 text-[12px] mb-2">Tooltip</Text>
              <View className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-3">
                <Text className="text-white/65 text-[12px] leading-5">{sel.tooltipText}</Text>
              </View>
            </View>
          )}
        </ScrollView>
      </BottomSheetModal>
    </>
  );
}
