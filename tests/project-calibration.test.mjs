import test from 'node:test';
import assert from 'node:assert/strict';
import { MEDBOX_REFERENCE, estimateFromMedboxCalibration } from '../app/src/main/assets/project-calibration.js';

test('caixa de referência reproduz 420 g e 10 h em PETG', () => {
  const result = estimateFromMedboxCalibration({
    meshVolumeMm3: MEDBOX_REFERENCE.meshVolumeMm3,
    densityGPerCm3: 1.27,
    pricePerKg: 55
  });
  assert.equal(MEDBOX_REFERENCE.material, 'PETG');
  assert.ok(Math.abs(result.grams - 420) < 1e-9);
  assert.equal(result.printTimeSeconds, 36000);
  assert.ok(Math.abs(result.cost - 23.10) < 1e-9);
  const expectedLength = (420 / 1.27 * 1000) / (Math.PI * (1.75 / 2) ** 2);
  assert.ok(Math.abs(result.filamentLengthMm - expectedLength) < 1e-9);
});

test('calibração escala proporcionalmente pelo volume e converte densidade', () => {
  const base = estimateFromMedboxCalibration({meshVolumeMm3:MEDBOX_REFERENCE.meshVolumeMm3});
  const half = estimateFromMedboxCalibration({meshVolumeMm3:MEDBOX_REFERENCE.meshVolumeMm3 / 2});
  const double = estimateFromMedboxCalibration({meshVolumeMm3:MEDBOX_REFERENCE.meshVolumeMm3 * 2});
  const pla = estimateFromMedboxCalibration({
    meshVolumeMm3:MEDBOX_REFERENCE.meshVolumeMm3,
    densityGPerCm3:1.24
  });
  assert.equal(half.grams, base.grams / 2);
  assert.equal(half.printTimeSeconds, base.printTimeSeconds / 2);
  assert.equal(half.filamentLengthMm, base.filamentLengthMm / 2);
  assert.equal(double.grams, base.grams * 2);
  assert.equal(double.printTimeSeconds, base.printTimeSeconds * 2);
  assert.ok(pla.grams < base.grams);
});

test('calibração ajusta tempo pela camada e rejeita parâmetros inválidos', () => {
  const base = estimateFromMedboxCalibration({meshVolumeMm3:MEDBOX_REFERENCE.meshVolumeMm3});
  const thinner = estimateFromMedboxCalibration({
    meshVolumeMm3:MEDBOX_REFERENCE.meshVolumeMm3,
    layerHeightMm:0.1
  });
  assert.equal(thinner.printTimeSeconds, base.printTimeSeconds * 2);
  assert.throws(()=>estimateFromMedboxCalibration({meshVolumeMm3:0}),/Volume geométrico inválido/);
  assert.throws(()=>estimateFromMedboxCalibration({meshVolumeMm3:1,densityGPerCm3:0}),/Densidade/);
  assert.throws(()=>estimateFromMedboxCalibration({meshVolumeMm3:1,filamentDiameterMm:0}),/Diâmetro/);
  assert.throws(()=>estimateFromMedboxCalibration({meshVolumeMm3:1,pricePerKg:-1}),/Preço/);
});
