import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readSync,
  renameSync,
  rmSync,
  statSync,
} from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import * as schema from "@/db/schema";
import {
  decideAuthDbPlan,
  getEncryptedTempPath,
  getPlaintextBackupPath,
  isAuthDbEncryptionRequested,
  looksLikePlaintextSqlite,
  resolveDekFromEnv,
} from "@/platform/auth/auth-db-encryption";
import { openSqliteHandle } from "@/platform/storage/db-bootstrap";
import { AUTH_DB_FILE } from "@/platform/storage/storage-constants";
import { resolveAppRootDir, resolveDevDataDir } from "@/server/dev-data-dir";

type AuthDatabaseOptions = {
  appUserData?: string;
  cwd?: string;
  migrationsFolder?: string;
};

/** Directory containing `auth.db` — must match Electron `configureAuthStore()`. */
export function getAuthDatabasesDirectory(options: AuthDatabaseOptions = {}): string {
  const appUserData = options.appUserData ?? process.env.APP_USER_DATA;
  if (process.env.PLAYWRIGHT_TEST) {
    const cwd = options.cwd ?? process.cwd();
    const resolvedDataDir = resolveDevDataDir(cwd);
    const resolvedUserData = appUserData ? path.resolve(cwd, appUserData) : "";
    if (
      !resolvedUserData ||
      resolvedUserData === resolvedDataDir ||
      resolvedUserData.startsWith(resolvedDataDir + path.sep)
    ) {
      throw new Error(
        "CRITICAL SAFETY ERROR: Playwright test mode must have an isolated APP_USER_DATA configured outside .data!",
      );
    }
  }
  if (appUserData) {
    return path.join(appUserData, "databases");
  }
  return path.join(resolveDevDataDir(options.cwd), "databases");
}

function getAuthDatabasePath(options: AuthDatabaseOptions = {}) {
  return path.join(getAuthDatabasesDirectory(options), AUTH_DB_FILE);
}

/**
 * Resolve the Drizzle migration bundle for the auth database.
 *
 * Packaged Electron runs Next.js from inside app.asar while process.cwd() is
 * whatever directory launched the AppImage (often ~/Downloads). The main
 * process therefore exports APP_MIGRATIONS_DIR=<appPath>/drizzle before the
 * standalone Next.js server is required. Dev/test callers keep the historical
 * <cwd>/drizzle fallback.
 */
export function resolveAuthMigrationsFolder(options: AuthDatabaseOptions = {}): string {
  return (
    options.migrationsFolder ??
    process.env.APP_MIGRATIONS_DIR ??
    path.join(resolveAppRootDir(options.cwd), "drizzle")
  );
}

/**
 * Lazily load the encrypted driver. Imported via `require` (not a top-level
 * import) so that merely importing this module — e.g. during `next build`'s
 * "collect page data" pass under plain Node — never dlopens the encrypted native
 * binary. It is only resolved when the encrypted path is actually taken at
 * runtime, exactly like the lazy reasoning documented for `getAuthDatabase`.
 */
function loadEncryptedDriver(): typeof Database {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("better-sqlite3-multiple-ciphers") as typeof Database;
}

/** Read the leading bytes of a file to probe its SQLite header. Best-effort. */
function readFileHeader(filePath: string, length: number): Buffer | null {
  let fd: number | null = null;
  try {
    fd = openSync(filePath, "r");
    const buffer = Buffer.alloc(length);
    const bytesRead = readSync(fd, buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // best-effort close
      }
    }
  }
}

/**
 * SAFE one-time plaintext→encrypted migration. Only invoked when the flag is ON,
 * a key is available, and an existing PLAINTEXT DB was confidently detected.
 *
 * Strategy (never destroys recoverable data):
 *  1. Confirm the source really is plaintext (header probe) — bail otherwise.
 *  2. Copy the plaintext DB to a `.plaintext.bak` backup (removed after successful swap).
 *  3. Use `sqlcipher_export` into a fresh encrypted temp copy.
 *  4. VERIFY the encrypted copy opens with the key AND a sentinel query reads.
 *  5. Only then atomically swap the temp file in over the original.
 *
 * On ANY error: leave the original plaintext DB in place and KEEP the backup;
 * the caller fails closed rather than falling back to unencrypted storage.
 *
 * @returns true if the DB at `databasePath` is now encrypted; false on failure.
 */
export function migratePlaintextToEncrypted(databasePath: string, keyHex: string): boolean {
  const header = readFileHeader(databasePath, 16);
  if (!header || !looksLikePlaintextSqlite(header)) {
    // Not confidently plaintext — refuse to run a destructive migration.
    return false;
  }

  const backupPath = getPlaintextBackupPath(databasePath);
  const tempPath = getEncryptedTempPath(databasePath);
  const EncryptedDatabase = loadEncryptedDriver();

  // Clean any stale temp from a previously-interrupted attempt.
  try {
    if (existsSync(tempPath)) rmSync(tempPath, { force: true });
  } catch {
    /* best-effort */
  }

  let source: Database.Database | null = null;
  try {
    // 1) Checkpoint any WAL frames into the main DB file and switch to DELETE
    //    journal mode before backing up and exporting, so neither the backup nor
    //    the encrypted export misses WAL data.
    source = new EncryptedDatabase(databasePath);
    const [checkpoint] = source.pragma("wal_checkpoint(TRUNCATE)") as Array<{ busy: number }>;
    if (checkpoint?.busy !== 0) {
      throw new Error("WAL checkpoint did not complete; refusing to copy a stale main database.");
    }
    if (source.pragma("journal_mode = DELETE", { simple: true }) !== "delete") {
      throw new Error("Could not switch the auth database to DELETE journal mode.");
    }

    // 2) Backup the plaintext DB before touching anything.
    copyFileSync(databasePath, backupPath);

    // 3) Export the plaintext contents into a new encrypted file.
    const escapedTemp = tempPath.replace(/'/g, "''");
    source.exec(`ATTACH DATABASE '${escapedTemp}' AS encrypted KEY "x'${keyHex}'";`);
    source.exec("SELECT sqlcipher_export('encrypted');");
    source.exec("DETACH DATABASE encrypted;");
    source.close();
    source = null;

    // 4) VERIFY the encrypted copy opens with the key and a sentinel reads.
    const verify = new EncryptedDatabase(tempPath);
    try {
      verify.pragma(`key = "x'${keyHex}'"`);
      // Sentinel: schema_version is always readable on a correctly-keyed DB and
      // throws "file is not a database" when the key is wrong.
      verify.pragma("schema_version");
    } finally {
      verify.close();
    }

    // 5) Atomic swap: encrypted temp becomes the live DB; drop stale WAL/SHM
    //    sidecars and plaintext backup after verify.
    renameSync(tempPath, databasePath);
    for (const sidecar of [`${databasePath}-wal`, `${databasePath}-shm`]) {
      try {
        if (existsSync(sidecar)) rmSync(sidecar, { force: true });
      } catch {
        /* best-effort */
      }
    }
    try {
      if (existsSync(backupPath)) rmSync(backupPath, { force: true });
    } catch {
      /* best-effort — live DB is encrypted even if backup removal fails */
    }
    return true;
  } catch {
    // Any failure → preserve the plaintext DB and backup, drop temp, fail closed.
    try {
      if (source) source.close();
    } catch {
      /* best-effort */
    }
    try {
      if (existsSync(tempPath)) rmSync(tempPath, { force: true });
    } catch {
      /* best-effort */
    }
    return false;
  }
}

function createAuthDatabase(options: AuthDatabaseOptions = {}) {
  const databasePath = getAuthDatabasePath(options);
  mkdirSync(path.dirname(databasePath), { recursive: true });

  // DEFAULT OFF: when the opt-in flag is not set, take the exact prior plaintext
  // path WITHOUT any extra probing — the OFF branch performs the same I/O as the
  // original implementation. The pure decision logic and the header probe only
  // run once encryption has actually been requested.
  const encryptionRequested = isAuthDbEncryptionRequested();

  let databaseExists = false;
  let isAlreadyEncrypted = false;
  if (encryptionRequested) {
    databaseExists = existsSync(databasePath);
    const header = databaseExists ? readFileHeader(databasePath, 16) : null;
    isAlreadyEncrypted = databaseExists
      ? !looksLikePlaintextSqlite(header ?? Buffer.alloc(0))
      : false;
  }

  const plan = decideAuthDbPlan({
    databaseExists,
    isAlreadyEncrypted,
    key: encryptionRequested ? resolveDekFromEnv() : null,
    encryptionRequested,
  });

  const migrationsFolder = resolveAuthMigrationsFolder(options);

  if (plan.mode === "plaintext") {
    const handle = openSqliteHandle({
      path: databasePath,
      schema,
      migrationsFolder,
    });
    return {
      db: handle.db,
      path: databasePath,
      sqlite: handle.sqlite,
    };
  }

  // Encrypted path (opt-in). Migrate an existing plaintext DB first. A failed
  // migration leaves the original and backup intact but must not open plaintext.
  let migrated = true;
  if (plan.needsMigration) {
    migrated = migratePlaintextToEncrypted(databasePath, plan.key);
  }

  if (migrated) {
    const EncryptedDatabase = loadEncryptedDriver();
    const handle = openSqliteHandle({
      path: databasePath,
      schema,
      driver: EncryptedDatabase,
      prePragmas: (sqlite) => {
        sqlite.pragma(`key = "x'${plan.key}'"`);
      },
      migrationsFolder,
    });
    return {
      db: handle.db,
      path: databasePath,
      sqlite: handle.sqlite,
    };
  }

  throw new Error("Auth database encryption migration failed; plaintext database was preserved.");
}

type AuthDatabase = ReturnType<typeof createAuthDatabase>;

let cachedAuthDatabase: AuthDatabase | null = null;
let cachedFileId: string | null = null;

/** dev:ino identity of a path, or null when the file is gone. */
function fileId(databasePath: string): string | null {
  try {
    const st = statSync(databasePath);
    return `${st.dev}:${st.ino}`;
  } catch {
    return null;
  }
}

/**
 * Lazily construct (once) the better-sqlite3-backed auth database.
 *
 * Why lazy: `new Database()` dlopens the better-sqlite3 native binary the moment
 * it runs. If we constructed it at module-eval time, merely *importing* anything
 * in this module graph — e.g. during `next build`'s "collect page data" pass,
 * which runs under plain Node — would dlopen a binary that a prior
 * `electron-forge make` may have recompiled for Electron's ABI, crashing the
 * build with `NODE_MODULE_VERSION` mismatch. Deferring the load to the first real
 * query keeps `next build` ABI-agnostic; the native binary is only ever opened at
 * runtime, where the ABI matches the host (Electron in the packaged app, Node in
 * `next dev`/`next start`).
 */
function getAuthDatabase(): AuthDatabase {
  // The cached handle goes stale when the file is deleted/recreated under a
  // running server (E2E profile wipes): it keeps reading the old inode and
  // every session lookup misses. Reopen on identity drift or disappearance.
  if (cachedAuthDatabase) {
    const current = fileId(cachedAuthDatabase.path);
    if (current === null || current !== cachedFileId) {
      try {
        cachedAuthDatabase.sqlite.close();
      } catch {
        // best-effort close of a stale handle
      }
      cachedAuthDatabase = null;
      cachedFileId = null;
    }
  }
  if (!cachedAuthDatabase) {
    cachedAuthDatabase = createAuthDatabase({
      appUserData: process.env.APP_USER_DATA,
      migrationsFolder: process.env.APP_MIGRATIONS_DIR,
    });
    cachedFileId = fileId(cachedAuthDatabase.path);
  }
  return cachedAuthDatabase;
}

/**
 * A transparent proxy that defers opening the database until a property is first
 * accessed. Methods are bound to the real handle so `this` stays correct for both
 * drizzle and the raw better-sqlite3 instance.
 */
function createLazyHandle<T extends object>(pick: (db: AuthDatabase) => T): T {
  return new Proxy({} as T, {
    get(_target, prop) {
      const handle = pick(getAuthDatabase()) as Record<string | symbol, unknown>;
      const value = handle[prop];
      return typeof value === "function"
        ? (value as (...args: unknown[]) => unknown).bind(handle)
        : value;
    },
    has(_target, prop) {
      return prop in (pick(getAuthDatabase()) as object);
    },
  }) as T;
}

/** Drizzle ORM handle for the auth + app-settings database (lazily opened). */
export const authDb = createLazyHandle((database) => database.db);
