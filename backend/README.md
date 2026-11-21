# AD5X Studio 2.8 — backend OpenAI + Blender

O backend interpreta imagem/descrição com a OpenAI e converte um plano paramétrico em geometria com Blender headless. A chave OpenAI fica exclusivamente no servidor.

## Executar em servidor Linux

1. Use Docker em Cloud Run ou outro host Linux x86_64 com HTTPS.
2. Gere um token aleatório de pelo menos 32 caracteres e configure `AD5X_API_TOKEN` no gerenciador de secrets do host. Não grave o valor neste repositório.
3. Configure `OPENAI_API_KEY` e `OPENAI_MODEL` apenas se for usar reconstrução OpenAI.
4. `docker build -t fox-3d-studio .`
5. `docker run --env-file .env -p 8000:8000 -v ad5x-output:/srv/ad5x/outputs fox-3d-studio`
6. Configure HTTPS e confira `/health` e `/v1/slicer/status` usando `Authorization: Bearer <AD5X_API_TOKEN>`.

`backend/Dockerfile` instala OrcaSlicer 2.5.1 e inclui os perfis oficiais Flashforge AD5X 0.4 mm, processo 0.20 mm e Generic PLA. Toda a API `/v1/*`, inclusive arquivos e status, requer token Bearer. `/health` é público para probes e só revela sinalizadores de configuração. Não exponha o token em logs, APK ou código; o app recebe o token pelo campo de configuração e armazena-o criptografado no Android Keystore. O token compartilhado é adequado para um APK de uso pessoal, mas pode ser extraído de um aparelho comprometido; revogue e substitua no host em caso de perda. Use limite de taxa e limite de instâncias/concurrency na hospedagem.

## Teste local sem Docker

Python 3.12, Blender instalado e acessível no PATH:

```bash
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Edite .env e informe OPENAI_API_KEY e OPENAI_MODEL válidos.
export $(grep -v '^#' .env | xargs)
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Envie multipart para `POST /v1/reconstruct`: campos `description`, `style`, `fmt` (`glb` ou `stl`) e opcional `image`. O retorno contém `download_url`.

## GLB versus STL

- **GLB** é o formato recomendado para visualizar e editar cores no AD5X Studio. O Blender mantém cada componente como objeto separado, com nome e material próprios; o app carrega o GLB no visualizador e permite selecionar cada malha.
- **STL** é para fatiamento. O formato não guarda cores e o exportador reúne a geometria para impressão.

## Limites honestos

- A OpenAI analisa a imagem e produz um plano paramétrico, não uma malha 3D detalhada diretamente.
- Blender constrói sólidos por componentes. Uma imagem única não revela superfícies ocultas; personagens orgânicos detalhados exigem artista ou serviço especializado de reconstrução.
- Revise espessuras, suportes, manifold e escala no Orca-Flashforge antes de imprimir.

## Segurança

Nunca coloque `OPENAI_API_KEY` no APK, em `index.html`, no Git ou no arquivo `.env` enviado ao cliente. A cobrança da API é separada da assinatura ChatGPT.


## Fatiamento integrado OrcaSlicer (AD5X Studio 2.8.6)

O app agora possui uma etapa de fatiamento integrada via `POST /v1/slice`. O motor NÃO roda no Android: ele precisa estar instalado no servidor Linux que hospeda este backend. O OrcaSlicer suporta execução headless por CLI; a integração usa `--slice=0`, `--outputdir`, `--load-settings`, `--load-filaments` e os overrides documentados.

### 1. Instale o OrcaSlicer no servidor

Instale uma versão Linux do OrcaSlicer/Orca-Flashforge compatível com o perfil AD5X e disponibilize o executável CLI no PATH ou configure `ORCASLICER_BIN` com o caminho absoluto. Em ambiente Docker, monte o diretório de instalação do OrcaSlicer no contêiner; este Dockerfile-base não baixa nem compila o OrcaSlicer automaticamente.

### 2. Exporte os três perfis no Orca-Flashforge

No computador com Orca-Flashforge, exporte/salve os presets JSON correspondentes a:

- Máquina: `Flashforge AD5X 0.4 nozzle` (mesa 220 × 220 × 220 mm).
- Processo: perfil de processo desejado (o padrão sugerido é 0.20 mm Standard).
- Filamento: perfil exato do material instalado (ex.: Generic PLA).

Copie os JSONs para uma pasta persistente do servidor e configure `ORCA_MACHINE_PROFILE`, `ORCA_PROCESS_PROFILE` e `ORCA_FILAMENT_PROFILE` no `.env`. Os presets precisam ser compatíveis com a versão do binário OrcaSlicer instalado e podem depender dos presets-base incluídos na distribuição. Não use um perfil de outra impressora.

### 3. Variáveis e verificação

```env
ORCASLICER_BIN=/usr/local/bin/orca-slicer
ORCA_MACHINE_PROFILE=/srv/ad5x/profiles/Flashforge_AD5X_0.4_machine.json
ORCA_PROCESS_PROFILE=/srv/ad5x/profiles/0.20mm_Standard_process.json
ORCA_FILAMENT_PROFILE=/srv/ad5x/profiles/Generic_PLA_filament.json
ORCASLICER_TIMEOUT_SEC=900
```

Depois de reiniciar o backend, consulte `GET /v1/slicer/status`. O retorno `ready: true` indica que o executável e os três JSONs foram encontrados. O app oferece altura de camada, densidade de preenchimento, suportes e organização opcional. O backend devolve G-code e, quando gerado pelo CLI, um 3MF fatiado.

### 4. Fluxo no celular

1. Informe o endereço HTTPS do backend.
2. Abra/edite o modelo no AD5X Studio.
3. Configure altura de camada, preenchimento e suportes.
4. Toque em **Fatiar modelo editado**.
5. O app exporta a cena atual para 3MF e envia ao backend.
6. O backend executa OrcaSlicer e retorna o G-code. O app carrega o G-code na etapa de envio para a impressora.
7. Revise o arquivo e a atribuição dos canais IFS antes de enviar.

### Limites e segurança

- O fatiamento requer OrcaSlicer instalado e perfis válidos no servidor; a integração não funciona apenas com o APK.
- O preview de toolpaths por camada ainda não está implementado no Android.
- Esta primeira integração aplica configurações globais simples; não oferece pintura de faces, edição manual de suportes, torre de purga visual ou gerenciamento completo de perfis IFS por objeto.
- O G-code deve ser revisado antes da impressão. Nunca envie G-code gerado para outro modelo de impressora.
- A API exige `AD5X_API_TOKEN`; o aplicativo envia a chave salva no Keystore em chamadas de reconstrução, fatiamento e download.
- O container baixa OrcaSlicer oficial e perfis AD5X durante o build. Esse build precisa ser concluído para confirmar compatibilidade do binário, perfis e dependências do host.
- Cloud Run escala a zero para reduzir custo quando não há requisições; isso não significa hospedagem sem limites ou sempre gratuita. Configure máximo de instâncias para controlar custo.
