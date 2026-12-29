// Local logo files for committees that appear on the receipt feed.
// Sources are Wikimedia Commons logo files for the connected organization.

const PAC_LOGOS = {
  C00007450: "/pac-logos/C00007450.jpg",
  C00035006: "/pac-logos/C00035006.svg",
  C00078451: "/pac-logos/C00078451.svg",
  C00088591: "/pac-logos/C00088591.svg",
  C00097568: "/pac-logos/C00097568.svg",
  C00100321: "/pac-logos/C00100321.svg",
  C00106146: "/pac-logos/C00106146.png",
  C00112896: "/pac-logos/C00112896.svg",
  C00121368: "/pac-logos/C00121368.svg",
  C00142711: "/pac-logos/C00142711.svg",
  C00236489: "/pac-logos/C00236489.svg",
  C00303024: "/pac-logos/C00303024.svg",
  C00350744: "/pac-logos/C00350744.svg",
  C00364778: "/pac-logos/C00364778.svg",
  C00496307: "/pac-logos/C00496307.svg",
};

function pacLogoUrl(pacId) {
  const id = String(pacId || "").trim().toUpperCase();
  return PAC_LOGOS[id] || null;
}

module.exports = { PAC_LOGOS, pacLogoUrl };
