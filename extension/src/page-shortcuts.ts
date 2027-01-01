void (async () => {
  let { saveKey } = await chrome.storage.local.get({ saveKey: "" }) as { saveKey: string };
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.saveKey) saveKey = String(changes.saveKey.newValue ?? "");
  });
  window.addEventListener(
    "keydown",
    (e) => {
      if (
        !(e.ctrlKey || e.altKey || e.metaKey) ||
        !e.isTrusted ||
        e.isComposing ||
        e.repeat ||
        !chrome.runtime?.id ||
        !document.hasFocus() ||
        e
          .composedPath()
          .some(
            (node) =>
              node instanceof HTMLElement &&
              (node.isContentEditable ||
                node.matches("input,textarea,select,[role=textbox]")),
          )
      )
        return;
      const key = shortcutKey(e);
      if (!key || key !== saveKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      void chrome.runtime.sendMessage({ action: "page-shortcut" });
    },
    true,
  );
})();
