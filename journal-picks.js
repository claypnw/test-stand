/* Mogollon's Journal — the shared picking road (Stage 2, 2026-12-10).
   One trip list, shared by Trails and Finds and the Gilded Pages.
   The list lives only on this tablet, for this visit (localStorage,
   key mhJournalPicks) — it holds only the picked places, never the
   whole list of places. The list of places itself is read fresh from
   stop-points.json on the test stand every time a page opens, so no
   copy of it ever stands baked into a page.
   The trip list page (journal.html) reads the same store. A guest
   crossing from the Gilded Pages carries the picks in the trip-list
   link itself (?picks=...), because the two pages stand on different
   ground and cannot share the tablet's storage between them. */
(function () {
  var PICKS_KEY = "mhJournalPicks";
  var DAY_KEY = "mhJournalDay";
  var TRIPS_URL = "https://claypnw.github.io/test-stand/journal.html";
  var RECORD_REL = "stop-points.json";
  var RECORD_ABS = "https://claypnw.github.io/test-stand/stop-points.json";
  var DAYWORDS = ["One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten",
    "Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen","Twenty"];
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

  function dayName(i) { return "Day " + (DAYWORDS[i] || (i + 1)); }

  /* ---------- the tablet's own storage (guarded; a closed page loses nothing) ---------- */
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
     (key mhJournalDayDates, one YYYY-MM-DD per day, in day order),
     built from the arrival day when that keeping does not stand.
     Tapping a day button on a book page opens a calendar — the plain
     date picker — and the guest picks that day's date. Picking the
     first day's date is setting the arrival day. Picking a later
     day's date re-dates that day and every day after it, in order;
     a pick that would put a day before the day before it is refused
     in plain words and changes nothing. The two keepings are the
     Journal page's own, shared where the pages stand on the same
     ground; where they do not, this page keeps its own. */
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
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw || "") || !parseISO(raw)) raw = isoOf(new Date());
    return raw;
  }
  var startISO = loadStartISO();
  function loadDayDates() {
    var raw = lsGet(DATES_KEY), v = [];
    try { v = raw ? JSON.parse(raw) : []; } catch (e) { mhErrLog("reading the days' dates keeping", e, "the damaged keeping was read as not standing (empty) and the page went on; the dates are built from the arrival day"); v = []; }
    if (!v || v.length === undefined) v = [];
    if (v.some(function (s) { return !/^\d{4}-\d{2}-\d{2}$/.test(s || "") || !parseISO(s); })) v = [];
    return v;
  }
  var dayDates = loadDayDates();
  function saveDayDates() { lsSet(DATES_KEY, JSON.stringify(dayDates)); }
  function dayDateISO(i) {
    if (dayDates[i]) return dayDates[i];
    if (dayDates.length) return addDaysISO(dayDates[dayDates.length - 1], i - (dayDates.length - 1));
    return addDaysISO(startISO, i);
  }
  function ensureDayDates(n) {
    var changed = false;
    while (dayDates.length < n) { dayDates.push(dayDateISO(dayDates.length)); changed = true; }
    if (changed) saveDayDates();
  }
  function dayDateWords(i) {
    var d = parseISO(dayDateISO(i));
    return WEEKDAYS[d.getDay()] + ", " + MONTHS[d.getMonth()] + " " + d.getDate();
  }
  var dayNote = "";
  function setDayDate(i, iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "") || !parseISO(iso)) return false;
    /* the order is checked before anything is written, so a refused
       pick changes nothing at all — not even the keeping's shape */
    if (i > 0 && iso <= dayDateISO(i - 1)) {
      dayNote = "That date would put this day before the day before it, so nothing was changed \u2014 the days must stand in date order.";
      return false;
    }
    ensureDayDates(i + 1);
    for (var j = i; j < dayDates.length; j++) dayDates[j] = addDaysISO(iso, j - i);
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
      record = { hearth: data.hearth, byId: {}, byNameTrails: {} };
      (data.stops || []).forEach(function (s) {
        record.byId[s.id] = s;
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

  /* ---------- the picks ---------- */
  function hasPick(id) { return loadPicks().some(function (p) { return p.id === id; }); }
  function addPick(id, day) {
    var s = stopById(id);
    if (recordTried && record) {
      if (!s) return false;            /* no such stop stands in the record */
      if (isBarred(s)) return false;   /* it cannot stand upon a day's road */
    }
    var picks = loadPicks();
    if (s && s.pick_one) {
      /* A pick-one set: taking one staging area lifts the others out of every day. */
      for (var i = picks.length - 1; i >= 0; i--) {
        var os = stopById(picks[i].id);
        if (os && os.pick_one === s.pick_one && picks[i].id !== id) picks.splice(i, 1);
      }
    }
    if (!hasPick(id)) picks.push({ id: id, day: (day === undefined ? getDay() : day), ord: "?" });
    savePicks();
    refreshChrome();
    return true;
  }
  function removePick(id) {
    var picks = loadPicks();
    for (var i = picks.length - 1; i >= 0; i--) if (picks[i].id === id) picks.splice(i, 1);
    savePicks();
    refreshChrome();
  }
  /* Whole-list writes (the trip list page moves picks between days). */
  function setPicks(list) { memPicks = list || []; savePicks(); }
  function clearPicks() { memPicks = []; savePicks(); }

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
    var incoming = decodePicks(q), picks = loadPicks(), added = 0;
    incoming.forEach(function (p) {
      if (!p || !p.id) return;
      if (!hasPick(p.id)) { picks.push({ id: p.id, day: (p.day === undefined ? 0 : p.day), ord: (p.ord === undefined ? "?" : p.ord) }); added++; }
    });
    if (added) savePicks();
    try { window.history.replaceState(null, "", window.location.pathname + window.location.hash); } catch (e) {}
    return added;
  }

  /* ---------- the day line and the trip strip (the picking pages only) ---------- */
  var barEl = null, stripEl = null, stripLink = null;
  function maxDay() {
    var m = getDay();
    loadPicks().forEach(function (p) { if (p.day > m) m = p.day; });
    return m;
  }
  var calDay = 0, calOpen = false;
  function renderDayline() {
    if (!barEl) return;
    var cur = getDay(), top = maxDay(), h = "";
    h += '<span class="mh-dayline-text">Picks are going to <b>' + dayName(cur) + "</b> \u2014 " + dayDateWords(cur) + ".</span> ";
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
    h += "</span>";
    h += '<input type="date" class="mh-daycal" data-mh-daycal="1" value="' + dayDateISO(calDay) + '"' + (calOpen ? "" : " hidden") + ">";
    if (dayNote) h += ' <span class="mh-daynote">' + dayNote + "</span>";
    barEl.innerHTML = h;
  }
  /* Tapping a day button opens the calendar for that day — the plain
     date picker the page's own road can show. The pick runs through
     setDayDate when the guest chooses. */
  function openCalendar(i) {
    calDay = i; calOpen = true;
    renderDayline();
    var inp = barEl ? barEl.querySelector("[data-mh-daycal]") : null;
    if (inp) {
      try { if (inp.showPicker) inp.showPicker(); else inp.focus(); }
      catch (e) { try { inp.focus(); } catch (e2) {} }
    }
  }
  function renderStrip() {
    if (!stripEl) return;
    var picks = loadPicks(), cur = getDay(), today = 0;
    picks.forEach(function (p) { if (p.day === cur) today++; });
    var h = "";
    if (!picks.length) h += "<span>Nothing picked yet \u2014 tap \u201CAdd to my Journal\u201D on a card.</span>";
    else h += "<span><b>" + picks.length + (picks.length === 1 ? " stop" : " stops") + "</b> in thy Journal" +
      (today ? " \u2014 " + today + " going to " + dayName(cur) : "") + ".</span>";
    h += ' <a class="mh-strip-link" href="' + tripsUrl() + '">See thy trip list \u2192</a>';
    stripEl.innerHTML = h;
  }
  function refreshChrome() { renderDayline(); renderStrip(); refreshAddButtons(); }
  function refreshAddButtons() {
    var btns = document.querySelectorAll("[data-mh-add]");
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i], id = b.getAttribute("data-mh-add");
      var s = stopById(id);
      if (recordTried && record && (!s || isBarred(s))) { b.style.display = "none"; continue; }
      b.style.display = "";
      if (hasPick(id)) {
        b.textContent = "In thy Journal \u2713 \u2014 tap to take it out";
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
        ".mh-daycal{background:#171008;color:#efe3c2;border:1px solid #6b5320;border-radius:6px;padding:7px;font-size:15px;font-family:inherit;color-scheme:dark;margin:3px}" +
        ".mh-dayfull{color:#c9b18a;font-style:italic;margin:3px}" +
        ".mh-daynote{color:#ff8a80;font-style:italic}";
      (document.head || document.documentElement).appendChild(st);
    }
    if (!barEl) {
      barEl = document.createElement("div");
      barEl.className = "mh-dayline";
      barEl.setAttribute("role", "group");
      document.body.insertBefore(barEl, document.body.firstChild);
    }
    if (!stripEl) {
      stripEl = document.createElement("div");
      stripEl.className = "mh-strip";
      document.body.appendChild(stripEl);
    }
    refreshChrome();
  }

  /* ---------- the taps on the cards ---------- */
  function onDocClick(e) {
    var t = e.target || e.srcElement;
    while (t && t !== document) {
      if (t.getAttribute) {
        var day = t.getAttribute("data-mh-day");
        if (day !== null && day !== undefined) {
          /* a day tap sets the day the picks go to, and opens the
             calendar so the guest can pick that day's date */
          if (day === "new") {
            if (maxDay() + 1 < 5) {
              var nd = maxDay() + 1;
              setDay(nd);
              refreshChrome();
              openCalendar(nd);
            }
          } else {
            var dn = parseInt(day, 10) || 0;
            setDay(dn);
            refreshChrome();
            openCalendar(dn);
          }
          e.preventDefault();
          return;
        }
        var id = t.getAttribute("data-mh-add");
        if (id) {
          if (hasPick(id)) removePick(id);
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
      var title = (h3.textContent || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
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
    document.addEventListener("click", onDocClick, false);
    document.addEventListener("change", function (e) {
      var t = e.target || e.srcElement;
      if (t && t.getAttribute && t.getAttribute("data-mh-daycal")) {
        setDayDate(calDay, t.value);
        refreshChrome();
      }
    }, false);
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
    hasPick: hasPick, onReady: onReady, mergeUrlPicks: mergeUrlPicks,
    tripsUrl: tripsUrl, encodePicks: encodePicks, decodePicks: decodePicks,
    refreshChrome: refreshChrome, stopById: stopById, isBarred: isBarred,
    setPicks: setPicks, clearPicks: clearPicks,
    dayDateWords: dayDateWords, dayDateISO: dayDateISO, setDayDate: setDayDate
  };
})();
