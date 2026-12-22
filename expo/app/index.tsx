import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo } from "react";
import { FlatList, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Board } from "@/components/chess/Board";
import { SegmentedControl, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { DisplayText } from "@/components/ui/DisplayText";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { fromFen } from "@/lib/chess/engine";
import { type Opponent, type Variant, newGame, visibleSquares } from "@/lib/chess/game";
import { KIND_INFO, OPPONENT_NAME, SERIF, VARIANT_INFO, useBoardLook } from "@/lib/chess/look";
import { PUZZLES, type Puzzle, puzzleState } from "@/lib/chess/puzzles";
import { readable } from "@/lib/layout";
import { update, useSaved } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { radius, space, useThemeColors } from "@/lib/theme";

const VARIANTS: Variant[] = ["classica", "casuale", "nebbia"];
const OPPONENTS: { label: string; value: Opponent }[] = [
  { label: "Facile", value: "facile" },
  { label: "Medio", value: "medio" },
  { label: "Difficile", value: "difficile" },
  { label: "Amico", value: "amico" },
];
const BAR = 52;
const variantPuzzles = PUZZLES.filter((p) => p.kind !== "classica");
const classicPuzzles = PUZZLES.filter((p) => p.kind === "classica");

function PuzzleShelf({ title, puzzles, solved }: { title: string; puzzles: Puzzle[]; solved: string[] }) {
  const router = useRouter();
  const c = useThemeColors();
  const look = useBoardLook();
  return (
    <View style={{ marginTop: space.inset, gap: space.stack }}>
      <Text className="text-[15px] font-semibold text-foreground">{title}</Text>
      <FlatList
        horizontal
        data={puzzles}
        keyExtractor={(p) => p.id}
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -space.margin }}
        contentContainerStyle={{ paddingHorizontal: space.margin, gap: space.stack }}
        renderItem={({ item }) => {
          const done = solved.includes(item.id);
          const label = item.kind === "classica" ? `in ${item.mateIn}` : KIND_INFO[item.kind].name;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Sfida ${item.id}, ${item.kind === "classica" ? `matto in ${item.mateIn}` : label}${done ? ", risolta" : ""}`}
              onPress={() => router.push(`/puzzle/${item.id}`)}
              className="items-center justify-center active:opacity-70"
              style={{
                width: 76,
                height: 76,
                borderRadius: radius.control,
                borderWidth: 1,
                borderColor: done ? look.gold : c.border,
                backgroundColor: done ? look.goldFill : c.card,
                gap: 2,
              }}
            >
              <Text style={{ fontFamily: SERIF, fontSize: 22, color: c.foreground }}>{item.id}</Text>
              <View className="flex-row items-center" style={{ gap: 2 }}>
                {done ? <SymbolView {...symbolProps("checkmark")} size={13} tintColor={look.gold} /> : null}
                <Text className="text-[13px] text-muted-foreground">{label}</Text>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

export default function PlayScreen() {
  const saved = useSaved();
  const router = useRouter();
  const c = useThemeColors();
  const look = useBoardLook();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const toast = useToast();
  const { setup, game, record } = saved;
  const playing = !!game && !game.result;
  useToastClearance(BAR + space.item);

  // What the chosen variant looks like before the first move.
  const preview = useMemo(() => newGame(setup), [setup]);
  const shown = playing ? game : preview;
  const fog = shown.config.variant === "nebbia" ? visibleSquares(shown, 0) : null;

  // The variant and card puzzles come first: they are what only this game has.
  const nextPuzzle =
    variantPuzzles.find((p) => !saved.solved.includes(p.id)) ?? PUZZLES.find((p) => !saved.solved.includes(p.id)) ?? PUZZLES[0];
  const nextPos = useMemo(() => fromFen(nextPuzzle.fen), [nextPuzzle]);
  const nextFog = useMemo(
    () => (nextPuzzle.kind === "nebbia" ? visibleSquares(puzzleState("nebbia", nextPos), nextPos.turn) : null),
    [nextPuzzle, nextPos],
  );
  const nextTitle = nextPuzzle.title || `Matto in ${nextPuzzle.mateIn === 1 ? "una mossa" : "due mosse"}`;
  const column = Math.min(width, 640);
  const boardSize = Math.min(column - space.margin * 2, 340);
  const played = record.won + record.lost + record.drawn;

  const start = () => {
    update({ game: { ...preview }, history: [], counted: false });
    router.push("/game");
  };

  const setVariant = (variant: Variant) => {
    const opponent = variant === "nebbia" && setup.opponent === "amico" ? "medio" : setup.opponent;
    update({ setup: { ...setup, variant, opponent } });
  };

  const setOpponent = (opponent: Opponent) => {
    if (opponent === "amico" && setup.variant === "nebbia") {
      toast.show({ message: "La Nebbia si gioca solo contro il computer" });
      return;
    }
    update({ setup: { ...setup, opponent } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={[
          readable,
          { paddingTop: insets.top, paddingBottom: insets.bottom + BAR + space.pause, paddingHorizontal: space.margin },
        ]}
      >
        <View className="flex-row items-center justify-between" style={{ minHeight: 44 }}>
          <Text style={{ fontFamily: SERIF, fontSize: 13, letterSpacing: 3, color: c.primary }}>MASTER OF SCACCHI</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/guide")}
            className="justify-center active:opacity-60"
            style={{ minHeight: 44 }}
          >
            <Text className="text-[15px] font-semibold text-primary">Come si gioca</Text>
          </Pressable>
        </View>

        <View>
          <DisplayText size={34} weight="400" family={SERIF} fit style={{ color: c.foreground, lineHeight: 42 }}>
            {playing ? "Partita in corso" : "Nuova partita"}
          </DisplayText>
          <Text className="text-[15px] text-muted-foreground">
            {VARIANT_INFO[shown.config.variant].name} contro {OPPONENT_NAME[shown.config.opponent].toLowerCase()}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={playing ? "Riprendi la partita" : "Inizia la partita"}
          onPress={playing ? () => router.push("/game") : start}
          className="active:opacity-90"
          style={{ alignSelf: "center", marginTop: space.inset, borderRadius: 10, boxShadow: "0 8px 22px rgba(23, 20, 43, 0.24)" }}
        >
          <Board size={boardSize} board={shown.pos.b} ids={shown.ids} last={playing ? shown.last : null} visible={fog} />
        </Pressable>

        <View style={{ marginTop: space.group, gap: space.item }}>
          <Text accessibilityRole="header" className="text-[22px] font-bold text-foreground">
            {playing ? "Oppure una nuova partita" : "Come vuoi giocare"}
          </Text>
          <View className="flex-row gap-stack">
            {VARIANTS.map((v) => {
              const on = setup.variant === v;
              return (
                <Pressable
                  key={v}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${VARIANT_INFO[v].name}: ${VARIANT_INFO[v].line}`}
                  onPress={() => setVariant(v)}
                  className="flex-1 active:opacity-80"
                  style={{
                    minHeight: 88,
                    borderRadius: radius.control,
                    padding: 12,
                    gap: 4,
                    borderWidth: 2,
                    borderColor: on ? c.primary : "transparent",
                    backgroundColor: on ? c.card : c.secondary,
                  }}
                >
                  <Text style={{ fontFamily: SERIF, fontSize: 17, color: c.foreground }}>{VARIANT_INFO[v].name}</Text>
                  <Text className="text-[13px] text-muted-foreground">{VARIANT_INFO[v].line}</Text>
                </Pressable>
              );
            })}
          </View>
          <SegmentedControl options={OPPONENTS} value={setup.opponent} onChange={setOpponent} />
          <Toggle
            label="Carte dei poteri"
            detail="Gelo, Scudo, Salto e Scambio, una volta a partita"
            value={setup.powers}
            onChange={(powers) => update({ setup: { ...setup, powers } })}
          />
          {playing ? (
            <Button variant="tinted" className="min-h-[52px]" onPress={start}>
              Inizia una nuova partita
            </Button>
          ) : null}
        </View>

        <View style={{ marginTop: space.group, gap: space.item }}>
          <View className="flex-row items-baseline justify-between">
            <Text accessibilityRole="header" className="text-[22px] font-bold text-foreground">
              Sfide
            </Text>
            <Text className="text-[15px] text-muted-foreground">
              {saved.solved.length} di {PUZZLES.length} risolte
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Sfida ${nextPuzzle.id}, ${nextTitle}`}
            onPress={() => router.push(`/puzzle/${nextPuzzle.id}`)}
            className="flex-row items-center gap-inset rounded-card bg-card active:opacity-80"
            style={{ padding: 12, boxShadow: "0 2px 10px rgba(23, 20, 43, 0.08)" }}
          >
            <Board size={120} board={nextPos.b} ids={[]} flipped={nextPos.turn === 1} visible={nextFog} />
            <View className="flex-1" style={{ gap: 4 }}>
              <Text className="text-[13px] text-muted-foreground">
                Sfida {nextPuzzle.id}
                {nextPuzzle.kind === "classica" ? "" : `, ${KIND_INFO[nextPuzzle.kind].name}`}
              </Text>
              <Text style={{ fontFamily: SERIF, fontSize: 22, lineHeight: 28, color: c.foreground }}>{nextTitle}</Text>
              <Text className="text-[15px] text-muted-foreground">Muove il {nextPos.turn === 0 ? "Bianco" : "Nero"}</Text>
            </View>
          </Pressable>
        </View>
        {variantPuzzles.length ? <PuzzleShelf title="Varianti e carte" puzzles={variantPuzzles} solved={saved.solved} /> : null}
        <PuzzleShelf title="Classiche" puzzles={classicPuzzles} solved={saved.solved} />

        {played > 0 ? (
          <View style={{ marginTop: space.group, gap: space.item }}>
            <Text accessibilityRole="header" className="text-[22px] font-bold text-foreground">
              Contro il computer
            </Text>
            <View className="flex-row">
              {(
                [
                  ["Vinte", record.won],
                  ["Patte", record.drawn],
                  ["Perse", record.lost],
                ] as const
              ).map(([label, value]) => (
                <View key={label} className="flex-1">
                  <Text style={{ fontFamily: SERIF, fontSize: 28, lineHeight: 34, color: c.foreground, fontVariant: ["tabular-nums"] }}>
                    {value}
                  </Text>
                  <Text className="text-[13px] text-muted-foreground">{label}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
        <LinearGradient
          pointerEvents="none"
          colors={[`${c.background}00`, c.background]}
          style={{ height: space.group }}
        />
        <View style={{ backgroundColor: c.background, paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.item }}>
          <View style={readable}>
            <Button
              className="rounded-full"
              style={{ minHeight: BAR, boxShadow: "0 6px 16px rgba(63, 47, 168, 0.3)" }}
              onPress={playing ? () => router.push("/game") : start}
            >
              {playing ? "Riprendi la partita" : "Gioca"}
            </Button>
          </View>
        </View>
      </View>
    </View>
  );
}
