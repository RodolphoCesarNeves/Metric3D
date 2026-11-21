/** AD5X Studio 2.8.0 - reconstruction pipeline contracts. */
export const PIPELINE_VERSION = '2.8.0';

export function validateImage(image) {
  if (!image || !Number.isFinite(image.naturalWidth) || !Number.isFinite(image.naturalHeight) || image.naturalWidth < 16 || image.naturalHeight < 16) {
    throw new Error('Imagem inválida ou ainda não carregada.');
  }
  return { width: image.naturalWidth, height: image.naturalHeight, aspect: image.naturalWidth / image.naturalHeight };
}

export function validateMesh(THREE, object, minExtent = 0.01) {
  if (!object || !object.isObject3D) throw new Error('O reconstrutor não retornou um objeto 3D.');
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) throw new Error('A malha gerada está vazia.');
  const size = box.getSize(new THREE.Vector3());
  if (![size.x, size.y, size.z].every(Number.isFinite) || Math.min(size.x, size.y, size.z) < minExtent) {
    throw new Error('A geometria tem dimensões inválidas ou espessura insuficiente.');
  }
  let vertices = 0;
  object.traverse(node => { if (node.isMesh && node.geometry?.attributes?.position) vertices += node.geometry.attributes.position.count; });
  if (!vertices) throw new Error('Nenhum vértice foi produzido.');
  return { bounds: size, vertices };
}

export function describePipelineResult(kind, result) {
  const labels = { photo: 'reconstrução fotográfica', drawing: 'extrusão 3D do desenho', multiView: 'reconstrução por múltiplas vistas' };
  return `${labels[kind] || 'reconstrução'} validada: ${result.vertices} vértices.`;
}
