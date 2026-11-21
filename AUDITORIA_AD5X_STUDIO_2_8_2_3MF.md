# AD5X Studio 2.8.2 — correção de importação 3MF

## Motivo
A versão 2.8.1 enviava o pacote inteiro ao `ThreeMFLoader`. Projetos Bambu Studio/OrcaSlicer que usam a extensão Production (`p:path`) mantêm malhas em arquivos `.model` externos, referenciados por componentes do modelo principal. O fluxo anterior não resolvia essas referências.

## Alterações
- Novo `app/src/main/assets/three-mf-bambu.js`.
- Leitura do ZIP 3MF com `fflate` já distribuído pelo pacote `three@0.160.0`.
- Resolução de `p:path` e `objectid` nos componentes externos.
- Leitura de vértices/triângulos de cada `.model` externo.
- Aplicação das transformações dos componentes e dos itens de montagem.
- Cache de geometrias por caminho e ID para reutilizar malhas em instâncias repetidas.
- Projetos 3MF sem `p:path` continuam usando o `ThreeMFLoader` oficial como fallback.
- STL, OBJ e SCAD não tiveram seus fluxos alterados.

## Limitações conhecidas desta primeira correção
- Cores/filamentos específicos do Bambu Studio ainda não são reconstruídos; malhas recebem material neutro no visualizador.
- Texturas e atributos proprietários de pintura por triângulo não são aplicados.
- Componentes internos sem `p:path` são delegados ao loader oficial apenas quando o projeto inteiro não usa a extensão Production externa.
- O teste automatizado de build Android depende do ambiente Android SDK/Gradle. A importação visual precisa ser confirmada no dispositivo.

## Teste do arquivo fornecido
O pacote `modelo-2081246.3mf` contém `3D/3dmodel.model`, oito arquivos externos `3D/Objects/object_20.model` a `object_27.model` e 16 itens no elemento `build`. O novo caminho de importação foi implementado para resolver exatamente essas referências. A confirmação final exige abrir o APK no Android e validar as 16 instâncias no visualizador.
