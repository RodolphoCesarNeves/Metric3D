import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../app/src/main/assets/index.html', import.meta.url), 'utf8');

test('scripts principais do WebView mantêm sintaxe JavaScript válida', () => {
  const regular = html.match(/<script>([\\s\\S]*?)<\\/script>/)?.[1];
  const module = html.match(/<script type="module">([\\s\\S]*?)<\\/script>/)?.[1];
  assert.ok(regular && module);
  assert.doesNotThrow(() => new vm.Script(regular));
  assert.doesNotThrow(() => new vm.Script(module.replace(/^\\s*import\\s+.*?;\\s*$/gm, '')));
});

test('remove integralmente as sessões antigas de criação, montagem e fatiamento', () => {
  assert.doesNotMatch(html, /2\\. Estúdio de criação 3D|5\\. Guia de montagem em PDF|6\\. Preparar e fatiar para AD5X/);
  assert.doesNotMatch(html, /Gerar guia de montagem PDF|Fatiar modelo editado|Gerar malha 3D com Kaggle|Selecionar encoder \\.onnx/);
});

test('nova sessão 3 apresenta controles de material, preço, troca de cores e resultados', () => {
  assert.match(html, /3\\. Custo e consumo estimado do projeto/);
  for (const id of ['costMaterial','costPrice','costColorSwitch','costTime','costFilament','costTotal']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /parseBrlPrice/);
  assert.match(html, /toLocaleString\\('pt-BR',\\{style:'currency',currency:'BRL'\\}\\)/);
  assert.match(html, /estimateProjectCost\\(\\)/);
});

test('estimativa recalcula após importar modelo e alterar material, preço ou chaveamento', () => {
  assert.match(html, /updateObjectPicker\\(\\);captureOriginalArrangement\\(\\);refreshSize\\(\\);estimateProjectCost\\(\\)/);
  assert.match(html, /costMaterial\\.addEventListener\\('change',estimateProjectCost\\)/);
  assert.match(html, /costColorSwitch\\.addEventListener\\('change',estimateProjectCost\\)/);
  assert.match(html, /costPrice\\.addEventListener\\('input'/);
  assert.match(html, /volumeMm3/);
  assert.match(html, /Estimativa geométrica aproximada/);
});
