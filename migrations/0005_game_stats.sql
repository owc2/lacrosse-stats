-- Preserve existing events while allowing game-only stats without fabricated coordinates.
PRAGMA defer_foreign_keys = ON;
CREATE TABLE events_next (
 workspace TEXT NOT NULL, id TEXT NOT NULL, game_id TEXT NOT NULL, player_id TEXT NOT NULL,
 opponent_player_id TEXT, goalie_id TEXT, team_id TEXT NOT NULL,
 side TEXT NOT NULL CHECK(side IN ('offense','defense')),
 type TEXT NOT NULL CHECK(type IN ('shot','dodge','pick','ground_ball','turnover','caused_turnover','assist','faceoff_won','faceoff_lost','clear_success','clear_failed','penalty')),
 period INTEGER NOT NULL CHECK(period BETWEEN 1 AND 20), clock TEXT NOT NULL, video_time REAL,
 field_x REAL CHECK(field_x BETWEEN 0 AND 1), field_y REAL CHECK(field_y BETWEEN 0 AND 1),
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

INSERT INTO events_next (workspace,id,game_id,player_id,opponent_player_id,goalie_id,team_id,side,type,period,clock,video_time,field_x,field_y,goal_x,goal_y,shot_type,result,situation,beat_defender,notes,created_at) SELECT workspace,id,game_id,player_id,opponent_player_id,goalie_id,team_id,side,type,period,clock,video_time,field_x,field_y,goal_x,goal_y,shot_type,result,situation,beat_defender,notes,created_at FROM events;
DROP TABLE events;
ALTER TABLE events_next RENAME TO events;
CREATE INDEX events_game ON events(workspace,game_id);
CREATE INDEX events_player ON events(workspace,player_id);
CREATE INDEX events_goalie ON events(workspace,goalie_id);
