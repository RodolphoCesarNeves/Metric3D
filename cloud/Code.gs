
/**
 * AD5X STUDIO BACKUP
 * Versão 2.1
 *
 * Armazenamento: Google Drive pessoal
 * Autenticação: Secret do Kaggle
 * Upload: blocos
 * Download: arquivos autorizados
 */

// =====================================================
// 1. CONFIGURAÇÕES
// =====================================================

// AD5X290_ prefix avoids lexical-constant collisions if this source is pasted
// below an older Code.gs instead of replacing the existing file contents.
const AD5X290_ROOT_FOLDER_ID = "1kP0LI0RvndvfyS63iOYTo0lWSPx9vtu_";

const AD5X290_SECRET_KEY = "AD5X_BACKUP_SECRET";
const AD5X290_APP_SECRET_KEY = "AD5X_APP_SECRET";

const AD5X290_CHUNK_SIZE = 1024 * 1024; // 1 MB

const AD5X290_FOLDERS = [
  "projeto",
  "ambiente",
  "datasets",
  "configs",
  "checkpoints",
  "exports",
  "logs",
  "manifestos",
  "temporarios",
  "jobs"
];

// Arquivos externos autorizados para recuperação.
// Não significa que todos os arquivos do Drive estejam liberados.
const AD5X290_ALLOWED_EXTERNAL_FILES = [
  // ZIP original do Wonder3D
  "1kOB6ad0Pgeh8g5s-0hosjBGIjflBOU3q",

  // Instant-NSR original: models
  "1HAfxqgeGzTFQta_3jXnSaodqLFC_6osD",
  "1Pn1Q0ruccgFTW1TV9vYTz6237xiGHBTN",
  "1WRFcnrkq2fjWiR6SD3Gao50dpwStqyQk",

  // Dependências opcionais: systems
  "10db7YiWNfjxTugwv--Hmb9yjSbxt8zGd",
  "1CfwT_YW0NHeBuQQG1ZM08umEz_50cQ46",
  "1RxdWF1R7FK0W7NeKfw5oJT8DSOi_1M3h",
  "1lzwxZZOZfWdi51a_5ZtvarJgJBR1XGFR",

  // Dependências opcionais: models
  "1_xVcT7uHyu7DhG_SfN9dZ5vYhJfgEnMp",
  "1oxQmsA-ekGuwMmQ7x8xvDCN_a-MR6Gw9",

  // Backup NerfAcc 0.5.1
  "1bP-SmpLsSAFlGtwtwfQv0yYPbvMubcqN",

  // Versão corrigida do Wonder3D
  "15kgOK2Jh3B2O26UZHFd3_YcXdo7QLAgH",
  "1Bzhw0qaxP6w1YPMBMcFiyM4lTeAd52z9",
  "1NjFG1U9O-PdD0zWvQXI77ZVgasbc2Jek",
  "1mqsBPGZSSbd6KZooufRvS0LTfgN1jXz4"
];

const AD5X290_ALLOWED_EXTERNAL_FOLDER_IDS = [
  // Wonder3D CFG 3.0
  "11z92HjIS26tM98gQaoev5bI3uise4oYy",
  "1eYoouTClFhPJzVx1L4E1nexmClP_A-C0",

  // Wonder3D CFG 1.0
  "1MG9hv_FqbGOAyGAXnILqWxfNrBODPvwD",
  "1iQE9RAowd6vscVbF8jlKGMNpZkkVZ3Aq"
];


// =====================================================
// 2. AUTENTICAÇÃO
// =====================================================

function getSecret() {
  return PropertiesService
    .getScriptProperties()
    .getProperty(AD5X290_SECRET_KEY);
}

function authorize(body) {
  const props = PropertiesService.getScriptProperties();
  const backupSecret = props.getProperty(AD5X290_SECRET_KEY);
  const appSecret = props.getProperty(AD5X290_APP_SECRET_KEY);
  if ((!backupSecret || body.secret !== backupSecret) &&
      (!appSecret || body.secret !== appSecret)) {
    throw new Error("Acesso não autorizado.");
  }
}

// Execute no editor uma única vez para criar a credencial do Android.
// A chave da integração Kaggle permanece separada em AD5X_BACKUP_SECRET.
function createAppSecret() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty(AD5X290_APP_SECRET_KEY);
  if (!secret) {
    secret = Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
    props.setProperty(AD5X290_APP_SECRET_KEY, secret);
  }
  Logger.log("AD5X_APP_SECRET (copie para o AD5X Studio; não publique): " + secret);
  return secret;
}


// =====================================================
// 3. PASTAS DO AD5X STUDIO
// =====================================================

function getRoot() {
  return DriveApp.getFolderById(AD5X290_ROOT_FOLDER_ID);
}

function getFolder(name) {

  if (!AD5X290_FOLDERS.includes(name)) {
    throw new Error("Pasta não autorizada: " + name);
  }

  const root = getRoot();
  const folders = root.getFoldersByName(name);

  if (folders.hasNext()) {
    return folders.next();
  }

  return root.createFolder(name);
}

function setupFolders() {

  const root = getRoot();
  const result = [];

  AD5X290_FOLDERS.forEach(function(name) {

    const folder = getFolder(name);

    result.push({
      name: name,
      id: folder.getId()
    });

  });

  Logger.log(
    JSON.stringify(result, null, 2)
  );

  return result;
}


// =====================================================
// 4. ENDPOINT PRINCIPAL
// =====================================================

function doPost(e) {

  try {

    if (!e || !e.postData || !e.postData.contents) {
      throw new Error("Requisição vazia.");
    }

    const body = JSON.parse(e.postData.contents);

    authorize(body);

    let result;

    switch (body.action) {

      case "ping":
        result = ping();
        break;

      case "folders":
        result = listFolders();
        break;

      case "start":
        result = startUpload(body);
        break;

      case "chunk":
        result = saveChunk(body);
        break;

      case "finish":
        result = finishUpload(body);
        break;

      case "download":
        result = downloadFile(body);
        break;

      case "listExternalFolder":
        result = listExternalFolder(body);
        break;

      // Fila persistente de reconstrução 3D. As imagens e resultados ficam no Drive;
      // o notebook Kaggle mantém apenas o estado de execução em memória.
      case "enqueue3d":
        result = enqueue3dJob(body);
        break;

      case "enqueue3mf":
        result = enqueue3mfJob(body);
        break;

      case "claim3d":
        result = claim3dJob(body);
        break;

      case "workerHeartbeat":
        result = recordWorkerHeartbeat_(body);
        break;

      case "workerStatus":
        result = getWorkerStatus_();
        if (!result.online) result.launch = kaggleLauncherIsConfigured_()
          ? (hasQueued3dJobs_() ? tryLaunchKaggleWorker_() : { started: false, reason: "no_queued_jobs" })
          : tryLaunchKaggleWorker_();
        break;

      case "jobStatus":
        result = get3dJobStatus(body);
        break;

      case "complete3d":
        result = complete3dJob(body);
        break;

      case "fail3d":
        result = fail3dJob(body);
        break;

      case "cancel":
        result = cancelUpload(body);
        break;

      default:
        throw new Error(
          "Ação desconhecida: " + body.action
        );

    }

    return output(result);

  } catch (error) {

    return output({
      ok: false,
      error: String(error.message || error)
    });

  }

}

// =====================================================
// FILA PERSISTENTE DE RECONSTRUÇÃO 3D (DRIVE)
// =====================================================

function get3dJobFile_(jobId) {
  if (!/^[a-f0-9-]{36}$/i.test(String(jobId || ""))) {
    throw new Error("ID de tarefa inválido.");
  }
  const files = getFolder("jobs").getFilesByName("job_" + jobId + ".json");
  if (!files.hasNext()) throw new Error("Tarefa não encontrada.");
  return files.next();
}

function read3dJob_(jobId) {
  const file = get3dJobFile_(jobId);
  return { file: file, job: JSON.parse(file.getBlob().getDataAsString("UTF-8")) };
}

function write3dJob_(file, job) {
  file.setContent(JSON.stringify(job));
}

function enqueue3dJob(body) {
  if (!body.fileId) throw new Error("Arquivo de imagem ausente.");
  const image = DriveApp.getFileById(String(body.fileId));
  if (!isAllowedDownload(image)) throw new Error("Imagem fora da área AD5X.");
  const size = image.getSize();
  if (!size || size > 15 * 1024 * 1024) throw new Error("A imagem deve ter até 15 MB.");
  const mime = image.getMimeType();
  if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) {
    throw new Error("Use uma imagem JPEG, PNG ou WebP.");
  }

  const id = Utilities.getUuid();
  const job = {
    id: id,
    type: "wonder3d",
    status: "queued",
    inputFileId: image.getId(),
    inputName: image.getName(),
    inputMimeType: mime,
    inputSize: size,
    description: String(body.description || "").slice(0, 2000),
    outputFormat: body.outputFormat === "glb" ? "glb" : "stl",
    created: new Date().toISOString(),
    updated: new Date().toISOString(),
    attempts: 0,
    maxAttempts: 3
  };
  getFolder("jobs").createFile("job_" + id + ".json", JSON.stringify(job), MimeType.PLAIN_TEXT);
  const workerStatus = getWorkerStatus_();
  const launch = workerStatus.online ? { started: false, reason: "worker_online" } : tryLaunchKaggleWorker_();
  return { ok: true, jobId: id, status: job.status, inputFileId: image.getId(), workerLaunch: launch };
}

// Large 3MFs stay as Drive chunks and are assembled only in the Kaggle worker.
// Apps Script never builds a 100+ MB byte array in a six-minute execution.
function enqueue3mfJob(body) {
  const uploadId = String(body.uploadId || "");
  if (!/^[a-f0-9-]{36}$/i.test(uploadId)) throw new Error("ID do upload 3MF inválido.");
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty("UPLOAD_" + uploadId);
  if (!raw) throw new Error("Upload 3MF não encontrado ou expirado.");
  const upload = JSON.parse(raw);
  const chunkIds = Array.isArray(body.chunkFileIds) ? body.chunkFileIds.map(String) : [];
  if (!/\.3mf$/i.test(upload.name) || chunkIds.length !== upload.totalChunks || !chunkIds.length) {
    throw new Error("O envio 3MF está incompleto.");
  }
  const declaredSize = Number(body.totalBytes || 0);
  if (!Number.isSafeInteger(declaredSize) || declaredSize < 1 || declaredSize > 256 * 1024 * 1024) {
    throw new Error("O 3MF deve ter até 256 MB.");
  }
  const tempFolderId = getFolder("temporarios").getId();
  let actualSize = 0;
  chunkIds.forEach(function(fileId, index) {
    const file = DriveApp.getFileById(fileId);
    const parents = file.getParents();
    let inTempFolder = false;
    while (parents.hasNext()) if (parents.next().getId() === tempFolderId) inTempFolder = true;
    if (!inTempFolder || file.getName() !== uploadId + "_" + index + ".part") {
      throw new Error("Bloco 3MF inválido ou fora da pasta temporária.");
    }
    const size = file.getSize();
    if (size < 1 || size > AD5X290_CHUNK_SIZE) throw new Error("Tamanho de bloco inválido.");
    actualSize += size;
  });
  if (actualSize !== declaredSize) throw new Error("Os blocos recebidos não correspondem ao tamanho do arquivo.");

  const id = Utilities.getUuid();
  const job = {
    id: id, type: "convert3mf", status: "queued", uploadId: uploadId, inputName: String(upload.name).slice(0, 120),
    inputChunkFileIds: chunkIds, inputSize: actualSize,
    importMode: body.importMode === "add" ? "add" : "replace",
    outputFormat: "stl", created: new Date().toISOString(), updated: new Date().toISOString(),
    attempts: 0, maxAttempts: 3
  };
  getFolder("jobs").createFile("job_" + id + ".json", JSON.stringify(job), MimeType.PLAIN_TEXT);
  const workerStatus = getWorkerStatus_();
  const launch = workerStatus.online ? { started: false, reason: "worker_online" } : tryLaunchKaggleWorker_();
  return { ok: true, jobId: id, status: job.status, workerLaunch: launch };
}

// Starts a Kaggle notebook execution when the queue receives work and no fresh
// worker heartbeat exists. API credentials live only in Apps Script Properties.
// Set KAGGLE_API_USERNAME, KAGGLE_API_KEY, KAGGLE_KERNEL_SLUG and upload the
// generated notebook to the Drive folder "ambiente" before enabling this path.
function tryLaunchKaggleWorker_() {
  const props = PropertiesService.getScriptProperties();
  const username = String(props.getProperty("KAGGLE_API_USERNAME") || "").trim();
  const apiKey = String(props.getProperty("KAGGLE_API_KEY") || "").trim();
  const slug = String(props.getProperty("KAGGLE_KERNEL_SLUG") || "").trim();
  if (!username || !apiKey || !/^[a-z0-9-]+$/i.test(slug)) {
    return { started: false, reason: "launcher_not_configured" };
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return { started: false, reason: "launch_check_in_progress" };
  const now = Date.now();
  const reservation = Utilities.getUuid();
  try {
    const until = Number(props.getProperty("AD5X_KAGGLE_LAUNCH_RESERVATION_UNTIL") || 0);
    if (until > now) return { started: false, reason: "launch_check_in_progress" };
    const lastLaunch = Number(props.getProperty("AD5X_KAGGLE_LAST_LAUNCH_MS") || 0);
    if (lastLaunch && now - lastLaunch < 2 * 60 * 1000) {
      return { started: false, reason: "launch_cooldown", retryAfterSeconds: Math.ceil((2 * 60 * 1000 - (now - lastLaunch)) / 1000) };
    }
    props.setProperties({
      AD5X_KAGGLE_LAUNCH_RESERVATION: reservation,
      AD5X_KAGGLE_LAUNCH_RESERVATION_UNTIL: String(now + 3 * 60 * 1000),
      AD5X_KAGGLE_LAST_LAUNCH_MS: String(now)
    }, false);
  } finally {
    lock.releaseLock();
  }

  try {
    const auth = "Basic " + Utilities.base64Encode(username + ":" + apiKey);
    const statusUrl = "https://www.kaggle.com/api/v1/kernels/status?userName=" + encodeURIComponent(username) + "&kernelSlug=" + encodeURIComponent(slug);
    const statusResponse = UrlFetchApp.fetch(statusUrl, {
      method: "get", headers: { Authorization: auth, Accept: "application/json" },
      muteHttpExceptions: true
    });
    if (statusResponse.getResponseCode() < 200 || statusResponse.getResponseCode() >= 300) {
      throw new Error("Kaggle status HTTP " + statusResponse.getResponseCode());
    }
    const statusData = JSON.parse(statusResponse.getContentText() || "{}");
    const status = String(statusData.status || statusData.kernelStatus || "").toUpperCase();
    if (["QUEUED", "RUNNING", "STARTING", "RESTARTING"].includes(status)) {
      props.setProperty("AD5X_KAGGLE_LAST_LAUNCH_MS", String(now));
      return { started: false, reason: "kaggle_" + status.toLowerCase(), status: status };
    }

    const files = getFolder("ambiente").getFilesByName("AD5X_Studio_2_9_0_worker.ipynb");
    if (!files.hasNext()) return { started: false, reason: "worker_notebook_missing" };
    const notebook = JSON.parse(files.next().getBlob().getDataAsString("UTF-8"));
    if (!notebook || !Array.isArray(notebook.cells) || !notebook.cells.length) {
      throw new Error("Notebook Kaggle inválido ou sem células.");
    }
    notebook.cells.forEach(function(cell) {
      if (cell.cell_type === "code") cell.outputs = [];
      if (Array.isArray(cell.source)) cell.source = cell.source.join("");
    });

    let datasetSources = [];
    const sourcesJson = props.getProperty("AD5X_KAGGLE_DATASET_SOURCES_JSON") || "[]";
    datasetSources = JSON.parse(sourcesJson);
    if (!Array.isArray(datasetSources) || datasetSources.some(function(source) { return typeof source !== "string"; })) {
      throw new Error("AD5X_KAGGLE_DATASET_SOURCES_JSON deve ser uma lista JSON de fontes de Dataset.");
    }
    const kernelSlug = username + "/" + slug;
    const pushPayload = {
      slug: kernelSlug,
      newTitle: slug.replace(/-/g, " "),
      text: JSON.stringify(notebook),
      language: "python",
      kernelType: "notebook",
      isPrivate: true,
      enableGpu: true,
      enableInternet: true,
      datasetDataSources: datasetSources,
      competitionDataSources: [],
      kernelDataSources: [],
      modelDataSources: []
    };
    const pushResponse = UrlFetchApp.fetch("https://www.kaggle.com/api/v1/kernels/push", {
      method: "post", contentType: "application/json", payload: JSON.stringify(pushPayload),
      headers: { Authorization: auth, Accept: "application/json" }, muteHttpExceptions: true
    });
    if (pushResponse.getResponseCode() < 200 || pushResponse.getResponseCode() >= 300) {
      throw new Error("Kaggle launcher HTTP " + pushResponse.getResponseCode());
    }
    const pushed = JSON.parse(pushResponse.getContentText() || "{}");
    if (pushed.error) throw new Error("Kaggle recusou a execução solicitada.");
    props.setProperty("AD5X_KAGGLE_LAST_LAUNCH_MS", String(now));
    return { started: true, status: "submitted", version: pushed.versionNumber || null, url: pushed.url || "https://www.kaggle.com/code/" + kernelSlug };
  } catch (error) {
    // Deliberately hide response bodies and credentials; they can contain private account data.
    console.warn("Falha ao iniciar Kaggle: " + String(error.message || error).slice(0, 180));
    return { started: false, reason: "kaggle_launcher_error", message: "Kaggle não aceitou a inicialização. Confira as credenciais, slug, cota e acesso do notebook." };
  } finally {
    const currentLock = LockService.getScriptLock();
    if (currentLock.tryLock(1000)) {
      try {
        if (props.getProperty("AD5X_KAGGLE_LAUNCH_RESERVATION") === reservation) {
          props.deleteProperty("AD5X_KAGGLE_LAUNCH_RESERVATION");
          props.deleteProperty("AD5X_KAGGLE_LAUNCH_RESERVATION_UNTIL");
        }
      } finally { currentLock.releaseLock(); }
    }
  }
}

function kaggleLauncherIsConfigured_() {
  const props = PropertiesService.getScriptProperties();
  return Boolean(props.getProperty("KAGGLE_API_USERNAME") && props.getProperty("KAGGLE_API_KEY") &&
    /^[a-z0-9-]+$/i.test(String(props.getProperty("KAGGLE_KERNEL_SLUG") || "").trim()));
}

function recordWorkerHeartbeat_(body) {
  const worker = String(body.worker || "kaggle").slice(0, 80);
  const gpu = String(body.gpu || "GPU não informada").slice(0, 120);
  const state = body.state === "processing" ? "processing" : "idle";
  const jobId = state === "processing" ? String(body.jobId || "").slice(0, 64) : "";
  const now = Date.now();
  PropertiesService.getScriptProperties().setProperties({
    AD5X_WORKER_LAST_SEEN_MS: String(now),
    AD5X_WORKER_NAME: worker,
    AD5X_WORKER_GPU: gpu,
    AD5X_WORKER_STATE: state,
    AD5X_WORKER_JOB_ID: jobId
  }, false);
  if (state === "processing" && jobId) renew3dJobLease_(worker, jobId, now);
  return { ok: true, worker: worker, gpu: gpu, state: state, jobId: jobId || null, lastSeenMs: now };
}

function hasQueued3dJobs_() {
  const iterator = getFolder("jobs").getFiles();
  const now = Date.now();
  while (iterator.hasNext()) {
    const file = iterator.next();
    if (!/^job_[a-f0-9-]{36}\.json$/i.test(file.getName())) continue;
    try {
      const job = JSON.parse(file.getBlob().getDataAsString("UTF-8"));
      if (job.status === "queued" && Number(job.notBefore || 0) <= now) return true;
      if (job.status === "running" && Number(job.leaseUntil || 0) <= now) return true;
    } catch (_) { /* Ignore incomplete files; the queue reader reports valid jobs. */ }
  }
  return false;
}

function renew3dJobLease_(worker, jobId, now) {
  if (!/^[a-f0-9-]{36}$/i.test(String(jobId || ""))) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const result = read3dJob_(jobId);
    const job = result.job;
    if (job.status !== "running" || job.worker !== worker) return;
    job.leaseUntil = now + 5 * 60 * 1000;
    job.updated = new Date(now).toISOString();
    write3dJob_(result.file, job);
  } catch (_) {
    // A missed renewal is safe: the next heartbeat retries, and expired leases
    // are reclaimed by claim3dJob instead of losing queued work.
  } finally { lock.releaseLock(); }
}

function getWorkerStatus_() {
  const props = PropertiesService.getScriptProperties();
  const lastSeenMs = Number(props.getProperty("AD5X_WORKER_LAST_SEEN_MS") || 0);
  const ageSeconds = lastSeenMs ? Math.max(0, Math.floor((Date.now() - lastSeenMs) / 1000)) : null;
  return {
    ok: true,
    online: ageSeconds !== null && ageSeconds <= 90,
    ageSeconds: ageSeconds,
    worker: props.getProperty("AD5X_WORKER_NAME") || null,
    gpu: props.getProperty("AD5X_WORKER_GPU") || null,
    state: props.getProperty("AD5X_WORKER_STATE") || "idle",
    jobId: props.getProperty("AD5X_WORKER_JOB_ID") || null
  };
}

function claim3dJob(body) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error("Fila ocupada. Tente novamente.");
  try {
    const iterator = getFolder("jobs").getFiles();
    const now = Date.now();
    while (iterator.hasNext()) {
      const file = iterator.next();
      if (!/^job_[a-f0-9-]{36}\.json$/i.test(file.getName())) continue;
      let job;
      try { job = JSON.parse(file.getBlob().getDataAsString("UTF-8")); } catch (_) { continue; }
      if (job.status === "running" && Number(job.leaseUntil || 0) <= now) job.status = "queued";
      if (job.status !== "queued" || Number(job.notBefore || 0) > now) {
        if (job.status === "queued") write3dJob_(file, job);
        continue;
      }
      if (Number(job.attempts || 0) >= Number(job.maxAttempts || 3)) {
        job.status = "failed";
        job.error = "A tarefa excedeu o limite de tentativas.";
        job.updated = new Date().toISOString();
        write3dJob_(file, job);
        continue;
      }
      job.status = "running";
      job.attempts = Number(job.attempts || 0) + 1;
      job.worker = String(body.worker || "kaggle").slice(0, 80);
      // Heartbeats renew this lease, so a killed Kaggle session is recovered
      // within minutes while a slow reconstruction remains claimed.
      job.leaseUntil = now + 5 * 60 * 1000;
      job.updated = new Date().toISOString();
      write3dJob_(file, job);
      return { ok: true, job: job };
    }
    return { ok: true, job: null };
  } finally {
    lock.releaseLock();
  }
}

function get3dJobStatus(body) {
  if (!body.jobId) throw new Error("ID da tarefa ausente.");
  const result = read3dJob_(body.jobId);
  const job = result.job;
  return {
    ok: true,
    jobId: job.id,
    type: job.type || "wonder3d",
    status: job.status,
    outputFileId: job.outputFileId || null,
    outputName: job.outputName || null,
    outputFormat: job.outputFormat || null,
    importMode: job.importMode || "replace",
    error: job.error || null,
    updated: job.updated
  };
}

function complete3dJob(body) {
  if (!body.jobId || !body.outputFileId) throw new Error("Tarefa ou arquivo de resultado ausente.");
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const result = read3dJob_(body.jobId);
    const job = result.job;
    if (job.status !== "running") throw new Error("A tarefa não está em execução.");
    const file = DriveApp.getFileById(String(body.outputFileId));
    if (!isAllowedDownload(file)) throw new Error("Resultado fora da área AD5X.");
    job.status = "completed";
    job.outputFileId = file.getId();
    job.outputName = file.getName();
    job.outputSize = file.getSize();
    job.completed = new Date().toISOString();
    job.updated = job.completed;
    job.leaseUntil = null;
    write3dJob_(result.file, job);
    discard3mfUpload_(job);
    return { ok: true, jobId: job.id, status: job.status, outputFileId: job.outputFileId };
  } finally {
    lock.releaseLock();
  }
}

function fail3dJob(body) {
  if (!body.jobId) throw new Error("ID da tarefa ausente.");
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const result = read3dJob_(body.jobId);
    const job = result.job;
    if (job.status !== "running") throw new Error("A tarefa não está em execução.");
    job.error = String(body.error || "Falha no processamento.").slice(0, 1000);
    job.status = body.retry === false || job.attempts >= job.maxAttempts ? "failed" : "queued";
    job.notBefore = job.status === "queued" ? Date.now() + 30000 : null;
    job.leaseUntil = null;
    job.updated = new Date().toISOString();
    write3dJob_(result.file, job);
    if (job.status === "failed") discard3mfUpload_(job);
    return { ok: true, jobId: job.id, status: job.status };
  } finally {
    lock.releaseLock();
  }
}

function discard3mfUpload_(job) {
  if (!job || job.type !== "convert3mf") return;
  (job.inputChunkFileIds || []).forEach(function(id) {
    try { DriveApp.getFileById(id).setTrashed(true); } catch (_) {}
  });
  // Chunk file names carry the upload id; remove only its own upload state.
  if (job.uploadId) PropertiesService.getScriptProperties().deleteProperty("UPLOAD_" + job.uploadId);
}


// =====================================================
// 5. TESTE DE CONEXÃO
// =====================================================

function ping() {

  const root = getRoot();

  return {
    ok: true,
    message: "AD5X Studio Backup ativo.",
    folder: root.getName(),
    version: "2.1"
  };

}


// =====================================================
// 6. LISTAR E CRIAR PASTAS
// =====================================================

function listFolders() {

  const folders = AD5X290_FOLDERS.map(function(name) {

    const folder = getFolder(name);

    return {
      name: name,
      id: folder.getId()
    };

  });

  return {
    ok: true,
    folders: folders
  };

}


// =====================================================
// 7. INICIAR UPLOAD
// =====================================================

function startUpload(body) {

  if (!body.name || !body.folder || !body.totalChunks) {
    throw new Error("Dados incompletos para upload.");
  }

  if (!AD5X290_FOLDERS.includes(body.folder)) {
    throw new Error("Pasta de destino não permitida.");
  }

  const totalChunks = Number(body.totalChunks);

  if (
    !Number.isInteger(totalChunks) ||
    totalChunks < 1 ||
    totalChunks > 10000
  ) {
    throw new Error("Quantidade de blocos inválida.");
  }

  const id = Utilities.getUuid();

  const metadata = {
    id: id,
    name: String(body.name),
    folder: body.folder,
    totalChunks: totalChunks,
    mimeType: body.mimeType || "application/octet-stream",
    created: new Date().toISOString()
  };

  PropertiesService
    .getScriptProperties()
    .setProperty(
      "UPLOAD_" + id,
      JSON.stringify(metadata)
    );

  return {
    ok: true,
    uploadId: id,
    totalChunks: totalChunks,
    chunkSize: AD5X290_CHUNK_SIZE
  };

}


// =====================================================
// 8. ENVIAR BLOCO
// =====================================================

function saveChunk(body) {

  const id = body.uploadId;
  const index = Number(body.index);

  if (!id || !body.data) {
    throw new Error("Bloco incompleto.");
  }

  if (!Number.isInteger(index) || index < 0) {
    throw new Error("Índice de bloco inválido.");
  }

  const props = PropertiesService.getScriptProperties();

  const raw = props.getProperty("UPLOAD_" + id);

  if (!raw) {
    throw new Error("Upload não encontrado.");
  }

  const metadata = JSON.parse(raw);

  if (index >= metadata.totalChunks) {
    throw new Error("Índice excede o total de blocos.");
  }

  const bytes = Utilities.base64Decode(body.data);

  if (bytes.length > AD5X290_CHUNK_SIZE) {
    throw new Error("Bloco excede 1 MB.");
  }

  const tempFolder = getFolder("temporarios");

  const filename = id + "_" + index + ".part";

  // Substitui somente o bloco do mesmo upload.
  const existing = tempFolder.getFilesByName(filename);

  while (existing.hasNext()) {
    existing.next().setTrashed(true);
  }

  const blob = Utilities.newBlob(
    bytes,
    "application/octet-stream",
    filename
  );

  const file = tempFolder.createFile(blob);

  return {
    ok: true,
    index: index,
    bytes: bytes.length,
    id: file.getId()
  };

}


// =====================================================
// 9. FINALIZAR UPLOAD
// =====================================================

function finishUpload(body) {

  const id = body.uploadId;

  if (!id) {
    throw new Error("ID de upload ausente.");
  }

  const props = PropertiesService.getScriptProperties();

  const raw = props.getProperty("UPLOAD_" + id);

  if (!raw) {
    throw new Error("Upload não encontrado.");
  }

  const metadata = JSON.parse(raw);

  const tempFolder = getFolder("temporarios");

  const parts = [];
  let totalBytes = 0;

  // Confere se todos os blocos existem.
  for (let i = 0; i < metadata.totalChunks; i++) {

    const files = tempFolder.getFilesByName(
      id + "_" + i + ".part"
    );

    if (!files.hasNext()) {
      throw new Error("Bloco ausente: " + i);
    }

    const bytes = files.next().getBlob().getBytes();

    parts.push(bytes);
    totalBytes += bytes.length;

  }

  // Junta os blocos.
  // Adequado para arquivos pequenos e médios.
  const bytes = [];

  parts.forEach(function(part) {

    part.forEach(function(value) {
      bytes.push(value);
    });

  });

  const blob = Utilities.newBlob(
    bytes,
    metadata.mimeType,
    metadata.name
  );

  const destination = getFolder(metadata.folder);

  // Cria novo arquivo. Não sobrescreve os anteriores.
  const file = destination.createFile(blob);

  // Calcula SHA-256.
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    bytes
  );

  const hash = digest.map(function(b) {

    return ("0" + ((b + 256) % 256).toString(16)).slice(-2);

  }).join("");

  // Remove os blocos temporários após gravação.
  for (let i = 0; i < metadata.totalChunks; i++) {

    const files = tempFolder.getFilesByName(
      id + "_" + i + ".part"
    );

    while (files.hasNext()) {
      files.next().setTrashed(true);
    }

  }

  props.deleteProperty("UPLOAD_" + id);

  return {
    ok: true,
    id: file.getId(),
    name: file.getName(),
    size: file.getSize(),
    sha256: hash,
    folder: metadata.folder,
    created: new Date().toISOString()
  };

}


// =====================================================
// 10. AUTORIZAÇÃO DE DOWNLOAD
// =====================================================

function isAllowedDownload(file) {

  const fileId = file.getId();

  // Arquivos autorizados individualmente.
  if (AD5X290_ALLOWED_EXTERNAL_FILES.includes(fileId)) {
    return true;
  }

  // Verifica as pastas que contêm o arquivo.
  const parents = file.getParents();

  while (parents.hasNext()) {

    const parent = parents.next();
    const parentId = parent.getId();

    // Pasta principal do AD5X.
    if (parentId === AD5X290_ROOT_FOLDER_ID) {
      return true;
    }

    // Pastas internas gerenciadas pelo AD5X.
    for (const name of AD5X290_FOLDERS) {
      const folder = getFolder(name);

      if (folder.getId() === parentId) {
        return true;
      }
    }

    // Pastas externas específicas do Wonder3D.
    if (AD5X290_ALLOWED_EXTERNAL_FOLDER_IDS.includes(parentId)) {
      return true;
    }
  }

  return false;
}


// =====================================================
// 11. DOWNLOAD DE ARQUIVOS
// =====================================================

function downloadFile(body) {

  if (!body.fileId) {
    throw new Error("ID do arquivo ausente.");
  }

  const file = DriveApp.getFileById(body.fileId);

  if (!isAllowedDownload(file)) {
    throw new Error("Arquivo fora da área AD5X.");
  }

  const bytes = file.getBlob().getBytes();

  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    bytes
  );

  const hash = digest.map(function(b) {

    return ("0" + ((b + 256) % 256).toString(16)).slice(-2);

  }).join("");

  return {
    ok: true,
    id: file.getId(),
    name: file.getName(),
    size: bytes.length,
    sha256: hash,
    data: Utilities.base64Encode(bytes)
  };

}


// =====================================================
// 12. LISTAR ARQUIVOS
// =====================================================

function listFiles(body) {

  if (!AD5X290_FOLDERS.includes(body.folder)) {
    throw new Error("Pasta não permitida.");
  }

  const folder = getFolder(body.folder);

  const iterator = folder.getFiles();

  const files = [];

  while (iterator.hasNext()) {

    const file = iterator.next();

    files.push({

      id: file.getId(),
      name: file.getName(),
      size: file.getSize(),
      mimeType: file.getMimeType(),
      updated: file.getLastUpdated().toISOString()

    });

  }

  return {
    ok: true,
    folder: body.folder,
    files: files
  };

}


// =====================================================
// 13. CANCELAR UPLOAD INCOMPLETO
// =====================================================

function cancelUpload(body) {

  const id = body.uploadId;

  if (!id) {
    throw new Error("ID de upload ausente.");
  }

  const props = PropertiesService.getScriptProperties();

  const raw = props.getProperty("UPLOAD_" + id);

  if (!raw) {
    return {
      ok: true,
      message: "Upload já inexistente."
    };
  }

  const metadata = JSON.parse(raw);

  const tempFolder = getFolder("temporarios");

  for (let i = 0; i < metadata.totalChunks; i++) {

    const files = tempFolder.getFilesByName(
      id + "_" + i + ".part"
    );

    while (files.hasNext()) {
      files.next().setTrashed(true);
    }

  }

  props.deleteProperty("UPLOAD_" + id);

  return {
    ok: true,
    message: "Upload cancelado."
  };

}


function listExternalFolder(body) {
  const allowedFolderIds = [
    "1kP0LI0RvndvfyS63iOYTo0lWSPx9vtu_",
    "1agJFptBbspdSeIM7OGEBwYcOE7_ltDev",
    "1N99-87O7-Xcy-MPY_VdMKgp2e7wU_XX6",
    "1qD7MJOeNBilKu7fI1XyrDbw_ZTCUlVrs",
    "1Whn9csxILvTq-GrrxXEWDrPzJ9B_oayt",
    "1MWgx7_T-NQLbBoEU94awLo8rbJyvquJx",
    "1RYR1RZeGmHtJ6ya9BYQub7rXPTHCUoL-",
    "1M90rZAbWE1oLgwfw7FuJHnDQ2xiLqY3F",
    "1LH4RoudTRbQ8B36Nb83lPnbkW5WkvNiD",
    "1y-VuylTP4IbRTDiW9BxclxG8nzRcpPNC",
    "1wPAdRohe98ZtQkOnl45FEQnT_SJdd2hw",
    "1SCT4Q7FpNLtmkrrpKe7QBGWlwnKk_Q1V",
    "1iyRPC1KK5kS9T47yxx2bUMdbC4Oi28TE",
    "1yl4_ywgA9fYQHevCY2PVXafY-uzIq4KU",
    "11Po3gLvHzr78fDSxJJ13t_crHqP730mT",
    "1yyHFdm_eyf5tiG0tPmO7eDJYZGFpCVF0",
    "1vCor2Y3zUvvtn1FRegZwcoRhOMyNRRaY",
    "1GVpe_mVFtsBO3EJv8XyOeit1Y1zBeT2d",
    "1z99Cj9E4OiIF2-xVmeqQopCmEs3I7O-I",
    "1hIUHwuQOWK6uePla5WZC7T1We9O9Dk61w",
    "1ZJRzhlkeMYhy1lQpizdyVbdqHW6AOH3y",
    "1IPyY9BRBfWWRC5IyHkhlgdzFbcC8YceK",
    "1U2HMPkHPcmi3PKMu4YDsLDPSkGxEqTxl",
    "1CxWx0VSmkKxuzPVXCVycF_E4ioRBc_8X",
    "1C_x2wvwv1mmjTvFnjnT67xfmdRdU1Tss",
    "16kCVJUYVXAcuetR6KKj_LPbS17lcTAPX",
    "1kBrIobHbln1c9A8UOvV1LommlcIbcRL2",
    "18sMtSPODw4wL_98kI_kW6UVp3GYjeAmP",
    "1ss6DNRnlWthZZVtXFwreVIV7IzPfwf05",
    "18NkMvctualglUj4_QzWIR3zAuOgwMLvR",
    "1h2BJr8GWB1U4Ziu-StqYZg33JQlCJGEg",
    "1BePoyAacbMnI-S2V9nAJ3pPbWoSYO-h1",
    "11z92HjIS26tM98gQaoev5bI3uise4oYy",
    "1eYoouTClFhPJzVx1L4E1nexmClP_A-C0",
    "1MG9hv_FqbGOAyGAXnILqWxfNrBODPvwD",
    "1iQE9RAowd6vscVbF8jlKGMNpZkkVZ3Aq"
  ];

  if (!allowedFolderIds.includes(body.folderId)) {
    throw new Error("Pasta externa não autorizada.");
  }

  const folder = DriveApp.getFolderById(body.folderId);
  const files = [];
  const folders = [];

  const fileIterator = folder.getFiles();

  while (fileIterator.hasNext()) {
    const file = fileIterator.next();
    files.push({
      id: file.getId(),
      name: file.getName(),
      size: file.getSize(),
      mimeType: file.getMimeType(),
      updated: file.getLastUpdated().toISOString()
    });
  }

  const folderIterator = folder.getFolders();

  while (folderIterator.hasNext()) {
    const child = folderIterator.next();
    folders.push({
      id: child.getId(),
      name: child.getName()
    });
  }

  return {
    ok: true,
    folder: folder.getName(),
    folderId: body.folderId,
    files: files,
    folders: folders
  };
}


// =====================================================
// 14. RESPOSTA JSON
// =====================================================

function output(data) {

  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);

}
