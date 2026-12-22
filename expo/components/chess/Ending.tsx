import { Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { Button } from "@/components/ui/Button";
import { SERIF, useBoardLook } from "@/lib/chess/look";
import { useReduceMotion } from "@/lib/motion";
import { radius, useThemeColors } from "@/lib/theme";

interface EndingProps {
  title: string;
  line: string;
  primary: { label: string; onPress: () => void };
  secondary: { label: string; onPress: () => void };
}

/** The end of a game or a puzzle, laid over the board like a card dealt on the table. */
export function Ending({ title, line, primary, secondary }: EndingProps) {
  const c = useThemeColors();
  const look = useBoardLook();
  const reduce = useReduceMotion();
  return (
    <View
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(16, 13, 36, 0.55)",
        borderRadius: 10,
      }}
    >
      <Animated.View
        entering={reduce ? undefined : FadeInDown.springify().dampingRatio(1).duration(400)}
        style={{
          width: "78%",
          borderRadius: radius.card,
          borderWidth: 1,
          borderColor: look.gold,
          backgroundColor: c.card,
          padding: 20,
          gap: 12,
          boxShadow: "0 8px 24px rgba(16, 13, 36, 0.35)",
        }}
      >
        <View style={{ gap: 4 }}>
          <Text accessibilityRole="header" style={{ fontFamily: SERIF, fontSize: 28, lineHeight: 34, color: c.foreground, textAlign: "center" }}>
            {title}
          </Text>
          <Text style={{ fontSize: 15, color: c.mutedForeground, textAlign: "center" }}>{line}</Text>
        </View>
        <Button onPress={primary.onPress}>{primary.label}</Button>
        <Button variant="tinted" onPress={secondary.onPress}>
          {secondary.label}
        </Button>
      </Animated.View>
    </View>
  );
}
