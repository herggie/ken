// Human-in-the-loop CAPTCHA runner. For each opt-out page that run.js marked "needs CAPTCHA",
// it fills the form (same logic as run.js), opens the CAPTCHA, and when a challenge appears it
// writes a numbered screenshot + prompt to <dir>/pending.json and waits for <dir>/answer.txt.
// The answer is relayed from the person (tile numbers like "2 5 7", or typed text, or "skip").
//
// Usage: node interactive.js --profile profile.json --from runs/<dry-or-live-run> [--mode live|dry]
//        [--only domain] [--dir runs/interactive] [--url <single opt-out url>]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const HERE = __dirname;
const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) =>
  (x.startsWith('--') ? a.concat([[x.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]]) : a), []));
const MODE = args.mode === 'dry' ? 'dry' : 'live';
const DIR = path.resolve(HERE, args.dir || 'runs/interactive');
fs.mkdirSync(DIR, { recursive: true });
process.env.OA_PROFILE = path.resolve(args.profile || path.join(HERE, 'profile.json'));
const core = require('./core');            // shared form-filling logic

const log = (...m) => { const l = `[${new Date().toISOString().slice(11, 19)}] ${m.join(' ')}`; console.log(l); fs.appendFileSync(path.join(DIR, 'log.txt'), l + '\n'); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function ask(kind, site, prompt, shotPath) {
  for (const f of ['answer.txt']) try { fs.unlinkSync(path.join(DIR, f)); } catch {}
  const pending = { site, kind, prompt, image: shotPath, asked_at: new Date().toISOString() };
  fs.writeFileSync(path.join(DIR, 'pending.json'), JSON.stringify(pending, null, 2));
  log('WAITING FOR ANSWER', site, kind, '-', prompt);
  const deadline = Date.now() + 15 * 60 * 1000;
  while (Date.now() < deadline) {
    const f = path.join(DIR, 'answer.txt');
    if (fs.existsSync(f)) {
      const a = fs.readFileSync(f, 'utf8').trim(); fs.unlinkSync(f);
      try { fs.unlinkSync(path.join(DIR, 'pending.json')); } catch {}
      log('answer received:', a); return a;
    }
    await sleep(500);
  }
  try { fs.unlinkSync(path.join(DIR, 'pending.json')); } catch {}
  return 'skip';
}

// Number tiles inside a challenge frame and screenshot that frame's element.
async function numberedShot(frame, page, tileSel, frameElHandle, name) {
  await frame.evaluate(sel => {
    document.querySelectorAll('.oa-num').forEach(e => e.remove());
    [...document.querySelectorAll(sel)].forEach((t, i) => {
      const b = document.createElement('div'); b.className = 'oa-num'; b.textContent = String(i + 1);
      Object.assign(b.style, { position: 'absolute', top: '2px', left: '2px', background: '#d00', color: '#fff', font: 'bold 16px sans-serif',
        padding: '1px 5px', borderRadius: '3px', zIndex: 99999, pointerEvents: 'none' });
      if (getComputedStyle(t).position === 'static') t.style.position = 'relative';
      t.appendChild(b);
    });
  }, tileSel).catch(() => {});
  const file = path.join(DIR, `${name}-${Date.now()}.png`);
  await frameElHandle.screenshot({ path: file });
  return file;
}

// One or more rounds of the image challenge (bframe). Returns when the challenge closes,
// the person skips, or Google refuses. Used for both checkbox and invisible reCAPTCHA.
async function recaptchaChallenges(page, site, isDone) {
  let quiet = 0;
  for (let round = 0; round < 12; round++) {
    await sleep(2500);
    if (await isDone()) return 'solved';
    const bframeEl = await page.$('iframe[src*="recaptcha"][src*="bframe"]');
    const bframe = page.frames().find(f => /recaptcha\/(api2|enterprise)\/bframe/.test(f.url()));
    if (!bframe || !bframeEl || !(await bframeEl.isVisible())) { if (++quiet >= 3) return 'no challenge shown'; continue; }
    quiet = 0;
    const blocked = await bframe.$eval('body', b => /try again later|automated queries/i.test(b.innerText)).catch(() => false);
    if (blocked) return 'refused (Google blocked this browser)';
    const desc = await bframe.$eval('.rc-imageselect-desc-wrapper, .rc-imageselect-instructions', e => e.innerText.replace(/\s+/g, ' ').trim()).catch(() => '');
    const shot = await numberedShot(bframe, page, 'td.rc-imageselect-tile', bframeEl, `${site}-recaptcha`);
    const ans = await ask('recaptcha-tiles', site, `${desc} — reply with tile numbers (e.g. "2 5 7"), "none" if no tiles match, or "skip".`, shot);
    if (/^skip$/i.test(ans)) return 'skipped';
    const nums = (ans.match(/\d+/g) || []).map(Number);
    const tiles = await bframe.$$('td.rc-imageselect-tile');
    for (const n of nums) if (tiles[n - 1]) { await tiles[n - 1].click({ timeout: 4000, force: true }).catch(() => tiles[n - 1].evaluate(e => e.click()).catch(() => {})); await sleep(400); }
    if (/click verify once there are none left/i.test(desc) && nums.length) continue;  // new tiles fade in
    await bframe.click('#recaptcha-verify-button').catch(() => {});
  }
  return (await isDone()) ? 'solved' : 'failed';
}

async function solveRecaptcha(page, site) {
  const anchor = page.frames().find(f => /recaptcha\/(api2|enterprise)\/anchor/.test(f.url()));
  if (!anchor) return 'none';
  if (/size=invisible/.test(anchor.url())) return 'invisible';
  await anchor.click('#recaptcha-anchor', { timeout: 8000 }).catch(() => {});
  const r = await recaptchaChallenges(page, site, async () => !!(await anchor.$('.recaptcha-checkbox-checked')));
  return r === 'no challenge shown' ? ((await anchor.$('.recaptcha-checkbox-checked')) ? 'solved' : 'failed') : r;
}

async function solveHcaptcha(page, site) {
  const cb = page.frames().find(f => /hcaptcha.*(checkbox|frame=checkbox)/.test(f.url()));
  if (!cb) return 'none';
  await cb.click('#checkbox', { timeout: 8000 }).catch(() => {});
  for (let round = 0; round < 8; round++) {
    await sleep(2500);
    if (await cb.$('[aria-checked="true"]')) return 'solved';
    const chEl = (await page.$$('iframe[src*="hcaptcha"]')).find(async e => /challenge/.test(await e.getAttribute('src') || ''));
    const ch = page.frames().find(f => /hcaptcha.*(challenge|frame=challenge)/.test(f.url()));
    if (!ch) continue;
    let el = null;
    for (const e of await page.$$('iframe[src*="hcaptcha"]')) if (/challenge/.test(await e.getAttribute('src') || '') && await e.isVisible()) el = e;
    if (!el) continue;
    const desc = await ch.$eval('.prompt-text, h2', e => e.innerText.replace(/\s+/g, ' ').trim()).catch(() => '');
    const shot = await numberedShot(ch, page, '.task-image, .task', el, `${site}-hcaptcha`);
    const ans = await ask('hcaptcha-tiles', site, `${desc} — reply with tile numbers, "none", or "skip".`, shot);
    if (/^skip$/i.test(ans)) return 'skipped';
    const tiles = await ch.$$('.task-image, .task');
    for (const n of (ans.match(/\d+/g) || []).map(Number)) if (tiles[n - 1]) { await tiles[n - 1].click({ timeout: 4000, force: true }).catch(() => tiles[n - 1].evaluate(e => e.click()).catch(() => {})); await sleep(300); }
    await ch.click('.button-submit').catch(() => {});
  }
  return (await cb.$('[aria-checked="true"]')) ? 'solved' : 'failed';
}

async function solveTextCaptcha(frame, page, site) {
  const img = await frame.$('img[src*="captcha" i], img[alt*="captcha" i], img[id*="captcha" i]');
  const input = await frame.$('input[name*="captcha" i], input[id*="captcha" i], input[placeholder*="code" i]');
  if (!img || !input) return 'none';
  const shot = path.join(DIR, `${site}-text-${Date.now()}.png`);
  await img.screenshot({ path: shot });
  const ans = await ask('text', site, 'Type the characters shown in the image, or "skip".', shot);
  if (/^skip$/i.test(ans)) return 'skipped';
  await input.fill(ans); return 'solved';
}

(async () => {
  let targets = [];
  if (args.url) targets = [{ website: args.only || new URL(args.url).hostname, optout_url: args.url, company: '' }];
  else {
    const from = path.resolve(HERE, args.from);
    targets = fs.readFileSync(path.join(from, 'results.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse)
      .filter(r => /needs CAPTCHA/.test(r.status));
    if (args.only) { const o = String(args.only).split(','); targets = targets.filter(r => o.some(d => (r.website || '').endsWith(d))); }
  }
  log(`${targets.length} CAPTCHA sites, mode=${MODE}`);
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', viewport: { width: 1280, height: 900 } });
  const results = [];
  for (const t of targets) {
    const page = await ctx.newPage();
    const r = { website: t.website, optout_url: t.optout_url, status: '', detail: '' };
    try {
      const fill = args['captcha-test']
        ? (await page.goto(t.optout_url, { waitUntil: 'domcontentloaded', timeout: 30000 }), await sleep(2000), { ok: true, frame: page.mainFrame() })
        : await core.fillPage(page, t, DIR);
      if (!fill.ok) { r.status = 'not filled: ' + fill.status; results.push(r); log(t.website, r.status); continue; }
      // Cloudflare Turnstile can't complete from this cloud (its challenge server is unreachable
      // through the network proxy), so don't submit: hand the site back for doing by hand.
      const turnstile = await page.locator('.cf-turnstile, iframe[src*="challenges.cloudflare.com"], script[src*="challenges.cloudflare.com"]').count()
        + await fill.frame.locator('.cf-turnstile, iframe[src*="challenges.cloudflare.com"]').count().catch(() => 0);
      if (turnstile && !args['captcha-test']) {
        r.status = 'needs by-hand: Cloudflare Turnstile (cannot complete from the cloud)';
        results.push(r); log(t.website, '=>', r.status);
        fs.appendFileSync(path.join(DIR, 'results.jsonl'), JSON.stringify(r) + '\n');
        await page.close().catch(() => {});
        continue;
      }
      let outcome = await solveRecaptcha(page, t.website);
      if (outcome === 'none') outcome = await solveHcaptcha(page, t.website);
      if (outcome === 'none') outcome = await solveTextCaptcha(fill.frame, page, t.website);
      if (outcome === 'none') outcome = 'no visible challenge (invisible CAPTCHA or Turnstile)';
      r.detail = outcome;
      if (outcome === 'invisible' && !(MODE === 'dry' || args['captcha-test'])) {
        // invisible reCAPTCHA: submit; Google may then pop up an image challenge for the person
        if (!(await core.clickSubmit(fill.frame))) r.status = 'needs review: no submit button found';
        else {
          const url0 = page.url();
          const ch = await recaptchaChallenges(page, t.website, async () => page.url() !== url0 ||
            core.SUCCESS.test((await page.innerText('body').catch(() => '')).slice(0, 20000)));
          r.detail = 'invisible reCAPTCHA: ' + ch;
          if (ch === 'skipped' || ch.startsWith('refused')) r.status = 'captcha ' + ch;
          else { await sleep(3000); r.status = await core.classify(page, path.join(DIR, `${t.website}-submitted.png`)); }
        }
      } else if (outcome === 'invisible') {
        r.status = 'captcha invisible (dry run, not submitted)';
      } else if (outcome === 'solved' || outcome.startsWith('no visible')) {
        if (MODE === 'dry' || args['captcha-test']) r.status = 'captcha ' + outcome + ' (dry run, not submitted)';
        else r.status = await core.submit(page, fill.frame, path.join(DIR, `${t.website}-submitted.png`));
      } else r.status = 'captcha ' + outcome;
    } catch (e) { r.status = 'error'; r.detail = e.message.split('\n')[0].slice(0, 150); }
    results.push(r); log(t.website, '=>', r.status);
    fs.appendFileSync(path.join(DIR, 'results.jsonl'), JSON.stringify(r) + '\n');
    await page.close().catch(() => {});
  }
  await browser.close();
  fs.writeFileSync(path.join(DIR, 'DONE'), new Date().toISOString());
  log('done');
})();
