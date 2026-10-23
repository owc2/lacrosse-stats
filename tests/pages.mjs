import assert from "node:assert/strict";

const base = process.env.TEST_BASE || "http://127.0.0.1:8787";
const titles = {
  privacy: "Privacy policy",
  terms: "Terms of use",
  cookies: "Cookies &amp; browser storage",
  refunds: "Cancellations &amp; refunds",
  help: "Help &amp; getting started",
  about: "About Lacrosse Stats",
  contact: "Contact &amp; support",
};
const urls = new Set(["/lacrosse/", "/lacrosse/pages.css"]);
for (const [slug, title] of Object.entries(titles)) {
  const path = `/lacrosse/${slug}/`;
  const response = await fetch(base + path);
  assert.equal(response.status, 200, path);
  assert.equal(
    new URL(response.url).pathname,
    path,
    "Must stay under /lacrosse/",
  );
  const html = await response.text();
  assert.ok(html.includes(`<title>${title} | Lacrosse Stats</title>`), path);
  assert.ok(
    html.includes('aria-current="page"'),
    "Current information page is marked",
  );
  assert.ok(
    !html.includes('id="root"'),
    "Policy must not silently serve the SPA",
  );
  for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
    if (href.startsWith("/lacrosse/")) urls.add(href.split("#")[0]);
    if (href.startsWith("#"))
      assert.ok(html.includes(`id="${href.slice(1)}"`), href);
  }
  const legacy = await fetch(`${base}/lacrosse/${slug}.html`, {
    redirect: "manual",
  });
  assert.equal(legacy.status, 301, "Old .html links must redirect");
  assert.equal(legacy.headers.get("location"), path);
}
for (const path of urls) {
  const response = await fetch(base + path);
  assert.equal(response.status, 200, `Broken internal link: ${path}`);
  if (path.endsWith(".css"))
    assert.match(response.headers.get("content-type"), /text\/css/);
}
const missing = await fetch(`${base}/lacrosse/this-page-does-not-exist`);
assert.equal(missing.status, 404);
assert.ok((await missing.text()).includes("Page not found"));
console.log(
  `Verified 7 information pages, legacy redirects, ${urls.size} internal destinations, and the 404 page.`,
);
