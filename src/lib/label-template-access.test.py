"""Read-only label-template RLS check after `lovable auth-session`.

Run with --denied for a temporary ordinary account, or --allowed for an
owner/admin or active manager. No label designs, staff records, or roles are
modified by this test.
"""
import asyncio
from pathlib import Path
import sys

from playwright.async_api import async_playwright
from lovable_playwright_defaults import signed_in_context


async def main():
    config = {}
    for line in (Path(__file__).resolve().parents[2] / ".env").read_text().splitlines():
        if "=" in line and not line.startswith("#"):
            key, value = line.split("=", 1)
            config[key] = value.strip().strip('"').strip("'")

    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        context = await signed_in_context(browser)
        page = await context.new_page()
        await page.goto("http://localhost:8080", wait_until="networkidle")
        result = await page.evaluate("""async ({url, key}) => {
          let token;
          for (const name of Object.keys(localStorage)) {
            try {
              const value = JSON.parse(localStorage.getItem(name));
              if (value?.access_token) token = value.access_token;
            } catch { /* Non-session preferences are ignored. */ }
          }
          if (!token) throw new Error('Test account is not signed in');
          const response = await fetch(url + '/rest/v1/label_templates?select=id', {
            headers: { apikey: key, Authorization: 'Bearer ' + token }
          });
          const rows = await response.json();
          return {status: response.status, count: Array.isArray(rows) ? rows.length : -1};
        }""", {"url": config["VITE_SUPABASE_URL"], "key": config["VITE_SUPABASE_PUBLISHABLE_KEY"]})
        assert result["status"] == 200, "Label design read request failed"
        if "--denied" in sys.argv:
            assert result["count"] == 0, "Ordinary signed-in account can read label designs"
            print("PASS: ordinary signed-in account cannot read label designs")
        elif "--allowed" in sys.argv:
            assert result["count"] > 0, "Authorised account cannot read saved label designs"
            print("PASS: authorised account can read saved label designs")
        else:
            raise ValueError("Specify --denied or --allowed")
        await browser.close()


asyncio.run(main())
