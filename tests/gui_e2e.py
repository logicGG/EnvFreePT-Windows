"""End-to-end acceptance check against the actual Linux build with fictitious files only."""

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

APP = Path(__file__).resolve().parents[1]
FIX = APP / "fixtures"
BIN = Path(sys.argv[1]).resolve()
work = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else Path(tempfile.mkdtemp())
work.mkdir(exist_ok=True, parents=True)
browser = os.environ.get("BROWSER_BIN") or shutil.which("chromium")
srv = subprocess.Popen(
    [str(BIN), "--no-open"], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True
)


def run():
    print(srv.stdout.readline().strip(), flush=True)
    url = srv.stdout.readline().strip()
    assert re.fullmatch(r"http://127\.0\.0\.1:\d+/[0-9a-f]{48}/", url), url
    errors = []
    remote = []
    requests = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=browser, headless=True)
        ctx = br.new_context(
            accept_downloads=True,
            viewport={"width": 1350, "height": 920},
            locale="zh-CN",
        )

        def safe_local(req):
            u = req.request.url
            if u in (url, url + "alive") and req.request.method in ("GET", "HEAD"):
                requests.append(req.request.method)
                req.continue_()
            else:
                remote.append(u)
                req.abort()

        ctx.route("**/*", safe_local)
        page = ctx.new_page()
        page.on("pageerror", lambda x: errors.append(str(x)))
        page.on(
            "console", lambda x: errors.append(x.text) if x.type == "error" else None
        )
        page.on("dialog", lambda d: d.accept())
        page.set_default_timeout(6000)

        def act(key, arg=None, base="body"):
            sel = base + ' [data-act="' + key + '"]'
            if arg is not None:
                sel += '[data-arg="' + str(arg) + '"]'
            page.locator(sel).first.click()

        def nav(k):
            act("nav", k, "aside")

        def fill(k, x):
            page.locator("#field-" + k).fill(x)

        def sub(ok=True):
            page.locator('#dialog button[type="submit"]').click()
            if ok:
                try:
                    page.wait_for_selector("#dialog", state="hidden", timeout=2600)
                except Exception:
                    print(
                        "form failure",
                        page.inner_text("#form-error"),
                        page.evaluate(
                            "()=>[...document.querySelectorAll('#dialog :invalid')].map(x=>x.name)"
                        ),
                        flush=True,
                    )
                    raise
            else:
                page.wait_for_selector("#form-error:not([hidden])")

        def shot(k):
            page.screenshot(path=work / (k + ".png"), full_page=True)

        def output(action):
            with page.expect_download() as ev:
                act(action)
            return Path(ev.value.path()).read_bytes()

        def getfile(path):
            return {
                "name": Path(path).name,
                "mimeType": "application/octet-stream",
                "buffer": Path(path).read_bytes(),
            }

        def pick(k, f):
            with page.expect_file_chooser() as fc:
                act(k)
            fc.value.set_files(f)

        def upload(tool, path, title, valid=True):
            act("tool", tool)
            page.set_input_files("#material", path)
            fill("title", title)
            fill("source", "合成样例索引 / " + title)
            sub(valid)

        def select(eids):
            for eid in eids:
                page.locator('#dialog input[name="eids"][value="' + eid + '"]').check()

        def classify(item, eids, fail=False):
            act("decision", item)
            page.select_option("#field-result", "fail" if fail else "ok")
            select(eids)
            fill(
                "note",
                "模拟的检查记录，已核对范围和材料。"
                if not fail
                else "模拟项目目标为 180 天，导出记录只有 90 天。",
            )
            fill("basis", "内部约定 / " + item)
            if fail:
                fill("owner", "示例运维组")
                fill("due", "2026-12-22")
                fill("fix", "补充整改后的连续性材料，再核对。")
            sub()

        def no_overflow():
            assert page.evaluate(
                "()=>document.documentElement.scrollWidth<=window.innerWidth"
            )

        try:
            page.goto(url)
            page.wait_for_selector(".dashboard")
            assert "青禾" in page.inner_text("h1")
            nav("report")
            for k in ("docx", "xlsx"):
                data = output(k)
                with zipfile.ZipFile(io.BytesIO(data)) as z:
                    assert not z.testzip()
                    for f in z.namelist():
                        ET.fromstring(z.read(f))
            data = output("download-report").decode()
            assert "内部草稿" in data and "青禾" in data and "<script" not in data
            assert "青禾" not in output("redact").decode()
            nav("evidence")
            act("originals")
            page.set_input_files("#original-files", sorted((FIX / "round-1").iterdir()))
            page.wait_for_function(
                "()=>document.getElementById('batch-info').textContent.includes('匹配 7 / 7')"
            )
            with page.expect_download() as ev:
                sub()
            proof = json.loads(Path(ev.value.path()).read_text(encoding="utf-8"))
            assert proof["missing"] == 0 and proof["matched"] == 7
            nav("plan")
            template = output("export-plan")
            assert (
                "青禾" not in template.decode() and "evidence" not in template.decode()
            )
            print("1. Demo, Word, Excel, full HTML and redaction passed", flush=True)
            act("new")
            page.wait_for_selector("#dialog[open]")
            assert not page.input_value("#field-name")
            page.set_viewport_size({"width": 360, "height": 750})
            no_overflow()
            shot("new-mobile")
            act("close")
            page.set_viewport_size({"width": 1360, "height": 900})
            pick("from-plan", FIX / "web-plan.json")
            for k, x in dict(
                name="合成测评系统 A",
                code="SYNTH-07",
                version="2.4.0",
                env="验收区",
                assessor="复核甲",
                authority="样例-7",
                scope="受控资料",
                exclusions="不含实际生产数据",
                basis="单位批准方案",
                start="2026-10-12",
                end="2026-10-16",
            ).items():
                fill(k, x)
            shot("plan-modal")
            sub()
            assert page.inner_text(
                "h1"
            ) == "合成测评系统 A" and "暂不判定" in page.inner_text(".outlook")
            nav("checks")
            assert page.locator(".check-row").count() == 11
            act("decision", "BL-01")
            page.select_option("#field-result", "ok")
            fill("note", "只有结论，没有证据")
            sub(False)
            assert "关联" in page.inner_text("#form-error")
            act("close")
            nav("evidence")
            act("pair")
            page.set_input_files("[name=policy]", FIX / "baseline-policy.json")
            bad = (
                (FIX / "baseline-observed.json")
                .read_text(encoding="utf-8")
                .replace("2.4.0", "2.4.1")
            )
            page.set_input_files(
                "[name=observed]",
                {
                    "name": "invalid.json",
                    "mimeType": "application/json",
                    "buffer": bad.encode(),
                },
            )
            fill("policySource", "验收判据")
            fill("obsSource", "实测导出")
            sub(False)
            assert "版本" in page.inner_text("#form-error")
            page.set_input_files("[name=observed]", FIX / "baseline-observed.json")
            sub()
            assert page.locator(".evidence-row").count() == 2
            upload(1, FIX / "round-2/blackbox.json", "错版本材料", False)
            assert "版本" in page.inner_text("#form-error")
            act("close")
            upload(1, FIX / "round-1/blackbox.json", "黑盒记录")
            upload(2, FIX / "round-1/review.sarif", "代码记录")
            upload(3, FIX / "round-1/sbom.json", "组件记录")
            upload(4, FIX / "round-1/scope.txt", "范围确认")
            upload(4, FIX / "round-1/scope.txt", "文件重复", False)
            assert "相同" in page.inner_text("#form-error")
            act("close")
            assert page.locator(".evidence-row").count() == 6
            act("detail", "E-006")
            page.set_input_files("#rehash", FIX / "round-1/scope.txt")
            page.wait_for_selector("#hash-result.hash-good")
            page.set_input_files("#rehash", FIX / "round-2/scope.txt")
            page.wait_for_selector("#hash-result.hash-bad")
            act("close")
            shot("evidence-pending")
            print(
                "2. Plan template, scope, dual baseline, wrong version, typed imports, duplicate and rehash passed",
                flush=True,
            )
            nav("checks")
            for c in (
                "BL-01",
                "BL-02",
                "BL-03",
                "BL-04",
                "BB-01",
                "BB-02",
                "BB-03",
                "CR-01",
                "CR-02",
                "CR-03",
                "X-001",
            ):
                eids = (
                    ["E-002"]
                    if c == "BL-03"
                    else ["E-003"]
                    if c.startswith("BB-")
                    else ["E-005"]
                    if c == "CR-03"
                    else ["E-004", "E-006"]
                    if c.startswith("CR-")
                    else ["E-006"]
                )
                classify(c, eids, c == "BL-03")
            nav("report")
            assert "发现不符合项" in page.inner_text(".preview")
            act("review")
            fill("by", "复核甲")
            fill("note", "独立核对了示例。")
            page.check("#dialog [name=ack]")
            sub(False)
            assert "同名" in page.inner_text("#form-error")
            fill("by", "复核乙")
            sub()
            assert page.locator("[data-act=retest]").count() > 0
            act("save")
            fill("password", "Sample test key only 42!")
            fill("confirmPassword", "Sample test key only 42!")
            with page.expect_download() as ev:
                sub()
            locked = Path(ev.value.path()).read_bytes()
            assert (
                b"SYNTH-07" not in locked
                and json.loads(locked)["format"] == "envfreept.sealed/1"
            )
            pick(
                "open",
                {
                    "name": "test.locked.eft.json",
                    "mimeType": "application/json",
                    "buffer": locked,
                },
            )
            fill("password", "mismatched demo")
            sub(False)
            assert "口令" in page.inner_text("#form-error")
            fill("password", "Sample test key only 42!")
            sub()
            assert page.inner_text("h1") == "合成测评系统 A"
            nav("report")
            act("save")
            page.select_option("#field-saveType", "plain")
            with page.expect_download() as ev:
                sub()
            blob = Path(ev.value.path()).read_bytes()
            archive = json.loads(blob)
            state = json.loads(archive["payload"])
            assert not state["demo"] and len(state["rounds"][0]["decisions"]) == 11
            assert set(
                next(d for d in state["rounds"][0]["decisions"] if d["id"] == "BL-03")[
                    "eids"
                ]
            ) == {"E-001", "E-002"}
            assert (
                hashlib.sha256(archive["payload"].encode()).hexdigest()
                == archive["sha256"]
            )
            original = work / "verified.eft.json"
            original.write_bytes(blob)
            assert (
                subprocess.run(
                    [str(BIN), "--verify", str(original)], capture_output=True
                ).returncode
                == 0
            )
            tamper = work / "changed.eft.json"
            tamper.write_bytes(blob.replace(b"SYNTH-07", b"CHANGED1"))
            assert (
                subprocess.run(
                    [str(BIN), "--verify", str(tamper)], capture_output=True
                ).returncode
                != 0
            )
            pick("open", tamper)
            page.wait_for_function(
                "()=>document.getElementById('toast').textContent.includes('不匹配')"
            )
            assert "合成测评系统 A" in page.inner_text("main")
            act("retest")
            fill("version", "2.4.1")
            fill("authority", "样例-8")
            fill("start", "2026-11-02")
            fill("end", "2026-11-06")
            sub()
            assert "证据不足" in page.inner_text(".outlook")
            nav("evidence")
            upload(
                4,
                {**getfile(FIX / "round-1/scope.txt"), "name": "renamed-record.txt"},
                "上轮文件",
            )
            nav("checks")
            act("decision", "BL-03")
            page.select_option("#field-result", "ok")
            select(["E-001"])
            fill("note", "未提供新材料")
            fill("basis", "同一项目约定")
            sub(False)
            assert "新证据" in page.inner_text("#form-error")
            act("close")
            nav("evidence")
            upload(4, FIX / "round-2/scope.txt", "本轮补充")
            nav("checks")
            classify("BL-03", ["E-002"])
            nav("follow")
            assert "待复核关闭" in page.inner_text("main")
            page.select_option("#round-selector", "0")
            assert "本轮已复核锁定" in page.inner_text("main")
            pick("open", FIX / "demo-retest.eft.json")
            page.wait_for_function(
                "()=>document.querySelector('h1')?.textContent.includes('青禾')"
            )
            assert "本次范围内符合" in page.inner_text(".outlook")
            nav("follow")
            assert "复测已关闭" in page.inner_text("main")
            print(
                "3. Full recording, negative finding, independent review, archive tamper, locked history, retest and closure passed",
                flush=True,
            )
            print(
                "Browser requests",
                requests,
                "unexpected",
                remote,
                "errors",
                errors,
                flush=True,
            )
            assert not errors and not remote
        except Exception:
            print(
                "Unexpected",
                remote,
                errors,
                "body:",
                page.inner_text("body")[-700:],
                flush=True,
            )
            shot("error")
            raise
        finally:
            ctx.close()
            br.close()


try:
    run()
finally:
    if srv.poll() is None:
        srv.terminate()
    srv.wait(timeout=10)
