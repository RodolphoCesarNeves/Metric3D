/**
 * Builds a printable, textured 3D silhouette from a 2D drawing.
 * This is an extruded silhouette, NOT a claim of full neural 3D reconstruction.
 */
import { validateImage, validateMesh } from './reconstruction-core.js';

function simplify(points, tolerance = 1.25) {
  if (points.length < 5) return points;
  const sq = tolerance * tolerance;
  const distance = (p, a, b) => {
    let x = a.x, y = a.y, dx = b.x - x, dy = b.y - y;
    if (dx || dy) { const t = Math.max(0, Math.min(1, ((p.x-x)*dx + (p.y-y)*dy) / (dx*dx + dy*dy))); x += dx*t; y += dy*t; }
    dx = p.x-x; dy = p.y-y; return dx*dx + dy*dy;
  };
  const keep = new Uint8Array(points.length); keep[0] = keep[points.length-1] = 1;
  const stack = [[0, points.length-1]];
  while (stack.length) {
    const [first,last] = stack.pop(); let max = sq, index = -1;
    for (let i=first+1;i<last;i++) { const d=distance(points[i],points[first],points[last]); if(d>max){max=d;index=i;} }
    if(index>=0){keep[index]=1;stack.push([first,index],[index,last]);}
  }
  return points.filter((_,i)=>keep[i]);
}

function traceLargestContour(mask, width, height) {
  const key = (x,y) => `${x},${y}`;
  const edges = new Map();
  const add = (a,b) => { const k=key(a.x,a.y); if(!edges.has(k)) edges.set(k,[]); edges.get(k).push(b); };
  const on = (x,y) => x>=0 && y>=0 && x<width && y<height && mask[y*width+x] === 1;
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) if(on(x,y)) {
    if(!on(x,y-1)) add({x,y},{x:x+1,y});
    if(!on(x+1,y)) add({x:x+1,y},{x:x+1,y:y+1});
    if(!on(x,y+1)) add({x:x+1,y:y+1},{x,y:y+1});
    if(!on(x-1,y)) add({x,y:y+1},{x,y});
  }
  const loops=[];
  while(edges.size) {
    const firstKey=edges.keys().next().value;
    const [sx,sy]=firstKey.split(',').map(Number); const loop=[{x:sx,y:sy}]; let current={x:sx,y:sy}; let guard=0;
    while(guard++ < width*height*4) {
      const k=key(current.x,current.y), list=edges.get(k); if(!list?.length) break;
      const next=list.pop(); if(!list.length) edges.delete(k);
      current=next; if(current.x===sx&&current.y===sy) break; loop.push(current);
    }
    if(loop.length>=8) loops.push(loop);
  }
  loops.sort((a,b)=>Math.abs(area(b))-Math.abs(area(a)));
  return loops[0] || null;
}
function area(p){let a=0;for(let i=0,j=p.length-1;i<p.length;j=i++)a+=p[j].x*p[i].y-p[i].x*p[j].y;return a/2;}

function makeForegroundMask(imageData, width, height) {
  const data=imageData.data, mask=new Uint8Array(width*height), visited=new Uint8Array(width*height), queue=new Int32Array(width*height);
  const sample=(x,y)=>{const i=(y*width+x)*4;return [data[i],data[i+1],data[i+2],data[i+3]]};
  const corners=[[0,0],[width-1,0],[0,height-1],[width-1,height-1]].map(([x,y])=>sample(x,y));
  const avg=corners.reduce((a,c)=>[a[0]+c[0]/4,a[1]+c[1]/4,a[2]+c[2]/4],[0,0,0]);
  const checkerLike=corners.every(c=>Math.min(c[0],c[1],c[2])>218 && Math.max(c[0],c[1],c[2])-Math.min(c[0],c[1],c[2])<28);
  const isBg=(x,y)=>{const [r,g,b,a]=sample(x,y);if(a<20)return true;if(checkerLike){const bright=(r+g+b)/3;return bright>218 && Math.max(r,g,b)-Math.min(r,g,b)<32;}const d=Math.hypot(r-avg[0],g-avg[1],b-avg[2]);return d<34;};
  let head=0,tail=0;
  const seed=(x,y)=>{const i=y*width+x;if(!visited[i]&&isBg(x,y)){visited[i]=1;queue[tail++]=i;}};
  for(let x=0;x<width;x++){seed(x,0);seed(x,height-1);} for(let y=0;y<height;y++){seed(0,y);seed(width-1,y);}
  while(head<tail){const i=queue[head++],x=i%width,y=(i/width)|0;const ns=[[x-1,y],[x+1,y],[x,y-1],[x,y+1]];for(const [nx,ny] of ns)if(nx>=0&&ny>=0&&nx<width&&ny<height){const ni=ny*width+nx;if(!visited[ni]&&isBg(nx,ny)){visited[ni]=1;queue[tail++]=ni;}}}
  for(let i=0;i<mask.length;i++)mask[i]=visited[i]?0:1;
  // Remove isolated noise using a conservative 3x3 neighbourhood test.
  const clean=mask.slice();for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){const i=y*width+x;if(mask[i]){let n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)n+=mask[(y+dy)*width+x+dx];if(n<3)clean[i]=0;}}
  return clean;
}

export function createDrawingSolid(THREE, image, { heightMm=100, thicknessMm=5, withBase=true }={}) {
  const dimensions=validateImage(image);
  const max=256, scale=Math.min(1,max/Math.max(dimensions.width,dimensions.height));
  const w=Math.max(32,Math.round(dimensions.width*scale)), h=Math.max(32,Math.round(dimensions.height*scale));
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.clearRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);
  const mask=makeForegroundMask(ctx.getImageData(0,0,w,h),w,h);
  const contour=traceLargestContour(mask,w,h);
  if(!contour) throw new Error('Não foi possível separar o personagem do fundo. Use uma imagem com fundo simples ou transparente.');
  const points=simplify(contour,Math.max(1,w/180));
  if(points.length<8) throw new Error('A silhueta detectada é muito pequena para reconstrução.');
  const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x));
  const minY=Math.min(...points.map(p=>p.y)),maxY=Math.max(...points.map(p=>p.y));
  const rawW=maxX-minX,rawH=maxY-minY;if(rawW<8||rawH<8)throw new Error('Silhueta inválida.');
  const widthMm=heightMm*rawW/rawH, sx=widthMm/rawW, sy=heightMm/rawH;
  const shape=new THREE.Shape();
  points.forEach((p,i)=>{const x=(p.x-(minX+maxX)/2)*sx,y=((minY+maxY)/2-p.y)*sy;i?shape.lineTo(x,y):shape.moveTo(x,y);});shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:thicknessMm,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:Math.min(0.6,thicknessMm*.08),bevelThickness:Math.min(0.6,thicknessMm*.08),curveSegments:2});
  const pos=geometry.attributes.position,uv=new Float32Array(pos.count*2);
  for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i);uv[i*2]=(x/widthMm)+.5;uv[i*2+1]=(y/heightMm)+.5;}
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));geometry.computeVertexNormals();
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  const front=new THREE.MeshStandardMaterial({map:texture,roughness:.88,side:THREE.DoubleSide});
  const side=new THREE.MeshStandardMaterial({color:'#9aa4b2',roughness:.9});
  const mesh=new THREE.Mesh(geometry,[front,side]);mesh.name='Personagem extrudado - frente texturizada';
  // Center the extruded body on Z and place its feet at Y=0.
  mesh.position.z=-thicknessMm/2;mesh.position.y=heightMm/2;
  const group=new THREE.Group();group.name='Desenho_3D_extrudado';group.add(mesh);
  if(withBase){const base=new THREE.Mesh(new THREE.BoxGeometry(widthMm*.34,2,thicknessMm+5),new THREE.MeshStandardMaterial({color:'#30394b'}));base.name='Base de apoio';base.position.set(0,1,0);group.add(base);}
  const check=validateMesh(THREE,group,0.1);
  return {object:group,check,kind:'extruded-silhouette',limitations:['A malha tem volume real por extrusão e preserva a arte frontal.','Não reconstrói anatomia oculta nem a parte traseira a partir de uma única vista.','O contorno principal é automatizado; detalhes isolados podem não formar peças separadas.']};
}
