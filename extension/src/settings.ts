export const defaultOrigin = "http://127.0.0.1:8787";
export function validateOrigin(value: string) {
  const u = new URL(value.trim());
  if (
    (u.protocol !== "https:" &&
      !(
        u.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(u.hostname)
      )) ||
    u.username ||
    u.password ||
    u.pathname !== "/" ||
    u.search ||
    u.hash
  )
    throw Error(
      "Use the Favolink site address without a path. HTTP is only supported on localhost or 127.0.0.1.",
    );
  return u.origin;
}
export function hostPattern(origin: string) {
  const u = new URL(origin);
  return u.protocol + "//" + u.hostname + "/*";
}
export async function settings() {
  const { origin, quick, folder } = await chrome.storage.local.get({
    origin: defaultOrigin,
    quick: false,
    folder: null,
  });
  return {
    origin: validateOrigin(String(origin)),
    quick: quick === true,
    folder:
      typeof folder === "number" && Number.isSafeInteger(folder) && folder > 0
        ? folder
        : null,
  };
}
