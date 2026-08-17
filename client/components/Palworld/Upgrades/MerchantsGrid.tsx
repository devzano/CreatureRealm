// components/Palworld/Upgrades/MerchantsGrid.tsx
import React, { useMemo, useState, useCallback } from "react";
import { View, Text, Pressable } from "react-native";
import type { ViewStyle } from "react-native";

import RemoteIcon from "@/components/Palworld/RemoteIcon";
import BottomSheetModal from "@/components/ui/BottomSheetModal";

import type { MerchantOfferRow } from "@/lib/palworld/upgrades/paldbMerchants";
import { safeNum, safeText, clamp } from "../Construction/palGridKit";

type PalMerchantsGridProps = {
  items: MerchantOfferRow[];
  emptyText?: string;
  numColumns?: number;
  query?: string;
  onQueryChange?: (q: string) => void;
  hideSearchBar?: boolean;
};

function containsFold(hay: unknown, needle: string) {
  const h = safeText(hay).toLowerCase();
  const n = safeText(needle).toLowerCase();
  if (!n) return true;
  return h.includes(n);
}

function fmtMaybe(n: number | null | undefined) {
  return n == null ? "—" : String(n);
}

function fmtPrice(n: number | null | undefined) {
  if (n == null) return "—";
  return String(Math.trunc(n));
}

function fmtText(v: unknown) {
  const s = safeText(v);
  return s || "—";
}

function prettyHeader(v: unknown) {
  const s = safeText(v);
  if (!s) return "—";
  return s.replace(/_/g, " ").replace(/\s+/g, " ").trim();
}

function isPositive(v: unknown): v is number {
  const n = safeNum(v);
  return n != null && n > 0;
}

const MERCHANT_ORDER = new Map(
  ["Pal Merchant", "Black Marketeer", "Wandering Merchant", "Caravan Merchant", "Medal Merchant", "Bounty Merchant", "Arena Merchant"].map(
    (name, index) => [name, index]
  )
);

type ShopSection = {
  key: string;
  merchantName: string;
  shopId: string;
  shopName: string;
  shopLocation: string | null;
  levelRange: string | null;
  rows: MerchantOfferRow[];
};

function buildSections(rows: MerchantOfferRow[]): ShopSection[] {
  const map = new Map<string, ShopSection>();

  for (const r of rows) {
    const shopId = safeText(r.shopId);
    const merchantName = safeText(r.merchantName) || "Merchant";
    const shopName = safeText(r.shopName) || prettyHeader(shopId) || merchantName;
    const key = `${merchantName}__${shopId || shopName}`;
    const existing = map.get(key);

    if (existing) {
      existing.rows.push(r);
    } else {
      map.set(key, {
        key,
        merchantName,
        shopId,
        shopName,
        shopLocation: safeText(r.shopLocation) || null,
        levelRange: safeText(r.levelRange) || null,
        rows: [r],
      });
    }
  }

  const sections: ShopSection[] = Array.from(map.values()).map((section) => {
    const sorted = [...section.rows].sort((a, b) => {
      const an = safeText(a.itemName).toLowerCase();
      const bn = safeText(b.itemName).toLowerCase();
      if (an < bn) return -1;
      if (an > bn) return 1;
      return 0;
    });
    return { ...section, rows: sorted };
  });

  sections.sort((a, b) => {
    const ao = MERCHANT_ORDER.get(a.merchantName) ?? 999;
    const bo = MERCHANT_ORDER.get(b.merchantName) ?? 999;
    if (ao !== bo) return ao - bo;

    const ak = `${safeText(a.merchantName)} ${safeText(a.shopName)} ${safeText(a.shopId)}`.toLowerCase();
    const bk = `${safeText(b.merchantName)} ${safeText(b.shopName)} ${safeText(b.shopId)}`.toLowerCase();
    if (ak < bk) return -1;
    if (ak > bk) return 1;
    return 0;
  });

  return sections;
}

export default function PalMerchantsGrid(props: PalMerchantsGridProps) {
  const {
    items,
    emptyText = "No merchant items found.",
    numColumns: numColumnsRaw = 3,
    query: queryControlled,
    onQueryChange,
    hideSearchBar = false,
  } = props;

  const numColumns = clamp(Math.floor(numColumnsRaw || 3), 2, 6);

  const [queryInternal, setQueryInternal] = useState("");
  const query = queryControlled != null ? queryControlled : queryInternal;
  const setQuery = onQueryChange ?? setQueryInternal;

  const [selected, setSelected] = useState<MerchantOfferRow | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = safeText(query);
    if (!q) return items;

    return (items ?? []).filter((r) => {
      return (
        containsFold(r.itemName, q) ||
        containsFold(r.itemSlug, q) ||
        containsFold(r.shopId, q) ||
        containsFold(r.shopName, q) ||
        containsFold(r.shopLocation, q) ||
        containsFold(r.levelRange, q) ||
        containsFold(r.currencyName, q) ||
        containsFold(r.merchantName, q)
      );
    });
  }, [items, query]);

  const sections = useMemo(() => buildSections(filtered), [filtered]);

  const openSheet = useCallback((row: MerchantOfferRow) => {
    setSelected(row);
    setSheetOpen(true);
  }, []);

  const closeSheet = useCallback(() => {
    setSheetOpen(false);
    setSelected(null);
  }, []);

  const gap = 10;
  const cardWPercent = 100 / numColumns;

  const cardOuterStyle = useMemo<ViewStyle>(
    () => ({
      width: `${cardWPercent}%` as `${number}%`,
      padding: gap / 2,
    }),
    [cardWPercent]
  );

  const renderCard = useCallback(
    (row: MerchantOfferRow, idx: number) => {
      const title = safeText(row.itemName) || safeText(row.itemSlug) || "Item";
      const icon = row.iconUrl;

      const priceN = safeNum(row.price);
      const stockN = safeNum(row.stock);
      const qtyN =
        safeNum(row.quantity) ??
        null;
      const currencyName = safeText(row.currencyName);
      const currencyQuantityText = safeText(row.currencyQuantityText);
      const quantityText = safeText(row.quantityText);
      const offerType = safeText(row.offerType);

      const parts: string[] = [];
      if (currencyName || currencyQuantityText) parts.push(`Cost: ${currencyQuantityText || fmtPrice(priceN)} ${currencyName}`.trim());
      else if (isPositive(priceN)) parts.push(`Price: ${fmtPrice(priceN)}`);
      if (isPositive(stockN)) parts.push(`Stock: ${stockN}`);
      if (quantityText) parts.push(`Qty: ${quantityText}`);
      else if (isPositive(qtyN)) parts.push(`Qty: ${qtyN}`);
      if (offerType === "pal") parts.push("Pal");

      const key = `${safeText(row.shopId)}__${safeText(row.itemSlug) || title}__${idx}`;

      return (
        <View key={key} style={cardOuterStyle}>
          <Pressable
            onPress={() => openSheet(row)}
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.10)",
              padding: 10,
              backgroundColor: "rgba(255,255,255,0.04)",
              minHeight: 112,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: "rgba(255,255,255,0.06)",
                  borderWidth: 1,
                  borderColor: "rgba(255,255,255,0.10)",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                  marginRight: 10,
                }}
              >
                {icon ? <RemoteIcon uri={icon} size={40} /> : <Text style={{ color: "rgba(255,255,255,0.5)" }}>—</Text>}
              </View>

              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={2} style={{ color: "white", fontWeight: "800", fontSize: 13, lineHeight: 16 }}>
                  {title}
                </Text>
              </View>
            </View>

            <View style={{ marginTop: 8 }}>
              {parts.length ? (
                <Text numberOfLines={2} style={{ color: "rgba(255,255,255,0.65)", fontSize: 12, lineHeight: 16 }}>
                  {parts.join(" • ")}
                </Text>
              ) : null}

              {safeText(row.merchantName) ? (
                <Text
                  numberOfLines={1}
                  style={{
                    color: parts.length ? "rgba(255,255,255,0.50)" : "rgba(255,255,255,0.65)",
                    fontSize: parts.length ? 11 : 12,
                    marginTop: parts.length ? 4 : 0,
                  }}
                >
                  {safeText(row.merchantName)}
                  {safeText(row.shopName) ? ` • ${safeText(row.shopName)}` : ""}
                </Text>
              ) : null}
            </View>
          </Pressable>
        </View>
      );
    },
    [cardOuterStyle, openSheet]
  );

  const isEmpty = sections.length === 0;

  return (
    <View style={{ flex: 1 }}>
      {!hideSearchBar ? (
        <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 8 }}>
          {/* leaving this out in your case because parent will pin it */}
        </View>
      ) : null}

      <View style={{ paddingBottom: 24 }}>
        {isEmpty ? (
          <View style={{ padding: 18 }}>
            <Text style={{ color: "rgba(255,255,255,0.65)" }}>{emptyText}</Text>
          </View>
        ) : (
          sections.map((sec) => {
            const subline = [sec.shopLocation, sec.levelRange, sec.shopName !== sec.merchantName ? prettyHeader(sec.shopName) : ""]
              .filter(Boolean)
              .join(" • ");

            return (
              <View key={sec.key} style={{ paddingHorizontal: 12, paddingTop: 10 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    paddingHorizontal: 6,
                    marginBottom: 8,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                    <Text style={{ color: "white", fontSize: 16, fontWeight: "900" }} numberOfLines={1}>
                      {sec.merchantName}
                    </Text>
                    {subline ? (
                      <Text style={{ color: "rgba(255,255,255,0.55)", fontSize: 12, marginTop: 2 }} numberOfLines={1}>
                        {subline}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={{ color: "rgba(255,255,255,0.55)", fontSize: 12, paddingTop: 2 }}>
                    {sec.rows.length}
                  </Text>
                </View>

                <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -(gap / 2) }}>
                  {sec.rows.map(renderCard)}
                </View>
              </View>
            );
          })
        )}
      </View>

      <BottomSheetModal
        visible={sheetOpen}
        onRequestClose={closeSheet}
        sheetStyle={{ maxHeight: "92%", minHeight: 250, paddingBottom: 10 }}
      >
        {selected ? (
          <View style={{ padding: 12, gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 16,
                  backgroundColor: "rgba(255,255,255,0.06)",
                  borderWidth: 1,
                  borderColor: "rgba(255,255,255,0.12)",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                  marginRight: 12,
                }}
              >
                {selected.iconUrl ? (
                  <RemoteIcon uri={selected.iconUrl} size={50} />
                ) : (
                  <Text style={{ color: "rgba(255,255,255,0.5)" }}>—</Text>
                )}
              </View>

              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: "white", fontSize: 16, fontWeight: "900" }} numberOfLines={2}>
                  {safeText(selected.itemName) || safeText(selected.itemSlug) || "Item"}
                </Text>
                <Text style={{ color: "rgba(255,255,255,0.6)", marginTop: 2 }} numberOfLines={1}>
                  {safeText(selected.merchantName)}
                  {safeText(selected.shopName) ? ` • ${safeText(selected.shopName)}` : ""}
                </Text>
              </View>
            </View>

            <View
              style={{
                borderRadius: 14,
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.10)",
                backgroundColor: "rgba(255,255,255,0.04)",
                padding: 12,
                gap: 6,
              }}
            >
              <Text style={{ color: "rgba(255,255,255,0.85)" }}>
                Merchant: <Text style={{ color: "white", fontWeight: "800" }}>{fmtText(selected.merchantName)}</Text>
              </Text>
              {safeText(selected.shopName) ? (
                <Text style={{ color: "rgba(255,255,255,0.85)" }}>
                  Shop: <Text style={{ color: "white", fontWeight: "800" }}>{prettyHeader(selected.shopName)}</Text>
                </Text>
              ) : null}
              {safeText(selected.shopLocation) ? (
                <Text style={{ color: "rgba(255,255,255,0.85)" }}>
                  Location: <Text style={{ color: "white", fontWeight: "800" }}>{safeText(selected.shopLocation)}</Text>
                </Text>
              ) : null}
              {safeText(selected.levelRange) ? (
                <Text style={{ color: "rgba(255,255,255,0.85)" }}>
                  Level: <Text style={{ color: "white", fontWeight: "800" }}>{safeText(selected.levelRange)}</Text>
                </Text>
              ) : null}
              {safeText(selected.currencyName) || safeText(selected.currencyQuantityText) ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ color: "rgba(255,255,255,0.85)" }}>Cost:</Text>
                  {safeText(selected.currencyIconUrl) ? (
                    <RemoteIcon uri={safeText(selected.currencyIconUrl)} size={20} />
                  ) : null}
                  <Text style={{ color: "white", fontWeight: "800", flex: 1 }}>
                    {[safeText(selected.currencyQuantityText) || fmtPrice(selected.price), safeText(selected.currencyName)]
                      .filter(Boolean)
                      .join(" ")}
                  </Text>
                </View>
              ) : null}
              {isPositive(selected.stock) ? (
                <Text style={{ color: "rgba(255,255,255,0.85)" }}>
                  Stock: <Text style={{ color: "white", fontWeight: "800" }}>{fmtMaybe(selected.stock)}</Text>
                </Text>
              ) : null}
              {safeText(selected.quantityText) || isPositive(selected.quantity) ? (
                <Text style={{ color: "rgba(255,255,255,0.85)" }}>
                  Quantity:{" "}
                  <Text style={{ color: "white", fontWeight: "800" }}>
                    {safeText(selected.quantityText) || fmtMaybe(selected.quantity)}
                  </Text>
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}
      </BottomSheetModal>
    </View>
  );
}
