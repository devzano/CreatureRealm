// client/components/Palworld/PalworldDetails/PalMapSheet.tsx
import React, { useCallback, useMemo, useState, useEffect } from "react";
import { View, Text, ActivityIndicator, TouchableOpacity, Linking, useWindowDimensions } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { WebView } from "react-native-webview";

import BottomSheetModal from "@/components/ui/BottomSheetModal";
import { BASE as PALDB_BASE } from "@/lib/palworld/palworldDB";
import type { PalDetail, PalHabitatMapEntry, PalHabitatMapKind, PalHabitatTime } from "@/lib/palworld/pal/paldbDetails";

type PalMapSheetProps = {
  visible: boolean;
  onRequestClose: () => void;
  palCode: string;
  habitat?: PalDetail["habitat"];
  height?: number;
};

function safeOpenUrl(url: string) {
  Linking.openURL(url).catch((err) => {
    console.warn("Failed to open URL:", url, err);
  });
}

function mapKindToPaldbSlug(kind: PalHabitatMapKind) {
  return kind === "worldTree" ? "The_World_Tree" : "Palpagos_Islands";
}

function mapKindFromUrl(url: string): PalHabitatMapKind | null {
  const normalized = String(url ?? "").toLowerCase();
  if (normalized.includes("/the_world_tree")) return "worldTree";
  if (normalized.includes("/palpagos_islands")) return "palpagos";
  return null;
}

function timeFromPaldbParam(value: string | null | undefined): PalHabitatTime | null {
  const normalized = String(value ?? "").toLowerCase();
  if (normalized === "daytimelocations") return "day";
  if (normalized === "nighttimelocations") return "night";
  return null;
}

function buildPaldbMapUrl(
  palCode: string,
  t: "dayTimeLocations" | "nightTimeLocations",
  mapKind: PalHabitatMapKind
) {
  const base = PALDB_BASE || "https://paldb.cc";
  const code = String(palCode ?? "").trim();
  return `${base}/en/${mapKindToPaldbSlug(mapKind)}?pal=${encodeURIComponent(code)}&t=${encodeURIComponent(t)}`;
}

function mapKindLabel(kind: PalHabitatMapKind) {
  return kind === "worldTree" ? "The World Tree" : "Palpagos Islands";
}

function timeLabel(time: PalHabitatTime) {
  return time === "day" ? "Day" : "Night";
}

function timeToPaldbParam(time: PalHabitatTime) {
  return time === "day" ? "dayTimeLocations" : "nightTimeLocations";
}

function normalizePaldbMapUrl(
  rawUrl: string | null | undefined,
  palCode: string,
  mapKind: PalHabitatMapKind,
  time: PalHabitatTime
) {
  const timeParam = timeToPaldbParam(time);
  const fallback = buildPaldbMapUrl(palCode, timeParam, mapKind);
  const source = String(rawUrl ?? "").trim() || fallback;

  try {
    const url = new URL(source, PALDB_BASE || "https://paldb.cc");
    url.pathname = `/en/${mapKindToPaldbSlug(mapKind)}`;
    url.searchParams.set("pal", String(palCode ?? "").trim());
    url.searchParams.set("t", timeParam);
    return url.toString();
  } catch {
    return fallback;
  }
}

function selectInitialHabitat(entries: PalHabitatMapEntry[]) {
  const firstWithResults = entries.find((entry) => (entry.count ?? 0) > 0);
  const first = firstWithResults ?? entries[0];
  return {
    mapKind: first?.mapKind ?? "palpagos",
    time: first?.type ?? "day",
  };
}

function findHabitatEntry(
  entries: PalHabitatMapEntry[],
  mapKind: PalHabitatMapKind,
  time: PalHabitatTime
) {
  return entries.find((entry) => entry.mapKind === mapKind && entry.type === time) ?? null;
}

export default function PalMapSheet({ visible, onRequestClose, palCode, habitat, height = 520 }: PalMapSheetProps) {
  const { height: windowH } = useWindowDimensions();

  const habitatEntries = useMemo(
    () => (Array.isArray(habitat?.entries) ? habitat.entries.filter((entry) => !!entry.mapUrl) : []),
    [habitat?.entries]
  );

  const initialHabitat = useMemo(() => selectInitialHabitat(habitatEntries), [habitatEntries]);
  const availableMapKinds = useMemo(() => {
    const ordered: PalHabitatMapKind[] = ["palpagos", "worldTree"];
    const withEntries = ordered.filter((kind) => habitatEntries.some((entry) => entry.mapKind === kind));
    return withEntries.length > 1 ? withEntries : ordered;
  }, [habitatEntries]);

  const [mapKind, setMapKind] = useState<PalHabitatMapKind>(initialHabitat.mapKind);
  const [mapMode, setMapMode] = useState<PalHabitatTime>(initialHabitat.time);
  const [mapLoading, setMapLoading] = useState(true);
  const [mapError, setMapError] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const compactFixedHeight = 390;
  const expandedFixedHeight = useMemo(() => {
    const h = Math.floor(windowH * 0.9);
    return Math.max(690, Math.min(h, 690));
  }, [windowH]);

  const fixedHeight = mapReady && !mapError ? expandedFixedHeight : compactFixedHeight;
  const containerHeight = mapReady && !mapError ? height : 220;

  const mapUrl = useMemo(() => {
    if (!palCode) return "";
    const exactEntry = findHabitatEntry(habitatEntries, mapKind, mapMode);
    const mapFallback = habitatEntries.find((entry) => entry.mapKind === mapKind && (entry.count ?? 0) > 0) ??
      habitatEntries.find((entry) => entry.mapKind === mapKind);

    return normalizePaldbMapUrl(exactEntry?.mapUrl ?? mapFallback?.mapUrl, palCode, mapKind, mapMode);
  }, [habitatEntries, mapKind, mapMode, palCode]);

  useEffect(() => {
    if (!visible) return;
    setMapKind(initialHabitat.mapKind);
    setMapMode(initialHabitat.time);
    setMapLoading(true);
    setMapReady(false);
    setMapError(false);
  }, [initialHabitat.mapKind, initialHabitat.time, visible, palCode]);

  const onShouldStartLoadWithRequest = useCallback((req: any) => {
    const url = String(req?.url ?? "");
    if (!url) return false;
    if (url.startsWith("about:")) return false;

    const allowHosts = new Set([
      "paldb.cc",
      "www.paldb.cc",
      "cdn.paldb.cc",
      "cdnjs.cloudflare.com",
      "api.mapbox.com",
      "unpkg.com",
      "cdn.jsdelivr.net",
      "static.cloudflareinsights.com",
      "www.googletagmanager.com",
      "www.google-analytics.com",
      "s.nitropay.com",
    ]);

    try {
      const u = new URL(url);
      const host = u.hostname;
      const nextMapKind = mapKindFromUrl(url);

      if (nextMapKind && req?.navigationType === "click") {
        const nextMapMode = timeFromPaldbParam(u.searchParams.get("t")) ?? mapMode;
        const nextUrl = normalizePaldbMapUrl(url, palCode, nextMapKind, nextMapMode);

        if (nextUrl !== mapUrl) {
          setMapKind(nextMapKind);
          setMapMode(nextMapMode);
          setMapLoading(true);
          setMapReady(false);
          setMapError(false);
          return false;
        }
      }

      if (allowHosts.has(host)) return true;

      if (req?.navigationType === "click") {
        safeOpenUrl(url);
        return false;
      }

      return true;
    } catch {
      return true;
    }
  }, [mapMode, mapUrl, palCode]);

  const setMode = useCallback((mode: PalHabitatTime) => {
    setMapMode(mode);
    setMapLoading(true);
    setMapReady(false);
    setMapError(false);
  }, []);

  const setMap = useCallback((nextMapKind: PalHabitatMapKind) => {
    setMapKind(nextMapKind);
    setMapMode((currentMode) => {
      if (findHabitatEntry(habitatEntries, nextMapKind, currentMode)) return currentMode;
      const preferred = habitatEntries.find((entry) => entry.mapKind === nextMapKind && (entry.count ?? 0) > 0);
      return preferred?.type ?? habitatEntries.find((entry) => entry.mapKind === nextMapKind)?.type ?? currentMode;
    });
    setMapLoading(true);
    setMapReady(false);
    setMapError(false);
  }, [habitatEntries]);

  const getCount = useCallback(
    (nextMapKind: PalHabitatMapKind, time: PalHabitatTime) => findHabitatEntry(habitatEntries, nextMapKind, time)?.count,
    [habitatEntries]
  );

  return (
    <BottomSheetModal visible={visible} onRequestClose={onRequestClose} fixedHeight={fixedHeight}>
      <View className="px-4 pb-4">
        {availableMapKinds.length > 1 ? (
          <View className="mb-2 flex-row items-center gap-x-2">
            {availableMapKinds.map((kind) => (
              <TouchableOpacity
                key={kind}
                onPress={() => setMap(kind)}
                className={`flex-1 items-center justify-center rounded-xl border px-4 py-3 ${
                  mapKind === kind ? "border-cyan-300/40 bg-cyan-300/15" : "border-white/10 bg-white/5"
                }`}
              >
                <Text className={mapKind === kind ? "text-cyan-100" : "text-slate-200"}>
                  {mapKindLabel(kind)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        <View className="flex-row items-center gap-x-2">
          {(["day", "night"] as const).map((mode) => (
            <TouchableOpacity
              key={mode}
              onPress={() => setMode(mode)}
              className={`flex-1 flex-row items-center justify-center rounded-xl border px-4 py-3 ${
                mapMode === mode ? "border-white/20 bg-white/10" : "border-white/10 bg-white/5"
              }`}
            >
              <MaterialCommunityIcons
                name={mode === "day" ? "weather-sunny" : "weather-night"}
                size={18}
                color="#e5e7eb"
              />
              <Text className="ml-2 text-slate-100">
                {timeLabel(mode)}
                {habitatEntries.length ? ` (${getCount(mapKind, mode) ?? 0})` : ""}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View
          className="mt-3 overflow-hidden rounded-2xl border border-white/10 bg-black"
          style={{ height: containerHeight }}
        >
          {mapError ? (
            <View className="flex-1 items-center justify-center px-6">
              <Text className="text-slate-200 font-semibold">Couldn’t load map</Text>
              <Text className="text-[12px] text-slate-400 mt-2 text-center">
                Try switching Day/Night, or check your connection.
              </Text>
            </View>
          ) : (
            <>
              {!mapReady && (
                <View className="absolute inset-0 z-10 items-center justify-center bg-black/60">
                  <ActivityIndicator />
                  <Text className="mt-2 text-[12px] text-slate-300">
                    {mapLoading ? "Loading map…" : "Preparing map…"}
                  </Text>
                </View>
              )}

              <WebView
                key={`${palCode}-${mapKind}-${mapMode}-${mapUrl}`}
                source={{ uri: mapUrl }}
                onLoadStart={() => {
                  setMapLoading(true);
                  setMapReady(false);
                  setMapError(false);
                }}
                onLoadEnd={() => {
                  setMapLoading(false);
                }}
                onError={() => {
                  setMapError(true);
                  setMapLoading(false);
                  setMapReady(false);
                }}
                onMessage={(event) => {
                  const msg = String(event?.nativeEvent?.data ?? "");
                  if (msg === "PALDB_MAP_READY") {
                    setMapReady(true);
                    setMapLoading(false);
                  }
                }}
                style={{
                  backgroundColor: "black",
                  opacity: mapReady ? 1 : 0,
                }}
                javaScriptEnabled
                domStorageEnabled
                startInLoadingState={false}
                setSupportMultipleWindows={false}
                allowsBackForwardNavigationGestures
                originWhitelist={["*"]}
                onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
                injectedJavaScriptBeforeContentLoaded={`
                  (function () {
                    try {
                      var style = document.createElement('style');
                      style.type = 'text/css';
                      style.appendChild(document.createTextNode(\`
                        html, body { background: #000 !important; }
                        body { visibility: hidden !important; }
                      \`));
                      document.head.appendChild(style);
                    } catch (e) {}
                  })();
                  true;
                `}
                injectedJavaScript={`
                  (function () {
                    var selectedPalCode = ${JSON.stringify(String(palCode ?? "").trim())};
                    var selectedTimeParam = ${JSON.stringify(timeToPaldbParam(mapMode))};
                    var css = \`
                      nav, footer, #toTop,
                      #topbanner970, #leftside_banner, #rightside_banner,
                      .navbar, .background-image,
                      .nav-tabs, .tab-content > #cache,
                      #palName,
                      .pb-2 > a.btn[href*="Palpagos_Islands"],
                      .pb-2 > a.btn[href*="The_World_Tree"],
                      iframe, .nitro, [id*="nitro"], [class*="nitro"] {
                        display: none !important;
                      }

                      html, body {
                        margin: 0 !important;
                        padding: 0 !important;
                        height: 100% !important;
                        overflow: hidden !important;
                        background: #000 !important;
                      }
                      .page, .page-content, .container, .tab-content {
                        margin: 0 !important;
                        padding: 0 !important;
                        max-width: none !important;
                        width: 100% !important;
                        height: 100% !important;
                      }

                      #map {
                        display: block !important;
                        padding: 0 !important;
                        margin: 0 !important;
                        height: 100% !important;
                      }
                      #map-container {
                        height: 100vh !important;
                        width: 100vw !important;
                        overflow: hidden !important;
                        background: #000 !important;
                      }

                      .leaflet-control-container,
                      .leaflet-control,
                      .leaflet-top,
                      .leaflet-bottom,
                      .leaflet-left,
                      .leaflet-right,
                      .leaflet-bar,
                      .leaflet-control-zoom,
                      .leaflet-control-fullscreen,
                      .leaflet-control-attribution,
                      .leaflet-control-scale,
                      .show-button,
                      .close-button {
                        display: none !important;
                        visibility: hidden !important;
                        opacity: 0 !important;
                        pointer-events: none !important;
                      }
                    \`;

                    function injectCssOnce() {
                      try {
                        if (document.getElementById('__cr_map_css__')) return;
                        var style = document.createElement('style');
                        style.id = '__cr_map_css__';
                        style.type = 'text/css';
                        style.appendChild(document.createTextNode(css));
                        document.head.appendChild(style);
                      } catch (e) {}
                    }

                    function forceSizing() {
                      var mc = document.getElementById('map-container');
                      if (mc) {
                        mc.style.height = '100vh';
                        mc.style.width = '100vw';
                      }
                    }

                    function normalizeMapSwitchLinks() {
                      try {
                        var links = Array.prototype.slice.call(
                          document.querySelectorAll('a[href*="Palpagos_Islands"], a[href*="The_World_Tree"]')
                        );

                        links.forEach(function (link) {
                          var raw = link.getAttribute('href') || '';
                          var target = raw.indexOf('The_World_Tree') >= 0 ? 'The_World_Tree' :
                            raw.indexOf('Palpagos_Islands') >= 0 ? 'Palpagos_Islands' : '';

                          if (!target || !selectedPalCode) return;

                          var next = new URL('/en/' + target, window.location.origin);
                          next.searchParams.set('pal', selectedPalCode);
                          next.searchParams.set('t', selectedTimeParam);
                          link.setAttribute('href', next.toString());
                        });
                      } catch (e) {}
                    }

                    function hideEmbeddedMapHeader() {
                      try {
                        var palName = document.getElementById('palName');
                        var switchLinks = Array.prototype.slice.call(
                          document.querySelectorAll('.pb-2 > a.btn[href*="Palpagos_Islands"], .pb-2 > a.btn[href*="The_World_Tree"]')
                        );

                        switchLinks.forEach(function (link) {
                          link.style.display = 'none';
                        });

                        if (palName) {
                          palName.style.display = 'none';
                        }

                        var headerRow = palName ? palName.parentElement : null;
                        if (!headerRow && switchLinks.length) {
                          headerRow = switchLinks[0].parentElement;
                        }

                        if (
                          headerRow &&
                          headerRow.querySelector('a[href*="Palpagos_Islands"], a[href*="The_World_Tree"], #palName')
                        ) {
                          headerRow.style.display = 'none';
                          headerRow.style.margin = '0';
                          headerRow.style.padding = '0';
                          headerRow.style.height = '0';
                        }
                      } catch (e) {}
                    }

                    function isLeafletMounted() {
                      var mc = document.getElementById('map-container');
                      if (!mc) return false;

                      var leaflet = mc.classList.contains('leaflet-container')
                        ? mc
                        : mc.querySelector('.leaflet-container');

                      if (!leaflet) return false;

                      var tile = leaflet.querySelector('img.leaflet-tile');
                      var pane = leaflet.querySelector('.leaflet-pane');
                      return !!(tile || pane);
                    }

                    injectCssOnce();
                    forceSizing();
                    normalizeMapSwitchLinks();
                    hideEmbeddedMapHeader();

                    var tries = 0;
                    var timer = setInterval(function () {
                      tries++;
                      injectCssOnce();
                      forceSizing();
                      normalizeMapSwitchLinks();
                      hideEmbeddedMapHeader();

                      if (isLeafletMounted()) {
                        try { document.body.style.visibility = 'visible'; } catch (e) {}
                        try {
                          window.ReactNativeWebView &&
                            window.ReactNativeWebView.postMessage('PALDB_MAP_READY');
                        } catch (e) {}
                        clearInterval(timer);
                        return;
                      }

                      if (tries > 120) {
                        try { document.body.style.visibility = 'visible'; } catch (e) {}
                        clearInterval(timer);
                      }
                    }, 150);
                  })();
                  true;
                `}
              />
            </>
          )}
        </View>

        <TouchableOpacity
          onPress={onRequestClose}
          className="mt-4 items-center justify-center rounded-xl bg-white/10 py-3"
        >
          <Text className="text-slate-200">Close</Text>
        </TouchableOpacity>
      </View>
    </BottomSheetModal>
  );
}
