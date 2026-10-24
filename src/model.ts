import { z } from "zod";
export const shotTypes = [
  "overhand",
  "sidearm",
  "underhand",
  "on the run",
] as const;
export const results = ["goal", "save", "miss", "block", "post"] as const;
export const situations = ["even", "man-up", "man-down"] as const;
const id = z.string().uuid();
const text = z.string().trim().min(1).max(120);
export const teamSchema = z.object({
  id,
  name: text,
  created_at: z.string().datetime().nullable().default(null),
});
export const playerPositions = [
  "Attack",
  "Midfield",
  "Defense",
  "Goalie",
  "LSM",
  "F/O",
  "SSDM",
  "Short Stick",
  "Attack/Midfield",
  "Unknown",
] as const;
// Canonicalize explicit source labels instead of relying on AI interpretation.
export function normalizeRosterPosition(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const text = value.trim();
  if (/\bface[\s-]?off\b|^f\s*\/\s*o$|^fo$/i.test(text)) return "F/O";
  if (/\bshort[\s-]+stick\b/i.test(text)) return "Short Stick";
  return text;
}
export const playerSchema = z.object({
  id,
  team_id: id,
  name: text,
  number: z
    .string()
    .trim()
    .min(1)
    .max(3)
    .regex(/^\d{1,3}$/),
  position: z.preprocess(
    normalizeRosterPosition,
    z.enum([...playerPositions, "Opponent"]),
  ),
  opponent: z.boolean(),
});
export const gameSchema = z.object({
  id,
  team_id: id,
  opponent: text,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  location: z.string().max(200),
  opponent_team_id: id,
  kind: z.enum(["game", "practice"]).default("game"),
});
export const locationEventTypes = ["shot", "dodge", "pick"] as const;
export const gameEventTypes = [
  "ground_ball",
  "turnover",
  "caused_turnover",
  "assist",
  "faceoff_won",
  "faceoff_lost",
  "clear_success",
  "clear_failed",
  "penalty",
] as const;
export const eventTypes = [...locationEventTypes, ...gameEventTypes] as const;
export const needsLocation = (type: string) =>
  (locationEventTypes as readonly string[]).includes(type);
export const eventLabel = (type: string) =>
  ({
    ground_ball: "Ground ball",
    turnover: "Turnover",
    caused_turnover: "Caused turnover",
    assist: "Assist",
    faceoff_won: "Faceoff won",
    faceoff_lost: "Faceoff lost",
    clear_success: "Clear successful",
    clear_failed: "Clear failed",
    penalty: "Penalty",
  })[type] ?? label(type);
const coord = z.number().min(0).max(1);
export const eventSchema = z
  .object({
    id,
    game_id: id,
    player_id: id,
    opponent_player_id: id.nullable(),
    goalie_id: id.nullable().default(null),
    team_id: id,
    side: z.enum(["offense", "defense"]),
    type: z.enum(eventTypes),
    period: z.number().int().min(1).max(20),
    clock: z.string().regex(/^\d{1,3}:[0-5]\d$/),
    video_time: z.number().min(0).nullable(),
    field_x: coord.nullable(),
    field_y: coord.nullable(),
    goal_x: coord.nullable(),
    goal_y: coord.nullable(),
    shot_type: z.enum(shotTypes).nullable(),
    result: z.enum(results).nullable(),
    situation: z.enum(situations),
    beat_defender: z.boolean().nullable(),
    notes: z.string().max(2000),
    created_at: z.string().datetime(),
  })
  .superRefine((v, ctx) => {
    if (needsLocation(v.type) && (v.field_x === null || v.field_y === null))
      ctx.addIssue({
        code: "custom",
        message: "Shots, dodges and picks require field location",
      });
    if (
      !needsLocation(v.type) &&
      [
        v.field_x,
        v.field_y,
        v.goal_x,
        v.goal_y,
        v.shot_type,
        v.result,
        v.beat_defender,
        v.goalie_id,
      ].some((x) => x !== null)
    )
      ctx.addIssue({
        code: "custom",
        message: "Game stats do not use locations or shot details",
      });
    if (
      v.type === "shot" &&
      [v.goal_x, v.goal_y, v.shot_type, v.result].some((x) => x === null)
    )
      ctx.addIssue({
        code: "custom",
        message: "Shots require goal placement, type, and result",
      });
  });
export type Team = Omit<z.infer<typeof teamSchema>, "created_at"> & {
  created_at?: string | null;
};
export type Player = z.infer<typeof playerSchema>;
export type Game = z.infer<typeof gameSchema>;
export type Play = Omit<z.infer<typeof eventSchema>, "goalie_id"> & {
  goalie_id?: string | null;
};
export interface Data {
  teams: Team[];
  players: Player[];
  games: Game[];
  events: Play[];
}
export const emptyData: Data = {
  teams: [],
  players: [],
  games: [],
  events: [],
};
export const uid = () => crypto.randomUUID();
export const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function aggregate(
  players: Player[],
  events: Play[],
  includeGameStats = true,
) {
  return players.map((p) => {
    const es = events.filter((e) => e.player_id === p.id),
      off = es.filter((e) => e.side === "offense"),
      def = es.filter((e) => e.side === "defense");
    const shots = off.filter((e) => e.type === "shot"),
      against = def.filter((e) => e.type === "shot");
    const goals = shots.filter((e) => e.result === "goal").length;
    return {
      Player: p.name,
      Jersey: p.number,
      Position: p.position,
      Shots: shots.length,
      Goals: goals,
      "Shooting %": shots.length
        ? Math.round((goals / shots.length) * 1000) / 10
        : 0,
      "Shots on goal": shots.filter((e) =>
        ["goal", "save"].includes(e.result ?? ""),
      ).length,
      Overhand: shots.filter((e) => e.shot_type === "overhand").length,
      Sidearm: shots.filter((e) => e.shot_type === "sidearm").length,
      Underhand: shots.filter((e) => e.shot_type === "underhand").length,
      "On the run": shots.filter((e) => e.shot_type === "on the run").length,
      Dodges: off.filter((e) => e.type === "dodge").length,
      Picks: off.filter((e) => e.type === "pick").length,
      ...(includeGameStats
        ? {
            "Ground balls": es.filter((e) => e.type === "ground_ball").length,
            Turnovers: es.filter((e) => e.type === "turnover").length,
            "Caused turnovers": es.filter((e) => e.type === "caused_turnover")
              .length,
            Assists: es.filter((e) => e.type === "assist").length,
            Points: goals + es.filter((e) => e.type === "assist").length,
            "Faceoffs won": es.filter((e) => e.type === "faceoff_won").length,
            "Faceoffs lost": es.filter((e) => e.type === "faceoff_lost").length,
            "Faceoff %": es.filter((e) =>
              ["faceoff_won", "faceoff_lost"].includes(e.type),
            ).length
              ? Math.round(
                  (es.filter((e) => e.type === "faceoff_won").length /
                    es.filter((e) =>
                      ["faceoff_won", "faceoff_lost"].includes(e.type),
                    ).length) *
                    1000,
                ) / 10
              : 0,
            "Clears successful": es.filter((e) => e.type === "clear_success")
              .length,
            "Clears failed": es.filter((e) => e.type === "clear_failed").length,
            Penalties: es.filter((e) => e.type === "penalty").length,
          }
        : {}),
      "Shots against": against.length,
      "Goals against": against.filter((e) => e.result === "goal").length,
      "Dodges defended": def.filter((e) => e.type === "dodge").length,
      "Picks defended": def.filter((e) => e.type === "pick").length,
    };
  });
}

export type SessionKind = "game" | "practice";
export const sessionKind = (session: { kind?: SessionKind }) =>
  session.kind ?? "game";
