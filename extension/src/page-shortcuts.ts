void (async () => {
  const keys = await chrome.storage.local.get({ saveKey: "", reviewKey: "" });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    for (const key of ["saveKey", "reviewKey"]) {
      if (changes[key]) keys[key] = changes[key].newValue;
    }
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
      if (!key || (key !== keys.saveKey && key !== keys.reviewKey)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      void chrome.runtime.sendMessage({
        action: "page-shortcut",
        review: key === keys.reviewKey,
      });
    },
    true,
  );
})();
