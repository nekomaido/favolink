import { settings, hostPattern, validateOrigin } from "./settings.js";
import { saveShortcuts } from "./shortcuts.js";

const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
const syncTheme = () => {
  document.documentElement.classList.toggle("dark", systemTheme.matches);
};
syncTheme();
systemTheme.addEventListener("change", syncTheme);

const form = document.querySelector("form")!;
const field = document.querySelector<HTMLInputElement>("#origin")!;
const quick = document.querySelector<HTMLInputElement>("#quick")!;
const status = document.querySelector("output")!;
const open = document.querySelector<HTMLAnchorElement>("#open")!;
const previous = await settings();
field.value = previous.origin;
quick.checked = previous.quick;
open.href = previous.origin;
const folder = document.querySelector<HTMLSelectElement>("#folder")!;
const section = document.querySelector<HTMLElement>("#destination")!;
const hint = document.querySelector<HTMLElement>("#hint")!;
section.hidden = !quick.checked;
let loaded = "";
async function loadFolders(origin: string, selected: number | null) {
  if (
    !quick.checked ||
    !(await chrome.permissions.contains({ origins: [hostPattern(origin)] }))
  )
    return;
  try {
    const response = await fetch(origin + "/api/v1/folders", {
      credentials: "include",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw Error();
    const rows = (await response.json()) as {
      id: number;
      title: string;
      parent: number | null;
    }[];
    if (validateOrigin(field.value) !== origin) return;
    folder.replaceChildren(new Option("Unorganized", ""));
    const walk = (parent: number | null, path: string) => {
      for (const f of rows.filter((r) => r.parent === parent)) {
        folder.add(new Option(path + f.title, String(f.id)));
        walk(f.id, path + f.title + " / ");
      }
    };
    walk(null, "");
    loaded = origin;
    folder.value = rows.some((f) => f.id === selected) ? String(selected) : "";
    hint.textContent =
      "Select a folder and save settings. The editor remembers its last folder separately.";
  } catch {
    hint.textContent =
      "Sign in to Favolink, then reopen these settings to load folders.";
  }
}
void loadFolders(previous.origin, previous.folder);
field.oninput = () => {
  loaded = "";
  folder.replaceChildren(new Option("Unorganized", ""));
  hint.textContent = "Save settings to load folders.";
};
form.oninput = () => {
  section.hidden = !quick.checked;
  status.textContent = "";
  open.hidden = true;
};
form.onsubmit = async (e) => {
  e.preventDefault();
  status.removeAttribute("data-error");
  try {
    const origin = validateOrigin(field.value);
    const pattern = hostPattern(origin);
    const shortcuts = await saveShortcuts(quick.checked ? pattern : undefined);
    const old = await settings();
    const destination =
      loaded === origin
        ? Number(folder.value) || null
        : origin === old.origin
          ? old.folder
          : null;
    await chrome.storage.local.set({
      origin,
      quick: quick.checked,
      folder: destination,
    });
    if (quick.checked && loaded !== origin)
      void loadFolders(origin, destination);
    const prior = hostPattern(old.origin);
    if (!shortcuts && old.quick && (!quick.checked || prior !== pattern))
      await chrome.permissions.remove({ origins: [prior] });
    field.value = origin;
    open.href = origin;
    open.hidden = false;
    status.textContent = "Settings saved.";
  } catch (e) {
    status.setAttribute("data-error", "");
    status.textContent =
      e instanceof Error ? e.message : "Unable to save settings.";
  }
};
