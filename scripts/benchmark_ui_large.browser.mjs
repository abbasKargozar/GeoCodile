import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';

export async function benchmarkUi(tab, baseUrl, count = 10000) {
  assert.ok(Number.isInteger(count) && count > 0);
  const header = 'Sample\tSiO2\tTiO2\tAl2O3\tFeO\tFe2O3\tMnO\tMgO\tCaO\tNa2O\tK2O\tP2O5\tLa\tCe\tNd\tSm\tEu\tYb';
  const text = [header, ...Array.from({length: count}, (_, index) =>
    `S${index + 1}\t50\t1.2\t15\t8\t2\t0.1\t7\t10\t3\t1\t0.2\t20\t40\t22\t4\t1\t2`)].join('\n');
  await tab.goto(baseUrl);
  await tab.playwright.getByRole('button', {name: 'Paste Data Paste cells directly from Microsoft Excel, LibreOffice, or Google Sheets (Ctrl+V)', exact: true}).click();
  await tab.playwright.locator('#paste-data-textarea').fill(text);
  let start = performance.now();
  await tab.playwright.locator('#paste-data-dialog .btn-primary').click({timeoutMs: 30000});
  const previewMs = performance.now() - start;
  start = performance.now();
  await tab.playwright.getByRole('dialog', {name: 'Import text file'}).getByRole('button', {name: 'Import', exact: true}).click();
  await tab.playwright.getByRole('tab', {name: `Sheet ${count}`, exact: true}).waitFor({state: 'visible', timeoutMs: 60000});
  const importMs = performance.now() - start;
  const dom = await tab.playwright.evaluate(() => ({renderedRows: document.querySelectorAll('tr[data-row-index]').length,
    spacers: document.querySelectorAll('.df-virtual-spacer').length, text: document.body.innerText.match(/\d[\d,]* rows × \d+ cols/)?.[0]}));
  assert.equal(dom.text, `${count} rows × 18 cols`);
  assert.ok(dom.renderedRows > 0 && dom.renderedRows < count && dom.spacers > 0);
  start = performance.now();
  await tab.playwright.getByRole('button', {name: 'Confirm Data', exact: true}).click({timeoutMs: 30000});
  await tab.playwright.getByText('Data confirmed and registered for plotting.', {exact: false}).waitFor({state: 'visible', timeoutMs: 30000});
  return {samples: count, columns: 18, preview_ms: Math.round(previewMs), import_ms: Math.round(importMs),
    confirm_ms: Math.round(performance.now() - start), ...dom};
}
