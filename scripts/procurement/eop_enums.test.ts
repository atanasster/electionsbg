import { describe, test, expect } from "vitest";
import { publicationFormType, PUBLICATION_FORM_TYPE } from "./eop_enums";

describe("publicationFormType", () => {
  // The register sends a NUMBER. The loader kept the field only when it was a
  // string, so form_type was NULL on all 216,618 notices until this existed.
  test("maps the register's numeric code to its form name", () => {
    expect(publicationFormType(32)).toBe(
      "BG05DecisionForStartingATenderingProcedure",
    );
    expect(publicationFormType(2)).toBe("F02ContractNotice");
    expect(publicationFormType(80)).toBe("E1");
  });

  test("an unknown code stays visible rather than reading as no form", () => {
    expect(publicationFormType(999)).toBe("code:999");
  });

  test("0, junk and absence are null", () => {
    for (const v of [0, -1, 1.5, null, undefined, {}, ""])
      expect(publicationFormType(v)).toBeNull();
  });

  test("the map is the bundle's 82 non-None members, densely numbered", () => {
    const keys = Object.keys(PUBLICATION_FORM_TYPE).map(Number);
    expect(keys.length).toBe(82);
    expect(Math.min(...keys)).toBe(1);
    expect(Math.max(...keys)).toBe(82);
  });
});
