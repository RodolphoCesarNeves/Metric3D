# AD5X Studio 2.8.9

Base: source project 2.8.7 supplied in this conversation.

## Implementado nesta revisão
- Check Code permanece salvo por meio do Android Keystore + AES/GCM já existente no projeto.
- Botão para mostrar/ocultar o Check Code.
- Botão para apagar credenciais persistidas (remove preferência criptografada e alias Android Keystore).
- Inverter peça selecionada em 180°.
- Inverter todas as peças em 180°.
- Restaurar transformações/orientações originais das peças que continuam no projeto.
- Excluir peça selecionada ou manter apenas a peça selecionada.
- Versão do app atualizada para 2.8.9.

## Motor alternativo local
Foi adicionada a avaliação técnica do CuraEngine como candidato para prova de conceito ARM64. **Não há ainda engine compilado ou integrado neste ZIP.** O fatiamento real segue dependente do backend já existente. A interface foi atualizada para não sugerir que o motor local já esteja pronto.

Leia `AVALIACAO_FATIADOR_LOCAL_ANDROID_2_8_9.md` antes de iniciar a integração nativa.

## Validação executada
- JavaScript inline extraído e validado com `node --check`.
- Estrutura ZIP verificada após empacotamento.
- Tentativa de `./gradlew assembleDebug --offline`: não foi possível compilar porque o wrapper tentou baixar Gradle 8.9 de `services.gradle.org` e o ambiente não tem resolução de rede. Nenhum APK foi produzido.
