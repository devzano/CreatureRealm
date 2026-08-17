import React, { useEffect, useMemo } from "react";
import { Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import RemoteIcon, { prefetchRemoteIcons } from "@/components/Palworld/RemoteIcon";
import { clamp, safeText } from "@/components/Palworld/Construction/palGridKit";
import type { StatuePowerAbilityItem } from "@/lib/palworld/upgrades/paldbStatueOfPower";

type StatuePowerGridProps = {
  items: StatuePowerAbilityItem[];
  note?: string | null;
  emptyText?: string;
  numColumns?: number;
  prefetchIcons?: boolean;
};

const NOX_ICON_URL = "https://cdn.paldb.cc/image/Pal/Texture/PalIcon/Normal/T_NightFox_icon_normal.webp";

function accentForBonus(bonus: string) {
  const s = safeText(bonus);
  if (s.includes("100")) return "rgba(34, 211, 238, 0.62)";
  if (s.includes("50")) return "rgba(52, 211, 153, 0.55)";
  if (s.includes("30") || s.includes("15")) return "rgba(250, 204, 21, 0.58)";
  return "rgba(168, 85, 247, 0.48)";
}

function InfoCard({ note }: { note?: string | null }) {
  return (
    <View className="mx-4 mb-4 rounded-3xl border border-cyan-300/20 bg-cyan-400/[0.08] px-4 py-4">
      <View className="flex-row items-center mb-2">
        <View className="h-8 w-8 rounded-2xl items-center justify-center border border-cyan-300/25 bg-cyan-300/10 mr-3">
          <MaterialCommunityIcons name="chess-rook" size={18} color="#67e8f9" />
        </View>
        <View className="flex-1">
          <Text className="text-white text-[13px] font-semibold">Pal Effigy</Text>
          <Text className="text-[10px] mt-0.5" style={{ color: "rgba(207, 250, 254, 0.62)" }}>
            Statue of Power upgrade currency
          </Text>
        </View>
      </View>

      <Text className="text-[11px] leading-5" style={{ color: "rgba(236, 254, 255, 0.82)" }}>
        {safeText(note) ||
          'Lifmunk Effigies were reworked into Pal Effigies. Collect various Pal Effigies to enhance player stats.'}
      </Text>
      <View className="mt-3 flex-row items-start rounded-2xl border border-cyan-200/15 bg-slate-950/25 px-3 py-2">
        <RemoteIcon
          uri={NOX_ICON_URL}
          size={28}
          roundedClassName="rounded-full"
          placeholderClassName="bg-white/5 border border-white/10"
          contentFit="contain"
        />
        <Text className="ml-2 flex-1 text-[11px] leading-5" style={{ color: "rgba(236, 254, 255, 0.78)" }}>
          <Text className="font-bold" style={{ color: "#ffffff" }}>
            Nox
          </Text>
          {" can detect nearby Pal Effigies. Use the Palpagos Islands or The World Tree map filters to find them."}
        </Text>
      </View>
    </View>
  );
}

export default function StatuePowerGrid({
  items,
  note,
  emptyText = "No Statue of Power entries found.",
  numColumns = 2,
  prefetchIcons = true,
}: StatuePowerGridProps) {
  const cols = clamp(numColumns, 2, 3);
  const rows = useMemo(() => (Array.isArray(items) ? items : []), [items]);

  useEffect(() => {
    if (!prefetchIcons) return;
    prefetchRemoteIcons([NOX_ICON_URL, ...rows.map((item) => item.iconUrl)]);
  }, [prefetchIcons, rows]);

  if (!rows.length) {
    return (
      <View>
        <InfoCard note={note} />
        <View className="py-10 items-center">
          <Text className="text-white/70 text-sm text-center">{emptyText}</Text>
        </View>
      </View>
    );
  }

  return (
    <View>
      <InfoCard note={note} />

      <View className="px-4">
        <View className="flex-row flex-wrap -mx-2">
          {rows.map((item) => {
            const borderColor = accentForBonus(item.bonus);

            return (
              <View key={item.id} className="px-2 mb-4" style={{ width: `${100 / cols}%` as any }}>
                <View className="rounded-3xl border bg-white/[0.03] px-3 py-3" style={{ minHeight: 138, borderColor }}>
                  <View className="flex-row items-start justify-between">
                    <View className="flex-row items-center flex-1 pr-2">
                      <RemoteIcon
                        uri={item.iconUrl}
                        size={36}
                        roundedClassName="rounded-xl"
                        placeholderClassName="bg-white/5 border border-white/10"
                        contentFit="contain"
                      />
                      <View className="ml-2 flex-1">
                        <Text className="text-white text-[13px] font-semibold" numberOfLines={2}>
                          {safeText(item.ability) || "Player Ability"}
                        </Text>
                        <Text className="text-[10px] mt-0.5" style={{ color: "rgba(255, 255, 255, 0.52)" }} numberOfLines={1}>
                          {safeText(item.effigyName) || "Pal Effigy"}
                        </Text>
                      </View>
                    </View>

                    <View className="px-2 py-0.5 rounded-full border" style={{ borderColor, backgroundColor: "rgba(255,255,255,0.04)" }}>
                      <Text className="text-white text-[10px] font-semibold">{safeText(item.bonus) || "—"}</Text>
                    </View>
                  </View>

                  <Text className="mt-3 text-[11px] leading-4" style={{ color: "rgba(255, 255, 255, 0.72)" }} numberOfLines={3}>
                    {safeText(item.effect) || "Enhances player stats."}
                  </Text>

                  <View className="mt-3 flex-row items-center justify-between border-t border-white/10 pt-2">
                    <Text className="text-[10px]" style={{ color: "rgba(255, 255, 255, 0.48)" }}>
                      Required
                    </Text>
                    <Text className="text-[11px] font-semibold" style={{ color: "rgba(255, 255, 255, 0.82)" }}>
                      {safeText(item.requiredText) || "—"}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}
