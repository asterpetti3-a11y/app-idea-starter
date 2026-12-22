import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

import { useBoardLook } from "@/lib/chess/look";
import { useReduceMotion } from "@/lib/motion";
import { symbolProps } from "@/lib/symbols";

const PIECE_SRC: Record<number, number> = {
  1: require("../../assets/pieces/wp.png"),
  2: require("../../assets/pieces/wn.png"),
  3: require("../../assets/pieces/wb.png"),
  4: require("../../assets/pieces/wr.png"),
  5: require("../../assets/pieces/wq.png"),
  6: require("../../assets/pieces/wk.png"),
  9: require("../../assets/pieces/bp.png"),
  10: require("../../assets/pieces/bn.png"),
  11: require("../../assets/pieces/bb.png"),
  12: require("../../assets/pieces/br.png"),
  13: require("../../assets/pieces/bq.png"),
  14: require("../../assets/pieces/bk.png"),
};

const PIECE_NAME = ["", "pedone", "cavallo", "alfiere", "torre", "donna", "re"];

export function pieceSource(piece: number): number {
  return PIECE_SRC[piece];
}

export function pieceLabel(piece: number): string {
  const feminine = (piece & 7) === 4 || (piece & 7) === 5;
  return `${PIECE_NAME[piece & 7]} ${piece >> 3 ? (feminine ? "nera" : "nero") : feminine ? "bianca" : "bianco"}`;
}

const squareName = (sq: number) => String.fromCharCode(97 + (sq & 7)) + ((sq >> 3) + 1);

export interface BoardProps {
  size: number;
  board: number[];
  ids: number[];
  /** Black at the bottom. */
  flipped?: boolean;
  selected?: number;
  /** Squares the selected piece can go to. */
  targets?: number[];
  /** Squares a power can be played on. */
  pickable?: number[];
  last?: [number, number] | null;
  hint?: [number, number] | null;
  /** Square of a king in check. */
  checkSq?: number;
  danger?: number[];
  /** Per square, whether the viewer sees it; omit for a fully visible board. */
  visible?: boolean[] | null;
  frozenSq?: number;
  shieldSq?: number;
  onPress?: (sq: number) => void;
}

function Piece({ x, y, cell, piece }: { x: number; y: number; cell: number; piece: number }) {
  const reduce = useReduceMotion();
  const tx = useSharedValue(x);
  const ty = useSharedValue(y);
  useEffect(() => {
    if (reduce) {
      tx.value = x;
      ty.value = y;
      return;
    }
    tx.value = withSpring(x, { dampingRatio: 1, duration: 300 });
    ty.value = withSpring(y, { dampingRatio: 1, duration: 300 });
  }, [x, y, reduce, tx, ty]);
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }] }));
  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: cell, height: cell }, moving]}>
      <Image source={PIECE_SRC[piece]} style={{ width: cell, height: cell }} contentFit="contain" />
    </Animated.View>
  );
}

function Badge({ x, y, cell, kind }: { x: number; y: number; cell: number; kind: "gelo" | "scudo" }) {
  const look = useBoardLook();
  const d = Math.max(14, cell * 0.38);
  return (
    <View
      style={{
        position: "absolute",
        left: x + cell - d,
        top: y,
        width: d,
        height: d,
        borderRadius: d / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: kind === "gelo" ? look.ice : look.pick,
      }}
    >
      <SymbolView
        {...(kind === "gelo"
          ? symbolProps("snowflake", { android: "ac_unit" })
          : symbolProps("shield.fill", { android: "shield" }))}
        size={d * 0.68}
        tintColor={kind === "gelo" ? look.iceInk : "#3a2c05"}
      />
    </View>
  );
}

export function Board({
  size,
  board,
  ids,
  flipped = false,
  selected = -1,
  targets,
  pickable,
  last,
  hint,
  checkSq = -1,
  danger,
  visible,
  frozenSq = -1,
  shieldSq = -1,
  onPress,
}: BoardProps) {
  const look = useBoardLook();
  const cell = size / 8;
  const at = (sq: number) => ({
    x: (flipped ? 7 - (sq & 7) : sq & 7) * cell,
    y: (flipped ? sq >> 3 : 7 - (sq >> 3)) * cell,
  });
  const sees = (sq: number) => !visible || visible[sq];
  const ring = Math.max(2, cell * 0.07);

  const squares = [];
  for (let sq = 0; sq < 64; sq++) {
    const { x, y } = at(sq);
    const dark = ((sq & 7) + (sq >> 3)) % 2 === 0;
    const shown = sees(sq);
    const tint =
      sq === checkSq && shown
        ? look.check
        : sq === selected
          ? look.selected
          : last && (last[0] === sq || last[1] === sq) && shown
            ? look.move
            : null;
    const isTarget = targets?.includes(sq);
    const outlined = pickable?.includes(sq) || (hint && (hint[0] === sq || hint[1] === sq));
    const endangered = danger?.includes(sq);
    const edgeFile = cell >= 30 && (flipped ? sq >> 3 === 7 : sq >> 3 === 0);
    const edgeRank = cell >= 30 && (flipped ? (sq & 7) === 7 : (sq & 7) === 0);
    const content = (
      <>
        {tint ? <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: tint }} /> : null}
        {edgeRank ? (
          <Text style={{ position: "absolute", left: 3, top: 1, fontSize: 9, fontWeight: "700", color: dark ? look.lightSq : look.darkSq }}>
            {(sq >> 3) + 1}
          </Text>
        ) : null}
        {edgeFile ? (
          <Text style={{ position: "absolute", right: 3, bottom: 0, fontSize: 9, fontWeight: "700", color: dark ? look.lightSq : look.darkSq }}>
            {String.fromCharCode(97 + (sq & 7))}
          </Text>
        ) : null}
        {!shown ? (
          <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: look.fog, opacity: dark ? 0.9 : 0.82 }} />
        ) : null}
        {endangered ? (
          <View
            style={{ position: "absolute", left: 2, top: 2, right: 2, bottom: 2, borderRadius: cell / 2, borderWidth: ring, borderColor: look.danger }}
          />
        ) : null}
        {outlined ? (
          <View
            style={{ position: "absolute", left: 1, top: 1, right: 1, bottom: 1, borderRadius: 8, borderWidth: ring + 1, borderColor: look.pick }}
          />
        ) : null}
        {isTarget ? (
          board[sq] && shown ? (
            <View
              style={{ position: "absolute", left: 2, top: 2, right: 2, bottom: 2, borderRadius: cell / 2, borderWidth: ring + 1, borderColor: look.dot }}
            />
          ) : (
            <View
              style={{
                position: "absolute",
                left: cell * 0.35,
                top: cell * 0.35,
                width: cell * 0.3,
                height: cell * 0.3,
                borderRadius: cell * 0.15,
                backgroundColor: look.dot,
              }}
            />
          )
        ) : null}
      </>
    );
    const frame = {
      position: "absolute" as const,
      left: x,
      top: y,
      width: cell,
      height: cell,
      backgroundColor: dark ? look.darkSq : look.lightSq,
    };
    squares.push(
      onPress ? (
        <Pressable
          key={sq}
          accessibilityRole="button"
          accessibilityLabel={`${squareName(sq)}${board[sq] && shown ? `, ${pieceLabel(board[sq])}` : ""}`}
          accessibilityState={{ selected: sq === selected }}
          onPress={() => onPress(sq)}
          style={frame}
        >
          {content}
        </Pressable>
      ) : (
        <View key={sq} style={frame}>
          {content}
        </View>
      ),
    );
  }

  const pieces = [];
  for (let sq = 0; sq < 64; sq++) {
    if (!board[sq] || !sees(sq)) continue;
    const { x, y } = at(sq);
    pieces.push(<Piece key={ids[sq] || `s${sq}`} x={x} y={y} cell={cell} piece={board[sq]} />);
  }

  return (
    <View
      accessibilityLabel={onPress ? undefined : "Scacchiera"}
      style={{ width: size, height: size, borderRadius: size > 200 ? 10 : 6, overflow: "hidden", backgroundColor: look.darkSq }}
    >
      {squares}
      <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: size, height: size }}>
        {pieces}
        {frozenSq >= 0 && sees(frozenSq) ? <Badge {...at(frozenSq)} cell={cell} kind="gelo" /> : null}
        {shieldSq >= 0 && sees(shieldSq) ? <Badge {...at(shieldSq)} cell={cell} kind="scudo" /> : null}
      </View>
    </View>
  );
}
