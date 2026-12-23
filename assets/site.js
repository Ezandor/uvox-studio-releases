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

  // Printer finder. The search can be in the address, e.g. printers/?q=saturn
  const pq = $("prnSearch");
  if (pq) {
    const brand = $("prnBrand");
    const type = $("prnType");
    const groups = [...document.querySelectorAll("#prnTable tbody")].map((body) => ({
      body,
      rows: [...body.querySelectorAll("tr[data-type]")].map((row) => {
        const text = `${body.dataset.brand} ${row.querySelector("th").textContent}`.toLowerCase();
        return { row, text: `${text} ${text.replace(/[^a-z0-9]/g, "")}` };
      }),
    }));
    const total = groups.reduce((n, g) => n + g.rows.length, 0);
    const update = () => {
      const words = pq.value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      let shown = 0;
      groups.forEach(({ body, rows }) => {
        let here = 0;
        rows.forEach(({ row, text }) => {
          const ok = (!brand.value || brand.value === body.dataset.brand)
            && (!type.value || type.value === row.dataset.type) && words.every((w) => text.includes(w));
          row.hidden = !ok;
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
    btns.forEach((b) => b.addEventListener("click", () => {
      cmp.dataset.show = b.dataset.vs;
      btns.forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    }));
  }
})();
