import { password, confirm } from "@inquirer/prompts";
import { passwordSchema, derive } from "../server/credentials.ts";

export async function replacement(
  owner,
  remote,
  prompts = { password, confirm },
) {
  if (!owner) throw new Error("No password has been set yet.");
  const secret = await prompts.password({
    message: "New password (12–256 characters)",
  });
  if (!passwordSchema.safeParse(secret).success)
    throw new Error("Use 12-256 characters for the password.");
  if (secret !== (await prompts.password({ message: "Repeat password" })))
    throw new Error("Passwords did not match.");
  if (
    !(await prompts.confirm({
      message: `Reset the ${remote ? "REMOTE" : "local"} password and sign out all devices?`,
      default: false,
    }))
  )
    return;

  const salt = crypto.randomUUID();
  const digest = await derive(secret, salt);
  return { salt, digest };
}
