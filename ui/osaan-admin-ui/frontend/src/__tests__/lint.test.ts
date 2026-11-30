/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { ESLint } from 'eslint';

// Lints source text with the project's own eslint.config.js, as `npm run lint` does.
const lint = async (code: string, filePath = 'src/LintFixture.tsx') => {
  const eslint = new ESLint({ cwd: process.cwd() });
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map(({ ruleId, severity }) => ({ ruleId, severity }));
};

describe('eslint.config.js', () => {
  it('fails a component that calls a hook conditionally', async () => {
    const messages = await lint(`
import { useState } from 'react';

export function Greeting({ show }: { show: boolean }) {
  if (show) {
    const [name] = useState('Anna');
    return <p>{name}</p>;
  }
  return null;
}
`);

    expect(messages).toContainEqual({ ruleId: 'react-hooks/rules-of-hooks', severity: 2 });
  });

  it('passes a component that calls its hooks unconditionally', async () => {
    const messages = await lint(`
import { useState } from 'react';

export function Greeting({ show }: { show: boolean }) {
  const [name] = useState('Anna');
  return show ? <p>{name}</p> : null;
}
`);

    expect(messages).toEqual([]);
  });
});
