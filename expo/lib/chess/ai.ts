// Position evaluation and search for the computer opponent, hints and puzzles.
import {
  type Color,
  type Move,
  type Position,
  B,
  K,
  N,
  P,
  Q,
  R,
  inCheck,
  kingAttacked,
  makeMove,
  pseudoMoves,
} from "./engine";

export const PIECE_VALUE = [0, 100, 320, 330, 500, 900, 20000];
export const MATE = 100000;

const CENTRE: number[] = [];
for (let s = 0; s < 64; s++) {
  const f = s & 7;
  const r = s >> 3;
  CENTRE.push(3 - Math.floor(Math.max(Math.abs(2 * f - 7), Math.abs(2 * r - 7)) / 2));
}

function placement(type: number, sq: number, color: Color): number {
  const f = sq & 7;
  const rr = color === 0 ? sq >> 3 : 7 - (sq >> 3);
  switch (type) {
    case P:
      return rr * 6 + (rr > 1 ? (f === 3 || f === 4 ? 14 : f === 2 || f === 5 ? 5 : 0) : 0);
    case N:
      return CENTRE[sq] * 12 - 12;
    case B:
      return CENTRE[sq] * 6;
    case R:
      return rr === 6 ? 15 : 0;
    case Q:
      return CENTRE[sq] * 2;
    case K:
      return rr === 0 ? (f <= 2 || f >= 6 ? 25 : 0) : -15 * Math.min(rr, 3);
    default:
      return 0;
  }
}

/** Score in centipawns, positive when White stands better. */
export function evaluate(pos: Position): number {
  let score = 0;
  const b = pos.b;
  for (let s = 0; s < 64; s++) {
    const p = b[s];
    if (!p) continue;
    const c = (p >> 3) as Color;
    const v = PIECE_VALUE[p & 7] + placement(p & 7, s, c);
    score += c === 0 ? v : -v;
  }
  return score;
}

interface Ctx {
  deadline: number;
  nodes: number;
  stop: boolean;
}

function order(moves: Move[]) {
  moves.sort(
    (a, b) =>
      (b.captured ? PIECE_VALUE[b.captured & 7] * 10 - PIECE_VALUE[b.piece & 7] : b.promo ? 800 : 0) -
      (a.captured ? PIECE_VALUE[a.captured & 7] * 10 - PIECE_VALUE[a.piece & 7] : a.promo ? 800 : 0),
  );
}

function quiesce(pos: Position, alpha: number, beta: number, depth: number, ctx: Ctx): number {
  const stand = pos.turn === 0 ? evaluate(pos) : -evaluate(pos);
  if (depth === 0 || ctx.stop) return stand;
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  const moves = pseudoMoves(pos, true);
  order(moves);
  const us = pos.turn;
  for (const m of moves) {
    const next = makeMove(pos, m);
    if (kingAttacked(next.b, us)) continue;
    ctx.nodes++;
    const score = -quiesce(next, -beta, -alpha, depth - 1, ctx);
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return alpha;
}

function negamax(pos: Position, depth: number, alpha: number, beta: number, ply: number, ctx: Ctx): number {
  if (ctx.stop) return 0;
  if ((++ctx.nodes & 511) === 0 && Date.now() > ctx.deadline) {
    ctx.stop = true;
    return 0;
  }
  if (depth <= 0) return quiesce(pos, alpha, beta, 4, ctx);
  const moves = pseudoMoves(pos);
  order(moves);
  const us = pos.turn;
  let legal = 0;
  for (const m of moves) {
    const next = makeMove(pos, m);
    if (kingAttacked(next.b, us)) continue;
    legal++;
    const score = -negamax(next, depth - 1, -beta, -alpha, ply + 1, ctx);
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  if (!legal) return inCheck(pos) ? -MATE + ply : 0;
  return alpha;
}

/**
 * Scores each position reached by one candidate action, from the point of view of the side that made it
 * (the side not to move in the child). Deepens until `maxDepth` or the time runs out.
 */
export function scoreChildren(children: Position[], maxDepth: number, timeMs: number): number[] {
  const ctx: Ctx = { deadline: Date.now() + timeMs, nodes: 0, stop: false };
  let scores = children.map(() => 0);
  let orderIdx = children.map((_, i) => i);
  for (let depth = 1; depth <= maxDepth; depth++) {
    const next = children.map(() => -Infinity);
    let best = -Infinity;
    for (const i of orderIdx) {
      const floor = best === -Infinity ? -Infinity : best - 250;
      const score = -negamax(children[i], depth - 1, -Infinity, -floor, 1, ctx);
      if (ctx.stop) break;
      next[i] = score;
      if (score > best) best = score;
    }
    if (ctx.stop) break;
    scores = next;
    orderIdx = [...orderIdx].sort((a, b) => scores[b] - scores[a]);
  }
  return scores;
}
