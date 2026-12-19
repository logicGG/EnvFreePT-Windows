"""Allowlist for the offline distribution. Never walk the caller's work tree."""

import hashlib
import os
import re
import subprocess
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
VERSION = re.search(
    r'^const version = "([0-9A-Za-z.-]+)"$',
    (ROOT / "main.go").read_text(encoding="utf-8"),
    re.M,
)[1]
PREFIX = "EnvFreePT-Web-" + VERSION
TARGETS = {"windows": "Windows", "darwin": "macOS", "linux": "Linux"}
ARCHES = {"amd64": "x64", "arm64": "ARM64"}
LAUNCH = {
    "windows": "EnvFreePT.exe",
    "linux": "EnvFreePT",
    "darwin": "EnvFreePT.app/Contents/MacOS/EnvFreePT",
}
SOURCE = PREFIX + "-source.zip"
PORTABLE = PREFIX + "-portable.zip"
EXAMPLES = PREFIX + "-examples.zip"
OUTPUTS = [
    "EnvFreePT.html",
    "EnvFreePT-Manual.html",
    "builds.json",
    SOURCE,
    PORTABLE,
    EXAMPLES,
] + [
    f"{PREFIX}-{label}-{cpu}.zip"
    for label in TARGETS.values()
    for cpu in ARCHES.values()
]
EXAMPLE_FILES = {
    f"{name}.{ext}"
    for name in ["first", "retest", "gaps"]
    for ext in ["html", "docx", "xlsx", "trace.xlsx", "summary.html"]
} | {
    "first.handoff.zip",
    "retest.handoff.zip",
    "gaps.requests.xlsx",
    "gaps.requests-internal.xlsx",
    "baseline.xlsx",
}
FLAGS = ["-buildvcs=false", "-trimpath"]
ENV = dict(
    os.environ,
    CGO_ENABLED="0",
    GOPROXY="off",
    GOTOOLCHAIN="local",
    GOWORK="off",
    GOENV="off",
    GOFLAGS="",
    GOAMD64="v1",
    GOARM64="v8.0",
    PYTHONUTF8="1",
    PYTHONDONTWRITEBYTECODE="1",
)
for key in ["GOOS", "GOARCH", "GOEXPERIMENT", "NODE_OPTIONS", "NODE_PATH"]:
    ENV.pop(key, None)


def require(value, message):
    if not value:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def run(*args, cwd=ROOT, **settings):
    subprocess.run(args, check=True, cwd=cwd, env={**ENV, **settings})


def get(*args, cwd=ROOT):
    return subprocess.check_output(
        args, text=True, encoding="utf-8", cwd=cwd, env=ENV
    ).strip()


def safe(name):
    path = PurePosixPath(name)
    return bool(
        re.fullmatch(r"[A-Za-z0-9._/-]+", name)
        and name == path.as_posix()
        and path.parts
        and not path.is_absolute()
        and ".." not in path.parts
    )


def source_bytes(root, name):
    require(
        safe(name) and not name.lower().endswith((".exe", ".zip", ".locked.eft.json")),
        f"Invalid distribution source: {name}",
    )
    p = root / name
    while p != root:
        require(not p.is_symlink(), f"Refusing linked path: {p}")
        p = p.parent
    p = root / name
    require(
        p.is_file() and p.stat().st_size <= 3 * 1024 * 1024,
        f"Missing or oversized source: {p}",
    )
    return p.read_bytes()


def parse_checksums(data):
    result = {}
    for line in data.decode("utf-8").splitlines():
        hexdigest, sep, path = line.partition("  ")
        require(
            sep
            and re.fullmatch(r"[0-9a-f]{64}", hexdigest)
            and safe(path)
            and path not in result,
            "Invalid or repeated checksum path",
        )
        result[path] = hexdigest
    return result


def inputs(root=ROOT):
    """An explicit closed list. Public examples additionally require known hashes."""
    public = {}
    source = {}
    group = None
    for name in source_bytes(root, "scripts/package-files.txt").decode().splitlines():
        name = name.strip()
        if not name or name.startswith("#"):
            continue
        if name in ["[public]", "[source]"]:
            group = name
            continue
        require(
            group
            and name not in public
            and name not in source
            and not name.startswith("fixtures/"),
            f"Misplaced or repeated file: {name}",
        )
        if group == "[public]":
            require(
                name.endswith(".md")
                or (name.startswith("docs/images/") and name.endswith(".jpg")),
                f"Invalid public file: {name}",
            )
            public[name] = source_bytes(root, name)
        else:
            source[name] = source_bytes(root, name)
    for name, checksum in parse_checksums(source["scripts/demo-files.sha256"]).items():
        require(name.startswith("fixtures/"), f"Unexpected fixture path: {name}")
        content = source_bytes(root, name)
        require(
            digest(content) == checksum,
            f"Unreviewed or modified teaching fixture: {name}",
        )
        public[name] = content
    return public, {**public, **source}


def checksums(files):
    return "".join(
        digest(data) + "  " + name + "\n" for name, data in sorted(files.items())
    ).encode()


def write_tree(folder, files):
    for name, data in files.items():
        require(safe(name), "Invalid path")
        dest = folder / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        with dest.open("xb") as f:
            f.write(data)
