// Trwały zapis Korony: konta graczy, sezony, przynależność do rodów, chwała i migawki świata.
// PgStore: PostgreSQL (serwer na VPS). MemStore: w pamięci, opcjonalnie z plikiem JSON (gra lokalna, testy).
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { Pool as PgPool } from 'pg';

export interface Account { id: number; name: string; glory: number; crowns: number; }
export interface AccountRow extends Account { keyHash: string; }
export interface SeasonRow { id: number; seed: string; size: number; started: number; ends: number; ended: number | null; summary: SeasonSummary | null; }
/** Podsumowanie zakończonego sezonu (do historii i rankingu). */
export interface SeasonSummary {
  winner: string; why: string;
  houses: { name: string; faction: string; lands: number; members: number; place: number }[];
  top: { name: string; glory: number; house: string }[];
}
export interface MemberRow { season: number; account: number; team: number; glory: number; /** Sekundy aktywnej gry w sezonie. */ active: number; joined: number; /** Ostatnia obecność (ms); brak: jak joined. */ seen?: number; }
export interface RankRow { name: string; glory: number; crowns: number; }

export interface KoronaStore {
  init(): Promise<void>;
  account(name: string): Promise<AccountRow | null>;
  createAccount(name: string, keyHash: string, now: number): Promise<AccountRow>;
  seen(account: number, now: number): Promise<void>;
  currentSeason(): Promise<SeasonRow | null>;
  lastSeason(): Promise<SeasonRow | null>;
  createSeason(seed: string, size: number, started: number, ends: number): Promise<SeasonRow>;
  endSeason(id: number, ended: number, summary: SeasonSummary, crowns: number[]): Promise<void>;
  members(season: number): Promise<(MemberRow & { name: string })[]>;
  setMember(m: MemberRow): Promise<void>;
  /** Członek opuszcza ród (wyrzucony przez starszego albo nieobecny od dawna). */
  removeMember(season: number, account: number): Promise<void>;
  /** Ostatnia obecność członka (wygasanie miejsc w rodach). */
  memberSeen(season: number, account: number, now: number): Promise<void>;
  /** Kody zaproszeń rodów w sezonie. */
  invites(season: number): Promise<Record<number, string>>;
  setInvite(season: number, team: number, code: string): Promise<void>;
  /** Przyrost chwały i czasu aktywności (sezon i konto razem). */
  award(season: number, list: { account: number; glory: number; active: number }[]): Promise<void>;
  saveSnapshot(season: number, time: number, data: Buffer): Promise<void>;
  loadSnapshot(season: number): Promise<{ time: number; data: Buffer } | null>;
  ranking(limit: number): Promise<RankRow[]>;
  close(): Promise<void>;
}

/** Wpisy w pamięci; z plikiem: zapis po każdej zmianie (atomowo, przez plik tymczasowy). */
export class MemStore implements KoronaStore {
  private d = { accounts: [] as AccountRow[], seasons: [] as SeasonRow[], members: [] as MemberRow[], snaps: {} as Record<number, { time: number; data: string }>, invites: {} as Record<string, string> };
  constructor(private readonly file?: string) {}
  async init() { if (this.file && existsSync(this.file)) this.d = { ...this.d, ...JSON.parse(readFileSync(this.file, 'utf8')) }; this.d.invites ??= {}; }
  private flush() {
    if (!this.file) return;
    writeFileSync(this.file + '.tmp', JSON.stringify(this.d));
    renameSync(this.file + '.tmp', this.file);
  }
  async account(name: string) { const k = name.toLowerCase(); return this.d.accounts.find(a => a.name.toLowerCase() === k) ?? null; }
  async createAccount(name: string, keyHash: string) {
    if (await this.account(name)) throw new Error('imię zajęte');
    const a: AccountRow = { id: this.d.accounts.length + 1, name, keyHash, glory: 0, crowns: 0 };
    this.d.accounts.push(a); this.flush();
    return a;
  }
  async seen() { /* w pamięci nie śledzimy */ }
  async currentSeason() { return this.d.seasons.find(s => s.ended === null) ?? null; }
  async lastSeason() { return [...this.d.seasons].reverse().find(s => s.ended !== null) ?? null; }
  async createSeason(seed: string, size: number, started: number, ends: number) {
    const s: SeasonRow = { id: this.d.seasons.length + 1, seed, size, started, ends, ended: null, summary: null };
    this.d.seasons.push(s); this.flush();
    return s;
  }
  async endSeason(id: number, ended: number, summary: SeasonSummary, crowns: number[]) {
    const s = this.d.seasons.find(x => x.id === id);
    if (s) { s.ended = ended; s.summary = summary; }
    for (const a of this.d.accounts) if (crowns.includes(a.id)) a.crowns++;
    delete this.d.snaps[id];
    this.flush();
  }
  async members(season: number) {
    return this.d.members.filter(m => m.season === season).map(m => ({ ...m, name: this.d.accounts.find(a => a.id === m.account)?.name ?? '?' }));
  }
  async setMember(m: MemberRow) {
    const i = this.d.members.findIndex(x => x.season === m.season && x.account === m.account);
    if (i >= 0) this.d.members[i] = { ...m }; else this.d.members.push({ ...m });
    this.flush();
  }
  async removeMember(season: number, account: number) { this.d.members = this.d.members.filter(m => !(m.season === season && m.account === account)); this.flush(); }
  async memberSeen(season: number, account: number, now: number) { const m = this.d.members.find(x => x.season === season && x.account === account); if (m) { m.seen = now; this.flush(); } }
  async invites(season: number) {
    const out: Record<number, string> = {};
    for (const [k, v] of Object.entries(this.d.invites)) { const [s2, t] = k.split(':').map(Number); if (s2 === season) out[t] = v; }
    return out;
  }
  async setInvite(season: number, team: number, code: string) { this.d.invites[`${season}:${team}`] = code; this.flush(); }
  async award(season: number, list: { account: number; glory: number; active: number }[]) {
    for (const e of list) {
      const m = this.d.members.find(x => x.season === season && x.account === e.account);
      if (m) { m.glory += e.glory; m.active += e.active; }
      const a = this.d.accounts.find(x => x.id === e.account);
      if (a) a.glory += e.glory;
    }
    this.flush();
  }
  async saveSnapshot(season: number, time: number, data: Buffer) { this.d.snaps[season] = { time, data: data.toString('base64') }; this.flush(); }
  async loadSnapshot(season: number) { const s = this.d.snaps[season]; return s ? { time: s.time, data: Buffer.from(s.data, 'base64') } : null; }
  async ranking(limit: number) {
    return [...this.d.accounts].filter(a => a.glory > 0 || a.crowns > 0).sort((a, b) => b.glory - a.glory || b.crowns - a.crowns).slice(0, limit).map(a => ({ name: a.name, glory: a.glory, crowns: a.crowns }));
  }
  async close() { this.flush(); }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS accounts (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  glory BIGINT NOT NULL DEFAULT 0,
  crowns INT NOT NULL DEFAULT 0,
  created TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS accounts_name ON accounts (lower(name));
CREATE TABLE IF NOT EXISTS seasons (
  id SERIAL PRIMARY KEY,
  seed TEXT NOT NULL,
  size INT NOT NULL,
  started TIMESTAMPTZ NOT NULL,
  ends TIMESTAMPTZ NOT NULL,
  ended TIMESTAMPTZ,
  summary JSONB
);
CREATE TABLE IF NOT EXISTS members (
  season INT NOT NULL REFERENCES seasons(id),
  account INT NOT NULL REFERENCES accounts(id),
  team INT NOT NULL,
  glory BIGINT NOT NULL DEFAULT 0,
  active INT NOT NULL DEFAULT 0,
  joined TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (season, account)
);
CREATE TABLE IF NOT EXISTS snapshots (
  id SERIAL PRIMARY KEY,
  season INT NOT NULL REFERENCES seasons(id),
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  time DOUBLE PRECISION NOT NULL,
  data BYTEA NOT NULL
);
CREATE INDEX IF NOT EXISTS snapshots_season ON snapshots (season, id DESC);
ALTER TABLE members ADD COLUMN IF NOT EXISTS seen TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS invites (
  season INT NOT NULL REFERENCES seasons(id),
  team INT NOT NULL,
  code TEXT NOT NULL,
  PRIMARY KEY (season, team)
);
`;
/** Ile ostatnich migawek świata trzymać (co 2 minuty: ostatnie pół godziny). */
const KEEP_SNAPSHOTS = 15;

const ms = (v: Date | string | null) => (v === null ? null : new Date(v).getTime());

export class PgStore implements KoronaStore {
  private pool!: PgPool;
  constructor(private readonly url: string) {}
  async init() {
    const { Pool } = await import('pg');
    this.pool = new Pool({ connectionString: this.url, max: 4 });
    // pierwsze uruchomienie na VPS: baza wstaje razem z grą, więc czekamy na nią do minuty
    for (let i = 0; ; i++) {
      try { await this.pool.query(SCHEMA); return; } catch (e) { if (i >= 30) throw e; await new Promise(r => setTimeout(r, 2000)); }
    }
  }
  private acc(r: { id: number; name: string; key_hash: string; glory: string | number; crowns: number }): AccountRow {
    return { id: r.id, name: r.name, keyHash: r.key_hash, glory: Number(r.glory), crowns: r.crowns };
  }
  private season(r: { id: number; seed: string; size: number; started: Date; ends: Date; ended: Date | null; summary: SeasonSummary | null }): SeasonRow {
    return { id: r.id, seed: r.seed, size: r.size, started: ms(r.started)!, ends: ms(r.ends)!, ended: ms(r.ended), summary: r.summary };
  }
  async account(name: string) {
    const r = await this.pool.query('SELECT * FROM accounts WHERE lower(name) = lower($1)', [name]);
    return r.rows[0] ? this.acc(r.rows[0]) : null;
  }
  async createAccount(name: string, keyHash: string, now: number) {
    const r = await this.pool.query('INSERT INTO accounts (name, key_hash, last_seen) VALUES ($1, $2, $3) RETURNING *', [name, keyHash, new Date(now)]);
    return this.acc(r.rows[0]);
  }
  async seen(account: number, now: number) { await this.pool.query('UPDATE accounts SET last_seen = $2 WHERE id = $1', [account, new Date(now)]); }
  async currentSeason() {
    const r = await this.pool.query('SELECT * FROM seasons WHERE ended IS NULL ORDER BY id DESC LIMIT 1');
    return r.rows[0] ? this.season(r.rows[0]) : null;
  }
  async lastSeason() {
    const r = await this.pool.query('SELECT * FROM seasons WHERE ended IS NOT NULL ORDER BY id DESC LIMIT 1');
    return r.rows[0] ? this.season(r.rows[0]) : null;
  }
  async createSeason(seed: string, size: number, started: number, ends: number) {
    const r = await this.pool.query('INSERT INTO seasons (seed, size, started, ends) VALUES ($1, $2, $3, $4) RETURNING *', [seed, size, new Date(started), new Date(ends)]);
    return this.season(r.rows[0]);
  }
  async endSeason(id: number, ended: number, summary: SeasonSummary, crowns: number[]) {
    const c = await this.pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('UPDATE seasons SET ended = $2, summary = $3 WHERE id = $1', [id, new Date(ended), summary]);
      if (crowns.length) await c.query('UPDATE accounts SET crowns = crowns + 1 WHERE id = ANY($1)', [crowns]);
      // po sezonie zostaje tylko ostatnia migawka (pamiątka świata)
      await c.query('DELETE FROM snapshots WHERE season = $1 AND id < (SELECT max(id) FROM snapshots WHERE season = $1)', [id]);
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }
  async members(season: number) {
    const r = await this.pool.query('SELECT m.*, a.name FROM members m JOIN accounts a ON a.id = m.account WHERE m.season = $1', [season]);
    return r.rows.map(x => ({ season: x.season, account: x.account, team: x.team, glory: Number(x.glory), active: x.active, joined: ms(x.joined)!, seen: ms(x.seen) ?? undefined, name: x.name }));
  }
  async setMember(m: MemberRow) {
    await this.pool.query(
      `INSERT INTO members (season, account, team, glory, active, joined) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (season, account) DO UPDATE SET team = EXCLUDED.team`,
      [m.season, m.account, m.team, m.glory, m.active, new Date(m.joined)]);
  }
  async removeMember(season: number, account: number) { await this.pool.query('DELETE FROM members WHERE season = $1 AND account = $2', [season, account]); }
  async memberSeen(season: number, account: number, now: number) { await this.pool.query('UPDATE members SET seen = $3 WHERE season = $1 AND account = $2', [season, account, new Date(now)]); }
  async invites(season: number) {
    const r = await this.pool.query('SELECT team, code FROM invites WHERE season = $1', [season]);
    return Object.fromEntries(r.rows.map(x => [x.team as number, x.code as string])) as Record<number, string>;
  }
  async setInvite(season: number, team: number, code: string) {
    await this.pool.query('INSERT INTO invites (season, team, code) VALUES ($1, $2, $3) ON CONFLICT (season, team) DO UPDATE SET code = EXCLUDED.code', [season, team, code]);
  }
  async award(season: number, list: { account: number; glory: number; active: number }[]) {
    if (!list.length) return;
    const c = await this.pool.connect();
    try {
      await c.query('BEGIN');
      for (const e of list) {
        await c.query('UPDATE members SET glory = glory + $3, active = active + $4 WHERE season = $1 AND account = $2', [season, e.account, e.glory, e.active]);
        if (e.glory) await c.query('UPDATE accounts SET glory = glory + $2 WHERE id = $1', [e.account, e.glory]);
      }
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }
  async saveSnapshot(season: number, time: number, data: Buffer) {
    await this.pool.query('INSERT INTO snapshots (season, time, data) VALUES ($1, $2, $3)', [season, time, data]);
    await this.pool.query(`DELETE FROM snapshots WHERE season = $1 AND id NOT IN (SELECT id FROM snapshots WHERE season = $1 ORDER BY id DESC LIMIT ${KEEP_SNAPSHOTS})`, [season]);
  }
  async loadSnapshot(season: number) {
    const r = await this.pool.query('SELECT time, data FROM snapshots WHERE season = $1 ORDER BY id DESC LIMIT 1', [season]);
    return r.rows[0] ? { time: r.rows[0].time as number, data: r.rows[0].data as Buffer } : null;
  }
  async ranking(limit: number) {
    const r = await this.pool.query('SELECT name, glory, crowns FROM accounts WHERE glory > 0 OR crowns > 0 ORDER BY glory DESC, crowns DESC LIMIT $1', [limit]);
    return r.rows.map(x => ({ name: x.name, glory: Number(x.glory), crowns: x.crowns }));
  }
  async close() { await this.pool?.end(); }
}
