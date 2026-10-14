PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS teams (
 workspace TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL,
 PRIMARY KEY (workspace,id)
);
CREATE TABLE IF NOT EXISTS players (
 workspace TEXT NOT NULL, id TEXT NOT NULL, team_id TEXT NOT NULL,
 name TEXT NOT NULL, number TEXT NOT NULL, position TEXT NOT NULL,
 opponent INTEGER NOT NULL DEFAULT 0 CHECK (opponent IN (0,1)),
 PRIMARY KEY (workspace,id),
 FOREIGN KEY (workspace,team_id) REFERENCES teams(workspace,id)
);
CREATE TABLE IF NOT EXISTS games (
 workspace TEXT NOT NULL, id TEXT NOT NULL, team_id TEXT NOT NULL,
 opponent TEXT NOT NULL, opponent_team_id TEXT NOT NULL, date TEXT NOT NULL, location TEXT NOT NULL,
 PRIMARY KEY (workspace,id),
 FOREIGN KEY (workspace,team_id) REFERENCES teams(workspace,id),
 FOREIGN KEY (workspace,opponent_team_id) REFERENCES teams(workspace,id)
);
CREATE TABLE IF NOT EXISTS events (
 workspace TEXT NOT NULL, id TEXT NOT NULL, game_id TEXT NOT NULL, player_id TEXT NOT NULL,
 opponent_player_id TEXT, team_id TEXT NOT NULL,
 side TEXT NOT NULL CHECK(side IN ('offense','defense')),
 type TEXT NOT NULL CHECK(type IN ('shot','dodge','pick')),
 period INTEGER NOT NULL CHECK(period BETWEEN 1 AND 20), clock TEXT NOT NULL, video_time REAL,
 field_x REAL NOT NULL CHECK(field_x BETWEEN 0 AND 1), field_y REAL NOT NULL CHECK(field_y BETWEEN 0 AND 1),
 goal_x REAL CHECK(goal_x BETWEEN 0 AND 1), goal_y REAL CHECK(goal_y BETWEEN 0 AND 1),
 shot_type TEXT CHECK(shot_type IN ('overhand','sidearm','underhand','on the run')),
 result TEXT CHECK(result IN ('goal','save','miss','block','post')),
 situation TEXT NOT NULL CHECK(situation IN ('even','man-up','man-down')),
 beat_defender INTEGER CHECK(beat_defender IN (0,1)), notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL,
 PRIMARY KEY (workspace,id),
 FOREIGN KEY (workspace,game_id) REFERENCES games(workspace,id),
 FOREIGN KEY (workspace,player_id) REFERENCES players(workspace,id),
 FOREIGN KEY (workspace,opponent_player_id) REFERENCES players(workspace,id),
 FOREIGN KEY (workspace,team_id) REFERENCES teams(workspace,id)
);
CREATE INDEX IF NOT EXISTS events_game ON events(workspace,game_id);
CREATE INDEX IF NOT EXISTS events_player ON events(workspace,player_id);
