import { describe, expect, it } from "vitest";
import { getNavBreadcrumbs } from "@/features/dashboard-shell/nav/nav-breadcrumbs";

describe("getNavBreadcrumbs", () => {
  it("resolves telecom report history route matching sidebar", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/telecom-report/history");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0].label).toBe("Rapport");
    expect(crumbs[0].href).toBe("/dashboard/telecom-report/overview");
    expect(crumbs[1].label).toBe("Historique");
    expect(crumbs[1].href).toBe("/dashboard/telecom-report/history");
    expect(crumbs[1].icon).toBeDefined();
  });

  it("resolves telecom report overview route", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/telecom-report/overview");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0].label).toBe("Rapport");
    expect(crumbs[1].label).toBe("Vue d'ensemble");
    expect(crumbs[1].href).toBe("/dashboard/telecom-report/overview");
  });

  it("resolves bare /dashboard/telecom-report route to overview", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/telecom-report");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0].label).toBe("Rapport");
    expect(crumbs[1].label).toBe("Vue d'ensemble");
  });

  it("resolves canals route", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/telecom-report/canals");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0].label).toBe("Rapport");
    expect(crumbs[1].label).toBe("Canaux");
  });

  it("resolves analysis route", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/telecom-report/analysis");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0].label).toBe("Rapport");
    expect(crumbs[1].label).toBe("Analyse");
  });

  it("resolves raw data grid route", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/telecom-report/grid");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0].label).toBe("Rapport");
    expect(crumbs[1].label).toBe("Données brutes");
  });

  it("resolves period route", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/telecom-report/period");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0].label).toBe("Rapport");
    expect(crumbs[1].label).toBe("Période");
  });

  it("resolves config route", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/telecom-report/config");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0].label).toBe("Rapport");
    expect(crumbs[1].label).toBe("Configuration");
  });

  it("resolves moudir AI assistant route with badge", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/moudir");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0].label).toBe("Intelligence");
    expect(crumbs[1].label).toBe("Moudir");
    expect(crumbs[1].badge).toBe("IA");
  });

  it("resolves upload route", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/upload");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0].label).toBe("Données");
    expect(crumbs[1].label).toBe("Importer");
  });

  it("resolves folders catalogue route", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/folders");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0].label).toBe("Données");
    expect(crumbs[1].label).toBe("Catalogue");
  });

  it("resolves collaborative workspace route", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/collaborative");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0].label).toBe("Sorties");
    expect(crumbs[1].label).toBe("Collaboration");
  });

  it("resolves settings route from footer", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/settings");
    expect(crumbs).toHaveLength(1);
    expect(crumbs[0].label).toBe("Paramètres");
    expect(crumbs[0].href).toBe("/dashboard/settings");
  });

  it("resolves bare /dashboard route to Mode bureau", () => {
    const crumbs = getNavBreadcrumbs("/dashboard");
    expect(crumbs).toHaveLength(1);
    expect(crumbs[0].label).toBe("Mode bureau");
    expect(crumbs[0].href).toBe("/dashboard");
  });

  it("resolves sub-folder routes cleanly", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/folders/reports-2026");
    expect(crumbs).toHaveLength(3);
    expect(crumbs[0].label).toBe("Données");
    expect(crumbs[1].label).toBe("Catalogue");
    expect(crumbs[2].label).toBe("reports 2026");
  });

  it("handles document export routes", () => {
    const crumbs = getNavBreadcrumbs("/dashboard/document/doc-123");
    expect(crumbs).toHaveLength(3);
    expect(crumbs[0].label).toBe("Données");
    expect(crumbs[1].label).toBe("Catalogue");
    expect(crumbs[2].label).toBe("Document");
  });
});
