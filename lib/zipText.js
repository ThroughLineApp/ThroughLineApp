// Read FEC bulk ZIP files without the system unzip program.
// Vercel runtimes do not include unzip. yauzl streams the archive.

"use strict";

const yauzl = require("yauzl");

function openZip(zipPath) {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true, autoClose: true }, (err, zip) => {
      if (err) reject(err);
      else resolve(zip);
    });
  });
}

function readEntryStream(zip, entry) {
  return new Promise((resolve, reject) => {
    zip.openReadStream(entry, (err, stream) => {
      if (err) reject(err);
      else resolve(stream);
    });
  });
}

async function firstFileEntry(zip) {
  return new Promise((resolve, reject) => {
    const onEntry = (entry) => {
      if (/\/$/.test(entry.fileName)) {
        zip.readEntry();
        return;
      }
      zip.removeListener("entry", onEntry);
      resolve(entry);
    };
    zip.on("entry", onEntry);
    zip.on("error", reject);
    zip.on("end", () => reject(new Error("ZIP file has no data entry")));
    zip.readEntry();
  });
}

async function readZipText(zipPath, encoding = "latin1") {
  const zip = await openZip(zipPath);
  try {
    const entry = await firstFileEntry(zip);
    const stream = await readEntryStream(zip, entry);
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    return Buffer.concat(chunks).toString(encoding);
  } finally {
    zip.close();
  }
}

async function* readZipLines(zipPath, encoding = "latin1") {
  const zip = await openZip(zipPath);
  try {
    const entry = await firstFileEntry(zip);
    const stream = await readEntryStream(zip, entry);
    let pending = "";
    for await (const chunk of stream) {
      pending += chunk.toString(encoding);
      const lines = pending.split(/\r?\n/);
      pending = lines.pop();
      for (const line of lines) yield line;
    }
    if (pending) yield pending;
  } finally {
    zip.close();
  }
}

module.exports = { readZipText, readZipLines };
