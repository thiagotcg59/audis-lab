// .env simples (CHAVE=valor), sem dependências. Não troca o que já está no ambiente.
import fs from 'node:fs';
import path from 'node:path';

export function carregarEnv(raiz) {
  const arq = path.join(raiz, '.env');
  if (!fs.existsSync(arq)) return;
  for (const linha of fs.readFileSync(arq, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(linha);
    if (m && !linha.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
