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
  var ORDINALS = ["First","Second","Third","Fourth","Fifth","Sixth","Seventh","Eighth","Ninth","Tenth",
    "Eleventh","Twelfth","Thirteenth","Fourteenth","Fifteenth","Sixteenth","Seventeenth","Eighteenth","Nineteenth","Twentieth"];
  /* The one card whose stop was split into three: the Payson OHV project
     stands in the record as three staging areas, and the guest picks one. */
  var OHV_CARD_TITLE = "The Payson OHV Recreation Project \u2014 designated staging areas, and the rules of the ground";
  var OHV_STOPS = [
    { id: "trails-south-pine-ohv-staging-area", label: "South Pine staging area" },
    { id: "trails-mayfield-canyon-ohv-staging-area", label: "Mayfield Canyon staging area" },
    { id: "trails-jim-jones-ohv-staging-area", label: "Jim Jones staging area" }
  ];

  function dayName(i) { return "Day the " + (ORDINALS[i] || (i + 1)); }

  /* ---------- the tablet's own storage (guarded; a closed page loses nothing) ---------- */
  var memPicks = null, memDay = 0;
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function loadPicks() {
    if (memPicks) return memPicks;
    var raw = lsGet(PICKS_KEY), v = [];
    try { v = raw ? JSON.parse(raw) : []; } catch (e) { v = []; }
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

  /* ---------- the list of places, read fresh ---------- */
  var record = null, recordTried = false, readyFns = [];
  function onReady(fn) { if (recordTried) fn(record); else readyFns.push(fn); }
  function fetchRecord() {
    if (!window.fetch) { recordTried = true; fireReady(); return; }
    fetch(RECORD_REL, { cache: "default" }).then(function (r) {
      if (!r.ok) throw new Error("read failed");
      return r.json();
    }).catch(function () {
      return fetch(RECORD_ABS, { cache: "default" }).then(function (r) {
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
    }).catch(function () { recordTried = true; fireReady(); });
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
    try { var v = JSON.parse(b64decode(str)); return (v && v.length !== undefined) ? v : []; } catch (e) { return []; }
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
  function renderDayline() {
    if (!barEl) return;
    var cur = getDay(), top = maxDay(), h = "";
    h += '<span class="mh-dayline-text">Picks are going to <b>' + dayName(cur) + "</b>.</span> ";
    h += '<span class="mh-dayline-tabs">';
    for (var i = 0; i <= top; i++) {
      h += '<button type="button" class="mh-daytab' + (i === cur ? " on" : "") + '" data-mh-day="' + i + '">' + dayName(i) + "</button>";
    }
    h += '<button type="button" class="mh-daytab mh-addday" data-mh-day="new">+ Another day</button>';
    h += "</span>";
    barEl.innerHTML = h;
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
          if (day === "new") setDay(maxDay() + 1);
          else setDay(parseInt(day, 10) || 0);
          refreshChrome();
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
    try { window.addEventListener("storage", function (e) { if (e.key === PICKS_KEY) { memPicks = null; refreshChrome(); } }, false); } catch (e) {}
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
    setPicks: setPicks, clearPicks: clearPicks
  };
})();
