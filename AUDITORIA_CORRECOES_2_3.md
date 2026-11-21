# Auditoria e correções — AD5X Studio 2.3

## Diagnóstico das falhas relatadas
1. **Visualização inferior bloqueada:** `OrbitControls.maxPolarAngle` estava limitado a `Math.PI/2 - 0.025`, impedindo a câmera de cruzar o plano horizontal e olhar por baixo do modelo. Além disso, o plano opaco da mesa podia ocultar a parte inferior; agora grade e mesa somem temporariamente quando a câmera passa para baixo do plano.
2. **Relevo de desenho orientado incorretamente:** `imageToRelief()` construía os vértices usando Y como altura, mas depois aplicava `g.rotation.x = -Math.PI/2`. A rotação foi removida.
3. **Troca de estilo não reconstruía sempre:** `onPhotoStyleChanged()` só reconstruía se `creatorModelKind === 'photo'`. Agora, havendo imagem carregada, reconstrói o boneco ao trocar o estilo.
4. **Imagem anterior persistia no modelo:** a nova imagem atualizava a prévia, mas não reconstruía um boneco que já existia. O callback agora detecta uma conversão fotográfica ativa e reconstrói a malha com a imagem nova.
5. **Desenho importado sem conversão automática na aba Desenho:** ao importar com essa aba ativa, o app agora inicia a conversão para relevo. A ação manual também trata exceções e atualiza o status.
6. **Paleta não sincronizada com toque no modelo:** não havia raycasting para selecionar malhas pelo toque. Foi adicionado `Raycaster` com limiar de movimento para não confundir arrasto de câmera com seleção.
7. **Erro Kotlin de retorno:** a função `analyzeImageGemini(): String` terminava com a expressão `cleaned`, mas em função com corpo em bloco o Kotlin exige retorno explícito. Corrigido para `return cleaned`.
8. **Versão Gradle:** projeto usa Android Gradle Plugin 8.7.3; wrapper alterado de Gradle 9.6.1 para Gradle 8.9.

## Validações
- JavaScript (módulo): `node --check` — aprovado.
- AndroidManifest.xml: parse XML — aprovado.
- IDs HTML: 58 IDs, sem duplicatas.
- Kotlin: inspeção do ponto de erro e correção explícita do retorno.
- Build Android completo: pendente. O ambiente de revisão não conseguiu resolver `services.gradle.org` (sem acesso DNS), portanto não foi possível baixar Gradle 8.9 nem afirmar `BUILD SUCCESSFUL`.

## Limites de funcionalidade
A construção de boneco por foto permanece procedural e aproximada. O app não contém modelo IA de imagem-para-malha 3D. Gemini/Nano Banana não substituem esse motor. A análise do Gemini pode auxiliar descrição e paleta, mas não cria STL automaticamente.
