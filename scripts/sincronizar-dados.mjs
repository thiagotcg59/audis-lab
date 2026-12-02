// Sincroniza a pasta dados/ com a nuvem (o banco no Vercel, o mesmo que o celular usa).
//   npm run dados:sincronizar                 envia o que mudou aqui e recebe o que mudou nos outros aparelhos
//   npm run dados:sincronizar -- --receber    primeira vez: vale a cópia da nuvem (a pasta atual é copiada antes para dados-antes-de-receber-…/)
//   npm run dados:sincronizar -- --enviar     primeira vez: vale a cópia deste computador
// Precisa de AUDIS_SINC_URL e AUDIS_SENHA no .env. Com "npm run dev" aberto, isto acontece sozinho.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { carregarEnv } from '../sinc/env.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
carregarEnv(raiz);
const { sincNoComputador: sincConfigurada } = await import('../sinc/remoto-http.mjs');
const { sincronizarPasta } = await import('../sinc/pasta.mjs');
const dados = path.resolve(raiz, process.env.AUDIS_DADOS || 'dados');
const modo = process.argv.includes('--receber') ? 'receber' : process.argv.includes('--enviar') ? 'enviar' : undefined;

if (!sincConfigurada()) { console.error('Falta configurar: ponha AUDIS_SINC_URL (endereço do app no Vercel) e AUDIS_SENHA no arquivo .env (veja .env.example).'); process.exit(1); }
try {
  const r = await sincronizarPasta(dados, { modo });
  if (r.copia) console.log('Cópia da pasta antes de receber: ' + r.copia);
  console.log(`Pronto: ${r.enviados} enviado(s), ${r.recebidos.length} recebido(s)${r.juntados ? `, ${r.juntados} juntado(s) (mudaram nos dois lados)` : ''}.`);
  if (r.grandes.length) console.log('Grandes demais para enviar: ' + r.grandes.join(', '));
} catch (e) {
  if (e && e.code === 'escolher') {
    console.error(`Este computador e a nuvem têm dados diferentes (${e.diferentes} arquivo(s)). Escolha qual cópia vale:\n  npm run dados:sincronizar -- --receber   usa a da nuvem (a pasta atual é copiada antes, nada se perde)\n  npm run dados:sincronizar -- --enviar    usa a deste computador`);
    process.exit(2);
  }
  console.error('Não sincronizou: ' + ((e && e.message) || e)); process.exit(1);
}
