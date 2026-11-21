# AD5X Studio 2.5.3 — Hybrid Gemini + Nano Banana

## Objetivo desta revisão

Corrigir a baixa qualidade do modelo procedural criado por descrição, tornar explícito o limite do conversor de desenhos e melhorar o diagnóstico de timeout do Gemini sem substituir a chave salva no Android Keystore.

## Alterações 2.5.3

- O modelador por descrição agora usa volumes orgânicos sobrepostos, com cabeça/mandíbula/orelhas, olhos/íris/pupilas, nariz, boca, sobrancelhas, cabelo, peitoral, abdômen, membros segmentados, mãos/dedos, botas, cinto, escudo e capa quando a descrição pede super-herói.
- A geometria continua procedural e aproximada. Não é uma reconstrução neural, não copia fielmente uma pessoa ou personagem apenas a partir do texto e precisa de inspeção de malha antes da impressão.
- O comando de desenho foi renomeado para **Extrusão 3D da silhueta (frente + espessura)**. O app não apresenta mais essa operação como escultura anatômica em 360°.
- A espessura padrão da extrusão caiu de 18 mm para 8 mm (faixa de 4 a 16 mm) para evitar placas excessivamente grossas.
- A imagem enviada ao Gemini é reduzida para até 960 px e JPEG qualidade 72% antes da requisição.
- Timeout de conexão passou para 25 s e de resposta para 120 s; erros agora indicam a etapa da requisição (conexão, envio ou espera da resposta).
- Modelo mantido: `gemini-3.8-flash`; raciocínio LOW; chave continua criptografada no Android Keystore.
- Mantido o fluxo híbrido sem Tencent e sem Tripo. Nano Banana continua sendo gerador de referência visual, não exportador de malha STL/OBJ.

## Limitações não resolvidas

- Escultura fiel de personagem a partir de uma única imagem: não implementada. Uma foto frontal não revela costas, laterais e volumes ocultos.
- Conversão de desenho para personagem anatômico 3D: não implementada. A extrusão preserva a silhueta frontal, mas não separa e reconstrói braços, pernas, cabeça e detalhes como peças orgânicas.
- Reconstrução por múltiplas vistas/ONNX: runtime pode carregar arquivos, mas os modelos de inferência e a reconstrução de malha não estão incluídos/ativados.
- A geometria procedural por texto é um avanço de modelagem paramétrica, não substitui uma malha artística de alta qualidade.

## Testes

- `npm test`: 16/16 testes automatizados aprovados.
- `node --check` nos módulos JS e scripts inline: aprovado.
- `./gradlew assembleDebug`: não concluído; o ambiente não resolveu `services.gradle.org` (UnknownHostException). APK não gerado.
- Não foi possível testar a chamada real ao Gemini ou imprimir uma malha no Android nesta sessão.


## Correções 2.5.3

- A geração por descrição agora cria o modelo procedural local imediatamente, sem aguardar o Gemini.
- O aprimoramento com Gemini continua opcional e separado.
- Chamadas Gemini repetem até 2 vezes adicionais apenas em timeout, falha de conexão e HTTP 500/502/503/504; erros de chave, permissão e cota não são repetidos.
- Mantida a limitação explícita: o gerador procedural não equivale a reconstrução neural de alta fidelidade nem a conversão fotográfica multivista.
