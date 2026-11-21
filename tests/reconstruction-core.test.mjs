import test from 'node:test';
import assert from 'node:assert/strict';
import { validateImage, validateMesh, PIPELINE_VERSION } from '../app/src/main/assets/reconstruction-core.js';

test('pipeline version constant remains explicit', () => assert.equal(PIPELINE_VERSION, '2.8.0'));
test('validates decoded image dimensions', () => {
  assert.deepEqual(validateImage({naturalWidth:640,naturalHeight:480}), {width:640,height:480,aspect:4/3});
  assert.throws(() => validateImage({naturalWidth:0,naturalHeight:0}), /Imagem inválida/);
});
test('rejects empty or zero-thickness meshes', () => {
  class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} }
  class B3 { constructor(){this.min=new V3();this.max=new V3(0,10,10);} setFromObject(){return this;} isEmpty(){return false;} getSize(v){v.x=this.max.x;v.y=this.max.y;v.z=this.max.z;return v;} }
  const THREE={Box3:B3,Vector3:V3};
  const object={isObject3D:true,updateMatrixWorld(){},traverse(fn){fn({isMesh:true,geometry:{attributes:{position:{count:12}}}})}};
  assert.throws(()=>validateMesh(THREE,object),/dimensões inválidas/);
  assert.throws(()=>validateMesh(THREE,null),/objeto 3D/);
});
