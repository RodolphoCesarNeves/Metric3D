import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../app/src/main/assets/index.html', import.meta.url), 'utf8');
const kotlin = readFileSync(new URL('../app/src/main/java/com/rodolpho/ad5xstudio/MainActivity.kt', import.meta.url), 'utf8');
const script = readFileSync(new URL('../cloud/Code.gs', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../kaggle/worker.py', import.meta.url), 'utf8');
const notebook = readFileSync(new URL('../kaggle/AD5X_Studio_2_9_0_worker.ipynb', import.meta.url), 'utf8');

test('Apps Script persiste tarefas no Drive e disponibiliza estados para o worker', () => {
  for (const action of ['enqueue3d', 'enqueue3mf', 'claim3d', 'workerHeartbeat', 'workerStatus', 'jobStatus', 'complete3d', 'fail3d']) {
    assert.match(script, new RegExp(`case "${action}"`));
  }
  assert.match(script, /getFolder\("jobs"\)\.createFile\("job_"/);
  assert.match(script, /LockService\.getScriptLock\(\)/);
  assert.match(script, /leaseUntil = now \+ 5 \* 60 \* 1000/);
  assert.match(script, /function renew3dJobLease_/);
  assert.match(script, /function hasQueued3dJobs_/);
  assert.match(script, /AD5X_APP_SECRET/);
  assert.match(script, /function enqueue3mfJob\(body\)/);
  assert.match(script, /inputChunkFileIds/);
  assert.match(script, /function discard3mfUpload_\(job\)/);
  assert.match(script, /ageSeconds <= 90/);
});

test('Kaggle worker baixa da fila, reconstrói a malha e envia o resultado ao Drive', () => {
  assert.match(worker, /test_mvdiffusion_seq\.py/);
  assert.match(worker, /neuralangelo-ortho-wmask\.yaml/);
  assert.match(worker, /call\("complete3d"/);
  assert.match(worker, /call\("fail3d"/);
  assert.match(worker, /torch\.cuda\.is_available\(\)/);
  assert.match(worker, /heartbeat_loop/);
  assert.match(worker, /call\("workerHeartbeat"/);
  assert.match(worker, /IDLE_SHUTDOWN_SECONDS/);
  assert.match(worker, /time\.monotonic\(\) - idle_since >= IDLE_SHUTDOWN_SECONDS/);
  assert.match(worker, /def download_chunks\(/);
  assert.match(worker, /def convert_large_3mf\(/);
  assert.match(worker, /fast_simplification\.simplify/);
  assert.match(worker, /target_total = min\(220_000, total_faces\)/);
  assert.match(notebook, /fast-simplification==0\.2\.0/);
  assert.match(notebook, /trimesh==5\.2\.1/);
  assert.match(notebook, /encerra após três minutos ocioso/);
});

test('Android grava a chave no Keystore, envia blocos e acompanha o resultado GLB/STL', () => {
  assert.match(kotlin, /saveWonder3dConfig/);
  assert.match(kotlin, /AD5X_WONDER3D_AES/);
  assert.match(kotlin, /"chunk"/);
  assert.match(kotlin, /"enqueue3d"/);
  assert.match(kotlin, /"enqueue3mf"/);
  assert.match(kotlin, /submitLarge3mf/);
  assert.match(kotlin, /"jobStatus"/);
  assert.match(kotlin, /"download"/);
  assert.match(kotlin, /checkWonder3dWorker/);
  assert.match(kotlin, /"workerStatus"/);
});

test('tela oferece envio Wonder3D e mantém o ID da tarefa para retomada', () => {
  assert.match(html, /Gerar malha 3D com Kaggle/);
  assert.match(html, /id="wonder3dUrl"[^>]*value="https:\/\/script\.google\.com\/macros\/s\//);
  assert.match(html, /onWonder3dConfigSaved=\(url\)=>[\s\S]*Android\.checkWonder3dWorker\(\)/);
  assert.match(html, /id="wonder3dFormat"><option value="stl" selected/);
  assert.match(html, /localStorage\.setItem\('ad5x_wonder3d_job'/);
  assert.match(html, /window\.pollWonder3dJob/);
  assert.match(html, /window\.onWonder3dResult/);
  assert.match(html, /onLarge3mfJobQueued/);
  assert.match(html, /Verificar worker/);
  assert.match(html, /window\.onWonder3dWorkerStatus/);
  assert.match(html, /Retomando tarefa guardada/);
});
