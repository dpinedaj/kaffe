import { describe, expect, it } from "vitest";
import { ACAIA_SERVICE } from "./acaia";
import { DIFLUID_SERVICE, DIFLUID_SERVICE_TI } from "./difluid";
import { allServices, PROTOCOLS, protocolForName, protocolForServices, requestFilters } from "./protocols";

describe("driver selection", () => {
  it.each([
    ["BOOKOO Themis", "bookoo"],
    ["Decent Scale", "decent"],
    ["ACAIA-L123", "acaia"],
    ["PYXIS-123", "acaia"],
    ["LUNAR-123", "acaia"],
    ["PROCHBT001", "acaia"],
    ["BARW270-1", "acaia"],
    ["FELICITA ARC", "felicita"],
    ["Mb Ti 123456", "difluid"],
  ])("%s -> %s", (name, kind) => {
    expect(protocolForName(name)?.kind).toBe(kind);
  });
  it("is case-insensitive and null for unknown names", () => {
    expect(protocolForName("felicita arc")?.kind).toBe("felicita");
    expect(protocolForName("My Keyboard")).toBeNull();
    expect(protocolForName(undefined)).toBeNull();
  });
  it("falls back to the primary service", () => {
    expect(protocolForServices([DIFLUID_SERVICE_TI.toUpperCase()])?.kind).toBe("difluid");
    expect(protocolForServices([ACAIA_SERVICE])?.kind).toBe("acaia");
    expect(protocolForServices(["0000180f-0000-1000-8000-00805f9b34fb"])).toBeNull();
  });
  it("chooser filters cover every prefix and service; optionalServices lists every service", () => {
    const f = requestFilters();
    for (const p of PROTOCOLS) for (const n of p.namePrefixes) expect(f).toContainEqual({ namePrefix: n });
    expect(f).toContainEqual({ services: [DIFLUID_SERVICE] });
    const s = allServices();
    for (const p of PROTOCOLS) for (const x of p.services) expect(s).toContain(x);
  });
  it("only BOOKOO is marked confirmed", () => {
    expect(PROTOCOLS.filter((p) => p.confirmed).map((p) => p.kind)).toEqual(["bookoo"]);
  });
});
