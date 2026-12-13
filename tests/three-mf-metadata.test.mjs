import test from 'node:test';
import assert from 'node:assert/strict';
import { parse3MFProjectMetadataEntries, parse3MFProjectMetadata } from '../app/src/main/assets/three-mf-metadata.js';
const strToU8 = value => new TextEncoder().encode(value);

function fixture(settings = {}, plates = []) {
  const files = {
    '3D/3dmodel.model': strToU8('<?xml version="1.0"?><model><metadata name="Application">OrcaSlicer</metadata></model>'),
    'Metadata/project_settings.config': strToU8(JSON.stringify(settings)),
  };
  for (const [index, plate] of plates.entries()) {
    files[`Metadata/plate_${index + 1}.json`] = strToU8(JSON.stringify(plate));
  }
  return files;
}

test('reads project profiles, filament slots and multi-plate layout without inventing slice totals', () => {
  const parsed = parse3MFProjectMetadataEntries(fixture({
    printer_model: 'Flashforge AD5X',
    printer_settings_id: 'AD5X 0.4 nozzle',
    print_settings_id: '0.20mm Standard',
    layer_height: '0.2',
    initial_layer_print_height: '0.25',
    nozzle_diameter: ['0.4'],
    sparse_infill_density: '15%',
    wall_loops: '2',
    enable_support: '0',
    prime_tower_enable: '1',
    filament_type: ['PETG', 'PLA'],
    filament_vendor: ['Flashforge', 'Generic'],
    filament_density: ['1.27', '1.24'],
    filament_cost: ['30', '55'],
    filament_colour: ['#FF0000', '#00FF00'],
  }, [
    { bbox_objects: [{ name: 'Top', id: 225, area: 5436.9, layer_height: 0.25 }], first_layer_time: 298.48, nozzle_diameter: 0.4, filament_ids: [0], filament_colors: ['#FF0000'] },
    { bbox_objects: [{ name: 'Bucket', id: 84, area: 10872.6, layer_height: 0.25 }], first_layer_time: 749.7, nozzle_diameter: 0.4, filament_ids: [1], filament_colors: ['#00FF00'] },
  ]));
  assert.equal(parsed.application, 'OrcaSlicer');
  assert.equal(parsed.plateCount, 2);
  assert.deepEqual(parsed.plates.map(p => p.objects[0].name), ['Top', 'Bucket']);
  assert.deepEqual(parsed.plates.map(p => p.firstLayerTimeSeconds), [298.48, 749.7]);
  assert.equal(parsed.profile.printerModel, 'Flashforge AD5X');
  assert.equal(parsed.profile.infillPercent, 15);
  assert.equal(parsed.profile.purgeTowerEnabled, '1');
  assert.equal(parsed.filaments.length, 2);
  assert.equal(parsed.filaments[0].densityGcm3, 1.27);
  assert.equal(parsed.filaments[0].pricePerKg, 30);
  assert.equal(parsed.sliced, false);
  assert.equal(parsed.printTimeSeconds, null);
  assert.equal(parsed.filamentGrams, null);
});

test('handles projects without slicer settings or plate previews', () => {
  const parsed = parse3MFProjectMetadataEntries(fixture());
  assert.equal(parsed.plateCount, 0);
  assert.deepEqual(parsed.filaments, []);
  assert.equal(parsed.profile.layerHeightMm, null);
  assert.equal(parsed.printTimeSeconds, null);
});

test('rejects invalid ZIP data and packages without the 3MF model document', () => {
  assert.throws(() => parse3MFProjectMetadata(new Uint8Array([1, 2, 3]).buffer, () => { throw new Error('bad zip'); }), /Pacote 3MF inválido/);
  assert.throws(() => parse3MFProjectMetadataEntries({ 'Metadata/project_settings.config': strToU8('{}') }), /sem 3D\/3dmodel\.model/);
});
