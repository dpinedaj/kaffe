import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, uploadProblem } from "./upload";

const EXTS = [".kpro", ".klog"];

describe("uploadProblem", () => {
  it("accepts kpro and klog files up to 2 MB, in any case", () => {
    expect(uploadProblem({ name: "a.kpro", size: 10 }, EXTS)).toBeNull();
    expect(uploadProblem({ name: "Roast.KLOG", size: MAX_UPLOAD_BYTES }, EXTS)).toBeNull();
  });
  it("rejects other types and big files with an i18n key", () => {
    expect(uploadProblem({ name: "a.csv", size: 10 }, EXTS)).toBe("coach.upload.badType");
    expect(uploadProblem({ name: "a.kpro.exe", size: 10 }, EXTS)).toBe("coach.upload.badType");
    expect(uploadProblem({ name: "a.klog", size: MAX_UPLOAD_BYTES + 1 }, EXTS)).toBe("coach.upload.tooBig");
  });
});
