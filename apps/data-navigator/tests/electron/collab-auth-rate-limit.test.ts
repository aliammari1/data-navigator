import { afterEach, describe, expect, it } from "vitest";
import {
  collabAuthRateLimitExceeded,
  recordCollabAuthFailure,
  resetCollabAuthRateLimit,
} from "../../electron/collab-auth-rate-limit";

describe("collab auth rate limit", () => {
  afterEach(() => {
    resetCollabAuthRateLimit();
  });

  it("allows bursts below the threshold", () => {
    for (let i = 0; i < 10; i += 1) {
      recordCollabAuthFailure();
    }
    expect(collabAuthRateLimitExceeded()).toBe(false);
  });

  it("trips after sustained failures", () => {
    for (let i = 0; i < 40; i += 1) {
      recordCollabAuthFailure();
    }
    expect(collabAuthRateLimitExceeded()).toBe(true);
  });
});
