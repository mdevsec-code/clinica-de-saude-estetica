// Roda no postinstall: correções no Baileys 6.7.24 (Socket/messages-recv.js).
// O WhatsApp derrubava a conexão ~50 min depois de conectar ("stream errored
// out" com <ack class="message">) porque mensagens ficavam sem ack, e nesse
// meio tempo a sessão parava de enviar/receber.
//
// 1. ack: mensagem que não decifra (ex.: as que a clínica manda do celular
//    para contatos @lid) só recebia pedido de reenvio, nunca o ack. O WhatsApp
//    Web e o whatsmeow dão ack em toda mensagem, decifrada ou não.
// 2. offline-loop: na fila de mensagens offline (as que chegam ao conectar),
//    um erro num item deixava `isProcessing` preso em true — nenhuma mensagem
//    offline seguinte era processada (nem recebia ack) até a próxima queda.
//    Agora o erro é registrado e a fila continua.
//
// shortcut: patch por texto numa versão fixa; ao atualizar o Baileys, ver se a
// versão nova já corrige e apagar este script (ele falha se não achar o trecho).
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '../node_modules/@whiskeysockets/baileys/lib/Socket/messages-recv.js');
const patches = [
  {
    marker: '// patch-baileys: ack',
    anchor: '                        retryMutex.mutex(async () => {',
    replacement: (a, m) => `                        await sendMessageAck(node).catch(() => undefined); ${m}\n${a}`,
  },
  {
    marker: '// patch-baileys: offline-loop',
    anchor: '                    await nodeProcessor(node);',
    replacement: (_a, m) =>
      `                    try { await nodeProcessor(node); } ${m}\n` +
      `                    catch (error) { onUnexpectedError(error, 'processing offline node'); }`,
  },
];

let src = fs.readFileSync(file, 'utf8');
let applied = 0;
for (const { marker, anchor, replacement } of patches) {
  if (src.includes(marker)) continue;
  if (src.split(anchor).length !== 2) {
    console.error(`patch-baileys: trecho não encontrado (${marker}) — a versão do Baileys mudou, revise o patch.`);
    process.exit(1);
  }
  src = src.replace(anchor, replacement(anchor, marker));
  applied++;
}
fs.writeFileSync(file, src);
console.log(`patch-baileys: ${applied} aplicado(s), ${patches.length - applied} já estava(m)`);
