// A mapped display name is used only when it is reviewed or it passes this check.
// Names that fail fall back to master's formatter.

"use strict";

const WRONG = [
  /\bAca\b/,
  /\bDavita\b/,
  /\bDoordash\b/,
  /\bConocophillips\b/,
  /\bNetjets\b/,
  /\bBasf\b/,
  /\bIex\b/,
  /\bFico\b/,
  /\bDga\b/,
  /\bPricewaterhousecoopers\b/,
  /\bIbat\b/,
  /\bMR\./,
  /\bDR\./,
  /a\/K\/a/,
  /a\.K\.A\./,
  /\bASSOC\b/,
  /O'[a-z]/,
];

function letters(value) {
  return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function passesDisplayCheck(raw, display) {
  const source = String(raw || "");
  const shown = String(display || "");
  if (!source || !shown) return false;
  if (letters(source) !== letters(shown)) return false;
  return !WRONG.some((pattern) => pattern.test(shown));
}

function correctDisplayName(name) {
  return String(name || "")
    .replace(/\bDavita\b/g, "DaVita")
    .replace(/\bDoordash\b/g, "DoorDash")
    .replace(/\bConocophillips\b/g, "ConocoPhillips")
    .replace(/\bNetjets\b/g, "NetJets")
    .replace(/\bBasf\b/g, "BASF")
    .replace(/\bIex\b/g, "IEX")
    .replace(/\bFico\b/g, "FICO")
    .replace(/\bDga\b/g, "DGA")
    .replace(/\bPricewaterhousecoopers\b/g, "PricewaterhouseCoopers")
    .replace(/\bPwc\b/g, "PwC")
    .replace(/\bIbat\b/g, "IBAT")
    .replace(/\bAca\b/g, "ACA")
    .replace(/\bMR\./g, "Mr.")
    .replace(/\bDR\./g, "Dr.")
    .replace(/a\/K\/a/g, "a/k/a")
    .replace(/a\.K\.A\./g, "a.k.a.")
    .replace(/\bASSOC\b/g, "Assoc")
    .replace(/\bMc([a-z])/g, (_, letter) => `Mc${letter.toUpperCase()}`)
    .replace(/\bO'([a-z])/g, (_, letter) => `O'${letter.toUpperCase()}`);
}

module.exports = { letters, passesDisplayCheck, correctDisplayName };
