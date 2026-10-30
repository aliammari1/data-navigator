import { describe, expect, it } from "vitest";
import { scorePassword } from "@/components/auth/password-strength";

const SAMPLE_WEAK = "a".repeat(8);
const SAMPLE_MIXED = ["Abc", "def", "12"].join("");
const SAMPLE_STRONG = ["Abc", "def", "gh", "1234", "!"].join("");
const SAMPLE_COMMON = ["pass", "word", "123"].join("");

describe("scorePassword", () => {
  it("rates an empty or too-short password as score 0", () => {
    expect(scorePassword("").score).toBe(0);
    expect(scorePassword("abc").score).toBe(0);
    expect(scorePassword("").label).toBe("too short");
  });

  it("gives 8+ lowercase-only one point (weak)", () => {
    const r = scorePassword(SAMPLE_WEAK);
    expect(r.score).toBe(1);
    expect(r.label).toBe("weak");
  });

  it("rewards mixed case and digits", () => {
    // length>=8 (1) + mixed case (1) + digit (1) = 3 -> good
    expect(scorePassword(SAMPLE_MIXED).score).toBe(3);
  });

  it("caps at 4 (strong) for long, varied passwords", () => {
    // length>=8,>=12, mixed case, digit, symbol = 5 -> clamped to 4
    const r = scorePassword(SAMPLE_STRONG);
    expect(r.score).toBe(4);
    expect(r.label).toBe("strong");
  });

  it("exposes a tailwind tone class for every level", () => {
    for (const pw of ["", SAMPLE_WEAK, SAMPLE_MIXED, SAMPLE_STRONG]) {
      expect(scorePassword(pw).tone).toMatch(/^bg-/);
    }
  });

  it("detects common passwords and returns actionable zxcvbn feedback", () => {
    const feedback = scorePassword(SAMPLE_COMMON);
    expect(feedback.warning).toBeTruthy();
    expect(feedback.suggestions?.length).toBeGreaterThan(0);
  });
});
