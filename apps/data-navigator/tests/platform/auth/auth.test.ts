/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.BETTER_AUTH_SECRET = "test-better-auth-secret-with-sufficient-length-32chars";
});

// ---------------------------------------------------------------------------
// Mock all external dependencies before importing the target module.
// vi.mock() factories are hoisted automatically by Vitest.
// ---------------------------------------------------------------------------

vi.mock("@better-auth/drizzle-adapter", () => ({
  drizzleAdapter: vi.fn().mockReturnValue({ type: "mock-drizzle-adapter" }),
}));

vi.mock("better-auth/next-js", () => ({
  nextCookies: vi.fn().mockReturnValue({ name: "next-cookies-plugin" }),
}));

vi.mock("better-auth/minimal", () => ({
  betterAuth: vi.fn().mockImplementation((cfg: unknown) => ({
    $Infer: { Session: null },
    _cfg: cfg,
  })),
}));

vi.mock("@/db/schema", () => ({
  user: { tableName: "user" },
  session: { tableName: "session" },
  account: { tableName: "account" },
  verification: { tableName: "verification" },
}));

const { mockSelect } = vi.hoisted(() => ({
  mockSelect: vi.fn(),
}));

vi.mock("@/platform/auth/auth-database", () => ({
  authDb: {
    __isMock: true,
    select: mockSelect,
  },
  authSqlite: { __isMock: true },
  authDatabasePath: "/mock/auth.db",
}));

// ---------------------------------------------------------------------------
// Import the real module under test (after mocks are in place)
// ---------------------------------------------------------------------------
import { auth, authConfig } from "@/platform/auth/auth";

// ---------------------------------------------------------------------------
describe("auth.ts — authConfig shape", () => {
  it("sets appName to DataNavigator", () => {
    expect(authConfig.appName).toBe("DataNavigator");
  });

  it("calls drizzleAdapter with the real auth db, sqlite provider, and schema", async () => {
    // The mock always returns { type: "mock-drizzle-adapter" } regardless of
    // input, so asserting on authConfig.database alone (as this test used to)
    // could never catch a wrong provider/schema/db being passed. Assert on the
    // actual call arguments instead — a real regression (wrong provider name,
    // missing schema, wrong db instance) fails this.
    //
    // auth.ts calls drizzleAdapter() once, at module-import time, and this repo's
    // global `clearMocks: true` wipes call history before every test body runs —
    // so the top-level import's call is never observable here. Reset modules and
    // re-import fresh within this test instead (same pattern the branch tests
    // below already use), so the call happens after this test's own mock state
    // is live.
    vi.resetModules();
    const { drizzleAdapter } = await import("@better-auth/drizzle-adapter");
    const { authDb } = await import("@/platform/auth/auth-database");
    const schema = await import("@/db/schema");

    await import("@/platform/auth/auth");

    expect(drizzleAdapter).toHaveBeenCalledWith(authDb, {
      provider: "sqlite",
      schema,
    });
  });

  it("enables email/password auth with autoSignIn true", () => {
    expect(authConfig.emailAndPassword.enabled).toBe(true);
    expect(authConfig.emailAndPassword.autoSignIn).toBe(true);
  });

  it("enforces a minimum password length that meets a real security floor", () => {
    // Independent invariant (NIST SP 800-63B's minimum), not copied from the
    // source literal: a future edit that weakens this to e.g. 4 fails here even
    // if the same person "helpfully" updates this number to match.
    expect(authConfig.emailAndPassword.minPasswordLength).toBeGreaterThanOrEqual(8);
  });

  it("registers exactly one plugin (nextCookies)", () => {
    expect(authConfig.plugins).toHaveLength(1);
    expect(authConfig.plugins[0]).toEqual({ name: "next-cookies-plugin" });
  });

  it("throws when BETTER_AUTH_SECRET is missing at load time", async () => {
    vi.resetModules();
    vi.stubEnv("BETTER_AUTH_SECRET", undefined as unknown as string);

    vi.doMock("@better-auth/drizzle-adapter", () => ({
      drizzleAdapter: vi.fn().mockReturnValue({ type: "mock-drizzle-adapter" }),
    }));
    vi.doMock("better-auth/next-js", () => ({
      nextCookies: vi.fn().mockReturnValue({ name: "next-cookies-plugin" }),
    }));
    vi.doMock("better-auth/minimal", () => ({
      betterAuth: vi.fn().mockImplementation((cfg: unknown) => ({
        $Infer: { Session: null },
        _cfg: cfg,
      })),
    }));
    vi.doMock("@/db/schema", () => ({
      user: { tableName: "user" },
      session: { tableName: "session" },
      account: { tableName: "account" },
      verification: { tableName: "verification" },
    }));
    vi.doMock("@/platform/auth/auth-database", () => ({
      authDb: { __isMock: true },
      authSqlite: { __isMock: true },
      authDatabasePath: "/mock/auth.db",
    }));

    await expect(import("@/platform/auth/auth")).rejects.toThrow(/BETTER_AUTH_SECRET/i);
  });

  it("uses the default baseURL when BETTER_AUTH_URL env var is not set at load time", () => {
    expect(authConfig.baseURL).toBe("http://localhost:3000");
  });

  it("enforces single-owner registration via databaseHooks.user.create.before", async () => {
    const hook = authConfig.databaseHooks?.user?.create?.before;
    expect(hook).toBeDefined();

    // When total is 0, hook succeeds
    mockSelect.mockReturnValueOnce({
      from: vi.fn().mockReturnValue({
        get: vi.fn().mockReturnValue({ total: 0 }),
      }),
    });
    await expect(hook!({} as any)).resolves.toBeUndefined();

    // When total > 0, hook throws APIError
    mockSelect.mockReturnValueOnce({
      from: vi.fn().mockReturnValue({
        get: vi.fn().mockReturnValue({ total: 1 }),
      }),
    });
    await expect(hook!({} as any)).rejects.toThrow(/Owner account already registered/);
  });
});

describe("auth.ts — auth export", () => {
  it("exports a truthy auth object created by betterAuth(authConfig)", () => {
    expect(auth).toBeTruthy();
  });

  // A test asserting `auth._cfg === authConfig` was removed here: with
  // `betterAuth` fully mocked to stash whatever it's given under `_cfg`, that
  // assertion only proved the mock does what the mock was told to do — it gave
  // no signal about whether the real betterAuth() call is wired correctly.
  // `toBeTruthy()` above already covers "auth.ts calls betterAuth(authConfig)
  // without throwing"; anything deeper (real session/password-policy
  // enforcement) needs an integration test against a real better-auth
  // instance, not a fully-mocked unit test.
});

// ---------------------------------------------------------------------------
// Test the ?? branches for secret and baseURL by resetting modules and
// re-importing with different env var values.
// ---------------------------------------------------------------------------
describe("auth.ts — secret branch: BETTER_AUTH_SECRET is set", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("uses BETTER_AUTH_SECRET from env when at least 32 characters", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "my-custom-secret-with-enough-characters-32");

    vi.doMock("@better-auth/drizzle-adapter", () => ({
      drizzleAdapter: vi.fn().mockReturnValue({}),
    }));
    vi.doMock("better-auth/next-js", () => ({
      nextCookies: vi.fn().mockReturnValue({}),
    }));
    vi.doMock("better-auth/minimal", () => ({
      betterAuth: vi.fn().mockReturnValue({ $Infer: { Session: null } }),
    }));
    vi.doMock("@/db/schema", () => ({ user: {} }));
    vi.doMock("@/platform/auth/auth-database", () => ({ authDb: {} }));

    const mod = await import("@/platform/auth/auth");
    expect(mod.authConfig.secret).toBe("my-custom-secret-with-enough-characters-32");
  });

  it("throws when BETTER_AUTH_SECRET is not set", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", undefined as unknown as string);

    vi.doMock("@better-auth/drizzle-adapter", () => ({
      drizzleAdapter: vi.fn().mockReturnValue({}),
    }));
    vi.doMock("better-auth/next-js", () => ({
      nextCookies: vi.fn().mockReturnValue({}),
    }));
    vi.doMock("better-auth/minimal", () => ({
      betterAuth: vi.fn().mockReturnValue({ $Infer: { Session: null } }),
    }));
    vi.doMock("@/db/schema", () => ({ user: {} }));
    vi.doMock("@/platform/auth/auth-database", () => ({ authDb: {} }));

    await expect(import("@/platform/auth/auth")).rejects.toThrow(/BETTER_AUTH_SECRET/i);
  });

  it("uses build-time placeholder secret during phase-production-build when secret is unset", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", undefined as unknown as string);
    vi.stubEnv("NEXT_PHASE", "phase-production-build");

    vi.doMock("@better-auth/drizzle-adapter", () => ({
      drizzleAdapter: vi.fn().mockReturnValue({}),
    }));
    vi.doMock("better-auth/next-js", () => ({
      nextCookies: vi.fn().mockReturnValue({}),
    }));
    vi.doMock("better-auth/minimal", () => ({
      betterAuth: vi.fn().mockImplementation((cfg) => ({ $Infer: { Session: null }, _cfg: cfg })),
    }));
    vi.doMock("@/db/schema", () => ({ user: {} }));
    vi.doMock("@/platform/auth/auth-database", () => ({ authDb: {} }));

    const mod = await import("@/platform/auth/auth");
    expect(mod.authConfig.secret.length).toBeGreaterThanOrEqual(32);
  });

  it("uses test placeholder secret during PLAYWRIGHT_TEST in non-production when secret is unset", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", undefined as unknown as string);
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("PLAYWRIGHT_TEST", "true");

    vi.doMock("@better-auth/drizzle-adapter", () => ({
      drizzleAdapter: vi.fn().mockReturnValue({}),
    }));
    vi.doMock("better-auth/next-js", () => ({
      nextCookies: vi.fn().mockReturnValue({}),
    }));
    vi.doMock("better-auth/minimal", () => ({
      betterAuth: vi.fn().mockImplementation((cfg) => ({ $Infer: { Session: null }, _cfg: cfg })),
    }));
    vi.doMock("@/db/schema", () => ({ user: {} }));
    vi.doMock("@/platform/auth/auth-database", () => ({ authDb: {} }));

    const mod = await import("@/platform/auth/auth");
    expect(mod.authConfig.secret.length).toBeGreaterThanOrEqual(32);
  });

  it("throws when PLAYWRIGHT_TEST is true but NODE_ENV is production and BETTER_AUTH_SECRET is unset", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", undefined as unknown as string);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PLAYWRIGHT_TEST", "true");

    vi.doMock("@better-auth/drizzle-adapter", () => ({
      drizzleAdapter: vi.fn().mockReturnValue({}),
    }));
    vi.doMock("better-auth/next-js", () => ({
      nextCookies: vi.fn().mockReturnValue({}),
    }));
    vi.doMock("better-auth/minimal", () => ({
      betterAuth: vi.fn().mockImplementation((cfg) => ({ $Infer: { Session: null }, _cfg: cfg })),
    }));
    vi.doMock("@/db/schema", () => ({ user: {} }));
    vi.doMock("@/platform/auth/auth-database", () => ({ authDb: {} }));

    await expect(import("@/platform/auth/auth")).rejects.toThrow(/BETTER_AUTH_SECRET/i);
  });
});

describe("auth.ts — baseURL branch: BETTER_AUTH_URL is set", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("uses BETTER_AUTH_URL from env when defined", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://auth.example.com");

    vi.doMock("@better-auth/drizzle-adapter", () => ({
      drizzleAdapter: vi.fn().mockReturnValue({}),
    }));
    vi.doMock("better-auth/next-js", () => ({
      nextCookies: vi.fn().mockReturnValue({}),
    }));
    vi.doMock("better-auth/minimal", () => ({
      betterAuth: vi.fn().mockReturnValue({ $Infer: { Session: null } }),
    }));
    vi.doMock("@/db/schema", () => ({ user: {} }));
    vi.doMock("@/platform/auth/auth-database", () => ({ authDb: {} }));

    const mod = await import("@/platform/auth/auth");
    expect(mod.authConfig.baseURL).toBe("https://auth.example.com");
  });

  it("falls back to http://localhost:3000 when BETTER_AUTH_URL is not set", async () => {
    vi.stubEnv("BETTER_AUTH_URL", undefined as unknown as string);

    vi.doMock("@better-auth/drizzle-adapter", () => ({
      drizzleAdapter: vi.fn().mockReturnValue({}),
    }));
    vi.doMock("better-auth/next-js", () => ({
      nextCookies: vi.fn().mockReturnValue({}),
    }));
    vi.doMock("better-auth/minimal", () => ({
      betterAuth: vi.fn().mockReturnValue({ $Infer: { Session: null } }),
    }));
    vi.doMock("@/db/schema", () => ({ user: {} }));
    vi.doMock("@/platform/auth/auth-database", () => ({ authDb: {} }));

    const mod = await import("@/platform/auth/auth");
    expect(mod.authConfig.baseURL).toBe("http://localhost:3000");
  });
});
