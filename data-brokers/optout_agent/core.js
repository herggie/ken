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
  if (/existing relationship|relationship (to|with) (us|our company|[a-z]+ analytics)/.test(h) && type !== 'email') return { v: 'No' };
  if (/comment|message|details|describe|additional info|request description|reason/.test(h) && type !== 'email')
    return { v: `Please delete my personal information and opt me out of any sale or sharing of it. Name: ${fullName}${aka}; ${P.city}, ${stateAbbr}.` };
  if (/address|street|strasse/.test(h)) return { v: P.street };
  return { unknown: true };
}

const CAPTCHA_SEL = 'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], iframe[src*="captcha"], .g-recaptcha, .h-captcha, .cf-turnstile, [data-sitekey]';
const PRIVACY_PAGE = /privacy|opt.?out|do not sell|don.?t sell|delet|remov|suppress|ccpa|cpra|consumer (rights|request)|data (subject|request)|your privacy choices/i;
const WANT_OPTION = /delet|remov|opt.?out|do not (sell|share|use)|don.?t (sell|share|use)|suppress|erase|limit/i;
const AVOID_OPTION = /access|know|copy|correct|portab|update|authori[sz]ed agent|newsletter|subscribe|marketing emails/i;
const SUCCESS = /thank|received|recorded your request|request is recorded|submitted|success|we.?ll (process|review)|request (has been|was) (sent|submitted|received)|confirm(ation)? (email|link)|check your (e-?mail|inbox)|verify your e-?mail/i;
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
      let visible = st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      // custom-styled radios/checkboxes hide the input; count them if their label is visible
      if (!visible && /^(radio|checkbox)$/.test(e.type)) {
        const l = (e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`)) || e.closest('label');
        if (l) { const lr = l.getBoundingClientRect(); visible = lr.width > 0 && lr.height > 0 && getComputedStyle(l).visibility !== 'hidden'; }
      }
      let label = '';
      if (e.id) { const l = document.querySelector(`label[for="${CSS.escape(e.id)}"]`); if (l) label = l.innerText; }
      if (!label) { const l = e.closest('label'); if (l) label = l.innerText; }
      let ctx = '';
      if (!label) { const p = e.closest('div,fieldset,li,p,td'); if (p) ctx = (p.innerText || '').slice(0, 150); }
      e.setAttribute('data-oa', String(i));
      const opts = e.tagName === 'SELECT' ? [...e.options].map(o => o.text) : [];
      return { i, fi: e.form ? [...document.forms].indexOf(e.form) : -1, tag: e.tagName.toLowerCase(), type: (e.type || '').toLowerCase(), visible, required: e.required || e.getAttribute('aria-required') === 'true',
        name: e.name || '',
        ac: (e.getAttribute('autocomplete') || '').toLowerCase(),
        own: [label, e.name, e.id, e.placeholder, e.getAttribute('aria-label')].filter(Boolean).join(' ').toLowerCase().replace(/\s+/g, ' ').slice(0, 300),
        hay: [label, e.name, e.id, e.placeholder, e.getAttribute('aria-label'), ctx].filter(Boolean).join(' ').toLowerCase().replace(/\s+/g, ' ').slice(0, 300), opts, value: e.value };
    })).catch(() => []);
    const usable = f => f.visible && !['hidden', 'submit', 'button', 'image', 'reset', 'file', 'search'].includes(f.type);
    await page.waitForSelector('form input:visible, input[type=email]:visible, input[type=text]:visible, textarea:visible', { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(1500);
    // group visible controls by (frame, form) and judge each form on its OWN text
    const groups = [];
    for (const fr of page.frames()) {
      if (/recaptcha|hcaptcha|turnstile|captcha|challenges\.cloudflare/i.test(fr.url())) continue;
      const v = (await collect(fr)).filter(usable);
      const byForm = new Map();
      for (const f of v) { if (!byForm.has(f.fi)) byForm.set(f.fi, []); byForm.get(f.fi).push(f); }
      for (const [fi, fields] of byForm) {
        const ftext = await fr.evaluate(({ fi, ids }) => {
          let el;
          if (fi >= 0) el = document.forms[fi];
          else {   // no <form>: smallest ancestor containing all these controls
            const els = ids.map(i => document.querySelector(`[data-oa="${i}"]`)).filter(Boolean);
            el = els[0]; while (el && el.parentElement && !els.every(x => el.contains(x))) el = el.parentElement;
            for (let k = 0; k < 2 && el && el.parentElement; k++) el = el.parentElement;   // include nearby heading
          }
          if (!el) return { own: '', ctx: '' };
          const btns = [...el.querySelectorAll('button, input[type=submit]')].map(b => b.innerText || b.value || '').join(' ');
          // context: the nearest heading before the form + the section around it
          let heading = '';
          const hs = [...document.querySelectorAll('h1,h2,h3,h4')];
          for (const h of hs) if (h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) heading = h.innerText;
          let anc = el; for (let k = 0; k < 2 && anc.parentElement && anc.parentElement !== document.body; k++) anc = anc.parentElement;
          const norm = t => (t || '').replace(/\s+/g, ' ');
          return { own: norm(el.innerText + ' ' + btns).slice(0, 5000), ctx: norm(heading + ' ' + (anc.innerText || '')).slice(0, 2500) };
        }, { fi, ids: fields.map(f => f.i) }).catch(() => ({ own: '', ctx: '' }));
        groups.push({ frame: fr, fi, fields, text: ftext.own, ctx: ftext.ctx });
      }
    }
    const PRIVACY_FORM = /opt.?out|do not (sell|share)|don.?t (sell|share)|delet|remov|suppress|erase|privacy (request|rights|choices)|data (subject|request|access)|consumer (rights|request)|ccpa|cpra|gdpr|personal (information|data) request|your rights/i;
    const NOT_OPTOUT = /newsletter|subscribe|stay up to date|sign ?up|create (an )?account|get (a|your) demo|book a demo|request a demo|free trial|start (your )?(free )?search|search (public )?records|search now|find (people|anyone|a person)|log ?in|sign ?in|password/i;
    const judged = groups.map(g => {
      const nonChoice = g.fields.filter(f => !['checkbox', 'radio'].includes(f.type));
      const emailOnly = nonChoice.length > 0 && nonChoice.every(f => f.type === 'email' || /e-?mail/.test(f.own));
      const privacyFrame = g.frame !== page.mainFrame() && /privacy|onetrust|trustarc|transcend|ketch|osano|datagrail|securiti|dsar/i.test(g.frame.url());
      const looksPrivacy = PRIVACY_FORM.test(g.text) || PRIVACY_FORM.test(g.ctx) || privacyFrame;
      // newsletter / search / sign-up wording in the form OR its heading/section rejects it,
      // unless the form itself opens with opt-out wording
      const bad = (NOT_OPTOUT.test(g.text) || NOT_OPTOUT.test(g.ctx)) && !/opt.?out|delet|do not sell/i.test(g.text.slice(0, 600));
      return { ...g, ok: looksPrivacy && !bad && !emailOnly && nonChoice.length >= 1, why: bad ? 'newsletter/search/sign-up form' : emailOnly ? 'email-only form' : !looksPrivacy ? 'form text is not a privacy request' : '' };
    });
    const good = judged.filter(g => g.ok).sort((a, b) => b.fields.length - a.fields.length);
    let frame = page.mainFrame(), vis = [], formIndex = -1;
    if (good.length) { frame = good[0].frame; vis = good[0].fields; formIndex = good[0].fi; }
    else if (groups.length) {
      res.status = 'skipped: no opt-out form on page';
      res.detail = [...new Set(judged.map(g => g.why).filter(Boolean))].join(', ');
      res.screenshot = await shot('notprivacy'); return { ok: false, res, status: res.status };
    }
    if (!vis.length) {
      const hasEmailHint = /e-?mail us|send (an )?e-?mail|contact us at|@/.test(text) && PRIVACY_PAGE.test(text);
      const walled = /captcha error|verify you are human|checking your browser|access denied|are you a robot/i.test(text)
        || await page.locator('.cf-turnstile, iframe[src*="challenges.cloudflare.com"]').count() > 0;
      res.status = walled ? 'blocked (bot wall)' : hasEmailHint ? 'no form (email or instructions only)' : 'no form on page';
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
        const self = /myself|i am the consumer|self|own behalf|the data subject|i am the person whose/.test(f.hay) && !/agent/.test(f.hay);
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
      if (m.dob && !(f.required || /\*|\brequired\b/.test(f.own))) continue;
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
      if (m.unknown) { if ((f.required || /\*|\brequired\b/.test(f.own)) && !f.value) unknownRequired.push(f.hay.slice(0, 60)); continue; }
      if (m.v) {
        let v = String(m.v);
        // phone fields that cap length or ask for digits: give 10 plain digits, never a cut-off number
        const ml = await loc.evaluate(e => e.maxLength).catch(() => -1);
        if (/^[\d\s().+-]{7,}$/.test(v) && (/digits|10 digit/i.test(f.hay) || (ml > 0 && ml < v.length))) v = v.replace(/\D/g, '').slice(-10);
        if (ml > 0 && ml < v.length) { m.v = null; }
        else { await loc.fill(v, { timeout: 3000 }).catch(() => {}); }
      }
      if (m.v) { filled.push(f.hay.split(' ').slice(0, 3).join(' ').slice(0, 30)); }
    }
    res.filled = filled.join('; ');
    const stillEmpty = await frame.$$eval('input, select, textarea', (els, fi) => els.filter(e => {
      if (fi >= 0 && e.form !== document.forms[fi]) return false;
      const st = getComputedStyle(e), r = e.getBoundingClientRect();
      if (st.display === 'none' || st.visibility === 'hidden' || !r.width) return false;
      if (!(e.required || e.getAttribute('aria-required') === 'true')) return false;
      if (e.type === 'checkbox') return !e.checked && !/resident/i.test(e.closest('label,div')?.innerText || '');
      if (e.type === 'radio') return !document.querySelector(`input[type=radio][name="${CSS.escape(e.name)}"]:checked`);
      if (e.tagName === 'SELECT') return e.selectedIndex <= 0 && !e.value;
      return !e.value;
    }).map(e => (e.name || e.id || e.placeholder || e.type).slice(0, 40)), formIndex).catch(() => []);
    for (const x of stillEmpty) if (!unknownRequired.includes(x)) unknownRequired.push(x);
    const hasIdentity = filled.length >= 2;
    const captcha = (await page.locator(CAPTCHA_SEL).count()) + (await frame.locator(CAPTCHA_SEL).count().catch(() => 0)) > 0;
    res.screenshot = await shot('filled');
    const chosen = good.length ? good[0] : null;
    const tail = chosen ? chosen.text.slice(-40) : '';   // ends with the form's button labels
    if (chosen && /\b(search|find|look ?up)\b/i.test(tail) && !/submit|send|request|remove|delete|opt.?out/i.test(tail)) {
      res.status = 'needs your listing: search-first opt-out (find your record, then remove it)'; return { ok: false, res, status: res.status };
    }
    if (chosen && /are you (a )?human|what is (one|two|three|four|five|six|seven|eight|nine|\d+)\s*(\+|plus|-|minus)|solve.{0,20}(sum|math)/i.test(chosen.text)) {
      res.status = 'needs CAPTCHA (form filled, not submitted)'; res.detail = 'math/text question in form'; return { ok: true, captcha: true, res, frame, status: res.status };
    }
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
  if (/thank(s| you) for (subscribing|signing up|your interest)|you.?re (now )?subscribed|successfully subscribed|welcome aboard/i.test(after))
    return 'WRONG FORM: subscription/sign-up confirmation - check screenshot';
  if (/please (complete|solve|verify) the (re)?captcha|captcha (is )?required|captcha (failed|invalid)/i.test(after)) return 'needs CAPTCHA (appeared on submit)';
  if (NEEDS_EMAIL.test(after)) return 'submitted - confirm via email link';
  if (/please (select|fill|complete|enter|check)|is required|required field|field is required|invalid|couldn.?t complete|verification (failed|couldn)/i.test(after) && !/thank you|has been (received|submitted)/i.test(after))
    return 'not submitted: form showed an error - check screenshot';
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
