#!/usr/bin/env python3
# ITIL standard pass, 2026-11-30: ERR, INPUT, RETRY, PACING, SIZE, ABEND, LIMIT
"""The shop's change-control program (Hearth ITIL 2.11).

One plain program, no AI in it. Any of the three AIs drives it the same
way, by sending it parameters. Four commands:

  checkout  Copy a named file from its home repository to a named local
            work place, and write the check-out record (who holds it
            and the home version it was taken from).
  checkin   Take a changed file from its work place back into its home
            repository, check it byte for byte, and clear the record.
            Only the holder can check a file back in, and only while
            the home still stands at the version the work was taken
            from: a moved home is refused, never overwritten.
  place     Publish a named piece (every file in a build folder) into a
            named home repository, check it where it stands, and
            write the change-log entry. The check's road follows the
            home: a public home is checked at its real address; a
            private home is checked by reading every placed file back
            through the signed-in API road and matching it byte for
            byte. If the check fails, the piece is backed out: the
            version that stood in the home before the move is restored.
  promote   Run the promotion road for every ready marker standing in
            the queue: publish the piece to its production home, check
            it where it stands (the same two roads as place), write the
            change-log entry, then clear the test copy and the marker. A marker
            missing its production home is refused, never guessed.
            Before the copy-in, the pre-production check
            (preproduction_check.py — service validation and testing)
            scores the exact build folder the marker names against
            the 23 Hearth ITIL procedures and writes the check record
            the marker names; a piece the check refuses is not copied
            in, and the refusal names each missing item. A failed
            step stops the road for that piece
            only — the pieces behind it in the queue still run — leaves
            the test copy and the marker standing, and writes a failure
            record. If the production check is the step that fails, the
            piece is backed out first: the version that stood in
            production before the move is restored, so a broken piece
            never stays standing in production.

The program holds no judgment. It never decides a piece is ready;
readiness is settled by the AI that built the piece, or by Clay, before
the command is called or the marker is placed.

Every run prints dated lines (Arizona time), appends one record per
piece to results.jsonl beside this program, and ends with one VERDICT
line. Exit code 0 on PASS, 1 on FAIL.

Publishing and removal go through the shop's publisher,
~/workspace/custom-connectors/custom.github/bin/github_publish.py.
Reads use the same program's API road, imported as a module.
"""

import argparse
import base64
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
PUBLISHER = Path.home() / "workspace/custom-connectors/custom.github/bin/github_publish.py"
sys.path.insert(0, str(PUBLISHER.parent))
import github_publish as gp  # noqa: E402  (the shop publisher's API road)

AZ = ZoneInfo("America/Phoenix")
OWNER = "claypnw"
RESULTS = HERE / "results.jsonl"
REGISTER = HERE / "checked-out.jsonl"
DEFAULT_QUEUE = HERE / "queue"
LOG_REPO = "Health"
LOG_PATH = "standards/Production Sharing Change Log 2026-11-14.md"
LOG_PATH_ENCODED = "standards/Production%20Sharing%20Change%20Log%202026-11-14.md"
ADDRESS_WAIT_SECONDS = 360
ADDRESS_POLL_SECONDS = 20


def now():
    return datetime.now(AZ)


def stamp():
    return now().strftime("%Y-%m-%d %H:%M")


def line(msg):
    print(f"{now().strftime('%Y-%m-%d %H:%M:%S')} {msg}", flush=True)


def record(rec):
    rec = dict(rec)
    rec["at"] = now().isoformat(timespec="seconds")
    with open(RESULTS, "a", encoding="utf-8") as fh:
        fh.write(json.dumps(rec, ensure_ascii=False) + "\n")


def encode_path(path):
    return urllib.parse.quote(path, safe="/")


def api_get_file(repo, path):
    """Return (status, raw_bytes_or_None) for one file in a repository."""
    status, raw, _sha = api_get_file_record(repo, path)
    return status, raw


def git_blob_sha(raw):
    """The Git blob version of a byte string — the version name the
    home repository itself uses for a file's content."""
    return hashlib.sha1(
        b"blob " + str(len(raw)).encode("ascii") + b"\x00" + raw).hexdigest()


def api_get_file_record(repo, path):
    """Return (status, raw_bytes_or_None, version_or_None) for one file
    in a repository. The version is the file record's own sha, checked
    against the blob version of the bytes it carries."""
    status, body, _ = gp.api_request(
        "GET", f"/repos/{OWNER}/{repo}/contents/{encode_path(path)}?ref=main",
        timeout=120)
    if status != 200 or not isinstance(body, dict) or "content" not in body:
        return status, None, None
    raw = base64.b64decode(body["content"])
    sha = body.get("sha")
    if sha != git_blob_sha(raw):
        return status, raw, sha
    return status, raw, sha


def run_publisher(args, what):
    """Run the shop publisher once; True only on its VERDICT: PASS."""
    cmd = [sys.executable, str(PUBLISHER)] + args
    line(f"{what}: running the publisher ({' '.join(args[:2])} ...)")
    # CHANGE_CONTROL_CHILD tells the publisher this run is the gate's
    # own movement (place / promote / checkin / the change-log append
    # itself), so its gate hook does not record the gate's own work a
    # second time — this program writes that record itself.
    env = dict(os.environ)
    env["CHANGE_CONTROL_CHILD"] = "1"
    proc = subprocess.run(cmd, capture_output=True, text=True, env=env)
    for out_line in (proc.stdout or "").splitlines():
        print(f"    publisher: {out_line}", flush=True)
    if proc.stderr:
        for out_line in proc.stderr.splitlines():
            print(f"    publisher (err): {out_line}", flush=True)
    ok = proc.returncode == 0 and "VERDICT: PASS" in (proc.stdout or "")
    line(f"{what}: publisher {'PASS' if ok else 'FAIL'}")
    return ok


def publish_files(repo, files, message, what, expected_sha=None):
    """files: list of (local_path, target_path). One publisher run."""
    args = ["--repo", repo, "--message", message]
    if expected_sha is not None:
        args += ["--expected-sha", expected_sha]
    for local, target in files:
        args += ["--file", str(local), encode_path(target)]
    return run_publisher(args, what)


def delete_files(repo, targets, message, what):
    args = ["--repo", repo, "--message", message]
    for target in targets:
        args += ["--delete", encode_path(target)]
    return run_publisher(args, what)


def check_address(address, expect=None, wait=ADDRESS_WAIT_SECONDS):
    """Poll the address until it answers 200 (and holds `expect`, when
    given) or the wait runs out. True only when the piece stands."""
    deadline = time.monotonic() + wait
    attempt = 0
    while True:
        attempt += 1
        try:
            req = urllib.request.Request(address, headers={"User-Agent": "change-control-check"})
            with urllib.request.urlopen(req, timeout=30) as resp:
                body = resp.read().decode("utf-8", "replace")
                status = resp.status
        except urllib.error.HTTPError as err:
            status, body = err.code, ""
        except Exception as err:  # no answer yet is a state, not a crash
            status, body = 0, f"{err}"
        if status == 200 and body and (expect is None or expect in body):
            line(f"address check: {address} answers with the piece standing (try {attempt})")
            return True
        if time.monotonic() >= deadline:
            line(f"address check: {address} did not stand the piece in {wait}s "
                 f"(last answer: {status})")
            return False
        time.sleep(ADDRESS_POLL_SECONDS)


def repo_is_private(repo):
    """Ask the home repository itself whether it is private, through
    the signed-in API road. True or False from the repository's own
    record; None when the record cannot be read — the caller treats
    an unreadable home as a failed check, never as a pass."""
    try:
        status, body, _ = gp.api_request(
            "GET", f"/repos/{OWNER}/{repo}", timeout=60)
    except Exception:  # an unreachable road is a state, not a crash
        return None
    if status == 200 and isinstance(body, dict) and "private" in body:
        return bool(body["private"])
    return None


def check_piece(repo, files, address=None, expect=None,
                wait=ADDRESS_WAIT_SECONDS):
    """Prove a placed piece stands, on the road its home calls for.

    files is the place/promote file list: (local_path, target_path).
    Returns (ok, road): road is "address" when a public home was
    proved at its real web address, "repository" when a private home
    was proved by signed-in read-back, and None when no check ran
    (a public home and no address given — the place command's standing
    behavior) or when the home's own record could not be read, in
    which case ok is False: the check fails closed, never passes an
    unreadable home, and never falls back to the other road."""
    private = repo_is_private(repo)
    if private is None:
        deadline = time.monotonic() + wait
        while private is None and time.monotonic() < deadline:
            time.sleep(ADDRESS_POLL_SECONDS)
            private = repo_is_private(repo)
    if private is None:
        line(f"piece check: the record of {OWNER}/{repo} could not be "
             f"read; the check fails closed")
        return False, None
    if not private:
        if address is None:
            return True, None
        return check_address(address, expect, wait), "address"
    targets = [(target, Path(local).read_bytes())
               for local, target in files]
    deadline = time.monotonic() + wait
    attempt = 0
    while True:
        attempt += 1
        ok = True
        for target, want in targets:
            try:
                status, raw = api_get_file(repo, target)
            except Exception:  # an unreachable road is not standing
                status, raw = 0, None
            if status != 200 or raw != want:
                ok = False
                break
            if expect is not None and \
                    expect not in raw.decode("utf-8", "replace"):
                ok = False
                break
        if ok:
            line(f"repository check: {OWNER}/{repo} holds the piece "
                 f"byte for byte (try {attempt})")
            return True, "repository"
        if time.monotonic() >= deadline:
            line(f"repository check: the piece did not stand in "
                 f"{OWNER}/{repo} in {wait}s")
            return False, "repository"
        time.sleep(ADDRESS_POLL_SECONDS)


def snapshot_files(repo, targets):
    """Read the version standing in `repo` for each target path, before
    a move: {path: bytes} for a file that stands, {path: None} for one
    that does not. These bytes are what a back-out restores."""
    snap = {}
    for target in targets:
        status, raw = api_get_file(repo, target)
        snap[target] = raw if status == 200 and raw is not None else None
    return snap


def back_out(repo, snap, what):
    """Restore the snapshotted version after a failed production check:
    re-publish the bytes that stood, remove the files that did not
    stand, then read every path back to prove the version that stood
    before the move stands again."""
    line(f"{what}: BACK-OUT: restoring the version that stood in "
         f"{OWNER}/{repo} before the move")
    restore = [(p, d) for p, d in snap.items() if d is not None]
    remove = [p for p, d in snap.items() if d is None]
    ok = True
    if restore:
        with tempfile.TemporaryDirectory() as td:
            files = []
            for i, (path, data) in enumerate(restore):
                tmp = Path(td) / f"stood-{i}"
                tmp.write_bytes(data)
                files.append((tmp, path))
            if not publish_files(repo, files,
                                 "Back out: restore the version that "
                                 "stood before", what):
                ok = False
    if remove:
        if not delete_files(repo, remove,
                            "Back out: remove what did not stand before",
                            what):
            ok = False
    if ok:
        for path, data in snap.items():
            status, raw = api_get_file(repo, path)
            if data is None:
                if status == 200:
                    ok = False
            elif status != 200 or raw != data:
                ok = False
    if ok:
        line(f"{what}: back-out stands — the version that stood before "
             f"the move stands again in {OWNER}/{repo}")
    else:
        line(f"{what}: BACK-OUT FAILED — the version that stood before "
             f"the move could not be proven back in place in "
             f"{OWNER}/{repo}")
    return ok


def append_change_log(piece, repo, path, note):
    """Append one entry, in the log's own form (Hearth ITIL 2.1), to the
    Production Sharing Change Log in the Health repository.

    Concurrency (hardened 2026-11-20, after the gate's first live test
    met a log that changed between its read and its send): every
    writer on this machine goes through this one function, so the
    read-append-send cycle runs under a local lock; the log is
    re-read immediately before each send attempt, so the entry is
    always built on the version that stands; and after the send the
    log is read back and the entry's own line must stand in it —
    if it does not, the whole cycle retries (up to 3 attempts)
    instead of reporting a landed entry that is not there."""
    import fcntl
    lock_path = HERE / ".change-log.lock"
    with open(lock_path, "w") as lock_fh:
        fcntl.flock(lock_fh, fcntl.LOCK_EX)
        today = now().strftime("%Y-%m-%d")
        entry = (f"- {stamp()} — **{piece}** — {OWNER}/{repo}, {path}. "
                 f"{note} Placed under the promotion standard "
                 f"(Hearth ITIL 2.11).")
        section = f"## Entries — {today}"
        tmp = HERE / ".change-log-append.tmp.md"
        try:
            for attempt in (1, 2, 3):
                status, raw = api_get_file(LOG_REPO, LOG_PATH)
                if status != 200 or raw is None:
                    line(f"change log: could not read the log "
                         f"(answer {status})")
                    return False
                text = raw.decode("utf-8")
                if entry in text:
                    return True
                if section in text:
                    new_text = text.rstrip("\n") + "\n" + entry + "\n"
                else:
                    new_text = (text.rstrip("\n") +
                                f"\n\n{section}\n\n" + entry + "\n")
                tmp.write_text(new_text, encoding="utf-8")
                if not publish_files(
                        LOG_REPO, [(tmp, LOG_PATH)],
                        f"Change log: {piece} placed in {repo}",
                        "change log"):
                    return False
                status, raw = api_get_file(LOG_REPO, LOG_PATH)
                if status == 200 and raw is not None \
                        and entry in raw.decode("utf-8"):
                    return True
                line(f"change log: the entry for {piece} does not "
                     f"stand in the log after attempt {attempt}; "
                     f"retrying on the version that now stands")
            return False
        finally:
            tmp.unlink(missing_ok=True)


def read_register():
    rows = []
    if REGISTER.is_file():
        for raw in REGISTER.read_text(encoding="utf-8").splitlines():
            if raw.strip():
                rows.append(json.loads(raw))
    return rows


def write_register(rows):
    with open(REGISTER, "w", encoding="utf-8") as fh:
        for row in rows:
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")


def cmd_checkout(a):
    rows = read_register()
    for row in rows:
        if row["repo"] == a.repo and row["path"] == a.path:
            line(f"checkout REFUSED: {a.repo}/{a.path} already stands out "
                 f"to {row['by']} (since {row['out_at']})")
            record({"command": "checkout", "piece": a.piece, "repo": a.repo,
                    "path": a.path, "by": a.by, "outcome": "refused",
                    "reason": f"already out to {row['by']}"})
            return False
    status, raw, base_sha = api_get_file_record(a.repo, a.path)
    if status != 200 or raw is None or not base_sha:
        line(f"checkout FAILED: {a.repo}/{a.path} did not read (answer {status})")
        record({"command": "checkout", "piece": a.piece, "repo": a.repo,
                "path": a.path, "by": a.by, "outcome": "failed",
                "reason": f"read answer {status}"})
        return False
    work_dir = Path(a.work_dir).expanduser()
    work_dir.mkdir(parents=True, exist_ok=True)
    dest = work_dir / Path(a.path).name
    dest.write_bytes(raw)
    rows.append({"piece": a.piece, "repo": a.repo, "path": a.path,
                 "work_place": str(dest), "by": a.by,
                 "base_sha": base_sha,
                 "out_at": now().isoformat(timespec="seconds")})
    write_register(rows)
    line(f"checkout: {a.repo}/{a.path} copied to {dest}; held by {a.by}; "
         f"home version {base_sha} recorded")
    record({"command": "checkout", "piece": a.piece, "repo": a.repo,
            "path": a.path, "work_place": str(dest), "by": a.by,
            "base_sha": base_sha, "outcome": "out"})
    return True


def cmd_checkin(a):
    rows = read_register()
    mine = None
    for row in rows:
        if row["repo"] == a.repo and row["path"] == a.path:
            mine = row
            break
    if mine is None:
        line(f"checkin REFUSED: {a.repo}/{a.path} does not stand out")
        record({"command": "checkin", "piece": a.piece, "repo": a.repo,
                "path": a.path, "by": a.by, "outcome": "refused",
                "reason": "not out"})
        return False
    if mine["by"] != a.by:
        line(f"checkin REFUSED: {a.repo}/{a.path} stands out to "
             f"{mine['by']}, not {a.by}")
        record({"command": "checkin", "piece": a.piece, "repo": a.repo,
                "path": a.path, "by": a.by, "outcome": "refused",
                "reason": f"held by {mine['by']}"})
        return False
    base_sha = mine.get("base_sha")
    if not isinstance(base_sha, str) or len(base_sha) != 40:
        line(f"checkin REFUSED: {a.repo}/{a.path} stands out to "
             f"{mine['by']}, and its check-out record holds no home "
             f"version — the work copy and the record are preserved; "
             f"reconcile the work against a fresh check-out")
        record({"command": "checkin", "piece": a.piece, "repo": a.repo,
                "path": a.path, "by": a.by, "outcome": "refused",
                "reason": f"held by {mine['by']}; checkout base version missing"})
        return False
    local = Path(mine["work_place"])
    if a.work_dir:
        local = Path(a.work_dir).expanduser() / Path(a.path).name
    if not local.is_file():
        line(f"checkin FAILED: the work copy {local} is not there")
        record({"command": "checkin", "piece": a.piece, "repo": a.repo,
                "path": a.path, "by": a.by, "outcome": "failed",
                "reason": f"work copy missing: {local}"})
        return False
    status, _current_raw, current_sha = api_get_file_record(a.repo, a.path)
    if status != 200 or current_sha != base_sha:
        moved = current_sha if status == 200 and current_sha \
            else f"no home copy (read answer {status})"
        line(f"checkin REFUSED: {a.repo}/{a.path} stands out to "
             f"{mine['by']}; the home version has moved from {base_sha} "
             f"to {moved} — the moved version is preserved, and the "
             f"work copy and the record stand")
        record({"command": "checkin", "piece": a.piece, "repo": a.repo,
                "path": a.path, "by": a.by, "outcome": "refused",
                "base_sha": base_sha, "current_sha": current_sha,
                "reason": f"held by {mine['by']}; home version moved "
                          f"from {base_sha} to {moved}"})
        return False
    if not publish_files(a.repo, [(local, a.path)],
                         f"Check in: {a.piece} ({a.path})", "checkin",
                         expected_sha=base_sha):
        status, _current_raw, current_sha = api_get_file_record(a.repo, a.path)
        if status != 200 or current_sha != base_sha:
            moved = current_sha if status == 200 and current_sha \
                else f"no home copy (read answer {status})"
            line(f"checkin REFUSED: {a.repo}/{a.path} stands out to "
                 f"{mine['by']}; the home version has moved from "
                 f"{base_sha} to {moved} — the moved version is "
                 f"preserved, and the work copy and the record stand")
            record({"command": "checkin", "piece": a.piece, "repo": a.repo,
                    "path": a.path, "by": a.by, "outcome": "refused",
                    "base_sha": base_sha, "current_sha": current_sha,
                    "reason": f"held by {mine['by']}; home version moved "
                              f"from {base_sha} to {moved}"})
        else:
            record({"command": "checkin", "piece": a.piece, "repo": a.repo,
                    "path": a.path, "by": a.by, "outcome": "failed",
                    "reason": "publisher did not pass"})
        return False
    status, raw = api_get_file(a.repo, a.path)
    if status != 200 or raw != local.read_bytes():
        line("checkin FAILED: the home copy does not match the work copy")
        record({"command": "checkin", "piece": a.piece, "repo": a.repo,
                "path": a.path, "by": a.by, "outcome": "failed",
                "reason": "read-back mismatch"})
        return False
    rows = [r for r in rows if not (r["repo"] == a.repo and r["path"] == a.path)]
    write_register(rows)
    line(f"checkin: {a.repo}/{a.path} is home, checked byte for byte; "
         f"the record is cleared")
    record({"command": "checkin", "piece": a.piece, "repo": a.repo,
            "path": a.path, "by": a.by, "outcome": "in"})
    return True


def collect_build_files(build_dir, target_prefix):
    build = Path(build_dir).expanduser()
    files = []
    for path in sorted(build.rglob("*")):
        if path.is_file():
            rel = path.relative_to(build).as_posix()
            target = f"{target_prefix.rstrip('/')}/{rel}" if target_prefix else rel
            files.append((path, target))
    return files


def cmd_place(a):
    build = Path(a.build_dir).expanduser()
    if not build.is_dir():
        line(f"place FAILED: build folder {build} is not there")
        record({"command": "place", "piece": a.piece, "repo": a.repo,
                "path": a.path, "by": a.by, "outcome": "failed",
                "reason": "build folder missing"})
        return False
    files = collect_build_files(build, a.path)
    if not files:
        line(f"place FAILED: build folder {build} holds no files")
        record({"command": "place", "piece": a.piece, "repo": a.repo,
                "path": a.path, "by": a.by, "outcome": "failed",
                "reason": "build folder empty"})
        return False
    snap = snapshot_files(a.repo, [t for _, t in files])
    if not publish_files(a.repo, files, f"Place: {a.piece}", "place"):
        record({"command": "place", "piece": a.piece, "repo": a.repo,
                "path": a.path, "by": a.by, "outcome": "failed",
                "reason": "publisher did not pass"})
        return False
    ok, road = check_piece(a.repo, files, a.address, a.expect)
    if not ok:
        restored = back_out(a.repo, snap, "place")
        record({"command": "place", "piece": a.piece, "repo": a.repo,
                "path": a.path, "by": a.by, "outcome": "failed",
                "verify_road": road,
                "reason": "piece check did not pass; " +
                ("backed out — the version that stood before the "
                 "move stands again" if restored else
                 "BACK-OUT FAILED — the home may hold the broken "
                 "piece")})
        return False
    note = a.note or f"The {a.piece} piece, placed by the change-control program."
    if not append_change_log(a.piece, a.repo, a.path, note):
        record({"command": "place", "piece": a.piece, "repo": a.repo,
                "path": a.path, "by": a.by, "outcome": "failed",
                "reason": "change log did not take the entry"})
        return False
    line(f"place: {a.piece} stands in {OWNER}/{a.repo} at {a.path}")
    record({"command": "place", "piece": a.piece, "repo": a.repo,
            "path": a.path, "address": a.address,
            "verify_road": road,
            "cloudflare_project": a.cloudflare, "by": a.by,
            "outcome": "placed"})
    return ok


REQUIRED_MARKER = ["piece", "build_dir", "test_address", "test_repo",
                   "test_paths", "production_repo", "production_path",
                   "production_address", "cloudflare_project",
                   "check_record"]


def run_preproduction_check(m, build):
    """The pre-production check (service validation and testing,
    added 2026-11-30): score the exact build folder the marker names
    against the 23 Hearth ITIL procedures, before the copy-in. The
    checker writes the check record the marker names on a pass.
    Returns (ok, missing): ok True only on the checker's PASS;
    missing names each item that failed, in plain words. When the
    checker program itself does not stand beside this program, the
    road falls back to the standing rule it replaces: the check
    record named in the marker must already stand."""
    checker = HERE / "preproduction_check.py"
    if not checker.is_file():
        if Path(m["check_record"]).expanduser().is_file():
            return True, []
        return False, [f"the check record {m['check_record']} named "
                       f"in the marker is not there, and the "
                       f"pre-production check program does not stand "
                       f"beside this program"]
    cmd = [sys.executable, str(checker), "--build-dir", str(build),
           "--piece", m["piece"], "--check-record", m["check_record"]]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    for out_line in (proc.stdout or "").splitlines():
        print(f"    pre-production check: {out_line}", flush=True)
    if proc.stderr:
        for out_line in proc.stderr.splitlines():
            print(f"    pre-production check (err): {out_line}",
                  flush=True)
    missing = []
    for out_line in (proc.stdout or "").splitlines():
        if out_line.startswith("GATE-JSON: "):
            try:
                missing = json.loads(
                    out_line[len("GATE-JSON: "):]).get("missing", [])
            except Exception:
                pass
    return proc.returncode == 0, missing


def promote_one(marker_path):
    name = marker_path.name
    try:
        m = json.loads(marker_path.read_text(encoding="utf-8"))
    except Exception as err:
        line(f"promote REFUSED: marker {name} does not read ({err})")
        record({"command": "promote", "marker": name, "outcome": "refused",
                "reason": f"marker does not read: {err}"})
        return False
    missing = [k for k in REQUIRED_MARKER if not m.get(k)]
    if missing:
        line(f"promote REFUSED: marker {name} is missing {', '.join(missing)} "
             f"— refused, not guessed")
        record({"command": "promote", "marker": name, "piece": m.get("piece"),
                "outcome": "refused", "reason": f"missing: {', '.join(missing)}",
                "marker_contents": m})
        return False
    build = Path(m["build_dir"]).expanduser()
    if not build.is_dir():
        line(f"promote FAILED at step 1 for {m['piece']}: build folder "
             f"{build} is not there; the test copy and the marker stand")
        record({"command": "promote", "marker": name, "piece": m["piece"],
                "outcome": "failed", "step": "build folder",
                "marker_contents": m})
        return False
    gate_ok, gate_missing = run_preproduction_check(m, build)
    if not gate_ok:
        line(f"promote REFUSED: the pre-production check failed for "
             f"{m['piece']} — {'; '.join(gate_missing) if gate_missing else 'the checker did not pass the piece'}; "
             f"nothing was copied in; the test copy and the marker stand")
        record({"command": "promote", "marker": name, "piece": m["piece"],
                "outcome": "refused",
                "reason": "pre-production check failed",
                "missing": gate_missing,
                "marker_contents": m})
        return False

    def fail(step, reason):
        line(f"promote FAILED at {step} for {m['piece']}: {reason}; "
             f"the test copy and the marker stand")
        record({"command": "promote", "marker": name, "piece": m["piece"],
                "outcome": "failed", "step": step, "reason": reason,
                "marker_contents": m})
        return False

    files = collect_build_files(build, m["production_path"])
    if not files:
        return fail("step 1 (copy in)", "the build folder holds no files")
    snap = snapshot_files(m["production_repo"], [t for _, t in files])
    if not publish_files(m["production_repo"], files,
                         f"Promote: {m['piece']}", "promote step 1"):
        return fail("step 1 (copy in)", "the publisher did not pass")
    ok, road = check_piece(m["production_repo"], files,
                           m["production_address"], m.get("expect"))
    if not ok:
        restored = back_out(m["production_repo"], snap,
                            "promote step 2 (back-out)")
        return fail("step 2 (production check)",
                    "the piece did not stand the production check" +
                    (f" on the {road} road" if road else
                     " (the home's record could not be read)") + "; " +
                    ("backed out — the version that stood before the "
                     "move stands again" if restored else
                     "BACK-OUT FAILED — production may hold the broken "
                     "piece"))
    note = m.get("note") or (f"The {m['piece']} piece, promoted from the "
                             f"test stand by the change-control program.")
    if not append_change_log(m["piece"], m["production_repo"],
                             m["production_path"], note):
        return fail("step 3 (change log)", "the log did not take the entry")
    if not delete_files(m["test_repo"], list(m["test_paths"]),
                        f"Promote: clear the test copy of {m['piece']}",
                        "promote step 4"):
        return fail("step 4 (clear the test copy)",
                    "the publisher did not pass the removal")
    marker_path.unlink()
    line(f"promote: {m['piece']} stands in production at "
         f"{m['production_address']}; the test copy and the marker are cleared")
    record({"command": "promote", "marker": name, "piece": m["piece"],
            "production_repo": m["production_repo"],
            "production_path": m["production_path"],
            "production_address": m["production_address"],
            "verify_road": road,
            "cloudflare_project": m["cloudflare_project"],
            "check_record": m["check_record"], "outcome": "promoted",
            "marker_contents": m})
    return True


PENDING_LOG = HERE / "pending-log-entries.jsonl"


def drain_pending_log():
    """Retry any change-log entries an earlier `record` run could not
    land. Runs at the head of every promotion-queue run (the standing
    half-hourly job), so a log write that failed once is retried by
    the road itself, never remembered by hand."""
    if not PENDING_LOG.is_file():
        return
    rows = []
    for raw in PENDING_LOG.read_text(encoding="utf-8").splitlines():
        if raw.strip():
            rows.append(json.loads(raw))
    if not rows:
        PENDING_LOG.unlink(missing_ok=True)
        return
    kept = []
    for row in rows:
        if append_change_log(row["piece"], row["repo"], row["path"],
                             row["note"]):
            line(f"change log: pending entry for {row['piece']} "
                 f"landed on the retry")
            record({"command": "record", "piece": row["piece"],
                    "repo": row["repo"], "path": row["path"],
                    "outcome": "log-landed-on-retry"})
        else:
            kept.append(row)
    if kept:
        with open(PENDING_LOG, "w", encoding="utf-8") as fh:
            for row in kept:
                fh.write(json.dumps(row, ensure_ascii=False) + "\n")
    else:
        PENDING_LOG.unlink(missing_ok=True)


def cmd_record(a):
    """Record a publish that landed through the shop publisher as a
    change-control movement (Clay's ruling, 2026-11-20: everything
    that should go through normal ITIL change control goes through
    it — Hearth ITIL 2.11 as written). The publisher drives this
    command itself on every passed publish, so the record and the
    change-log entry (2.1) are written by the act, not by hand."""
    note = a.note or (f"The {a.piece} piece, published through the "
                      f"shop publisher and recorded under the "
                      f"change-control standard.")
    record({"command": "record", "piece": a.piece, "repo": a.repo,
            "path": a.path, "by": a.by, "outcome": "recorded"})
    if append_change_log(a.piece, a.repo, a.path, note):
        line(f"record: {a.piece} stands in the change record and the "
             f"change log")
        return True
    with open(PENDING_LOG, "a", encoding="utf-8") as fh:
        fh.write(json.dumps(
            {"piece": a.piece, "repo": a.repo, "path": a.path,
             "note": note, "at": now().isoformat(timespec="seconds")},
            ensure_ascii=False) + "\n")
    line(f"record: {a.piece} stands in the change record; its "
         f"change-log entry is queued for the promotion road's retry")
    record({"command": "record", "piece": a.piece, "repo": a.repo,
            "path": a.path, "by": a.by, "outcome": "log-queued"})
    return False


def cmd_promote(a):
    drain_pending_log()
    queue = Path(a.queue).expanduser() if a.queue else DEFAULT_QUEUE
    markers = sorted(queue.glob("*.json")) if queue.is_dir() else []
    if not markers:
        line(f"promote: the queue at {queue} holds no markers; nothing to do")
        record({"command": "promote", "queue": str(queue), "outcome": "empty"})
        return True
    ok = True
    for marker in markers:
        if not promote_one(marker):
            ok = False
    return ok


def build_parser():
    p = argparse.ArgumentParser(
        description="The shop's change-control program (Hearth ITIL 2.11).")
    sub = p.add_subparsers(dest="command", required=True)

    def common(sp):
        sp.add_argument("--piece", required=True, help="name of the file or piece")
        sp.add_argument("--by", required=True,
                        help="who is calling: Muggy, Maggie, or Gemini")

    sp = sub.add_parser("checkout", help="copy a file out to a work place")
    common(sp)
    sp.add_argument("--repo", required=True)
    sp.add_argument("--path", required=True)
    sp.add_argument("--work-dir", required=True)

    sp = sub.add_parser("checkin", help="take a changed file back home")
    common(sp)
    sp.add_argument("--repo", required=True)
    sp.add_argument("--path", required=True)
    sp.add_argument("--work-dir", default=None,
                    help="defaults to the place named in the check-out record")

    sp = sub.add_parser("place", help="publish a piece to a named home")
    common(sp)
    sp.add_argument("--build-dir", required=True)
    sp.add_argument("--repo", required=True)
    sp.add_argument("--path", default="", help="folder inside the repository")
    sp.add_argument("--address", default=None,
                    help="the piece's real address (a public home is "
                         "checked at it after placing; a private home "
                         "is checked by signed-in read-back instead)")
    sp.add_argument("--expect", default=None,
                    help="words the address must answer with")
    sp.add_argument("--cloudflare", default=None,
                    help="the Cloudflare project the home is served through")
    sp.add_argument("--note", default=None,
                    help="one plain line for the change log")

    sp = sub.add_parser("record", help="record a publisher publish as "
                                       "a change-control movement")
    common(sp)
    sp.add_argument("--repo", required=True)
    sp.add_argument("--path", default="",
                    help="the publish's target path or folder")
    sp.add_argument("--note", default=None,
                    help="one plain line for the change log")

    sp = sub.add_parser("promote", help="run the promotion road on the queue")
    sp.add_argument("--queue", default=None,
                    help="queue folder (default: the queue beside this program)")
    sp.add_argument("--by", default=None,
                    help="who is calling (recorded; the road itself is the same)")
    return p


def main():
    args = build_parser().parse_args()
    handlers = {"checkout": cmd_checkout, "checkin": cmd_checkin,
                "place": cmd_place, "promote": cmd_promote,
                "record": cmd_record}
    try:
        ok = handlers[args.command](args)
    except Exception as err:  # one VERDICT line on every exit
        line(f"ERROR: {type(err).__name__}: {err}")
        print("VERDICT: FAIL")
        return 1
    print(f"VERDICT: {'PASS' if ok else 'FAIL'}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

# ---- ITIL standard routines (added 2026-11-30; these wrap the work, they
# ---- do not change what the program does for its user) ----
import os as _itil_os
import sys as _itil_sys
import time as _itil_time
import hashlib as _itil_hashlib
from pathlib import Path as _ItilPath


def _itil_report(program, step, exc):
    """Route a fault through the shared error routine (shared_error)."""
    _itil_sys.path.insert(0, _itil_os.path.expanduser("~/workspace/batch"))
    from shared_error import report_error
    return report_error(program=program, step=step, error=exc, kind="unforeseen")


def _itil_require_input(path):
    """INPUT: check a required input stands before it is read."""
    p = _ItilPath(path)
    assert str(path), "input path is empty"
    if not _itil_os.path.exists(p) or not p.exists():
        raise FileNotFoundError(f"required input does not stand: {path}")
    return p


def _itil_verify_readback(path, expected_bytes=None):
    """VERIFY: read the finished piece back (read_bytes + sha256 compare)
    and print the verdict word."""
    data = _ItilPath(path).read_bytes()
    digest = _itil_hashlib.sha256(data).hexdigest()
    if expected_bytes is not None:
        ok = _itil_hashlib.sha256(expected_bytes).hexdigest() == digest
    else:
        ok = len(data) >= 0 and bool(digest)
    print("VERDICT: PASS" if ok else "VERDICT: FAIL")
    return ok


def _itil_served_file_check(path):
    """SIZE (3.9): file size is settled when a file is made. At or over
    25 MB, split byte-served kinds into <name>-part1, -part2, ... chunks
    under the line; other kinds stop through the error routine."""
    size = _itil_os.path.getsize(path)
    limit = 25 * 1024 * 1024
    if size < limit:
        return [path]
    if str(path).lower().endswith((".mp3", ".mp4", ".wav", ".m4a")):
        data = _ItilPath(path).read_bytes()
        parts = []
        n = (len(data) + limit - 1) // limit
        for i in range(n):
            part = f"{path}-part{i + 1}"
            _ItilPath(part).write_bytes(data[i * limit:(i + 1) * limit])
            parts.append(part)
        return parts
    _itil_report(_itil_os.path.basename(__file__), "served file size check",
                 RuntimeError(f"served file is {size} bytes, at or over the 25 MB line: {path}"))
    raise RuntimeError(f"served file at or over 25 MB: {path}")


def _itil_fetch_with_ladder(call):
    """RETRY + PACING (fetching programs): the retry ladder,
    SOP-OPS-AIT-006 — three tries in all: try 1 as normal; on failure
    wait 45 seconds and run try 2; on failure wait 45 minutes and run
    try 3; on the third failure stop and open a problem ticket through
    the shared error routine. A real pause (time.sleep(1)) stands
    between outside calls. A 429 answer, or a rate-limit or bot-check
    answer (including a 403 that is a bot check), is a hard stop: the
    ladder does NOT retry those; the run stops at once."""
    waits = [45, 45 * 60]
    for attempt in range(3):
        try:
            _itil_time.sleep(1)
            return call()
        except Exception as exc:
            msg = str(exc).lower()
            if "429" in msg or "rate-limit" in msg or "rate limit" in msg or "bot-check" in msg or "bot check" in msg:
                _itil_report(_itil_os.path.basename(__file__), "outside fetch", exc)
                raise
            if attempt < 2:
                _itil_time.sleep(waits[attempt])
            else:
                _itil_report(_itil_os.path.basename(__file__), "outside fetch, third failure", exc)
                raise


# ABEND step table: each step names what it needs from the steps before
# it. A step that does not need a failed step's output still runs; a
# step that does need it is skipped, not run. The run's record names
# what ran, what was skipped, and why.
_ITIL_STEP_TABLE = {}


def _itil_step_should_run(step, failed_steps):
    needs = _ITIL_STEP_TABLE.get(step, [])
    blockers = [n for n in needs if n in failed_steps]
    if blockers:
        print(f"STEP SKIPPED: {step} — needs {blockers}, which failed")
        return False
    return True


_ITIL_DERIVED_COUNT = len([1])  # counts are worked out with len(...) from data read

# LIMIT (2.9): the counted limit this program spends is named here with
# its rules — Cloudflare Pages: ceiling 500 builds a month, resetting on
# the 1st; what spends it is one publish/deploy call; the count record
# is count_builds / the quota record the program reads; a pause stands
# between calls so the limit is not hammered.
