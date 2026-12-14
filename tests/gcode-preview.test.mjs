import test from 'node:test';
import assert from 'node:assert/strict';
import {parseGcodePreview, parseDurationSeconds, formatDuration, estimateFilamentCost} from '../app/src/main/assets/gcode-preview.js';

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
  const gcode = `G90\nM82\nG1 X0 Y0 Z0.2 F1200\nT0\nG1 X10 Y0 E1\nT1\nG1 X10 Y10 E1\n;LAYER_CHANGE\nG1 Z0.4\nT3\nG1 X0 Y10 E1\n`;
  const parsed = parseGcodePreview(gcode);
  assert.deepEqual(parsed.toolUsage, {0: 1, 1: 1, 3: 1});
  assert.equal(parsed.totalExtrusionMm, 3);
  assert.equal(parsed.layers[0][0][5], 0.2);
  assert.equal(parsed.layers[0][0][6], 0);
  assert.equal(parsed.layers[0][1][6], 1);
  assert.equal(parsed.layers[1][0][6], 3);
});


test('estimates filament mass from length using selected diameter and density', () => {
  const result = estimateFilamentCost({ filamentMm: 1000, density: 1.24, diameterMm: 1.75, pricePerKg: 100 });
  const expected = Math.PI * (1.75 / 2) ** 2 * 1.24;
  assert.equal(result.source, 'length');
  assert.ok(Math.abs(result.grams - expected) < 1e-10);
  assert.ok(Math.abs(result.cost - expected / 10) < 1e-10);
});

test('prefers slicer mass, then applies configurable waste before calculating cost', () => {

  const result = estimateFilamentCost({ filamentGrams: 20, filamentMm: 9000, pricePerKg: 80, wastePercent: 10 });
  assert.equal(result.source, 'slicer');
  assert.equal(result.grams, 22);
  assert.equal(result.wasteGrams, 2);
  assert.equal(result.cost, 1.76);
});

test('returns unavailable when G-code has no material metadata or extrusion length', () => {

  assert.deepEqual(estimateFilamentCost({ pricePerKg: 90 }), {
    source: 'unavailable', baseGrams: null, wasteGrams: null, grams: null, kilograms: null, cost: null,
  });
});

test('rejects invalid filament estimation parameters instead of showing misleading costs', async () => {

  assert.throws(() => estimateFilamentCost({ filamentMm: 100, density: 0 }), /density/);
  assert.throws(() => estimateFilamentCost({ filamentMm: 100, diameterMm: -1 }), /diameter/);
  assert.throws(() => estimateFilamentCost({ filamentGrams: -1 }), /cannot be negative/);
  assert.throws(() => estimateFilamentCost({ filamentMm: 100, wastePercent: 501 }), /between 0 and 500/);
});

test('tracks independent absolute E coordinates after switching extruders', () => {
  const gcode = 'G90\nM82\nT0\nG1 X10 E10\nT1\nG1 X20 E5\nT0\nG1 X30 E11\nT1\nG1 X30 Y10 E7\n';
  const parsed = parseGcodePreview(gcode);
  assert.deepEqual(parsed.toolUsage, {0: 11, 1: 7});
  assert.equal(parsed.totalExtrusionMm, 18);
});

test('resets XYZ and active extruder coordinates with G92 without drawing a false travel segment', () => {
  const parsed = parseGcodePreview('G90\nM82\nG1 X10 Y10 Z0.2 E5\nG92 X0 Y0 E0\nG1 X5 Y5 E2\n');
  assert.equal(parsed.segmentCount, 2);
  assert.deepEqual(parsed.bounds, { minX: 0, minY: 0, maxX: 15, maxY: 15 });
  assert.equal(parsed.totalExtrusionMm, 7);
  assert.deepEqual(parsed.toolUsage, { 0: 7 });
});

test('converts inch-mode XYZ and E distances to millimeters', () => {
  const parsed = parseGcodePreview('G20\nG90\nM82\nG1 X1 Y0 Z0.2 E1\nG1 X2 E2\n');
  assert.deepEqual(parsed.bounds, { minX: 0, minY: 0, maxX: 50.8, maxY: 0 });
  assert.ok(Math.abs(parsed.totalExtrusionMm - 50.8) < 1e-10);
  assert.equal(parsed.layers[0][0][5], 5.08);
});

test('rounds duration before splitting hours, minutes and seconds', () => {
  assert.equal(formatDuration(3599.9), '1 h 0 min');
  assert.equal(formatDuration(59.9), '1 min 0 s');
});

test('marks G-code preview truncated only when additional drawable segments are omitted', () => {
  const gcode = 'G90\nG1 X10 Y0\nG1 X20 Y0\n';
  assert.equal(parseGcodePreview(gcode, 2).truncated, false);
  const limited = parseGcodePreview(gcode, 1);
  assert.equal(limited.truncated, true);
  assert.equal(limited.segmentCount, 1);
});

test('tracks relative extrusion independently for each tool and excludes retractions', () => {
  const parsed = parseGcodePreview('G90\nM83\nT0\nG1 X10 E2\nG1 X11 E-1\nT1\nG1 X20 E3\nT0\nG1 X30 E1\n');
  assert.deepEqual(parsed.toolUsage, { 0: 3, 1: 3 });
  assert.equal(parsed.totalExtrusionMm, 6);
});

test('rejects invalid preview segment limits and accepts zero as a disabled preview', () => {
  for (const limit of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => parseGcodePreview('G1 X1', limit), /maxSegments/);
  }
  const parsed = parseGcodePreview('G1 X1 Y1', 0);
  assert.equal(parsed.segmentCount, 0);
  assert.equal(parsed.truncated, true);
});

test('duration parser does not extract misleading numbers from arbitrary text', () => {
  assert.equal(parseDurationSeconds('120'), 120);
  assert.equal(parseDurationSeconds('about 120 seconds later'), null);
  assert.equal(parseDurationSeconds('not available'), null);
});

test('interpolates clockwise and counterclockwise G2/G3 arcs into preview segments', () => {
  const ccw = parseGcodePreview('G90\nM83\nG1 X10 Y0\nG3 X0 Y10 I-10 J0 E2\n');
  assert.ok(ccw.segmentCount > 10, JSON.stringify(ccw));
  assert.equal(ccw.totalExtrusionMm, 2);
  assert.deepEqual(ccw.bounds, { minX: 0, minY: 0, maxX: 10, maxY: 10 });
  const lastCcw = ccw.layers[0].at(-1);
  assert.ok(Math.abs(lastCcw[2]) < 1e-8);
  assert.ok(Math.abs(lastCcw[3] - 10) < 1e-8);

  const cw = parseGcodePreview('G90\nG1 X10 Y0\nG2 X0 Y-10 I-10 J0\n');
  assert.ok(cw.segmentCount > 10);
  assert.deepEqual(cw.bounds, { minX: 0, minY: -10, maxX: 10, maxY: 0 });
  const lastCw = cw.layers[0].at(-1);
  assert.ok(Math.abs(lastCw[2]) < 1e-8);
  assert.ok(Math.abs(lastCw[3] + 10) < 1e-8);
});

test('supports radius-defined G2/G3 arcs and applies preview segment limits to generated chords', () => {
  const arc = parseGcodePreview('G90\nG1 X10 Y0\nG3 X0 Y10 R10\n');
  assert.ok(arc.segmentCount > 2, JSON.stringify(arc));
  assert.ok(Math.abs(arc.layers[0].at(-1)[2]) < 1e-8);
  assert.ok(Math.abs(arc.layers[0].at(-1)[3] - 10) < 1e-8);

  const limited = parseGcodePreview('G90\nG1 X10 Y0\nG3 X0 Y10 I-10 J0\n', 5);
  assert.equal(limited.segmentCount, 5);
  assert.equal(limited.truncated, true);
});

test('interpolates Z progressively along helical G2/G3 arcs', () => {
  const parsed = parseGcodePreview('G90\nG1 X10 Y0 Z0.2\nG3 X0 Y10 Z0.4 I-10 J0 E2\n');
  const arcSegments = parsed.layers.at(-1);
  assert.ok(arcSegments.length > 10, JSON.stringify(parsed));
  assert.ok(arcSegments[0][5] > 0.2);
  assert.ok(arcSegments[0][5] < 0.4);
  assert.ok(Math.abs(arcSegments.at(-1)[5] - 0.4) < 1e-10);
  assert.ok(arcSegments.every(segment => segment[5] >= 0.2 && segment[5] <= 0.4));
});

test('renders full-circle arcs with I/J offsets and keeps the endpoint at the start', () => {
  const parsed = parseGcodePreview('G90\nG1 X10 Y0\nG3 I-10 J0\n');
  assert.ok(parsed.segmentCount >= 36, JSON.stringify(parsed));
  assert.deepEqual(parsed.bounds, { minX: -10, minY: -10, maxX: 10, maxY: 10 });
  const last = parsed.layers[0].at(-1);
  assert.ok(Math.abs(last[2] - 10) < 1e-8);
  assert.ok(Math.abs(last[3]) < 1e-8);
});


test('accepts numbered G-code commands with trailing checksums', () => {
  const parsed = parseGcodePreview([
    'N1 G90*17',
    'N2 M82*23',
    'N3 G1 X0 Y0 Z0.2 F1200*91',
    'N4 G1 X10 Y0 E1*42',
    'N5 T1*7',
    'N6 G1 X10 Y10 E1*19',
  ].join('\n'));
  assert.equal(parsed.segmentCount, 2);
  assert.deepEqual(parsed.bounds, { minX: 0, minY: 0, maxX: 10, maxY: 10 });
  assert.equal(parsed.totalExtrusionMm, 2);
  assert.deepEqual(parsed.toolUsage, { 0: 1, 1: 1 });
});

test('accepts numbered layer markers and G92 coordinate resets', () => {
  const parsed = parseGcodePreview([
    'N1 G90*17',
    'N2 G1 X10 Y10 Z0.2*11',
    ';LAYER_CHANGE',
    'N3 G92 X0 Y0*23',
    'N4 G1 X5 Y5*19',
  ].join('\n'));
  assert.equal(parsed.segmentCount, 2);
  assert.deepEqual(parsed.bounds, { minX: 0, minY: 0, maxX: 15, maxY: 15 });
});


test('uses OrcaSlicer declared layer count when layer markers are absent', () => {
  const parsed = parseGcodePreview('; total layer number: 128\nG90\nG1 X0 Y0 Z0.2\nG1 X10 Y0 E1\n');
  assert.equal(parsed.layerCount, 128);
  assert.equal(parsed.layers.length, 1);
});
test('ignores unsafe OrcaSlicer layer counts without affecting parsed geometry', () => {
  const parsed = parseGcodePreview('; total layer number: 999999999999999999999999999999\nG90\nG1 X0 Y0 Z0.2\nG1 X10 Y0 E1\n');
  assert.equal(parsed.layerCount, 1);
  assert.equal(parsed.layers.length, 1);
  assert.equal(parsed.segmentCount, 1);
});


test('ignores unsafe filament metadata and implausibly large declared layer counts', () => {
  const parsed = parseGcodePreview([
    '; filament used [g] = 999999999999999999999999999999',
    '; filament used [mm] = 999999999999999999999999999999',
    '; total layer number: 900000000',
    'G90',
    'G1 X0 Y0 Z0.2',
    'G1 X10 Y0 E1',
  ].join('\n'));
  assert.equal(parsed.filamentGrams, null);
  assert.equal(parsed.filamentMm, null);
  assert.equal(parsed.layerCount, 1);
  assert.equal(parsed.segmentCount, 1);
});

test('rejects duration metadata that overflows safe integer precision', () => {
  assert.equal(parseDurationSeconds('999999999999999999999999 h'), null);
  assert.equal(parseDurationSeconds('999999999999999999999999999'), null);
  assert.equal(formatDuration(Number.MAX_VALUE), 'Não informado pelo OrcaSlicer');
});

test('soma estatísticas de filamento por canal quando o G-code não traz total agregado', () => {
  const parsed = parseGcodePreview([
    '; estimated printing time (normal mode) = 10h 6m',
    '; filament_used [g] = 88.0, 337.0',
    '; filament_used [mm] = 35000, 132000',
    'G90',
    'G1 X10 Y10 Z0.2',
  ].join('\n'));
  assert.equal(parsed.printTimeSeconds, 36360);
  assert.equal(parsed.filamentGrams, 425);
  assert.equal(parsed.filamentMm, 167000);
  assert.deepEqual(parsed.filamentGramsByTool, [88, 337]);
  assert.deepEqual(parsed.filamentMmByTool, [35000, 132000]);
});

test('prioriza total agregado do fatiador em vez de somar novamente canais', () => {
  const parsed = parseGcodePreview([
    '; total filament used [g] = 425.0',
    '; filament used [g] = 88.0, 337.0',
    '; total filament used [mm] = 167000',
    '; filament used [mm] = 35000, 132000',
  ].join('\n'));
  assert.equal(parsed.filamentGrams, 425);
  assert.equal(parsed.filamentMm, 167000);
  assert.deepEqual(parsed.filamentGramsByTool, [425]);
});
