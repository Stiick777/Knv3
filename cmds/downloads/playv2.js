
import fetch from 'node-fetch';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';

export default {
  command: ['play2'],
  category: 'downloads',
  description: 'Descarga video de YouTube',

  run: async ({ msg, sock, args, text }) => {

    if (!text) {
      return msg.reply('*𝙸𝚗𝚐𝚛𝚎𝚜𝚊 𝚎𝚕 𝚗𝚘𝚖𝚋𝚛𝚎 𝚍𝚎 𝚕𝚘 𝚚𝚞𝚎 𝚚𝚞𝚒𝚎𝚛𝚎𝚜 𝚋𝚞𝚜𝚌𝚊𝚛*');
    }

    await msg.react('🕓');

    try {

      // ==========================================
      // 🔎 BUSCAR EN YOUTUBE
      // ==========================================

      const yt_play = await search(args.join(' '));

      if (!yt_play.length) {
        await msg.react('❌');
        return msg.reply('❌ No se encontraron resultados.');
      }

      const video = yt_play[0];
      const duracionSegundos = video.duration?.seconds || 0;

      if (duracionSegundos > 3600) {
        await msg.react('❌');

        return msg.reply(
          `❌ *El video supera la duración máxima permitida de 1 hora.*\n\n📌 *Duración:* ${secondString(duracionSegundos)}`
        );
      }

      const texto1 = `
𝚈𝚘𝚞𝚝𝚞𝚋𝚎 𝙳𝚎𝚜𝚌𝚊𝚛𝚐𝚊𝚜

> 𝚃𝚒𝚝𝚞𝚕𝚘 : ${video.title}
> 𝙲𝚛𝚎𝚊𝚍𝚘 : ${video.ago || 'Desconocido'}
> 𝙳𝚞𝚛𝚊𝚌𝚒𝚘𝚗 : ${secondString(duracionSegundos)}

🚀 𝙎𝙀 𝙀𝙎𝙏𝘼 𝘿𝙀𝙎𝘾𝘼𝙍𝙂𝘼𝙉𝘿𝙊 𝙎𝙐 𝙑𝙄𝘿𝙀𝙊, 𝙀𝙎𝙋𝙀𝙍𝙀 𝙐𝙉 𝙈𝙊𝙈𝙀𝙉𝙏𝙊

===========================
✰ 𝙺𝚊𝚗𝙱𝚘𝚝 ✰
> Provided by Stiiven
`.trim();

      // ==========================================
      // 🖼️ MINIATURA + INFORMACIÓN
      // ==========================================

      let thumbnail = null;

      try {
        thumbnail = await getThumbnailBuffer(video.thumbnail);

        await sock.sendMessage(
          msg.chat,
          {
            image: thumbnail,
            caption: texto1,
            mimetype: 'image/jpeg'
          },
          { quoted: msg }
        );

      } catch (e) {
        // Si falla la miniatura, enviar solamente la información.
        await sock.sendMessage(
          msg.chat,
          { text: texto1 },
          { quoted: msg }
        );
      }

      const url = video.url;

      // ==========================================
      // 📁 CARPETA TEMPORAL
      // ==========================================

      const tempDir = path.join(os.tmpdir(), 'kanbot');

      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      // ==========================================
      // 🎬 DESCARGAR VIDEO A DISCO
      // ==========================================

      async function descargarVideo(videoUrl) {

        const res = await fetch(videoUrl, {
          timeout: 120000
        });

        if (!res.ok) {
          throw new Error(`Error descargando video: ${res.status}`);
        }

        if (!res.body) {
          throw new Error('La respuesta no contiene el video');
        }

        const extension = '.mp4';

        const fileName =
          `kanbot-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${extension}`;

        const filePath = path.join(tempDir, fileName);

        const fileStream = fs.createWriteStream(filePath);

        return await new Promise((resolve, reject) => {

          let terminado = false;

          const limpiar = () => {
            fileStream.removeListener('error', onError);
            fileStream.removeListener('finish', onFinish);
            res.body.removeListener('error', onError);
          };

          const onError = (err) => {
            if (terminado) return;

            terminado = true;
            limpiar();

            try {
              if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
              }
            } catch {}

            reject(err);
          };

          const onFinish = () => {
            if (terminado) return;

            terminado = true;
            limpiar();

            resolve(filePath);
          };

          fileStream.once('error', onError);
          fileStream.once('finish', onFinish);
          res.body.once('error', onError);

          res.body.pipe(fileStream);
        });
      }

      // ==========================================
      // 📤 ENVIAR VIDEO
      // ==========================================

      async function enviarVideo(
        chat,
        videoUrl,
        caption,
        thumbnail,
        quoted
      ) {

        let filePath = null;

        try {

          filePath = await descargarVideo(videoUrl);

          const stats = fs.statSync(filePath);
          const videoBuffer = await fs.promises.readFile(filePath);

          const thumbData = thumbnail
            ? { jpegThumbnail: thumbnail }
            : {};

          // ==========================================
          // 📦 MÁS DE 10 MB → DOCUMENTO
          // ==========================================

          if (stats.size > 10 * 1024 * 1024) {

            return await sock.sendMessage(
              chat,
              {
                document: videoBuffer,
                mimetype: 'video/mp4',
                fileName: 'video.mp4',
                caption,
                ...thumbData
              },
              { quoted }
            );
          }

          // ==========================================
          // 🎬 MENOS DE 10 MB → VIDEO
          // ==========================================

          return await sock.sendMessage(
            chat,
            {
              video: videoBuffer,
              mimetype: 'video/mp4',
              caption,
              ...thumbData
            },
            { quoted }
          );

        } finally {

          // ==========================================
          // 🗑️ ELIMINAR ARCHIVO TEMPORAL
          // ==========================================

          if (filePath) {
            setTimeout(() => {
              try {
                if (fs.existsSync(filePath)) {
                  fs.unlinkSync(filePath);
                }
              } catch {}
            }, 10000);
          }
        }
      }

      // ==========================================
      // ⭐ API PRINCIPAL: FAA
      // ==========================================

      try {

        const api =
          `https://api-faa.my.id/faa/ytmp4?url=${encodeURIComponent(url)}`;

        const res = await fetch(api, { timeout: 30000 });
        const json = await res.json();

        if (
          !json.status ||
          !json.result ||
          !json.result.download_url
        ) {
          throw new Error('FAA inválida');
        }

        await enviarVideo(
          msg.chat,
          json.result.download_url,
          `🎬 ${video.title}
⏱️ Duración: ${secondString(duracionSegundos)}
🎞️ Formato: ${json.result.format || 'MP4'}
🌐 Servidor: FAA`,
          thumbnail,
          msg
        );

        await msg.react('✅');
        return;

      } catch (e1) {
        console.warn('❌ FAA falló, usando Yuki...');
      }

      // ==========================================
      // ⭐ RESPALDO 1: YUKI
      // ==========================================

      try {

        const api =
          `https://api.yuki-wabot.my.id/dl/ytmp4v2?url=${encodeURIComponent(url)}&key=YukiBot-MD`;

        const res = await fetch(api, { timeout: 30000 });
        const json = await res.json();

        if (
          !json.status ||
          !json.download ||
          !json.download.url
        ) {
          throw new Error('Yuki inválida');
        }

        const thumb = await getThumbnailBuffer(
          json.data?.thumbnail || video.thumbnail
        ).catch(() => thumbnail);

        await enviarVideo(
          msg.chat,
          json.download.url,
          `🎬 ${json.data?.title || video.title}
⏱️ Duración: ${json.data?.duration || secondString(duracionSegundos)}
👁️ Vistas: ${json.data?.views || 'No disponible'}
🎞️ Calidad: ${json.download.quality || 'Auto'}p
🌐 Servidor: Yuki`,
          thumb,
          msg
        );

        await msg.react('✅');
        return;

      } catch (e2) {
        console.warn('❌ Yuki falló, usando AlyaCore...');
      }

      // ==========================================
      // ⭐ RESPALDO 2: ALYACORE
      // ==========================================

      try {

        const api =
          `https://api.alyacore.xyz/dl/ytmp4?url=${encodeURIComponent(url)}&quality=auto&key=LUFFY-FIX67`;

        const res = await fetch(api, { timeout: 30000 });
        const json = await res.json();

        if (
          !json.status ||
          !json.data ||
          !json.data.dl
        ) {
          throw new Error('AlyaCore inválida');
        }

        await enviarVideo(
          msg.chat,
          json.data.dl,
          `🎬 ${json.data.title || video.title}
⏱️ Duración: ${secondString(duracionSegundos)}
🎞️ Calidad: ${json.data.quality || 'Auto'}
🌐 Servidor: AlyaCore`,
          thumbnail,
          msg
        );

        await msg.react('✅');
        return;

      } catch (e3) {
        throw new Error('Todas las APIs fallaron');
      }

    } catch (err) {

      console.error('Error en play2:', err.message);

      await msg.react('❌');

      await sock.sendMessage(
        msg.chat,
        {
          text: `⚠️ No se pudo descargar el video desde ningún servidor.\n\n${err.message}`
        },
        { quoted: msg }
      );
    }
  }
};

// ==========================================
// 🔎 BÚSQUEDA DIRECTA EN YOUTUBE
// ==========================================

async function search(query) {

  if (!query?.trim()) return [];

  const url =
    `https://www.youtube.com/results?search_query=${encodeURIComponent(query.trim())}`;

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

      const item = obj.videoRenderer;
      const id = item.videoId;

      if (id && !seen.has(id)) {

        seen.add(id);

        const title =
          item.title?.runs?.map(v => v.text).join('') ||
          item.title?.simpleText ||
          'Sin título';

        const thumbnails = item.thumbnail?.thumbnails || [];

        const thumbnail =
          thumbnails.at(-1)?.url ||
          `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

        const durationText =
          item.lengthText?.simpleText ||
          item.lengthText?.accessibility?.accessibilityData?.label ||
          '';

        const seconds = parseDuration(durationText);

        const ago =
          item.publishedTimeText?.simpleText ||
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

// ==========================================
// 🧩 EXTRAER JSON DE YOUTUBE
// ==========================================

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

// ==========================================
// 🖼️ DESCARGAR MINIATURA
// ==========================================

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

// ==========================================
// ⏱️ CONVERTIR DURACIÓN A SEGUNDOS
// ==========================================

function parseDuration(duration) {

  if (!duration) return 0;

  const parts = duration.split(':').map(Number);

  if (!parts.length || parts.some(Number.isNaN)) {
    return 0;
  }

  return parts.reduce(
    (total, part) => total * 60 + part,
    0
  );
}

// ==========================================
// ⏱️ FORMATO DE DURACIÓN
// ==========================================

function secondString(seconds) {

  seconds = Number(seconds) || 0;

  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  const parts = [];

  if (d > 0) {
    parts.push(`${d}${d === 1 ? ' día' : ' días'}`);
  }

  if (h > 0) {
    parts.push(`${h}${h === 1 ? ' hora' : ' horas'}`);
  }

  if (m > 0) {
    parts.push(`${m}${m === 1 ? ' minuto' : ' minutos'}`);
  }

  if (s > 0 || parts.length === 0) {
    parts.push(`${s}${s === 1 ? ' segundo' : ' segundos'}`);
  }

  return parts.join(', ');
}
