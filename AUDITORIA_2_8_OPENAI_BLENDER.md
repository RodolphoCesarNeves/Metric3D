# Auditoria — AD5X Studio 2.8 OpenAI + Blender

## Implementado nesta revisão
- Paleta rápida de 16 cores e seletor de cor personalizada no editor.
- Seleção de parte por toque no modelo ou por lista; alteração de cor limitada à malha selecionada.
- OpenAI + Blender prioriza GLB para preservar objetos/componentes separados.
- GLB retornado pelo backend é carregado no visualizador Three.js e não apenas baixado.
- Blender worker exporta GLB sem unir os componentes; cada objeto conserva nome e material.
- Importação de figura/desenho continua pelo seletor de imagem existente; a mesma imagem pode ser usada no endpoint de reconstrução.
- Campos de descrição orientam a preservação de pose, proporções, roupas, acessórios e características do objeto.
- Metadados Android atualizados para versionCode 14 / versionName 2.8.0-openai-blender.

## Testes executados
- `node --test tests/*.test.mjs`: 20/20 aprovados.
- `python -m compileall -q backend/app`: aprovado.
- `node --check` nos dois blocos JavaScript do HTML: aprovado.
- Compilação do script Python embutido do Blender: sintaxe aprovada.

## Testes bloqueados / não executados
- Blender não está instalado neste ambiente; não foi possível executar exportação real STL/GLB.
- Não foi feita chamada real à OpenAI; requer chave API, modelo habilitado e créditos/billing próprios.
- `./gradlew assembleDebug --no-daemon` não pôde concluir: o ambiente não conseguiu acessar `services.gradle.org` para baixar Gradle 8.9. Portanto, APK não foi compilado.
- Não foi possível testar em telefone Android nem na FlashForge AD5X física.

## Limitações funcionais
- O plano OpenAI é convertido em sólidos paramétricos básicos pelo Blender. Não equivale a reconstrução 3D orgânica/fotogramétrica de alta fidelidade.
- GLB preserva componentes para visualização e recoloração. STL exportado é uma malha de impressão sem cores e pode não preservar separação semântica.
- A paleta altera apenas a prévia/material do modelo no editor. A atribuição real de filamentos multicoloridos é feita no Orca-Flashforge.
- Exportação 3MF colorida ainda não está implementada.
