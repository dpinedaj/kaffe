// Mock of the one new setting, "Colours", for the restyled copy of the app. Not app code: the build writes the real one.
(() => {
  const KEY = "kaffe.colours";
  const STYLES = [
    ["latte", "Honey latte", "Latte con miel"],
    ["cherry", "Coffee cherry", "Cereza de café"],
    ["green", "Kaffe green", "Verde Kaffe"],
  ];
  const root = document.documentElement;
  const known = (v) => STYLES.some(([id]) => id === v);
  let choice = "latte";
  try {
    const saved = localStorage.getItem(KEY);
    if (known(saved)) choice = saved;
  } catch { /* storage unavailable: the choice lasts for this visit */ }
  root.dataset.style = choice;

  function choose(id) {
    choice = root.dataset.style = id;
    try { localStorage.setItem(KEY, id); } catch { /* as above */ }
    paint();
  }

  // Sets only what differs, so the observer that calls it comes to rest.
  function paint() {
    const theme = [...document.querySelectorAll('[role="menu"] > div > span')].find((s) => /^(Theme|Tema)$/.test(s.textContent));
    if (!theme) return;
    const after = theme.parentElement;
    let row = after.parentElement.querySelector("[data-colours-row]");
    if (!row) {
      row = document.createElement("div");
      row.dataset.coloursRow = "";
      row.innerHTML = '<span id="colours-label"></span><div role="group" aria-labelledby="colours-label">'
        + STYLES.map(([id]) => `<button type="button" data-colour="${id}"><i aria-hidden="true"></i><span></span></button>`).join("")
        + "</div>";
      row.addEventListener("click", (e) => {
        const button = e.target.closest("button[data-colour]");
        if (button) choose(button.dataset.colour);
      });
      after.after(row);
    }
    const es = theme.textContent === "Tema";
    const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
    set(row.firstElementChild, es ? "Colores" : "Colours");
    for (const [id, en, name] of STYLES) {
      const button = row.querySelector(`[data-colour="${id}"]`);
      set(button.lastElementChild, es ? name : en);
      const pressed = String(id === choice);
      if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
    }
  }
  new MutationObserver(paint).observe(root, { childList: true, subtree: true, characterData: true });
})();
