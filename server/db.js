'use strict';

const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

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
`);

const statements = {
  createArtist: db.prepare(
    'INSERT INTO artists (name, email, password_hash, bio) VALUES (?, ?, ?, ?)'
  ),
  artistByEmail: db.prepare('SELECT * FROM artists WHERE email = ?'),
  artistById: db.prepare('SELECT id, name, bio, created_at FROM artists WHERE id = ?'),
  allArtists: db.prepare('SELECT id, name, bio, created_at FROM artists ORDER BY name'),
  insertTrack: db.prepare(
    `INSERT INTO tracks (artist_id, title, album, genre, year, filename, mime, size)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ),
  trackById: db.prepare('SELECT * FROM tracks WHERE id = ?'),
  tracksByArtist: db.prepare('SELECT * FROM tracks WHERE artist_id = ? ORDER BY created_at'),
  allTracks: db.prepare(
    `SELECT t.*, a.name AS artist_name FROM tracks t
     JOIN artists a ON a.id = t.artist_id ORDER BY t.created_at DESC`
  ),
  incrementPlays: db.prepare('UPDATE tracks SET plays = plays + 1 WHERE id = ?'),
  trackFilename: db.prepare('SELECT filename FROM tracks WHERE id = ?'),
  insertSubscription: db.prepare(
    'INSERT INTO subscriptions (email, phone, plan) VALUES (?, ?, ?)'
  ),
  subscriptionById: db.prepare('SELECT * FROM subscriptions WHERE id = ?'),
  setSubscriptionRef: db.prepare(
    "UPDATE subscriptions SET transaction_ref = ?, updated_at = datetime('now') WHERE id = ?"
  ),
  setSubscriptionStatus: db.prepare(
    "UPDATE subscriptions SET status = ?, updated_at = datetime('now') WHERE id = ?"
  ),
  subscriptionByRef: db.prepare(
    'SELECT * FROM subscriptions WHERE transaction_ref = ?'
  ),
  latestSubscriptionByEmail: db.prepare(
    'SELECT status, plan, updated_at FROM subscriptions WHERE email = ? ORDER BY id DESC LIMIT 1'
  ),
};

module.exports = { db, statements };
