# AD5X Studio 2.5.1 — auditoria técnica

## Corrigido nesta revisão
- Redimensionamento da imagem para até 1280 px e compressão JPEG antes da análise Gemini.
- Gemini 3.8 Flash configurado com thinkingLevel LOW para reduzir latência; timeout de conexão 15 s e leitura 60 s.
- Executor Android passou de fila única para pool concorrente.
- Mensagem específica para SocketTimeoutException.
- Ação explícita de sólido 3D por extrusão com 6–35 mm de espessura e sem base retangular automática; placa 2.5D continua opcional.
- Montagem de modelo por descrição: tenta aprimorar a descrição com Gemini e, se a API falhar, usa construtor procedural local.
- Construtor procedural humanoide com partes separadas; termos de super-herói acrescentam capa e emblema.

## Validação executada
- 15 testes Node aprovados.
- Sintaxe do módulo JavaScript inline validada com `node --check`.
- ZIP de distribuição gerado e conteúdo inspecionado.
- Compilação Android não concluída: Gradle tentou baixar `gradle-8.9-bin.zip`, mas o ambiente não tem acesso a `services.gradle.org` (UnknownHostException). APK não foi gerado nem validado.

## Limites conhecidos
- O sólido do desenho é uma extrusão espessa da silhueta frontal. É uma peça 3D fechada, mas não uma escultura anatômica 360°.
- O modelo por descrição é geometria procedural orientada por texto, não uma malha neural. A forma é genérica e deve ser refinada antes de imprimir.
- A análise Gemini real ainda precisa ser testada no Android com a chave do usuário, internet e cota disponíveis.
