import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Board } from "@/components/chess/Board";
import { HandCount, PowerCards } from "@/components/chess/PowerCards";
import { Button } from "@/components/ui/Button";
import { findKing, inCheck } from "@/lib/chess/engine";
import { markedSquares } from "@/lib/chess/game";
import { buildGuide } from "@/lib/chess/guide";
import { SERIF } from "@/lib/chess/look";
import { readable } from "@/lib/layout";
import { space, useThemeColors } from "@/lib/theme";

/** How long a step stays on screen while the demonstration plays by itself. */
const STEP_MS = 5000;

export default function GuideScreen() {
  const router = useRouter();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const steps = useMemo(buildGuide, []);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const last = index === steps.length - 1;

  useEffect(() => {
    if (!playing || last) return;
    const timer = setTimeout(() => setIndex((i) => Math.min(i + 1, steps.length - 1)), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, last, index, steps.length]);

  const step = steps[index];
  const g = step.state;
  const marks = markedSquares(g);
  const check = inCheck(g.pos) ? findKing(g.pos.b, g.pos.turn) : -1;
  const boardSize = Math.min(width, 560) - 16;
  const go = (to: number) => {
    setPlaying(false);
    setIndex(Math.max(0, Math.min(steps.length - 1, to)));
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingBottom: insets.bottom + space.inset, paddingTop: space.stack }]}
      style={{ backgroundColor: c.background }}
    >
      <View className="px-margin" style={{ gap: 4, minHeight: 148 }}>
        <View className="flex-row items-center justify-between">
          <Text className="text-[13px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
            Passo {index + 1} di {steps.length}
          </Text>
          <HandCount count={g.hands[1].length} />
        </View>
        <Text accessibilityRole="header" style={{ fontFamily: SERIF, fontSize: 28, lineHeight: 34, color: c.foreground }}>
          {step.title}
        </Text>
        <Text accessibilityLiveRegion="polite" className="text-[15px] text-foreground" style={{ lineHeight: 21 }}>
          {step.text}
        </Text>
      </View>

      <View style={{ alignSelf: "center", marginTop: space.stack, borderRadius: 10, boxShadow: "0 6px 18px rgba(23, 20, 43, 0.22)" }}>
        <Board
          size={boardSize}
          board={g.pos.b}
          ids={g.ids}
          selected={step.selected}
          targets={step.targets}
          pickable={step.pickable}
          danger={step.danger}
          visible={step.visible}
          last={g.last}
          checkSq={check}
          frozenSq={marks.frozen}
          shieldSq={marks.shield}
        />
      </View>

      <View className="gap-item px-margin" style={{ marginTop: space.item }}>
        <PowerCards hand={g.hands[0]} active={step.card ?? null} readOnly />
        <View className="flex-row gap-stack">
          <Button variant="tinted" className="flex-1" disabled={index === 0} style={{ opacity: index === 0 ? 0.5 : 1 }} onPress={() => go(index - 1)}>
            Indietro
          </Button>
          <Button
            variant="tinted"
            className="flex-1"
            onPress={() => {
              if (last) go(0);
              else setPlaying((p) => !p);
            }}
          >
            {last ? "Da capo" : playing ? "Pausa" : "Riproduci"}
          </Button>
          <Button className="flex-1" onPress={last ? () => router.back() : () => go(index + 1)}>
            {last ? "Ho capito" : "Avanti"}
          </Button>
        </View>
      </View>
    </ScrollView>
  );
}
