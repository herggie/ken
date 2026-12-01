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
const PROFILE = JSON.parse(fs.readFileSync(args.profile || path.join(HERE, 'profile.json'), 'utf8'));
const TARGETS = args.targets || path.join(HERE, '..', 'out', 'optout_links.csv');
const CONC = +(args.concurrency || 3);
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUTDIR = path.join(HERE, 'runs', `${STAMP}-${MODE}`);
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

const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
const P = PROFILE;
const stateAbbr = (P.state || '').toUpperCase();
const stateName = STATES[stateAbbr] || P.state || '';
const dob = P.date_of_birth ? new Date(P.date_of_birth + 'T12:00:00') : null;
const fullName = [P.first_name, P.middle_name, P.last_name].filter(Boolean).join(' ');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// value for a field descriptor (lowercased "hay" of label/name/id/placeholder/autocomplete)
const AUTOCOMPLETE = { 'given-name': 'first', 'family-name': 'last', 'additional-name': 'middle', name: 'full', email: 'email', tel: 'phone',
  'tel-national': 'phone', 'street-address': 'street', 'address-line1': 'street', 'address-level2': 'city', 'address-level1': 'state',
  'postal-code': 'zip', country: 'country', 'country-name': 'country', bday: 'dob' };
function valueFor(hay, type, ac) {
  const h = hay;
  if (/address.?2|address.?line.?2|line 2|apt|apartment|suite|unit\b|address2|_address2/.test(h) || ac === 'address-line2') return { skip: true };
  if (/authori[sz]ed|agent|proxy|third.?party|representative|on behalf of someone|requestor.?s? (name|email)/.test(h)) return { skip: true };
  const k = AUTOCOMPLETE[(ac || '').split(' ').pop()];
  if (k === 'first') return { v: P.first_name };
  if (k === 'last') return { v: P.last_name };
  if (k === 'middle') return { v: P.middle_name || '' };
  if (k === 'full') return { v: fullName };
  if (k === 'email') return { v: P.email };
  if (k === 'phone') return { v: P.phone };
  if (k === 'street') return { v: P.street };
  if (k === 'city') return { v: P.city };
  if (k === 'state') return { v: stateAbbr, state: true };
  if (k === 'zip') return { v: P.zip };
  if (k === 'country') return { v: P.country || 'United States', country: true };
  if (/captcha|search|coupon|promo|password|card|cvv|ssn|social security|driver|license/.test(h)) return { skip: true };
  if (/(profile|listing|record|report).{0,10}(url|link)|url of|link to (your|the)/.test(h)) return { profileUrl: true };
  if (type === 'email' || /e-?mail/.test(h)) return { v: P.email };
  if (type === 'tel' || /phone|mobile|cell|telephone|tel\b/.test(h)) return { v: P.phone };
  if (/birth|dob|birthday|geburts/.test(h)) {
    if (!dob) return { skip: true };
    if (type === 'date') return { v: P.date_of_birth };
    if (/month|\bmm\b/.test(h)) return { v: String(dob.getMonth() + 1).padStart(2, '0'), month: true };
    if (/day|\bdd\b/.test(h)) return { v: String(dob.getDate()).padStart(2, '0') };
    if (/year|yyyy/.test(h)) return { v: String(dob.getFullYear()) };
    const mm = String(dob.getMonth() + 1).padStart(2, '0'), dd = String(dob.getDate()).padStart(2, '0');
    return { v: `${mm}/${dd}/${dob.getFullYear()}` };
  }
  if (/company|organi[sz]ation|business name|employer|job title|position|industry|website url|budget|how did you hear|number of employees/.test(h)) return { skip: true, sales: true };
  if (/first.?name|given.?name|fname|vorname|forename/.test(h)) return { v: P.first_name };
  if (/middle/.test(h)) return { v: P.middle_name || '' };
  if (/last.?name|surname|family.?name|lname|nachname/.test(h)) return { v: P.last_name };
  if (/full.?name|your name|^name\b|\bname$|legal name|consumer name/.test(h)) return { v: fullName };
  if (/zip|postal|postcode|plz/.test(h)) return { v: P.zip };
  if (/street|address line|address 1|address1|^address\b|primary address|mailing address|home address/.test(h) && !/e-?mail/.test(h)) return { v: P.street };
  if (/city|town|ort\b/.test(h)) return { v: P.city };
  if (/state|province|region/.test(h)) return { v: stateAbbr, state: true };
  if (/country/.test(h)) return { v: P.country || 'United States', country: true };
  if (/address|street|strasse/.test(h)) return { v: P.street };
  if (/comment|message|details|describe|additional|request description|reason/.test(h))
    return { v: `Please delete my personal information and opt me out of any sale or sharing of it. Name: ${fullName}; ${P.city}, ${stateAbbr}.` };
  return { unknown: true };
}

const CAPTCHA_SEL = 'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], iframe[src*="captcha"], .g-recaptcha, .h-captcha, .cf-turnstile, [data-sitekey]';
const PRIVACY_PAGE = /privacy|opt.?out|do not sell|don.?t sell|delet|remov|suppress|ccpa|cpra|consumer (rights|request)|data (subject|request)|your privacy choices/i;
const WANT_OPTION = /delet|remov|opt.?out|do not (sell|share|use)|don.?t (sell|share|use)|suppress|erase|limit/i;
const AVOID_OPTION = /access|know|copy|correct|portab|update|authori[sz]ed agent|newsletter|subscribe|marketing emails/i;
const SUCCESS = /thank|received|submitted|success|we.?ll (process|review)|request (has been|was) (sent|submitted|received)|confirm(ation)? (email|link)|check your (e-?mail|inbox)|verify your e-?mail/i;
const NEEDS_EMAIL = /check your (e-?mail|inbox)|verify your e-?mail|confirmation (email|link)|click the link/i;
const INDUSTRY = /aboutads\.info|networkadvertising\.org|youradchoices|youronlinechoices/i;

async function attempt(ctx, row) {
  const res = { website: row.website, company: row.company_group, optout_url: row.optout_url, status: '', detail: '', filled: '', screenshot: '' };
  const page = await ctx.newPage();
  const shot = async tag => { const f = path.join('shots', `${row.website || 'x'}-${tag}.png`.replace(/[^\w.-]/g, '_')); await page.screenshot({ path: path.join(OUTDIR, f), fullPage: true }).catch(() => {}); return f; };
  try {
    await page.goto(row.optout_url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3000);
    const text = (await page.innerText('body').catch(() => '')).slice(0, 20000);
    const url = page.url();
    if (/verify you are human|checking your browser|access denied|are you a robot/i.test(text) && text.length < 2000) {
      res.status = 'blocked (bot wall)'; res.screenshot = await shot('blocked'); return res;
    }
    // collect visible form controls in every frame (OneTrust etc. embed request forms in iframes);
    // use the frame with the most visible controls
    const collect = fr => fr.$$eval('input, select, textarea', els => els.map((e, i) => {
      const st = getComputedStyle(e); const r = e.getBoundingClientRect();
      const visible = st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      let label = '';
      if (e.id) { const l = document.querySelector(`label[for="${CSS.escape(e.id)}"]`); if (l) label = l.innerText; }
      if (!label) { const l = e.closest('label'); if (l) label = l.innerText; }
      let ctx = '';
      if (!label) { const p = e.closest('div,fieldset,li,p,td'); if (p) ctx = (p.innerText || '').slice(0, 150); }
      e.setAttribute('data-oa', String(i));
      const opts = e.tagName === 'SELECT' ? [...e.options].map(o => o.text) : [];
      return { i, tag: e.tagName.toLowerCase(), type: (e.type || '').toLowerCase(), visible, required: e.required || e.getAttribute('aria-required') === 'true',
        name: e.name || '',
        ac: (e.getAttribute('autocomplete') || '').toLowerCase(),
        own: [label, e.name, e.id, e.placeholder, e.getAttribute('aria-label')].filter(Boolean).join(' ').toLowerCase().replace(/\s+/g, ' ').slice(0, 300),
        hay: [label, e.name, e.id, e.placeholder, e.getAttribute('aria-label'), ctx].filter(Boolean).join(' ').toLowerCase().replace(/\s+/g, ' ').slice(0, 300), opts, value: e.value };
    })).catch(() => []);
    const usable = f => f.visible && !['hidden', 'submit', 'button', 'image', 'reset', 'file', 'search'].includes(f.type);
    let frame = page.mainFrame(), vis = [];
    for (const fr of page.frames()) {
      if (/recaptcha|hcaptcha|turnstile|captcha/i.test(fr.url())) continue;
      const v = (await collect(fr)).filter(usable);
      if (v.length > vis.length) { vis = v; frame = fr; }
    }
    if (!vis.length) {
      const hasEmailHint = /e-?mail us|send (an )?e-?mail|contact us at|@/.test(text) && PRIVACY_PAGE.test(text);
      res.status = hasEmailHint ? 'no form (email or instructions only)' : 'no form on page';
      res.screenshot = await shot('noform'); return res;
    }
    // privacy context must come from the URL, page title or headings — not just footer text,
    // so a homepage contact/sales form is never mistaken for an opt-out form
    const heads = async fr => fr.evaluate(() => [document.title, ...[...document.querySelectorAll('h1,h2,h3,legend,form label')].slice(0, 40).map(h => h.innerText)].join(' ')).catch(() => '');
    const privacyCtx = [url, frame.url(), await heads(page.mainFrame()), frame === page.mainFrame() ? '' : await heads(frame)].join(' ');
    const salesForm = vis.some(f => valueFor(f.own || f.hay, f.type, f.ac).sales);
    let pathPart = ''; try { const u = new URL(url); pathPart = u.pathname + u.search + ' ' + u.hostname; } catch {}
    if (!PRIVACY_PAGE.test(privacyCtx) || (salesForm && !PRIVACY_PAGE.test(pathPart + ' ' + frame.url()))) {
      res.status = 'skipped: page does not look like a privacy request form'; res.screenshot = await shot('notprivacy'); return res;
    }
    const filled = []; const unknownRequired = []; let needsProfileUrl = false;
    const radiosDone = new Set();
    for (const f of vis) {
      const loc = frame.locator(`[data-oa="${f.i}"]`);
      if (f.type === 'radio' && f.name && radiosDone.has(f.name)) continue;
      if (f.type === 'checkbox' || f.type === 'radio') {
        // request-type options, self vs agent, attestations
        if (/california resident|reside in california|resident of california/.test(f.hay) && stateAbbr !== 'CA') continue;
        if (/newsletter|subscribe|marketing|offers|promotion/.test(f.hay)) continue;
        const want = WANT_OPTION.test(f.hay) && !AVOID_OPTION.test(f.hay);
        const self = /myself|i am the consumer|self|own behalf|the data subject/.test(f.hay) && !/agent/.test(f.hay);
        const attest = f.type === 'checkbox' && /certify|declare|affirm|attest|i confirm|i agree|i acknowledge|under penalty|accept the terms|i understand/.test(f.hay);
        const residentOfMyState = stateName && new RegExp(`resident of ${stateName}|${stateName} resident`, 'i').test(f.hay);
        if (want || self || attest || residentOfMyState) {
          await loc.check({ timeout: 3000, force: true }).catch(() => {});
          if (f.type === 'radio' && f.name) radiosDone.add(f.name);
          filled.push(want ? 'request:' + f.hay.slice(0, 40) : self ? 'self' : attest ? 'attestation' : 'residency');
        }
        continue;
      }
      let m = valueFor(f.own, f.type, f.ac);
      if (m.unknown && f.hay !== f.own) m = valueFor(f.hay, f.type, '');
      if (m.profileUrl) {
        const host = Object.keys(P.profile_urls || {}).find(h => (row.website || '').endsWith(h));
        if (host) { await loc.fill(P.profile_urls[host]).catch(() => {}); filled.push('profile_url'); }
        else needsProfileUrl = true;
        continue;
      }
      if (m.skip) continue;
      if (f.tag === 'select') {
        let opt = null;
        const o = f.opts;
        if (m.state) opt = o.find(x => x.trim().toUpperCase() === stateAbbr) || o.find(x => x.trim().toLowerCase() === stateName.toLowerCase())
          || o.find(x => new RegExp(`\\b${stateName}\\b`, 'i').test(x)) || o.find(x => new RegExp(`^${stateAbbr}\\b`).test(x.trim()));
        else if (m.country) opt = o.find(x => /^(united states|usa|us|united states of america)$/i.test(x.trim()));
        else if (m.month && dob) opt = o.find(x => x.trim() === MONTHS[dob.getMonth()] || x.trim() === MONTHS[dob.getMonth()].slice(0, 3) || +x === dob.getMonth() + 1);
        else if (m.v) opt = o.find(x => x.trim().toLowerCase() === String(m.v).toLowerCase() || +x === +m.v);
        if (!opt && !m.v && !m.state) {   // request-type / relationship dropdowns
          opt = o.find(x => WANT_OPTION.test(x) && !AVOID_OPTION.test(x)) || o.find(x => /myself|consumer|self/i.test(x) && !/agent/i.test(x));
        }
        if (opt) { await loc.selectOption({ label: opt }).catch(() => {}); filled.push('select:' + (m.state ? 'state' : m.country ? 'country' : opt.slice(0, 30))); }
        else if (f.required) unknownRequired.push(f.hay.slice(0, 60));
        continue;
      }
      if (m.unknown) { if (f.required && !f.value) unknownRequired.push(f.hay.slice(0, 60)); continue; }
      if (m.v) { await loc.fill(String(m.v), { timeout: 3000 }).catch(() => {}); filled.push(f.hay.split(' ').slice(0, 3).join(' ').slice(0, 30)); }
    }
    res.filled = filled.join('; ');
    const stillEmpty = await frame.$$eval('input, select, textarea', els => els.filter(e => {
      const st = getComputedStyle(e), r = e.getBoundingClientRect();
      if (st.display === 'none' || st.visibility === 'hidden' || !r.width) return false;
      if (!(e.required || e.getAttribute('aria-required') === 'true')) return false;
      if (e.type === 'checkbox') return !e.checked && !/resident/i.test(e.closest('label,div')?.innerText || '');
      if (e.type === 'radio') return !document.querySelector(`input[type=radio][name="${CSS.escape(e.name)}"]:checked`);
      if (e.tagName === 'SELECT') return e.selectedIndex <= 0 && !e.value;
      return !e.value;
    }).map(e => (e.name || e.id || e.placeholder || e.type).slice(0, 40))).catch(() => []);
    for (const x of stillEmpty) if (!unknownRequired.includes(x)) unknownRequired.push(x);
    const hasIdentity = filled.length >= 2;
    const captcha = (await page.locator(CAPTCHA_SEL).count()) + (await frame.locator(CAPTCHA_SEL).count().catch(() => 0)) > 0;
    res.screenshot = await shot('filled');
    if (needsProfileUrl) { res.status = 'needs profile URL (search the site for your listing)'; return res; }
    if (!hasIdentity) { res.status = 'skipped: could not identify the form fields'; return res; }
    if (unknownRequired.length) { res.status = 'needs review: required fields not understood'; res.detail = unknownRequired.join(' | '); return res; }
    if (captcha) { res.status = 'needs CAPTCHA (form filled, not submitted)'; return res; }
    if (MODE === 'dry') { res.status = 'ready (dry run, not submitted)'; return res; }
    // live: submit
    const btn = frame.locator('button[type=submit], input[type=submit], button:has-text("Submit"), button:has-text("Send"), button:has-text("Request"), button:has-text("Opt Out"), button:has-text("Delete"), button:has-text("Remove")').first();
    if (!(await btn.count())) { res.status = 'needs review: no submit button found'; return res; }
    await btn.click({ timeout: 5000 });
    await page.waitForTimeout(6000);
    const after = (await page.innerText('body').catch(() => '')).slice(0, 20000);
    res.screenshot = await shot('submitted');
    if (await page.locator(CAPTCHA_SEL).count() > 0 && !SUCCESS.test(after)) res.status = 'needs CAPTCHA (appeared on submit)';
    else if (NEEDS_EMAIL.test(after)) res.status = 'submitted - confirm via email link';
    else if (SUCCESS.test(after)) res.status = 'submitted';
    else res.status = 'submitted? (no confirmation message seen - check screenshot)';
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
    if (d.endsWith('-live') && fs.existsSync(f)) for (const l of fs.readFileSync(f, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); if (r.status.startsWith('submitted')) done.add(r.optout_url); }
  }
  rows = rows.filter(r => !done.has(r.optout_url));
  if (args.only) { const o = String(args.only).split(','); rows = rows.filter(r => o.some(d => (r.website || '').endsWith(d))); }
  if (args.limit) rows = rows.slice(0, +args.limit);
  console.log(`${MODE} run: ${rows.length} opt-out pages (${done.size} already submitted earlier) -> ${OUTDIR}`);

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', viewport: { width: 1280, height: 900 } });
  const results = []; let i = 0;
  const jsonl = fs.createWriteStream(path.join(OUTDIR, 'results.jsonl'));
  await Promise.all(Array.from({ length: CONC }, async () => {
    while (i < rows.length) {
      const r = rows[i++];
      const out = await attempt(ctx, r);
      results.push(out); jsonl.write(JSON.stringify(out) + '\n');
      console.log(`[${results.length}/${rows.length}] ${r.website}: ${out.status}`);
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
      `> I request that you delete all personal information you hold about me and stop selling or sharing it. Name: ${fullName}. Location: ${P.city}, ${stateAbbr}. Email: ${P.email}. Please confirm when this is complete.`, '');
    for (const r of emailOnly) md.push(`- [ ] ${r.website || r.site_names} — ${r.privacy_email}`);
  }
  fs.writeFileSync(path.join(OUTDIR, 'todo.md'), md.join('\n') + '\n');
  console.log('\n' + md.slice(0, 3 + Object.keys(by).length).join('\n'));
})();
