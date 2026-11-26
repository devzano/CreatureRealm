// components/PalworldMap/PalworldMapModal.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { WebView } from "react-native-webview";
import type { WebViewRef } from "react-native-webview";
import * as WebBrowser from "expo-web-browser";
import { useUiOverlayStore } from "@/store/uiOverlayStore";

type PalworldMapModalProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  url: string;
  disclaimer?: string;
  allowedHostnames?: string[];
  loadingLabel?: string;
  /**
   * Trims the remote PalDB page down to its Leaflet map container.
   */
  mapOnly?: boolean;
  mapSwitchOptions?: Array<{
    key: string;
    label: string;
    title?: string;
    subtitle?: string;
    url: string;
  }>;
};

const PALDB_MAP_ONLY_JS = `
(function () {
  function installMapOnlyStyles() {
    if (document.getElementById("cr-paldb-map-only-styles")) return;

    var style = document.createElement("style");
    style.id = "cr-paldb-map-only-styles";
    style.textContent = [
      "html, body { width: 100% !important; height: 100% !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; background: #020617 !important; }",
      "body { position: fixed !important; inset: 0 !important; }",
      ".background-image, nav, footer, #toTop, #consent-box, #topbanner970, [id^='google_ads'], [id*='nitro'], iframe[aria-label='Advertisement'] { display: none !important; visibility: hidden !important; width: 0 !important; height: 0 !important; pointer-events: none !important; }",
      ".page, .page-content, .container, .container-fluid { width: 100% !important; max-width: none !important; height: 100% !important; min-height: 100% !important; margin: 0 !important; padding: 0 !important; background: #020617 !important; border: 0 !important; }",
      ".page-content > :not(#map-container):not(style):not(script):not(link) { display: none !important; }",
      "#map-container { position: fixed !important; inset: 0 !important; z-index: 2147483000 !important; width: 100vw !important; height: 100vh !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; background: #020617 !important; }",
      "#map-container ~ * { display: none !important; }",
      ".leaflet-container { width: 100% !important; height: 100% !important; background: #020617 !important; }",
      ".leaflet-popup { min-width: 190px !important; max-width: min(280px, calc(100vw - 56px)) !important; }",
      ".leaflet-popup-content-wrapper, .leaflet-popup-tip { box-shadow: 0 8px 22px rgba(0,0,0,0.28) !important; }",
      ".leaflet-popup-content-wrapper { min-width: 190px !important; max-width: min(280px, calc(100vw - 56px)) !important; }",
      ".leaflet-popup-content { width: auto !important; min-width: 158px !important; max-width: 240px !important; margin: 12px 16px !important; white-space: normal !important; overflow-wrap: normal !important; word-break: normal !important; line-height: 1.35 !important; font-size: 14px !important; }",
      ".leaflet-popup-content a, .leaflet-popup-content div, .leaflet-popup-content span { white-space: normal !important; overflow-wrap: normal !important; word-break: normal !important; }",
      ".leaflet-popup-content img { max-width: 28px !important; max-height: 28px !important; vertical-align: middle !important; }",
      ".leaflet-tooltip { min-width: 150px !important; max-width: 240px !important; white-space: normal !important; overflow-wrap: normal !important; word-break: normal !important; }",
      ".leaflet-control-attribution { font-size: 9px !important; opacity: 0.75 !important; }",
      ".cr-map-filter-navigating .leaflet-control-layers { opacity: 0.62 !important; pointer-events: none !important; }"
    ].join("\\n");
    document.head.appendChild(style);
  }

  function readPaldbGlobal(name) {
    try {
      if (window[name]) return window[name];
    } catch (error) {}

    try {
      return (0, eval)(name);
    } catch (error) {}

    return undefined;
  }

  function getPaldbMap() {
    return readPaldbGlobal("map");
  }

  function getLayerLookup() {
    return readPaldbGlobal("layerLookup") || {};
  }

  function getLayerByInput(input) {
    var paldbMap = getPaldbMap();
    var lookup = getLayerLookup();

    var namedLayer = lookup[getLayerNameFromInput(input)];
    if (namedLayer) return namedLayer;

    if (paldbMap && input && input.layerId && typeof paldbMap._layers === "object") {
      return paldbMap._layers[input.layerId] || null;
    }

    return null;
  }

  function normalizeLayerName(value) {
    return String(value || "")
      .replace(/\\s+/g, " ")
      .replace(/\\s+\\d+$/, "")
      .trim();
  }

  function getLayerNameFromInput(input) {
    var label = input && input.closest ? input.closest("label") : null;
    if (!label) return "";

    var clone = label.cloneNode(true);
    clone.querySelectorAll("input, img").forEach(function (node) {
      node.remove();
    });

    return normalizeLayerName(clone.textContent || "");
  }

  function setLayerVisibleByLayer(layer, visible) {
    var paldbMap = getPaldbMap();
    if (!paldbMap || !layer) return false;

    removePaldbOverlayUrlHandlers();

    var isVisible = typeof paldbMap.hasLayer === "function" && paldbMap.hasLayer(layer);
    if (visible && !isVisible && typeof paldbMap.addLayer === "function") {
      paldbMap.addLayer(layer);
      return true;
    }

    if (!visible && isVisible && typeof paldbMap.removeLayer === "function") {
      paldbMap.removeLayer(layer);
      return true;
    }

    return true;
  }

  function setLayerVisible(layerName, visible) {
    var layer = getLayerLookup()[layerName];
    return setLayerVisibleByLayer(layer, visible);
  }

  function getVisibleLayerNames() {
    var paldbMap = getPaldbMap();
    var lookup = getLayerLookup();
    if (!paldbMap || typeof paldbMap.hasLayer !== "function") return [];

    return Object.keys(lookup).filter(function (layerName) {
      return paldbMap.hasLayer(lookup[layerName]);
    });
  }

  function updateFiltersUrl() {
    try {
      var visibleLayers = getVisibleLayerNames();
      var url = new URL(window.location.href);
      if (visibleLayers.length) {
        url.searchParams.set("filters", visibleLayers.join(","));
      } else {
        url.searchParams.set("filters", "");
      }
      window.history.replaceState(window.history.state || {}, document.title, url.toString());
    } catch (error) {}
  }

  function getRequestedFilterSet() {
    try {
      var url = new URL(window.location.href);
      var rawFilters = url.searchParams.get("filters");
      if (rawFilters !== null) {
        return new Set(
          rawFilters
            .split(",")
            .map(function (name) {
              return normalizeLayerName(name);
            })
            .filter(function (name) {
              return name && name !== "__none__";
            })
        );
      }
    } catch (error) {}

    return new Set(getVisibleLayerNames());
  }

  function beginFilterNavigation() {
    window.__crMapFilterNavigating = true;

    try {
      document.documentElement.classList.add("cr-map-filter-navigating");
      document.body.classList.add("cr-map-filter-navigating");
    } catch (error) {}
  }

  function endFilterNavigationGuard() {
    window.__crMapFilterNavigating = false;

    try {
      document.documentElement.classList.remove("cr-map-filter-navigating");
      document.body.classList.remove("cr-map-filter-navigating");
    } catch (error) {}
  }

  function navigateToFilters(filterNames) {
    if (window.__crMapFilterNavigating) return;
    beginFilterNavigation();

    try {
      var names = Array.from(new Set(filterNames))
        .map(function (name) {
          return normalizeLayerName(name);
        })
        .filter(Boolean)
        .sort(function (a, b) {
          return a.localeCompare(b);
        });

      var url = new URL(window.location.href);
      url.searchParams.set("filters", names.length ? names.join(",") : "__none__");
      window.location.replace(url.toString());
    } catch (error) {
      endFilterNavigationGuard();
    }
  }

  function navigateToDefaultFilters() {
    if (window.__crMapFilterNavigating) return;
    beginFilterNavigation();

    try {
      var url = new URL(window.location.href);
      url.searchParams.delete("filters");
      window.location.replace(url.toString());
    } catch (error) {
      endFilterNavigationGuard();
    }
  }

  function removePaldbOverlayUrlHandlers() {
    var paldbMap = getPaldbMap();
    if (!paldbMap || !paldbMap._events) return;

    ["overlayadd", "overlayremove"].forEach(function (eventName) {
      var handlers = paldbMap._events[eventName];
      if (!handlers) return;

      var filteredHandlers = (Array.isArray(handlers) ? handlers : [handlers]).filter(function (handler) {
        var fn = handler && handler.fn;
        var source = "";
        try {
          source = Function.prototype.toString.call(fn);
        } catch (error) {}

        return source.indexOf("onOverlayAdd") === -1 && source.indexOf("pushState") === -1;
      });

      if (filteredHandlers.length) {
        paldbMap._events[eventName] = Array.isArray(handlers) ? filteredHandlers : filteredHandlers[0];
      } else {
        delete paldbMap._events[eventName];
      }
    });
  }

  function getLayerControlLegends() {
    var legends = [];
    document.querySelectorAll(".leaflet-control-layers-group-selector").forEach(function (input) {
      if (input && input.legend && legends.indexOf(input.legend) === -1) {
        legends.push(input.legend);
      }
    });
    return legends;
  }

  function setLayerControlsHandling(handling) {
    var legends = getLayerControlLegends();
    legends.forEach(function (legend) {
      try {
        legend._handlingClick = handling;
      } catch (error) {}
    });
    return legends;
  }

  function refreshLayerControlGroups() {
    getLayerControlLegends().forEach(function (legend) {
      try {
        if (legend && typeof legend._refreshGroupsCheckStates === "function") {
          legend._refreshGroupsCheckStates();
        }
      } catch (error) {}
    });
  }

  function syncGroupCheckboxes() {
    document.querySelectorAll(".leaflet-control-layers-group").forEach(function (group) {
      var groupInput = group.querySelector(".leaflet-control-layers-group-selector");
      if (!(groupInput instanceof HTMLInputElement)) return;

      var layerInputs = Array.prototype.slice.call(
        group.querySelectorAll("input.leaflet-control-layers-selector")
      ).filter(function (input) {
        return input instanceof HTMLInputElement;
      });

      if (!layerInputs.length) return;

      var checkedCount = layerInputs.filter(function (input) {
        return input.checked;
      }).length;

      groupInput.indeterminate = checkedCount > 0 && checkedCount < layerInputs.length;
      groupInput.checked = checkedCount === layerInputs.length;
      groupInput.dataset.crChecked = groupInput.checked ? "1" : "0";
    });
  }

  function patchGroupedLayerControl() {
    var groupedLayers = window.L && window.L.Control && window.L.Control.GroupedLayers;
    if (!groupedLayers || !groupedLayers.prototype || groupedLayers.prototype.__crPatched) {
      return;
    }

    var prototype = groupedLayers.prototype;
    prototype.__crOriginalOnInputClick = prototype._onInputClick;
    prototype.__crOriginalOnGroupInputClick = prototype._onGroupInputClick;

    prototype._onInputClick = function (event) {
      var target = event && event.target;
      if (target instanceof HTMLInputElement) {
        handleLayerInputPress(target, event);
      }
    };

    prototype._onGroupInputClick = function (event) {
      var target = this instanceof HTMLInputElement ? this : event && event.target;
      if (target instanceof HTMLInputElement) {
        handleLayerInputPress(target, event);
      }
    };

    prototype.__crPatched = true;
  }

  function syncLayerCheckboxes() {
    var paldbMap = getPaldbMap();
    var lookup = getLayerLookup();
    if (!paldbMap || typeof paldbMap.hasLayer !== "function") return;

    document.querySelectorAll(".leaflet-control-layers input[type='checkbox']").forEach(function (input) {
      if (!(input instanceof HTMLInputElement)) return;

      var layerName = getLayerNameFromInput(input);
      var layer = lookup[layerName];
      if (layer) {
        input.checked = paldbMap.hasLayer(layer);
        input.dataset.crChecked = input.checked ? "1" : "0";
      }
    });
    syncGroupCheckboxes();
  }

  function getGroupLayerInputs(input) {
    var label = input && input.closest ? input.closest("label") : null;
    var group = input && input.closest ? input.closest(".leaflet-control-layers-group") : null;
    if (!group) return [];

    return Array.prototype.slice.call(group.querySelectorAll("input.leaflet-control-layers-selector")).filter(function (candidate) {
      return candidate !== input && candidate.closest("label") !== label && getLayerNameFromInput(candidate);
    });
  }

  function runLayerInputQueue(inputs, visible) {
    if (window.__crMapLayerUpdateBusy) return;
    window.__crMapLayerUpdateBusy = true;

    var queue = inputs.slice();
    setLayerControlsHandling(true);

    function next() {
      try {
        removePaldbOverlayUrlHandlers();

        var start = Date.now();
        while (queue.length && Date.now() - start < 8) {
          var input = queue.shift();
          if (!(input instanceof HTMLInputElement)) continue;
          input.checked = visible;
          input.dataset.crChecked = visible ? "1" : "0";
          setLayerVisibleByLayer(getLayerByInput(input), visible);
        }

        syncLayerCheckboxes();

        if (queue.length) {
          setTimeout(next, 0);
          return;
        }

        setLayerControlsHandling(false);
        refreshLayerControlGroups();
        syncLayerCheckboxes();
        updateFiltersUrl();
        removePaldbMarkerSideEffects();
      } finally {
        if (!queue.length) {
          window.__crMapLayerUpdateBusy = false;
        }
      }
    }

    next();
  }

  function handleLayerInputPress(input, event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === "function") {
        event.stopImmediatePropagation();
      }
    }

    if (window.__crMapFilterNavigating) return;

    var requestedFilters = getRequestedFilterSet();

    if (input.classList.contains("leaflet-control-layers-group-selector")) {
      var groupInputs = getGroupLayerInputs(input);
      var groupLayerNames = groupInputs
        .map(function (groupInput) {
          return getLayerNameFromInput(groupInput);
        })
        .filter(Boolean);
      var nextGroupVisible = !groupLayerNames.every(function (groupLayerName) {
        return requestedFilters.has(groupLayerName);
      });

      input.checked = nextGroupVisible;
      input.dataset.crChecked = nextGroupVisible ? "1" : "0";

      groupLayerNames.forEach(function (groupLayerName) {
        if (nextGroupVisible) {
          requestedFilters.add(groupLayerName);
        } else {
          requestedFilters.delete(groupLayerName);
        }
      });
      navigateToFilters(requestedFilters);
      return;
    }

    var layerName = getLayerNameFromInput(input);
    if (!layerName) return;

    var nextVisible = !requestedFilters.has(layerName);
    input.checked = nextVisible;
    input.dataset.crChecked = nextVisible ? "1" : "0";

    if (nextVisible) {
      requestedFilters.add(layerName);
    } else {
      requestedFilters.delete(layerName);
    }
    navigateToFilters(requestedFilters);
  }

  function cloneLayerInput(input) {
    if (!(input instanceof HTMLInputElement) || input.dataset.crGuarded === "1") return input;

    var clone = input.cloneNode(true);
    clone.checked = input.checked;
    clone.defaultChecked = input.defaultChecked;
    clone.indeterminate = input.indeterminate;
    clone.layerId = input.layerId;
    clone.groupID = input.groupID;
    clone.legend = input.legend;
    clone.dataset.crGuarded = "1";
    clone.dataset.crChecked = clone.checked ? "1" : "0";

    clone.addEventListener("click", function (event) {
      handleLayerInputPress(clone, event);
    }, true);

    clone.addEventListener("change", function (event) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    }, true);

    input.replaceWith(clone);
    return clone;
  }

  function guardLayerControlInputs() {
    patchGroupedLayerControl();
    document.querySelectorAll(".leaflet-control-layers input[type='checkbox']").forEach(function (input) {
      cloneLayerInput(input);
    });
  }

  function runLayerNamesQueue(layerNames, visible) {
    if (window.__crMapLayerUpdateBusy) return;
    window.__crMapLayerUpdateBusy = true;

    var lookup = getLayerLookup();
    var queue = layerNames.slice();
    setLayerControlsHandling(true);

    function next() {
      try {
        removePaldbOverlayUrlHandlers();

        var start = Date.now();
        while (queue.length && Date.now() - start < 8) {
          var layerName = queue.shift();
          setLayerVisibleByLayer(lookup[layerName], visible);
        }

        syncLayerCheckboxes();

        if (queue.length) {
          setTimeout(next, 0);
          return;
        }

        setLayerControlsHandling(false);
        refreshLayerControlGroups();
        syncLayerCheckboxes();
        updateFiltersUrl();
        removePaldbMarkerSideEffects();
      } finally {
        if (!queue.length) {
          window.__crMapLayerUpdateBusy = false;
        }
      }
    }

    next();
  }

  function cloneControlButton(button, visible) {
    if (!button || button.dataset.crGuarded === "1") return;

    var clone = button.cloneNode(true);
    clone.dataset.crGuarded = "1";
    clone.textContent = visible ? "Default" : "Hide All";
    clone.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === "function") {
        event.stopImmediatePropagation();
      }
      if (visible) {
        navigateToDefaultFilters();
      } else {
        navigateToFilters([]);
      }
    }, true);
    button.replaceWith(clone);
  }

  function guardShowHideButtons() {
    cloneControlButton(document.querySelector(".show-button"), true);
    cloneControlButton(document.querySelector(".close-button"), false);
  }

  function getLayerControlCheckboxFromTarget(target) {
    if (target instanceof HTMLInputElement && target.type === "checkbox") {
      return target;
    }

    var element = target instanceof Element ? target : target && target.parentElement;
    if (!element || typeof element.closest !== "function") return null;

    var label = element.closest(".leaflet-control-layers label");
    if (!label) return null;

    var checkbox = label.querySelector("input[type='checkbox']");
    return checkbox instanceof HTMLInputElement ? checkbox : null;
  }

  function installLayerControlEventGuard() {
    if (window.__crLayerControlEventGuardInstalled) return;
    window.__crLayerControlEventGuardInstalled = true;

    document.addEventListener("click", function (event) {
      var target = event.target;
      var checkbox = getLayerControlCheckboxFromTarget(target);
      if (!checkbox || !checkbox.closest(".leaflet-control-layers")) return;

      handleLayerInputPress(checkbox, event);
    }, true);

    document.addEventListener("change", function (event) {
      var target = event.target;
      var checkbox = getLayerControlCheckboxFromTarget(target);
      if (!checkbox || !checkbox.closest(".leaflet-control-layers")) return;

      event.preventDefault();
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === "function") {
        event.stopImmediatePropagation();
      }
    }, true);

    var guardTimer = null;
    var observer = new MutationObserver(function () {
      if (guardTimer) return;
      guardTimer = setTimeout(function () {
        guardTimer = null;
        guardLayerControlInputs();
        guardShowHideButtons();
        syncLayerCheckboxes();
      }, 50);
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  function forceMapOnlyLayout() {
    installMapOnlyStyles();

    var mapContainer = document.getElementById("map-container");
    if (!mapContainer) return;

    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;

    mapContainer.style.position = "fixed";
    mapContainer.style.inset = "0";
    mapContainer.style.width = "100vw";
    mapContainer.style.height = "100vh";
    mapContainer.style.margin = "0";
    mapContainer.style.padding = "0";
    mapContainer.style.zIndex = "2147483000";

    window.dispatchEvent(new Event("resize"));

    var paldbMap = getPaldbMap();
    if (paldbMap && typeof paldbMap.invalidateSize === "function") {
      paldbMap.invalidateSize(false);
    }
  }

  function removePaldbMarkerSideEffects() {
    function isPaldbCircleClick(listener) {
      var fn = listener && listener.fn;
      if (!fn) return false;

      var name = "";
      var source = "";

      try {
        name = String(fn.name || "");
      } catch (error) {}

      try {
        source = Function.prototype.toString.call(fn);
      } catch (error) {}

      return (
        name.indexOf("circleClick") !== -1 ||
        source.indexOf("circleClick") !== -1 ||
        (source.indexOf("history.pushState") !== -1 && source.indexOf("panTo") !== -1)
      );
    }

    function cleanLayer(layer) {
      if (!layer || !layer._events || !layer._events.click) return;

      var clickEvents = layer._events.click;
      if (Array.isArray(clickEvents)) {
        layer._events.click = clickEvents.filter(function (listener) {
          return !isPaldbCircleClick(listener);
        });
        return;
      }

      if (isPaldbCircleClick(clickEvents)) {
        delete layer._events.click;
      }
    }

    var paldbMap = getPaldbMap();
    if (paldbMap && typeof paldbMap.eachLayer === "function") {
      paldbMap.eachLayer(cleanLayer);
    }
  }

  forceMapOnlyLayout();
  removePaldbOverlayUrlHandlers();
  removePaldbMarkerSideEffects();
  installLayerControlEventGuard();
  guardLayerControlInputs();
  guardShowHideButtons();
  window.addEventListener("load", forceMapOnlyLayout);
  window.addEventListener("resize", forceMapOnlyLayout);
  setTimeout(forceMapOnlyLayout, 250);
  setTimeout(forceMapOnlyLayout, 750);
  setTimeout(forceMapOnlyLayout, 1500);
  setTimeout(removePaldbOverlayUrlHandlers, 250);
  setTimeout(removePaldbOverlayUrlHandlers, 750);
  setTimeout(removePaldbOverlayUrlHandlers, 1500);
  setTimeout(guardLayerControlInputs, 250);
  setTimeout(guardLayerControlInputs, 750);
  setTimeout(guardLayerControlInputs, 1500);
  setTimeout(guardShowHideButtons, 250);
  setTimeout(guardShowHideButtons, 750);
  setTimeout(guardShowHideButtons, 1500);
  setTimeout(syncLayerCheckboxes, 750);
  setTimeout(syncLayerCheckboxes, 1500);
  setTimeout(removePaldbMarkerSideEffects, 250);
  setTimeout(removePaldbMarkerSideEffects, 750);
  setTimeout(removePaldbMarkerSideEffects, 1500);
  setTimeout(removePaldbMarkerSideEffects, 3000);
  setTimeout(removePaldbMarkerSideEffects, 5000);
})();
true;
`;

const PalworldMapModal: React.FC<PalworldMapModalProps> = ({
  visible,
  onClose,
  title,
  subtitle,
  url,
  disclaimer,
  allowedHostnames,
  loadingLabel = "Loading PalDB map...",
  mapOnly = false,
  mapSwitchOptions,
}) => {
  const insets = useSafeAreaInsets();
  const [activeUrl, setActiveUrl] = useState(url);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const webViewRef = useRef<WebViewRef | null>(null);

  const setFullscreenOverlayVisible = useUiOverlayStore(
    (state) => state.setFullscreenOverlayVisible
  );

  useEffect(() => {
    setFullscreenOverlayVisible(visible);
    return () => {
      setFullscreenOverlayVisible(false);
    };
  }, [visible, setFullscreenOverlayVisible]);

  useEffect(() => {
    setActiveUrl(url);
    setIsLoading(true);
    setHasError(false);
  }, [url, visible]);

  const activeMapOption = useMemo(
    () => mapSwitchOptions?.find((option) => option.url === activeUrl) ?? null,
    [activeUrl, mapSwitchOptions]
  );

  const activeTitle = activeMapOption?.title ?? title;
  const activeSubtitle = activeMapOption?.subtitle ?? subtitle;

  const allowedHosts = useMemo(() => {
    if (allowedHostnames?.length) {
      return new Set(
        allowedHostnames
          .map((host) => host.trim().toLowerCase())
          .filter(Boolean)
      );
    }

    try {
      return new Set([new URL(activeUrl).hostname.toLowerCase()]);
    } catch {
      return new Set<string>();
    }
  }, [activeUrl, allowedHostnames]);

  if (!visible) return null;

  const handleOpenInBrowser = async () => {
    await WebBrowser.openBrowserAsync(activeUrl);
  };

  const resetError = () => {
    setHasError(false);
    setIsLoading(true);
    webViewRef.current?.reload();
  };

  const injectedJavaScript = mapOnly ? PALDB_MAP_ONLY_JS : undefined;
  const bottomPadding = Math.max(insets.bottom || 12, 88);

  return (
    <View style={styles.overlay} pointerEvents="box-none">
      <View
        style={[
          styles.container,
          {
            paddingTop: insets.top || 12,
            paddingBottom: bottomPadding,
            paddingRight: insets.right,
          },
        ]}
      >
        <View style={styles.header}>
          <View className="flex-row items-center gap-x-2 flex-shrink">
            <TouchableOpacity
              onPress={onClose}
              style={styles.iconButton}
              accessibilityRole="button"
              accessibilityLabel={`Close ${activeTitle}`}
            >
              <MaterialIcons name="close" size={22} color="#F9FAFB" />
            </TouchableOpacity>

            <View style={styles.titleWrapper}>
              <Text style={styles.title}>{activeTitle}</Text>
              <Text style={styles.subtitle}>{activeSubtitle}</Text>
            </View>
          </View>

          {/* <TouchableOpacity
            onPress={handleOpenInBrowser}
            style={styles.secondaryButton}
          >
            <MaterialIcons name="open-in-new" size={18} color="#E5E7EB" />
            <Text style={styles.secondaryButtonText}>Open in browser</Text>
          </TouchableOpacity> */}
        </View>

        {/* {disclaimer ? (
          <View style={styles.metaStrip}>
            <Text style={styles.metaText}>{disclaimer}</Text>
          </View>
        ) : null} */}

        {mapSwitchOptions && mapSwitchOptions.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.switchRowContent}
            style={styles.switchRow}
          >
            {mapSwitchOptions.map((option) => {
              const isActive = option.url === activeUrl;
              return (
                <TouchableOpacity
                  key={option.key}
                  onPress={() => {
                    if (option.url === activeUrl) return;
                    setActiveUrl(option.url);
                    setHasError(false);
                    setIsLoading(true);
                  }}
                  style={[styles.switchButton, isActive ? styles.switchButtonActive : null]}
                >
                  <Text style={[styles.switchButtonText, isActive ? styles.switchButtonTextActive : null]}>
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        <View style={styles.content}>
          {hasError ? (
            <View style={styles.errorWrapper}>
              <Text style={styles.errorTitle}>Could not load the map</Text>
              <Text style={styles.errorBody}>
                Check your connection or open it in your browser instead.
              </Text>

              <View style={styles.errorButtonsRow}>
                <TouchableOpacity
                  onPress={resetError}
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>Try again</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleOpenInBrowser}
                  style={styles.secondaryButtonAlt}
                >
                  <MaterialIcons name="open-in-new" size={18} color="#E5E7EB" />
                  <Text style={styles.secondaryButtonText}>Browser</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <>
              {isLoading ? (
                <View pointerEvents="none" style={styles.loadingOverlay}>
                  <ActivityIndicator size="large" />
                  <Text style={styles.loadingText}>{loadingLabel}</Text>
                </View>
              ) : null}

              <WebView
                key={activeUrl}
                ref={webViewRef}
                source={{ uri: activeUrl }}
                style={styles.webview}
                injectedJavaScript={injectedJavaScript}
                injectedJavaScriptBeforeContentLoaded={injectedJavaScript}
                onLoadStart={() => {
                  setIsLoading(true);
                  setHasError(false);
                }}
                onLoadEnd={() => {
                  setIsLoading(false);
                  if (injectedJavaScript) {
                    webViewRef.current?.injectJavaScript(injectedJavaScript);
                  }
                }}
                onError={() => {
                  setHasError(true);
                  setIsLoading(false);
                }}
                onShouldStartLoadWithRequest={(request: import("react-native-webview").ShouldStartLoadRequest) => {
                  if (request.url.startsWith("about:")) return false;

                  try {
                    const nextHost = new URL(request.url).hostname.toLowerCase();
                    return allowedHosts.has(nextHost);
                  } catch {
                    return false;
                  }
                }}
                javaScriptEnabled
                domStorageEnabled
                startInLoadingState={false}
                automaticallyAdjustContentInsets={false}
                setSupportMultipleWindows={false}
              />
            </>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 9999,
    elevation: 9999,
  },
  container: {
    flex: 1,
    backgroundColor: "#050816",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 8,
    justifyContent: "space-between",
  },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(15,23,42,0.9)",
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.45)",
  },
  titleWrapper: {
    flexShrink: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: "#F9FAFB",
  },
  subtitle: {
    fontSize: 12,
    color: "rgba(148,163,184,0.9)",
    marginTop: 2,
  },
  secondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.4)",
    backgroundColor: "rgba(15,23,42,0.8)",
    gap: 4,
  },
  secondaryButtonText: {
    fontSize: 12,
    color: "#E5E7EB",
    fontWeight: "500",
  },
  metaStrip: {
    backgroundColor: "rgba(234,88,12,0.16)",
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  metaText: {
    fontSize: 11,
    color: "rgba(255,237,213,0.9)",
  },
  switchRow: {
    marginBottom: 8,
  },
  switchRowContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  switchButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.35)",
    backgroundColor: "rgba(15,23,42,0.82)",
  },
  switchButtonActive: {
    borderColor: "rgba(34,211,238,0.65)",
    backgroundColor: "rgba(8,145,178,0.28)",
  },
  switchButtonText: {
    color: "rgba(226,232,240,0.82)",
    fontSize: 12,
    fontWeight: "600",
  },
  switchButtonTextActive: {
    color: "#CFFAFE",
  },
  content: {
    flex: 1,
    marginHorizontal: 12,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.4)",
    backgroundColor: "#020617",
  },
  webview: {
    flex: 1,
    backgroundColor: "#020617",
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
    backgroundColor: "rgba(15,23,42,0.75)",
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: "#E5E7EB",
  },
  errorWrapper: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#F9FAFB",
    textAlign: "center",
  },
  errorBody: {
    fontSize: 13,
    color: "rgba(148,163,184,0.9)",
    textAlign: "center",
    marginBottom: 10,
  },
  errorButtonsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 6,
  },
  primaryButton: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "#F97316",
    shadowColor: "#F97316",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 4,
  },
  primaryButtonText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#2A0E05",
  },
  secondaryButtonAlt: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.4)",
    backgroundColor: "rgba(15,23,42,0.9)",
    gap: 4,
  },
});

export default PalworldMapModal;
