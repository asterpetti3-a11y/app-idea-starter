// Mate-in-one and mate-in-two puzzles: the positions are in puzzleData.ts, the checking is done by the rules engine.
import { type Move, type Position, inCheck, legalMoves, makeMove } from "./engine";
import { PUZZLE_DATA } from "./puzzleData";

export interface Puzzle {
  id: string;
  fen: string;
  mateIn: 1 | 2;
}

export const PUZZLES: Puzzle[] = PUZZLE_DATA.map(([mateIn, fen], i) => ({ id: String(i + 1), fen, mateIn }));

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

/** The first move of a solution, for the hint. */
export function solutionMove(pos: Position, mateIn: 1 | 2): Move | null {
  const moves = mateIn === 1 ? matingMoves(pos) : legalMoves(pos).filter((m) => isKeyMove(pos, m));
  return moves[0] ?? null;
}
