import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve('app/src/main/assets');
test('AD5X 2.8.3 mantém o resolvedor 3MF Production', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const helper = fs.readFileSync(path.join(root, 'three-mf-bambu.js'), 'utf8');
  assert.match(html, /import \{parseBambu3MF\} from '\.\/three-mf-bambu\.js'/);
  assert.match(html, /obj=parseBambu3MF\(exact\);if\(!obj\)obj=new ThreeMFLoader\(\)\.parse\(exact\)/);
  assert.match(helper, /p:path/);
  assert.match(helper, /unzipSync/);
  assert.match(helper, /matrixFrom3MF/);
  assert.match(helper, /geometryCache/);
});
