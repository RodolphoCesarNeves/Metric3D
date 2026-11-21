# AD5X Studio 2.4.2 — hotfix de fluxo Hybrid

## Corrigido nesta revisão
- A importação de uma nova foto/desenho deixa de disparar automaticamente o gerador anterior.
- Ao importar uma nova referência, o modelo 3D anterior é removido do visualizador para evitar a impressão de que a nova imagem foi convertida.
- O fluxo de foto ganhou a ação explícita **Analisar e construir modelo 3D**: envia a imagem ao Gemini, aguarda o callback e só então tenta um construtor compatível.
- Falhas de análise cancelam a geração pendente e exibem erro, em vez de deixar um estado ambíguo.
- Importar um desenho não gera automaticamente placa/relevo. A placa 2.5D exige ação explícita.
- A interface declara que a escultura volumétrica anatômica 3D ainda não está disponível.

## Limitações reais que permanecem
- O construtor de recipiente é paramétrico e inicial; não é fotogrametria nem reconstrução completa da embalagem.
- Pessoas e personagens classificados pelo Gemini ainda não têm construtor 3D volumétrico implementado. O fluxo informa isso e não cria um boneco genérico.
- Desenhos ainda não são decompostos em cabeça, tronco, membros e detalhes com reconstrução 3D completa. A opção 2.5D continua sendo somente relevo/extrusão.
- Nano Banana produz imagens de referência, não arquivos de malha 3D.
- Não foi possível declarar o APK validado: o Gradle/Android não foi compilado nesta execução. Testes Node e análise sintática JavaScript foram executados.

## Validação executada
- `node --test tests/*.test.mjs`: 9 testes aprovados.
- `node --check` nos scripts JavaScript extraídos do `index.html`: aprovado.
