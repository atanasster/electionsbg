// Prebuild step: delete dist/ before vite emits a fresh build.
//
// The old build is DELETED, never kept. This script used to rename dist/ to
// dist.old-<timestamp> and delete that copy in a detached background process;
// Finder re-populating the folder with a .DS_Store mid-delete made the final
// rmdir fail, and a build that failed before postbuild's sweep left a multi-GB
// copy in the project. Now dist/ is removed synchronously, in place.
//
// fs.rmSync's maxRetries covers the macOS races (ENOTEMPTY when Finder or
// Spotlight writes into the tree mid-delete, EBUSY from a vite-preview handle):
// each retry re-walks the directory, so a file created during the delete is
// removed on the next pass. If it still cannot finish, the build fails here
// rather than writing into a half-deleted dist/.
//
// `--sweep` (end of postbuild) removes leftovers of the old scheme: dist.old-*
// folders in the project root and $TMPDIR/electionsbg-dist-trash.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PROJECT = path.resolve(".");
const DIST = path.join(PROJECT, "dist");
const RM_OPTS = { recursive: true, force: true, maxRetries: 50, retryDelay: 200 };

const legacy = () => {
  let entries = [];
  try {
    entries = fs.readdirSync(PROJECT).filter((e) => e.startsWith("dist.old-"));
  } catch {
    /* unreadable project root: nothing to sweep */
  }
  return [
    ...entries.map((e) => path.join(PROJECT, e)),
    path.join(os.tmpdir(), "electionsbg-dist-trash"),
  ];
};

if (!process.argv.includes("--sweep")) fs.rmSync(DIST, RM_OPTS);

for (const t of legacy()) {
  try {
    fs.rmSync(t, RM_OPTS);
  } catch (e) {
    process.stderr.write(`prebuild: could not remove ${t}: ${e.message}\n`);
  }
}
