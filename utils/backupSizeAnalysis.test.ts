import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("history backup size analyzer", () => {
  it("reports top-level byte shares without printing record contents", () => {
    const directory = mkdtempSync(join(tmpdir(), "history-backup-analysis-"));
    const backupPath = join(directory, "sample.json");
    const backup = {
      history: [{ title: "private history title", bvid: "BV1" }],
      historyEvents: [{ title: "private event title", bvid: "BV1", event_id: "event-1" }],
      ignoredInteractions: [],
    };
    writeFileSync(backupPath, JSON.stringify(backup, null, 2));

    try {
      const output = execFileSync(
        process.execPath,
        [resolve("scripts/analyze-history-backup.mjs"), backupPath],
        { encoding: "utf8" },
      );

      expect(output).toContain("紧凑 JSON");
      expect(output).toContain("historyEvents");
      expect(output).toContain("1 条");
      expect(output).not.toContain("private history title");
      expect(output).not.toContain("private event title");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
