"""Builds the website: wraps each page in pages/ in layout.html and writes plain HTML into site/.

    python site/_src/build_site.py           write the pages
    python site/_src/build_site.py --check   only say whether the written pages are up to date

Edit the files in site/_src/ (and site/assets/), never the built index.html files, then run this
and commit both. The release workflow publishes site/ as it is, so nothing is built there.

* pages/*.html      page bodies. {{root}} is the way back to the site's top folder ("./", "../" or "../../").
* releases.json     the What's new list on the Download page, newest first. "older" ones are folded away.
* compare.json      the Compare page's table and sources. Every claim about another program must come from
  its maker's own pages: "unlisted" means we didn't find it there. Change "checked" after a recheck.
  "home" names the rows that the home page shows too.
* The Printers page's table and the home page's printer check come from the app: printers.py and
  resin_library.json. Run this again after a change there.
* assets/demo.bin (the octopus on the home page) and assets/img/preview.jpg (what a shared link shows)
  are made once, from a real job of the app.
* release_links.js  put inside the pages with download buttons: finds the newest release on GitHub.
"""
from __future__ import annotations

import hashlib
import html
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

SRC = Path(__file__).resolve().parent
SITE = SRC.parent
sys.path.insert(0, str(SITE.parent))
from resin_supporter.printers import CATALOG, FORMATS  # noqa: E402

BASE_URL = "https://ezandor.github.io/uvox-studio-releases/"  # change this for a domain of our own

# key: (folder, <title>, description, listed in search engines)
PAGES = {
    "home": ("", "UVox Studio: resin print preparation for Windows and Linux",
             "Keep your model library, fix and reshape models, then orient, support, check and slice them for "
             "Elegoo, Anycubic, Phrozen, Creality and more. Free for Windows and Linux.", True),
    "features": ("features", "Features: model library, editor, supports and slicing | UVox Studio",
                 "Everything in UVox Studio: a model library, 22 Model Editor tools, automatic orientation and tree "
                 "supports, print checks, a layer-by-layer Slice Inspector and print queues.", True),
    "printers": ("printers", "Supported resin printers: Elegoo, Anycubic, Phrozen, Creality | UVox Studio",
                 "Check whether UVox Studio works with your resin printer. Search over 100 built-in printers by name, "
                 "with build volume, screen resolution, pixel size and print file type.", True),
    "compare": ("compare", "UVox Studio vs Lychee, CHITUBOX and PrusaSlicer for resin printing",
                "An honest comparison of UVox Studio, Lychee Slicer, CHITUBOX and PrusaSlicer for resin printing: "
                "prices, accounts, supports, model editing and print checks, and where the others lead.", True),
    "guides": ("guides", "Guides: resin printing with UVox Studio",
               "Step-by-step guides to resin printing with UVox Studio: your first print, finding your exact "
               "exposure, testing your supports, failed prints, working from a tablet, and switching slicers.", True),
    "first-print": ("guides/first-print", "Your first resin print, step by step | UVox Studio",
                    "Make your first resin print: add your printer and resin, load a model, add supports, check it, "
                    "slice it and print, with fixes for common failures.", True),
    "switching": ("guides/switching", "Switching from CHITUBOX or Lychee to UVox Studio",
                  "Move from CHITUBOX or Lychee Slicer to UVox Studio: which models, resin settings and support "
                  "settings come across, and where to find the tools you know.", True),
    "exposure": ("guides/exposure", "Resin exposure calibration: find your exact time | UVox Studio",
                 "Find the right exposure time for your resin and printer: print one tile at several times, read the "
                 "pins, holes and bridges, and save the best result.", True),
    "support-test": ("guides/support-test", "Resin support calibration: find supports that hold | UVox Studio",
                     "Print a plate of test blocks to find the smallest support tips that hold with your resin and "
                     "printer, then save them as a support profile.", True),
    "failed-prints": ("guides/failed-prints", "Resin print failed? Find the cause and fix it | UVox Studio",
                      "Nothing stuck to the plate, supports that let go, prints that stop at the same height, soft or "
                      "swollen details: what causes each, and what to change before you print again.", True),
    "devices": ("guides/devices", "Use UVox Studio from a tablet or another computer",
                "Open UVox Studio in the browser of a tablet or laptop at home, or let a small laptop use a stronger "
                "computer. Step by step, with what to do if it doesn't connect.", True),
    "download": ("download", "Download UVox Studio for Windows and Linux",
                 "Get the UVox Studio installer or portable zip for Windows, or the AppImage or .tar.gz for Linux. "
                 "System requirements, checksums, install help and what's new.", True),
    "contact": ("contact", "Help with UVox Studio",
                "Where to find answers: install help, guides, common questions, and the Help, error codes and self-test "
                "inside the app.", True),
}
NAV = [("features/", "Features", "features"), ("printers/", "Printers", "printers"),
       ("compare/", "Compare", "compare"), ("guides/", "Guides", "guides"),
       ("download/#new", "What's new", "")]
PARENT = {k: "guides" for k in ("first-print", "switching", "exposure", "support-test", "devices", "failed-prints")}  # the menu item a page belongs to

PRINTERS = [p for p in CATALOG if p["model_id"] != "custom"]
BRANDS_FIRST = ["Elegoo", "Anycubic", "Phrozen", "Creality", "UniFormation"]
# Printers whose own file type is in doubt (HANDOVER.md, "Formats still open").
UNSURE = {"mini8ks", "reflex", "halotmagepro", "halotmages"}


def asset_version(name: str) -> str:
    """Changes with the file, so browsers don't keep an old copy after an update."""
    return hashlib.sha256((SITE / "assets" / name).read_bytes()).hexdigest()[:8]


def timeline(items: list[dict]) -> str:
    esc = html.escape
    return "\n".join(
        f'      <div class="tl"><span class="tl-ver">{esc(r["version"])}</span>'
        f'<div><h3>{esc(r["title"])}</h3><p>{esc(r["text"])}</p></div></div>' for r in items)


def natural(name: str) -> list:
    return [(0, int(t), "") if t.isdigit() else (1, 0, t) for t in re.findall(r"\d+|\D+", name.lower())]


def brands() -> list[str]:
    rest = sorted({p["manufacturer"] for p in PRINTERS} - set(BRANDS_FIRST), key=str.lower)
    return BRANDS_FIRST + rest


def printer_resins() -> dict[str, dict[str, list[str]]]:
    """For each printer, the resins that have settings: {brand: ["Standard 2.0 (Grey, Black)", ...]}."""
    library = json.loads((SITE.parent / "resin_supporter" / "resin_library.json").read_text(encoding="utf-8"))
    found: dict = defaultdict(lambda: defaultdict(lambda: defaultdict(list)))
    for e in library["entries"]:
        for pid in e["printers"]:
            found[pid][e["brand"]][e["resin"]].append((e.get("color") or "", f'{e["settings"]["layer_height_mm"]:g} mm'))
    out: dict = {}
    for pid, makers in found.items():
        out[pid] = {}
        for brand, resins in makers.items():
            names = []
            for resin, kinds in resins.items():
                colors = list(dict.fromkeys(c for c, _h in kinds if c))
                heights = list(dict.fromkeys(h for _c, h in kinds))
                extra = colors + (heights if len(heights) > 1 else [])
                names.append(resin + (f' ({", ".join(extra)})' if extra else ""))
            out[pid][brand] = names
    return out


def resin_counts() -> dict[str, int]:
    library = json.loads((SITE.parent / "resin_supporter" / "resin_library.json").read_text(encoding="utf-8"))
    counts: dict[str, int] = defaultdict(int)
    for e in library["entries"]:
        for pid in e["printers"]:
            counts[pid] += 1
    return counts


def printer_json() -> str:
    """For the printer check on the home page: [brand, name, file type, resin settings, 1 if its file type is in doubt]."""
    settings = resin_counts()
    rows = [[p["manufacturer"], p["name"], p["format"], settings.get(p["model_id"], 0), int(p["model_id"] in UNSURE)]
            for brand in brands() for p in sorted((p for p in PRINTERS if p["manufacturer"] == brand), key=lambda p: natural(p["name"]))]
    return json.dumps(rows, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def printer_rows() -> str:
    settings, resins = resin_counts(), printer_resins()
    out = []
    for brand in brands():
        mine = sorted((p for p in PRINTERS if p["manufacturer"] == brand), key=lambda p: natural(p["name"]))
        esc_brand = html.escape(brand)
        out.append(f'<tbody data-brand="{esc_brand}">\n<tr class="brand-row"><th colspan="6" scope="rowgroup">{esc_brand}</th></tr>')
        for p in mine:
            volume = " × ".join(f"{p[k]:.0f}" for k in ("build_x_mm", "build_y_mm", "build_z_mm"))
            wide, narrow = max(p["res_x"], p["res_y"]), min(p["res_x"], p["res_y"])
            px = sorted({f'{p["bed_x_mm"] / p["res_x"] * 1000:.0f}', f'{p["bed_y_mm"] / p["res_y"] * 1000:.0f}'}, key=int)
            n = settings.get(p["model_id"], 0)
            count = (f'<button type="button" class="more-resins" aria-expanded="false" aria-label="{n} resin settings, show them">{n}</button><b>{n}</b>'
                     if n else "–")
            unsure = ' <a class="unsure" href="#unsure">Check first</a>' if p["model_id"] in UNSURE else ""
            out.append(f'<tr data-type="{p["format"]}"><th scope="row">{html.escape(p["name"])}</th>'
                       f'<td class="vol">{volume}<i> mm</i></td><td class="res">{wide} × {narrow}</td>'
                       f'<td class="px">{" × ".join(px)}<i> µm</i></td>'
                       f'<td class="set">{count}<i> resin settings</i></td>'
                       f'<td class="type"><code>.{p["format"]}</code>{unsure}</td></tr>')
            if n:
                lists = "".join(f'<p><b>{html.escape(maker)}</b> {html.escape(" · ".join(names))}</p>' for maker, names in resins[p["model_id"]].items())
                out.append(f'<tr class="resins" hidden><td colspan="6">{lists}</td></tr>')
        out.append("</tbody>")
    return "\n".join(out)


def compare_row(apps: list[str], r: dict) -> str:
    esc = html.escape
    note = f'<small>{esc(r["note"])}</small>' if r["note"] else ""
    cells = "".join(f'<td class="app{i}" data-app="{esc(app)}"><span class="mark {kind}">{esc(text)}</span></td>'
                    for i, (app, (kind, text)) in enumerate(zip(apps, r["cells"], strict=True)))
    return f'<tr><th scope="row">{esc(r["feature"])}{note}</th>{cells}</tr>'


def compare_short(data: dict) -> str:
    rows = {r["feature"]: r for g in data["groups"] for r in g["rows"]}
    return "<tbody>\n" + "\n".join(compare_row(data["apps"], rows[name]) for name in data["home"]) + "\n</tbody>"


def group_id(title: str) -> str:
    return "cmp-" + re.sub(r"[^a-z]+", "-", title.lower())


def compare_groups(data: dict) -> str:
    return "".join(f'<a href="#{group_id(g["title"])}">{html.escape(g["title"])}</a>' for g in data["groups"])


def compare_rows(data: dict) -> str:
    esc, out = html.escape, []
    for g in data["groups"]:
        out.append(f'<tbody id="{group_id(g["title"])}">\n<tr class="group-row"><th colspan="5" scope="rowgroup">{esc(g["title"])}</th></tr>')
        out += [compare_row(data["apps"], r) for r in g["rows"]]
        out.append("</tbody>")
    return "\n".join(out)


def compare_sources(data: dict) -> str:
    esc = html.escape
    return "\n".join(f'<div><h3>{esc(s["app"])}</h3><ul>' + "".join(
        f'<li><a href="{esc(x["url"])}" rel="noopener">{esc(x["title"])}</a></li>' for x in s["links"]) + "</ul></div>"
        for s in data["sources"])


def options(values: list[str], dot: str = "") -> str:
    return "".join(f'<option value="{html.escape(v)}">{dot}{html.escape(v)}</option>' for v in values)


def json_ld() -> str:
    return '<script type="application/ld+json">' + json.dumps({
        "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "UVox Studio",
        "applicationCategory": "DesignApplication", "operatingSystem": "Windows 10, Windows 11, Linux",
        "description": PAGES["home"][2], "url": BASE_URL, "downloadUrl": BASE_URL + "download/",
        "image": BASE_URL + "assets/img/preview.jpg",
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
    }) + "</script>"


def build_page(key: str) -> str:
    folder, title, desc, listed = PAGES[key]
    root = "../" * len(folder.split("/")) if folder else "./"
    here = {key: "page", PARENT.get(key, key): "true" if key in PARENT else "page"}
    releases = json.loads((SRC / "releases.json").read_text(encoding="utf-8"))
    compare = json.loads((SRC / "compare.json").read_text(encoding="utf-8"))
    values = {
        "title": html.escape(title), "description": html.escape(desc),
        "canonical": BASE_URL + (folder + "/" if folder else ""), "base": BASE_URL,
        "robots": "" if listed else '<meta name="robots" content="noindex" />\n',
        "json_ld": json_ld() + "\n" if key == "home" else "",
        "nav": "\n".join(f'      <a href="{{{{root}}}}{href}"{f' aria-current="{here[page]}"' if page in here else ""}>'
                         f"{html.escape(label)}</a>" for href, label, page in NAV),
        "body": (SRC / "pages" / f"{key}.html").read_text(encoding="utf-8").rstrip(),
        "releases": timeline([r for r in releases if not r.get("older")]),
        "releases_older": timeline([r for r in releases if r.get("older")]),
        "release_script": "<script>\n" + (SRC / "release_links.js").read_text(encoding="utf-8") + "</script>\n"
                          if key in ("home", "download") else "",
        "compare_rows": compare_rows(compare), "compare_groups": compare_groups(compare),
        "compare_short": compare_short(compare), "compare_sources": compare_sources(compare),
        "compare_checked": html.escape(compare["checked"]),
        "printer_rows": printer_rows(), "printer_json": printer_json(), "printer_count": str(len(PRINTERS)), "brand_count": str(len(brands())),
        "brand_options": options(brands()),
        "type_options": options([f for f in FORMATS if any(p["format"] == f for p in PRINTERS)], "."),
        "css_v": asset_version("site.css"), "js_v": asset_version("site.js"),
        "demo_v": asset_version("demo.bin"), "demo_js_v": asset_version("demo3d.js"),
        "root": root,
    }
    page = (SRC / "layout.html").read_text(encoding="utf-8")
    for name, value in values.items():  # body and nav come before root, which they use
        page = page.replace("{{" + name + "}}", value)
    left = re.search(r"\{\{\w+\}\}", page)
    if left:
        raise SystemExit(f"{key}: nothing to put in {left[0]}")
    return page


def build() -> dict[Path, str]:
    out = {SITE / folder / "index.html": build_page(key) for key, (folder, *_rest) in PAGES.items()}
    urls = "\n".join(f"  <url><loc>{BASE_URL}{folder + '/' if folder else ''}</loc></url>"
                     for folder, _title, _desc, listed in PAGES.values() if listed)
    out[SITE / "sitemap.xml"] = ('<?xml version="1.0" encoding="UTF-8"?>\n'
                                 f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}\n</urlset>\n')
    return out


def main(argv: list[str]) -> int:
    pages = build()
    stale = [p for p, text in pages.items() if not p.is_file() or p.read_text(encoding="utf-8") != text]
    if "--check" in argv:
        for p in stale:
            print(f"Out of date: {p.relative_to(SITE)}")
        return 1 if stale else 0
    for p in stale:
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(pages[p], encoding="utf-8", newline="\n")
        print(f"Wrote {p.relative_to(SITE)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
