# Serviço Google Apps Script — AD5X Studio 2.9.0

`Code.gs` é baseado no backup Apps Script 2.1 anexado ao chat. Ele preserva upload por blocos, downloads autorizados e segredo Kaggle, e adiciona uma fila JSON persistente na subpasta `jobs` do Drive.

## Ações da fila

- `enqueue3d`: registra um arquivo de imagem já enviado para a pasta `projeto`.
- `enqueue3mf`: registra um 3MF grande a partir dos IDs dos blocos já enviados; o Apps Script não junta o pacote na memória.
- `claim3d`: reserva a próxima tarefa em uma execução protegida por `LockService`.
- `workerHeartbeat`: grava o último sinal de vida, a GPU e se o worker está ocioso ou processando uma tarefa.
- `workerStatus`: informa ao app se o heartbeat foi recebido nos últimos 90 segundos e o estado reportado pelo worker.
- Quando não há heartbeat recente, `workerStatus` tenta iniciar o notebook Kaggle automaticamente. `enqueue3d` também solicita essa inicialização após persistir a tarefa.
- `jobStatus`: devolve estado e metadados do resultado.
- `complete3d`: confirma o arquivo resultante da pasta `exports`.
- `fail3d`: registra a falha e permite até três tentativas.

## Importação de 3MF grande

O Android envia blocos de 1 MiB para `temporarios`; o 3MF fica lá enquanto o worker baixa e converte. O worker Kaggle remonta o ZIP no disco, resolve os componentes Production do Bambu/Orca, simplifica a malha para um orçamento de até 220 mil triângulos e retorna um STL de até 12 MiB. Concluir ou falhar definitivamente a tarefa remove os blocos temporários. A simplificação reduz detalhes para caber na memória do celular; o arquivo original no aparelho não é modificado.

O Apps Script local precisa ser republicado para reconhecer `enqueue3mf`. O app exige a URL `/exec` e o `AD5X_APP_SECRET` já configurados no Android; o worker exige o notebook atualizado e os Secrets Kaggle. Uma chave privada não é embutida no APK ou no Git.

## Chave do Android

`createAppSecret()` gera e armazena a propriedade `AD5X_APP_SECRET` separada de `AD5X_BACKUP_SECRET`. O Android guarda a chave cifrada no Android Keystore. Rode a função no editor Apps Script e copie o valor do registro de execução para a configuração Wonder3D do app. Não inclua a chave no código, APK ou Kaggle notebook.

## Publicação

Para ativar as rotas novas: **substitua todo o conteúdo de `Código.gs`** no projeto Apps Script `AD5X Studio Backup` pelo arquivo local `cloud/Code.gs`; não cole o arquivo ao final do código antigo. A colagem em sequência causa erros de sintaxe como `Identifier 'allowedFolderId' has already been declared`. Depois, execute `setupFolders()` para criar `jobs`, execute `createAppSecret()` uma vez caso a propriedade ainda não exista e publique uma nova versão do Web App mantendo o acesso compatível com o app/Kaggle. A chave do Kaggle continua separada e só é usada pelo worker.

## Launcher Kaggle sob demanda

O launcher local usa os endpoints oficiais da API Kaggle `kernels/status` e `kernels/push`. Ele não coloca a credencial Kaggle no APK. Para habilitar na conta, faça a configuração única no Apps Script:

1. Na pasta Drive `ambiente`, coloque o arquivo `AD5X_Studio_2_9_0_worker.ipynb` gerado localmente.
2. Em **Configurações do projeto → Propriedades do script**, crie `KAGGLE_API_USERNAME`, `KAGGLE_API_KEY` e `KAGGLE_KERNEL_SLUG` (por exemplo, `notebook-3d`). A API key tem permissão para executar notebooks; mantenha-a privada e revogue-a se for exposta.
3. Opcionalmente, configure `AD5X_KAGGLE_DATASET_SOURCES_JSON` como JSON de slugs completos, por exemplo `["usuario/dataset-pesos"]`. Sem dataset anexado, o worker tenta baixar os pesos públicos novamente na inicialização.
4. Publique a nova versão Apps Script e teste `workerStatus` no app. O app mostra quando falta configuração, quando há execução ativa ou quando Kaggle recusa por cota/API.

O launcher consulta o estado mais recente antes de publicar nova versão e aplica bloqueio de concorrência e intervalo de segurança de 2 minutos. O worker encerra a sessão após 3 minutos sem tarefas para poupar a cota GPU; ao abrir o app com uma tarefa pendente, ele consulta a fila e tenta iniciar o Kaggle novamente. A execução continua sujeita à cota GPU e à fila gratuita.
