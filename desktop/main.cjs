const { app, BrowserWindow, dialog, ipcMain, protocol, shell, clipboard, safeStorage } = require('electron');
const fs = require('node:fs/promises');
const fsNative = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const http = require('node:http');

const here = __dirname;
const assets = path.resolve(here, '../app/src/main/assets');
let runtimeDir;
let prefsPath;
let logPath;
let win;
function log(...values) { try { fsNative.appendFileSync(logPath, `${new Date().toISOString()} ${values.map(v => typeof v === 'string' ? v : JSON.stringify(v)).join(' ')}\n`); } catch {} }

protocol.registerSchemesAsPrivileged([
  { scheme: 'foxapp', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

function callback(name, ...args) {
  if (!win || !/^on[A-Za-z0-9_]+$/.test(name)) return;
  const expression = `(()=>{const f=window[${JSON.stringify(name)}];if(typeof f==='function')f(...${JSON.stringify(args)})})()`;
  win.webContents.executeJavaScript(expression).catch(() => {});
}
function readSettings() {
  try { return JSON.parse(fsSyncRead(prefsPath, '{}')); } catch { return {}; }
}
function fsSyncRead(file, fallback) {
  try { return fsNative.readFileSync(file, 'utf8'); } catch { return fallback; }
}
async function writeSettings(data) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('A proteção DPAPI do Windows não está disponível.');
  await fs.mkdir(path.dirname(prefsPath), { recursive: true });
  const encrypted = safeStorage.encryptString(JSON.stringify(data)).toString('base64');
  await fs.writeFile(prefsPath, JSON.stringify({ version: 1, encrypted }), { mode: 0o600 });
}
function getSettings() {
  try {
    const raw = JSON.parse(fsSyncRead(prefsPath, '{}'));
    if (raw.encrypted && safeStorage.isEncryptionAvailable()) return JSON.parse(safeStorage.decryptString(Buffer.from(raw.encrypted, 'base64')));
  } catch {}
  return {};
}
async function patchSettings(partial) { const next = { ...getSettings(), ...partial }; await writeSettings(next); return next; }
const mimeTypes = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.woff2':'font/woff2' };
function safePath(base, requested) {
  const candidate = path.resolve(base, requested);
  if (candidate !== base && !candidate.startsWith(base + path.sep)) throw new Error('Caminho inválido.');
  return candidate;
}

app.whenReady().then(async () => {
  // Electron documents filesystem paths as app-ready state; defer userData access
  // until Chromium has completed startup.
  const userData = app.getPath('userData');
  runtimeDir = path.join(userData, 'openscad-runtime');
  prefsPath = path.join(userData, 'settings.dpapi.json');
  logPath = path.join(userData, 'desktop.log');
  await protocol.handle('foxapp', async request => {
    try {
      const url = new URL(request.url);
      const isRuntime = url.hostname === 'runtime';
      const base = isRuntime ? runtimeDir : assets;
      const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || (isRuntime ? 'openscad.js' : 'index.html');
      const target = safePath(base, rel);
      const body = await fs.readFile(target);
      return new Response(body, { headers: { 'content-type': mimeTypes[path.extname(target).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' } });
    } catch (e) { return new Response(String(e.message || 'Arquivo não encontrado'), { status: 404 }); }
  });
  win = new BrowserWindow({ width: 1440, height: 960, minWidth: 1024, minHeight: 700, title: 'Fox 3D Studio 2.9.0', backgroundColor: '#0b1020', webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('render-process-gone', (_event, details) => log('render-process-gone', details));
  win.webContents.on('did-fail-load', (_event, code, description, url) => log('did-fail-load', { code, description, url }));
  win.webContents.on('preload-error', (_event, preloadPath, error) => log('preload-error', { preloadPath, error: error.message }));
  win.webContents.on('console-message', (_event, level, message, line, source) => log('console', { level, message, line, source }));
  await win.loadURL('foxapp://app/index.html');
  win.on('closed', () => { win = null; });
}).catch(error => { try { fsNative.appendFileSync(logPath, `${new Date().toISOString()} startup-error ${error.stack}\n`); } catch {} });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

ipcMain.on('settings:get', (event, key) => {
  const s = getSettings();
  const value = ({ wonder3d: () => JSON.stringify(s.wonder3d || {}), gemini: () => s.geminiKey || '', backendToken: () => s.backendToken || '', printer: () => JSON.stringify(s.printer || {}) })[key]?.();
  event.returnValue = value ?? '';
});
ipcMain.handle('settings:saveWonder3d', async (_e, endpoint, secret) => {
  const u = new URL(String(endpoint).trim());
  if (u.protocol !== 'https:' || u.hostname !== 'script.google.com' || !u.pathname.endsWith('/exec') || String(secret).trim().length < 32) throw new Error('Informe a URL HTTPS /exec do Apps Script e uma chave AD5X_APP_SECRET válida.');
  await patchSettings({ wonder3d: { url: u.href, secret: String(secret).trim() } }); callback('onWonder3dConfigSaved', u.href); return true;
});
ipcMain.handle('settings:saveGemini', async (_e, key) => { if (String(key).trim().length < 12) throw new Error('Chave Gemini inválida.'); await patchSettings({ geminiKey: String(key).trim() }); callback('onGeminiApiKeySaved'); });
ipcMain.handle('settings:saveBackendToken', async (_e, token) => { if (String(token).trim().length < 32) throw new Error('A chave do backend precisa ter pelo menos 32 caracteres.'); await patchSettings({ backendToken: String(token).trim() }); callback('onSlicerApiTokenSaved'); });
ipcMain.handle('settings:savePrinter', async (_e, raw) => { const cfg = typeof raw === 'string' ? JSON.parse(raw) : raw; await patchSettings({ printer: cfg }); });
ipcMain.handle('settings:clear', async (_e, key) => patchSettings(key === 'printer' ? { printer: {} } : { backendToken: '' }));

async function dialogFiles(extensions, multiple=true) { return dialog.showOpenDialog(win, { properties: ['openFile', ...(multiple ? ['multiSelections'] : [])], filters: [{ name: 'Arquivos compatíveis', extensions }] }); }
async function toB64(file) { return (await fs.readFile(file)).toString('base64'); }
async function threeMfExpandedSize(file) {
  const h=await fs.open(file,'r');
  try { const st=await h.stat(),n=Math.min(st.size,65557),tail=Buffer.alloc(n);await h.read(tail,0,n,st.size-n);let eocd=-1;for(let i=n-22;i>=Math.max(0,n-65557);i--)if(tail.readUInt32LE(i)===0x06054b50){eocd=i;break;}if(eocd<0)return Number.MAX_SAFE_INTEGER;const entries=tail.readUInt16LE(eocd+10);let pos=tail.readUInt32LE(eocd+16),sum=0;for(let i=0;i<entries;i++){const entry=Buffer.alloc(46);await h.read(entry,0,46,pos);if(entry.readUInt32LE(0)!==0x02014b50)return Number.MAX_SAFE_INTEGER;sum+=entry.readUInt32LE(24);pos+=46+entry.readUInt16LE(28)+entry.readUInt16LE(30)+entry.readUInt16LE(32);}return sum;} finally {await h.close();}
}
ipcMain.handle('file:models', async (_e, mode) => {
  const { canceled, filePaths } = await dialogFiles(['stl','obj','3mf','scad']); if (canceled) return;
  for (let i=0; i<filePaths.length; i++) {
   try {
    const file=filePaths[i], ext=path.extname(file).slice(1).toLowerCase(), stat=await fs.stat(file);
    if (!['stl','obj','3mf','scad'].includes(ext)) { callback('onModelImportError',`Formato não reconhecido: ${ext || '(sem extensão)'}. Use STL, OBJ, 3MF ou SCAD.`); continue; }
    if (ext === '3mf' && (stat.size > 16*1024*1024 || await threeMfExpandedSize(file) > 48*1024*1024)) { await uploadLarge3mf(file, mode === 'replace' && i === 0 ? 'replace' : 'add'); continue; }
    if (stat.size > 32*1024*1024) { callback('onModelImportError', `${path.basename(file)} excede o limite seguro de 32 MB para importação local.`); continue; }
    callback('loadModelFile', path.basename(file), await toB64(file), mode === 'replace' && i === 0 ? 'replace' : 'add');
   } catch(e) { callback('onModelImportError',e.message); }
  }
});
ipcMain.handle('file:photo', async () => { const { canceled, filePaths }=await dialogFiles(['png','jpg','jpeg','webp'],false); if(canceled)return;const f=filePaths[0];callback('loadPhotoFile',path.basename(f),await toB64(f),({'.png':'image/png','.webp':'image/webp'}[path.extname(f).toLowerCase()]||'image/jpeg')); });
ipcMain.handle('file:gcode', async () => { const { canceled, filePaths }=await dialogFiles(['gcode','gc','txt']); if(canceled)return;callback('loadGcodeFile',path.basename(filePaths[0]),await toB64(filePaths[0])); });
ipcMain.handle('file:onnx', async (_e, role) => { const { canceled, filePaths }=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'ONNX',extensions:['onnx']}]});if(canceled)return;callback('onLocalOnnxError',role,'A validação com ONNX Runtime não está incluída na versão desktop 2.9.0; inferência local ainda não é suportada.'); });
ipcMain.handle('file:save', async (_e, name, mime, b64) => { const { canceled, filePath }=await dialog.showSaveDialog(win,{defaultPath:name});if(!canceled&&filePath)await fs.writeFile(filePath,Buffer.from(b64,'base64')); });
ipcMain.handle('pdf:assembly', async (_e,title,body) => { const {canceled,filePath}=await dialog.showSaveDialog(win,{defaultPath:`${String(title).replace(/[^\w.-]/g,'_')}.pdf`,filters:[{name:'PDF',extensions:['pdf']}]});if(canceled)return;const pdfWin=new BrowserWindow({show:false,webPreferences:{sandbox:true}});const html=`<!doctype html><meta charset="utf-8"><style>body{font:12pt Arial;color:#1e293b;margin:22mm}h1{color:#142d55}pre{white-space:pre-wrap;font:inherit}</style><h1>${escapeHtml(title)}</h1><pre>${escapeHtml(body)}</pre>`;await pdfWin.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));const data=await pdfWin.webContents.printToPDF({pageSize:'A4',printBackground:true});await fs.writeFile(filePath,data);pdfWin.close(); });
ipcMain.handle('clipboard:copy', (_e,text) => clipboard.writeText(String(text)));
ipcMain.handle('shell:nano', () => shell.openExternal('https://gemini.google.com/app'));

function escapeHtml(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function wonderConfig(){const c=getSettings().wonder3d;if(!c?.url||!c?.secret)throw new Error('Configure e salve a conexão Wonder3D primeiro.');return c;}
async function callWonder(action, extra={}){const c=wonderConfig();const response=await fetch(c.url,{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify({action,secret:c.secret,...extra}),redirect:'follow',signal:AbortSignal.timeout(120000)});const raw=await response.text();if(!response.ok)throw new Error(`Apps Script HTTP ${response.status}: ${raw.slice(0,500)}`);let data;try{data=JSON.parse(raw)}catch{throw new Error('Resposta inválida do Apps Script.');}if(!data.ok)throw new Error(data.error||'Falha no Apps Script.');return data;}
ipcMain.handle('wonder3d:submitImage', async (_e,name,mime,b64,description,format)=>{try{if(!['image/jpeg','image/png','image/webp'].includes(mime))throw new Error('Use JPEG, PNG ou WebP.');const bytes=Buffer.from(b64,'base64');if(!bytes.length||bytes.length>15*1024*1024)throw new Error('A imagem precisa ter até 15 MB.');const upload=await callWonder('start',{name:String(name).replace(/[^\w.-]/g,'_').slice(0,80),folder:'projeto',totalChunks:Math.ceil(bytes.length/1048576),mimeType:mime});try{for(let i=0;i<Math.ceil(bytes.length/1048576);i++)await callWonder('chunk',{uploadId:upload.uploadId,index:i,data:bytes.subarray(i*1048576,(i+1)*1048576).toString('base64')});const saved=await callWonder('finish',{uploadId:upload.uploadId});const queued=await callWonder('enqueue3d',{fileId:saved.id,description:String(description).slice(0,2000),outputFormat:format==='glb'?'glb':'stl'});callback('onWonder3dQueued',JSON.stringify(queued));}catch(e){await callWonder('cancel',{uploadId:upload.uploadId}).catch(()=>{});throw e;}}catch(e){callback('onWonder3dError',e.message);}});
async function uploadLarge3mf(file, importMode){let uploadId=null,enqueued=false;try{const st=await fs.stat(file);if(st.size<1||st.size>256*1048576)throw new Error('O 3MF precisa ter até 256 MB para processamento remoto.');const total=Math.ceil(st.size/1048576);const start=await callWonder('start',{name:path.basename(file).replace(/[^\w.-]/g,'_').slice(0,100),folder:'temporarios',totalChunks:total,mimeType:'application/vnd.ms-package.3dmanufacturing-3dmodel+zip'});uploadId=start.uploadId;const ids=[];const handle=await fs.open(file,'r');try{for(let i=0;i<total;i++){const n=Math.min(1048576,st.size-i*1048576),buf=Buffer.alloc(n);const {bytesRead}=await handle.read(buf,0,n,i*1048576);if(bytesRead!==n)throw new Error(`Falha ao ler bloco ${i+1}.`);const saved=await callWonder('chunk',{uploadId,index:i,data:buf.toString('base64')});ids.push(saved.id);if(i%4===0||i===total-1)callback('onLarge3mfUploadProgress',i+1,total);}}finally{await handle.close();}const q=await callWonder('enqueue3mf',{uploadId,chunkFileIds:ids,totalBytes:st.size,importMode});enqueued=true;callback('onLarge3mfJobQueued',JSON.stringify(q),importMode);}catch(e){if(uploadId&&!enqueued)await callWonder('cancel',{uploadId}).catch(()=>{});callback('onLarge3mfError',e.message);}}
ipcMain.handle('wonder3d:status',async(_e,id)=>{try{callback('onWonder3dJobStatus',JSON.stringify(await callWonder('jobStatus',{jobId:id})));}catch(e){callback('onWonder3dError',e.message);}});
ipcMain.handle('wonder3d:worker',async()=>{try{callback('onWonder3dWorkerStatus',JSON.stringify(await callWonder('workerStatus')));}catch(e){callback('onWonder3dWorkerError',e.message);}});
ipcMain.handle('wonder3d:download',async(_e,id)=>{try{const status=await callWonder('jobStatus',{jobId:id});if(status.status!=='completed')throw new Error('A tarefa ainda não foi concluída.');const file=await callWonder('download',{fileId:status.outputFileId});callback('onWonder3dResult',status.outputName||'modelo.stl',file.data,status.importMode||'replace');}catch(e){callback('onWonder3dError',e.message);}});

const geminiModel='gemini-3.8-flash';
async function gemini(contents,config){const key=getSettings().geminiKey;if(!key)throw new Error('Salve primeiro sua chave Gemini.');const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`,{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents,generationConfig:config}),signal:AbortSignal.timeout(120000)});const raw=await r.text();let j;try{j=JSON.parse(raw)}catch{throw new Error('Resposta inválida do Gemini.');}if(!r.ok)throw new Error(j.error?.message||`Gemini HTTP ${r.status}`);return j.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('\n')||'';}
ipcMain.handle('gemini:analyze',async(_e,dataUrl,mode)=>{try{const m=/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/s.exec(dataUrl);if(!m)throw new Error('Importe uma imagem JPG, PNG ou WebP.');if(Buffer.byteLength(m[2],'base64')>15*1048576)throw new Error('Imagem excede 15 MB.');const prompt=`Analise esta imagem para preparar um projeto 3D imprimível no AD5X Studio. Responda SOMENTE JSON válido com subject_type (person|character|object|drawing|other), short_description, visible_features (array), recommended_style (funko|doll|real|bust|object), geometry_notes (array), color_palette (array de {part,hex}), printability_warnings (array), image_quality (good|medium|poor), recommended_views (array). Contexto selecionado: ${mode}. Não identifique pessoas reais nem infira atributos sensíveis. Seja fiel ao visível.`;const text=await gemini([{parts:[{text:prompt},{inline_data:{mime_type:m[1],data:m[2]}}]}],{responseMimeType:'application/json',thinkingConfig:{thinkingLevel:'LOW'}});JSON.parse(text);callback('onGeminiAnalysis',text);}catch(e){callback('onGeminiError',e.message);}});
ipcMain.handle('gemini:enhance',async(_e,prompt,style)=>{try{const text=await gemini([{parts:[{text:`Reescreva a ideia como prompt para gerar um modelo 3D imprimível. Estilo: ${style}. Descreva objeto completo, pose estável, volumes legíveis, detalhes proporcionais e sem cenário, sem texto, sem elementos flutuantes. Não invente marca/personagem protegido se não for necessário. Responda somente com o prompt final em português, até 900 caracteres. Ideia: ${String(prompt).slice(0,3000)}`}]}],{});callback('onGeminiPromptEnhanced',text.trim().slice(0,900));}catch(e){callback('onGeminiError',e.message);}});

function privateIpv4(ip){const p=String(ip).split('.').map(Number);return p.length===4&&p.every((x,i)=>Number.isInteger(x)&&x>=0&&x<=255&&String(x)===String(ip).split('.')[i])&&(p[0]===10||p[0]===192&&p[1]===168||p[0]===172&&p[1]>=16&&p[1]<=31);}
function printerRequest(ip,route,{method='GET',headers={},body,timeout=12000}={}){if(!privateIpv4(ip))throw new Error('Use o endereço IPv4 privado da impressora na rede local.');return new Promise((resolve,reject)=>{const req=http.request({host:ip,port:8898,path:route,method,headers,timeout},res=>{const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));});req.on('timeout',()=>req.destroy(new Error(`Tempo esgotado ao acessar ${ip}:8898.`)));req.on('error',reject);if(body)req.write(body);req.end();});}
ipcMain.handle('printer:status',async(_e,ip,serial,check)=>{try{const r=await printerRequest(ip,'/detail',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({serialNumber:serial,checkCode:check})});if(r.status<200||r.status>=300)throw new Error(`Impressora HTTP ${r.status}: ${r.body.toString().slice(0,200)}`);callback('onPrinterStatus',r.body.toString());}catch(e){callback('onPrinterStatus',JSON.stringify({code:-1,message:e.message}));}});
ipcMain.handle('printer:upload',async(_e,ip,serial,check,filename,b64,printNow,leveling)=>{try{const data=Buffer.from(b64,'base64'),boundary='----Fox3D'+Date.now(),prefix=Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="gcodeFile"; filename="${path.basename(filename)}"\r\nContent-Type: application/octet-stream\r\n\r\n`),suffix=Buffer.from(`\r\n--${boundary}--\r\n`),body=Buffer.concat([prefix,data,suffix]);const r=await printerRequest(ip,'/uploadGcode',{method:'POST',headers:{'content-type':`multipart/form-data; boundary=${boundary}`,serialNumber:serial,checkCode:check,fileSize:String(data.length),printNow:String(!!printNow),levelingBeforePrint:String(!!leveling),flowCalibration:'false',useMatlStation:'false',gcodeToolCnt:'0','content-length':String(body.length)},body,timeout:120000});callback('onUploadResult',r.body.toString());}catch(e){callback('onUploadResult',JSON.stringify({code:-1,message:e.message}));}});

ipcMain.handle('openscad:install',async()=>{try{await installOpenScad();callback('onOpenScadRuntimeReady','OK');}catch(e){callback('onOpenScadRuntimeReady','ERRO: '+e.message);}});
async function installOpenScad(){const js=path.join(runtimeDir,'openscad.js');try{await fs.access(js);return;}catch{}await fs.mkdir(runtimeDir,{recursive:true});const zipPath=path.join(app.getPath('temp'),'fox-openscad-wasm.zip');const url='https://files.openscad.org/OpenSCAD-2026.10.15-WebAssembly-web.zip';const response=await fetch(url,{signal:AbortSignal.timeout(240000)});if(!response.ok)throw new Error(`Download OpenSCAD HTTP ${response.status}`);await pipeline(response.body,fsNative.createWriteStream(zipPath));const {execFile}=await import('node:child_process');const {promisify}=await import('node:util');await promisify(execFile)('powershell.exe',['-NoProfile','-NonInteractive','-Command',`Expand-Archive -LiteralPath '${zipPath.replaceAll("'","''")}' -DestinationPath '${runtimeDir.replaceAll("'","''")}' -Force`],{windowsHide:true});const found=await findNamed(runtimeDir,'openscad.js');if(!found)throw new Error('O pacote foi extraído, mas openscad.js não foi encontrado.');await copyTree(path.dirname(found),runtimeDir);}
async function findNamed(dir,name){for(const d of await fs.readdir(dir,{withFileTypes:true})){const p=path.join(dir,d.name);if(d.isFile()&&d.name.toLowerCase()===name)return p;if(d.isDirectory()){const found=await findNamed(p,name);if(found)return found;}}return null;}
async function copyTree(src,dst){for(const ent of await fs.readdir(src,{withFileTypes:true})){const from=path.join(src,ent.name),to=path.join(dst,ent.name);if(path.resolve(from)===path.resolve(to))continue;if(ent.isDirectory()){await fs.mkdir(to,{recursive:true});await copyTree(from,to);}else await fs.copyFile(from,to);}}
