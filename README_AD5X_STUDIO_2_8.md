# AD5X Studio 2.8.2 — OpenAI + Blender + correção 3MF

## O que foi alterado nesta revisão

- Visualizador 3D continua aceitando modelos STL, OBJ, 3MF e SCAD.
- Reconstrução OpenAI + Blender passa a priorizar GLB para manter cada componente como uma malha independente no visualizador.
- O GLB gerado na nuvem agora é carregado diretamente no visualizador do aplicativo, em vez de ser apenas baixado.
- Ao tocar/clicar em uma peça do modelo, o editor seleciona a malha e atualiza o seletor de peça.
- A paleta rápida tem 16 cores e aplica a cor somente à peça selecionada. Também permanece disponível a cor personalizada.
- A seleção de peça pela lista e a paleta funcionam como alternativa ao toque no modelo.
- Aba Desenho identifica explicitamente a importação de figura/desenho e orienta usar OpenAI + Blender para reconstrução baseada nas características visíveis.
- Campo de descrição complementar permite indicar proporções, pose, roupas, acessórios, detalhes e características que devem ser preservadas.
- Backend Blender mantém objetos separados na exportação GLB, preservando os nomes e materiais das partes para seleção individual.
- Versão Android atualizada para versionCode 16 / versionName 2.8.2-3mf-fix.

## Fluxo recomendado

1. Abra a aba Foto ou Desenho e importe uma imagem.
2. Descreva características importantes no campo de reconstrução OpenAI + Blender.
3. Escolha GLB para visualizar e editar partes. O GLB é carregado no visualizador.
4. Toque em cada peça ou escolha-a na lista; aplique uma cor da paleta ou uma cor personalizada.
5. Exporte STL quando estiver pronto para fatiar. STL não preserva cores nem separação de componentes; a cor visual serve para planejar o projeto.
6. Para multicolorido, atribua os filamentos/slots no Orca-Flashforge. A paleta do visualizador não programa automaticamente o IFS.

## Backend

Leia `backend/README.md`. A chave `OPENAI_API_KEY` e o modelo `OPENAI_MODEL` devem ser configurados no servidor. Use somente um identificador de modelo realmente habilitado na sua conta da API. Não coloque a chave no APK.

## Limitações que permanecem

- O planejador OpenAI gera um plano paramétrico de componentes; Blender cria sólidos a partir desse plano. Isso não é fotogrametria nem uma reconstrução neural de alta fidelidade.
- Uma única imagem não revela costas e superfícies ocultas. A qualidade depende da referência e do detalhamento visível.
- O STL é exportado como geometria combinada; use GLB para selecionar e colorir componentes no visualizador.
- A exportação 3MF colorida ainda não está implementada. A ação 3MF existente continua indisponível.
- Modelos importados como STL normalmente aparecem como uma única malha; nesse caso, não há peças separadas para colorir individualmente. Use GLB/OBJ/3MF com componentes separados.


## Correção 2.8.2 — importação 3MF

Incluído leitor de projetos Bambu Studio/OrcaSlicer com componentes externos `p:path`, reconstrução dos itens de montagem e cache de geometrias. Consulte `AUDITORIA_AD5X_STUDIO_2_8_2_3MF.md`.


## Versão 2.8.3
Consulte `AUDITORIA_AD5X_STUDIO_2_8_3.md` para persistência segura de credenciais LAN, mensagens de conexão, organização de peças na mesa e aplicação de cor global.
