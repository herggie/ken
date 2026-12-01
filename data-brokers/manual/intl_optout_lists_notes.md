# Non-government data broker lists (opt-out services, community lists, NGO/research)

Companion to `intl_optout_lists.csv` (2,873 rows). Columns: `name,website,country,category,source_url`.
There is one row per company per source. Duplicates across sources are expected and left for `count_brokers.py` to merge.
A rough dedup by domain or normalized name gives about 1,780 distinct entries. Treat that number as an estimate, not a count.

Retrieved 2026-12-01. Raw downloads are in the session scratchpad (`intl_optout/`), and the builder script is `build_intl.py` there.

## Conventions

- **country**: blank unless the source states the country, or the site's ccTLD is a country code (for example `.co.uk` gives United Kingdom and `.de` gives Germany). For datarequests.org it comes from `relevant-countries` when exactly one country is listed. Incogni's "Coverage" column (US, EU, CA) shows where Incogni will remove you, not where the broker is based, so it is not used as country. US-based sites are mostly left blank.
- **category**: the source's own type label, plus the name of the list. No category contains the words that `count_brokers.py` treats as official or registry rows.
- **Dropped everywhere** (not data brokers): donotcall.gov, optoutprescreen.com, dmachoice.org, aboutads.info, NAI, DAA, EDAA, Google Ads, visa.com, the DMA, and csob.cz (a retail bank).

## Sources and row counts

| # | Source | URL | Rows | Notes |
|---|---|---|---|---|
| 1 | BADBOOL (yaelwrites, "Big Ass Data Broker Opt-Out List") | https://github.com/yaelwrites/Big-Ass-Data-Broker-Opt-Out-List (raw README, updated 31 Oct 2026) | 72 | 43 `###` entries under People Search Sites. Adds brands the list names as owned by Intelius (18), BeenVerified (2) and White Pages (411.com), plus the credit bureaus and NPI aggregators in its other sections. |
| 2 | BADBOOL gap chart (Google Sheet linked from BADBOOL) | https://docs.google.com/spreadsheets/d/115L6LpQg_UX638IyUfdwGhRS7dIU3lKwz6fjAcDtE-0/ | 50 | Shows which people-search sites EasyOptOuts, DeleteMe, Data Seal, Incogni, Kanary, OneRep and Optery cover. |
| 3 | Optery open-source data broker directory | https://github.com/optery/optery-data-brokers-directory (`data/data-brokers.csv`) | 956 | Has names, websites, types and tiers. By type: People Search 386, Marketing 285, B2B Lead Gen 127, Business Search 72, Profile 46, Phone Directory 37, blank 3. Includes non-US sites such as radaris.de and dastelefonbuch.de. |
| 4 | Incogni, "Data Brokers Incogni covers" | https://blog.incogni.com/data-brokers-incogni-covers/ | 420 | Full table of name, website, sensitivity, category and coverage. Categories: People Search 277, Marketing 127, Risk Mitigation 11, Recruitment 5. Coverage: only 4 are EU-only and 41 include EU. No separate Incogni EU or UK list was found. |
| 5 | DeleteMe, "Sites We Remove From" | https://joindeleteme.com/sites-we-remove-from/ (updated 09/17/26) | 406 | The page lists 969 domains. Kept: 407 in a plan tier (`*`, `**`, `***`, `****`, `ᵒ`) or the International plan (`~`, 161 domains, mostly UK, CA, AU, EU and BR). Dropped: 562 "Custom Request" (`^`) domains, which include amazon.com, airbnb.com and news sites. google.com (Platinum tier) was also dropped as an excluded domain. |
| 6 | EasyOptOuts, "Sites We Cover" | https://easyoptouts.com/sites | 228 | Sites supported directly, sites supported only in privacy-law states, and indirectly-supported sites. Also includes 3 PeopleConnect sites named as unsupported. donotcall.gov is excluded. |
| 7 | Kanary site list | https://www.kanary.com/remove-from-sites (JSON behind the page: https://my.kanary.com/api/sites-we-remove-from/, last_updated 2026-11-30) | 257 | 285 sites in total. Kept only `category: data_broker` (257). Dropped social media (17), search engines (6), LLMs (2) and uncategorized (3). |
| 8 | DuckDuckGo Personal Information Removal | https://duckduckgo.com/duckduckgo-help-pages/privacy-pro/personal-information-removal/list-of-supported-data-brokers (updated 5 Nov 2026) | 68 | Names only, no URLs. |
| 9 | datarequests.org / Datenanfragen.de company database (NGO) | https://github.com/datenanfragen/data (fetched file by file via jsDelivr and raw.githubusercontent) | 87 | Companies tagged `addresses` (address/list brokers) or `credit agency`. Mostly DE, AT, CH and GB, plus global B2B contact brokers. Got 2,931 of 2,998 company files (67 returned 404 on both mirrors). The `ads` category (348) is not included. |
| 10 | Xandr data-marketplace file (found by Wolfie Christl / Cracked Labs; published by The Markup) | https://github.com/the-markup/xandr-audience-segments (CSV, 651,463 segments, May 2021). Context: https://wolfie.crackedlabs.org/en/xandrfile | 93 | All 93 distinct "Data Provider Name" values, including EU and AU providers (Emetriq, Sirdata, Weborama, Eyeota, Gourmet Ads, Netsprint and others). A few are contextual or verification vendors rather than personal-data brokers (DoubleVerify, Integral Ad Science, Adloox, Meetrics, WhiteOps, Grapeshot, Peer39). The CSV keeps them, labelled as Xandr data providers. |
| 11 | glamrock/data-brokers (Griffin Boyce; cited by BADBOOL; last updated 2019) | https://github.com/glamrock/data-brokers/blob/master/data-brokers.md | 41 | Company headings under Credit Reporting, Data Brokers, Online Marketing (Oracle) and Direct Marketers. Industry bodies and do-not-call registers are excluded. |
| 12 | thumpersecure "opt-out-manual-2026" (community) | https://github.com/thumpersecure/opt-out-manual-2026 (`docs/data.js`) | 170 | Sections `mainSites`, `additionalSites` and `dataBrokerSites`. Of 171 entries, visa.com is excluded. |
| 13 | Privacy International, 2018 GDPR complaints | https://privacyinternational.org/advocacy/2426/our-complaints-against-acxiom-criteo-equifax-experian-oracle-quantcast-tapad | 7 | Acxiom and Oracle (data brokers), Criteo, Quantcast and Tapad (ad-tech), Equifax and Experian (credit referencing). |
| 14 | OfflistMe "Data removal by country" guides | https://www.offlist.me/data-removal-by-country/ (16 country pages) | 11 | Only the companies each page names: Equifax Australia, illion and Experian (AU); Canada411 and 411.ca (CA); PagesBlanches/PagesJaunes (Solocal) (FR); SCHUFA, Das Telefonbuch and Das Örtliche (DE); Irish Credit Bureau (IE); 192.com (UK). The other country pages name categories only. |
| 15 | Dagens PS, Swedish "how to disappear from the web" guide | https://www.dagensps.se/privatekonomi/guide-sa-forsvinner-du-fran-natet/ | 7 | Mrkoll, Eniro, Ratsit, Birthday, Hitta, Upplysning, and Merinfo (the source spells it "Merainfo.se", so its website is left blank). |
| | **Total** | | **2,873** | |

## Claimed totals (exact quotes)

- **Optery** (https://www.optery.com/data-brokers/): "With detailed profiles for over 930+ data brokers"; "930+ sites covered"; the filter shows "934 DATA BROKERS". The GitHub README says "detailed profiles for more than 956 data brokers", and the CSV has 956 rows.
- **Incogni** (https://incogni.com/data-brokers): "Incogni automated removal services covers 420+ data brokers"; "remove your info from 85 data broker for free". The covered-list page says "you can remove your personal data from hundreds of data brokers" and has 420 rows.
- **DeleteMe** (https://joindeleteme.com/sites-we-remove-from/): "We Remove Private Information from 969 Data Brokers". The page lists 969 domains, 562 of them custom-request only.
- **EasyOptOuts** (https://easyoptouts.com/ and /sites): "We Cover 200+ Data Brokers + People Search Sites"; "We opt you out of the 200+ most visible data brokers and people-search sites."
- **Kanary** (https://www.kanary.com/remove-from-sites): "4,378,914 Privacy requests and opt outs sent"; "55,482 Unique sites where we've found personal information". The API returns 285 sites, 257 of them data brokers. A web search summary also cited "325+ harmful sites" from Kanary's blog and "68k unique sites" from its FAQ; I did not verify those on the pages.
- **Privacy Bee** (https://privacybee.com/): "Remove Your Info From 1,393 Data Brokers"; "Privacy Bee removes your info from 1,393 data brokers and 185,187 more sites". The named list is only inside the logged-in app (hive.privacybee.com/brokers), so no rows.
- **Aura** (https://www.aura.com/data-broker-removal): "Aura sends opt-out requests to 525+ data broker sites"; "Data Removal from 525+ Data Broker & People Search Sites, Junk Mailers, Google Search". No named list is published, so no rows.
- **BADBOOL** (README): California "DROP portal ... to demand deletion of personal data from 500+ registered data brokers"; "there are over a dozen different data broker opt-out services".
- **OfflistMe** (country pages): "Explore 1,034 US/global data brokers".
- **PoPETs 2025 / arXiv 2505.06989v3**, "Measuring the Accuracy and Effectiveness of PII Removal Services" (https://arxiv.org/html/2505.06989v3): "DeleteMe and Optery are the two services with the largest data broker coverage, 759 and 743 respectively"; "Given that there are approximately 5,000 data brokers in operation ... the coverage offered by the removal services (1,759 data brokers ...)". This is the union across 18 services. The paper does not publish its domain list, and its GitHub repo (HHHeJiahui/Data-Broker-Extractor) contains only the browser plugin, so no rows.
- **Cracked Labs, Xandr file** (https://wolfie.crackedlabs.org/en/xandrfile): "the largest piece of evidence revealing how hundreds of data brokers trade personal data on everyone"; "more than 650,000 'segments'". The CSV has 93 distinct data providers.
- **Mozilla Monitor**: a Mozilla support-page revision (found through search) changed "190 data brokers" to "data brokers". The page itself would not render.

## Sources tried but not retrieved

- **OneRep / Mozilla Monitor Plus**: onerep.com/sites-we-remove-from returns 403 (bot wall) to both curl and WebFetch. The search snippet title is "Onerep removes personal information from 877 data brokers". The Wayback Machine is unreachable from this environment (connection reset), and the Mozilla SUMO page needs JavaScript.
- **Removaly**: removaly.com fails at the proxy (CONNECT 502). No list was found.
- **Privacy Bee**: the list is behind a login. **Aura**: no list is published. Not retrieved.
- **Consumer Reports / Tall Poppy "Data Defense" (Aug 2024)**: the PDF and press pages return 403. A search summary named the 13 tested sites, but I did not retrieve the document, so they are not added. Most are already in the CSV through other sources.
- **Duke Sanford data broker reports**: not added. They generally anonymize the brokers studied.
- **Cracked Labs reports** (for example "Corporate Surveillance in Everyday Life"): only the Xandr provider list was machine-extractable. The prose reports were not hand-coded.
- **Privacy Rights Clearinghouse data-broker database**: it is built from US state registries, which are already covered, so it was skipped.
- **Sweden (DFRI, Lawline, hurbra.se), Germany and Australia searches**: pages either failed (404, 512, or empty JavaScript) or named nothing beyond the sites above. Swedish sites such as Lexbase and Krimfup appeared only in search snippets, so they are not added.
- **OSINT lists** (awesome-osint, OSINT Framework, OSINT-for-countries) were retrieved but not used. They mix brokers with government registries and generic tools, and OSINT-for-countries holds only meta-links.
