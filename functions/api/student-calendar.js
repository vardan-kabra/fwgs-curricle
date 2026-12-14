// GET /api/student-calendar — the FWGS Student Calendar, live, for the Parent Hub
// (parent-hub/assets/student-calendar.js).
//
// A Cloudflare Pages Function: Pages runs anything under /functions with no build
// step and no config. The browser cannot read fwgs.in (no CORS), but this runs on
// Cloudflare's side, so it reads fwgs.in/school-calendar/embed, the school website's
// own live view of the Google Calendar (fountainhead-websites reads the calendar's
// secret iCal address, cached a minute). So a change in Google Calendar shows on
// fwgs.in within ~1 minute and here within ~1–2.
//
// It returns the Schedule rows fwgs.in shows, from today to the end of the year:
//   { ok: true, source: "fwgs.in", events: [ {title, start, end, category}, {title:"D1", start, end} ... ] }
// School-day runs come back as one "D1" entry per day (the Schedule view needs only
// which days are school days). Only titles and dates are passed on.
//
// If fwgs.in cannot be read or its markup changes so nothing is found, it answers
// { ok: false } and the page keeps its snapshot (parent-hub/assets/student-calendar-snapshot.js).

const SOURCE = "https://fwgs.in/school-calendar/embed";
const CACHE_SECONDS = 60;
const MONTHS = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8,
  September: 9, October: 10, November: 11, December: 12, Jan: 1, Feb: 2, Mar: 3, Apr: 4, Jun: 6,
  Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const CATEGORIES = ["cycle", "ib", "milestone", "exam", "holiday", "vacation", "campus", "working"];

const pad = (n) => String(n).padStart(2, "0");
const addDay = (s) => new Date(Date.parse(s + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);

/** "Monday, 14 December 2026" -> "2026-12-14" */
function dayOf(label) {
  const m = /(\d{1,2}) (\w+) (\d{4})/.exec(label || "");
  return m && MONTHS[m[2]] ? `${m[3]}-${pad(MONTHS[m[2]])}-${pad(+m[1])}` : null;
}

/** "All day" | "14 to 19 Dec" | "25 Dec to 3 Jan" | "29 Mar to 2 Apr", read from the row's start day. */
function endOf(start, when) {
  if (!when || when === "All day") return start;
  const m = /(\d{1,2})(?: (\w+))? to (\d{1,2}) (\w+)$/.exec(when);
  if (!m || !MONTHS[m[4]]) return start;
  const em = MONTHS[m[4]];
  let y = +start.slice(0, 4);
  if (em < +start.slice(5, 7)) y += 1; // runs into the next year (Dec -> Jan)
  return `${y}-${pad(em)}-${pad(+m[3])}`;
}

async function readFwgs() {
  const res = await fetch(SOURCE, { cf: { cacheTtl: CACHE_SECONDS, cacheEverything: true } });
  if (!res.ok) return null;

  // Walk fwgs.in's Schedule markup: each .gv-ag-day has a date button (aria-label = the
  // day) and its rows (.gv-ag-ev, class k-<category> or gv-ag-plain for school days),
  // each with .gv-when and .gv-t text.
  const rows = [];
  let day = null;
  let cur = null;
  const rewriter = new HTMLRewriter()
    .on(".gv-ag-day .gv-ag-date .gv-num", {
      element(el) { day = dayOf(el.getAttribute("aria-label")); },
    })
    .on(".gv-ag-ev", {
      element(el) {
        const cls = (el.getAttribute("class") || "").split(/\s+/);
        const k = cls.find((c) => c.startsWith("k-"));
        cur = { day, kind: cls.includes("gv-ag-plain") ? "plain" : k ? k.slice(2) : "campus", when: "", title: "" };
        rows.push(cur);
      },
    })
    .on(".gv-ag-ev .gv-when", { text(t) { if (cur) cur.when += t.text; } })
    .on(".gv-ag-ev .gv-t", { text(t) { if (cur) cur.title += t.text; } });
  await rewriter.transform(res).arrayBuffer();

  const events = [];
  for (const r of rows) {
    if (!r.day) continue;
    const when = r.when.replace(/\s+/g, " ").trim();
    const title = r.title.replace(/\s+/g, " ").trim();
    const end = endOf(r.day, when);
    if (r.kind === "plain") {
      for (let d = r.day; d <= end; d = addDay(d)) events.push({ title: "D1", start: d, end: d });
    } else {
      const category = CATEGORIES.includes(r.kind) ? r.kind : "campus";
      events.push({ title: category === "working" ? "Student Working" : title, start: r.day, end, category });
    }
  }
  return events.length ? events : null;
}

export async function onRequestGet(context) {
  const cache = caches.default;
  const key = new Request(new URL(context.request.url).origin + "/api/student-calendar", { method: "GET" });
  const hit = await cache.match(key);
  if (hit) return hit;

  let body;
  let ok = false;
  try {
    const events = await readFwgs();
    ok = !!events;
    body = JSON.stringify(ok ? { ok: true, source: "fwgs.in", events } : { ok: false });
  } catch (e) {
    body = JSON.stringify({ ok: false });
  }
  const res = new Response(body, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": `public, max-age=${CACHE_SECONDS}`,
    },
  });
  if (ok) context.waitUntil(cache.put(key, res.clone()));
  return res;
}
