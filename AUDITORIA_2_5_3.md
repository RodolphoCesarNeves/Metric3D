# AD5X Studio 2.5.3 — auditoria de patch

## Alterações
1. Geração por descrição não depende mais de uma chamada Gemini: cria o modelo procedural local imediatamente.
2. Aprimoramento de texto pelo Gemini permanece opcional e independente.
3. Gemini repete até duas vezes adicionais em falhas transitórias de rede/timeout e HTTP 500, 502, 503 ou 504, com espera progressiva de 1,8 s e 4,2 s. Não repete 400, 401, 403, 404 ou 429.
4. Preservados Gemini 3.8 Flash, Nano Banana, armazenamento Android Keystore, importadores e fluxo sem Tencent/Tripo.

## Limitações não resolvidas
- O gerador por descrição ainda é geometria procedural baseada em categorias e regras; não é um modelo generativo neural nem garante escultura com qualidade de personagem comercial.
- Foto/desenho para escultura anatômica 360° continua sem modelo de reconstrução 3D compatível. Gemini Flash e Nano Banana não retornam malha STL/OBJ/GLB.
- Não foi possível validar compilação Android nem teste físico/fatiador neste ambiente.

## Testes
- `npm test`: 18/18 aprovados.
- `node --check`: módulos JavaScript verificados sem erros de sintaxe.
- Compilação Gradle/APK: não executada nesta revisão; requer acesso ao repositório de distribuição do Gradle.
- Teste no Android, chamada com chave Gemini real e validação no fatiador: pendentes.
