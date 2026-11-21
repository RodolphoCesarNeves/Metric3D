import test from 'node:test';
import assert from 'node:assert/strict';
import {parseGcodePreview, parseDurationSeconds, formatDuration} from '../app/src/main/assets/gcode-preview.js';

test('parse OrcaSlicer metadata and toolpath layers', () => {
  const gcode = `; estimated printing time (normal mode) = 1h 2m 3s\n; filament used [g] = 12.50\n; filament used [mm] = 4100.00\n; total layer number: 2\nG90\nM82\nG1 X0 Y0 Z0.2 F1200\nG1 X10 Y0 E1\n;LAYER_CHANGE\nG1 Z0.4\nG1 X10 Y10 E2\n`;
  const parsed = parseGcodePreview(gcode);
  assert.equal(parsed.printTimeSeconds, 3723);
  assert.equal(parsed.filamentGrams, 12.5);
  assert.equal(parsed.filamentMm, 4100);
  assert.equal(parsed.layerCount, 2);
  assert.equal(parsed.layers.length, 2);
  assert.equal(parsed.segmentCount, 2);
  assert.deepEqual(parsed.bounds, {minX: 0, minY: 0, maxX: 10, maxY: 10});
});

test('parse relative movement and duration formats', () => {
  const parsed = parseGcodePreview('G91\nG1 X2 Y3 E1\nG1 X2 Y0 E2\n');
  assert.equal(parsed.segmentCount, 2);
  assert.deepEqual(parsed.bounds, {minX: 0, minY: 0, maxX: 4, maxY: 3});
  assert.equal(parseDurationSeconds('00:02:30'), 150);
  assert.equal(formatDuration(3723), '1 h 2 min');
});


test('identifica ferramentas T0-T3, extrusão por ferramenta e altura Z para vista inclinada', () => {
  const gcode = `G90\nM82\nG1 X0 Y0 Z0.2 F1200\nT0\nG1 X10 Y0 E1\nT1\nG1 X10 Y10 E2\n;LAYER_CHANGE\nG1 Z0.4\nT3\nG1 X0 Y10 E3\n`;
  const parsed = parseGcodePreview(gcode);
  assert.deepEqual(parsed.toolUsage, {0: 1, 1: 1, 3: 1});
  assert.equal(parsed.totalExtrusionMm, 3);
  assert.equal(parsed.layers[0][0][5], 0.2);
  assert.equal(parsed.layers[0][0][6], 0);
  assert.equal(parsed.layers[0][1][6], 1);
  assert.equal(parsed.layers[1][0][6], 3);
});
