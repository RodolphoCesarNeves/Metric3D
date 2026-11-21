# AD5X Studio 2.8.7 — percurso 3D, ferramentas e monitoramento

## Novidades
- Vista inclinada 3D do percurso G-code, com Z projetado verticalmente e navegação pela camada selecionada.
- Cores de percurso por ferramenta T0–T3; deslocamentos sem extrusão aparecem em tom neutro.
- Leitura do comprimento extrudado por ferramenta T0–T3 no G-code.
- Atualização manual do status da AD5X e opção de consulta automática a cada 10 segundos enquanto o aplicativo está visível.
- Mantém a vista superior 2D, custo, tempo, envio LAN e fluxos anteriores.

## Limitações importantes
- A vista 3D é uma projeção visual das linhas XY e da altura Z, não uma simulação física de volume, colisão, fluxo ou temperatura.
- A distribuição T0–T3 é lida dos comandos já existentes no G-code. Esta versão não cria atribuições multicoloridas nem altera o perfil IFS do OrcaSlicer; faça a atribuição no fatiador e confirme na impressora.
- O monitor consulta o status pela ponte LAN já existente; não há vídeo/câmera nem telemetria detalhada de todos os sensores.
- A consulta automática para quando o usuário desmarca a opção; ao sair do app, a atualização não continua em segundo plano.
- Fatiamento real ainda depende do OrcaSlicer CLI e dos perfis AD5X configurados no backend.

## Testes
- Testes Node.js para parser, camadas, ferramentas, movimentos relativos e metadados.
- Verificação sintática do JavaScript da interface.
- APK não compilado nesta sessão; requer Android Studio/Gradle e dependências disponíveis.
