# AD5X Studio 2.8.6 — prévia e estimativas

## Novidades
- Após carregar ou fatiar um G-code, o aplicativo mostra uma prévia das trajetórias por camada.
- Use o controle deslizante para visualizar o percurso acumulado até a camada desejada.
- Tempo estimado, material, número de camadas e movimentos são apresentados quando o G-code contém esses dados.
- Informe o preço do filamento em R$/kg para estimar o custo do material.
- Se o G-code informar apenas o comprimento do filamento, a massa é aproximada conforme o material selecionado (diâmetro assumido: 1,75 mm).

## Uso
1. Configure o backend e os perfis AD5X conforme `backend/README.md`.
2. Fatie um modelo ou selecione um G-code AD5X existente.
3. A prévia e as estimativas serão carregadas automaticamente.
4. Arraste o controle de camada e informe o preço/kg do filamento.
5. Revise sempre o G-code antes de enviar à impressora.

## Limitações
A prévia é 2D e mostra trajetórias XY, não simula colisões, retração, fluxo, temperatura ou movimentos reais do cabeçote. O tempo é estimativa do OrcaSlicer. A massa derivada do comprimento é aproximada.

## Compilação
Abra `ad5x27work` no Android Studio e execute `Build > Assemble Project`. APK não foi compilado nesta sessão; requer Gradle disponível.
