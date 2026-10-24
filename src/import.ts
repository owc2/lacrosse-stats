import { dataSchema } from "../server/validation";
import { uid, type Data, type Game, type Play } from "./model";
type Row = Record<string, unknown>;
const text = (v: unknown) => String(v ?? "").trim();
const literal = (v: unknown) => {
  const s = text(v);
  return /^'[=+@\-\t\r]/.test(s) ? s.slice(1) : s;
};
const number = (v: unknown, fallback = 0) =>
  v === "" || v === undefined || v === null ? fallback : Number(v);
export async function importSpreadsheet(bytes: ArrayBuffer): Promise<Data> {
  const XLSX = await import("xlsx");
  if (bytes.byteLength > 8 * 1024 * 1024)
    throw Error("Spreadsheet exceeds 8 MB.");
  const book = XLSX.read(bytes, {
    type: "array",
    cellFormula: false,
    cellHTML: false,
    cellDates: false,
    sheetRows: 20002,
  });
  const rows = (name: string): Row[] =>
    book.Sheets[name]
      ? XLSX.utils.sheet_to_json(book.Sheets[name], { defval: "", raw: true })
      : [];
  let games = rows("Games"),
    events = rows("Events"),
    players = rows("Players");
  if (!games.length && !events.length && book.SheetNames.length === 1) {
    const raw = XLSX.utils.sheet_to_json<Row>(book.Sheets[book.SheetNames[0]], {
      defval: "",
      raw: true,
    });
    if (raw[0]?.game_id) events = raw;
    else if (raw[0]?.opponent && raw[0]?.team_id) games = raw;
  }
  if (!games.length && events.length) {
    games = [
      ...new Map(
        events.map((e) => [
          text(e.game_id),
          {
            id: e.game_id,
            team_id: e.team_id,
            opponent: e.Game,
            date: e.Date,
            location: e.Location,
            kind: e.Kind,
            Team: e.Team,
          },
        ]),
      ).values(),
    ];
  }
  if (!games.length)
    throw Error(
      "Use a Lacrosse Stats XLSX workbook (Games and Events sheets) or its raw Events CSV. Aggregated player statistics cannot recreate a game.",
    );
  if (games.length > 500 || events.length > 20000 || players.length > 3000)
    throw Error("Spreadsheet exceeds the import limits.");
  const data: Data = { teams: [], players: [], games: [], events: [] };
  const teamIds = new Map<string, string>(),
    gameIds = new Map<string, Game>(),
    playerIds = new Map<string, string>();
  const addTeam = (key: string, name: string) => {
    let id = teamIds.get(key);
    if (!id) {
      id = uid();
      teamIds.set(key, id);
      data.teams.push({
        id,
        name: name || "Imported team",
        created_at: new Date().toISOString(),
      });
    }
    return id;
  };
  for (const row of games) {
    const old = text(row.id);
    if (!old || gameIds.has(old))
      throw Error("Game IDs are missing or duplicated.");
    const team = addTeam(text(row.team_id) || old, literal(row.Team));
    const opponent = literal(row.opponent) || "Imported opponent";
    const g: Game = {
      id: uid(),
      team_id: team,
      opponent,
      opponent_team_id: addTeam(`opponent:${old}`, opponent),
      date: text(row.date),
      location: literal(row.location),
      kind: row.kind === "practice" ? "practice" : "game",
    };
    data.games.push(g);
    gameIds.set(old, g);
    if (number(row.Events) > 0 && !events.some((e) => text(e.game_id) === old))
      throw Error(
        "This spreadsheet contains game totals but no raw events. Import the full XLSX workbook or raw Events CSV.",
      );
  }
  const addPlayer = (
    key: string,
    team_id: string,
    name: string,
    jersey: string,
    position: string,
    opponent = false,
  ) => {
    if (!/^\d{1,3}$/.test(jersey))
      throw Error("Every imported player needs a valid jersey number.");
    let id = playerIds.get(key);
    if (!id) {
      id = uid();
      playerIds.set(key, id);
      data.players.push({
        id,
        team_id,
        name: name || `Player ${jersey}`,
        number: jersey,
        position: (position ||
          (opponent
            ? "Opponent"
            : "Midfield")) as Data["players"][number]["position"],
        opponent,
      });
    }
    return id;
  };
  // New workbooks include roster IDs; older workbooks are resolved by team + jersey.
  for (const row of players) {
    const oldTeam = text(row.team_id);
    const teams = oldTeam
      ? ([teamIds.get(oldTeam)].filter(Boolean) as string[])
      : [...new Set(data.games.map((g) => g.team_id))];
    if (teams.length !== 1 && !oldTeam) continue;
    for (const team of teams)
      addPlayer(
        `${team}:${text(row.id) || text(row.Jersey)}`,
        team,
        literal(row.Player),
        text(row.Jersey),
        text(row.Position),
      );
  }
  const eventIds = new Set<string>();
  for (const row of events) {
    const g = gameIds.get(text(row.game_id));
    if (!g) throw Error("An event refers to a game missing from the workbook.");
    const sourceId = text(row.id);
    if (!sourceId || eventIds.has(sourceId))
      throw Error("Event IDs are missing or duplicated.");
    eventIds.add(sourceId);
    const jersey = text(row.Jersey);
    const roster =
      players.find((p) => text(p.id) === text(row.player_id)) ??
      players.find(
        (p) =>
          text(p.Jersey) === jersey &&
          (!p.team_id || text(p.team_id) === text(row.team_id)) &&
          (!row.Player || literal(p.Player) === literal(row.Player)),
      );
    const player = addPlayer(
      `${g.team_id}:${text(roster?.id) || text(roster?.Jersey) || text(row.player_id) || jersey}`,
      g.team_id,
      literal(row.Player) || literal(roster?.Player),
      jersey,
      text(roster?.Position) || text(row.Position),
    );
    const oppJersey = text(row.Opponent_jersey);
    const opponent = oppJersey
      ? addPlayer(
          `${g.opponent_team_id}:${oppJersey}`,
          g.opponent_team_id,
          `Opponent ${oppJersey}`,
          oppJersey,
          "Opponent",
          true,
        )
      : null;
    let goalie: string | null = null;
    if (text(row.goalie_id)) {
      const p = players.find((p) => text(p.id) === text(row.goalie_id));
      if (!p && !text(row.Goalie_jersey))
        throw Error(
          "Goalie reference cannot be resolved. Import the full workbook with its Players sheet.",
        );
      goalie = addPlayer(
        `${g.team_id}:${text(row.goalie_id)}`,
        g.team_id,
        literal(p?.Player) || literal(row.Goalie),
        text(p?.Jersey) || text(row.Goalie_jersey),
        text(p?.Position) || "Goalie",
      );
    }
    data.events.push({
      id: uid(),
      game_id: g.id,
      team_id: g.team_id,
      player_id: player,
      opponent_player_id: opponent,
      goalie_id: goalie,
      side: text(row.side) as Play["side"],
      type: text(row.type) as Play["type"],
      period: number(row.period, 1),
      clock: text(row.clock),
      video_time:
        row.video_time === "" || row.video_time == null
          ? null
          : number(row.video_time),
      field_x:
        row.field_x === "" || row.field_x == null
          ? null
          : number(row.field_x, NaN),
      field_y:
        row.field_y === "" || row.field_y == null
          ? null
          : number(row.field_y, NaN),
      goal_x:
        row.goal_x === "" || row.goal_x == null
          ? null
          : number(row.goal_x, NaN),
      goal_y:
        row.goal_y === "" || row.goal_y == null
          ? null
          : number(row.goal_y, NaN),
      shot_type: (text(row.shot_type) || null) as Play["shot_type"],
      result: (text(row.result) || null) as Play["result"],
      situation: (text(row.situation) || "even") as Play["situation"],
      beat_defender:
        row.beat_defender === "" || row.beat_defender == null
          ? null
          : row.beat_defender === true ||
            row.beat_defender === 1 ||
            text(row.beat_defender).toLowerCase() === "true",
      notes: literal(row.notes),
      created_at: text(row.created_at),
    });
  }
  const parsed = dataSchema.safeParse(data);
  if (!parsed.success)
    throw Error(
      `Spreadsheet data is invalid: ${parsed.error.issues[0].message}`,
    );
  return parsed.data;
}
export function mergeImport(current: Data, incoming: Data): Data {
  const combined = Object.fromEntries(
    (Object.keys(current) as (keyof Data)[]).map((key) => [
      key,
      [...current[key], ...incoming[key]],
    ]),
  ) as unknown as Data;
  return dataSchema.parse(combined);
}
