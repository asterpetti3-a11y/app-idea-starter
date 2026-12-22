import { expect, test } from "bun:test";

import { START_FEN, fromFen, perft, toFen } from "./engine";

test("move generation matches the known node counts from the start", () => {
  const pos = fromFen(START_FEN);
  expect(perft(pos, 1)).toBe(20);
  expect(perft(pos, 2)).toBe(400);
  expect(perft(pos, 3)).toBe(8902);
  expect(perft(pos, 4)).toBe(197281);
});

test("castling, en passant and promotion match the known node counts", () => {
  const kiwipete = fromFen("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1");
  expect(perft(kiwipete, 1)).toBe(48);
  expect(perft(kiwipete, 2)).toBe(2039);
  expect(perft(kiwipete, 3)).toBe(97862);
  const promo = fromFen("n1n5/PPPk4/8/8/8/8/4Kppp/5N1N b - - 0 1");
  expect(perft(promo, 3)).toBe(9483);
  const ep = fromFen("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1");
  expect(perft(ep, 4)).toBe(43238);
});

test("a position survives a round trip through its notation", () => {
  expect(toFen(fromFen(START_FEN))).toBe(START_FEN);
});
