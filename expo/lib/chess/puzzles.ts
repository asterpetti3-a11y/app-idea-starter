// Puzzles: classic mates in one and two, and puzzles built on the variants and the power cards.
// The positions are data; every check is done by the rules engine.
import { type Color, type Move, type Position, K, P, findKing, fromFen, inCheck, kingAttacked, legalMoves, makeMove } from "./engine";
import {
  type GameState,
  applyMove,
  applyScambio,
  fromPosition,
  saltoMoves,
  saltoPieces,
  scambioTargets,
  visibleSquares,
} from "./game";
import { PUZZLE_DATA } from "./puzzleData";
import { VARIANT_PUZZLE_DATA } from "./variantPuzzleData";

/** classica and casuale: ordinary moves. nebbia: the board is fogged. salto and scambio: the mate needs that card. */
export type PuzzleKind = "classica" | "casuale" | "nebbia" | "salto" | "scambio";

export interface Puzzle {
  id: string;
  fen: string;
  kind: PuzzleKind;
  mateIn: 1 | 2;
  title?: string;
  clue?: string;
}

export const PUZZLES: Puzzle[] = [
  ...PUZZLE_DATA.map(([mateIn, fen]) => ({ fen, mateIn, kind: "classica" as const })),
  ...VARIANT_PUZZLE_DATA,
].map((p, i) => ({ ...p, id: String(i + 1) }));

export type Solution = { type: "move"; move: Move } | { type: "salto"; move: Move } | { type: "scambio"; a: number; c: number };

export function isMate(pos: Position): boolean {
  return inCheck(pos) && legalMoves(pos).length === 0;
}

/** Moves that mate at once. */
export function matingMoves(pos: Position): Move[] {
  return legalMoves(pos).filter((m) => isMate(makeMove(pos, m)));
}

/** Whether `m` starts a forced mate in two: whatever the reply, the next move mates. */
export function isKeyMove(pos: Position, m: Move): boolean {
  const after = makeMove(pos, m);
  const replies = legalMoves(after);
  if (!replies.length) return false;
  return replies.every((r) => matingMoves(makeMove(after, r)).length > 0);
}

const CONFIG = { variant: "classica", opponent: "amico", powers: false } as const;

/** The puzzle as a game: the solver holds the one card a card puzzle is about. */
export function puzzleState(kind: PuzzleKind, pos: Position): GameState {
  const gs = fromPosition(pos, CONFIG);
  if (kind === "salto" || kind === "scambio") gs.hands[pos.turn] = [kind];
  return gs;
}

/** Every first step that solves the puzzle from this position, with `movesLeft` moves to mate. */
export function solutions(kind: PuzzleKind, pos: Position, movesLeft: 1 | 2): Solution[] {
  const gs = puzzleState(kind, pos);
  if (kind === "salto") {
    return saltoPieces(gs)
      .flatMap((sq) => saltoMoves(gs, sq))
      .filter((m) => applyMove(gs, m, "salto").result?.kind === "matto")
      .map((move) => ({ type: "salto", move }));
  }
  if (kind === "scambio") {
    const out: Solution[] = [];
    for (const a of scambioTargets(gs)) {
      for (const c of scambioTargets(gs, a)) {
        if (a < c && applyScambio(gs, a, c).result?.kind === "matto") out.push({ type: "scambio", a, c });
      }
    }
    return out;
  }
  const moves = movesLeft === 1 ? matingMoves(pos) : legalMoves(pos).filter((m) => isKeyMove(pos, m));
  return moves.map((move) => ({ type: "move", move }));
}

/** Why a position cannot be this kind of puzzle, or null when it is a sound one with a single solution. */
export function puzzleFault(kind: PuzzleKind, fen: string, mateIn: 1 | 2): string | null {
  let pos: Position;
  try {
    pos = fromFen(fen);
  } catch {
    return "notazione non valida";
  }
  const b = pos.b;
  if (b.length !== 64 || b.some((p) => p === undefined || Number.isNaN(p))) return "notazione non valida";
  for (const color of [0, 1] as Color[]) {
    if (b.filter((p) => p === (K | (color << 3))).length !== 1) return "serve un re per parte";
  }
  if (b.some((p, s) => (p & 7) === P && (s < 8 || s > 55))) return "pedone sulla prima o ultima riga";
  if (kingAttacked(b, (1 - pos.turn) as Color)) return "il re di chi non muove è sotto scacco";
  pos = { ...pos, castle: 0, ep: -1 };
  const direct = matingMoves(pos);
  const distinct = new Set(solutions(kind, pos, mateIn).map((s) => (s.type === "scambio" ? `${s.a}-${s.c}` : `${s.move.from}-${s.move.to}`)));
  if (kind === "salto" || kind === "scambio") {
    if (direct.length) return "c'è già un matto senza carta";
  } else if (mateIn === 2 && direct.length) return "c'è già un matto in una mossa";
  if (distinct.size !== 1) return distinct.size ? "più di una soluzione" : "nessuna soluzione";
  if (kind === "nebbia") {
    const seen = visibleSquares(puzzleState(kind, pos), pos.turn);
    if (!seen[findKing(b, (1 - pos.turn) as Color)]) return "il re avversario è nascosto";
    const hidden = b.filter((p, s) => p && p >> 3 !== pos.turn && !seen[s]).length;
    if (hidden < 2) return "troppo poca nebbia";
  }
  return null;
}
