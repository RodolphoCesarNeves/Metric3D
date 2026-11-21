import base64, json, os, uuid, shutil, subprocess, re
from pathlib import Path
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from openai import OpenAI
from .schemas import ModelPlan
from .blender_worker import build_model
from .slicer import slicer_status, build_slice_command, parse_gcode_statistics
from .security import valid_bearer_token

app=FastAPI(title='Fox 3D Studio API', version='2.9.0')
OUT=Path(os.getenv('OUTPUT_DIR','./outputs')).resolve(); OUT.mkdir(parents=True,exist_ok=True)
MAX=int(os.getenv('MAX_UPLOAD_MB','12'))*1024*1024

@app.middleware('http')
async def require_api_token(request, call_next):
    # Health remains available for platform probes. Every API/data route fails
    # closed until a long random token is configured in the hosting secret store.
    if request.url.path.startswith('/v1/') and request.method != 'OPTIONS':
        expected=os.getenv('AD5X_API_TOKEN','').strip()
        if len(expected)<32:
            return JSONResponse({'detail':'Backend protegido, mas AD5X_API_TOKEN ainda não foi configurado.'},status_code=503)
        if not valid_bearer_token(request.headers.get('Authorization'),expected):
            return JSONResponse({'detail':'Autenticação necessária. Configure a chave do backend no Fox 3D Studio.'},status_code=401)
    return await call_next(request)

# Keep CORS outermost so the WebView can read 401/503 JSON from auth failures.
app.add_middleware(CORSMiddleware, allow_origins=[v.strip() for v in os.getenv('CORS_ORIGINS','https://appassets.androidplatform.net,foxapp://app').split(',') if v.strip()], allow_methods=['GET','POST','OPTIONS'], allow_headers=['Authorization','Content-Type'])

@app.get('/health')
def health():
    blender_bin=os.getenv('BLENDER_BIN','blender')
    blender_path=shutil.which(blender_bin) if not Path(blender_bin).is_absolute() else (blender_bin if Path(blender_bin).exists() else None)
    return {'ok':True,'service':'fox-3d-studio','version':'2.9.0','api_auth_configured':len(os.getenv('AD5X_API_TOKEN','').strip())>=32,'openai_key_configured':bool(os.getenv('OPENAI_API_KEY')),'openai_model_configured':bool(os.getenv('OPENAI_MODEL')),'blender_configured':bool(blender_path),'slicer_ready':slicer_status()['ready']}

def client():
    key=os.getenv('OPENAI_API_KEY')
    model=os.getenv('OPENAI_MODEL')
    if not key or key.startswith('sk-proj-COLOQUE'):
        raise HTTPException(503,'OPENAI_API_KEY não configurada. Configure uma chave válida no arquivo .env do backend e reinicie o serviço.')
    if not model or model.startswith('configure-'):
        raise HTTPException(503,'OPENAI_MODEL não configurado. Informe no .env um modelo de API habilitado na sua conta OpenAI.')
    return OpenAI(api_key=key, timeout=180.0, max_retries=1)

def schema():
    return {'type':'object','additionalProperties':False,'properties':{
      'title':{'type':'string'},'category':{'type':'string','enum':['character','object','animal','mechanical','decorative']},'summary':{'type':'string'},
      'suggested_height_mm':{'type':'number'},'warnings':{'type':'array','items':{'type':'string'}},
      'components':{'type':'array','minItems':1,'maxItems':80,'items':{'type':'object','additionalProperties':False,'properties':{
       'name':{'type':'string'},'shape':{'type':'string','enum':['ellipsoid','box','cylinder','cone','torus']},'center_mm':{'type':'array','items':{'type':'number'},'minItems':3,'maxItems':3},'size_mm':{'type':'array','items':{'type':'number'},'minItems':3,'maxItems':3},'color_hex':{'type':'string'}},'required':['name','shape','center_mm','size_mm','color_hex']}}},
      'required':['title','category','summary','suggested_height_mm','warnings','components']}

PROMPT='''Você é o planejador de geometria do AD5X Studio. Analise a imagem e a descrição. Produza um plano paramétrico 3D imprimível composto por sólidos simples sobrepostos, não apenas uma caixa genérica. Para personagem: cabeça, tronco, braços, pernas, mãos/pés e detalhes visíveis. Para objetos: identifique a categoria real e decomponha corpo, tampa, alças, pés, botões etc. Para animais: tronco, cabeça, focinho, orelhas, quatro patas/cauda conforme visível. Coordenadas em milímetros, eixo Z é altura, base em Z=0, dimensões positivas, escala aproximada de 100 mm de altura total. Máximo 80 componentes. Use cores plausíveis. Não invente partes ocultas sem avisar em warnings. A saída é uma aproximação procedural, não uma reconstrução fotogramétrica fiel.'''

@app.post('/v1/reconstruct')
async def reconstruct(description: str=Form(''), style: str=Form('realista'), fmt: str=Form('stl'), image: UploadFile|None=File(None)):
    if fmt not in ('stl','glb'): raise HTTPException(400,'Formato deve ser stl ou glb.')
    if not description.strip() and image is None: raise HTTPException(400,'Envie uma imagem ou descrição.')
    content=[{'type':'input_text','text':PROMPT+'\nEstilo solicitado: '+style+'\nDescrição adicional: '+description}]
    if image:
        raw=await image.read()
        if len(raw)>MAX: raise HTTPException(413,f'Imagem excede {MAX//1048576} MB.')
        mime=image.content_type or 'image/jpeg'
        if mime not in ('image/jpeg','image/png','image/webp'): raise HTTPException(415,'Use JPEG, PNG ou WebP.')
        content.append({'type':'input_image','image_url':f'data:{mime};base64,{base64.b64encode(raw).decode()}','detail':'high'})
    try:
        response=client().responses.create(model=os.environ['OPENAI_MODEL'],input=[{'role':'user','content':content}],text={'format':{'type':'json_schema','name':'ad5x_model_plan','strict':True,'schema':schema()}})
        raw_plan=response.output_text
        plan=ModelPlan.model_validate_json(raw_plan)
        # safety bounds: no negative/absurd sizes or coordinates; scale into AD5X build envelope
        for part in plan.components:
            if any(abs(v)>300 for v in part.center_mm) or any(v<=0 or v>250 for v in part.size_mm): raise ValueError('Plano contém dimensões fora dos limites seguros.')
        height=max(max(p.center_mm[2]+p.size_mm[2]/2 for p in plan.components),1)
        factor=min(1.0,220.0/height)
        for p in plan.components:
            p.center_mm=[v*factor for v in p.center_mm]; p.size_mm=[v*factor for v in p.size_mm]
        result=build_model(plan.model_dump(),OUT,os.getenv('BLENDER_BIN','blender'),fmt)
        return {'job_id':str(uuid.uuid4()),'plan':plan.model_dump(),'file_name':result.name,'download_url':f'/v1/files/{result.name}','format':fmt,'size_bytes':result.stat().st_size,'notes':['Malha procedural aproximada. Revise no fatiador antes de imprimir.','A cor é informativa; STL não preserva materiais.']+plan.warnings}
    except HTTPException: raise
    except Exception as e:
        detail=str(e)
        if 'model' in detail.lower() and ('not found' in detail.lower() or 'does not exist' in detail.lower()):
            detail='O modelo configurado em OPENAI_MODEL não está disponível para esta chave. Confira o identificador e as permissões da API. '+detail
        elif 'blender' in detail.lower() or 'no such file' in detail.lower():
            detail='Blender não encontrado ou falhou ao exportar. Configure BLENDER_BIN com o executável instalado no servidor. '+detail
        raise HTTPException(502,'Falha na reconstrução: '+detail[:1200])

@app.get('/v1/files/{name}')
def download(name:str):
    from fastapi.responses import FileResponse
    safe=Path(name).name; p=OUT/safe
    if not p.exists() or p.parent!=OUT: raise HTTPException(404,'Arquivo não encontrado.')
    return FileResponse(p,filename=safe)


@app.get('/v1/slicer/status')
def get_slicer_status():
    return slicer_status()

@app.post('/v1/slice')
async def slice_model(
    model: UploadFile = File(...),
    layer_height: float = Form(0.20),
    infill_density: int = Form(15),
    supports: bool = Form(False),
    arrange: bool = Form(False),
):
    """Slice an edited 3MF using a server-installed OrcaSlicer CLI and AD5X profiles."""
    status = slicer_status()
    if not status['ready']:
        raise HTTPException(503, 'Motor de fatiamento indisponível. Configure: ' + ', '.join(status['missing']))
    filename = Path(model.filename or 'model.3mf').name
    suffix = Path(filename).suffix.lower()
    if suffix not in ('.3mf', '.stl'):
        raise HTTPException(415, 'O fatiador aceita arquivos .3mf ou .stl.')
    if not 0.08 <= layer_height <= 0.28:
        raise HTTPException(400, 'Altura de camada deve ficar entre 0,08 e 0,28 mm para o perfil AD5X 0.4.')
    if not 0 <= infill_density <= 100:
        raise HTTPException(400, 'Preenchimento deve ficar entre 0 e 100%.')
    raw = await model.read()
    if not raw or len(raw) > 30 * 1024 * 1024:
        raise HTTPException(413, 'O modelo está vazio ou excede o limite de 30 MB.')
    if suffix == '.3mf' and not raw.startswith(b'PK'):
        raise HTTPException(400, 'O arquivo 3MF não parece ser um pacote ZIP válido.')
    job_id = uuid.uuid4().hex
    job_dir = OUT / 'slice_jobs' / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    input_path = job_dir / ('input' + suffix)
    output_dir = job_dir / 'output'
    output_dir.mkdir()
    sliced_3mf = output_dir / 'AD5XStudio_fatiado.3mf'
    input_path.write_bytes(raw)
    try:
        cmd = build_slice_command(input_path, output_dir, sliced_3mf, layer_height, infill_density, supports, arrange)
        completed = subprocess.run(cmd, capture_output=True, text=True, timeout=int(os.getenv('ORCASLICER_TIMEOUT_SEC', '900')), check=False)
    except subprocess.TimeoutExpired:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(504, 'O fatiamento excedeu o tempo limite de 15 minutos. Reduza a complexidade do modelo ou tente novamente.')
    except RuntimeError as exc:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(503, str(exc))
    except Exception as exc:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(502, 'Não foi possível iniciar o OrcaSlicer: ' + str(exc)[:500])
    gcode_candidates = sorted(output_dir.rglob('*.gcode'), key=lambda p: p.stat().st_size if p.exists() else 0, reverse=True)
    if completed.returncode != 0 or not gcode_candidates:
        detail = (completed.stderr or completed.stdout or 'O OrcaSlicer não gerou G-code.')[-1800:]
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(502, 'Falha no fatiamento OrcaSlicer: ' + detail)
    source_gcode = gcode_candidates[0]
    safe_name = re.sub(r'[^A-Za-z0-9._-]+', '_', Path(filename).stem)[:60] or 'modelo'
    final_name = f'{safe_name}_{job_id[:8]}.gcode'
    final_path = OUT / final_name
    shutil.copy2(source_gcode, final_path)
    sliced_url = None
    if sliced_3mf.is_file():
        final_3mf_name = f'{safe_name}_{job_id[:8]}_fatiado.3mf'
        shutil.copy2(sliced_3mf, OUT / final_3mf_name)
        sliced_url = f'/v1/files/{final_3mf_name}'
    return {
        'job_id': job_id, 'engine': 'OrcaSlicer CLI', 'printer_profile': 'Flashforge AD5X 0.4 nozzle',
        'file_name': final_name, 'download_url': f'/v1/files/{final_name}',
        'size_bytes': final_path.stat().st_size, 'sliced_3mf_url': sliced_url,
        'statistics': parse_gcode_statistics(final_path),
        'settings': {'layer_height_mm': layer_height, 'infill_density_percent': infill_density, 'supports': supports, 'arranged': arrange},
        'warnings': ['Revise a primeira camada, orientação, suportes e atribuição dos canais IFS antes de enviar à impressora.']
    }
