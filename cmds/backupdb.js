
import {
  setBackupEnabled,
  backupNow,
  getBackupStatus
} from '../core/db-backup.js';

function normalizeJid(jid) {
  return String(jid || '')
    .trim()
    .replace(/:\d+(?=@)/, '');
}

function isBackupOwner(sender) {
  const owners = (process.env.KANBOT_BACKUP_OWNER_JID || '')
    .split(',')
    .map(normalizeJid)
    .filter(Boolean);

  return owners.includes(normalizeJid(sender));
}

function formatDate(date) {
  if (!date) return 'No disponible';

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) {
    return 'No disponible';
  }

  return parsed.toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'short',
    timeStyle: 'medium'
  });
}

function formatRemaining(date) {
  if (!date) return 'No programada';

  const difference = new Date(date).getTime() - Date.now();

  if (!Number.isFinite(difference)) {
    return 'No disponible';
  }

  if (difference <= 0) {
    return 'Pendiente de ejecución';
  }

  const hours = Math.floor(difference / 3600000);
  const minutes = Math.floor((difference % 3600000) / 60000);
  const seconds = Math.floor((difference % 60000) / 1000);

  return `${hours} h ${minutes} min ${seconds} seg`;
}

function getStatusMessage(status) {
  const lastBackup = formatDate(status.lastBackupAt);

  const nextBackup = status.enabled
    ? formatDate(status.nextBackupAt)
    : 'Sistema desactivado';

  const remaining = status.enabled
    ? formatRemaining(status.nextBackupAt)
    : 'No programada';

  return (
    `🗄️ *SISTEMA DE RESPALDOS KANBOT*\n\n` +
    `📡 Estado: ${status.enabled ? '✅ Activado' : '⛔ Desactivado'}\n` +
    `☁️ Almacenamiento: Telegram\n` +
    `⏱️ Frecuencia: Cada 6 horas\n` +
    `📦 Versiones guardadas: ${status.total}/${status.max}\n\n` +
    `🕒 *Última copia:*\n${lastBackup}\n\n` +
    `⏰ *Próxima copia:*\n${nextBackup}\n\n` +
    `⌛ *Tiempo restante:*\n${remaining}\n\n` +
    `*COMANDOS*\n` +
    `• .backupdb on\n` +
    `• .backupdb off\n` +
    `• .backupdb now\n` +
    `• .backupdb`
  );
}

export default {
  command: ['backupdb'],
  category: 'owner',
  description: 'Controlar las copias de seguridad de KanBot',

  run: async ({ msg, text }) => {
    if (!isBackupOwner(msg.sender)) {
      return msg.reply(
        '❌ No tienes permiso para utilizar este comando.'
      );
    }

    const action = String(text || '')
      .trim()
      .toLowerCase();

    try {
      if (action === 'on') {
        const status = getBackupStatus();

        if (status.enabled) {
          return msg.reply(
            '✅ El sistema de respaldos ya está activado.\n\n' +
            getStatusMessage(status)
          );
        }

        await msg.reply(
          '🕓 Activando el sistema de copias de seguridad...'
        );

        await setBackupEnabled(true);

        return msg.reply(
          '✅ *RESPALDOS ACTIVADOS*\n\n' +
          '☁️ Almacenamiento: Telegram\n' +
          '⏱️ Frecuencia: Cada 6 horas\n' +
          '📦 Versiones máximas: 10\n' +
          '🗄️ Copia inicial: Enviada correctamente\n\n' +
          getStatusMessage(getBackupStatus())
        );
      }

      if (action === 'off') {
        await setBackupEnabled(false);

        return msg.reply(
          '⛔ *RESPALDOS DESACTIVADOS*\n\n' +
          'Se detuvieron las copias automáticas.\n' +
          'Las copias que ya tienes en Telegram no se eliminaron.'
        );
      }

      if (action === 'now') {
        await msg.reply(
          '🕓 Generando una copia de seguridad...'
        );

        const result = await backupNow();

        return msg.reply(
          '✅ *COPIA DE SEGURIDAD COMPLETADA*\n\n' +
          `📁 Archivo: ${result.name}\n` +
          `💾 Tamaño: ${(result.size / 1024).toFixed(2)} KB\n` +
          '☁️ Enviada a Telegram correctamente.\n\n' +
          getStatusMessage(getBackupStatus())
        );
      }

      if (!action) {
        return msg.reply(
          getStatusMessage(getBackupStatus())
        );
      }

      return msg.reply(
        '❌ Opción no válida.\n\n' +
        'Usa:\n' +
        '• .backupdb on\n' +
        '• .backupdb off\n' +
        '• .backupdb now\n' +
        '• .backupdb'
      );

    } catch (error) {
      console.error('[BACKUP COMMAND]', error.message);

      return msg.reply(
        `❌ Error en el sistema de respaldos:\n\n${error.message}`
      );
    }
  }
};
