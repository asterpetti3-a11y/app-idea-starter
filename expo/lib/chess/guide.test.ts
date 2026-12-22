import { expect, test } from "bun:test";

import { buildGuide } from "./guide";

test("the demonstration plays through with the real rules, and each card is spent by the end", () => {
  const steps = buildGuide();
  expect(steps.length).toBeGreaterThan(10);
  const used = steps.find((s) => s.title === "Carte usate");
  expect(used?.state.hands[0]).toEqual([]);
  expect(used?.state.hands[1].length).toBe(4);
});
