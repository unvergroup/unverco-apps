import os
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; O=os.environ["CIKTI"]; os.makedirs(O,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch()
    for loc,l in (("en-US","en"),("de-DE","de")):
        pg=b.new_context(locale=loc,viewport={"width":360,"height":800},service_workers="block").new_page()
        pg.goto(B); pg.wait_for_selector("#panel h2"); pg.locator("#btn-sample-load").click(); pg.wait_for_selector("#btn-sample-remove"); pg.screenshot(path=f"{O}/{l}-1.png")
        for i,r in enumerate(("settings","quotes","shifts","help"),2):
            pg.evaluate(f"location.hash='#/{r}'"); pg.wait_for_timeout(900); pg.screenshot(path=f"{O}/{l}-{i}.png",full_page=(r!="help"))
    b.close()
