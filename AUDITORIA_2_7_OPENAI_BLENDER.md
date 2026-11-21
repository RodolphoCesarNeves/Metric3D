# Auditoria AD5X Studio 2.8 — OpenAI + Blender

## Implementado
1. Backend FastAPI com endpoint de saúde, reconstrução e download.
2. OpenAI Responses API com JSON Schema estrito; imagem JPEG/PNG/WebP e descrição textual.
3. Validação de dimensões e limites de componentes antes de chamar Blender.
4. Worker Blender em modo headless para exportar STL/GLB.
5. UI Android/WebView para configurar URL HTTPS, enviar imagem/descrição e carregar o STL no visualizador.
6. Chave OpenAI somente no ambiente do servidor; nenhuma chave foi incluída no ZIP.
7. Sem Tencent e sem Tripo no fluxo novo.

## Testes executados
- `npm test`: 18/18 testes anteriores aprovados.
- `python -m compileall -q backend/app`: sintaxe Python aprovada.
- `node --check` nos módulos JS existentes: aprovado.

## Não testado / bloqueios
- Blender não está instalado neste ambiente; exportação real STL/GLB ainda não foi executada.
- Não foi feita chamada real à OpenAI: exige chave API e cobrança/créditos API próprios.
- Não foi possível compilar APK: depende de Gradle/Android SDK e repositórios disponíveis.
- Não foi testado no telefone nem na FlashForge AD5X física.
- O backend ainda precisa de autenticação, rate limiting, limpeza de arquivos e proxy HTTPS antes de produção pública.

## Limite de fidelidade
O modelo OpenAI devolve um plano de peças paramétricas; o Blender monta sólidos básicos. Isso permite um protótipo funcional para ambos (personagens e objetos), mas não equivale a reconstrução neural/fotogramétrica de alta fidelidade. Não anunciar como pronto para produção até validar casos reais e o fatiador.
