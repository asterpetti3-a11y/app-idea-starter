import { expect, test } from "bun:test";

import { B, K, fromFen, typeOf } from "./engine";
import {
  type GameState,
  applyGelo,
  applyMove,
  applyScambio,
  applyScudo,
  computerTurn,
  fromPosition,
  geloTargets,
  movesFor,
  newGame,
  saltoMoves,
  scambioTargets,
  scudoTargets,
  visibleSquares,
} from "./game";

const config = { variant: "classica", opponent: "amico", powers: true } as const;
const sq = (name: string) => (Number(name[1]) - 1) * 8 + (name.charCodeAt(0) - 97);
const play = (gs: GameState, from: string, to: string) => {
  const m = movesFor(gs).find((x) => x.from === sq(from) && x.to === sq(to));
  if (!m) throw new Error(`no move ${from}${to}`);
  return applyMove(gs, m);
};

test("each player starts with the four powers, and none when powers are off", () => {
  expect(newGame(config).hands).toEqual([
    ["gelo", "scudo", "salto", "scambio"],
    ["gelo", "scudo", "salto", "scambio"],
  ]);
  expect(newGame({ ...config, powers: false }).hands).toEqual([[], []]);
});

test("Gelo: the frozen piece cannot move on the opponent's next turn only, and the power is spent", () => {
  let gs = newGame(config);
  gs = applyGelo(gs, sq("g8"));
  expect(gs.hands[0]).not.toContain("gelo");
  expect(geloTargets(gs)).toEqual([]);
  expect(gs.pos.turn).toBe(0);
  gs = play(gs, "e2", "e4");
  expect(movesFor(gs).some((m) => m.from === sq("g8"))).toBe(false);
  gs = play(gs, "e7", "e5");
  gs = play(gs, "d2", "d3");
  expect(movesFor(gs).some((m) => m.from === sq("g8"))).toBe(true);
});

test("Gelo cannot target the king", () => {
  expect(geloTargets(newGame(config))).not.toContain(sq("e8"));
});

test("Scudo: the shielded piece cannot be captured on the opponent's next turn only", () => {
  let gs = newGame(config);
  gs = play(gs, "e2", "e4");
  gs = play(gs, "d7", "d5");
  gs = applyScudo(gs, sq("e4"));
  expect(gs.hands[0]).not.toContain("scudo");
  expect(scudoTargets(gs)).toEqual([]);
  gs = play(gs, "a2", "a3");
  expect(movesFor(gs).some((m) => m.to === sq("e4"))).toBe(false);
  gs = play(gs, "a7", "a6");
  gs = play(gs, "a3", "a4");
  expect(movesFor(gs).some((m) => m.from === sq("d5") && m.to === sq("e4"))).toBe(true);
});

test("Salto: a bishop, rook or queen may jump like a knight once; it uses the turn", () => {
  let gs = newGame(config);
  expect(saltoMoves(gs, sq("b1"))).toEqual([]);
  expect(saltoMoves(gs, sq("e2"))).toEqual([]);
  const leaps = saltoMoves(gs, sq("c1"));
  expect(leaps.map((m) => m.to).sort()).toEqual([sq("b3"), sq("d3")].sort());
  gs = applyMove(gs, leaps[0], "salto");
  expect(gs.pos.turn).toBe(1);
  expect(gs.hands[0]).not.toContain("salto");
  expect(typeOf(gs.pos.b[leaps[0].to])).toBe(B);
  gs = play(gs, "e7", "e5");
  expect(saltoMoves(gs, sq("a1"))).toEqual([]);
});

test("Scambio: two own pieces trade places, never the king or a pawn; it uses the turn", () => {
  let gs = newGame(config);
  const starts = scambioTargets(gs);
  expect(starts).not.toContain(sq("e1"));
  expect(starts).not.toContain(sq("e2"));
  expect(scambioTargets(gs, sq("b1"))).not.toContain(sq("g1"));
  gs = applyScambio(gs, sq("a1"), sq("b1"));
  expect(typeOf(gs.pos.b[sq("a1")])).toBe(2);
  expect(gs.pos.turn).toBe(1);
  expect(gs.hands[0]).not.toContain("scambio");
  // The rook left its corner, so long castling is gone.
  expect(gs.pos.castle & 2).toBe(0);
  gs = play(gs, "e7", "e5");
  expect(scambioTargets(gs)).toEqual([]);
});

test("a power alone never ends the game: effects lapse when they would leave no move", () => {
  // Black's only way out of check is to take the checking queen; shielding it must not be mate.
  const gs0 = fromPosition(fromFen("k7/1Q6/8/8/8/8/8/K7 w - - 0 1"), config);
  const gs = { ...gs0, hands: [["scudo"], []] as GameState["hands"] };
  const shielded = applyScudo(gs, sq("b7"));
  const after = play(shielded, "a1", "a2");
  expect(after.result).toBeNull();
  expect(movesFor(after).some((m) => m.to === sq("b7"))).toBe(true);
});

test("Casuale: back ranks mirror each other, bishops on opposite colours, no castling", () => {
  for (let i = 0; i < 20; i++) {
    const gs = newGame({ ...config, variant: "casuale" });
    const row = gs.pos.b.slice(0, 8).map(typeOf);
    expect(gs.pos.b.slice(56, 64).map(typeOf)).toEqual(row);
    const bishops = row.map((t, f) => (t === B ? f : -1)).filter((f) => f >= 0);
    expect((bishops[0] + bishops[1]) % 2).toBe(1);
    expect(row.filter((t) => t === K).length).toBe(1);
    expect(gs.pos.castle).toBe(0);
  }
});

test("Nebbia: at the start White sees its own half and nothing of Black's pieces", () => {
  const seen = visibleSquares(newGame({ ...config, variant: "nebbia" }), 0);
  expect(seen[sq("e2")]).toBe(true);
  expect(seen[sq("e4")]).toBe(true);
  expect(seen[sq("e5")]).toBe(false);
  expect(seen[sq("e8")]).toBe(false);
});

test("checkmate and stalemate end the game", () => {
  let gs = newGame({ ...config, powers: false });
  gs = play(gs, "f2", "f3");
  gs = play(gs, "e7", "e5");
  gs = play(gs, "g2", "g4");
  gs = play(gs, "d8", "h4");
  expect(gs.result).toEqual({ kind: "matto", winner: 1 });
  const stale = fromPosition(fromFen("7k/5Q2/8/8/8/8/8/K7 w - - 0 1"), config);
  expect(play(stale, "f7", "g6").result).toEqual({ kind: "stallo", winner: -1 });
});

test("the computer takes a mate in one", () => {
  const gs = fromPosition(fromFen("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1"), { ...config, opponent: "medio" });
  expect(computerTurn(gs).state.result).toEqual({ kind: "matto", winner: 0 });
});
