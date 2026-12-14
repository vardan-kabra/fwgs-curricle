// GET /api/student-calendar — the FWGS Student Calendar, live, for the Parent Hub
// (parent-hub/assets/student-calendar.js).
//
// A Cloudflare Pages Function: Pages runs anything under /functions with no build
// step and no config. It answers the whole academic year, from the first source
// that works:
//
//   1. "google-calendar": the calendar's iCal feed, read straight from Google, the
//      same calendar fwgs.in reads (parser ported from fountainhead-websites
//      sites/group/src/lib/live-calendar.ts, below). By default its PUBLIC address
//      (PUBLIC_ICS, below: the calendar is shared publicly, so the address is no
//      secret). If the Pages secret FWGS_CALENDAR_ICS_URL is set (the calendar's
//      *secret* iCal address, e.g. if the calendar is ever made private), that is
//      used instead; a secret address never goes in git. Raw titles come back and
//      the page classifies them exactly as fwgs.in does.
//   2. "fwgs.in": fwgs.in/school-calendar/embed?view=year, the school website's own
//      view of the same calendar, a card per day with its events (and their
//      categories), cycle and cycle day. Used when the secret is not set or Google
//      cannot be read; it depends on fwgs.in's markup.
//   3. neither: { ok: false }, and the page keeps its snapshot
//      (parent-hub/assets/student-calendar-snapshot.js).
//
// Either way a change in Google Calendar shows here within ~1–2 minutes (60s cache).
//   { ok: true, source, events: [ {title, start, end, category?}, ... ] }
// Cycles are "Cycle N", school days "D1" to "D6". Only titles and dates are passed
// on; descriptions, locations and guests in the feed are never read out.

const SOURCE = "https://fwgs.in/school-calendar/embed?view=year";
// The FWGS Student's Calendar's public iCal address (Google Calendar → the calendar →
// Settings → "Public address in iCal format"), given by the school on 14-Dec-2026.
const PUBLIC_ICS = "https://calendar.google.com/calendar/ical/c_820b78760e344b6102add1e9cd7651cd07acec2c8263f6bd077bfc97df450b91%40group.calendar.google.com/public/basic.ics";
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

// ---------------------------------------------------------------- 1. Google Calendar (iCal)
// Port of fountainhead-websites lib/live-calendar.ts fetchCalendar / parseIcs: each
// event's title and its IST days (YYYY-MM-DD, end inclusive). Cancelled events are
// dropped; repeating rules are not expanded (as on fwgs.in).
const ymdUTC = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const addDays = (s, n) => ymdUTC(new Date(Date.parse(`${s}T00:00:00Z`) + n * 86400000));

function icsDay(value, params) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, , z] = m;
  if (!h) return { day: `${y}-${mo}-${d}`, dateOnly: true };
  // A UTC time moves to IST (+05:30); a local time with a TZID is read as given
  // (the school's calendar is set to Asia/Kolkata).
  const utc = Date.UTC(+y, +mo - 1, +d, +h, +mi);
  const ist = z || !/TZID=/i.test(params) ? utc + (z ? 330 * 60000 : 0) : utc;
  return { day: ymdUTC(new Date(ist)), dateOnly: false };
}

function parseIcs(text) {
  const lines = text.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").split(/\r?\n/);
  const out = [];
  let cur = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") cur = {};
    else if (line === "END:VEVENT") {
      if (cur) {
        const ev = toEvent(cur);
        if (ev) out.push(ev);
      }
      cur = null;
    } else if (cur) {
      const colon = line.indexOf(":");
      if (colon < 0) continue;
      const head = line.slice(0, colon);
      const semi = head.indexOf(";");
      const name = (semi < 0 ? head : head.slice(0, semi)).toUpperCase();
      cur[name] = { params: semi < 0 ? "" : head.slice(semi + 1), value: line.slice(colon + 1) };
    }
  }
  return out;
}

function unescapeText(s) {
  return s.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").replace(/\s+/g, " ").trim();
}

function toEvent(p) {
  if (p.STATUS && p.STATUS.value.toUpperCase() === "CANCELLED") return null;
  const title = unescapeText((p.SUMMARY && p.SUMMARY.value) || "");
  const s = p.DTSTART && icsDay(p.DTSTART.value, p.DTSTART.params);
  if (!title || !s) return null;
  const e = p.DTEND && icsDay(p.DTEND.value, p.DTEND.params);
  // All-day DTEND is exclusive; a timed event ends on the day it ends.
  let end = e ? (e.dateOnly ? addDays(e.day, -1) : e.day) : s.day;
  if (end < s.day) end = s.day;
  return { title, start: s.day, end };
}

async function readIcs(url) {
  if (!url || !/^https:\/\/calendar\.google\.com\/calendar\/ical\//.test(url)) return null;
  const res = await fetch(url, { cf: { cacheTtl: CACHE_SECONDS, cacheEverything: true } });
  if (!res.ok) return null;
  const events = parseIcs(await res.text());
  return events.length ? events : null;
}

// ---------------------------------------------------------------- 2. fwgs.in Year view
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
  const key = new Request(new URL(context.request.url).origin + "/api/student-calendar?v=2", { method: "GET" });
  const hit = await cache.match(key);
  if (hit) return hit;

  let events = null;
  let source = null;
  try {
    events = await readIcs((context.env && context.env.FWGS_CALENDAR_ICS_URL) || PUBLIC_ICS);
    if (events) source = "google-calendar";
  } catch (e) { events = null; }
  if (!events) {
    try {
      events = await readFwgs();
      if (events) source = "fwgs.in";
    } catch (e) { events = null; }
  }
  const ok = !!events;
  const body = JSON.stringify(ok ? { ok: true, source, events } : { ok: false });
  const res = new Response(body, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": `public, max-age=${CACHE_SECONDS}`,
    },
  });
  if (ok) context.waitUntil(cache.put(key, res.clone()));
  return res;
}
