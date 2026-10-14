import api from "../../../server/index";
export const onRequest: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  // The subpath router fetches Pages on a different hostname. Use our configured
  // public origin for CSRF checks, OAuth callbacks, and Stripe return URLs. Local
  // development keeps its local origin. No user-provided forwarding header is trusted.
  const origin = ["localhost", "127.0.0.1"].includes(url.hostname)
    ? url.origin
    : context.env.APP_ORIGIN;
  const request = new Request(
    new URL(url.pathname + url.search, origin),
    context.request,
  );
  return api.fetch(request, context.env);
};
