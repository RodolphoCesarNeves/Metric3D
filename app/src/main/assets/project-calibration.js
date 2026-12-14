// Calibração empírica inicial baseada no projeto Medbox (6 placas), informado pelo usuário.
// Referência provisória: PLA, AD5X, camada 0,20 mm, 2 paredes, 15% infill.
// Volume total de malha medido nos 3MF antes/depois do fatiamento: 619847.6049 mm³.
// Valores de referência solicitados pelo usuário: 350 g e 10 h.
// Esta é uma estimativa por volume, não substitui o G-code real do slicer.
export const MEDBOX_REFERENCE = Object.freeze({
  meshVolumeMm3: 619847.6048637214,
  filamentGrams: 350,
  printTimeSeconds: 10 * 60 * 60,
  densityGPerCm3: 1.24,
  layerHeightMm: 0.20,
  printer: 'Flashforge AD5X',
  material: 'PLA',
  plateCount: 6,
  wallLoops: 2,
  infillPercent: 15
});

export function estimateFromMedboxCalibration({
  meshVolumeMm3,
  densityGPerCm3 = MEDBOX_REFERENCE.densityGPerCm3,
  pricePerKg = 0,
  layerHeightMm = MEDBOX_REFERENCE.layerHeightMm
}) {
  if (!Number.isFinite(meshVolumeMm3) || meshVolumeMm3 <= 0) {
    throw new RangeError('Volume geométrico inválido para calibração.');
  }
  if (!Number.isFinite(densityGPerCm3) || densityGPerCm3 <= 0) {
    throw new RangeError('Densidade do filamento inválida.');
  }
  if (!Number.isFinite(pricePerKg) || pricePerKg < 0) {
    throw new RangeError('Preço por kg inválido.');
  }
  if (!Number.isFinite(layerHeightMm) || layerHeightMm <= 0) {
    throw new RangeError('Altura de camada inválida.');
  }
  const volumeRatio = meshVolumeMm3 / MEDBOX_REFERENCE.meshVolumeMm3;
  const grams = MEDBOX_REFERENCE.filamentGrams * volumeRatio *
    (densityGPerCm3 / MEDBOX_REFERENCE.densityGPerCm3);
  // Tempo ajustado pelo volume e pela altura de camada, como aproximação.
  const printTimeSeconds = MEDBOX_REFERENCE.printTimeSeconds * volumeRatio *
    (MEDBOX_REFERENCE.layerHeightMm / layerHeightMm);
  const cost = grams / 1000 * pricePerKg;
  return {
    grams,
    printTimeSeconds,
    cost,
    volumeRatio,
    source: 'medbox-volume-calibration',
    reference: MEDBOX_REFERENCE
  };
}
