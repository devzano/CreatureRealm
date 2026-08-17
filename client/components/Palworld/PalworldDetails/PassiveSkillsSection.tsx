// components/Palworld/PalworldDetails/PassiveSkillsSection.tsx
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import BottomSheetModal from "@/components/ui/BottomSheetModal";
import LiquidGlass from "@/components/ui/LiquidGlass";
import RemoteIcon from "@/components/Palworld/RemoteIcon";
import Section from "@/components/Section";
import {
  fetchPassiveSkillIndex,
  type PassiveSkillRow,
} from "@/lib/palworld/upgrades/paldbPassiveSkills";

const MAX_PASSIVE_SKILLS = 4;

let passiveSkillCache: PassiveSkillRow[] | null = null;
let passiveSkillPromise: Promise<PassiveSkillRow[]> | null = null;

type PalPassiveSkillsSectionProps = {
  selectedNames: string[];
  onSetSelectedNames: (names: string[]) => void;
};

function normalizeName(name: string) {
  return String(name ?? "").trim();
}

function normalizeSelectedNames(names: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of names) {
    const name = normalizeName(raw);
    if (!name) continue;

    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);

    if (out.length >= MAX_PASSIVE_SKILLS) break;
  }

  return out;
}

async function loadPassiveSkillsOnce() {
  if (passiveSkillCache) return passiveSkillCache;
  if (!passiveSkillPromise) {
    passiveSkillPromise = fetchPassiveSkillIndex()
      .then((index) => {
        passiveSkillCache = index.items ?? [];
        return passiveSkillCache;
      })
      .finally(() => {
        passiveSkillPromise = null;
      });
  }

  return passiveSkillPromise;
}

function rankTint(rank: number) {
  if (rank >= 4) return "#facc15";
  if (rank === 3) return "#38bdf8";
  if (rank === 2) return "#34d399";
  return "#94a3b8";
}

function buildSkillSummary(skill: PassiveSkillRow | null) {
  if (!skill) return "Custom passive skill";
  const effect = String(skill.effectsText ?? "").split("\n").map((x) => x.trim()).filter(Boolean)[0] ?? "";
  const tags = skill.tags?.length ? skill.tags.join(" • ") : "";
  return effect || tags || (skill.weight != null ? `Weight ${skill.weight}` : "Passive skill");
}

function PassiveSkillMiniCard({
  skill,
  name,
  onRemove,
}: {
  skill: PassiveSkillRow | null;
  name: string;
  onRemove: () => void;
}) {
  const tint = rankTint(skill?.rank ?? 0);

  return (
    <View
      className="mr-2 w-[210px] rounded-2xl border bg-slate-950/60 p-3"
      style={{ borderColor: `${tint}80` }}
    >
      <View className="flex-row items-start justify-between gap-x-2">
        <View className="flex-row flex-1 items-center gap-x-2">
          {skill?.rankArrowIconUrl ? (
            <RemoteIcon uri={skill.rankArrowIconUrl} size={24} contentFit="contain" />
          ) : (
            <MaterialCommunityIcons name="star-four-points-outline" size={22} color={tint} />
          )}
          <Text className="flex-1 text-[13px] font-bold text-slate-100" numberOfLines={2}>
            {name}
          </Text>
        </View>

        <TouchableOpacity onPress={onRemove} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <MaterialCommunityIcons name="close-circle" size={18} color="#94a3b8" />
        </TouchableOpacity>
      </View>

      <Text className="mt-2 text-[11px] text-slate-400" numberOfLines={2}>
        {buildSkillSummary(skill)}
      </Text>

      <View className="mt-2 flex-row items-center justify-between">
        <Text className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
          Rank {skill?.rank || "?"}
        </Text>
        {skill?.weight != null ? (
          <Text className="text-[10px] text-slate-500">Weight {skill.weight}</Text>
        ) : null}
      </View>
    </View>
  );
}

function PassiveSkillPickerRow({
  skill,
  selected,
  disabled,
  onPress,
}: {
  skill: PassiveSkillRow;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const tint = rankTint(skill.rank);
  const summary = buildSkillSummary(skill);

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled && !selected}
      className="flex-row items-center gap-x-3 border-b border-slate-800 px-4 py-3"
      style={{ opacity: disabled && !selected ? 0.45 : 1 }}
    >
      <View
        className="h-9 w-9 items-center justify-center rounded-xl border bg-slate-950/70"
        style={{ borderColor: `${tint}80` }}
      >
        {skill.rankArrowIconUrl ? (
          <RemoteIcon uri={skill.rankArrowIconUrl} size={22} contentFit="contain" />
        ) : (
          <MaterialCommunityIcons name="star-four-points-outline" size={20} color={tint} />
        )}
      </View>

      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-x-2">
          <Text className="flex-1 text-[13px] font-bold text-slate-100" numberOfLines={1}>
            {skill.name}
          </Text>
          <Text className="text-[10px] font-semibold text-slate-500">Rank {skill.rank || "?"}</Text>
        </View>
        <Text className="mt-1 text-[11px] text-slate-400" numberOfLines={2}>
          {summary}
        </Text>
      </View>

      <MaterialCommunityIcons
        name={selected ? "check-circle" : "plus-circle-outline"}
        size={22}
        color={selected ? "#22d3ee" : "#64748b"}
      />
    </TouchableOpacity>
  );
}

export default function PalPassiveSkillsSection({
  selectedNames,
  onSetSelectedNames,
}: PalPassiveSkillsSectionProps) {
  const [skills, setSkills] = useState<PassiveSkillRow[]>(passiveSkillCache ?? []);
  const [loading, setLoading] = useState(!passiveSkillCache);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selected = useMemo(() => normalizeSelectedNames(selectedNames), [selectedNames]);

  useEffect(() => {
    let mounted = true;

    if (passiveSkillCache) {
      setSkills(passiveSkillCache);
      setLoading(false);
      return;
    }

    setLoading(true);
    loadPassiveSkillsOnce()
      .then((items) => {
        if (!mounted) return;
        setSkills(items);
        setError(null);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : "Failed to load passive skills.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const skillByName = useMemo(() => {
    const map = new Map<string, PassiveSkillRow>();
    for (const skill of skills) {
      const key = normalizeName(skill.name).toLowerCase();
      if (key && !map.has(key)) map.set(key, skill);
    }
    return map;
  }, [skills]);

  const selectedRows = useMemo(
    () => selected.map((name) => ({ name, skill: skillByName.get(name.toLowerCase()) ?? null })),
    [selected, skillByName]
  );

  const filteredSkills = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return skills;

    return skills.filter((skill) => {
      const haystack = [
        skill.name,
        skill.effectsText,
        skill.tooltipText,
        String(skill.rank || ""),
        ...(skill.tags ?? []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [search, skills]);

  const toggleSkill = useCallback(
    (name: string) => {
      const clean = normalizeName(name);
      if (!clean) return;

      const exists = selected.some((selectedName) => selectedName.toLowerCase() === clean.toLowerCase());
      if (exists) {
        onSetSelectedNames(selected.filter((selectedName) => selectedName.toLowerCase() !== clean.toLowerCase()));
        return;
      }

      if (selected.length >= MAX_PASSIVE_SKILLS) return;
      onSetSelectedNames([...selected, clean]);
    },
    [onSetSelectedNames, selected]
  );

  const clearAll = useCallback(() => onSetSelectedNames([]), [onSetSelectedNames]);

  return (
    <View className="mb-3">
      <Section
        title={
          <>
            <MaterialCommunityIcons name="shield-star-outline" size={12} color="#9ca3af" /> Passive Skills
          </>
        }
        rightNode={
          <TouchableOpacity onPress={() => setPickerOpen(true)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text className="text-[10px] font-semibold text-cyan-200">
              {selected.length}/{MAX_PASSIVE_SKILLS} selected
            </Text>
          </TouchableOpacity>
        }
      >
        {selectedRows.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled>
            {selectedRows.map(({ name, skill }) => (
              <PassiveSkillMiniCard
                key={name.toLowerCase()}
                name={name}
                skill={skill}
                onRemove={() => toggleSkill(name)}
              />
            ))}
          </ScrollView>
        ) : (
          <TouchableOpacity
            onPress={() => setPickerOpen(true)}
            className="items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-950/40 px-4 py-5"
          >
            <MaterialCommunityIcons name="plus-circle-outline" size={24} color="#22d3ee" />
            <Text className="mt-2 text-[13px] font-semibold text-slate-100">Add passive skills</Text>
            <Text className="mt-1 text-center text-[11px] text-slate-500">
              Track up to 4 passive skills on this Pal.
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={() => setPickerOpen(true)}
          className="mt-3 flex-row items-center justify-center rounded-2xl border border-cyan-300/25 bg-cyan-300/10 px-4 py-2"
        >
          <MaterialCommunityIcons name="playlist-edit" size={18} color="#a5f3fc" />
          <Text className="ml-2 text-[12px] font-bold text-cyan-100">
            {selectedRows.length ? "Edit Passive Skills" : "Choose Passive Skills"}
          </Text>
        </TouchableOpacity>
      </Section>

      <BottomSheetModal
        visible={pickerOpen}
        onRequestClose={() => setPickerOpen(false)}
        sheetStyle={{ maxHeight: "88%", minHeight: 460, paddingBottom: 12 }}
      >
        <View className="px-4 pt-4">
          <View className="flex-row items-start justify-between gap-x-3">
            <View className="flex-1">
              <Text className="text-[17px] font-bold text-slate-100">Passive Skills</Text>
              <Text className="mt-1 text-[12px] text-slate-400">
                Select up to {MAX_PASSIVE_SKILLS} for this Pal.
              </Text>
            </View>

            <TouchableOpacity
              onPress={() => setPickerOpen(false)}
              className="h-10 w-10 items-center justify-center rounded-full bg-white/10"
            >
              <MaterialCommunityIcons name="close" size={22} color="#e5e7eb" />
            </TouchableOpacity>
          </View>

          <View className="mt-4 flex-row items-center rounded-2xl border border-slate-700 bg-slate-950/70 px-3 py-2">
            <MaterialCommunityIcons name="magnify" size={20} color="#94a3b8" />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search passive skills..."
              placeholderTextColor="#64748b"
              autoCapitalize="none"
              autoCorrect={false}
              className="ml-2 flex-1 text-[13px] text-slate-100"
            />
            {search.trim() ? (
              <TouchableOpacity onPress={() => setSearch("")}>
                <MaterialCommunityIcons name="close-circle" size={18} color="#64748b" />
              </TouchableOpacity>
            ) : null}
          </View>

          <View className="mt-3 flex-row items-center justify-between">
            <Text className="text-[11px] text-slate-500">
              {selected.length}/{MAX_PASSIVE_SKILLS} selected
            </Text>
            {selected.length ? (
              <TouchableOpacity onPress={clearAll}>
                <Text className="text-[11px] font-semibold text-slate-300">Clear all</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <View className="mt-2 flex-1">
          {loading ? (
            <View className="flex-1 items-center justify-center px-6 py-10">
              <ActivityIndicator />
              <Text className="mt-2 text-[12px] text-slate-400">Loading passive skills…</Text>
            </View>
          ) : error ? (
            <View className="px-4 py-8">
              <LiquidGlass
                interactive={false}
                tinted
                tintColor="#7f1d1d"
                showFallbackBackground
                style={{ borderRadius: 18 }}
              >
                <View className="rounded-2xl border border-red-400/25 bg-red-950/30 p-4">
                  <Text className="text-[13px] font-semibold text-red-100">Couldn’t load passive skills</Text>
                  <Text className="mt-1 text-[11px] text-red-200/80">{error}</Text>
                </View>
              </LiquidGlass>
            </View>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {filteredSkills.map((skill) => {
                const selectedKey = skill.name.toLowerCase();
                const isSelected = selected.some((name) => name.toLowerCase() === selectedKey);
                const atLimit = selected.length >= MAX_PASSIVE_SKILLS;

                return (
                  <PassiveSkillPickerRow
                    key={selectedKey}
                    skill={skill}
                    selected={isSelected}
                    disabled={atLimit}
                    onPress={() => toggleSkill(skill.name)}
                  />
                );
              })}

              {filteredSkills.length === 0 ? (
                <View className="px-6 py-10">
                  <Text className="text-center text-[13px] text-slate-300">No passive skills found.</Text>
                </View>
              ) : null}
            </ScrollView>
          )}
        </View>
      </BottomSheetModal>
    </View>
  );
}
