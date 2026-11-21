import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../cloud/Code.gs', import.meta.url), 'utf8');

function makeAppsScript() {
  const properties = new Map([['AD5X_BACKUP_SECRET', 'test-backup-secret']]);
  const environmentFolders = new Map();
  const context = {
    Date,
    JSON,
    Math,
    String,
    Error,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key) => properties.get(key) ?? null,
        setProperty: (key, value) => properties.set(key, String(value)),
        deleteProperty: (key) => properties.delete(key),
        setProperties: (values) => Object.entries(values).forEach(([key, value]) => properties.set(key, String(value))),
      }),
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: {
      getUuid: () => '00000000-0000-4000-8000-000000000001',
      base64Encode: (value) => Buffer.from(value).toString('base64'),
    },
    UrlFetchApp: { fetch: (...args) => context.fetchMock?.(...args) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (content) => ({
        content,
        setMimeType() { return this; },
      }),
    },
    DriveApp: {
      getFolderById: (id) => ({
        getName: () => id === '1kP0LI0RvndvfyS63iOYTo0lWSPx9vtu_' ? 'AD5X' : 'unknown',
        getFoldersByName: (name) => ({ hasNext: () => environmentFolders.has(name), next: () => environmentFolders.get(name) }),
        createFolder: (name) => { const folder = environmentFolders.get(name) || {}; environmentFolders.set(name, folder); return folder; },
      }),
    },
  };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'Code.gs' });
  return { context, properties, environmentFolders };
}

function post(context, action, extra = {}, secret = 'test-backup-secret') {
  const result = context.doPost({ postData: { contents: JSON.stringify({ action, secret, ...extra }) } });
  return JSON.parse(result.content);
}

test('Apps Script parses and ping authorizes the existing Kaggle secret', () => {
  const { context } = makeAppsScript();
  assert.equal(post(context, 'ping').ok, true);
});

test('Apps Script avoids the duplicate allowedFolderId declaration seen in the editor', () => {
  assert.doesNotThrow(() => new vm.Script(`const allowedFolderId = 'legacy';\n${source}`, {
    filename: 'Code.gs with legacy declaration',
  }));
});

test('Apps Script rejects invalid credentials without exposing configuration', () => {
  const { context } = makeAppsScript();
  assert.deepEqual(post(context, 'ping', {}, 'wrong').ok, false);
  assert.equal(post(context, 'ping', {}, 'wrong').error, 'Acesso não autorizado.');
});

test('worker heartbeat reports GPU and processing state, then clears the job when idle', () => {
  const { context } = makeAppsScript();
  const active = post(context, 'workerHeartbeat', {
    worker: 'kaggle-smoke', gpu: 'Tesla T4', state: 'processing', jobId: 'job-123',
  });
  assert.equal(active.ok, true);
  const status = post(context, 'workerStatus');
  assert.equal(status.online, true);
  assert.equal(status.gpu, 'Tesla T4');
  assert.equal(status.state, 'processing');
  assert.equal(status.jobId, 'job-123');

  post(context, 'workerHeartbeat', { worker: 'kaggle-smoke', gpu: 'Tesla T4', state: 'idle', jobId: 'job-123' });
  const idle = post(context, 'workerStatus');
  assert.equal(idle.state, 'idle');
  assert.equal(idle.jobId, null);
});

test('workerStatus reports an actionable launcher setup state when Kaggle credentials are absent', () => {
  const { context } = makeAppsScript();
  const status = post(context, 'workerStatus');
  assert.equal(status.online, false);
  assert.equal(status.launch.started, false);
  assert.equal(status.launch.reason, 'launcher_not_configured');
});

test('Apps Script launcher keeps Kaggle credentials server-side and pushes a notebook only through the API', () => {
  assert.match(source, /KAGGLE_API_KEY/);
  assert.match(source, /https:\/\/www\.kaggle\.com\/api\/v1\/kernels\/push/);
  assert.match(source, /AD5X_Studio_2_9_0_worker\.ipynb/);
  assert.match(source, /launch_cooldown/);
  assert.doesNotMatch(source, /KAGGLE_API_KEY\s*:\s*"/);
});

test('Apps Script launches a configured Kaggle notebook and normalizes notebook cells', () => {
  const { context, properties, environmentFolders } = makeAppsScript();
  properties.set('KAGGLE_API_USERNAME', 'tester');
  properties.set('KAGGLE_API_KEY', 'test-only-api-key');
  properties.set('KAGGLE_KERNEL_SLUG', 'notebook-3d');
  properties.set('AD5X_KAGGLE_DATASET_SOURCES_JSON', '["tester/model-weights"]');
  let pushPayload;
  context.fetchMock = (url, options) => {
    assert.match(url, /kernels\/(status|push)/);
    assert.equal(options.headers.Authorization, 'Basic ' + Buffer.from('tester:test-only-api-key').toString('base64'));
    if (url.includes('/status?')) {
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ status: 'COMPLETE' }) };
    }
    pushPayload = JSON.parse(options.payload);
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ versionNumber: 8, url: 'https://www.kaggle.com/code/tester/notebook-3d' }) };
  };
  environmentFolders.set('ambiente', {
    getFilesByName: () => ({
      hasNext: () => true,
      next: () => ({ getBlob: () => ({ getDataAsString: () => JSON.stringify({ cells: [
        { cell_type: 'code', source: ['print(1)', 'print(2)'], outputs: [{ output_type: 'stream' }] },
      ] }) }) }),
    }),
  });
  environmentFolders.set('jobs', {
    getFiles: () => {
      let consumed = false;
      return {
        hasNext: () => !consumed,
        next: () => {
          consumed = true;
          return {
            getName: () => 'job_00000000-0000-4000-8000-000000000002.json',
            getBlob: () => ({ getDataAsString: () => JSON.stringify({ status: 'queued', notBefore: 0 }) }),
          };
        },
      };
    },
  });
  const status = post(context, 'workerStatus');
  assert.equal(status.launch.started, true);
  assert.equal(status.launch.version, 8);
  assert.equal(pushPayload.slug, 'tester/notebook-3d');
  assert.equal(pushPayload.enableGpu, true);
  assert.deepEqual(pushPayload.datasetDataSources, ['tester/model-weights']);
  assert.equal(JSON.parse(pushPayload.text).cells[0].source, 'print(1)print(2)');
  assert.deepEqual(JSON.parse(pushPayload.text).cells[0].outputs, []);
  assert.equal(properties.has('KAGGLE_API_KEY'), true);
});

test('worker queue endpoint rejects unknown actions with a useful error', () => {
  const { context } = makeAppsScript();
  const result = post(context, 'workerHeartbeattypo');
  assert.equal(result.ok, false);
  assert.match(result.error, /Ação desconhecida/);
});
