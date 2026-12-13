import * as crdt from "@dn/collaboration/crdt";
import { describe, expect, it } from "vitest";

describe("collaboration migration compatibility", () => {
  it("writes a hub annotation exactly once", () => {
    const before = crdt.readAnnotations("compat-section").length;
    crdt.addAnnotation({ sectionId: "compat-section", text: "x", author: "a" });
    expect(crdt.readAnnotations("compat-section").length).toBe(before + 1);
  });
});
