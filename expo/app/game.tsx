import { Image } from "expo-image";
import { Stack, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Board, pieceLabel, pieceSource } from "@/components/chess/Board";
import { Ending } from "@/components/chess/Ending";
import { HandCount, PowerCards } from "@/components/chess/PowerCards";
import { EmptyState, HeaderActions } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { type Color, type Move, findKing, inCheck } from "@/lib/chess/engine";
import {
  type GameState,
  type PowerId,
  applyGelo,
  applyMove,
  applyScambio,
  applyScudo,
  bestMove,
  computerTurn,
  dangerSquares,
  geloTargets,
  markedSquares,
  movesFor,
  newGame,
  resign,
  saltoMoves,
  saltoPieces,
  scambioTargets,
  scudoTargets,
  visibleSquares,
} from "@/lib/chess/game";
import { OPPONENT_NAME, POWER_INFO, VARIANT_INFO } from "@/lib/chess/look";
import { impact, success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { update, useSaved } from "@/lib/store";
import { space, useThemeColors } from "@/lib/theme";

const SIDE = ["Bianco", "Nero"] as const;

function endingText(game: GameState, vsFriend: boolean): { title: string; line: string } {
  const r = game.result;
  if (!r) return { title: "", line: "" };
  if (r.winner === -1) {
    return {
      title: r.kind === "stallo" ? "Stallo" : "Patta",
      line: r.kind === "stallo" ? "Nessuna mossa possibile: è pari." : "Nessuno può più dare matto: è pari.",
    };
  }
  const title = r.kind === "resa" ? "Partita finita" : "Scacco matto";
  if (vsFriend) return { title, line: `Vince il ${SIDE[r.winner]}.` };
  return { title, line: r.winner === 0 ? "Hai vinto tu." : "Ha vinto il computer." };
}

export default function GameScreen() {
  const saved = useSaved();
  const game = saved.game;
  const router = useRouter();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const toast = useToast();
  const showToast = useRef(toast.show);
  showToast.current = toast.show;

  const [selected, setSelected] = useState(-1);
  const [mode, setMode] = useState<{ power: PowerId; first: number } | null>(null);
  const [promo, setPromo] = useState<Move[] | null>(null);
  const [hint, setHint] = useState<[number, number] | null>(null);
  const [thinking, setThinking] = useState(false);

  const vsFriend = game?.config.opponent === "amico";
  const turn: Color = game?.pos.turn ?? 0;
  const myTurn = !!game && !game.result && (vsFriend || turn === 0);
  /** The colour whose hand and warnings are on screen. */
  const viewer: Color = vsFriend ? turn : 0;

  const legal = useMemo(() => (game && !game.result ? movesFor(game) : []), [game]);
  const visible = useMemo(
    () => (game && game.config.variant === "nebbia" && !game.result ? visibleSquares(game, 0) : null),
    [game],
  );
  const danger = useMemo(
    () => (game && myTurn && saved.danger && game.config.variant !== "nebbia" ? dangerSquares(game, viewer) : []),
    [game, myTurn, saved.danger, viewer],
  );

  // The computer answers after a short beat, so its move is seen as a move.
  useEffect(() => {
    if (!game || game.result || game.config.opponent === "amico" || game.pos.turn !== 1) return;
    setThinking(true);
    const timer = setTimeout(() => {
      const { state, used } = computerTurn(game);
      update({ game: state });
      setThinking(false);
      impact();
      if (used.length) {
        showToast.current({ message: `Il computer gioca ${used.map((p) => POWER_INFO[p].name).join(" e ")}` });
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [game]);

  // A finished game against the computer goes into the record once.
  useEffect(() => {
    if (!game?.result || saved.counted) return;
    success();
    if (game.config.opponent === "amico") {
      update({ counted: true });
      return;
    }
    const w = game.result.winner;
    update((s) => ({
      counted: true,
      record: {
        won: s.record.won + (w === 0 ? 1 : 0),
        lost: s.record.lost + (w === 1 ? 1 : 0),
        drawn: s.record.drawn + (w === -1 ? 1 : 0),
      },
    }));
  }, [game, saved.counted]);

  if (!game) {
    return <EmptyState title="Nessuna partita in corso" action={{ label: "Nuova partita", onPress: () => router.back() }} />;
  }

  const clear = () => {
    setSelected(-1);
    setMode(null);
    setPromo(null);
    setHint(null);
  };

  const commit = (next: GameState) => {
    if (next === game) return;
    update((s) => ({ game: next, history: [...s.history, game] }));
    clear();
    impact();
  };

  const startNew = () => {
    update({ game: newGame(game.config), history: [], counted: false });
    clear();
  };

  const pickPower = (power: PowerId) => {
    if (mode?.power === power) {
      setMode(null);
      setSelected(-1);
      return;
    }
    const any =
      power === "gelo"
        ? geloTargets(game).some((s) => !visible || visible[s])
        : power === "scudo"
          ? scudoTargets(game).length > 0
          : power === "salto"
            ? saltoPieces(game).length > 0
            : scambioTargets(game).length > 0;
    if (!any) {
      toast.show({ message: `Nessun pezzo può usare ${POWER_INFO[power].name} adesso` });
      return;
    }
    tick();
    setSelected(-1);
    setPromo(null);
    setHint(null);
    setMode({ power, first: -1 });
  };

  let targets: number[] = [];
  let pickable: number[] = [];
  let boardSelected = selected;
  if (mode) {
    if (mode.power === "gelo") pickable = geloTargets(game).filter((s) => !visible || visible[s]);
    else if (mode.power === "scudo") pickable = scudoTargets(game);
    else if (mode.power === "salto") {
      if (mode.first < 0) pickable = saltoPieces(game);
      else {
        boardSelected = mode.first;
        targets = saltoMoves(game, mode.first).map((m) => m.to);
      }
    } else if (mode.first < 0) pickable = scambioTargets(game);
    else {
      boardSelected = mode.first;
      pickable = scambioTargets(game, mode.first);
    }
  } else if (selected >= 0) {
    targets = legal.filter((m) => m.from === selected).map((m) => m.to);
  }

  const onSquare = (sq: number) => {
    if (!myTurn || thinking) return;
    if (mode) {
      if (mode.power === "gelo") {
        if (pickable.includes(sq)) commit(applyGelo(game, sq));
      } else if (mode.power === "scudo") {
        if (pickable.includes(sq)) commit(applyScudo(game, sq));
      } else if (mode.power === "salto") {
        const leap = mode.first >= 0 ? saltoMoves(game, mode.first).find((m) => m.to === sq) : undefined;
        if (leap) commit(applyMove(game, leap, "salto"));
        else if (saltoPieces(game).includes(sq)) {
          tick();
          setMode({ power: "salto", first: sq });
        }
      } else if (mode.first >= 0 && pickable.includes(sq)) commit(applyScambio(game, mode.first, sq));
      else if (scambioTargets(game).includes(sq)) {
        tick();
        setMode({ power: "scambio", first: sq });
      }
      return;
    }
    const moves = selected >= 0 ? legal.filter((m) => m.from === selected && m.to === sq) : [];
    if (moves.length > 1) {
      setPromo(moves);
      return;
    }
    if (moves.length === 1) {
      commit(applyMove(game, moves[0]));
      return;
    }
    const p = game.pos.b[sq];
    setPromo(null);
    setHint(null);
    if (p && p >> 3 === turn && sq !== selected) {
      tick();
      setSelected(sq);
    } else setSelected(-1);
  };

  const undo = () => {
    const prev = saved.history[saved.history.length - 1];
    if (!prev) return;
    update((s) => ({ game: prev, history: s.history.slice(0, -1) }));
    clear();
  };

  const showHint = () => {
    const m = bestMove(game, 3, 600);
    if (!m) return;
    clear();
    setHint([m.from, m.to]);
  };

  const marks = markedSquares(game);
  const check = !game.result || game.result.kind === "matto" ? (inCheck(game.pos) ? findKing(game.pos.b, turn) : -1) : -1;
  const boardSize = Math.min(width, 560) - 16;
  const ending = endingText(game, vsFriend);

  const status = thinking
    ? "Il computer sta pensando…"
    : mode
      ? POWER_INFO[mode.power].how
      : `${check >= 0 ? "Scacco. " : ""}${vsFriend ? `Tocca al ${SIDE[turn]}` : "Tocca a te"}`;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingBottom: insets.bottom + space.inset, paddingTop: space.stack }]}
      style={{ backgroundColor: c.background }}
    >
      <Stack.Screen options={{ title: VARIANT_INFO[game.config.variant].name }} />
      <HeaderActions
        actions={[
          {
            icon: "ellipsis.circle",
            label: "Altro",
            menu: [
              { label: "Nuova partita", icon: "plus", onPress: startNew },
              { label: "Come si gioca", icon: "questionmark.circle", onPress: () => router.push("/guide") },
              {
                label: saved.danger ? "Nascondi i pezzi in pericolo" : "Segnala i pezzi in pericolo",
                icon: "exclamationmark.triangle",
                onPress: () => update({ danger: !saved.danger }),
              },
              ...(game.result
                ? []
                : [
                    {
                      label: "Abbandona",
                      icon: "flag" as const,
                      destructive: true,
                      onPress: () => {
                        update((s) => ({ game: resign(game, viewer), history: [...s.history, game] }));
                        clear();
                      },
                    },
                  ]),
            ],
          },
        ]}
      />

      <View className="flex-row items-center justify-between px-margin" style={{ minHeight: 36 }}>
        <Text className="text-[15px] text-muted-foreground">
          {vsFriend ? "Due giocatori, un telefono" : OPPONENT_NAME[game.config.opponent]}
        </Text>
        {game.config.powers ? <HandCount count={game.hands[vsFriend ? ((1 - turn) as Color) : 1].length} /> : null}
      </View>

      <View style={{ alignSelf: "center", marginTop: space.inline, borderRadius: 10, boxShadow: "0 6px 18px rgba(23, 20, 43, 0.22)" }}>
        <Board
          size={boardSize}
          board={game.pos.b}
          ids={game.ids}
          selected={boardSelected}
          targets={targets}
          pickable={pickable}
          last={game.last}
          hint={hint}
          checkSq={check}
          danger={danger}
          visible={visible}
          frozenSq={marks.frozen}
          shieldSq={marks.shield}
          onPress={onSquare}
        />
        {game.result ? (
          <Ending
            title={ending.title}
            line={ending.line}
            primary={{ label: "Rivincita", onPress: startNew }}
            secondary={{ label: "Cambia partita", onPress: () => router.back() }}
          />
        ) : null}
      </View>

      <View className="gap-item px-margin" style={{ marginTop: space.item }}>
        {promo ? (
          <View className="flex-row items-center gap-stack" style={{ minHeight: 52 }}>
            <Text className="flex-1 text-[17px] font-semibold text-foreground">Promuovi a</Text>
            {promo.map((m) => {
              const piece = m.promo | (turn << 3);
              return (
                <Pressable
                  key={m.promo}
                  accessibilityRole="button"
                  accessibilityLabel={pieceLabel(piece)}
                  onPress={() => commit(applyMove(game, m))}
                  className="items-center justify-center rounded-control bg-secondary active:opacity-70"
                  style={{ width: 52, height: 52 }}
                >
                  <Image source={pieceSource(piece)} style={{ width: 44, height: 44 }} contentFit="contain" />
                </Pressable>
              );
            })}
          </View>
        ) : game.result ? null : (
          <View className="flex-row items-center gap-item" style={{ minHeight: 52 }}>
            <Text accessibilityLiveRegion="polite" className="flex-1 text-[17px] font-semibold text-foreground">
              {status}
            </Text>
            {mode ? (
              <Button variant="ghost" onPress={() => setMode(null)}>
                Annulla
              </Button>
            ) : null}
          </View>
        )}

        {game.config.powers && !game.result ? (
          <PowerCards hand={game.hands[viewer]} active={mode?.power ?? null} disabled={!myTurn || thinking} onPick={pickPower} />
        ) : null}

        <View className="flex-row gap-item">
          <Button
            variant="tinted"
            className="flex-1"
            disabled={!saved.history.length || thinking}
            style={{ opacity: !saved.history.length || thinking ? 0.5 : 1 }}
            onPress={undo}
          >
            Annulla mossa
          </Button>
          <Button
            variant="tinted"
            className="flex-1"
            disabled={!myTurn || thinking}
            style={{ opacity: !myTurn || thinking ? 0.5 : 1 }}
            onPress={showHint}
          >
            Suggerimento
          </Button>
        </View>
      </View>
    </ScrollView>
  );
}
