import { z } from "zod";
export const credentials = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(12).max(256),
});
export const bytes = (s: string) => new TextEncoder().encode(s);
const hex = (b: ArrayBuffer) =>
  Array.from(new Uint8Array(b), (v) => v.toString(16).padStart(2, "0")).join(
    "",
  );
export async function hash(s: string) {
  return hex(await crypto.subtle.digest("SHA-256", bytes(s)));
}
export async function derive(password: string, salt: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        salt: bytes(salt),
        iterations: 100000,
      },
      key,
      256,
    ),
  );
}
