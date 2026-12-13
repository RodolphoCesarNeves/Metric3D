# Metric3D 3.0.0

Metric3D é um editor e preparador de modelos 3D para impressão, com aplicativo Android e versão desktop Windows em evolução. A identidade do app foi atualizada para Metric3D; o identificador Android legado foi mantido nesta versão para preservar a possibilidade de atualização sobre instalações existentes.

## Escopo-alvo
- Importar, visualizar, organizar, transformar e exportar modelos STL, OBJ, 3MF e SCAD.
- Editar dimensões, escala, orientação, peças e cores.
- Preparar posicionamento e disposição na mesa de impressão.
- Estimar consumo e custo de filamento e, quando houver resultado de fatiamento, usar os dados reais por material/cor.
- Comunicar-se por LAN com a FlashForge AD5X e enviar G-code.

## Estado da versão 3.0.0
Esta atualização inicia o rebranding para Metric3D, atualiza o rótulo Android, ícone adaptativo, título da interface e nome dos artefatos de build. O identificador de pacote Android foi preservado como `com.rodolpho.ad5xstudio` para evitar que o Android trate a versão como um app completamente separado e para não quebrar atualizações sobre dados locais.

A refatoração funcional do editor, a remoção de módulos fora do escopo, o cálculo dinâmico de filamento e os novos controles de movimentação, colisão, clonagem, cores por região e suportes continuam sendo trabalho pendente e devem ser entregues em etapas testáveis.

## Build Android
Requisitos: JDK 17, Android SDK e dependências Gradle disponíveis.

```powershell
./gradlew.bat exportMetric3DDebugApk
```

O artefato esperado é `outputs/Metric3D_3_0_0_debug.apk`. Esta instrução descreve a tarefa Gradle configurada; o APK só deve ser considerado disponível depois de uma execução real bem-sucedida.

## Testes
```powershell
npm test
python -m pytest backend
```

A suíte deve ser executada no ambiente de build antes de integrar mudanças à branch principal. A conexão real com a AD5X requer teste na mesma rede local com credenciais LAN válidas.

## Comunicação AD5X
A integração LAN existente deve ser preservada. O envio de G-code não substitui o fatiamento: o arquivo deve ser gerado e validado por um fatiador compatível antes do envio à impressora.
