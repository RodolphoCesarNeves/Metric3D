# Fox 3D Studio 2.9.0

Fox 3D Studio 2.9.0 oferece versões Android e desktop Windows para preparar e editar modelos 3D para impressão, com foco na FlashForge AD5X. O projeto reúne APK, aplicativo desktop Windows, API de fatiamento, API/fila do Google Apps Script e worker GPU do Kaggle. Consulte [README_WINDOWS.md](README_WINDOWS.md) para compilar e executar a versão desktop.

## Para que serve

- Criar e editar modelos na interface 3D do celular e importar/exportar formatos de modelo.
- Enviar uma imagem para uma fila persistente no Google Drive e solicitar reconstrução 3D pelo worker Wonder3D no Kaggle.
- Preparar fatiamento de STL/3MF via OrcaSlicer executado numa API Python de servidor, e revisar o G-code resultante no app.
- Integrar os recursos e fluxos de preparação da impressora AD5X descritos nos documentos históricos deste repositório.

Uma imagem 2D não contém informação sobre as faces ocultas. A reconstrução por IA estima a geometria ausente; a malha precisa ser inspecionada, corrigida e validada antes da impressão. A reconstrução não roda na GPU do telefone.

## Arquitetura

```mermaid
flowchart LR
    A[Fox 3D Studio Android\nWebView + ponte Kotlin] -->|HTTPS: tarefa e status| B[Google Apps Script\nAPI, autenticação e fila]
    W[Fox 3D Studio Windows\nElectron + interface compartilhada] -->|HTTPS: tarefa e status| B
    B -->|arquivos e estado durável| C[(Google Drive)]
    B -. inicia sob demanda via API Kaggle .-> D[Kaggle Notebook\nworker Wonder3D + GPU]
    D -->|consulta tarefas / publica resultados| B
    D --> C
    A -->|HTTPS + Bearer: modelo 3MF/STL| E[Backend FastAPI]
    W -->|HTTPS + Bearer: modelo 3MF/STL| E
    E --> F[OrcaSlicer + perfis FlashForge AD5X]
    F -->|G-code e 3MF fatiado| E
    E --> A
```

### Componentes

| Caminho | Responsabilidade |
| --- | --- |
| `app/` | Interface compartilhada do app e APK Android: edição 3D no WebView, importação/exportação, recursos locais e identidade Fox 3D Studio. |
| `desktop/` | Aplicativo Windows Electron: diálogos de arquivos, DPAPI, Apps Script/Kaggle, Gemini, LAN AD5X, PDF e runtime OpenSCAD. |
| `cloud/Code.gs` | Web App Apps Script: autenticação, upload/download por blocos, fila persistida no Drive, status e launcher Kaggle opcional. |
| `kaggle/worker.py` | Worker GPU: consulta a fila, prepara Wonder3D/Instant-NSR, reconstrói e devolve malhas STL/GLB. |
| `kaggle/AD5X_Studio_2_9_0_worker.ipynb` | Notebook bootstrap que prepara e executa o worker; `build_notebook.py` o regenera a partir do Python local. |
| `backend/` | API FastAPI e container para tarefas de reconstrução alternativa e fatiamento OrcaSlicer, protegido por token Bearer. |
| `tests/` | Testes JavaScript para fila, interface, visualização G-code, importação/edição de modelos e reconstrução. |
| `AUDITORIA_*.md`, `README_*.md` | Histórico de funcionalidades, correções e decisões das versões anteriores e da 2.9.0. |

## Estado e dependências externas

O código-fonte e os artefatos de configuração locais estão neste repositório. Para os fluxos em nuvem operarem, cada componente remoto precisa estar configurado e atualizado na conta correspondente:

- **Apps Script/Drive:** publicar `cloud/Code.gs`, configurar as pastas e propriedades do script e autorizar os acessos necessários.
- **Kaggle:** importar o notebook, anexar o dataset privado de pesos (recomendado), habilitar GPU/Internet, configurar Secrets e cota. A API pode solicitar início sob demanda se o launcher estiver configurado, mas a GPU não fica permanentemente ativa e a cota/disponibilidade do Kaggle controla as execuções.
- **Fatiamento:** hospedar o container `backend/` com HTTPS, `AD5X_API_TOKEN`, OrcaSlicer e perfis AD5X. O APK não executa esse motor sozinho. Uma implantação Cloud Run ou equivalente pode requerer faturamento e está sujeita às cotas do provedor.

O código local não atualiza sozinho as versões publicadas do Apps Script, do notebook Kaggle ou do servidor. A documentação em `cloud/README.md`, `kaggle/README.md`, `backend/README.md` e `ARQUITETURA_BACKEND_FOX_3D_STUDIO.md` descreve a configuração e os limites. A confirmação ponta a ponta depende de uma chamada autenticada real e de uma execução bem-sucedida em cada serviço.

## Credenciais e dados

- Não armazene chaves Kaggle, tokens do backend, segredos Apps Script, arquivos `.env`, `local.properties`, keystores de assinatura ou credenciais em commits.
- Configure credenciais em **Script Properties**, **Kaggle Secrets** ou no gerenciador de Secrets do servidor, conforme o componente.
- O app guarda o token do backend no Android Keystore. Como o app é pessoal, proteja o aparelho e revogue o token no servidor se ele for perdido ou comprometido.
- O Drive persiste fila e arquivos de entrada/saída; a sessão de GPU, os pacotes e arquivos temporários do Kaggle podem desaparecer ao reiniciar.
- Publique este projeto como **privado**: os IDs usados para localizar pastas/arquivos Google pertencem à configuração da sua conta e devem ficar restritos. A publicação do código não altera as implantações ativas dos serviços.

## Compilar o APK no Windows

Requisitos: JDK 17, Android SDK com plataforma/build tools compatíveis e acesso às dependências Gradle. Na pasta do projeto:

```powershell
./gradlew.bat exportFoxDebugApk
```

O artefato é gerado em `outputs/Fox_3D_Studio_2_9_0_debug.apk`. Para uma compilação debug comum, use `./gradlew.bat assembleDebug`. O APK debug usa assinatura de desenvolvimento e não é uma publicação de Play Store. Os arquivos do APK compilado e caches de build são ignorados pelo Git.

## Testes locais

```powershell
npm test
python -m pytest backend
```

No último registro de validação local deste projeto, a suíte JavaScript passou com 50 testes e os testes Python do backend passaram com 5 testes. Esse resultado não comprova conexão autenticada com Apps Script, execução GPU Kaggle nem disponibilidade de um backend remoto.

## Histórico

As notas `README_AD5X_STUDIO_*.md`, `README_3D_ESTILOS_CORES_CAMERA.md`, `README_SCAD_AUTO.md` e `AUDITORIA_*.md` preservam o histórico das funcionalidades e correções anteriores. `README_AD5X_STUDIO_2_9_0_STL_3MF.md` e `AVALIACAO_FATIADOR_LOCAL_ANDROID_2_8_9.md` detalham decisões sobre edição 3MF e fatiamento.
