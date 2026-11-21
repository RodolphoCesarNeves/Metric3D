# AD5X Studio 2.8.5 — integração de fatiamento OrcaSlicer

## Implementado
- Nova seção de preparação/fatiamento no app Android.
- Envio do modelo editado (exportação 3MF da cena atual) ao backend.
- Controles de altura de camada (0,12–0,28 mm), preenchimento (0–100%), suportes e organização opcional.
- Endpoint `GET /v1/slicer/status` para verificar executável e perfis.
- Endpoint `POST /v1/slice` que chama OrcaSlicer CLI sem shell, com timeout, limite de upload, validação de extensão/ZIP e parâmetros permitidos.
- Retorno do G-code ao app e carregamento automático no fluxo de envio LAN da AD5X.
- Retorno opcional do 3MF fatiado e estatísticas quando produzidos pelo CLI.
- Versão Android 2.8.5, versionCode 19.

## Dependências externas obrigatórias
O OrcaSlicer CLI NÃO está embutido no APK nem neste pacote. O servidor precisa ter o executável e três presets JSON compatíveis: máquina Flashforge AD5X 0.4, processo e filamento. Configure `ORCASLICER_BIN`, `ORCA_MACHINE_PROFILE`, `ORCA_PROCESS_PROFILE` e `ORCA_FILAMENT_PROFILE` no `.env`. `GET /v1/slicer/status` retorna `ready:false` até que tudo esteja presente.

## Limites
- Sem backend configurado, o botão de fatiar informa o que falta; não há fatiamento local no Android.
- A integração usa CLI headless oficial do OrcaSlicer. Não foi incluído preview de toolpaths por camada nem editor completo de suportes/pintura.
- A atribuição de filamentos multicoloridos e canais IFS deve ser confirmada no preset e revisada antes de imprimir.
- O APK não foi compilado nesta sessão. Não foi executado um fatiamento real porque o ambiente não contém o binário OrcaSlicer nem os presets AD5X exportados pelo usuário.

## Testes executados
- `node --check` no JavaScript embutido (extraído para arquivo temporário).
- `npm test` (suíte do projeto).
- `python -m compileall` no backend.
- Testes unitários do construtor de comando e detecção de presets (quando pytest disponível).

## Resultado da rodada de validação
- Node: 32/32 aprovados.
- Python: 3/3 aprovados (inclui endpoint com executável OrcaSlicer simulado).
- JavaScript ES module: `node --check` aprovado.
- Backend: `python -m compileall` aprovado.
- Build Android: bloqueado porque Gradle 8.9 não estava em cache e `services.gradle.org` não resolveu no ambiente.
