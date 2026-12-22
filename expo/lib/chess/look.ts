import type { AndroidSymbol, SFSymbol } from "expo-symbols";

import { useAppColorScheme } from "@/lib/theme";

import type { PowerId } from "./game";

/** The display face: roman capitals, as on the title of a tarot card. Loaded in the root layout. */
export const SERIF = "Marcellus_400Regular";

const looks = {
  light: {
    lightSq: "#ebe7f6",
    darkSq: "#8477c9",
    gold: "#a47c12",
    goldFill: "#f3e3b0",
    fog: "#2a2352",
  },
  dark: {
    lightSq: "#cdc6ea",
    darkSq: "#6a5cb8",
    gold: "#e3c15b",
    goldFill: "#4a3f1c",
    fog: "#0c0920",
  },
} as const;

const shared = {
  move: "rgba(240, 200, 70, 0.5)",
  selected: "rgba(240, 200, 70, 0.85)",
  check: "rgba(214, 40, 57, 0.8)",
  dot: "rgba(23, 20, 43, 0.3)",
  danger: "#d62839",
  pick: "#f0c846",
  ice: "#dff3ff",
  iceInk: "#1b6fa8",
} as const;

/** Colours of the board and of the marks drawn on it, the same in both appearances where a square carries them. */
export function useBoardLook() {
  return { ...looks[useAppColorScheme()], ...shared };
}

export const POWER_INFO: Record<
  PowerId,
  { name: string; numeral: string; icon: SFSymbol; android: AndroidSymbol; how: string }
> = {
  gelo: {
    name: "Gelo",
    numeral: "I",
    icon: "snowflake",
    android: "ac_unit",
    how: "Tocca un pezzo avversario: resta fermo per un turno.",
  },
  scudo: {
    name: "Scudo",
    numeral: "II",
    icon: "shield.fill",
    android: "shield",
    how: "Tocca un tuo pezzo: per un turno non può essere catturato.",
  },
  salto: {
    name: "Salto",
    numeral: "III",
    icon: "arrow.turn.up.right",
    android: "turn_right",
    how: "Tocca alfiere, torre o donna: si muove come un cavallo.",
  },
  scambio: {
    name: "Scambio",
    numeral: "IV",
    icon: "arrow.left.arrow.right",
    android: "swap_horiz",
    how: "Tocca due tuoi pezzi: si scambiano di posto.",
  },
};

export const VARIANT_INFO = {
  classica: { name: "Classica", line: "Le regole di sempre" },
  casuale: { name: "Casuale", line: "Pezzi mescolati, senza arrocco" },
  nebbia: { name: "Nebbia", line: "Vedi solo dove arrivi" },
} as const;

export const OPPONENT_NAME = {
  facile: "Computer facile",
  medio: "Computer medio",
  difficile: "Computer difficile",
  amico: "Un amico",
} as const;

export const KIND_INFO = {
  classica: { name: "Classica", goal: "" },
  casuale: { name: "Casuale", goal: "Variante Casuale: i pezzi sono partiti mescolati." },
  nebbia: { name: "Nebbia", goal: "Variante Nebbia: vedi solo dove arrivano i tuoi pezzi." },
  salto: { name: "Salto", goal: "Carta Salto: un alfiere, una torre o la donna salta come un cavallo e dà matto." },
  scambio: { name: "Scambio", goal: "Carta Scambio: scambia di posto due tuoi pezzi e dai matto." },
} as const;
