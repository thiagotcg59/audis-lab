// Nomes dos arquivos que a sincronização aceita: os mesmos da pasta dados/.
//   db/<coleção>/<id>.json   um documento do banco
//   assets/<id>.<ext>        uma imagem
const SEG = /^[A-Za-z0-9_\-.~%]{1,600}$/;
export function caminhoValido(p) {
  const s = String(p || '').split('/');
  if (s.some(x => !SEG.test(x) || x === '.' || x === '..')) return false;
  if (s[0] === 'db') return s.length >= 3 && s.length % 2 === 1 && p.endsWith('.json');
  return s[0] === 'assets' && s.length === 2 && /^[a-f0-9]{32}\.[a-z0-9]{1,5}$/.test(s[1]);
}
// Documentos que não se sincronizam: o diário e a trava de gravação do acervo valem só dentro de um aparelho.
export const sincroniza = p => caminhoValido(p) && !/^db\/(journal|meta)\//.test(p);
