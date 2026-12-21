// Admin gate for dispute review. Fail closed unless a configured secret
// matches, or a local preview flag is set for layout screenshots.

"use strict";

const crypto = require("crypto");

function timingSafeEqualString(a, b) {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function requestToken(req) {
  const header = req.headers?.authorization || "";
  if (header.startsWith("Bearer ")) return header.slice(7).trim();
  const adminHeader = req.headers?.["x-admin-secret"];
  if (typeof adminHeader === "string" && adminHeader.trim()) return adminHeader.trim();
  if (typeof req.query?.admin_secret === "string") return req.query.admin_secret.trim();
  return "";
}

function previewAllowed(req) {
  const previewFlag = process.env.ADMIN_PREVIEW === "1" || process.env.NODE_ENV !== "production";
  if (!previewFlag) return false;
  const queryPreview = req?.query?.preview === "1" || req?.query?.preview === "admin";
  const headerPreview = req?.headers?.["x-admin-preview"] === "1";
  return Boolean(queryPreview || headerPreview);
}

function isAdminRequest(req) {
  if (previewAllowed(req)) return { ok: true, preview: true };
  const secret = process.env.ADMIN_SECRET;
  if (!secret) return { ok: false, preview: false };
  const token = requestToken(req);
  if (!token) return { ok: false, preview: false };
  return { ok: timingSafeEqualString(token, secret), preview: false };
}

module.exports = {
  isAdminRequest,
  previewAllowed,
  requestToken,
};
