// A game of Master of scacchi: chess rules plus variants, the four powers, the computer's turn and the aids.
import { MATE, PIECE_VALUE, scoreChildren } from "./ai";
import {
  type Color,
  type Move,
  type Position,
  B,
  FLAG_CASTLE_K,
  FLAG_CASTLE_Q,
  K,
  KNIGHT_T,
  N,
  P,
  Q,
  R,
  START_FEN,
  attacked,
  captureSquare,
  castleAfterTouch,
  fromFen,
  inCheck,
  insufficientMaterial,
  kingAttacked,
  legalMoves,
  makeMove,
  makePiece,
  pseudoMoves,
} from "./engine";

export type Variant = "classica" | "casuale" | "nebbia";
export type Opponent = "facile" | "medio" | "difficile" | "amico";
export type PowerId = "gelo" | "scudo" | "salto" | "scambio";
export const POWERS: PowerId[] = ["gelo", "scudo", "salto", "scambio"];

export interface GameConfig {
  variant: Variant;
  opponent: Opponent;
  powers: boolean;
}

export interface Result {
  kind: "matto" | "stallo" | "patta" | "resa";
  /** -1 for a draw. */
  winner: Color | -1;
}

/** A one-turn effect on a piece, in force during the turn numbered `ply`. */
interface Effect {
  id: number;
  ply: number;
}

export interface GameState {
  config: GameConfig;
  pos: Position;
  /** Piece identity per square (0 for empty), so a piece keeps its picture as it moves. */
  ids: number[];
  /** Powers each colour still holds; each is used at most once per game. */
  hands: [PowerId[], PowerId[]];
  frozen: Effect | null;
  shield: Effect | null;
  ply: number;
  last: [number, number] | null;
  result: Result | null;
}

function shuffledBackRank(rng: () => number): number[] {
  for (;;) {
    const row = [R, N, B, Q, K, B, N, R];
    for (let i = row.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [row[i], row[j]] = [row[j], row[i]];
    }
    const bishops = row.map((t, i) => (t === B ? i : -1)).filter((i) => i >= 0);
    if ((bishops[0] + bishops[1]) % 2 === 1) return row;
  }
}

export function newGame(config: GameConfig, rng: () => number = Math.random): GameState {
  const pos = fromFen(START_FEN);
  if (config.variant === "casuale") {
    const row = shuffledBackRank(rng);
    for (let f = 0; f < 8; f++) {
      pos.b[f] = makePiece(row[f], 0);
      pos.b[56 + f] = makePiece(row[f], 1);
    }
    // The shuffled start has no castling.
    pos.castle = 0;
  }
  let next = 1;
  const ids = pos.b.map((p) => (p ? next++ : 0));
  const hand = (): PowerId[] => (config.powers ? [...POWERS] : []);
  return { config, pos, ids, hands: [hand(), hand()], frozen: null, shield: null, ply: 0, last: null, result: null };
}

export function fromPosition(pos: Position, config: GameConfig): GameState {
  let next = 1;
  const ids = pos.b.map((p) => (p ? next++ : 0));
  return { config, pos, ids, hands: [[], []], frozen: null, shield: null, ply: 0, last: null, result: null };
}

/** The square of the piece frozen for the turn being played, or -1. */
export function frozenSquare(gs: GameState): number {
  return gs.frozen && gs.frozen.ply === gs.ply ? gs.ids.indexOf(gs.frozen.id) : -1;
}

/** The square of the piece shielded for the turn being played, or -1. */
export function shieldSquare(gs: GameState): number {
  return gs.shield && gs.shield.ply === gs.ply ? gs.ids.indexOf(gs.shield.id) : -1;
}

/** Squares of pieces under an effect that starts next turn or holds now, for drawing their marks. */
export function markedSquares(gs: GameState): { frozen: number; shield: number } {
  const live = (e: Effect | null) => (e && e.ply >= gs.ply ? gs.ids.indexOf(e.id) : -1);
  return { frozen: live(gs.frozen), shield: live(gs.shield) };
}

/**
 * The moves the side to move may play. A frozen piece stays put and a shielded piece cannot be taken;
 * if that would leave no move at all, the effects lapse so a power alone never ends the game.
 */
export function movesFor(gs: GameState): Move[] {
  const all = legalMoves(gs.pos);
  const fz = frozenSquare(gs);
  const sh = shieldSquare(gs);
  if (fz < 0 && sh < 0) return all;
  const allowed = all.filter((m) => m.from !== fz && (sh < 0 || captureSquare(m) !== sh));
  return allowed.length ? allowed : all;
}

function finish(gs: GameState): GameState {
  const moves = movesFor(gs);
  let result: Result | null = null;
  if (!moves.length) {
    result = inCheck(gs.pos)
      ? { kind: "matto", winner: (1 - gs.pos.turn) as Color }
      : { kind: "stallo", winner: -1 };
  } else if (insufficientMaterial(gs.pos.b) || gs.pos.half >= 100) {
    result = { kind: "patta", winner: -1 };
  }
  return { ...gs, result };
}

function spend(gs: GameState, power: PowerId): [PowerId[], PowerId[]] {
  const hands: [PowerId[], PowerId[]] = [[...gs.hands[0]], [...gs.hands[1]]];
  hands[gs.pos.turn] = hands[gs.pos.turn].filter((p) => p !== power);
  return hands;
}

export function hasPower(gs: GameState, power: PowerId, color: Color = gs.pos.turn): boolean {
  return gs.hands[color].includes(power);
}

/** Plays a move; pass `power` when the move is the Salto leap. */
export function applyMove(gs: GameState, m: Move, power?: PowerId): GameState {
  const ids = gs.ids.slice();
  const cap = captureSquare(m);
  if (cap >= 0) ids[cap] = 0;
  ids[m.to] = ids[m.from];
  ids[m.from] = 0;
  if (m.flag === FLAG_CASTLE_K) {
    ids[m.to - 1] = ids[m.to + 1];
    ids[m.to + 1] = 0;
  } else if (m.flag === FLAG_CASTLE_Q) {
    ids[m.to + 1] = ids[m.to - 2];
    ids[m.to - 2] = 0;
  }
  return finish({
    ...gs,
    pos: makeMove(gs.pos, m),
    ids,
    hands: power ? spend(gs, power) : gs.hands,
    ply: gs.ply + 1,
    last: [m.from, m.to],
  });
}

// --- Gelo: an enemy piece cannot move on the opponent's next turn. Does not use the turn. ---

export function geloTargets(gs: GameState): number[] {
  if (!hasPower(gs, "gelo") || gs.result) return [];
  const out: number[] = [];
  gs.pos.b.forEach((p, s) => {
    if (p && p >> 3 !== gs.pos.turn && (p & 7) !== K) out.push(s);
  });
  return out;
}

export function applyGelo(gs: GameState, sq: number): GameState {
  if (!geloTargets(gs).includes(sq)) return gs;
  return { ...gs, hands: spend(gs, "gelo"), frozen: { id: gs.ids[sq], ply: gs.ply + 1 } };
}

// --- Scudo: one of your pieces cannot be captured on the opponent's next turn. Does not use the turn. ---

export function scudoTargets(gs: GameState): number[] {
  if (!hasPower(gs, "scudo") || gs.result) return [];
  const out: number[] = [];
  gs.pos.b.forEach((p, s) => {
    if (p && p >> 3 === gs.pos.turn && (p & 7) !== K) out.push(s);
  });
  return out;
}

export function applyScudo(gs: GameState, sq: number): GameState {
  if (!scudoTargets(gs).includes(sq)) return gs;
  return { ...gs, hands: spend(gs, "scudo"), shield: { id: gs.ids[sq], ply: gs.ply + 1 } };
}

// --- Salto: a bishop, rook or queen moves once like a knight. Uses the turn. ---

export function saltoMoves(gs: GameState, sq: number): Move[] {
  if (!hasPower(gs, "salto") || gs.result) return [];
  const p = gs.pos.b[sq];
  const t = p & 7;
  const us = gs.pos.turn;
  if (!p || p >> 3 !== us || (t !== B && t !== R && t !== Q) || sq === frozenSquare(gs)) return [];
  const sh = shieldSquare(gs);
  const out: Move[] = [];
  for (const to of KNIGHT_T[sq]) {
    const tp = gs.pos.b[to];
    if (tp && (tp >> 3 === us || (tp & 7) === K || to === sh)) continue;
    const m: Move = { from: sq, to, piece: p, captured: tp, promo: 0, flag: 0 };
    if (!kingAttacked(makeMove(gs.pos, m).b, us)) out.push(m);
  }
  return out;
}

export function saltoPieces(gs: GameState): number[] {
  const out: number[] = [];
  for (let s = 0; s < 64; s++) if (saltoMoves(gs, s).length) out.push(s);
  return out;
}

// --- Scambio: two of your pieces (not the king, not pawns) trade places. Uses the turn. ---

function swappable(gs: GameState, sq: number): boolean {
  const p = gs.pos.b[sq];
  const t = p & 7;
  return !!p && p >> 3 === gs.pos.turn && t !== K && t !== P && sq !== frozenSquare(gs);
}

function swappedBoard(b: number[], a: number, c: number): number[] {
  const nb = b.slice();
  nb[a] = b[c];
  nb[c] = b[a];
  return nb;
}

/** With no `from`: pieces that can start a swap. With `from`: the pieces it can trade places with. */
export function scambioTargets(gs: GameState, from?: number): number[] {
  if (!hasPower(gs, "scambio") || gs.result) return [];
  const us = gs.pos.turn;
  const pieces: number[] = [];
  for (let s = 0; s < 64; s++) if (swappable(gs, s)) pieces.push(s);
  const ok = (a: number, c: number) =>
    a !== c && (gs.pos.b[a] & 7) !== (gs.pos.b[c] & 7) && !kingAttacked(swappedBoard(gs.pos.b, a, c), us);
  if (from === undefined) return pieces.filter((a) => pieces.some((c) => ok(a, c)));
  if (!pieces.includes(from)) return [];
  return pieces.filter((c) => ok(from, c));
}

export function applyScambio(gs: GameState, a: number, c: number): GameState {
  if (!scambioTargets(gs, a).includes(c)) return gs;
  const ids = gs.ids.slice();
  ids[a] = gs.ids[c];
  ids[c] = gs.ids[a];
  const turn = gs.pos.turn;
  const pos: Position = {
    b: swappedBoard(gs.pos.b, a, c),
    turn: (1 - turn) as Color,
    castle: castleAfterTouch(castleAfterTouch(gs.pos.castle, a), c),
    ep: -1,
    half: gs.pos.half + 1,
    full: gs.pos.full + turn,
  };
  return finish({ ...gs, pos, ids, hands: spend(gs, "scambio"), ply: gs.ply + 1, last: [a, c] });
}

export function resign(gs: GameState, loser: Color): GameState {
  return { ...gs, result: { kind: "resa", winner: (1 - loser) as Color } };
}

// --- What a player sees and is warned about ---

/** Squares a colour sees in the Nebbia variant: its own pieces and every square they could move to or take on. */
export function visibleSquares(gs: GameState, color: Color): boolean[] {
  const seen = new Array<boolean>(64).fill(false);
  const b = gs.pos.b;
  for (let s = 0; s < 64; s++) {
    const p = b[s];
    if (!p || p >> 3 !== color) continue;
    seen[s] = true;
    if ((p & 7) === P) {
      const fwd = s + (color === 0 ? 8 : -8);
      if (fwd >= 0 && fwd < 64) {
        if ((s & 7) > 0) seen[fwd - 1] = true;
        if ((s & 7) < 7) seen[fwd + 1] = true;
      }
    }
  }
  for (const m of pseudoMoves({ ...gs.pos, turn: color, ep: -1 })) seen[m.to] = true;
  return seen;
}

/** A colour's pieces that can be taken at a loss: attacked by something cheaper, or attacked and undefended. */
export function dangerSquares(gs: GameState, color: Color): number[] {
  const b = gs.pos.b;
  const cheapest = new Map<number, number>();
  for (const m of pseudoMoves({ ...gs.pos, turn: (1 - color) as Color, ep: -1 }, true)) {
    const v = PIECE_VALUE[m.piece & 7];
    if (!cheapest.has(m.to) || v < (cheapest.get(m.to) as number)) cheapest.set(m.to, v);
  }
  const out: number[] = [];
  cheapest.forEach((attacker, sq) => {
    const p = b[sq];
    if (!p || (p & 7) === K) return;
    // Defended when a friend could retake on the square.
    const probe = b.slice();
    probe[sq] = makePiece(P, (1 - color) as Color);
    const defended = attacked(probe, sq, color);
    if (attacker < PIECE_VALUE[p & 7] || !defended) out.push(sq);
  });
  return out;
}

// --- The computer and the hint ---

export type Action =
  | { type: "move"; move: Move }
  | { type: "salto"; move: Move }
  | { type: "scambio"; a: number; c: number };

function act(gs: GameState, a: Action): GameState {
  if (a.type === "move") return applyMove(gs, a.move);
  if (a.type === "salto") return applyMove(gs, a.move, "salto");
  return applyScambio(gs, a.a, a.c);
}

function scoreStates(states: GameState[], depth: number, timeMs: number): number[] {
  const scores = scoreChildren(
    states.map((s) => s.pos),
    depth,
    timeMs,
  );
  return scores.map((score, i) => {
    const r = states[i].result;
    if (!r) return score;
    return r.kind === "matto" ? MATE : 0;
  });
}

/** The move a careful player would make now, for the hint and the puzzles. */
export function bestMove(gs: GameState, depth = 3, timeMs = 900): Move | null {
  const moves = movesFor(gs);
  if (!moves.length) return null;
  const states = moves.map((m) => applyMove(gs, m));
  const scores = scoreStates(states, depth, timeMs);
  let best = 0;
  scores.forEach((s, i) => {
    if (s > scores[best]) best = i;
  });
  return moves[best];
}

const LEVEL = {
  facile: { depth: 1, time: 300, noise: 140 },
  medio: { depth: 2, time: 700, noise: 20 },
  difficile: { depth: 4, time: 1600, noise: 0 },
  amico: { depth: 2, time: 700, noise: 0 },
} as const;

export interface ComputerTurn {
  state: GameState;
  /** Powers the computer played this turn, in order. */
  used: PowerId[];
}

/** Plays the computer's whole turn: maybe a power, then its move. */
export function computerTurn(gs: GameState, rng: () => number = Math.random): ComputerTurn {
  const level = LEVEL[gs.config.opponent];
  const me = gs.pos.turn;
  const normal: Action[] = movesFor(gs).map((move) => ({ type: "move", move }));
  const special: Action[] = [];
  if (gs.config.opponent !== "facile" && gs.ply >= 8) {
    for (const sq of saltoPieces(gs)) for (const move of saltoMoves(gs, sq)) special.push({ type: "salto", move });
    const starts = scambioTargets(gs);
    for (const a of starts) for (const c of scambioTargets(gs, a)) if (a < c) special.push({ type: "scambio", a, c });
  }
  const actions = [...normal, ...special];
  if (!actions.length) return { state: gs, used: [] };
  const states = actions.map((a) => act(gs, a));
  const scores = scoreStates(states, level.depth, level.time).map((s) => s + (rng() - 0.5) * 2 * level.noise);
  let bestNormal = 0;
  for (let i = 0; i < normal.length; i++) if (scores[i] > scores[bestNormal]) bestNormal = i;
  let pick = normal.length ? bestNormal : 0;
  // A power is spent only when it wins clearly more than the best ordinary move.
  for (let i = normal.length; i < actions.length; i++) {
    if (scores[i] > scores[pick] && scores[i] >= (normal.length ? scores[bestNormal] + 150 : -Infinity)) pick = i;
  }
  let state = states[pick];
  const used: PowerId[] = actions[pick].type === "move" ? [] : [actions[pick].type as PowerId];

  // Before handing the turn over, protect a piece about to be lost: shield it, or freeze its attacker.
  if (!state.result && gs.config.opponent !== "facile" && gs.ply >= 6 && state.hands[me].length) {
    let worst: Move | null = null;
    let worstLoss = 250;
    for (const m of movesFor(state)) {
      if (!m.captured) continue;
      const sq = captureSquare(m);
      const probe = state.pos.b.slice();
      probe[sq] = makePiece(P, (1 - me) as Color);
      const defended = attacked(probe, sq, me);
      const loss = PIECE_VALUE[m.captured & 7] - (defended ? PIECE_VALUE[m.piece & 7] : 0);
      if (loss > worstLoss) {
        worstLoss = loss;
        worst = m;
      }
    }
    if (worst) {
      const hands: [PowerId[], PowerId[]] = [[...state.hands[0]], [...state.hands[1]]];
      if (hands[me].includes("scudo")) {
        hands[me] = hands[me].filter((p) => p !== "scudo");
        state = finish({ ...state, hands, shield: { id: state.ids[captureSquare(worst)], ply: state.ply } });
        used.unshift("scudo");
      } else if (hands[me].includes("gelo") && (worst.piece & 7) !== K) {
        hands[me] = hands[me].filter((p) => p !== "gelo");
        state = finish({ ...state, hands, frozen: { id: state.ids[worst.from], ply: state.ply } });
        used.unshift("gelo");
      }
    }
  }
  return { state, used };
}
