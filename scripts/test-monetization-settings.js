// node scripts/test-monetization-settings.js
// Monetization copy, default opt-in, and Stripe Payment Link checks. No database.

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

const settings = require("../lib/monetizationSettings");

const root = path.join(__dirname, "..");
const FILES = [
  "lib/monetizationSettings.js",
  "components/CivicInsightsSettings.jsx",
  "components/SupportThroughline.jsx",
  "components/SiteFooter.jsx",
  "pages/support.jsx",
  "supabase/migrations/20261217231100_add_share_anonymized_insights.sql",
];

const FORBIDDEN = [
  /help make the app better/i,
  /product improvement/i,
  /improve the app/i,
  /tax-deductible/i,
  /\bdemocrats?\b/i,
  /\brepublicans?\b/i,
  /\bliberals?\b/i,
  /\bconservatives?\b/i,
  /\bprogressives?\b/i,
  /\bleft-wing\b/i,
  /\bright-wing\b/i,
  /\bmaga\b/i,
  /\bpartisan\b/i,
  /\bthe left\b/i,
  /\bthe right\b/i,
  /\bgop\b/i,
];

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function withEnv(value, fn) {
  const key = "NEXT_PUBLIC_STRIPE_SUPPORT_URL";
  const had = Object.prototype.hasOwnProperty.call(process.env, key);
  const prev = process.env[key];
  try {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
    return fn();
  } finally {
    if (had) process.env[key] = prev;
    else delete process.env[key];
  }
}

function defaultState() {
  assert.strictEqual(settings.DEFAULT_SHARE_ANONYMIZED_INSIGHTS, false);
  assert.strictEqual(settings.readShareAnonymizedInsights(null), false);
  assert.strictEqual(settings.readShareAnonymizedInsights(undefined), false);
  assert.strictEqual(settings.readShareAnonymizedInsights({}), false);
  assert.strictEqual(settings.readShareAnonymizedInsights({ share_anonymized_insights: null }), false);
  assert.strictEqual(settings.readShareAnonymizedInsights({ share_anonymized_insights: false }), false);
  assert.strictEqual(settings.readShareAnonymizedInsights({ share_anonymized_insights: "true" }), false);
  assert.strictEqual(settings.readShareAnonymizedInsights({ share_anonymized_insights: 1 }), false);
  assert.strictEqual(settings.readShareAnonymizedInsights({ share_anonymized_insights: true }), true);

  const off = settings.insightsPreferencePayload(false, new Date("2026-12-17T00:00:00.000Z"));
  assert.strictEqual(off.share_anonymized_insights, false);
  assert.strictEqual(off.share_anonymized_insights_updated_at, "2026-12-17T00:00:00.000Z");
  const on = settings.insightsPreferencePayload("yes", new Date("2026-12-17T00:00:00.000Z"));
  assert.strictEqual(on.share_anonymized_insights, false);

  const sql = read("supabase/migrations/20261217231100_add_share_anonymized_insights.sql");
  assert.match(sql, /add column if not exists share_anonymized_insights boolean not null default false/i);
  assert.match(sql, /add column if not exists share_anonymized_insights_updated_at timestamptz/i);
  assert.doesNotMatch(sql, /\bdrop\s+(table|column)\b/i);
  assert.doesNotMatch(sql, /\bdelete\s+from\b/i);
  assert.doesNotMatch(sql, /\btruncate\b/i);
}

function copyGuardrails() {
  const copy = settings.USER_FACING_COPY.join("\n");
  assert.match(copy, /anonymized/i);
  assert.match(copy, /aggregated/i);
  assert.match(copy, /helps fund Throughline/);
  assert.match(copy, /off by default/i);
  assert.match(copy, /turn it off anytime/i);
  assert.match(copy, /never share your name, email, individual profile/i);
  assert.match(copy, /never sold to ad-tech brokers/i);
  assert.match(copy, /issue alignment and topic trends by state or district/i);
  assert.strictEqual(settings.SUPPORT_LABEL, "Support Throughline");
  assert.match(copy, /Keeping this off is completely fine/);
  assert.strictEqual(settings.SUPPORT_UNAVAILABLE, "Support links are coming soon.");

  const sources = FILES.map(read).join("\n");
  const profile = read("pages/profile.jsx");
  const app = read("pages/_app.js");
  const blob = `${copy}\n${sources}`;
  for (const pattern of FORBIDDEN) {
    assert.strictEqual(pattern.test(blob), false, `forbidden copy matched ${pattern}`);
  }

  assert.match(read("components/CivicInsightsSettings.jsx"), /settings\.INSIGHTS_BODY/);
  assert.match(read("components/CivicInsightsSettings.jsx"), /settings\.INSIGHTS_NEVER/);
  assert.match(read("components/CivicInsightsSettings.jsx"), /readShareAnonymizedInsights/);
  assert.match(profile, /CivicInsightsSettings/);
  assert.match(app, /SiteFooter/);

  const support = read("components/SupportThroughline.jsx");
  assert.match(support, /href="\/support"/);
  assert.match(support, /SUPPORT_LABEL/);
  assert.doesNotMatch(support, /buy\.stripe\.com/);
  assert.doesNotMatch(support, /href=["']#["']/);
  assert.doesNotMatch(sources, /href=["']#["']/);
  const page = read("pages/support.jsx");
  assert.match(page, /stripeSupportHref/);
  assert.match(page, /thanks/);
  assert.match(page, /Groundline/);
  assert.match(page, /browser Back button/);
  assert.match(read("components/SiteFooter.jsx"), /SupportThroughline/);
}

function stripeUrls() {
  const accepted = [
    "https://buy.stripe.com/14k5nL2xYabcDE",
    "https://buy.stripe.com/test_aE1bCd",
    "https://donate.stripe.com/28oabcXYZ",
    "  https://buy.stripe.com/test_aE1bCd  ",
    '"https://buy.stripe.com/test_aE1bCd"',
    "https://buy.stripe.com/test_aE1bCd?locale=en",
  ];
  for (const value of accepted) {
    const href = settings.resolveStripeSupportUrl(value);
    assert.ok(href && href.startsWith("https://"), `expected to accept ${value}`);
    assert.match(href, /^https:\/\/(buy|donate)\.stripe\.com\/.+/);
  }

  const rejected = [
    undefined,
    null,
    "",
    "   ",
    "not a url",
    "http://buy.stripe.com/test_aE1bCd",
    "javascript:alert(1)",
    "https://evil.example/buy.stripe.com/test_aE1bCd",
    "https://buy.stripe.com.evil.example/test_aE1bCd",
    "https://checkout.stripe.com/c/pay/cs_test_123",
    "https://stripe.com/pay/test_aE1bCd",
    "https://buy.stripe.com",
    "https://buy.stripe.com/",
    "https://user:pass@buy.stripe.com/test_aE1bCd",
    "https://buy.stripe.com:444/test_aE1bCd",
    "//buy.stripe.com/test_aE1bCd",
    "mailto:support@stripe.com",
  ];
  for (const value of rejected) {
    assert.strictEqual(settings.resolveStripeSupportUrl(value), null, `expected to reject ${value}`);
  }

  withEnv(undefined, () => {
    assert.strictEqual(settings.stripeSupportHref(), null);
  });
  withEnv("", () => {
    assert.strictEqual(settings.stripeSupportHref(), null);
  });
  withEnv("http://buy.stripe.com/test_aE1bCd", () => {
    assert.strictEqual(settings.stripeSupportHref(), null);
  });
  withEnv("https://buy.stripe.com/test_aE1bCd", () => {
    assert.strictEqual(
      settings.stripeSupportHref(),
      "https://buy.stripe.com/test_aE1bCd"
    );
  });
}

function missingColumn() {
  assert.strictEqual(settings.isInsightsColumnMissing(null), false);
  assert.strictEqual(settings.isInsightsColumnMissing({ message: "fetch failed" }), false);
  assert.strictEqual(
    settings.isInsightsColumnMissing({
      code: "42703",
      message: "column profiles.zip_code does not exist",
    }),
    false
  );
  assert.strictEqual(
    settings.isInsightsColumnMissing({
      code: "PGRST204",
      message: "Could not find the 'share_anonymized_insights' column of 'profiles' in the schema cache",
    }),
    true
  );
  assert.strictEqual(
    settings.isInsightsColumnMissing({
      code: "42703",
      message: "column profiles.share_anonymized_insights_updated_at does not exist",
    }),
    true
  );
}

function main() {
  defaultState();
  copyGuardrails();
  stripeUrls();
  missingColumn();
  console.log("monetization settings tests passed");
}

main();
