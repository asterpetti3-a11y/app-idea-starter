import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { POWERS, type PowerId } from "@/lib/chess/game";
import { POWER_INFO, SERIF, useBoardLook } from "@/lib/chess/look";
import { symbolProps } from "@/lib/symbols";
import { hairline, radius, useThemeColors } from "@/lib/theme";

interface PowerCardsProps {
  /** Powers still in hand. */
  hand: PowerId[];
  active: PowerId | null;
  disabled?: boolean;
  /** Shown, not played: the cards of a demonstration. */
  readOnly?: boolean;
  onPick?: (power: PowerId) => void;
}

/** The player's four arcana: a card in hand shows its face, a spent one lies face down. */
export function PowerCards({ hand, active, disabled, readOnly, onPick }: PowerCardsProps) {
  const c = useThemeColors();
  const look = useBoardLook();
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {POWERS.map((power) => {
        const info = POWER_INFO[power];
        const held = hand.includes(power);
        const on = active === power;
        return (
          <Pressable
            key={power}
            accessibilityRole={readOnly ? "text" : "button"}
            accessibilityLabel={`${info.name}${held ? "" : ", già usata"}`}
            accessibilityHint={held ? info.how : undefined}
            accessibilityState={{ disabled: !held || disabled, selected: on }}
            disabled={!held || disabled || readOnly}
            onPress={() => onPick?.(power)}
            className={readOnly ? undefined : "active:opacity-70"}
            style={{
              flex: 1,
              minHeight: 92,
              borderRadius: radius.control,
              borderWidth: on ? 2 : held ? 1 : hairline,
              borderColor: held ? look.gold : c.border,
              backgroundColor: on ? look.goldFill : held ? c.card : c.muted,
              paddingVertical: 8,
              alignItems: "center",
              justifyContent: "space-between",
              transform: [{ translateY: on ? -6 : 0 }],
              opacity: held ? (disabled ? 0.6 : 1) : 0.55,
            }}
          >
            <Text style={{ fontFamily: SERIF, fontSize: 13, color: held ? look.gold : c.mutedForeground }}>{info.numeral}</Text>
            <SymbolView
              {...symbolProps(info.icon, { android: info.android })}
              size={24}
              tintColor={held ? c.foreground : c.mutedForeground}
            />
            <Text
              style={{
                fontFamily: SERIF,
                fontSize: 13,
                color: held ? c.foreground : c.mutedForeground,
                textDecorationLine: held ? "none" : "line-through",
              }}
            >
              {info.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** How many cards an opponent still holds, as four small card backs. */
export function HandCount({ count }: { count: number }) {
  const c = useThemeColors();
  const look = useBoardLook();
  return (
    <View accessibilityLabel={`${count} carte rimaste`} style={{ flexDirection: "row", gap: 4 }}>
      {[0, 1, 2, 3].map((i) => (
        <View
          key={i}
          style={{ width: 11, height: 16, borderRadius: 3, backgroundColor: i < count ? look.gold : c.muted }}
        />
      ))}
    </View>
  );
}
