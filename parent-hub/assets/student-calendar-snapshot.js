/* FWGS Student Calendar 2026-27, as fwgs.in/school-calendar showed it on 14-Dec-2026
 * (from that day to the end of the year). Used by ./student-calendar.js only when the
 * live Apps Script feed is not set up or cannot be reached; the live calendar always wins.
 * Each event keeps the category fwgs.in gave it. School days are listed as runs; each
 * day in a run becomes a school day (its D number is not needed by the Schedule view).
 * Refresh: re-read fwgs.in/school-calendar/embed, or better, deploy the Apps Script feed.
 */
(function () {
  "use strict";
  var RUNS = [
    ["2026-12-14", "2026-12-19"], ["2026-12-21", "2026-12-24"], ["2027-01-04", "2027-01-08"], ["2027-01-11", "2027-01-14"],
    ["2027-01-18", "2027-01-22"], ["2027-01-25", "2027-01-30"], ["2027-02-01", "2027-02-06"], ["2027-02-08", "2027-02-13"],
    ["2027-02-15", "2027-02-18"], ["2027-02-22", "2027-02-27"], ["2027-03-01", "2027-03-05"], ["2027-03-08", "2027-03-09"],
    ["2027-03-11", "2027-03-13"], ["2027-03-15", "2027-03-19"], ["2027-03-23", "2027-03-25"], ["2027-03-29", "2027-04-02"],
    ["2027-04-05", "2027-04-06"], ["2027-04-08", "2027-04-09"], ["2027-04-12", "2027-04-13"]
  ];
  // [category, start, end, title]
  var EVENTS = [
    ["working", "2026-12-19", "2026-12-19", "Student Working"],
    ["holiday", "2026-12-25", "2026-12-25", "Christmas"],
    ["vacation", "2026-12-25", "2027-01-03", "Winter Break"],
    ["milestone", "2027-01-04", "2027-01-04", "School re-opens for Early Years - Grade 12"],
    ["campus", "2027-01-14", "2027-01-14", "Kite Fest"],
    ["holiday", "2027-01-15", "2027-01-15", "Makarsankranti"],
    ["holiday", "2027-01-15", "2027-01-17", "Long weekend for students"],
    ["exam", "2027-01-18", "2027-01-29", "Mock -1 DP 2"],
    ["campus", "2027-01-22", "2027-01-22", "Sports Day"],
    ["campus", "2027-01-26", "2027-01-26", "Republic Day Celebration"],
    ["working", "2027-01-30", "2027-01-30", "Student Working"],
    ["ib", "2027-02-06", "2027-02-06", "EY and PYP - SLC"],
    ["ib", "2027-02-13", "2027-02-13", "Annual day- Grade 6-12 [ TOK exhibition, PP exhibition, IDU culmination]"],
    ["holiday", "2027-02-19", "2027-02-19", "Shivaji Jayanti"],
    ["holiday", "2027-02-19", "2027-02-21", "Long weekend for students"],
    ["working", "2027-02-27", "2027-02-27", "Student Working"],
    ["ib", "2027-03-01", "2027-03-01", "Annual day (Nursery-Grade 4) and Grade 5-PYP Exhibition"],
    ["ib", "2027-03-01", "2027-03-01", "Study leave starts for DP 2"],
    ["holiday", "2027-03-06", "2027-03-06", "Mahashivratri"],
    ["holiday", "2027-03-10", "2027-03-10", "Ramadan Eid"],
    ["working", "2027-03-13", "2027-03-13", "Student Working"],
    ["exam", "2027-03-15", "2027-03-30", "Mock-2 DP -2"],
    ["holiday", "2027-03-20", "2027-03-22", "Long weekend for students"],
    ["holiday", "2027-03-22", "2027-03-22", "Dhuleti"],
    ["holiday", "2027-03-26", "2027-03-26", "Good Friday"],
    ["exam", "2027-03-31", "2027-04-13", "Term 2 Exams for Grade 6 - 9 and 11"],
    ["milestone", "2027-04-03", "2027-04-03", "Graduation Day"],
    ["campus", "2027-04-04", "2027-04-04", "Prom Night"],
    ["holiday", "2027-04-07", "2027-04-07", "Gudi Padwa"],
    ["milestone", "2027-04-13", "2027-04-13", "Last working day for students"],
    ["holiday", "2027-04-14", "2027-04-14", "Ambedkar Jayanti"],
    ["holiday", "2027-04-15", "2027-04-15", "Ramnavmi"],
    ["milestone", "2027-04-24", "2027-04-24", "Result Day"],
    ["exam", "2027-05-14", "2027-05-14", "MYP Exams end"],
    ["exam", "2027-05-19", "2027-05-19", "DP Exams end"],
    ["holiday", "2027-05-20", "2027-05-20", "Buddh Purnima"]
  ];
  function addDay(s) { return new Date(Date.parse(s + "T00:00:00Z") + 86400000).toISOString().slice(0, 10); }
  var out = [];
  RUNS.forEach(function (r) { for (var d = r[0]; d <= r[1]; d = addDay(d)) out.push({ title: "D1", start: d, end: d }); });
  EVENTS.forEach(function (e) { out.push({ category: e[0], start: e[1], end: e[2], title: e[3] }); });
  window.FWGS_CAL_SNAPSHOT = out;
})();
