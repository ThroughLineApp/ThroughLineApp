// Ask the server to format donor names. The display-name map stays off the client.

export async function formatDonorNamesClient(names) {
  const unique = [...new Set((names || []).map((name) => String(name || "").trim()).filter(Boolean))];
  if (!unique.length) return {};
  const formatted = {};
  for (let from = 0; from < unique.length; from += 200) {
    const slice = unique.slice(from, from + 200);
    const response = await fetch("/api/donor-names", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ names: slice }),
    });
    const body = await response.json();
    Object.assign(formatted, body.formatted || {});
  }
  return formatted;
}
