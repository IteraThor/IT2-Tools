// First visit: on a phone a note that this is only a preview, then the setup panel (kind of ring, cams, shape), which
// everything else builds on. Until "Start designing" the rest of the page is locked.
const KEY = "it2-ring-studio-start";
const seen = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const keep = (what) => { try { localStorage.setItem(KEY, JSON.stringify({ ...seen(), [what]: true })); } catch { /* blocked: it shows again next time */ } };
const isPhone = () => /iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent) || (matchMedia("(pointer: coarse)").matches && Math.min(innerWidth, innerHeight) < 600);

const $ = (id) => document.getElementById(id), root = document.documentElement;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// open, close: the setup panel. Its button calls finish() while `on`
export function createWelcome({ open, close }) {
  let on = false, end = null;
  const lock = (yes) => { for (const e of [$("stage"), $("low"), ...document.querySelectorAll("header h1, header .acts, header .arms")]) e.inert = yes; };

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
    get on() { return on || $("phone").open; },
    finish() {
      on = false;
      keep("ring");
      delete root.dataset.first;
      lock(false);
      close();
      end();
    },
    // resolves when the page is free to use
    async run() {
      if (isPhone() && !seen().phone) await note();
      if (seen().ring) return;
      await new Promise((done) => {
        end = done;
        on = true;
        root.dataset.first = "";
        lock(true);
        open();
        $("places").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
      });
    },
  };
}
