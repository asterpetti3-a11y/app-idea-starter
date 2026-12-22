import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import type { GameConfig, GameState } from "./chess/game";

const KEY = "master-of-scacchi.v1";

export interface Saved {
  /** The game in progress or just ended, kept until a new one starts. */
  game: GameState | null;
  /** Earlier positions of that game, for taking moves back. */
  history: GameState[];
  /** Whether the finished game is already in the record. */
  counted: boolean;
  solved: string[];
  record: { won: number; lost: number; drawn: number };
  setup: GameConfig;
  /** Warn about pieces that can be taken at a loss. */
  danger: boolean;
}

const initial: Saved = {
  game: null,
  history: [],
  counted: false,
  solved: [],
  record: { won: 0, lost: 0, drawn: 0 },
  setup: { variant: "classica", opponent: "medio", powers: true },
  danger: true,
};

let state: Saved = initial;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(KEY)
  .then((raw) => {
    if (raw) state = { ...initial, ...(JSON.parse(raw) as Partial<Saved>) };
  })
  .catch(() => {})
  .finally(emit);

export function update(patch: Partial<Saved> | ((s: Saved) => Partial<Saved>)) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  emit();
  AsyncStorage.setItem(KEY, JSON.stringify({ ...state, history: state.history.slice(-40) })).catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const read = () => state;

export function useSaved(): Saved {
  return useSyncExternalStore(subscribe, read, read);
}
