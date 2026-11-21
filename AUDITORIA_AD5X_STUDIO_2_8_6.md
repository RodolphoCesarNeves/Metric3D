# AD5X Studio 2.8.6 — prévia de camadas e estimativas

## Implementado
- Prévia 2D de trajetórias G-code até a camada selecionada.
- Controle deslizante para navegar entre camadas.
- Diferenciação visual entre movimentos de extrusão e deslocamento.
- Leitura dos metadados OrcaSlicer para tempo estimado, material em gramas/mm e total de camadas.
- Estimativa alternativa de massa a partir do comprimento de filamento e densidade selecionada (PLA/PETG/ABS/TPU) quando o G-code não fornece gramas.
- Calculadora de custo com preço do filamento por kg informado pelo usuário.
- Limite de 120 mil segmentos para reduzir consumo de memória em celulares.
- Endpoint de fatiamento retorna também estatísticas extraídas do G-code.

## Limitações
- Prévia é 2D de trajetórias XY acumuladas até a camada selecionada; não é renderizador 3D de toolpath.
- A prévia limita-se aos primeiros 120 mil movimentos em G-code muito grande.
- Estimativa de custo depende do preço/kg informado. Massa calculada a partir de comprimento é aproximada e usa diâmetro de 1,75 mm.
- Tempo é o valor estimado pelo OrcaSlicer; não é garantia do tempo real.
- Nenhum fatiamento real foi executado nesta sessão: exige OrcaSlicer CLI e presets AD5X válidos no backend.
- APK não foi compilado nesta sessão por indisponibilidade de distribuição Gradle.

## Validação
- Testes JS para metadados, camadas, movimentos relativos, limites e formatação de tempo.
- Teste do endpoint verifica retorno das estatísticas usando CLI simulado.
