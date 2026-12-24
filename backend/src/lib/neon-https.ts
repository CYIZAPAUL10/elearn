import { PrismaNeon } from "@prisma/adapter-neon";
import type { Pool, PoolClient } from "@neondatabase/serverless";
// Reaches Neon through port 443 instead of 5432, for hosts whose firewall blocks database
// ports. Opening a connection this way fails now and then, so it is tried up to three
// times. That is safe: at this point no query has been sent, so nothing can run twice.
const ATTEMPTS = 3;
const PAUSE_MS = 250;
type Release = (err?: Error | boolean) => void;
type ConnectCallback = (err: Error | undefined, client: PoolClient | undefined, release: Release) => void;
// A failed WebSocket reports an event with an empty message, which says nothing in a log.
function asError(err: unknown): Error {
  if (err instanceof Error && err.message) return err;
  return new Error("Could not open a connection to the database over port 443.");
}
function addRetry(pool: Pool) {
  const open = pool.connect.bind(pool) as () => Promise<PoolClient>;
  const openWithRetry = async () => {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await open();
      } catch (err) {
        if (attempt === ATTEMPTS) throw asError(err);
        await new Promise((resolve) => setTimeout(resolve, PAUSE_MS * attempt));
      }
    }
  };
  // The pool calls connect with a callback for single queries, and Prisma awaits it for transactions.
  const connect = (callback?: ConnectCallback) => {
    if (!callback) return openWithRetry();
    openWithRetry().then(
      (client) => callback(undefined, client, client.release.bind(client)),
      (err: Error) => callback(err, undefined, () => undefined),
    );
    return undefined;
  };
  pool.connect = connect as Pool["connect"];
}
class RetryingPrismaNeon extends PrismaNeon {
  override async connect() {
    const adapter = await super.connect();
    addRetry(adapter.underlyingDriver());
    return adapter;
  }
}
export function neonHttpsAdapter(connectionString: string | undefined) {
  return new RetryingPrismaNeon(
    // Without connectionTimeoutMillis a connection that never answers would hang the page.
    { connectionString, max: 10, idleTimeoutMillis: 60_000, connectionTimeoutMillis: 10_000 },
    {
      onPoolError: (err) => console.error("Database pool error:", err.message),
      onConnectionError: (err) => console.error("Database connection error:", err.message),
    },
  );
}