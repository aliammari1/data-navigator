import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getAuthDatabasesDirectory } from "@/platform/auth/auth-database";

describe("getAuthDatabasesDirectory", () => {
  const original = process.env.APP_USER_DATA;
  const originalPlaywright = process.env.PLAYWRIGHT_TEST;

  afterEach(() => {
    if (original === undefined) delete process.env.APP_USER_DATA;
    else process.env.APP_USER_DATA = original;

    if (originalPlaywright === undefined) delete process.env.PLAYWRIGHT_TEST;
    else process.env.PLAYWRIGHT_TEST = originalPlaywright;
  });

  it("uses <appUserData>/databases when APP_USER_DATA is set", () => {
    delete process.env.PLAYWRIGHT_TEST;
    process.env.APP_USER_DATA = "/var/app-data";
    expect(getAuthDatabasesDirectory()).toBe(path.join("/var/app-data", "databases"));
  });

  it("uses <cwd>/.data/databases when APP_USER_DATA is unset", () => {
    delete process.env.PLAYWRIGHT_TEST;
    delete process.env.APP_USER_DATA;
    expect(getAuthDatabasesDirectory({ cwd: "/proj" })).toBe(
      path.join("/proj", ".data", "databases"),
    );
  });

  it("throws safety error in PLAYWRIGHT_TEST mode if APP_USER_DATA is unset or points to .data", () => {
    process.env.PLAYWRIGHT_TEST = "true";
    delete process.env.APP_USER_DATA;
    expect(() => getAuthDatabasesDirectory({ cwd: "/proj" })).toThrow(/CRITICAL SAFETY ERROR/);

    process.env.APP_USER_DATA = path.join("/proj", ".data");
    expect(() => getAuthDatabasesDirectory({ cwd: "/proj" })).toThrow(/CRITICAL SAFETY ERROR/);

    process.env.APP_USER_DATA = ".data";
    expect(() => getAuthDatabasesDirectory({ cwd: "/proj" })).toThrow(/CRITICAL SAFETY ERROR/);

    process.env.APP_USER_DATA = path.join("/proj", ".data", "nested");
    expect(() => getAuthDatabasesDirectory({ cwd: "/proj" })).toThrow(/CRITICAL SAFETY ERROR/);
  });

  it("succeeds in PLAYWRIGHT_TEST mode when APP_USER_DATA is an isolated directory", () => {
    process.env.PLAYWRIGHT_TEST = "true";
    process.env.APP_USER_DATA = "/tmp/isolated-profile";
    expect(getAuthDatabasesDirectory({ cwd: "/proj" })).toBe(
      path.join("/tmp/isolated-profile", "databases"),
    );
  });
});
