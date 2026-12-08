'use strict';

const path = require('node:path');
const fs = require('node:fs');

const DRIVER = (process.env.DB_DRIVER || 'sqlite').toLowerCase();

if (DRIVER !== 'sqlite' && DRIVER !== 'postgres') {
  throw new Error(`DB_DRIVER non supporté : ${DRIVER} (sqlite|postgres)`);
}

function toPgSql(sql) {
  let i = 0;
  return sql
    .replace(/\?/g, () => `$${++i}`)
    .replace(/datetime\('now'\)/g, 'now()');
}

let db;
let makeStatement;

if (DRIVER === 'sqlite') {
  const { DatabaseSync } = require('node:sqlite');

  const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data.db');
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

  db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  makeStatement = (sql) => db.prepare(sql);
} else {
  const { Pool } = require('pg');

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  makeStatement = (sql) => {
    const pgSql = toPgSql(sql);
    const isInsert = /^\s*INSERT/i.test(pgSql);
    const finalSql = isInsert ? `${pgSql} RETURNING id` : pgSql;
    return {
      run(...args) {
        return pool.query(finalSql, args).then((res) => ({
          lastInsertRowid: isInsert ? Number(res.rows[0].id) : undefined,
          changes: res.rowCount,
        }));
      },
      get(...args) {
        return pool.query(finalSql, args).then((res) => res.rows[0]);
      },
      all(...args) {
        return pool.query(finalSql, args).then((res) => res.rows);
      },
    };
  };
}

const SQLITE_SCHEMA = `
  CREATE TABLE IF NOT EXISTS artists (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    bio           TEXT NOT NULL DEFAULT '',
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS tracks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    artist_id  INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    album      TEXT NOT NULL DEFAULT '',
    genre      TEXT NOT NULL DEFAULT '',
    year       INTEGER,
    filename   TEXT NOT NULL,
    mime       TEXT NOT NULL,
    size       INTEGER NOT NULL,
    plays      INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist_id);

  CREATE TABLE IF NOT EXISTS subscriptions (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    email           TEXT NOT NULL,
    phone           TEXT NOT NULL,
    plan            TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'pending',
    transaction_ref TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_subscriptions_email ON subscriptions(email);
`;

const POSTGRES_SCHEMA = `
  CREATE TABLE IF NOT EXISTS artists (
    id            SERIAL PRIMARY KEY,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    bio           TEXT NOT NULL DEFAULT '',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS tracks (
    id         SERIAL PRIMARY KEY,
    artist_id  INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    album      TEXT NOT NULL DEFAULT '',
    genre      TEXT NOT NULL DEFAULT '',
    year       INTEGER,
    filename   TEXT NOT NULL,
    mime       TEXT NOT NULL,
    size       INTEGER NOT NULL,
    plays      INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist_id);

  CREATE TABLE IF NOT EXISTS subscriptions (
    id              SERIAL PRIMARY KEY,
    email           TEXT NOT NULL,
    phone           TEXT NOT NULL,
    plan            TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'pending',
    transaction_ref TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS idx_subscriptions_email ON subscriptions(email);
`;

let schemaReady = Promise.resolve();
if (DRIVER === 'postgres') {
  schemaReady = pool.query(POSTGRES_SCHEMA).then(() => pool);
} else {
  db.exec(SQLITE_SCHEMA);
}

const statements = {};
for (const [name, sql] of Object.entries({
  createArtist: 'INSERT INTO artists (name, email, password_hash, bio) VALUES (?, ?, ?, ?)',
  artistByEmail: 'SELECT * FROM artists WHERE email = ?',
  artistById: 'SELECT id, name, bio, created_at FROM artists WHERE id = ?',
  allArtists: 'SELECT id, name, bio, created_at FROM artists ORDER BY name',
  insertTrack:
    'INSERT INTO tracks (artist_id, title, album, genre, year, filename, mime, size) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  trackById: 'SELECT * FROM tracks WHERE id = ?',
  tracksByArtist: 'SELECT * FROM tracks WHERE artist_id = ? ORDER BY created_at',
  allTracks:
    'SELECT t.*, a.name AS artist_name FROM tracks t JOIN artists a ON a.id = t.artist_id ORDER BY t.created_at DESC',
  incrementPlays: 'UPDATE tracks SET plays = plays + 1 WHERE id = ?',
  trackFilename: 'SELECT filename FROM tracks WHERE id = ?',
  insertSubscription: 'INSERT INTO subscriptions (email, phone, plan) VALUES (?, ?, ?)',
  subscriptionById: 'SELECT * FROM subscriptions WHERE id = ?',
  setSubscriptionRef:
    "UPDATE subscriptions SET transaction_ref = ?, updated_at = datetime('now') WHERE id = ?",
  setSubscriptionStatus:
    "UPDATE subscriptions SET status = ?, updated_at = datetime('now') WHERE id = ?",
  subscriptionByRef: 'SELECT * FROM subscriptions WHERE transaction_ref = ?',
  latestSubscriptionByEmail:
    'SELECT status, plan, updated_at FROM subscriptions WHERE email = ? ORDER BY id DESC LIMIT 1',
})) {
  statements[name] = makeStatement(sql);
}

module.exports = { db, statements, DRIVER, schemaReady };
