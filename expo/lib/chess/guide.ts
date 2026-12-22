// The "Come si gioca" demonstration: a short scripted game, every step produced by the real rules.
import {
  type GameState,
  type PowerId,
  applyGelo,
  applyMove,
  applyScambio,
  applyScudo,
  dangerSquares,
  geloTargets,
  movesFor,
  newGame,
  saltoMoves,
  scambioTargets,
  visibleSquares,
} from "./game";

export interface GuideStep {
  title: string;
  text: string;
  state: GameState;
  selected?: number;
  targets?: number[];
  pickable?: number[];
  danger?: number[];
  visible?: boolean[];
  /** The card being played in this step. */
  card?: PowerId;
}

const sq = (name: string) => (Number(name[1]) - 1) * 8 + (name.charCodeAt(0) - 97);

function mv(gs: GameState, from: string, to: string): GameState {
  const m = movesFor(gs).find((x) => x.from === sq(from) && x.to === sq(to));
  if (!m) throw new Error(`guide: no move ${from}${to}`);
  return applyMove(gs, m);
}

export function buildGuide(): GuideStep[] {
  const steps: GuideStep[] = [];
  let g = newGame({ variant: "classica", opponent: "medio", powers: true });

  steps.push({
    title: "Tocca e muovi",
    text: "Si gioca come a scacchi. Tocca un pezzo: le caselle dove può andare si segnano con un punto. Tocca un punto per muovere.",
    state: g,
    selected: sq("e2"),
    targets: [sq("e3"), sq("e4")],
  });
  g = mv(g, "e2", "e4");
  steps.push({
    title: "Tocca e muovi",
    text: "La mossa appena fatta resta evidenziata in giallo. Ora risponde l'avversario: il computer oppure un amico sullo stesso telefono.",
    state: g,
  });
  g = mv(g, "e7", "e5");
  g = mv(g, "g1", "f3");
  g = mv(g, "b8", "c6");
  g = mv(g, "f1", "b5");
  g = mv(g, "a7", "a6");
  steps.push({
    title: "Pezzi in pericolo",
    text: "Dopo qualche mossa, un cerchio rosso ti avvisa: il pedone nero minaccia di catturare il tuo alfiere.",
    state: g,
    danger: dangerSquares(g, 0),
  });
  steps.push({
    title: "Le carte dei poteri",
    text: "Sotto la scacchiera hai quattro carte. Ognuna vale una sola volta a partita: tocchi la carta, poi il pezzo.",
    state: g,
    danger: dangerSquares(g, 0),
  });

  steps.push({
    title: "I · Gelo",
    text: "Tocchi Gelo: i pezzi avversari che puoi congelare si accendono. Scegliamo il pedone che minaccia l'alfiere.",
    state: g,
    card: "gelo",
    pickable: geloTargets(g),
  });
  g = applyGelo(g, sq("a6"));
  steps.push({
    title: "I · Gelo",
    text: "Il pedone è congelato: al prossimo turno non può muoversi né catturare. Gelo non consuma la tua mossa, quindi tocca ancora a te.",
    state: g,
  });
  g = mv(g, "e1", "g1");
  g = mv(g, "g8", "f6");
  steps.push({
    title: "I · Gelo",
    text: "Hai arroccato, l'avversario ha dovuto muovere un altro pezzo. Dopo un turno il gelo si scioglie e la carta resta coperta.",
    state: g,
    danger: dangerSquares(g, 0),
  });

  g = applyScudo(g, sq("b5"));
  steps.push({
    title: "II · Scudo",
    text: "Scudo protegge un tuo pezzo: per un turno nessuno può catturarlo. Lo mettiamo sull'alfiere. Nemmeno Scudo consuma la mossa.",
    state: g,
    card: "scudo",
  });
  g = mv(g, "d2", "d3");
  g = mv(g, "f8", "e7");
  steps.push({
    title: "II · Scudo",
    text: "L'avversario non ha potuto prendere l'alfiere. Dopo un turno lo scudo svanisce.",
    state: g,
    danger: dangerSquares(g, 0),
  });

  const leaps = saltoMoves(g, sq("b5"));
  steps.push({
    title: "III · Salto",
    text: "Con Salto un alfiere, una torre o la donna si muove una volta come un cavallo. Tocchi la carta, poi l'alfiere: ecco dove può saltare.",
    state: g,
    card: "salto",
    selected: sq("b5"),
    targets: leaps.map((m) => m.to),
  });
  const leap = leaps.find((m) => m.to === sq("c7"));
  if (!leap) throw new Error("guide: no leap to c7");
  g = applyMove(g, leap, "salto");
  steps.push({
    title: "III · Salto",
    text: "L'alfiere salta e cattura il pedone, sfuggendo alla minaccia. Salto vale come mossa: ora tocca all'avversario.",
    state: g,
  });
  g = mv(g, "d8", "c7");

  steps.push({
    title: "IV · Scambio",
    text: "Scambio fa cambiare posto a due tuoi pezzi, mai al re o ai pedoni. Tocchi la carta, il primo pezzo, e poi uno di quelli accesi.",
    state: g,
    card: "scambio",
    selected: sq("f1"),
    pickable: scambioTargets(g, sq("f1")),
  });
  g = applyScambio(g, sq("f1"), sq("f3"));
  steps.push({
    title: "IV · Scambio",
    text: "Torre e cavallo si sono scambiati di posto. Anche Scambio vale come mossa.",
    state: g,
  });
  steps.push({
    title: "Carte usate",
    text: "Le carte usate restano coperte fino alla prossima partita. Anche l'avversario ha le sue quattro: i rettangoli dorati in alto dicono quante gliene restano.",
    state: g,
  });

  let n = newGame({ variant: "nebbia", opponent: "medio", powers: true });
  n = mv(n, "d2", "d4");
  n = mv(n, "e7", "e5");
  n = mv(n, "c1", "g5");
  n = mv(n, "g8", "f6");
  steps.push({
    title: "Variante Nebbia",
    text: "Vedi solo le caselle dove i tuoi pezzi possono arrivare o catturare. Tutto il resto, pezzi avversari compresi, è coperto dalla nebbia.",
    state: n,
    visible: visibleSquares(n, 0),
  });

  let seed = 5;
  const rng = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  steps.push({
    title: "Variante Casuale",
    text: "I pezzi della prima riga partono mescolati, allo stesso modo per i due giocatori. In questa variante non c'è arrocco.",
    state: newGame({ variant: "casuale", opponent: "medio", powers: true }, rng),
  });
  return steps;
}
