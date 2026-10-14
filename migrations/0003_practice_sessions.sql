ALTER TABLE games ADD COLUMN kind TEXT NOT NULL DEFAULT 'game' CHECK(kind IN ('game','practice'));
CREATE INDEX IF NOT EXISTS games_kind ON games(workspace,kind);
