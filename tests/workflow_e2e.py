"""End-to-end checks of v0.3 with local synthetic materials.

The directory chooser is replaced with Chromium's private, temporary origin
filesystem. All file I/O, KDF, encryption, downloads, imports and comparisons
are real. No real user directory, report, external request or server upload.
"""

import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FIX = ROOT / "fixtures"
BIN = Path(sys.argv[1]).resolve()
OUT = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else Path(tempfile.mkdtemp())
OUT.mkdir(exist_ok=True, parents=True)
errors, external = [], []


def test_workflow(url):
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=os.environ.get("BROWSER_BIN") or shutil.which("chromium"),
            headless=True,
        )
        ctx = browser.new_context(
            accept_downloads=True,
            viewport={"width": 1440, "height": 1020},
            locale="zh-CN",
        )

        def only_local(route):
            req = route.request
            if (req.method, req.url) in [("GET", url), ("HEAD", url + "alive")]:
                route.continue_()
            else:
                external.append(req.url)
                route.abort()

        ctx.route("**/*", only_local)
        page = ctx.new_page()
        page.set_default_timeout(8500)
        page.add_init_script(
            "window.showDirectoryPicker=async()=>navigator.storage.getDirectory()"
        )
        page.on("pageerror", lambda x: errors.append(str(x)))
        page.on(
            "console", lambda x: errors.append(x.text) if x.type == "error" else None
        )
        page.on("dialog", lambda d: d.accept())

        def act(k, arg=None, base="body"):
            selector = base + ' [data-act="' + k + '"]'
            if arg is not None:
                selector += '[data-arg="' + arg + '"]'
            page.locator(selector).first.click()

        def nav(k):
            act("nav", k, "aside")

        def shot(name, modal=False):
            page.screenshot(
                path=OUT / (name + ".jpg"),
                type="jpeg",
                quality=92,
                full_page=not modal,
                animations="disabled",
            )

        def fill(k, v):
            page.fill("#field-" + k, v)

        def submit(wait=True):
            page.locator('#dialog button[type="submit"]').click()
            if wait:
                page.wait_for_selector("#dialog", state="hidden")

        def bad(expected):
            submit(False)
            page.wait_for_selector("#form-error:not([hidden])")
            assert expected in page.inner_text("#form-error"), page.inner_text(
                "#form-error"
            )

        def download(action, name):
            with page.expect_download() as event:
                action()
            event.value.save_as(OUT / name)
            return (OUT / name).read_bytes()

        def open_case(path, condition):
            page.set_input_files("#load-case", path)
            page.wait_for_function(condition)

        def width(w, h=960):
            page.set_viewport_size({"width": w, "height": h})
            assert page.evaluate(
                "()=>[document.documentElement,document.querySelector('.modal-body')].filter(Boolean).every(e=>e.scrollWidth<=e.clientWidth+1)"
            ), (w, page.inner_text("h1"))

        try:
            page.goto(url)
            page.wait_for_selector(".dashboard")
            shot("overview")
            for screen in [
                "overview",
                "plan",
                "evidence",
                "checks",
                "trace",
                "follow",
                "report",
                "standards",
                "guide",
            ]:
                nav(screen)
                for w in [1440, 1160, 1024, 970, 845, 620, 480, 390, 320]:
                    width(w)
                width(1440, 1020)
            nav("trace")
            assert page.locator(".trace-row").count() == 10
            page.fill("#trace-search", "ｂｌ－０３")
            assert page.locator(".trace-row").count() == 1
            page.fill("#trace-search", "")
            page.select_option("#trace-kind", "fail")
            assert page.locator(".trace-row").count() == 1
            page.select_option("#trace-kind", "all")
            page.select_option("#trace-ref", "38674")
            assert page.locator(".trace-row").count() == 2
            page.select_option("#trace-ref", "")
            for key in ["subjects", "materials", "timeline", "matrix"]:
                act("trace-tab", key)
                width(320, 760)
                width(1440, 1020)
                if key == "timeline":
                    assert "BL-03/R1" in page.inner_text(".trace-panel")
            shot("trace")
            act("detail", "E-002", ".trace-panel")
            assert "配置基线" in page.inner_text("#dialog")
            act("close")
            ledger = download(lambda: act("trace-export"), "trace.xlsx")
            with zipfile.ZipFile(io.BytesIO(ledger)) as z:
                assert not z.testzip()
                assert (
                    len([k for k in z.namelist() if k.startswith("xl/worksheets/")])
                    == 5
                )
                for f in z.namelist():
                    ET.fromstring(z.read(f))
            print(
                "Search, matrix, chronology, workbook and 9 page layouts passed",
                flush=True,
            )
            nav("report")
            assert not page.locator("[data-act=deliver]").count()
            nav("evidence")
            act("sample-files")
            for name in [
                "baseline-policy.csv",
                "baseline-observed.csv",
                "coverage.csv",
            ]:
                assert (
                    download(lambda: act("csv-template", name), name)
                    == (FIX / name).read_bytes()
                )
            width(320, 760)
            width(1440, 1020)
            act("close")
            act("pair")
            for field, path in [
                ("policy", "baseline-policy.csv"),
                ("observed", "baseline-observed.csv"),
            ]:
                page.set_input_files("[name=" + field + "]", FIX / path)
            act("pair-preview")
            page.wait_for_selector("#pair-preview table")
            assert "偏差" in page.inner_text("#pair-preview")
            assert page.locator("#pair-preview tbody tr").count() == 4
            width(320, 760)
            width(1440, 1020)
            shot("baseline", True)
            baseline = download(lambda: act("pair-sheet"), "baseline.xlsx")
            with zipfile.ZipFile(io.BytesIO(baseline)) as z:
                assert (
                    "audit_retention_days"
                    in z.read("xl/worksheets/sheet1.xml").decode()
                )
            act("close")
            assert page.locator(".evidence-row").count() == 7
            act("backup")
            fill("password", "Temporary synthetic phrase 256!")
            fill("confirmPassword", "does not match")
            bad("不一致")
            fill("confirmPassword", "Temporary synthetic phrase 256!")
            submit()
            page.wait_for_selector("#backup-chip[data-state=saved]")
            act("tool", "1")
            page.set_input_files("#material", FIX / "coverage.csv")
            fill("title", "核查计划清单")
            fill("source", "演示用清单 V1")
            submit()
            page.wait_for_selector("#backup-chip[data-state=saved]")
            assert page.locator(".evidence-row").count() == 8
            entries = page.evaluate("""async()=>{const d=await navigator.storage.getDirectory(),items={};
              for await(const [name,handle] of d.entries())items[name]=await (await handle.getFile()).text();
              return items}""")
            assert len(entries) == 2
            for name, body in entries.items():
                assert (
                    name.endswith(".locked.eft.json")
                    and "青禾" not in body
                    and "Temporary" not in body
                )
                assert json.loads(body)["format"] == "envfreept.sealed/1"
            name, body = next(
                (n, b) for n, b in entries.items() if n.endswith("-B.locked.eft.json")
            )
            page.set_input_files(
                "#load-case",
                {"name": name, "mimeType": "application/json", "buffer": body.encode()},
            )
            fill("password", "Temporary synthetic phrase 256!")
            submit()
            assert page.locator("#backup-chip").get_attribute("data-state") == "idle"
            nav("evidence")
            assert page.locator(
                ".evidence-row"
            ).count() == 8 and "授权黑盒覆盖清单" in page.inner_text("main")
            act("detail", "E-008")
            act("correct-evidence")
            fill("reason", "核对索引号")
            bad("没有需要更正")
            fill("title", "已修正的材料代号")
            submit()
            assert "已修正的材料代号" in page.inner_text("main")
            print(
                "CSV preview, workbook, encrypted rotation, real readback and recovery passed",
                flush=True,
            )

            open_case(
                FIX / "demo-retest.eft.json",
                "()=>document.getElementById('round-selector')?.value==='1'",
            )
            nav("report")
            shot("reviewed")
            nav("evidence")
            act("detail", "E-001")
            assert not page.locator("[data-act=correct-evidence]").count()
            act("close")
            nav("report")
            act("deliver")
            files = sorted((FIX / "round-2").iterdir())
            page.set_input_files("[name=handoff]", files[:-1])
            bad("缺失 1")
            page.set_input_files("[name=handoff]", files)
            package = download(lambda: submit(False), "handoff.zip")
            page.wait_for_function(
                "()=>document.getElementById('dialog-title')?.textContent.includes('已生成')"
            )
            assert hashlib.sha256(package).hexdigest() in page.inner_text("#dialog")
            with zipfile.ZipFile(io.BytesIO(package)) as z:
                assert z.testzip() is None
                m = json.loads(z.read("manifest.json"))
                assert m["round"] == 2 and m["state"] == "ok" and m["demo"]
                for item in m["files"]:
                    assert (
                        hashlib.sha256(z.read(item["name"])).hexdigest()
                        == item["sha256"]
                    )
            cmd = [
                str(BIN),
                "--verify-handoff",
                str(OUT / "handoff.zip"),
                "--expect-sha256",
            ]
            assert (
                subprocess.run(
                    cmd + [hashlib.sha256(package).hexdigest()], capture_output=True
                ).returncode
                == 0
            )
            assert subprocess.run(cmd + ["0" * 64], capture_output=True).returncode != 0
            act("close")
            act("verify-delivery")
            page.set_input_files(
                "[name=handoff]",
                {
                    "name": "changed.zip",
                    "mimeType": "application/zip",
                    "buffer": package + b"a",
                },
            )
            bad("不一致")
            page.set_input_files("[name=handoff]", OUT / "handoff.zip")
            submit(False)
            page.wait_for_function(
                "()=>document.getElementById('dialog-title')?.textContent==='核对一致'"
            )
            assert hashlib.sha256(package).hexdigest() in page.inner_text("#dialog")
            width(390, 770)
            width(1440, 1020)
            shot("handoff", True)
            act("close")
            nav("trace")
            act("trace-tab", "timeline")
            assert "复测已关闭" in page.inner_text(".trace-panel")
            page.select_option("#round-selector", "0")
            act("trace-tab", "timeline")
            assert "复测已关闭" not in page.inner_text(".trace-panel")
            open_case(
                FIX / "demo-gaps.eft.json",
                "()=>document.querySelector('h1')?.textContent.includes('缺件演练')",
            )
            nav("trace")
            page.select_option("#trace-kind", "gap")
            assert page.locator(".trace-row").count() == 3
            shot("gaps")
            page.select_option("#trace-kind", "alert")
            assert page.locator(".trace-row").count() == 4
            act("request-sheet")
            assert page.input_value("#field-audience") == "minimal"
            requests = download(lambda: submit(), "requests.xlsx")
            with zipfile.ZipFile(io.BytesIO(requests)) as z:
                assert "BB-03" in z.read("xl/worksheets/sheet2.xml").decode()
                assert "E-004" in z.read("xl/worksheets/sheet3.xml").decode()
            assert "青禾".encode() not in requests
            act("request-sheet")
            page.select_option("#field-audience", "internal")
            assert "青禾".encode() in download(
                lambda: submit(), "requests-internal.xlsx"
            )
            nav("report")
            assert not page.locator("[data-act=deliver]").count()
            print(
                "Bundle verification, historical isolation, and gap control passed",
                flush=True,
            )
            assert not external and not errors, (errors, external)
            print("No external requests or application errors.", flush=True)
        except Exception:
            print(
                "Unexpected",
                external,
                errors,
                page.inner_text("body")[-750:],
                flush=True,
            )
            shot("error", True)
            raise
        finally:
            ctx.close()
            browser.close()


server = subprocess.Popen(
    [str(BIN), "--no-open"], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True
)
try:
    print(server.stdout.readline().strip(), flush=True)
    address = server.stdout.readline().strip()
    assert re.fullmatch(r"http://127\.0\.0\.1:\d+/[0-9a-f]{48}/", address)
    test_workflow(address)
finally:
    if server.poll() is None:
        server.terminate()
    server.wait(timeout=10)
