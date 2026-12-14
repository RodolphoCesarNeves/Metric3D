// Calibração empírica baseada na caixa de medicamentos (Medbox), impressa na Flashforge AD5X.
// Âncora física confirmada pelo usuário: PETG, 420 g e 10 h.
// Volume total de malha medido no conjunto de referência: 619847.6049 mm³.
// Configuração de referência registrada: camada 0,20 mm, 2 paredes, 15% de preenchimento, 6 placas.
// A estimativa proporcional não substitui o peso/tempo reais do G-code do slicer.
export const MEDBOX_REFERENCE = Object.freeze({
  meshVolumeMm3: 619847.6048637214,
  filamentGrams: 420,
  printTimeSeconds: 10 * 60 * 60,
  densityGPerCm3: 1.27,
  filamentDiameterMm: 1.75,
  layerHeightMm: 0.20,
  printer: 'Flashforge AD5X',
  material: 'PETG',
  plateCount: 6,
  wallLoops: 2,
  infillPercent: 15
});

export function estimateFromMedboxCalibration({
  meshVolumeMm3,
  densityGPerCm3 = MEDBOX_REFERENCE.densityGPerCm3,
  filamentDiameterMm = MEDBOX_REFERENCE.filamentDiameterMm,
  pricePerKg = 0,
  layerHeightMm = MEDBOX_REFERENCE.layerHeightMm
}) {
  if (!Number.isFinite(meshVolumeMm3) || meshVolumeMm3 <= 0) {
    throw new RangeError('Volume geométrico inválido para calibração.');
  }
  if (!Number.isFinite(densityGPerCm3) || densityGPerCm3 <= 0) {
    throw new RangeError('Densidade do filamento inválida.');
  }
  if (!Number.isFinite(filamentDiameterMm) || filamentDiameterMm <= 0) {
    throw new RangeError('Diâmetro do filamento inválido.');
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
  // Converte massa em comprimento usando densidade e seção circular do filamento.
  const filamentVolumeMm3 = grams / densityGPerCm3 * 1000;
  const filamentLengthMm = filamentVolumeMm3 /
    (Math.PI * (filamentDiameterMm / 2) ** 2);
  // Tempo ajustado pelo volume e pela altura de camada, como aproximação empírica.
  const printTimeSeconds = MEDBOX_REFERENCE.printTimeSeconds * volumeRatio *
    (MEDBOX_REFERENCE.layerHeightMm / layerHeightMm);
  const cost = grams / 1000 * pricePerKg;
  return {
    grams,
    filamentLengthMm,
    printTimeSeconds,
    cost,
    volumeRatio,
    source: 'medbox-volume-calibration',
    reference: MEDBOX_REFERENCE
  };
}
