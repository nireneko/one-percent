-- Add upgrades_json column to store all purchased upgrade levels per run
ALTER TABLE runs ADD COLUMN upgrades_json TEXT NOT NULL DEFAULT '{}';

-- Index to support weekly and monthly leaderboard period queries
CREATE INDEX IF NOT EXISTS idx_leaderboard_global_period
ON runs(game_mode, is_official, created_at DESC, time_ms ASC);
