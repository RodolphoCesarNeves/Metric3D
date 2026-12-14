import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../app/src/main/assets/index.html', import.meta.url), 'utf8');
const visibleMarkup = html.slice(html.indexOf('<main>'), html.indexOf('<script>', html.indexOf('<main>')));

test('scripts principais do WebView mantêm sintaxe JavaScript válida', () => {
  const regularStart = html.indexOf('<script>') + 8;
  const regularEnd = html.indexOf('</script>', regularStart);
  const moduleStart = html.indexOf('<script type="module">') + 22;
  const moduleEnd = html.indexOf('</script>', moduleStart);
  assert.ok(regularStart > 7 && regularEnd > regularStart && moduleStart > 21 && moduleEnd > moduleStart);
  assert.doesNotThrow(() => new vm.Script(html.slice(regularStart, regularEnd)));
  const module = html.slice(moduleStart, moduleEnd).replace(/^\s*import\s+.*?;\s*$/gm, '');
  assert.doesNotThrow(() => new vm.Script(module));
});

test('remove as interfaces antigas de criação 3D, montagem PDF e fatiamento', () => {
  for (const text of ['2. Estúdio de criação 3D','5. Guia de montagem em PDF','6. Preparar e fatiar para AD5X','Gerar guia de montagem PDF','Fatiar modelo editado','Gerar malha 3D com Kaggle','Selecionar encoder .onnx']) {
    assert.equal(visibleMarkup.includes(text), false, 'interface antiga ainda visível: ' + text);
  }
});

test('nova sessão 3 oferece material, preço monetário, chaveamento e resultados', () => {
  for (const text of ['3. Custo e consumo estimado do projeto','costMaterial','costPrice','costColorSwitch','costTime','costFilament','costTotal']) {
    assert.ok(visibleMarkup.includes(text), 'controle ou cálculo ausente: ' + text);
  }
  for (const text of ['parseBrlPrice','estimateProjectCost',"currency:'BRL'"]) {
    assert.ok(html.includes(text), 'lógica de cálculo ou formatação ausente: ' + text);
  }
});

test('estimativa recalcula ao importar modelo e ao alterar material, preço ou chaveamento', () => {
  for (const text of ['estimateProjectCost();requestAnimationFrame','costMaterial.addEventListener','costColorSwitch.addEventListener','costPrice.addEventListener','volumeMm3','Estimativa geométrica aproximada']) {
    assert.ok(html.includes(text), 'atualização ausente: ' + text);
  }
});

test('estimativa rejeita densidade inválida e resultados fora do limite numérico', () => {
  assert.ok(html.includes("!Number.isFinite(density)||density<=0"), 'validação de densidade ausente');
  assert.ok(html.includes("!Number.isFinite(grams)||!Number.isFinite(cost)||!Number.isFinite(hours)"), 'proteção contra overflow ausente');
  assert.ok(html.includes('O modelo excede os limites numéricos para estimativa.'), 'mensagem para estimativa inválida ausente');
});

test('parser de preço BRL interpreta separadores brasileiros e decimais', () => {
  const start = html.indexOf('function parseBrlPrice');
  const end = html.indexOf('function formatBrlInput', start);
  assert.ok(start >= 0 && end > start, 'função parseBrlPrice não encontrada');
  const source = html.slice(start, end).trim();
  const parse = vm.runInNewContext('(' + source + ')');
  assert.equal(parse('55,90'), 55.9);
  assert.equal(parse('1.234,56'), 1234.56);
  assert.equal(parse('1.234'), 1234);
  assert.equal(parse('55.90'), 55.9);
  assert.equal(parse('1.234.567'), 1234567);
  assert.ok(Number.isNaN(parse('12,3,4')));
  assert.equal(parse('R$ 55,90'), 55.9);
});

test('estimativa soma volumes absolutos por malha para evitar cancelamento entre peças', () => {
  const start = html.indexOf('function estimateProjectCost');
  const end = html.indexOf('costPrice.addEventListener', start);
  assert.ok(start >= 0 && end > start, 'função de estimativa não encontrada');
  const source = html.slice(start, end);
  assert.ok(source.includes('let meshVolumeMm3=0'), 'volume individual por malha ausente');
  assert.ok(source.includes('volumeMm3+=Math.abs(meshVolumeMm3)'), 'volume absoluto de cada malha não é acumulado');
  assert.ok(!source.includes('volumeMm3=Math.abs(volumeMm3)'), 'normalização após somar malhas pode cancelar peças com orientação oposta');
});

test('estimativa calcula volume em coordenadas relativas para modelos deslocados', () => {
  const start = html.indexOf('function estimateProjectCost');
  const end = html.indexOf('costPrice.addEventListener', start);
  assert.ok(start >= 0 && end > start, 'função de estimativa não encontrada');
  const source = html.slice(start, end);
  assert.ok(source.includes('origin=new THREE.Vector3()'), 'origem local para estabilizar coordenadas ausente');
  assert.ok(source.includes('.applyMatrix4(mesh.matrixWorld).sub(origin)'), 'vértices não são transladados para coordenadas relativas');
  assert.ok(source.includes('a.dot(cross.crossVectors(b,c))/6'), 'fórmula de volume tetraédrico ausente');
});

test('estimativa ignora malhas vazias ou sem triângulos antes de acessar índices', () => {
  const start = html.indexOf('function estimateProjectCost');
  const end = html.indexOf('costPrice.addEventListener', start);
  assert.ok(start >= 0 && end > start, 'função de estimativa não encontrada');
  const source = html.slice(start, end);
  assert.ok(source.includes('if(count<3)continue;'), 'malhas sem triângulos não são ignoradas antes de ler o primeiro índice');
});

test('estimativa reutiliza vetor temporário para evitar alocação por triângulo', () => {
  const start = html.indexOf('function estimateProjectCost');
  const end = html.indexOf('costPrice.addEventListener', start);
  assert.ok(start >= 0 && end > start, 'função de estimativa não encontrada');
  const source = html.slice(start, end);
  assert.ok(source.includes('cross=new THREE.Vector3()'), 'vetor temporário reutilizável ausente');
  assert.ok(source.includes('cross.crossVectors(b,c)'), 'produto vetorial não reutiliza o vetor temporário');
  assert.ok(!source.includes('b.clone().cross(c)'), 'alocação de vetor por triângulo ainda presente');
});

test('restauração de configurações não falha quando campos antigos foram removidos da interface', () => {
  const start = html.indexOf('function setInputValueIfPresent');
  const end = html.indexOf('window._wonder3dPollTimer', start);
  assert.ok(start >= 0 && end > start, 'helper e rotina de restauração não encontrados');
  const source = html.slice(start, end);
  assert.ok(source.includes("if(input)input.value=value"), 'escrita em campo ausente não é protegida');
  for (const id of ['wonder3dUrl','wonder3dSecret','geminiApiKey','backendApiToken']) {
    assert.ok(source.includes("setInputValueIfPresent('"+id+"'"), 'campo legado não usa escrita segura: '+id);
  }
  assert.ok(!source.includes("getElementById('wonder3dUrl').value"), 'restauração ainda acessa diretamente campo removido');
});

test('inicialização não escreve endpoint salvo em campo Wonder3D removido', () => {
  const start = html.indexOf("try{const url=Android.getWonder3dEndpoint()");
  const end = html.indexOf("window.loadModelFile", start);
  assert.ok(start >= 0 && end > start, 'bloco de recuperação automática do endpoint não encontrado');
  const source = html.slice(start, end);
  assert.ok(source.includes("setInputValueIfPresent('wonder3dUrl',url)"), 'endpoint salvo não usa setter tolerante a campos ausentes');
  assert.ok(!source.includes("getElementById('wonder3dUrl').value=url"), 'a inicialização ainda grava diretamente em campo removido');
});

test('não há atribuições diretas de value a elementos inexistentes na interface', () => {
  const ids = new Set([...html.matchAll(/\\bid=["']([^"']+)["']/g)].map(m => m[1]));
  const writes = [...html.matchAll(/document\\.getElementById\\((['"])([^'"]+)\\1\\)\\.value\\s*=/g)];
  const missing = writes.map(m => m[2]).filter(id => !ids.has(id));
  assert.deepEqual(missing, [], 'atribuições diretas em campos ausentes: ' + missing.join(', '));
});
test('callbacks legados usam escrita protegida para campos removidos', () => {
  for (const id of ['wonder3dUrl','geminiApiKey','photoWidthCalc','photoDepthCalc','drawingWidthCalc','drawingDepthCalc','photoPartColor','backendApiToken']) {
    assert.ok(html.includes("setInputValueIfPresent('"+id+"'"), 'setter protegido ausente para '+id);
  }
});

test('startup skips legacy backend URL field when it was removed from the UI', () => {
  const start = html.indexOf("(()=>{const input=document.getElementById('reconstructionUrl')");
  const end = html.indexOf("})();", start) + 5;
  assert.ok(start >= 0 && end > start, 'initializer for legacy backend URL not found');
  const source = html.slice(start, end);
  assert.ok(source.includes('if(!input)return;'), 'initializer does not exit when the legacy field is absent');
  assert.ok(source.indexOf('if(!input)return;') < source.indexOf('input.value='), 'field is accessed before the null guard');
});

test('listeners diretos não são registrados em elementos ausentes do HTML', () => {
  const ids = new Set([...html.matchAll(/\\bid=["']([^"']+)["']/g)].map(m => m[1]));
  const calls = [...html.matchAll(/document\\.getElementById\\((['"])([^'"]+)\\1\\)\\.addEventListener/g)];
  const missing = calls.map(m => m[2]).filter(id => !ids.has(id));
  assert.deepEqual(missing, [], 'addEventListener em elementos ausentes: ' + missing.join(', '));
});
test('listener do controle de camadas G-code é opcional quando a tela foi removida', () => {
  assert.ok(html.includes("document.getElementById('gcodeLayerRange')?.addEventListener('input',renderGcodePreview)"));
});

test('chaveamento de cores nunca reduz consumo, custo ou tempo estimados', () => {
  const start = html.indexOf('function calculateProjectEstimate');
  const end = html.indexOf('function estimateProjectCost', start);
  const source = html.slice(start, end);
  assert.ok(source.includes('colorSwitch?1.12:1'));
  assert.ok(source.includes('grams=volumeMm3/1000*density*0.28*colorFactor'));
  assert.ok(source.includes('cost=grams/1000*price'));
  assert.ok(source.includes('hours=volumeMm3*0.28*colorFactor/36000*TIME_CALIBRATION_FACTOR'));
});
test('exclusão, duplicação e manutenção da peça selecionada recalculam a estimativa', () => {
  for (const fn of ['window.deleteSelectedPart','window.duplicateSelectedPart','window.deleteAllButSelected']) {
    const start=html.indexOf(fn);
    assert.ok(start>=0, fn+' ausente');
    const source=html.slice(start, start+2200);
    assert.ok(source.includes('estimateProjectCost()') || source.includes('refreshSize()'), fn+' não atualiza a estimativa');
  }
  assert.ok(html.includes('copy=source.clone(true)'), 'duplicação profunda da peça ausente');
  assert.ok(html.includes('source.parent.add(copy)'), 'cópia não é adicionada à mesma hierarquia da mesa');
});
test('alterações de escala atualizam novamente os indicadores do projeto', () => {
  const start=html.indexOf('function refreshSize()'), end=html.indexOf('function updateObjectPicker',start);
  assert.ok(html.slice(start,end).includes('estimateProjectCost()'), 'refreshSize não dispara recálculo');
});
test('tempo estimado aplica fator de calibração explícito de três vezes', () => {
  assert.ok(html.includes('const TIME_CALIBRATION_FACTOR=3'));
});

test('estimativa pura garante aumento de 12% ao ativar troca de cores e não altera o preço unitário', () => {
  const start=html.indexOf('function calculateProjectEstimate');
  const end=html.indexOf('function estimateProjectCost',start);
  assert.ok(start>=0&&end>start,'função pura de cálculo não encontrada');
  const calculate=vm.runInNewContext('('+html.slice(start,end).trim().replace(/;$/,'')+')');
  const normal=calculate(100000,1.27,80,false),multi=calculate(100000,1.27,80,true);
  assert.ok(multi.grams>normal.grams);
  assert.ok(multi.cost>normal.cost);
  assert.ok(multi.hours>normal.hours);
  assert.ok(Math.abs(multi.grams/normal.grams-1.12)<1e-9);
  assert.ok(Math.abs(multi.cost/normal.cost-1.12)<1e-9);
  assert.ok(Math.abs(multi.hours/normal.hours-1.12)<1e-9);
});
test('estimativa soma cada malha individualmente e usa a densidade e preço selecionados', () => {
  const start=html.indexOf('function estimateProjectCost'),end=html.indexOf('costPrice.addEventListener',start);
  const source=html.slice(start,end);
  assert.ok(source.includes('for(const mesh of meshes(root))'), 'cálculo não percorre todas as malhas da raiz do projeto');
  assert.ok(source.includes('volumeMm3+=Math.abs(meshVolumeMm3)'), 'volume de cada malha não é somado');
  assert.ok(source.includes('calculateProjectEstimate(volumeMm3,density,price,costColorSwitch.checked)'), 'valores ativos do material/preço/chaveamento não são usados');
});

test('callbacks de conversão 3MF não quebram quando o status Wonder3D foi removido', () => {
  assert.ok(html.includes("function getWonder3dStatusElement()"), 'helper de status tolerante a interface antiga ausente');
  assert.ok(html.includes("document.getElementById('wonder3dStatus')||document.getElementById('modelInfo')"), 'fallback para o painel de modelo ausente');
  assert.ok(html.includes("||{set textContent(value){}}"), 'fallback final sem elemento DOM ausente');
  for (const callback of ['window.onLarge3mfUploadStarted','window.onLarge3mfUploadProgress','window.onLarge3mfJobQueued','window.onLarge3mfError']) {
    const start=html.indexOf(callback);
    assert.ok(start>=0, callback+' ausente');
    const source=html.slice(start, start+1400);
    assert.ok(source.includes('getWonder3dStatusElement()'), callback+' ainda depende do elemento removido');
    assert.ok(!source.includes("document.getElementById('wonder3dStatus').textContent"), callback+' ainda grava diretamente em elemento nulo');
  }
});
