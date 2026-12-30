// Industry and organization codes already used by the PAC import.
// The 5-character and 3-character codes are the OpenSecrets-style catcodes
// in import_pac_data.py and import_pac_data_house.py. Nothing was added.
//
// FEC organization_type (not committee_type) is the fallback when a catcode
// is missing. C is corporation, L is labor, M is membership, T is trade,
// V is cooperative, W is a corporation without capital stock.
// Only labor maps to an issue, because the import already treats labor as
// economic. The other organization types do not identify one issue, so
// those dollars stay unclassified.

"use strict";

const DIMENSIONS = [
  "economic",
  "healthcare",
  "climate",
  "criminal",
  "immigration",
  "foreign",
  "education",
  "freedom",
  "guns",
  "housing",
  "tech",
  "voting",
];

const CATCODE5_TO_DIMENSION = {
  E1100: "climate",
  E1110: "climate",
  E1120: "climate",
  E1140: "climate",
  E1150: "climate",
  E1160: "climate",
  E1200: "climate",
  E1210: "climate",
  E1500: "climate",
  E1510: "climate",
  E1520: "climate",
  E1600: "climate",
  E1610: "climate",
  E1620: "climate",
  H4300: "healthcare",
  H4400: "healthcare",
  H4500: "healthcare",
  H2100: "healthcare",
  H3700: "healthcare",
  D2000: "foreign",
  D3000: "foreign",
  D5000: "foreign",
  J6100: "guns",
  J6200: "guns",
  F2500: "economic",
  F2600: "economic",
  F2700: "economic",
  F1100: "economic",
  F2000: "economic",
  G7000: "criminal",
  H5100: "education",
  H5300: "education",
  C6000: "tech",
  C6200: "tech",
  C5120: "tech",
  C4100: "tech",
  C4300: "tech",
  B2000: "housing",
  F4600: "housing",
  F4100: "housing",
};

const CATCODE3_TO_DIMENSION = {
  F07: "economic",
  F03: "economic",
  F04: "economic",
  F05: "economic",
  F06: "economic",
  F09: "economic",
  F10: "economic",
  F11: "economic",
  F13: "economic",
  H01: "healthcare",
  H02: "healthcare",
  H03: "healthcare",
  H04: "healthcare",
  E01: "climate",
  E04: "climate",
  E08: "climate",
  E09: "climate",
  E10: "climate",
  E12: "climate",
  E07: "climate",
  D01: "foreign",
  D02: "foreign",
  D03: "foreign",
  W04: "education",
  W08: "education",
  Q12: "guns",
  Q13: "guns",
  C02: "housing",
  B12: "tech",
  B13: "tech",
  B09: "tech",
  B08: "tech",
  Q16: "voting",
  Z02: "voting",
  P01: "economic",
  P02: "economic",
  P03: "economic",
  P04: "economic",
  P05: "economic",
};

// FEC organization_type. null means the code is real but does not name one issue.
const ORG_TYPE_TO_DIMENSION = {
  C: null,
  L: "economic",
  M: null,
  T: null,
  V: null,
  W: null,
};

function mapCatcode(catcode) {
  if (!catcode) return null;
  const code = String(catcode).trim().toUpperCase();
  if (!code) return null;
  if (Object.prototype.hasOwnProperty.call(CATCODE5_TO_DIMENSION, code)) {
    return CATCODE5_TO_DIMENSION[code];
  }
  const prefix = code.slice(0, 3);
  if (Object.prototype.hasOwnProperty.call(CATCODE3_TO_DIMENSION, prefix)) {
    return CATCODE3_TO_DIMENSION[prefix];
  }
  return null;
}

function mapOrgType(orgType) {
  if (!orgType) return null;
  const code = String(orgType).trim().toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(ORG_TYPE_TO_DIMENSION, code)) return null;
  return ORG_TYPE_TO_DIMENSION[code];
}

function classifyDonation(row) {
  if (!row) return null;
  const name = String(row.pac_name || row.committeeName || "");
  if (/\bfor (senate|congress|house|president|governor)\b/i.test(name)) return null;
  if (/\bcpac\b/i.test(name)) return null;
  if (/\b(union pacific|more perfect union|in union usa)\b/i.test(name) && !mapCatcode(row.catcode)) return null;
  if (/\bapartment association\b/i.test(name)) return "housing";
  if (/\bcredit unions?\b/i.test(name)) return "economic";
  const fromCat = mapCatcode(row.catcode);
  if (fromCat) return fromCat;
  const existing = row.dimension ? String(row.dimension).trim().toLowerCase() : "";
  if (DIMENSIONS.includes(existing)) return existing;
  return mapOrgType(row.org_type || row.organization_type);
}

module.exports = {
  DIMENSIONS,
  CATCODE5_TO_DIMENSION,
  CATCODE3_TO_DIMENSION,
  ORG_TYPE_TO_DIMENSION,
  mapCatcode,
  mapOrgType,
  classifyDonation,
};
