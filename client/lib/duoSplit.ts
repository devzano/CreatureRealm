// lib/duoSplit.ts
// Shared state for the iPhone Duo unfolded list/detail split (see components/duo/DuoSplitView.tsx).
import { createContext, useCallback, useContext, useRef } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Platform, useWindowDimensions } from "react-native";
import { useSafeAreaInsets, type EdgeInsets } from "react-native-safe-area-context";

/** Animal Crossing detail routes: app/(animalCrossing)/<route>/[id].tsx */
export const AC_DETAIL_ROUTES = [
  "art",
  "bug",
  "clothing",
  "fish",
  "fossil",
  "fossil-group",
  "furniture",
  "gyroid",
  "interior",
  "item",
  "photo",
  "recipe",
  "seaCreature",
  "tool",
  "villager",
] as const;
export type AcDetailRoute = (typeof AC_DETAIL_ROUTES)[number];

export type DuoDetailSelection =
  | { kind: "pal"; id: string }
  | { kind: "pokemon"; id: string }
  /** `id` is the route param exactly as pushed (URI-encoded name). */
  | { kind: "ac"; route: AcDetailRoute; id: string };

export function sameDuoSelection(a: DuoDetailSelection | null, b: DuoDetailSelection | null): boolean {
  if (!a || !b || a.kind !== b.kind || a.id !== b.id) return false;
  return a.kind !== "ac" || (b.kind === "ac" && a.route === b.route);
}

export function duoSelectionKey(selection: DuoDetailSelection): string {
  return selection.kind === "ac" ? `ac:${selection.route}:${selection.id}` : `${selection.kind}:${selection.id}`;
}

export type DuoSplitContextValue = {
  /** Show a detail page in the other half of the inner display. */
  open: (selection: DuoDetailSelection) => void;
  close: () => void;
  /** True for components rendered inside the detail pane itself. */
  inDetailPane: boolean;
  selection: DuoDetailSelection | null;
};

/** Non-null only while the device is unfolded and a split host is mounted. */
export const DuoSplitContext = createContext<DuoSplitContextValue | null>(null);

/** Route params for a detail screen rendered inside the pane (instead of the router's). */
export const DuoPaneParamsContext = createContext<Record<string, string> | null>(null);

/** Drop-in for useLocalSearchParams() in detail screens that can also live in the split pane. */
export function useDetailParams(): Record<string, string | string[] | undefined> {
  const routeParams = useLocalSearchParams();
  const paneParams = useContext(DuoPaneParamsContext);
  return paneParams ?? (routeParams as Record<string, string | string[] | undefined>);
}

/** Whole-screen insets, for full-screen modals opened from inside a pane. */
export const ScreenInsetsContext = createContext<EdgeInsets | null>(null);

/**
 * Size a list should plan its columns against. While unfolded this is the list's half of the
 * split even before a detail is open, so the column count (and scroll position) stays put.
 */
export const PaneSizeContext = createContext<{ width: number; height: number } | null>(null);

export function useDuoSplit(): DuoSplitContextValue | null {
  return useContext(DuoSplitContext);
}

export function useScreenInsets(): EdgeInsets {
  const local = useSafeAreaInsets();
  return useContext(ScreenInsetsContext) ?? local;
}

export function usePaneSize(): { width: number; height: number } {
  const win = useWindowDimensions();
  const pane = useContext(PaneSizeContext);
  return pane ?? { width: win.width, height: win.height };
}

/**
 * iPhone Duo inner display: an iPhone (not iPad) window whose short side is at least 600pt.
 * Inner is 951 × 669pt; the outer display (466pt) and every other iPhone (≤ 440pt) fall below.
 */
const UNFOLDED_MIN_SIDE = 600;

/** Pass a measured size (onLayout) — window dimensions can lag behind a fold/unfold. */
export function isDuoUnfoldedSize(width: number, height: number): boolean {
  const isPhone = Platform.OS === "ios" && !Platform.isPad;
  return isPhone && Math.min(width, height) >= UNFOLDED_MIN_SIDE;
}

export function duoDetailHref(selection: DuoDetailSelection) {
  if (selection.kind === "ac") return { pathname: `/${selection.route}/[id]`, params: { id: selection.id } };
  return selection.kind === "pal"
    ? { pathname: "/pal/[id]" as const, params: { id: selection.id } }
    : { pathname: "/pokemon/[id]" as const, params: { id: selection.id } };
}

/**
 * Open an Animal Crossing detail: in the other half of the screen on an unfolded Duo,
 * otherwise as a normal pushed screen. The returned function is stable.
 */
export function useOpenAcDetail(): (route: AcDetailRoute, encodedId: string) => void {
  const split = useDuoSplit();
  const router = useRouter();
  const latest = useRef({ split, router });
  latest.current = { split, router };

  return useCallback((route: AcDetailRoute, encodedId: string) => {
    const { split: s, router: r } = latest.current;
    if (!encodedId) return;
    if (s) {
      s.open({ kind: "ac", route, id: encodedId });
      return;
    }
    r.push({ pathname: `/${route}/[id]`, params: { id: encodedId } } as any);
  }, []);
}

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Card highlight for the grid tile whose detail is showing in the pane. */
export const DUO_SELECTED_CARD_STYLE = {
  borderColor: "rgba(34,211,238,0.85)",
  backgroundColor: "rgba(8,47,73,0.85)",
  borderWidth: 2,
} as const;

export function useAcSelectedCardStyle(route: AcDetailRoute, name: string) {
  const selection = useDuoSplit()?.selection;
  const selected =
    !!name && selection?.kind === "ac" && selection.route === route && safeDecode(selection.id) === name;
  return selected ? DUO_SELECTED_CARD_STYLE : undefined;
}
