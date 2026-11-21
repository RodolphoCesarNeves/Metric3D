/** Category-gated parametric photo object builders for AD5X Studio 2.5. */
import { validateImage, validateMesh } from './reconstruction-core.js';

export function classifyPhotoObject(analysis) {
  const text = [analysis?.short_description, ...(analysis?.visible_features || []), ...(analysis?.geometry_notes || [])]
    .filter(Boolean).join(' ').toLowerCase();
  if (/whey|suplement|pote|frasco|jarra|lata|garrafa|cilindr|tubo|recipiente|embalagem/.test(text)) return 'container';
  if (/caixa|box|cartucho|pacote retangular/.test(text)) return 'box';
  return 'unsupported';
}

function cropForeground(image) {
  const canvas = document.createElement('canvas');
  const maxSide = 640, scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const samples = [[0,0],[width-1,0],[0,height-1],[width-1,height-1]].map(([x,y]) => {
    const i=(y*width+x)*4; return [data[i],data[i+1],data[i+2]];
  });
  const bg = samples.reduce((a,c)=>a.map((v,i)=>v+c[i]/samples.length),[0,0,0]);
  let minX=width,minY=height,maxX=-1,maxY=-1;
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const i=(y*width+x)*4, a=data[i+3];
    const d=Math.hypot(data[i]-bg[0],data[i+1]-bg[1],data[i+2]-bg[2]);
    if(a>16 && d>28) { minX=Math.min(minX,x); minY=Math.min(minY,y); maxX=Math.max(maxX,x); maxY=Math.max(maxY,y); }
  }
  if(maxX-minX<12 || maxY-minY<12) return canvas;
  const pad=Math.round(Math.max(maxX-minX,maxY-minY)*.025);
  const x=Math.max(0,minX-pad), y=Math.max(0,minY-pad);
  const w=Math.min(width-x,maxX-minX+2*pad), h=Math.min(height-y,maxY-minY+2*pad);
  const out=document.createElement('canvas'); out.width=w; out.height=h;
  out.getContext('2d').drawImage(canvas,x,y,w,h,0,0,w,h);
  return out;
}

export function createContainerModel(THREE, image, analysis, { heightMm=100, withBase=true }={}) {
  validateImage(image);
  const h=Math.max(20,Math.min(220,heightMm));
  const textureCanvas=cropForeground(image);
  const texture=new THREE.CanvasTexture(textureCanvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  const bodyColor = analysis?.color_palette?.find(x=>/azul|blue|body|corpo/i.test(String(x.part)))?.hex || '#1479cf';
  const capColor = analysis?.color_palette?.find(x=>/tampa|cap|lid/i.test(String(x.part)))?.hex || '#0756a8';
  const bodyProfile=[
    new THREE.Vector2(0,h*.035),new THREE.Vector2(h*.34,h*.035),
    new THREE.Vector2(h*.39,h*.055),new THREE.Vector2(h*.40,h*.10),
    new THREE.Vector2(h*.40,h*.76),new THREE.Vector2(h*.385,h*.81),
    new THREE.Vector2(h*.32,h*.87),new THREE.Vector2(h*.31,h*.91),
    new THREE.Vector2(h*.31,h*.94),new THREE.Vector2(0,h*.94)
  ];
  const bodyGeo=new THREE.LatheGeometry(bodyProfile,96);
  const bodyMat=new THREE.MeshStandardMaterial({map:texture,color:0xffffff,roughness:.62,metalness:0.0});
  const body=new THREE.Mesh(bodyGeo,bodyMat); body.name='Corpo do recipiente';
  const group=new THREE.Group(); group.name='Recipiente_parametrico'; group.add(body);
  const cap=new THREE.Mesh(new THREE.CylinderGeometry(h*.325,h*.325,h*.085,96),new THREE.MeshStandardMaterial({color:capColor,roughness:.48}));
  cap.name='Tampa'; cap.position.y=h*.965; group.add(cap);
  const rim=new THREE.Mesh(new THREE.CylinderGeometry(h*.337,h*.337,h*.018,96),new THREE.MeshStandardMaterial({color:capColor,roughness:.55}));
  rim.name='Aro da tampa'; rim.position.y=h*.915; group.add(rim);
  const foot=new THREE.Mesh(new THREE.CylinderGeometry(h*.375,h*.385,h*.025,96),new THREE.MeshStandardMaterial({color:bodyColor,roughness:.7}));
  foot.name='Fundo reforçado'; foot.position.y=h*.025; group.add(foot);
  if(withBase){const base=new THREE.Mesh(new THREE.CylinderGeometry(h*.43,h*.43,2.5,64),new THREE.MeshStandardMaterial({color:'#30394b'}));base.name='Base de apoio';base.position.y=1.25;group.add(base);}
  const check=validateMesh(THREE,group,.1);
  return {object:group,check,kind:'parametric-container',limitations:['Geometria paramétrica de recipiente; não é reconstrução integral de fotogrametria.','A textura frontal é aplicada ao redor do corpo e pode repetir nas costas.','Verifique tampa, rosca, espessura e tolerâncias antes de imprimir.']};
}


/** Description-driven organic stylized humanoid. This remains procedural, not neural reconstruction. */
export function createDescribedModel(THREE, description, { heightMm = 100 } = {}) {
  const text = String(description || '').trim();
  if (!text) throw new Error('Digite uma descrição antes de montar o modelo.');
  const H = Math.max(60, Math.min(220, Number(heightMm) || 100));
  const k = H / 100, lower = text.toLowerCase();
  const hero = /super.?homem|super.?her[oó]i|her[oó]i|hero|superman/.test(lower);
  const female = /mulher|menina|femin|woman|girl/.test(lower);
  const blue = hero ? '#1765c0' : '#315f9b';
  const red = hero ? '#c52b32' : '#38485e';
  const skin = '#c98d68', skinLight = '#dfa47d', dark = '#202b3b', gold = '#e8bd42';
  const group = new THREE.Group(); group.name = 'Modelo_organico_por_descricao';
  const mat = (color, roughness=.76, metalness=0) => new THREE.MeshStandardMaterial({color, roughness, metalness});
  const M = { suit:mat(blue,.58), accent:mat(red,.62), skin:mat(skin,.8), skinLight:mat(skinLight,.78), dark:mat(dark,.72), gold:mat(gold,.5,.12), hair:mat('#30231f'), white:mat('#f4eee5'), black:mat('#17191d') };
  const add = (name, geo, material, pos=[0,0,0], scale=[1,1,1], rot=[0,0,0]) => {
    const m = new THREE.Mesh(geo, material); m.name=name; m.position.set(pos[0]*k,pos[1]*k,pos[2]*k); m.scale.set(scale[0]*k,scale[1]*k,scale[2]*k); m.rotation.set(...rot); group.add(m); return m;
  };
  const ball = (name, material, pos, scale, seg=40) => add(name,new THREE.SphereGeometry(1,seg,Math.max(24,Math.floor(seg*.65))),material,pos,scale);
  const capsule = (name, material, a, b, rA, rB=rA) => {
    const A=new THREE.Vector3(a[0]*k,a[1]*k,a[2]*k), B=new THREE.Vector3(b[0]*k,b[1]*k,b[2]*k);
    const axis=new THREE.Vector3().subVectors(B,A), len=axis.length()/k;
    const mid=A.clone().add(B).multiplyScalar(.5);
    const m=add(name,new THREE.SphereGeometry(1,36,24),material,[mid.x/k,mid.y/k,mid.z/k],[Math.max(rA,rB),len*.62+(rA+rB)*.25,Math.max(rA,rB)]);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
    return m;
  };
  const tube = (name, material, points, radius, radial=10) => {
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(p[0]*k,p[1]*k,p[2]*k)));
    const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(16,points.length*8),radius*k,radial,false),material);
    mesh.name=name; group.add(mesh); return mesh;
  };
  // Feet and boots: broad toe, raised ankle and cuff rather than rectangular blocks.
  for (const side of [-1,1]) {
    const label=side<0?'esquerda':'direita', x=side*4.5;
    ball('Ponta da bota '+label,M.dark,[x,4.1,2.4],[4.7,3.6,7.2]);
    ball('Cano da bota '+label,M.suit,[x,9.1,-.2],[3.7,6.2,3.8]);
    tube('Costura da bota '+label,M.gold,[[x-2.7,7,3.2],[x,7.3,5.3],[x+2.7,7,3.2]],.34,8);
    // Legs have thigh, knee, calf and ankle volumes with a slight natural stance.
    capsule('Coxa '+label,M.suit,[side*4.4,35,0],[side*4.8,22,.1],4.5,4.1);
    ball('Joelho '+label,M.suit,[side*4.8,21.2,.2],[4.0,4.1,4.1]);
    capsule('Panturrilha '+label,M.suit,[side*4.8,20,0],[side*4.5,9,0],3.7,3.0);
    ball('Tornozelo '+label,M.dark,[side*4.5,8.8,.1],[3.0,2.6,3.1]);
  }
  // Pelvis, abdomen and sculpted chest use overlapping smooth volumes.
  ball('Pelve',M.accent,[0,39,0],[8.9,7.8,6.1]);
  ball('Abdomen central',M.suit,[0,51,.1],[8.5,10.2,5.8]);
  ball('Oblíquo esquerdo',M.suit,[-6.2,51,.1],[3.1,8.5,5.1]);
  ball('Oblíquo direito',M.suit,[6.2,51,.1],[3.1,8.5,5.1]);
  ball('Peitoral esquerdo',M.suit,[-4.8,64,.3],[6.2,6.5,5.5]);
  ball('Peitoral direito',M.suit,[4.8,64,.3],[6.2,6.5,5.5]);
  ball('Esterno',M.suit,[0,62,.2],[2.3,6.8,5.4]);
  for (const y of [54,49,44]) for (const side of [-1,1]) ball('Músculo abdominal',M.suit,[side*2.6,y,5.15],[2.1,1.65,.75],28);
  // Neck and head with jaw, cheekbones, ears and actual facial features.
  ball('Pescoço',M.skin,[0,73,0],[3.6,5.3,3.5]);
  ball('Cabeça',M.skin,[0,84.2,.1],[6.6,8.4,5.4],48);
  ball('Mandíbula',M.skinLight,[0,80.2,2.4],[5.0,4.0,3.2]);
  for (const side of [-1,1]) {
    ball('Orelha '+side,M.skin,[side*6.25,84.5,0],[1.35,2.25,1.25]);
    ball('Maçã do rosto '+side,M.skinLight,[side*3.9,82.8,4.05],[2.2,2.1,1.2]);
    ball('Olho '+side,M.white,[side*2.35,86.3,5.02],[1.18,1.0,.52],32);
    ball('Íris '+side,M.suit,[side*2.25,86.2,5.49],[.48,.56,.22],24);
    ball('Pupila '+side,M.black,[side*2.25,86.2,5.67],[.22,.3,.12],20);
    tube('Sobrancelha '+side,M.hair,[[side*1.25,88.1,5.0],[side*2.4,88.6,5.15],[side*3.5,88.0,4.85]],.48,8);
  }
  ball('Nariz',M.skinLight,[0,84.1,5.7],[1.05,1.55,1.0]);
  tube('Boca superior',M.black,[[-1.8,80.8,5.15],[0,80.55,5.45],[1.8,80.8,5.15]],.22,8);
  tube('Boca inferior',M.skinLight,[[-1.35,80.2,5.2],[0,79.95,5.4],[1.35,80.2,5.2]],.2,8);
  // Hair cap and sculpted locks; the hairstyle can be adjusted from the description.
  const hairColor=/loiro|blond|dourado/.test(lower)?'#b77b35':(/preto|black/.test(lower)?'#171719':'#30231f');
  const hairMat=mat(hairColor,.9);
  ball('Volume do cabelo',hairMat,[0,91.1,-.1],[6.65,3.5,5.45]);
  ball('Franja',hairMat,[0,89.2,4.15],[5.7,2.1,2.0]);
  for(let i=-2;i<=2;i++) tube('Mecha de cabelo '+i,hairMat,[[i*1.5,92,3.0],[i*1.45,94,2.2],[i*1.2,93.5,.8]],.42,7);
  // Shoulders, biceps, elbows, forearms, wrists and palms with five fingers each.
  for (const side of [-1,1]) {
    const label=side<0?'esquerdo':'direito';
    ball('Deltoide '+label,M.accent,[side*9.1,67.4,0],[5.0,5.3,5.0]);
    capsule('Bíceps '+label,M.skin,[side*9.5,65.5,.2],[side*13.2,56.7,.6],3.8,3.3);
    ball('Cotovelo '+label,M.skin,[side*13.2,56.2,.6],[3.25,3.25,3.2]);
    capsule('Antebraço '+label,M.skinLight,[side*13.3,55,.5],[side*15.1,45.5,1.1],3.3,2.45);
    ball('Punho '+label,M.skin,[side*15.1,44.4,1.2],[2.4,2.0,2.4]);
    ball('Palma '+label,M.skin,[side*15.4,41.5,1.5],[2.9,3.5,1.7]);
    for(let f=0;f<4;f++) {
      const fx=side*(13.6+f*1.15);
      capsule('Dedo '+(f+1)+' '+label,M.skin,[fx,40.5,2.0],[fx+side*.15,37.7+(f===1?-.5:0),2.15],.62,.48);
    }
    capsule('Polegar '+label,M.skin,[side*13.2,42,1.6],[side*11.9,39.5,2.1],.82,.6);
    // Red suit cuffs and gold belt.
    const cuff=add('Punho do uniforme '+label,new THREE.TorusGeometry(2.55*k,.42*k,8,32),M.accent,[side*15.1,45.1,1.1],[1,1,1],[Math.PI/2,0,0]);
  }
  // Tapered suit waist, belt and emblem with raised, printable relief.
  const belt=add('Cinto',new THREE.CylinderGeometry(8.2,8.2,2.1,48),M.gold,[0,40.5,0]);
  belt.rotation.z=0;
  const shieldShape=new THREE.Shape(); shieldShape.moveTo(-4.7,3.4);shieldShape.lineTo(4.7,3.4);shieldShape.lineTo(4.1,-1.4);shieldShape.quadraticCurveTo(0,-5.5,-4.1,-1.4);shieldShape.closePath();
  const shieldGeo=new THREE.ExtrudeGeometry(shieldShape,{depth:1.0*k,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.28*k,bevelThickness:.25*k});
  const shield=new THREE.Mesh(shieldGeo,M.gold);shield.name='Escudo do peito';shield.position.set(-0,59*k,5.9*k);group.add(shield);
  const sShape=new THREE.Shape();sShape.moveTo(-2.4,1.8);sShape.quadraticCurveTo(1.9,3.3,2.2,1.0);sShape.quadraticCurveTo(2.3,-.2,-1.3,-.5);sShape.quadraticCurveTo(-3.0,-1.0,-1.8,-2.0);sShape.quadraticCurveTo(-.2,-3.0,2.3,-1.5);sShape.lineTo(1.2,-.7);sShape.quadraticCurveTo(-.5,-1.8,-.8,-1.1);sShape.quadraticCurveTo(-1.0,-.7,1.5,-.1);sShape.quadraticCurveTo(4.0,.8,1.8,2.5);sShape.quadraticCurveTo(-.2,4.0,-2.4,2.6);sShape.closePath();
  const sMesh=new THREE.Mesh(new THREE.ExtrudeGeometry(sShape,{depth:1.15*k,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.18*k,bevelThickness:.16*k}),M.accent);sMesh.name='Emblema central';sMesh.position.set(0,59*k,7.0*k);group.add(sMesh);
  // Cape: tapered silhouette, raised edge and a curved attachment behind shoulders.
  if (hero || /capa|cape/.test(lower)) {
    const capeShape=new THREE.Shape();capeShape.moveTo(-7.4,71);capeShape.quadraticCurveTo(0,74,7.4,71);capeShape.lineTo(14.5,17);capeShape.quadraticCurveTo(0,10,-14.5,17);capeShape.closePath();
    const capeGeo=new THREE.ExtrudeGeometry(capeShape,{depth:1.5*k,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.55*k,bevelThickness:.45*k,curveSegments:12});
    const cape=new THREE.Mesh(capeGeo,M.accent);cape.name='Capa esculpida';cape.position.set(0,0,-7.0*k);group.add(cape);
    for(const side of [-1,1]) tube('Dobra da capa '+side,M.gold,[[side*7,69,-7.8],[side*8.5,48,-7.8],[side*10,27,-7.8]],.18,6);
  }
  const check=validateMesh(THREE,group,.1);
  return {object:group,check,kind:'organic-procedural-humanoid',limitations:[
    'Modelo procedural orgânico com volumes anatômicos, rosto e detalhes separados; não é reconstrução neural nem cópia exata de uma pessoa/personagem.',
    'A descrição orienta o estilo e os acessórios; não consegue inferir automaticamente uma pose específica ou detalhes que não foram descritos.',
    'Antes de imprimir, conferir interseções, espessura mínima, mãos/dedos, capa e estabilidade. O modelo pode precisar de suportes.'
  ]};
}
