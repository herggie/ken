# Asia-Pacific data-broker sources (intl_apac.csv)

Retrieved 2026-12-01. CSV: `intl_apac.csv` (403 rows: Japan 348, South Korea 55). Header: name,website,country,category,source_url.

## Japan: PPC opt-out notifiers (オプトアウト届出事業者), 348 rows

- Registry page: https://www.ppc.go.jp/personalinfo/legal/optout/ (section "オプトアウト届出書の公表")
- Search/list: https://www.ppc.go.jp/personalinfo/preparation/optout/publication_2021/
  This is the public register under APPI Art. 27(2)/(3), as revised in 2020/2021. There is no PDF or Excel list: the page is a search form. Each page embeds a JSON list of operators with their notifications. All 11 result pages (50 notifications per page) were taken with the form's POST paging (`pageNum=0..10`, no filters).
- Totals: ResCount = 514 notifications from **348 notifying operators** (333 corporations, 15 individual sole traders). The latest notification is dated 2026-09-16.
- Rows: one per operator. The name is the registered name, NFKC-normalised, so full-width Latin becomes ASCII. For individual sole traders the trade name (屋号) is used instead of the person's name. The register gives no English or romanised names, so none were added.
- Website: taken from the field "届出者のホームページアドレス" in each operator's **latest** notification PDF (348 PDFs downloaded from https://www.ppc.go.jp/files/optout/). 340 of 348 have a website; 8 left that field blank. One filer (2021-100025) listed two sites, and the first was kept (houjinlist.com; the other is s-faxdm.com).
- Category:
  - `JP PPC opt-out notifier`: 273 operators whose latest notification is 新規 (new) or 変更 (change).
  - `JP PPC opt-out notifier (third-party provision stopped)`: 75 operators whose latest notification is 提供停止 (stopped). These are still on the public register.
- source_url: the operator's latest notification PDF.
- Not every notifier is a classic list broker. The register also includes newspapers, research firms, medical-data firms and similar. Every notifier has filed that it supplies personal data to third parties without consent (by opt-out).

## South Korea, 55 rows

### FSC MyData (本人信用情報管理業, 본인신용정보관리업) licensed operators
- https://www.fsc.go.kr/no010101/76672: FSC 보도참고 of 2021-10-13, PDF attachment "마이데이터 허가 현황('21.10.13. 기준)". It lists 46 full licensees (본허가) by name; the heading says 45. A further 12 firms held preliminary licences (예비허가); the heading says 11. Only the full licensees were included.
- https://www.fsc.go.kr/no010101/84780: FSC press release of 2025-06-18, "마이데이터 2.0 서비스 개시". It names the 27 MyData operators that launched MyData 2.0, plus the operators using the "어카운트 인포" link. KB손해보험 comes only from that second list.
- https://www.fsc.go.kr/no010101/87585: FSC of 2026-08-25, "마이데이터 발전방안" (annex PDF). **Official count: 57 companies operating MyData licensed business at end-July 2026** (38 financial, 19 non-financial). It also says 12 firms closed after licensing, including LG유플러스 and SK플래닛. No full current list is published there. LG유플러스 was added from this document.
- I merged entries under current names where the two FSC documents use different names for the same firm. Those rows read "X (formerly Y)": 국민은행→KB국민은행, 농협은행→NH농협은행, 대구은행→아이엠뱅크, 교보생명→교보생명보험, 하나금융투자→하나증권, 레이니스트→뱅크샐러드. The two corporate renames (대구은행→아이엠뱅크 and 하나금융투자→하나증권) are public knowledge and are not stated in the FSC documents.
- Some firms licensed by 2021 may have closed since (FSC: 12 closures). Rows from the 2021 list that are absent from the 2025 list keep the category "...list as of 2021-10-13".
- The 55 rows are a subset of all firms ever licensed. The official current count is 57, and I could not retrieve a full current list. The FSS FINE portal (fine.fss.or.kr) and mydatacenter.or.kr both refused connections from this environment.

### MSIT data trading operators (데이터거래사업자, Data Industry Act Art. 16 reporting): no rows
- msit.go.kr and kdata.or.kr could not be reached. msit.go.kr reset the connection. kdata.or.kr failed TLS chain verification with curl and returned HTTP 503 through WebFetch. Web searches found no published list or count. data.go.kr has no such dataset; its search results were unrelated.

### PIPC 개인정보관리 전문기관 (MyData under PIPA): no rows
- pipc.go.kr reset the connection with curl. WebFetch of https://www.pipc.go.kr/np/default/page.do?mCode=D030020030 worked, but it only describes the designation system and has no list of designated bodies. Searches found no count.

## China: no rows
- Shanghai Data Exchange (https://www.chinadep.com/) links to "数商企业汇总", the 中国数据市场服务商系统 at https://echosystem.chinadep.com/preview/hall. Its public API (`/dex-api/dsps/companyHall/`) returned 68 companies. All of them are third-party *service providers*: law firms (FWS-HGPG), asset appraisers, consultancies, software and security firms. None are data sellers, so none were added.
- Shanghai's "重点数商培育库", reported at about 1,300 firms, and the Shenzhen Data Exchange 数据商 roster: searches found no published list and no official count I could verify.

## Singapore, Australia, India: no rows
- No official data-broker registry or licensing list exists in these jurisdictions, and none was found. Australia's ACCC Digital Platform Services Inquiry discussed data brokers, but it is a report and not a register; I did not retrieve it. Singapore's PDPA and India's DPDP Act 2023 have no broker registration.
