import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('the pull request template offers one signature per tool', () => {
  const template = readFileSync(new URL('../.github/PULL_REQUEST_TEMPLATE.md', import.meta.url), 'utf8');
  for (const signature of [
    'Claude Code: 🤖 Generated with [Claude Code](https://claude.com/claude-code)',
    'GitHub Copilot: 🤖 Generated with [GitHub Copilot](https://github.com/features/copilot)',
    'OpenAI Codex: 🤖 Generated with [OpenAI Codex](https://openai.com/codex)',
  ]) {
    assert.ok(template.includes(signature), `missing signature line: ${signature}`);
  }
});
