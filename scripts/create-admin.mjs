import { query, closeDb } from "../server/db.js";
import { hashPassword } from "../server/auth.js";

/**
 * Nutzung:
 *   node scripts/create-admin.mjs admin@lastcall.at "SicheresPasswort123" "Dein Name"
 * Falls die E-Mail schon existiert, wird der Account zum Admin befördert.
 */
async function main() {
  const [, , emailArg, passwordArg, nameArg] = process.argv;
  const email = String(emailArg || process.env.ADMIN_EMAIL || "").trim().toLowerCase();

  if (!email) {
    console.error("Verwendung: npm run create-admin -- <email> [passwort] [name]");
    process.exit(1);
  }

  const existing = await query("select id, email, role from users where lower(email) = $1 limit 1", [email]);
  if (existing[0]) {
    await query("update users set role = 'admin', email_verified = true, updated_at = now() where id = $1", [
      existing[0].id,
    ]);
    console.info(`[Admin] Bestehendes Konto ${email} wurde zum Admin befördert.`);
    return;
  }

  if (!passwordArg || passwordArg.length < 8) {
    console.error("Für ein neues Admin-Konto wird ein Passwort mit mindestens 8 Zeichen benötigt.");
    process.exit(1);
  }

  const hash = await hashPassword(passwordArg);
  await query(
    `insert into users (email, password_hash, full_name, role, email_verified)
     values ($1, $2, $3, 'admin', true)`,
    [email, hash, nameArg || "LAST CALL Admin"],
  );
  console.info(`[Admin] Neues Admin-Konto erstellt: ${email}`);
}

main()
  .then(() => closeDb())
  .catch(async (err) => {
    console.error("[Admin Script Error]", err);
    await closeDb();
    process.exit(1);
  });
