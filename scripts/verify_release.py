#!/usr/bin/env python3
"""Read-only structural and checksum checks for an already trusted local build.

No downloaded program or archive entry is executed or extracted. Hashes alone
do not identify the publisher. Compare against an independent trusted source.
"""

import io
import json
import os
import plistlib
import sys
import tempfile
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

from manual import manual
from package_spec import (
    ARCHES,
    EXAMPLE_FILES,
    EXAMPLES,
    FLAGS,
    LAUNCH,
    OUTPUTS,
    PORTABLE,
    PREFIX,
    SOURCE,
    TARGETS,
    VERSION,
    checksums,
    digest,
    inputs,
    parse_checksums,
    require,
    run,
    safe,
)


def members(stream, prefix="", executable=None):
    with zipfile.ZipFile(stream) as z:
        items = z.infolist()
        require(
            0 < len(items) <= 200 and sum(i.file_size for i in items) <= 64 << 20,
            "Unexpected ZIP expansion",
        )
        files = {}
        for item in items:
            require(
                item.filename.startswith(prefix) and not item.is_dir(),
                "Wrong ZIP root or directory",
            )
            name = item.filename[len(prefix) :]
            require(
                (safe(name) or (not prefix and name == "[Content_Types].xml"))
                and name not in files,
                "Unexpected ZIP path or duplicate name",
            )
            if prefix:
                mode = item.external_attr >> 16
                require(
                    mode == (0o100755 if name == executable else 0o100644),
                    f"Bad archive mode: {name}",
                )
                require(
                    item.date_time == (2026, 12, 19, 0, 0, 0),
                    "Variable archive timestamp",
                )
            files[name] = z.read(item)
    return files


def reports(files):
    require(set(files) == EXAMPLE_FILES, "Wrong report sample set")
    for name, data in files.items():
        if name.endswith(".html"):
            raw = data.decode("utf-8")
            require(
                "<script" not in raw.lower() and "EnvFreePT" in raw and "演示" in raw,
                "Invalid report",
            )
            if name.endswith(".summary.html"):
                require(
                    not any(
                        k in raw for k in ["青禾", "示例测评员", "WEB-DEMO", "WEB-GAP"]
                    ),
                    "Redaction failed",
                )
        elif name.endswith((".xlsx", ".docx")):
            parts = members(io.BytesIO(data))
            require(
                "[Content_Types].xml" in parts and "_rels/.rels" in parts,
                "Missing Office packaging data",
            )
            sheets = 0
            for path, body in parts.items():
                require(
                    path.endswith((".xml", ".rels")) and b"<!DOCTYPE" not in body,
                    "Unexpected document member",
                )
                root = ET.fromstring(body)
                for e in root.iter():
                    require(
                        e.get("TargetMode") != "External" and not e.tag.endswith("}f"),
                        "External link or formula",
                    )
                if path.startswith("xl/worksheets/"):
                    sheets += 1
            if name.endswith(".docx"):
                require("word/document.xml" in parts, "Missing Word document")
            else:
                count = (
                    2
                    if name == "baseline.xlsx"
                    else 3
                    if "requests" in name
                    else 5
                    if "trace" in name
                    else 7
                )
                require(sheets == count, f"Wrong sheet count: {name}")
        elif name.endswith(".handoff.zip"):
            parts = members(io.BytesIO(data))
            stem = name.split(".")[0]
            m = json.loads(parts["manifest.json"])
            require(
                m["demo"] is True and m["version"] == VERSION and len(m["files"]) == 4,
                "Invalid handoff",
            )
            require(
                set(parts)
                == {
                    "manifest.json",
                    "inventory.json",
                    "report.html",
                    "record.docx",
                    "ledger.xlsx",
                },
                "Unexpected handoff content",
            )
            for entry in m["files"]:
                data = parts[entry["name"]]
                require(
                    len(data) == entry["bytes"] and digest(data) == entry["sha256"],
                    "Handoff checksums differ",
                )
            for member, ext in [
                ("report.html", "html"),
                ("record.docx", "docx"),
                ("ledger.xlsx", "xlsx"),
            ]:
                require(
                    parts[member] == files[stem + "." + ext],
                    "Standalone and bundled reports differ",
                )
            inv = json.loads(parts["inventory.json"])
            require(
                inv["matched"] == 7 and inv["roundDigest"] == m["roundDigest"],
                "Wrong inventory",
            )
    require(
        "证据不足，暂不判定".encode() in files["gaps.html"],
        "Missing evidence was accepted",
    )
    require("发现不符合项".encode() in files["first.html"], "Initial deviation missing")
    require(
        "本次范围内符合".encode() in files["retest.html"], "Reviewed retest missing"
    )


def verify(folder):
    public, source = inputs()
    handbook = manual(public)
    require(
        (folder / "EnvFreePT-Manual.html").read_bytes() == handbook
        and b"<script" not in handbook.lower(),
        "Invalid offline manual",
    )
    public["EnvFreePT-Manual.html"] = handbook
    names = {p.name for p in folder.iterdir()}
    require(
        names == set(OUTPUTS) | {"SHA256SUMS.txt"},
        "Unexpected or missing file in release directory",
    )
    for p in folder.iterdir():
        require(
            not p.is_symlink() and p.is_file() and p.stat().st_size <= 64 << 20,
            "Invalid local release file",
        )
    listed = parse_checksums((folder / "SHA256SUMS.txt").read_bytes())
    require(set(listed) == set(OUTPUTS), "Invalid outer checksum list")
    for path, value in listed.items():
        require(
            digest((folder / path).read_bytes()) == value, f"SHA-256 mismatch: {path}"
        )
    require(
        members(folder / SOURCE, "EnvFreePT-Workbench/") == source,
        "Source archive differs from checked-out code",
    )
    html = (folder / "EnvFreePT.html").read_bytes()
    require(
        VERSION.encode() in html
        and html.count(b"<script>") == 1
        and b"@@VERSION@@" not in html,
        "Wrong viewer",
    )

    def bundle(name, root, program=None):
        files = members(folder / name, root + "/", program)
        index = files.pop("SHA256SUMS.txt")
        require(checksums(files) == index, "Inner checksums differ")
        for path, expected in public.items():
            require(files.pop(path) == expected, f"Public content mismatch: {path}")
        return files

    require(
        bundle(PORTABLE, "EnvFreePT-Portable") == {"EnvFreePT.html": html},
        "Wrong portable contents",
    )
    examples = bundle(EXAMPLES, "EnvFreePT-Examples")
    require(all(n.startswith("reports/") for n in examples), "Unexpected example path")
    reports({n.removeprefix("reports/"): v for n, v in examples.items()})
    matrix = json.loads((folder / "builds.json").read_bytes())
    require(len(matrix) == 6, "Wrong number of targets")
    byname = {row["archive"]: row for row in matrix}
    with tempfile.TemporaryDirectory() as scratch:
        inspector = Path(scratch) / ("inspect.exe" if os.name == "nt" else "inspect")
        run("go", "build", *FLAGS, "-o", inspector, "scripts/inspect.go")
        for target, label in TARGETS.items():
            for arch, cpu in ARCHES.items():
                name = f"{PREFIX}-{label}-{cpu}.zip"
                program = LAUNCH[target]
                files = bundle(name, f"EnvFreePT-{label}-{cpu}", program)
                require(files.pop("EnvFreePT.html") == html, "Portable viewer mismatch")
                binary = files.pop(program)
                info = json.loads(files.pop("BUILD.json"))
                require(
                    info["version"] == VERSION
                    and info["program"] == program
                    and info["cgo"] is False
                    and info["publisherSignature"] is False,
                    "Bad metadata",
                )
                require(
                    info["os"] == target
                    and info["arch"] == arch
                    and info["binarySHA256"] == digest(binary)
                    and info["portableSHA256"] == digest(html),
                    "Bad program hash",
                )
                require(
                    byname[name]
                    == {**info, "archive": name, "archiveSHA256": listed[name]},
                    "Build index mismatch",
                )
                if target == "darwin":
                    plist = plistlib.loads(
                        files.pop("EnvFreePT.app/Contents/Info.plist")
                    )
                    require(
                        plist["CFBundleExecutable"] == "EnvFreePT"
                        and plist["CFBundleShortVersionString"]
                        == VERSION.split("-")[0],
                        "Wrong Mac bundle info",
                    )
                    require(
                        files.pop("EnvFreePT.app/Contents/PkgInfo") == b"APPL????",
                        "Wrong Mac package",
                    )
                require(
                    "notices/Go-LICENSE.txt" in files
                    and all(
                        n.startswith("notices/Go-") and n.endswith(".txt")
                        for n in files
                    ),
                    "Missing notices or extra binary",
                )
                candidate = Path(scratch) / "program.data"
                candidate.write_bytes(binary)
                run(inspector, target, arch, candidate)
    print(
        "Six platforms, portable files, source, 20 examples and all checksums verified."
    )


if __name__ == "__main__":
    verify(Path(sys.argv[1]).resolve())
