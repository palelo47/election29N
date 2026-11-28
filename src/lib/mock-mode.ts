/**
 * Indica si la aplicación se ha arrancado en modo local con datos mock/históricos
 * (`npm run dev:mock` / `ELECTION_MOCK_DATA=true`).
 */
export function isMockDataEnabled(env: Record<string, string | undefined> = process.env): boolean {
  const raw = env.ELECTION_MOCK_DATA?.trim().toLowerCase();
  return raw === "true" || raw === "1" || raw === "yes";
}
