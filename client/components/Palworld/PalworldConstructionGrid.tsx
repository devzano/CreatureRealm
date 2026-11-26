// components/Palworld/PalworldConstructionGrid.tsx
import React, { useMemo } from "react";
import { ActivityIndicator, Pressable, Text, View, useWindowDimensions } from "react-native";

import PalworldDashboardGrid, { type DashboardCategory } from "@/components/Palworld/PalworldDashboardGrid";
import { usePalworldDashboardOrderStore } from "@/store/palworldDashboardOrderStore";

import type { StorageIndexItem } from "@/lib/palworld/construction/paldbStorage";
import StorageGrid from "@/components/Palworld/Construction/StorageGrid";
import type { FoundationsIndexItem } from "@/lib/palworld/construction/paldbFoundations";
import FoundationGrid from "@/components/Palworld/Construction/FoundationsGrid";
import type { FurnitureIndexItem } from "@/lib/palworld/construction/paldbFurniture";
import FurnitureGrid from "@/components/Palworld/Construction/FurnitureGrid";
import type { DefensesIndexItem } from "@/lib/palworld/construction/paldbDefenses";
import DefensesGrid from "@/components/Palworld/Construction/DefensesGrid";
import type { FoodIndexItem } from "@/lib/palworld/construction/paldbFood";
import FoodGrid from "@/components/Palworld/Construction/FoodGrid";
import type { InfrastructureIndexItem } from "@/lib/palworld/construction/paldbInfrastructure";
import InfrastructureGrid from "@/components/Palworld/Construction/InfrastructureGrid";
import type { LightingIndexItem } from "@/lib/palworld/construction/paldbLighting";
import LightingGrid from "@/components/Palworld/Construction/LightingGrid";
import type { ProductionIndexItem } from "@/lib/palworld/construction/paldbProduction";
import ProductionGrid from "@/components/Palworld/Construction/ProductionGrid";
import type { PalConstructionIndexItem } from "@/lib/palworld/construction/paldbPal";
import PalGrid from "@/components/Palworld/Construction/PalGrid";
import type { OtherIndexItem } from "@/lib/palworld/construction/paldbOther";
import OtherGrid from "@/components/Palworld/Construction/OtherGrid";
import SpecialConstructionGrid from "@/components/Palworld/Construction/SpecialConstructionGrid";
import PalExpeditionsGrid from "@/components/Palworld/Construction/PalExpeditionsGrid";
import FishingShadowsGrid from "@/components/Palworld/Construction/FishingShadowsGrid";
import {
  fetchExpeditionStationDetail,
  fetchFishingPondDetail,
  type FishingShadowEntry,
  type PalExpeditionEntry,
  type SpecialConstructionIndexItem,
} from "@/lib/palworld/construction/paldbSpecialStructures";

type PalworldConstructionGridProps = {
  storage: StorageIndexItem[];
  foundations: FoundationsIndexItem[];
  furniture: FurnitureIndexItem[];
  defenses: DefensesIndexItem[];
  food: FoodIndexItem[];
  infrastructure: InfrastructureIndexItem[];
  lighting: LightingIndexItem[];
  production: ProductionIndexItem[];
  palConstruction: PalConstructionIndexItem[];
  expeditionStation: SpecialConstructionIndexItem[];
  palExpeditions: PalExpeditionEntry[];
  fishingPond: SpecialConstructionIndexItem[];
  fishingShadows: FishingShadowEntry[];
  otherConstruction: OtherIndexItem[];

  search: string;
  categoryStatus: Record<ConstructionCategoryKey, ConstructionCategoryStatus>;
  onLoadSection?: (key: ConstructionSectionKey) => void;
  onRetryCategory?: (key: ConstructionCategoryKey) => void;
  onRetryFailed?: () => void;
};

export type ConstructionCategoryKey =
  | "storage"
  | "foundations"
  | "furniture"
  | "defenses"
  | "food"
  | "infrastructure"
  | "lighting"
  | "production"
  | "palConstruction"
  | "expeditionStation"
  | "palExpeditions"
  | "fishingPond"
  | "fishingShadows"
  | "other";

export type ConstructionCategoryStatus = {
  loading: boolean;
  loaded: boolean;
  error: string | null;
};

export type ConstructionSectionKey =
  | "fieldOperations"
  | "securityLighting"
  | "workshopsPal"
  | "baseUtilities"
  | "decorMisc"
  | "storageStructures";

type PreviewItem = { name: string };

type SectionStatus = {
  loading: boolean;
  loaded: boolean;
  error: string | null;
};

function buildHaystack(parts: any[]) {
  return parts
    .map((x) => (x == null ? "" : String(x)))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function filterList<T>(items: T[] | undefined, search: string, build: (it: T) => string): T[] {
  const arr = Array.isArray(items) ? items : [];
  const s = (search ?? "").trim().toLowerCase();
  if (!s) return arr;
  return arr.filter((it) => build(it).includes(s));
}

function safeName(x: any): string {
  const name =
    String(x?.name ?? "").trim() ||
    String(x?.title ?? "").trim() ||
    String(x?.label ?? "").trim() ||
    String(x?.categoryText ?? "").trim();
  if (name) return name;

  const slug = String(x?.slug ?? "").trim();
  return slug ? slug.replace(/_/g, " ").trim() : "Unknown";
}

function toPreviewItems(list: any[], max = 6): PreviewItem[] {
  const arr = Array.isArray(list) ? list : [];
  const out: PreviewItem[] = [];
  for (const it of arr) {
    const n = safeName(it);
    if (!n) continue;
    out.push({ name: n });
    if (out.length >= max) break;
  }
  return out;
}

function previewOrFallback(list: any[], fallback: string[], max = 6): PreviewItem[] {
  const preview = toPreviewItems(list, max);
  return preview.length ? preview : fallback.slice(0, max).map((name) => ({ name }));
}

const DEFAULT_SECTION_ORDER: ConstructionSectionKey[] = [
  "fieldOperations",
  "securityLighting",
  "workshopsPal",
  "baseUtilities",
  "decorMisc",
  "storageStructures",
];

function combineStatuses(
  categoryStatus: Record<ConstructionCategoryKey, ConstructionCategoryStatus>,
  keys: ConstructionCategoryKey[]
): SectionStatus {
  return {
    loading: keys.some((key) => categoryStatus[key].loading),
    loaded: keys.every((key) => categoryStatus[key].loaded),
    error: keys.map((key) => categoryStatus[key].error).find(Boolean) ?? null,
  };
}

function SubsectionBlock(props: {
  title: string;
  subtitle?: string;
  shown: number;
  total: number;
  status: SectionStatus;
  onRetry?: () => void;
  children: React.ReactNode;
}) {
  const { title, subtitle, shown, total, status, onRetry, children } = props;
  const isEmpty = shown === 0;
  const showCounts = status.loaded || shown > 0 || total > 0;

  return (
    <View className="mt-4">
      <View className="px-4 mb-2">
        <Text className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">{title}</Text>
        <Text className="text-[11px] text-white/35 mt-0.5">
          {subtitle ?? ""}
          {showCounts ? `${subtitle ? " • " : ""}${shown} / ${total}` : ""}
        </Text>
      </View>

      {status.loading && isEmpty ? (
        <View className="mx-4 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-3">
          <View className="flex-row items-center">
            <ActivityIndicator size="small" />
            <Text className="ml-2 text-[11px] text-white/60">Loading {title.toLowerCase()}...</Text>
          </View>
        </View>
      ) : status.error && isEmpty ? (
        <View className="mx-4 rounded-2xl border border-rose-400/25 bg-rose-400/10 px-3 py-3">
          <Text className="text-[11px] text-rose-100">{status.error}</Text>
          {onRetry ? (
            <Pressable onPress={onRetry} className="mt-2 self-start px-3 py-1.5 rounded-full border border-rose-300/30 bg-rose-400/10">
              <Text className="text-[10px] font-semibold text-rose-100">Retry</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <>
          {status.error && shown > 0 ? (
            <View className="mx-4 mb-2 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 flex-row items-center justify-between">
              <View className="flex-row items-center flex-1">
                <Text className="ml-2 text-[11px] text-white/55" numberOfLines={1}>
                  {status.error}
                </Text>
              </View>
              {onRetry ? (
                <Pressable onPress={onRetry} className="ml-2 px-2 py-1 rounded-full border border-rose-300/25 bg-rose-400/10">
                  <Text className="text-[10px] font-semibold text-rose-100">Retry</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {children}
        </>
      )}
    </View>
  );
}

const PalworldConstructionGrid: React.FC<PalworldConstructionGridProps> = ({
  storage,
  foundations,
  furniture,
  defenses,
  food,
  infrastructure,
  lighting,
  production,
  palConstruction,
  expeditionStation,
  palExpeditions,
  fishingPond,
  fishingShadows,
  otherConstruction,
  search,
  categoryStatus,
  onLoadSection,
  onRetryCategory,
}) => {
  const { width } = useWindowDimensions();
  const cols3 = width >= 540 ? 4 : 3;
  const cols2 = width >= 540 ? 3 : 2;
  const normalizedSearch = (search ?? "").trim().toLowerCase();

  const filteredStorage = useMemo(
    () =>
      filterList(storage, normalizedSearch, (s) =>
        buildHaystack([
          s.name,
          s.slug,
          s.categoryText,
          s.technologyLevel,
          s.slots,
          s.workSuitability?.name,
          s.workSuitability?.level,
          s.description,
          (s.recipe ?? []).map((r: any) => `${r.name} ${r.slug} ${r.qty}`).join(" "),
        ])
      ),
    [storage, normalizedSearch]
  );

  const filteredFoundations = useMemo(
    () =>
      filterList(foundations, normalizedSearch, (x: any) =>
        buildHaystack([
          x.name,
          x.slug,
          x.categoryText,
          x.technologyLevel,
          x.description,
          x.health,
          (x.recipe ?? []).map((r: any) => `${r.name} ${r.slug} ${r.qty}`).join(" "),
        ])
      ),
    [foundations, normalizedSearch]
  );

  const filteredFurniture = useMemo(
    () =>
      filterList(furniture, normalizedSearch, (x: any) =>
        buildHaystack([
          x.name,
          x.slug,
          x.categoryText,
          x.technologyLevel,
          x.description,
          x.comfort,
          x.durability,
          (x.recipe ?? []).map((r: any) => `${r.name} ${r.slug} ${r.qty}`).join(" "),
        ])
      ),
    [furniture, normalizedSearch]
  );

  const filteredDefenses = useMemo(
    () =>
      filterList(defenses, normalizedSearch, (x: any) =>
        buildHaystack([
          x.name,
          x.slug,
          x.categoryText,
          x.technologyLevel,
          x.description,
          x.health,
          x.attack,
          x.range,
          (x.recipe ?? []).map((r: any) => `${r.name} ${r.slug} ${r.qty}`).join(" "),
        ])
      ),
    [defenses, normalizedSearch]
  );

  const filteredFood = useMemo(
    () =>
      filterList(food, normalizedSearch, (x: any) =>
        buildHaystack([
          x.name,
          x.slug,
          x.categoryText,
          x.technologyLevel,
          x.description,
          x.nutrition,
          x.sanity,
          (x.recipe ?? []).map((r: any) => `${r.name} ${r.slug} ${r.qty}`).join(" "),
        ])
      ),
    [food, normalizedSearch]
  );

  const filteredInfrastructure = useMemo(
    () =>
      filterList(infrastructure, normalizedSearch, (x: any) =>
        buildHaystack([
          x.name,
          x.slug,
          x.categoryText,
          x.technologyLevel,
          x.description,
          x.power,
          x.workSuitability?.name,
          x.workSuitability?.level,
          (x.recipe ?? []).map((r: any) => `${r.name} ${r.slug} ${r.qty}`).join(" "),
        ])
      ),
    [infrastructure, normalizedSearch]
  );

  const filteredLighting = useMemo(
    () =>
      filterList(lighting, normalizedSearch, (x: any) =>
        buildHaystack([
          x.name,
          x.slug,
          x.categoryText,
          x.technologyLevel,
          x.description,
          x.power,
          x.brightness,
          (x.recipe ?? []).map((r: any) => `${r.name} ${r.slug} ${r.qty}`).join(" "),
        ])
      ),
    [lighting, normalizedSearch]
  );

  const filteredProduction = useMemo(
    () =>
      filterList(production, normalizedSearch, (x: any) =>
        buildHaystack([
          x.name,
          x.slug,
          x.categoryText,
          x.technologyLevel,
          x.description,
          x.workSuitability?.name,
          x.workSuitability?.level,
          x.power,
          (x.recipe ?? []).map((r: any) => `${r.name} ${r.slug} ${r.qty}`).join(" "),
        ])
      ),
    [production, normalizedSearch]
  );

  const filteredPalConstruction = useMemo(
    () =>
      filterList(palConstruction, normalizedSearch, (x: any) =>
        buildHaystack([x.name, x.slug, x.categoryText, x.technologyLevel, x.description, x.palName, x.palSlug])
      ),
    [palConstruction, normalizedSearch]
  );

  const filteredOther = useMemo(
    () =>
      filterList(otherConstruction, normalizedSearch, (x: any) =>
        buildHaystack([
          x.name,
          x.slug,
          x.categoryText,
          x.technologyLevel,
          x.description,
          (x.recipe ?? []).map((r: any) => `${r.name} ${r.slug} ${r.qty}`).join(" "),
        ])
      ),
    [otherConstruction, normalizedSearch]
  );

  const filteredExpeditionStation = useMemo(
    () =>
      filterList(expeditionStation, normalizedSearch, (x) =>
        buildHaystack([
          x.name,
          x.slug,
          x.categoryText,
          x.technologyLevel,
          x.description,
          x.workSuitability?.name,
          x.workSuitability?.level,
          (x.recipe ?? []).map((r) => `${r.name} ${r.slug} ${r.qty}`).join(" "),
          (x.detailRows ?? []).map((row) => `${row.label} ${row.value}`).join(" "),
        ])
      ),
    [expeditionStation, normalizedSearch]
  );

  const filteredPalExpeditions = useMemo(
    () =>
      filterList(palExpeditions, normalizedSearch, (entry) =>
        buildHaystack([
          entry.name,
          entry.slug,
          entry.objective,
          entry.risk,
          entry.duration,
          entry.recommendedFirepower,
          entry.requiredType,
          entry.rewards.map((reward) => `${reward.name} ${reward.quantityText ?? ""} ${reward.chanceText ?? ""}`).join(" "),
        ])
      ),
    [palExpeditions, normalizedSearch]
  );

  const filteredFishingPond = useMemo(
    () =>
      filterList(fishingPond, normalizedSearch, (x) =>
        buildHaystack([
          x.name,
          x.slug,
          x.categoryText,
          x.technologyLevel,
          x.description,
          x.workSuitability?.name,
          x.workSuitability?.level,
          (x.recipe ?? []).map((r) => `${r.name} ${r.slug} ${r.qty}`).join(" "),
          (x.detailRows ?? []).map((row) => `${row.label} ${row.value}`).join(" "),
        ])
      ),
    [fishingPond, normalizedSearch]
  );

  const filteredFishingShadows = useMemo(
    () =>
      filterList(fishingShadows, normalizedSearch, (entry) =>
        buildHaystack([
          entry.shadowSize,
          entry.kind,
          entry.name,
          entry.slug,
          entry.levelText,
          entry.quantityText,
          entry.chanceText,
          entry.isAlpha ? "alpha" : "",
        ])
      ),
    [fishingShadows, normalizedSearch]
  );

  const totalShown =
    filteredStorage.length +
    filteredFoundations.length +
    filteredFurniture.length +
    filteredDefenses.length +
    filteredFood.length +
    filteredInfrastructure.length +
    filteredLighting.length +
    filteredProduction.length +
    filteredPalConstruction.length +
    filteredExpeditionStation.length +
    filteredPalExpeditions.length +
    filteredFishingPond.length +
    filteredFishingShadows.length +
    filteredOther.length;

  const totalAll =
    (storage?.length ?? 0) +
    (foundations?.length ?? 0) +
    (furniture?.length ?? 0) +
    (defenses?.length ?? 0) +
    (food?.length ?? 0) +
    (infrastructure?.length ?? 0) +
    (lighting?.length ?? 0) +
    (production?.length ?? 0) +
    (palConstruction?.length ?? 0) +
    (expeditionStation?.length ?? 0) +
    (palExpeditions?.length ?? 0) +
    (fishingPond?.length ?? 0) +
    (fishingShadows?.length ?? 0) +
    (otherConstruction?.length ?? 0);

  const categories: DashboardCategory<ConstructionSectionKey>[] = useMemo(() => {
    const storageStatus = combineStatuses(categoryStatus, ["storage"]);
    const foundationsStatus = combineStatuses(categoryStatus, ["foundations"]);
    const furnitureStatus = combineStatuses(categoryStatus, ["furniture"]);
    const defensesStatus = combineStatuses(categoryStatus, ["defenses"]);
    const foodStatus = combineStatuses(categoryStatus, ["food"]);
    const infrastructureStatus = combineStatuses(categoryStatus, ["infrastructure"]);
    const lightingStatus = combineStatuses(categoryStatus, ["lighting"]);
    const productionStatus = combineStatuses(categoryStatus, ["production"]);
    const palStatus = combineStatuses(categoryStatus, ["palConstruction"]);
    const otherStatus = combineStatuses(categoryStatus, ["other"]);
    const storageStructuresStatus = combineStatuses(categoryStatus, ["storage", "foundations"]);
    const decorMiscStatus = combineStatuses(categoryStatus, ["furniture", "other"]);
    const securityLightingStatus = combineStatuses(categoryStatus, ["defenses", "lighting"]);
    const baseUtilitiesStatus = combineStatuses(categoryStatus, ["food", "infrastructure"]);
    const workshopsPalStatus = combineStatuses(categoryStatus, ["production", "palConstruction"]);
    const fieldOperationsStatus = combineStatuses(categoryStatus, [
      "expeditionStation",
      "palExpeditions",
      "fishingPond",
      "fishingShadows",
    ]);

    return [
      {
        key: "fieldOperations",
        title: "Field Operations",
        subtitle: "Fishing + Expeditions",
        shown: filteredExpeditionStation.length + filteredPalExpeditions.length + filteredFishingPond.length + filteredFishingShadows.length,
        total: (expeditionStation?.length ?? 0) + (palExpeditions?.length ?? 0) + (fishingPond?.length ?? 0) + (fishingShadows?.length ?? 0),
        items: [...filteredExpeditionStation, ...filteredPalExpeditions, ...filteredFishingPond, ...filteredFishingShadows] as any[],
        previewItems: previewOrFallback(
          [...filteredExpeditionStation, ...filteredPalExpeditions, ...filteredFishingPond, ...filteredFishingShadows],
          ["Pal Expedition Station", "Pal Expeditions", "Fishing Pond", "Fishing Shadows"],
          6
        ),
        isLoading: fieldOperationsStatus.loading,
        isLoaded: fieldOperationsStatus.loaded,
        error: fieldOperationsStatus.error,
        preserveWhenSearching: true,
        onOpen: onLoadSection ? () => onLoadSection("fieldOperations") : null,
        onRetry: onLoadSection ? () => onLoadSection("fieldOperations") : null,
        render: () => (
          <View>
            <SubsectionBlock
              title="Pal Expedition Station"
              subtitle="Station"
              shown={filteredExpeditionStation.length}
              total={expeditionStation?.length ?? 0}
              status={combineStatuses(categoryStatus, ["expeditionStation"])}
              onRetry={onRetryCategory ? () => onRetryCategory("expeditionStation") : undefined}
            >
              <SpecialConstructionGrid
                items={filteredExpeditionStation}
                fetchDetail={fetchExpeditionStationDetail}
                typeLabel="Pal Station"
                numColumns={cols2}
                emptyText="No expedition station data found. Try a different search."
              />
            </SubsectionBlock>
            <SubsectionBlock
              title="Pal Expeditions"
              subtitle="Routes"
              shown={filteredPalExpeditions.length}
              total={palExpeditions?.length ?? 0}
              status={combineStatuses(categoryStatus, ["palExpeditions"])}
              onRetry={onRetryCategory ? () => onRetryCategory("palExpeditions") : undefined}
            >
              <PalExpeditionsGrid items={filteredPalExpeditions} numColumns={cols2} emptyText="No expedition routes found. Try a different search." />
            </SubsectionBlock>
            <SubsectionBlock
              title="Fishing Pond"
              subtitle="Structure"
              shown={filteredFishingPond.length}
              total={fishingPond?.length ?? 0}
              status={combineStatuses(categoryStatus, ["fishingPond"])}
              onRetry={onRetryCategory ? () => onRetryCategory("fishingPond") : undefined}
            >
              <SpecialConstructionGrid
                items={filteredFishingPond}
                fetchDetail={fetchFishingPondDetail}
                typeLabel="Fishing"
                numColumns={cols2}
                emptyText="No fishing pond data found. Try a different search."
              />
            </SubsectionBlock>
            <SubsectionBlock
              title="Fishing Shadows"
              subtitle="Small + Medium + Big"
              shown={filteredFishingShadows.length}
              total={fishingShadows?.length ?? 0}
              status={combineStatuses(categoryStatus, ["fishingShadows"])}
              onRetry={onRetryCategory ? () => onRetryCategory("fishingShadows") : undefined}
            >
              <FishingShadowsGrid items={filteredFishingShadows} numColumns={cols3} emptyText="No fishing shadow data found. Try a different search." />
            </SubsectionBlock>
          </View>
        ),
      },
      {
        key: "securityLighting",
        title: "Security & Lighting",
        subtitle: "Defenses + Lamps",
        shown: filteredDefenses.length + filteredLighting.length,
        total: (defenses?.length ?? 0) + (lighting?.length ?? 0),
        items: [...filteredDefenses, ...filteredLighting] as any[],
        previewItems: previewOrFallback([...filteredDefenses, ...filteredLighting], ["Defenses", "Lighting"], 6),
        isLoading: securityLightingStatus.loading,
        isLoaded: securityLightingStatus.loaded,
        error: securityLightingStatus.error,
        preserveWhenSearching: true,
        onOpen: onLoadSection ? () => onLoadSection("securityLighting") : null,
        onRetry: onLoadSection ? () => onLoadSection("securityLighting") : null,
        render: () => (
          <View>
            <SubsectionBlock title="Defenses" shown={filteredDefenses.length} total={defenses?.length ?? 0} status={defensesStatus} onRetry={onRetryCategory ? () => onRetryCategory("defenses") : undefined}>
              <DefensesGrid items={filteredDefenses as any} numColumns={cols3} emptyText="No defenses found. Try a different search." />
            </SubsectionBlock>
            <SubsectionBlock title="Lighting" shown={filteredLighting.length} total={lighting?.length ?? 0} status={lightingStatus} onRetry={onRetryCategory ? () => onRetryCategory("lighting") : undefined}>
              <LightingGrid items={filteredLighting as any} numColumns={cols3} emptyText="No lighting found. Try a different search." />
            </SubsectionBlock>
          </View>
        ),
      },
      {
        key: "workshopsPal",
        title: "Workshops & Pal Facilities",
        subtitle: "Production + Pal",
        shown: filteredProduction.length + filteredPalConstruction.length,
        total: (production?.length ?? 0) + (palConstruction?.length ?? 0),
        items: [...filteredProduction, ...filteredPalConstruction] as any[],
        previewItems: previewOrFallback([...filteredProduction, ...filteredPalConstruction], ["Production", "Pal Facilities"], 6),
        isLoading: workshopsPalStatus.loading,
        isLoaded: workshopsPalStatus.loaded,
        error: workshopsPalStatus.error,
        preserveWhenSearching: true,
        onOpen: onLoadSection ? () => onLoadSection("workshopsPal") : null,
        onRetry: onLoadSection ? () => onLoadSection("workshopsPal") : null,
        render: () => (
          <View>
            <SubsectionBlock title="Production" shown={filteredProduction.length} total={production?.length ?? 0} status={productionStatus} onRetry={onRetryCategory ? () => onRetryCategory("production") : undefined}>
              <ProductionGrid items={filteredProduction as any} numColumns={cols3} emptyText="No production found. Try a different search." />
            </SubsectionBlock>
            <SubsectionBlock title="Pal Facilities" shown={filteredPalConstruction.length} total={palConstruction?.length ?? 0} status={palStatus} onRetry={onRetryCategory ? () => onRetryCategory("palConstruction") : undefined}>
              <PalGrid items={filteredPalConstruction as any} numColumns={cols3} emptyText="No pal construction found. Try a different search." />
            </SubsectionBlock>
          </View>
        ),
      },
      {
        key: "baseUtilities",
        title: "Base Utilities",
        subtitle: "Food + Infrastructure",
        shown: filteredFood.length + filteredInfrastructure.length,
        total: (food?.length ?? 0) + (infrastructure?.length ?? 0),
        items: [...filteredFood, ...filteredInfrastructure] as any[],
        previewItems: previewOrFallback([...filteredFood, ...filteredInfrastructure], ["Food Stations", "Infrastructure"], 6),
        isLoading: baseUtilitiesStatus.loading,
        isLoaded: baseUtilitiesStatus.loaded,
        error: baseUtilitiesStatus.error,
        preserveWhenSearching: true,
        onOpen: onLoadSection ? () => onLoadSection("baseUtilities") : null,
        onRetry: onLoadSection ? () => onLoadSection("baseUtilities") : null,
        render: () => (
          <View>
            <SubsectionBlock title="Food" shown={filteredFood.length} total={food?.length ?? 0} status={foodStatus} onRetry={onRetryCategory ? () => onRetryCategory("food") : undefined}>
              <FoodGrid items={filteredFood as any} numColumns={cols3} emptyText="No food found. Try a different search." />
            </SubsectionBlock>
            <SubsectionBlock title="Infrastructure" shown={filteredInfrastructure.length} total={infrastructure?.length ?? 0} status={infrastructureStatus} onRetry={onRetryCategory ? () => onRetryCategory("infrastructure") : undefined}>
              <InfrastructureGrid items={filteredInfrastructure as any} numColumns={cols3} emptyText="No infrastructure found. Try a different search." />
            </SubsectionBlock>
          </View>
        ),
      },
      {
        key: "decorMisc",
        title: "Decor & Misc",
        subtitle: "Furniture + Other",
        shown: filteredFurniture.length + filteredOther.length,
        total: (furniture?.length ?? 0) + (otherConstruction?.length ?? 0),
        items: [...filteredFurniture, ...filteredOther] as any[],
        previewItems: previewOrFallback([...filteredFurniture, ...filteredOther], ["Furniture", "Other Construction"], 6),
        isLoading: decorMiscStatus.loading,
        isLoaded: decorMiscStatus.loaded,
        error: decorMiscStatus.error,
        preserveWhenSearching: true,
        onOpen: onLoadSection ? () => onLoadSection("decorMisc") : null,
        onRetry: onLoadSection ? () => onLoadSection("decorMisc") : null,
        render: () => (
          <View>
            <SubsectionBlock title="Furniture" shown={filteredFurniture.length} total={furniture?.length ?? 0} status={furnitureStatus} onRetry={onRetryCategory ? () => onRetryCategory("furniture") : undefined}>
              <FurnitureGrid items={filteredFurniture as any} numColumns={cols3} emptyText="No furniture found. Try a different search." />
            </SubsectionBlock>
            <SubsectionBlock title="Other" shown={filteredOther.length} total={otherConstruction?.length ?? 0} status={otherStatus} onRetry={onRetryCategory ? () => onRetryCategory("other") : undefined}>
              <OtherGrid items={filteredOther as any} numColumns={cols3} emptyText="No other construction found. Try a different search." />
            </SubsectionBlock>
          </View>
        ),
      },
      {
        key: "storageStructures",
        title: "Storage & Structures",
        subtitle: "Storage + Foundations",
        shown: filteredStorage.length + filteredFoundations.length,
        total: (storage?.length ?? 0) + (foundations?.length ?? 0),
        items: [...filteredStorage, ...filteredFoundations] as any[],
        previewItems: previewOrFallback([...filteredStorage, ...filteredFoundations], ["Storage", "Foundations"], 6),
        isLoading: storageStructuresStatus.loading,
        isLoaded: storageStructuresStatus.loaded,
        error: storageStructuresStatus.error,
        preserveWhenSearching: true,
        onOpen: onLoadSection ? () => onLoadSection("storageStructures") : null,
        onRetry: onLoadSection ? () => onLoadSection("storageStructures") : null,
        render: () => (
          <View>
            <SubsectionBlock title="Storage" shown={filteredStorage.length} total={storage?.length ?? 0} status={storageStatus} onRetry={onRetryCategory ? () => onRetryCategory("storage") : undefined}>
              <StorageGrid items={filteredStorage as any} numColumns={cols3} emptyText="No storage found. Try a different search." />
            </SubsectionBlock>
            <SubsectionBlock title="Foundations" shown={filteredFoundations.length} total={foundations?.length ?? 0} status={foundationsStatus} onRetry={onRetryCategory ? () => onRetryCategory("foundations") : undefined}>
              <FoundationGrid items={filteredFoundations as any} numColumns={cols3} emptyText="No foundations found. Try a different search." />
            </SubsectionBlock>
          </View>
        ),
      },
    ];
  }, [
    categoryStatus,
    filteredStorage,
    filteredFoundations,
    filteredFurniture,
    filteredDefenses,
    filteredFood,
    filteredInfrastructure,
    filteredLighting,
    filteredProduction,
    filteredPalConstruction,
    filteredExpeditionStation,
    filteredPalExpeditions,
    filteredFishingPond,
    filteredFishingShadows,
    filteredOther,
    storage,
    foundations,
    furniture,
    defenses,
    food,
    infrastructure,
    lighting,
    production,
    palConstruction,
    expeditionStation,
    palExpeditions,
    fishingPond,
    fishingShadows,
    otherConstruction,
    onLoadSection,
    onRetryCategory,
  ]);

  const loadingCategoryCount = categories.filter((category) => !!category.isLoading).length;

  const orderKey = "palworld.construction.sections" as const;
  const storedOrder = usePalworldDashboardOrderStore((s) => s.orders[orderKey]) as ConstructionSectionKey[] | undefined;
  const saveOrder = usePalworldDashboardOrderStore((s) => s.setOrder);
  const reorderEnabled = !normalizedSearch;
  const effectiveOrder = (storedOrder?.length ? storedOrder : DEFAULT_SECTION_ORDER) as ConstructionSectionKey[];

  return (
    <PalworldDashboardGrid<ConstructionSectionKey>
      search={search}
      totalShown={totalShown}
      totalAll={totalAll}
      categories={categories}
      isLoading={loadingCategoryCount > 0}
      loadingLabel="Loading construction categories…"
      showLoadingIndicators={false}
      showSelectedLoadingIndicators
      hideUnloadedCounts
      cardActionLabel="Tap To Open"
      summaryLabel="Construction sections"
      reorderEnabled={reorderEnabled}
      defaultOrder={DEFAULT_SECTION_ORDER}
      order={effectiveOrder}
      onOrderChange={(next) => saveOrder(orderKey, next as string[])}
      previewMax={3}
    />
  );
};

export default PalworldConstructionGrid;
