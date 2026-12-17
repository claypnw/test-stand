/* Mogollon's Journal — the shared picking road (Stage 2, 2026-12-10).
   One trip list, shared by Trails and Finds and the Gilded Pages.
   The list lives only on this device, for this visit (localStorage,
   key mhJournalPicks) — it holds only the picked places, never the
   whole list of places. The list of places itself is read fresh from
   stop-points.json on the test stand every time a page opens, so no
   copy of it ever stands baked into a page.
   The trip list page (journal.html) reads the same store. A guest
   crossing from the Gilded Pages carries the picks in the trip-list
   link itself (?picks=...), because the two pages stand on different
   ground and cannot share the device's storage between them.

   THE EXIT SAVE-ASK AND THE TOP BOX (the Admin, 2026-12-13): picks
   are written as they are tapped and removed as they are untapped —
   no confirmation of any kind stands on a tap. When the guest goes
   to leave a book page with a day's picks changed since they came
   in (or since the last Yes), the page's own pop-up asks first:
   "Save these places to Day 1 — [the date in words]?" with
   the picked places listed under the question, each on one
   line, in their book's order (the Admin, 2026-12-13 ~18:24 MST:
   the order the places stand in on the book's page — see the book
   order section below), and Yes and No under the list. Yes writes a saved mark on each changed day (its date
   and its destinations, in the keeping mhJournalSavedDays) and
   takes the guest back out to the menu. No does not save (the
   Admin, 2026-12-13 ~17:59 MST, found in his own trying of the
   built form, which closed the pop-up and left him on the page):
   the day goes back to how it stood when the guest came in —
   places added come out, a place taken out comes back, a moved
   date moves back — no saved mark is written, and the guest goes
   back out to the menu. A departure by the browser's own roads
   with changes standing writes the same reset where the browser
   gives the page the chance (the pagehide road below), so leaving
   without saving means the same thing on every road. The browser's own roads
   (its return arrow, closing the tab) cannot carry the page's
   words, so while changes stand unsaved the browser's standard
   leave-ask stands armed instead (beforeunload), and a box at the
   very top of each book page tells the guest in plain words: "Do
   not use the browser's return arrow. Use the Back button on this
   page." — the browser's control is called "the browser's return
   arrow" in every word a guest reads, the Admin's naming, so it is
   never confused with the page's Back button.

   PICKS STAND PER DAY (the Admin, 2026-12-13, later): an entry is
   a place on a day — the same place may stand once on each day it
   is picked for, and a card's box always speaks for the day the
   guest stands on. The full note stands at the picks section. */
(function () {
  var PICKS_KEY = "mhJournalPicks";
  var DAY_KEY = "mhJournalDay";
  var TRIPS_URL = "https://claypnw.github.io/test-stand/journal.html";
  var RECORD_REL = "stop-points.json";
  var RECORD_ABS = "https://claypnw.github.io/test-stand/stop-points.json";
  /* The one card whose stop was split into three: the Payson OHV project
     stands in the record as three staging areas, and the guest picks one. */
  var OHV_CARD_TITLE = "The Payson OHV Recreation Project \u2014 designated staging areas, and the rules of the ground";
  var OHV_STOPS = [
    { id: "trails-south-pine-ohv-staging-area", label: "South Pine staging area" },
    { id: "trails-mayfield-canyon-ohv-staging-area", label: "Mayfield Canyon staging area" },
    { id: "trails-jim-jones-ohv-staging-area", label: "Jim Jones staging area" }
  ];


  /* ---------- THE ERROR ROUTINE (Clay's standard, 2026-12-13) ----------
     This routine stands in this program from the start, and every
     road runs through it. Its aim: mitigate any abnormal end; an
     abnormal end is the last resort only.
     - GENERAL, NOT BUILT FOR ONE NAMED ERROR. Any error that occurs
       goes into the routine and is worked there. A specific error may
       also carry its own specific handling, with the general routine
       standing behind it for everything else (the backstop below:
       window "error" and "unhandledrejection" listeners that write
       the fault in full through mhErrLog and let the page go on).
     - WORKING THE ERROR COMES FIRST. When a try fails, the routine
       looks at the error and tries to resolve it or mitigate it; it
       does not blindly wait and try again. Waiting and trying again
       is one tool, used only when the error calls for it (mhWaitsWorth
       below: a network fault, a short outage). Before any wait, what
       else may be wrong is checked: mhFetchRetry reads fresh on every
       try, so a record made since the last try is picked up first.
     - A RECORD THE PROGRAM EXPECTS THAT IS NOT THERE IS A HANDLED
       ERROR, NEVER AN ABNORMAL END. It is written down in full
       through mhErrLog, the program adjusts, and it goes on: a
       damaged keeping is read as not standing (empty), and the next
       save writes the keeping whole, as the page already does.
     - ONLY AN ERROR THE ROUTINE CANNOT WORK PAST STOPS THE RUN, and
       then only after the tries that error calls for, written up in
       full before any end. Even a novel error has ALL its information
       written to ONE named error place of the program's own before
       any end: the device's own keeping under the localStorage key
       "mhJournalErrors" — one shared error record for the Journal's
       pages, each entry naming its page.
     - THE ITIL STANDARDS STAND BEHIND THIS ROUTINE: where this
       program's notes name how it works an error, the ITIL standards
       are the standing behind the routine. */
  var MH_PAGE = "journal-picks.js";
  var MH_ERR_KEY = "mhJournalErrors";
  function mhErrLog(where, err, action) {
    try {
      var raw = null;
      try { raw = window.localStorage.getItem(MH_ERR_KEY); } catch (e) { raw = null; }
      var list = [];
      if (raw) {
        try { var p = JSON.parse(raw); if (p && p.length !== undefined) list = p; } catch (e) { list = []; }
      }
      list.push({
        when: new Date().toISOString(), page: MH_PAGE, where: String(where || ""),
        error: String(err && err.message ? err.message : err),
        detail: String(err && err.stack ? err.stack : ""),
        action: String(action || "")
      });
      if (list.length > 50) list = list.slice(list.length - 50);
      try { window.localStorage.setItem(MH_ERR_KEY, JSON.stringify(list)); } catch (e) {}
    } catch (e) {}
  }
  function mhOnFault(event) {
    try {
      mhErrLog("an error the page did not work",
        (event && (event.error || event.reason || event.message)) || event,
        "the fault was written down in full in the mhJournalErrors keeping and the page went on");
    } catch (e) {}
  }
  try {
    window.addEventListener("error", mhOnFault, false);
    window.addEventListener("unhandledrejection", mhOnFault, false);
  } catch (e) {}
  /* Does this error call for waiting and trying again? Only the
     wait-worthy kind — a network fault, a short outage — earns a
     wait. Every other error is worked, or stands, without one. */
  function mhWaitsWorth(err) {
    var words = String(err && err.message ? err.message : err).toLowerCase();
    return /failed to fetch|network|load failed|timed out|timeout/.test(words);
  }
  /* Fetch through the routine: on a rejected try, if the error is
     wait-worthy and tries remain, wait (700ms, then 1600ms) and try
     again — each try reads fresh — up to 3 tries in all. Otherwise
     the rejection stands for the caller's own handling. */
  function mhFetchRetry(url, opts) {
    var waits = [700, 1600];
    function attempt(tryNo) {
      return fetch(url, opts).catch(function (err) {
        if (tryNo < waits.length && mhWaitsWorth(err)) {
          return new Promise(function (resolve) { setTimeout(resolve, waits[tryNo]); })
            .then(function () { return attempt(tryNo + 1); });
        }
        throw err;
      });
    }
    return attempt(0);
  }

  /* The day labels (the Admin's newest word, 2026-12-13 ~16:17 MST):
     Day, then the number as a digit — "Day 1", "Day 2", "Day 3",
     "Day 4", "Day 5" — never spelled out. */
  function dayName(i) { return "Day " + (i + 1); }

  /* ---------- the device's own storage (guarded; a closed page loses nothing) ---------- */
  var memPicks = null, memDay = 0;
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function loadPicks() {
    if (memPicks) return memPicks;
    var raw = lsGet(PICKS_KEY), v = [];
    try { v = raw ? JSON.parse(raw) : []; } catch (e) { mhErrLog("reading the picked places keeping", e, "the damaged keeping was read as not standing (empty) and the page went on; the next save writes the keeping whole"); v = []; }
    if (!v || v.length === undefined) v = [];
    memPicks = v.filter(function (p) { return p && p.id; });
    return memPicks;
  }
  function savePicks() { lsSet(PICKS_KEY, JSON.stringify(memPicks || [])); }
  function getDay() {
    var raw = lsGet(DAY_KEY), n = raw === null ? 0 : parseInt(raw, 10);
    if (isNaN(n) || n < 0) n = 0;
    return n;
  }
  function setDay(n) { memDay = n; lsSet(DAY_KEY, String(n)); }

  /* ---------- the days' dates (the Admin, 2026-12-13) ----------
     Each day of the visit carries its date, the way the Journal page
     keeps them: the first day's date is the arrival day (key
     mhJournalStart), and the days' dates stand in their own keeping
     (key mhJournalDayDates, one entry per day, in day order — a
     YYYY-MM-DD where a date stands, an empty place where none does).
     NO DATE STANDS UNTIL THE GUEST PICKS ONE (the Admin, 2026-12-13
     ~16:18 MST): the keepings start empty, no page fills a date from
     today on its own, and a day with no date picked shows its label
     alone — "Picks are going to Day 1", with no date after it. A
     date a guest picked stands as it stands: a day's date is its own
     picked entry, or it takes the next dates in order from the
     nearest picked day before it — the first day from the arrival
     day — which is the standing dating rule of 2026-12-12, resting
     on the guest's pick, never on today.
     THE DAY BUTTON'S ONE JOB, AND THE DATE'S OWN DOOR (the Admin,
     2026-12-13 ~16:38 MST; his go ~16:40): a day button's tap does
     ONE job — it switches the picking day, and nothing more: no
     calendar opens, no day is added or taken away, no date changes.
     A date is set or changed by its own door: the date standing
     beside the day in the day line — or, where no date stands yet,
     the words "Tap to pick the date" standing in its place — is
     itself the tap that opens the CALENDAR, a calendar in the true
     sense, built by this page in its own dress: one month at a time,
     the month and year named at its top, arrows to go back and forth
     between the months, the days in their week rows; tapping a date
     picks it and closes the calendar. Adding a day keeps the flow
     the Admin approved in the same sitting: the new day stands,
     highlighted, and its calendar opens for its date. Picking the
     first day's date is setting the arrival day. Picking a later
     day's date re-dates that day and every day after it, in order;
     a pick that would put a day before the day before it is refused
     in plain words and changes nothing.
     NO DATE BEFORE TODAY (the Admin, 2026-12-14): a date older
     than today is not offered at all — in the calendar it stands
     grayed out and its button is disabled, so it cannot be
     picked; today and every day after pick as they always have.
     "Today" is the date on the machine the guest is using, read
     when the calendar is drawn. The one road a date is set by
     (setDayDate) refuses a past date the same way, so no road —
     the first day's pick or a later day's re-dating — can land a
     day on a date that has already gone by.
     THE DAY-2 FAULT, found by the Admin in that sitting: he set
     Day 1's date from the calendar, added Day 2 (its calendar opened
     with the next day standing marked — "perfect, exactly how I
     would like it to work"), picked the 27th, then tapped Day 1 to
     go back and pick its places — the calendar opened again, and
     Day 2 was gone. The cause stood in maxDay() below: the days
     that stand were counted from the current day and the picks
     alone, never from the dates keeping — so a day holding only a
     date (no picks, and not the current day) had no button in the
     bar, and switching the current day back to Day 1 left it
     uncounted and unshown. The fix stands in maxDay() and in the
     add-a-day tap: the standing days are counted from the dates
     keeping too, and adding a day writes its (empty) place into
     that keeping, so a day that stands, stands. The two keepings
     are the Journal page's own, shared where the pages stand on
     the same ground; where they do not, this page keeps its own. */
  var START_KEY = "mhJournalStart";
  var DATES_KEY = "mhJournalDayDates";
  var WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];
  function isoOf(d) {
    function p2(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  }
  function parseISO(s) {
    var p = String(s || "").split("-");
    if (p.length !== 3) return null;
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d.getTime()) ? null : d;
  }
  function addDaysISO(iso, n) {
    var d = parseISO(iso);
    if (!d) return iso;
    d.setDate(d.getDate() + n);
    return isoOf(d);
  }
  function loadStartISO() {
    var raw = lsGet(START_KEY);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw || "") || !parseISO(raw)) return null;
    return raw;
  }
  var startISO = loadStartISO();
  function loadDayDates() {
    var raw = lsGet(DATES_KEY), v = [];
    try { v = raw ? JSON.parse(raw) : []; } catch (e) { mhErrLog("reading the days' dates keeping", e, "the damaged keeping was read as not standing (empty) and the page went on"); v = []; }
    if (!v || v.length === undefined) v = [];
    /* an entry is a picked date or an empty place; a keeping holding
       anything else is read as not standing at all */
    if (v.some(function (s) { return s !== null && s !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(s || "") || !parseISO(s)); })) v = [];
    return v.map(function (s) { return s || null; });
  }
  var dayDates = loadDayDates();
  function saveDayDates() { lsSet(DATES_KEY, JSON.stringify(dayDates)); }
  /* A day's date: its own picked entry, or the next dates in order
     from the nearest picked day before it — the first day from the
     arrival day. Where no pick stands at or before the day, the day
     has no date: null stands, and the day shows its label alone. */
  function dayDateISO(i) {
    if (dayDates[i]) return dayDates[i];
    for (var j = i - 1; j >= 0; j--) {
      if (dayDates[j]) return addDaysISO(dayDates[j], i - j);
    }
    if (startISO) return addDaysISO(startISO, i);
    return null;
  }
  function dayDateWords(i) {
    var iso = dayDateISO(i);
    if (!iso) return "";
    var d = parseISO(iso);
    return WEEKDAYS[d.getDay()] + ", " + MONTHS[d.getMonth()] + " " + d.getDate();
  }
  function dayTitle(i) {
    var w = dayDateWords(i);
    return dayName(i) + (w ? " \u2014 " + w : "");
  }
  var dayNote = "";
  function setDayDate(i, iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "") || !parseISO(iso)) return false;
    /* a date before today is refused before anything is written
       (the Admin, 2026-12-14): the calendar never offers one, and
       this guard stands so no road can land a day on a date that
       has already gone by */
    if (iso < isoOf(new Date())) {
      dayNote = "That date has already gone by, and a day\u2019s date must be today or a day still to come \u2014 so nothing was changed.";
      return false;
    }
    /* the order is checked before anything is written, so a refused
       pick changes nothing at all — not even the keeping's shape */
    var prev = i > 0 ? dayDateISO(i - 1) : null;
    if (prev && iso <= prev) {
      dayNote = "That date would set this day before the day before it, and the days must stand in date order \u2014 so nothing was changed.";
      return false;
    }
    var top = Math.max(maxDay(), dayDates.length - 1, i);
    for (var j = i; j <= top; j++) dayDates[j] = addDaysISO(iso, j - i);
    for (var k = 0; k < dayDates.length; k++) if (dayDates[k] === undefined) dayDates[k] = null;
    saveDayDates();
    if (i === 0) { startISO = iso; lsSet(START_KEY, iso); }
    dayNote = "";
    return true;
  }

  /* ---------- the list of places, read fresh ---------- */
  var record = null, recordTried = false, readyFns = [];
  function onReady(fn) { if (recordTried) fn(record); else readyFns.push(fn); }
  function fetchRecord() {
    if (!window.fetch) { recordTried = true; fireReady(); return; }
    mhFetchRetry(RECORD_REL, { cache: "default" }).then(function (r) {
      if (!r.ok) throw new Error("read failed");
      return r.json();
    }).catch(function () {
      return mhFetchRetry(RECORD_ABS, { cache: "default" }).then(function (r) {
        if (!r.ok) throw new Error("read failed");
        return r.json();
      });
    }).then(function (data) {
      record = { hearth: data.hearth, byId: {}, byNameTrails: {}, pos: {} };
      (data.stops || []).forEach(function (s, ix) {
        record.byId[s.id] = s;
        record.pos[s.id] = ix;
        if (s.source === "trails" && !record.byNameTrails[s.name]) record.byNameTrails[s.name] = s;
      });
      recordTried = true; fireReady();
    }).catch(function (err) { mhErrLog("reading the list of places", err, "the record could not be read on either road; the error was written down in full, picks still work from the address bridge, and the page went on"); recordTried = true; fireReady(); });
  }
  function fireReady() { var fns = readyFns; readyFns = []; fns.forEach(function (f) { try { f(record); } catch (e) {} }); }
  function stopById(id) { return record && record.byId ? record.byId[id] : null; }
  function isBarred(s) {
    return !!s && (s.access === "come-to-you" || s.access === "call-only" || s.access === "town-wide-list");
  }

  /* ---------- the picks — ONE ENTRY PER PLACE PER DAY (the Admin, 2026-12-13) ----------
     An entry is a place ON A DAY: the same place may stand once on
     each day it is picked for, and each day holds its own picks.
     The Admin's walk that settled it: he picked Walgreens and
     Bashas' Pharmacy on Day 1, switched to Day 2, and both cards
     still showed picked — "in thy Journal, tap to take it out" —
     because the shape before this round was one entry per place
     with a day mark, and a card's picked state was read from the
     place alone, whichever day the guest stood on. His ruling:
     when you switch days, the screen clears the day you left and
     shows the day you are on — the picks stored for that day stand
     selected, and nothing else does; and a place picked on one day
     can be picked on another day too. So every card's box speaks
     for the day the guest stands on: hasPickOn(id, day) is the
     read the boxes are drawn from; hasPick(id) keeps its older,
     wider meaning — the place stands on some day — for the roads
     that ask that question. Taking a pick out by its card takes
     it out of the day the guest stands on only; removePick with
     no day named keeps the whole-place meaning the trip list's
     roads were built on. The pick-one sets keep their standing
     rule, unchanged: taking one staging area lifts the others out
     of every day. */
  function hasPick(id) { return loadPicks().some(function (p) { return p.id === id; }); }
  function hasPickOn(id, day) {
    var d = (day === undefined ? getDay() : day);
    return loadPicks().some(function (p) { return p.id === id && p.day === d; });
  }
  function addPick(id, day) {
    var s = stopById(id);
    if (recordTried && record) {
      if (!s) return false;            /* no such stop stands in the record */
      if (isBarred(s)) return false;   /* it cannot stand upon a day's road */
    }
    var picks = loadPicks();
    var d = (day === undefined ? getDay() : day);
    if (s && s.pick_one) {
      /* A pick-one set: taking one staging area lifts the others out of every day. */
      for (var i = picks.length - 1; i >= 0; i--) {
        var os = stopById(picks[i].id);
        if (os && os.pick_one === s.pick_one && picks[i].id !== id) picks.splice(i, 1);
      }
    }
    if (!picks.some(function (p) { return p.id === id && p.day === d; }))
      picks.push({ id: id, day: d, ord: "?" });
    orderDayOnFile(d);
    savePicks();
    refreshChrome();
    return true;
  }
  function removePick(id, day) {
    var picks = loadPicks();
    var touched = {};
    for (var i = picks.length - 1; i >= 0; i--)
      if (picks[i].id === id && (day === undefined || picks[i].day === day)) { touched[picks[i].day] = true; picks.splice(i, 1); }
    for (var td in touched) orderDayOnFile(parseInt(td, 10));
    savePicks();
    refreshChrome();
  }
  /* Whole-list writes (the trip list page moves picks between days). */
  function setPicks(list) { memPicks = list || []; savePicks(); }
  function clearPicks() { memPicks = []; savePicks(); }
  /* CLEAR ALL (the Admin, 2026-12-14): the bar's Clear all tap —
     every pick on every day comes off at once, and the keeping
     is written back in the same moment, so the trip list page
     shows the same emptied days. The days themselves are not
     touched: their count stands (the dates keeping is left
     alone) and their dates stand as they stand. No ask stands
     on this tap. The chrome is redrawn, so every card's tap
     reads as unpicked again and the strip counts nothing. With
     no picks standing the tap does nothing and harms nothing. */
  function clearAllPicks() {
    clearPicks();
    refreshChrome();
  }

  /* ---------- THE VISIT ROAD (the cross-device round, 2026-12-15;
     the key changed by the PIN round, 2026-12-16) ----------
     The Admin's order: a guest makes their visit on any device,
     saves it at the Hearth by pressing a button that says so, and
     fetches it on any other device. The key was the arrival date
     plus the GOVMNT name; at the Admin's word of 2026-12-16 the
     key is now a four-digit PIN, set on the character page and
     used alone. The visit's keeping goes up as ONE file through
     the small program standing between, under
     visits/by-pin/<pin>.json in the GitHub repo for Mogollon's
     Hearth, and the menu's fetch button reads it back the same
     road. Beside the visits stands the list, visits/pins.json:
     each PIN in use, naming the visit it belongs to; every save
     checks the list first and writes this visit's claim into it,
     so no two visits ever share a PIN. The local keeping stays
     the working copy; the repo copy is what crosses devices. The
     GOVMNT name stands in this file on the keeping side only —
     it never stands in the story or the book, as settled. Nothing
     is sent until the guest taps the bar's save tap: no save is
     silent or automatic. */
  var JOURNAL_SEND_ROAD = "https://mogollons-journal-send.claypnw.workers.dev/";
  var CHAR_KEEP_KEY = "mhJournalCharacters";
  var QUEST_KEEP_KEY = "mhJournalQuest";
  var BOOK_ORDER_KEEP_KEY = "mhJournalBookOrder";
  var saveNote = "", saveNoteBad = false, saveBusy = false;
  function rightName(s) {
    return String(s || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
  }
  function slugName(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "guest";
  }
  /* One write of one file into the repo, through the small program
     standing between — the Journal page's own form: a wait-worthy
     failure earns a wait and another try, up to 3 tries in all. */
  function ghPutFile(pathInRepo, text) {
    var waits = [700, 1600];
    var opts = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: pathInRepo, text: text })
    };
    function tryOnce(tryNo) {
      return fetch(JOURNAL_SEND_ROAD, opts).then(function (r) {
        if (r.ok) return r;
        return r.text().then(function (bodyText) {
          var err = new Error("the send road answered " + r.status + (bodyText ? ": " + bodyText.slice(0, 300) : ""));
          err.ghStatus = r.status;
          throw err;
        });
      }).catch(function (err) {
        var worth = mhWaitsWorth(err) || err.ghStatus === 429 ||
                    (err.ghStatus >= 500 && err.ghStatus < 600);
        if (tryNo < waits.length && worth) {
          return new Promise(function (resolve) { setTimeout(resolve, waits[tryNo]); })
            .then(function () { return tryOnce(tryNo + 1); });
        }
        throw err;
      });
    }
    return tryOnce(0);
  }
  function keptJSON(key, fallback) {
    var raw = lsGet(key);
    if (!raw) return fallback;
    try {
      var v = JSON.parse(raw);
      return (v === null || v === undefined) ? fallback : v;
    } catch (e) { mhErrLog("reading the " + key + " keeping for the save", e, "the damaged keeping was read as not standing and the save went on without it"); return fallback; }
  }
  /* One read of one file from the repo, through the small program
     standing between — ghPutFile's twin: the same tries, the same
     routine. Resolves with the file's text. A 404 stands apart —
     no file under that path — and is answered for by the caller. */
  function ghReadFile(pathInRepo) {
    var waits = [700, 1600];
    var opts = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: pathInRepo, read: true })
    };
    function tryOnce(tryNo) {
      return fetch(JOURNAL_SEND_ROAD, opts).then(function (r) {
        if (r.ok) return r.json().then(function (ans) { return String(ans.text || ""); });
        return r.text().then(function (bodyText) {
          var err = new Error("the read road answered " + r.status + (bodyText ? ": " + bodyText.slice(0, 300) : ""));
          err.ghStatus = r.status;
          throw err;
        });
      }).catch(function (err) {
        var worth = mhWaitsWorth(err) || err.ghStatus === 429 ||
                    (err.ghStatus >= 500 && err.ghStatus < 600);
        if (tryNo < waits.length && worth) {
          return new Promise(function (resolve) { setTimeout(resolve, waits[tryNo]); })
            .then(function () { return tryOnce(tryNo + 1); });
        }
        throw err;
      });
    }
    return tryOnce(0);
  }
  /* THE PIN, and the list of the PINs in use — the character
     page's own form. The PIN stands in this device's keeping
     under mhJournalPin, set on the character page. The list
     stands in the repo at visits/pins.json and is the one book
     of which PIN fetches which visit. A list that does not
     stand yet reads as an empty list. */
  var PIN_KEY = "mhJournalPin";
  var PIN_LIST_PATH = "visits/pins.json";
  function loadPin() {
    var raw = lsGet(PIN_KEY);
    return /^\d{4}$/.test(raw || "") ? raw : "";
  }
  function readPinList() {
    return ghReadFile(PIN_LIST_PATH).then(function (text) {
      var list = null;
      try { list = JSON.parse(text); } catch (e) { list = null; }
      if (!list || list.kind !== "hearths-door-pins" || !list.pins || typeof list.pins !== "object") {
        throw new Error("the file that answered for the PIN list was not the list");
      }
      return list;
    }).catch(function (err) {
      if (err && err.ghStatus === 404) return { kind: "hearths-door-pins", updatedAt: "", pins: {} };
      throw err;
    });
  }
  function pinEntryIsMine(entry, arrival, gov) {
    return !!entry && entry.arrival === arrival && rightName(entry.govname) === rightName(gov);
  }
  /* the visit key, from the keepings as they stand: the PIN,
     and — for the list entry that names this visit — the arrival
     day and the book person's GOVMNT name, righted. A half that
     does not stand is named, so the page can say what is missing. */
  function visitKey() {
    var arrival = lsGet(START_KEY);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(arrival || "") || !parseISO(arrival)) return { missing: "arrival" };
    var chars = keptJSON(CHAR_KEEP_KEY, []), gov = "";
    for (var i = 0; i < chars.length; i++) if (chars[i].book) gov = rightName(chars[i].govname);
    if (!gov) return { missing: "name" };
    var pin = loadPin();
    if (!pin) return { missing: "pin" };
    return { pin: pin, arrival: arrival, govname: gov, path: "visits/by-pin/" + pin + ".json" };
  }
  /* the visit as it stands, whole, in the keepings' own shapes */
  function buildVisit(key) {
    savePicks();
    return {
      kind: "hearths-door-visit",
      key: { pin: key.pin, arrival: key.arrival, govname: key.govname },
      savedAt: new Date().toISOString(),
      characters: keptJSON(CHAR_KEEP_KEY, []),
      picks: loadPicks(),
      start: key.arrival,
      dayDates: dayDates,
      quest: keptJSON(QUEST_KEEP_KEY, {}),
      savedDays: loadSavedDays(),
      bookOrder: keptJSON(BOOK_ORDER_KEEP_KEY, null),
      day: getDay()
    };
  }
  function saveVisit() {
    if (saveBusy) return;
    var key = visitKey();
    if (key.missing === "arrival") {
      saveNote = "Thy visit cannot be saved yet — the day you arrive does not stand. Set a day\u2019s date first, here or on the Journal page.";
      saveNoteBad = true;
      renderDayline();
      return;
    }
    if (key.missing === "name") {
      saveNote = "Thy visit cannot be saved yet — the GOVMNT name does not stand. It stands on the character page, on the book person\u2019s part, under \u201cThe book is sent to this one.\u201d";
      saveNoteBad = true;
      renderDayline();
      return;
    }
    if (key.missing === "pin") {
      saveNote = "Thy visit cannot be saved yet — thy PIN does not stand. It is set on the character page, under \u201cThy PIN.\u201d";
      saveNoteBad = true;
      renderDayline();
      return;
    }
    saveBusy = true;
    saveNote = "Saving\u2026";
    saveNoteBad = false;
    renderDayline();
    /* the list is checked first, and this visit's claim on the
       PIN is written into it before the visit itself goes up, so
       no second visit can take the PIN in between. A PIN the
       list names for another visit stops the save in plain
       words; a list that cannot be read stops it too — a PIN is
       never claimed on an unchecked list. */
    readPinList().then(function (list) {
      var entry = list.pins[key.pin];
      if (entry && !pinEntryIsMine(entry, key.arrival, key.govname)) {
        saveBusy = false;
        saveNote = "Thy visit cannot be saved — that PIN now stands taken by another visit. Set a new PIN on the character page, under \u201cThy PIN.\u201d";
        saveNoteBad = true;
        renderDayline();
        return null;
      }
      list.pins[key.pin] = { arrival: key.arrival, govname: key.govname, savedAt: new Date().toISOString() };
      list.updatedAt = new Date().toISOString();
      return ghPutFile(PIN_LIST_PATH, JSON.stringify(list, null, 2)).then(function () {
        return ghPutFile(key.path, JSON.stringify(buildVisit(key), null, 2));
      }).then(function () {
        saveBusy = false;
        saveNote = "\u2713 Thy visit stands saved at the Hearth — fetch it on any device with thy PIN.";
        saveNoteBad = false;
        renderDayline();
      });
    }).catch(function (err) {
      saveBusy = false;
      mhErrLog("saving the visit at the Hearth", err, "the save was worked through the routine and could not be worked past; the visit stands kept whole on this device, nothing was claimed saved, and the page said so plainly");
      saveNote = "Thy visit could not be saved just now. It stands kept whole on this device — nothing is lost. Try again when the connection is stronger.";
      saveNoteBad = true;
      renderDayline();
    });
  }

  /* ---------- the saved marks and the changed days (the exit save-ask) ----------
     A saved mark stands on a day when the guest answered Yes to the
     exit ask: the day's date and its destinations as they stood at
     the Yes, kept under mhJournalSavedDays. The Journal page reads
     the same keeping to show whether a day stands saved. A day
     stands saved when its mark names the day's date as it stands
     now and the same destinations stand on it. */
  var SAVED_KEY = "mhJournalSavedDays";
  var JOURNAL_MENU_URL = "https://claypnw.github.io/test-stand/journal-menu.html";
  var RETURN_WORDS = "Do not use the browser\u2019s return arrow. Use the Back button on this page.";
  function loadSavedDays() {
    var raw = lsGet(SAVED_KEY), v = {};
    try { v = raw ? JSON.parse(raw) : {}; } catch (e) { mhErrLog("reading the saved days keeping", e, "the damaged keeping was read as not standing (empty) and the page went on; the next Yes writes the keeping whole"); v = {}; }
    if (!v || typeof v !== "object" || v.length !== undefined) v = {};
    return v;
  }
  function saveSavedDays(m) { lsSet(SAVED_KEY, JSON.stringify(m || {})); }
  function picksOfDay(d) { return loadPicks().filter(function (p) { return p.day === d; }); }
  function dayStandsSaved(d) {
    var mark = loadSavedDays()[String(d)];
    if (!mark || mark.date !== dayDateISO(d)) return false;
    var ids = picksOfDay(d).map(function (p) { return p.id; });
    var kept = mark.picks || [];
    if (ids.length !== kept.length) return false;
    var seen = {};
    kept.forEach(function (id) { seen[id] = true; });
    return ids.every(function (id) { return seen[id]; });
  }
  /* What stood when the guest came in (and again after each Yes):
     each day's destinations in their standing order, and each day's
     date. A day counts as changed when its destinations differ from
     that snapshot, or when its date moved while destinations stand
     on it — the saved lock names a date, so a moved date is a change
     the ask must cover. Switching the day alone changes nothing.
     Beside the snapshot stands the raw keeping as it stood at the
     same moment (entryRaw): the exit ask's No restores from it, so
     a No puts back the very keepings that stood, not a rebuilding
     of them. */
  var entrySnap = null;
  var entryRaw = null;
  function takeEntry() {
    entrySnap = takeSnapshot();
    entryRaw = {
      picks: loadPicks().map(function (p) { return { id: p.id, day: p.day, ord: p.ord }; }),
      dates: dayDates.slice(),
      start: startISO
    };
  }
  /* The exit ask's No (the Admin, 2026-12-13): the day goes back
     to how it stood when the guest came in — the picks keeping,
     the dates keeping, and the arrival day restored whole from
     the raw entry keeping — and nothing stands changed after it. */
  function restoreEntry() {
    if (!entryRaw) return;
    memPicks = entryRaw.picks.map(function (p) { return { id: p.id, day: p.day, ord: p.ord }; });
    savePicks();
    dayDates = entryRaw.dates.slice();
    saveDayDates();
    startISO = entryRaw.start;
    if (startISO) lsSet(START_KEY, startISO);
    else { try { window.localStorage.removeItem(START_KEY); } catch (e) {} }
    if (getDay() > maxDay()) setDay(maxDay());
    calOpen = false;
    dayNote = "";
  }
  function takeSnapshot() {
    var s = { picks: {}, dates: {} }, top = maxDay();
    loadPicks().forEach(function (p) { (s.picks[p.day] = s.picks[p.day] || []).push(p.id); });
    for (var i = 0; i <= top; i++) s.dates[i] = dayDateISO(i);
    return s;
  }
  function changedDays() {
    if (!entrySnap) return [];
    var now = takeSnapshot(), seen = {}, out = [];
    Object.keys(entrySnap.picks).forEach(function (k) { seen[k] = true; });
    Object.keys(now.picks).forEach(function (k) { seen[k] = true; });
    Object.keys(seen).forEach(function (k) {
      var d = +k;
      var a = (entrySnap.picks[d] || []).join("\u0001"), b = (now.picks[d] || []).join("\u0001");
      if (a !== b) { out.push(d); return; }
      if (entrySnap.dates[d] !== undefined && now.dates[d] !== entrySnap.dates[d] &&
        ((entrySnap.picks[d] || []).length > 0 || (now.picks[d] || []).length > 0)) out.push(d);
    });
    return out.sort(function (x, y) { return x - y; });
  }

  /* ---------- the book order (the Admin, 2026-12-13, ~18:24 MST) ----------
     Wherever this road displays a day's places as a list — the
     exit save-ask, the discard ask — the places stand in their
     book's order: the order they stand in on the Gilded Pages /
     on Trails and Finds, the first merchant first, the last
     last. Not the order the guest picked them in. The list of
     places is NOT the source of that order: its order and the
     books' orders have drifted apart in places (this round's
     proof stands in the round record: on the Trails page a
     block of places stands on the page a dozen places away
     from where the list of places holds them), so each book's
     order is taken from the book itself — the sequence of the
     taps down the page — and kept under mhJournalBookOrder,
     refreshed whenever the page's taps are walked. A list
     shown on one book's page can then order the other book's
     places too, from the keeping that book's own page wrote
     when the guest stood on it. The joining for a day holding
     both books' places: the book in hand first, its places in
     their order; then the other book's places in their own
     order. A place missing from its book's kept order falls
     back to its place in the list of places; a place missing
     from both stands after those, in its standing order. */
  var BOOK_ORDER_KEY = "mhJournalBookOrder";
  function loadBookOrder() {
    var raw = lsGet(BOOK_ORDER_KEY), v = {};
    try { v = raw ? JSON.parse(raw) : {}; } catch (e) { mhErrLog("reading the book order keeping", e, "the damaged keeping was read as not standing (empty) and the page went on; the next refresh writes the keeping whole"); v = {}; }
    if (!v || typeof v !== "object" || v.length !== undefined) v = {};
    return v;
  }
  /* Which book this page belongs to: the list's source of the
     first tap the list knows; where the list knows none, the
     page's own address names it. */
  function pageBook() {
    var btns = document.querySelectorAll("[data-mh-add]");
    for (var i = 0; i < btns.length; i++) {
      var s = stopById(btns[i].getAttribute("data-mh-add"));
      if (s && s.source) return s.source;
    }
    var p = String(window.location.href || "");
    if (p.indexOf("gilded") >= 0) return "gilded";
    if (p.indexOf("trails") >= 0) return "trails";
    return null;
  }
  /* Keep this page's book order: the taps' sequence down the
     page, exactly as a guest meets them. */
  function noteBookOrder() {
    var book = pageBook();
    if (!book) return;
    var btns = document.querySelectorAll("[data-mh-add]");
    if (!btns.length) return;
    var seq = [];
    for (var i = 0; i < btns.length; i++) seq.push(btns[i].getAttribute("data-mh-add"));
    var all = loadBookOrder();
    if (JSON.stringify(all[book] || []) !== JSON.stringify(seq)) {
      all[book] = seq;
      lsSet(BOOK_ORDER_KEY, JSON.stringify(all));
    }
  }
  function bookOf(id, order) {
    var s = stopById(id);
    if (s && s.source) return s.source;
    for (var b in order) { if ((order[b] || []).indexOf(id) >= 0) return b; }
    return pageBook();
  }
  function inBookOrder(items) {
    var order = loadBookOrder(), mine = pageBook();
    var pos = (record && record.pos) || {};
    function keyOf(p, idx) {
      var b = bookOf(p.id, order);
      var group = (mine === null || b === mine) ? 0 : 1;
      var at = (order[b] || []).indexOf(p.id);
      if (at < 0) at = 1000000 + (pos[p.id] !== undefined ? pos[p.id] : 1000000 + idx);
      return [group, at, idx];
    }
    return items.map(function (p, i) { return { p: p, k: keyOf(p, i) }; })
      .sort(function (x, y) { return (x.k[0] - y.k[0]) || (x.k[1] - y.k[1]) || (x.k[2] - y.k[2]); })
      .map(function (x) { return x.p; });
  }

  /* ---------- the file order (the Admin's process, 2026-12-13, ~18:34 MST) ----------
     "The Journal program displays a day's locations in the order
     they stand ON FILE — it picks up what is stored, in the order
     stored, and shows that." And what stands on file at first is
     the web page's order: "when the book pages write the picks out
     to file, they write them in the web page's order." So every
     write this road makes for a day — an add or a take-out alike —
     leaves that day's entries standing in the book's order (the
     order inBookOrder reads) in the very slots of the keeping
     they already hold; the other days' entries are not moved.
     Inside the Journal the guest may reorder a day, and that
     order stands on file until a book-side save for that day
     writes again — at that write the day's file order resets to
     the book's order, as the Admin ruled. */
  function orderDayOnFile(d) {
    noteBookOrder();
    var picks = loadPicks();
    var slots = [], entries = [];
    picks.forEach(function (p, i) { if (p.day === d) { slots.push(i); entries.push(p); } });
    if (entries.length < 2) return;
    var sorted = inBookOrder(entries);
    for (var k = 0; k < slots.length; k++) picks[slots[k]] = sorted[k];
  }

  /* ---------- carrying picks in a link (the road between the two pages) ---------- */
  function b64encode(str) {
    try { return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); } catch (e) { return ""; }
  }
  function b64decode(str) {
    try { return atob(str.replace(/-/g, "+").replace(/_/g, "/")); } catch (e) { return ""; }
  }
  function encodePicks(picks) { return b64encode(JSON.stringify(picks || loadPicks())); }
  function decodePicks(str) {
    try { var v = JSON.parse(b64decode(str)); return (v && v.length !== undefined) ? v : []; } catch (e) { mhErrLog("reading the picks carried in the link", e, "the carried picks were read as not standing (empty) and the page went on"); return []; }
  }
  function tripsUrl(picks) {
    var list = picks === undefined ? loadPicks() : picks;
    return TRIPS_URL + (list.length ? "?picks=" + encodePicks(list) : "");
  }
  function mergeUrlPicks() {
    var q = null;
    try { q = new URLSearchParams(window.location.search).get("picks"); } catch (e) { q = null; }
    if (!q) return 0;
    var incoming = decodePicks(q), picks = loadPicks(), added = 0, gained = {};
    incoming.forEach(function (p) {
      if (!p || !p.id) return;
      /* an entry is a place on a day: a carried pick is already
         standing only when that place stands on that same day */
      var pd = (p.day === undefined ? 0 : p.day);
      if (!picks.some(function (q) { return q.id === p.id && q.day === pd; })) {
        picks.push({ id: p.id, day: pd, ord: (p.ord === undefined ? "?" : p.ord) }); added++; gained[pd] = true;
      }
    });
    if (added) {
      /* Carried picks that land on a book page are written to
         file by that page, so the days they land on take the
         book's order, as every book-side write does (the file-
         order process above). On the Journal page itself the
         carried order stands as it was carried. */
      if (pageBook() !== null) for (var gd in gained) orderDayOnFile(parseInt(gd, 10));
      savePicks();
    }
    try { window.history.replaceState(null, "", window.location.pathname + window.location.hash); } catch (e) {}
    return added;
  }

  /* ---------- the day line and the trip strip (the picking pages only) ---------- */
  var barEl = null, stripEl = null, stripLink = null, boxEl = null;
  function maxDay() {
    /* The days that stand: the current day, any day holding a pick,
       and any day standing in the dates keeping. A day that holds
       only a date stands whole — counting it out was the Day-2
       fault (2026-12-13): switch away from a date-only day and its
       button vanished from the bar. */
    var m = getDay();
    if (dayDates.length - 1 > m) m = dayDates.length - 1;
    loadPicks().forEach(function (p) { if (p.day > m) m = p.day; });
    return m;
  }
  var calDay = 0, calOpen = false, calViewY = 0, calViewM = 0;
  /* The calendar (the Admin, 2026-12-13 ~16:18 MST): one month at a
     time, the month and year named at its top, an arrow at each side
     to go back and forth between the months, the days in their week
     rows. It opens on the month of the day's date where one stands,
     else on this month — a month to look at, never a date filled in.
     Tapping a date picks it and closes the calendar. A date
     before today stands grayed out and disabled in it — not
     offered at all (the Admin, 2026-12-14; the rule stands in
     full in the dates section above). */
  function calendarHTML() {
    var first = new Date(calViewY, calViewM, 1);
    var lead = first.getDay();
    var dim = new Date(calViewY, calViewM + 1, 0).getDate();
    var sel = dayDateISO(calDay);
    var h = '<div class="mh-calendar" data-mh-cal="1">';
    h += '<div class="mh-cal-head"><button type="button" class="mh-cal-nav" data-mh-calnav="-1" aria-label="The month before">\u2190</button>';
    h += '<span class="mh-cal-title">' + MONTHS[calViewM] + " " + calViewY + "</span>";
    h += '<button type="button" class="mh-cal-nav" data-mh-calnav="1" aria-label="The month after">\u2192</button></div>';
    h += '<div class="mh-cal-week"><span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span></div>';
    h += '<div class="mh-cal-grid">';
    for (var b = 0; b < lead; b++) h += '<span class="mh-cal-blank"></span>';
    /* a date before today stands grayed out and disabled — not
       offered at all (the Admin, 2026-12-14); today is read from
       this machine at the moment the calendar is drawn */
    var todayISO = isoOf(new Date());
    for (var dn = 1; dn <= dim; dn++) {
      var iso = isoOf(new Date(calViewY, calViewM, dn));
      var past = iso < todayISO;
      h += '<button type="button" class="mh-cal-day' + (iso === sel ? " on" : "") + (past ? " past" : "") + '" data-mh-caldate="' + iso + '"' + (past ? " disabled" : "") + ">" + dn + "</button>";
    }
    h += "</div></div>";
    return h;
  }
  function renderDayline() {
    if (!barEl) return;
    /* while a press stands on the bar, the rebuild waits (see THE
       FLAKY LONG PRESS in the long-press section below): a rebuild
       under a held press destroys the button the press stands on */
    if (lpPressActive) { lpRenderDeferred = true; return; }
    var cur = getDay(), top = maxDay(), h = "";
    var words = dayDateWords(cur);
    /* The date standing beside the day is its own door: the words
       stand as a button, and tapping them opens the calendar for
       this day. Where no date stands, the door reads "Tap to pick
       the date" — the Journal page's standing words for the same
       door. The day buttons beside it only switch the day. */
    h += '<span class="mh-dayline-text">Thy picks are bound for <b>' + dayName(cur) + "</b> \u2014 " +
      '<button type="button" class="mh-daydate" data-mh-daydate="1">' + (words ? words : "Tap to pick the date") + "</button>.</span> ";
    h += '<span class="mh-dayline-tabs">';
    for (var i = 0; i <= top; i++) {
      h += '<button type="button" class="mh-daytab' + (i === cur ? " on" : "") + '" data-mh-day="' + i + '">' + dayName(i) + "</button>";
    }
    /* five days at most (the Admin, 2026-12-13): at five the new day
       is not offered — the bar says so in plain words instead */
    if (top + 1 < 5) {
      h += '<button type="button" class="mh-daytab mh-addday" data-mh-day="new">+ Another day</button>';
    } else {
      h += '<span class="mh-dayfull">The stay\u2019s days are full \u2014 five days stand.</span>';
    }
    /* CLEAR ALL (the Admin, 2026-12-14): at the right of the
       another-day tap stands one more tap — "Clear all." One tap,
       no ask, and every pick on every day comes off, so the guest
       starts all over and picks again. The days themselves stand
       as they stand — their count and their dates untouched; only
       the picks come off. The tap stands whether or not the
       another-day tap does, and whether or not any pick stands:
       a tap with nothing picked does nothing and harms nothing.
       Its road stands in onDocClick; the emptying itself stands
       in clearAllPicks below. */
    h += '<button type="button" class="mh-daytab mh-clearall" data-mh-clearall="1">Clear all</button>';
    /* SAVE MY VISIT AT THE HEARTH (the cross-device round,
       2026-12-15): at the bar's right end stands the visit's save.
       One tap sends the visit's keeping up as one file, under its
       key, so it can be fetched onto any device. Nothing is sent
       until the guest taps it: no save is silent or automatic. Its
       road stands in onDocClick; the save itself in saveVisit
       below, and its answer stands in the note beside the tap. */
    h += '<button type="button" class="mh-daytab mh-savevisit" data-mh-savevisit="1">Save my visit at the Hearth</button>';
    h += "</span>";
    /* THE LINE UNDER CLEAR ALL (the Admin's answer to question
       four, 2026-12-15): under the bar's taps stands one line in
       plain words — Clear all takes out the picks alone; the
       days and their dates stand untouched. It stands on both
       book pages, under the shared bar both books carry. */
    h += '<div class="mh-clearall-line">Clear all takes out thy picks alone \u2014 thy days and their dates stand as they stand.</div>';
    if (calOpen) h += calendarHTML();
    if (dayNote) h += ' <span class="mh-daynote">' + dayNote + "</span>";
    if (saveNote) h += ' <span class="mh-savenote' + (saveNoteBad ? " bad" : "") + '">' + saveNote + "</span>";
    barEl.innerHTML = h;
  }
  /* The calendar opens from the date's own door (the date standing
     beside the day in the day line), or for a day just added. A day
     button's tap never opens it — switching the day is that tap's
     one job. The pick runs through setDayDate when the guest taps
     a date. */
  function openCalendar(i) {
    calDay = i; calOpen = true;
    var iso = dayDateISO(i), d = iso ? parseISO(iso) : new Date();
    calViewY = d.getFullYear(); calViewM = d.getMonth();
    renderDayline();
  }
  function renderStrip() {
    if (!stripEl) return;
    var picks = loadPicks(), cur = getDay(), today = 0;
    picks.forEach(function (p) { if (p.day === cur) today++; });
    var h = "";
    if (!picks.length) h += "<span>Nothing picked yet \u2014 tap \u201CAdd to my Journal\u201D beside a place\u2019s name.</span>";
    else h += "<span><b>" + picks.length + (picks.length === 1 ? " stop" : " stops") + "</b> in thy Journal" +
      (today ? " \u2014 " + today + " bound for " + dayName(cur) : "") + ".</span>";
    h += ' <a class="mh-strip-link" href="' + tripsUrl() + '">See thy trip list \u2192</a>';
    stripEl.innerHTML = h;
  }
  function refreshChrome() { renderDayline(); renderStrip(); refreshAddButtons(); noteBookOrder(); }
  function refreshAddButtons() {
    var btns = document.querySelectorAll("[data-mh-add]");
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i], id = b.getAttribute("data-mh-add");
      var s = stopById(id);
      if (recordTried && record && (!s || isBarred(s))) { b.style.display = "none"; continue; }
      b.style.display = "";
      /* the box speaks for the day the guest stands on: picked on
         THIS day, it offers to take it out of this day; picked only
         on other days, it stands plain, ready to be added here too */
      if (hasPickOn(id, getDay())) {
        b.textContent = "In your Journal \u2713 \u2014 tap to take it out";
        b.classList.add("mh-added");
      } else {
        var label = b.getAttribute("data-mh-label") || "Add to my Journal";
        b.textContent = label;
        b.classList.remove("mh-added");
      }
      /* The tap is a link first, so it still works if this road ever fails
         to load: it carries the one pick to the trip list. */
      b.setAttribute("href", TRIPS_URL + "?picks=" + encodePicks([{ id: id, day: getDay(), ord: "?" }]));
    }
  }
  function injectChrome() {
    if (document.documentElement.getAttribute("data-mh-nochrome") !== null) return;
    if (!document.body) return;
    if (!document.getElementById("mh-daycal-style")) {
      var st = document.createElement("style");
      st.id = "mh-daycal-style";
      st.textContent =
        ".mh-calendar{background:#171008;border:1px solid #6b5320;border-radius:8px;padding:8px;margin:6px 3px;max-width:302px;color:#efe3c2;box-shadow:3px 4px 0 rgba(0,0,0,.35)}" +
        ".mh-cal-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}" +
        ".mh-cal-title{font-weight:bold;color:#e8b34b;font-size:16px;font-variant:small-caps;letter-spacing:.5px}" +
        ".mh-cal-nav{background:#241a0c;color:#efe3c2;border:1px solid #6b5320;border-radius:6px;padding:4px 11px;font-size:15px;font-family:inherit;cursor:pointer}" +
        ".mh-cal-week,.mh-cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center}" +
        ".mh-cal-week span{color:#c9b18a;font-size:12px;padding:2px 0}" +
        ".mh-cal-day{background:transparent;color:#efe3c2;border:1px solid transparent;border-radius:6px;padding:5px 0;font-size:14px;font-family:inherit;cursor:pointer}" +
        ".mh-cal-day.on{background:#e8b34b;color:#171008;font-weight:bold}" +
        ".mh-cal-day.past{color:#7d6c4a;background:transparent;font-weight:normal;cursor:default;opacity:.5}" +
        ".mh-cal-blank{display:block}" +
        ".mh-daydate{background:transparent;color:#e8b34b;border:1px solid #6b5320;border-radius:6px;padding:2px 9px;font-size:inherit;font-family:inherit;cursor:pointer;text-decoration:underline}" +
        ".mh-discard-ask{position:fixed;inset:0;z-index:210;background:rgba(10,6,3,.72);display:flex;align-items:center;justify-content:center;padding:16px}" +
        ".mh-discard-box{background:#241809;border:2px solid #e8b34b;border-radius:12px;max-width:560px;width:100%;max-height:86vh;overflow:auto;padding:18px 20px;color:#efe3c2;box-shadow:0 10px 40px rgba(0,0,0,.5)}" +
        ".mh-discard-q{font-size:18px;font-weight:bold;margin:0 0 12px;line-height:1.45;color:#f3e2b3}" +
        ".mh-discard-line{margin:4px 0}" +
        ".mh-discard-item{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:4px 0}" +
        ".mh-discard-btns{margin-top:16px;display:flex;gap:12px}" +
        ".mh-discard-yes{background:#e8b34b;color:#171008;border:2px solid #fff2cf;border-radius:6px;padding:10px 26px;font-size:16px;font-weight:bold;cursor:pointer;font-family:inherit}" +
        ".mh-discard-no{background:#33240d;color:#f3e2b3;border:1px solid #6b5320;border-radius:6px;padding:10px 26px;font-size:16px;cursor:pointer;font-family:inherit}" +
        ".mh-dayfull{color:#c9b18a;font-style:italic;margin:3px}" +
        ".mh-clearall-line{color:#c9b18a;font-style:italic;margin-top:3px}" +
        ".mh-daynote{color:#ff8a80;font-style:italic}" +
        ".mh-savenote{color:#e8b34b;font-style:italic}" +
        ".mh-savenote.bad{color:#ff8a80}";
      (document.head || document.documentElement).appendChild(st);
    }
    if (!barEl) {
      barEl = document.createElement("div");
      barEl.className = "mh-dayline";
      barEl.setAttribute("role", "group");
      document.body.insertBefore(barEl, document.body.firstChild);
    }
    if (!boxEl) {
      /* The top box (the Admin, 2026-12-13): the same words on both
         book pages, standing at the very top, above the day line —
         each page's own style keeps it clear of the Back button. */
      boxEl = document.createElement("div");
      boxEl.className = "mh-returnbox";
      boxEl.textContent = RETURN_WORDS;
      document.body.insertBefore(boxEl, barEl);
    }
    if (!stripEl) {
      stripEl = document.createElement("div");
      stripEl.className = "mh-strip";
      document.body.appendChild(stripEl);
    }
    refreshChrome();
  }

  /* ---------- the exit save-ask (the picking pages only) ----------
     Leaving by a road the page controls — the Back button at the
     top, the Back button at the foot, the trip strip's link — first
     shows the ask when a day's picks have changed. The ask carries
     the picked places themselves: each title on one line (the
     page's style shortens a long title rather than wrapping it), in
     their book's order (the book order section, above), with Yes
     and No under the list. Yes writes the saved marks and goes back out to the menu;
     No does not save — the day is restored to how it stood when
     the guest came in (restoreEntry, above) and the guest goes
     back out to the menu. While changes stand unsaved, the
     browser's standard leave-ask stands armed for the browser's
     own roads, which cannot carry the page's words; and on an
     actual departure by such a road, the pagehide road writes the
     same reset, so leaving without saving means the same No. */
  var askEl = null;
  function escHtml(s) {
    return String(s === undefined || s === null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function pickName(id) { var s = stopById(id); return s && s.name ? s.name : id; }
  function menuUrl() {
    var back = document.querySelector("a.menu-back");
    if (back && back.href) return back.href;
    return JOURNAL_MENU_URL;
  }
  function openExitAsk() {
    if (askEl) return;
    var days = changedDays();
    if (!days.length) return;
    var names = days.map(function (d) { return dayTitle(d); });
    var h = '<div class="mh-exit-box" role="dialog" aria-modal="true" aria-label="Save these places">';
    h += '<p class="mh-exit-q">Save these places to ' + escHtml(names.join(" and ")) + "?</p>";
    days.forEach(function (d) {
      if (days.length > 1) h += '<p class="mh-exit-day">' + escHtml(dayTitle(d)) + "</p>";
      var items = inBookOrder(picksOfDay(d));
      if (!items.length) h += '<p class="mh-exit-item mh-exit-none">No places stand on this day now.</p>';
      items.forEach(function (p) { h += '<p class="mh-exit-item">' + escHtml(pickName(p.id)) + "</p>"; });
    });
    h += '<div class="mh-exit-btns"><button type="button" class="mh-exit-yes" data-mh-exit="yes">Yes</button>' +
      '<button type="button" class="mh-exit-no" data-mh-exit="no">No</button></div></div>';
    askEl = document.createElement("div");
    askEl.className = "mh-exit-ask";
    askEl.innerHTML = h;
    document.body.appendChild(askEl);
  }
  function closeExitAsk() {
    if (askEl && askEl.parentNode) askEl.parentNode.removeChild(askEl);
    askEl = null;
  }
  function answerYes() {
    var marks = loadSavedDays();
    changedDays().forEach(function (d) {
      marks[String(d)] = { date: dayDateISO(d), picks: picksOfDay(d).map(function (p) { return p.id; }) };
    });
    saveSavedDays(marks);
    takeEntry();
    closeExitAsk();
    window.location.href = menuUrl();
  }
  function answerNo() {
    restoreEntry();
    takeEntry();
    closeExitAsk();
    refreshChrome();
    window.location.href = menuUrl();
  }
  function exitAnchor(t) {
    while (t && t !== document) {
      if (t.tagName === "A" && t.classList &&
        (t.classList.contains("menu-back") || t.classList.contains("menu-back-foot") ||
          t.classList.contains("mh-strip-link"))) return t;
      t = t.parentNode;
    }
    return null;
  }
  function onExitClick(e) {
    if (discardEl) {
      /* the discard ask stands open: its own buttons answer it,
         and no tap anywhere else on the page goes through under it */
      var td = e.target || e.srcElement, actd = null;
      while (td && td !== document) {
        if (td.getAttribute && td.getAttribute("data-mh-discard")) { actd = td.getAttribute("data-mh-discard"); break; }
        td = td.parentNode;
      }
      e.preventDefault();
      e.stopPropagation();
      /* a tap under the standing ask that is not on its buttons —
         the release click of the press that opened it lands here,
         on the ask's own ground — spends the fired press, so its
         mark cannot outlive the ask and swallow a later tap */
      if (!actd) { lpFiredDay = -1; lpFiredAt = 0; }
      if (actd === "yes") discardLastDay();
      else if (actd === "no") closeDiscardAsk();
      return;
    }
    if (askEl) {
      /* the ask stands open: its own buttons answer it, and no tap
         anywhere else on the page goes through under it */
      var t = e.target || e.srcElement, act = null;
      while (t && t !== document) {
        if (t.getAttribute && t.getAttribute("data-mh-exit")) { act = t.getAttribute("data-mh-exit"); break; }
        t = t.parentNode;
      }
      e.preventDefault();
      e.stopPropagation();
      if (act === "yes") answerYes();
      else if (act === "no") answerNo();
      return;
    }
    if (!exitAnchor(e.target || e.srcElement)) return;
    if (!changedDays().length) return;
    e.preventDefault();
    e.stopPropagation();
    openExitAsk();
  }
  function onBeforeUnload(e) {
    if (changedDays().length) {
      e.preventDefault();
      try { e.returnValue = ""; } catch (err) {}
    }
  }
  /* A departure by the browser's own roads, with changes standing:
     the same No the ask's No gives — the day is restored to how it
     stood when the guest came in. This road fires only on an actual
     departure (a guest who answers the browser's ask by staying
     never reaches it), and after a Yes nothing stands changed, so
     it does nothing there. Where the browser gives the page no
     such chance, the picks stand as written — the named limit of
     the browser's roads. */
  function onPageHide() {
    if (!changedDays().length) return;
    restoreEntry();
    takeEntry();
  }

  /* ---------- removing a day: the long press (the Admin, 2026-12-13) ----------
     You always remove the last date first. A LONG PRESS on a day
     button is the only road to removing a day, and only the LAST
     day standing can be taken: its long press brings the page's
     own ask — "Discard Day 3?" — naming the destinations standing
     on it, which go with it. Yes takes the day away — its date,
     its picks, and its saved mark with it — and the day before
     becomes the last day. No changes nothing. A long press on any
     other day does nothing at all: no ask stands, and the click
     that follows the press is swallowed, so the press never also
     fires the day switch or the calendar. Discarding the one day
     standing clears its date (the arrival day with it) and its
     picks, and the bar returns to the fresh state — one empty
     Day 1 as the working day, no date standing — the state every
     page already reads as a visit not yet begun.

     THE FLAKY LONG PRESS (the Admin's walk, 2026-12-13 ~17:54
     MST; hunted and fixed in the same round). He discarded Day 3
     by a long press on its button; then a long press on Day 2 —
     the last day, and the picking day, the discard having set
     the picking day back to it — brought no ask: the calendar
     stood open instead, "as if I need to change Day 2's date."
     A tap on Day 1, a tap back to Day 2, and the same long press
     brought the ask. The cause stood in two places:
     (1) THE PRESS COULD LAND ON THE DATE'S OWN DOOR. The road
     armed only on an element carrying data-mh-day (a day
     button). The date's door — the button in the day line
     carrying the picking day's date — carries data-mh-daydate,
     and nothing above it carries data-mh-day, so a press
     landing on the door armed nothing at all; and the click on
     its release took the door's own branch in onDocClick and
     opened the calendar. The door stands in the very line that
     names the picking day — the line a guest aims at for that
     day — so the press that failed was the one on the picking
     day's own line, and the presses that worked were the ones
     that landed on the day buttons. His reading of it — a long
     press seems to need the day highlighted — is this same
     fault from the other side: the door stands only for the
     highlighted day.
     (2) THE BAR IS REBUILT WHOLE UNDER A PRESS. renderDayline
     writes the bar's innerHTML anew at every refresh, and
     refreshes land on their own schedule — the list of places
     finishing its read, a word from the Journal page standing
     in another tab (the storage listener), a pick taken. A
     rebuild landing mid-press destroyed the button the press
     stood on: on a touch screen the browser cancels such a
     press outright (pointercancel, which lpEnd obeyed by
     clearing the road's timer), and on any screen the
     release's click was retargeted to whatever then stood
     under the pointer — the bar changes height as the calendar
     opens or closes, so that could be the date's door, whose
     click opens the calendar — and the one swallow that kept
     a fired press's click from doing its own work stood only
     in the day-button branch, keyed to that same day, so a
     retargeted release escaped it entirely.
     THE FIX, in this section and at onDocClick's head: the
     door counts as the picking day for arming (lpTargetDay),
     so a press-and-hold on the last day brings the ask
     whether it lands on the day button or on the date
     standing beside it, and a press-and-hold landing on the
     door of any other day does nothing at all; while a press
     stands, the bar's rebuild waits and goes in when the
     press ends or its road fires (lpPressActive, in
     renderDayline), so the button under a press is never
     destroyed under it; and the click ending a fired press is
     swallowed at onDocClick's head wherever in the bar it
     lands, so no press on the bar ever opens the calendar —
     the calendar still opens only from the date's door,
     tapped plainly. */
  var discardEl = null;
  var lpTimer = null, lpDay = -1, lpFiredDay = -1, lpFiredAt = 0;
  var lpPressActive = false, lpRenderDeferred = false;
  function openDiscardAsk() {
    if (discardEl) return;
    var d = maxDay();
    var items = inBookOrder(picksOfDay(d));
    var h = '<div class="mh-discard-box" role="dialog" aria-modal="true" aria-label="Discard this day">';
    h += '<p class="mh-discard-q">Discard ' + escHtml(dayTitle(d)) + "?</p>";
    if (items.length) {
      h += '<p class="mh-discard-line">Its places go with it:</p>';
      items.forEach(function (p) { h += '<p class="mh-discard-item">' + escHtml(pickName(p.id)) + "</p>"; });
    }
    h += '<div class="mh-discard-btns"><button type="button" class="mh-discard-yes" data-mh-discard="yes">Yes</button>' +
      '<button type="button" class="mh-discard-no" data-mh-discard="no">No</button></div></div>';
    discardEl = document.createElement("div");
    discardEl.className = "mh-discard-ask";
    discardEl.innerHTML = h;
    document.body.appendChild(discardEl);
  }
  function closeDiscardAsk() {
    if (discardEl && discardEl.parentNode) discardEl.parentNode.removeChild(discardEl);
    discardEl = null;
  }
  function discardLastDay() {
    var d = maxDay();
    /* its picks go with it */
    memPicks = loadPicks().filter(function (p) { return p.day !== d; });
    savePicks();
    /* its date goes with it: the dates keeping loses its last place */
    if (dayDates.length > d) { dayDates.length = d; saveDayDates(); }
    /* the first day's date is the arrival day — it goes with it too */
    if (d === 0) {
      startISO = null;
      try { window.localStorage.removeItem(START_KEY); } catch (e) {}
    }
    /* its saved mark goes with it */
    var marks = loadSavedDays();
    if (marks[String(d)]) { delete marks[String(d)]; saveSavedDays(marks); }
    /* the picking day falls back to the day before, where one stands */
    if (getDay() >= d) setDay(d > 0 ? d - 1 : 0);
    calOpen = false;
    dayNote = "";
    /* the discard carried its own ask and its own Yes: the entry
       picture is re-taken, so leaving does not ask again over
       destinations the guest just confirmed gone */
    takeEntry();
    closeDiscardAsk();
    refreshChrome();
  }
  function lpTargetDay(t) {
    while (t && t !== document) {
      if (t.getAttribute) {
        /* the date's own door stands in the picking day's line
           and carries that day: a press landing on it is a press
           on the picking day (see THE FLAKY LONG PRESS, above) */
        if (t.getAttribute("data-mh-daydate") !== null && t.getAttribute("data-mh-daydate") !== undefined) return getDay();
        var v = t.getAttribute("data-mh-day");
        if (v !== null && v !== undefined) return v === "new" ? -1 : (parseInt(v, 10) || 0);
      }
      t = t.parentNode;
    }
    return -1;
  }
  function lpFlushRender() {
    if (!lpRenderDeferred) return;
    lpRenderDeferred = false;
    renderDayline();
  }
  function lpStart(e) {
    if (discardEl || askEl || lpTimer) return;
    var d = lpTargetDay(e.target || e.srcElement);
    if (d < 0) return;
    lpDay = d;
    /* the press stands: until it ends or its road fires, the
       bar is not rebuilt under it (renderDayline waits) */
    lpPressActive = true;
    lpTimer = window.setTimeout(lpFire, 550);
  }
  function lpFire() {
    lpTimer = null;
    lpFiredDay = lpDay;
    lpFiredAt = Date.now();
    var wasLast = lpDay === maxDay();
    /* the press's fate is settled, so the bar may be rebuilt
       again, and any rebuild that waited goes in now — the
       release click still to come is the press's own, and
       onDocClick swallows it wherever in the bar it lands */
    lpPressActive = false;
    lpFlushRender();
    if (wasLast) openDiscardAsk();
  }
  function lpEnd() {
    if (lpTimer) { window.clearTimeout(lpTimer); lpTimer = null; }
    if (lpPressActive) { lpPressActive = false; lpFlushRender(); }
  }
  function lpContext(e) {
    /* a long press on a touch screen also calls for the browser's
       own menu — on a day button that menu never stands */
    if (lpTargetDay(e.target || e.srcElement) >= 0) e.preventDefault();
  }

  /* ---------- the taps on the cards ---------- */
  function onDocClick(e) {
    var t = e.target || e.srcElement;
    /* the click that ends a fired long press is the press's
       own, not a tap: wherever in the bar it lands — the day
       button, the date's door, the bar itself after a rebuild —
       it does nothing. (Before this round the swallowing stood
       only in the day-button branch below, keyed to that same
       day, so a release landing anywhere else did that place's
       own work — on the door, it opened the calendar.) A click
       outside the bar is never this click, and never swallowed. */
    if (lpFiredAt && Date.now() - lpFiredAt < 1500) {
      var inBar = false, tp = t;
      while (tp && tp !== document) { if (tp === barEl) { inBar = true; break; } tp = tp.parentNode; }
      if (inBar) {
        lpFiredDay = -1;
        lpFiredAt = 0;
        e.preventDefault();
        return;
      }
    }
    while (t && t !== document) {
      if (t.getAttribute) {
        var nav = t.getAttribute("data-mh-calnav");
        if (nav !== null && nav !== undefined) {
          /* an arrow: the calendar turns to the month before or after */
          calViewM += parseInt(nav, 10) || 0;
          while (calViewM < 0) { calViewM += 12; calViewY--; }
          while (calViewM > 11) { calViewM -= 12; calViewY++; }
          renderDayline();
          e.preventDefault();
          return;
        }
        var calDate = t.getAttribute("data-mh-caldate");
        if (calDate) {
          /* a date tapped in the calendar: the pick runs through
             setDayDate; a pick that lands closes the calendar, a
             refused pick leaves it open with the note standing */
          if (setDayDate(calDay, calDate)) calOpen = false;
          refreshChrome();
          e.preventDefault();
          return;
        }
        var daydate = t.getAttribute("data-mh-daydate");
        if (daydate !== null && daydate !== undefined) {
          /* The date's own door: the date standing beside the day
             opens the calendar for the day the picks are going to —
             or closes it again on a second tap, the Journal page's
             standing way with its own date button. */
          if (calOpen && calDay === getDay()) { calOpen = false; renderDayline(); }
          else openCalendar(getDay());
          e.preventDefault();
          return;
        }
        var clearall = t.getAttribute("data-mh-clearall");
        if (clearall !== null && clearall !== undefined) {
          /* The Clear all tap (the Admin, 2026-12-14): one tap, no
             ask — every pick on every day comes off, and the guest
             starts all over. The days and their dates stand. */
          clearAllPicks();
          e.preventDefault();
          return;
        }
        var savevisit = t.getAttribute("data-mh-savevisit");
        if (savevisit !== null && savevisit !== undefined) {
          /* The save tap (2026-12-15): the visit's keeping goes up
             to the Hearth under its key, at the guest's own press —
             never on its own. The page does not leave; the exit
             save-ask is not this tap's road and does not stand. */
          saveVisit();
          e.preventDefault();
          return;
        }
        var day = t.getAttribute("data-mh-day");
        if (day !== null && day !== undefined) {
          if (day === "new") {
            /* Adding a day keeps the approved flow: the new day
               stands — its (empty) place written into the dates
               keeping, so the day stands whole from this moment —
               is highlighted, and its calendar opens for its date. */
            if (maxDay() + 1 < 5) {
              var nd = maxDay() + 1;
              while (dayDates.length <= nd) dayDates.push(null);
              saveDayDates();
              setDay(nd);
              refreshChrome();
              openCalendar(nd);
            }
          } else {
            /* A day button's one job: switch the picking day. No
               calendar opens, no day is added or taken away, no
               date changes — an open calendar closes, its day left,
               and a refusal note left standing for another day goes
               with it. */
            var dn = parseInt(day, 10) || 0;
            /* a click that belongs to a long press never reaches
               here: it stands swallowed at this road's head,
               wherever in the bar it lands */
            setDay(dn);
            calOpen = false;
            dayNote = "";
            refreshChrome();
          }
          e.preventDefault();
          return;
        }
        var id = t.getAttribute("data-mh-add");
        if (id) {
          /* the tap works on the day the guest stands on: it takes
             the place out of THIS day only, or adds it to this day —
             its standing on other days is untouched either way */
          if (hasPickOn(id, getDay())) removePick(id, getDay());
          else addPick(id, getDay());
          refreshChrome();
          e.preventDefault();
          return;
        }
      }
      t = t.parentNode;
    }
  }

  /* ---------- Trails and Finds: the tap goes into each card ---------- */
  function wireTrailsCards() {
    var root = document.getElementById("trails-root");
    if (!root || !record) return;
    var cards = root.querySelectorAll("article.card");
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      if (card.getAttribute("data-mh-wired")) continue;
      card.setAttribute("data-mh-wired", "1");
      var h3 = card.querySelector("h3");
      var body = card.querySelector(".cardbody");
      if (!h3 || !body) continue;
      var title = (h3.textContent || "").replace(/\s+/g, " ").replace(/\s*\([A-Z][0-9]+\)\s*$/, "").replace(/^\s+|\s+$/g, "");
      var tale = body.querySelector(".talebtn");
      /* Clay's placement (2026-12-12): the tap stands at the top right
         of the card, on the same row as the place name. The name and
         the tap (or the OHV taps, stacked) share one header row at
         the head of the card body — below the picture, never over it. */
      var head = document.createElement("div");
      head.className = "mh-cardhead";
      var stack = document.createElement("div");
      stack.className = "mh-addstack";
      head.appendChild(h3);
      head.appendChild(stack);
      body.insertBefore(head, body.firstChild);
      function insertTap(id, label) {
        var a = document.createElement("a");
        a.className = "mh-addbtn";
        a.setAttribute("data-mh-add", id);
        a.setAttribute("data-mh-label", label);
        a.setAttribute("href", TRIPS_URL);
        a.textContent = label;
        stack.appendChild(a);
        return a;
      }
      if (title === OHV_CARD_TITLE) {
        /* Three staging areas, one tap each — the guest picks one. */
        OHV_STOPS.forEach(function (o) { insertTap(o.id, "Add to my Journal \u2014 " + o.label); });
        continue;
      }
      var s = record.byNameTrails[title];
      if (!s) continue;
      if (isBarred(s)) {
        var p = document.createElement("p");
        p.className = "mh-noroad";
        p.textContent = "A town-wide list, held at many places all over town \u2014 not a stop upon a day's road.";
        if (tale) body.insertBefore(p, tale);
        else body.appendChild(p);
        continue;
      }
      insertTap(s.id, "Add to my Journal");
    }
    refreshAddButtons();
  }

  /* ---------- wiring ---------- */
  var obsTimer = null;
  function observe() {
    if (!("MutationObserver" in window)) return;
    var obs = new MutationObserver(function () {
      if (obsTimer) return;
      obsTimer = window.setTimeout(function () {
        obsTimer = null;
        wireTrailsCards();
        refreshAddButtons();
      }, 120);
    });
    if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  }
  function init() {
    injectChrome();
    if (barEl) {
      /* the picking pages only: the exit ask guards the roads out,
         and the snapshot names what stood when the guest came in */
      takeEntry();
      document.addEventListener("click", onExitClick, true);
      window.addEventListener("beforeunload", onBeforeUnload, false);
      window.addEventListener("pagehide", onPageHide, false);
      /* the long press on a day button (the discard road): a press
         is a pointer held down — the mouse roads stand beside the
         pointer roads for screens that speak only mouse */
      document.addEventListener("pointerdown", lpStart, false);
      document.addEventListener("mousedown", lpStart, false);
      document.addEventListener("pointerup", lpEnd, false);
      document.addEventListener("mouseup", lpEnd, false);
      document.addEventListener("pointercancel", lpEnd, false);
      document.addEventListener("contextmenu", lpContext, false);
    }
    document.addEventListener("click", onDocClick, false);
    try { window.addEventListener("storage", function (e) {
      if (e.key === PICKS_KEY) { memPicks = null; refreshChrome(); }
      if (e.key === DATES_KEY || e.key === START_KEY) { startISO = loadStartISO(); dayDates = loadDayDates(); refreshChrome(); }
    }, false); } catch (e) {}
    observe();
    fetchRecord();
    onReady(function () { wireTrailsCards(); refreshAddButtons(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, false);
  else init();

  window.MHJournalPicks = {
    dayName: dayName, loadPicks: loadPicks, savePicks: savePicks,
    getDay: getDay, setDay: setDay, addPick: addPick, removePick: removePick,
    hasPick: hasPick, hasPickOn: hasPickOn, onReady: onReady, mergeUrlPicks: mergeUrlPicks,
    tripsUrl: tripsUrl, encodePicks: encodePicks, decodePicks: decodePicks,
    refreshChrome: refreshChrome, stopById: stopById, isBarred: isBarred,
    setPicks: setPicks, clearPicks: clearPicks,
    dayDateWords: dayDateWords, dayDateISO: dayDateISO, setDayDate: setDayDate, dayTitle: dayTitle,
    maxDay: maxDay,
    changedDays: changedDays, savedDays: loadSavedDays, dayStandsSaved: dayStandsSaved
  };
})();
