
import {
  setBackupEnabled,
  backupNow,
  getBackupStatus
} from '../core/db-backup.js';

function normalizeJid(jid) {
  return String(jid || '').trim().split(':')[0];
}

function isBackupOwner(sender) {
  const owners = (process.env.KANBOT_BACKUP_OWNER_JID || '')
    .split(',')
    .map(normalizeJid)
    .filter(Boolean);

  return owners.includes(normalizeJid(sender));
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
            'Se enviará una copia cada 6 horas.'
          );
        }

        await msg.reply(
          '🕓 Activando el sistema de copias de seguridad...'
        );

        const result = await setBackupEnabled(true);

        return msg.reply(
          '✅ *RESPALDOS ACTIVADOS*\n\n' +
          '☁️ Almacenamiento: Telegram\n' +
          '⏱️ Frecuencia: Cada 6 horas\n' +
          '📦 Versiones máximas: 10\n' +
          '🗄️ Copia inicial: Enviada correctamente\n\n' +
          'Las siguientes copias se enviarán automáticamente.'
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
          '☁️ Enviada a Telegram correctamente.'
        );
      }

      if (!action) {
        const status = getBackupStatus();

        const lastBackup = status.lastBackupAt
          ? new Date(status.lastBackupAt).toLocaleString('es-CO')
          : 'Todavía no hay copias';

        return msg.reply(
          `🗄️ *SISTEMA DE RESPALDOS KANBOT*\n\n` +
          `📡 Estado: ${status.enabled ? '✅ Activado' : '⛔ Desactivado'}\n` +
          `⏱️ Frecuencia: Cada 6 horas\n` +
          `📦 Versiones guardadas: ${status.total}/${status.max}\n` +
          `🕒 Última copia: ${lastBackup}\n\n` +
          `*COMANDOS*\n` +
          `• .backupdb on\n` +
          `• .backupdb off\n` +
          `• .backupdb now\n` +
          `• .backupdb`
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
