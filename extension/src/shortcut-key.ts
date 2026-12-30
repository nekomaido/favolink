// Shared classic script for the options page and isolated content script.
function shortcutKey(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.altKey || e.metaKey) || e.getModifierState("AltGraph"))
    return "";
  if (!/^(Key[A-Z]|Digit[0-9])$/.test(e.code)) return "";
  return [
    e.ctrlKey && "Ctrl",
    e.altKey && "Alt",
    e.shiftKey && "Shift",
    e.metaKey && "Command",
    e.code.slice(-1),
  ]
    .filter(Boolean)
    .join("+");
}
