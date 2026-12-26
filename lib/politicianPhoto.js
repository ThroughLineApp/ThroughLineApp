// Prefer a stored portrait, then the official Bioguide photo, then initials.

"use strict";

function bioguidePhotoUrl(bioguideId) {
  const id = String(bioguideId || "").trim();
  if (!id) return null;
  return `https://bioguide.congress.gov/bioguide/photo/${id[0].toUpperCase()}/${id}.jpg`;
}

function politicianPhotoUrl({ wikipediaPhotoUrl, bioguideId } = {}) {
  const stored = String(wikipediaPhotoUrl || "").trim();
  if (stored) return stored;
  return bioguidePhotoUrl(bioguideId);
}

module.exports = { bioguidePhotoUrl, politicianPhotoUrl };
