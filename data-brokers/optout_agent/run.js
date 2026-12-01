// Opt-out agent: visits each broker's opt-out page, fills the privacy request form with your
// profile, and (in live mode) submits it. Unattended: anything behind a CAPTCHA, needing a
// profile URL, email-only, or ambiguous is NOT submitted and goes on the to-do list instead.
//
// Usage:
//   node run.js --profile profile.json [--mode dry|live] [--limit N] [--only domain1,domain2]
//               [--concurrency 3] [--targets ../out/optout_links.csv]
// Output: runs/<timestamp>-<mode>/{results.csv, results.jsonl, todo.md, shots/*.png}
// Already-submitted sites (from earlier live runs) are skipped automatically.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const HERE = __dirname;
const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) =>
  (x.startsWith('--') ? a.concat([[x.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]]) : a), []));
const MODE = args.mode === 'live' ? 'live' : 'dry';
process.env.OA_PROFILE = path.resolve(args.profile || path.join(HERE, 'profile.json'));
const core = require('./core');
const P = core.P, INDUSTRY = core.INDUSTRY;
const fullName = [P.first_name, P.middle_name, P.last_name].filter(Boolean).join(' ');
const stateAbbr = (P.state || '').toUpperCase();
const TARGETS = args.targets || path.join(HERE, '..', 'out', 'optout_links.csv');
const CONC = +(args.concurrency || 3);
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
// --resume <run dir>: continue an interrupted run, appending to its results
const OUTDIR = args.resume ? path.resolve(HERE, args.resume) : path.join(HERE, 'runs', `${STAMP}-${MODE}`);
fs.mkdirSync(path.join(OUTDIR, 'shots'), { recursive: true });

// ------------------------------------------------------------------ helpers
function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const h = rows.shift();
  return rows.filter(r => r.length === h.length).map(r => Object.fromEntries(h.map((k, i) => [k, r[i]])));
}
const csvCell = v => /[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? '');

async function attempt(ctx, row) {
  const page = await ctx.newPage();
  let res = { website: row.website, company: row.company_group, optout_url: row.optout_url, status: '', detail: '', filled: '', screenshot: '' };
  try {
    const f = await core.fillPage(page, row, path.join(OUTDIR, 'shots'));
    res = f.res;
    if (!f.ok || f.captcha) return res;
    if (MODE === 'dry') { res.status = 'ready (dry run, not submitted)'; return res; }
    const shotFile = `${row.website || 'x'}-submitted.png`.replace(/[^\w.-]/g, '_');
    res.status = await core.submit(page, f.frame, path.join(OUTDIR, 'shots', shotFile));
    res.screenshot = path.join('shots', shotFile);
  } catch (e) {
    res.status = 'error'; res.detail = e.message.split('\n')[0].slice(0, 150);
  } finally { await page.close().catch(() => {}); }
  return res;
}

(async () => {
  let rows = parseCSV(fs.readFileSync(TARGETS, 'utf8'));
  const emailOnly = rows.filter(r => !r.optout_url && r.privacy_email);
  rows = rows.filter(r => r.optout_url && /^https?:/.test(r.optout_url) && !INDUSTRY.test(r.optout_url));
  // de-dup by opt-out URL (parent-company pages shared by sister sites)
  const seen = new Set(); rows = rows.filter(r => { const k = r.optout_url.replace(/[#?].*$/, '').replace(/\/$/, '').toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  // skip sites already submitted in previous live runs
  const done = new Set();
  for (const d of fs.existsSync(path.join(HERE, 'runs')) ? fs.readdirSync(path.join(HERE, 'runs')) : []) {
    const f = path.join(HERE, 'runs', d, 'results.jsonl');
    if (d.endsWith('-live') && fs.existsSync(f)) for (const l of fs.readFileSync(f, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); if (/^submitted( - confirm|$)/.test(r.status) && !args['ignore-done']) done.add(r.optout_url); }
  }
  rows = rows.filter(r => !done.has(r.optout_url));
  if (MODE === 'live') {
    if (!args.approved) { console.error('live mode needs --approved <file>: websites reviewed from dry-run screenshots, one per line'); process.exit(2); }
    const ok = new Set(fs.readFileSync(path.resolve(args.approved), 'utf8').split(/[\s,]+/).filter(Boolean));
    rows = rows.filter(r => ok.has(r.website));
  }
  if (args.only) { const o = String(args.only).split(','); rows = rows.filter(r => o.some(d => (r.website || '').endsWith(d))); }
  const prior = args.resume && fs.existsSync(path.join(OUTDIR, 'results.jsonl'))
    ? fs.readFileSync(path.join(OUTDIR, 'results.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse) : [];
  const priorUrls = new Set(prior.map(r => r.optout_url));
  rows = rows.filter(r => !priorUrls.has(r.optout_url));
  if (args.limit) rows = rows.slice(0, +args.limit);
  console.log(`${MODE} run: ${rows.length} opt-out pages (${done.size} already submitted earlier) -> ${OUTDIR}`);

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', viewport: { width: 1280, height: 900 } });
  const results = [...prior]; let i = 0;
  const jsonl = fs.createWriteStream(path.join(OUTDIR, 'results.jsonl'), { flags: 'a' });
  await Promise.all(Array.from({ length: CONC }, async () => {
    while (i < rows.length) {
      const r = rows[i++];
      const out = await attempt(ctx, r);
      results.push(out); jsonl.write(JSON.stringify(out) + '\n');
      console.log(`[${results.length - prior.length}/${rows.length}] ${r.website}: ${out.status}`);
    }
  }));
  jsonl.end(); await browser.close();

  const cols = ['website', 'company', 'optout_url', 'status', 'detail', 'filled', 'screenshot'];
  fs.writeFileSync(path.join(OUTDIR, 'results.csv'), [cols.join(','), ...results.map(r => cols.map(c => csvCell(r[c])).join(','))].join('\n') + '\n');
  const by = {}; for (const r of results) (by[r.status] ||= []).push(r);
  const md = [`# Opt-out run (${MODE}) — ${new Date().toISOString().slice(0, 10)}`, '', '## Summary', ''];
  for (const [s, l] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) md.push(`- ${s}: ${l.length}`);
  const section = (title, filt, note) => {
    const l = results.filter(r => filt(r.status)); if (!l.length) return;
    md.push('', `## ${title} (${l.length})`, '', note, '');
    for (const r of l) md.push(`- [ ] ${r.website} — ${r.optout_url}${r.detail ? ' — ' + r.detail : ''}`);
  };
  section('Confirm by email', s => s.includes('confirm via email'), `Open the confirmation emails sent to ${P.email} and click each link.`);
  section('Needs you: CAPTCHA', s => s.startsWith('needs CAPTCHA'), 'Open each link, fill the form (your details below) and solve the CAPTCHA.');
  section('Needs you: find your listing first', s => s.startsWith('needs profile URL'), 'Search the site for your name, copy your profile URL, then use the opt-out page. Or add the URL to profile_urls in profile.json and re-run.');
  section('Needs review', s => s.startsWith('needs review') || s.startsWith('submitted?'), 'The form had fields the agent did not understand, or no confirmation showed. Check the screenshot.');
  section('No form on page', s => s.startsWith('no form'), 'These pages give an email address or instructions instead of a form.');
  section('Blocked or errors', s => s.startsWith('blocked') || s === 'error', 'The site blocked automated access or failed to load. Try these by hand.');
  if (emailOnly.length) {
    md.push('', `## Email-only brokers (${emailOnly.length})`, '', 'These brokers only list a privacy email. Send each one this message from your opt-out alias:', '',
      '> Subject: Request to delete my personal information and opt out of sale', '>',
      `> I request that you delete all personal information you hold about me and stop selling or sharing it. Name: ${fullName}${(P.other_names || []).length ? ' (also known as ' + P.other_names.join(', ') + ')' : ''}. Location: ${P.city}, ${stateAbbr}. Email: ${P.email}. Please confirm when this is complete.`, '');
    for (const r of emailOnly) md.push(`- [ ] ${r.website || r.site_names} — ${r.privacy_email}`);
  }
  fs.writeFileSync(path.join(OUTDIR, 'todo.md'), md.join('\n') + '\n');
  console.log('\n' + md.slice(0, 3 + Object.keys(by).length).join('\n'));
})();
