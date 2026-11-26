import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Height of the AdMob BANNER (320x50) that floats over the bottom of the tab screens. */
const BANNER_HEIGHT = 50;

/**
 * Bottom padding a scroll list on a tab screen needs so its last row can scroll
 * clear of the floating banner ad (banner + home indicator + a little breathing room).
 */
export function useBannerClearance(extra = 20): number {
  const { bottom } = useSafeAreaInsets();
  return BANNER_HEIGHT + bottom + extra;
}
