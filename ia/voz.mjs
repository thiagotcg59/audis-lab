// Ponte com as vozes pagas (texto em voz). Usada em dev/server.mjs (computador) e api/voz.js (Vercel).
// As chaves vêm do ambiente e nunca vão para o navegador. Há duas vozes, e cada uma liga sozinha com as suas variáveis:
//
// ElevenLabs ("el"), cobrada por caractere:
//   ELEVENLABS_API_KEY    chave da API (elevenlabs.io › Developers › API Keys)
//   ELEVENLABS_VOICE_ID   id da voz escolhida (em Voices, menu da voz › "Copy voice ID")
//   ELEVENLABS_MODEL      opcional; padrão eleven_multilingual_v2
//
// Google Cloud Text-to-Speech ("gg"), com cota grátis por mês (depende do tipo da voz, veja tipoGoogle):
//   GOOGLE_TTS_API_KEY    chave de API do Google Cloud, com a "Cloud Text-to-Speech API" ativada no projeto
//   GOOGLE_TTS_VOICE      opcional; nome da voz, padrão pt-BR-Wavenet-B (outras: pt-BR-Wavenet-A…E,
//                         pt-BR-Neural2-A…C, pt-BR-Chirp3-HD-Kore, pt-BR-Chirp3-HD-Charon, pt-BR-Standard-A…E)
//   GOOGLE_TTS_MODEL      opcional; só para as vozes do Gemini: o id do modelo, ex. gemini-2.5-flash-tts ou
//                         gemini-2.5-pro-tts. Com ele, GOOGLE_TTS_VOICE é só o nome da voz (ex. Achernar, Kore, Charon).
//   GOOGLE_TTS_ESTILO     opcional; só com o Gemini: instrução de como ler (ex. "Leia como um professor calmo")
//   GOOGLE_TTS_IDIOMA     opcional; padrão: o começo do nome da voz (pt-BR-…) ou pt-BR
//
// Sem dependências: usa o fetch do Node.
const env = process.env;
const BASE_EL = () => (env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io').replace(/\/$/, '');
const BASE_GG = () => (env.GOOGLE_TTS_BASE_URL || 'https://texttospeech.googleapis.com').replace(/\/$/, '');
export const MAX_TEXTO = 2500; // caracteres por pedido; o app manda um parágrafo de cada vez (o Google aceita até 5000 bytes)

const modeloEl = () => env.ELEVENLABS_MODEL || 'eleven_multilingual_v2';
const vozGg = () => (env.GOOGLE_TTS_VOICE || 'pt-BR-Wavenet-B').trim();
const modeloGg = () => (env.GOOGLE_TTS_MODEL || '').trim();
const estiloGg = () => (modeloGg() ? (env.GOOGLE_TTS_ESTILO || '').trim() : '');
// vozes clássicas têm o idioma no nome (pt-BR-Wavenet-B); as do Gemini não (Achernar)
const idiomaGg = () => (env.GOOGLE_TTS_IDIOMA || '').trim() || (/^[a-z]{2,3}-[A-Z]{2}-/.test(vozGg()) ? vozGg().split('-').slice(0, 2).join('-') : 'pt-BR');
const elLigada = () => !!env.ELEVENLABS_API_KEY && !!env.ELEVENLABS_VOICE_ID;
const ggLigada = () => !!env.GOOGLE_TTS_API_KEY;

// Tipo da voz do Google e a cota grátis de cada mês, em caracteres (tabela de preços do Google Cloud, dez/2026).
// O Google cobra o que passar da cota no cartão cadastrado na conta.
export function tipoGoogle(nome = vozGg(), modelo = modeloGg()) {
  if (modelo) return { tipo: 'Gemini', gratis: 0 };
  if (/chirp3?-hd/i.test(nome)) return { tipo: 'Chirp 3 HD', gratis: 1e6 };
  if (/neural2/i.test(nome)) return { tipo: 'Neural2', gratis: 1e6 };
  if (/wavenet/i.test(nome)) return { tipo: 'WaveNet', gratis: 4e6 };
  if (/standard/i.test(nome)) return { tipo: 'Standard', gratis: 4e6 };
  return { tipo: '', gratis: null }; // tipo que o app não conhece: não mostra a cota
}

export const vozConfigurada = () => elLigada() || ggLigada();
// Muda quando a voz ou o modelo mudam: o app usa para não tocar áudio guardado de outra voz.
// (A da ElevenLabs continua igual à de antes, para o áudio já guardado nos aparelhos continuar valendo.)
export const chaveVoz = () => (elLigada() ? `${env.ELEVENLABS_VOICE_ID || ''}:${modeloEl()}` : null);
const chaveGg = () => `gg:${vozGg()}:${modeloGg()}` + (estiloGg() ? ':' + estiloGg() : '');

// Vozes ligadas neste servidor, na ordem em que o app oferece. Não revela chave.
export function vozesConfiguradas() {
  const out = [];
  if (elLigada()) out.push({ id: 'el', nome: 'ElevenLabs', chave: chaveVoz() });
  if (ggLigada()) {
    const t = tipoGoogle();
    out.push({ id: 'gg', nome: 'Google' + (t.tipo ? ' ' + t.tipo : ''), chave: chaveGg(), tipo: t.tipo, gratis: t.gratis });
  }
  return out;
}

// Devolve { tipo, dados } com o áudio em MP3. Erros saem como { status, code, message }.
// fonte: "el" ou "gg"; sem ela, a ElevenLabs (como antes) ou, se só houver o Google, o Google.
export async function pedirVoz({ text, fonte } = {}, { signal } = {}) {
  const f = fonte === 'gg' || fonte === 'el' ? fonte : elLigada() ? 'el' : 'gg';
  if (f === 'el' && !elLigada()) throw { status: 503, code: 'unavailable', message: 'A voz da ElevenLabs não está configurada.' };
  if (f === 'gg' && !ggLigada()) throw { status: 503, code: 'unavailable', message: 'A voz do Google não está configurada.' };
  const texto = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '';
  if (!texto) throw { status: 400, code: 'invalid_request', message: 'texto vazio' };
  if (texto.length > MAX_TEXTO) throw { status: 400, code: 'invalid_request', message: 'texto longo demais para um pedido de voz' };
  return f === 'gg' ? pedirGoogle(texto, signal) : pedirEleven(texto, signal);
}

async function pedirEleven(texto, signal) {
  const url = `${BASE_EL()}/v1/text-to-speech/${encodeURIComponent(env.ELEVENLABS_VOICE_ID)}?output_format=mp3_44100_128`;
  let r;
  try {
    r = await fetch(url, {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', accept: 'audio/mpeg', 'xi-api-key': env.ELEVENLABS_API_KEY },
      body: JSON.stringify({ text: texto, model_id: modeloEl() }),
    });
  } catch (e) {
    throw { status: 502, code: 'upstream_error', message: 'Não foi possível falar com a ElevenLabs.' };
  }
  if (!r.ok) {
    const out = await r.json().catch(() => ({}));
    const d = out?.detail, motivo = typeof d === 'string' ? d : d?.message || '';
    throw {
      status: r.status,
      code: r.status === 401 || r.status === 403 ? 'not_granted' : r.status === 429 ? 'rate_limited' : 'upstream_error',
      message: r.status === 401 ? 'A ElevenLabs recusou a chave (ou os créditos acabaram).' + (motivo ? ' ' + motivo : '')
        : r.status === 404 ? 'A ElevenLabs não achou a voz: confira ELEVENLABS_VOICE_ID.'
        : r.status === 429 ? 'A ElevenLabs pediu para esperar um pouco (muitos pedidos).'
        : motivo || `A ElevenLabs respondeu com erro ${r.status}.`,
    };
  }
  return { tipo: r.headers.get('content-type') || 'audio/mpeg', dados: Buffer.from(await r.arrayBuffer()) };
}

async function pedirGoogle(texto, signal) {
  const nome = vozGg(), modelo = modeloGg();
  const voice = { languageCode: idiomaGg(), name: nome }, input = { text: texto };
  if (modelo) voice.modelName = modelo;
  if (estiloGg()) input.prompt = estiloGg();
  let r;
  try {
    r = await fetch(`${BASE_GG()}/v1/text:synthesize`, {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GOOGLE_TTS_API_KEY },
      // 44,1 kHz como a ElevenLabs: o silêncio que mantém a página viva no celular (módulo 35) usa o mesmo padrão
      body: JSON.stringify({ input, voice, audioConfig: { audioEncoding: 'MP3', sampleRateHertz: 44100 } }),
    });
  } catch (e) {
    throw { status: 502, code: 'upstream_error', message: 'Não foi possível falar com o Google.' };
  }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) {
    const motivo = String(out?.error?.message || ''), st = String(out?.error?.status || '');
    throw {
      status: r.status,
      code: r.status === 401 || r.status === 403 ? 'not_granted' : r.status === 429 ? 'rate_limited' : 'upstream_error',
      message: /billing/i.test(motivo) ? 'O Google pede um cartão cadastrado no projeto (faturamento) para liberar a voz.'
        : /has not been used|is disabled|SERVICE_DISABLED/i.test(motivo + st) ? 'A Cloud Text-to-Speech API não está ativada no projeto do Google.'
        : r.status === 401 || r.status === 403 || /API key/i.test(motivo) ? 'O Google recusou a chave: confira GOOGLE_TTS_API_KEY e as restrições dela.'
        : /voice|does not exist/i.test(motivo) ? `O Google não achou a voz ${nome}: confira GOOGLE_TTS_VOICE.`
        : r.status === 429 ? 'O Google pediu para esperar um pouco (muitos pedidos).'
        : motivo ? 'O Google recusou o pedido: ' + motivo
        : `O Google respondeu com erro ${r.status}.`,
    };
  }
  const dados = Buffer.from(String(out?.audioContent || ''), 'base64');
  if (!dados.length) throw { status: 502, code: 'upstream_error', message: 'O Google respondeu sem áudio.' };
  return { tipo: 'audio/mpeg', dados };
}
