# AD5X Studio 2.8.3 — LAN, mesa e cores

## Alterações
- Persistência criptografada de IP, serial e Check Code via Android Keystore + AES/GCM em SharedPreferences privadas.
- Recuperação automática dos dados salvos ao abrir o app.
- Mensagens de erro de rede tratadas na ponte Android/WebView; diagnóstico de timeout e conexão recusada.
- Mantida a porta LAN HTTP 8898. A política Android agora permite HTTP para esta função local; o código valida IPv4 privado (10/8, 172.16/12, 192.168/16) e fixa a porta 8898/endpoints. A impressora precisa estar em LAN Only e celular/impressora na mesma rede local.
- Centralizar na mesa agora tenta distribuir meshes individualmente em uma área útil de 214 × 214 mm, com espaçamento de 3 mm e escala uniforme global se necessário.
- Adicionados comandos para aplicar a cor escolhida a todas as peças e restaurar materiais originais da sessão.

## Dados da impressora do usuário
- IP inicial preenchido: `192.168.1.107`.
- Serial inicial preenchido: `SNMQQF9307191`.
- Check Code permanece em branco e deve ser obtido na tela Network Mode/LAN Only da impressora.

## Limitações e validação pendente
- A disposição automática usa caixas delimitadoras retangulares; peças de formas irregulares podem deixar espaços vazios.
- A escala global é reduzida apenas quando necessário para encaixar o conjunto; confira as dimensões antes de exportar/imprimir.
- A API LAN e upload precisam ser testados fisicamente com a AD5X e firmware do usuário.
- A compilação APK não foi executada nesta etapa; validar no Android Studio/Gradle.
