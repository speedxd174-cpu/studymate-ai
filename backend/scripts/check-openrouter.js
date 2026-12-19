// Checks your REAL OpenRouter connection. Run it with:
//
//   npm run check:ai        (inside the backend folder)
//
// It does three things:
//   1. Asks the AI one short question with your key and model.
//   2. Tries a deliberately wrong key, to confirm we explain that error well.
//   3. Tries a model that does not exist, to confirm we explain that too.
//
// Only check 1 uses one request from your daily OpenRouter allowance.
// Your key is never printed.

import { loadConfig } from '../config/env.js';
import { createAiService } from '../services/aiService.js';

const config = loadConfig();
const { apiKey, model } = config.openrouter;
let failures = 0;

// One tiny question, so the check costs almost nothing.
const TEST_MESSAGES = [
  { role: 'user', content: 'In two short sentences: what should someone check before buying a used laptop?' },
];

const pass = (text) => console.log(`  PASS  ${text}`);
const fail = (text) => { failures += 1; console.log(`  FAIL  ${text}`); };

console.log('');
console.log('ShopMate AI: OpenRouter connection check');
console.log('-----------------------------------------');

if (!apiKey) {
  console.log('  No API key found.');
  console.log('  Open backend/.env and paste your key after OPENROUTER_API_KEY=');
  console.log('  (If backend/.env does not exist yet, copy backend/.env.example and rename the copy to .env)');
  console.log('');
  process.exit(1);
}

console.log(`  Key:    found (${apiKey.length} characters, kept hidden)`);
console.log(`  Model:  ${model}`);
if (!apiKey.startsWith('sk-or-')) {
  console.log('  Note:   OpenRouter keys normally start with "sk-or-". Check that you pasted the whole key.');
}
console.log('');

// 1. A real question with your real settings.
console.log('1. Asking the AI a real question (this can take up to a minute)...');
try {
  const startedAt = Date.now();
  const result = await createAiService(config.openrouter).chat({ messages: TEST_MESSAGES });
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
  pass(`Got a real AI answer in ${seconds} s from "${result.model}".`);
  console.log('');
  console.log(result.text.split('\n').map((line) => `        ${line}`).join('\n'));
  console.log('');
} catch (error) {
  fail(`${error.code}: ${error.hint || error.message}`);
  console.log('');
}

// 2. A wrong key should produce our "invalid key" error.
console.log('2. Checking that a wrong key is reported clearly...');
try {
  await createAiService({ ...config.openrouter, apiKey: 'sk-or-v1-this-key-is-deliberately-wrong' }).chat({ messages: TEST_MESSAGES });
  fail('A wrong key was accepted, which should not happen.');
} catch (error) {
  if (error.code === 'AI_INVALID_KEY') pass('A wrong key gives the error AI_INVALID_KEY.');
  else fail(`Expected AI_INVALID_KEY but got ${error.code}: ${error.hint || error.message}`);
}

// 3. A model that does not exist should produce our "model unavailable" error.
console.log('3. Checking that a missing model is reported clearly...');
try {
  await createAiService({ ...config.openrouter, model: 'shopmate/this-model-does-not-exist' }).chat({ messages: TEST_MESSAGES });
  fail('A made-up model name was accepted, which should not happen.');
} catch (error) {
  if (error.code === 'AI_MODEL_UNAVAILABLE') pass('A missing model gives the error AI_MODEL_UNAVAILABLE.');
  else fail(`Expected AI_MODEL_UNAVAILABLE but got ${error.code}: ${error.hint || error.message}`);
}

console.log('');
console.log(failures === 0
  ? 'All checks passed. Your OpenRouter connection works.'
  : `${failures} check(s) failed. Read the messages above, fix backend/.env, and run this again.`);
console.log('');
process.exit(failures === 0 ? 0 : 1);
