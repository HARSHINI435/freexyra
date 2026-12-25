import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { readdirSync, existsSync } from 'node:fs';

function htmlInputs() {
  const entries = [];
  const root = readdirSync(process.cwd()).filter((f) => f.endsWith('.html'));
  for (const dir of ['tools', 'pages']) {
    if (existsSync(dir)) {
      for (const f of readdirSync(dir).filter((f) => f.endsWith('.html'))) {
        entries.push([`${dir}/${f.replace('.html', '')}`, resolve(dir, f)]);
      }
    }
  }
  return Object.fromEntries([...root.map((f) => [f.replace('.html', ''), resolve(f)]), ...entries]);
}

export default defineConfig({
  build: {
    rollupOptions: {
      input: htmlInputs(),
    },
  },
});
