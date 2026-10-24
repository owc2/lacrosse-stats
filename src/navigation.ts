export const views = [
  "home",
  "my-games",
  "my-teams",
  "subscriptions",
  "analysis",
  "new",
  "setup",
  "tracker",
  "games",
  "practice",
  "practice-setup",
  "practice-insights",
  "dashboard",
  "dictionary",
] as const;
export type View = (typeof views)[number];
export interface Route {
  view: View;
  id: string;
}
const detailViews = new Set<View>([
  "analysis",
  "setup",
  "practice-setup",
  "tracker",
  "games",
  "practice",
  "practice-insights",
  "dashboard",
]);
export function parseRoute(hash: string): Route {
  const [name, id = ""] = hash.replace(/^#/, "").split(":");
  const view = views.includes(name as View) ? (name as View) : "home";
  return {
    view,
    id:
      detailViews.has(view) &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
        ? id
        : "",
  };
}
export function routeHash(route: Route): string {
  return route.view === "home"
    ? ""
    : `#${route.view}${detailViews.has(route.view) && route.id ? `:${route.id}` : ""}`;
}
