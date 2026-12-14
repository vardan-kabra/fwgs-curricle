// GET /api/student-calendar — the FWGS Student Calendar, live, for the Parent Hub
// (parent-hub/assets/student-calendar.js).
//
// A Cloudflare Pages Function: Pages runs anything under /functions with no build
// step and no config. The browser cannot read fwgs.in (no CORS), but this runs on
// Cloudflare's side, so it reads fwgs.in/school-calendar/embed?view=year, the school
// website's live view of the Google Calendar (fountainhead-websites reads the
// calendar's secret iCal address, cached a minute). So a change in Google Calendar
// shows on fwgs.in within ~1 minute and here within ~1–2.
//
// The Year view carries a card for every day of the academic year, listing that day's
// events (name, dates, category), its cycle and its cycle day. From those it rebuilds
// the whole year:
//   { ok: true, source: "fwgs.in", events: [
//       {title: "Cycle 17", start, end},            // cycles
//       {title: "D3", start, end},                  // school days and their cycle day
//       {title, start, end, category}, ... ] }      // events, as fwgs.in classed them
// Only titles and dates are passed on.
//
// If fwgs.in cannot be read or its markup changes so nothing is found, it answers
// { ok: false } and the page keeps its snapshot (parent-hub/assets/student-calendar-snapshot.js).

const SOURCE = "https://fwgs.in/school-calendar/embed?view=year";
const CACHE_SECONDS = 60;
const MONTHS = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8,
  September: 9, October: 10, November: 11, December: 12, Jan: 1, Feb: 2, Mar: 3, Apr: 4, Jun: 6,
  Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const CATEGORIES = ["ib", "milestone", "exam", "holiday", "vacation", "campus", "working"];

const pad = (n) => String(n).padStart(2, "0");

/** "All day" | "14 to 19 Dec" | "25 Dec to 3 Jan" | "29 Mar to 2 Apr", read from the event's first day. */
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

  // The day cards: <div popover id="gd-YYYY-MM-DD" class="gv-pop">, with tags
  // (<span class="gv-pop-tag k-cycle">Cycle 17</span>, "Day 3") and a list of
  // <li class="k-<category>"><b>name</b><small>range · Label…</small></li>.
  const cycles = new Map(); // "17" -> [first, last]
  const days = new Map(); // date -> D number
  const events = new Map(); // key -> event
  let date = null;
  let tag = null;
  let item = null;
  const done = () => {
    if (!item || !date) return;
    const name = item.name.replace(/\s+/g, " ").trim();
    const range = item.small.split(" · ")[0].replace(/\s+/g, " ").trim();
    const key = `${item.cat}|${name}|${range}${range === "All day" ? `|${date}` : ""}`;
    if (name && !events.has(key)) events.set(key, { cat: item.cat, name, start: date, end: endOf(date, range) });
    item = null;
  };
  const rewriter = new HTMLRewriter()
    .on('.gv-pop[id^="gd-"]', {
      element(el) {
        done();
        const id = el.getAttribute("id") || "";
        date = /^gd-\d{4}-\d{2}-\d{2}$/.test(id) ? id.slice(3) : null;
      },
    })
    .on(".gv-pop .gv-pop-tag", {
      element() { tag = { text: "" }; },
      text(t) {
        if (!tag) return;
        tag.text += t.text;
        if (!t.lastInTextNode || !date) return;
        const x = tag.text.trim();
        let m;
        if ((m = /^Cycle (\d+)$/.exec(x))) {
          const c = cycles.get(m[1]);
          if (!c) cycles.set(m[1], [date, date]);
          else { if (date < c[0]) c[0] = date; if (date > c[1]) c[1] = date; }
        } else if ((m = /^Day (\d)$/.exec(x))) days.set(date, +m[1]);
      },
    })
    .on(".gv-pop .gv-pop-list li", {
      element(el) {
        done();
        const k = (el.getAttribute("class") || "").split(/\s+/).find((c) => c.startsWith("k-"));
        const cat = k ? k.slice(2) : "campus";
        item = { cat: CATEGORIES.includes(cat) ? cat : "campus", name: "", small: "" };
      },
    })
    .on(".gv-pop .gv-pop-list li b", { text(t) { if (item) item.name += t.text; } })
    .on(".gv-pop .gv-pop-list li small", { text(t) { if (item) item.small += t.text; } });
  await rewriter.transform(res).arrayBuffer();
  done();

  if (!events.size && !days.size) return null;
  const out = [];
  for (const [n, [s, e]] of cycles) out.push({ title: `Cycle ${n}`, start: s, end: e });
  for (const [d, n] of days) out.push({ title: `D${n}`, start: d, end: d });
  for (const e of events.values())
    out.push({ title: e.cat === "working" ? "Student Working" : e.name, start: e.start, end: e.end, category: e.cat });
  return out;
}

export async function onRequestGet(context) {
  const cache = caches.default;
  const key = new Request(new URL(context.request.url).origin + "/api/student-calendar?v=year", { method: "GET" });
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
