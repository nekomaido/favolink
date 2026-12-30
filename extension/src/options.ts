import { settings, hostPattern, validateOrigin } from "./settings.js";
const form = document.querySelector("form")!;
const field = document.querySelector<HTMLInputElement>("#origin")!;
const quick = document.querySelector<HTMLInputElement>("#quick")!;
const status = document.querySelector("output")!;
const open = document.querySelector<HTMLAnchorElement>("#open")!;
const previous = await settings();
field.value = previous.origin;
quick.checked = previous.quick;
open.href = previous.origin;
form.oninput = () => {
  status.textContent = "";
  open.hidden = true;
};
form.onsubmit = async (e) => {
  e.preventDefault();
  try {
    const origin = validateOrigin(field.value);
    const pattern = hostPattern(origin);
    const granted =
      !quick.checked ||
      (await chrome.permissions.request({ origins: [pattern] }));
    if (!granted)
      throw Error(
        "Permission declined. Switch off one-click saving to use the editor.",
      );
    const old = await settings();
    await chrome.storage.local.set({ origin, quick: quick.checked });
    const prior = hostPattern(old.origin);
    if (old.quick && (!quick.checked || prior !== pattern))
      await chrome.permissions.remove({ origins: [prior] });
    field.value = origin;
    open.href = origin;
    open.hidden = false;
    status.textContent = "Settings saved.";
  } catch (e) {
    status.textContent =
      e instanceof Error ? e.message : "Unable to save settings.";
  }
};
