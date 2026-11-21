# AD5X Studio 2.8.1 — correções de estabilidade

## Correções
- A ação principal “Analisar e construir modelo 3D” agora chama o pipeline OpenAI + Blender. Ela não depende mais do callback Gemini antigo que tentava construir uma figura genérica.
- A reconstrução informa erros de rede, resposta não JSON e erros HTTP do backend de forma legível.
- O importador STL usa um ArrayBuffer com o intervalo exato do arquivo, valida a existência de triângulos e dimensões finitas e usa material DoubleSide para evitar malhas com normais invertidas invisíveis.
- A instalação/centralização do modelo chama explicitamente `window.centerModel()` antes de enquadrar a câmera.
- “Transformar desenho em 3D” usa a imagem importada quando existir; só usa o quadro de desenho quando nenhuma imagem foi importada.
- A aba Desenho ganhou um botão explícito para reconstrução OpenAI + Blender.
- Exportação 3MF está desabilitada com rótulo de indisponível, em vez de parecer uma função concluída.
- HEIC/HEIF deixa de ser aceito como se fosse JPEG. Use JPG, PNG ou WebP.
- Backend não assume um identificador de modelo OpenAI inventado. `OPENAI_MODEL` precisa ser definido com um modelo disponível na conta API; `/health` informa se chave, modelo e Blender estão configurados.

## Testes executados
- `npm test`: 24/24 testes automatizados passaram.
- `python -m py_compile backend/app/main.py backend/app/schemas.py backend/app/blender_worker.py`: passou.
- `node --check` nos scripts inline identificados: passou.

## Ainda não validado neste ambiente
- Importação real de STL dentro do Android WebView com um arquivo fornecido pelo usuário.
- Execução real do Blender e geração de GLB/STL no servidor.
- Chamada de API OpenAI com a chave/modelo do usuário.
- Compilação APK e teste físico na FlashForge AD5X.

Não declarar o APK ou o pipeline de ponta a ponta como aprovados até executar esses testes em aparelho e servidor reais.
