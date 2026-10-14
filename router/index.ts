// This Worker owns only path routing. App and API code deploy together in Pages.
export default {
  async fetch(request: Request, env: RouterEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/lacrosse")
      return Response.redirect(`${url.origin}/lacrosse/${url.search}`, 308);
    if (!url.pathname.startsWith("/lacrosse/"))
      return new Response("Not found", { status: 404 });
    const target = new URL(url.pathname + url.search, env.PAGES_ORIGIN);
    return fetch(new Request(target, request), { redirect: "manual" });
  },
} satisfies ExportedHandler<RouterEnv>;
