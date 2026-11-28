// components/Pokemon/PokemonTCGCardScanner.tsx
// Scan a physical Pokémon card: photo → on-device text recognition → match the printed card →
// let the user pick the right set when several prints share that number → add it to their collection.
import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { extractTextFromImage, isSupported as textExtractionSupported } from "expo-text-extractor";
import { Image as ExpoImage } from "expo-image";
import { Feather, Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { PokemonTCGCard } from "@/lib/pokemon/tcg";
import {
  findCardMatches,
  findCardMatchesManual,
  parseCardText,
  type CardScanResult,
} from "@/lib/pokemon/tcgScan";
import { usePokemonTCGCollectionStore } from "@/store/pokemonTCGCollectionStore";

type Phase = "camera" | "reading" | "results";

/** Mount only while open (state starts fresh each time). */
type Props = {
  visible: boolean;
  onClose: () => void;
  /** Called after the card was added to the collection. */
  onAdded?: (card: PokemonTCGCard) => void;
};

/** Standard trading card proportions (63 × 88 mm). */
const CARD_ASPECT = 63 / 88;

/** Straighten (bake in EXIF rotation) and shrink the photo before text recognition. */
async function prepareForTextRecognition(uri: string) {
  const rendered = await ImageManipulator.manipulate(uri).resize({ width: 1400 }).renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
  return saved.uri;
}

function setLine(card: PokemonTCGCard) {
  const total = card.set?.printedTotal ?? card.set?.total;
  const number = total ? `${card.number}/${total}` : `#${card.number}`;
  const year = card.set?.releaseDate ? String(card.set.releaseDate).slice(0, 4) : "";
  return [number, year].filter(Boolean).join(" · ");
}

export default function PokemonTCGCardScanner({ visible, onClose, onAdded }: Props) {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraReady, setCameraReady] = useState(false);

  const [phase, setPhase] = useState<Phase>("camera");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [result, setResult] = useState<CardScanResult | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showManual, setShowManual] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualNumber, setManualNumber] = useState("");
  const [searching, setSearching] = useState(false);

  const getEntry = usePokemonTCGCollectionStore((s) => s.getEntry);
  const setCount = usePokemonTCGCollectionStore((s) => s.setCount);

  const reset = useCallback(() => {
    setPhase("camera");
    setPhotoUri(null);
    setResult(null);
    setSelectedId(null);
    setError(null);
    setShowManual(false);
    setManualName("");
    setManualNumber("");
    setSearching(false);
  }, []);

  const applyResult = useCallback((next: CardScanResult) => {
    setResult(next);
    setSelectedId(next.matches.length === 1 || next.confident ? next.matches[0]?.id ?? null : null);
    setManualName(next.parsed.nameCandidates[0] ?? "");
    setManualNumber(
      next.parsed.number ? (next.parsed.printedTotal ? `${next.parsed.number}/${next.parsed.printedTotal}` : next.parsed.number) : ""
    );
    // Nothing found → open the correction form straight away.
    setShowManual(next.matches.length === 0);
    setPhase("results");
  }, []);

  const readPhoto = useCallback(
    async (uri: string) => {
      setPhotoUri(uri);
      setPhase("reading");
      setError(null);
      try {
        if (!textExtractionSupported) {
          throw new Error("Text recognition isn't available on this device. Enter the card details instead.");
        }
        const prepared = await prepareForTextRecognition(uri);
        const lines = await extractTextFromImage(prepared);
        const parsed = parseCardText(lines);
        if (!parsed.number && !parsed.nameCandidates.length) {
          throw new Error("Couldn't read this card. Try again with the whole card in frame and no glare.");
        }
        // Keep what we read in the form, so a failed lookup is one "Search" tap away from retrying.
        setManualName(parsed.nameCandidates[0] ?? "");
        setManualNumber(parsed.number ? (parsed.printedTotal ? `${parsed.number}/${parsed.printedTotal}` : parsed.number) : "");
        applyResult(await findCardMatches(parsed));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't read this card.");
        setResult(null);
        setShowManual(true);
        setPhase("results");
      }
    },
    [applyResult]
  );

  const takePhoto = useCallback(async () => {
    if (!cameraRef.current || !cameraReady) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.85 });
      if (photo?.uri) await readPhoto(photo.uri);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't take the photo.");
    }
  }, [cameraReady, readPhoto]);

  const pickPhoto = useCallback(async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9 });
    const uri = picked.canceled ? null : picked.assets?.[0]?.uri;
    if (uri) await readPhoto(uri);
  }, [readPhoto]);

  const runManualSearch = useCallback(async () => {
    if (!manualName.trim() && !manualNumber.trim()) return;
    setSearching(true);
    setError(null);
    try {
      const next = await findCardMatchesManual(manualName, manualNumber);
      applyResult(next);
      if (!next.matches.length) setError("No cards match. Check the name and the number at the bottom of the card.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed.");
    } finally {
      setSearching(false);
    }
  }, [applyResult, manualName, manualNumber]);

  const addSelected = useCallback(() => {
    const card = result?.matches.find((c) => c.id === selectedId);
    if (!card) return;
    const current = getEntry(card.id);
    setCount(card.id, (current.count || 0) + 1);
    onAdded?.(card);
    onClose();
  }, [getEntry, onAdded, onClose, result, selectedId, setCount]);

  const matches = result?.matches ?? [];
  const readSummary = result
    ? [result.parsed.nameCandidates[0], result.parsed.number && (result.parsed.printedTotal ? `${result.parsed.number}/${result.parsed.printedTotal}` : `#${result.parsed.number}`)]
        .filter(Boolean)
        .join(" · ")
    : "";
  const heading =
    matches.length === 0
      ? "No match yet"
      : matches.length === 1 || result?.confident
        ? "Is this your card?"
        : `Which set is it from? (${matches.length} prints)`;

  // ── Camera ─────────────────────────────────────────────────────────
  const renderCamera = () => {
    if (!permission) return <View style={{ flex: 1, backgroundColor: "black" }} />;
    if (!permission.granted) {
      return (
        <View className="flex-1 items-center justify-center px-8" style={{ backgroundColor: "#020617" }}>
          <Ionicons name="camera-outline" size={40} color="#cbd5e1" />
          <Text className="mt-3 text-center text-[16px] font-semibold text-slate-50">Camera access needed</Text>
          <Text className="mt-2 text-center text-[13px] leading-5 text-slate-400">
            {"CreatureRealm reads the card's name and number on your phone. Photos aren't uploaded."}
          </Text>
          <Pressable onPress={requestPermission} className="mt-5 rounded-full bg-sky-500/20 border border-sky-400/40 px-5 py-2.5">
            <Text className="text-[13px] font-semibold text-sky-100">Allow camera</Text>
          </Pressable>
          <Pressable onPress={pickPhoto} className="mt-3 px-5 py-2">
            <Text className="text-[13px] font-semibold text-slate-300">Choose a photo instead</Text>
          </Pressable>
        </View>
      );
    }

    return (
      <View style={{ flex: 1, backgroundColor: "black" }}>
        <CameraView
          ref={cameraRef}
          style={{ flex: 1 }}
          facing="back"
          autofocus="on"
          onCameraReady={() => setCameraReady(true)}
        />
        {/* Card frame overlay */}
        <View pointerEvents="none" style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" }}>
          <View
            style={{
              width: "72%",
              maxWidth: 340,
              aspectRatio: CARD_ASPECT,
              borderRadius: 18,
              borderWidth: 2,
              borderColor: "rgba(56,189,248,0.9)",
            }}
          />
          <Text className="mt-4 text-[13px] font-semibold text-white" style={{ textShadowColor: "black", textShadowRadius: 6 }}>
            Fit the whole card in the frame
          </Text>
          <Text className="mt-1 text-[11px] text-slate-200" style={{ textShadowColor: "black", textShadowRadius: 6 }}>
            Keep the number at the bottom sharp and glare-free
          </Text>
        </View>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "#020617", paddingRight: insets.right, paddingLeft: insets.left }}>
        {phase === "camera" ? (
          <>
            {renderCamera()}
            {/* Top bar */}
            <View style={{ position: "absolute", top: insets.top + 8, left: insets.left + 16, right: insets.right + 16 }} className="flex-row items-center justify-between">
              <Pressable onPress={onClose} accessibilityLabel="Close scanner" className="h-10 w-10 items-center justify-center rounded-full bg-black/60 border border-white/20">
                <Ionicons name="close" size={20} color="white" />
              </Pressable>
              <View className="rounded-full bg-black/60 border border-white/20 px-3 py-1.5">
                <Text className="text-[12px] font-semibold text-white">Scan a card</Text>
              </View>
              <View style={{ width: 40 }} />
            </View>
            {/* Bottom controls */}
            {permission?.granted ? (
              <View
                style={{ position: "absolute", bottom: insets.bottom + 20, left: insets.left, right: insets.right }}
                className="flex-row items-center justify-around"
              >
                <Pressable onPress={pickPhoto} accessibilityLabel="Choose from Photos" className="h-12 w-12 items-center justify-center rounded-full bg-black/60 border border-white/20">
                  <Ionicons name="images-outline" size={22} color="white" />
                </Pressable>
                <Pressable
                  onPress={takePhoto}
                  disabled={!cameraReady}
                  accessibilityLabel="Take photo"
                  style={{ opacity: cameraReady ? 1 : 0.5 }}
                  className="h-[74px] w-[74px] items-center justify-center rounded-full border-4 border-white"
                >
                  <View className="h-[58px] w-[58px] rounded-full bg-white" />
                </Pressable>
                <Pressable
                  onPress={() => {
                    setResult(null);
                    setShowManual(true);
                    setPhase("results");
                  }}
                  accessibilityLabel="Enter details manually"
                  className="h-12 w-12 items-center justify-center rounded-full bg-black/60 border border-white/20"
                >
                  <Feather name="edit-3" size={20} color="white" />
                </Pressable>
              </View>
            ) : null}
            {error ? (
              <View style={{ position: "absolute", top: insets.top + 60, left: 16, right: 16 }} className="rounded-2xl bg-rose-950/90 border border-rose-500/40 px-4 py-3">
                <Text className="text-[12px] text-rose-100">{error}</Text>
              </View>
            ) : null}
          </>
        ) : phase === "reading" ? (
          <View className="flex-1 items-center justify-center px-8">
            {photoUri ? (
              <ExpoImage source={{ uri: photoUri }} style={{ width: 150, aspectRatio: CARD_ASPECT, borderRadius: 12, opacity: 0.6 }} contentFit="cover" />
            ) : null}
            <ActivityIndicator className="mt-6" color="#38bdf8" />
            <Text className="mt-3 text-[14px] font-semibold text-slate-100">Reading your card…</Text>
            <Text className="mt-1 text-[12px] text-slate-400">Finding the name, number and set</Text>
          </View>
        ) : (
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, paddingTop: insets.top }}>
            {/* Header */}
            <View className="flex-row items-center justify-between px-4 pt-2 pb-3">
              <View className="flex-1 pr-3">
                <Text className="text-[17px] font-semibold text-slate-50">{heading}</Text>
                <Text className="mt-0.5 text-[12px] text-slate-400" numberOfLines={1}>
                  {readSummary ? `Read from card: ${readSummary}` : "Enter the name and number from your card"}
                </Text>
              </View>
              <Pressable onPress={onClose} accessibilityLabel="Close scanner" className="h-10 w-10 items-center justify-center rounded-full border border-slate-700 bg-slate-900">
                <Ionicons name="close" size={20} color="white" />
              </Pressable>
            </View>

            {error ? (
              <View className="mx-4 mb-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3">
                <Text className="text-[12px] leading-5 text-rose-100">{error}</Text>
              </View>
            ) : null}

            {showManual ? (
              <View className="mx-4 mb-3 rounded-2xl border border-slate-800 bg-slate-950 px-3 py-3">
                <Text className="text-[11px] uppercase tracking-[0.14em] text-slate-500">Card details</Text>
                <View className="mt-2 flex-row">
                  <TextInput
                    value={manualName}
                    onChangeText={setManualName}
                    placeholder="Name (e.g. Charizard ex)"
                    placeholderTextColor="#64748b"
                    autoCorrect={false}
                    className="flex-1 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-[13px] text-slate-100"
                  />
                  <TextInput
                    value={manualNumber}
                    onChangeText={setManualNumber}
                    placeholder="199/165"
                    placeholderTextColor="#64748b"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    returnKeyType="search"
                    onSubmitEditing={runManualSearch}
                    className="ml-2 w-28 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-[13px] text-slate-100"
                  />
                </View>
                <Text className="mt-2 text-[11px] text-slate-500">The number is printed at the bottom of the card, like 199/165.</Text>
                <Pressable
                  onPress={runManualSearch}
                  disabled={searching}
                  className="mt-3 items-center rounded-xl border border-sky-400/40 bg-sky-500/15 py-2.5"
                >
                  {searching ? <ActivityIndicator color="#bae6fd" /> : <Text className="text-[13px] font-semibold text-sky-100">Search</Text>}
                </Pressable>
              </View>
            ) : null}

            <FlatList
              data={matches}
              keyExtractor={(card) => card.id}
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
              extraData={selectedId}
              renderItem={({ item: card }) => {
                const selected = card.id === selectedId;
                const owned = getEntry(card.id).count || 0;
                return (
                  <Pressable
                    onPress={() => setSelectedId(card.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    className="mb-2.5 flex-row items-center rounded-2xl border px-3 py-2.5"
                    style={{
                      borderColor: selected ? "rgba(56,189,248,0.9)" : "rgba(51,65,85,0.8)",
                      backgroundColor: selected ? "rgba(8,47,73,0.85)" : "rgba(15,23,42,0.85)",
                      borderWidth: selected ? 2 : 1,
                    }}
                  >
                    <ExpoImage source={{ uri: card.images?.small }} style={{ width: 54, aspectRatio: CARD_ASPECT, borderRadius: 4 }} contentFit="contain" />
                    <View className="ml-3 flex-1">
                      <Text className="text-[14px] font-semibold text-slate-50" numberOfLines={1}>{card.name}</Text>
                      <View className="mt-1 flex-row items-center">
                        {card.set?.images?.symbol ? (
                          <ExpoImage source={{ uri: card.set.images.symbol }} style={{ width: 14, height: 14, marginRight: 6 }} contentFit="contain" />
                        ) : null}
                        <Text className="flex-1 text-[12px] text-slate-300" numberOfLines={1}>{card.set?.name}</Text>
                      </View>
                      <Text className="mt-0.5 text-[11px] text-slate-500" numberOfLines={1}>
                        {setLine(card)}{card.rarity ? ` · ${card.rarity}` : ""}{owned ? ` · You own ${owned}` : ""}
                      </Text>
                    </View>
                    <Ionicons name={selected ? "radio-button-on" : "radio-button-off"} size={20} color={selected ? "#38bdf8" : "#475569"} />
                  </Pressable>
                );
              }}
            />

            {/* Footer */}
            <View className="flex-row items-center px-4 pt-2" style={{ paddingBottom: insets.bottom + 12 }}>
              <Pressable onPress={reset} className="mr-2 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3.5">
                <Text className="text-[13px] font-semibold text-slate-200">Scan again</Text>
              </Pressable>
              {!showManual ? (
                <Pressable onPress={() => setShowManual(true)} className="mr-2 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3.5">
                  <Text className="text-[13px] font-semibold text-slate-200">Fix details</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={addSelected}
                disabled={!selectedId}
                className="flex-1 items-center rounded-2xl border border-emerald-400/50 bg-emerald-500/20 py-3.5"
                style={{ opacity: selectedId ? 1 : 0.45 }}
              >
                <Text className="text-[13px] font-bold text-emerald-100">Add to collection</Text>
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        )}
      </View>
    </Modal>
  );
}
