# Fox 3D Studio 2.9.0 para Windows

O projeto inclui uma versão desktop para Windows 10 e 11. Ela reutiliza a interface 3D e a lógica de edição/exportação da versão Android e implementa os recursos do sistema operacional numa camada Electron isolada.

## O que funciona na versão desktop

- Abrir vários arquivos STL, OBJ, 3MF e SCAD; “Adicionar” mantém a cena, “Abrir como novo projeto” substitui a cena.
- Importar fotos, visualizar G-code, exportar STL/3MF, salvar o projeto e gerar PDF de montagem.
- Instalar o runtime WebAssembly oficial do OpenSCAD sob demanda para converter SCAD.
- Usar Apps Script/Drive/Kaggle para tarefas Wonder3D, consultar worker/filas, recuperar tarefas e importar resultados.
- Analisar imagens e melhorar prompts com Gemini, quando uma chave válida é configurada.
- Consultar e enviar G-code para a FlashForge AD5X pela LAN, limitado à porta 8898 e a endereços IPv4 privados.
- Guardar chaves e credenciais com `safeStorage` do Electron, que usa DPAPI do Windows. Os campos continuam editáveis na interface.
- Enviar 3MF grande para conversão remota em blocos. O aplicativo também inspeciona o tamanho descompactado do ZIP antes de passar um pacote pequeno para o visualizador local.

## Build e execução

Requer Windows 10/11, Node.js LTS e npm. Na raiz do repositório:

```powershell
npm install
npm test
npm run desktop
npm run desktop:dist
```

O instalador NSIS e a versão portátil são gravados em `outputs/windows/`. O ícone Windows é gerado de `desktop/assets/fox.svg` pelo script Python padrão `desktop/make_icon.py`; para regenerá-lo, execute `python desktop/make_icon.py`.

## Serviços e configurações

As URLs e chaves não estão codificadas como valores padrão no executável. Configure-as na interface uma vez; o desktop persiste os segredos cifrados por DPAPI no perfil local do Windows. Assim, chaves não entram no repositório nem ficam compartilhadas entre instalações.

- **Wonder3D:** URL publicada do Web App Apps Script (`/exec`) e `AD5X_APP_SECRET`. A fila e o processamento ainda dependem do Apps Script/Drive e do notebook/worker Kaggle configurados na conta.
- **Gemini:** chave de API para análise de imagem e melhoria de prompt.
- **Reconstrução/fatiamento:** endereço HTTPS do backend, token Bearer e um backend acessível com OpenAI/Blender ou OrcaSlicer, conforme a operação. O backend deve permitir a origem CORS `foxapp://app` (incluída no valor padrão deste projeto).
- **Impressora:** IP LAN, serial e Check Code da AD5X.

O instalador por si só não hospeda um backend 24/7 nem mantém uma sessão GPU do Kaggle ativa. A conversão de imagem e o fatiamento dependem dos serviços externos estarem publicados/ativos. Modelos ONNX podem ser escolhidos, mas esta versão desktop ainda não implementa validação nem inferência ONNX local.

## Segurança e limites de importação

O renderer tem `contextIsolation`, sandbox e `nodeIntegration` desativada; a ponte nativa expõe operações específicas. A impressão HTTP só aceita IPs privados e a porta fixa 8898. Os arquivos STL/OBJ/SCAD têm limite local de 32 MB. 3MFs acima de 16 MB ou que expandam além de 48 MB são enviados por blocos à fila remota, com máximo de 256 MB. A conversão remota pode devolver STL simplificado e, portanto, não preservar a estrutura editável/material original do pacote completo.

Para slicing remoto, o endpoint ainda precisa oferecer OrcaSlicer e perfis compatíveis com AD5X; o desktop não contém um servidor de fatiamento local embutido.
