// First visit: on a phone a note that this is only a preview, then the three choices everything else builds on (kind of
// ring, cams, layout), made with the real buttons of the top bar. Until then the rest of the page is locked.
const KEY = "it2-ring-studio-start";
const seen = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const keep = (what) => { try { localStorage.setItem(KEY, JSON.stringify({ ...seen(), [what]: true })); } catch { /* blocked: it shows again next time */ } };
const isPhone = () => /iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent) || (matchMedia("(pointer: coarse)").matches && Math.min(innerWidth, innerHeight) < 600);

const $ = (id) => document.getElementById(id), all = (q) => [...document.querySelectorAll(q)], root = document.documentElement;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// openLayout, closeLayout: the layout menu; fixed(): is there nothing to choose in it?
export function createWelcome({ openLayout, closeLayout, fixed }) {
  const LOCK = () => [$("stage"), $("low"), ...all("header h1, header .acts, [data-kind], [data-arms], #layout, #explode")];
  const STEPS = [
    { ask: () => all("[data-kind]"), bar: ".kinds", title: "Which ring do you want?", text: () => "<b>Normal</b> is the standard light ring. <b>WLED</b> has a color strip inside that lights up the front and the outside." },
    { ask: () => all("[data-arms]"), bar: ".arms", title: "How many cameras?", text: () => "Choose <b>3</b> or <b>4</b>. The ring gets a place for every camera arm." },
    { ask: () => [$("layout")], bar: ".arms", title: "Choose your layout", text: () => (fixed() ? "Nothing to choose here: this ring is round, and four arms always stand as an X." : "The shape of the ring and where the arms stand. Not sure? Leave it as it is."), last: true },
  ];
  let at = -1, end = null;
  const card = $("tour");

  function lock(free = []) {
    for (const e of LOCK()) e.inert = at !== -1 && !free.includes(e);
  }
  function place() {
    if (at < 0) return;
    const s = STEPS[at], menu = !!s.last && !fixed(), side = menu && innerHeight < 560 && innerWidth < 1100, low = menu && !side && innerWidth < 1100; // the layout menu needs the room below the bar: the card goes to the bottom, on a phone held sideways beside it
    card.classList.toggle("low", low);
    card.classList.toggle("side", side);
    root.classList.toggle("beside", side);
    const r = s.ask().map((e) => e.getBoundingClientRect()), mid = (r[0].left + r.at(-1).right) / 2, w = card.offsetWidth;
    const x = side ? innerWidth - w - 12 : low ? (innerWidth - w) / 2 : Math.min(innerWidth - w - 12, Math.max(12, mid - w / 2));
    card.style.left = `${x}px`;
    card.style.top = low ? "auto" : `${document.querySelector(s.bar).getBoundingClientRect().bottom + (side ? 12 : 18)}px`;
    card.style.setProperty("--tip", `${mid - x}px`);
    root.style.setProperty("--tour", `${low ? card.offsetHeight + 20 : 0}px`);
  }
  function show(n) {
    at = n;
    const s = STEPS[n], free = s.ask();
    root.dataset.tour = n + 1;
    lock(free);
    closeLayout();
    for (const e of all(".asked")) e.classList.remove("asked");
    for (const e of free) e.classList.add("asked");
    const back = n ? [el("button", { className: "quiet", textContent: "Back", onclick: () => show(n - 1) })] : [];
    const text = el("p", { innerHTML: s.text() });
    card.replaceChildren(el("small", { textContent: `Step ${n + 1} of ${STEPS.length}` }), el("h2", { textContent: s.title }), text, el("div", { className: "row" }, ...back, ...(s.last ? [el("button", { className: "go", textContent: "Start designing", onclick: finish })] : [])));
    card.hidden = false;
    if (s.last && !fixed()) openLayout();
    place();
    (s.last ? card.querySelector(".go") : free[0]).focus({ preventScroll: true });
  }
  function finish() {
    at = -1;
    keep("ring");
    delete root.dataset.tour;
    root.style.removeProperty("--tour");
    root.classList.remove("beside");
    for (const e of all(".asked")) e.classList.remove("asked");
    lock();
    card.hidden = true;
    closeLayout();
    end();
  }
  // the buttons do their own work; this only goes on to the next step
  for (const b of all("[data-kind], [data-arms]")) b.addEventListener("click", () => { if (at >= 0 && STEPS[at].ask().includes(b)) show(at + 1); });
  addEventListener("resize", () => { if (at === 2 && !$("places").hidden) openLayout(); place(); });

  function note() {
    return new Promise((done) => {
      const box = $("phone");
      box.replaceChildren(el("h2", { textContent: "Just a preview on a phone" }), el("p", { innerHTML: "Look around and see what Ring Studio can do. To really make your ring and print it, <b>open this page on a computer</b>." }),
        el("button", { className: "go", textContent: "Look around", onclick: () => { keep("phone"); box.close(); done(); } }));
      box.addEventListener("cancel", (e) => e.preventDefault());
      box.addEventListener("close", done, { once: true }); // closed in another way
      box.showModal();
    });
  }
  return {
    get on() { return at >= 0 || $("phone").open; },
    // resolves when the page is free to use
    async run() {
      if (isPhone() && !seen().phone) await note();
      if (!seen().ring) await new Promise((done) => { end = done; show(0); });
    },
  };
}
