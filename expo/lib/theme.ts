import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
export const palette = {
  light: {
    background: "#f7f7fa",
    foreground: "#17142b",
    card: "#ffffff",
    cardForeground: "#17142b",
    primary: "#3f2fa8",
    primaryForeground: "#ffffff",
    secondary: "#e9e8ef",
    secondaryForeground: "#17142b",
    muted: "#e9e8ef",
    mutedForeground: "#5b5870",
    destructive: "#c4162a",
    destructiveForeground: "#ffffff",
    border: "#e2e1e9",
    input: "#e9e8ef",
  },
  dark: {
    background: "#100d24",
    foreground: "#f1eefb",
    card: "#1b1738",
    cardForeground: "#f1eefb",
    primary: "#b4a6ff",
    primaryForeground: "#15103a",
    secondary: "#262148",
    secondaryForeground: "#f1eefb",
    muted: "#262148",
    mutedForeground: "#a9a3c7",
    destructive: "#ff6b6b",
    destructiveForeground: "#2a0509",
    border: "#2f2a52",
    input: "#262148",
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};
