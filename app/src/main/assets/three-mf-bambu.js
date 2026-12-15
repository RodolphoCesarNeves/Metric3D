/**
 * AD5X Studio — leitor 3MF com suporte à extensão Production (p:path).
 * Resolve componentes armazenados em arquivos .model separados, como os
 * projetos exportados pelo Bambu Studio/OrcaSlicer. Geometrias são cacheadas
 * por caminho+objectid para reutilizar memória nas instâncias repetidas.
 */
import * as THREE from 'three';
import { unzipSync } from 'three/addons/libs/fflate.module.js';

const CORE_NS = 'http://schemas.microsoft.com/3dmanufacturing/core/2015/02';
const PROD_NS = 'http://schemas.microsoft.com/3dmanufacturing/production/2015/06';
const unitScale = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };

function elements(node, localName) {
  return Array.from(node.getElementsByTagNameNS('*', localName));
}
function direct(node, localName) {
  return Array.from(node.children || []).filter(el => el.localName === localName);
}
function attrNS(el, ns, localName) {
  return el.getAttributeNS(ns, localName) || el.getAttribute('p:' + localName) || '';
}
function parseXml(bytes, label) {
  const xml = new TextDecoder().decode(bytes);
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('XML inválido em ' + label + '.');
  return doc;
}
function normalizePath(path, basePath) {
  let p = path || basePath;
  if (p.startsWith('/')) p = p.slice(1);
  const stack = [];
  for (const part of p.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') stack.pop(); else stack.push(part);
  }
  return stack.join('/');
}
function matrixFrom3MF(value) {
  if (!value) return new THREE.Matrix4();
  const n = value.trim().split(/\s+/).map(Number);
  if (n.length !== 12 || n.some(v => !Number.isFinite(v))) throw new Error('Transformação 3MF inválida.');
  // 3MF serializa a matriz em ordem de linhas: a b c d e f g h i tx ty tz.
  return new THREE.Matrix4().set(
    n[0], n[1], n[2], n[9],
    n[3], n[4], n[5], n[10],
    n[6], n[7], n[8], n[11],
    0, 0, 0, 1
  );
}
function parseModelDocument(doc, path, scale, archive, geometryCache, objectCache, depth = 0) {
  if (depth > 24) throw new Error('Estrutura 3MF excede o limite de componentes aninhados.');
  const model = doc.documentElement;
  const resources = direct(model, 'resources')[0];
  if (!resources) throw new Error('O arquivo ' + path + ' não contém resources.');
  const objects = new Map(direct(resources, 'object').map(o => [o.getAttribute('id'), o]));
  const root = new THREE.Group();
  root.name = path;
  for (const [id, objDef] of objects) {
    const meshNode = direct(objDef, 'mesh')[0];
    const componentsNode = direct(objDef, 'components')[0];
    if (meshNode) {
      const verticesNode = direct(meshNode, 'vertices')[0];
      const trianglesNode = direct(meshNode, 'triangles')[0];
      const vertices = verticesNode ? direct(verticesNode, 'vertex') : [];
      const triangles = trianglesNode ? direct(trianglesNode, 'triangle') : [];
      if (!vertices.length || !triangles.length) continue;
      const key = path + '#' + id;
      let geometry = geometryCache.get(key);
      if (!geometry) {
        const positions = new Float32Array(vertices.length * 3);
        vertices.forEach((v, i) => {
          positions[i * 3] = Number(v.getAttribute('x')) * scale;
          positions[i * 3 + 1] = Number(v.getAttribute('y')) * scale;
          positions[i * 3 + 2] = Number(v.getAttribute('z')) * scale;
        });
        const indices = new (vertices.length > 65535 ? Uint32Array : Uint16Array)(triangles.length * 3);
        triangles.forEach((t, i) => {
          indices[i * 3] = Number(t.getAttribute('v1'));
          indices[i * 3 + 1] = Number(t.getAttribute('v2'));
          indices[i * 3 + 2] = Number(t.getAttribute('v3'));
        });
        geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setIndex(new THREE.BufferAttribute(indices, 1));
        geometry.computeVertexNormals();
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
        geometryCache.set(key, geometry);
      }
      const material = new THREE.MeshStandardMaterial({ color: 0xb8c2d1, metalness: 0.03, roughness: 0.72, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = 'Peça ' + id;
      mesh.userData.threeMFObjectId = id;
      objectCache.set(key, mesh);
      root.add(mesh);
    } else if (componentsNode) {
      const group = new THREE.Group();
      group.name = 'Componente ' + id;
      for (const component of direct(componentsNode, 'component')) {
        const externalPath = attrNS(component, PROD_NS, 'path');
        const childPath = externalPath ? normalizePath(externalPath) : path;
        const childId = component.getAttribute('objectid');
        if (!childId) throw new Error('Componente sem objectid em ' + path + '.');
        let childDoc;
        if (childPath === path) childDoc = doc;
        else {
          const entry = archive[childPath];
          if (!entry) throw new Error('Componente externo não encontrado: ' + childPath);
          childDoc = parseXml(entry, childPath);
        }
        const childModel = childDoc.documentElement;
        const childScale = (unitScale[childModel.getAttribute('unit')] || 1);
        const childRoot = parseModelDocument(childDoc, childPath, childScale, archive, geometryCache, objectCache, depth + 1);
        const match = childRoot.children.find(c => c.userData.threeMFObjectId === childId || c.name === 'Componente ' + childId || c.name === 'Peça ' + childId);
        if (!match) throw new Error('Objeto ' + childId + ' não encontrado em ' + childPath + '.');
        const instance = match.clone(true);
        instance.traverse(node => { if (node.isMesh) { node.geometry = match.geometry; node.material = match.material; } });
        instance.applyMatrix4(matrixFrom3MF(component.getAttribute('transform')));
        group.add(instance);
      }
      root.add(group);
    }
  }
  return root;
}

export function parseBambu3MF(arrayBuffer) {
  let archive;
  try { archive = unzipSync(new Uint8Array(arrayBuffer)); }
  catch (e) { throw new Error('Não foi possível descompactar o 3MF. Verifique se o arquivo ZIP está íntegro. ' + e.message); }
  const mainPath = '3D/3dmodel.model';
  const mainBytes = archive[mainPath];
  if (!mainBytes) throw new Error('Pacote 3MF sem 3D/3dmodel.model.');
  const mainDoc = parseXml(mainBytes, mainPath);
  const mainModel = mainDoc.documentElement;
  const resources = direct(mainModel, 'resources')[0];
  const build = direct(mainModel, 'build')[0];
  if (!resources || !build) throw new Error('Projeto 3MF sem resources ou build.');
  const hasExternalProductionComponents = elements(mainModel, 'component').some(c => !!attrNS(c, PROD_NS, 'path'));
  if (!hasExternalProductionComponents) return null;
  const rootObjects = new Map(direct(resources, 'object').map(o => [o.getAttribute('id'), o]));
  const geometryCache = new Map();
  const objectCache = new Map();
  const result = new THREE.Group();
  result.name = 'Projeto 3MF';
  let count = 0;
  for (const item of direct(build, 'item')) {
    const id = item.getAttribute('objectid');
    const def = rootObjects.get(id);
    if (!def) throw new Error('Objeto de montagem ' + id + ' não encontrado.');
    const components = direct(def, 'components')[0];
    if (!components) {
      // Arquivos 3MF convencionais sem componentes externos continuam com o loader oficial.
      throw new Error('3MF sem componentes externos: use o leitor 3MF padrão.');
    }
    const instanceGroup = new THREE.Group();
    instanceGroup.name = 'Instância ' + (count + 1) + ' (objeto ' + id + ')';
    for (const component of direct(components, 'component')) {
      const externalPath = attrNS(component, PROD_NS, 'path');
      if (!externalPath) throw new Error('Este projeto contém componente interno não suportado pelo leitor Bambu.');
      const childPath = normalizePath(externalPath);
      const childBytes = archive[childPath];
      if (!childBytes) throw new Error('Arquivo de componente ausente: ' + childPath);
      const childDoc = parseXml(childBytes, childPath);
      const childId = component.getAttribute('objectid');
      const childRoot = parseModelDocument(childDoc, childPath, unitScale[childDoc.documentElement.getAttribute('unit')] || 1, archive, geometryCache, objectCache);
      const found = childRoot.children.find(c => c.userData.threeMFObjectId === childId || c.name === 'Componente ' + childId || c.name === 'Peça ' + childId);
      if (!found) throw new Error('Geometria do objeto ' + childId + ' não encontrada em ' + childPath + '.');
      const instance = found.clone(true);
      instance.traverse(node => { if (node.isMesh) { node.geometry = found.geometry; node.material = found.material; } });
      instance.applyMatrix4(matrixFrom3MF(component.getAttribute('transform')));
      instanceGroup.add(instance);
    }
    instanceGroup.applyMatrix4(matrixFrom3MF(item.getAttribute('transform')));
    result.add(instanceGroup);
    count++;
  }
  if (!count || !result.children.length) throw new Error('O 3MF não contém itens imprimíveis na montagem.');
  // Bambu/Orca podem gravar peças em coordenadas globais de um layout multi-placa
  // (centenas ou milhares de milímetros da origem). Rebaseia o conjunto sem escalar
  // nem alterar distâncias relativas: X/Y ficam centrados e Z começa em zero.
  result.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(result);
  if (!bounds.isEmpty()) {
    const center = bounds.getCenter(new THREE.Vector3());
    const offset = new THREE.Vector3(-center.x, -center.y, -bounds.min.z);
    result.position.add(offset);
    result.updateMatrixWorld(true);
  }
  result.userData.threeMF = { buildItems: count, uniqueGeometries: geometryCache.size, source: 'Bambu/Production extension', rebased: true };
  return result;
}
