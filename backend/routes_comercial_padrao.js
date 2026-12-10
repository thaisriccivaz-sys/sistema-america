// backend/routes_comercial_padrao.js
// Comercial → Padrão: Pastas de Textos, Pastas de Mídias, Textos Prontos, Mídias (múltiplos arquivos e Ctrl+V) no Cloudflare R2 e Vínculos Bidirecionais Texto ↔ Mídia.

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const {
    normalizarNomeArquivo,
    sanitizarNomeParaStorage,
    montarContentDisposition
} = require('./utils/filenames');

module.exports = function registerComercialPadraoRoutes(app, db, authenticateToken, r2) {
    // Promisify helpers seguros
    const dbRun = (sql, params = []) => new Promise((resolve, reject) => {
        db.run(sql, params, function (err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
    const dbGet = (sql, params = []) => new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) return reject(err);
            resolve(row || null);
        });
    });
    const dbAll = (sql, params = []) => new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) return reject(err);
            resolve(rows || []);
        });
    });

    // ── Criação das tabelas ───────────────────────────────────────────────────
    db.serialize(() => {
        db.run(`CREATE TABLE IF NOT EXISTS comercial_padrao_pastas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT NOT NULL,
            tipo TEXT NOT NULL DEFAULT 'texto',
            cor TEXT DEFAULT '#7048e8',
            ordem INTEGER DEFAULT 0,
            criado_por TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS comercial_padrao_textos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            pasta_id INTEGER,
            titulo TEXT NOT NULL,
            conteudo TEXT NOT NULL,
            criado_por TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS comercial_padrao_midias (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            pasta_id INTEGER,
            titulo TEXT NOT NULL,
            original_name TEXT NOT NULL,
            mime_type TEXT NOT NULL,
            tamanho_bytes INTEGER DEFAULT 0,
            r2_key TEXT,
            file_path TEXT,
            escopo TEXT DEFAULT 'biblioteca',
            exclusivo_texto_id INTEGER DEFAULT NULL,
            criado_por TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        db.run(`ALTER TABLE comercial_padrao_midias ADD COLUMN escopo TEXT DEFAULT 'biblioteca'`, () => {});
        db.run(`ALTER TABLE comercial_padrao_midias ADD COLUMN exclusivo_texto_id INTEGER DEFAULT NULL`, (errAlter) => {
            if (!errAlter) {
                // Migração única retroativa: mídias sem pasta que foram anexadas diretamente a um único texto ficam exclusivas daquele texto
                db.run(
                    `UPDATE comercial_padrao_midias
                     SET escopo = 'texto',
                         exclusivo_texto_id = (
                             SELECT tm.texto_id FROM comercial_padrao_texto_midia tm
                             WHERE tm.midia_id = comercial_padrao_midias.id LIMIT 1
                         )
                     WHERE pasta_id IS NULL
                       AND (SELECT COUNT(*) FROM comercial_padrao_texto_midia tm WHERE tm.midia_id = comercial_padrao_midias.id) = 1`,
                    () => {}
                );
            }
        });

        db.run(`CREATE TABLE IF NOT EXISTS comercial_padrao_texto_midia (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            texto_id INTEGER NOT NULL,
            midia_id INTEGER NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(texto_id, midia_id)
        )`);

        db.run(`CREATE INDEX IF NOT EXISTS idx_cp_textos_pasta ON comercial_padrao_textos(pasta_id)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_cp_midias_pasta ON comercial_padrao_midias(pasta_id)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_cp_vinculo_texto ON comercial_padrao_texto_midia(texto_id)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_cp_vinculo_midia ON comercial_padrao_texto_midia(midia_id)`);

        // Migrar eventual chave legada 'comercial-padrao' para 'comercial-padrao-edicao'
        db.run(
            `UPDATE OR IGNORE permissoes_grupo
             SET pagina_id = 'comercial-padrao-edicao', pagina_nome = 'Padrão (edição)'
             WHERE pagina_id = 'comercial-padrao'`,
            () => {}
        );
    });

    async function obterPermissoesPadraoUsuario(req) {
        if (!req || !req.user) return { podeVisualizar: false, podeEditar: false };
        const u = req.user;
        if (u._simulando_usuario_normal) {
            const soLeitura = u._modo_visualizacao_teste === 'usuario_leitura';
            return { podeVisualizar: true, podeEditar: !soLeitura };
        }
        let userRow = null;
        if (u.id) {
            try {
                userRow = await dbGet(
                    `SELECT u.id, u.username, u.role, u.departamento, u.grupo_permissao_id, g.nome as grupo_nome
                     FROM usuarios u
                     LEFT JOIN grupos_permissao g ON g.id = u.grupo_permissao_id
                     WHERE u.id = ?`,
                    [u.id]
                );
            } catch (_) {}
        }

        const role = String((userRow && userRow.role) || u.role || '').trim();
        const dept = String((userRow && userRow.departamento) || u.departamento || '').trim();
        const gNome = String((userRow && userRow.grupo_nome) || u.grupo_nome || '').trim().toLowerCase();
        const uname = String((userRow && userRow.username) || u.username || '').trim().toLowerCase();

        const isTopAdmin = role === 'Diretoria'
            || role === 'Administrador'
            || dept === 'Diretoria'
            || gNome === 'diretoria'
            || uname === 'admin'
            || uname === 'thais.ricci';

        if (isTopAdmin) {
            return { podeVisualizar: true, podeEditar: true };
        }

        const gid = (userRow ? userRow.grupo_permissao_id : u.grupo_permissao_id) || null;
        if (!gid) {
            return { podeVisualizar: false, podeEditar: false };
        }

        let rows = [];
        try {
            rows = await dbAll(
                `SELECT pagina_id, visualizar FROM permissoes_grupo
                 WHERE grupo_id = ? AND pagina_id IN ('comercial-padrao-edicao', 'comercial-padrao-visualizacao', 'comercial-padrao')`,
                [gid]
            );
        } catch (_) {}

        let edicao = false;
        let visualizacao = false;
        rows.forEach(r => {
            const ativo = (r.visualizar === 1 || r.visualizar === '1' || r.visualizar === true || r.visualizar === 'true');
            if (!ativo) return;
            if (r.pagina_id === 'comercial-padrao-edicao' || r.pagina_id === 'comercial-padrao') edicao = true;
            if (r.pagina_id === 'comercial-padrao-visualizacao') visualizacao = true;
        });

        return {
            podeVisualizar: edicao || visualizacao,
            podeEditar: edicao
        };
    }

    async function exigirPermissaoVisualizacao(req, res, next) {
        try {
            const perms = await obterPermissoesPadraoUsuario(req);
            if (!perms.podeVisualizar) {
                return res.status(403).json({ error: 'Você não possui autorização para acessar a tela Padrão.' });
            }
            req.padraoPerms = perms;
            next();
        } catch (err) {
            res.status(500).json({ error: 'Erro ao validar permissões da tela Padrão.' });
        }
    }

    async function exigirPermissaoEdicao(req, res, next) {
        try {
            const perms = await obterPermissoesPadraoUsuario(req);
            if (!perms.podeEditar) {
                return res.status(403).json({ error: 'Seu usuário possui apenas permissão de Padrão (visualização). Inclusão, edição e exclusão não são permitidas.' });
            }
            req.padraoPerms = perms;
            next();
        } catch (err) {
            res.status(500).json({ error: 'Erro ao validar permissões de edição da tela Padrão.' });
        }
    }

    // Multer em memória para envio direto ao Cloudflare R2 (suporta múltiplos arquivos simultâneos e Ctrl+V)
    const uploadMidias = multer({
        storage: multer.memoryStorage(),
        defParamCharset: 'utf8',
        limits: {
            fileSize: 60 * 1024 * 1024, // 60 MB por arquivo
            files: 50
        }
    });

    function inferirMimeType(originalName, rawMime) {
        const m = String(rawMime || '').trim().toLowerCase();
        const ext = path.extname(String(originalName || '')).toLowerCase();
        if (ext === '.pdf' || m === 'application/pdf') return 'application/pdf';
        if (ext === '.png' || m === 'image/png') return 'image/png';
        if (ext === '.jpg' || ext === '.jpeg' || m === 'image/jpeg' || m === 'image/jpg') return 'image/jpeg';
        if (ext === '.webp' || m === 'image/webp') return 'image/webp';
        if (ext === '.gif' || m === 'image/gif') return 'image/gif';
        if (ext === '.svg' || m === 'image/svg+xml') return 'image/svg+xml';
        if (ext === '.bmp' || m === 'image/bmp') return 'image/bmp';
        if (ext === '.mp4' || m === 'video/mp4') return 'video/mp4';
        if (ext === '.webm' || m === 'video/webm') return 'video/webm';
        if (ext === '.mp3' || m === 'audio/mpeg') return 'audio/mpeg';
        if (m && m !== 'application/octet-stream') return m;
        return 'application/octet-stream';
    }

    function ehMidiaImagem(mimeType, originalName) {
        const m = String(mimeType || '').toLowerCase();
        if (m.startsWith('image/')) return true;
        const ext = path.extname(String(originalName || '')).toLowerCase();
        return ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg'].includes(ext);
    }

    function ehMidiaPdf(mimeType, originalName) {
        const m = String(mimeType || '').toLowerCase();
        if (m === 'application/pdf') return true;
        const ext = path.extname(String(originalName || '')).toLowerCase();
        return ext === '.pdf';
    }

    function parseIdsArray(raw) {
        if (!raw) return [];
        let arr = raw;
        if (typeof raw === 'string') {
            const trimmed = raw.trim();
            if (!trimmed) return [];
            if (trimmed.startsWith('[')) {
                try { arr = JSON.parse(trimmed); } catch (_) { arr = []; }
            } else {
                arr = trimmed.split(',');
            }
        }
        if (!Array.isArray(arr)) return [];
        const set = new Set();
        arr.forEach(v => {
            const n = parseInt(v, 10);
            if (n > 0) set.add(n);
        });
        return Array.from(set);
    }

    function obterNomeUsuarioReq(req) {
        if (!req || !req.user) return 'Sistema';
        return String(req.user.nome || req.user.username || req.user.email || 'Sistema').trim();
    }

    function construirChaveR2MidiaPadrao(originalName) {
        const agora = new Date(Date.now() - 3 * 3600 * 1000);
        const yyyy = agora.getUTCFullYear();
        const mm = String(agora.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(agora.getUTCDate()).padStart(2, '0');
        const hash = crypto.randomBytes(4).toString('hex');
        const safeFile = sanitizarNomeParaStorage(originalName, 'midia');
        return `Comercial/Padrao/${yyyy}/${mm}/${dd}_${Date.now()}_${hash}_${safeFile}`;
    }

    function obterDirFallbackLocal() {
        const baseDb = process.env.DB_PATH || path.join(__dirname, 'data', 'hr_system_v2.sqlite');
        const dir = path.join(path.dirname(baseDb), 'uploads_comercial_padrao');
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        return dir;
    }

    async function sincronizarMidiasDoTexto(textoId, midiaIds) {
        const tId = parseInt(textoId, 10);
        if (!tId) return;

        // Mídias exclusivas que pertenciam anteriormente a este texto
        const exclusivasAntigas = await dbAll(
            `SELECT id FROM comercial_padrao_midias WHERE escopo = 'texto' AND exclusivo_texto_id = ?`,
            [tId]
        );

        await dbRun('DELETE FROM comercial_padrao_texto_midia WHERE texto_id = ?', [tId]);
        const ids = parseIdsArray(midiaIds);
        const setNovos = new Set(ids);

        for (const mId of ids) {
            await dbRun(
                'INSERT OR IGNORE INTO comercial_padrao_texto_midia (texto_id, midia_id) VALUES (?, ?)',
                [tId, mId]
            );
            // Caso a mídia tenha sido anexada exclusivamente dentro deste modal de texto, amarra ao textoId
            await dbRun(
                `UPDATE comercial_padrao_midias SET exclusivo_texto_id = ? WHERE id = ? AND escopo = 'texto'`,
                [tId, mId]
            );
        }

        // Remove do banco SQLite (mantendo R2 intacto!) anexos exclusivos que o usuário desanexou deste texto
        for (const oldRow of exclusivasAntigas) {
            if (!setNovos.has(Number(oldRow.id))) {
                await dbRun(`DELETE FROM comercial_padrao_midias WHERE id = ? AND escopo = 'texto'`, [oldRow.id]);
            }
        }
    }

    async function sincronizarTextosDaMidia(midiaId, textoIds) {
        const mId = parseInt(midiaId, 10);
        if (!mId) return;
        await dbRun('DELETE FROM comercial_padrao_texto_midia WHERE midia_id = ?', [mId]);
        const ids = parseIdsArray(textoIds);
        for (const tId of ids) {
            await dbRun(
                'INSERT OR IGNORE INTO comercial_padrao_texto_midia (texto_id, midia_id) VALUES (?, ?)',
                [tId, mId]
            );
        }
    }

    // ── GET /api/comercial-padrao/tudo ────────────────────────────────────────
    app.get('/api/comercial-padrao/tudo', authenticateToken, exigirPermissaoVisualizacao, async (req, res) => {
        try {
            const [pastas, textos, midias, vinculos] = await Promise.all([
                dbAll('SELECT * FROM comercial_padrao_pastas ORDER BY tipo ASC, ordem ASC, nome COLLATE NOCASE ASC'),
                dbAll('SELECT * FROM comercial_padrao_textos ORDER BY updated_at DESC, id DESC'),
                dbAll('SELECT * FROM comercial_padrao_midias ORDER BY updated_at DESC, id DESC'),
                dbAll('SELECT texto_id, midia_id FROM comercial_padrao_texto_midia ORDER BY id ASC')
            ]);

            const midiasPorTexto = {};
            const textosPorMidia = {};
            vinculos.forEach(v => {
                if (!midiasPorTexto[v.texto_id]) midiasPorTexto[v.texto_id] = [];
                midiasPorTexto[v.texto_id].push(v.midia_id);
                if (!textosPorMidia[v.midia_id]) textosPorMidia[v.midia_id] = [];
                textosPorMidia[v.midia_id].push(v.texto_id);
            });

            const textosFmt = textos.map(t => ({
                ...t,
                midia_ids: midiasPorTexto[t.id] || []
            }));

            const r2PublicBase = String(process.env.R2_PUBLIC_URL || '').replace(/\/+$/, '');
            const midiasFmt = midias.map(m => {
                const nomeOriginal = normalizarNomeArquivo(m.original_name || m.titulo, 'arquivo');
                return {
                    id: m.id,
                    pasta_id: m.pasta_id || null,
                    titulo: normalizarNomeArquivo(m.titulo || nomeOriginal, nomeOriginal),
                    original_name: nomeOriginal,
                    mime_type: m.mime_type || 'application/octet-stream',
                    tamanho_bytes: m.tamanho_bytes || 0,
                    r2_key: m.r2_key || null,
                    public_url: (m.r2_key && r2PublicBase) ? `${r2PublicBase}/${m.r2_key}` : null,
                    arquivo_url: `/api/comercial-padrao/midias/${m.id}/arquivo`,
                    download_url: `/api/comercial-padrao/midias/${m.id}/download`,
                    eh_imagem: ehMidiaImagem(m.mime_type, nomeOriginal),
                    eh_pdf: ehMidiaPdf(m.mime_type, nomeOriginal),
                    escopo: m.escopo || 'biblioteca',
                    exclusivo_texto_id: m.exclusivo_texto_id || null,
                    criado_por: m.criado_por || '',
                    created_at: m.created_at,
                    updated_at: m.updated_at,
                    texto_ids: textosPorMidia[m.id] || []
                };
            });

            res.json({
                pastas,
                textos: textosFmt,
                midias: midiasFmt,
                vinculos,
                permissoes: {
                    pode_visualizar: true,
                    pode_editar: !!(req.padraoPerms && req.padraoPerms.podeEditar)
                }
            });
        } catch (err) {
            console.error('[COMERCIAL-PADRAO] Erro ao listar dados:', err);
            res.status(500).json({ error: err.message || 'Erro ao carregar dados da tela Padrão.' });
        }
    });

    // ── CRUD DE PASTAS (tipo: 'texto' | 'midia') ──────────────────────────────
    app.post('/api/comercial-padrao/pastas', authenticateToken, exigirPermissaoEdicao, async (req, res) => {
        try {
            const nome = String((req.body && req.body.nome) || '').trim();
            const tipoRaw = String((req.body && req.body.tipo) || 'texto').trim().toLowerCase();
            const tipo = tipoRaw === 'midia' ? 'midia' : 'texto';
            const cor = String((req.body && req.body.cor) || '#7048e8').trim() || '#7048e8';
            if (!nome) return res.status(400).json({ error: 'Informe o nome da pasta.' });

            const usuario = obterNomeUsuarioReq(req);
            const r = await dbRun(
                `INSERT INTO comercial_padrao_pastas (nome, tipo, cor, criado_por) VALUES (?, ?, ?, ?)`,
                [nome, tipo, cor, usuario]
            );
            const pasta = await dbGet('SELECT * FROM comercial_padrao_pastas WHERE id = ?', [r.lastID]);
            res.json({ ok: true, pasta });
        } catch (err) {
            console.error('[COMERCIAL-PADRAO] Erro ao criar pasta:', err);
            res.status(500).json({ error: err.message || 'Erro ao criar pasta.' });
        }
    });

    app.put('/api/comercial-padrao/pastas/:id', authenticateToken, exigirPermissaoEdicao, async (req, res) => {
        try {
            const id = parseInt(req.params.id, 10);
            if (!id) return res.status(400).json({ error: 'ID de pasta inválido.' });
            const atual = await dbGet('SELECT * FROM comercial_padrao_pastas WHERE id = ?', [id]);
            if (!atual) return res.status(404).json({ error: 'Pasta não encontrada.' });

            const nome = String((req.body && req.body.nome) !== undefined ? req.body.nome : atual.nome).trim();
            const cor = String((req.body && req.body.cor) || atual.cor || '#7048e8').trim();
            if (!nome) return res.status(400).json({ error: 'Informe o nome da pasta.' });

            await dbRun(
                `UPDATE comercial_padrao_pastas SET nome = ?, cor = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
                [nome, cor, id]
            );
            const pasta = await dbGet('SELECT * FROM comercial_padrao_pastas WHERE id = ?', [id]);
            res.json({ ok: true, pasta });
        } catch (err) {
            console.error('[COMERCIAL-PADRAO] Erro ao editar pasta:', err);
            res.status(500).json({ error: err.message || 'Erro ao editar pasta.' });
        }
    });

    app.delete('/api/comercial-padrao/pastas/:id', authenticateToken, exigirPermissaoEdicao, async (req, res) => {
        try {
            const id = parseInt(req.params.id, 10);
            if (!id) return res.status(400).json({ error: 'ID de pasta inválido.' });
            const atual = await dbGet('SELECT * FROM comercial_padrao_pastas WHERE id = ?', [id]);
            if (!atual) return res.status(404).json({ error: 'Pasta não encontrada.' });

            // Desvincula os itens para "Sem pasta" (pasta_id = NULL) sem apagar nenhum texto nem arquivo do R2
            await dbRun('UPDATE comercial_padrao_textos SET pasta_id = NULL WHERE pasta_id = ?', [id]);
            await dbRun('UPDATE comercial_padrao_midias SET pasta_id = NULL WHERE pasta_id = ?', [id]);
            await dbRun('DELETE FROM comercial_padrao_pastas WHERE id = ?', [id]);
            res.json({ ok: true });
        } catch (err) {
            console.error('[COMERCIAL-PADRAO] Erro ao excluir pasta:', err);
            res.status(500).json({ error: err.message || 'Erro ao excluir pasta.' });
        }
    });

    // ── CRUD DE TEXTOS + VÍNCULO COM MÍDIAS ───────────────────────────────────
    app.post('/api/comercial-padrao/textos', authenticateToken, exigirPermissaoEdicao, async (req, res) => {
        try {
            const titulo = String((req.body && req.body.titulo) || '').trim();
            const conteudo = String((req.body && req.body.conteudo) || '');
            const pastaIdRaw = req.body ? req.body.pasta_id : null;
            const pastaId = pastaIdRaw ? (parseInt(pastaIdRaw, 10) || null) : null;
            const midiaIds = req.body ? req.body.midia_ids : [];

            if (!titulo) return res.status(400).json({ error: 'Informe um título para identificar o texto.' });
            if (!conteudo.trim()) return res.status(400).json({ error: 'Digite o conteúdo do texto.' });

            const usuario = obterNomeUsuarioReq(req);
            const r = await dbRun(
                `INSERT INTO comercial_padrao_textos (pasta_id, titulo, conteudo, criado_por) VALUES (?, ?, ?, ?)`,
                [pastaId, titulo, conteudo, usuario]
            );
            await sincronizarMidiasDoTexto(r.lastID, midiaIds);
            const texto = await dbGet('SELECT * FROM comercial_padrao_textos WHERE id = ?', [r.lastID]);
            res.json({ ok: true, texto: { ...texto, midia_ids: parseIdsArray(midiaIds) } });
        } catch (err) {
            console.error('[COMERCIAL-PADRAO] Erro ao criar texto:', err);
            res.status(500).json({ error: err.message || 'Erro ao salvar texto.' });
        }
    });

    app.put('/api/comercial-padrao/textos/:id', authenticateToken, exigirPermissaoEdicao, async (req, res) => {
        try {
            const id = parseInt(req.params.id, 10);
            if (!id) return res.status(400).json({ error: 'ID de texto inválido.' });
            const atual = await dbGet('SELECT * FROM comercial_padrao_textos WHERE id = ?', [id]);
            if (!atual) return res.status(404).json({ error: 'Texto não encontrado.' });

            const titulo = String((req.body && req.body.titulo) !== undefined ? req.body.titulo : atual.titulo).trim();
            const conteudo = String((req.body && req.body.conteudo) !== undefined ? req.body.conteudo : atual.conteudo);
            const pastaId = (req.body && req.body.pasta_id !== undefined)
                ? (req.body.pasta_id ? (parseInt(req.body.pasta_id, 10) || null) : null)
                : atual.pasta_id;

            if (!titulo) return res.status(400).json({ error: 'Informe um título para identificar o texto.' });
            if (!conteudo.trim()) return res.status(400).json({ error: 'Digite o conteúdo do texto.' });

            await dbRun(
                `UPDATE comercial_padrao_textos SET pasta_id = ?, titulo = ?, conteudo = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
                [pastaId, titulo, conteudo, id]
            );
            if (req.body && req.body.midia_ids !== undefined) {
                await sincronizarMidiasDoTexto(id, req.body.midia_ids);
            }
            const vincs = await dbAll('SELECT midia_id FROM comercial_padrao_texto_midia WHERE texto_id = ?', [id]);
            const texto = await dbGet('SELECT * FROM comercial_padrao_textos WHERE id = ?', [id]);
            res.json({ ok: true, texto: { ...texto, midia_ids: vincs.map(v => v.midia_id) } });
        } catch (err) {
            console.error('[COMERCIAL-PADRAO] Erro ao editar texto:', err);
            res.status(500).json({ error: err.message || 'Erro ao atualizar texto.' });
        }
    });

    app.put('/api/comercial-padrao/textos/:id/vinculos', authenticateToken, exigirPermissaoEdicao, async (req, res) => {
        try {
            const id = parseInt(req.params.id, 10);
            if (!id) return res.status(400).json({ error: 'ID de texto inválido.' });
            const atual = await dbGet('SELECT id FROM comercial_padrao_textos WHERE id = ?', [id]);
            if (!atual) return res.status(404).json({ error: 'Texto não encontrado.' });

            const midiaIds = req.body ? req.body.midia_ids : [];
            await sincronizarMidiasDoTexto(id, midiaIds);
            await dbRun('UPDATE comercial_padrao_textos SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [id]);
            res.json({ ok: true, midia_ids: parseIdsArray(midiaIds) });
        } catch (err) {
            console.error('[COMERCIAL-PADRAO] Erro ao vincular mídias ao texto:', err);
            res.status(500).json({ error: err.message || 'Erro ao salvar vínculos.' });
        }
    });

    app.delete('/api/comercial-padrao/textos/:id', authenticateToken, exigirPermissaoEdicao, async (req, res) => {
        try {
            const id = parseInt(req.params.id, 10);
            if (!id) return res.status(400).json({ error: 'ID de texto inválido.' });
            // Remove vínculos e eventuais anexos exclusivos deste texto do banco SQLite (arquivos no Cloudflare R2 permanecem intactos!)
            await dbRun('DELETE FROM comercial_padrao_texto_midia WHERE texto_id = ?', [id]);
            await dbRun(`DELETE FROM comercial_padrao_midias WHERE escopo = 'texto' AND exclusivo_texto_id = ?`, [id]);
            await dbRun('DELETE FROM comercial_padrao_textos WHERE id = ?', [id]);
            res.json({ ok: true });
        } catch (err) {
            console.error('[COMERCIAL-PADRAO] Erro ao excluir texto:', err);
            res.status(500).json({ error: err.message || 'Erro ao excluir texto.' });
        }
    });

    function middlewareUploadMidias(req, res, next) {
        uploadMidias.array('arquivos', 50)(req, res, (err) => {
            if (err) {
                const msg = err.code === 'LIMIT_FILE_SIZE'
                    ? 'O arquivo excede o tamanho máximo permitido (60 MB).'
                    : ('Erro ao receber arquivos enviados: ' + (err.message || 'falha no upload'));
                return res.status(400).json({ error: msg });
            }
            next();
        });
    }

    // ── UPLOAD MÚLTIPLO DE MÍDIAS (Seleção múltipla, Drag & Drop e Ctrl+V) ────
    app.post('/api/comercial-padrao/midias/upload', authenticateToken, exigirPermissaoEdicao, middlewareUploadMidias, async (req, res) => {
        try {
            const arquivos = Array.isArray(req.files) ? req.files : [];
            if (arquivos.length === 0) {
                return res.status(400).json({ error: 'Nenhuma mídia recebida para envio.' });
            }

            const escopoRaw = String((req.body && req.body.escopo) || 'biblioteca').trim().toLowerCase();
            const escopo = escopoRaw === 'texto' ? 'texto' : 'biblioteca';
            const pastaIdRaw = req.body ? req.body.pasta_id : null;
            const pastaId = escopo === 'texto' ? null : (pastaIdRaw ? (parseInt(pastaIdRaw, 10) || null) : null);
            const textoIds = parseIdsArray(req.body ? req.body.texto_ids : null);
            const exclusivoRaw = req.body ? req.body.exclusivo_texto_id : null;
            const exclusivoTextoId = escopo === 'texto'
                ? ((exclusivoRaw ? (parseInt(exclusivoRaw, 10) || null) : null) || (textoIds.length === 1 ? textoIds[0] : null))
                : null;
            const tituloUnico = req.body && req.body.titulo ? String(req.body.titulo).trim() : '';
            const usuario = obterNomeUsuarioReq(req);
            const r2Pronto = Boolean(r2 && typeof r2.isReady === 'function' && r2.isReady());

            const criadas = [];
            for (let i = 0; i < arquivos.length; i++) {
                const file = arquivos[i];
                if (!file || !file.buffer) continue;

                const fallbackExt = file.mimetype === 'application/pdf'
                    ? '.pdf'
                    : (file.mimetype === 'image/jpeg' ? '.jpg' : (file.mimetype === 'image/webp' ? '.webp' : '.png'));
                const fallbackName = `midia_${Date.now()}_${i + 1}${fallbackExt}`;
                const originalName = normalizarNomeArquivo(file.originalname, fallbackName);
                const contentType = inferirMimeType(originalName, file.mimetype);
                const tituloMidia = (arquivos.length === 1 && tituloUnico)
                    ? tituloUnico
                    : originalName;

                let r2Key = null;
                let localPath = null;

                if (r2Pronto) {
                    r2Key = construirChaveR2MidiaPadrao(originalName);
                    await r2.uploadToR2(r2Key, file.buffer, contentType);
                } else {
                    console.warn('[COMERCIAL-PADRAO] R2 não configurado — salvando mídia em disco persistente local de fallback.');
                    const dirLocal = obterDirFallbackLocal();
                    const safeFile = sanitizarNomeParaStorage(originalName, 'midia');
                    const physicalName = `${Date.now()}_${crypto.randomBytes(3).toString('hex')}_${safeFile}`;
                    localPath = path.join(dirLocal, physicalName);
                    fs.writeFileSync(localPath, file.buffer);
                }

                const ins = await dbRun(
                    `INSERT INTO comercial_padrao_midias
                        (pasta_id, titulo, original_name, mime_type, tamanho_bytes, r2_key, file_path, escopo, exclusivo_texto_id, criado_por)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [pastaId, tituloMidia, originalName, contentType, file.size || file.buffer.length || 0, r2Key, localPath, escopo, exclusivoTextoId, usuario]
                );

                const midiaId = ins.lastID;
                for (const tId of textoIds) {
                    await dbRun(
                        'INSERT OR IGNORE INTO comercial_padrao_texto_midia (texto_id, midia_id) VALUES (?, ?)',
                        [tId, midiaId]
                    );
                }

                const row = await dbGet('SELECT * FROM comercial_padrao_midias WHERE id = ?', [midiaId]);
                criadas.push({
                    ...row,
                    escopo,
                    exclusivo_texto_id: exclusivoTextoId,
                    arquivo_url: `/api/comercial-padrao/midias/${midiaId}/arquivo`,
                    download_url: `/api/comercial-padrao/midias/${midiaId}/download`,
                    eh_imagem: ehMidiaImagem(contentType, originalName),
                    eh_pdf: ehMidiaPdf(contentType, originalName),
                    texto_ids: textoIds
                });
            }

            res.json({ ok: true, midias: criadas });
        } catch (err) {
            console.error('[COMERCIAL-PADRAO] Erro no upload de mídias:', err);
            res.status(500).json({ error: err.message || 'Erro ao enviar mídias.' });
        }
    });

    // ── EDITAR MÍDIA (título, pasta e vínculos com textos) ────────────────────
    app.put('/api/comercial-padrao/midias/:id', authenticateToken, exigirPermissaoEdicao, async (req, res) => {
        try {
            const id = parseInt(req.params.id, 10);
            if (!id) return res.status(400).json({ error: 'ID de mídia inválido.' });
            const atual = await dbGet('SELECT * FROM comercial_padrao_midias WHERE id = ?', [id]);
            if (!atual) return res.status(404).json({ error: 'Mídia não encontrada.' });

            const titulo = String((req.body && req.body.titulo) !== undefined ? req.body.titulo : atual.titulo).trim();
            if (!titulo) return res.status(400).json({ error: 'Informe um nome/título para a mídia.' });

            const pastaId = (req.body && req.body.pasta_id !== undefined)
                ? (req.body.pasta_id ? (parseInt(req.body.pasta_id, 10) || null) : null)
                : atual.pasta_id;

            await dbRun(
                `UPDATE comercial_padrao_midias SET pasta_id = ?, titulo = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
                [pastaId, titulo, id]
            );
            if (req.body && req.body.texto_ids !== undefined) {
                await sincronizarTextosDaMidia(id, req.body.texto_ids);
            }
            const vincs = await dbAll('SELECT texto_id FROM comercial_padrao_texto_midia WHERE midia_id = ?', [id]);
            const midia = await dbGet('SELECT * FROM comercial_padrao_midias WHERE id = ?', [id]);
            res.json({ ok: true, midia: { ...midia, texto_ids: vincs.map(v => v.texto_id) } });
        } catch (err) {
            console.error('[COMERCIAL-PADRAO] Erro ao editar mídia:', err);
            res.status(500).json({ error: err.message || 'Erro ao atualizar mídia.' });
        }
    });

    app.put('/api/comercial-padrao/midias/:id/vinculos', authenticateToken, exigirPermissaoEdicao, async (req, res) => {
        try {
            const id = parseInt(req.params.id, 10);
            if (!id) return res.status(400).json({ error: 'ID de mídia inválido.' });
            const atual = await dbGet('SELECT id FROM comercial_padrao_midias WHERE id = ?', [id]);
            if (!atual) return res.status(404).json({ error: 'Mídia não encontrada.' });

            const textoIds = req.body ? req.body.texto_ids : [];
            await sincronizarTextosDaMidia(id, textoIds);
            await dbRun('UPDATE comercial_padrao_midias SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [id]);
            res.json({ ok: true, texto_ids: parseIdsArray(textoIds) });
        } catch (err) {
            console.error('[COMERCIAL-PADRAO] Erro ao vincular textos à mídia:', err);
            res.status(500).json({ error: err.message || 'Erro ao salvar vínculos.' });
        }
    });

    // ── EXCLUIR MÍDIA (REGRA OBRIGATÓRIA: NUNCA apagar arquivos do Cloudflare R2!) ──
    app.delete('/api/comercial-padrao/midias/:id', authenticateToken, exigirPermissaoEdicao, async (req, res) => {
        try {
            const id = parseInt(req.params.id, 10);
            if (!id) return res.status(400).json({ error: 'ID de mídia inválido.' });
            // Remove apenas os vínculos e o registro no banco SQLite — arquivo no R2 permanece intacto!
            await dbRun('DELETE FROM comercial_padrao_texto_midia WHERE midia_id = ?', [id]);
            await dbRun('DELETE FROM comercial_padrao_midias WHERE id = ?', [id]);
            res.json({ ok: true });
        } catch (err) {
            console.error('[COMERCIAL-PADRAO] Erro ao excluir mídia:', err);
            res.status(500).json({ error: err.message || 'Erro ao excluir mídia.' });
        }
    });

    // ── STREAM / DOWNLOAD DA MÍDIA (inline p/ preview e cópia; attachment p/ download RFC 5987) ──
    async function servirArquivoMidiaPadrao(req, res, dispositionMode) {
        try {
            const id = parseInt(req.params.id, 10);
            if (!id) return res.status(400).send('ID inválido');
            const row = await dbGet('SELECT * FROM comercial_padrao_midias WHERE id = ?', [id]);
            if (!row) return res.status(404).send('Mídia não encontrada');

            const nomeOrig = normalizarNomeArquivo(row.original_name || row.titulo, 'arquivo');
            const extOrig = path.extname(nomeOrig);
            let nomeExib = normalizarNomeArquivo(row.titulo || nomeOrig, nomeOrig);
            if (extOrig && !nomeExib.toLowerCase().endsWith(extOrig.toLowerCase())) {
                nomeExib = `${nomeExib}${extOrig}`;
            }

            const mimeFinal = inferirMimeType(nomeOrig, row.mime_type);
            res.setHeader('Content-Disposition', montarContentDisposition(dispositionMode, nomeExib, 'arquivo'));
            if (dispositionMode === 'inline') {
                res.setHeader('Cache-Control', 'private, max-age=3600');
            }

            if (row.r2_key && r2 && typeof r2.isReady === 'function' && r2.isReady()) {
                const { stream, contentType, contentLength } = await r2.downloadStreamFromR2(row.r2_key);
                res.setHeader('Content-Type', mimeFinal !== 'application/octet-stream' ? mimeFinal : (contentType || 'application/octet-stream'));
                if (contentLength) res.setHeader('Content-Length', contentLength);
                stream.on('error', (errSt) => {
                    console.error('[COMERCIAL-PADRAO] Erro no stream R2:', errSt.message);
                    if (!res.headersSent) res.status(500).end('Erro ao ler mídia');
                });
                return stream.pipe(res);
            }

            if (row.file_path && fs.existsSync(row.file_path)) {
                res.setHeader('Content-Type', mimeFinal);
                return fs.createReadStream(row.file_path).pipe(res);
            }

            return res.status(404).send('Arquivo não encontrado no armazenamento');
        } catch (err) {
            console.error('[COMERCIAL-PADRAO] Erro ao servir mídia:', err);
            if (!res.headersSent) res.status(500).send('Erro ao carregar arquivo');
        }
    }

    app.get('/api/comercial-padrao/midias/:id/arquivo', authenticateToken, exigirPermissaoVisualizacao, (req, res) => {
        servirArquivoMidiaPadrao(req, res, 'inline');
    });

    app.get('/api/comercial-padrao/midias/:id/download', authenticateToken, exigirPermissaoVisualizacao, (req, res) => {
        servirArquivoMidiaPadrao(req, res, 'attachment');
    });
};
