# International marketplaces and directories: data-about-people providers

File: `intl_marketplaces.csv` (header `name,website,country,category,source_url`).
There is one row per company per source, so the same company appears several times
across sources (e.g. Acxiom, Experian, TransUnion). Collected 2026-12-01.
Total: **694 rows**, about **560 distinct names** after rough normalisation. That figure is
indicative only and has not been domain-deduplicated.

**Warning:** `count_brokers.py` merges every `manual/*.csv` into its registry count, so
this file will be merged too on the next run. If the registry count should stay
US-registry-only, move the CSV out of `manual/` or exclude it.

## Inclusion rule

A company is included when a retrieved listing or directory entry shows that it sells
or licenses data **about individual people, households or their devices**. That covers:

- consumer marketing and contact data
- B2B people and contact data
- audience segments
- identity graphs and onboarding
- device location and foot-traffic panels
- consumer credit, risk and identity-verification data
- person-level purchase panels
- homeowner and property-owner contact data

Excluded:

- weather, financial-market and ticker data
- POI and place-only data
- census and aggregate geodemographics with no person- or household-level product
- contextual and brand-safety vendors
- attribution and measurement SDKs (MMPs)
- CDPs and other SaaS tools
- consultancies and agencies
- marketplaces and directories themselves (Datarade, Snowflake, AWS Data Exchange,
  Narrative, Amass Insights)

Exclusions were judged from the listing text and are noted per source below. Only
company names that appear in the retrieved pages or data are used. Country is filled
only where the source makes it clear: `GB` for DMA UK members, and `DE` where the
company name contains "Deutschland". Otherwise it is blank.

## Sources and row counts

| Source | URL | Retrieved | Rows |
|---|---|---|---|
| The Trade Desk partner directory, partner type "Data" | https://www.thetradedesk.com/our-partners/partner-directory | All 677 directory cards loaded with Playwright (clicking "Load more"); 263 tagged Data | 240 |
| Snowflake Marketplace providers (public guest API used by app.snowflake.com) | https://app.snowflake.com/marketplace/providers | All 4,466 public listings (1,145 provider names); keyword pre-filter on listings in Identity, Demographics and Marketing categories plus person-level terms, then manual review | 132 |
| Eyeota (Dun & Bradstreet) "Branded Data Partners" logo wall | https://www.eyeota.com/partners | Logo alt-texts in the Branded Data Partners section | 87 |
| DDV (Germany) member directory, categories Adressen B-to-B / B-to-C / Permission-based, Listbroking B2B/B2C, Listmanagement B2B/B2C | https://www.ddv.de/verband/mitgliederverzeichnis | Public search form, one query per category; 78 unique members | 75 |
| Oracle Data Cloud Data Directory (former BlueKai marketplace; historical) | https://www.oracle.com/webfolder/assets/cloud-data-directory/index.html | "<Partner> Data 101" sections | 48 |
| The Markup, location data industry list (2021) | https://github.com/the-markup/location-data-industry (location-data-companies.csv) | 47 companies | 42 |
| DMA UK member directory, speciality "Data" | https://www.dma.org.uk/membership/member-directory | Public Typesense search used by the page; 46 Data members | 26 |
| AWS Data Exchange, category "Retail, Location & Marketing Data" | https://aws.amazon.com/marketplace/search/results?FULFILLMENT_OPTION_TYPE=DATA_EXCHANGE | Public discovery API: 1,895 listings from 121 vendors; same keyword pass, then manual review | 25 |
| FTC location-data cases and EFF reporting | see `source_url` per row: wilmerhale.com, therecord.media, yalejreg.com, eff.org | X-Mode Social, Outlogic, InMarket, Kochava, Gravy, Venntel, Mobilewalla, Fog Data Science; plus the companies named in the EFF June 2022 article | 19 |

### Per-source exclusions

- **The Trade Desk** dropped 22 Data-tagged partners that are not person-level data
  sellers: DoubleVerify, Integral Ad Science, Peer39, Grapeshot, The Weather Company,
  Weather Alpha, Pelmorex, Adjust, AppsFlyer, Branch, Singular, mParticle, Upwave,
  Happydemics, Lumen, LoopMe, Invoca, Simon Data, STR, Kinsa Insights, Aurora and
  Beatgrid. A duplicate Lotame entry was also collapsed.
- **Retailers** that sell shopper audiences on The Trade Desk (Kroger, Walmart, CVS
  Media Exchange and others) are kept because they license data about people.
  Downstream filtering may want to drop them.
- **Oracle** entries exclude Oracle's own products, plus Are You a Human and Solve Media
  (CAPTCHA and ad vendors).
- **The Markup** list excludes the marketplaces themselves and Amass Insights.
- **DMA UK** excludes 20 Data-speciality members that are agencies, consultancies,
  software firms or publishers, or whose summary does not say they supply data.
- **DDV** excludes three software vendors: Optimizely, Mapp Digital and stehli software.
  Some DDV names are truncated where the site wraps lines; three were completed from
  the page text.

## Sources tried but not usable

- **Datarade** (datarade.ai; category and provider pages): returns a Cloudflare managed
  challenge (HTTP 403 "Just a moment...") to curl, WebFetch and headless Chromium.
  This was not bypassed. The Wayback Machine (web.archive.org) was unreachable
  (connection reset). As a result, **no Datarade provider rows** are included.
- **LiveRamp Data Marketplace / partner directory** (partner-directory.liveramp.com/t/categories/data):
  the same Cloudflare challenge. Only the claimed total was captured (below).
- **Narrative I/O marketplace** (app.narrative.io/platform/marketplace): the
  data-product and provider listing needs a login ("Sign in to browse data products,
  the attributes they carry and the providers who supply them").
- **ADMA / Marketing Association of Australia** (marketingassociation.au/about/our-members/):
  no public member list on the page.
- **FEDMA**: its members are national associations, so there is no company list to take.
  US DMA/ANA list-broker directories were not found as public lists.
- **NextMark list-manager directory**: no current public directory was found.
- **ftc.gov**: press releases return 404 to scripted requests. FTC case facts were taken
  from law-firm and press write-ups (URLs in the rows).

## Claimed totals (exact quotes)

| Source | Claim | URL | Notes |
|---|---|---|---|
| LiveRamp | "Go beyond first-party targeting with behavioral, geographic, transaction-level, and CTV audiences from 200+ trusted data sellers." and "LiveRamp's Data Marketplace is a centralized, neutral marketplace that connects data buyers with trusted third-party data from 200+ data sellers and 650+ partners." | https://liveramp.com/data-marketplace/ | LiveRamp's FY2025 10-K, per search summary, says the marketplace offers third-party data from more than 200 data providers. |
| Snowflake Marketplace | "1,156 Providers" (Browse Providers page) | https://app.snowflake.com/marketplace/providers | API `totalResultCount` = 1156; 4,466 public listings. |
| AWS Data Exchange | Search facets for fulfilment type DATA_EXCHANGE: "Data Products" 5,244 listings; "Retail, Location & Marketing Data" 1,895 listings; vendor facet lists 306 vendors | aws.amazon.com/marketplace (discovery API) | These are facet counts, not a quote. |
| Eyeota | "We collaborate with 90+ premium branded data partners who supply rich, ethically sourced audience segments across B2B, B2C, and industry-specific categories." | https://www.eyeota.com/partners | 87 logos shown. |
| Oracle Data Cloud | "…leveraging the 40+ data partner solutions in our marketplace." | https://www.oracle.com/webfolder/assets/cloud-data-directory/index.html | Historical; Oracle has since exited the business. |
| The Trade Desk | "Get started with our ever-growing marketplace of premier providers across inventory, measurement and data." | https://www.thetradedesk.com/our-partners/partner-directory | No number given; the directory showed 677 cards, 263 tagged Data. |
| DMA UK | Directory search returned `found: 333` members, 46 with speciality "Data" | https://www.dma.org.uk/membership/member-directory | Count, not a quote. |
| DDV | 857 members as of 20.02.2024 (379 natural persons, 478 legal entities) | https://www.lobbyregister.bundestag.de/suche/R000076 | From a search-result summary of the Bundestag Lobbyregister entry; not re-fetched. |
| Datarade | Figures from secondary sources only: "500+ data providers" (Datarade LinkedIn, https://linkedin.com/company/datarade); "over 2,000 providers" (https://brightdata.com/blog/web-data/best-data-marketplaces); "over 2600 data providers" (https://findailist.com/tools/datarade); "1,500+ data providers" (https://hpi.de/en/connect/entrepreneurship/hpi-alumni-startups/datarade.html) | various | Seen in search summaries only; datarade.ai could not be fetched. The primary claim is unverified. |
| The Markup | 47 location-data companies in its dataset | https://github.com/the-markup/location-data-industry | |

## Reproducing

Raw downloads and scripts are in the session scratchpad (not durable):
`/tmp/claude-0/-home-user-ken/4fe62cd5-2234-50c1-8f27-e19cfc390c4c/scratchpad/intl_mkt/` (data) and
`/tmp/claude-0/-home-user-ken/4fe62cd5-2234-50c1-8f27-e19cfc390c4c/scratchpad/scripts/` (`ttd.js`, `sf_filter.py`,
`aws_fetch.py`, `dma2.js`, `ddv.js`, `build.py`).

The Snowflake and AWS include lists, with a category per company, are in `sf_include.json`
and `aws_include.json` in the data folder.
