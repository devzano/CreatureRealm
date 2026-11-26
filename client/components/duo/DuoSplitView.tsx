// components/duo/DuoSplitView.tsx
// iPhone Duo, unfolded only: tapping a Pal/Pokémon opens its detail page in the other half of
// the inner display. Landscape → list left / detail right; portrait → list top / detail bottom.
// The split sits on the fold, with a gap so no controls land in the crease.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, useWindowDimensions, type LayoutChangeEvent } from "react-native";
import Animated, {
  FadeIn,
  LinearTransition,
  SlideInDown,
  SlideInRight,
  SlideOutDown,
  SlideOutRight,
} from "react-native-reanimated";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

import {
  DuoPaneParamsContext,
  DuoSplitContext,
  PaneSizeContext,
  ScreenInsetsContext,
  duoDetailHref,
  duoSelectionKey,
  isDuoUnfoldedSize,
  sameDuoSelection,
  type DuoDetailSelection,
  type DuoSplitContextValue,
} from "@/lib/duoSplit";

/** Space kept clear on each side of the fold (24pt between panes on the inner display). */
const FOLD_GAP = 24;
const SPLIT_MS = 320;

type DuoSplitViewProps = {
  children: React.ReactNode;
  renderDetail: (selection: DuoDetailSelection) => React.ReactNode;
};

export default function DuoSplitView({ children, renderDetail }: DuoSplitViewProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  // Measure the real container: window dimensions can be stale right after unfolding.
  const [size, setSize] = useState({ width: win.width, height: win.height });
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setSize((prev) => (Math.abs(prev.width - w) < 1 && Math.abs(prev.height - h) < 1 ? prev : { width: w, height: h }));
  }, []);
  const { width, height } = size;
  const unfolded = isDuoUnfoldedSize(width, height);
  const landscape = width >= height;

  const [selection, setSelection] = useState<DuoDetailSelection | null>(null);
  const showSplit = unfolded && !!selection;

  const open = useCallback((next: DuoDetailSelection) => {
    setSelection((prev) => (sameDuoSelection(prev, next) ? prev : next));
  }, []);
  const close = useCallback(() => setSelection(null), []);

  // Folding with a detail open: carry it over to the regular full-screen page.
  const wasUnfolded = useRef(unfolded);
  useEffect(() => {
    if (wasUnfolded.current && !unfolded && selection) {
      router.push(duoDetailHref(selection) as any);
      setSelection(null);
    }
    wasUnfolded.current = unfolded;
  }, [unfolded, selection, router]);

  const half = (landscape ? width : height) / 2 - FOLD_GAP / 2;
  const paneSize = landscape ? { width: half, height } : { width, height: half };

  // Each pane only keeps the safe-area edges that actually touch it.
  const listInsets = useMemo(
    () => (showSplit ? (landscape ? { ...insets, right: 0 } : { ...insets, bottom: 0 }) : insets),
    [insets, landscape, showSplit]
  );
  const detailInsets = useMemo(
    () => (landscape ? { ...insets, left: 0 } : { ...insets, top: 0 }),
    [insets, landscape]
  );

  const listCtx = useMemo<DuoSplitContextValue | null>(
    () => (unfolded ? { open, close, inDetailPane: false, selection } : null),
    [unfolded, open, close, selection]
  );
  const paneParams = useMemo(() => (selection ? { id: selection.id } : null), [selection]);
  const detailCtx = useMemo<DuoSplitContextValue>(
    () => ({ open, close, inDetailPane: true, selection }),
    [open, close, selection]
  );

  return (
    <ScreenInsetsContext.Provider value={insets}>
      <View
        onLayout={onLayout}
        style={{ flex: 1, flexDirection: landscape ? "row" : "column", backgroundColor: "#020617" }}
      >
        {/* List pane — always the same element so the home screen keeps its state */}
        <Animated.View
          layout={LinearTransition.duration(SPLIT_MS)}
          style={[
            { overflow: "hidden" },
            showSplit ? (landscape ? { width: half } : { height: half }) : { flex: 1 },
          ]}
        >
          <SafeAreaInsetsContext.Provider value={listInsets}>
            <PaneSizeContext.Provider value={unfolded ? paneSize : null}>
              <DuoSplitContext.Provider value={listCtx}>{children}</DuoSplitContext.Provider>
            </PaneSizeContext.Provider>
          </SafeAreaInsetsContext.Provider>
        </Animated.View>

        {showSplit && selection ? (
          <Animated.View
            entering={(landscape ? SlideInRight : SlideInDown).duration(SPLIT_MS)}
            exiting={(landscape ? SlideOutRight : SlideOutDown).duration(240)}
            style={[{ flex: 1 }, landscape ? { marginLeft: FOLD_GAP } : { marginTop: FOLD_GAP }]}
          >
            {/* Hairline on the fold */}
            <View
              pointerEvents="none"
              style={
                landscape
                  ? { position: "absolute", left: -FOLD_GAP / 2, top: 24, bottom: 24, width: 1, backgroundColor: "rgba(148,163,184,0.14)" }
                  : { position: "absolute", top: -FOLD_GAP / 2, left: 24, right: 24, height: 1, backgroundColor: "rgba(148,163,184,0.14)" }
              }
            />
            <View style={{ flex: 1, overflow: "hidden" }}>
              <SafeAreaInsetsContext.Provider value={detailInsets}>
                <PaneSizeContext.Provider value={paneSize}>
                  <DuoSplitContext.Provider value={detailCtx}>
                  <DuoPaneParamsContext.Provider value={paneParams}>
                    {/* Re-keyed per selection so switching pals cross-fades */}
                    <Animated.View
                      key={duoSelectionKey(selection)}
                      entering={FadeIn.duration(220)}
                      style={{ flex: 1 }}
                    >
                      {renderDetail(selection)}
                    </Animated.View>
                  </DuoPaneParamsContext.Provider>
                  </DuoSplitContext.Provider>
                </PaneSizeContext.Provider>
              </SafeAreaInsetsContext.Provider>
            </View>
          </Animated.View>
        ) : null}
      </View>
    </ScreenInsetsContext.Provider>
  );
}
