// components/ui/helpers/GlassBadge.tsx
import { View, Text } from 'react-native';
import LiquidGlass from '../LiquidGlass';

interface GlassBadgeProps {
  label: string;
  subLabel?: string;
  tintColor: string;
}

export default function GlassBadge({ label, subLabel, tintColor }: GlassBadgeProps) {
  return (
    <LiquidGlass
      glassEffectStyle="clear"
      interactive={false}
      tinted
      tintColor={tintColor}
      showFallbackBackground
      style={{
        borderRadius: 999,
        borderWidth: 1,
        borderColor: "rgba(148,163,184,0.16)",
      }}
    >
      <View style={{ paddingHorizontal: 10, paddingVertical: 5 }}>
        <Text className="text-[10px] font-semibold text-slate-100">
          {label}
        </Text>
        {subLabel ? (
          <Text className="mt-0.5 text-[8px] italic text-slate-400">
            {subLabel}
          </Text>
        ) : null}
      </View>
    </LiquidGlass>
  );
}
