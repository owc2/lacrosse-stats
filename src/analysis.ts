import { gameEventTypes, eventLabel } from "./model";
import { type Data, type Play, shotTypes, results, situations } from "./model";
export interface Fact {
  id: string;
  title: string;
  text: string;
  tags: string[];
  playerId?: string;
  eventIds: string[];
  eventCount: number;
}
export interface Analysis {
  facts: Fact[];
  initialIds: string[];
  limitations: string[];
}
const pct = (n: number, d: number) =>
  d ? `${Math.round((n / d) * 1000) / 10}%` : "not available (no attempts)";
export function buildAnalysis(data: Data, gameId: string): Analysis {
  const events = data.events.filter((e) => e.game_id === gameId),
    facts: Fact[] = [];
  const add = (
    title: string,
    text: string,
    tags: string[],
    es: Play[],
    playerId?: string,
  ) => {
    const f = {
      id: `fact-${facts.length + 1}`,
      title,
      text,
      tags,
      eventIds: es.slice(0, 8).map((e) => e.id),
      eventCount: es.length,
      playerId,
    };
    facts.push(f);
    return f.id;
  };
  const offense = events.filter((e) => e.side === "offense"),
    defense = events.filter((e) => e.side === "defense");
  const shotText = (es: Play[]) => {
    const shots = es.filter((e) => e.type === "shot"),
      goals = shots.filter((e) => e.result === "goal").length,
      saves = shots.filter((e) => e.result === "save").length;
    return `${shots.length} shots; ${goals} goals; ${pct(goals, shots.length)} conversion; ${goals + saves} shots on goal. Results: ${results.map((r) => `${r} ${shots.filter((e) => e.result === r).length}`).join(", ")}.`;
  };
  const summary = add(
    "Recorded session",
    `${events.length} events. Offense: ${shotText(offense)} Defense: ${shotText(defense)} These are tagged events, not a verified final score.`,
    ["summary", "team", "score", "shots", "goals"],
    events,
  );
  const tagged = events.filter(
    (e) => e.type === "shot" && e.side === "defense" && e.goalie_id,
  );
  const limits = [
    "Only this recording is included. Missing events are unknown, not zero real-world activity.",
    "Observed rates describe this sample, not a player's general ability or causes. No advice, predictions, or training recommendations are provided.",
    "No playing-time, possession, shot quality, or opponent-quality adjustment is available.",
  ];
  const goalieCoverage = add(
    "Goalie data coverage",
    `${tagged.length} of ${defense.filter((e) => e.type === "shot").length} shots against have an explicit goalie tag. Untagged shots are excluded from individual goalie statistics.`,
    ["goalie", "coverage", "limitations"],
    defense.filter((e) => e.type === "shot"),
  );
  const game = data.games.find((g) => g.id === gameId)!;
  const ownPlayers = data.players.filter(
    (p) => p.team_id === game.team_id && !p.opponent,
  );
  const context = add(
    "Recording context",
    `${game.kind === "practice" ? "Practice" : "Game"}: ${game.opponent}; team ${data.teams.find((t) => t.id === game.team_id)?.name}; date ${game.date}; location ${game.location || "not recorded"}. ${ownPlayers.length} rostered players; ${new Set(events.map((e) => e.player_id)).size} players have actor-tagged events. An actor tag does not measure playing time.`,
    ["context", "roster", "team", "date", "location", "players"],
    events,
  );
  const goalCounts = ownPlayers.map((p) => ({
    p,
    n: offense.filter(
      (e) => e.type === "shot" && e.result === "goal" && e.player_id === p.id,
    ).length,
  }));
  const maxGoals = Math.max(0, ...goalCounts.map((p) => p.n));
  add(
    "Most recorded offensive goals",
    maxGoals
      ? `${goalCounts
          .filter((p) => p.n === maxGoals)
          .map(({ p }) => `${p.name} (#${p.number})`)
          .join(
            ", ",
          )} recorded ${maxGoals} offensive goal${maxGoals === 1 ? "" : "s"} each, the highest count in this session. This is a tagged event count, not a skill ranking.`
      : "No offensive goals are tagged in this recording.",
    ["goals", "most", "top", "highest", "scorer", "scoring", "team"],
    offense.filter((e) => e.result === "goal" && e.type === "shot"),
  );
  const initialIds = [summary, context];
  const gameStatsText = (es: Play[]) =>
    gameEventTypes
      .map(
        (type) =>
          `${eventLabel(type)}: ${es.filter((e) => e.type === type).length}`,
      )
      .join("; ");
  if (game.kind !== "practice") {
    const id = add(
      "Recorded game stats",
      gameStatsText(events) +
        ". These are manually tagged counts; assists, faceoffs and clears are not inferred from shots or turnovers.",
      [
        "ground ball",
        "ground balls",
        "turnover",
        "turnovers",
        "assist",
        "assists",
        "faceoff",
        "faceoffs",
        "clear",
        "clears",
        "penalty",
        "penalties",
        "team",
      ],
      events,
    );
    initialIds.push(id);
  }
  for (const player of data.players.filter(
    (p) => !p.opponent && events.some((e) => e.player_id === p.id),
  )) {
    const es = events.filter((e) => e.player_id === player.id),
      off = es.filter((e) => e.side === "offense"),
      def = es.filter((e) => e.side === "defense");
    const dodges = off.filter((e) => e.type === "dodge"),
      known = dodges.filter((e) => e.beat_defender !== null),
      beat = known.filter((e) => e.beat_defender).length;
    const id = add(
      `${player.name} · #${player.number}`,
      `Offense: ${shotText(off)} ${dodges.length} dodges; ${beat}/${known.length} tagged dodge outcomes beat the defender (${pct(beat, known.length)}); ${off.filter((e) => e.type === "pick").length} picks. Defense: ${shotText(def)} ${def.filter((e) => e.type === "dodge").length} dodges defended; ${def.filter((e) => e.type === "pick").length} picks defended.`,
      ["player", "offense", "defense", "dodge", "pick", "results"],
      es,
      player.id,
    );
    if (initialIds.length < 8) initialIds.push(id);
    if (game.kind !== "practice")
      add(
        `${player.name} · recorded game stats`,
        gameStatsText(es),
        [
          player.name,
          "player",
          "ground ball",
          "ground balls",
          "turnover",
          "turnovers",
          "assist",
          "assists",
          "faceoff",
          "faceoffs",
          "clear",
          "clears",
          "penalty",
          "penalties",
        ],
        es,
        player.id,
      );
    const shots = off.filter((e) => e.type === "shot");
    for (const type of shotTypes) {
      const subset = shots.filter((e) => e.shot_type === type);
      if (subset.length)
        add(
          `${player.name} · ${type}`,
          shotText(subset),
          ["player", "shot type", type],
          subset,
          player.id,
        );
    }
    if (shots.length) {
      const meanX =
          shots.reduce((s, e) => s + (e.field_x ?? 0), 0) / shots.length,
        meanY = shots.reduce((s, e) => s + (e.field_y ?? 0), 0) / shots.length;
      add(
        `${player.name} · shot locations`,
        `${shots.length} recorded shot locations. Mean normalized field coordinates: x=${meanX.toFixed(3)}, y=${meanY.toFixed(3)} (left to right, top to bottom; 0–1). Left/middle/right field thirds: ${[0, 1, 2].map((i) => shots.filter((e) => Math.min(2, Math.floor((e.field_x ?? 0) * 3)) === i).length).join(" / ")}. These coordinates do not measure shot quality or physical distance to goal.`,
        ["player", "location", "field", "average", "position"],
        shots,
        player.id,
      );
    }
    const groups = shotTypes
      .map((type) => ({ type, es: shots.filter((e) => e.shot_type === type) }))
      .filter((g) => g.es.length >= 2)
      .map((g) => ({
        ...g,
        goals: g.es.filter((e) => e.result === "goal").length,
      }))
      .sort((a, b) => b.goals / b.es.length - a.goals / a.es.length);
    if (groups.length >= 2) {
      const high = groups[0],
        low = groups.at(-1)!;
      const id = add(
        `${player.name} · observed higher/lower conversion`,
        high.goals / high.es.length === low.goals / low.es.length
          ? `All shot types with at least two attempts have the same recorded conversion. No higher/lower distinction in this sample.`
          : `Among shot types with at least two attempts: highest recorded conversion ${high.type}, ${high.goals}/${high.es.length} (${pct(high.goals, high.es.length)}); lowest ${low.type}, ${low.goals}/${low.es.length} (${pct(low.goals, low.es.length)}). Ties may exist. These are sample differences, not skill ratings.`,
        ["strengths", "weaknesses", "comparison", "player"],
        shots,
        player.id,
      );
      if (initialIds.length < 12) initialIds.push(id);
    }
  }
  initialIds.push(goalieCoverage);
  for (const goalie of data.players.filter(
    (p) => p.position === "Goalie" && !p.opponent,
  )) {
    const es = tagged.filter((e) => e.goalie_id === goalie.id);
    if (!es.length) continue;
    const saves = es.filter((e) => e.result === "save").length,
      goals = es.filter((e) => e.result === "goal").length;
    initialIds.push(
      add(
        `${goalie.name} · goalie #${goalie.number}`,
        `${es.length} tagged shots against; ${saves} saves; ${goals} goals allowed; save percentage ${pct(saves, saves + goals)} (saves ÷ saves plus goals). Misses, blocks, and posts are excluded from the save-percentage denominator.`,
        ["goalie", "saves", "strengths", "weaknesses"],
        es,
        goalie.id,
      ),
    );
    const zones = [
      "upper left",
      "upper middle",
      "upper right",
      "middle left",
      "center",
      "middle right",
      "lower left",
      "lower middle",
      "lower right",
    ];
    const bins = zones
      .map((name, i) => ({
        name,
        es: es.filter(
          (e) =>
            e.goal_x !== null &&
            e.goal_y !== null &&
            Math.min(2, Math.floor(e.goal_x * 3)) === i % 3 &&
            Math.min(2, Math.floor(e.goal_y * 3)) === Math.floor(i / 3),
        ),
      }))
      .filter((g) => g.es.length);
    for (const zone of bins) {
      const saves = zone.es.filter((e) => e.result === "save").length,
        goals = zone.es.filter((e) => e.result === "goal").length;
      add(
        `${goalie.name} · ${zone.name}`,
        `${saves} saves; ${goals} goals allowed; ${pct(saves, saves + goals)} save percentage on ${saves + goals} on-target shots in this placement zone (shooter’s view). ${zone.es.length} total tagged shots in zone.`,
        ["goalie", "placement", "zone", zone.name],
        zone.es,
        goalie.id,
      );
    }
    const comparable = bins
      .map((g) => ({
        ...g,
        saves: g.es.filter((e) => e.result === "save").length,
        goals: g.es.filter((e) => e.result === "goal").length,
      }))
      .filter((g) => g.saves + g.goals >= 2)
      .sort(
        (a, b) => b.saves / (b.saves + b.goals) - a.saves / (a.saves + a.goals),
      );
    if (comparable.length >= 2) {
      const high = comparable[0],
        low = comparable.at(-1)!;
      initialIds.push(
        add(
          `${goalie.name} · observed goalie differences`,
          `Among placement zones with at least two on-target shots, highest recorded save rate: ${high.name}, ${high.saves}/${high.saves + high.goals} (${pct(high.saves, high.saves + high.goals)}). Lowest: ${low.name}, ${low.saves}/${low.saves + low.goals} (${pct(low.saves, low.saves + low.goals)}). Ties may exist. This sample does not establish general strengths or weaknesses.`,
          ["goalie", "strengths", "weaknesses", "comparison"],
          es,
          goalie.id,
        ),
      );
    }
  }
  for (const side of ["offense", "defense"] as const)
    for (const type of shotTypes) {
      const es = events.filter(
        (e) => e.side === side && e.type === "shot" && e.shot_type === type,
      );
      if (es.length)
        add(`${side} · ${type}`, shotText(es), [side, "shot type", type], es);
    }
  for (const period of [...new Set(events.map((e) => e.period))].sort(
    (a, b) => a - b,
  )) {
    const es = events.filter((e) => e.period === period);
    add(
      `Period / set ${period}`,
      `Offense: ${shotText(es.filter((e) => e.side === "offense"))} Defense: ${shotText(es.filter((e) => e.side === "defense"))}`,
      ["period", "set", String(period)],
      es,
    );
  }
  for (const situation of situations) {
    const es = events.filter((e) => e.situation === situation);
    if (es.length)
      add(
        `Situation · ${situation}`,
        `Offense: ${shotText(es.filter((e) => e.side === "offense"))} Defense: ${shotText(es.filter((e) => e.side === "defense"))}`,
        ["situation", situation],
        es,
      );
  }
  if (
    !facts.some(
      (f) => f.tags.includes("comparison") && f.tags.includes("player"),
    )
  )
    limits.push(
      "No player has two shot-type groups with at least two attempts each; higher/lower conversion comparisons are unavailable.",
    );
  if (!tagged.length)
    limits.push(
      "Individual goalie strengths/weaknesses cannot be calculated: no shots have an explicit goalie tag. Defender tags are not treated as goalie identity.",
    );
  return { facts, initialIds: [...new Set(initialIds)], limitations: limits };
}
export function matchFacts(analysis: Analysis, question: string, data: Data) {
  const q = question.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  const players = data.players.filter(
    (p) =>
      q.includes(
        p.name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase(),
      ) ||
      q.includes(p.name.split(" ").at(-1)!.toLowerCase()) ||
      new RegExp(`(?:#|\\b)${p.number}\\b`).test(q),
  );
  const tokens = q.split(/[^\p{L}\p{N}-]+/u).filter((t) => t.length > 2);
  return analysis.facts
    .map((f) => ({
      f,
      score:
        (players.some((p) => p.id === f.playerId) ? 20 : 0) +
        tokens.reduce(
          (n, t) =>
            n +
            (`${f.title} ${f.tags.join(" ")}`.toLowerCase().includes(t)
              ? 2
              : 0),
          0,
        ),
    }))
    .sort((a, b) => b.score - a.score)
    .filter((f) => f.score > 0)
    .slice(0, 10)
    .map((f) => f.f.id);
}
