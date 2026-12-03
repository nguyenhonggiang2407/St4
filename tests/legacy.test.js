import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

for (const manifest of [
  "legacy/source-manifest.json",
  "legacy/accessible-search-manifest.json",
]) {
  test(`historical source remains byte-exact: ${manifest}`, async () => {
    const record = JSON.parse(await readFile(manifest, "utf8"));
    for (const entry of record.files) {
      const bytes = await readFile(entry.preserved);
      assert.equal(
        createHash("sha256").update(bytes).digest("hex"),
        entry.sha256,
      );
      assert.equal(
        execFileSync("git", ["hash-object", "--stdin"], {
          input: bytes,
          encoding: "utf8",
        }).trim(),
        entry.gitBlob,
      );
    }
  });
}
