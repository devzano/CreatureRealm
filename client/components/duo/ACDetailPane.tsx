// components/duo/ACDetailPane.tsx
// Renders an Animal Crossing detail route inside the iPhone Duo split pane.
// The screens read their `id` through useDetailParams(), which DuoSplitView provides.
import React from "react";

import type { AcDetailRoute } from "@/lib/duoSplit";
import ArtDetailPage from "@/app/(animalCrossing)/art/[id]";
import BugDetailPage from "@/app/(animalCrossing)/bug/[id]";
import ClothingDetailPage from "@/app/(animalCrossing)/clothing/[id]";
import FishDetailPage from "@/app/(animalCrossing)/fish/[id]";
import FossilDetailPage from "@/app/(animalCrossing)/fossil/[id]";
import FossilGroupPage from "@/app/(animalCrossing)/fossil-group/[id]";
import FurnitureDetailPage from "@/app/(animalCrossing)/furniture/[id]";
import GyroidDetailPage from "@/app/(animalCrossing)/gyroid/[id]";
import InteriorDetailPage from "@/app/(animalCrossing)/interior/[id]";
import ItemDetailPage from "@/app/(animalCrossing)/item/[id]";
import PhotoDetailPage from "@/app/(animalCrossing)/photo/[id]";
import RecipeDetailPage from "@/app/(animalCrossing)/recipe/[id]";
import SeaCreatureDetailPage from "@/app/(animalCrossing)/seaCreature/[id]";
import ToolDetailPage from "@/app/(animalCrossing)/tool/[id]";
import VillagerDetailPage from "@/app/(animalCrossing)/villager/[id]";

const SCREENS: Record<AcDetailRoute, React.ComponentType> = {
  art: ArtDetailPage,
  bug: BugDetailPage,
  clothing: ClothingDetailPage,
  fish: FishDetailPage,
  fossil: FossilDetailPage,
  "fossil-group": FossilGroupPage,
  furniture: FurnitureDetailPage,
  gyroid: GyroidDetailPage,
  interior: InteriorDetailPage,
  item: ItemDetailPage,
  photo: PhotoDetailPage,
  recipe: RecipeDetailPage,
  seaCreature: SeaCreatureDetailPage,
  tool: ToolDetailPage,
  villager: VillagerDetailPage,
};

export default function ACDetailPane({ route }: { route: AcDetailRoute }) {
  const Screen = SCREENS[route];
  return Screen ? <Screen /> : null;
}
