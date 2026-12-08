import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { poolKey, WAYBACK_KEY, WAYBACK_MUNIS } from "./pool_keys";

const COUNCIL = path.resolve(__dirname, "..");

describe("council pool keys", () => {
  it("WAYBACK_MUNIS is exactly the municipalities whose parser imports lib/wayback", () => {
    const scrape = fs.readFileSync(path.join(COUNCIL, "scrape.ts"), "utf8");
    // import { scrapeX } from "./parsers/file";
    const fileOf = new Map<string, string>();
    for (const m of scrape.matchAll(
      /import \{ (scrape\w+) \} from "\.\/parsers\/([\w-]+)";/g,
    ))
      fileOf.set(m[1], m[2]);
    // KEY: scrapeX, inside DISPATCHERS
    const block = scrape.slice(scrape.indexOf("const DISPATCHERS"));
    const body = block.slice(0, block.indexOf("};"));
    const viaWayback = new Set<string>();
    for (const m of body.matchAll(/^\s*(\w+): (scrape\w+),/gm)) {
      const file = fileOf.get(m[2]);
      expect(file, `${m[2]} has no parser import`).toBeTruthy();
      const src = fs.readFileSync(
        path.join(COUNCIL, "parsers", `${file}.ts`),
        "utf8",
      );
      if (/from "\.\.\/lib\/wayback"/.test(src)) viaWayback.add(m[1]);
    }
    expect(viaWayback.size).toBeGreaterThan(0);
    expect([...viaWayback].sort()).toEqual([...WAYBACK_MUNIS].sort());
  });

  it("keys a Wayback município on the archive, others on their own host", () => {
    expect(poolKey("SZR12", "https://obs.kazanlak.bg/")).toBe(WAYBACK_KEY);
    expect(poolKey("VTR01", "https://www.veliko-tarnovo.bg/x")).toBe(
      "www.veliko-tarnovo.bg",
    );
    expect(poolKey("XYZ01", undefined)).toBe("muni:XYZ01");
  });
});
