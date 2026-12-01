# Opt-out agent

Visits each broker's opt-out page from `../out/optout_links.csv`, fills the privacy request
form with your details, and submits it. It runs unattended in a headless browser.

```
cp profile.example.json profile.json        # fill in your details (never committed)
node run.js --profile profile.json --mode dry --limit 50    # fill forms + screenshot, submit nothing
node run.js --profile profile.json --mode live              # submit
```

Each run writes `runs/<time>-<mode>/` (git-ignored, because the screenshots show your details):
- `results.csv`: one row per opt-out page, with its status, the fields filled and a screenshot path
- `todo.md`: what's left for you, grouped by what it needs
- `shots/`: before and after screenshots

Live runs skip any page already submitted in an earlier live run, so re-running picks up only what's left.

## What it will and won't do

- It submits only on pages whose URL, title or headings mark them as a privacy, opt-out or
  deletion request. It skips contact and sales forms (anything asking for company, job title
  and similar).
- It fills only fields it recognises: name, email, phone, date of birth, address, city, state,
  ZIP and country. It chooses delete and opt-out request types, "myself" as the requester, and
  attestation checkboxes. It never fills agent or proxy fields or second address lines, and never
  ticks newsletter boxes or "California resident" unless your profile says CA.
- It won't submit a form while any required field is still empty.
- It doesn't solve CAPTCHAs or get around bot walls. Those pages are filled but left unsubmitted
  and go on the to-do list.
- It doesn't search people-search sites for your listing. Where a form wants your profile URL,
  add it to `profile_urls` in profile.json and re-run.
- It can't send emails or click confirmation links. Email-only brokers get a ready-to-send
  message in `todo.md`.

## Statuses

| Status | Meaning |
|---|---|
| submitted | form sent and the page showed a confirmation |
| submitted - confirm via email link | sent; click the link the broker emails you |
| submitted? | sent, but no confirmation text was seen; check the screenshot |
| ready (dry run) | form filled correctly; a live run will submit it |
| needs CAPTCHA | filled but not sent; finish it by hand |
| needs profile URL | find your listing on the site first |
| needs review | a required field wasn't understood (listed in `detail`) |
| no form / skipped / blocked / error | nothing was submitted |
