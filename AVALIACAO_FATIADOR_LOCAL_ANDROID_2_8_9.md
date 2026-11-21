# AD5X Studio 2.8.9 — avaliação de motor de fatiamento local

## Decisão técnica preliminar

Candidato recomendado para prova de conceito: **CuraEngine** (motor C++ de linha de comando), compilado para Android `arm64-v8a` com Android NDK e invocado pelo app por meio de JNI ou processo nativo controlado.

### Por que avaliar CuraEngine
- É um motor independente de interface gráfica e foi concebido para converter modelos 3D em G-code.
- A interface de linha de comando favorece integração com o fluxo atual do AD5X Studio.
- A arquitetura Android NDK permite compilar bibliotecas e executáveis nativos para `arm64-v8a`.
- Em princípio, tende a exigir uma integração menor do que portar toda a interface e o ecossistema do OrcaSlicer.

### Limitações e riscos
- Não é um fatiador pronto para AD5X: será necessário criar/importar e validar perfis de máquina, extrusor, filamentos, start/end G-code, limites e comandos específicos da FlashForge.
- Compatibilidade de G-code, IFS de quatro canais, trocas de ferramenta, nivelamento e protocolo LAN precisa ser testada na impressora real.
- O motor e suas dependências aumentam o tamanho do APK e exigem compilação nativa ARM64, testes de memória, temperatura e desempenho no aparelho.
- A licença do CuraEngine é AGPL-3.0; a distribuição do aplicativo deve cumprir as obrigações de licença e disponibilização do código correspondente.

## Alternativas avaliadas em pesquisa
- CuraEngine: motor CLI C++ autônomo; candidato para integração mínima.
- OrcaSlicer Android comunitário: existe um port não oficial com engine upstream, mas está em estágio preview e tem uma cadeia de build pesada.
- TrioSlicer: demonstra que motores de fatiamento podem ser compilados para ARM64 Android, mas inclui múltiplos engines e não é uma dependência leve.
- DolphinSlicer: projeto Android com engine próprio declarado; requer auditoria de fidelidade geométrica e G-code antes de ser adotado para uma impressora específica.

## Estado real nesta versão
Esta versão **não contém ainda um motor de fatiamento local**. A interface informa explicitamente que o candidato está em avaliação e que o fatiamento remoto existente continua sendo a única opção funcional até que um binário ARM64 e perfis AD5X sejam integrados e validados. O app não deve produzir G-code fictício ou apresentar uma simulação como fatiamento real.

## Próximas etapas para prova de conceito
1. Confirmar ABI do celular (`arm64-v8a`) e memória disponível.
2. Fixar uma versão do CuraEngine e suas dependências.
3. Cross-compilar com Android NDK/CMake.
4. Criar perfil AD5X 0.4 mm e perfis de PLA/PETG, começando com um único extrusor.
5. Comparar dimensões, temperaturas, movimentos, retração e start/end G-code com um arquivo conhecido do Orca-Flashforge.
6. Testar primeiro sem impressão física; depois executar impressão supervisionada de um cubo de calibração.
7. Só então habilitar a opção “Fatiar localmente”.

## Referências técnicas
- CuraEngine upstream: https://github.com/Ultimaker/CuraEngine
- Android NDK / CMake e ABI: https://developer.android.com/ndk/guides/cmake
- Port comunitário OrcaSlicer Android (preview): https://github.com/LucasCoraca/orcaslicer-android
- TrioSlicer Android: https://github.com/tomppi/trioslicer
