// Função do Vercel: leva e traz os dados do app publicado para o repositório privado dos dados no GitHub.
// Variáveis de ambiente no Vercel (Settings › Environment Variables):
//   AUDIS_GIT_TOKEN  token do GitHub com leitura e escrita em "Contents" só no repositório dos dados
//   AUDIS_GIT_REPO   usuario/repositorio (privado)
//   AUDIS_SENHA      a mesma senha da IA, digitada no app em "Dados neste aparelho"
// O token nunca sai do servidor; o aparelho só manda a senha.
import { senhaConfere } from '../ia/claude.mjs';
import { sincConfigurada, conferirRepo, estado, ler, gravar } from '../sinc/github.mjs';

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ code: 'invalid_request', message: 'use POST' });
  if (!sincConfigurada() || !process.env.AUDIS_SENHA) return res.status(503).json({ code: 'unavailable', message: 'A sincronização não está configurada neste endereço.' });
  if (!senhaConfere(req.headers['x-audis-senha'])) return res.status(401).json({ code: 'not_granted', message: 'Senha incorreta.' });
  try {
    const c = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (c.acao === 'testar') { await conferirRepo(); return res.status(200).json({ ok: true }); }
    if (c.acao === 'estado') return res.status(200).json(await estado(c.commit));
    if (c.acao === 'ler') return res.status(200).json(await ler(c.shas, 2e6)); // a resposta do Vercel tem limite de tamanho
    if (c.acao === 'gravar') return res.status(200).json(await gravar(c));
    return res.status(400).json({ code: 'invalid_request', message: 'ação desconhecida' });
  } catch (e) {
    return res.status(e.status >= 400 && e.status < 600 ? e.status : 500).json({ code: e.code || 'upstream_error', message: e.message || String(e), ...(e.caminhos ? { caminhos: e.caminhos } : {}) });
  }
}
