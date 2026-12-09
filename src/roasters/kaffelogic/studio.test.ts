import { describe, expect, it } from "vitest";
import { classifyKaffelogicPath } from "./index";
import { parseOperationalStatus, parseStudioConfig } from "./studio";

describe("parseStudioConfig", () => {
  it("parses key:value lines, keeping colons in values", () => {
    const c = parseStudioConfig("sync_folder:C:\\Sync\\Kaffe\nlast_connect_serial_num:ABC123\nversion:9.9.9\nworking_directory:/tmp/w\nnoise\n");
    expect(c.syncFolder).toBe("C:\\Sync\\Kaffe");
    expect(c.serial).toBe("ABC123");
    expect(c.version).toBe("9.9.9");
    expect(c.workingDirectory).toBe("/tmp/w");
    expect(c.raw.noise).toBeUndefined();
  });
  it("tolerates empty input", () => {
    expect(parseStudioConfig("").syncFolder).toBeUndefined();
  });
});

describe("parseOperationalStatus", () => {
  it("converts numeric strings and keeps others", () => {
    expect(parseOperationalStatus('{"stage":"0","level":"3.000000","default_profile":"x.kpro"}')).toEqual({
      stage: 0,
      level: 3,
      default_profile: "x.kpro",
    });
  });
  it("returns {} for bad json", () => {
    expect(parseOperationalStatus("{oops")).toEqual({});
  });
});

describe("classifyKaffelogicPath", () => {
  it("classifies", () => {
    expect(classifyKaffelogicPath("roast-profiles/a.kpro")).toBe("profile");
    expect(classifyKaffelogicPath("roast-logs-archive/a.klog")).toBe("log");
    expect(classifyKaffelogicPath(".operational_status.json")).toBe("status");
    expect(classifyKaffelogicPath("roast-profiles/.sync_base")).toBe("ignore");
  });
});
