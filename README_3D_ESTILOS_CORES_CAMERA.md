# AD5X Studio 1.3.0 — estilos, cores e câmera

## Melhorias
- A câmera orbital fica limitada ao hemisfério superior da mesa para não atravessar o plano de impressão e mostrar sua face inferior preta.
- Os estilos Funko, personalizado, realista estilizado e busto usam proporções e composição geométrica diferentes. Alterar o seletor refaz a figura quando uma figura de foto já está ativa.
- Paleta inicial neutra e editável; seletor de partes lista cada malha nomeada e permite trocar sua cor individualmente.
- A edição de cor geral também continua atuando na peça selecionada.

## Limite essencial
A montagem continua sendo um boneco procedural de referência, não IA de reconstrução da pessoa da foto. Uma imagem única não contém geometria completa de costas e laterais. Para alta fidelidade facial é necessário integrar e executar um modelo de imagem-para-3D real; o runtime ONNX sem pesos e sem pipeline não faz isso.

## Validação
Projeto empacotado; não foi compilado nem testado no aparelho. Recompile no Code on the Go e valide:
1. girar câmera até olhar por baixo: ela deve parar antes de atravessar a mesa;
2. gerar um boneco, trocar estilo: a geometria deve ser reconstruída com proporções distintas;
3. selecionar parte e trocar cor: somente aquela peça deve mudar.
