// Volume de malhas trianguladas em coordenadas locais.
// A transformação linear (escala) é aplicada pelo determinante; translação e rotação
// não alteram volume e, portanto, não devem afetar o consumo de filamento.
export function estimateTriangleMeshVolumeMm3(positions, indices = null, linearDeterminant = 1) {
  if (!positions || positions.length < 9) return 0;
  if (!Number.isFinite(linearDeterminant) || linearDeterminant === 0) {
    throw new RangeError('Transformação de escala inválida para cálculo de volume.');
  }
  const count = indices ? indices.length : positions.length / 3;
  if (count < 3 || count % 3 !== 0) {
    throw new RangeError('A malha precisa conter triângulos completos.');
  }
  const read = (i) => {
    const offset = (indices ? indices[i] : i) * 3;
    return [positions[offset], positions[offset + 1], positions[offset + 2]];
  };
  const origin = read(0);
  let signed = 0;
  for (let i = 0; i < count; i += 3) {
    const a = read(i), b = read(i + 1), c = read(i + 2);
    const ax = a[0] - origin[0], ay = a[1] - origin[1], az = a[2] - origin[2];
    const bx = b[0] - origin[0], by = b[1] - origin[1], bz = b[2] - origin[2];
    const cx = c[0] - origin[0], cy = c[1] - origin[1], cz = c[2] - origin[2];
    signed += (ax * (by * cz - bz * cy) +
      ay * (bz * cx - bx * cz) +
      az * (bx * cy - by * cx)) / 6;
  }
  return Math.abs(signed) * Math.abs(linearDeterminant);
}
