import { describe, expect, it } from "vitest";
import {
  readSessionTokenFromCookieStore,
  sessionTokenFromCookieValue,
} from "@/platform/auth/resolve-dashboard-session";

describe("resolve-dashboard-session helpers", () => {
  it("extracts token before a signature suffix", () => {
    expect(sessionTokenFromCookieValue("abc123.sig")).toBe("abc123");
  });

  it("returns null for empty cookie", () => {
    expect(sessionTokenFromCookieValue(undefined)).toBeNull();
    expect(sessionTokenFromCookieValue("")).toBeNull();
  });

  it("reads the first present session cookie", () => {
    const token = readSessionTokenFromCookieStore((name) => {
      if (name === "better-auth.session_token") return { value: "tok1" };
      return undefined;
    });
    expect(token).toBe("tok1");
  });
});
