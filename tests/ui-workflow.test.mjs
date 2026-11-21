import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../app/src/main/assets/index.html', import.meta.url), 'utf8');

test('scripts JavaScript do WebView mantêm sintaxe válida', () => {
  const regularScript = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  const moduleScript = html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(regularScript && moduleScript, 'scripts principais não encontrados');
  assert.doesNotThrow(() => new vm.Script(regularScript));
  const moduleWithoutImports = moduleScript.replace(/^\s*import\s+.*?;\s*$/gm, '');
  assert.doesNotThrow(() => new vm.Script(moduleWithoutImports));
});

test('foto tem fluxo visível de analisar e construir', () => {
  assert.match(html, /onclick="analyzePhotoAndBuild\(\)"/);
  assert.match(html, /window\.analyzePhotoAndBuild=/);
  assert.match(html, /window\._pendingPhotoBuild\)\{window\._pendingPhotoBuild=false;window\.buildPhotoFigure\(\)/);
});

test('importar nova imagem não dispara gerador antigo automaticamente', () => {
  assert.doesNotMatch(html, /if\(previousKind===\'photo\'\)\{window\.buildPhotoFigure\(\);\}/);
  assert.doesNotMatch(html, /else if\(activeCreator===\'drawing\'\)\{window\.drawingRelief\(\);\}/);
});

test('placa 2.5D permanece opcional e existe ação separada para sólido 3D', () => {
  assert.match(html, /Criar placa 2\.5D \(opcional\)/);
  assert.match(html, /Extrusão 3D da silhueta/);
});


test('análise Gemini bloqueia duplo clique e reabilita botão nos callbacks', () => {
  assert.match(html, /window\._geminiRequestInProgress=true/);
  assert.match(html, /window\.onGeminiError=\(message\)=>\{window\._pendingPhotoBuild=false;window\._geminiRequestInProgress=false/);
  assert.match(html, /window\.onGeminiAnalysis=\(raw\)=>\{window\._geminiRequestInProgress=false/);
});

test('descrição tem fallback procedural quando Gemini falha', () => {
  assert.match(html, /window\._pendingDescriptionBuild/);
  assert.match(html, /window\._buildDescriptionGeometry\(d,false\)/);
  assert.match(html, /window\.onGeminiPromptEnhanced/);
});

test('geração por descrição não aguarda Gemini e gera imediatamente no motor local', () => {
  assert.match(html, /window\.buildFromReference=\(\)=>\{/);
  const start = html.indexOf('window.buildFromReference=()=>{');
  const end = html.indexOf(';window.onGeminiAnalysis=', start);
  const handler = html.slice(start, end);
  assert.ok(handler.includes('window._buildDescriptionGeometry(d,false)'));
  assert.ok(!handler.includes('Android.enhancePromptWithGemini'));
});

test('editor oferece paleta de cores por peça e seleção individual', () => {
  assert.match(html, /id=\"modelColorPalette\"/);
  assert.match(html, /function renderModelPalette\(\)/);
  assert.match(html, /window\.applyColor=\(\)=>/);
  assert.match(html, /applyColorToAll/);
  assert.match(html, /applyColor=\(\)=>/);
});

test('reconstrução OpenAI prioriza GLB para manter partes selecionáveis no visualizador', () => {
  assert.match(html, /value=\"glb\" selected/);
  assert.match(html, /window\.__ad5xHandleGlb=/);
});

test('ação principal de foto envia ao worker Wonder3D do Kaggle', () => {
  const start = html.indexOf('window.analyzePhotoAndBuild=()=>{');
  const end = html.indexOf(';window.onGeminiError=', start);
  const handler = html.slice(start, end);
  assert.ok(handler.includes('window.submitWonder3dReconstruction()'));
  assert.ok(!handler.includes('window.runOpenAIReconstruction()'));
});

test('conversão de desenho importado usa a imagem importada e não apenas o quadro vazio', () => {
  const start = html.indexOf('window.addDrawingToModel=()=>{');
  const end = html.indexOf(';setupDrawPad()', start);
  const handler = html.slice(start, end);
  assert.ok(handler.includes('window._photoImage'));
  assert.ok(handler.includes('createDrawingSolid'));
});

test('reconstrução exibe resposta não JSON e erros de conexão de forma legível', () => {
  assert.match(html, /O backend respondeu algo que não é JSON/);
  assert.match(html, /Não foi possível acessar o backend/);
});

test('exportação 3MF editável está habilitada e empacota geometria e cores', () => {
  assert.match(html, /Exportar 3MF editado/);
  assert.match(html, /window\.export3MF=async\(saveFile=true\)=>/);
  assert.match(html, /window\.__ad5xCurrent3MF=archive/);
  assert.match(html, /if\(saveFile\)downloadBytes/);
  assert.match(html, /zipSync/);
  assert.match(html, /basematerials/);
  assert.match(html, /3D\/3dmodel\.model/);
});

test('importação preserva a disposição original até o usuário solicitar organização', () => {
  assert.match(html, /captureOriginalArrangement\(\)/);
  assert.match(html, /Organizar peças na mesa/);
  assert.match(html, /Restaurar disposição original/);
  assert.doesNotMatch(html, /updateObjectPicker\(\);window\.centerModel\(\);/);
});

test('resultado de upload explica como localizar o arquivo na tela da AD5X', () => {
  assert.match(html, /memória da AD5X/);
  assert.match(html, /ícone de arquivos\/memória/);
});


test('editor permite aplicar cor a todas as peças e restaurar materiais', () => {
  assert.match(html, /Aplicar cor a todas as peças/);
  assert.match(html, /window\.applyColorToAll=/);
  assert.match(html, /window\.restoreOriginalColors=/);
});

test('centralização distribui peças dentro da área útil da mesa', () => {
  assert.match(html, /const gap=3,bedW=214,bedD=214/);
  assert.match(html, /window\.centerModel=\(\)=>/);
  assert.match(html, /Organização: .*peças distribuídas na mesa/);
});

test('configuração da impressora é salva e recuperada pela ponte Android', () => {
  assert.match(html, /Android\.savePrinterConfig/);
  assert.match(html, /Android\.getPrinterConfig/);
  const kotlin = readFileSync(new URL('../app/src/main/java/com/rodolpho/ad5xstudio/MainActivity.kt', import.meta.url), 'utf8');
  assert.match(kotlin, /AD5X_PRINTER_AES/);
  assert.match(kotlin, /fun getPrinterConfig/);
});

test('conexão LAN permite HTTP somente com IPv4 privado e porta fixa 8898', () => {
  const kotlin = readFileSync(new URL('../app/src/main/java/com/rodolpho/ad5xstudio/MainActivity.kt', import.meta.url), 'utf8');
  const manifest = readFileSync(new URL('../app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
  assert.match(manifest, /usesCleartextTraffic="true"/);
  assert.match(kotlin, /private fun normalizePrinterIp/);
  assert.match(kotlin, /privateLan/);
  assert.match(kotlin, /http:\/\/\$host:8898/);
});

test('fatiamento integrado envia o 3MF editado ao backend e carrega G-code retornado', () => {
  const html = readFileSync(new URL('../app/src/main/assets/index.html', import.meta.url), 'utf8');
  assert.match(html, /id="sliceLayer"/);
  assert.match(html, /id="sliceInfill"/);
  assert.match(html, /id="sliceSupports"/);
  assert.match(html, /window\.checkSlicerBackend/);
  assert.match(html, /fetch\(base\+'\/v1\/slice'/);
  assert.match(html, /window\.loadGcodeFile\(j\.file_name,btoa\(bin\)\)/);
});


test('prévia de camadas e estimativas do G-code estão disponíveis', () => {
  const html = readFileSync(new URL('../app/src/main/assets/index.html', import.meta.url), 'utf8');
  assert.match(html, /gcodePreviewCanvas/);
  assert.match(html, /gcodeLayerRange/);
  assert.match(html, /gcodePriceKg/);
  assert.match(html, /parseGcodePreview/);
  assert.match(html, /gcodeCostMetric/);
});

test('chave do backend é informada pelo usuário e enviada apenas como bearer em todas as chamadas protegidas', () => {
  const kotlin = readFileSync(new URL('../app/src/main/java/com/rodolpho/ad5xstudio/MainActivity.kt', import.meta.url), 'utf8');
  assert.match(html, /id="backendApiToken"/);
  assert.match(html, /window\.saveBackendApiToken/);
  assert.match(html, /headers:backendAuthHeaders\(\)/);
  assert.match(kotlin, /storeSecureKey\("slicer_api_token", "AD5X_SLICER_API_AES"/);
  assert.match(kotlin, /@JavascriptInterface fun getSlicerApiToken/);
});
