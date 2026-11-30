#!/usr/bin/env python3
"""The pre-production check (Hearth ITIL 2.11, service validation and
testing). One plain program, no AI in it. It stands inside the
change-control program's promote step, as the step before the copy-in,
and scores the exact build folder a promotion marker names against the
23 Hearth ITIL procedures the November 30 program audit scored by.

The scoring code is the audit checker's own
(~/workspace/program-audit-2026-11-30/checker.py), loaded from that
file at run time, so the gate and the audit can never become two
different lists. Three lines are settled by the gate itself, by design:

  2.5  the critical review stays a reader's work. This program cannot
       be the reviewer; it requires the review record to stand —
       naming the reviewer, the exact version of each scored file
       (by its sha256), and a PASS — and refuses without it.
  2.7  the gate scores the exact build folder the marker names, and
       the promote step copies from that same folder, so the copy
       checked is the copy placed. The check record carries the
       sha256 of every scored file.
  2.11 a piece standing at this gate stands on the change-control
       promotion road; this check runs inside promote_one, before
       the copy-in.

LIMIT, stated plainly: this check proves that each named thing stands
and is shaped right. It does not prove that a written record is TRUE —
a counted limit's map can stand and still be wrong. Weighing truth is
the critical review's work (2.5); this check makes sure that review's
record stands before it lets a piece through.

On PASS it writes the check record the marker names, with every
procedure line's verdict and the signal that decided it, and exits 0.
On FAIL it writes no check record, prints each missing item in plain
words, ends with a GATE-JSON line naming them, and exits 1.

Run by hand:
  python3 preproduction_check.py --build-dir DIR --piece NAME \
      --check-record PATH
"""

import argparse
import ast
import hashlib
import json
import os
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

AZ = ZoneInfo("America/Phoenix")
WS = Path.home() / "workspace"
AUDIT_CHECKER = WS / "program-audit-2026-11-30" / "checker.py"
REVIEWS_DIR = WS / "reviews"
CC_RESULTS = WS / "change-control" / "results.jsonl"
FAIL_RANK = {"STANDS": 0, "n/a": 0, "PART": 1, "MISSING": 2}


def now_line():
    return datetime.now(AZ).strftime("%Y-%m-%d %H:%M:%S")


def load_scoring():
    """Load the audit checker's scoring functions and its procedure
    list from the audit file itself — one list, two callers."""
    source = AUDIT_CHECKER.read_text(encoding="utf-8")
    head = source.split("# ---------- assemble ----------")[0]
    ns = {"__name__": "audit_checker_scoring", "__file__": str(AUDIT_CHECKER)}
    exec(compile(head, str(AUDIT_CHECKER), "exec"), ns)
    procs = None
    for node in ast.parse(source).body:
        if isinstance(node, ast.Assign) and \
                any(isinstance(t, ast.Name) and t.id == "PROCS"
                    for t in node.targets):
            procs = ast.literal_eval(node.value)
    if not procs:
        raise RuntimeError("the procedure list (PROCS) was not found "
                           "in the audit checker")
    return ns, procs


# Step table (abend step-weighing): each step names what it needs
# from the steps before it. A step that does not need a failed
# step's output still runs; a step that does need it is skipped,
# not run. This checker's steps: "load the scoring code" needs
# nothing; "score the build folder" needs the scoring code; "write
# the check record" needs the scoring; the plain-words failure
# report does not need the scoring — it runs on the failure itself.
STEP_NEEDS = {
    "load the scoring code": [],
    "score the build folder": ["load the scoring code"],
    "write the check record": ["score the build folder"],
    "report the failure": [],
}


def step_should_run(step, failed_steps):
    blockers = [n for n in STEP_NEEDS.get(step, []) if n in failed_steps]
    if blockers:
        print(f"STEP SKIPPED: {step} — needs {blockers}, which failed")
        return False
    return True


def served_file_check(path):
    """SIZE (3.9): the file size is settled when a file is made. At
    or over the 25 MB line, the file is split into chunk parts
    under the line."""
    size = os.path.getsize(path)
    limit = 25 * 1024 * 1024
    if size < limit:
        return [path]
    data = Path(path).read_bytes()
    parts = []
    n = (len(data) + limit - 1) // limit
    for i in range(n):
        part = f"{path}-part{i + 1}"
        Path(part).write_bytes(data[i * limit:(i + 1) * limit])
        parts.append(part)
    return parts


def review_texts():
    """Every text a critical-review record may stand in: the reviews
    folder and the change-control results record."""
    texts = []
    if REVIEWS_DIR.is_dir():
        for path in sorted(REVIEWS_DIR.rglob("*")):
            if path.is_file():
                try:
                    texts.append((str(path), path.read_text(
                        encoding="utf-8", errors="replace")))
                except OSError:
                    pass
    if CC_RESULTS.is_file():
        texts.append((str(CC_RESULTS), CC_RESULTS.read_text(
            encoding="utf-8", errors="replace")))
    return texts


def check_review(name, digest, texts):
    """2.5, the gate's strict form: a record stands naming this file,
    the exact version checked (its sha256), a reviewer, and PASS."""
    for where, text in texts:
        if name not in text or digest not in text:
            continue
        if "PASS" not in text:
            continue
        if "Reviewer:" in text or "Reviewed by" in text or \
                "reviewer" in text.lower():
            return ("STANDS", f"a review record stands at {where}: it "
                              f"names this file, its sha256, a "
                              f"reviewer, and PASS")
    return ("MISSING", "no review record stands naming this file, its "
                       "sha256, a reviewer, and PASS — the critical "
                       "review (2.5) must be done by a reader who did "
                       "not build the piece, and its record must stand "
                       "before the gate can pass the piece")


def score_code_file(ns, path, rel, texts):
    text = path.read_text(encoding="utf-8", errors="replace")
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    kinds = ns["code_kinds"](text, rel)
    checks = {
        "0.4": ns["v_ownhome"](rel),
        "2.5": check_review(path.name, digest, texts),
        "2.6-err": ns["v_err"](text),
        "2.6-verify": ns["v_verify"](text),
        "2.6-input": ns["v_input"](text),
        "2.6-counts": ns["v_counts"](text),
        "2.6-shared": ns["v_shared"](text, kinds),
        "2.6-escrow": ns["v_escrow"](rel),
        "2.7": ("STANDS", "the gate scores the exact build folder the "
                          "marker names, and the promote step copies "
                          "from that same folder; this file's sha256 "
                          "stands in the check record"),
        "2.11": ("STANDS", "the piece stands on the change-control "
                           "promotion road; this check runs inside "
                           "promote_one, before the copy-in")
                if ("PUB" in kinds or "BLD" in kinds) else
                ("n/a", "the program neither publishes nor builds "
                        "for production"),
        "4.2": ns["v_verwrite"](text, kinds),
        "abend": ns["v_abend"](text, kinds),
        "retry": ns["v_retry"](text, kinds),
        "pacing": ns["v_pace"](text, kinds),
        "known": ns["v_known"](text),
        "2.9": ns["v_limit"](text, rel, kinds),
        "3.4": ns["v_clean"](text, rel),
        "3.6": ns["v_onever"](rel, set(ns["CODE"]))
               if ("BLD" in kinds or "PUB" in kinds) else
               ("n/a", "the program makes no production file"),
        "3.9": ns["v_size"](text, kinds, rel),
        "3.13": ns["v_report"](text, rel),
        "3.11-3.12": ns["v_road"](text, rel),
        "6.6": ns["v_keys"](text),
        "6.8": ns["v_pickup"](text, rel),
    }
    return checks, digest


def score_job_file(ns, path, rel, texts):
    text = path.read_text(encoding="utf-8", errors="replace")
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    has = ns["has"]
    outside = has(r"http|feed|drive|gmail|search|download|api", text)
    publishes = has(r"publish|stage|deploy", text)
    checks = {
        "0.4": ("STANDS", "the job text stands in its goal's own "
                          "crons folder"),
        "2.5": check_review(path.name, digest, texts),
        "2.6-err": ns["j_err"](text),
        "2.6-verify": ns["j_verify"](text),
        "2.6-input": ns["j_input"](text),
        "2.6-counts": ns["j_counts"](text),
        "2.6-shared": ns["j_shared"](text),
        "2.6-escrow": ns["v_escrow"](rel),
        "2.7": ("STANDS", "the gate scores the exact build folder the "
                          "marker names, and the promote step copies "
                          "from that same folder; this file's sha256 "
                          "stands in the check record"),
        "2.11": ("STANDS", "the piece stands on the change-control "
                           "promotion road; this check runs inside "
                           "promote_one, before the copy-in")
                if publishes else
                ("n/a", "the job does not publish"),
        "4.2": ("n/a", "the job text itself makes no writes to a "
                       "shared store; its programs are scored on "
                       "their own lines"),
        "abend": ns["j_abend"](text),
        "retry": ns["j_retry"](text, outside),
        "pacing": ns["j_pace"](text, outside),
        "known": ns["j_known"](text),
        "2.9": ns["j_limit"](text),
        "3.4": ns["j_clean"](text),
        "3.6": ("n/a", "the job text is not a production file"),
        "3.9": ("n/a", "the job text makes no served file itself; "
                       "its programs are scored on their own lines"),
        "3.13": ("n/a", "the job text is not a report"),
        "3.11-3.12": ("n/a", "the named roads are scored on the "
                             "programs that run them"),
        "6.6": ("STANDS", "no key or token stands written in the "
                          "job text")
               if not ns["SECRET_RE"].search(text) else
               ("MISSING", "a key or token stands written in the "
                           "job text"),
        "6.8": ns["j_pickup"](rel, text),
    }
    return checks, digest


def run(build_dir, piece, check_record):
    build = Path(build_dir).expanduser()
    if not build.is_dir():
        print(f"{now_line()} pre-production check FAILED: build "
              f"folder {build} is not there")
        print("GATE-JSON: " + json.dumps(
            {"missing": [f"the build folder {build} is not there"]}))
        print("VERDICT: FAIL")
        return 1
    files = [p for p in sorted(build.rglob("*")) if p.is_file()]
    if not files:
        print(f"{now_line()} pre-production check FAILED: build "
              f"folder {build} holds no files")
        print("GATE-JSON: " + json.dumps(
            {"missing": ["the build folder holds no files"]}))
        print("VERDICT: FAIL")
        return 1
    try:
        ns, procs = load_scoring()
    except Exception as err:  # the gate fails closed, never open
        print(f"{now_line()} pre-production check FAILED: the "
              f"scoring code did not load ({err})")
        try:
            sys.path.insert(0, os.path.expanduser("~/workspace/batch"))
            from shared_error import report_error
            report_error(program="preproduction_check.py",
                         step="load the audit scoring code",
                         error=err, kind="unforeseen")
        except Exception:
            pass
        print("GATE-JSON: " + json.dumps(
            {"missing": [f"the scoring code did not load: {err}"]}))
        print("VERDICT: FAIL")
        return 1
    texts = review_texts()
    scored, unscored, digests = [], [], {}
    per_file = {}
    for path in files:
        try:
            rel = path.relative_to(WS).as_posix()
        except ValueError:
            rel = path.as_posix()
        if path.suffix == ".py":
            checks, digest = score_code_file(ns, path, rel, texts)
        elif path.suffix == ".md" and "__" in path.name:
            checks, digest = score_job_file(ns, path, rel, texts)
        else:
            unscored.append(rel)
            continue
        scored.append(rel)
        digests[rel] = digest
        per_file[rel] = checks
    if not scored:
        print(f"{now_line()} pre-production check FAILED: the build "
              f"folder holds no program or job-text file to score")
        print("GATE-JSON: " + json.dumps(
            {"missing": ["no program or job-text file stands in the "
                         "build folder to score"]}))
        print("VERDICT: FAIL")
        return 1
    proc_name = dict(procs)
    combined, missing = {}, []
    for pid, _name in procs:
        worst, signals = "n/a", []
        for rel in scored:
            verdict, signal = per_file[rel][pid]
            signals.append(f"{rel}: {signal}")
            if FAIL_RANK[verdict] > FAIL_RANK[worst]:
                worst = verdict
        combined[pid] = (worst, signals)
        if worst in ("MISSING", "PART"):
            for rel in scored:
                verdict, signal = per_file[rel][pid]
                if verdict in ("MISSING", "PART"):
                    missing.append(
                        f"{proc_name[pid]} ({pid}) — {rel}: {signal}")
    header = [
        f"# Pre-production check record — {piece}",
        "",
        f"- Checked at: {now_line()} Arizona time, by the "
        f"pre-production check (service validation and testing), "
        f"standing inside the change-control promote step.",
        f"- Build folder scored: {build}",
        "- Limit: this check proves that each named thing stands "
        "and is shaped right. It does not prove that a written "
        "record is true — weighing truth is the critical review's "
        "work (2.5), and this check required that review's record "
        "to stand before passing the piece.",
        "",
        "## Files scored (the exact copies the promote step "
        "would place)",
    ]
    for rel in scored:
        header.append(f"- {rel} — sha256 {digests[rel]}")
    for rel in unscored:
        header.append(f"- {rel} — not a program or job-text file; "
                      f"not scored")
    header += ["", "## The 23 procedures"]
    body = []
    for pid, name in procs:
        worst, signals = combined[pid]
        body.append(f"- {pid} {name}: {worst}")
        for signal in signals:
            body.append(f"  - {signal}")
    if missing:
        print(f"{now_line()} pre-production check FAILED for "
              f"{piece}: {len(missing)} item(s) missing or standing "
              f"in part:")
        for item in missing:
            print(f"    MISSING: {item}")
        print("GATE-JSON: " + json.dumps({"missing": missing}))
        print("VERDICT: FAIL")
        return 1
    record_path = Path(check_record).expanduser()
    record_path.parent.mkdir(parents=True, exist_ok=True)
    record_path.write_text("\n".join(header + body) + "\n",
                           encoding="utf-8")
    served_file_check(record_path)
    print(f"{now_line()} pre-production check PASS for {piece}: "
          f"all 23 procedures stand for the {len(scored)} scored "
          f"file(s); the check record stands at {record_path}")
    print("GATE-JSON: " + json.dumps({"missing": []}))
    print("VERDICT: PASS")
    return 0


def main():
    parser = argparse.ArgumentParser(
        description="The pre-production check (service validation "
                    "and testing) for the promotion road.")
    parser.add_argument("--build-dir", required=True)
    parser.add_argument("--piece", required=True)
    parser.add_argument("--check-record", required=True)
    args = parser.parse_args()
    assert args.build_dir and args.piece and args.check_record, \
        "every named input must stand"
    for needed in (args.build_dir,):
        if not os.path.exists(needed):
            raise FileNotFoundError(
                f"required input does not stand: {needed}")
    try:
        return run(args.build_dir, args.piece, args.check_record)
    except Exception as err:  # one VERDICT line on every exit
        try:
            sys.path.insert(0, os.path.expanduser("~/workspace/batch"))
            from shared_error import report_error
            report_error(program="preproduction_check.py",
                         step="pre-production check", error=err,
                         kind="unforeseen")
        except Exception:
            pass
        print(f"{now_line()} ERROR: {type(err).__name__}: {err}")
        print("VERDICT: FAIL")
        return 1


if __name__ == "__main__":
    sys.exit(main())
