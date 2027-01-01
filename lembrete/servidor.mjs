// Lembrete de estudo (lado do servidor): escolhe a pergunta da vez e manda o aviso aos aparelhos, mesmo com o app fechado.
// Usado por api/lembrete.js, que o Vercel chama de hora em hora (vercel.json, "crons").
// Lê do repositório privado dos dados, sem gravar nada nele:
//   db/lembrete/cfg.json    horários, fuso e a inscrição de cada aparelho
//   db/lembrete/fila.json   as próximas perguntas, preparadas pelo app (módulo 51)
//   db/crono/plano.json     folgas e data da prova;  db/estudo/*.json  o que já foi estudado hoje
// A chave que assina os avisos (VAPID) sai do AUDIS_GIT_TOKEN, que já é secreto: não há nada novo para configurar.
// Se o token for trocado, a chave muda e o app refaz a inscrição sozinho na próxima vez que for aberto.
import crypto from 'node:crypto';
import { estado, ler, sincConfigurada } from '../sinc/github.mjs';

const SITE = 'https://audis-lab.vercel.app';
export const MAX_POR_DIA = 3;
// Só serviços de aviso dos navegadores: o servidor não manda nada para outro endereço.
const SERVICOS = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.notify\.windows\.com|web\.push\.apple\.com)\//;

export function chaves() {
  if (!sincConfigurada()) return null;
  for (let n = 0; n < 5; n++) {
    const priv = Buffer.from(crypto.hkdfSync('sha256', process.env.AUDIS_GIT_TOKEN, 'audis-lembrete', 'vapid-' + n, 32));
    const ec = crypto.createECDH('prime256v1');
    try { ec.setPrivateKey(priv); } catch { continue; } // fora do intervalo da curva: praticamente impossível
    return { publicKey: ec.getPublicKey().toString('base64url'), privateKey: priv.toString('base64url') };
  }
  return null;
}
export const inscricaoOk = s => !!s && SERVICOS.test(s.endpoint) && typeof s.keys?.p256dh === 'string' && typeof s.keys?.auth === 'string';

export async function enviar(sub, aviso) {
  const { sendNotification } = await import('web-push');
  const k = chaves();
  return sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }, JSON.stringify(aviso), {
    vapidDetails: { subject: SITE, ...k }, TTL: 3600, urgency: 'high', timeout: 10000,
  });
}

// data, hora e minuto de um instante num fuso
export function local(ms, tz) {
  let f;
  const op = { hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' };
  try { f = new Intl.DateTimeFormat('en-CA', { ...op, timeZone: tz }); } catch { f = new Intl.DateTimeFormat('en-CA', { ...op, timeZone: 'America/Cuiaba' }); }
  const p = Object.fromEntries(f.formatToParts(ms).map(x => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, h: +p.hour, min: +p.minute };
}
// O Vercel diz qual agendamento disparou ("0 16 * * *"). No plano grátis ele pode disparar até o fim daquela hora.
export function instanteDoCron(expr, agora) {
  const m = /^0 (\d{1,2}) \* \* \*$/.exec(expr || ''), d = new Date(agora);
  d.setUTCMinutes(0, 0, 0);
  if (m) { d.setUTCHours(+m[1]); if (d.getTime() > agora) d.setUTCDate(d.getUTCDate() - 1); }
  return d.getTime();
}
export const horasDe = cfg => [...new Set((Array.isArray(cfg?.hs) ? cfg.hs : []).filter(h => Number.isInteger(h) && h >= 0 && h < 24))].sort((a, b) => a - b).slice(0, MAX_POR_DIA);

// a pergunta da vez: anda uma posição a cada aviso, também nos dias em que o app não foi aberto
export function daVez(fila, dia, pos, porDia) {
  const L = (Array.isArray(fila?.it) ? fila.it : []).filter(x => x && x.q && x.m && x.p && x.r);
  if (!L.length) return null;
  const dias = Math.max(0, Math.round((Date.parse(dia) - Date.parse(fila.dia || dia)) / 864e5)) || 0;
  return L[(dias * porDia + pos) % L.length];
}
export function avisoDe(x, vez) {
  if (!x) return { vez, t: 'Hora de estudar', b: 'Cinco minutos já contam. Toque para começar.', u: '/#/rapido' };
  return { vez, t: x.t, b: `${x.q}\n5 minutos de ${x.d || 'estudo'}. Toque para responder.`, u: '/#/rapido?' + new URLSearchParams({ m: x.m, p: x.p, r: x.r }) };
}

export async function lembrar({ expr, agora = Date.now(), manda = enviar } = {}) {
  const { arvore } = await estado();
  const le = async caminhos => {
    const C = caminhos.filter(p => arvore[p]), { blobs } = await ler(C.map(p => arvore[p]));
    return C.map(p => { try { return JSON.parse(Buffer.from(blobs[arvore[p]], 'base64').toString('utf8')); } catch { return null; } });
  };
  const [cfg] = await le(['db/lembrete/cfg.json']);
  const subs = Object.values(cfg?.ap || {}).map(a => a?.sub).filter(inscricaoOk);
  const hs = horasDe(cfg);
  if (!subs.length || !hs.length) return { enviados: 0, motivo: 'desligado' };
  const t = instanteDoCron(expr, agora), L = local(t, cfg.tz), pos = hs.indexOf(L.h);
  if (pos < 0 || agora - t > 75 * 6e4) return { enviados: 0, motivo: 'fora do horário' };
  const [plano] = await le(['db/crono/plano.json']);
  if (plano?.cfg?.folgas?.includes?.(L.dia)) return { enviados: 0, motivo: 'folga' };
  if (plano?.cfg?.prova && L.dia >= plano.cfg.prova) return { enviados: 0, motivo: 'prova' };
  // já estudou desde o aviso anterior (ou, no primeiro do dia, desde que o dia começou)
  const desde = pos ? t - (L.h - hs[pos - 1]) * 36e5 : 0;
  const docs = await le(Object.keys(arvore).filter(p => p.startsWith('db/estudo/') && p.endsWith(`-${L.dia.slice(0, 7)}.json`)));
  const fora = Object.assign({}, ...docs.map(d => d?.x));
  const seg = docs.flatMap(d => Object.entries(d?.s || {})).reduce((n, [id, s]) => n + (!fora[id] && s?.dia === L.dia && s.f > desde && s.seg > 0 ? s.seg : 0), 0);
  if (seg >= 60) return { enviados: 0, motivo: 'já estudou' };
  const [fila] = await le(['db/lembrete/fila.json']);
  const aviso = avisoDe(daVez(fila, L.dia, pos, hs.length), `${L.dia}-${L.h}`);
  const r = await Promise.allSettled(subs.map(s => manda(s, aviso)));
  return { enviados: r.filter(x => x.status === 'fulfilled').length, falhas: r.filter(x => x.status === 'rejected').length };
}
