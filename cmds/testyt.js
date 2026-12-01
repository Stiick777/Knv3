
import fetch from 'node-fetch';

export default {
  command: ['testyt2'],
  category: 'owner',
  description: 'Prueba búsqueda directa en YouTube',

  run: async ({ msg, sock }) => {
    await msg.react('🕓');

    try {
      const url = 'https://www.youtube.com/results?search_query=grupo+frontera';

      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept-Language': 'es-CO,es;q=0.9'
        },
        timeout: 20000
      });

      const html = await res.text();

      await sock.sendMessage(msg.chat, {
        text: [
          '🔍 *PRUEBA DIRECTA YOUTUBE*',
          '',
          `📡 HTTP: ${res.status}`,
          `📦 HTML recibido: ${html.length} caracteres`,
          `🎵 Contiene videoRenderer: ${html.includes('videoRenderer') ? 'Sí' : 'No'}`,
          `🔎 Contiene grupo frontera: ${html.toLowerCase().includes('grupo frontera') ? 'Sí' : 'No'}`
        ].join('\n')
      }, { quoted: msg });

      await msg.react('✅');

    } catch (e) {
      await msg.react('❌');
      await sock.sendMessage(msg.chat, {
        text: `❌ Error: ${e.message}`
      }, { quoted: msg });
    }
  }
};
