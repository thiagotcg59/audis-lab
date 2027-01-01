// Diz ao app publicado se a IA, a voz e a sincronização estão configuradas neste endereço. Não revela chave nem senha.
import { iaConfigurada } from '../ia/claude.mjs';
import { vozConfigurada, chaveVoz, vozesConfiguradas } from '../ia/voz.mjs';
import { sincConfigurada } from '../sinc/github.mjs';
import { chaves } from '../lembrete/servidor.mjs';

export default function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  const senha = !!process.env.AUDIS_SENHA;
  const voz = vozConfigurada() && senha;
  res.status(200).json({ ia: iaConfigurada() && senha, voz, vozChave: voz ? chaveVoz() : null, vozes: voz ? vozesConfiguradas() : [], sinc: sincConfigurada() && senha, push: senha ? chaves()?.publicKey || null : null });
}
