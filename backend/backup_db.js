const fs = require('fs');
const os = require('os');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const r2 = require('./utils/r2');

// ✅ CORREÇÃO: Usa o caminho real do banco de produção (Render Disk)
// Se DATABASE_PATH estiver definido (produção no Render), usa ele.
// Caso contrário, usa o caminho local (desenvolvimento).
const PROD_DB_PATH = process.env.DATABASE_PATH || path.join(__dirname, 'data', 'hr_system_v2.sqlite');

function limparTemporariosBackup(caminhos) {
    caminhos.forEach((p) => {
        try {
            if (p && fs.existsSync(p)) fs.unlinkSync(p);
        } catch (e) {
            console.warn(`⚠️ Falha ao limpar temporário ${p}:`, e.message);
        }
    });
}

async function backupDatabase(dbPath, dbName) {
    return new Promise((resolve, reject) => {
        if (!fs.existsSync(dbPath)) {
            console.warn(`⚠️ Banco não encontrado: ${dbPath}`);
            return resolve();
        }

        console.log(`🔄 Preparando backup seguro (VACUUM INTO) de ${dbName} (${dbPath})...`);
        // Sempre gerar o arquivo temporário em /tmp (os.tmpdir()), nunca dentro do Persistent Disk (/var/lib/data)
        const tempPath = path.join(os.tmpdir(), `${dbName}.backup_tmp`);
        const allTemps = [
            tempPath,
            `${tempPath}-journal`,
            `${tempPath}-wal`,
            `${tempPath}-shm`,
            `${dbPath}.backup_tmp`,
            `${dbPath}.backup_tmp-journal`
        ];
        limparTemporariosBackup(allTemps);

        const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY, (err) => {
            if (err) {
                console.warn(`⚠️ Não foi possível abrir banco para backup: ${err.message}`);
                limparTemporariosBackup(allTemps);
                return resolve();
            }

            db.run(`VACUUM INTO '${tempPath.replace(/'/g, "''")}';`, (err) => {
                db.close(async () => {
                    if (err) {
                        console.error(`❌ Erro no VACUUM INTO para ${dbName}:`, err.message);
                        limparTemporariosBackup(allTemps);
                        return resolve();
                    }
                    
                    try {
                        await new Promise((res, rej) => copyAndUpload(tempPath, dbName, res, rej));
                    } finally {
                        limparTemporariosBackup(allTemps);
                    }
                    resolve();
                });
            });
        });
    });
}

async function copyAndUpload(dbPath, dbName, resolve, reject) {
    try {
        const dateStr = new Date().toISOString().replace(/T/, '_').replace(/:/g, '-').split('.')[0];
        const r2Key = `Backups/${dateStr}_${dbName}`;

        const stats = fs.statSync(dbPath);
        await r2.uploadToR2(r2Key, dbPath, 'application/x-sqlite3');
        console.log(`✅ Backup salvo no R2: ${r2Key} (${(stats.size / 1024 / 1024).toFixed(2)} MB)`);
        resolve();
    } catch (err) {
        console.error(`❌ Erro ao fazer backup de ${dbName}:`, err.message);
        resolve(); // Não rejeita para não travar o processo por um arquivo
    }
}

async function runBackup() {
    console.log('🔄 Iniciando backup automático do Banco de Dados para o R2...');

    if (!r2.isReady()) {
        console.error('❌ Erro: Configurações do R2 ausentes. Verifique as variáveis de ambiente.');
        return;
    }

    // Banco principal de produção
    await backupDatabase(PROD_DB_PATH, 'hr_system_v2.sqlite');

    // Banco de senhas (se existir no mesmo diretório do banco principal)
    const senhasPath = path.join(path.dirname(PROD_DB_PATH), 'senhas.sqlite');
    await backupDatabase(senhasPath, 'senhas.sqlite');

    console.log('🎉 Processo de backup concluído!');
}

// Se o script for chamado diretamente via terminal (node backup_db.js)
if (require.main === module) {
    runBackup().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
}

module.exports = runBackup;
