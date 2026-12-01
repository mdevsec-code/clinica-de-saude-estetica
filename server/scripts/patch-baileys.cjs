// Roda no postinstall. Baileys 6.7.24: mensagem que não decifra (ex.: as que a
// clínica manda do celular para contatos @lid) só recebia pedido de reenvio,
// nunca o ack. O WhatsApp esperava o ack, derrubava a conexão ~50 min depois
// ("stream errored out" com <ack class="message">) e reentregava a mesma
// mensagem a cada reconexão — nesse meio tempo a sessão parava de enviar.
// O WhatsApp Web e o whatsmeow dão ack em toda mensagem, decifrada ou não.
// shortcut: patch por texto numa versão fixa; ao atualizar o Baileys, ver se a
// versão nova já faz o ack e apagar este script (ele falha se não achar o trecho).
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '../node_modules/@whiskeysockets/baileys/lib/Socket/messages-recv.js');
const marker = '// patch-baileys: ack';
const anchor = '                        retryMutex.mutex(async () => {';

const src = fs.readFileSync(file, 'utf8');
if (src.includes(marker)) process.exit(0);
if (src.split(anchor).length !== 2) {
  console.error('patch-baileys: trecho não encontrado em messages-recv.js — a versão do Baileys mudou, revise o patch.');
  process.exit(1);
}
fs.writeFileSync(file, src.replace(anchor, `                        await sendMessageAck(node).catch(() => undefined); ${marker}\n${anchor}`));
console.log('patch-baileys: aplicado');
