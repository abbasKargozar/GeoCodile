import assert from "node:assert/strict";

const table = [
  "Sample\tSiO2\tTiO2\tAl2O3\tFeO\tFe2O3\tMnO\tMgO\tCaO\tNa2O\tK2O\tP2O5\tLa\tCe\tNd\tSm\tEu\tYb",
  "S1\t50\t1.2\t15\t8\t2\t0.1\t7\t10\t\t1\t0.2\t20\t40\t22\t4\t1\t2",
  "S2\t60\t0.8\t16\t5\t1\t0.1\t3\t6\t4\t2\t0.2\t30\t60\t30\t5\t1.2\t2.5"
].join("\n");

async function click(tab, role, name) {
  await tab.playwright.getByRole(role, {name, exact: true}).click();
}

async function assertSnapshot(tab, ...phrases) {
  const snapshot = await tab.playwright.domSnapshot();
  for (const phrase of phrases) assert.ok(snapshot.includes(phrase), `Missing UI text: ${phrase}`);
}

async function openExport(tab, button) {
  await click(tab, "button", button);
  const preview = await tab.playwright.locator("#plot-export-preview-image").evaluate(image => ({
    complete: image.complete, width: image.naturalWidth, height: image.naturalHeight
  }));
  assert.ok(preview.complete && preview.width > 0 && preview.height > 0, "Export preview is not loaded");
}

async function exportSvg(tab) {
  await tab.playwright.getByLabel("Export format").selectOption("svg");
  await tab.playwright.getByRole("dialog", {name: "Export diagram"}).getByRole("button", {name: "Export diagram", exact: true}).click();
  await tab.playwright.getByText("Exported SVG at 300 DPI.", {exact: false}).waitFor({state: "visible", timeoutMs: 30000});
  await click(tab, "button", "Close export settings");
}

export async function runUiSmoke(tab, baseUrl) {
  await tab.goto(baseUrl);
  assert.equal(await tab.playwright.getByRole("button", {name: "Confirm Data", exact: true}).isEnabled(), false);
  await click(tab, "button", "Paste Data Paste cells directly from Microsoft Excel, LibreOffice, or Google Sheets (Ctrl+V)");
  await tab.playwright.locator("#paste-data-textarea").fill(table);
  await click(tab, "button", "Load pasted data");
  await tab.playwright.getByRole("dialog", {name: "Import text file"}).getByRole("button", {name: "Import", exact: true}).click();
  await assertSnapshot(tab, "2 rows × 18 cols", "S1", "NA", "S2");
  await click(tab, "button", "Confirm Data");
  await assertSnapshot(tab, "Data confirmed and registered for plotting.");

  await click(tab, "button", "Classification");
  await click(tab, "button", "Igneous - Volcanic Rocks");
  await click(tab, "menuitem", "TAS - Total Alkali vs. Silica (Le Bas et al. 1986 / Le Maitre 2002)");
  await tab.playwright.getByText("1 sample(s) shown; 0 outside the displayed axes; 1 omitted.", {exact: false}).waitFor({state: "visible", timeoutMs: 30000});
  await click(tab, "tab", "Sheet 2");
  await click(tab, "button", "Edit Data");
  const sodium = tab.playwright.locator('td[data-cell-key="0:Na2O"]');
  await sodium.dblclick();
  await sodium.fill("3");
  await sodium.press("Enter");
  await click(tab, "button", "Confirm Data");
  await click(tab, "tab", "Plot 1");
  await click(tab, "button", "Refresh diagram");
  await tab.playwright.getByText("2 sample(s) shown; 0 outside the displayed axes; 0 omitted.", {exact: false}).waitFor({state: "visible", timeoutMs: 30000});
  await openExport(tab, "Export diagram");
  await exportSvg(tab);

  await click(tab, "button", "Harker");
  await click(tab, "button", "Major Oxide Variation Diagrams");
  await click(tab, "menuitem", "SiO2 (wt.%) - Harker Variation Diagrams");
  await tab.playwright.getByRole("img", {name: "SiO2 variation — pasted-data.tsv (1)"}).waitFor({state: "visible", timeoutMs: 30000});
  await click(tab, "button", "Plot settings");
  await assertSnapshot(tab, "Major Oxide Variation", "Legend");
  await click(tab, "button", "Close plot settings");
  await openExport(tab, "Export Plot (SVG / PDF / PNG)...");
  await exportSvg(tab);

  await click(tab, "button", "Spider");
  await click(tab, "button", "Rare Earth Elements (REE - Chondrite Normalized)");
  await click(tab, "menuitem", "Chondrite REE (Sun & McDonough 1989) - Standard Reference");
  await tab.playwright.getByRole("img", {name: "CI chondrite normalized rare earth element diagram"}).waitFor({state: "visible", timeoutMs: 30000});
  await assertSnapshot(tab, "TAS Le Bas (1986) — pasted-data.tsv", "SiO2 variation — pasted-data.tsv (1)", "REE — pasted-data.tsv", "S1", "S2");
  await click(tab, "button", "Plot settings");
  await assertSnapshot(tab, "Spider diagram", "Element range highlight", "Legend");
  await click(tab, "button", "Close plot settings");
  await openExport(tab, "Export Plot (SVG / PDF / PNG)...");
  await exportSvg(tab);
  await click(tab, "tab", "Logs 1");
  await assertSnapshot(tab, "Normalized 2 of 2 visible samples", "HARKER");
  await click(tab, "button", "File");
  await click(tab, "menuitem", "Save Project");
  await tab.playwright.getByText("Project save requested as 'pasted-data.clutch'.", {exact: false}).waitFor({state: "visible", timeoutMs: 30000});
  return {status: "passed", workflows: ["import", "confirm", "TAS omission and refresh", "Harker", "Spider", "plot settings", "SVG export status", "logs", "project save request"]};
}

export async function openSnapshot(tab, baseUrl, snapshotPath) {
  await tab.goto(baseUrl);
  const chooser = tab.playwright.waitForEvent("filechooser", {timeoutMs: 10000});
  await click(tab, "button", "Open Project Resume a saved workspace with pre-configured plots, styles, and calculations");
  await (await chooser).setFiles([snapshotPath]);
  await tab.playwright.getByRole("tab", {name: "Sheet 2"}).waitFor({state: "visible", timeoutMs: 30000});
  await assertSnapshot(tab, "Data Confirmed", "2 rows × 18 cols", "S1", "S2");
  return {status: "passed", workflows: ["open isolated recovery snapshot", "restore confirmed sheet"]};
}

export async function openSavedProject(tab, baseUrl, projectPath) {
  await tab.goto(baseUrl);
  const chooser = tab.playwright.waitForEvent("filechooser", {timeoutMs: 10000});
  await click(tab, "button", "Open Project Resume a saved workspace with pre-configured plots, styles, and calculations");
  await (await chooser).setFiles([projectPath]);
  await tab.playwright.getByRole("tab", {name: "Plot 3"}).waitFor({state: "visible", timeoutMs: 30000});
  await click(tab, "tab", "Plot 3");
  await tab.playwright.getByRole("img", {name: "CI chondrite normalized rare earth element diagram"}).waitFor({state: "visible", timeoutMs: 30000});
  await assertSnapshot(tab, 'tab "TAS Le Bas (1986) — pasted-data.tsv"', 'tab "SiO2 variation — pasted-data.tsv (1)"',
    'tab "REE — pasted-data.tsv" [selected]', "S1", "S2");
  return {status: "passed", workflows: ["open saved mixed-family project", "restore active Spider tab and sample legend"]};
}
