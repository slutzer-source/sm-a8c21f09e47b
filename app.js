/* Sacred Moments — private preview. Real iOS Simulator captures of the app. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const V = "?v=3";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const st = { scenes: [], prayer: null, i: 0, view: "art", vids: [], pv: null };
  const track = $("#art"), counter = $("#counter");
  const prevBtn = $("#prev"), nextBtn = $("#next");
  const drawer = $("#drawer"), drawerList = $("#drawerList");

  const PLAY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor"/></svg>';

  function makeSlide(posterName, label) {
    const sec = document.createElement("section");
    sec.className = "slide";
    sec.setAttribute("aria-label", label);
    const bg = document.createElement("div");
    bg.className = "bg";
    bg.style.backgroundImage = `url(posters/${posterName}.jpg)`;
    const v = document.createElement("video");
    v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true;
    v.setAttribute("muted", ""); v.setAttribute("loop", "");
    v.setAttribute("playsinline", ""); v.setAttribute("webkit-playsinline", "");
    v.setAttribute("disablepictureinpicture", ""); v.setAttribute("disableremoteplayback", "");
    v.preload = "none";
    v.poster = `posters/${posterName}.jpg`;
    v.setAttribute("aria-label", label);
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "playbtn"; btn.setAttribute("aria-label", "Play"); btn.innerHTML = PLAY_SVG;
    btn.addEventListener("click", (e) => { e.stopPropagation(); play(v, sec); });
    sec.append(bg, v, btn);
    return { sec, v };
  }

  function attach(v, name, mode) {
    const want = `clips/${name}.mp4`;
    if (!v.dataset.src) { v.dataset.src = want; v.src = want + V; }
    v.preload = mode;
  }
  function detach(v) {
    if (!v.dataset.src) return;
    v.pause(); v.removeAttribute("src"); delete v.dataset.src; v.preload = "none"; v.load();
  }
  function play(v, sec) {
    if (reduced && !v._userStarted) { sec.classList.add("needs-play"); return; }
    const p = v.play();
    if (p && p.then) p.then(() => sec.classList.remove("needs-play")).catch(() => sec.classList.add("needs-play"));
  }
  function userPlay(v, sec) { v._userStarted = true; play(v, sec); }

  /* ---------- Living Art ---------- */
  function buildArt() {
    const frag = document.createDocumentFragment();
    st.scenes.forEach((s) => {
      const { sec, v } = makeSlide(s.clip, `${s.reference}. ${s.title}`);
      sec.dataset.id = s.id;
      st.vids.push({ sec, v, name: s.clip });
      frag.appendChild(sec);
    });
    track.appendChild(frag);
  }

  function updateArt() {
    st.vids.forEach((o, j) => {
      const d = Math.abs(j - st.i);
      if (d === 0) { attach(o.v, o.name, "auto"); if (st.view === "art" && !document.hidden) play(o.v, o.sec); else o.v.pause(); }
      else if (d === 1) { attach(o.v, o.name, "metadata"); o.v.pause(); }
      else if (d === 2) { o.v.pause(); if (!o.v.dataset.src) o.v.preload = "none"; }
      else detach(o.v);
      if (d !== 0) o.sec.classList.remove("needs-play");
    });
    const s = st.scenes[st.i];
    counter.textContent = `${st.i + 1} / ${st.scenes.length}`;
    prevBtn.disabled = st.i === 0; nextBtn.disabled = st.i === st.scenes.length - 1;
    $$(".vitem", drawerList).forEach((el) => el.classList.toggle("current", st.view === "art" && +el.dataset.i === st.i));
    if (s) history.replaceState(null, "", `#${s.id}`);
  }

  function jump(i) {
    track.style.scrollBehavior = "auto";
    track.scrollLeft = i * track.clientWidth;
    requestAnimationFrame(() => { track.style.scrollBehavior = ""; });
  }
  function goTo(i, smooth = true) {
    i = Math.max(0, Math.min(st.scenes.length - 1, i));
    st.i = i;
    if (smooth && !reduced) track.scrollTo({ left: i * track.clientWidth, behavior: "smooth" }); else jump(i);
    updateArt();
  }

  let ticking = false;
  track.addEventListener("scroll", () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const i = Math.round(track.scrollLeft / (track.clientWidth || 1));
      if (i !== st.i && i >= 0 && i < st.scenes.length) { st.i = i; updateArt(); }
    });
  }, { passive: true });

  /* ---------- Prayer ---------- */
  function buildPrayer() {
    const { sec, v } = makeSlide(st.prayer.clip, "New Prayer tab preview");
    v.loop = true;
    $("#prayerSlide").replaceWith(sec);
    sec.id = "prayerSlide";
    st.pv = { sec, v, name: st.prayer.clip };
    const chips = $("#chips");
    st.prayer.chapters.forEach((c, k) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = c.label; b.dataset.k = k;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        attach(v, st.pv.name, "auto");
        const seek = () => { v.currentTime = c.t; userPlay(v, sec); };
        v.readyState >= 1 ? seek() : v.addEventListener("loadedmetadata", seek, { once: true });
      });
      chips.appendChild(b);
    });
    v.addEventListener("timeupdate", () => {
      let on = 0;
      st.prayer.chapters.forEach((c, k) => { if (v.currentTime >= c.t - 0.05) on = k; });
      $$("button", chips).forEach((b, k) => b.classList.toggle("on", k === on));
    });
  }

  /* ---------- Views ---------- */
  function setView(view, push = true) {
    st.view = view;
    document.body.classList.toggle("prayer-view", view === "prayer");
    $$(".tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.view === view ? "true" : "false"));
    $("#art").hidden = view !== "art";
    $("#prayer").hidden = view !== "prayer";
    document.body.classList.remove("immersive");
    if (view === "prayer") {
      st.vids.forEach((o) => o.v.pause());
      attach(st.pv.v, st.pv.name, "auto");
      play(st.pv.v, st.pv.sec);
      if (push) history.replaceState(null, "", "#prayer");
    } else {
      st.pv.v.pause();
      jump(st.i);
      updateArt();
    }
    $$(".vitem", drawerList).forEach((el) => el.classList.toggle("current", view === "prayer" ? el.dataset.p === "1" : (+el.dataset.i === st.i && !el.dataset.p)));
  }

  /* ---------- Drawer ---------- */
  function item(img, ref, sub, handler, attrs) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "vitem";
    Object.assign(b.dataset, attrs || {});
    b.innerHTML = `<img src="thumbs/${img}.jpg" alt="" width="40" height="76" loading="lazy"><span><strong>${ref}</strong><span>${sub}</span></span>`;
    b.addEventListener("click", () => { closeDrawer(); handler(); });
    return b;
  }
  function buildDrawer() {
    const groups = [["Daily verses", "daily"], ["Flagship gallery", "gallery"]];
    drawerList.innerHTML = "";
    const pg = document.createElement("div");
    const h = document.createElement("h3"); h.textContent = "New";
    const g = document.createElement("div"); g.className = "grid";
    g.appendChild(item("prayer", "Prayer tab", "Create a prayer with Scripture", () => setView("prayer"), { p: "1" }));
    pg.append(h, g); drawerList.appendChild(pg);
    groups.forEach(([label, key]) => {
      const wrap = document.createElement("div");
      const h3 = document.createElement("h3");
      const items = st.scenes.map((s, i) => [s, i]).filter(([s]) => s.group === key);
      h3.textContent = `${label} (${items.length})`;
      const grid = document.createElement("div"); grid.className = "grid";
      items.forEach(([s, i]) => grid.appendChild(item(s.clip, s.reference, s.title, () => { if (st.view !== "art") setView("art"); goTo(i, false); }, { i })));
      wrap.append(h3, grid); drawerList.appendChild(wrap);
    });
  }
  function openDrawer() { drawer.hidden = false; requestAnimationFrame(() => drawer.classList.add("open")); const c = $(".vitem.current"); if (c) c.scrollIntoView({ block: "center" }); }
  function closeDrawer() { drawer.classList.remove("open"); setTimeout(() => { if (!drawer.classList.contains("open")) drawer.hidden = true; }, 300); }

  /* ---------- Events ---------- */
  function bind() {
    $$(".tabs button").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
    prevBtn.addEventListener("click", (e) => { e.stopPropagation(); goTo(st.i - 1); });
    nextBtn.addEventListener("click", (e) => { e.stopPropagation(); goTo(st.i + 1); });
    $("#menu").addEventListener("click", openDrawer);
    $("#closeDrawer").addEventListener("click", closeDrawer);
    drawer.addEventListener("click", (e) => { if (e.target === drawer) closeDrawer(); });

    // a tap on the painting hides or shows the controls
    let down = null;
    $("#stage").addEventListener("pointerdown", (e) => {
      down = e.target.closest(".top, .nav, .chips, .drawer, .playbtn") ? null : { x: e.clientX, y: e.clientY, t: Date.now() };
    });
    $("#stage").addEventListener("pointerup", (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = Date.now() - down.t;
      down = null;
      if (moved < 10 && dt < 400) document.body.classList.toggle("immersive");
    });
    // iOS Low Power Mode refuses autoplay until a touch: retry on the first gesture
    const first = () => {
      const o = st.view === "art" ? st.vids[st.i] : st.pv;
      if (o && !reduced && o.v.paused && o.v.dataset.src) play(o.v, o.sec);
    };
    document.addEventListener("touchend", first, { passive: true });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { closeDrawer(); document.body.classList.remove("immersive"); }
      if (st.view !== "art") return;
      if (e.key === "ArrowRight") goTo(st.i + 1);
      if (e.key === "ArrowLeft") goTo(st.i - 1);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { st.vids.forEach((o) => o.v.pause()); st.pv.v.pause(); }
      else if (st.view === "art") updateArt(); else play(st.pv.v, st.pv.sec);
    });
    window.addEventListener("resize", () => { if (st.view === "art") jump(st.i); });
  }

  async function start() {
    const data = await (await fetch("scenes.json" + V)).json();
    st.scenes = data.scenes; st.prayer = data.prayer;
    buildArt(); buildPrayer(); buildDrawer(); bind();
    const h = decodeURIComponent(location.hash.slice(1));
    const idx = st.scenes.findIndex((s) => s.id === h);
    if (idx > 0) { st.i = idx; }
    if (h === "prayer") setView("prayer", false); else setView("art", false);
  }
  start().catch((e) => { console.error(e); document.body.insertAdjacentHTML("beforeend", "<p style='position:fixed;inset:0;display:grid;place-items:center;color:#f4efe6'>Sacred Moments</p>"); });
})();
