// node scripts/test-groundline.js
// Groundline URL config and placement on landing, profile, nav, and footer.

const assert = require("assert");
const fs = require("fs");
const path = require("path");

if (!process.execArgv.includes("--disable-warning=MODULE_TYPELESS_PACKAGE_JSON")) {
  const { spawnSync } = require("child_process");
  const result = spawnSync(
    process.execPath,
    ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", __filename],
    { stdio: "inherit" }
  );
  process.exit(result.status ?? 1);
}

const root = path.join(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

async function main() {
  const groundline = await import("../lib/groundline.js");
  const previous = process.env.NEXT_PUBLIC_GROUNDLINE_URL;

  delete process.env.NEXT_PUBLIC_GROUNDLINE_URL;
  assert.strictEqual(groundline.groundlineHref(), groundline.DEFAULT_GROUNDLINE_URL);
  assert.strictEqual(groundline.DEFAULT_GROUNDLINE_URL, "https://groundline-civic.netlify.app");

  process.env.NEXT_PUBLIC_GROUNDLINE_URL = "https://groundline.example/";
  assert.strictEqual(groundline.groundlineHref(), "https://groundline.example");

  process.env.NEXT_PUBLIC_GROUNDLINE_URL = "javascript:alert(1)";
  assert.strictEqual(groundline.groundlineHref(), groundline.DEFAULT_GROUNDLINE_URL);

  if (previous === undefined) delete process.env.NEXT_PUBLIC_GROUNDLINE_URL;
  else process.env.NEXT_PUBLIC_GROUNDLINE_URL = previous;

  const helperSrc = read("lib/groundline.js");
  const ctaSrc = read("components/GroundlineCta.jsx");
  const heroSrc = read("components/HeroLanding.jsx");
  const indexSrc = read("pages/index.jsx");
  const profileSrc = read("pages/politician/[slug].jsx");
  const navSrc = read("components/Nav.jsx");
  const footerSrc = read("components/SiteFooter.jsx");

  assert.ok(helperSrc.includes("NEXT_PUBLIC_GROUNDLINE_URL"));
  assert.ok(helperSrc.includes("https://groundline-civic.netlify.app"));
  assert.ok(helperSrc.includes("Check your local ballot & call your reps"));
  assert.ok(helperSrc.includes('GROUNDLINE_CAPTION = "Groundline"'));
  assert.ok(ctaSrc.includes("GROUNDLINE_CTA_LABEL"));
  assert.ok(ctaSrc.includes("GROUNDLINE_CAPTION"));
  assert.ok(!ctaSrc.includes('target="_blank"'));
  assert.ok(!/\bcorrupt/i.test(ctaSrc));
  assert.ok(heroSrc.includes("GroundlineCta"));
  assert.ok(indexSrc.includes("HeroLanding"));
  assert.ok(profileSrc.includes("GroundlineCta"));
  assert.ok(navSrc.includes("groundlineHref"));
  assert.ok(navSrc.includes("Groundline"));
  assert.ok(footerSrc.includes("groundlineHref"));
  assert.ok(footerSrc.includes("Groundline"));
  assert.ok(!navSrc.includes('{ label: "Groundline"'));
  assert.ok(navSrc.includes('label: "Feed"'));
  assert.ok(navSrc.includes('label: "Explore"'));
  assert.ok(navSrc.includes('label: "Quiz"'));
  assert.ok(navSrc.includes('label: "Profile"'));

  console.log("groundline tests passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
