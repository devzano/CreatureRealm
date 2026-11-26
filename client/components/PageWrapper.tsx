// components/layout/PageWrapper.tsx
import React from "react";
import { useDuoSplit } from "@/lib/duoSplit";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  type ViewProps,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useDuoRail } from "@/lib/useDuoRail";
import LiquidGlass from "@/components/ui/LiquidGlass";

type PageWrapperProps = {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  scroll?: boolean;
  hideBackButton?: boolean;
  hideHeaderChrome?: boolean;
  leftActions?: React.ReactNode;
  rightActions?: React.ReactNode;
  onBackPress?: () => void;
  backgroundColor?: string;
  headerLayout?: 'inline' | 'stacked';
  sideNav?: boolean;
  /** Rendered in the iPhone Duo right-hand status strip; ignored elsewhere. */
  rail?: React.ReactNode;
} & Omit<ViewProps, "children">;

// Status clock + indicators occupy the top of the Duo's vertical strip.
const RAIL_TOP = 160;
const RAIL_CIRCLE = 46;

function flattenChildren(node: React.ReactNode): React.ReactNode[] {
  return React.Children.toArray(node).flatMap((child) =>
    React.isValidElement(child) && child.type === React.Fragment
      ? flattenChildren((child.props as { children?: React.ReactNode }).children)
      : [child]
  );
}

function RailCircle({ children }: { children: React.ReactNode }) {
  return (
    <LiquidGlass
      glassEffectStyle="clear"
      interactive={false}
      tinted
      tintColor="rgba(148,163,184,0.08)"
      showFallbackBackground
      style={{
        width: RAIL_CIRCLE,
        height: RAIL_CIRCLE,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: "rgba(148,163,184,0.16)",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {children}
    </LiquidGlass>
  );
}

const PageWrapper: React.FC<PageWrapperProps> = ({
  children,
  title,
  subtitle,
  scroll = false,
  hideBackButton = false,
  hideHeaderChrome = false,
  leftActions,
  rightActions,
  onBackPress,
  backgroundColor = "#020617",
  headerLayout = 'stacked',
  sideNav = false,
  rail,
  style,
  ...rest
}) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const duoRail = useDuoRail();
  const duoSplit = useDuoSplit();
  const inDetailPane = !!duoSplit?.inDetailPane;

  const Rail = duoRail.active && rail ? (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        right: 0,
        width: duoRail.width,
        top: RAIL_TOP,
        bottom: insets.bottom + 16,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {rail}
    </View>
  ) : null;
  const handleBack = () => {
    if (onBackPress) {
      onBackPress();
    } else if (inDetailPane) {
      duoSplit?.close();
    } else {
      router.back();
    }
  };

  if (sideNav) {
    const barWidth = duoRail.active ? duoRail.width : 60;

    const content = scroll ? (
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingLeft: Math.max(16, insets.left),
          paddingRight: barWidth + 8,
          paddingBottom: 32,
        }}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    ) : (
      <View style={{ flex: 1, paddingLeft: Math.max(8, insets.left), paddingRight: barWidth + 8, paddingBottom: 16 }}>
        {children}
      </View>
    );

    return (
      <View style={[{ flex: 1, backgroundColor }, style]} {...rest}>
        {/* Title — flush with top (no safe area padding) */}
        {!hideHeaderChrome && (title || subtitle) && (
          <View style={{
            paddingTop: 4,
            paddingLeft: Math.max(16, insets.left + 4),
            paddingRight: barWidth + 8,
            paddingBottom: 12,
            backgroundColor,
          }}>
            {title && (
              <Text style={{ color: '#f8fafc', fontSize: 18, fontWeight: '800' }} numberOfLines={1}>
                {title}
              </Text>
            )}
            {subtitle && (
              <Text style={{ color: '#94a3b8', fontSize: 10 }} numberOfLines={1}>
                {subtitle}
              </Text>
            )}
          </View>
        )}

        {content}

        {/* Right-edge rail — same transparent look as the home-page Duo rail */}
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            bottom: 0,
            width: barWidth,
            justifyContent: 'flex-end',
            alignItems: 'center',
            paddingBottom: Math.max(insets.bottom + 16, 24),
            gap: 14,
          }}
        >
          {/* Action buttons sit above the back button */}
          {flattenChildren(rightActions).map((child, i) => (
            <RailCircle key={i}>{child}</RailCircle>
          ))}

          {/* Back button at very bottom */}
          {!hideBackButton && (
            <RailCircle>
              <TouchableOpacity onPress={handleBack} hitSlop={10} accessibilityRole="button" accessibilityLabel={inDetailPane ? "Close" : "Back"}>
                <Feather name={inDetailPane ? "x" : "chevron-left"} size={22} color="#e5e7eb" />
              </TouchableOpacity>
            </RailCircle>
          )}
        </View>
      </View>
    );
  }

  const hPadL = Math.max(16, insets.left + 4);
  const hPadR = Math.max(16, insets.right + 4);

  const Header = (
    <View
      style={{
        paddingTop: 4,
        paddingLeft: hPadL,
        paddingRight: hPadR,
        paddingBottom: 12,
        backgroundColor: hideHeaderChrome ? "transparent" : backgroundColor,
      }}
    >
      {headerLayout === 'inline' ? (
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center flex-1 mr-4">
            {!hideBackButton && (
              <TouchableOpacity
                onPress={handleBack}
                className="w-9 h-9 rounded-full bg-slate-900 border border-slate-700 items-center justify-center mr-2"
                hitSlop={8}
              >
                <Feather name={inDetailPane ? "x" : "chevron-left"} size={18} color="#e5e7eb" />
              </TouchableOpacity>
            )}

            {/* Left actions */}
            {leftActions}

            {/* Header text inline */}
            {!hideHeaderChrome && (
              <View className="ml-2 flex-shrink">
                {title && (
                  <Text className="text-lg font-extrabold text-slate-50" numberOfLines={1}>
                    {title}
                  </Text>
                )}
                {subtitle && (
                  <Text className="text-[10px] text-slate-400" numberOfLines={1}>
                    {subtitle}
                  </Text>
                )}
              </View>
            )}
          </View>

          {/* RIGHT-SIDE CONTENT */}
          <View className="flex-row items-center">
            {rightActions}
          </View>
        </View>
      ) : (
        <>
          {/* Top nav row */}
          <View className="flex-row items-center justify-between mb-1.5">
            <View className="flex-row items-center">
              {!hideBackButton && (
                <TouchableOpacity
                  onPress={handleBack}
                  className="w-9 h-9 rounded-full bg-slate-900 border border-slate-700 items-center justify-center mr-2"
                  hitSlop={8}
                >
                  <Feather name={inDetailPane ? "x" : "chevron-left"} size={18} color="#e5e7eb" />
                </TouchableOpacity>
              )}

              {/* Left actions */}
              {leftActions}
            </View>

            {/* Right-side nav buttons */}
            <View className="flex-row items-center">{rightActions}</View>
          </View>

          {/* Header text below nav row */}
          {!hideHeaderChrome && (
            <>
              {title && (
                <Text className="text-xl font-extrabold text-slate-50">
                  {title}
                </Text>
              )}
              {subtitle && (
                <Text className="text-[12px] text-slate-400 mt-0.5">
                  {subtitle}
                </Text>
              )}
            </>
          )}
        </>
      )}
    </View>
  );

  if (scroll) {
    return (
      <View
        className="flex-1"
        style={[{ backgroundColor }, style]}
        {...rest}
      >
        {Header}
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingLeft: Math.max(16, insets.left), paddingRight: Math.max(16, insets.right), paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
        {Rail}
      </View>
    );
  }

  return (
    <View
      className="flex-1"
      style={[{ backgroundColor }, style]}
      {...rest}
    >
      {Header}
      <View style={{ flex: 1, paddingLeft: Math.max(8, insets.left), paddingRight: Math.max(8, insets.right) }}>{children}</View>
      {Rail}
    </View>
  );
};

export default PageWrapper;