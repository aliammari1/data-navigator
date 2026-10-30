import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { APIError } from "better-auth/api";
import { betterAuth } from "better-auth/minimal";
import { nextCookies } from "better-auth/next-js";
import { count } from "drizzle-orm";
import * as schema from "@/db/schema";
import { authDb } from "@/platform/auth/auth-database";

const MIN_BETTER_AUTH_SECRET_LENGTH = 32;

function resolveBetterAuthSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (secret && secret.length >= MIN_BETTER_AUTH_SECRET_LENGTH) {
    return secret;
  }
  if (process.env.NEXT_PHASE === "phase-production-build") {
    // During Next.js route analysis & page data collection at build time,
    // no auth requests are served. The runtime secret is injected at startup
    // by Electron (ensureAuthSecretEnv) or the production environment.
    return "build-phase-placeholder-secret-64-character-token-entropy-guard-xyz";
  }
  if (process.env.PLAYWRIGHT_TEST === "true" && process.env.NODE_ENV !== "production") {
    return "playwright-e2e-better-auth-secret-32-characters-minimum-long";
  }
  throw new Error(
    "BETTER_AUTH_SECRET must be at least 32 characters. Set it in the environment or run `pnpm dev`.",
  );
}

export const authConfig = {
  appName: "DataNavigator",

  database: drizzleAdapter(authDb, {
    provider: "sqlite",
    schema,
  }),

  secret: resolveBetterAuthSecret(),

  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
  },

  databaseHooks: {
    user: {
      create: {
        before: async () => {
          const row = authDb.select({ total: count() }).from(schema.user).get();
          if ((row?.total ?? 0) > 0) {
            throw new APIError("FORBIDDEN", {
              message: "Owner account already registered",
            });
          }
        },
      },
    },
  },

  plugins: [nextCookies()],
};

export const auth = betterAuth(authConfig);

export type AuthSession = typeof auth.$Infer.Session;
