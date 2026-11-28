
import fetch from 'node-fetch';

export default {
  command: ['tiktok', 'tt', 'ttdl', 'tiktokdl'],
  category: 'downloads',
  description: 'Descarga videos e imágenes de TikTok',

  run: async ({ msg, sock, args, usedPrefix, command }) => {
    if (!args[0]) {
      await msg.react('❌');
      return msg.reply(
        `*☁️ Ingresa un enlace de TikTok.*\n\n*💌 Ejemplo:* _${usedPrefix + command} https://vt.tiktok.com/xxxxx/_`
      );
    }

    if (!/(?:https?:\/\/)?(?:www\.|vm\.|vt\.)?tiktok\.com\/[^\s]+/i.test(args[0])) {
      await msg.react('❌');
      return msg.reply('*☁️ Enlace de TikTok inválido.*');
    }

    try {
      await msg.react('🕒');

      const api = `https://api.stellarwa.xyz/dl/tiktok?url=${encodeURIComponent(args[0])}&key=proyectsV2`;

      const res = await fetch(api);

      if (!res.ok) throw new Error('La API no respondió');

      const json = await res.json();

      if (!json.status || !json.data) {
        throw new Error('Respuesta inválida de la API');
      }

      const r = json.data;

      const caption = `
*☁️ TIKTOK DOWNLOADER*

*👤 Autor:* ${r.author?.nickname || 'Desconocido'}
*📛 Usuario:* @${r.author?.unique_id || 'Desconocido'}
*📝 Título:* ${r.title || 'Sin título'}
*⏱️ Duración:* ${r.duration || 'Desconocida'}
*🌎 Región:* ${r.region || 'Desconocida'}

*📊 Estadísticas*
*👁️ Reproducciones:* ${Number(r.stats?.plays || 0).toLocaleString('es-CO')}
*❤️ Likes:* ${Number(r.stats?.likes || 0).toLocaleString('es-CO')}
*💬 Comentarios:* ${Number(r.stats?.comments || 0).toLocaleString('es-CO')}
*🔄 Compartidos:* ${Number(r.stats?.shares || 0).toLocaleString('es-CO')}

📥 *Descargado por KanBot*
`.trim();

      await msg.react('📤');

      //=========================
      // 🎥 VIDEO
      //=========================
      if (r.type === 'video') {
        const video = typeof r.dl === 'string' ? r.dl : null;

        if (!video) {
          throw new Error('No se encontró el video');
        }

        await sock.sendMessage(
          msg.chat,
          {
            video: { url: video },
            mimetype: 'video/mp4',
            caption
          },
          { quoted: msg }
        );

        await msg.react('✅');
        return;
      }

      //=========================
      // 🖼️ IMÁGENES / SLIDES
      //=========================
      if (r.type === 'image') {
        const images = Array.isArray(r.dl)
          ? r.dl.filter(img => typeof img === 'string' && img.startsWith('http'))
          : typeof r.dl === 'string'
            ? [r.dl]
            : [];

        if (!images.length) {
          throw new Error('No se encontraron imágenes');
        }

        for (let i = 0; i < images.length; i++) {
          await sock.sendMessage(
            msg.chat,
            {
              image: { url: images[i] },
              caption: i === 0 ? caption : undefined
            },
            { quoted: msg }
          );
        }

        await msg.react('✅');
        return;
      }

      throw new Error('Formato de TikTok no soportado');

    } catch (e) {
      console.error('TikTok Error:', e.message);

      await msg.react('❌');

      return msg.reply(
        '*🌟 Ocurrió un error al descargar el TikTok. Intenta nuevamente más tarde.*'
      );
    }
  },
};
