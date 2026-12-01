
import fetch from 'node-fetch';

export default {
  command: ['play'],
  category: 'downloads',
  description: 'Descarga audio de YouTube',

  run: async ({ msg, sock, args, text }) => {
    if (!text) {
      return msg.reply('*𝙸𝚗𝚐𝚛𝚎𝚜𝚊 𝚎𝚕 𝚗𝚘𝚖𝚋𝚛𝚎 𝚍𝚎 𝚕𝚘 𝚚𝚞𝚎 𝚚𝚞𝚒𝚎𝚛𝚎𝚜 𝚋𝚞𝚜𝚌𝚊𝚛*');
    }

    await msg.react('🕓');

    try {
      // Buscar directamente en YouTube
      const yt_play = await search(args.join(' '));

      if (!yt_play || !yt_play.length) {
        await msg.react('❌');
        return msg.reply('❌ No encontré ningún resultado en YouTube.');
      }

      const video = yt_play[0];
      const duracion = video.duration?.seconds || 0;

      if (duracion > 3600) {
        await msg.react('❌');
        return msg.reply('❗ *El audio es superior a 1h*');
      }

      const texto1 = `
𝚈𝚘𝚞𝚝𝚞𝚋𝚎 𝙳𝚎𝚜𝚌𝚊𝚛𝚐𝚊𝚜

> 𝚃𝚒𝚝𝚞𝚕𝚘 : ${video.title}
> 𝙲𝚛𝚎𝚊𝚍𝚘 : ${video.ago || 'Desconocido'}
> 𝙳𝚞𝚛𝚊𝚌𝚒𝚘𝚗 : ${secondString(duracion)}

🚀 𝙎𝙀 𝙀𝙎𝙏𝘼 𝘿𝙀𝙎𝘼𝙍𝙂𝘼𝙉𝘿𝙊 𝙎𝙐 𝘼𝙐𝘿𝙄𝙊, 𝙀𝙎𝙋𝙀𝙍𝙀 𝙐𝙉 𝙈𝙊𝙈𝙀𝙉𝙏𝙊
===========================
✰ 𝙺𝚊𝚗𝙱𝚘𝚝 ✰
> Provided by Stiiven
`.trim();

      
try {
  const thumbnailBuffer = await getThumbnailBuffer(video.thumbnail);

  await sock.sendMessage(
    msg.chat,
    {
      image: thumbnailBuffer,
      caption: texto1,
      mimetype: 'image/jpeg'
    },
    { quoted: msg }
  );
} catch (e) {
  // Si falla la miniatura, se envía la información como texto.
  await sock.sendMessage(
    msg.chat,
    { text: texto1 },
    { quoted: msg }
  );
}


      const apiKey = 'LUFFY-FIX67';

      // APIs originales de descarga
      const apis = [
        {
          name: 'AlyaCore',
          url: `https://api.alyacore.xyz/dl/ytmp3?url=${encodeURIComponent(video.url)}&key=${apiKey}`
        },
        {
          name: 'FastYTMP3',
          url: `https://api.alyacore.xyz/dl/fastytmp3?url=${encodeURIComponent(video.url)}&key=${apiKey}`
        },
        {
          name: 'YTMP3 V2',
          url: `https://api.alyacore.xyz/dl/ytmp3v2?url=${encodeURIComponent(video.url)}&key=${apiKey}`
        },
        {
          name: 'StellarWA V4',
          url: `https://api.stellarwa.xyz/dl/ytmp3v4?url=${encodeURIComponent(video.url)}&key=proyectsV2`
        },
        {
          name: 'StellarWA YTMP3',
          url: `https://api.stellarwa.xyz/dl/ytmp3?url=${encodeURIComponent(video.url)}&key=proyectsV2`
        },
        {
          name: 'Faa YTMP3',
          url: `https://api-faa.my.id/faa/ytmp3?url=${encodeURIComponent(video.url)}`
        }
      ];

      let downloadUrl = null;
      let title = video.title || 'audio';

      for (const api of apis) {
        try {
          const res = await fetch(api.url, { timeout: 30000 });

          if (!res.ok) continue;

          const json = await res.json();

          if (json.status) {
            const data = json.data || json.result;
            const dl = data?.dl || data?.mp3;

            if (dl) {
              downloadUrl = dl;

              if (data.title && data.title !== '-') {
                title = data.title;
              }

              break;
            }
          }
        } catch (e) {
          continue;
        }
      }

      if (!downloadUrl) {
        throw new Error('Todas las APIs fallaron al obtener el audio');
      }

      const audioRes = await fetch(downloadUrl, {
        timeout: 60000
      });

      if (!audioRes.ok) {
        throw new Error(`Error descargando audio: ${audioRes.status}`);
      }

      const audioBuffer = Buffer.from(await audioRes.arrayBuffer());

      await sock.sendMessage(
        msg.chat,
        {
          audio: audioBuffer,
          mimetype: 'audio/mpeg',
          fileName: `${title.replace(/[\\/:*?"<>|]/g, '_')}.mp3`,
          ptt: false
        },
        { quoted: msg }
      );

      await msg.react('✅');

    } catch (err) {
      console.error('Error en play:', err.message);

      await msg.react('❌');

      await sock.sendMessage(
        msg.chat,
        {
          text: `❌ Error al descargar el audio.\n\n${err.message}`
        },
        { quoted: msg }
      );
    }
  }
};

// =====================================================
// BÚSQUEDA DIRECTA EN YOUTUBE
// =====================================================

async function search(query) {
  if (!query?.trim()) return [];

  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query.trim())}`;

  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept-Language': 'es-CO,es;q=0.9,en;q=0.8'
    },
    timeout: 20000
  });

  if (!res.ok) {
    throw new Error(`YouTube respondió con HTTP ${res.status}`);
  }

  const html = await res.text();

  const initialData = extractInitialData(html);

  if (!initialData) {
    throw new Error('No se pudo interpretar la respuesta de YouTube');
  }

  const videos = [];
  const seen = new Set();

  function findVideos(obj) {
    if (!obj || typeof obj !== 'object') return;

    if (Array.isArray(obj)) {
      for (const item of obj) findVideos(item);
      return;
    }

    if (obj.videoRenderer) {
      const video = obj.videoRenderer;
      const id = video.videoId;

      if (id && !seen.has(id)) {
        seen.add(id);

        const title =
          video.title?.runs?.map(item => item.text).join('') ||
          video.title?.simpleText ||
          'Sin título';

        const thumbnailList = video.thumbnail?.thumbnails || [];
        const thumbnail =
          thumbnailList.at(-1)?.url ||
          `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

        const durationText =
          video.lengthText?.simpleText ||
          video.lengthText?.accessibility?.accessibilityData?.label ||
          '';

        const seconds = parseDuration(durationText);

        const ago =
          video.publishedTimeText?.simpleText ||
          'Desconocido';

        videos.push({
          id,
          title,
          url: `https://www.youtube.com/watch?v=${id}`,
          thumbnail,
          duration: { seconds },
          ago
        });
      }
    }

    for (const value of Object.values(obj)) {
      if (value && typeof value === 'object') {
        findVideos(value);
      }
    }
  }

  findVideos(initialData);

  return videos;
}

// =====================================================
// EXTRAER JSON DE YOUTUBE
// =====================================================

function extractInitialData(html) {
  const patterns = [
    /var ytInitialData\s*=\s*/,
    /window\["ytInitialData"\]\s*=\s*/,
    /ytInitialData\s*=\s*/
  ];

  let start = -1;

  for (const pattern of patterns) {
    const match = pattern.exec(html);

    if (match) {
      start = match.index + match[0].length;
      break;
    }
  }

  if (start === -1) return null;

  const jsonStart = html.indexOf('{', start);

  if (jsonStart === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = jsonStart; i < html.length; i++) {
    const char = html[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }

      continue;
    }

    if (char === '"') {
      inString = true;
    } else if (char === '{') {
      depth++;
    } else if (char === '}') {
      depth--;

      if (depth === 0) {
        try {
          return JSON.parse(html.slice(jsonStart, i + 1));
        } catch {
          return null;
        }
      }
    }
  }

  return null;
}

// =====================================================
// CONVERTIR DURACIÓN A SEGUNDOS
// =====================================================

function parseDuration(duration) {
  if (!duration) return 0;

  const parts = duration.split(':').map(Number);

  if (!parts.length || parts.some(Number.isNaN)) return 0;

  return parts.reduce((total, part) => total * 60 + part, 0);
}

async function getThumbnailBuffer(url) {
  const res = await fetch(url, {
    timeout: 15000,
    headers: {
      'User-Agent': 'Mozilla/5.0'
    }
  });

  if (!res.ok) {
    throw new Error(`Error obteniendo miniatura: HTTP ${res.status}`);
  }

  return Buffer.from(await res.arrayBuffer());
}


// =====================================================
// FORMATO DE DURACIÓN
// =====================================================

function secondString(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  const parts = [];

  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  if (secs || parts.length === 0) parts.push(`${secs}s`);

  return parts.join(' ');
}
