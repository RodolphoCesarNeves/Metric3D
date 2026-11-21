# Correção de importação STL no Android

O seletor Android agora abre com MIME `*/*` para modelos. Alguns gerenciadores
classificam arquivos `.stl` como MIME desconhecido e os exibem desabilitados
quando o seletor recebe uma lista restritiva de MIME types.

A seleção agora é ampla; o aplicativo identifica o formato pelo nome/extensão
e pelo conteúdo no carregamento. Fotos continuam usando `image/*`.

## Como aplicar
Abra esta pasta do projeto no Code on the Go, sincronize e gere um novo APK.
A correção só estará no aplicativo após compilar e instalar essa versão.
