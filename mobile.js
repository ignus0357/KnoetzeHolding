/* Mobile layer: thumb-first navigation for phones. Desktop is untouched.
 *
 * Reads window.MOBILE_CFG (set by the page before this script):
 *   sections: [["id","Short label"], ...]   section tabs and the menu (missing ids are skipped)
 *             or "auto": every heading matching autoSel (default "main h2"), label from data-tab or its text
 *   links:    [["/pricing","Pricing"], ...] other pages, listed in the menu
 *   bar:      [{label, href, kind:"primary"|"secondary", icon}]  bottom action bar (sales sites only)
 *   fab:      true                          a round "Sections" button instead of a bar
 *   swipe:    [".sel" | {sel, label:"h3", start:".main"}]  card groups that become swipeable rows;
 *             with label, chips named from each card's heading sit above the row (tabs you can also swipe)
 *   header:   ".site-head"                  the page's own header
 *   hideHeader: true                        slide that header away while the tabs show (sticky headers)
 *   after:    "#hero"                       tabs appear once this has scrolled past (default: well below the header)
 *   compare:  ["table.price"]               comparison tables: each feature on its own line, plans side by side under it
 *   compareSub: ".plan-for"                 header detail hidden while the plan names are pinned
 *   menuButton: ".mnav summary"             the page's own menu button opens the sheet instead
 *   title:    "Gogga Labs"                  menu sheet title
 *   contact:  [["mailto:…","Email us"], …]  rows at the foot of the menu
 */
(function () {
  "use strict";
  const cfg = window.MOBILE_CFG || {};
  const mq = window.matchMedia("(max-width: 760px)");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  const ICONS = {
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    whatsapp: '<path d="M20 12a8 8 0 0 1-11.8 7L4 20l1.1-4A8 8 0 1 1 20 12z"/><path d="M9 9c0 3 2.5 6 6 6l1-1.4-2-1-1 .8c-1-.4-2-1.4-2.4-2.4l.8-1-1-2z"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    sections: '<path d="M4 6h10M4 12h16M4 18h12"/>',
  };
  const icon = (k) => '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[k] || ICONS.arrow) + "</svg>";

  let built = false, tabs, chips = [], sheet, scrim, bar, fab, spy, progress, lastFocus, swipeObs = [], compares = [], headerEl, activeId;

  const slug = (t) => t.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  let secList = null;
  function sections() {
    if (secList) return secList;
    if (cfg.sections === "auto") {
      const ex = cfg.autoExclude || "footer, .cta-band";
      secList = [...document.querySelectorAll(cfg.autoSel || "main h2")]
        .filter((h) => !h.closest(ex) && h.offsetParent !== null)
        .map((h) => {
          if (!h.id) { let id = slug(h.dataset.tab || h.textContent) || "section"; while (document.getElementById(id)) id += "-2"; h.id = id; }
          return [h, (h.dataset.tab || h.textContent).trim().replace(/\s+/g, " "), h.id];
        });
    } else {
      secList = (cfg.sections || []).map(([id, label]) => [document.getElementById(id), label, id]).filter(([n]) => n);
    }
    return secList;
  }

  function goTo(id) {
    const n = document.getElementById(id);
    if (!n) return;
    const off = (tabs ? tabs.offsetHeight : 0) + 6;
    window.scrollTo({ top: n.getBoundingClientRect().top + window.scrollY - off, behavior: reduce ? "auto" : "smooth" });
    history.replaceState(null, "", "#" + id);
  }

  function buildTabs() {
    const list = sections();
    if (list.length < 2) return;
    tabs = el("nav", "mk-tabs");
    tabs.setAttribute("aria-label", "Sections on this page");
    const row = el("div", "mk-tabs-row");
    for (const [, label, id] of list) {
      const a = el("a", "mk-chip", label);
      a.href = "#" + id;
      a.addEventListener("click", (e) => { e.preventDefault(); goTo(id); });
      row.appendChild(a); chips.push(a);
    }
    progress = el("div", "mk-progress"); progress.appendChild(el("i"));
    tabs.append(row, progress);
    document.body.appendChild(tabs);
    document.documentElement.classList.add("mk-has-tabs");
  }
  function setActive(id) {
    chips.forEach((c) => {
      const on = id != null && c.getAttribute("href") === "#" + id;
      c.classList.toggle("on", on);
      if (on) {
        c.setAttribute("aria-current", "true");
        const row = c.parentElement;
        row.scrollTo({ left: c.offsetLeft - (row.clientWidth - c.offsetWidth) / 2, behavior: reduce ? "auto" : "smooth" });
      } else c.removeAttribute("aria-current");
    });
    sheet && sheet.querySelectorAll("[data-sec]").forEach((r) => r.classList.toggle("on", r.dataset.sec === id));
  }

  function buildSheet() {
    scrim = el("div", "mk-scrim"); scrim.hidden = true;
    sheet = el("div", "mk-sheet");
    sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-label", "Menu"); sheet.hidden = true;
    const grip = el("div", "mk-grip");
    const head = el("div", "mk-sheet-head");
    head.appendChild(el("b", null, cfg.title || "Menu"));
    const x = el("button", "mk-x"); x.type = "button"; x.innerHTML = icon("close"); x.setAttribute("aria-label", "Close menu");
    x.addEventListener("click", closeSheet); head.appendChild(x);
    sheet.append(grip, head);
    const list = sections();
    if (list.length) {
      sheet.appendChild(el("p", "mk-sheet-label", "On this page"));
      const ul = el("ul", "mk-rows");
      for (const [, label, id] of list) {
        const li = el("li"), a = el("a", null, label); a.href = "#" + id; a.dataset.sec = id; a.insertAdjacentHTML("beforeend", icon("arrow"));
        a.addEventListener("click", (e) => { e.preventDefault(); closeSheet(); setTimeout(() => goTo(id), 120); });
        li.appendChild(a); ul.appendChild(li);
      }
      sheet.appendChild(ul);
    }
    if ((cfg.links || []).length) {
      sheet.appendChild(el("p", "mk-sheet-label", "More"));
      const ul = el("ul", "mk-rows mk-rows-links");
      for (const [href, label] of cfg.links) {
        const li = el("li"), a = el("a", null, label); a.href = href; a.insertAdjacentHTML("beforeend", icon("arrow"));
        if (location.pathname.replace(/\.html$/, "") === href.replace(/\.html$/, "")) a.setAttribute("aria-current", "page");
        li.appendChild(a); ul.appendChild(li);
      }
      sheet.appendChild(ul);
    }
    if ((cfg.contact || []).length) {
      const box = el("div", "mk-contact");
      for (const [href, label, ic] of cfg.contact) {
        const a = el("a", "mk-contact-row"); a.href = href; a.innerHTML = icon(ic || "mail"); a.appendChild(el("span", null, label));
        if (/^https?:/.test(href)) a.rel = "noopener";
        box.appendChild(a);
      }
      sheet.appendChild(box);
    }
    scrim.addEventListener("click", closeSheet);
    document.body.append(scrim, sheet);
    // drag the grip or the header down to close
    let y0 = null;
    const start = (e) => { y0 = e.touches[0].clientY; sheet.style.transition = "none"; };
    const move = (e) => { if (y0 == null) return; const d = Math.max(0, e.touches[0].clientY - y0); sheet.style.transform = "translateY(" + d + "px)"; };
    const end = (e) => { if (y0 == null) return; const d = (e.changedTouches[0].clientY - y0); y0 = null; sheet.style.transition = ""; sheet.style.transform = ""; if (d > 90) closeSheet(); };
    [grip, head].forEach((h) => { h.addEventListener("touchstart", start, { passive: true }); h.addEventListener("touchmove", move, { passive: true }); h.addEventListener("touchend", end); });
  }
  function openSheet() {
    lastFocus = document.activeElement;
    scrim.hidden = false; sheet.hidden = false;
    requestAnimationFrame(() => { document.documentElement.classList.add("mk-sheet-open"); });
    sheet.setAttribute("tabindex", "-1");
    setTimeout(() => sheet.focus({ preventScroll: true }), 60);
  }
  function closeSheet() {
    document.documentElement.classList.remove("mk-sheet-open");
    setTimeout(() => { scrim.hidden = true; sheet.hidden = true; }, reduce ? 0 : 220);
    lastFocus && lastFocus.focus && lastFocus.focus({ preventScroll: true });
  }

  function buildBar() {
    if (cfg.bar && cfg.bar.length) {
      bar = el("div", "mk-bar");
      bar.setAttribute("role", "navigation"); bar.setAttribute("aria-label", "Quick actions");
      const m = el("button", "mk-bar-btn mk-bar-menu"); m.type = "button"; m.innerHTML = icon("menu"); m.appendChild(el("span", null, "Menu"));
      m.addEventListener("click", openSheet); bar.appendChild(m);
      for (const b of cfg.bar) {
        if (b.when && !b.when()) continue;
        const a = el("a", "mk-bar-btn mk-bar-" + (b.kind || "secondary")); a.href = typeof b.href === "function" ? b.href() : b.href;
        if (b.icon) a.innerHTML = icon(b.icon);
        a.appendChild(el("span", null, b.label));
        if (/^https?:/.test(a.href) && !a.href.startsWith(location.origin)) a.rel = "noopener";
        bar.appendChild(a);
      }
      document.body.appendChild(bar);
      document.documentElement.classList.add("mk-has-bar");
    } else if (cfg.fab) {
      fab = el("button", "mk-fab"); fab.type = "button"; fab.innerHTML = icon("sections");
      fab.setAttribute("aria-label", "Sections and menu");
      fab.addEventListener("click", openSheet);
      document.body.appendChild(fab);
    }
    // hide the bottom controls while typing (the keyboard needs the room)
    document.addEventListener("focusin", (e) => { if (e.target.matches("input,textarea,select")) document.documentElement.classList.add("mk-typing"); });
    document.addEventListener("focusout", () => document.documentElement.classList.remove("mk-typing"));
  }

  function buildSwipe() {
    for (const entry of cfg.swipe || []) {
      const sel = typeof entry === "string" ? entry : entry.sel;
      const labelSel = typeof entry === "string" ? null : entry.label;
      document.querySelectorAll(sel).forEach((box) => {
        let undo = setup(box), timer;
        // groups that re-render (a picker swapping its cards) rebuild their tabs or dots
        const mo = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(() => { undo && undo(); undo = setup(box); box.scrollLeft = 0; }, 60); });
        mo.observe(box, { childList: true });
        swipeObs.push(() => { mo.disconnect(); undo && undo(); });
      });
      function setup(box) {
        const items = [...box.children].filter((c) => c.nodeType === 1 && getComputedStyle(c).display !== "none");
        if (items.length < 2) return null;
        box.classList.add("mk-swipe");
        box.setAttribute("tabindex", "0");
        if (!box.getAttribute("aria-label")) box.setAttribute("aria-label", "Swipe for more");
        const pad = () => parseFloat(getComputedStyle(box).scrollPaddingLeft) || 16;
        const show = (i) => box.scrollTo({ left: items[i].offsetLeft - box.offsetLeft - pad(), behavior: reduce ? "auto" : "smooth" });
        let marks, extra;
        if (labelSel) {
          extra = el("div", "mk-swipe-tabs");
          marks = items.map((it, i) => {
            const h = it.querySelector(labelSel);
            const c = el("button", "mk-chip", (h ? h.textContent : "Option " + (i + 1)).trim());
            c.type = "button"; c.addEventListener("click", () => show(i)); extra.appendChild(c); return c;
          });
          box.before(extra);
        } else {
          extra = el("div", "mk-pager");
          marks = items.map((_, i) => { const d = el("button", "mk-dot"); d.type = "button"; d.setAttribute("aria-label", "Show " + (i + 1) + " of " + items.length); d.addEventListener("click", () => show(i)); return d; });
          const dw = el("div", "mk-dots"); marks.forEach((d) => dw.appendChild(d));
          extra.append(dw, el("span", "mk-count", "1 of " + items.length));
          box.after(extra);
        }
        const mark = (i) => {
          marks.forEach((d, j) => { d.classList.toggle("on", j === i); if (labelSel) d.setAttribute("aria-pressed", j === i ? "true" : "false"); });
          const cnt = extra.querySelector(".mk-count"); if (cnt) cnt.textContent = (i + 1) + " of " + items.length;
          if (labelSel) { const c = marks[i]; extra.scrollTo({ left: c.offsetLeft - extra.offsetLeft - (extra.clientWidth - c.offsetWidth) / 2, behavior: reduce ? "auto" : "smooth" }); }
        };
        const io = new IntersectionObserver((ents) => {
          for (const en of ents) if (en.intersectionRatio > 0.6) mark(items.indexOf(en.target));
        }, { root: box, threshold: [0.6] });
        items.forEach((it) => io.observe(it));
        const startAt = entry.start ? items.findIndex((it) => it.matches(entry.start)) : -1;
        mark(Math.max(0, startAt));
        if (startAt > 0) requestAnimationFrame(() => { box.scrollLeft = items[startAt].offsetLeft - box.offsetLeft - pad(); });
        return () => { io.disconnect(); extra.remove(); box.classList.remove("mk-swipe"); box.removeAttribute("tabindex"); };
      }
    }
  }

  function buildCompare() {
    for (const sel of cfg.compare || []) {
      document.querySelectorAll(sel).forEach((t) => {
        const head = t.tHead && t.tHead.rows[0];
        if (!head) return;
        const n = head.cells.length - 1;
        if (n < 1) return;
        t.classList.add("mk-compare");
        t.style.setProperty("--n", n);
        const wrap = t.parentElement && getComputedStyle(t.parentElement).overflowX !== "visible" ? t.parentElement : null;
        if (wrap) wrap.classList.add("mk-compare-wrap");
        if (cfg.compareSub) t.querySelectorAll(cfg.compareSub).forEach((x) => x.classList.add("mk-sub"));
        compares.push(t);
        swipeObs.push(() => { t.classList.remove("mk-compare", "mk-stuck"); t.style.removeProperty("--n"); wrap && wrap.classList.remove("mk-compare-wrap"); });
      });
    }
  }

  function onScroll() {
    const after = cfg.after ? $(cfg.after) : null;
    const past = after ? after.getBoundingClientRect().bottom < 8 : window.scrollY > innerHeight * 0.6;
    const root = document.documentElement;
    if (past !== root.classList.contains("mk-scrolled")) {
      root.classList.toggle("mk-scrolled", past);
      if (tabs) root.style.setProperty("--mk-tabs-h", tabs.offsetHeight + "px");
    }
    if (progress) {
      const h = root.scrollHeight - innerHeight;
      progress.firstChild.style.transform = "scaleX(" + (h > 0 ? Math.min(1, scrollY / h) : 0) + ")";
    }
    if (chips.length) {
      const line = innerHeight * 0.38;
      let cur = null;
      for (const [n, , id] of sections()) if (n.getBoundingClientRect().top < line) cur = id;
      if (cur !== activeId) { activeId = cur; setActive(cur); }
    }
    const top = past && tabs ? tabs.offsetHeight : 0;
    for (const t of compares) {
      const r = t.getBoundingClientRect();
      t.classList.toggle("mk-stuck", r.top < top - 4 && r.bottom > top + 120);
    }
  }

  function build() {
    if (built) return;
    built = true;
    document.documentElement.classList.add("mk");
    headerEl = cfg.header ? $(cfg.header) : null;
    if (headerEl && cfg.hideHeader) headerEl.classList.add("mk-hide-on-scroll");
    buildTabs(); buildSheet(); buildBar(); buildSwipe(); buildCompare();
    addEventListener("scroll", onScroll, { passive: true }); onScroll();
    const menuBtn = cfg.menuButton && $(cfg.menuButton);
    if (menuBtn) menuBtn.addEventListener("click", interceptMenu, true);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && sheet && !sheet.hidden) closeSheet(); });
    if (location.hash && document.getElementById(location.hash.slice(1))) setTimeout(() => goTo(location.hash.slice(1)), 300);
  }
  function interceptMenu(e) { if (!mq.matches) return; e.preventDefault(); e.stopPropagation(); openSheet(); }
  function teardown() {
    if (!built) return;
    built = false;
    document.documentElement.classList.remove("mk", "mk-scrolled", "mk-has-bar", "mk-has-tabs", "mk-sheet-open");
    [tabs, sheet, scrim, bar, fab].forEach((n) => n && n.remove());
    tabs = sheet = scrim = bar = fab = null; chips = []; compares = [];
    headerEl && headerEl.classList.remove("mk-hide-on-scroll");
    activeId = undefined;
    swipeObs.forEach((f) => f()); swipeObs = [];
    removeEventListener("scroll", onScroll);
    const menuBtn = cfg.menuButton && $(cfg.menuButton);
    if (menuBtn) menuBtn.removeEventListener("click", interceptMenu, true);
  }
  const apply = () => (mq.matches ? build() : teardown());
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply); else apply();
  mq.addEventListener ? mq.addEventListener("change", apply) : mq.addListener(apply);
  window.MobileKit = { open: () => built && openSheet(), close: () => built && closeSheet() };
})();
