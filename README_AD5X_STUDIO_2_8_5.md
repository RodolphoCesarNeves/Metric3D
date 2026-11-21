# AD5X Studio 2.8.5 — Fatiamento integrado

## O que mudou
- Nova etapa **Preparar e fatiar para AD5X** dentro do aplicativo.
- O app exporta a cena editada para 3MF e envia ao backend HTTPS.
- O backend executa OrcaSlicer CLI com preset de máquina AD5X 0.4, processo e filamento configurados.
- Controles de altura de camada, preenchimento, suportes e organização opcional.
- G-code gerado retorna ao aplicativo e fica pronto na etapa **Conectar e enviar à impressora**.
- Botão de verificação informa se o motor e os perfis estão instalados no backend.

## Importante: o fatiador ainda exige configuração do servidor
O APK não inclui o motor OrcaSlicer. O servidor backend deve possuir o binário Linux e os três presets JSON exportados do Orca-Flashforge:
1. Máquina: Flashforge AD5X 0.4 nozzle.
2. Processo: por exemplo 0.20 mm Standard.
3. Filamento: por exemplo Generic PLA, ou o material realmente carregado.

Consulte `backend/README.md` e `backend/.env.example`. O endpoint `GET /v1/slicer/status` precisa retornar `ready: true` antes de fatiar.

## Instalação do app
Abra a pasta `ad5x27work` no Android Studio. O identificador da versão é `2.8.5-orcaslicer-integration` (versionCode 19). Compile com `Build > Assemble Project`.

## Testes desta entrega
- JavaScript do visualizador: verificação sintática aprovada.
- Node: 32 testes aprovados.
- Python backend: 3 testes aprovados, incluindo execução simulada do endpoint de fatiamento com CLI falso.
- Não foi possível compilar APK neste ambiente porque `services.gradle.org` não estava acessível.
- Não foi executado fatiamento real: este ambiente não contém o binário OrcaSlicer nem os presets reais exportados do usuário.

## Segurança e revisão
Proteja o backend com autenticação e HTTPS antes de expô-lo à internet. Revise primeira camada, orientação, suportes, perfil de filamento e canais IFS no G-code antes de iniciar uma impressão real.
