CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT, password_salt TEXT, created_at INTEGER NOT NULL);
CREATE TABLE identities (provider TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id), PRIMARY KEY(provider,subject));
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE oauth_states (state_hash TEXT PRIMARY KEY, provider TEXT NOT NULL, nonce TEXT NOT NULL, verifier TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE workspace_owners (workspace TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id));
CREATE TABLE free_exports (user_id TEXT PRIMARY KEY REFERENCES users(id), workspace TEXT NOT NULL, game_id TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE subscriptions (user_id TEXT PRIMARY KEY REFERENCES users(id), stripe_customer TEXT, stripe_subscription TEXT UNIQUE, status TEXT NOT NULL DEFAULT 'inactive', updated_at INTEGER NOT NULL DEFAULT 0);
CREATE TABLE auth_limits (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at INTEGER NOT NULL);
