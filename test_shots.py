#!/usr/bin/env python3
"""Play-test Dustline Grand Prix headlessly: serve game/, capture the four
kit shots plus the title screen and a short interactive drive, and report
any console/page errors. Screenshots land in screenshots/ as JPEG q80."""
import json
import subprocess
import sys
import time
from pathlib import Path

ENTRY = Path(__file__).resolve().parent
PORT = 8091
BASE = f"http://localhost:{PORT}"
SHOTS = json.loads((ENTRY / "shots.json").read_text())

server = subprocess.Popen(
    ["node", "serve.ts", "--port", str(PORT)],
    cwd=ENTRY,
    stdout=subprocess.PIPE,
    stderr=subprocess.STDOUT,
    text=True,
)
time.sleep(1.5)
try:
    sys.path.insert(0, str(Path.home() / "workspace" / "makefun"))
    from playwright.sync_api import sync_playwright

    errors = []
    (ENTRY / "screenshots").mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))

        for shot in SHOTS:
            name = shot["name"].removesuffix(".jpg").split("-", 1)[1]
            page.goto(f"{BASE}/{shot['query']}", wait_until="load")
            page.wait_for_function("window.__shotReady === true", timeout=120_000)
            out = ENTRY / "screenshots" / shot["name"]
            page.screenshot(path=str(out), type="jpeg", quality=80)
            print(f"{name}: {out.name} {out.stat().st_size} bytes")

        # Title screen (no shot param). Written outside screenshots/: the
        # dossier copies screenshots/ whole and the gate caps it at 4 files.
        (ENTRY / "test-artifacts").mkdir(exist_ok=True)
        page.goto(f"{BASE}/?seed=1", wait_until="load")
        page.wait_for_timeout(1500)
        out = ENTRY / "test-artifacts" / "title.jpg"
        page.screenshot(path=str(out), type="jpeg", quality=80)
        print(f"title: {out.name} {out.stat().st_size} bytes")

        # Interactive: start the race, drive for a few seconds, check the
        # status line moves and the frame changes.
        page.keyboard.press("Enter")
        page.wait_for_timeout(500)
        before = page.screenshot(type="jpeg", quality=80)
        page.keyboard.down("ArrowUp")
        page.wait_for_timeout(3500)
        page.keyboard.up("ArrowUp")
        after = page.screenshot(type="jpeg", quality=80)
        status = page.text_content("#status")
        print(f"interactive status: {status!r}")
        print(f"interactive frames differ: {before != after}")
        out = ENTRY / "test-artifacts" / "drive.jpg"
        out.write_bytes(after)
        print(f"drive: {out.name} {out.stat().st_size} bytes")
        browser.close()

    print("ERRORS:" if errors else "NO PAGE ERRORS")
    for e in errors:
        print("  " + e)
finally:
    server.terminate()
    try:
        server.wait(timeout=5)
    except subprocess.TimeoutExpired:
        server.kill()
