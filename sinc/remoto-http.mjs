// Como o computador fala com a sincronização: pelo mesmo endereço do Vercel que o celular usa (api/sinc),
// com a mesma senha. No .env:
//   AUDIS_SINC_URL  endereço do app no Vercel (https://seu-app.vercel.app)
//   AUDIS_SENHA     a senha definida no Vercel
const env = process.env;
const base = () => String(env.AUDIS_SINC_URL || '').trim().replace(/\/$/, '');
export const sincNoComputador = () => /^https?:\/\//.test(base()) && !!env.AUDIS_SENHA;

async function pedir(corpo) {
  if (!sincNoComputador()) throw { code: 'unavailable', message: 'Falta configurar: ponha AUDIS_SINC_URL e AUDIS_SENHA no arquivo .env.' };
  let r;
  try { r = await fetch(base() + '/api/sinc', { method: 'POST', headers: { 'content-type': 'application/json', 'x-audis-senha': env.AUDIS_SENHA }, body: JSON.stringify(corpo) }); }
  catch { throw { code: 'offline', message: 'Sem conexão com ' + base() + '.' }; }
  const out = await r.json().catch(() => null);
  if (!r.ok || !out) throw { code: (out && out.code) || 'upstream_error', message: (out && out.message) || (r.status === 404 ? 'Esse endereço não tem a sincronização (confira AUDIS_SINC_URL e se o Vercel já publicou a versão nova).' : 'A sincronização respondeu ' + r.status + '.'), caminhos: out && out.caminhos };
  return out;
}
export const remotoHttp = () => ({
  limite: 2500000, // o Vercel recusa pedidos acima de 4,5 MB
  estado: commit => pedir({ acao: 'estado', commit }),
  ler: shas => pedir({ acao: 'ler', shas }),
  gravar: g => pedir({ acao: 'gravar', ...g }),
});
