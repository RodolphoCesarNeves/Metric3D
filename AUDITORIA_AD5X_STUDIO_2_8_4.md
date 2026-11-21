# AD5X Studio 2.8.4 — Original, organização opcional e exportação 3MF

## Implementado
- A importação não reorganiza mais as peças automaticamente. A disposição recebida é preservada no visualizador.
- Novo botão **Organizar peças na mesa** executa a distribuição em área útil de 214 × 214 mm, com espaçamento de 3 mm e escala uniforme quando necessário.
- Novo botão **Restaurar disposição original** recupera posição, rotação e escala dos nós da cena capturados após a importação.
- **Centralizar conjunto** apenas desloca o conjunto inteiro para a mesa, sem distribuir individualmente as peças.
- Exportação 3MF habilitada: cria pacote ZIP 3MF Core com `3D/3dmodel.model`, relações, tipos de conteúdo, malhas separadas e cores básicas por material. As transformações são aplicadas às coordenadas exportadas.
- A interface informa que o 3MF exportado é um projeto 3D editável, não um arquivo fatiado pronto para imprimir. Deve ser aberto no Orca-Flashforge para fatiar e gerar 3MF de placa fatiada ou G-code.
- Após upload com impressão imediata desativada, a interface explica como localizar o arquivo na memória da AD5X.
- Versão Android: versionCode 18, versionName 2.8.4-original-3mf-export.

## Limites importantes
- Exportador 3MF gera geometria triangular e cores básicas por malha/material. Não preserva suportes, perfis de fatiamento, parâmetros de impressora, pintura por face avançada, texturas, thumbnails ou metadados proprietários do Bambu/Orca.
- O exportado é 3MF de modelo (não sliced 3MF). Para impressão, é obrigatório fatiar no Orca-Flashforge com perfil AD5X.
- Organização usa caixas delimitadoras; peças de formas irregulares podem ter espaços vazios entre elas.
- O código foi verificado sintaticamente e passou nos testes Node automatizados. Não houve execução em Android real, validação de reabertura em Orca-Flashforge nem impressão física nesta sessão. APK não foi compilado.

## Testes
- `node --check` do módulo JavaScript: aprovado.
- `npm test`: 31 testes aprovados, 0 falhas.
