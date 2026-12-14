/**
 * FWGS Student Calendar feed for the Parent Hub (parent-hub/assets/student-calendar.js).
 *
 * Reads the school's Google Calendar as the deploying account and returns ONLY each
 * event's title and its days (IST, YYYY-MM-DD, end inclusive), for the academic year
 * around today. Descriptions, locations, guests and organisers are never read out.
 * The same calendar is already public on fwgs.in/school-calendar.
 *
 *   GET /exec            -> {"ok":true,"events":[{"title","start","end"}, ...]}
 *   GET /exec?fresh=1    -> same, skipping the cache
 *
 * Cached for 10 minutes (a change in Google Calendar shows within ~10 min).
 */
var CALENDAR_ID = 'c_820b78760e344b6102add1e9cd7651cd07acec2c8263f6bd077bfc97df450b91@group.calendar.google.com';
var CACHE_SECONDS = 600;
var TZ = 'Asia/Kolkata';

function doGet(e) {
  var fresh = e && e.parameter && e.parameter.fresh === '1';
  var cache = CacheService.getScriptCache();
  var key = 'fwgs-cal:v1';
  var body = fresh ? null : cache.get(key);
  if (!body) {
    try {
      body = JSON.stringify({ ok: true, events: readEvents_() });
      if (body.length < 95000) cache.put(key, body, CACHE_SECONDS);
    } catch (err) {
      body = JSON.stringify({ ok: false, error: String(err && err.message || err) });
    }
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

/** June to May of the academic year today is in (plus a little either side). */
function readEvents_() {
  var cal = CalendarApp.getCalendarById(CALENDAR_ID);
  if (!cal) throw new Error('Calendar not found, or not shared with the deploying account');
  var now = new Date();
  var y = Number(Utilities.formatDate(now, TZ, 'yyyy'));
  var m = Number(Utilities.formatDate(now, TZ, 'M'));
  var ay = m >= 6 ? y : y - 1;
  var from = new Date(ay, 4, 1);      // 1 May
  var to = new Date(ay + 1, 6, 1);    // 1 Jul next year
  return cal.getEvents(from, to).map(function (ev) {
    var start, end;
    if (ev.isAllDayEvent()) {
      start = day_(ev.getAllDayStartDate());
      end = day_(new Date(ev.getAllDayEndDate().getTime() - 86400000)); // end is exclusive
    } else {
      start = day_(ev.getStartTime());
      end = day_(ev.getEndTime());
    }
    if (end < start) end = start;
    return { title: String(ev.getTitle() || '').replace(/\s+/g, ' ').trim(), start: start, end: end };
  }).filter(function (x) { return x.title; });
}

function day_(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); }

/** Run once from the editor to grant the Calendar permission and see what it returns. */
function ping() {
  var ev = readEvents_();
  Logger.log(ev.length + ' events; first: ' + JSON.stringify(ev.slice(0, 3)));
}
