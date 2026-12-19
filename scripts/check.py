#!/usr/bin/env python3
"""Quality gate for the workbench, using synthetic materials only."""

import argparse
import json
import os
import re
import sys
import tempfile
from pathlib import Path

from manual import manual
from package_spec import FLAGS, ROOT, VERSION, get, inputs, require, run, write_tree
from verify_release import reports


def references(public, source):
    for name, data in source.items():
        if not name.endswith(".md"):
            continue
        text = data.decode("utf-8")
        for href in re.findall(r"!?\[[^]\n]*\]\(([^)]+)\)", text):
            if href.startswith(("https://", "#")):
                continue
            target = (ROOT / name).parent / href.split("#")[0]
            path = target.resolve().relative_to(ROOT).as_posix()
            require(
                path in (public if name in public else source)
                or any(
                    k.startswith(path + "/")
                    for k in (public if name in public else source)
                ),
                f"Unavailable bundled link: {name} -> {href}",
            )
    require(
        VERSION in source["README.md"].decode()
        and VERSION in source["CHANGELOG.md"].decode(),
        "Update version in README and changelog",
    )


def check(tmp, args):
    public, source = inputs()
    references(public, source)
    manual(public)
    tree = tmp / "source"
    write_tree(tree, source)

    def task(*cmd):
        run(*cmd, cwd=tree)

    def read(*cmd):
        return get(*cmd, cwd=tree)

    for folder in ("web", "tests", "scripts", "fixtures", "docs"):
        found = {
            p.relative_to(ROOT).as_posix()
            for p in (ROOT / folder).rglob("*")
            if p.is_file()
            and "__pycache__" not in p.parts
            and not p.name.startswith(".")
        }
        require(
            found == {n for n in source if n.startswith(folder + "/")},
            f"Unexpected files under {folder}. Review the allowlist before packaging.",
        )
    require(
        {p.name for p in ROOT.glob("*.go")}
        == {n for n in source if "/" not in n and n.endswith(".go")},
        "Unlisted Go file",
    )
    require(not read("gofmt", "-l", "."), "Run gofmt on modified Go files")
    task("go", "test", "-buildvcs=false", "-count=1", "./...")
    task("go", "vet", "-buildvcs=false", "./...")
    for f in sorted((tree / "tests").glob("*.test.cjs")):
        task("node", str(f))
    generated = tmp / "generated"
    task("node", "tests/sanity.cjs", generated)
    expected = {
        name
        for name in source
        if name.startswith(
            ("fixtures/plans/", "fixtures/round-", "fixtures/gaps/", "fixtures/demo-")
        )
    }
    fresh = {
        p.relative_to(generated).as_posix(): p.read_bytes()
        for p in generated.rglob("*")
        if p.is_file()
    }
    require(
        set(fresh) == expected
        and all(source[name] == data for name, data in fresh.items()),
        "Synthetic fixture regeneration changed the samples",
    )
    catalog = json.loads(
        read(
            "node",
            "-e",
            "const {STANDARDS,PROFILES}=require('./tests/runtime.cjs');console.log(JSON.stringify({STANDARDS,PROFILES}))",
        )
    )
    for s in catalog["STANDARDS"]:
        require(
            all(
                s[k] in public["docs/standards.md"].decode()
                for k in ("url", "number", "name", "effective")
            ),
            "Reference catalog differs from docs",
        )
    for profile in catalog["PROFILES"]:
        require(
            profile["key"] + ".json" in public["docs/profiles.md"].decode(),
            "Undocumented plan",
        )
    out = tmp / "reports"
    task("node", "tests/report.cjs", out)
    reports({p.name: p.read_bytes() for p in out.iterdir()})
    app = tmp / ("EnvFreePT.exe" if os.name == "nt" else "EnvFreePT")
    task("go", "build", *FLAGS, "-o", app, ".")
    for name in ["first", "retest"]:
        task(app, "--verify", "fixtures/demo-" + name + ".eft.json")
        task(app, "--verify-handoff", out / (name + ".handoff.zip"))
    page = tmp / "EnvFreePT.html"
    task(app, "--html", page)
    if args.browser:
        task(sys.executable, "tests/gui_e2e.py", app, tmp / "gui")
        task(sys.executable, "tests/workflow_e2e.py", app, tmp / "workflow")
        task(
            sys.executable,
            "tests/portable_e2e.py",
            page,
            tmp / "portable",
            *(["--check-file-url"] if args.check_file_url else []),
        )
    print("Core checks, documentation, regenerated fixtures, reports and CLI passed.")
    if not args.browser:
        print("SKIP browser acceptance. Enable using --browser.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--browser",
        action="store_true",
        help="Run Playwright / Chromium GUI acceptance",
    )
    parser.add_argument(
        "--check-file-url",
        action="store_true",
        help="Also test local file URLs where authorized",
    )
    args = parser.parse_args()
    if args.check_file_url:
        args.browser = True
    if not __debug__:
        parser.error("Do not disable Python assertions")
    with tempfile.TemporaryDirectory() as scratch:
        check(Path(scratch), args)
