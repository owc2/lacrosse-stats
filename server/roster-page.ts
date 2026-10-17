// SIDEARM is used by many college athletics sites. Keep names, numbers and positions
// together so image labels, body weights and repeated mobile layouts cannot become players.
export async function extractRosterPage(html: string) {
  let title = "",
    current: { name: string; number: string; position: string } | null = null;
  const records: { name: string; number: string; position: string }[] = [];
  const clean = new HTMLRewriter()
    .on("script,style,noscript,svg,nav,header,footer", {
      element(e) {
        e.remove();
      },
    })
    .on("title", {
      text(t) {
        title += t.text;
      },
    })
    .on(".sidearm-roster-player", {
      element(e) {
        current = { name: "", number: "", position: "" };
        records.push(current);
        e.onEndTag(() => {
          current = null;
        });
      },
    })
    .on(".sidearm-roster-player-name a", {
      text(t) {
        if (current) current.name += t.text;
      },
    })
    .on(".sidearm-roster-player-jersey-number", {
      text(t) {
        if (current) current.number += t.text;
      },
    })
    .on(".sidearm-roster-player-position", {
      text(t) {
        if (current) current.position += t.text;
      },
    })
    .transform(
      new Response(html, { headers: { "Content-Type": "text/html" } }),
    );
  const plain = await clean.text();
  const tidy = (s: string) =>
    s
      .replace(/&nbsp;|&#160;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, " ")
      .trim();
  const players = records
    .map((p) => ({
      name: tidy(p.name),
      number: tidy(p.number),
      position: tidy(p.position),
    }))
    .filter((p) => p.name && /^\d{1,3}$/.test(p.number));
  return players.length
    ? `${tidy(title)}\n${players.map((p) => `Jersey #${p.number} | Player name: ${p.name} | Position: ${p.position}`).join("\n")}`
    : plain
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;|&#160;/g, " ")
        .replace(/&amp;/g, "&");
}
