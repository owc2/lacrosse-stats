import { uid, type Data, type Player } from "../model";
export interface SchoolRoster {
  id: string;
  school: string;
  season: number;
  teamName: string;
  players: { name: string; number: string; position: Player["position"] }[];
}
// Snapshot supplied by the user. This is a bundled roster, not a live website
// scraper. Add verified season snapshots here to offer more schools/seasons.
const hopkins: SchoolRoster = {
  id: "johns-hopkins-men-2027",
  school: "Johns Hopkins University",
  season: 2027,
  teamName: "Johns Hopkins · Men's Lacrosse · 2027",
  players: [
    ["1", "Carson Brown", "Defense"],
    ["2", "Walter Zhao", "F/O"],
    ["3", "Ciaran McCleary", "Midfield"],
    ["4", "Jimmy Ayers", "Attack"],
    ["5", "Liam Burke", "SSDM"],
    ["6", "Quintan Kilrain", "Defense"],
    ["7", "Liam Gregorek", "Midfield"],
    ["8", "Gavin Fitzpatrick", "Defense"],
    ["9", "Konrad Miklaszewski", "Defense"],
    ["10", "Erik Chick", "Midfield"],
    ["11", "Alex Lacey", "SSDM"],
    ["12", "Dan Sheppard", "F/O"],
    ["13", "Luke Martin", "Defense"],
    ["14", "Charlie Hazard", "LSM"],
    ["15", "Ollie Nolting", "Attack/Midfield"],
    ["16", "Connor Kuttin", "Attack"],
    ["17", "Sean Crogan", "Midfield"],
    ["18", "Reece DiCicco", "SSDM"],
    ["20", "Zach Claiborne", "SSDM"],
    ["22", "Triston Jewell", "Midfield"],
    ["23", "Ben Firlie", "Midfield"],
    ["24", "Gabe Sorichetti", "Attack"],
    ["25", "Brooks English", "Midfield"],
    ["26", "Jake Johnston", "Midfield"],
    ["27", "Jameson Smith", "Midfield"],
    ["28", "Joe Hobot", "F/O"],
    ["29", "Charlie Iler", "Attack"],
    ["30", "James Rost", "Midfield"],
    ["32", "Carter Kryszak", "F/O"],
    ["33", "Max McCarthy", "Defense"],
    ["34", "David Disque", "Midfield"],
    ["35", "Adam Corkhill", "SSDM"],
    ["36", "Cameron James", "Attack"],
    ["38", "Henry Bertelsen", "F/O"],
    ["39", "Louie Marobella", "Defense"],
    ["40", "Warry Colhoun", "SSDM"],
    ["41", "Philip Verdi", "Goalie"],
    ["42", "Bing Burch", "Defense"],
    ["43", "Tanner Shimko", "Goalie"],
    ["44", "Joey Levenberg", "SSDM"],
    ["45", "Jay Rodgers", "Midfield"],
    ["46", "Parker Sorenson", "Defense"],
    ["47", "Jos Chois", "SSDM"],
    ["48", "Tyler Eye", "LSM"],
    ["49", "JT Mathura", "LSM"],
    ["50", "Harrison Morris", "Attack"],
    ["51", "Chuck Rawson", "Midfield"],
    ["52", "Graham Kaestner", "Defense"],
    ["53", "Alexander Swinnie", "F/O"],
    ["54", "Angus Brown", "Defense"],
    ["55", "Max Wickersham", "Attack/Midfield"],
    ["66", "Nick Testa", "Attack"],
    ["77", "Carmelo Pace", "SSDM"],
    ["87", "Oran Gelinas", "Goalie"],
    ["88", "Jameson Coffman", "SSDM"],
    ["89", "Colby Rossettie", "Attack"],
    ["91", "Hunter Chauvette", "Attack"],
    ["92", "Patrick Hiebert", "Defense"],
    ["97", "Vernon Cooke", "Attack"],
    ["99", "Dash Lamitie", "Goalie"],
  ].map(([number, name, position]) => ({
    number,
    name,
    position: position as Player["position"],
  })),
};
export const schoolRosters: SchoolRoster[] = [hopkins];
const normalized = (name: string) =>
  name.trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");
export function applySchoolRoster(data: Data, school: SchoolRoster) {
  const team = data.teams.find(
    (t) =>
      t.name === school.teamName &&
      !data.games.some((g) => g.opponent_team_id === t.id),
  ) ?? {
    id: uid(),
    name: school.teamName,
    created_at: new Date().toISOString(),
  };
  const players = [...data.players];
  let added = 0,
    updated = 0;
  const conflicts: string[] = [];
  for (const source of school.players) {
    const existing = players.find(
      (p) =>
        p.team_id === team.id &&
        !p.opponent &&
        normalized(p.name) === normalized(source.name),
    );
    const numberOwner = players.find(
      (p) =>
        p.team_id === team.id &&
        !p.opponent &&
        p.number === source.number &&
        p.id !== existing?.id,
    );
    if (numberOwner) {
      conflicts.push(
        `#${source.number}: ${source.name} conflicts with ${numberOwner.name}`,
      );
      continue;
    }
    if (existing) {
      const index = players.findIndex((p) => p.id === existing.id);
      players[index] = { ...existing, ...source };
      updated++;
    } else {
      players.push({ id: uid(), team_id: team.id, ...source, opponent: false });
      added++;
    }
  }
  // Preserve IDs for matched players and never remove anyone: past event links,
  // manual additions, and the rest of the workspace remain intact.
  return {
    data: {
      ...data,
      teams: data.teams.some((t) => t.id === team.id)
        ? data.teams
        : [...data.teams, team],
      players,
    },
    teamId: team.id,
    added,
    updated,
    conflicts,
  };
}
