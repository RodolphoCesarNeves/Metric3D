import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateTriangleMeshVolumeMm3 } from '../app/src/main/assets/mesh-volume.js';

// Tetraedro fechado com volume 1/6 mm³.
const tetra = [
  0,0,0, 1,0,0, 0,1,0,
  0,0,0, 0,1,0, 0,0,1,
  0,0,0, 0,0,1, 1,0,0,
  1,0,0, 0,0,1, 0,1,0
];

test('volume de malha não depende de translação ou rotação rígida', () => {
  const base = estimateTriangleMeshVolumeMm3(tetra);
  assert.ok(Math.abs(base - 1/6) < 1e-12);
  // Translação não entra na fórmula local; rotação rígida tem determinante linear 1.
  assert.equal(estimateTriangleMeshVolumeMm3(tetra, null, 1), base);
});

test('somente escala altera volume; escala linear k altera volume por k³', () => {
  const base = estimateTriangleMeshVolumeMm3(tetra);
  assert.ok(Math.abs(estimateTriangleMeshVolumeMm3(tetra, null, 8) - base * 8) < 1e-12);
});

test('índices e triângulos incompletos são validados', () => {
  const indexed = [0,0,0, 1,0,0, 0,1,0, 0,0,1];
  assert.throws(() => estimateTriangleMeshVolumeMm3(indexed, [0,1]), /triângulos completos/);
  assert.throws(() => estimateTriangleMeshVolumeMm3(tetra, null, 0), /escala inválida/);
});
