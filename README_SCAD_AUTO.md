# AD5X Studio — conversão automática SCAD → STL

Ao selecionar um `.scad`, o app tenta carregar o motor oficial OpenSCAD WebAssembly. Se ainda não estiver instalado, baixa automaticamente o pacote WEB oficial (OpenSCAD 2026.10.15, cerca de 3,4 MB), extrai para o armazenamento privado do app e repete a conversão. Também existe o botão **Instalar/atualizar motor SCAD**.

## Como funciona

- A WebView usa `WebViewAssetLoader` para servir os arquivos locais do motor com origem HTTPS local.
- O motor é baixado de `https://files.openscad.org/OpenSCAD-2026.10.15-WebAssembly-web.zip`.
- O SCAD é renderizado com backend Manifold e exportado como STL binário.
- O STL é carregado no visualizador Three.js para enquadrar, dimensionar e exportar.

## Limitações

- A primeira instalação exige internet. O runtime fica no armazenamento privado do aplicativo e não precisa ser baixado novamente após instalado.
- Arquivos que usam `include`/`use` de bibliotecas externas podem falhar se as bibliotecas não estiverem disponíveis no runtime.
- Modelos muito complexos podem exceder a memória disponível no telefone.
- A compilação e execução em um aparelho Android real ainda precisam ser verificadas; este pacote-fonte não é um APK compilado.

## Fonte

OpenSCAD WebAssembly oficial: https://openscad.org/downloads.html e https://github.com/openscad/openscad-wasm. A documentação do OpenSCAD descreve o módulo JS/WASM e a chamada `callMain` com `--backend=manifold` e `--export-format=binstl`.
