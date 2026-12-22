// Chạy toàn bộ test trên mọi hệ điều hành (Windows không tự mở rộng tests/*.test.js).
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..");
const files = fs
  .readdirSync(path.join(root, "tests"))
  .filter((f) => f.endsWith(".test.js"))
  .sort()
  .map((f) => path.join("tests", f));

// Node 20 cần cờ này để import public/js/*.js (ES module) trong test giao diện.
const flags = process.versions.node.startsWith("20.") ? ["--experimental-detect-module"] : [];
const result = spawnSync(process.execPath, [...flags, "--test", "--test-concurrency=1", ...files], {
  cwd: root,
  stdio: "inherit",
});
process.exit(result.status ?? 1);
