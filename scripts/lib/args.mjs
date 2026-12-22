import { parseArgs } from 'node:util';

// The selection `make verify` and `make cluster-verify` take: `--only <names>`, `--changed <base>`
// and `--list`, with the command's own `flags`.
export function parseSelection(argv, { names, changed = null, flags = [] }) {
  const boolean = ['list', ...flags];
  const { values } = parseArgs({
    args: argv,
    options: { only: { type: 'string' }, changed: { type: 'string' }, ...Object.fromEntries(boolean.map((flag) => [flag, { type: 'boolean' }])) },
  });
  for (const name of ['only', 'changed']) if (values[name] === '') throw new Error(`--${name} needs a value`);
  const only = values.only?.split(',').filter(Boolean) ?? null;
  for (const name of only ?? []) {
    if (!names.includes(name)) throw new Error(`unknown component "${name}"; known: ${names.join(', ')}`);
  }
  return { only, changed: values.changed ?? changed, ...Object.fromEntries(boolean.map((flag) => [flag, values[flag] ?? false])) };
}
