
import fetch from 'node-fetch';

export default {
  command: ['testyt'],
  category: 'owner',
  description: 'Comprueba la conexión con YouTube',

  run: async ({ msg, sock }) => {
    await msg.react('🕓');

    const resultados = [];

    // 1. Comprobar Node.js
    resultados.push(`📦 Node.js: ${process.version}`);

    // 2. Comprobar conexión con YouTube
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const res = await fetch('https://www.youtube.com', {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36'
        },
        signal: controller.signal
      });

      clearTimeout(timeout);

      resultados.push(`🌐 YouTube: HTTP ${res.status}`);
      resultados.push(`📡 Conexión: ${res.ok ? 'Correcta' : 'Respuesta HTTP no satisfactoria'}`);

      await res.body?.cancel();

    } catch (e) {
      resultados.push(`❌ YouTube: ${e.message}`);
    }

    // 3. Comprobar conexión con la API de AlyaCore
    try {
      const res = await fetch('https://api.alyacore.xyz', {
        signal: AbortSignal.timeout(15000)
      });

      resultados.push(`🔌 AlyaCore: HTTP ${res.status}`);

      await res.body?.cancel();

    } catch (e) {
      resultados.push(`❌ AlyaCore: ${e.message}`);
    }

    // 4. Resultado
    const respuesta = `
╭━━〔 🔍 TEST DE CONEXIÓN 〕━━╮

${resultados.join('\n')}

╰━━━━━━━━━━━━━━━━━━━━╯
✰ KanBot ✰
> Provided by Stiiven
`.trim();

    await sock.sendMessage(
      msg.chat,
      { text: respuesta },
      { quoted: msg }
    );

    await msg.react('✅');
  }
};
