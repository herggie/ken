# Data broker counter

Counts every distinct data broker listed in the official government data-broker
registries, deduplicated across states.

```
python3 count_brokers.py            # fetch everything fresh, merge, write out/report.md + out/brokers.csv
python3 count_brokers.py --offline  # re-merge using the copies already in raw/
```

Needs Python 3 + `openpyxl`, plus Node + Playwright for the Texas export.

## Sources

| Registry | How it's pulled | Freshness |
|---|---|---|
| California CPPA (current, 2024, 2025, legacy AG list) | CSV download | live |
| Texas Secretary of State | headless browser clicks "Export to Excel" (`tx_export.js`) | live |
| Vermont, Oregon | Privacy Rights Clearinghouse merged dataset (CC BY-NC-SA 4.0) | spring 2025 snapshot |

Vermont's and Oregon's live searches sit behind CAPTCHAs, which this tool does not
bypass. To refresh them, export the list by hand and drop the CSV/XLSX into `manual/`.
Any file there with a name column (website optional) gets merged in.

## How deduplication works

Rows merge when they share a website domain or a normalized company name (suffixes
like Inc/LLC removed, d/b/a names split out, near-identical typos merged). Corporate
siblings on one website count as one broker. For example, TransUnion and Neustar share
transunion.com. Run on PRC's 2025 data alone, this logic gives 746 brokers against
PRC's published 750.

## What the number does and doesn't mean

It is the exact count of data brokers that registered with a US state. It is not the
number of data brokers in the world. Only California, Texas, Vermont and Oregon run
registries, PRC found hundreds of brokers registered in some states but not others,
and no country keeps a comprehensive list. Commonly quoted global estimates of about
4,000–5,000 can't be traced to a primary count.
