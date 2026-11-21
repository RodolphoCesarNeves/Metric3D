# AD5X Studio 2.9.0 — worker Wonder3D no Kaggle

O notebook `AD5X_Studio_2_9_0_worker.ipynb` prepara uma sessão Kaggle com GPU e executa o worker da fila persistida no Google Drive. Além de reconstruir imagens com Wonder3D, ele recebe 3MFs grandes em blocos, converte-os no worker e devolve um STL simplificado para o celular. As células foram separadas para evitar executar as centenas de células antigas do notebook `notebook_3d`.

## Preparação da sessão Kaggle

1. Importe `AD5X_Studio_2_9_0_worker.ipynb` como um notebook novo no Kaggle.
2. Em **Settings**, habilite Internet e GPU. A primeira célula instala Python 3.10, PyTorch CUDA e as dependências e clona Wonder3D. Ela procura um checkpoint Wonder3D anexado em `/kaggle/input`; se não encontrar, baixa cerca de 2,6 GB de pesos oficiais para a sessão.
3. Execute a célula de preparação e, quando terminar, execute a célula de validação. A validação mostra o tipo de GPU/CUDA sem imprimir Secrets.
4. Confirme que os Kaggle Secrets existentes têm os nomes `AD5X_BACKUP_URL` (URL `/exec` do Web App) e `AD5X_BACKUP_SECRET` (o segredo Kaggle já configurado no Apps Script).
5. A inicialização normal pode ser solicitada pelo Apps Script quando uma tarefa entra na fila. Para a primeira configuração, o notebook gerado precisa estar na pasta Drive `ambiente`, e as Script Properties `KAGGLE_API_USERNAME`, `KAGGLE_API_KEY` e `KAGGLE_KERNEL_SLUG` precisam estar configuradas. Também é possível executar a última célula manualmente para validar o worker.

Não use **Run All** no notebook antigo com centenas de células. Kaggle apaga `/kaggle/working` quando a sessão reinicia; o bootstrap recria o ambiente automaticamente na próxima execução. A fila e os arquivos enviados continuam no Drive. O launcher pode solicitar nova execução, mas isso depende da chave Kaggle, do slug, do notebook na pasta `ambiente`, da cota e da disponibilidade da GPU.

### Evitar baixar os pesos de novo

O Google Drive pode ser o arquivo mestre, mas o Apps Script não é um bom servidor para transferir os 2,6 GB do modelo: execuções de script têm limite de duração e chamadas URL Fetch limitam corpos a 50 MB. Para reinícios frequentes, crie **uma vez** um Dataset privado no Kaggle contendo o snapshot completo `flamehaze1115/wonder3d-v1.0` (incluindo `model_index.json`, `unet/` e `scheduler/`) e anexe-o como entrada (`Add Input`) ao notebook. O bootstrap procura esses arquivos em `/kaggle/input` e usa o checkpoint diretamente, sem copiar nem baixar de novo para `/kaggle/working`.

É possível guardar uma cópia de segurança no Drive; para transformá-la em entrada persistente do Kaggle, será necessário carregá-la uma vez como Dataset privado. O dataset permanece entre sessões, mas **não** mantém a GPU ligada nem preserva o ambiente Python instalado: após uma sessão expirar, as dependências são reinstaladas e o worker deve ser iniciado novamente. Sem um Dataset persistente anexado, a alternativa atual continua sendo baixar os pesos de novo do Hugging Face.

#### Fluxo único de cache do modelo

1. No Kaggle, crie um Dataset **privado** com os arquivos do checkpoint e publique uma versão.
2. No notebook worker, use **Add Input** para anexar esse Dataset e deixe-o anexado para as próximas sessões.
3. Execute o bootstrap. Se `model_index.json`, `unet/config.json` e `scheduler/scheduler_config.json` estiverem presentes, o script usa o caminho read-only do Dataset como `pretrained_model_name_or_path`.

Isso evita repetir o download dos pesos. O primeiro upload do dataset continua sendo uma etapa manual única; guardar o arquivo só no Drive não o anexa automaticamente ao Kaggle.

### Conversão remota de 3MF grande

O worker usa `trimesh` 5.2.1 para ler 3MF Production/Bambu/Orca e `fast-simplification` para reduzir a malha a no máximo 220 mil triângulos antes de devolver STL. Isso evita descompactar centenas de megabytes no Android. A simplificação reduz detalhes; mantenha o original e revise o STL no visualizador e no fatiador. Os blocos são baixados individualmente do Drive e remontados em arquivo temporário no Kaggle.

#### Iniciar sem abrir o Kaggle

O launcher implementado no Apps Script verifica o estado do kernel e pode enviar uma nova versão privada do notebook pela API Kaggle quando há trabalho pendente. A credencial Kaggle fica nas Script Properties, nunca no APK. Isso automatiza a solicitação de inicialização, mas não garante GPU imediata nem contorna cotas; uma fila sem trabalho não inicia uma sessão.

## Ajustes para Kaggle

- Usa Python 3.10.22 e PyTorch 1.13.1 CUDA 11.7, compatíveis com o stack publicado por Wonder3D.
- Faz fallback de atenção sem xFormers e reduz workers do DataLoader.
- Se tiny-cuda-nn não estiver disponível, usa codificações e MLP PyTorch do Instant-NSR. Essa compatibilidade pode reduzir a fidelidade ou aumentar o tempo da reconstrução; a malha resultante precisa ser inspecionada no visualizador e no fatiador.
- Mantém os pesos e código em armazenamento temporário Kaggle; eles são baixados novamente após uma sessão descartada.

## Integração com o Apps Script e o app

O contrato da fila está em `../cloud/Code.gs`: `enqueue3d`, `claim3d`, `workerHeartbeat`, `workerStatus`, `jobStatus`, `complete3d` e `fail3d`. O app pode consultar o heartbeat para distinguir uma fila aguardando de um worker ativo. O worker consulta o endpoint publicado, baixa a entrada autorizada, gera seis vistas, reconstrói/exporta STL ou GLB e envia o resultado ao Drive em blocos.

O botão **Verificar worker** consulta o Apps Script. Com tarefas pendentes, o Apps Script pode solicitar o launcher Kaggle; sem tarefas, apenas informa o estado do worker.

Se o worker terminar com `Ação desconhecida: workerHeartbeat` ou o app não reconhecer `workerStatus`, o Web App ainda está servindo uma publicação antiga. Atualize `cloud/Code.gs` no projeto Apps Script e crie uma nova implantação do tipo Web App antes de executar novamente esta célula. O worker identifica essa condição e exibe uma orientação direta sem mostrar os Secrets.

O worker local nesta pasta é a fonte incorporada no notebook. Alterações nele exigem regenerar o notebook executando `python build_notebook.py`.

## Estado da implementação

- Verificação local em 20/11/2026: o notebook JSON é válido e o código Python embutido na quarta célula é byte a byte igual a `worker.py`; ambos incluem `workerHeartbeat` e encerramento após três minutos ocioso.
- A implantação Apps Script visível no editor é a versão 29, de 16/11/2026. O endpoint Web App responde e rejeitou a credencial inválida no teste de conectividade. Esse teste não confirma as rotas protegidas com uma credencial válida.
- Os arquivos locais `cloud/Code.gs` e `kaggle/worker.py` são de 20/11/2026, posteriores à data mostrada para a implantação. Portanto, a captura não comprova que a implantação publicada contém o launcher e as mudanças locais mais recentes.
- Não foi possível verificar a versão remota do notebook nem fazer uma chamada autenticada de `workerHeartbeat` nesta sessão. A confirmação ponta a ponta exige que o notebook remoto receba o código atual, que o launcher esteja configurado e que o worker reporte heartbeat; só então uma tarefa de teste confirma a geração e o retorno STL/GLB.
- A suíte local JavaScript passou com 50 testes e os testes unitários Python do slicer passaram com 5 testes. Isso valida os componentes locais, não substitui o teste remoto Kaggle/Drive.
