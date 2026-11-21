# AD5X Studio 2.8.4

## Novidades
1. O modelo é exibido na disposição original ao importar.
2. Use **Organizar peças na mesa** apenas quando quiser distribuir as peças.
3. Use **Restaurar disposição original** para desfazer a organização e voltar ao arranjo recebido.
4. **Centralizar conjunto** move o conjunto sem separar as peças.
5. **Exportar 3MF editado** gera um 3MF de modelo com malhas separadas e cores básicas.

### Atenção sobre 3MF e impressão
O arquivo exportado é um 3MF de modelo, não um 3MF fatiado. Abra-o no Orca-Flashforge, selecione o perfil Flashforge AD5X 0.4, confira a mesa, filamentos IFS, orientação e suportes, fatie e exporte o arquivo de placa fatiada ou G-code.

### Onde encontrar um arquivo enviado sem iniciar impressão
Na AD5X, volte à tela inicial e abra o menu/ícone de memória ou lista de modelos. Selecione o arquivo enviado e avance em **Next**. Para arquivos 3MF fatiados, confira os canais IFS antes de iniciar.

## Compilação
Abra a pasta `ad5x27work` no Android Studio e execute `Build > Assemble Project`.
