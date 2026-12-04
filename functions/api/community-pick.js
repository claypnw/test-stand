// The community report picks keeper — Cloudflare Pages Function.
//
// Serves /api/community-pick on the site that carries the Report on
// Muse AI Communities page (Clay's redesign, 2026-12-04):
//   POST { action, link, title, source, author, posted }
//        action is "watch" (a tap on a source item: move it to
//        Watching) or "remove" (a tap on a Watching item: take it
//        out of the whole report). Files the pick in the store and
//        answers { id, status: "waiting" }. The id is the page's
//        receipt number for the tap.
//   GET  ?id=<receipt>
//        -> { id, status, action, link } for that one pick, so the
//           page can show where the pick stands.
//
// The picks stand in the D1 database "community-report-picks",
// bound to the Pages project as PICKS_DB (one table, picks). The
// page's checkboxes are the only writers; Muggy's side
// (picks_watcher.py) reads the waiting rows, applies them to the
// standing watching and removed lists under
// ~/workspace/learning/community-check/, and writes the standing
// back. This function makes no outside calls — it only keeps the
// store.

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { "Content-Type": "application/json" },
  });
}

function clean(value, limit) {
  return String(value == null ? "" : value).slice(0, limit).trim();
}

export async function onRequest(context) {
  const { request, env } = context;
  const db = env.PICKS_DB;
  if (!db) {
    return json(
      { error: "The picks store is not tied to this site yet." },
      500
    );
  }
  try {
    if (request.method === "POST") {
      const body = await request.json();
      const action = ["watch", "remove"].includes(body.action)
        ? body.action
        : "";
      const link = clean(body.link, 1000);
      if (!action) {
        return json(
          { error: "That tap does not say watch or remove." },
          400
        );
      }
      if (!link) {
        return json(
          { error: "That tap carries no item address." },
          400
        );
      }
      const id = crypto.randomUUID();
      const createdAt = new Date().toISOString();
      await db
        .prepare(
          "INSERT INTO picks " +
            "(id, created_at, action, link, title, source, author, " +
            "posted, status) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'waiting')"
        )
        .bind(
          id,
          createdAt,
          action,
          link,
          clean(body.title, 500),
          clean(body.source, 120),
          clean(body.author, 200),
          clean(body.posted, 120)
        )
        .run();
      return json({ id: id, status: "waiting" });
    }
    if (request.method === "GET") {
      const id = new URL(request.url).searchParams.get("id") || "";
      if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) {
        return json({ error: "That receipt number is not one this page gives out." }, 400);
      }
      const row = await db
        .prepare(
          "SELECT id, status, action, link FROM picks WHERE id = ?"
        )
        .bind(id)
        .first();
      if (!row) {
        return json({ error: "No pick stands under that receipt number." }, 404);
      }
      return json(row);
    }
    return json({ error: "That way of asking is not one this page answers." }, 405);
  } catch (err) {
    return json({ error: "The store could not be reached. Try again in a moment." }, 500);
  }
}
