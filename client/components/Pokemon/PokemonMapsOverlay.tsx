import React from "react";

import {
  AlabasterIcelandsMapModal,
  AncientRetreatMapModal,
  ChargestoneCavernMapModal,
  CobaltCoastlandsMapModal,
  CoronetHighlandsMapModal,
  CrimsonMirelandsMapModal,
  GrandUndergroundMapModal,
  IndigoDiskMapModal,
  JubilifeVillageMapModal,
  KitakamiRegionMapModal,
  LumioseMapModal,
  ObsidianFieldlandsMapModal,
  PaldeaRegionMapModal,
  TorchlitLabyrinthMapModal,
} from "@/components/Pokemon/PokemonMaps";
import type { PokemonMapKey } from "@/components/Pokemon/PokemonMapsTab";

type PokemonMapsOverlayProps = {
  selectedMap: PokemonMapKey | null;
  onClose: () => void;
};

export default function PokemonMapsOverlay({
  selectedMap,
  onClose,
}: PokemonMapsOverlayProps) {
  return (
    <>
      <LumioseMapModal visible={selectedMap === "lumiose"} onClose={onClose} />
      <ObsidianFieldlandsMapModal
        visible={selectedMap === "obsidian"}
        onClose={onClose}
      />
      <CobaltCoastlandsMapModal
        visible={selectedMap === "cobalt"}
        onClose={onClose}
      />
      <CrimsonMirelandsMapModal
        visible={selectedMap === "crimson"}
        onClose={onClose}
      />
      <AncientRetreatMapModal
        visible={selectedMap === "ancientRetreat"}
        onClose={onClose}
      />
      <JubilifeVillageMapModal
        visible={selectedMap === "jubilife"}
        onClose={onClose}
      />
      <AlabasterIcelandsMapModal
        visible={selectedMap === "alabaster"}
        onClose={onClose}
      />
      <CoronetHighlandsMapModal
        visible={selectedMap === "coronet"}
        onClose={onClose}
      />
      <PaldeaRegionMapModal visible={selectedMap === "paldea"} onClose={onClose} />
      <KitakamiRegionMapModal
        visible={selectedMap === "kitakami"}
        onClose={onClose}
      />
      <IndigoDiskMapModal
        visible={selectedMap === "indigoDisk"}
        onClose={onClose}
      />
      <TorchlitLabyrinthMapModal
        visible={selectedMap === "torchlitLabyrinth"}
        onClose={onClose}
      />
      <ChargestoneCavernMapModal
        visible={selectedMap === "chargestoneCavern"}
        onClose={onClose}
      />
      <GrandUndergroundMapModal
        visible={selectedMap === "grandUnderground"}
        onClose={onClose}
      />
    </>
  );
}
