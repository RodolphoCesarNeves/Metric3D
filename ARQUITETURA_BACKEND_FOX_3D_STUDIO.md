# Arquitetura proposta — Fox 3D Studio 2.9.0

## Objetivo

Ao abrir o APK, o usuário consegue enviar uma reconstrução ou fatiamento sem iniciar notebook ou servidor manualmente. Arquivos e fila ficam persistentes no Google Drive. A GPU é acionada apenas quando existe trabalho.

## O que a infraestrutura gratuita consegue garantir

Não existe uma opção Google gratuita que mantenha uma GPU de inferência ligada continuamente. Apps Script e Drive servem para controle e armazenamento, não para executar Wonder3D. Cloud Run pode hospedar APIs CPU com escala a zero dentro das cotas, mas GPUs são cobradas. Kaggle oferece GPU sem cobrança direta, porém com cota, fila e limite de sessão. Portanto, a arquitetura pode automatizar o início e a recuperação de sessões, mas não garantir processamento ilimitado ou disponibilidade diária da GPU.

## Arquitetura recomendada

```text
Fox 3D Studio (APK)
  ├─ HTTPS + segredo do app → Apps Script (API e fila durável)
  ├─ arquivos de entrada/saída → Google Drive
  ├─ reconstrução 3D → Kaggle GPU sob demanda
  └─ fatiamento → API CPU HTTPS com OrcaSlicer (Cloud Run ou equivalente)
```

### Reconstrução 3D

1. O APK envia a imagem ao Drive e cria a tarefa na fila do Apps Script.
2. O Apps Script local agora tem uma rotina de launcher para verificar e solicitar a execução do notebook Kaggle pela API, usando credencial guardada em **Script Properties**. A chave Kaggle nunca é enviada ao APK.
3. O notebook é executado em lote, usa o dataset privado persistente de pesos Wonder3D, processa a fila e grava o STL/GLB no Drive.
4. O APK consulta o estado da tarefa. Se a cota Kaggle estiver indisponível, mantém a tarefa na fila e informa que ela aguarda GPU; não a marca como falha permanente.

O notebook atual é um worker de polling contínuo. O launcher acrescentado tem bloqueio de concorrência, cooldown e verificação de estado antes de publicar uma execução; ainda precisa ser publicado e validado com a conta real, a chave API e o notebook na pasta Drive `ambiente`. Uma sessão Kaggle tem duração limitada e pode não iniciar imediatamente.

### Fatiamento

O APK envia o modelo STL/3MF à API HTTPS; a API valida um token Bearer, executa OrcaSlicer com perfis oficiais AD5X e devolve G-code e metadados. O app agora guarda o token no Android Keystore e o anexa às operações protegidas. O Dockerfile está preparado para instalar OrcaSlicer 2.5.1 e os perfis oficiais durante o build, mas ainda é necessário completar e validar o build da imagem/container. Cloud Run CPU pode escalar a zero, porém requer projeto de nuvem e faturamento; o uso gratuito é limitado por cotas.

### Credenciais e proteção

- Segredo do app: permanece cifrado no Android Keystore.
- Token Kaggle: fica somente nas Script Properties, com acesso restrito aos editores do Apps Script.
- API de fatiamento: autenticação por token curto/rotativo ou identidade Google; nunca expor endpoint anônimo.
- Aplicar limites de tamanho, tipo de arquivo, tempo por tarefa, concorrência e limpeza de temporários.
- Não registrar tokens, imagens ou conteúdo de credenciais em logs.

## Configuração única necessária

1. Substituir todo o conteúdo de `Código.gs` no Apps Script pela versão local atual e publicar como Web App.
2. Anexar ao notebook Kaggle o dataset privado dos pesos e conferir GPU/Internet/Secrets.
3. Criar uma credencial Kaggle para a API e guardá-la nas Script Properties; validar uma chamada de status e uma execução de teste.
4. Implantar a API de fatiamento com HTTPS, OrcaSlicer e perfis AD5X, configurar autenticação e salvar a URL no APK.
5. Fazer teste ponta a ponta no APK instalado: upload, fila, reconstrução, download, fatiamento e recuperação após sessão Kaggle expirar.

Essas etapas são de configuração/implantação na conta do usuário; o código local preparado não muda o Apps Script já publicado, não inicia Kaggle remotamente por si só e não coloca um serviço Cloud Run no ar.

## Estado atual conhecido

- O Apps Script local tem fila persistida em Drive e evita a colisão lexical `allowedFolderId`; a implantação remota ainda precisa ser substituída integralmente e republicada.
- O worker Kaggle atual permanece em polling. O launcher agora está no Apps Script local, mas não foi publicado nem validado contra a conta Kaggle.
- As rotas FastAPI `/v1/*` agora exigem `AD5X_API_TOKEN`; o Dockerfile tenta incluir OrcaSlicer/perfis oficiais. O container e as chamadas com token precisam passar validação antes da implantação.
- O APK tem campo de chave do backend, salva o segredo com Android Keystore e envia Bearer nas chamadas; não está conectado a um serviço de fatiamento implantado.
- Assim, o APK atual **não está pronto para operar diariamente apenas ao ser aberto**. Primeiro é preciso concluir e testar as implantações externas listadas acima.

## Critérios de pronto

- Abrir o APK e enviar um modelo sem iniciar Kaggle manualmente.
- Lançamento idempotente: várias solicitações não criam execuções Kaggle duplicadas.
- Cota/indisponibilidade Kaggle mostrada como espera recuperável e tarefa preservada no Drive.
- Sessão encerrada detectada, com tentativa automática de retomada sujeita à cota.
- Fatiar STL/3MF com perfis AD5X por HTTPS, sem expor serviço sem autenticação.
- Teste de ponta a ponta em celular real e verificação de um segundo uso depois de expirada a sessão Kaggle.
