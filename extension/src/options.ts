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
let previous = await settings();
field.value = previous.origin;
quick.checked = previous.quick;
const openLabel = open.querySelector("span")!;
function showSite(origin: string, authenticated = false) {
  open.href = authenticated ? origin : origin + "/login";
  openLabel.textContent = authenticated
    ? "Open Favolink"
    : "Sign in to Favolink";
  open.hidden = false;
}
showSite(previous.origin);
const folder = document.querySelector<HTMLSelectElement>("#folder")!;
const section = document.querySelector<HTMLElement>("#destination")!;
const hint = document.querySelector<HTMLElement>("#hint")!;
section.hidden = !quick.checked;
let loaded = "";
let retryOnFocus: string | null = null;
let request = 0;
function unavailable(message: string) {
  loaded = "";
  folder.disabled = true;
  folder.replaceChildren(new Option("Unorganized", ""));
  hint.textContent = message;
}
async function loadFolders(
  origin: string,
  selected: number | null,
  ask = false,
) {
  const current = ++request;
  if (!quick.checked) return;
  retryOnFocus = null;
  unavailable("Loading folders…");
  try {
    const access = { origins: [hostPattern(origin)] };
    const granted = ask
      ? await chrome.permissions.request(access)
      : await chrome.permissions.contains(access);
    if (current !== request) return;
    if (!granted) {
      unavailable("Save settings and allow site access to load folders.");
      return;
    }
    const response = await fetch(origin + "/api/v1/folders", {
      credentials: "include",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (current !== request) return;
    if (response.status === 401) {
      retryOnFocus = origin;
      showSite(origin);
      unavailable("Sign in with your Favolink password to load folders.");
      return;
    }
    if (!response.ok) throw Error();
    const rows = (await response.json()) as {
      id: number;
      title: string;
      parent: number | null;
    }[];
    if (current !== request || validateOrigin(field.value) !== origin) return;
    showSite(origin, true);
    folder.disabled = false;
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
    hint.textContent = rows.length ? "" : "This library has no folders yet.";
  } catch {
    if (current !== request) return;
    unavailable(
      "Could not load folders. Check your Favolink address and save again.",
    );
  }
}
void loadFolders(previous.origin, previous.folder);
function refreshAfterLogin() {
  if (document.hidden || !retryOnFocus || !quick.checked) return;
  void loadFolders(
    retryOnFocus,
    retryOnFocus === previous.origin ? previous.folder : null,
  );
}
window.addEventListener("focus", refreshAfterLogin);
document.addEventListener("visibilitychange", refreshAfterLogin);
section.addEventListener("pointerenter", refreshAfterLogin);
field.oninput = () => {
  request++;
  retryOnFocus = null;
  open.hidden = true;
  unavailable("Save settings to load folders from this address.");
};
quick.onchange = () => {
  if (!quick.checked) {
    request++;
    retryOnFocus = null;
    return;
  }
  try {
    const origin = validateOrigin(field.value);
    const selected =
      loaded === origin
        ? Number(folder.value) || null
        : previous.origin === origin
          ? previous.folder
          : null;
    void loadFolders(origin, selected, true);
  } catch {
    unavailable(
      "Enter your Favolink address and save settings to load folders.",
    );
  }
};
form.oninput = () => {
  section.hidden = !quick.checked;
  status.textContent = "";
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
    const saved = { origin, quick: quick.checked, folder: destination };
    await chrome.storage.local.set(saved);
    previous = saved;
    const prior = hostPattern(old.origin);
    if (!shortcuts && old.quick && (!quick.checked || prior !== pattern))
      await chrome.permissions.remove({ origins: [prior] });
    field.value = origin;
    showSite(origin, loaded === origin);
    if (quick.checked) void loadFolders(origin, destination);
    status.textContent = "Settings saved.";
  } catch (e) {
    status.setAttribute("data-error", "");
    status.textContent =
      e instanceof Error ? e.message : "Unable to save settings.";
  }
};
