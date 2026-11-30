import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { DEFAULT_MODEL_ID, MODELS, modelById } from "./models";
describe("public model boundary", () => {
  it("matches the server allowlist", () => {
    const { MODEL } = createRequire(import.meta.url)(
      "../../functions/llm_security.js",
    );
    expect(DEFAULT_MODEL_ID).toBe(MODEL);
  });
  it("exposes exactly one hosted model", () => {
    expect(MODELS).toHaveLength(1);
    expect(MODELS[0].runtime).toBe("cloud");
    expect(modelById("functiongemma-270m-it-q4f32_1-MLC")).toBeUndefined();
  });
});
