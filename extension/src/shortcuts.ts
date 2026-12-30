const hint = document.querySelector<HTMLElement>("#keyHint")!;
const buttons = ["saveKey", "reviewKey"].map(
  (id) => document.getElementById(id) as HTMLButtonElement,
);
const keys = (await chrome.storage.local.get({
  saveKey: "",
  reviewKey: "",
})) as Record<string, string>;
const hosts = ["https://*/*", "http://*/*"];
const id = "favolink-shortcuts";
let recording: HTMLButtonElement | undefined;

function render() {
  for (const button of buttons) {
    button.textContent =
      button === recording ? "Press keys…" : keys[button.id] || "Record";
    button.setAttribute("aria-pressed", String(button === recording));
    document.querySelector<HTMLButtonElement>(
      `[data-clear="${button.id}"]`,
    )!.disabled = !keys[button.id];
  }
}
for (const button of buttons) {
  button.onclick = () => {
    recording = recording === button ? undefined : button;
    hint.textContent = recording ? "Press a shortcut or Esc to cancel." : "";
    render();
  };
  button.onblur = () => {
    recording = undefined;
    hint.textContent = "";
    render();
  };
  document.querySelector<HTMLButtonElement>(
    `[data-clear="${button.id}"]`,
  )!.onclick = () => {
    keys[button.id] = "";
    button.dispatchEvent(new Event("input", { bubbles: true }));
    render();
  };
}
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
      if (buttons.some((b) => b !== recording && keys[b.id] === key)) {
        hint.textContent = "Already assigned. Choose another combination.";
        return;
      }
      keys[recording.id] = key;
      recording.dispatchEvent(new Event("input", { bubbles: true }));
    }
    recording = undefined;
    hint.textContent = "";
    render();
  },
  true,
);
render();

export async function saveShortcuts(quickHost?: string) {
  const enabled = Boolean(keys.saveKey || keys.reviewKey);
  const origins = [
    ...(enabled ? hosts : []),
    ...(quickHost ? [quickHost] : []),
  ];
  if (origins.length && !(await chrome.permissions.request({ origins })))
    throw Error(
      "Site access declined. Clear custom shortcuts or disable one-click saving and retry.",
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
  await chrome.storage.local.set(keys);
  if (!enabled && script) {
    await chrome.scripting.unregisterContentScripts({ ids: [id] });
    await chrome.permissions.remove({ origins: hosts });
    if (
      quickHost &&
      !(await chrome.permissions.contains({ origins: [quickHost] }))
    )
      throw Error(
        "Shortcuts cleared. Save again to allow one-click saving on your Favolink site.",
      );
  }
  return enabled;
}
