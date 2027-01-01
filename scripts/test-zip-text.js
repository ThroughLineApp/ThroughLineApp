// node scripts/test-zip-text.js
// ZIP extraction must work without the system unzip program.

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { readZipText, readZipLines } = require("../lib/zipText");

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tl-zip-"));
  const source = path.join(dir, "cn.txt");
  const zipPath = path.join(dir, "cn.zip");
  fs.writeFileSync(source, "H8NJ03073|PALLONE\nS6NJ00001|BOOKER\n");
  execFileSync("zip", ["-j", zipPath, source]);

  const text = await readZipText(zipPath);
  assert.match(text, /PALLONE/);
  const lines = [];
  for await (const line of readZipLines(zipPath)) lines.push(line);
  assert.deepStrictEqual(lines.filter(Boolean), ["H8NJ03073|PALLONE", "S6NJ00001|BOOKER"]);

  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"));
  assert.ok(pkg.dependencies.yauzl, "yauzl must be a production dependency so Vercel bundles it");
  const nextConfig = fs.readFileSync(path.join(__dirname, "..", "next.config.mjs"), "utf8");
  assert.ok(nextConfig.includes("yauzl"));
  assert.ok(!fs.readFileSync(path.join(__dirname, "..", "lib", "syncLegislators.js"), "utf8").includes("unzip"));
  console.log("zip text tests passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
