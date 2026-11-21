# AD5X Studio 2.3 — pacote revisado

## Alterações desta revisão
- Visualizador: câmera OrbitControls liberada para orbitar acima e abaixo do plano da mesa.
- Mesa 3D: grade e plano ampliados para modelos maiores; ambos ficam ocultos quando a câmera orbita por baixo, para não bloquear a visão inferior.
- Seleção de peças: toque diretamente em uma malha no visualizador para selecionar a peça e sincronizar os seletores.
- Cores: seleção direta atualiza a paleta da peça selecionada.
- Importação de imagem: uma nova imagem substitui a anterior; se já havia um boneco procedural criado, ele é reconstruído com a imagem nova.
- Aba Desenho: ao importar imagem com a aba Desenho ativa, a conversão para relevo é executada; a conversão manual também mostra erros na interface.
- Relevo: removida a rotação indevida de 90 graus; a geometria já é construída com Y como eixo vertical.
- Estilos: proporções Funko, boneco, realista estilizado e busto mais diferenciadas; cores aproximadas podem ser amostradas da foto e complementadas pela análise de paleta do Gemini.
- Kotlin: corrigido `Missing return statement` em `analyzeImageGemini()` com `return cleaned`.
- Gradle: wrapper ajustado para Gradle 8.9, compatível com a linha do Android Gradle Plugin 8.7.3.
- Versão do app: 2.3.0 (versionCode 10).

## Como compilar no AndroidIDE
1. Extraia o ZIP.
2. Abra a pasta `AD5XStudio` no AndroidIDE.
3. Aguarde a sincronização do Gradle e a instalação das dependências.
4. No terminal integrado, entre na pasta do projeto.
5. Execute:

   `bash gradlew --no-daemon :app:assembleDebug`

Use `bash gradlew`, não `./gradlew`, se a pasta estiver em `/sdcard` ou `/storage/emulated/0`, pois esses locais podem não permitir execução direta de scripts.

O APK, quando a compilação terminar com sucesso, ficará em:
`app/build/outputs/apk/debug/app-debug.apk`

## Limitações importantes
- Gemini analisa imagens e pode sugerir descrição/paleta. Nano Banana gera imagens de referência. Nenhum dos dois, por si só, gera um arquivo de malha STL/OBJ/3MF.
- A geração de boneco a partir de foto continua sendo uma aproximação procedural, não reconstrução 3D neural fiel. Uma foto 2D não contém as costas e laterais do objeto.
- O relevo de desenho/foto gera uma placa com altura baseada em luminosidade; não separa automaticamente o contorno de cada objeto em uma malha independente.
- A exportação 3MF continua não implementada nesta versão; STL é a exportação suportada pelo código.
- Não há runtime OpenSCAD embutido; o motor SCAD é instalado separadamente conforme o fluxo do app.

## Validação realizada nesta revisão
- Sintaxe do módulo JavaScript verificada com `node --check`: OK.
- XML do AndroidManifest verificado: OK.
- IDs HTML duplicados: nenhum.
- Verificação de compilação Android completa: não executada neste ambiente porque não foi possível acessar `services.gradle.org` para baixar a distribuição Gradle 8.9. A compilação final precisa ser confirmada no AndroidIDE.
