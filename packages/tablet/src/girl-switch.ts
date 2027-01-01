// The word in the address with which a parent sees the girl Mick locked where the flat one stands: ?girl (ADR-0061 D3). The game
// she plays never has it. Only the script built for it holds the new girl (vite.config.ts), and the page fetches that one in
// place of the other (start.ts), so without the word nothing of her is fetched (contract_216529113212).
export const wantsGirl = (query: URLSearchParams): boolean => query.has("girl");

declare global {
  /** Whether this script is the one with the new girl in it, set by the build. */
  const WITH_GIRL: boolean;
}
