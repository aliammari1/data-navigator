import http from "node:http";
import https from "node:https";
import type { CollabTlsMaterial } from "./collab-tls";

/**
 * Hocuspocus Server uses `http.createServer` internally. Patch it briefly so the
 * embedded hub binds with mkcert TLS (wss://) in production.
 */
export async function withTlsPatchedHttpCreateServer<T>(
  tls: CollabTlsMaterial,
  run: () => Promise<T>,
): Promise<T> {
  const original = http.createServer;
  http.createServer = ((...args: Parameters<typeof http.createServer>) => {
    const handler = args[0] as http.RequestListener | undefined;
    return https.createServer(
      { cert: tls.cert, key: tls.key, ca: tls.ca },
      handler,
    ) as unknown as http.Server;
  }) as typeof http.createServer;
  try {
    return await run();
  } finally {
    http.createServer = original;
  }
}
