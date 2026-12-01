// Shared form-filling logic for run.js and interactive.js. Profile path comes from OA_PROFILE.
const fs = require('fs');
const path = require('path');

const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
const P = JSON.parse(fs.readFileSync(process.env.OA_PROFILE, 'utf8'));
const stateAbbr = (P.state || '').toUpperCase();
const stateName = STATES[stateAbbr] || P.state || '';
const dob = P.date_of_birth ? new Date(P.date_of_birth + 'T12:00:00') : null;
const fullName = [P.first_name, P.middle_name, P.last_name].filter(Boolean).join(' ');
const aka = (P.other_names || []).length ? ` (also known as ${P.other_names.join(', ')})` : '';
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
  if (/birth|dob|birthday|geburts/.test(h) || /bday/.test(ac || '')) {
    // date of birth: returned with dob:true so the caller fills it only when the field is required
    if (!dob) return { skip: true };
    const mm = String(dob.getMonth() + 1).padStart(2, '0'), dd = String(dob.getDate()).padStart(2, '0');
    if (type === 'date') return { v: P.date_of_birth, dob: true };
    if (/month|\bmm\b/.test(h)) return { v: mm, month: true, dob: true };
    if (/day|\bdd\b/.test(h)) return { v: dd, dob: true };
    if (/year|yyyy/.test(h)) return { v: String(dob.getFullYear()), dob: true };
    return { v: `${mm}/${dd}/${dob.getFullYear()}`, dob: true };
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
    return { v: `Please delete my personal information and opt me out of any sale or sharing of it. Name: ${fullName}${aka}; ${P.city}, ${stateAbbr}.` };
  return { unknown: true };
}

const CAPTCHA_SEL = 'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], iframe[src*="captcha"], .g-recaptcha, .h-captcha, .cf-turnstile, [data-sitekey]';
const PRIVACY_PAGE = /privacy|opt.?out|do not sell|don.?t sell|delet|remov|suppress|ccpa|cpra|consumer (rights|request)|data (subject|request)|your privacy choices/i;
const WANT_OPTION = /delet|remov|opt.?out|do not (sell|share|use)|don.?t (sell|share|use)|suppress|erase|limit/i;
const AVOID_OPTION = /access|know|copy|correct|portab|update|authori[sz]ed agent|newsletter|subscribe|marketing emails/i;
const SUCCESS = /thank|received|submitted|success|we.?ll (process|review)|request (has been|was) (sent|submitted|received)|confirm(ation)? (email|link)|check your (e-?mail|inbox)|verify your e-?mail/i;
const NEEDS_EMAIL = /check your (e-?mail|inbox)|verify your e-?mail|confirmation (email|link)|click the link/i;
const INDUSTRY = /aboutads\.info|networkadvertising\.org|youradchoices|youronlinechoices/i;


// Open the opt-out page and fill the privacy request form. Does not submit.
// Returns { ok, captcha, res, frame, status }; ok=false means don't submit (res.status says why).
async function fillPage(page, row, shotDir) {
  const res = { website: row.website, company: row.company_group, optout_url: row.optout_url, status: '', detail: '', filled: '', screenshot: '' };
  const shot = async tag => { if (!shotDir) return ''; const f = `${row.website || 'x'}-${tag}.png`.replace(/[^\w.-]/g, '_'); await page.screenshot({ path: path.join(shotDir, f), fullPage: true }).catch(() => {}); return path.join(path.basename(shotDir), f); };
    await page.goto(row.optout_url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3000);
    const text = (await page.innerText('body').catch(() => '')).slice(0, 20000);
    const url = page.url();
    if (/verify you are human|checking your browser|access denied|are you a robot/i.test(text) && text.length < 2000) {
      res.status = 'blocked (bot wall)'; res.screenshot = await shot('blocked'); return { ok: false, res, status: res.status };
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
      res.screenshot = await shot('noform'); return { ok: false, res, status: res.status };
    }
    // privacy context must come from the URL, page title or headings — not just footer text,
    // so a homepage contact/sales form is never mistaken for an opt-out form
    const heads = async fr => fr.evaluate(() => [document.title, ...[...document.querySelectorAll('h1,h2,h3,legend,form label')].slice(0, 40).map(h => h.innerText)].join(' ')).catch(() => '');
    const privacyCtx = [url, frame.url(), await heads(page.mainFrame()), frame === page.mainFrame() ? '' : await heads(frame)].join(' ');
    const salesForm = vis.some(f => valueFor(f.own || f.hay, f.type, f.ac).sales);
    let pathPart = ''; try { const u = new URL(url); pathPart = u.pathname + u.search + ' ' + u.hostname; } catch {}
    if (!PRIVACY_PAGE.test(privacyCtx) || (salesForm && !PRIVACY_PAGE.test(pathPart + ' ' + frame.url()))) {
      res.status = 'skipped: page does not look like a privacy request form'; res.screenshot = await shot('notprivacy'); return { ok: false, res, status: res.status };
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
      // only give date of birth where the form requires it (required attribute, aria-required or a * label)
      if (m.dob && !(f.required || /\*/.test(f.own))) continue;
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
    if (needsProfileUrl) { res.status = 'needs profile URL (search the site for your listing)'; return { ok: false, res, status: res.status }; }
    if (!hasIdentity) { res.status = 'skipped: could not identify the form fields'; return { ok: false, res, status: res.status }; }
    if (unknownRequired.length) { res.status = 'needs review: required fields not understood'; res.detail = unknownRequired.join(' | '); return { ok: false, res, status: res.status }; }
    if (captcha) { res.status = 'needs CAPTCHA (form filled, not submitted)'; return { ok: true, captcha: true, res, frame, status: res.status }; }
    return { ok: true, captcha: false, res, frame, status: 'ready' };
}

// Click the form's submit button and classify the result page.
// Find the visible, enabled submit button of the form that was filled, scroll to it and click.
async function clickSubmit(frame) {
  const found = await frame.evaluate(() => {
    const vis = e => { const st = getComputedStyle(e), r = e.getBoundingClientRect(); return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0 && !e.disabled; };
    const TXT = /submit|send|request|opt.?out|delete|remove|continue|confirm/i;
    const filled = [...document.querySelectorAll('[data-oa]')].filter(e => e.value);
    const forms = new Map();
    for (const f of filled) { const fm = f.closest('form') || document.body; forms.set(fm, (forms.get(fm) || 0) + 1); }
    const best = [...forms.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] || document.body;
    const cands = [...best.querySelectorAll('button, input[type=submit], [role=button]')].filter(vis);
    const label = e => (e.innerText || e.value || e.getAttribute('aria-label') || '');
    const score = e => (e.type === 'submit' ? 2 : 0) + (TXT.test(label(e)) ? 3 : 0) - (/search|cancel|back|reset|close|menu|sign in|log in/i.test(label(e)) ? 10 : 0);
    const pick = cands.sort((x, y) => score(y) - score(x))[0];
    if (!pick || score(pick) < 2) return false;
    pick.setAttribute('data-oa-submit', '1'); return true;
  }).catch(() => false);
  if (!found) return false;
  const btn = frame.locator('[data-oa-submit="1"]').first();
  await btn.scrollIntoViewIfNeeded().catch(() => {});
  try { await btn.click({ timeout: 8000 }); }
  catch { await btn.evaluate(e => e.click(), null, { timeout: 5000 }).catch(() => {}); }   // covered by a sticky header etc.
  return true;
}

// Classify the page after submitting.
async function classify(page, shotPath) {
  const after = (await page.innerText('body').catch(() => '')).slice(0, 20000);
  if (shotPath) await page.screenshot({ path: shotPath, fullPage: true }).catch(() => {});
  if (NEEDS_EMAIL.test(after)) return 'submitted - confirm via email link';
  if (SUCCESS.test(after)) return 'submitted';
  if (await page.locator(CAPTCHA_SEL).count() > 0) return 'needs CAPTCHA (appeared on submit)';
  return 'submitted? (no confirmation message seen - check screenshot)';
}

async function submit(page, frame, shotPath) {
  if (!(await clickSubmit(frame))) return 'needs review: no submit button found';
  await page.waitForTimeout(6000);
  return classify(page, shotPath);
}

module.exports = { SUCCESS, fillPage, submit, clickSubmit, classify, parseCSV: null, P, INDUSTRY };
