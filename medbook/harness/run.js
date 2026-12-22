// Cổng "Done": kiểm luật của Constitution bằng máy. Không thêm dependency.
//   node harness/run.js            -> chạy mọi cổng (cần DATABASE_URL cho cổng test)
//   node harness/run.js --static   -> chỉ các cổng tĩnh
//   node harness/run.js --freeze   -> ghi lại dấu vân tay test cũ (chỉ khi con người duyệt)
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..");
const config = require("./config.json");
const lockFile = path.join(__dirname, "frozen-tests.lock.json");

const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const jsFiles = (dir) =>
  fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith(".js")).map((f) => `${dir}/${f}`);
// Chuẩn hóa CRLF để Windows và Linux cho cùng mã băm.
const hash = (file) => crypto.createHash("sha256").update(read(file).replace(/\r\n/g, "\n")).digest("hex");

function dependencyGate() {
  const deps = Object.keys(JSON.parse(read("package.json")).dependencies || {});
  return deps.filter((d) => !config.runtimeDependencies.includes(d)).map((d) => `dependency ngoài luật: ${d}`);
}

function layerGate() {
  const rules = [
    { dir: "src/routes", ban: /require\(["']\.\.\/(repositories|db)\//, why: "route không được gọi thẳng repository/db" },
    { dir: "src/services", ban: /require\(["']\.\/\w+(Service|Engine)["']\)/, why: "service không được gọi service" },
    { dir: "src/services", ban: /\b(req|res)\.(body|params|query|status|json)\b/, why: "service không được chạm HTTP" },
    { dir: "src/repositories", ban: /httpError|require\(["']\.\.\/services\//, why: "repository không quyết định HTTP/nghiệp vụ" },
  ];
  const errors = [];
  for (const rule of rules) {
    for (const file of jsFiles(rule.dir)) {
      if (rule.ban.test(read(file)) && !config.knownLayerDebt.includes(file)) errors.push(`${file}: ${rule.why}`);
    }
  }
  return errors;
}

function sqlGate() {
  // Trong repository, chỉ cho nội suy những mảnh SQL do code sinh ra, không phải dữ liệu người dùng.
  const allowed = /^(\s*(where|orderBy|NOTIFICATION_COLUMNS|PENDING_OFFER_NOT_EXISTS)\s*|params\.length|filters\.join\(" and "\))$/;
  const errors = [];
  for (const file of jsFiles("src/repositories")) {
    for (const match of read(file).matchAll(/\$\{([^}]+)\}/g)) {
      const safe = (config.safeSqlInterpolations || {})[file] || [];
      if (!allowed.test(match[1]) && !safe.includes(match[1])) errors.push(`${file}: nội suy chuỗi vào SQL \${${match[1]}}`);
    }
  }
  return errors;
}

function traceGate() {
  const errors = [];
  for (const { spec, tests } of config.specs) {
    const text = read(spec);
    const ids = new Set(text.match(/\b(AC-\d+\.\d+|[A-Z]{2}-BR-\d+)\b/g) || []);
    // Chỉ tính mã của chính spec này (luật kế thừa đã được test ở feature trước).
    const own = [...ids].filter((id) => new RegExp(`^\\| ${id.replace(".", "\\.")} \\|`, "m").test(text));
    const titles = tests
      .filter((t) => fs.existsSync(path.join(root, t)))
      .flatMap((t) => read(t).match(/^test\(\s*["`].*$/gm) || [])
      .join("\n");
    for (const id of own) {
      if (!new RegExp(`${id.replace(".", "\\.")}(?![\\d])`).test(titles)) errors.push(`${spec}: ${id} chưa có test trỏ về`);
    }
  }
  return errors;
}

function frozenGate() {
  const lock = JSON.parse(read("harness/frozen-tests.lock.json"));
  return config.frozenTests
    .filter((file) => hash(file) !== lock[file])
    .map((file) => `${file}: test của feature cũ bị sửa (cần con người duyệt)`);
}

function commandGate(args) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
  return result.status === 0 ? [] : [`lệnh thất bại: node ${args.join(" ")}`];
}

if (process.argv.includes("--freeze")) {
  const lock = Object.fromEntries(config.frozenTests.map((f) => [f, hash(f)]));
  fs.writeFileSync(lockFile, `${JSON.stringify(lock, null, 2)}\n`);
  console.log(`Đã khóa ${config.frozenTests.length} file test.`);
  process.exit(0);
}

const gates = [
  ["G1 Dependency (Constitution II)", dependencyGate],
  ["G2 Phân lớp (III)", layerGate],
  ["G3 SQL tham số hóa (IV)", sqlGate],
  ["G4 Test cũ không bị sửa (I)", frozenGate],
  ["G5 Truy vết AC/BR -> test (VI, VIII)", traceGate],
];
if (!process.argv.includes("--static")) {
  gates.push(["G6 Lint", () => commandGate(["node_modules/eslint/bin/eslint.js", "."])]);
  gates.push(["G7 Toàn bộ test", () => commandGate(["harness/run-tests.js"])]);
}

let failed = 0;
const summary = [];
for (const [name, gate] of gates) {
  const errors = gate();
  if (errors.length) failed += 1;
  summary.push(`${errors.length ? "FAIL" : "PASS"}  ${name}`, ...errors.map((e) => `      - ${e}`));
}
console.log(`\n===== HARNESS =====\n${summary.join("\n")}`);
process.exit(failed ? 1 : 0);
