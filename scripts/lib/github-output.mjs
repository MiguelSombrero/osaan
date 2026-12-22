import { appendFileSync } from 'node:fs';

// Sets the step's outputs in GitHub Actions; elsewhere it prints them.
export function writeOutputs(values) {
  const lines = Object.entries(values).map(([name, value]) => `${name}=${typeof value === 'string' ? value : JSON.stringify(value)}\n`).join('');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lines);
  else console.log(lines);
}
