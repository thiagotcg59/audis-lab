// Função do Vercel: o lembrete de estudo.
//   GET   chamado pelo Vercel de hora em hora (vercel.json, "crons"); só manda aviso nos horários que o aluno escolheu.
//         Não devolve dado nenhum do aluno. Chamado por outra pessoa, não faz nada além do aviso daquela hora, e o aparelho
//         ignora um aviso repetido. Com CRON_SECRET no Vercel (opcional), só o próprio Vercel consegue chamar.
//   POST  { sub }: aviso de teste para o aparelho que pediu. Precisa da senha (x-audis-senha).
import { senhaConfere } from '../ia/claude.mjs';
import { sincConfigurada } from '../sinc/github.mjs';
import { lembrar, enviar, inscricaoOk } from '../lembrete/servidor.mjs';

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (!sincConfigurada() || !process.env.AUDIS_SENHA) return res.status(503).json({ code: 'unavailable', message: 'O lembrete precisa da sincronização configurada.' });
  try {
    if (req.method === 'GET') {
      const s = process.env.CRON_SECRET;
      if (s && req.headers.authorization !== 'Bearer ' + s) return res.status(401).json({ code: 'not_granted' });
      const r = await lembrar({ expr: req.headers['x-vercel-cron-schedule'] });
      console.log('lembrete:', JSON.stringify(r)); // aparece nos registros do Vercel
      return res.status(200).json({ ok: true });
    }
    if (req.method !== 'POST') return res.status(405).json({ code: 'invalid_request', message: 'use GET ou POST' });
    if (!senhaConfere(req.headers['x-audis-senha'])) return res.status(401).json({ code: 'not_granted', message: 'Senha incorreta.' });
    const { sub } = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (!inscricaoOk(sub)) return res.status(400).json({ code: 'invalid_request', message: 'Este navegador não é aceito para avisos.' });
    await enviar(sub, { vez: 'teste-' + Date.now(), t: 'Os lembretes estão ligados', b: 'É assim que o aviso chega. Toque para estudar 5 minutos.', u: '/#/rapido' });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('lembrete:', e?.statusCode || e?.status || '', e?.message || e);
    return res.status(502).json({ code: 'upstream_error', message: 'Não foi possível mandar o aviso agora.' });
  }
}
