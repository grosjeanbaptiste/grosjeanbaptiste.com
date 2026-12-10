# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a static personal portfolio/resume website for Baptiste Grosjean, hosted on GitHub Pages. The site is built with vanilla HTML, CSS, and JavaScript without any build process or package manager dependencies — except the React view at `/app/`, which has its own build (see "The React view" below).

## Architecture

### File Structure
- `index.html` - Main HTML file containing the entire website content
- `css/` - Stylesheet directory
  - `style.css` - Main stylesheet with responsive design and theme support
  - `variables.css` - CSS custom properties for theming (light/dark mode)
- `js/` - JavaScript modules
  - `theme.js` - Dark/light mode theme switching functionality
  - `chart.js` - Chart.js integration for daily life visualization
  - `nav.js` - Navigation functionality including mobile menu and smooth scrolling
- `assets/` - Static assets
  - `data/resume.json` - Structured resume data following JSON Resume schema
  - `data/resume.xml` - XML mirror of resume data
  - `images/` - Profile pictures and other images
  - `cv/` - PDF version of CV
  - `xslt/resume-transform.xsl` - Optional XML transform stylesheet
- `CNAME` - GitHub Pages custom domain configuration

### Data Architecture
The website uses JSON and XML files for data:
- `assets/data/resume.json` - Primary resume data following the JSON Resume schema v1.0.0
- `assets/data/resume.xml` - XML mirror of the resume data

The HTML content is currently hardcoded in `index.html` rather than dynamically generated from the JSON data.

### Stylesheets
`css/style.css` is the ordered list of the classic page's sheets (one module per component, each under 200 lines). The page does not load it: as `@import`s it made the browser fetch one file to discover nineteen, all render-blocking, seven of them print-only (measured cold on a slow phone: first paint 1.26 s, 0.72 s without the chain). `scripts/lib/css-bundle.js`, run by `scripts/generate-from-resume.js`, writes the list out as `css/bundle.css` (screen) and `css/bundle-print.css` (linked with `media="print"`, which does not block the paint); both are generated and committed, and `scripts/lib/css-bundle.test.js` fails when they are stale — **after editing a CSS module, rerun the generator**. The page also preloads its text font.

### Theming System
- CSS custom properties in `variables.css` define color schemes
- Theme switching handled by `theme.js` with localStorage persistence
- Supports system preference detection via `prefers-color-scheme`
- Both light and dark themes with bordeaux/orange color palette

## Development Workflow

### Build Process

`dsl/grosjeanbaptiste.resume` is the single source of truth. **Edit the CV there and nowhere else.** `dsl/compile.py` parses it, validates it, and emits everything under `assets/data/`:

- `assets/data/resume.json` — strict JSON Resume v1.0.0 (English)
- `assets/data/i18n/{fr,nl,es,de,zh}.json` — per-language overlays, translated text fields only
- `assets/data/site-overrides.json` — hide/display overrides
- `assets/data/site-extras.json` — non-schema data (uses, notes, dailyLife)

**A course unit is a course, never a project.** The DSL keeps the two in separate sections (`projects { … }` and `courses { … }`), as it keeps `education` apart from `work`, and so does every display (`<courses>` in the XML, `/app/<lang>/course/<id>` in the React view). JSON Resume has no section for course units, and `resume.json` stays strict JSON Resume: a degree names its courses in the schema's own `education[].courses`, and the course records live in the repository's own `site-extras.json`. `loadResume` (`scripts/lib/data.js`) reads the two into the repository's format, where they are `resume.courses`. A degree lists what it carried in two fields: `projects [ref …]` and `courses [ref …]`; its `blocks` file those courses year by year. The validator refuses a course listed among projects and a project listed among courses (`dsl/course_rules.py`). On the JS side, `scripts/lib/course-unit.js` is where a course is looked up.

Those four are **generated output that happens to be committed**. Editing one directly looks like it works — the site regenerates, the tests pass — and then the next `python dsl/compile.py` throws the edit away. `.github/workflows/dsl.yml` guards this by recompiling and failing if any committed artifact differs, and it watches both `dsl/**` and `assets/data/**` so the gate fires whichever side moved.

`scripts/generate-from-resume.js` then deep-merges canonical + overlay per language and produces six language variants:

- `/index.html` (English, canonical at root)
- `/fr/index.html`, `/nl/index.html`, `/es/index.html`, `/de/index.html`, `/zh/index.html`

It also writes the fourteen XML mirrors under `assets/data/` (read by the XSLT themes), the same fourteen drawn as plain pages (`resume-{lang}[-minimal].html`, `scripts/lib/xslt-pages.js`, which runs `xsltproc` — the regeneration workflow installs it) and `sitemap.xml`. The views bar and the XSLT themes' language switchers lead to the **pages**, not the XML: Chrome 157 no longer applies client-side XSLT and shows an empty document. The XML keeps its `<?xml-stylesheet?>` for the browsers that still do (`xslt-pages.test.js` holds each page to its XML). `llms.txt` and `llms-full.txt` are **not** generated — they are hand-maintained and drift silently; `scripts/lib/volunteer-dates.test.js` is an example of pinning one against the data.

Each variant has six marker blocks replaced from data:

- `LLM-HEAD` (in `<head>`) — localized `<title>`, meta tags (description, author, keywords, OG, Twitter, robots), canonical, **hreflang** alternates for all six languages + `x-default`, machine-readable alternates (JSON/XML/PDF), JSON-LD `schema.org/Person` with `inLanguage`.
- `NAV` (in `<body>`) — localized nav links, language switcher with active state, theme toggle.
- `BODY-SIDEBAR` (in `<aside class="sidebar">`) — contact info, skills categories, languages.
- `BODY-MAIN` (in `<main class="main-content">`) — about, experience, education, volunteer, projects, awards, interests, references, contact. Each item uses semantic `<article>` and `<time datetime>`.
- `CV-DOWNLOAD` — the floating CV action cluster: download the pre-built LaTeX PDF, or print the page itself through `css/print.css`.
- `DAILY-LIFE` — the hand-built SVG donut chart of a typical day, from `site-extras.json`.

`BODY-MAIN` also carries the **timeline** of the interactive view, right after About (`scripts/lib/sections/timeline.js`, model in `scripts/lib/timeline-model.js`): one lane per kind of entry, bars placed in percent of the career, each a link to its entry further down the page — work and education articles and the embedded project / volunteer rows carry ids from `scripts/lib/anchors.js` (only an entry's first appearance keeps its id; a bar whose entry is not on the page is drawn but is not a link). It works without JavaScript; `js/timeline.js` adds the zoom (2 years / 5 years / all, hidden until the script runs), the arrow keys, the hover preview and the mark on the bar of the entry in the URL. `css/timeline.css` styles it and `css/print.css` leaves it out of the printed sheet, since the LaTeX CV has none. `scripts/lib/sections/timeline.test.js` holds the markup, `scripts/lib/timeline-interaction.test.js` the behaviour in a real Chrome. Its "today" is the day the page was generated. The two **XSLT themes** carry the same timeline: XSLT 1.0 can neither do the month arithmetic nor pack overlapping bars into rows, so `scripts/lib/xml-timeline.js` writes it already laid out into every XML mirror (`meta/timeline`: lanes, bars in percent, each bar's target), each job and degree carries its `<anchor>`, and a `timeline` template in each stylesheet only draws it, with the classic page's markup. The rich theme loads `/css/timeline.css` and `/js/timeline.js` as they are; the minimal theme loads them too, for the zoom's radios, the entry panel and the search (see "The XSLT themes share what they do" below). In the minimal theme a project or volunteering bar leads to the job or degree that hosts it (`target`); the rich theme carries the classic page's ids on every project, course unit and volunteering row and its bars lead where the classic page's lead (`entry`): `scripts/lib/xml-anchors.js` gives each row its `anchor` and `anchoredIn`, the entry whose row keeps the id — only a row's first appearance does, as on the classic page — from the ids `onPageOf` (`sections/main.js`) reads off the classic page. Ids keep every script's letters (`scripts/lib/anchors.js`) — Latin-only made two roles at one employer, written in Chinese, share an id — so `js/timeline.js` compares and looks ids up percent-decoded. `scripts/lib/xslt-timeline.test.js` renders both themes with `xsltproc`.

**A family of small projects stands as one project with its parts (OpenActe).** In the DSL a small project says `partOf "OpenActe"`, as Acteble's microservices belong to Acteble; `resume.json` carries the `partOf` field. The portrait timeline PDF draws the family as a bar with its parts nested in an outline (`pdf/timeline/upright.js`), the CV's project list names it once with the number of parts (`pdf/sections/_trailer.js`), and the CV verso's compact timeline folds the parts into the family's bar (`timelineOf(…, { fold: true })`): without that its rows pushed the references onto a third sheet.

**On a phone the timeline folds a family's parts into its bar.** `scripts/lib/timeline-print.js` also works out the rows once the parts of a family (OpenActe) are left out (`foldRow`, `foldRows`, `part`), as it does for paper; the classic page and both XSLT themes write them as `--fold-row`, `--fold-rows`, `--fold-group-rows` and `data-part`, and `css/timeline.css` hides the parts and takes those rows under 48rem (screen only).

**A project tells more than its name on every timeline.** Its bar reads its kind beside its name ("Acteble API · API") and its preview its kind and roles, what it was and the first five things it was built with (`scripts/lib/timeline-details.js` for the classic page and the XML mirrors, `react/src/domain/project-reading.ts` for the app). On paper the kind is written only where the bar holds the whole label (`scripts/lib/pdf/timeline/bars.js`), so it never pushes a neighbour along. A project's `type` and `roles` are words: write them as `t{ … }` in the DSL — `resume.json` keeps the English, the overlays carry the rest.

**The classic page has the interactive view's skill filter and search.** `scripts/lib/sections/browsing.js` writes both from one list of entries (`scripts/lib/cv-index.js`): the skills under the timeline, each naming the entries that use it (`sections/skill-filter.js`), and a `<dialog>` with the entries that are on the page as inert JSON (`sections/search.js`). `js/skill-filter.js` dims the bars of the other entries (each bar carries `data-entry`) and keeps the choice in the URL (`?skill=Rust`); `js/search.js` opens on the button in the timeline's head or ⌘K / Ctrl+K and ranks with `js/search-rank.js` — the same rules as `react/src/domain/search.ts`, keep the two in step. The scripts talk through two events, `cv:skill` and `cv:reveal`. Everything is hidden until its script runs and is left out of print (`css/browse.css`). `scripts/lib/browse-interaction.test.js` checks it in a real browser. The search also offers the palette's actions (the other languages, the theme, the two PDFs); a skill named on an entry (`.skill-tag`) is a button into the filter; and the timeline's download link hands out the PDF of the zoom on screen (`data-pdf-2`, `-5`, `-all`). `scripts/lib/browser-probe.js` is the shared Chrome probe for these tests. The XSLT themes have the filter their own way (below) and no search.

**The XSLT themes filter by skill with no script.** `assets/xslt/skill-filter.xsl`, included by both themes, draws the skills as links to a target each (`#skill-rust`), set first in the timeline's section, and writes one CSS rule per skill: while that target is the one in the URL, the bars whose `data-uses` lacks the skill's token fade, its link reads as chosen and its sentence shows. Clearing is a link to `#timeline`; the skills beyond the shortlist sit in a `<details>`. Tokens, counts and sentences are worked out by `scripts/lib/xml-skill-filter.js` into `meta/timeline/skillFilter` — XSLT 1.0 can neither count nor build an id. A skill counts the entries the classic page shows, drawn or not, so both pages give the same numbers. A skill named on an entry is a link to its target (template `skill-tag`): the rich theme uses it on every tag, a project's row included, as the classic page's tags are buttons into its filter. `css/skill-links.css` holds what does not depend on the skill. The minimal theme has the same search as the rich one (`assets/xslt/search.xsl`, the same two scripts); matching typed text needs code, which XSLT and CSS do not have, and the filter itself still never depends on a script. Never make this filter depend on a script.

`<html lang="…">` is patched per language.

`.github/workflows/regenerate-from-resume.yml` runs the script on every push that touches `resume.json`, any overlay under `assets/data/i18n/`, or the script itself, then commits the regenerated files. Manual trigger via `workflow_dispatch` is also enabled.

The generator also rewrites `assets/data/resume.xml` from the canonical JSON. The XML carries an `<?xml-stylesheet?>` processing instruction pointing to `assets/xslt/resume-transform.xsl`, which renders the full CV when the XML is opened in an XSLT-capable browser (Firefox) or processed via `xsltproc` / Saxon. Chrome still applies it (checked in November 2026) but shows a banner announcing that XSLT will be removed from the browser, so the rich theme depends on that choice of the browser; Safari was not checked.

### Printable PDFs

`scripts/generate-pdf.js` produces six printable CVs in `assets/cv/cv_grosjean_baptiste_{en,fr,nl,es,de,zh}.pdf` from the same canonical JSON + i18n overlays. It builds a LaTeX document inline (using the `altacv` class shipped in `latex/altacv.cls`) and compiles it via `pdflatex` (two passes per language). The download button in `index.html` is wrapped in `<!-- CV-DOWNLOAD -->` markers and points to the matching language PDF on each page (`/index.html` → `_en.pdf`, `/fr/index.html` → `_fr.pdf`, etc.).

The photo the PDF embeds is `assets/images/profil-print.jpeg` (480 px, about 300 ppi at the 4 cm it is set at), made by `scripts/make-photo-sizes.sh` — not the site's 837 px original, which was 160 kB of every 376 kB PDF; `scripts/lib/pdf-weight.test.js` holds the shipped PDFs to print resolution and under 300 kB.

**Hard rule: every generated PDF must fit on a single sheet — one recto (front) + one verso (back), maximum 2 pages total.** `scripts/lib/pdf/compile.js` enforces this via an iterative fit loop that walks the `FIT_PLANS` array in `scripts/lib/pdf/config.js` from the most generous plan to the tightest, retrying the LaTeX compile with progressively lower entry counts / shorter summaries / dropped optional sections until the resulting PDF has ≤ 2 pages. The recto carries the header + paracol two-column body (sidebar with education/skills/languages/day-chart, main with about/work); the verso carries only the references block (also emitted inside `paracol{2}` with `\switchcolumn` so it stays in the right-hand column). If no plan fits within 2 pages the pipeline fails hard rather than shipping a 3-page CV — do not relax this constraint when tuning content or fit plans.

Each PDF carries its own document properties (Title, Author, Subject, Keywords, Language) so a reader shows “Baptiste Grosjean — Curriculum vitæ” rather than the file name. `altacv` loads `pdfx` for PDF/A-1b, and `pdfx` takes those from a `\jobname.xmpdata` file written next to the source by `scripts/lib/pdf/metadata.js` — **not** from `\hypersetup{pdftitle=…}`, which would fill the docinfo dictionary and leave the XMP packet empty, the exact mismatch PDF/A forbids. `scripts/lib/pdf-metadata.test.js` reads the XMP packet back out of the six shipped PDFs, so anonymous artefacts fail the suite. The keywords live in `dc:subject` only — `pdfx` does not mirror them into the docinfo dictionary, so `pdfinfo` prints no `Keywords` line even though ATS and XMP-aware readers index them.

### Printing the page

Printing the HTML CV from a browser is meant to produce the LaTeX PDF, not a web page on paper. The LaTeX build is the source of truth for all of it: the palette and geometry come from `scripts/lib/pdf/preamble.js`, the column split from `document.js`, the entry shape from `sections/work.js`, the content reductions from the fit plan in `config.js`, and the type scale from `\documentclass[8pt]` — the sizes in `css/print*.css` (17.22 / 11.96 / 10.91 / 9.96 / 7.97 / 6.97 / 5.98 pt) are the ones measured out of a shipped PDF's own content stream, not guesses at TeX's steps.

Anything that moves a node between containers is `js/print-layout.js`, since CSS cannot: the full-width banner (`\makecvheader`), Education into the narrow column, the volunteering onto the verso. Everything it builds or rewrites is undone on `afterprint` — `scripts/lib/print-restore.test.js` compares the whole DOM before and after and fails on any residue. Where the wording itself differs, the page carries the PDF's version in `data-print-text` (clipped summaries, the localized country, the sections the PDF titles more briefly via `printHeading`) instead of the two being typed out twice.

The banner was removed once, because Firefox will not fragment the two-column block across sheets and a header above it pushed the whole block onto a third page. It is affordable now for the reason it was expensive then: the identity block is what leaves the narrow column, and nine stacked contact rows cost that 30% column far more height than the same details cost across the full width. That is also what let the sheet go back from 6pt to the PDF's 8pt. None of this is assumed — `print-fit.test.js` (Chrome, six languages), `print-fit-firefox.test.js` and `print-fit-xslt.test.js` print with real browsers and count the sheets.

**Hard rule: the timeline and the references are printed on a landscape verso, in every printable version** — the LaTeX PDF (`\begin{landscape}` in `scripts/lib/pdf/document.js`), the classic page (`@page verso` in `css/print-verso.css`, the block `js/print-layout.js` builds), the rich XSLT theme and the minimal one (same named page, each with its own small print script). The verso block is always moved **last in the body**: a sheet of another kind cannot start inside the two columns, and Firefox gives whatever follows it a third, empty sheet. `scripts/lib/print-orientation.js` reads the way each sheet is turned; `print-orientation.test.js` (the six PDFs), `print-verso.test.js` (Chrome), `print-fit-firefox.test.js`, `print-fit-xslt.test.js` and `print-minimal-verso.test.js` hold every version to it. The minimal theme keeps its own type on its upright sheets and sets only that last one tightly, so that it stays one sheet.

The dark palette is for screens: `css/variables.css` declares it under `@media screen` (`scripts/lib/palette-print.test.js`), and both XSLT themes put their own light values back for the print, so a reader in dark mode prints the same white sheet as anyone else (`print-minimal-verso.test.js` prints as that reader and measures the paper).

Two divergences are deliberate: the sheet prints on white rather than altacv's grey `\pagecolor`, and consecutive roles at one employer are not collapsed into the PDF's continuation form. What remains beyond reach is TeX's line breaking, hyphenation and pagination, so line endings differ from the PDF and always will.

A second PDF per language, `assets/cv/cv_grosjean_baptiste_timeline_{lang}.pdf`, carries the timeline alone on **two A4 pages: a landscape one, then the same timeline upright on a portrait one** (`scripts/lib/pdf/timeline/upright.js`: time runs up the page, oldest at the bottom; each lane a column of thin vertical bars, each entry outlined with what it carried (its head in the first track, the projects beside it) and groups that do not meet in time sharing a column; every label set level beside its lane in date order, wrapped rather than cut, joined to its bar by a thin line when the labels above pushed it down, the width shared among the lanes by hill-climbing and the roles dropped (then the bars narrowed) only when nothing else fits; the document is portrait and pdflscape turns the first sheet, since `geometry`'s `landscape` option cannot be undone by `\newgeometry`) — the interactive view's lanes (experience, education, projects, volunteering), the whole career up to today (plus `timeline_5y_` and `timeline_2y_`, cut to the last five and two years — the zoom options of the interactive view, listed in `scripts/lib/pdf/timeline/spans.js`; an entry begun earlier is cut at the span's start and points left; the reader at `/app/{lang}/pdf/timeline/` switches between them with `?span=5` / `?span=2`), every bar labelled since paper has no hover. `scripts/generate-timeline-pdf.js` builds it (`npm run pdf` runs both) from `scripts/lib/pdf/timeline/`: `bars.js` reads the entries, `rows.js` packs each lane by what a bar *and its label* occupy (a label too long for its bar sits beside it), `page.js` picks the largest type that still fits and refuses a timeline taller than the page rather than letting TeX cut it off, `picture.js` draws it in TikZ with the vertical CV's preamble and palette. Label widths are estimated before TeX runs, so `scripts/lib/pdf-timeline.test.js` reads the shipped PDFs back with poppler and fails if any two words overprint, if a page is missing, or if an entry is not on it.

The dedicated workflow `.github/workflows/regenerate-pdf.yml.disabled` installed the required TeX Live packages on Ubuntu and ran the script on every push that touched the resume data, the LaTeX class, or the script. It is **currently disabled** (hence the extension) — the PDFs are rebuilt locally and committed. Local prerequisites: Node 20+ and a `pdflatex` install with `altacv` deps (`paracol`, `fontawesome5`, `roboto`, `lato`, multilingual babel).

Running locally: `node scripts/generate-from-resume.js` (Node 20+). Idempotent.

Do not hand-edit anything between markers — overwritten on next run. Do not hand-edit the files under `assets/data/` either; they are compiled. Change `dsl/grosjeanbaptiste.resume`, run `python dsl/compile.py`, then `node scripts/generate-from-resume.js`.

Static (hand-maintained) parts of `index.html` outside markers: profile picture `<img>`, CDN scripts (pinned + SRI). The daily-life chart and the CV action cluster used to be static; both are generated now, inside the `DAILY-LIFE` and `CV-DOWNLOAD` markers. All static paths are **absolute** (`/css/…`, `/js/…`, `/assets/…`) so they resolve from any language subdir.

### i18n overlay format

The overlay mirrors `resume.json` shape but contains only translated fields. Arrays are matched by index — keep the same order as `resume.json`. Untranslated fields are omitted. UI strings (section titles like "Work Experience" / "Expérience professionnelle") are kept centralized in the generator's `I18N` constant, not in the overlay files.

LLM/agent-discovery files alongside the site:
- `llms.txt` — index per the [llmstxt.org](https://llmstxt.org) spec
- `llms-full.txt` — flat Markdown digest of the CV
- `robots.txt` — explicit allow for major LLM crawlers + sitemap reference
- `sitemap.xml` — XML sitemap including the JSON/XML/PDF data files

**The rich XSLT theme offers what the classic page lets a reader do, without a script of its own.** Its toolbar carries the classic page's menu (`meta/nav`, from `navItemsOf` in `sections/nav.js`) to the sections it gives the same ids (`#about`, `#experience`, `#education`, `#references`), and one link per zoom for the timeline's PDF (`meta/timeline/pdf`, `data-zoom`; `css/timeline-zoom.css` shows the one of the zoom chosen). The phone is a `tel:` link (`meta/tel`, `telOf` in `sections/sidebar.js`); a project's row links to its project and names its skills (left out of print, as the PDF does). `scripts/lib/xslt-rich-links.test.js` holds each of these to the classic page, and the minimal theme's bars to its own ids. Its one script of the classic page's is the search, since matching typed text cannot be done otherwise: it loads `/js/search-rank.js`, `/js/search.js` and `/css/browse.css` as they are, and writes the classic page's dialog and opener (in the timeline's head) from `meta/timeline/search` (`scripts/lib/xml-search.js`, the same index as `sections/search.js` through `searchIndexOf`). A result leads to the ids above; a skill carries its `href`, `#skill-…`, and `js/search.js` sets it in the URL instead of sending `cv:skill`, so the theme's filter stays CSS; the actions lead to the other languages' XSLT displays, the theme button and the PDFs. Without the script it all stays hidden, and it is left out of print. `xslt-rich-search.test.js` holds the markup and the index to the classic page's, `xslt-search-browser.test.js` the behaviour in Chrome. Presentation and wording (dates, profile labels, the typical day, the references' matching) are left as they were.

The rich theme loads one small extra script, `js/xslt-links.js`, that adds nothing the markup needs: `?skill=Rust` (the classic page's shareable form) sets the filter's `#skill-…` target and a chosen skill is written back to the address, and the toolbar's link to the section on screen is marked `.active`. Without it the filter and the menu work as before. `scripts/lib/xslt-links-browser.test.js` checks it in Chrome. Both XSLT themes keep the chosen theme under the same `theme` key as `js/theme.js` and the app, so the choice follows the visitor across displays (`xslt-theme-key.test.js`).

### The rich XSLT theme: markup first, then CSS, then script

The rich theme is meant to be the one display that has what the others have. What a reader can do is built in this order, and a rung is used only when the one above cannot do it:

1. **XSLT**, from the XML mirrors. The generator (`scripts/lib/xml-*.js`) works out what XSLT 1.0 cannot (month arithmetic, counts, ids); the stylesheet only writes it out.
2. **CSS**, when the browser has to react to the reader: `:target`, `:checked` with `:has()`, `<details>`. Rules that depend on the data (the scale of each zoom) are written by the stylesheet itself, next to the markup.
3. **Vanilla script**, only for what CSS cannot do. Today that is the search (`js/search.js`, `js/search-rank.js`: matching typed text) and, in `js/timeline.js`, the arrow keys and the preview on hover or focus.

What is done without a script:

- **The skill filter**: `assets/xslt/skill-filter.xsl`, one CSS rule per skill (see above).
- **The entry panel**: the entry the URL points at (`.item:target`, or a project, course unit or volunteering row through `li:has(> .tl-anchor:target)`) is lifted out of the flow into a panel over the page, so the timeline does not move; each carries a close link to `#timeline` (`entry-close` in the stylesheet, `css/entry-panel.css`). `scripts/lib/xslt-entry-panel-browser.test.js` checks it in Chrome.
- **The PDF reader**: `<section id="pdf">`, one `<div class="pdf-reader">`, always open, whose **recto and verso are each chosen** (two rows of buttons, hidden until the script runs) among the eight pages of the CV and the timeline at three zooms — the script puts the two pages together into one two-page PDF with pdf-lib (vendored in `assets/_vendor/pdf-lib`, loaded on the first custom choice), shows it in the viewer and hands it to the download and open buttons; the CV as shipped (its recto, its verso) is shown and downloaded as is — holding, inside `<noscript>` (an `<object>`'s file is fetched as the page loads, a whole PDF the script's visitor never looks at), the CV in an `<object>`, where the browser's own viewer zooms and downloads, and a list of links to the other three. The script fetches each PDF once as plain bytes (`fetchBytes`), in parallel with the engine and as a pointer or focus reaches a choice. `js/xslt-pdf-reader.js` draws the reader by itself as it nears the screen (no button to open it) with PDF.js and a choice swaps the document in the same viewer (the files are vendored in `assets/_vendor/pdfjs` — published only because `.nojekyll` stops Pages' Jekyll from dropping underscore paths — copied from `react/node_modules/pdfjs-dist`: the app's own chunks import the whole app bundle, so they cannot be loaded alone) and fits the width by itself and adds zoom, download and open buttons and the page count; its words are `meta/pdfReader` (`scripts/lib/xml-pdf-reader.js`, in step with `react/src/ui/pdf/pdf-strings.ts`). Without the script the `<object>` is what shows. Left out of print. `scripts/lib/xslt-pdf-reader.test.js`.
- **The timeline's zoom**: a radio per zoom, drawn as buttons by `css/timeline-zoom.css`; the scale each sets is written by `timeline-zoom-css` in the stylesheet from `meta/timeline/months`. `js/timeline.js` runs its own zoom only when the markup has buttons (the classic page). `scripts/lib/xslt-timeline-zoom.test.js` and `xslt-timeline-zoom-browser.test.js`.

A new feature of this theme starts with a test that fails, then climbs this ladder from the top. Browser tests are run one at a time (`node --test --test-concurrency=1`): several Chrome at once make them fail for no reason.

### The XSLT themes share what they do

Both XSLT themes include the same small stylesheets from `assets/xslt/`, so that a feature of one cannot drift from the other's: `skill-filter.xsl` (the filter), `head-meta.xsl` (the classic page's `<head>`: description, Open Graph, Twitter, all six `hreflang` + `x-default`, the JSON-LD `schema.org/Person`, the speculation rules and `js/views-ahead.js`), `entry-panel.xsl` (the panel's close link, and the link on to the same entry in the interactive view), `timeline-zoom.xsl` (the zoom's radios and the rules that set each scale), `search.xsl` (the dialog and its opener) and `pdf-reader.xsl` (the one PDF reader, the CV's pages as pictures where a browser cannot show a PDF). **A new include goes in `XSLT_INCLUDES` of `scripts/lib/xslt-hash.js`**, or a change to it keeps the old copy in the browser's cache (Firefox keeps XSLT very hard).

What the XML mirrors carry for them: `meta/head` (`scripts/lib/xml-head.js`, reusing `buildJsonLd` of `sections/head.js`), `meta/pictures` (`xml-pictures.js`, from `assets/cv/previews/manifest.json`), and an `app` path on every job, degree, project, course unit and volunteering role (`xml-anchors.js`), the interactive view's page for it. The ids are the React export's own, read from `app/data/en.json`: **rebuild the app (`cd react && npm run build`) before the generator when an entry is added or renamed**, or the link is left out; `xslt-app-links.test.js` fails when one leads to no page. `docs/features-by-view.md` lists what each display has; keep it in step. Tests: `xslt-head-meta.test.js`, `xslt-minimal-parity.test.js`, `xslt-app-links.test.js`, `xslt-pdf-reader.test.js`.

The minimal theme gives ids to its sections (`#about`, `#experience`, `#education`, `#references`) for the menu and the search, and to every job, degree, project, course unit and volunteering row, as the rich one does (`row-anchor`, in `entry-panel.xsl`): a bar leads to its own entry (`entry`), falling back to the job or degree that hosts it (`target`).

### The views bar

**The classic page, the interactive view, the minimal XSLT theme and the app's two PDF readers (`pdf`, `timeline`) are `hidden` in the registry**: they stay online (the classic page is the site's root and every page's canonical address; the app's reader pages keep working at `/app/{lang}/pdf/`) but the bar, the palette and the read-ahead no longer offer them, so what a visitor is offered is the rich XSLT display, whose reader (`#pdf`) does what the two readers did: the CV and the timeline at three zooms, zoom, the width fitted by itself, download, open, and the first page as a picture until PDF.js has drawn it (the minimal theme's pages are still generated and served). Remove `hidden` from the entry in `scripts/lib/views.js` to offer one again; the registry keeps their labels, which the XSLT themes still use (`entry-open`'s « Interactive ↗ »).

The classic site, the interactive view, both XSLT themes and the PDF are all *displays* of one CV, so every HTML display carries the same bar at the very top, listing them in the same order with the same localized labels, the current one marked `aria-current="page"`. One registry, `scripts/lib/views.js` (labels under `views` in `scripts/lib/i18n/*.js`), feeds three renderers: `renderViewsBar()` in the static generator's NAV block, `<meta><views>` in the XML mirrors for the `views-bar` template of each XSLT theme, and the `views` field of the React export. One stylesheet, `css/views-bar.css`, styles it everywhere (each display also loads `css/variables.css` for the DSL palette); it is fixed, and each display makes room with `--views-bar-h`. `scripts/lib/views.test.js` holds the classic page and both XSLT themes to the registry, `react/src/ui/views-bar.spec.tsx` the React side. Links to another display belong in the registry, not scattered in a view's own toolbar. **With fewer than two displays offered the bar is not drawn** (all three renderers; `--views-bar-h` is 0 unless `nav.views-bar` is in the page): today only the rich XSLT display is offered, so no page carries it. Un-hide a second view in the registry and it comes back.

### The React view (`/app/`)

A third view of the same CV, next to the static HTML site and the XSLT themes: an interactive one — ⌘K command palette, filter by skill (shareable `?skill=` URLs), and a timeline that *is* the way to browse the CV: no lists of entries under it; a bar opens its entry in a panel below (`/app/{lang}/{kind}/{id}`, deep-linkable, a degree's panel lists its course units), hovering previews, the arrow keys walk from bar to bar (`src/domain/timeline-navigation.ts`), and zooming changes the scale only — the whole career is always drawn, scrolled to today. The app also serves the **PDF display**: `/app/{lang}/pdf/` reads the LaTeX PDF inside the site (PDF.js, loaded only there, behind the `PdfRenderer` port in `src/ui/pdf/`; adapter `src/infrastructure/pdfjs-renderer.ts`), under the same views bar, with its own toolbar (zoom, download, the raw file). `src/infrastructure/pdfjs-documents.spec.ts` opens every shipped PDF with PDF.js and expects its two pages. Switching displays is kept cheap, and each choice was measured (headless Chrome, throttled mobile profile) before it went in: the views bar's links to the app's own displays (interactive, PDF, timeline) are router `<Link>`s, so moving between them never reloads the app; the PDF bytes come from `src/infrastructure/pdf-bytes.ts`, one plain cacheable GET per file kept for the page's life (PDF.js's own range requests never came back from the HTTP cache and were sometimes made twice); one PDF.js worker is started once and handed to every document; the engine loads while the interactive view is idle (`src/ui/use-pdf-engine-ahead.ts`, not under Save-Data or on 2G), and a PDF is fetched as soon as the pointer or a finger reaches its link. Every page of the app is **drawn at build time**: `npm run build` also builds the app for Node (`vite build --ssr src/prerender.tsx` into `react/.prerender/`, git-ignored) and `scripts/route-pages.mjs` puts each route's own HTML inside its `#root`, so a visitor sees the CV — or, on a reader page, the picture of its first page — before the app's JavaScript has arrived. The live app then renders over it (`src/start-app.tsx`): it first fetches the language's data, already preloaded by the page, and only then replaces the drawing, handing the data to `App` as `initial` so there is no loading state in between. A replacement, not a hydration: nothing has to match node for node (measured: 0 differing pixels on the home page). What the build cannot know is left to the page: the theme icon is chosen in CSS from `data-theme`, an inline script opens the drawn timeline on today, and a `<noscript>` rule shows the whole career. The page that only redirects to a language is not drawn. The first visit to a display is prepared from the one being read: `js/views-ahead.js` (loaded by the classic page and by the app), once the page is idle and unless Save-Data or 2G says otherwise, reads the page of every other display in the views bar and fetches at low priority what it announces — so each app page announces its own needs in its `<head>` (`react/scripts/route-pages-lib.mjs`: the language's data, and for a reader page the first page's picture, the PDF, and the PDF engine's chunks, named from Vite's manifest by `engine-lib.mjs`), which also starts them with the page itself instead of after the app has booted. Chrome and Edge additionally prerender a display on the way to its link (speculation rules in `index.html` and `react/index.html`; the app's own displays are excluded there, being routes). `scripts/lib/views-ahead.test.js` asks a real Chrome what the classic page fetched unasked. The reader keys its container by file, since PDF.js never clears what it drew. Until PDF.js has drawn the first page, the reader shows pictures of the pages (`src/ui/pdf/PagePictures.tsx`): `scripts/generate-pdf-previews.js` renders every page of every shipped PDF to a 1000 px WebP in `assets/cv/previews/`, `manifest.json` ties each picture to its PDF by SHA-256 (`scripts/lib/pdf-previews.test.js` fails on a stale or missing one, so rebuilding a PDF means rerunning it — `npm run pdf` does), and the data export carries each language's pictures (`pictures` in `app/data/{lang}.json`). `dsl/grosjeanbaptiste.resume` stays the single source of truth; the app only re-reads its compiled output.

- **Source** in `react/` (Vite + React + TypeScript, its own `package.json`; Node 24 — `scripts/export-data.mjs` imports the domain's `.ts` slugger natively).
- **Build** in `app/`, **committed** like the localized `index.html` files, because GitHub Pages serves the repository as-is. Do not hand-edit `app/`: `cd react && npm run build` rewrites it whole.
- `npm run build` = `scripts/export-data.mjs` (merges canonical + overlay + overrides per language with the same `scripts/lib/data.js` / `site-overrides.js` the static generator uses, and gives every entry a stable id taken from the **English** entry, so `/app/fr/project/x` and `/app/en/project/x` are one page in two languages) → type check → `vite build` → `scripts/route-pages.mjs` (one `index.html` per route with a localized title and description, since Pages cannot rewrite URLs).
- Layers: `src/domain/` (pure: `Entry`, `Period`, search, skill usage, timeline — no React, no I/O, the clock is passed in), `src/application/` (`Catalogue` read model, languages), `src/infrastructure/` (`HttpResumeSource`, the adapter behind the `ResumeSource` port), `src/ui/` (React). Section titles come from the exported `scripts/lib/i18n` strings; strings only the app needs live in `src/ui/strings.ts`.
- The fonts and the DSL-generated palette are **not copied**: a Vite plugin links `/css/fonts.css` and `/css/variables.css` after HTML processing and, in dev, serves them from the repository root. The theme is stored under the same `theme` key as `js/theme.js`, so the choice follows the visitor across views.
- Tests: `cd react && npm test` (Vitest; specs are `*.spec.*` so the root `node --test` never picks them up). `src/infrastructure/exported-data.spec.ts` builds the catalogue of every exported language, so a dangling project reference or an id that differs between languages fails there. `scripts/lib/react-app.test.js` guards the CI wiring: the `react` job in `test.yml`, and the regeneration workflow rebuilding **and committing** `app/`.
- Dev: `cd react && npm run dev` → <http://localhost:5173/app/>.

### Commit hook
`.githooks/pre-commit` runs what Lint and the stale-bundle test run in CI (biome `ci`, the 200-line check, `css-bundle.test.js`) and refuses the commit when one fails. Enable it once per clone: `git config core.hooksPath .githooks`.

### Local Development
Simply open `index.html` in a web browser or serve the directory with any static web server:
```bash
# Using Python's built-in server
python3 -m http.server 8000

# Using Node.js http-server (if available)
npx http-server

# Or any other static server
```

### Deployment
The site is hosted on GitHub Pages. Changes are deployed automatically when pushed to the `master` branch.

## Key Features

### Responsive Design
- Mobile-first approach with breakpoint at 768px
- Collapsible mobile navigation menu
- Flexible grid layout that stacks on mobile

### Interactive Elements
- Smooth scrolling navigation with active section highlighting
- Mobile hamburger menu with animation
- Dark/light theme toggle with icon switching
- Daily life chart using Chart.js (doughnut chart)
- Hover effects on profile picture and navigation elements

### Data Integration
The site could be enhanced to dynamically generate HTML content from the JSON resume data, but currently uses static HTML with the JSON files serving as potential data sources for future iterations.

## Styling Conventions
- Uses CSS custom properties for consistent theming
- Flexbox layout for responsive design
- CSS transitions for smooth interactions
- Font Awesome icons for visual elements
- Google Fonts (Roboto) for typography

## Potential Enhancements
- Dynamic HTML generation from JSON resume data
- JSON schema validation for resume data
- Additional chart visualizations
- Performance optimizations for mobile
- SEO meta tags optimization
