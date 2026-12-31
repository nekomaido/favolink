import { openLibrary } from "./database.mjs";
import { replacement } from "../../scripts/new-credentials.mjs";

const db = openLibrary(process.env.DATA_DIR || "./.favolink");
try {
  const owner = await db.prepare("SELECT id FROM owner WHERE id=1").first();
  const updated = await replacement(owner, false);
  if (updated) {
    await db.batch([
      db
        .prepare("UPDATE owner SET salt=?, password=? WHERE id=1")
        .bind(updated.salt, updated.digest),
      db.prepare("DELETE FROM sessions"),
    ]);
    console.log("Password reset. Sign in again on each device.");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  db.close();
}
