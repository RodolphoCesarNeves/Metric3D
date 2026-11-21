import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const main = await readFile(new URL('../desktop/main.cjs', import.meta.url), 'utf8');
const preload = await readFile(new URL('../desktop/preload.cjs', import.meta.url), 'utf8');
const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

test('Windows desktop starts the shared interface with Electron isolation enabled', () => {
  assert.match(manifest.build.productName, /Fox 3D Studio/);
  assert.match(main, /contextIsolation:\s*true/);
  assert.match(main, /nodeIntegration:\s*false/);
  assert.match(main, /sandbox:\s*true/);
  assert.match(main, /webSecurity:\s*true/);
  assert.match(main, /foxapp:\/\/app\/index\.html/);
});

test('Desktop bridge covers the app native workflows', () => {
  for (const method of ['chooseModel','chooseNewProject','choosePhoto','chooseGcode','saveFile','saveWonder3dConfig','submitWonder3dJob','getWonder3dJobStatus','checkWonder3dWorker','downloadWonder3dResult','analyzeWithGemini','enhancePromptWithGemini','printerStatus','uploadGcode','generateAssemblyPdf']) {
    assert.match(preload, new RegExp(`\\b${method}\\s*:`), `${method} must be available to the shared UI`);
  }
});

test('Desktop stores settings through Windows encryption and keeps printer HTTP on private LAN', () => {
  assert.match(main, /safeStorage\.encryptString/);
  assert.match(main, /safeStorage\.decryptString/);
  assert.match(main, /settings\.dpapi\.json/);
  assert.match(main, /function privateIpv4/);
  assert.match(main, /port:8898/);
  assert.match(main, /name="gcodeFile"/);
});

test('3MF desktop imports inspect expanded package size and upload large jobs in chunks', () => {
  assert.match(main, /threeMfExpandedSize/);
  assert.match(main, /uploadLarge3mf/);
  assert.match(main, /1048576/);
  assert.match(main, /onLarge3mfUploadProgress/);
});
