import { tableFromIPC } from "@uwdata/flechette";
import { describe, expect, test } from "vitest";
import { encodeColumnsToArrowIPC } from "../../electron/duckdb-arrow";

describe("encodeColumnsToArrowIPC", () => {
  test("round-trips scalars, safe bigints, large bigints, complex values and empty results", () => {
    const date = new Date("2026-01-02T03:04:05.000Z");
    const decoded = tableFromIPC(
      encodeColumnsToArrowIPC({
        text: ["a", null],
        safe: [1, 2],
        large: [1n, 2n ** 60n],
        when: [date, null],
        nested: [{ a: 1n }, null],
      }),
      { useBigInt: true },
    ).toColumns();
    expect({
      text: [...decoded.text],
      safe: [...decoded.safe],
      large: [...decoded.large],
      when: [...decoded.when],
      nested: [...decoded.nested],
      empty: tableFromIPC(encodeColumnsToArrowIPC({})).numRows,
    }).toEqual({
      text: ["a", null],
      safe: [1, 2],
      large: [1n, 2n ** 60n],
      when: [date.getTime(), null],
      nested: ['{"a":"1"}', null],
      empty: 0,
    });
  });
});
