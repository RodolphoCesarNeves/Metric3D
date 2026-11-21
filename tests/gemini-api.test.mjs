import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const kotlin = readFileSync(new URL('../app/src/main/java/com/rodolpho/ad5xstudio/MainActivity.kt', import.meta.url), 'utf8');
test('Gemini uses current stable 3.8 Flash endpoint for image and text calls', () => {
  assert.match(kotlin, /private val geminiModel = "gemini-3\.8-flash"/);
  assert.equal((kotlin.match(/models\/\$geminiModel:generateContent/g) || []).length, 2);
  assert.doesNotMatch(kotlin, /gemini-2\.5-flash:generateContent/);
});
test('Gemini 3.8 request omits unsupported temperature configuration and allows slower mobile networks', () => {
  assert.doesNotMatch(kotlin, /generationConfig[^\n]*temperature/);
  assert.match(kotlin, /responseMimeType", "application\/json/);
  assert.match(kotlin, /thinkingLevel", "LOW"/);
  assert.match(kotlin, /geminiConnectTimeoutMs = 25000/);
  assert.match(kotlin, /geminiReadTimeoutMs = 90000/);
  assert.match(kotlin, /Timeout durante \$requestStage/);
});
test('HTTP failures map to actionable messages', () => {
  for (const code of ['400','401, 403','404','429','in 500..599']) assert.ok(kotlin.includes(code));
});

test('Gemini retries transient 5xx and network failures but not quota/auth failures', () => {
  assert.match(kotlin, /withGeminiTransientRetry/);
  assert.match(kotlin, /attempt >= 2/);
  assert.match(kotlin, /1800L/);
  assert.match(kotlin, /4200L/);
  assert.match(kotlin, /Gemini HTTP \(500\|502\|503\|504\)/);
  assert.doesNotMatch(kotlin, /Gemini HTTP \(429/);
});
