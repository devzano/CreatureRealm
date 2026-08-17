import React, { useMemo } from "react";
import { Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import RemoteIcon from "@/components/Palworld/RemoteIcon";
import { clamp } from "@/components/Palworld/Construction/palGridKit";
import type { WorkPriorityItem } from "@/lib/palworld/upgrades/paldbWorkPriority";

type WorkPriorityGridProps = {
  items: WorkPriorityItem[];
  emptyText?: string;
  numColumns?: number;
};

function accentColor(priority: number) {
  if (priority <= 5) return "rgba(250, 204, 21, 0.65)";
  if (priority <= 10) return "rgba(103, 232, 249, 0.55)";
  if (priority <= 15) return "rgba(167, 139, 250, 0.55)";
  return "rgba(148, 163, 184, 0.45)";
}

export default function WorkPriorityGrid({
  items,
  emptyText = "No work priority entries found.",
  numColumns = 3,
}: WorkPriorityGridProps) {
  const cols = clamp(numColumns, 2, 4);
  const rows = useMemo(() => (Array.isArray(items) ? items : []), [items]);

  if (!rows.length) {
    return (
      <View className="py-10 items-center">
        <Text className="text-white/70 text-sm">{emptyText}</Text>
      </View>
    );
  }

  return (
    <View className="px-4">
      <View className="flex-row flex-wrap -mx-1">
        {rows.map((item) => {
          const borderColor = accentColor(item.priority);

          return (
            <View key={item.id} className="px-1 mb-2.5" style={{ width: `${100 / cols}%` as any }}>
              <View
                className="rounded-2xl bg-white/[0.03] px-2.5 py-2 border"
                style={{ minHeight: 70, borderColor }}
              >
                <View className="flex-row items-center justify-between">
                  <View className="h-5 w-5 items-center justify-center">
                    {item.iconUrl ? (
                      <RemoteIcon
                        uri={item.iconUrl}
                        size={20}
                        roundedClassName="rounded-md"
                        placeholderClassName="bg-white/5 border border-white/10"
                        contentFit="contain"
                      />
                    ) : (
                      <MaterialCommunityIcons name="help-circle-outline" size={18} color="rgba(255,255,255,0.55)" />
                    )}
                  </View>

                  <View
                    className="px-1.5 py-0.5 rounded-full border"
                    style={{ borderColor, backgroundColor: "rgba(255,255,255,0.04)" }}
                  >
                    <Text className="text-white text-[10px] font-semibold">#{item.priority}</Text>
                  </View>
                </View>

                <Text className="mt-2 text-white text-[11px] font-semibold leading-3.5" numberOfLines={2}>
                  {item.name}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
