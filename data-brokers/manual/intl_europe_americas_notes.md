# International data brokers (Europe, UK, Canada, Latin America, Africa): source notes

Output: `intl_europe_americas.csv` (columns: name,website,country,category,source_url). **182 rows.**
All sources were retrieved on 2026-12-01. Every row comes from a document that was actually downloaded or fetched. US state registries are not included. The single US row is Accusearch/Abika, which comes from a Canadian OPC finding.
Dedup key used: the normalised name plus the country. National subsidiaries of the same group (for example Experian UK, NL and ZA, or TransUnion UK, CA, BR, MX, ZA and KE) are kept as **separate rows** because they are separate legal entities. A worldwide dedup that works at group level should collapse them.

## Rows per source

| # | Source | URL | Rows |
|---|---|---|---|
| 1 | EDPB Support Pool of Experts, "Data Brokers Market Study" (R. d'Hauwers, BE SA). Finalised Nov 2025, v2 Apr 2026 | https://www.edpb.europa.eu/system/files/2026-04/spe_databorkersmarketstudy_en.pdf | 43 |
| 2 | Swedish Mediemyndigheten (formerly MPRT), tillståndsregister, filter "Utgivningsbevis för databas" | https://mediemyndigheten.se/tillstandsregister/?q=&search-type=14 (paged via /tillstandsregister/FetchMoreItems?page=N) | 27 |
| 3 | South Africa National Credit Regulator, register of registered credit bureaus | https://www.ncr.org.za/register_of_registrants/registered_cb1.php (pages 1-6) | 55 |
| 4 | IAB Europe TCF Global Vendor List v3 (version 187, lastUpdated 2026-11-26) | https://vendor-list.consensu.org/v3/vendor-list.json | 14 (rule below) |
| 5 | Die Wirtschaftsauskunfteien e.V. member list (DE credit agencies) | https://www.die-wirtschaftsauskunfteien.de/mitglieder | 5 |
| 6 | UK ICO "Credit" page (three main consumer CRAs) | https://ico.org.uk/for-the-public/credit/ | 2 (Equifax, TransUnion) |
| 7 | UK ICO statement on Upper Tribunal ruling (Experian enforcement notice) | https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2024/04/ico-statement-on-upper-tribunal-ruling/ | 1 (Experian Ltd) |
| 8 | Privacy International: complaints against seven companies (2018) | https://privacyinternational.org/examples/2979/privacy-international-files-complaints-against-seven-companies-wide-scale-and | 2 (Acxiom, Oracle; the CRAs are already counted) |
| 9 | Decision Marketing (UK trade press): ICO audits of GB Group, Acxiom, DLG, and the Cambridge Analytica follow-up naming Data8 | https://www.decisionmarketing.co.uk/news/data-firms-under-cosh-as-ico-ramps-up-political-probe ; https://www.decisionmarketing.co.uk/news/uk-data-giants-off-the-hook-over-cambridge-analytica | 3 |
| 10 | CNIL sanctions tagged "Courtier en données", plus the KASPR scraping sanction | cnil.fr pages (see the CSV) | 4 |
| 11 | noyb: CRIF data-source list (AT address brokers) and the press release | https://noyb.eu/sites/default/files/2025-09/List_CRIF_data_sources.pdf ; https://noyb.eu/node/1606 | 4 |
| 12 | NOS (NL) on Dutch DPA fines: Experian Nederland (2025) and Locatefamily.com (2021) | nos.nl articles (see the CSV) | 2 |
| 13 | Canada OPC: "Data Brokers: A Look at the Canadian and American Landscape" (2014), PIPEDA Findings #2019-005 (411Numbers), and the 2009 Accusearch/Abika findings | priv.gc.ca (see the CSV) | 6 |
| 14 | Brazil: ConvergenciaDigital on BCB cooperation agreements with the GBDs (Cadastro Positivo credit bureaus) | https://convergenciadigital.com.br/?p=25181 | 5 |
| 15 | Mexico: BBVA explainer listing the 3 sociedades de información crediticia | https://www.bbva.com/es/mitos-realidades-buro-credito/ | 3 |
| 16 | Kenya: Central Bank of Kenya directory of licensed CRBs (PDF sits under a 2016 upload path) | https://centralbank.go.ke/wp-content/uploads/2016/06/Directory-of-Licenced-Credit-Reference-Bureaus.pdf | 3 |
| 17 | Nigeria: BusinessDay on the 3 CBN-licensed credit bureaus | https://businessday.ng/personal-finance/article/how-credit-bureaus-are-expanding-access-to-credit-in-nigeria/ | 3 |

How authoritative the sources are: 1-7, 10, 13 and 16 are official regulator, register or EU-body documents. 5 is an industry association. 8 and 11 are NGOs. 9, 12, 14, 15 and 17 are press or third-party sources reporting regulator facts.

## Counts found (with exact quotes)

- **EDPB study (Belgium only; no EU-wide count is given):** "More than 40 data brokers and providers active in Belgium were identified in the study." The table in section 3.1 lists 43 entities, and all 43 are in the CSV. The study also says: "Using these codes, 7,864 companies operating in Belgium were identified. However, the approach quickly proved ineffective" (NACEBEL codes; this is *not* a broker count). It covers eight types: personal data brokers, AI platforms integrating personal data, business data brokers, data pools and cleanrooms, data marketplaces, self-generated data providers, data brokers with user control, and aggregated data providers with re-identification risk. Only 5 of the 43 are classed as "Personal Data Broker".
- **Sweden:** the register reports `data-total-count="1614"` for "Utgivningsbevis för databas". All 1,614 entries were downloaded and parsed (snapshot in the scratchpad: intl_eu/mm_all.json). The large majority are newspapers, organisations, churches and similar. **Rule for the 27 SE rows:** the certificate holder runs a database that, by its name or its well-known function, is a person or phone lookup, background or court/criminal-records lookup, consumer credit reference, or vehicle-owner lookup service. Each company gets one row, even when it holds several certificates (Marknadsinformation i Sverige AB, for example, holds Personkontakt.se, Bostadskontakt.se and Företagskontakt.se). This classification is mine and was made from the names. Pure company-information databases (Proff, Bolagsfakta, Bisdata/alltombolag, Checko, Roaring, Retriever, etc.) were **excluded** even though they publish personal data on board members. One holder is a sole proprietor (Krimkoll), and the row uses only the site name.
- **South Africa NCR:** "Records found: 55" registered credit bureaus. All 55 are included. One record (NCRCB27) had an empty Full Name, so its trading name "Smart Information Bureau (Pty) Ltd" is used.
- **IAB TCF GVL v3 (version 187, 2026-11-26):** **1,244 vendor entries, of which 1,039 are active (no deletedDate).** These are recorded here only and not added as rows. **Rule for the 14 GVL rows:** active vendors that declare Feature 1 ("Match and combine data from other data sources") AND Purpose 3 ("Create profiles for personalised advertising", consent or legitimate interest) AND whose name contains "data" (case-insensitive). GVL has no country field, so country is "unspecified (IAB TCF GVL)" and the website is the domain of the declared privacy URL. Known brokers that are on the GVL but fail the name test (for example Acxiom id 830, Experian LTD 877, Epsilon 24/95, LiveRamp 97, Eyeota 120, Datonics 1539, Semasio 84, Mobilewalla 581, Bombora 163, adsquare 66) were **not** added from the GVL.
- **UK ICO:** "The three main consumer CRAs in the UK are Equifax, Experian and TransUnion." On Experian: "We issued the Enforcement Notice to Experian Limited in October 2020 following a two-year investigation into how the company and two other major credit reference agencies (CRAs) were using the personal information of UK adults for direct marketing purposes." The ICO also said "The credit reference agency industry holds data on almost every adult in the UK." No count of UK data brokers was found.
- **CNIL:** no count. Each sanction page says the CNIL "s'est intéressée aux pratiques des professionnels ... qui procèdent à la revente de données, y compris des nombreux intermédiaires de cet écosystème appelés courtiers en données".
- **noyb/CRIF (AT):** "most of the address data in the CRIF database comes from address brokers AZ Direct (Bertelsmann Group), Compass-Verlag and DPIT"; "AZ Direct has sold a total of more than 7 million data records to CRIF".
- **Canada OPC 2014:** "In Canada, there are two main credit bureaus, Equifax and TransUnion". FCAC (via WebFetch) refers to "Canada's 2 main credit bureaus". No count of Canadian data brokers was found.
- **Kenya:** the directory lists 3 licensed CRBs. **Nigeria:** "there are only three national credit bureaus licensed by the Central Bank of Nigeria". **Mexico:** "En México existen tres empresas que funcionan como buró de crédito". **Brazil:** 5 GBDs under the BCB cooperation agreement. An earlier report says the first 4 were registered for the Cadastro Positivo.

## Not accessible or not done

- The EDPB URL as given (2026-03/...databorkers...) returned 404. The April 2026 v2 at the 2026-04 path was used instead.
- **ICO 2020 report** "investigation into data protection compliance in the direct marketing data broking sector" (PDF and HTML page) returned 404 on the redesigned ICO site. The Equifax/TransUnion executive summaries and the Experian enforcement notice PDF also returned 404. web.archive.org reset the connection. The ICO has said three non-CRA brokers were investigated "separately", but no ICO document naming them was retrieved. GBG, DLG, Acxiom and Data8 come from trade press and the PI complaint instead.
- **UK DMA list-broker member directory**: not retrieved. **German Adressverlage / DDV member list**: no public list found. The LfD Niedersachsen leaflet and the Verbraucherzentrale pages name no companies. The only German rows are the 5 credit agencies.
- **Brazil ANPD** (gov.br) returned HTTP 401 to both curl and WebFetch, so the Telekall sanction (the first ANPD sanction, for selling contact lists) and the Claro/Serasa proceeding could not be read. No rows were taken from them. The BCB Cadastro Positivo page is a JS app with no list in the HTML.
- **Mexico** official SHCP/Banxico list: not retrieved. The Gaceta Diputados PDF returned 403. The BBVA explainer was used instead.
- canada.ca (FCAC) failed through curl (HTTP/2 error / empty reply). WebFetch confirmed Equifax and TransUnion.
- Dutch AP pages for the Experian and Locatefamily decisions returned 404, so NOS reporting was used. The EDPB node for Locatefamily also returned 404.
- Not attempted for lack of time: Norway, Finland and Denmark registers; the Spanish AEPD and Italian Garante broker sanctions; Argentina and Chile credit bureaus; other African credit-bureau registers.
