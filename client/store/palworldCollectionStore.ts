// store/palworldCollectionStore.ts
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type HuntMethod = "none" | "random" | "masuda" | "outbreak" | "other";

export type PalworldCollectionEntry = {
  caught: boolean;
  lucky: boolean;
  alpha: boolean;

  base: boolean;
  journal: boolean;
  mission: boolean;

  luckyHuntCount: number;
  luckyHuntMethod: HuntMethod;

  notes?: string;
  passiveSkillNames?: string[];
};

export type PalworldPartyPreset = {
  id: string;
  name: string;
  memberIds: string[];
};

export type PalworldPassivePreset = {
  id: string;
  name: string;
  passiveSkillNames: string[];
};

type Team = PalworldPartyPreset;

type PalworldCollectionState = {
  entries: Record<string, PalworldCollectionEntry>;
  favorites: Record<string, boolean>;
  teams: Record<string, Team>;
  activeTeamId: string | null;
  /** Whether the party presets row is shown above the Paldeck grid. */
  partyRowVisible: boolean;
  passivePresets: Record<string, PalworldPassivePreset[]>;
  activePassivePresetIds: Record<string, string>;

  toggleCaught: (dexId: string) => void;
  toggleLucky: (dexId: string) => void;
  toggleAlpha: (dexId: string) => void;
  clearPaldeckSelections: () => void;
  getEntry: (dexId: string) => PalworldCollectionEntry;

  toggleBase: (dexId: string) => void;
  toggleJournal: (dexId: string) => void;
  toggleMission: (dexId: string) => void;

  toggleFavorite: (dexId: string) => void;
  isFavorite: (dexId: string) => boolean;

  // lucky hunt
  incrementLuckyHuntCount: (dexId: string) => void;
  decrementLuckyHuntCount: (dexId: string) => void;
  setLuckyHuntMethod: (dexId: string, method: HuntMethod) => void;

  // notes
  setNotes: (dexId: string, notes: string) => void;

  // pal build tracking
  setPassiveSkillNames: (dexId: string, names: string[]) => void;
  togglePassiveSkillName: (dexId: string, name: string) => void;
  clearPassiveSkillNames: (dexId: string) => void;
  createPassivePreset: (dexId: string, name?: string) => string;
  renamePassivePreset: (dexId: string, presetId: string, name: string) => void;
  deletePassivePreset: (dexId: string, presetId: string) => void;
  setActivePassivePreset: (dexId: string, presetId: string) => void;
  setPassivePresetSkillNames: (dexId: string, presetId: string, names: string[]) => void;
  togglePassivePresetSkillName: (dexId: string, presetId: string, name: string) => void;

  // teams
  createPartyPreset: (name?: string) => string;
  renamePartyPreset: (teamId: string, name: string) => void;
  setActivePartyPreset: (teamId: string) => void;
  setPartyRowVisible: (visible: boolean) => void;
  togglePartyMember: (teamId: string, dexId: string) => void;
  clearPartyPreset: (teamId: string) => void;
  createTeam: (team: Omit<Team, "memberIds">) => string;
  addToTeam: (teamId: string, dexId: string) => void;
  removeFromTeam: (teamId: string, dexId: string) => void;
  deleteTeam: (teamId: string) => void;
};

const defaultEntry: PalworldCollectionEntry = {
  caught: false,
  lucky: false,
  alpha: false,

  base: false,
  journal: false,
  mission: false,

  luckyHuntCount: 0,
  luckyHuntMethod: "none",
  notes: "",
  passiveSkillNames: [],
};

function makeKey(dexId: string): string {
  const s = String(dexId ?? "").trim();
  return s;
}

function isEntryMeaningfullyEmpty(entry: PalworldCollectionEntry): boolean {
  return !entry.caught &&
    !entry.lucky &&
    !entry.alpha &&
    !entry.base &&
    !entry.journal &&
    !entry.mission &&
    !(entry.luckyHuntCount > 0) &&
    entry.luckyHuntMethod === "none" &&
    !String(entry.notes ?? "").trim() &&
    !(entry.passiveSkillNames?.length);
}

let teamCounter = 1;
let passivePresetCounter = 1;

const STORE_VERSION = 8;
const MAX_TEAM_MEMBERS = 5;
const DEFAULT_PASSIVE_PRESET_ID = "default";

function normalizePassiveSkillNames(names: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of names) {
    const name = String(raw ?? "").trim();
    if (!name) continue;

    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);

    if (out.length >= 4) break;
  }

  return out;
}

function normalizeMemberIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];

  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of ids) {
    const key = makeKey(String(raw ?? ""));
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(key);

    if (out.length >= MAX_TEAM_MEMBERS) break;
  }

  return out;
}

function makePassivePresetId(): string {
  return `passive-preset-${Date.now()}-${passivePresetCounter++}`;
}

function normalizePassivePresetList(raw: unknown, legacyNames: string[] = []): PalworldPassivePreset[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: PalworldPassivePreset[] = [];
  const seen = new Set<string>();

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const record = item as Partial<PalworldPassivePreset>;
    const id = String(record.id ?? "").trim() || makePassivePresetId();
    if (seen.has(id)) continue;
    seen.add(id);

    out.push({
      id,
      name: String(record.name ?? "").trim() || `Preset ${out.length + 1}`,
      passiveSkillNames: normalizePassiveSkillNames(
        Array.isArray(record.passiveSkillNames) ? record.passiveSkillNames : []
      ),
    });
  }

  const legacy = normalizePassiveSkillNames(legacyNames);
  if (out.length === 0 || legacy.length > 0) {
    const defaultIndex = out.findIndex((preset) => preset.id === DEFAULT_PASSIVE_PRESET_ID);
    if (defaultIndex >= 0 && legacy.length > 0 && out[defaultIndex].passiveSkillNames.length === 0) {
      out[defaultIndex] = { ...out[defaultIndex], passiveSkillNames: legacy };
    } else if (defaultIndex < 0) {
      out.unshift({
        id: DEFAULT_PASSIVE_PRESET_ID,
        name: "Default",
        passiveSkillNames: legacy,
      });
    }
  }

  return out;
}

function syncEntryPassiveSkills(
  entries: Record<string, PalworldCollectionEntry>,
  dexId: string,
  names: string[]
): Record<string, PalworldCollectionEntry> {
  const prev = entries[dexId] ?? defaultEntry;
  const nextEntry = {
    ...defaultEntry,
    ...prev,
    passiveSkillNames: normalizePassiveSkillNames(names),
  };

  const nextEntries = { ...entries };
  if (isEntryMeaningfullyEmpty(nextEntry)) delete nextEntries[dexId];
  else nextEntries[dexId] = nextEntry;

  return nextEntries;
}

function resolveActivePassivePreset(
  state: Pick<PalworldCollectionState, "entries" | "passivePresets" | "activePassivePresetIds">,
  dexId: string
) {
  const legacyNames = state.entries[dexId]?.passiveSkillNames ?? [];
  const presets = normalizePassivePresetList(state.passivePresets[dexId], legacyNames);
  const preferredId = state.activePassivePresetIds[dexId];
  const activePreset = presets.find((preset) => preset.id === preferredId) ?? presets[0] ?? null;
  return {
    presets,
    activePreset,
    activePresetId: activePreset?.id ?? DEFAULT_PASSIVE_PRESET_ID,
  };
}

export const usePalworldCollectionStore = create<PalworldCollectionState>()(
  persist(
    (set, get) => ({
      entries: {},
      favorites: {},
      teams: {},
      activeTeamId: null,
      partyRowVisible: true,
      passivePresets: {},
      activePassivePresetIds: {},

      toggleCaught: (dexId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;
          const prev = state.entries[key] ?? defaultEntry;

          return {
            entries: {
              ...state.entries,
              [key]: { ...defaultEntry, ...prev, caught: !prev.caught },
            },
          };
        }),

      toggleLucky: (dexId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;
          const prev = state.entries[key] ?? defaultEntry;

          return {
            entries: {
              ...state.entries,
              [key]: { ...defaultEntry, ...prev, lucky: !prev.lucky },
            },
          };
        }),

      toggleAlpha: (dexId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;
          const prev = state.entries[key] ?? defaultEntry;

          return {
            entries: {
              ...state.entries,
              [key]: { ...defaultEntry, ...prev, alpha: !prev.alpha },
            },
          };
        }),

      clearPaldeckSelections: () =>
        set((state) => {
          const nextEntries: Record<string, PalworldCollectionEntry> = {};

          for (const [rawKey, rawEntry] of Object.entries(state.entries)) {
            const key = makeKey(rawKey);
            if (!key) continue;

            const nextEntry = {
              ...defaultEntry,
              ...rawEntry,
              caught: false,
              lucky: false,
              alpha: false,
            };

            if (isEntryMeaningfullyEmpty(nextEntry)) continue;
            nextEntries[key] = nextEntry;
          }

          return { entries: nextEntries };
        }),

      getEntry: (dexId) => {
        const key = makeKey(dexId);
        if (!key) return defaultEntry;
        const raw = get().entries[key];
        return raw ? { ...defaultEntry, ...raw } : defaultEntry;
      },

      toggleBase: (dexId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;
          const prev = state.entries[key] ?? defaultEntry;

          return {
            entries: {
              ...state.entries,
              [key]: { ...defaultEntry, ...prev, base: !prev.base },
            },
          };
        }),

      toggleJournal: (dexId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;
          const prev = state.entries[key] ?? defaultEntry;

          return {
            entries: {
              ...state.entries,
              [key]: { ...defaultEntry, ...prev, journal: !prev.journal },
            },
          };
        }),

      toggleMission: (dexId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;
          const prev = state.entries[key] ?? defaultEntry;

          return {
            entries: {
              ...state.entries,
              [key]: { ...defaultEntry, ...prev, mission: !prev.mission },
            },
          };
        }),

      toggleFavorite: (dexId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;

          const next = { ...state.favorites };
          if (next[key]) delete next[key];
          else next[key] = true;

          return { favorites: next };
        }),

      isFavorite: (dexId) => {
        const key = makeKey(dexId);
        if (!key) return false;
        return !!get().favorites[key];
      },

      incrementLuckyHuntCount: (dexId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;

          const prev = state.entries[key] ?? defaultEntry;
          const nextCount = (prev.luckyHuntCount || 0) + 1;

          return {
            entries: {
              ...state.entries,
              [key]: { ...defaultEntry, ...prev, luckyHuntCount: nextCount },
            },
          };
        }),

      decrementLuckyHuntCount: (dexId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;

          const prev = state.entries[key] ?? defaultEntry;
          const nextCount = Math.max((prev.luckyHuntCount || 0) - 1, 0);

          return {
            entries: {
              ...state.entries,
              [key]: { ...defaultEntry, ...prev, luckyHuntCount: nextCount },
            },
          };
        }),

      setLuckyHuntMethod: (dexId, method) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;

          const prev = state.entries[key] ?? defaultEntry;

          return {
            entries: {
              ...state.entries,
              [key]: { ...defaultEntry, ...prev, luckyHuntMethod: method },
            },
          };
        }),

      setNotes: (dexId, notes) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;

          const prev = state.entries[key] ?? defaultEntry;

          return {
            entries: {
              ...state.entries,
              [key]: { ...defaultEntry, ...prev, notes },
            },
          };
        }),

      setPassiveSkillNames: (dexId, names) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;

          const nextNames = normalizePassiveSkillNames(names);
          const { presets, activePresetId } = resolveActivePassivePreset(state, key);
          const nextPresets = presets.map((preset) =>
            preset.id === activePresetId ? { ...preset, passiveSkillNames: nextNames } : preset
          );

          return {
            entries: syncEntryPassiveSkills(state.entries, key, nextNames),
            passivePresets: {
              ...state.passivePresets,
              [key]: nextPresets,
            },
            activePassivePresetIds: {
              ...state.activePassivePresetIds,
              [key]: activePresetId,
            },
          };
        }),

      togglePassiveSkillName: (dexId, name) =>
        set((state) => {
          const key = makeKey(dexId);
          const cleanName = String(name ?? "").trim();
          if (!key || !cleanName) return state;

          const prev = state.entries[key] ?? defaultEntry;
          const current = normalizePassiveSkillNames(prev.passiveSkillNames ?? []);
          const nextNames = current.some((n) => n.toLowerCase() === cleanName.toLowerCase())
            ? current.filter((n) => n.toLowerCase() !== cleanName.toLowerCase())
            : normalizePassiveSkillNames([...current, cleanName]);

          const { presets, activePresetId } = resolveActivePassivePreset(state, key);
          const nextPresets = presets.map((preset) =>
            preset.id === activePresetId ? { ...preset, passiveSkillNames: nextNames } : preset
          );

          return {
            entries: syncEntryPassiveSkills(state.entries, key, nextNames),
            passivePresets: {
              ...state.passivePresets,
              [key]: nextPresets,
            },
            activePassivePresetIds: {
              ...state.activePassivePresetIds,
              [key]: activePresetId,
            },
          };
        }),

      clearPassiveSkillNames: (dexId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;

          const { presets, activePresetId } = resolveActivePassivePreset(state, key);
          const nextPresets = presets.map((preset) =>
            preset.id === activePresetId ? { ...preset, passiveSkillNames: [] } : preset
          );

          return {
            entries: syncEntryPassiveSkills(state.entries, key, []),
            passivePresets: {
              ...state.passivePresets,
              [key]: nextPresets,
            },
            activePassivePresetIds: {
              ...state.activePassivePresetIds,
              [key]: activePresetId,
            },
          };
        }),

      createPassivePreset: (dexId, name) => {
        const key = makeKey(dexId);
        if (!key) return DEFAULT_PASSIVE_PRESET_ID;

        const presetId = makePassivePresetId();
        const presetName = String(name ?? "").trim() || `Preset ${(get().passivePresets[key]?.length ?? 0) + 1}`;

        set((state) => {
          const { presets } = resolveActivePassivePreset(state, key);
          return {
            passivePresets: {
              ...state.passivePresets,
              [key]: [...presets, { id: presetId, name: presetName, passiveSkillNames: [] }],
            },
            activePassivePresetIds: {
              ...state.activePassivePresetIds,
              [key]: presetId,
            },
            entries: syncEntryPassiveSkills(state.entries, key, []),
          };
        });

        return presetId;
      },

      renamePassivePreset: (dexId, presetId, name) =>
        set((state) => {
          const key = makeKey(dexId);
          const cleanName = String(name ?? "").trim();
          if (!key || !presetId || !cleanName) return state;

          const { presets } = resolveActivePassivePreset(state, key);
          return {
            passivePresets: {
              ...state.passivePresets,
              [key]: presets.map((preset) =>
                preset.id === presetId ? { ...preset, name: cleanName } : preset
              ),
            },
          };
        }),

      deletePassivePreset: (dexId, presetId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key || !presetId) return state;

          const { presets, activePresetId } = resolveActivePassivePreset(state, key);
          if (presets.length <= 1) return state;

          const nextPresets = presets.filter((preset) => preset.id !== presetId);
          const nextActive = activePresetId === presetId ? nextPresets[0] : presets.find((p) => p.id === activePresetId);
          const nextActiveId = nextActive?.id ?? nextPresets[0]?.id ?? DEFAULT_PASSIVE_PRESET_ID;
          const nextActiveNames = nextPresets.find((preset) => preset.id === nextActiveId)?.passiveSkillNames ?? [];

          return {
            entries: syncEntryPassiveSkills(state.entries, key, nextActiveNames),
            passivePresets: {
              ...state.passivePresets,
              [key]: nextPresets,
            },
            activePassivePresetIds: {
              ...state.activePassivePresetIds,
              [key]: nextActiveId,
            },
          };
        }),

      setActivePassivePreset: (dexId, presetId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key || !presetId) return state;

          const { presets } = resolveActivePassivePreset(state, key);
          const activePreset = presets.find((preset) => preset.id === presetId);
          if (!activePreset) return state;

          return {
            entries: syncEntryPassiveSkills(state.entries, key, activePreset.passiveSkillNames),
            passivePresets: {
              ...state.passivePresets,
              [key]: presets,
            },
            activePassivePresetIds: {
              ...state.activePassivePresetIds,
              [key]: presetId,
            },
          };
        }),

      setPassivePresetSkillNames: (dexId, presetId, names) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key || !presetId) return state;

          const nextNames = normalizePassiveSkillNames(names);
          const { presets, activePresetId } = resolveActivePassivePreset(state, key);
          const nextPresets = presets.map((preset) =>
            preset.id === presetId ? { ...preset, passiveSkillNames: nextNames } : preset
          );

          return {
            entries:
              activePresetId === presetId
                ? syncEntryPassiveSkills(state.entries, key, nextNames)
                : state.entries,
            passivePresets: {
              ...state.passivePresets,
              [key]: nextPresets,
            },
            activePassivePresetIds: {
              ...state.activePassivePresetIds,
              [key]: activePresetId,
            },
          };
        }),

      togglePassivePresetSkillName: (dexId, presetId, name) =>
        set((state) => {
          const key = makeKey(dexId);
          const cleanName = String(name ?? "").trim();
          if (!key || !presetId || !cleanName) return state;

          const { presets, activePresetId } = resolveActivePassivePreset(state, key);
          const preset = presets.find((item) => item.id === presetId);
          if (!preset) return state;

          const current = normalizePassiveSkillNames(preset.passiveSkillNames);
          const nextNames = current.some((n) => n.toLowerCase() === cleanName.toLowerCase())
            ? current.filter((n) => n.toLowerCase() !== cleanName.toLowerCase())
            : normalizePassiveSkillNames([...current, cleanName]);
          const nextPresets = presets.map((item) =>
            item.id === presetId ? { ...item, passiveSkillNames: nextNames } : item
          );

          return {
            entries:
              activePresetId === presetId
                ? syncEntryPassiveSkills(state.entries, key, nextNames)
                : state.entries,
            passivePresets: {
              ...state.passivePresets,
              [key]: nextPresets,
            },
            activePassivePresetIds: {
              ...state.activePassivePresetIds,
              [key]: activePresetId,
            },
          };
        }),

      createPartyPreset: (name) => {
        const teamId = `pal-party-${Date.now()}-${teamCounter++}`;
        const teamName = String(name ?? "").trim() || `Party ${Object.keys(get().teams).length + 1}`;

        set((state) => ({
          teams: {
            ...state.teams,
            [teamId]: {
              id: teamId,
              name: teamName,
              memberIds: [],
            },
          },
          activeTeamId: teamId,
        }));

        return teamId;
      },

      renamePartyPreset: (teamId, name) =>
        set((state) => {
          const team = state.teams[teamId];
          const cleanName = String(name ?? "").trim();
          if (!team || !cleanName) return state;

          return {
            teams: {
              ...state.teams,
              [teamId]: { ...team, name: cleanName },
            },
          };
        }),

      setPartyRowVisible: (visible) => set({ partyRowVisible: visible }),

      setActivePartyPreset: (teamId) =>
        set((state) => {
          if (!state.teams[teamId]) return state;
          return { activeTeamId: teamId };
        }),

      togglePartyMember: (teamId, dexId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;

          const team = state.teams[teamId];
          if (!team) return state;

          const memberIds = normalizeMemberIds(team.memberIds);
          const isMember = memberIds.includes(key);
          if (!isMember && memberIds.length >= MAX_TEAM_MEMBERS) return state;

          return {
            teams: {
              ...state.teams,
              [teamId]: {
                ...team,
                memberIds: isMember ? memberIds.filter((x) => x !== key) : [...memberIds, key],
              },
            },
          };
        }),

      clearPartyPreset: (teamId) =>
        set((state) => {
          const team = state.teams[teamId];
          if (!team) return state;

          return {
            teams: {
              ...state.teams,
              [teamId]: { ...team, memberIds: [] },
            },
          };
        }),

      createTeam: ({ id, name }) => {
        const teamId = id || `pal-team-${teamCounter++}`;

        set((state) => ({
          teams: {
            ...state.teams,
            [teamId]: {
              id: teamId,
              name,
              memberIds: [],
            },
          },
          activeTeamId: state.activeTeamId ?? teamId,
        }));

        return teamId;
      },

      addToTeam: (teamId, dexId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;

          const team = state.teams[teamId];
          if (!team) return state;
          const memberIds = normalizeMemberIds(team.memberIds);
          if (memberIds.includes(key) || memberIds.length >= MAX_TEAM_MEMBERS) return state;

          return {
            teams: {
              ...state.teams,
              [teamId]: { ...team, memberIds: [...memberIds, key] },
            },
          };
        }),

      removeFromTeam: (teamId, dexId) =>
        set((state) => {
          const key = makeKey(dexId);
          if (!key) return state;

          const team = state.teams[teamId];
          if (!team) return state;

          return {
            teams: {
              ...state.teams,
              [teamId]: { ...team, memberIds: normalizeMemberIds(team.memberIds).filter((x) => x !== key) },
            },
          };
        }),

      deleteTeam: (teamId) =>
        set((state) => {
          const next = { ...state.teams };
          delete next[teamId];
          const nextActive = state.activeTeamId === teamId ? Object.keys(next)[0] ?? null : state.activeTeamId;
          return { teams: next, activeTeamId: nextActive };
        }),
    }),
    {
      name: "creaturerealm-palworld-collection",
      storage: createJSONStorage(() => AsyncStorage),
      version: STORE_VERSION,
      migrate: (persistedState: any, version: number) => {
        if (!persistedState) return persistedState;

        const normalizePersistedState = (state: any) => {
          const prev = state as any;

          const prevEntries: Record<string, any> = { ...(prev.entries ?? {}) };
          const nextEntries: Record<string, any> = {};

          for (const rawKey of Object.keys(prevEntries)) {
            const k = String(rawKey ?? "").trim();
            if (!k) continue;

            const e = prevEntries[rawKey] ?? {};
            const hasLucky = Object.prototype.hasOwnProperty.call(e, "lucky");
            const hasShiny = Object.prototype.hasOwnProperty.call(e, "shiny");

            const migratedEntry = !hasLucky && hasShiny
              ? {
                  ...defaultEntry,
                  ...e,
                  lucky: !!e.shiny,
                  luckyHuntCount: Number(e.shinyHuntCount || 0),
                  luckyHuntMethod: (e.shinyHuntMethod ?? "none") as HuntMethod,
                }
              : {
                  ...defaultEntry,
                  ...e,
                };

            delete (migratedEntry as any).shiny;
            delete (migratedEntry as any).shinyHuntCount;
            delete (migratedEntry as any).shinyHuntMethod;

            nextEntries[k] = {
              ...migratedEntry,
              caught: !!migratedEntry.caught,
              lucky: !!migratedEntry.lucky,
              alpha: !!migratedEntry.alpha,
              base: !!migratedEntry.base,
              journal: !!migratedEntry.journal,
              mission: !!migratedEntry.mission,
              luckyHuntCount: Math.max(0, Number(migratedEntry.luckyHuntCount || 0)),
              luckyHuntMethod: (migratedEntry.luckyHuntMethod ?? "none") as HuntMethod,
              notes: String(migratedEntry.notes ?? ""),
              passiveSkillNames: Array.isArray(migratedEntry.passiveSkillNames)
                ? normalizePassiveSkillNames(migratedEntry.passiveSkillNames)
                : [],
            };
          }

          const prevFav = prev.favorites ?? {};
          const nextFav: Record<string, boolean> = {};
          for (const rawKey of Object.keys(prevFav)) {
            const k = String(rawKey ?? "").trim();
            if (!k) continue;
            nextFav[k] = !!prevFav[rawKey];
          }

          const prevTeams = prev.teams ?? {};
          const nextTeams: Record<string, Team> = {};
          for (const teamId of Object.keys(prevTeams)) {
            const t = prevTeams[teamId];
            if (!t) continue;

            const cleanId = String(t.id ?? teamId).trim() || teamId;
            nextTeams[teamId] = {
              id: cleanId,
              name: String(t.name ?? "").trim() || "Party",
              memberIds: normalizeMemberIds(t.memberIds),
            };
          }

          const prevPassivePresets = prev.passivePresets ?? {};
          const nextPassivePresets: Record<string, PalworldPassivePreset[]> = {};
          const nextActivePassivePresetIds: Record<string, string> = {};
          const rawActivePassivePresetIds = prev.activePassivePresetIds ?? {};

          for (const rawKey of new Set([
            ...Object.keys(nextEntries),
            ...Object.keys(prevPassivePresets),
            ...Object.keys(rawActivePassivePresetIds),
          ])) {
            const key = makeKey(rawKey);
            if (!key) continue;

            const presets = normalizePassivePresetList(prevPassivePresets[key], nextEntries[key]?.passiveSkillNames ?? []);
            if (!presets.length) continue;

            const preferredId = String(rawActivePassivePresetIds[key] ?? "").trim();
            const activePreset = presets.find((preset) => preset.id === preferredId) ?? presets[0];
            nextPassivePresets[key] = presets;
            nextActivePassivePresetIds[key] = activePreset.id;
            nextEntries[key] = {
              ...defaultEntry,
              ...(nextEntries[key] ?? {}),
              passiveSkillNames: normalizePassiveSkillNames(activePreset.passiveSkillNames),
            };
          }

          const activeTeamId = String(prev.activeTeamId ?? "").trim();

          return {
            ...prev,
            entries: nextEntries,
            favorites: nextFav,
            teams: nextTeams,
            activeTeamId: activeTeamId && nextTeams[activeTeamId] ? activeTeamId : Object.keys(nextTeams)[0] ?? null,
            passivePresets: nextPassivePresets,
            activePassivePresetIds: nextActivePassivePresetIds,
          };
        };

        if (version < STORE_VERSION) return normalizePersistedState(persistedState);

        return normalizePersistedState(persistedState);
      },
    }
  )
);
