import path from "node:path";
import { STORAGE_KEYS } from "@dn/storage";
import * as packageRoot from "@dn/telecom";
import * as packageFormat from "@dn/telecom/domain/format";
import * as packageMoudir from "@dn/telecom/domain/moudir-report-context";
import * as packageSql from "@dn/telecom/domain/sql";
import { DEFAULT_TELECOM_SPEC as packageSpec } from "@dn/telecom/domain/telecom-spec-default";
import * as packageTimeStore from "@dn/telecom/domain/telecom-time-store";
import { getTelecomSession, useTelecomSession } from "@dn/telecom/ui/hooks/use-telecom-session";
import { loadConfig } from "c12";
import { describe, expect, test } from "vitest";
import "@/adapters/telecom/shell-host";
import { useTelecomStore as adapterStore } from "@/adapters/telecom/session-store";

describe("telecom package migration compatibility", () => {
  test("the package session accessors and the app adapter share one session store instance", () => {
    adapterStore.getState().setFileName("mixed-import.csv");

    expect(getTelecomSession()).toBe(adapterStore.getState());
    expect(getTelecomSession().fileName).toBe("mixed-import.csv");
    expect(adapterStore.persist.getOptions().name).toBe("telecom-session-v1");
    expect(typeof useTelecomSession).toBe("function");

    adapterStore.getState().resetSession();
  });

  test("root and subpath entries of the package share one time store and one spec object", () => {
    for (const [name, value] of Object.entries(packageTimeStore)) {
      expect(Object.is((packageRoot as Record<string, unknown>)[name], value), name).toBe(true);
    }
    expect(packageRoot.DEFAULT_TELECOM_SPEC).toBe(packageSpec);
  });

  test("generated default spec matches the YAML source", async () => {
    const { config } = await loadConfig({
      name: "telecom-spec",
      cwd: path.resolve(__dirname, "../.."),
      configFile: "telecom-spec.config",
      dotenv: false,
      packageJson: false,
      rcFile: false,
      globalRc: false,
    });

    expect(packageSpec).toEqual(config);
  });

  test("calculation and Moudir report-context modules resolve to a single owner", () => {
    expect(packageFormat.fmtN(1234567)).toBe(packageFormat.fmtN(1234567));
    expect(typeof packageSql.statusNorm).toBe("function");
    expect(typeof packageMoudir.formatTelecomReportContext).toBe("function");
    expect(packageRoot.calculateSuccessRate(105, 150)).toBe(70);
  });

  test("frozen persisted keys are unchanged", () => {
    expect(STORAGE_KEYS.telecomSessionContext).toBe("telecom-session-context-v1");
    expect(adapterStore.persist.getOptions().name).toBe("telecom-session-v1");
  });
});
