# AD5X Studio 2.9.0 — Conversão local STL para 3MF

## Implementado
- Ação dedicada **Converter STL para 3MF** na seção de abertura do modelo.
- Conversão executada no próprio WebView/Android, sem backend HTTP/HTTPS.
- Reutiliza o exportador 3MF do editor para gravar a malha atualmente carregada, incluindo as transformações e cores disponíveis no editor.
- Nomeia o arquivo como `<nome>_convertido.3mf`.
- Mantém também a ação geral **Exportar 3MF editável** para OBJ/3MF e outros modelos carregados.
- Informa que STL não contém cores/materiais e que o 3MF gerado é geometria editável, não um arquivo fatiado.

## Como usar
1. Abra um arquivo STL no AD5X Studio.
2. Ajuste escala, posição ou cor, se desejar.
3. Toque em **Converter STL para 3MF**.
4. O aplicativo salva `<nome>_convertido.3mf` pelo mecanismo de arquivos Android.
5. Abra o 3MF no Orca-Flashforge para configurar perfil AD5X e fatiar antes de imprimir.

## Limitações
- Conversão não é fatiamento. O 3MF gerado não contém trajetórias de impressão nem G-code.
- STL não possui dados de cor, materiais, orientação de impressão ou perfil de filamento; uma cor padrão é aplicada na importação e as cores escolhidas no editor podem ser exportadas.
- Um STL importado é normalmente uma única malha. A conversão não separa automaticamente shells desconectados em objetos independentes.
- O teste de abertura na FlashForge AD5X e no Orca-Flashforge deve ser realizado em dispositivo real.

## Validação
- `npm test`: 36 testes aprovados.
- Sintaxe do módulo JavaScript verificada com `node --check` após extração do script module.
- APK não declarado como compilado/testado nesta entrega.
