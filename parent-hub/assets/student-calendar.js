/* FWGS Student Calendar — drawn natively in the Parent Hub (no iframe).
 *
 * The same calendar, in the same format, as fwgs.in/school-calendar: the title block
 * with Today / ‹ › (or, in Month, a list of the year's months) and the Day / Week /
 * Month / Year / Important Days menu (keys D W M Y I), the colour key, the calendar
 * drawn as Google Calendar draws the chosen view, and a card for every date and event.
 * Opens on Important Days. Ported from protego-nucleus/fountainhead-websites (PR #132):
 * sites/group/src/lib/{live-calendar,calendar-formats}.ts and
 * components/calendar-formats/{FormatHead,ViewBar,ViewMenu,GcalView}.astro, calendar-swap.ts.
 * Keep it in step with those files if the website changes them.
 *
 * Data, in order:
 *   1. live: /api/student-calendar, a Cloudflare Pages Function in this repo
 *      (functions/api/student-calendar.js) that reads the whole year from fwgs.in's
 *      Year view (fwgs.in reads the school's Google Calendar). A change in Google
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
  function dayLabel(s) { return weekday(s) + " " + dayNum(s) + " " + monShort(s); }
  function longDay(s) { var d = D(s); return DOW_LONG[d.getUTCDay()] + ", " + d.getUTCDate() + " " + MONTH_LONG[d.getUTCMonth()] + " " + d.getUTCFullYear(); }
  function longMonth(s) { var d = D(s); return MONTH_LONG[d.getUTCMonth()] + " " + d.getUTCFullYear(); }
  function shortRange(a, b) {
    if (a === b) return dayNum(a) + " " + monShort(a);
    if (a.slice(0, 7) === b.slice(0, 7)) return dayNum(a) + " to " + dayNum(b) + " " + monShort(b);
    return dayNum(a) + " " + monShort(a) + " to " + dayNum(b) + " " + monShort(b);
  }
  function spanLabel(a, b) {
    return a.slice(0, 4) === b.slice(0, 4) ? shortRange(a, b) + " " + b.slice(0, 4)
      : shortRange(a, a) + " " + a.slice(0, 4) + " to " + shortRange(b, b) + " " + b.slice(0, 4);
  }
  function weekStart(s) { return addDays(s, -((D(s).getUTCDay() + 6) % 7)); }
  function lastOfMonth(ym) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5), 0)).toISOString().slice(0, 10); }
  function daysIn(a, b) { var out = []; for (var x = a; x <= b; x = addDays(x, 1)) out.push(x); return out; }
  function nextYm(m) { return m.slice(5) === "12" ? (+m.slice(0, 4) + 1) + "-01" : m.slice(0, 5) + pad(+m.slice(5) + 1); }
  function istToday() { return ymd(new Date(Date.now() + 330 * 60000)); }
  function ayOf(s) { return +s.slice(5, 7) >= 6 ? +s.slice(0, 4) : +s.slice(0, 4) - 1; }

  // ------------------------------------------------------------ categories (live-calendar.ts)
  var LABEL = {
    cycle: "Academic Cycle", ib: "IB Milestone", milestone: "School Milestone", exam: "Examinations",
    holiday: "Holiday", vacation: "Vacation", campus: "Campus Life", working: "Working Day"
  };
  var RANK = ["holiday", "vacation", "exam", "ib", "milestone", "campus", "working"];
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

  // ------------------------------------------------------------ the year (live-calendar.ts buildView)
  function build(raw, today) {
    var days = {}, cycles = [], items = [];
    raw.forEach(function (ev) {
      // The snapshot and the fwgs.in feed carry each event's category; raw Google
      // Calendar titles (the Apps Script feed) are classified here.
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
    var absorbed = [];
    inYear.filter(function (i) { return i.cat === "working"; }).forEach(function (w) {
      if (hosts.some(function (h) { return h.ev.start === w.ev.start; })) absorbed.push(w.ev);
    });
    var seen = {}, rows = [];
    inYear.forEach(function (it) {
      if (absorbed.indexOf(it.ev) >= 0) return;
      var key = it.ev.start + "|" + it.ev.end + "|" + it.ev.title;
      if (seen[key]) return;
      seen[key] = 1;
      var title = it.ev.title.replace(/\s*\(continued\)\s*$/i, ""), note = null;
      if (it.cat === "working") { title = "Student Working"; var w = workingNote(it.ev.start); note = w ? "(" + w + ")" : null; }
      rows.push({ key: key, start: it.ev.start, end: it.ev.end, title: title, note: note, category: it.cat });
    });
    rows.sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : a.end < b.end ? -1 : a.end > b.end ? 1 : a.title < b.title ? -1 : 1; });
    var dayLabels = {};
    Object.keys(days).forEach(function (k) { dayLabels[k] = "D" + days[k]; });
    return { academicYear: ay + "-" + String(ay + 1).slice(2), rows: rows, dayLabels: dayLabels };
  }

  // ------------------------------------------------------------ views (calendar-formats.ts)
  var MODES = [
    { id: "day", label: "Day", key: "D" }, { id: "week", label: "Week", key: "W" },
    { id: "month", label: "Month", key: "M" }, { id: "year", label: "Year", key: "Y" },
    { id: "schedule", label: "Important Days", key: "I" }
  ];
  function bounds(view) {
    if (!view.rows.length) return null;
    var end = view.rows.reduce(function (m, r) { return r.end > m ? r.end : m; }, "");
    return { start: view.rows[0].start, end: end };
  }
  function rangeFor(mode, anchor, b, academicYear) {
    var from = anchor, to = anchor, label = longDay(anchor), prev = null, next = null;
    if (mode === "day") { prev = addDays(anchor, -1); next = addDays(anchor, 1); }
    else if (mode === "week") { from = weekStart(anchor); to = addDays(from, 6); label = spanLabel(from, to); prev = addDays(from, -7); next = addDays(from, 7); }
    else if (mode === "month") { from = anchor.slice(0, 7) + "-01"; to = lastOfMonth(anchor.slice(0, 7)); label = longMonth(from); prev = addDays(from, -1).slice(0, 7) + "-01"; next = addDays(to, 1); }
    else if (mode === "year") { from = b.start; to = b.end; label = "Academic year " + academicYear; }
    else { from = anchor < b.start ? b.start : anchor; to = b.end; label = "From " + longDay(from); }
    if (prev && from <= b.start) prev = null;
    if (next && next > b.end) next = null;
    return { mode: mode, anchor: anchor, from: from, to: to, label: label, prev: prev, next: next };
  }
  function emptyText(mode) {
    return "Nothing on the calendar " + { day: "this day", week: "this week", month: "this month", year: "this year", schedule: "from this day on" }[mode] + ": regular school days.";
  }
  function monthGrid(ym) {
    var first = ym + "-01", last = lastOfMonth(ym), weeks = [];
    for (var w = weekStart(first); w <= last; w = addDays(w, 7)) {
      var week = [];
      for (var i = 0; i < 7; i++) {
        var date = addDays(w, i);
        week.push({ date: date, inMonth: date >= first && date <= last });
      }
      weeks.push(week);
    }
    return weeks;
  }
  // Events as bars over consecutive days, as Google Calendar draws all-day events.
  function lay(rows, dates) {
    var a = dates[0], b = dates[dates.length - 1];
    var segs = rows.filter(function (r) { return r.start <= b && r.end >= a; }).map(function (r) {
      return { row: r, s: Math.max(0, daysBetween(a, r.start)), e: Math.min(dates.length - 1, daysBetween(a, r.end)), l: r.start < a, r: r.end > b };
    }).sort(function (x, y) { return x.s - y.s || (y.e - y.s) - (x.e - x.s) || x.row.title.localeCompare(y.row.title); });
    var ends = [];
    var bars = segs.map(function (sg) {
      var lane = ends.findIndex(function (e) { return e < sg.s; });
      if (lane < 0) { lane = ends.length; ends.push(sg.e); } else ends[lane] = sg.e;
      sg.lane = lane;
      return sg;
    });
    return { bars: bars, lanes: ends.length };
  }

  // ------------------------------------------------------------ render (FormatHead + GcalView)
  var KEYS = [
    ["cycle", "Academic Cycles (D1 to D6)"], ["ib", "IB Milestones & SLCs"], ["exam", "Examinations & Mocks"],
    ["holiday", "Holidays & Breaks"], ["campus", "Campus Life & Events"], ["working", "Student Working Days"]
  ];
  var HOURS = ["8 AM", "9 AM", "10 AM", "11 AM", "12 PM", "1 PM", "2 PM", "3 PM"];
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function cls() { return Array.prototype.filter.call(arguments, Boolean).join(" "); }

  function draw(st) {
    var today = st.today, view = st.view, mode = st.mode;
    var b = bounds(view) || { start: today, end: today };
    var range = rangeFor(mode, st.anchor, b, view.academicYear);
    var events = view.rows;
    var list = mode === "schedule";
    var onDay = function (d) { return events.filter(function (r) { return r.start <= d && r.end >= d; }); };
    var kind = function (d) { var on = onDay(d); return RANK.filter(function (c) { return on.some(function (r) { return r.category === c; }); })[0]; };
    var off = function (d) { return onDay(d).some(function (r) { return isOff(r.category); }); };
    var rel = function (d) { return d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow" : d === addDays(today, -1) ? "Yesterday" : null; };
    var tip = function (r) { return eventName(r) + ", " + shortRange(r.start, r.end); };
    var cd = function (d) { return list ? undefined : view.dayLabels[d]; };
    var dayWord = function (l) { return l.replace(/^D/, "Day "); };
    var noteOf = function (r) { return list && r.category === "working" ? null : r.note; };
    var withDays = function (l, dates) {
      if (!dates.some(cd)) { l.dl = -1; l.at = function (x) { return x; }; return l; }
      var dl = Math.max.apply(null, [-1].concat(l.bars.filter(function (x) { return x.row.category === "cycle"; }).map(function (x) { return x.lane; }))) + 1;
      l.lanes += 1; l.dl = dl; l.at = function (x) { return x >= dl ? x + 1 : x; };
      return l;
    };
    var uid = st.uid, evIds = new Map(), dates = [];
    var evId = function (r) { if (!evIds.has(r.key)) evIds.set(r.key, uid + "-e" + evIds.size); return evIds.get(r.key); };
    var pick = function (d) { if (dates.indexOf(d) < 0) dates.push(d); return uid + "-d" + d; };
    var bar = function (bx, col, row) {
      return '<button type="button" class="' + cls("gv-bar", "gv-btn", "k-" + bx.row.category, bx.l && "cl", bx.r && "cr") + '" style="grid-column:' + col + ";grid-row:" + row + '" title="' + esc(tip(bx.row)) + '" popovertarget="' + evId(bx.row) + '"><span class="gv-t">' + esc(eventName(bx.row)) + "</span></button>";
    };
    var h = [];

    // Title block: Today ‹ › (or the month list), the view menu, the key.
    var f = range.from, steps = mode === "day" || mode === "week";
    var away = mode === "day" ? daysBetween(today, f) : mode === "week" ? daysBetween(weekStart(today), f) / 7 : 0;
    var near = { day: ["Tomorrow", "Yesterday"], week: ["Next week", "Last week"] };
    var far = { day: dayLabel(f), week: "Week of " + dayNum(f) + " " + monShort(f) };
    var label = away === 0 ? "Today" : away === 1 ? near[mode][0] : away === -1 ? near[mode][1] : far[mode];
    var months = [];
    for (var m = b.start.slice(0, 7); m <= b.end.slice(0, 7); m = nextYm(m)) months.push(m);
    h.push('<div class="fsc"><div class="fh sk-sheet"><header class="fh-sheet cf-bar"><h3>Student Calendar <span class="cf-yr">' + esc(view.academicYear) + '</span></h3><div class="cf-tools"><div class="cf-views">');
    if (mode === "month") {
      h.push('<details class="cf-menu cf-pick"><summary aria-label="' + esc(longMonth(f)) + ', choose a month">' + esc(longMonth(f)) + '<span aria-hidden="true"></span></summary><ul>' +
        months.map(function (ym) {
          return '<li><a href="#calendars" data-sc-go="month" data-sc-date="' + (ym === today.slice(0, 7) ? today : ym + "-01") + '"' + (ym === f.slice(0, 7) ? ' aria-current="true"' : "") + ">" + esc(longMonth(ym + "-01")) + "</a></li>";
        }).join("") + "</ul></details>");
    } else {
      h.push('<a class="cf-today" href="#calendars" data-sc-go="' + mode + '" data-sc-date="' + today + '"' + (away ? ' aria-label="' + esc(label) + ', go back to today"' : "") + ">" + esc(label) + "</a>");
    }
    if (steps) {
      h.push(range.prev ? '<a class="cf-step" href="#calendars" data-sc-go="' + mode + '" data-sc-date="' + range.prev + '" aria-label="Previous ' + mode + '">‹</a>' : '<span class="cf-step" aria-hidden="true">‹</span>');
      h.push(range.next ? '<a class="cf-step" href="#calendars" data-sc-go="' + mode + '" data-sc-date="' + range.next + '" aria-label="Next ' + mode + '">›</a>' : '<span class="cf-step" aria-hidden="true">›</span>');
    }
    h.push('</div><details class="cf-menu cf-view"><summary>' + esc(MODES.filter(function (x) { return x.id === mode; })[0].label) + '<span aria-hidden="true"></span></summary><ul>' +
      MODES.map(function (x) {
        return '<li><a href="#calendars" data-sc-go="' + x.id + '" data-sc-date="' + range.anchor + '" data-sc-key="' + x.key.toLowerCase() + '"' + (x.id === mode ? ' aria-current="true"' : "") + ">" + esc(x.label) + "<kbd>" + x.key + "</kbd></a></li>";
      }).join("") + "</ul></details></div></header>" +
      '<ul class="fh-keys" aria-label="Key">' + KEYS.map(function (k) { return '<li class="k-' + k[0] + '"><span class="fh-sw" aria-hidden="true"></span>' + esc(k[1]) + "</li>"; }).join("") + "</ul></div>");

    h.push('<div class="gv sk-sheet gm-' + mode + '">');

    // Day and Week: Google's time grid, the all-day band on top.
    if (steps) {
      var cols = daysIn(range.from, range.to);
      var band = withDays(lay(events, cols), cols);
      h.push('<div class="gv-tg" style="--n:' + cols.length + '" role="table" aria-label="' + esc(range.label) + ' calendar"><div class="gv-row gv-dh-row" role="row"><span class="gv-gut" aria-hidden="true"></span>');
      cols.forEach(function (d) {
        h.push('<span role="columnheader" class="' + cls("gv-dh", d === today && "today", d < today && "past", off(d) && "off") + '"><span class="gv-dow">' + weekday(d).toUpperCase() + "</span>" +
          (mode === "day" ? '<span class="gv-num">' + dayNum(d) + "</span>" : '<button type="button" class="gv-num gv-btn" popovertarget="' + pick(d) + '" aria-label="' + esc(longDay(d)) + '">' + dayNum(d) + "</button>") + "</span>");
      });
      h.push('</div><div class="gv-row gv-allday" role="row" style="--lanes:' + Math.max(band.lanes, 1) + '"><span class="gv-gut">All day</span><div class="gv-band">');
      cols.forEach(function (d, i) { var k = kind(d); h.push('<span class="' + cls("gv-bg", off(d) && "off", d === today && "today", d < today && "past", k && "k-" + k) + '" style="grid-column:' + (i + 1) + ';grid-row:1 / -1" aria-hidden="true"></span>'); });
      band.bars.forEach(function (bx) { h.push(bar(bx, (bx.s + 1) + " / " + (bx.e + 2), band.at(bx.lane) + 1)); });
      cols.forEach(function (d, i) { if (cd(d)) h.push('<span class="gv-cd" style="grid-column:' + (i + 1) + ";grid-row:" + (band.dl + 1) + '">' + dayWord(cd(d)) + "</span>"); });
      h.push('</div></div><div class="gv-hours" aria-hidden="true">');
      HOURS.forEach(function (hr) {
        h.push('<div class="gv-row gv-hr"><span class="gv-gut">' + hr + "</span>" + cols.map(function (d) { return '<span class="' + cls("gv-slot", off(d) && "off", d === today && "today") + '"></span>'; }).join("") + "</div>");
      });
      h.push("</div></div>");
      if (band.bars.length === 0 && band.dl < 0) h.push('<p class="cf-empty">' + emptyText(mode) + "</p>");
    }

    // Month: Google's month grid.
    if (mode === "month") {
      h.push('<h4 class="gv-mtitle">' + esc(longMonth(range.from)) + '</h4><div class="gv-month" role="table" aria-label="' + esc(range.label) + ' calendar"><div class="gv-mh" role="row">' +
        ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map(function (w) { return '<span role="columnheader">' + w + "</span>"; }).join("") + "</div>");
      monthGrid(range.from.slice(0, 7)).forEach(function (wk) {
        var ds = wk.map(function (x) { return x.date; });
        var w = withDays(lay(events, ds), wk.filter(function (x) { return x.inMonth; }).map(function (x) { return x.date; }));
        h.push('<div class="gv-wk" role="row" style="--lanes:' + w.lanes + '">');
        wk.forEach(function (x, i) { var k = kind(x.date); h.push('<span class="' + cls("gv-cell", !x.inMonth && "out", off(x.date) && "off", x.date === today && "today", x.date < today && "past", k && "k-" + k) + '" style="grid-column:' + (i + 1) + '" aria-hidden="true"></span>'); });
        wk.forEach(function (x, i) {
          h.push('<span role="cell" class="' + cls("gv-dn", !x.inMonth && "out", x.date === today && "today") + '" style="grid-column:' + (i + 1) + '"><button type="button" class="gv-btn" popovertarget="' + pick(x.date) + '" aria-label="' + esc(longDay(x.date)) + '">' + (dayNum(x.date) === 1 ? dayNum(x.date) + " " + monShort(x.date) : dayNum(x.date)) + "</button></span>");
        });
        w.bars.forEach(function (bx) { h.push(bar(bx, (bx.s + 1) + " / " + (bx.e + 2), w.at(bx.lane) + 2)); });
        wk.forEach(function (x, i) { if (x.inMonth && cd(x.date)) h.push('<span class="gv-cd" style="grid-column:' + (i + 1) + ";grid-row:" + (w.dl + 2) + '">' + dayWord(cd(x.date)) + "</span>"); });
        h.push("</div>");
      });
      h.push("</div>");
    }

    // Year: twelve small months.
    if (mode === "year") {
      var yms = [];
      for (var ym = range.from.slice(0, 7); ym <= range.to.slice(0, 7) && yms.length < 12; ym = addDays(ym + "-28", 7).slice(0, 7)) yms.push(ym);
      h.push('<div class="gv-year">');
      yms.forEach(function (ym2) {
        h.push('<section class="gv-mini" aria-label="' + esc(longMonth(ym2 + "-01")) + '"><h4>' + MONTH_LONG[+ym2.slice(5) - 1] + '</h4><div class="gv-mini-grid">' +
          ["M", "T", "W", "T", "F", "S", "S"].map(function (x) { return '<span class="gv-mini-h" aria-hidden="true">' + x + "</span>"; }).join(""));
        monthGrid(ym2).forEach(function (wk) {
          wk.forEach(function (x) {
            if (!x.inMonth) { h.push('<span class="gv-md out" aria-hidden="true"></span>'); return; }
            var k = kind(x.date);
            h.push('<button type="button" class="' + cls("gv-md", "gv-btn", x.date === today && "today", x.date < today && "past", k && "has", k && "k-" + k) + '" popovertarget="' + pick(x.date) + '" aria-label="' + esc(longDay(x.date)) + '">' + dayNum(x.date) + (cd(x.date) ? '<small class="gv-cd">' + cd(x.date) + "</small>" : "") + "</button>");
          });
        });
        h.push("</div></section>");
      });
      h.push("</div>");
    }

    // Important Days: each event under the day it starts (or the first day shown).
    if (list) {
      var by = new Map();
      events.filter(function (r) { return r.start <= range.to && r.end >= range.from && r.category !== "cycle"; }).forEach(function (r) {
        var at = r.start < range.from ? range.from : r.start;
        if (!by.has(at)) by.set(at, []);
        by.get(at).push(r);
      });
      var lastYm = "", keys = Array.from(by.keys()).sort();
      if (!keys.length) h.push('<p class="cf-empty">' + emptyText(mode) + "</p>");
      else {
        h.push('<ol class="gv-agenda">');
        keys.forEach(function (date) {
          if (date.slice(0, 7) !== lastYm) h.push('<li class="gv-ag-month" aria-hidden="true">' + esc(longMonth(date)) + "</li>");
          lastYm = date.slice(0, 7);
          var r0 = rel(date);
          h.push('<li class="' + cls("gv-ag-day", date === today && "today", date < today && "past") + '"><span class="gv-ag-date"><button type="button" class="gv-num gv-btn" popovertarget="' + pick(date) + '" aria-label="' + esc(longDay(date)) + '">' + dayNum(date) + "</button>" +
            '<span class="gv-ag-md">' + (r0 ? '<b class="gv-ag-rel">' + r0.toUpperCase() + " </b>" : "") + monShort(date).toUpperCase() + ", " + weekday(date).toUpperCase() + "</span></span><ul>" +
            by.get(date).map(function (r) {
              return '<li><button type="button" class="gv-ag-ev gv-btn k-' + r.category + '" popovertarget="' + evId(r) + '"><span class="gv-dot" aria-hidden="true"></span><span class="gv-when">' + (r.start === r.end ? "All day" : esc(shortRange(r.start, r.end))) + '</span><span class="gv-t">' + esc(eventName(r)) + (r.category === "working" && noteOf(r) ? " " + esc(noteOf(r).replace("Saturday, ", "")) : "") + "</span></button></li>";
            }).join("") + "</ul></li>");
        });
        h.push("</ol>");
      }
    }

    // The cards: one for each date and event that can be opened.
    dates.slice().sort().forEach(function (d) {
      var on = onDay(d), offD = on.some(function (r) { return isOff(r.category); });
      var cycle = list ? null : on.filter(function (r) { return r.category === "cycle"; })[0];
      var dw = cd(d) && dayWord(cd(d));
      var rows = on.filter(function (r) { return r.category !== "cycle"; });
      h.push('<div popover role="dialog" id="' + uid + "-d" + d + '" class="' + cls("gv-pop", offD && "off") + '" aria-label="' + esc(longDay(d)) + '">' +
        '<header class="gv-pop-head"><span class="gv-pop-date"><span class="gv-dow">' + weekday(d).toUpperCase() + '</span><b class="' + cls("gv-pop-num", d === today && "today") + '">' + dayNum(d) + "</b><span>" + esc(longMonth(d)) + "</span></span>" +
        '<button type="button" class="gv-pop-x" popovertarget="' + uid + "-d" + d + '" popovertargetaction="hide" aria-label="Close">×</button></header>' +
        (offD || cycle || dw ? '<p class="gv-pop-tags">' + (offD ? '<span class="gv-pop-tag k-holiday">No school</span>' : "") + (cycle ? '<span class="gv-pop-tag k-cycle">' + esc(eventName(cycle)) + "</span>" : "") + (dw ? '<span class="gv-pop-tag k-cycle">' + dw + "</span>" : "") + "</p>" : "") +
        (rows.length ? '<ul class="gv-pop-list">' + rows.map(function (r) {
          return '<li class="k-' + r.category + '"><span class="gv-dot" aria-hidden="true"></span><span><b>' + esc(eventName(r)) + "</b><small>" +
            (r.start === r.end ? "All day" : esc(shortRange(r.start, r.end))) + " · " + LABEL[r.category] + (r.category === "working" && noteOf(r) ? " · " + esc(noteOf(r).replace(/[()]/g, "")) : "") + "</small></span></li>";
        }).join("") + "</ul>" : '<p class="gv-pop-none">' + (offD ? "No school" : "Regular school day") + "</p>") + "</div>");
    });
    events.forEach(function (r) {
      if (!evIds.has(r.key)) return;
      var n = daysBetween(r.start, r.end) + 1, note = noteOf(r), id = evIds.get(r.key);
      h.push('<div popover role="dialog" id="' + id + '" class="gv-pop gv-pop-ev k-' + r.category + '" aria-label="' + esc(eventName(r)) + '">' +
        '<header class="gv-pop-head"><span class="gv-pop-sw" aria-hidden="true"></span><h4>' + esc(eventName(r)) + "</h4>" +
        '<button type="button" class="gv-pop-x" popovertarget="' + id + '" popovertargetaction="hide" aria-label="Close">×</button></header>' +
        '<dl class="gv-pop-dl"><dt>When</dt><dd>' + esc(r.start === r.end ? longDay(r.start) : longDay(r.start) + " to " + longDay(r.end)) + "</dd>" +
        "<dt>How long</dt><dd>" + (n === 1 ? "One day" : n + " days") + "</dd>" +
        "<dt>Type</dt><dd>" + LABEL[r.category] + (isOff(r.category) ? " · No school" : "") + "</dd>" +
        (note ? "<dt>Note</dt><dd>" + esc(note.replace(/[()]/g, "")) + "</dd>" : "") + "</dl></div>");
    });
    h.push("</div></div>");
    st.root.innerHTML = h.join("");
  }

  // ------------------------------------------------------------ moving around (calendar-swap.ts)
  var states = [];
  function go(st, mode, date, focusLabel) {
    st.mode = mode;
    st.anchor = date || st.today;
    draw(st);
    // Bring the calendar's top into sight if the switch left it above the screen.
    var nav = document.querySelector(".nav");
    var top = (nav ? nav.getBoundingClientRect().bottom : 0) + 16;
    var r = st.root.getBoundingClientRect();
    if (r.top < top) window.scrollTo({ top: r.top + window.scrollY - top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (focusLabel) {
      var same = Array.prototype.filter.call(st.root.querySelectorAll("a"), function (a) { return a.getAttribute("aria-label") === focusLabel; })[0];
      if (same) same.focus({ preventScroll: true });
    }
  }
  function stateOf(el) { return states.filter(function (s) { return s.root.contains(el); })[0]; }
  function openMenus() { return document.querySelectorAll("[data-student-calendar] details.cf-menu[open]"); }

  document.addEventListener("click", function (e) {
    // An open menu closes on a click anywhere outside it; only one is open at a time.
    Array.prototype.forEach.call(openMenus(), function (m) { if (!m.contains(e.target)) m.open = false; });
    var a = e.target.closest && e.target.closest("[data-student-calendar] a[data-sc-go]");
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var st = stateOf(a);
    if (!st) return;
    e.preventDefault();
    var label = a.classList.contains("cf-step") ? a.getAttribute("aria-label") : null;
    go(st, a.getAttribute("data-sc-go"), a.getAttribute("data-sc-date"), label);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      Array.prototype.forEach.call(openMenus(), function (m) { m.open = false; var s = m.querySelector("summary"); if (s) s.focus(); });
      return;
    }
    // D W M Y I on their own open that view, as in Google Calendar; not while typing.
    if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
    var t = e.target;
    if (t instanceof HTMLElement && (t.isContentEditable || t.closest("input, textarea, select"))) return;
    if (document.querySelector("dialog[open]")) return;
    var st = states[0];
    if (!st) return;
    var a = st.root.querySelector('.cf-view a[data-sc-key="' + e.key.toLowerCase() + '"]');
    if (!a) return;
    e.preventDefault();
    Array.prototype.forEach.call(openMenus(), function (m) { m.open = false; });
    go(st, a.getAttribute("data-sc-go"), a.getAttribute("data-sc-date"));
  });

  // For checks against fwgs.in.
  window.FWGSStudentCalendar = { build: build, rangeFor: rangeFor, bounds: bounds, lay: lay, eventName: eventName, shortRange: shortRange,
    states: states, go: function (mode, date) { if (states[0]) go(states[0], mode, date); } };

  function start() {
    var roots = document.querySelectorAll("[data-student-calendar]");
    if (!roots.length) return;
    var today = istToday();
    var snap = window.FWGS_CAL_SNAPSHOT || [];
    Array.prototype.forEach.call(roots, function (root, i) {
      var st = { root: root, today: today, mode: "schedule", anchor: today, view: build(snap, today), uid: "sc" + i + Math.random().toString(36).slice(2, 6) };
      states.push(st);
      draw(st);
    });
    if (!ENDPOINT) return;
    fetch(ENDPOINT).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var ev = d && d.ok !== false && d.events;
      if (!ev || !ev.length) return;
      states.forEach(function (st) {
        st.view = build(ev, today);
        // Keep the view and date the reader is on; don't redraw under an open card or menu.
        if (!st.root.querySelector(".gv-pop:popover-open, details.cf-menu[open]")) draw(st);
      });
    }).catch(function () { /* keep the snapshot */ });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
