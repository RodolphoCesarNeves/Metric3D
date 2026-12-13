# Plano de refatoração — Metric3D

## Escopo funcional
Manter somente:
- Visualizador 3D com órbita, zoom e pan.
- Importação de STL, OBJ, 3MF e SCAD; organização de modelos na mesa; enquadrar; restaurar disposição; excluir peça selecionada e manter apenas a selecionada.
- Edição de largura, profundidade, altura e escala uniforme/não uniforme; aplicar transformação ao conjunto ou a uma malha/parte selecionada.
- Posicionar e mover peças na mesa, assentar a face inferior no plano de impressão, clonar/replicar, detectar colisões geométricas básicas e avisar quando a peça exceder a área/altura útil da mesa.
- Cores por objeto e por regiões/partes, preservando atribuições de material e cores do 3MF sempre que o formato de origem suportar esses dados.
- Rotação de 180 graus e restauração de orientação.
- Adicionar bases tipo brim/raft e estruturas de suporte, com parâmetros configuráveis e pré-visualização.
- Exportação STL e 3MF editável.
- Comunicação LAN com FlashForge AD5X: status, monitoramento opcional, envio de G-code, nivelamento e opção de iniciar impressão.
- Estimativa dinâmica de filamento e custo com parâmetros configuráveis.

## Requisitos detalhados de edição
### Transformação e organização da mesa
- Ferramenta de mover em X/Y/Z com arraste no visualizador e campos numéricos de precisão.
- Comando "Assentar na mesa" que calcula o ponto mínimo da malha e desloca a peça até Z=0 (com tolerância configurável), sem alterar a geometria.
- Clonar peça selecionada, manter transformações independentes, nomear cópias e oferecer duplicação em grade/quantidade com espaçamento definido.
- Escala uniforme com proporção bloqueada e escala não uniforme por eixo X/Y/Z. Aplicável ao projeto inteiro, a objetos selecionados ou a malhas/partes selecionadas.
- Colisão básica entre peças usando caixas delimitadoras orientadas/alinhadas e, quando viável, teste de interseção de malha. Distinguir sobreposição real de mero contato; exibir aviso e destacar peças envolvidas. Validar também limites da mesa e altura máxima configurada para a impressora.
- Organizar automaticamente sem sobreposição, respeitando margem e dimensões úteis configuráveis da mesa AD5X. Não mover peças silenciosamente: permitir desfazer e restaurar arranjo.

### Cores, regiões e 3MF
- Cor de objeto inteiro, seleção de múltiplas peças e atribuição por região/face/triângulo quando a malha permitir segmentação.
- Para 3MF, preservar componentes, objetos, materiais e atribuições de cor no import/export sempre que possível.
- Para STL/OBJ sem informação de região/material, oferecer seleção/pintura por face/região e deixar claro que STL simples não preserva cor.
- Prévia visual não equivale a troca física de filamento. Mapear cores/materiais para extrusores/slots da impressora/fatiador quando esse mapeamento existir; não prometer multicolorido apenas por pintar a malha.

### Bases e suportes
- Brim: gerar contorno/base de adesão em torno da primeira camada, com largura e separação configuráveis.
- Raft: gerar camadas de base abaixo da peça, com espessura, número de camadas e margem configuráveis.
- Suportes: oferecer criação manual por pontos/áreas e suportes simples configuráveis; geração automática por análise de balanços deve ser tratada como recurso avançado e validada contra o fatiador.
- Preferir delegar a geração final de brim/raft/suportes ao fatiador Orca/Flashforge quando o projeto for enviado para fatiamento, consumindo os parâmetros e os resultados reais do fatiador. Se o Metric3D gerar geometria própria, exportá-la como partes distintas e manter possibilidade de editar/remover.
- Alertar sobre suportes em cavidades, contato com superfícies visíveis, remoção difícil e aumento de material/tempo.
- Recalcular consumo e custo quando bases/suportes forem adicionados, removidos ou alterados.

## Motor de estimativa
Preferir dados do fatiamento real quando existirem (peso/volume por ferramenta, material, cor e purga). Antes do fatiamento, informar apenas estimativa: a malha externa, isoladamente, não determina o peso final, pois faltam preenchimento, paredes, suportes, bases e estratégia de fatiamento.

Massa(g) = volume(cm³) × densidade(g/cm³); kg = g / 1000; custo = kg × preço/kg. Somar purga por troca, torre de limpeza e margem adicional configurável por material/cor. Distribuir detalhamento por cor/parte/material. Recalcular após importar, duplicar, mover/transformar, remover, dimensionar, mudar cor/material, adicionar/remover suportes/bases e alterar configurações.

Presets editáveis: PLA 1,24; PETG 1,27; ABS 1,04; TPU 1,21 g/cm³. São valores iniciais ajustáveis.

## Critérios de aceitação e testes
- Testar mover/assentar/centralizar e validar que a malha não fica abaixo da mesa.
- Testar colisão entre cubos, contato face a face, peças sobrepostas e peças fora dos limites da mesa.
- Testar duplicação e desfazer/restaurar transformações.
- Testar escala uniforme/não uniforme no conjunto e em partes individuais, inclusive atualização de dimensões.
- Importar/exportar 3MF com múltiplas peças e cores, comparando preservação de objetos, transformações e materiais.
- Testar seleção/pintura por região e fallback para STL/OBJ.
- Testar brim, raft e suportes com modelos de geometrias simples e modelos com balanços; comparar resultado com Orca/Flashforge.
- Confirmar que peso/custo atualiza após cada mudança e que o valor real pós-fatiamento substitui a estimativa pré-fatiamento.
- Testar comunicação AD5X em rede local real, envio de G-code e resposta de status; não iniciar impressão automaticamente nos testes.

## Identidade
Nome visível, título, pacote Android, namespace, appId desktop e ícones deverão mudar para Metric3D. Ícone sugerido: peça/cubo 3D com camadas e escala. Gerar ícone adaptativo Android e ICO/PNG desktop.

Renomear repositório GitHub para Metric3D preservando histórico e permissões. A operação de renomear repositório não está exposta no conector usado nesta sessão; precisa ser feita pela interface/API GitHub com permissão administrativa.

## Auditoria inicial
Commit base: 7cfefcab9be28b16be9021d66a07c8612661b262. O projeto contém Android/WebView, desktop Electron, backend e módulos de nuvem. A ponte Android implementa seleção de arquivos e comunicação LAN com endpoints /detail e /uploadGcode na porta 8898 usando serial e Check Code. A interface HTML atual possui módulos de criação/IA e outras telas fora do escopo.

## Bloqueio deste turno
A tentativa de clonar o repositório privado falhou por falha de resolução DNS para github.com no ambiente. Leitura via conector foi possível, mas não existe aqui uma via confiável de escrita/edição multi-arquivo no repositório nem ambiente Android para compilar e executar testes. Esta branch registra somente planejamento/auditoria; não altera main. Nenhum APK ou teste físico foi produzido.
