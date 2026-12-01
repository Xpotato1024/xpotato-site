#!/usr/bin/env python3
"""Offline metadata check only. Input: JSON {repo, main, releases}, see runbook."""
import argparse
import json
from pathlib import Path

OLD = "Xpotato1024/xpotato-site"
NEW = "xpotato-site/xpotato-site"
REPOSITORY_ID = 1179212752
OLD_OWNER_ID = 190472511
NEW_OWNER_ID = 362107190


def check(before, after):
    old, new = before["repo"], after["repo"]
    results = {
        "old canonical name": old["full_name"] == OLD,
        "new canonical name": new["full_name"] == NEW,
        "same approved repository ID": type(old["id"]) is int
        and type(new["id"]) is int and old["id"] == new["id"] == REPOSITORY_ID,
        "approved old and new owner IDs": type(old["owner_id"]) is int
        and type(new["owner_id"]) is int
        and (old["owner_id"], new["owner_id"]) == (OLD_OWNER_ID, NEW_OWNER_ID),
        "same visibility": old["visibility"] == new["visibility"] and new["visibility"] in {"public", "private", "internal"},
        "same default branch (main)": old["default_branch"] == new["default_branch"] == "main",
        "same main SHA": before["main"]["sha"] == after["main"]["sha"]
        and len(after["main"]["sha"]) == 40 and all(c in "0123456789abcdef" for c in after["main"]["sha"]),
        "main protection unchanged": before["main"]["protected"] is True
        and after["main"]["protected"] is True,
        "prior releases and assets preserved": release_set(before["releases"]) <= release_set(after["releases"]),
    }
    return results


def release_set(records):
    if not isinstance(records, list):
        raise ValueError("releases must be an array, including when empty")
    return {(r["id"], r["tag_name"], tuple(sorted((a["id"], a["name"], a["size"]) for a in r["assets"]))) for r in records}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    args = parser.parse_args()
    try:
        result = check(json.loads(args.before.read_text()), json.loads(args.after.read_text()))
    except (KeyError, ValueError, TypeError, AttributeError, OSError) as error:
        parser.exit(2, f"INVALID RECEIPT: {error}\n")
    for label, passed in result.items():
        print(f"{'PASS' if passed else 'FAIL'} {label}")
    print("NOT CHECKED: effective org permissions/rules, CI/provenance, Cloudflare, CMS, Codex/skills")
    return int(not all(result.values()))


if __name__ == "__main__":
    raise SystemExit(main())
