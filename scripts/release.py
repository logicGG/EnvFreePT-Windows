#!/usr/bin/env python3
"""Build release assets in an isolated allowlisted tree. Never uploads files."""

import json
import os
import plistlib
import sys
import tempfile
import zipfile
from pathlib import Path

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
    ROOT,
    SOURCE,
    TARGETS,
    VERSION,
    checksums,
    digest,
    get,
    inputs,
    require,
    run,
    write_tree,
)


def archive(dest, folder, files, program=None):
    with zipfile.ZipFile(dest, "x") as z:
        for name, content in sorted(files.items()):
            header = zipfile.ZipInfo(folder + "/" + name, (2026, 12, 19, 0, 0, 0))
            header.create_system = 3
            header.compress_type = zipfile.ZIP_DEFLATED
            header.external_attr = (0o100755 if name == program else 0o100644) << 16
            z.writestr(header, content, compresslevel=9)
    with zipfile.ZipFile(dest) as z:
        require(z.testzip() is None, f"Corrupt ZIP: {dest}")
        for name, content in files.items():
            path = folder + "/" + name
            mode = z.getinfo(path).external_attr >> 16 & 0o777
            require(
                z.read(path) == content
                and mode == (0o755 if name == program else 0o644),
                f"Invalid file: {path}",
            )


def bundle(dest, folder, files, program=None):
    archive(dest, folder, {**files, "SHA256SUMS.txt": checksums(files)}, program)


def notices(goroot):
    out = {}
    for file in ["LICENSE", "PATENTS"]:
        if (goroot / file).is_file():
            out["notices/Go-" + file + ".txt"] = (goroot / file).read_bytes()
        for sub in ["crypto", "net", "text", "sys"]:
            p = goroot / "src/vendor/golang.org/x" / sub / file
            if p.is_file():
                out["notices/Go-x-" + sub + "-" + file + ".txt"] = p.read_bytes()
    require("notices/Go-LICENSE.txt" in out, "Go copyright notice missing")
    return out


def mac_info():
    short = VERSION.split("-")[0]
    release = VERSION.split(".")[-1] if "-rc." in VERSION else "99"
    info = {
        "CFBundleName": "EnvFreePT",
        "CFBundleDisplayName": "EnvFreePT Web",
        "CFBundleIdentifier": "local.envfreept.workbench",
        "CFBundlePackageType": "APPL",
        "CFBundleExecutable": "EnvFreePT",
        "CFBundleShortVersionString": short,
        "CFBundleVersion": f"{int(short.split('.')[1]) + 100}.{short.split('.')[2]}.{release}",
        "LSUIElement": True,
        "NSHighResolutionCapable": True,
    }
    return {
        "EnvFreePT.app/Contents/Info.plist": plistlib.dumps(info),
        "EnvFreePT.app/Contents/PkgInfo": b"APPL????",
    }


def serialize(obj):
    return (json.dumps(obj, indent=2, ensure_ascii=False) + "\n").encode()


def build(out, tmp):
    public, all_files = inputs()
    tree = tmp / "source"
    write_tree(tree, all_files)
    version = get("go", "env", "GOVERSION", cwd=tree)
    goroot = Path(get("go", "env", "GOROOT", cwd=tree))
    host = (
        get("go", "env", "GOHOSTOS", cwd=tree),
        get("go", "env", "GOHOSTARCH", cwd=tree),
    )
    suffix = ".exe" if os.name == "nt" else ""
    inspector = tmp / ("inspect" + suffix)
    viewer = tmp / ("viewer" + suffix)
    run("go", "build", *FLAGS, "-o", inspector, "scripts/inspect.go", cwd=tree)
    run("go", "build", *FLAGS, "-o", viewer, ".", cwd=tree)
    require(get(viewer, "--version", cwd=tree) == VERSION, "Wrong application version")
    run(viewer, "--html", out / "EnvFreePT.html", cwd=tree)
    archive(out / SOURCE, "EnvFreePT-Workbench", all_files)
    handbook = manual(public)
    (out / "EnvFreePT-Manual.html").write_bytes(handbook)
    public["EnvFreePT-Manual.html"] = handbook

    generated = tmp / "examples"
    run("node", "tests/report.cjs", generated, cwd=tree)
    require(
        {p.name for p in generated.iterdir()} == EXAMPLE_FILES,
        "Unexpected example output",
    )
    examples = {n: (generated / n).read_bytes() for n in EXAMPLE_FILES}
    for name in ["first", "retest"]:
        run(
            viewer,
            "--verify-handoff",
            generated / (name + ".handoff.zip"),
            "--expect-sha256",
            digest(examples[name + ".handoff.zip"]),
            cwd=tree,
        )
    bundle(
        out / EXAMPLES,
        "EnvFreePT-Examples",
        {**public, **{"reports/" + k: v for k, v in examples.items()}},
    )
    shared = {**public, "EnvFreePT.html": (out / "EnvFreePT.html").read_bytes()}
    bundle(out / PORTABLE, "EnvFreePT-Portable", shared)
    shared.update(notices(goroot))
    matrix = []
    for target, label in TARGETS.items():
        for arch, cpu in ARCHES.items():
            filename = f"{PREFIX}-{label}-{cpu}.zip"
            binary = tmp / (
                target + "-" + arch + (".exe" if target == "windows" else "")
            )
            ldflags = "-s -w -buildid=" + (
                " -H=windowsgui" if target == "windows" else ""
            )
            run(
                "go",
                "build",
                *FLAGS,
                "-ldflags",
                ldflags,
                "-o",
                binary,
                ".",
                cwd=tree,
                GOOS=target,
                GOARCH=arch,
            )
            run(inspector, target, arch, binary, cwd=tree)
            if (target, arch) == host:
                run(binary, "--verify", "fixtures/demo-retest.eft.json", cwd=tree)
            launch = LAUNCH[target]
            files = {**shared, launch: binary.read_bytes()}
            if target == "darwin":
                files.update(mac_info())
            record = {
                "product": "EnvFreePT Web",
                "version": VERSION,
                "os": target,
                "arch": arch,
                "go": version,
                "cgo": False,
                "program": launch,
                "binarySHA256": digest(files[launch]),
                "portableSHA256": digest(files["EnvFreePT.html"]),
                "publisherSignature": False,
                "validation": "OS headers, architecture and Go metadata inspected. Test launch on the target machine.",
            }
            files["BUILD.json"] = serialize(record)
            bundle(out / filename, "EnvFreePT-" + label + "-" + cpu, files, launch)
            matrix.append(
                {
                    **record,
                    "archive": filename,
                    "archiveSHA256": digest((out / filename).read_bytes()),
                }
            )
    (out / "builds.json").write_bytes(serialize(matrix))
    require(
        set(OUTPUTS) == {p.name for p in out.iterdir()}, "Unexpected release output"
    )
    (out / "SHA256SUMS.txt").write_bytes(
        checksums({name: (out / name).read_bytes() for name in OUTPUTS})
    )


def main():
    dest = (
        Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "dist" / "release"
    )
    dest.mkdir(exist_ok=True, parents=True)
    require(
        not any(dest.iterdir()),
        "Choose a new or empty destination. Existing files will not be overwritten.",
    )
    with tempfile.TemporaryDirectory(dir=dest) as scratch:
        tmp = Path(scratch)
        staging = tmp / "assets"
        staging.mkdir()
        build(staging, tmp)
        run(sys.executable, "scripts/verify_release.py", staging)
        for name in [*OUTPUTS, "SHA256SUMS.txt"]:
            source = staging / name
            with (dest / name).open("xb") as f:
                f.write(source.read_bytes())
    print("Verified release assets at", dest)


if __name__ == "__main__":
    main()
