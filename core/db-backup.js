
import fs from 'fs';
import path from 'path';
import os from 'os';
import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite';

const DB_PATH = process.env.KANBOT_DB_PATH ||
  path.join(process.cwd(), 'core', 'database.db');

const CORE_DIR = path.dirname(DB_PATH);

const CONFIG_PATH = path.join(CORE_DIR, 'backup-config.json');
const HISTORY_PATH = path.join(CORE_DIR, 'backup-telegram.json');

const TELEGRAM_TOKEN = process.env.KANBOT_BACKUP_TELEGRAM_TOKEN;
const TELEGRAM_CHAT_ID = process.env.KANBOT_BACKUP_TELEGRAM_CHAT_ID;

const BACKUP_INTERVAL = 6 * 60 * 60 * 1000;
const MAX_BACKUPS = 10;
const MAX_FILE_SIZE = 49 * 1024 * 1024;

let backupRunning = false;
let backupTimer = null;
let initialized = false;

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });

  const temporary = `${file}.tmp`;

  fs.writeFileSync(
    temporary,
    JSON.stringify(data, null, 2)
  );

  fs.renameSync(temporary, file);
}

function getConfig() {
  return readJson(CONFIG_PATH, {
    enabled: false,
    lastBackupAt: null
  });
}

function saveConfig(config) {
  writeJson(CONFIG_PATH, config);
}

function getHistory() {
  return readJson(HISTORY_PATH, []);
}

function saveHistory(history) {
  writeJson(HISTORY_PATH, history);
}

function validateTelegramConfig() {
  if (!TELEGRAM_TOKEN || !TELEGRAM_CHAT_ID) {
    throw new Error(
      'Falta configurar KANBOT_BACKUP_TELEGRAM_TOKEN o KANBOT_BACKUP_TELEGRAM_CHAT_ID en .env.'
    );
  }
}

async function telegramRequest(method, body) {
  const response = await fetch(
    `https://api.telegram.org/bot${TELEGRAM_TOKEN}/${method}`,
    {
      method: 'POST',
      body
    }
  );

  const result = await response.json();

  if (!response.ok || !result.ok) {
    throw new Error(
      result.description || `Error de Telegram: ${response.status}`
    );
  }

  return result.result;
}

async function createLocalBackup(destination) {
  if (!fs.existsSync(DB_PATH)) {
    throw new Error(`No existe la DB: ${DB_PATH}`);
  }

  const sourceDb = new DatabaseSync(DB_PATH);

  try {
    await sqliteBackup(sourceDb, destination, {
      rate: 100
    });
  } finally {
    sourceDb.close();
  }

  if (!fs.existsSync(destination)) {
    throw new Error('SQLite no generó el respaldo.');
  }

  const stat = fs.statSync(destination);

  if (!stat.size) {
    throw new Error('La copia de seguridad está vacía.');
  }

  if (stat.size > MAX_FILE_SIZE) {
    throw new Error(
      'La DB supera el límite seguro de envío de Telegram (49 MB).'
    );
  }

  const verificationDb = new DatabaseSync(destination, {
    readOnly: true
  });

  try {
    const check = verificationDb.prepare(
      'PRAGMA quick_check'
    ).get();

    if (check?.quick_check !== 'ok') {
      throw new Error('La verificación de SQLite falló.');
    }
  } finally {
    verificationDb.close();
  }

  return stat.size;
}

async function sendBackupToTelegram(filePath, fileName) {
  validateTelegramConfig();

  const buffer = fs.readFileSync(filePath);

  const form = new FormData();

  form.append('chat_id', TELEGRAM_CHAT_ID);
  form.append(
    'document',
    new Blob([buffer], {
      type: 'application/x-sqlite3'
    }),
    fileName
  );

  form.append(
    'caption',
    `🗄️ *KANBOT DATABASE BACKUP*\n\n` +
    `📁 Archivo: ${fileName}\n` +
    `💾 Tamaño: ${(buffer.length / 1024).toFixed(2)} KB\n` +
    `🕒 Fecha: ${new Date().toLocaleString('es-CO')}`
  );

  const result = await telegramRequest('sendDocument', form);

  return {
    messageId: result.message_id,
    date: new Date().toISOString(),
    name: fileName,
    size: buffer.length
  };
}

async function deleteTelegramMessage(messageId) {
  const body = new URLSearchParams();

  body.set('chat_id', TELEGRAM_CHAT_ID);
  body.set('message_id', String(messageId));

  return telegramRequest('deleteMessage', body);
}

async function cleanOldBackups(history) {
  while (history.length > MAX_BACKUPS) {
    const oldest = history[0];

    try {
      await deleteTelegramMessage(oldest.messageId);

      history.shift();
      saveHistory(history);

      console.log(
        `[DB BACKUP] Copia antigua eliminada: ${oldest.name}`
      );
    } catch (error) {
      console.error(
        '[DB BACKUP] No se pudo eliminar la copia antigua:',
        error.message
      );

      // Si no se pudo eliminar, no seguimos borrando.
      break;
    }
  }

  return history;
}

function createBackupName() {
  const timestamp = new Date()
    .toISOString()
    .replace(/:/g, '-')
    .replace(/\./g, '-');

  return `KanBot_DB_${timestamp}.db`;
}

export async function backupDatabase() {
  if (backupRunning) {
    throw new Error('Ya existe una copia de seguridad en proceso.');
  }

  backupRunning = true;

  const tempDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'kanbot-backup-')
  );

  const fileName = createBackupName();
  const localPath = path.join(tempDirectory, fileName);

  try {
    console.log('[DB BACKUP] Generando copia de SQLite...');

    const size = await createLocalBackup(localPath);

    console.log('[DB BACKUP] Enviando copia a Telegram...');

    // Primero se envía la nueva copia.
    const uploaded = await sendBackupToTelegram(
      localPath,
      fileName
    );

    // Solo después de confirmar el envío se registra.
    const history = getHistory();

    history.push(uploaded);
    saveHistory(history);

    // Ahora se eliminan las versiones que excedan el límite.
    await cleanOldBackups(history);

    const config = getConfig();
    config.lastBackupAt = new Date().toISOString();
    saveConfig(config);

    console.log(
      `[DB BACKUP] Respaldo enviado correctamente: ${fileName}`
    );

    return {
      ...uploaded,
      size
    };

  } catch (error) {
    console.error('[DB BACKUP] Error:', error.message);
    throw error;

  } finally {
    try {
      fs.rmSync(tempDirectory, {
        recursive: true,
        force: true
      });
    } catch {}

    backupRunning = false;
  }
}

function startTimer() {
  if (backupTimer) {
    clearInterval(backupTimer);
    backupTimer = null;
  }

  backupTimer = setInterval(() => {
    backupDatabase().catch(error => {
      console.error(
        '[DB BACKUP] Falló la copia automática:',
        error.message
      );
    });
  }, BACKUP_INTERVAL);

  backupTimer.unref?.();
}

export async function setBackupEnabled(enabled) {
  const config = getConfig();

  if (enabled) {
    validateTelegramConfig();

    config.enabled = true;
    saveConfig(config);

    if (!backupTimer) {
      // La primera copia se genera inmediatamente.
      try {
        await backupDatabase();
      } finally {
        startTimer();
      }
    }

    return {
      enabled: true,
      history: getHistory()
    };
  }

  config.enabled = false;
  saveConfig(config);

  if (backupTimer) {
    clearInterval(backupTimer);
    backupTimer = null;
  }

  return {
    enabled: false,
    history: getHistory()
  };
}

export async function backupNow() {
  return backupDatabase();
}

export function getBackupStatus() {
  const config = getConfig();
  const history = getHistory();

  return {
    enabled: Boolean(config.enabled),
    lastBackupAt: config.lastBackupAt,
    total: history.length,
    max: MAX_BACKUPS,
    backups: history
  };
}

export function startAutoBackup() {
  if (initialized) return;
  initialized = true;

  const config = getConfig();

  if (!config.enabled) {
    console.log('[DB BACKUP] Sistema automático desactivado.');
    return;
  }

  try {
    validateTelegramConfig();

    console.log(
      '[DB BACKUP] Sistema activo. Próxima copia en 6 horas.'
    );

    // Al reiniciar el proceso se mantiene la programación.
    startTimer();

  } catch (error) {
    console.error(
      '[DB BACKUP] No se pudo iniciar:',
      error.message
    );
  }
}
