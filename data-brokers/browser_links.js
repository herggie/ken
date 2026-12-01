// Render pages in headless Chromium and dump their links (used by crawl_optouts.py as a fallback
// for sites that build their footer with JavaScript or reject non-browser requests).
// Usage: node browser_links.js <domains.txt> <out.jsonl> [concurrency]
const fs = require('fs');
const { chromium } = require('playwright');
(async () => {
  const [inp, out, conc = '6'] = process.argv.slice(2);
  const domains = fs.readFileSync(inp, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36' });
  const stream = fs.createWriteStream(out, { flags: 'a' });
  let i = 0;
  async function worker() {
    while (i < domains.length) {
      const d = domains[i++];
      const page = await ctx.newPage();
      const rec = { domain: d, final_url: '', links: [], error: '' };
      try {
        await page.goto('https://' + d, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForTimeout(2500);
        rec.final_url = page.url();
        rec.links = await page.$$eval('a[href]', as => as.map(a => [a.href, (a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 120)]));
      } catch (e) { rec.error = e.message.split('\n')[0].slice(0, 100); }
      stream.write(JSON.stringify(rec) + '\n');
      await page.close();
    }
  }
  await Promise.all(Array.from({ length: +conc }, worker));
  stream.end(); await browser.close();
})();
