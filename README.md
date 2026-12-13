# Metric3D 3.0.0

Aplicativo para Android e Windows voltado à criação, edição, organização e preparação de modelos 3D para impressão FDM/FFF, com integração planejada e recursos específicos para a FlashForge AD5X.

O Metric3D reúne um editor 3D baseado em Three.js, ferramentas de criação procedural, importação e exportação de modelos, leitura e visualização de G-code, estimativa de material/custo, integração opcional com serviços de IA, backend de reconstrução/fatiamento e comunicação LAN com a impressora.

> **Estado do projeto:** o repositório contém recursos implementados, fluxos experimentais e integrações que dependem de serviços externos configurados. Este README separa essas condições para não confundir funcionalidades disponíveis na interface com serviços já operacionais em qualquer instalação.

## Índice

- [Visão geral](#visão-geral)
- [Funcionalidades implementadas](#funcionalidades-implementadas)
- [Arquitetura](#arquitetura)
- [Fluxos principais](#fluxos-principais)
- [Backend e serviços externos](#backend-e-serviços-externos)
- [Segurança e dados locais](#segurança-e-dados-locais)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Requisitos e instalação](#requisitos-e-instalação)
- [Build e execução](#build-e-execução)
- [Testes e integração contínua](#testes-e-integração-contínua)
- [Limitações e itens em evolução](#limitações-e-itens-em-evolução)
- [Compatibilidade e validação física](#compatibilidade-e-validação-física)

## Visão geral

O Metric3D foi concebido para permitir que o usuário:

1. importe modelos e os organize em uma mesa virtual;
2. crie geometrias a partir de fotos, desenhos, formas e descrições;
3. selecione, transforme e personalize peças;
4. salve projetos e exporte malhas;
5. envie um 3MF editado a um backend OrcaSlicer configurado para AD5X;
6. examine camadas e trajetórias do G-code produzido;
7. estime tempo, consumo e custo de filamento;
8. envie um arquivo G-code à impressora pela rede local, quando o firmware e a rede permitirem.

O aplicativo Android preserva o identificador de pacote legado `com.rodolpho.ad5xstudio` para manter a compatibilidade de atualização das instalações anteriores. O nome apresentado ao usuário e os artefatos de build são Metric3D.

## Funcionalidades implementadas

### 1. Projetos e modelos 3D

- Importação de STL, OBJ, 3MF e SCAD pela seleção de arquivos Android.
- Ação para adicionar modelos à cena atual e ação separada para abrir como novo projeto/substituir a cena.
- Organização de modelos importados em slots/peças independentes.
- Visualização 3D interativa, enquadramento da cena e informações do modelo.
- Preservação da disposição importada até o usuário solicitar a organização.
- Organização/centralização de peças dentro da área de mesa configurada no editor.
- Restauração da disposição original.
- Exclusão da peça selecionada ou manutenção apenas da peça selecionada.

**3MF:** há um leitor específico para arquivos 3MF com extensão Production usada por projetos Bambu Studio/OrcaSlicer, incluindo componentes externos `p:path`, transformações, instâncias e cache de geometria. Arquivos 3MF convencionais continuam usando o loader padrão do Three.js. A exportação 3MF editável empacota geometria e materiais/cores.

**SCAD:** existe fluxo de instalação/atualização do runtime OpenSCAD. O runtime não é distribuído automaticamente no repositório: é necessário disponibilizar o runtime compatível no diretório de assets/runtime esperado pelo aplicativo.

### 2. Edição e preparação de peças

- Seleção individual de objetos/peças.
- Ajuste de escala/dimensões nos eixos X, Y e Z.
- Restauração do tamanho original.
- Centralização do conjunto.
- Rotação/inversão de 180° da peça selecionada ou de todas as peças, com restauração das orientações.
- Paleta de cores por peça.
- Aplicação de uma cor a todas as peças e restauração das cores originais.
- Organização e distribuição das peças na mesa virtual.
- Exportação da cena editada para STL e 3MF.
- Salvamento do projeto em JSON.
- Geração de guia de montagem em PDF.

A cor exibida no editor é uma informação visual do projeto. STL não armazena materiais/cores; para preservar informações de material, use 3MF ou outro formato compatível.

### 3. Estúdio de criação 3D

O estúdio possui três modos principais:

- **Foto:** importar uma imagem, visualizar a referência, informar parâmetros/dimensões e iniciar o fluxo de reconstrução.
- **Desenho:** desenhar/importar uma figura e convertê-la em geometria 3D.
- **Do zero:** criar formas primitivas e composições manualmente.

Ferramentas disponíveis incluem:

- formas primitivas e elementos gráficos como triângulo, retângulo, círculo, oval, quadrado, linha, seta, estrela, laço, esfera e cilindro;
- inclusão de texto 3D;
- importação de imagem como referência para desenho;
- limpeza do quadro de desenho;
- extrusão 3D da silhueta;
- criação opcional de placa 2.5D;
- inclusão de base e ajuste proporcional de altura;
- geração procedural de modelo a partir de descrição textual;
- geração de prompt e abertura do fluxo externo Nano Banana para referência visual.

O gerador procedural local é uma aproximação geométrica. Ele não equivale a uma reconstrução fotogramétrica detalhada.

### 4. IA e reconstrução de modelos

Há integrações separadas, com configurações próprias:

- **Gemini:** análise de imagem, aprimoramento de descrições/prompts e assistência no fluxo de criação. A chave é configurada pelo usuário.
- **Wonder3D / worker Kaggle:** envio de imagens para um worker externo configurado por Web App do Google Apps Script. O fluxo faz upload em blocos, acompanha a fila e recebe o resultado de reconstrução.
- **OpenAI + Blender:** endpoint de backend que interpreta imagem/descrição, produz um plano paramétrico de componentes e usa Blender para exportar STL ou GLB.
- **ONNX local (experimental):** a interface permite selecionar encoder e decoder ONNX locais. A disponibilidade do modelo depende dos arquivos fornecidos pelo usuário e da compatibilidade dos modelos.

Os serviços de IA não são incluídos nem ativados por uma chave fictícia. O usuário/administrador precisa configurar chaves, endpoints, worker e dependências válidas.

### 5. Fatiamento para FlashForge AD5X

O aplicativo possui interface para enviar o modelo editado ao backend de fatiamento e configurar:

- altura de camada;
- densidade de preenchimento;
- ativação de suportes;
- organização automática no fatiador.

O backend usa **OrcaSlicer CLI** com perfis de máquina, processo e filamento fornecidos por configuração. O perfil de máquina é validado para Flashforge AD5X com bico de 0,4 mm. O resultado inclui o projeto/arquivo de saída e estatísticas extraídas do G-code.

O fatiamento depende de um servidor com OrcaSlicer CLI e os três perfis corretamente instalados. A presença dos controles no app não significa que o motor esteja disponível no servidor.

### 6. Visualização e análise de G-code

- Importação de arquivo G-code.
- Prévia da trajetória em vista superior 2D e vista inclinada 3D.
- Navegação/seleção de camadas.
- Exibição de quantidade de camadas (marcadores do arquivo e metadado total informado pelo fatiador) e segmentos.
- Estatísticas de tempo e material quando presentes nos comentários do fatiador.
- Distribuição de extrusão por ferramenta.
- Identificação de ferramentas T0 a T3.
- Estimativa de massa e custo de filamento.

O parser de trajetória considera:

- movimentos lineares G0/G1;
- arcos G2/G3 no plano XY, com centro por I/J ou raio R;
- arcos de círculo completo por I/J;
- interpolação progressiva de Z em arcos helicoidais XY;
- modos de coordenadas absolutas/relativas G90/G91;
- extrusão absoluta/relativa M82/M83;
- seleção de ferramenta T0..T3;
- reset de coordenadas G92;
- unidades G20 (polegadas) e G21 (milímetros);
- linhas numeradas N... e remoção do sufixo de checksum `*n` para fins de visualização;
- limite configurável de segmentos para evitar crescimento ilimitado da prévia.

O parser não valida o checksum de transmissão. Ele apenas remove o sufixo para interpretar a linha. A prévia é uma ferramenta de inspeção visual e não substitui um validador de G-code do firmware/fatiador.

### 7. Calculadora de filamento

- Prioriza a massa real informada pelo fatiador, quando disponível.
- Caso não haja massa, estima a massa a partir do comprimento extrudado.
- Considera densidade, diâmetro do filamento, preço por kg e percentual de desperdício.
- Calcula massa base, desperdício, massa final, quilogramas e custo estimado.
- Valida entradas inválidas e evita apresentar custos quando os dados são insuficientes.

As densidades iniciais disponíveis na interface incluem PLA, PETG, ABS e TPU. Os parâmetros podem ser ajustados pelo usuário. O cálculo por comprimento assume seção transversal circular e densidade uniforme; portanto é uma estimativa, não uma medição.

### 8. Comunicação com a FlashForge AD5X

- Configuração e persistência das informações da impressora.
- Campo de endereço IPv4 e credenciais/check code.
- Teste de conexão e consulta/atualização de status.
- Seleção de arquivo G-code no dispositivo.
- Envio do G-code à impressora.
- Monitoramento/atualização de status quando suportado pelo endpoint.

A comunicação HTTP sem TLS é restrita no código a um endereço IPv4 privado e à porta LAN 8898. O dispositivo e a impressora precisam estar na mesma rede local e o firmware deve aceitar o protocolo utilizado.

## Arquitetura

### Visão em camadas

```text
┌───────────────────────────────────────────────────────────────┐
│                    Interface Metric3D                         │
│  HTML + CSS + JavaScript + Three.js                            │
│  Editor 3D | Criador | G-code | Fatiamento | Impressora         │
└──────────────────────────────┬────────────────────────────────┘
                               │
             ┌─────────────────┴─────────────────┐
             │                                   │
      Android WebView                     Electron Desktop
      MainActivity.kt                     main.cjs / preload.cjs
      Bridge @JavascriptInterface         janela desktop
      Android Keystore                    arquivos/assets web
             │                                   │
             └─────────────────┬─────────────────┘
                               │ HTTPS/HTTP conforme serviço
       ┌───────────────────────┼─────────────────────────┐
       │                       │                         │
 Backend FastAPI         Google Apps Script        FlashForge AD5X
 /v1/reconstruct         Worker Wonder3D           LAN privada :8898
 /v1/slice               upload/fila/resultado      status e G-code
 /v1/files
       │
       ├── OpenAI API: plano paramétrico a partir de imagem/descrição
       ├── Blender: geração/exportação de malha STL ou GLB
       └── OrcaSlicer CLI: fatiamento com perfis AD5X
```

### Aplicativo e interface

A interface principal está em `app/src/main/assets/index.html`. Ela concentra o layout, os controles e a lógica de interação do editor. A renderização 3D usa Three.js e módulos auxiliares locais.

O aplicativo Android é uma casca nativa Kotlin que hospeda essa interface em um WebView. O carregamento de assets usa `WebViewAssetLoader`, expondo os recursos locais por `https://appassets.androidplatform.net/assets/`. A comunicação JavaScript ↔ Android ocorre pela ponte `Android`, registrada com `addJavascriptInterface`.

O desktop é empacotado com Electron. `desktop/main.cjs` e `desktop/preload.cjs` implementam a casca desktop; os assets do editor são compartilhados com o aplicativo Android.

### Módulos JavaScript

| Arquivo | Responsabilidade |
|---|---|
| `index.html` | Interface, controles, fluxos do editor, integração dos módulos e renderização da aplicação. |
| `gcode-preview.js` | Parser de G-code, camadas, segmentos, arcos, duração e estimativa de filamento/custo. |
| `three-mf-bambu.js` | Leitura de 3MF Production com componentes externos, instâncias e transformações. |
| `drawing-solid.js` | Conversão de desenhos/silhuetas em geometria sólida. |
| `photo-object.js` | Utilitários do fluxo de criação a partir de imagem. |
| `reconstruction-core.js` | Contratos e validações de entrada/saída do pipeline de reconstrução. |
| `openscad/` | Local reservado ao runtime OpenSCAD fornecido separadamente. |

### Camada Android

Arquivo principal: `app/src/main/java/com/rodolpho/ad5xstudio/MainActivity.kt`.

Responsabilidades principais:

- criar e configurar o WebView;
- disponibilizar assets locais e diretório interno para runtime;
- abrir seletores de modelos, G-code, imagens e arquivos ONNX;
- fornecer callbacks da ponte JavaScript;
- persistir chaves e configurações sensíveis de forma criptografada usando Android Keystore e AES/GCM;
- executar chamadas de rede em executor de I/O;
- enviar imagens/3MF grandes ao worker em blocos;
- gerar/compartilhar documentos e tratar operações nativas Android;
- comunicar-se com a impressora na rede local.

O pacote Android permanece `com.rodolpho.ad5xstudio`, com minSdk 26, targetSdk 35 e compilação com JDK 17/Android SDK 36.

### Backend Python

Diretório: `backend/`.

- `app/main.py`: aplicação FastAPI, rotas, autenticação, reconstrução e fatiamento.
- `app/schemas.py`: modelos Pydantic e validação do plano paramétrico.
- `app/blender_worker.py`: script de automação Blender e exportação STL/GLB.
- `app/slicer.py`: descoberta do OrcaSlicer CLI, validação dos perfis, construção segura do comando e leitura das estatísticas G-code.
- `app/security.py`: validação de token Bearer com comparação de tempo constante.

Rotas documentadas no serviço:

| Rota | Método | Finalidade |
|---|---|---|
| `/health` | GET | Estado do serviço e disponibilidade das dependências. |
| `/v1/reconstruct` | POST | Reconstrução aproximada por imagem/descrição e exportação STL/GLB. |
| `/v1/files/{name}` | GET | Download de arquivo gerado. |
| `/v1/slicer/status` | GET | Verificação do OrcaSlicer e dos perfis. |
| `/v1/slice` | POST | Fatiamento de STL/3MF e geração de estatísticas. |

As rotas `/v1/*` exigem token Bearer. O serviço falha de forma fechada se `AD5X_API_TOKEN` não estiver configurado com pelo menos 32 caracteres.

## Fluxos principais

### Importar e editar um modelo

1. O usuário seleciona um STL/OBJ/3MF/SCAD.
2. O Android lê o arquivo e o encaminha pela ponte para o JavaScript.
3. O editor carrega a geometria na cena Three.js.
4. A peça pode ser selecionada, redimensionada, colorida, orientada e organizada na mesa.
5. O projeto pode ser salvo em JSON ou exportado como STL/3MF.

### Criar um modelo a partir de foto ou descrição

1. O usuário escolhe uma imagem e/ou informa uma descrição.
2. Seleciona o fluxo desejado (procedural local, Gemini, worker Wonder3D ou backend OpenAI/Blender).
3. O app valida a entrada e envia os dados ao serviço configurado.
4. O serviço retorna um arquivo ou plano de geometria.
5. O editor importa o resultado e valida se existe uma malha utilizável.
6. O usuário deve revisar a geometria antes de fatiar e imprimir.

### Fatiar e analisar

1. O usuário prepara o modelo e escolhe os parâmetros de camada, preenchimento e suportes.
2. O app envia o modelo ao endpoint `/v1/slice` com o token Bearer.
3. O backend valida o arquivo e os perfis, executa OrcaSlicer CLI e obtém o G-code.
4. O app carrega o G-code retornado.
5. O parser calcula trajetórias/camadas, ferramentas, tempo e material disponíveis.
6. A calculadora estima custo com os parâmetros de filamento.

### Enviar à impressora

1. O usuário configura IP e credenciais/check code.
2. O app valida o endereço como IPv4 privado.
3. O app consulta a impressora e apresenta o status retornado.
4. O usuário seleciona o G-code e solicita o envio.
5. O app informa o resultado da operação. A impressão física deve ser acompanhada conforme as recomendações do fabricante.

## Backend e serviços externos

### Variáveis de ambiente do backend

Consulte `backend/.env.example` e `backend/README.md`. As configurações principais incluem:

- `AD5X_API_TOKEN`: token aleatório longo exigido nas rotas protegidas.
- `OPENAI_API_KEY` e `OPENAI_MODEL`: credenciais/modelo disponíveis na conta OpenAI.
- `BLENDER_BIN`: executável Blender.
- `ORCASLICER_BIN`: executável OrcaSlicer CLI.
- `ORCA_MACHINE_PROFILE`: perfil de máquina AD5X.
- `ORCA_PROCESS_PROFILE`: perfil de processo.
- `ORCA_FILAMENT_PROFILE`: perfil de filamento.
- `OUTPUT_DIR`: diretório de arquivos gerados.
- `MAX_UPLOAD_MB`: limite de upload de imagem.
- `CORS_ORIGINS`: origens autorizadas.

O perfil da máquina é verificado para identificar AD5X e bico de 0,4 mm. Não use perfis de outra impressora como se fossem equivalentes.

### Wonder3D

O worker é um serviço externo, não um componente embarcado no APK. O aplicativo exige URL HTTPS de Web App Apps Script terminada em `/exec` e segredo de aplicação. Imagens e arquivos 3MF grandes são enviados em blocos; o worker deve estar implantado e acessível para que o fluxo funcione.

### Dependências de serviço

O aplicativo pode abrir e editar modelos localmente sem que todos os serviços de IA/fatiamento estejam configurados. Reconstrução em nuvem e fatiamento são capacidades dependentes de serviço. A comunicação LAN depende da impressora, do firmware e da rede.

## Segurança e dados locais

- Chaves Gemini, token do backend, segredo/URL Wonder3D e configurações da impressora são armazenados no Android usando Android Keystore e criptografia AES/GCM.
- O token do backend é enviado como cabeçalho `Authorization: Bearer` nas rotas protegidas.
- O backend compara tokens com `hmac.compare_digest`.
- Uploads de imagem têm limite configurável e validação de MIME.
- A reconstrução valida limites de dimensão/coordenadas do plano antes de gerar a malha.
- O upload de 3MF grande usa blocos e limites explícitos para tamanho/quantidade de blocos.
- A comunicação LAN HTTP sem TLS é destinada somente à rede privada da impressora; não exponha esse endpoint na internet.

Não coloque chaves reais em commits, arquivos versionados, screenshots ou issues públicas. Use secrets do ambiente de hospedagem.

## Estrutura do repositório

```text
Metric3D/
├── app/
│   ├── build.gradle.kts
│   └── src/main/
│       ├── AndroidManifest.xml
│       ├── java/com/rodolpho/ad5xstudio/MainActivity.kt
│       ├── assets/
│       │   ├── index.html
│       │   ├── gcode-preview.js
│       │   ├── three-mf-bambu.js
│       │   ├── drawing-solid.js
│       │   ├── photo-object.js
│       │   ├── reconstruction-core.js
│       │   └── openscad/
│       └── res/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── schemas.py
│   │   ├── slicer.py
│   │   ├── blender_worker.py
│   │   └── security.py
│   ├── requirements.txt
│   ├── Dockerfile
│   └── README.md
├── desktop/
│   ├── main.cjs
│   ├── preload.cjs
│   └── assets/
├── tests/
│   ├── gcode-preview.test.mjs
│   ├── ui-workflow.test.mjs
│   ├── three-mf-bambu.test.mjs
│   ├── reconstruction-core.test.mjs
│   ├── photo-object.test.mjs
│   └── ...
├── .github/workflows/metric3d-ci.yml
├── package.json
├── settings.gradle.kts
├── build.gradle.kts
└── README.md
```

## Requisitos e instalação

### Android

- JDK 17.
- Android SDK com plataforma 36 e Build Tools 36.0.0.
- Gradle Wrapper incluído no repositório.
- Dispositivo Android 8.0 (API 26) ou superior.

### JavaScript e desktop

- Node.js 22 para executar a suíte de testes e ferramentas do projeto.
- Para desktop Windows, dependências npm instaladas e ambiente Windows para gerar instaladores/portable via electron-builder.

### Backend

- Python 3.12.
- Dependências listadas em `backend/requirements.txt`.
- Blender instalado e acessível por `BLENDER_BIN` para reconstrução.
- OrcaSlicer CLI e perfis compatíveis com AD5X para fatiamento.
- Chaves/segredos dos serviços externos que forem utilizados.

Instale as dependências JavaScript:

```bash
npm ci
```

Instale as dependências do backend:

```bash
python -m pip install -r backend/requirements.txt
python -m pip install pytest
```

## Build e execução

### APK Android (debug)

Windows PowerShell:

```powershell
.\gradlew.bat exportMetric3DDebugApk
```

Linux/macOS:

```bash
bash ./gradlew exportMetric3DDebugApk
```

Saída esperada:

```text
outputs/Metric3D_3_0_0_debug.apk
```

Esse é um APK debug para testes. A existência do caminho no README não significa que o arquivo exista na cópia local: confirme a execução Gradle e o resultado antes de distribuir.

### Aplicação desktop Windows

```bash
npm ci
npm run desktop
```

Para empacotar:

```bash
npm run desktop:dist
```

Os artefatos são gerados em `outputs/windows`.

### Backend local

A forma de execução depende do ambiente de hospedagem e das variáveis de ambiente. Um exemplo comum com FastAPI é:

```bash
cd backend
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Configure primeiro as variáveis de ambiente descritas em `backend/README.md` e não exponha o serviço sem autenticação.

## Testes e integração contínua

Execute:

```bash
npm test
python -m pytest backend -q
```

A suíte JavaScript usa o test runner nativo do Node.js e cobre parser G-code, estimativas de filamento, fluxos da interface, 3MF Production, validação de reconstrução e contratos de integração. A suíte Python cobre as rotas/backend, segurança e utilitários de fatiamento.

O workflow `.github/workflows/metric3d-ci.yml` executa em push para `main` e branches `feature/**`, além de pull requests para `main`:

1. testes JavaScript em Node.js 22;
2. testes do backend em Python 3.12;
3. build do APK debug com JDK 17 e Android SDK 36;
4. upload do artefato `Metric3D-3.0.0-debug-apk` com retenção de 14 dias.

O APK da revisão só deve ser considerado pronto quando o job Android e o upload do artefato concluírem com sucesso.

## Limitações e itens em evolução

- A prévia G-code é uma visualização e não executa simulação física completa de colisões, aceleração, pressão, fluxo ou comportamento térmico.
- Arcos G2/G3 são interpretados no plano XY. Planos G18/G19 e outros modos específicos de firmware ainda precisam de implementação/validação.
- Linhas numeradas e checksums são normalizados para visualização; o checksum não é verificado.
- A reconstrução de imagem baseada em componentes primitivos é aproximada e requer inspeção e reparo de malha antes de imprimir.
- A exportação STL não preserva cores/materiais.
- O runtime OpenSCAD e os modelos ONNX não são fornecidos automaticamente.
- A disponibilidade de Gemini, OpenAI, Wonder3D/Kaggle, Blender e OrcaSlicer depende das respectivas credenciais, versões e instalações.
- A comunicação LAN deve ser validada com a versão específica de firmware AD5X e com a impressora real.
- O build CI gera APK debug; assinatura de release, distribuição na loja e atualização automática não fazem parte desse pipeline.

## Compatibilidade e validação física

O foco de integração é a FlashForge AD5X. O fatiamento deve usar perfis oficiais/corretos para a máquina, processo e filamento. Antes de iniciar uma impressão:

1. revise escala, orientação, posicionamento e dimensões;
2. confirme material, cor, bico, altura de camada, preenchimento e suportes;
3. inspecione o G-code e os avisos do fatiador;
4. confirme a mesa, o estado da impressora e a primeira camada;
5. acompanhe a impressão conforme as orientações do fabricante.

Os testes automatizados validam lógica, contratos e build de software. Eles não substituem testes de impressão física na AD5X.

## Histórico recente

- **G-code:** suporte a G2/G3 com centros I/J ou raio R, círculos completos e interpolação de Z em arcos helicoidais.
- **G-code:** parser com ferramentas independentes, retrações, G20/G21, G90/G91, M82/M83, G92 e limites de segmentos.
- **Compatibilidade adicional:** suporte a linhas numeradas e remoção do sufixo de checksum para leitura da prévia (sem validação criptográfica do checksum).
