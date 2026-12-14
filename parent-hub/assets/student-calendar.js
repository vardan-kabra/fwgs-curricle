/* FWGS Student Calendar — drawn natively in the Parent Hub (no iframe).
 *
 * The same calendar, in the same format, as fwgs.in/school-calendar (Schedule view):
 * the title block with Today, the colour key, then every day from today to the end
 * of the academic year with its events, and a card for each date and event.
 * Ported from the school website (protego-nucleus/fountainhead-websites:
 * sites/group/src/lib/live-calendar.ts, lib/calendar-formats.ts,
 * components/calendar-formats/{FormatHead,GcalView}.astro). Keep the rules in step
 * with those files if the website changes them.
 *
 * Data, in order:
 *   1. live: /api/student-calendar, a Cloudflare Pages Function in this repo
 *      (functions/api/student-calendar.js) that reads fwgs.in/school-calendar/embed,
 *      the school website's live view of the Google Calendar. A change in Google
 *      Calendar shows on fwgs.in in ~1 minute and here in ~1–2. No setup needed.
 *   2. otherwise: the snapshot in ./student-calendar-snapshot.js, drawn first so the
 *      page is never empty (and kept if the live call fails, e.g. on a host without
 *      the Function, such as GitHub Pages).
 *   (../apps-script-calendar/ is an alternative live source straight from Google
 *   Calendar, if fwgs.in ever stops being one; put its /exec URL in ENDPOINT.)
 *
 * Markup: <div data-student-calendar></div>. Styles: ./student-calendar.css.
 */
(function () {
  "use strict";

  // Where the live calendar comes from (see above). Empty = the snapshot only.
  var ENDPOINT = "/api/student-calendar";

  // ------------------------------------------------------------ dates
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONTH_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var DOW_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function D(s) { return new Date(s + "T00:00:00Z"); }
  function ymd(d) { return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
  function addDays(s, n) { return ymd(new Date(D(s).getTime() + n * 86400000)); }
  function daysBetween(a, b) { return Math.round((D(b) - D(a)) / 86400000); }
  function weekday(s) { return DOW[D(s).getUTCDay()]; }
  function dayNum(s) { return D(s).getUTCDate(); }
  function monShort(s) { return MON[D(s).getUTCMonth()]; }
  function longDay(s) { var d = D(s); return DOW_LONG[d.getUTCDay()] + ", " + d.getUTCDate() + " " + MONTH_LONG[d.getUTCMonth()] + " " + d.getUTCFullYear(); }
  function longMonth(s) { var d = D(s); return MONTH_LONG[d.getUTCMonth()] + " " + d.getUTCFullYear(); }
  function shortRange(a, b) {
    if (a === b) return dayNum(a) + " " + monShort(a);
    if (a.slice(0, 7) === b.slice(0, 7)) return dayNum(a) + " to " + dayNum(b) + " " + monShort(b);
    return dayNum(a) + " " + monShort(a) + " to " + dayNum(b) + " " + monShort(b);
  }
  function istToday() { return ymd(new Date(Date.now() + 330 * 60000)); }
  function ayOf(s) { return +s.slice(5, 7) >= 6 ? +s.slice(0, 4) : +s.slice(0, 4) - 1; }

  // ------------------------------------------------------------ categories
  var LABEL = {
    cycle: "Academic Cycle", ib: "IB Milestone", milestone: "School Milestone", exam: "Examinations",
    holiday: "Holiday", vacation: "Vacation", campus: "Campus Life", working: "Working Day"
  };
  function classify(title) {
    var t = title.trim();
    if (/^cycle\s*\d+/i.test(t)) return "cycle";
    if (/^d\s*[1-6]$/i.test(t)) return "day";
    if (/student\s+working/i.test(t)) return "working";
    if (/\(h\)|holiday|long weekend/i.test(t)) return "holiday";
    if (/\bbreak\b|vacation/i.test(t)) return "vacation";
    if (/mock|exam|assessment/i.test(t)) return "exam";
    if (/\bslcs?\b|check-?ins?|exhibition|personal project|\btok\b|study leave|\bib\b/i.test(t)) return "ib";
    if (/re-?opens?|graduation|last working day|orientation|term (begins|ends|starts)|results? day/i.test(t)) return "milestone";
    return "campus";
  }
  function isOff(c) { return c === "holiday" || c === "vacation"; }
  function eventName(r) { return r.category === "working" ? "Working Saturday" : r.title.replace(/\s*\((H|Continued)\)\s*$/i, ""); }

  // ------------------------------------------------------------ shaping (live-calendar.ts buildView)
  // Every event of the academic year once, plus the school days (D1 to D6) and cycles.
  function build(raw, today) {
    var days = {}, cycles = [], items = [];
    raw.forEach(function (ev) {
      // The snapshot carries each event's category as fwgs.in showed it; live events are classified by title.
      var cat = ev.category || classify(ev.title);
      if (cat === "day") days[ev.start] = +ev.title.replace(/\D/g, "");
      else {
        if (cat === "cycle") cycles.push({ n: ev.title.match(/\d+/)[0], start: ev.start, end: ev.end });
        items.push({ ev: ev, cat: cat });
      }
    });
    var years = items.map(function (i) { return ayOf(i.ev.start); }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort();
    var ayNow = ayOf(today);
    var ay = years.indexOf(ayNow) >= 0 ? ayNow : (years.filter(function (y) { return y > ayNow; })[0] || years[years.length - 1] || ayNow);
    var ayStart = ay + "-06-01", ayEnd = (ay + 1) + "-05-31";
    var inYear = items.filter(function (i) { return i.ev.end >= ayStart && i.ev.start <= ayEnd; });

    function cycleOn(day) { return cycles.filter(function (c) { return c.start <= day && day <= c.end; })[0]; }
    function workingNote(day) {
      var c = cycleOn(day), d = days[day];
      var rot = [c ? "Cycle " + c.n : "", d ? "D" + d : ""].filter(Boolean).join(", ");
      return [weekday(day) === "Sat" ? "Saturday" : "", rot].filter(Boolean).join(", ");
    }
    // A Student Working day on another event's day shows on that event's row.
    var hosts = inYear.filter(function (i) {
      return ["working", "cycle", "holiday", "vacation"].indexOf(i.cat) < 0 && i.ev.start === i.ev.end;
    });
    var absorbed = [], extra = new Map();
    inYear.filter(function (i) { return i.cat === "working"; }).forEach(function (w) {
      var host = hosts.filter(function (h) { return h.ev.start === w.ev.start; })[0];
      if (host) {
        absorbed.push(w.ev);
        var note = workingNote(w.ev.start);
        extra.set(host.ev, "Student Working" + (note ? " (" + note + ")" : ""));
      }
    });

    var seen = {}, rows = [];
    inYear.forEach(function (it) {
      if (absorbed.indexOf(it.ev) >= 0) return;
      var key = it.ev.start + "|" + it.ev.end + "|" + it.ev.title;
      if (seen[key]) return;
      seen[key] = 1;
      var title = it.ev.title.replace(/\s*\(continued\)\s*$/i, ""), note = null;
      if (it.cat === "working") { title = "Student Working"; var w = workingNote(it.ev.start); note = w ? "(" + w + ")" : null; }
      rows.push({ key: key, start: it.ev.start, end: it.ev.end, title: title, note: note, detail: extra.get(it.ev) || null, category: it.cat });
    });
    rows.sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : a.end < b.end ? -1 : a.end > b.end ? 1 : a.title < b.title ? -1 : 1; });
    var dayLabels = {};
    Object.keys(days).forEach(function (k) { dayLabels[k] = "D" + days[k]; });
    return { academicYear: ay + "-" + String(ay + 1).slice(2), rows: rows, dayLabels: dayLabels };
  }

  // ------------------------------------------------------------ Schedule (GcalView.astro, mode "schedule")
  function agendaFor(view, from) {
    var to = view.rows.reduce(function (m, r) { return r.end > m ? r.end : m; }, from);
    var shown = view.rows.filter(function (r) { return r.start <= to && r.end >= from && r.category !== "cycle"; });
    var by = new Map();
    shown.forEach(function (r) {
      var at = r.start < from ? from : r.start;
      if (!by.has(at)) by.set(at, []);
      by.get(at).push(r);
    });
    var runs = new Map(), lastStart = null;
    Object.keys(view.dayLabels).filter(function (d) { return d >= from && d <= to; }).sort().forEach(function (d) {
      if (lastStart && addDays(runs.get(lastStart), 1) === d) runs.set(lastStart, d);
      else { runs.set(d, d); lastStart = d; }
    });
    runs.forEach(function (_, d) { if (!by.has(d)) by.set(d, []); });
    var out = [], last = "";
    Array.from(by.keys()).sort().forEach(function (date) {
      var ym = date.slice(0, 7);
      out.push({ date: date, rows: by.get(date), run: runs.get(date), month: ym !== last ? longMonth(date) : null });
      last = ym;
    });
    return out;
  }

  // ------------------------------------------------------------ render
  var KEYS = [
    ["cycle", "Academic Cycles (D1 to D6)"], ["ib", "IB Milestones & SLCs"], ["exam", "Examinations & Mocks"],
    ["holiday", "Holidays & Breaks"], ["campus", "Campus Life & Events"], ["working", "Student Working Days"]
  ];
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function render(root, raw) {
    var today = istToday();
    var view = build(raw, today);
    var lastEnd = view.rows.reduce(function (m, r) { return r.end > m ? r.end : m; }, "");
    // The first day the calendar has anything on: an event or a school day.
    var firstStart = [view.rows.length ? view.rows[0].start : today].concat(Object.keys(view.dayLabels)).sort()[0];
    var from = today < firstStart ? firstStart : today;
    var agenda = lastEnd >= from ? agendaFor(view, from) : [];
    var onDay = function (d) { return view.rows.filter(function (r) { return r.start <= d && r.end >= d; }); };
    var rel = function (d) { return d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow" : null; };
    var noteOf = function (r) { return r.category === "working" ? null : r.note; };
    var uid = "sc" + Math.random().toString(36).slice(2, 7);
    var evIds = new Map(), dates = [];
    var evId = function (r) { if (!evIds.has(r.key)) evIds.set(r.key, uid + "-e" + evIds.size); return evIds.get(r.key); };
    var dayId = function (d) { if (dates.indexOf(d) < 0) dates.push(d); return uid + "-d" + d; };

    var h = [];
    h.push('<div class="fsc">');
    h.push('<div class="fh sk-sheet"><header class="fh-sheet cf-bar"><h3>Student Calendar <span class="cf-yr">' + esc(view.academicYear) + '</span></h3>' +
      '<div class="cf-tools"><div class="cf-views"><button type="button" class="cf-today" data-sc-today>Today</button></div>' +
      '<span class="cf-menu"><span class="cf-menu-pill">Schedule</span></span></div></header>' +
      '<ul class="fh-keys" aria-label="Key">' + KEYS.map(function (k) { return '<li class="k-' + k[0] + '"><span class="fh-sw" aria-hidden="true"></span>' + esc(k[1]) + "</li>"; }).join("") + "</ul></div>");
    h.push('<div class="gv sk-sheet gm-schedule">');
    if (!agenda.length) h.push('<p class="cf-empty">Nothing more on the calendar this year.</p>');
    else {
      h.push('<ol class="gv-agenda">');
      agenda.forEach(function (g) {
        if (g.month) h.push('<li class="gv-ag-month" aria-hidden="true">' + esc(g.month) + "</li>");
        var r0 = rel(g.date);
        h.push('<li class="gv-ag-day' + (g.date === today ? " today" : "") + '"' + (g.date === today ? " data-sc-todayrow" : "") + '>' +
          '<span class="gv-ag-date"><button type="button" class="gv-num gv-btn" popovertarget="' + dayId(g.date) + '" aria-label="' + esc(longDay(g.date)) + '">' + dayNum(g.date) + "</button>" +
          '<span class="gv-ag-md">' + (r0 ? '<b class="gv-ag-rel">' + r0.toUpperCase() + " </b>" : "") + monShort(g.date).toUpperCase() + ", " + weekday(g.date).toUpperCase() + "</span></span><ul>");
        if (g.run) h.push('<li><button type="button" class="gv-ag-ev gv-btn gv-ag-plain" popovertarget="' + dayId(g.date) + '"><span class="gv-dot" aria-hidden="true"></span>' +
          '<span class="gv-when">' + (g.run === g.date ? "All day" : esc(shortRange(g.date, g.run))) + '</span><span class="gv-t">' + (g.run === g.date ? "School Day" : "School Days") + "</span></button></li>");
        g.rows.forEach(function (r) {
          h.push('<li><button type="button" class="gv-ag-ev gv-btn k-' + r.category + '" popovertarget="' + evId(r) + '"><span class="gv-dot" aria-hidden="true"></span>' +
            '<span class="gv-when">' + (r.start === r.end ? "All day" : esc(shortRange(r.start, r.end))) + '</span><span class="gv-t">' + esc(eventName(r)) + "</span></button></li>");
        });
        h.push("</ul></li>");
      });
      h.push("</ol>");
    }
    // Day cards
    dates.forEach(function (d) {
      var on = onDay(d), off = on.some(function (r) { return isOff(r.category); }), list = on.filter(function (r) { return r.category !== "cycle"; });
      h.push('<div popover role="dialog" id="' + dayId(d) + '" class="gv-pop' + (off ? " off" : "") + '" aria-label="' + esc(longDay(d)) + '">' +
        '<header class="gv-pop-head"><span class="gv-pop-date"><span class="gv-dow">' + weekday(d).toUpperCase() + '</span><b class="gv-pop-num' + (d === today ? " today" : "") + '">' + dayNum(d) + "</b><span>" + esc(longMonth(d)) + "</span></span>" +
        '<button type="button" class="gv-pop-x" popovertarget="' + dayId(d) + '" popovertargetaction="hide" aria-label="Close">×</button></header>' +
        (off ? '<p class="gv-pop-tags"><span class="gv-pop-tag k-holiday">No school</span></p>' : "") +
        (list.length ? '<ul class="gv-pop-list">' + list.map(function (r) {
          return '<li class="k-' + r.category + '"><span class="gv-dot" aria-hidden="true"></span><span><b>' + esc(eventName(r)) + "</b><small>" +
            (r.start === r.end ? "All day" : esc(shortRange(r.start, r.end))) + " · " + LABEL[r.category] + "</small></span></li>";
        }).join("") + "</ul>" : '<p class="gv-pop-none">' + (off ? "No school" : "Regular school day") + "</p>") + "</div>");
    });
    // Event cards
    view.rows.forEach(function (r) {
      if (!evIds.has(r.key)) return;
      var n = daysBetween(r.start, r.end) + 1, note = noteOf(r);
      h.push('<div popover role="dialog" id="' + evIds.get(r.key) + '" class="gv-pop gv-pop-ev k-' + r.category + '" aria-label="' + esc(eventName(r)) + '">' +
        '<header class="gv-pop-head"><span class="gv-pop-sw" aria-hidden="true"></span><h4>' + esc(eventName(r)) + "</h4>" +
        '<button type="button" class="gv-pop-x" popovertarget="' + evIds.get(r.key) + '" popovertargetaction="hide" aria-label="Close">×</button></header>' +
        '<dl class="gv-pop-dl"><dt>When</dt><dd>' + esc(r.start === r.end ? longDay(r.start) : longDay(r.start) + " to " + longDay(r.end)) + "</dd>" +
        "<dt>How long</dt><dd>" + (n === 1 ? "One day" : n + " days") + "</dd>" +
        "<dt>Type</dt><dd>" + LABEL[r.category] + (isOff(r.category) ? " · No school" : "") + "</dd>" +
        (note ? "<dt>Note</dt><dd>" + esc(note.replace(/[()]/g, "")) + "</dd>" : "") + "</dl></div>");
    });
    h.push("</div></div>");
    root.innerHTML = h.join("");

    var t = root.querySelector("[data-sc-today]");
    if (t) t.addEventListener("click", function () {
      var row = root.querySelector("[data-sc-todayrow]") || root.querySelector(".gv-ag-day");
      var head = root.querySelector(".fh");
      if (!row) return;
      var nav = document.querySelector(".nav");
      var off = (nav ? nav.getBoundingClientRect().height : 0) + (head ? head.getBoundingClientRect().height : 0) + 24;
      window.scrollTo({ top: row.getBoundingClientRect().top + window.scrollY - off, behavior: "smooth" });
    });
  }

  // For checks against fwgs.in (tools/check-student-calendar.mjs).
  window.FWGSStudentCalendar = { build: build, agendaFor: agendaFor, eventName: eventName, shortRange: shortRange };

  function start() {
    var roots = document.querySelectorAll("[data-student-calendar]");
    if (!roots.length) return;
    var snap = (window.FWGS_CAL_SNAPSHOT || []);
    for (var i = 0; i < roots.length; i++) render(roots[i], snap);
    if (!ENDPOINT) return;
    fetch(ENDPOINT).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var ev = d && d.ok !== false && d.events;
      if (!ev || !ev.length) return;
      for (var j = 0; j < roots.length; j++) render(roots[j], ev);
    }).catch(function () { /* keep the snapshot */ });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
