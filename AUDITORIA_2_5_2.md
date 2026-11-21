# AD5X Studio 2.5.2 — auditoria de revisão

## Corrigido nesta revisão

1. Gerador por descrição: substituídos os segmentos cilíndricos/caixas básicos por volumes orgânicos, articulações arredondadas, anatomia simplificada e detalhes faciais. Inclui cabelos, dedos, botas e acessórios para a categoria super-herói.
2. Desenho: interface renomeada para identificar corretamente a extrusão da silhueta frontal; espessura padrão 8 mm e limite 4–16 mm.
3. Gemini: JPEG de entrada reduzido para 960 px/72%; conexão 25 s; leitura 120 s; mensagem indica em que etapa ocorreu timeout. A chave salva não é apagada.
4. Sem Tencent e sem Tripo.

## Testes executados

- Node test runner: 16/16 aprovados.
- `node --check` para `photo-object.js`, `drawing-solid.js`, `reconstruction-core.js` e scripts inline da página: aprovado.
- Gradle `assembleDebug`: falhou antes de compilar porque o ambiente não conseguiu resolver `services.gradle.org` (UnknownHostException).

## Não declarar concluído

- APK Android não foi compilado.
- Gemini não foi chamado com uma chave real; não há confirmação de que o timeout do aparelho do usuário foi eliminado.
- O gerador orgânico por descrição não foi renderizado em dispositivo nem submetido a teste de manifold/slicer.
- A extrusão do desenho continua sendo extrusão 2.5D/volume de silhueta, não reconstrução anatômica completa.
- Reconstrução neural multivista ainda não implementada; arquivos ONNX por si só não ativam essa função.
