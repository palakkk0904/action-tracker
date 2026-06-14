// Local DB console for the SQLite file at ./data/app.db
//
// VIEW:
//   npm run db                       -> row counts for every table
//   npm run db -- actions            -> all rows in the `actions` table
//   npm run db -- "SELECT title, status, owner FROM actions WHERE owner='Rahul'"
//
// EDIT (INSERT / UPDATE / DELETE — runs the statement and reports rows changed):
//   npm run db -- "UPDATE actions SET status='Completed' WHERE title='API Integration'"
//   npm run db -- "DELETE FROM actions WHERE owner='Unassigned'"
//   npm run db -- "DELETE FROM meetings"        (cascades to its actions/decisions/risks/blockers)
//
// RESET everything:
//   npm run db -- reset                          (empties every table)
//
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const file = process.env.SQLITE_PATH || path.join(process.cwd(), "data", "app.db");
const db = new DatabaseSync(file);
db.exec("PRAGMA foreign_keys = ON;");

const arg = process.argv.slice(2).join(" ").trim();
const TABLES = ["meetings", "actions", "decisions", "risks", "blockers"];
// Statements that return rows vs. statements that mutate.
const READS = /^\s*(SELECT|PRAGMA|WITH|EXPLAIN)\b/i;

try {
  if (!arg) {
    console.log(`DB: ${file}\n`);
    for (const t of TABLES) {
      const { c } = db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get();
      console.log(`${t.padEnd(12)} ${c} rows`);
    }
    console.log(`\nView:  npm run db -- actions   |   npm run db -- "SELECT ..."`);
    console.log(`Edit:  npm run db -- "UPDATE actions SET status='Completed' WHERE id='...'"`);
    console.log(`Reset: npm run db -- reset`);
  } else if (arg.toLowerCase() === "reset") {
    // Delete children first to respect foreign keys, meetings last.
    for (const t of ["actions", "decisions", "risks", "blockers", "meetings"]) {
      db.prepare(`DELETE FROM ${t}`).run();
    }
    console.log("Database cleared. All tables are now empty.");
  } else if (TABLES.includes(arg)) {
    const rows = db.prepare(`SELECT * FROM ${arg}`).all();
    console.table(rows);
    console.log(`${rows.length} row(s)`);
  } else if (READS.test(arg)) {
    const rows = db.prepare(arg).all();
    console.table(rows);
    console.log(`${rows.length} row(s)`);
  } else {
    // INSERT / UPDATE / DELETE / DDL
    const info = db.prepare(arg).run();
    console.log(`OK — ${info.changes} row(s) changed.`);
  }
} catch (e) {
  console.error("Query failed:", e.message);
  process.exit(1);
}
