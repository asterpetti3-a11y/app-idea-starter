import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Board } from "@/components/chess/Board";
import { Ending } from "@/components/chess/Ending";
import { EmptyState } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { Q, findKing, fromFen, inCheck, legalMoves } from "@/lib/chess/engine";
import {
  type GameState,
  applyMove,
  applyScambio,
  movesFor,
  saltoMoves,
  saltoPieces,
  scambioTargets,
  visibleSquares,
} from "@/lib/chess/game";
import { KIND_INFO, SERIF } from "@/lib/chess/look";
import { PUZZLES, isKeyMove, isMate, puzzleState, solutions } from "@/lib/chess/puzzles";
import { impact, success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { update, useSaved } from "@/lib/store";
import { space, useThemeColors } from "@/lib/theme";

export default function PuzzleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const puzzle = PUZZLES.find((p) => p.id === id);
  const router = useRouter();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const toast = useToast();
  const saved = useSaved();

  const start = useMemo(() => (puzzle ? puzzleState(puzzle.kind, fromFen(puzzle.fen)) : null), [puzzle]);
  const [state, setState] = useState<GameState | null>(start);
  /** The position to return to after a wrong try. */
  const [anchor, setAnchor] = useState<GameState | null>(start);
  const [movesLeft, setMovesLeft] = useState<1 | 2>(puzzle?.mateIn ?? 1);
  const [selected, setSelected] = useState(-1);
  const [hint, setHint] = useState<[number, number] | null>(null);
  const [clueShown, setClueShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [solved, setSolved] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  if (!puzzle || !start || !state || !anchor) {
    return <EmptyState title="Sfida non trovata" action={{ label: "Torna indietro", onPress: () => router.back() }} />;
  }

  const kind = puzzle.kind;
  const solver = start.pos.turn;
  const idle = !busy && !solved;
  const legal = idle ? movesFor(state) : [];
  const index = PUZZLES.indexOf(puzzle);
  const next = PUZZLES[index + 1];

  let targets: number[] = [];
  let pickable: number[] = [];
  if (idle && kind === "salto") {
    if (selected >= 0) targets = saltoMoves(state, selected).map((m) => m.to);
    else pickable = saltoPieces(state);
  } else if (idle && kind === "scambio") {
    pickable = selected >= 0 ? scambioTargets(state, selected) : scambioTargets(state);
  } else if (selected >= 0) {
    targets = legal.filter((m) => m.from === selected).map((m) => m.to);
  }

  const wrong = (shown: GameState, message: string) => {
    setState(shown);
    setBusy(true);
    toast.show({ message });
    timer.current = setTimeout(() => {
      setState(anchor);
      setBusy(false);
    }, 700);
  };

  const win = (after: GameState) => {
    setState(after);
    setSolved(true);
    success();
    if (!saved.solved.includes(puzzle.id)) update((s) => ({ solved: [...s.solved, puzzle.id] }));
  };

  const select = (sq: number, allowed: boolean) => {
    setHint(null);
    if (allowed && sq !== selected) {
      tick();
      setSelected(sq);
    } else setSelected(-1);
  };

  const onSquare = (sq: number) => {
    if (!idle) return;
    if (kind === "salto") {
      const leap = selected >= 0 ? saltoMoves(state, selected).find((m) => m.to === sq) : undefined;
      if (!leap) return select(sq, saltoPieces(state).includes(sq));
      setSelected(-1);
      impact();
      const after = applyMove(state, leap, "salto");
      if (after.result?.kind === "matto") win(after);
      else wrong(after, "Non è scacco matto. Riprova.");
      return;
    }
    if (kind === "scambio") {
      if (selected < 0 || !scambioTargets(state, selected).includes(sq)) return select(sq, scambioTargets(state).includes(sq));
      setSelected(-1);
      impact();
      const after = applyScambio(state, selected, sq);
      if (after.result?.kind === "matto") win(after);
      else wrong(after, "Non è scacco matto. Riprova.");
      return;
    }
    const moves = selected >= 0 ? legal.filter((m) => m.from === selected && m.to === sq) : [];
    if (!moves.length) {
      const p = state.pos.b[sq];
      return select(sq, !!p && p >> 3 === solver);
    }
    setSelected(-1);
    setHint(null);
    impact();
    // A promotion takes the piece that solves the puzzle, otherwise the queen.
    const works = (m: (typeof moves)[number]) =>
      movesLeft === 1 ? isMate(applyMove(state, m).pos) : isKeyMove(state.pos, m);
    const move = moves.find(works) ?? moves.find((m) => m.promo === Q) ?? moves[0];
    const after = applyMove(state, move);
    if (movesLeft === 1) {
      if (isMate(after.pos)) win(after);
      else wrong(after, "Non è scacco matto. Riprova.");
      return;
    }
    if (!isKeyMove(state.pos, move)) {
      wrong(after, "Così il re sfugge. Riprova.");
      return;
    }
    setState(after);
    setBusy(true);
    timer.current = setTimeout(() => {
      const reply = legalMoves(after.pos)[0];
      const replied = applyMove(after, reply);
      setState(replied);
      setAnchor(replied);
      setMovesLeft(1);
      setBusy(false);
      impact();
    }, 550);
  };

  const restart = () => {
    if (timer.current) clearTimeout(timer.current);
    setState(start);
    setAnchor(start);
    setMovesLeft(puzzle.mateIn);
    setSelected(-1);
    setHint(null);
    setClueShown(false);
    setBusy(false);
    setSolved(false);
  };

  // First the written clue, when the puzzle has one; then the piece to move.
  const showHint = () => {
    if (puzzle.clue && !clueShown) {
      setClueShown(true);
      return;
    }
    const s = solutions(kind, state.pos, movesLeft)[0];
    if (!s) return;
    const from = s.type === "scambio" ? s.a : s.move.from;
    setSelected(-1);
    setHint([from, from]);
  };

  const check = inCheck(state.pos) ? findKing(state.pos.b, state.pos.turn) : -1;
  const fog = kind === "nebbia" && !solved ? visibleSquares(state, solver) : null;
  const boardSize = Math.min(width, 560) - 16;
  const side = solver === 0 ? "Bianco" : "Nero";
  const goal = `Matto in ${puzzle.mateIn === 1 ? "una mossa" : "due mosse"}`;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingBottom: insets.bottom + space.inset, paddingTop: space.stack }]}
      style={{ backgroundColor: c.background }}
    >
      <Stack.Screen options={{ title: `Sfida ${puzzle.id}` }} />
      <View className="px-margin" style={{ gap: 4, marginBottom: space.item }}>
        <Text accessibilityRole="header" style={{ fontFamily: SERIF, fontSize: 28, lineHeight: 34, color: c.foreground }}>
          {puzzle.title || goal}
        </Text>
        {KIND_INFO[kind].goal ? <Text className="text-[15px] text-foreground">{KIND_INFO[kind].goal}</Text> : null}
        <Text accessibilityLiveRegion="polite" className="text-[15px] text-muted-foreground">
          {solved
            ? "Risolta."
            : puzzle.mateIn === 2 && movesLeft === 1
              ? `Bene. Ora il ${side} dà scacco matto.`
              : puzzle.title
                ? `${goal}. Muove il ${side}.`
                : `Muove il ${side}.`}
        </Text>
        {clueShown && puzzle.clue ? <Text className="text-[15px] text-primary">Indizio: {puzzle.clue}</Text> : null}
      </View>

      <View style={{ alignSelf: "center", borderRadius: 10, boxShadow: "0 6px 18px rgba(23, 20, 43, 0.22)" }}>
        <Board
          size={boardSize}
          board={state.pos.b}
          ids={state.ids}
          flipped={solver === 1}
          selected={selected}
          targets={targets}
          pickable={pickable}
          last={state.last}
          hint={hint}
          checkSq={check}
          visible={fog}
          onPress={onSquare}
        />
        {solved ? (
          <Ending
            title="Scacco matto"
            line={next ? "Sfida risolta." : "Hai risolto l'ultima sfida."}
            primary={
              next
                ? { label: "Prossima sfida", onPress: () => router.replace(`/puzzle/${next.id}`) }
                : { label: "Torna alle sfide", onPress: () => router.back() }
            }
            secondary={{ label: "Rigioca", onPress: restart }}
          />
        ) : null}
      </View>

      <View className="flex-row gap-item px-margin" style={{ marginTop: space.inset }}>
        <Button variant="tinted" className="flex-1" onPress={restart}>
          Ricomincia
        </Button>
        <Button
          variant="tinted"
          className="flex-1"
          disabled={!idle}
          style={{ opacity: idle ? 1 : 0.5 }}
          onPress={showHint}
        >
          Suggerimento
        </Button>
      </View>
    </ScrollView>
  );
}
