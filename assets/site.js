(() => {
  const $ = (id) => document.getElementById(id);
  $("year").textContent = new Date().getFullYear();

  // Sections that were on the old one-page site: send old links to their new page
  const home = $("heroShot");
  const moved = { library: "features/", editor: "features/", supports: "features/", check: "features/", queue: "features/", more: "features/", new: "download/" };
  const hash = location.hash.slice(1);
  if (home && Object.hasOwn(moved, hash)) location.replace(`${moved[hash]}#${hash}`);

  // Menu on phones
  const toggle = $("navToggle");
  const links = $("navLinks");
  const setMenu = (open) => {
    links.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
  };
  toggle.addEventListener("click", () => setMenu(!links.classList.contains("open")));
  links.addEventListener("click", () => setMenu(false));
  document.addEventListener("click", (e) => { if (!e.target.closest("nav")) setMenu(false); });

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Reveal on scroll
  const io = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { threshold: 0.05, rootMargin: "0px 0px -40px 0px" }) : null;
  document.querySelectorAll(".reveal").forEach((el) => (io ? io.observe(el) : el.classList.add("in")));

  // Screenshots that open full size
  const lb = $("lightbox");
  const lbImg = lb.querySelector("img");
  let lbPrevFocus = null;
  const openLb = (f) => {
    lbPrevFocus = document.activeElement;
    lbImg.src = f.dataset.full;
    lbImg.alt = f.querySelector("img").alt;
    lb.classList.add("open");
    lb.focus();
  };
  const closeLb = () => {
    if (!lb.classList.contains("open")) return;
    lb.classList.remove("open");
    if (lbPrevFocus) lbPrevFocus.focus();
  };
  document.querySelectorAll(".frame[data-full]").forEach((f) => {
    f.setAttribute("role", "button");
    f.setAttribute("tabindex", "0");
    f.setAttribute("aria-label", `Enlarge screenshot: ${f.querySelector("img").alt}`);
    f.addEventListener("click", () => openLb(f));
    f.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openLb(f); }
    });
  });
  lb.addEventListener("click", closeLb);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    closeLb();
    if (links.classList.contains("open")) { setMenu(false); toggle.focus(); }
  });

  // Buttons that swap a screenshot: [data-shots] holds buttons with data-src, data-bar and data-alt, and one .frame
  document.querySelectorAll("[data-shots]").forEach((box) => {
    const frame = box.querySelector(".frame");
    const img = frame.querySelector("img");
    const bar = frame.querySelector(".bar span");
    const btns = [...box.querySelectorAll("button[data-src]")];
    btns.forEach((b) => b.addEventListener("click", () => {
      btns.forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      img.src = frame.dataset.full = b.dataset.src;
      img.alt = b.dataset.alt;
      bar.textContent = b.dataset.bar;
      frame.setAttribute("aria-label", `Enlarge screenshot: ${b.dataset.alt}`);
    }));
  });

  // Tool explorer: each button holds its picture and words, and shows them in .ex-view
  document.querySelectorAll("[data-explorer]").forEach((box) => {
    const img = box.querySelector(".ex-view img");
    const title = box.querySelector(".ex-text h3");
    const text = box.querySelector(".ex-text p");
    const btns = [...box.querySelectorAll("button[data-src]")];
    btns.forEach((b) => b.addEventListener("click", () => {
      btns.forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      img.src = b.dataset.src;
      img.alt = b.dataset.alt;
      title.textContent = b.textContent;
      text.textContent = b.dataset.text;
      // On a phone the picture can be above the screen
      if (img.getBoundingClientRect().top < 64) box.scrollIntoView({ block: "start", behavior: calm.matches ? "auto" : "smooth" });
    }));
  });

  // Before and after sliders: drag anywhere on the picture, or use the arrow keys
  document.querySelectorAll("[data-ba]").forEach((box) => {
    const range = box.querySelector("input");
    const show = () => box.style.setProperty("--v", `${range.value}%`);
    const follow = (e) => {
      const r = box.getBoundingClientRect();
      range.value = Math.round(((e.clientX - r.left) / r.width) * 100);
      show();
    };
    range.addEventListener("input", show);
    box.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      e.preventDefault();
      box.setPointerCapture(e.pointerId);
      follow(e);
    });
    box.addEventListener("pointermove", (e) => { if (box.hasPointerCapture(e.pointerId)) follow(e); });
  });

  // Short silent clips: play while on screen, with a Pause button. Without this script they keep the browser's own controls.
  document.querySelectorAll(".clip video").forEach((v) => {
    if (!io) return;
    let wanted = !calm.matches;
    const btn = document.createElement("button");
    btn.type = "button";
    const label = () => { btn.textContent = v.paused ? "Play" : "Pause"; };
    v.controls = false;
    v.after(btn);
    v.addEventListener("play", label);
    v.addEventListener("pause", label);
    btn.addEventListener("click", () => {
      wanted = v.paused;
      if (wanted) v.play().catch(label); else v.pause();
    });
    label();
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting && wanted) v.play().catch(label);
      else if (!e.isIntersecting) v.pause();
    }, { threshold: 0.35 }).observe(v);
  });

  // The 3D demo is only fetched when somebody comes near it
  const demo = document.querySelector("[data-demo]");
  if (demo && io) {
    const soon = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      soon.disconnect();
      document.body.append(Object.assign(document.createElement("script"), { src: demo.dataset.script }));
    }, { rootMargin: "600px" });
    soon.observe(demo);
  }

  // Search in the What's new list
  const q = $("relSearch");
  if (q) {
    const rows = [...document.querySelectorAll("#new .tl")];
    const older = $("relOlder");
    q.addEventListener("input", () => {
      const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
      let shown = 0;
      rows.forEach((r) => {
        const text = r.textContent.toLowerCase();
        r.hidden = !words.every((w) => text.includes(w));
        if (!r.hidden) shown += 1;
      });
      older.open = words.length > 0;
      $("relNone").hidden = shown > 0;
    });
  }

  // How printers are searched: every word has to be in the name, with or without its spaces and dashes
  const searchText = (name) => { const t = name.toLowerCase(); return `${t} ${t.replace(/[^a-z0-9]/g, "")}`; };
  const searchWords = (typed) => typed.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  // A number starts where a number starts: "Saturn 2" is not the "Saturn 4 Ultra 12K".
  const found = (text, words) => words.every((w) => (/^\d/.test(w) ? new RegExp(`(^|\\D)${w}`).test(text) : text.includes(w)));

  // Home page: type a printer and see at once whether it is built in
  const check = $("prnCheck");
  if (check) {
    const said = $("prnSaid");
    const all = JSON.parse($("prnData").textContent).map(([brand, name, type, resins, unsure]) => {
      const full = name.toLowerCase().startsWith(brand.toLowerCase()) ? name : `${brand} ${name}`;
      return { full, name, type, resins, unsure, text: searchText(full) };
    });
    const line = (cls, ...parts) => { const p = document.createElement("p"); p.className = cls; p.append(...parts); return p; };
    const link = (href, text) => Object.assign(document.createElement("a"), { href, textContent: text });
    const bold = (text) => Object.assign(document.createElement("b"), { textContent: text });
    const answer = (p) => {
      if (p.unsure) return line("maybe", bold(`${p.full} is built in, but check first.`), " We have conflicting information about the file type it reads.");
      const resins = p.resins ? ` It comes with ${p.resins} ready-made resin setting${p.resins === 1 ? "" : "s"}.` : "";
      return line("yes", bold(`Yes, ${p.full} is built in.`), ` UVox Studio writes its .${p.type} files.${resins}`);
    };
    const show = () => {
      const words = searchWords(check.value);
      const typed = words.join("");
      if (typed.length < 2) { said.replaceChildren(); return; }
      const hits = all.filter((p) => found(p.text, words));
      const exact = hits.filter((p) => [p.full, p.name].some((n) => n.toLowerCase().replace(/[^a-z0-9]/g, "") === typed));
      const first = hits.length === 1 ? hits : exact;
      const rest = hits.filter((p) => !first.includes(p));
      const out = first.map(answer);
      if (!hits.length && /^formlabs|^form[1-4]|halotx1/.test(typed)) {
        out.push(line("maybe", bold("Sorry, not this one."), " It only reads a file type that UVox Studio can't write."));
      } else if (!hits.length) {
        out.push(line("maybe", bold("Not built in."), " If it reads one of the file types below, you can ", link("printers/#custom", "add it yourself"), ". Printers that need an encrypted .ctb file don't work yet."));
      }
      if (rest.length) {
        const names = document.createElement("div");
        names.className = "check-names";
        rest.slice(0, 6).forEach((p) => {
          const b = Object.assign(document.createElement("button"), { type: "button", className: "chip", textContent: p.full });
          b.addEventListener("click", () => { check.value = p.full; show(); check.focus(); });
          names.append(b);
        });
        if (rest.length > 6) names.append(link(`printers/?q=${encodeURIComponent(check.value.trim())}`, `and ${rest.length - 6} more`));
        out.push(line("", first.length ? "Also built in:" : `${hits.length} printers match. Which one is yours?`), names);
      }
      said.replaceChildren(...out);
    };
    check.addEventListener("input", show);
    if (check.value) show();
  }

  // Printer finder. The search can be in the address, e.g. printers/?q=saturn
  const pq = $("prnSearch");
  if (pq) {
    const brand = $("prnBrand");
    const type = $("prnType");
    const groups = [...document.querySelectorAll("#prnTable tbody")].map((body) => ({
      body,
      rows: [...body.querySelectorAll("tr[data-type]")].map((row) => {
        const list = row.nextElementSibling;
        const btn = row.querySelector(".more-resins");
        if (btn) {
          btn.addEventListener("click", () => {
            list.hidden = !list.hidden;
            btn.setAttribute("aria-expanded", String(!list.hidden));
          });
        }
        return { row, btn, list, text: searchText(`${body.dataset.brand} ${row.querySelector("th").textContent}`) };
      }),
    }));
    const total = groups.reduce((n, g) => n + g.rows.length, 0);
    const update = () => {
      const words = searchWords(pq.value);
      let shown = 0;
      groups.forEach(({ body, rows }) => {
        let here = 0;
        rows.forEach(({ row, btn, list, text }) => {
          const ok = (!brand.value || brand.value === body.dataset.brand)
            && (!type.value || type.value === row.dataset.type) && found(text, words);
          row.hidden = !ok;
          if (btn) list.hidden = !ok || btn.getAttribute("aria-expanded") !== "true";
          if (ok) here += 1;
        });
        body.hidden = here === 0;
        shown += here;
      });
      $("prnCount").textContent = shown === total ? `${total} printers` : `${shown} of ${total} printers`;
      $("prnTable").hidden = shown === 0;
      $("prnNone").hidden = shown > 0;
      const q = pq.value.trim();
      history.replaceState(null, "", `${location.pathname}${q ? `?q=${encodeURIComponent(q)}` : ""}${location.hash}`);
    };
    pq.value = new URLSearchParams(location.search).get("q") || "";
    [pq, brand, type].forEach((el) => el.addEventListener("input", update));
    $("prnClear").addEventListener("click", () => { pq.value = brand.value = type.value = ""; update(); pq.focus(); });
    update();
  }

  // Compare page: show one other program at a time, or all of them
  const cmp = $("cmpTable");
  if (cmp) {
    const btns = [...document.querySelectorAll("[data-vs]")];
    const only = $("cmpOnly");
    const groups = [...cmp.querySelectorAll("tbody")].map((body) => ({ body, rows: [...body.querySelectorAll("tr:not(.group-row)")] }));
    const kind = (row, i) => row.querySelector(`.app${i} .mark`).classList[1];
    const total = groups.reduce((n, g) => n + g.rows.length, 0);
    const update = (vs) => {
      cmp.dataset.show = vs;
      btns.forEach((o) => o.setAttribute("aria-pressed", String(o.dataset.vs === vs)));
      const others = vs === "all" ? [1, 2, 3] : [Number(vs)];
      let shown = 0;
      groups.forEach(({ body, rows }) => {
        rows.forEach((r) => {
          r.hidden = only.checked && others.every((i) => kind(r, i) === kind(r, 0));
          if (!r.hidden) shown += 1;
        });
        body.hidden = rows.every((r) => r.hidden);
        document.querySelector(`#cmpJump a[href="#${body.id}"]`).hidden = body.hidden;
      });
      $("cmpCount").textContent = only.checked ? `${shown} of ${total} rows` : "";
    };
    btns.forEach((b) => b.addEventListener("click", () => update(b.dataset.vs)));
    only.addEventListener("change", () => update(cmp.dataset.show));
    // On a phone the programs stand below each other, so it starts with one of them
    update(window.matchMedia("(max-width: 860px)").matches ? "1" : "all");
  }
})();
