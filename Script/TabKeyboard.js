(function () {
  "use strict";

  document.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const current = event.target.closest?.('[role="tab"]'), list = current?.closest('[role="tablist"]');
    if (!list) return;
    const tabs = Array.from(list.querySelectorAll('[role="tab"]')).filter(tab => !tab.disabled && !tab.hidden);
    const index = tabs.indexOf(current);
    if (index < 0 || !tabs.length) return;
    const target = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    event.preventDefault();
    tabs[target].click();
    (list.querySelector('[role="tab"][aria-selected="true"]') || tabs[target]).focus();
  });
})();
