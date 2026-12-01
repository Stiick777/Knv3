
import fetch from 'node-fetch';

export default {
  command: ['testyt'],
  category: 'owner',
  description: 'Diagnóstico de conexión y búsqueda de YouTube',

  run: async ({ msg, sock }) => {
    await msg.react('🕓');

    const resultados = [];

    // =========================================
    // 1. VERSION DE NODE.JS
    // =========================================

    resultados.push(`📦 Node.js: ${process.version}`);

    // =========================================
    // 2. CONEXION CON YOUTUBE
    // =========================================

    try {
      const res = await fetch('https://www.youtube.com', {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36'
        },
        timeout: 15000
      });

      resultados.push(`🌐 YouTube: HTTP ${res.status}`);
      resultados.push(
        `📡 Conexión: ${res.ok ? 'Correcta' : 'Respuesta no satisfactoria'}`
      );

      await res.arrayBuffer();

    } catch (e) {
      resultados.push(`❌ YouTube: ${e.message}`);
    }

    // =========================================
    // 3. CONEXION CON ALYACORE
    // =========================================

    try {
      const res = await fetch('https://api.alyacore.xyz', {
        timeout: 15000
      });

      resultados.push(`🔌 AlyaCore: HTTP ${res.status}`);

      await res.arrayBuffer();

    } catch (e) {
      resultados.push(`❌ AlyaCore: ${e.message}`);
    }

    // =========================================
    // 4. BUSQUEDA REAL CON YTSEARCH.JS
    // =========================================

    try {
      const { searchYouTube } = await import('ytsearch.js');

      const result = await searchYouTube('grupo frontera', {
        type: 'video',
        limit: 10
      });

      const videos = result?.videos || [];

      resultados.push(
        `🔎 Búsqueda: ${videos.length} resultados`
      );

      if (videos.length > 0) {
        const video = videos[0];

        resultados.push(`🎵 Título: ${video.title || 'Sin título'}`);
        resultados.push(`🔗 URL: ${video.url || 'Sin URL'}`);
      } else {
        resultados.push('⚠️ No se encontraron videos');
      }

    } catch (e) {
      resultados.push(`❌ Error búsqueda: ${e.message}`);
    }

    // =========================================
    // 5. ENVIAR RESULTADOS
    // =========================================

    const respuesta = `
╭━━〔 🔍 TEST DE CONEXIÓN 〕━━╮

${resultados.join('\n\n')}

╰━━━━━━━━━━━━━━━━━━━━╯
✰ 𝙺𝚊𝚗𝙱𝚘𝚝 ✰
> Provided by Stiiven
`.trim();

    await sock.sendMessage(
      msg.chat,
      {
        text: respuesta
      },
      {
        quoted: msg
      }
    );

    await msg.react('✅');
  }
};
