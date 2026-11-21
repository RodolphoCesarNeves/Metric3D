# AD5X Studio 2.1 — Gemini + Nano Banana + modelador próprio

## O que mudou
- Removida a integração e configuração de Tencent Hunyuan3D.
- Removidas as chamadas e telas da API Tripo.
- Gemini continua para análise de fotos/desenhos e aprimoramento de descrições.
- Nano Banana é usado pelo fluxo manual no app Gemini: o AD5X Studio monta e copia um prompt ortográfico, abre o Gemini e o usuário importa a imagem gerada de volta.
- Modelador próprio continua criando bonecos procedurais, relevos de foto/desenho, formas, texto 3D, ajuste de escala e exportação STL.

## Fluxo recomendado
1. Configure a chave Gemini em Google AI Studio e salve-a dentro do app.
2. Importe uma foto e use Analisar imagem para obter descrição, paleta e alertas.
3. Preencha a ideia e toque em Abrir Nano Banana. O prompt será copiado e o Gemini será aberto.
4. No Gemini, escolha Criar imagens, cole o prompt, gere a referência e salve a imagem.
5. Volte ao AD5X Studio, importe a imagem gerada e use Construir boneco 3D ou as ferramentas de relevo/modelagem.
6. Ajuste as partes, dimensões e espessuras; exporte STL e confira no Orca-Flashforge.

## Gratuidade: limite importante
A análise de texto/imagem em modelos Gemini selecionados pode ter cota gratuita na Gemini API. A geração Nano Banana pela API Gemini não tem cota gratuita indicada na tabela oficial de preços consultada. Por isso esta versão abre o app Gemini para o usuário usar a experiência gratuita disponível na conta, em vez de chamar a API de imagem e arriscar cobrança. Cotas e disponibilidade do app Gemini podem mudar.

## Limitações honestas
- Nano Banana gera imagens, não malhas 3D.
- O boneco procedural é uma aproximação estilizada, não uma reconstrução fiel automática de rosto ou objeto.
- Foto para relevo preserva tons como alturas; não reconstrói volume completo.
- A exportação 3MF não está implementada nesta versão; STL não preserva cores.
- O projeto não foi compilado/testado em dispositivo nesta entrega.

## Segurança
A chave Gemini é armazenada criptografada no Android Keystore no aparelho. Para distribuição pública, prefira um backend próprio para proteger chaves e impor limites.
