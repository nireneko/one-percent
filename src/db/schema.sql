-- Tabla de Salas Privadas (Rooms)
CREATE TABLE IF NOT EXISTS rooms (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    game_mode TEXT NOT NULL,
    seed INTEGER NOT NULL,
    fixed_seed INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER DEFAULT (unixepoch())
);

-- Tabla de Partidas (Leaderboard Global y por Sala)
CREATE TABLE IF NOT EXISTS runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_code TEXT NULL,
    game_mode TEXT NOT NULL,
    player_name TEXT NOT NULL,
    time_ms INTEGER NOT NULL,
    peak_dps REAL NOT NULL,
    prestiges INTEGER NOT NULL,
    weapon_used TEXT NOT NULL,
    passives_json TEXT NOT NULL,
    upgrades_json TEXT NOT NULL DEFAULT '{}',
    is_official INTEGER DEFAULT 1,
    run_signature TEXT NOT NULL,
    created_at INTEGER DEFAULT (unixepoch()),
    FOREIGN KEY (room_code) REFERENCES rooms(code)
);

-- Índices compuestos para consultas en < 1ms
CREATE INDEX IF NOT EXISTS idx_leaderboard_global
ON runs(game_mode, is_official, time_ms ASC);

CREATE INDEX IF NOT EXISTS idx_leaderboard_global_period
ON runs(game_mode, is_official, created_at DESC, time_ms ASC);

CREATE INDEX IF NOT EXISTS idx_leaderboard_room
ON runs(room_code, game_mode, is_official, time_ms ASC);
