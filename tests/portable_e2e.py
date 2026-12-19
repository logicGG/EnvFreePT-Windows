"""Test the generated standalone HTML directly from disk and as an offline,
intercepted local origin. No network server is started.
"""

import hashlib
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
fixtures = root / "fixtures"
source = Path(sys.argv[1]).resolve()
portable = source.read_bytes()
assert portable.startswith(b"<!doctype html>") and b"EnvFreePT" in portable
work = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(tempfile.mkdtemp())
work.mkdir(exist_ok=True, parents=True)
address = "http://localhost/EnvFreePT.html"
errors, attempts, pages = [], [], []
profiles = {
    p.stem: json.loads(p.read_text(encoding="utf-8"))
    for p in (fixtures / "plans").glob("*.json")
}
assert len(profiles) == 10


def only_page(route):
    if route.request.url == address and route.request.method == "GET":
        pages.append(address)
        route.fulfill(
            status=200, content_type="text/html; charset=UTF-8", body=portable
        )
    else:
        attempts.append(route.request.url)
        route.abort()


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.environ.get("BROWSER_BIN") or shutil.which("chromium"),
        headless=True,
    )
    # Optional acceptance step for machines that permit local HTML.
    # Keep policy failures visible when this test is explicitly selected.
    if "--check-file-url" in sys.argv[3:]:
        disk = browser.new_context(offline=True, accept_downloads=True, locale="zh-CN")
        local = disk.new_page()
        local.on("pageerror", lambda e: errors.append(str(e)))

        def file_only(route):
            if route.request.url == source.as_uri():
                route.continue_()
            else:
                attempts.append(route.request.url)
                route.abort()

        disk.route("**/*", file_only)
        local.goto(source.as_uri())
        local.wait_for_selector(".dashboard", timeout=7000)
        assert local.url == source.as_uri() and local.evaluate(
            "!navigator.onLine && !!crypto.subtle"
        )
        assert "青禾" in local.inner_text("h1")
        local.set_input_files("#load-case", fixtures / "demo-gaps.eft.json")
        local.wait_for_function(
            "()=>document.querySelector('h1')?.textContent.includes('缺件演练')"
        )
        assert "证据不足" in local.inner_text(".outlook")
        assert not attempts and not errors
        disk.close()
        print("Direct file:// launch and import in offline Chromium passed", flush=True)
    else:
        print(
            "SKIP direct file URL (use --check-file-url on permitted endpoints)",
            flush=True,
        )
    ctx = browser.new_context(
        offline=True,
        accept_downloads=True,
        locale="zh-CN",
        viewport={"width": 1400, "height": 950},
    )
    ctx.route("**/*", only_page)
    page = ctx.new_page()
    page.set_default_timeout(6000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("dialog", lambda d: d.accept())

    def act(key, arg=None, base="body"):
        selector = base + ' [data-act="' + key + '"]'
        if arg is not None:
            selector += '[data-arg="' + arg + '"]'
        page.locator(selector).first.click()

    def nav(key):
        act("nav", key, "aside")

    def shot(name):
        page.screenshot(path=work / (name + ".png"), full_page=True)

    def fit():
        assert page.evaluate(
            """()=>[document.documentElement,document.querySelector('.modal-body')].filter(Boolean).every(x=>x.scrollWidth<=x.clientWidth+1)"""
        )

    try:
        page.goto(address)
        page.wait_for_selector(".dashboard")
        assert not page.evaluate("navigator.onLine")
        assert "青禾" in page.inner_text("h1") and "不符合" in page.inner_text(
            ".outlook"
        )
        before = len(pages)
        nav("plan")
        act("profiles")
        assert page.locator(".preset").count() == 10
        shot("profiles")
        page.locator(".preset details summary").first.click()
        for width in (970, 390, 320):
            page.set_viewport_size({"width": width, "height": 760})
            fit()
            if width == 390:
                shot("profiles-mobile")
        page.set_viewport_size({"width": 1400, "height": 950})
        act("close")
        for key, plan in sorted(profiles.items()):
            act("profiles")
            act("use-profile", key)
            assert page.input_value("#field-code") == ""
            for field in ("standards", "tracks"):
                assert set(
                    page.locator(
                        "#dialog input[name=" + field + "]:checked"
                    ).evaluate_all("(xs)=>xs.map(x=>x.value)")
                ) == set(plan[field])
            for name, value in dict(
                name="脱敏试填",
                code="TRIAL-01",
                version="2.4.0",
                env="验收区",
                assessor="甲",
                authority="试用-11",
                scope="虚构材料",
                exclusions="不含真实资料",
                basis="内部试验",
            ).items():
                page.locator("#field-" + name).fill(value)
            page.locator('#dialog button[type="submit"]').click()
            page.wait_for_selector("#dialog", state="hidden")
            assert "证据不足" in page.inner_text(".outlook")
            nav("checks")
            count = len(plan["extra"]) + sum(
                {"BL": 4, "BB": 3, "CR": 3, "PI": 2}[x] for x in plan["tracks"]
            )
            assert page.locator(".check-row").count() == count
            if key == "web-government":
                shot("government")
            nav("plan")
            with page.expect_download() as result:
                act("export-plan")
            assert (
                json.loads(Path(result.value.path()).read_text(encoding="utf-8"))
                == plan
            )
            print(key, count, "checks OK", flush=True)
        # Verify that the synthetic two-round case can be reviewed without a server.
        page.set_input_files("#load-case", fixtures / "demo-retest.eft.json")
        page.wait_for_selector("#round-selector")
        assert "本次范围内符合" in page.inner_text(".outlook")
        nav("follow")
        assert "复测已关闭" in page.inner_text("main")
        page.select_option("#round-selector", "0")
        nav("overview")
        assert "发现不符合项" in page.inner_text(".outlook")
        assert before == len(pages) == 1
        print(
            "Offline HTML SHA-256",
            hashlib.sha256(portable).hexdigest(),
            "errors",
            errors,
            "network attempts",
            attempts,
        )
        assert not attempts and not errors
    except Exception:
        print(
            "Unexpected errors",
            errors,
            attempts,
            "body",
            page.inner_text("body")[-700:],
        )
        shot("test-error")
        raise
    finally:
        ctx.close()
        browser.close()
