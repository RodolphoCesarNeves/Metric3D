import test from 'node:test';
import assert from 'node:assert/strict';
import { MEDBOX_REFERENCE, estimateFromMedboxCalibration } from '../app/src/main/assets/project-calibration.js';

test('caixa de medicamentos corresponde à âncora de 350 g e 10 h em PLA', () => {
  const result = estimateFromMedboxCalibration({
    meshVolumeMm3: MEDBOX_REFERENCE.meshVolumeMm3,
    densityGPerCm3: 1.24,
    pricePerKg: 55
  });
  assert.ok(Math.abs(result.grams - 350) < 1e-9);
  assert.equal(result.printTimeSeconds, 36000);
  assert.ok(Math.abs(result.cost - 19.25) < 1e-9);
});

test('calibração escala proporcionalmente pelo volume e ajusta a densidade', () => {
  const base = estimateFromMedboxCalibration({meshVolumeMm3:MEDBOX_REFERENCE.meshVolumeMm3});
  const double = estimateFromMedboxCalibration({meshVolumeMm3:MEDBOX_REFERENCE.meshVolumeMm3*2,densityGPerCm3:1.24});
  const petg = estimateFromMedboxCalibration({meshVolumeMm3:MEDBOX_REFERENCE.meshVolumeMm3,densityGPerCm3:1.27});
  assert.equal(double.grams, base.grams*2);
  assert.equal(double.printTimeSeconds, base.printTimeSeconds*2);
  assert.ok(petg.grams > base.grams);
});

test('calibração ajusta o tempo pela altura de camada e rejeita parâmetros inválidos', () => {
  const base = estimateFromMedboxCalibration({meshVolumeMm3:MEDBOX_REFERENCE.meshVolumeMm3});
  const thinner = estimateFromMedboxCalibration({meshVolumeMm3:MEDBOX_REFERENCE.meshVolumeMm3,layerHeightMm:0.1});
  assert.equal(thinner.printTimeSeconds, base.printTimeSeconds*2);
  assert.throws(()=>estimateFromMedboxCalibration({meshVolumeMm3:0}),/Volume geométrico inválido/);
  assert.throws(()=>estimateFromMedboxCalibration({meshVolumeMm3:1,densityGPerCm3:0}),/Densidade/);
  assert.throws(()=>estimateFromMedboxCalibration({meshVolumeMm3:1,pricePerKg:-1}),/Preço/);
});
