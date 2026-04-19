const { default: makeWASocket, useMultiFileAuthState } = require("@whiskeysockets/baileys");

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState("auth");
  const sock = makeWASocket({ auth: state });

  sock.ev.on("creds.update", saveCreds);

  const badWords = ["سب", "شتم", "fuck"];
  const warnings = {};

  sock.ev.on("messages.upsert", async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message) return;

    const text = msg.message.conversation || msg.message.extendedTextMessage?.text || "";
    const jid = msg.key.remoteJid;
    const sender = msg.key.participant || msg.key.remoteJid;

    const metadata = await sock.groupMetadata(jid);
    const admins = metadata.participants.filter(p => p.admin).map(p => p.id);

    // 🛡️ تجاهل الأدمن
    const isAdmin = admins.includes(sender);

    // 🚫 منع الروابط
    if (!isAdmin && text.includes("http")) {
      await sock.sendMessage(jid, { text: "🚫 الروابط ممنوعة" });
      await sock.groupParticipantsUpdate(jid, [sender], "remove");
    }

    // 🛑 منع السب
    if (!isAdmin && badWords.some(w => text.toLowerCase().includes(w))) {
      warnings[sender] = (warnings[sender] || 0) + 1;

      await sock.sendMessage(jid, {
        text: `⚠️ تحذير (${warnings[sender]}/3)`
      });

      if (warnings[sender] >= 3) {
        await sock.groupParticipantsUpdate(jid, [sender], "remove");
      }
    }

    // 🤖 ردود تلقائية
    if (text === "سلام") {
      await sock.sendMessage(jid, { text: "وعليكم السلام 👋" });
    }

    if (text === "!rules") {
      await sock.sendMessage(jid, {
        text: "📜 القوانين:\n- احترام\n- ممنوع السب\n- ممنوع الروابط"
      });
    }

    // 👑 أوامر الأدمن
    if (isAdmin) {

      if (text.startsWith("!kick")) {
        const user = msg.message.extendedTextMessage?.contextInfo?.participant;
        if (user) {
          await sock.groupParticipantsUpdate(jid, [user], "remove");
        }
      }

      if (text === "!close") {
        await sock.groupSettingUpdate(jid, "announcement");
      }

      if (text === "!open") {
        await sock.groupSettingUpdate(jid, "not_announcement");
      }

      if (text === "!tagall") {
        const users = metadata.participants.map(p => p.id);
        await sock.sendMessage(jid, {
          text: "📢 تنبيه للجميع",
          mentions: users
        });
      }
    }
  });

  // 👋 ترحيب
  sock.ev.on("group-participants.update", async (update) => {
    if (update.action === "add") {
      for (let user of update.participants) {
        await sock.sendMessage(update.id, {
          text: `👋 مرحبا @${user.split("@")[0]} فالكروب`,
          mentions: [user]
        });
      }
    }
  });
}

startBot();
