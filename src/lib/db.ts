// ---------------------------------------------------------------------------
// libSQL / Turso database + a tiny Supabase-compatible query builder.
//
// Uses @libsql/client, which talks to:
//   • a local SQLite file in dev   (TURSO_DATABASE_URL=file:./data/app.db, default)
//   • Turso's hosted libSQL in prod (TURSO_DATABASE_URL=libsql://...turso.io
//                                    + TURSO_AUTH_TOKEN=...)
// Same code path either way — no server, free Turso tier in production.
//
// The exported `supabaseAdmin` mimics just enough of the Supabase JS API
// (from / select / insert / update / delete / eq / ilike / gte / lte /
// order / limit / single / count+head) that the existing API routes and
// server components keep working unchanged.
// ---------------------------------------------------------------------------

import { createClient, type Client, type InValue } from "@libsql/client";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// Columns stored as JSON text and re-hydrated to objects on read.
const JSON_COLUMNS: Record<string, string[]> = { meetings: ["summary", "attendees"] };

const SCHEMA = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meetings (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  meeting_type  TEXT NOT NULL DEFAULT 'All Hands'
                  CHECK (meeting_type IN ('All Hands','Delivery Update','Client Meeting')),
  meeting_date  TEXT NOT NULL DEFAULT (date('now')),
  source_text   TEXT NOT NULL,
  summary       TEXT NOT NULL DEFAULT '{}',
  attendees     TEXT NOT NULL DEFAULT '[]',
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS meetings_date_idx ON meetings (meeting_date DESC);
CREATE INDEX IF NOT EXISTS meetings_type_idx ON meetings (meeting_type);
-- Backs the "same date + same type => same meeting" lookup in /api/process-meeting.
CREATE INDEX IF NOT EXISTS meetings_date_type_idx ON meetings (meeting_date, meeting_type);

CREATE TABLE IF NOT EXISTS actions (
  id            TEXT PRIMARY KEY,
  meeting_id    TEXT REFERENCES meetings(id) ON DELETE SET NULL,
  title         TEXT NOT NULL,
  description   TEXT DEFAULT '',
  owner         TEXT DEFAULT 'Unassigned',
  due_date      TEXT,
  priority      TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('High','Medium','Low')),
  status        TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','In Progress','Blocked','Completed','Cancelled')),
  category      TEXT NOT NULL DEFAULT 'General' CHECK (category IN ('Delivery','Project','Business','Marketing','Admin','Operations','General')),
  project_name  TEXT DEFAULT 'General',
  comments      TEXT DEFAULT '',
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS actions_status_idx  ON actions (status);
CREATE INDEX IF NOT EXISTS actions_owner_idx    ON actions (lower(owner));
CREATE INDEX IF NOT EXISTS actions_category_idx ON actions (category);
CREATE INDEX IF NOT EXISTS actions_project_idx  ON actions (lower(project_name));
CREATE INDEX IF NOT EXISTS actions_due_idx      ON actions (due_date);
CREATE INDEX IF NOT EXISTS actions_meeting_idx  ON actions (meeting_id);

CREATE TABLE IF NOT EXISTS decisions (
  id          TEXT PRIMARY KEY,
  meeting_id  TEXT REFERENCES meetings(id) ON DELETE CASCADE,
  decision    TEXT NOT NULL,
  owner       TEXT DEFAULT 'Unassigned',
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS decisions_meeting_idx ON decisions (meeting_id);

CREATE TABLE IF NOT EXISTS risks (
  id          TEXT PRIMARY KEY,
  meeting_id  TEXT REFERENCES meetings(id) ON DELETE CASCADE,
  risk        TEXT NOT NULL,
  severity    TEXT NOT NULL DEFAULT 'Medium' CHECK (severity IN ('High','Medium','Low')),
  owner       TEXT DEFAULT 'Unassigned',
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS risks_meeting_idx ON risks (meeting_id);

CREATE TABLE IF NOT EXISTS blockers (
  id            TEXT PRIMARY KEY,
  meeting_id    TEXT REFERENCES meetings(id) ON DELETE CASCADE,
  blocker       TEXT NOT NULL,
  project_name  TEXT DEFAULT 'General',
  owner         TEXT DEFAULT 'Unassigned',
  severity      TEXT NOT NULL DEFAULT 'Medium' CHECK (severity IN ('High','Medium','Low')),
  status        TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','Resolved')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS blockers_meeting_idx ON blockers (meeting_id);
CREATE INDEX IF NOT EXISTS blockers_status_idx  ON blockers (status);

CREATE TABLE IF NOT EXISTS action_logs (
  id          TEXT PRIMARY KEY,
  action_id   TEXT NOT NULL,
  field       TEXT NOT NULL,
  old_value   TEXT,
  new_value   TEXT,
  changed_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS action_logs_action_idx ON action_logs (action_id);
`;

// Cache the client + schema bootstrap across hot reloads / invocations.
const globalForDb = globalThis as unknown as {
  __turso?: Client;
  __schemaReady?: Promise<void>;
};

function getClient(): Client {
  if (globalForDb.__turso) return globalForDb.__turso;
  const url = process.env.TURSO_DATABASE_URL || "file:./data/app.db";
  const authToken = process.env.TURSO_AUTH_TOKEN;
  // For local file URLs, make sure the parent directory exists.
  if (url.startsWith("file:")) {
    const filePath = path.resolve(url.slice("file:".length));
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
  }
  const client = createClient({ url, authToken });
  globalForDb.__turso = client;
  return client;
}

function ensureSchema(): Promise<void> {
  if (!globalForDb.__schemaReady) {
    globalForDb.__schemaReady = getClient()
      .executeMultiple(SCHEMA)
      .catch((e) => {
        // Reset so a later request can retry the bootstrap.
        globalForDb.__schemaReady = undefined;
        throw e;
      });
  }
  return globalForDb.__schemaReady;
}

// --------------------------- value (de)serialization ----------------------

function encode(table: string, column: string, value: unknown): InValue {
  if (value === undefined || value === null) return null;
  if (JSON_COLUMNS[table]?.includes(column)) return JSON.stringify(value);
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "object") return JSON.stringify(value);
  return value as InValue;
}

function rowToObject(columns: string[], row: unknown[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (let i = 0; i < columns.length; i++) out[columns[i]] = row[i];
  return out;
}

function decodeRow(table: string, row: Record<string, unknown>): Record<string, unknown> {
  const cols = JSON_COLUMNS[table];
  if (cols) {
    for (const c of cols) {
      if (typeof row[c] === "string") {
        try {
          row[c] = JSON.parse(row[c] as string);
        } catch {
          /* leave raw string if it isn't valid JSON */
        }
      }
    }
  }
  return row;
}

// ------------------------------- query builder ----------------------------

type Filter = { type: "eq" | "ilike" | "gte" | "lte"; col: string; val: unknown };
type Result<T> = { data: T; error: { message: string } | null; count: number | null };

// Default `data` to `any` so callers can cast results to their domain types
// (e.g. `data as Action[]`) just like the real @supabase/supabase-js client.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
class QueryBuilder<T = any> implements PromiseLike<Result<T>> {
  private op: "select" | "insert" | "update" | "delete" = "select";
  private columns = "*";
  private filters: Filter[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private limitN: number | null = null;
  private wantSingle = false;
  private returnRows = false; // for insert/update: did caller chain .select()?
  private headMode = false;
  private countMode = false;
  private payload: Record<string, unknown>[] | null = null;

  constructor(private table: string) {}

  select(columns = "*", opts?: { count?: string; head?: boolean }) {
    if (this.op === "insert" || this.op === "update") {
      this.returnRows = true; // .insert(...).select() => return the affected rows
    } else {
      this.op = "select";
    }
    if (typeof columns === "string" && columns.trim()) this.columns = columns;
    if (opts?.count) this.countMode = true;
    if (opts?.head) this.headMode = true;
    return this;
  }

  insert(rows: Record<string, unknown> | Record<string, unknown>[]) {
    this.op = "insert";
    this.payload = Array.isArray(rows) ? rows : [rows];
    return this;
  }

  update(patch: Record<string, unknown>) {
    this.op = "update";
    this.payload = [patch];
    return this;
  }

  delete() {
    this.op = "delete";
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push({ type: "eq", col, val });
    return this;
  }
  ilike(col: string, val: unknown) {
    this.filters.push({ type: "ilike", col, val });
    return this;
  }
  gte(col: string, val: unknown) {
    this.filters.push({ type: "gte", col, val });
    return this;
  }
  lte(col: string, val: unknown) {
    this.filters.push({ type: "lte", col, val });
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, asc: opts?.ascending !== false });
    return this;
  }
  limit(n: number) {
    this.limitN = n;
    return this;
  }
  single() {
    this.wantSingle = true;
    return this;
  }

  // makes the builder awaitable
  then<R1 = Result<T>, R2 = never>(
    onfulfilled?: ((value: Result<T>) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null
  ): PromiseLike<R1 | R2> {
    const run = this.execute().catch(
      (e: unknown): Result<T> => ({
        data: (this.wantSingle ? null : []) as T,
        error: { message: (e as Error)?.message ?? String(e) },
        count: null,
      })
    );
    return run.then(onfulfilled, onrejected);
  }

  // --------------------------------------------------------------------------

  private buildWhere(): { clause: string; params: InValue[] } {
    if (!this.filters.length) return { clause: "", params: [] };
    const parts: string[] = [];
    const params: InValue[] = [];
    for (const f of this.filters) {
      switch (f.type) {
        case "eq":
          parts.push(`${f.col} = ?`);
          break;
        case "ilike":
          parts.push(`${f.col} LIKE ? COLLATE NOCASE`);
          break;
        case "gte":
          parts.push(`${f.col} >= ?`);
          break;
        case "lte":
          parts.push(`${f.col} <= ?`);
          break;
      }
      params.push(f.val as InValue);
    }
    return { clause: ` WHERE ${parts.join(" AND ")}`, params };
  }

  private buildTail(): string {
    let tail = "";
    if (this.orders.length) {
      tail += " ORDER BY " + this.orders.map((o) => `${o.col} ${o.asc ? "ASC" : "DESC"}`).join(", ");
    }
    if (this.limitN != null) tail += ` LIMIT ${Number(this.limitN)}`;
    return tail;
  }

  private async query(sql: string, params: InValue[]): Promise<Record<string, unknown>[]> {
    const client = getClient();
    const rs = await client.execute({ sql, args: params });
    return rs.rows.map((r) => rowToObject(rs.columns, r as unknown as unknown[]));
  }

  private async execute(): Promise<Result<T>> {
    await ensureSchema();
    const client = getClient();
    const ok = (data: unknown, count: number | null = null): Result<T> => ({ data: data as T, error: null, count });

    if (this.op === "select") {
      const { clause, params } = this.buildWhere();
      if (this.headMode || this.countMode) {
        const countRows = await this.query(`SELECT COUNT(*) AS c FROM ${this.table}${clause}`, params);
        const count = Number(countRows[0]?.c ?? 0);
        if (this.headMode) return ok(null, count);
        const rows = await this.query(`SELECT ${this.columns} FROM ${this.table}${clause}${this.buildTail()}`, params);
        return ok(rows.map((r) => decodeRow(this.table, r)), count);
      }
      const rows = await this.query(`SELECT ${this.columns} FROM ${this.table}${clause}${this.buildTail()}`, params);
      const decoded = rows.map((r) => decodeRow(this.table, r));
      return ok(this.wantSingle ? decoded[0] ?? null : decoded);
    }

    if (this.op === "insert") {
      // One statement per row, sent as a single batch (one round trip instead
      // of one per row), with RETURNING so `.select()` needs no follow-up read.
      const tail = this.returnRows ? " RETURNING *" : "";
      const stmts = (this.payload ?? []).map((raw) => {
        const row: Record<string, unknown> = { ...raw };
        if (!row.id) row.id = randomUUID();
        const cols = Object.keys(row);
        return {
          sql: `INSERT INTO ${this.table} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})${tail}`,
          args: cols.map((c) => encode(this.table, c, row[c])),
        };
      });
      if (!stmts.length) return ok(this.returnRows && !this.wantSingle ? [] : null);

      const sets =
        stmts.length === 1 ? [await client.execute(stmts[0])] : await client.batch(stmts, "write");
      if (!this.returnRows) return ok(null);

      const rows = sets.flatMap((rs) =>
        rs.rows.map((r) => decodeRow(this.table, rowToObject(rs.columns, r as unknown as unknown[])))
      );
      return ok(this.wantSingle ? rows[0] ?? null : rows);
    }

    if (this.op === "update") {
      const patch: Record<string, unknown> = { ...(this.payload?.[0] ?? {}) };
      if (this.table === "actions" && !("updated_at" in patch)) {
        patch.updated_at = new Date().toISOString().slice(0, 19).replace("T", " ");
      }
      const cols = Object.keys(patch);
      const { clause, params: whereParams } = this.buildWhere();
      if (!cols.length) {
        // Nothing to write — fall back to a plain read of the matched rows.
        if (!this.returnRows) return ok(null);
        const rows = (await this.query(`SELECT * FROM ${this.table}${clause}`, whereParams)).map((r) =>
          decodeRow(this.table, r)
        );
        return ok(this.wantSingle ? rows[0] ?? null : rows);
      }

      // RETURNING lets `.select()` reuse the write's round trip instead of
      // issuing a second read.
      const setClause = cols.map((c) => `${c} = ?`).join(", ");
      const setParams = cols.map((c) => encode(this.table, c, patch[c]));
      const rs = await client.execute({
        sql: `UPDATE ${this.table} SET ${setClause}${clause}${this.returnRows ? " RETURNING *" : ""}`,
        args: [...setParams, ...whereParams],
      });
      if (!this.returnRows) return ok(null);
      const rows = rs.rows.map((r) =>
        decodeRow(this.table, rowToObject(rs.columns, r as unknown as unknown[]))
      );
      return ok(this.wantSingle ? rows[0] ?? null : rows);
    }

    // delete
    const { clause, params } = this.buildWhere();
    await client.execute({ sql: `DELETE FROM ${this.table}${clause}`, args: params });
    return ok(null);
  }
}

export const supabaseAdmin = {
  from(table: string) {
    return new QueryBuilder(table);
  },
};
