import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getAuthDatabasesDirectory } from "@/platform/auth/auth-database";

describe("getAuthDatabasesDirectory", () => {
  const original = process.env.APP_USER_DATA;

  afterEach(() => {
    if (original === undefined) delete process.env.APP_USER_DATA;
    else process.env.APP_USER_DATA = original;
  });

  it("uses <appUserData>/databases when APP_USER_DATA is set", () => {
    process.env.APP_USER_DATA = "/var/app-data";
    expect(getAuthDatabasesDirectory()).toBe(path.join("/var/app-data", "databases"));
  });

  it("uses <cwd>/.data/databases when APP_USER_DATA is unset", () => {
    delete process.env.APP_USER_DATA;
    expect(getAuthDatabasesDirectory({ cwd: "/proj" })).toBe(
      path.join("/proj", ".data", "databases"),
    );
  });
});
