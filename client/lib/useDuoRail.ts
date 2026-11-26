import { useSafeAreaInsets } from "react-native-safe-area-context";

// iPhone Duo moves the status bar to a vertical strip on the right, which shows up as a
// large right safe-area inset. Regular iPhones in portrait report 0 there.
const DUO_RAIL_MIN_INSET = 44;

export function useDuoRail(): { active: boolean; width: number } {
  const { right } = useSafeAreaInsets();
  const active = right >= DUO_RAIL_MIN_INSET;
  return { active, width: active ? right : 0 };
}
