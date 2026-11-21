const { contextBridge, ipcRenderer } = require('electron');

// API compatível com a ponte Android para que a mesma interface seja usada.
const Android = {
  chooseModel: () => ipcRenderer.invoke('file:models', 'add'),
  chooseNewProject: () => ipcRenderer.invoke('file:models', 'replace'),
  choosePhoto: () => ipcRenderer.invoke('file:photo'),
  chooseGcode: () => ipcRenderer.invoke('file:gcode'),
  chooseLocalOnnx: role => ipcRenderer.invoke('file:onnx', role),
  saveFile: (name, mime, b64) => ipcRenderer.invoke('file:save', name, mime, b64),
  generateAssemblyPdf: (title, body) => ipcRenderer.invoke('pdf:assembly', title, body),
  copyText: value => ipcRenderer.invoke('clipboard:copy', value),
  openNanoBanana: () => ipcRenderer.invoke('shell:nano'),
  getOpenScadRuntimeUrl: () => 'foxapp://runtime/openscad.js',
  ensureOpenScadRuntime: () => ipcRenderer.invoke('openscad:install'),
  saveWonder3dConfig: (url, secret) => ipcRenderer.invoke('settings:saveWonder3d', url, secret),
  getWonder3dConfig: () => ipcRenderer.sendSync('settings:get', 'wonder3d'),
  getWonder3dEndpoint: () => {
    try { return JSON.parse(ipcRenderer.sendSync('settings:get', 'wonder3d') || '{}').url || ''; } catch { return ''; }
  },
  submitWonder3dJob: (...args) => ipcRenderer.invoke('wonder3d:submitImage', ...args),
  getWonder3dJobStatus: id => ipcRenderer.invoke('wonder3d:status', id),
  checkWonder3dWorker: () => ipcRenderer.invoke('wonder3d:worker'),
  downloadWonder3dResult: id => ipcRenderer.invoke('wonder3d:download', id),
  saveGeminiApiKey: key => ipcRenderer.invoke('settings:saveGemini', key),
  getGeminiApiKey: () => ipcRenderer.sendSync('settings:get', 'gemini'),
  analyzeWithGemini: (dataUrl, mode) => ipcRenderer.invoke('gemini:analyze', dataUrl, mode),
  enhancePromptWithGemini: (prompt, style) => ipcRenderer.invoke('gemini:enhance', prompt, style),
  saveSlicerApiToken: token => ipcRenderer.invoke('settings:saveBackendToken', token),
  getSlicerApiToken: () => ipcRenderer.sendSync('settings:get', 'backendToken'),
  clearSlicerApiToken: () => ipcRenderer.invoke('settings:clear', 'backendToken'),
  savePrinterConfig: cfg => ipcRenderer.invoke('settings:savePrinter', cfg),
  getPrinterConfig: () => ipcRenderer.sendSync('settings:get', 'printer'),
  clearPrinterConfig: () => ipcRenderer.invoke('settings:clear', 'printer'),
  printerStatus: (...args) => ipcRenderer.invoke('printer:status', ...args),
  uploadGcode: (...args) => ipcRenderer.invoke('printer:upload', ...args),
};
contextBridge.exposeInMainWorld('Android', Android);
