const hint = document.querySelector<HTMLElement>("#keyHint")!;
const button = document.querySelector<HTMLButtonElement>("#saveKey")!;
const clear = document.querySelector<HTMLButtonElement>('[data-clear="saveKey"]')!;
let { saveKey } = await chrome.storage.local.get({ saveKey: "" }) as { saveKey: string };
const hosts = ["https://*/*", "http://*/*"];
const id = "favolink-shortcuts";
let recording = false;

function render() {
  button.textContent = recording ? "Press keys…" : saveKey || "Record";
  button.setAttribute("aria-pressed", String(recording));
  clear.disabled = !saveKey;
  hint.textContent = recording ? "Press a shortcut or Esc to cancel." : "";
}
button.onclick = () => {
  recording = !recording;
  render();
};
button.onblur = () => {
  recording = false;
  render();
};
clear.onclick = () => {
  saveKey = "";
  button.dispatchEvent(new Event("input", { bubbles: true }));
  render();
};
document.addEventListener(
  "keydown",
  (e) => {
    if (!recording || e.key === "Tab") return;
    e.preventDefault();
    if (e.repeat || ["Control", "Alt", "Shift", "Meta"].includes(e.key)) return;
    if (e.key !== "Escape") {
      const key = shortcutKey(e);
      if (!key) {
        hint.textContent = "Use Ctrl, Alt or Command with a letter or number.";
        return;
      }
      saveKey = key;
      button.dispatchEvent(new Event("input", { bubbles: true }));
    }
    recording = false;
    render();
  },
  true,
);
render();

export async function saveShortcuts(quickHost?: string) {
  const enabled = Boolean(saveKey);
  const origins = [
    ...(enabled ? hosts : []),
    ...(quickHost ? [quickHost] : []),
  ];
  if (origins.length && !(await chrome.permissions.request({ origins })))
    throw Error(
      "Site access declined. Clear the shortcut or disable one-click saving and retry.",
    );
  const [script] = await chrome.scripting.getRegisteredContentScripts({
    ids: [id],
  });
  if (enabled && !script) {
    await chrome.scripting.registerContentScripts([
      {
        id,
        matches: hosts,
        js: ["shortcut-key.js", "page-shortcuts.js"],
      },
    ]);
  }
  await chrome.storage.local.set({ saveKey });
  if (!enabled && script) {
    await chrome.scripting.unregisterContentScripts({ ids: [id] });
    await chrome.permissions.remove({ origins: hosts });
    if (
      quickHost &&
      !(await chrome.permissions.contains({ origins: [quickHost] }))
    )
      throw Error(
        "Shortcut cleared. Save again to allow one-click saving on your Favolink site.",
      );
  }
  return enabled;
}
