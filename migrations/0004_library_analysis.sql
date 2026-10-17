ALTER TABLE teams ADD COLUMN created_at TEXT;
ALTER TABLE events ADD COLUMN goalie_id TEXT;
CREATE INDEX IF NOT EXISTS events_goalie ON events(workspace,goalie_id);
