# Plano de refatoração — Metric3D

## Escopo funcional
Manter somente:
- Visualizador 3D com órbita, zoom e pan.
- Importação STL, OBJ, 3MF e SCAD; organização de modelos na mesa; enquadrar; restaurar disposição; excluir peça selecionada e manter apenas a selecionada.
- Edição de largura, profundidade, altura e escala; centralização; cores por peça/todas as peças; restauração de cores; rotação de 180 graus e restauração de orientação.
- Exportação STL e 3MF editável.
- Comunicação LAN com FlashForge AD5X: status, monitoramento opcional, envio de G-code, nivelamento e opção de iniciar impressão.
- Estimativa dinâmica de filamento e custo com parâmetros configuráveis.

## Remover
Criação por foto/desenho, esculturas procedurais, Gemini, Nano Banana, Wonder3D/Kaggle/Apps Script, reconstrução OpenAI/Blender, guia PDF, análise G-code incorporada e configurações do backend que não sejam necessárias ao fluxo direto da impressora.

## Motor de estimativa
Preferir dados do fatiamento real quando existirem (peso/volume por ferramenta e purga). Antes do fatiamento, informar apenas estimativa: a malha externa, isoladamente, não determina o peso final, pois faltam preenchimento, paredes, suportes, bases e estratégia de fatiamento.

Massa(g) = volume(cm³) × densidade(g/cm³); kg = g / 1000; custo = kg × preço/kg. Somar purga por troca, torre de limpeza e margem adicional configurável por material/cor. Distribuir detalhamento por cor/parte/material. Recalcular após importar, duplicar, remover, dimensionar, mudar cor/material, adicionar suportes/bases e alterar configurações.

Presets editáveis: PLA 1,24; PETG 1,27; ABS 1,04; TPU 1,21 g/cm³. São valores iniciais ajustáveis.

## Identidade
Nome visível, título, pacote Android, namespace, appId desktop e ícones deverão mudar para Metric3D. Ícone sugerido: peça/cubo 3D com camadas e escala. Gerar ícone adaptativo Android e ICO/PNG desktop.

Renomear repositório GitHub para Metric3D preservando histórico e permissões. A operação de renomear repositório não está exposta no conector usado nesta sessão; precisa ser feita pela interface/API GitHub com permissão administrativa.

## Auditoria inicial
Branch atual única: main. Commit base: 7cfefcab9be28b16be9021d66a07c8612661b262. O projeto contém Android/WebView, desktop Electron, backend e módulos de nuvem. A ponte Android implementa seleção de arquivos e comunicação LAN com endpoints /detail e /uploadGcode na porta 8898 usando serial e Check Code. A interface HTML atual possui módulos de criação/IA e outras telas fora do escopo.

## Bloqueio deste turno
A tentativa de clonar o repositório privado falhou por falha de resolução DNS para github.com no ambiente. Leitura via conector foi possível, mas não existe aqui uma via confiável de escrita/edição multi-arquivo no repositório nem ambiente Android para compilar e executar testes. Esta branch registra somente planejamento/auditoria; não altera main. Nenhum APK ou teste físico foi produzido.
