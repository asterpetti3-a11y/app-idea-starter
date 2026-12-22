# Project rules

- The product is a phone app in `expo/` (Expo Router + NativeWind); there is no web app. Why: the user asked for an iPhone and Android game.
- Chess rules, powers, variants, AI and puzzles live in `expo/lib/chess/` as pure TypeScript with no `react-native` imports, covered by `bun test` from `expo/`. Why: game rules must be testable without a device; screens only call these functions.
- Game state (`GameState`) is plain JSON and persisted through `expo/lib/store.ts` (AsyncStorage). Why: a game in progress must survive closing the app, and undo replays stored snapshots.
- Piece pictures are generated images in `expo/assets/pieces/`; never redraw pieces in code. Why: one art direction for the whole set.
