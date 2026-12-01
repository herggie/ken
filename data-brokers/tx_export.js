// Downloads the full Texas SOS Data Broker Registry via its "Export to Excel" button.
// Usage: node tx_export.js <output.xlsx>
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2] || 'tx.xlsx';
  const browser = await chromium.launch();
  const page = await browser.newPage({ acceptDownloads: true });
  await page.goto('https://texas-sos.appianportalsgov.com/data-broker-registry', { waitUntil: 'networkidle', timeout: 90000 });
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 90000 }),
    page.getByText('EXPORT TO EXCEL', { exact: false }).first().click(),
  ]);
  await dl.saveAs(out);
  console.log('saved', out);
  await browser.close();
})().catch(e => { console.error(e.message); process.exit(1); });
