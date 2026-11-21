# AD5X Studio 2.8 — OpenAI + Blender (both)

## O que mudou
- Mantida a base Android 2.5.3 e adicionado um fluxo de reconstrução na nuvem.
- Nova tela recebe URL HTTPS do backend, descrição complementar, estilo e formato STL/GLB.
- O Android envia a imagem de referência e a descrição para `POST /v1/reconstruct`, baixa o STL e abre no visualizador existente.
- Backend FastAPI usa OpenAI Responses API com saída JSON Schema para gerar um plano de componentes 3D validado por Pydantic.
- Blender headless cria a malha a partir de componentes (elipsoides, caixas, cilindros, cones e toros), corrige normais, triangula e exporta STL ou GLB.
- A chave OpenAI é configurada somente no servidor via variável de ambiente. Não é gravada no APK.
- Não há dependência de Tencent nem Tripo. A implementação nova é OpenAI + Blender.

## Início
Leia `backend/README.md`. O backend precisa ser hospedado em Linux com Blender e HTTPS. O app não gera a malha OpenAI localmente.

## Compatibilidade / ressalvas
O código anterior (Gemini/Nano Banana e modeladores locais) foi preservado para evitar regressão nos fluxos já existentes. A nova opção OpenAI + Blender é independente e passa a ser o fluxo recomendado. Não há ainda migração de todos os botões antigos para o novo backend.

O gerador Blender atual é um protótipo paramétrico de componentes, não escultura profissional nem fotogrametria. Uma foto única não contém as superfícies ocultas. Antes de imprimir, revise a malha no Orca-Flashforge.
