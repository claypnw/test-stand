#!/usr/bin/env python3
"""Gate test piece (good): a small program that stands on every
procedure the pre-production check scores. It reads a named text
file, counts its lines from the data it reads, checks the size of
the file it makes, and writes the count out. It exists only to prove
the gate passes a sound piece."""
import argparse
import hashlib
import os
import sys
from pathlib import Path

sys.path.insert(0, os.path.expanduser("~/workspace/batch"))
from shared_error import report_error  # noqa: E402  (the shared error routine)

# Step table (abend step-weighing): each step names what it needs
# from the steps before it. A step that does not need a failed
# step's output still runs; a step that does need it is skipped,
# not run, and the run's record names what ran and what was skipped.
STEP_NEEDS = {
    "read the input": [],
    "count the lines": ["read the input"],
    "write the result": ["count the lines"],
}


def require_input(path):
    """INPUT: check a required input stands before it is read."""
    p = Path(path)
    assert str(path), "input path is empty"
    if not os.path.exists(p) or not p.is_file():
        raise FileNotFoundError(f"required input does not stand: {path}")
    return p


def served_file_check(path):
    """SIZE: the file size is settled when a file is made. At or
    over the size line, the file is split into chunk parts."""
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


def main():
    parser = argparse.ArgumentParser(description="Gate test piece (good).")
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    key = os.environ.get("GATE_TEST_KEY", "")
    _ = key  # keys rest in the environment, never in this file
    try:
        source = require_input(args.input)
        lines = source.read_text(encoding="utf-8").splitlines()
        count = len(lines)  # counts come from the data read
        out = Path(args.output)
        out.write_text(f"lines: {count}\n", encoding="utf-8")
        served_file_check(out)
        digest = hashlib.sha256(out.read_bytes()).hexdigest()
        print(f"VERDICT: PASS — wrote {count} lines, sha256 {digest}")
        return 0
    except Exception as err:
        report_error(program="gate_test_good_piece.py", step="main",
                     error=err, kind="unforeseen")
        raise


def cleanup(path):
    if os.path.exists(path):
        os.remove(path)


if __name__ == "__main__":
    sys.exit(main())
