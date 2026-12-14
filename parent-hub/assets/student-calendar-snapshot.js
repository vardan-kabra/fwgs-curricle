/* FWGS Student Calendar 2026-27, the whole academic year (1 Jun 2026 to 31 May 2027),
 * as fwgs.in/school-calendar showed it on 14-Dec-2026 (read from its Year view's day cards).
 * Used by ./student-calendar.js only when the live feed (/api/student-calendar) cannot be
 * reached; the live calendar always wins. Same shape as the feed: each event keeps the
 * category fwgs.in gave it; cycles are "Cycle N" spans; school days carry their D number.
 */
(function () {
  "use strict";
  // [cycle number, first day, last day]
  var CYCLES = [["8","2026-08-08","2026-08-17"],["9","2026-08-18","2026-08-31"],["10","2026-09-01","2026-09-10"],["11","2026-09-11","2026-09-24"],["12","2026-09-28","2026-10-08"],["13","2026-10-09","2026-10-17"],["14","2026-10-19","2026-10-29"],["15","2026-11-16","2026-11-23"],["16","2026-11-25","2026-12-02"],["17","2026-12-03","2026-12-09"],["18","2026-12-10","2026-12-17"],["19","2026-12-18","2026-12-24"],["20","2027-01-04","2027-01-11"],["21","2027-01-12","2027-01-20"],["22","2027-01-21","2027-01-28"],["23","2027-01-29","2027-02-04"],["24","2027-02-05","2027-02-11"],["25","2027-02-12","2027-02-18"],["26","2027-02-22","2027-02-27"],["27","2027-03-01","2027-03-08"],["28","2027-03-09","2027-03-16"],["29","2027-03-17","2027-03-25"],["30","2027-03-29","2027-04-05"],["31","2027-04-06","2027-04-13"]];
  // School days: YYMMDD + D number
  var DAYS = "2606161,2606172,2606183,2606194,2606225,2606236,2606291,2606302,2607013,2607024,2607035,2607066,2607091,2607102,2607113,2607134,2607145,2607156,2607181,2607202,2607213,2607224,2607235,2607246,2607291,2607302,2607313,2608034,2608045,2608056,2608081,2608102,2608113,2608124,2608135,2608146,2608181,2608192,2608203,2608214,2608225,2608246,2609011,2609022,2609033,2609044,2609075,2609086,2609111,2609122,2609153,2609164,2609215,2609226,2609281,2609292,2609303,2610014,2610055,2610066,2610091,2610102,2610123,2610134,2610145,2610156,2610191,2610212,2610223,2610234,2610265,2610276,2611161,2611172,2611183,2611194,2611205,2611236,2611251,2611262,2611273,2611304,2612015,2612026,2612031,2612042,2612053,2612074,2612085,2612096,2612101,2612112,2612143,2612154,2612165,2612176,2612181,2612192,2612213,2612224,2612235,2612246,2701041,2701052,2701063,2701074,2701085,2701116,2701121,2701132,2701143,2701184,2701195,2701206,2701211,2701222,2701253,2701264,2701275,2701286,2701291,2701302,2702013,2702024,2702035,2702046,2702051,2702062,2702083,2702094,2702105,2702116,2702121,2702132,2702153,2702164,2702175,2702186,2702221,2702232,2702243,2702254,2702265,2702276,2703011,2703022,2703033,2703044,2703055,2703086,2703091,2703112,2703123,2703134,2703155,2703166,2703171,2703182,2703193,2703234,2703245,2703256,2703291,2703302,2703313,2704014,2704025,2704056,2704061,2704082,2704093,2704124,2704135";
  // Events: category|start YYMMDD|end YYMMDD (empty = one day)|title. Categories:
  // M milestone, I ib, X exam, H holiday, V vacation, C campus, W working (Student Working).
  var EVENTS = [
    "M|260616||School re-opens for Early Years - Grade 12", "C|260616|260619|Synergy Camp", "C|260616|260625|Cycle - 3",
    "M|260620||Parents Orientation", "C|260624||D7", "C|260625||D8", "H|260626||Moharram", "H|260626|260628|Long weekend for students",
    "C|260629|260708|Cycle - 4", "C|260707||D7", "C|260708||D8", "C|260709|260717|Cycle - 5", "W|260711||", "C|260716||D7", "C|260717||D8",
    "C|260718||DP Goal Setting", "I|260718||EYP, PYP and MYP - SLC and Goal Setting", "C|260718|260728|Cycle - 6", "C|260727||D7", "C|260728||D8",
    "C|260729|260807|Cycle - 7", "C|260806||D7", "C|260807||D8", "W|260808||", "C|260815||D7", "C|260815||Independence Day Celebration",
    "C|260817||D8", "C|260822||DP - PTM", "C|260822||EY, PYP and MYP - Culmination", "C|260825||D7", "H|260826||Eid-E-Milad",
    "H|260826|260829|Long weekend for students", "H|260827||Student Holiday", "H|260828||Rakshabandhan", "C|260831||D8", "H|260905||Janmashtami",
    "C|260909||D7", "C|260910||D8", "I|260912||DP-2 TOK titles Unpacking", "X|260912||Grade 6-10 MYP Assessment Orientation for Parents- Batch wise",
    "H|260914||Ganesh Chaturthi", "H|260917||Marathwada Mukti Sangram Diwas", "H|260917|260920|Long weekend for students", "H|260918||Gauri Pooja",
    "C|260923||D7", "C|260924||D8", "H|260925||Ganesh Visarjan", "H|261002||Gandhi Jayanti", "C|261007||D7", "C|261008||D8",
    "C|261010||EY and PYP - PTM for Goal Review", "C|261016||D7", "C|261017||D8", "X|261019|261030|Summative Assessments for Grade 6 - 8",
    "X|261019|261030|Term 1 Exams for Grade 9 - 12", "H|261020||Dusshera", "C|261028||D7", "C|261029||D8", "C|261030||D0",
    "C|261031||PYP and EY Report Sharing on Mail", "C|261031||Student Led Event- ATARA’s Spooktacular Halloween Carnival",
    "V|261101|261115|Diwali vacations for students", "C|261108||Diwali - FYI", "M|261116||School re-opens for Early Years - Grade 12",
    "H|261124||Gurunanak Jayanti", "C|261128||EY and PYP PTM (Report Discussion and Goal Review)", "C|261128||MYP and DP Report Card",
    "W|261205||", "W|261219||", "H|261225||Christmas", "V|261225|270103|Winter Break", "M|270104||School re-opens for Early Years - Grade 12",
    "C|270114||Kite Fest", "H|270115||Makarsankranti", "H|270115|270117|Long weekend for students", "X|270118|270129|Mock -1 DP 2",
    "C|270122||Sports Day", "C|270126||Republic Day Celebration", "W|270130||", "I|270206||EY and PYP - SLC",
    "I|270213||Annual day- Grade 6-12 [ TOK exhibition, PP exhibition, IDU culmination]", "H|270219||Shivaji Jayanti",
    "H|270219|270221|Long weekend for students", "W|270227||", "I|270301||Annual day (Nursery-Grade 4) and Grade 5-PYP Exhibition",
    "I|270301||Study leave starts for DP 2", "H|270306||Mahashivratri", "H|270310||Ramadan Eid", "W|270313||", "X|270315|270330|Mock-2 DP -2",
    "H|270320|270322|Long weekend for students", "H|270322||Dhuleti", "H|270326||Good Friday", "X|270331|270413|Term 2 Exams for Grade 6 - 9 and 11",
    "M|270403||Graduation Day", "C|270404||Prom Night", "H|270407||Gudi Padwa", "M|270413||Last working day for students",
    "H|270414||Ambedkar Jayanti", "H|270415||Ramnavmi", "M|270424||Result Day", "X|270514||MYP Exams end", "X|270519||DP Exams end",
    "H|270520||Buddh Purnima"
  ];
  var CAT = { M: "milestone", I: "ib", X: "exam", H: "holiday", V: "vacation", C: "campus", W: "working" };
  function day(s) { return "20" + s.slice(0, 2) + "-" + s.slice(2, 4) + "-" + s.slice(4, 6); }
  var out = [];
  CYCLES.forEach(function (c) { out.push({ title: "Cycle " + c[0], start: c[1], end: c[2] }); });
  DAYS.split(",").forEach(function (x) { out.push({ title: "D" + x.slice(6), start: day(x), end: day(x) }); });
  EVENTS.forEach(function (line) {
    var p = line.split("|"), cat = CAT[p[0]];
    out.push({ category: cat, start: day(p[1]), end: p[2] ? day(p[2]) : day(p[1]), title: cat === "working" ? "Student Working" : p.slice(3).join("|") });
  });
  window.FWGS_CAL_SNAPSHOT = out;
})();
