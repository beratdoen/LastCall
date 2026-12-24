import path from "node:path";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { query, execScript, closeDb, resolveDriver, getDatabaseUrl } from "../server/db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, "../database/migrations");

export async function runMigrations() {
  if (!getDatabaseUrl()) {
    throw new Error("DATABASE_URL muss gesetzt sein, um Migrationen auszuführen.");
  }

  await query(`
    create table if not exists schema_migrations (
      version text primary key,
      applied_at timestamptz not null default now()
    )
  `);

  const appliedRows = await query("select version from schema_migrations");
  const applied = new Set(appliedRows.map((row) => row.version));

  const files = (await readdir(MIGRATIONS_DIR))
    .filter((file) => file.endsWith(".sql"))
    .sort();

  const executed = [];
  for (const file of files) {
    const version = file.replace(/\.sql$/i, "");
    if (applied.has(version)) continue;

    const sqlScript = await readFile(path.join(MIGRATIONS_DIR, file), "utf8");
    console.info(`[Migrate] Führe ${version} aus (${resolveDriver()})...`);
    await execScript(sqlScript);
    await query(
      `insert into schema_migrations (version) values ($1) on conflict (version) do nothing`,
      [version],
    );
    executed.push(version);
  }

  if (executed.length === 0) {
    console.info("[Migrate] Datenbank ist bereits auf dem neuesten Stand.");
  } else {
    console.info(`[Migrate] Erfolgreich angewendet: ${executed.join(", ")}`);
  }
  return executed;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  runMigrations()
    .then(() => closeDb())
    .catch(async (err) => {
      console.error("[Migrate Error]", err);
      await closeDb();
      process.exit(1);
    });
}
