(() => {
  // Points the download buttons at the newest release. Until it is known (or if GitHub can't be
  // reached) they go to the releases page, as written in the HTML.
  const repo = document.querySelector('meta[name="uvox-releases-repo"]').content;
  const all = (sel) => document.querySelectorAll(sel);
  const onLinux = /Linux/i.test(navigator.userAgent) && !/Android/i.test(navigator.userAgent);
  if (onLinux) all(".js-auto-label").forEach((el) => { el.textContent = "Download for Linux"; });

  // It installs on a PC, so a phone or tablet offers to send the link there, and a Mac says so at once
  const onMac = /Macintosh/i.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1);
  const onPhone = /Android|iPhone|iPad/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && !onMac);
  if (onMac || onPhone) {
    all("[data-device-note]").forEach((el) => {
      el.textContent = onMac ? "There is no Mac version. UVox Studio runs on Windows and Linux."
        : "UVox Studio installs on a Windows or Linux PC. A tablet can then use it from there, in its browser.";
      el.hidden = false;
    });
  }
  if (onPhone) {
    all('[data-file="auto"]').forEach((a) => {
      const label = a.querySelector(".js-auto-label");
      a.removeAttribute("data-file");
      a.href = "download/";
      label.textContent = "Send the link to my PC";
      a.addEventListener("click", (e) => {
        const url = new URL("download/", document.baseURI).href;
        if (navigator.share) {
          e.preventDefault();
          navigator.share({ title: "UVox Studio", url }).catch(() => {});
        } else if (navigator.clipboard) {
          e.preventDefault();
          navigator.clipboard.writeText(url).then(() => { label.textContent = "Link copied"; }, () => { location.href = url; });
        }
      });
    });
  }

  const mb = (n) => `${Math.round(n / 1048576)} MB`;
  const isGitHubUrl = (u) => typeof u === "string" && u.startsWith("https://github.com/");
  const applyRelease = (rel) => {
    const ver = String(rel.tag_name || "").replace(/^v/i, "");
    if (!ver) return;
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const find = (re) => assets.find((a) => a && re.test(a.name) && isGitHubUrl(a.browser_download_url));
    const files = {
      setup: find(/-win64-setup\.exe$/i),
      zip: find(/-win64-portable\.zip$/i),
      appimage: find(/-linux-x86_64\.AppImage$/i),
      targz: find(/-linux-x86_64\.tar\.gz$/i),
    };
    files.auto = onLinux ? files.appimage : files.setup;
    all("[data-file]").forEach((a) => {
      const f = files[a.dataset.file];
      if (f) a.href = f.browser_download_url;
    });
    all("[data-size]").forEach((el) => {
      const f = files[el.dataset.size];
      if (f) el.textContent = mb(f.size);
    });
    all("[data-sum]").forEach((el) => {
      const f = files[el.dataset.sum];
      const m = /^sha256:([0-9a-f]{64})$/i.exec((f && f.digest) || "");
      if (!m) return;
      el.querySelector("code").textContent = m[1];
      el.hidden = false;
    });
    const date = rel.published_at ? new Date(rel.published_at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "";
    all(".js-dl-meta").forEach((el) => { el.textContent = `Version ${ver}${date ? ` · ${date}` : ""} · 64-bit`; });
    all(".js-version").forEach((el) => { el.textContent = `Version ${ver} is out`; });
  };

  const cacheKey = `uvox_rel_${repo}`;
  let cached = null;
  try {
    const parsed = JSON.parse(sessionStorage.getItem(cacheKey) || "null");
    if (parsed && parsed.ts && (Date.now() - parsed.ts) < 600000 && parsed.data) cached = parsed.data;
  } catch (_e) {}
  if (cached) { applyRelease(cached); return; }
  fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((rel) => {
      try { sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: rel })); } catch (_e) {}
      applyRelease(rel);
    })
    .catch(() => {});
})();
