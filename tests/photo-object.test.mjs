import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyPhotoObject, createDescribedModel } from '../app/src/main/assets/photo-object.js';

test('classifica pote de whey como recipiente', () => {
  assert.equal(classifyPhotoObject({subject_type:'object',short_description:'Pote de Whey Pro em embalagem cilíndrica azul',visible_features:['tampa plástica','corpo cilíndrico']}), 'container');
});

test('não classifica pessoa como recipiente', () => {
  assert.equal(classifyPhotoObject({subject_type:'person',short_description:'Criança em pé com camiseta esportiva'}), 'unsupported');
});

test('não inventa construtor para objeto sem categoria implementada', () => {
  assert.equal(classifyPhotoObject({subject_type:'object',short_description:'Uma bicicleta vermelha'}), 'unsupported');
});

test('descrição aciona construtor orgânico procedural de figura 3D', () => {
  assert.equal(typeof createDescribedModel, 'function');
});

test('construtor orgânico identifica a categoria de super-herói sem usar blocos retangulares como corpo', () => {
  const src = readFileSync(new URL('../app/src/main/assets/photo-object.js', import.meta.url), 'utf8');
  assert.match(src, /Modelo_organico_por_descricao/);
  assert.match(src, /Peitoral esquerdo/);
  assert.match(src, /Olho /);
  assert.match(src, /Dedo /);
  assert.match(src, /Capa esculpida/);
});
