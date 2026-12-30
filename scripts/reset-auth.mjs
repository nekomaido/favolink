import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parse } from "jsonc-parser";
import { input, password, confirm } from "@inquirer/prompts";
import { credentials, derive } from "../server/credentials.ts";

function target(remote, directory) {
  if (!remote) return ["--local", "--persist-to", directory];
  const errors = [];
  const file = existsSync(".wrangler/recovery.json")
    ? ".wrangler/recovery.json"
    : "wrangler.jsonc";
  const config = parse(readFileSync(file, "utf8"), errors, {
    allowTrailingComma: true,
  });
  const db = config?.d1_databases?.find((entry) => entry.binding === "DB");
  if (
    errors.length ||
    !db?.database_id ||
    /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(db.database_id)
  )
    throw new Error(`Set the deployed DB database_id in ${file} first.`);
  const account = process.env.CLOUDFLARE_ACCOUNT_ID || config.account_id;
  if (!account || (config.account_id && config.account_id !== account))
    throw new Error(
      "Set CLOUDFLARE_ACCOUNT_ID to the deployed Worker’s account ID.",
    );
  console.log(
    "Cloudflare account",
    account,
    "D1",
    db.database_name,
    db.database_id,
  );
  return ["--remote", "--config", file];
}

export async function resetAuth(
  remote,
  directory = ".wrangler/library",
  prompts = { input, password, confirm },
) {
  const flags = target(remote, directory);
  if (!remote) console.log("Local D1", directory);
  function execute(sql) {
    const result = spawnSync(
      process.execPath,
      [
        "node_modules/wrangler/bin/wrangler.js",
        "d1",
        "execute",
        "DB",
        ...flags,
        "--json",
        "--command",
        sql,
      ],
      { encoding: "utf8", windowsHide: true },
    );
    if (result.status !== 0)
      throw new Error(
        "D1 command failed. Check the database, schema and Wrangler access.",
      );
    const rows = JSON.parse(result.stdout);
    if (!rows.length || rows.some((row) => !row.success))
      throw new Error("D1 command failed.");
    return rows;
  }
  const owner = execute("SELECT username FROM owner WHERE id=1")[0].results[0];
  if (!owner) throw new Error("No existing account to reset.");
  console.log("Current username", JSON.stringify(owner.username));
  const username = await prompts.input({
    message: "New username",
    default: owner.username,
  });
  const secret = await prompts.password({
    message: "New password (12–256 characters)",
  });
  const parsed = credentials.safeParse({ username, password: secret });
  if (!parsed.success)
    throw new Error(
      "Use 1–64 characters for the username and 12–256 for the password.",
    );
  if (secret !== (await prompts.password({ message: "Repeat password" })))
    throw new Error("Passwords did not match.");
  if (
    !(await prompts.confirm({
      message: `Reset the ${remote ? "REMOTE" : "local"} account and sign out all devices?`,
      default: false,
    }))
  )
    return;

  const salt = crypto.randomUUID();
  const digest = await derive(secret, salt);
  // Encode user input as a SQLite blob literal to keep it out of SQL syntax.
  const name = Buffer.from(parsed.data.username).toString("hex");
  const result = execute(`UPDATE owner SET username=CAST(X'${name}' AS TEXT),
    salt='${salt}', password='${digest}' WHERE id=1 RETURNING id;
    DELETE FROM sessions;`);
  if (result.length !== 2 || result[0].results[0]?.id !== 1)
    throw new Error(
      "Could not verify the reset. Check the account before retrying.",
    );
  console.log("Account reset. Sign in again on each device.");
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const args = process.argv.slice(2);
    if (args.length > 1 || (args.length && args[0] !== "--remote"))
      throw new Error(
        "Use npm run reset-auth or npm run reset-auth -- --remote",
      );
    await resetAuth(args[0] === "--remote");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
