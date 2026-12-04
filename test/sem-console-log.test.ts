import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('nenhum arquivo de src usa console.log (stdout é o canal do protocolo)', () => {
  const arquivos = (readdirSync('src', { recursive: true }) as string[]).filter((f) => f.endsWith('.ts'));
  expect(arquivos.length).toBeGreaterThanOrEqual(8);
  const comLog = arquivos.filter((f) => readFileSync(join('src', f), 'utf8').includes('console.log'));
  expect(comLog).toEqual([]);
});
