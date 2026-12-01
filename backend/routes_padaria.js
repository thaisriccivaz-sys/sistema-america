// ═══════════════════════════════════════════════════════════════════════════════
// ROTAS: RH › PAGAMENTOS › PADARIA
// Arquivo: backend/routes_padaria.js
// Registro no server.js:
//   require('./routes_padaria')(app, db, authenticateToken, r2, sendMailHelper);
//
// - Geração automática de todos os dias úteis do mês (segunda a sexta, excluindo sábados, domingos e feriados)
// - Padrão por dia útil: Quantidade = 55 (editável) | Valor = R$ 41,25 (editável) | Observação livre
// - Suporte a exclusão de linhas e inclusão de linhas avulsas (com Observação obrigatória)
// - Planilha XLSX e envio ao Financeiro informando pagamento até o 5º dia útil do mês
// ═══════════════════════════════════════════════════════════════════════════════
"use strict";

const path = require('path');
const ExcelJS = require('exceljs');

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const pad2 = n => String(n).padStart(2, '0');
const mesValido = m => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || ''));
const mesLabel = m => { const [y, mm] = String(m).split('-'); return `${MESES[parseInt(mm, 10) - 1]}/${y}`; };
const round2 = v => Math.round((Number(v) || 0) * 100) / 100;

const QTD_PADRAO_DIA_UTIL = 55;
const VALOR_PADRAO_DIA_UTIL = 41.25;

function parseNumeroBR(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    let s = String(v == null ? '' : v).replace(/[^\d.,-]/g, '');
    if (!s) return 0;
    if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
    else if (s.includes(',')) s = s.replace(',', '.');
    const n = parseFloat(s);
    return isFinite(n) ? n : 0;
}

function parseDataDDMM(txt, anoPadrao) {
    const m = String(txt || '').trim().match(/^(\d{1,2})\s*[\/.\-]\s*(\d{1,2})(?:\s*[\/.\-]\s*(\d{2,4}))?$/);
    if (!m) return null;
    const dia = parseInt(m[1], 10), mes = parseInt(m[2], 10);
    if (dia < 1 || dia > 31 || mes < 1 || mes > 12) return null;
    let ano = anoPadrao ? parseInt(anoPadrao, 10) : new Date().getFullYear();
    if (m[3]) {
        ano = parseInt(m[3], 10);
        if (ano < 100) ano += 2000;
    }
    return { dia, mes, ano };
}

// ── Calendário de Feriados (Nacionais + Estadual SP + Municipal Guarulhos) ───
function calcularPascoa(ano) {
    const a = ano % 19;
    const b = Math.floor(ano / 100);
    const c = ano % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31);
    const dia = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(ano, mes - 1, dia, 12, 0, 0);
}

function somarDiasData(dtBase, dias) {
    const d = new Date(dtBase.getTime());
    d.setDate(d.getDate() + dias);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function obterMapaFeriadosAno(anoInput) {
    const ano = parseInt(anoInput, 10) || new Date().getFullYear();
    const pascoa = calcularPascoa(ano);
    const mapa = new Map();

    // Feriados Nacionais fixos
    mapa.set(`${ano}-01-01`, 'Confraternização Universal');
    mapa.set(`${ano}-04-21`, 'Tiradentes');
    mapa.set(`${ano}-05-01`, 'Dia do Trabalho');
    mapa.set(`${ano}-09-07`, 'Independência do Brasil');
    mapa.set(`${ano}-10-12`, 'Nossa Senhora Aparecida');
    mapa.set(`${ano}-11-02`, 'Finados');
    mapa.set(`${ano}-11-15`, 'Proclamação da República');
    if (ano >= 2024) {
        mapa.set(`${ano}-11-20`, 'Dia da Consciência Negra');
    }
    mapa.set(`${ano}-12-25`, 'Natal');

    // Feriados móveis (Carnaval, Sexta-feira Santa e Corpus Christi)
    mapa.set(somarDiasData(pascoa, -48), 'Carnaval (Segunda-feira)');
    mapa.set(somarDiasData(pascoa, -47), 'Carnaval');
    mapa.set(somarDiasData(pascoa, -2),  'Sexta-feira Santa');
    mapa.set(somarDiasData(pascoa, 60),  'Corpus Christi');

    // Feriados Estaduais SP / Municipais Guarulhos (padrão América Rental)
    mapa.set(`${ano}-07-09`, 'Revolução Constitucionalista (SP)');
    mapa.set(`${ano}-12-08`, 'Aniversário de Guarulhos / N. Sra. da Conceição');

    return mapa;
}

function gerarDiasUteisMesPadaria(mesStr) {
    const [anoStr, mmStr] = String(mesStr).split('-');
    const ano = parseInt(anoStr, 10);
    const mes = parseInt(mmStr, 10);
    const feriadosAno = obterMapaFeriadosAno(ano);
    const ultimoDia = new Date(ano, mes, 0).getDate();

    const linhas = [];
    const feriadosExcluidos = [];

    for (let dia = 1; dia <= ultimoDia; dia++) {
        const dt = new Date(ano, mes - 1, dia, 12, 0, 0);
        const dow = dt.getDay(); // 0 = domingo, 6 = sábado
        if (dow === 0 || dow === 6) continue;

        const iso = `${ano}-${pad2(mes)}-${pad2(dia)}`;
        if (feriadosAno.has(iso)) {
            feriadosExcluidos.push({ data: iso, nome: feriadosAno.get(iso) });
            continue;
        }

        linhas.push({
            data: iso,
            quantidade: QTD_PADRAO_DIA_UTIL,
            valor: VALOR_PADRAO_DIA_UTIL,
            observacao: '',
            avulsa: false
        });
    }

    return { linhas, feriadosExcluidos };
}

// ── Validação das linhas vindas do frontend ─────────────────────────────────
function sanitizarLinhas(arr, mesContexto) {
    if (!Array.isArray(arr)) throw new Error('Linhas inválidas.');
    if (arr.length > 400) throw new Error('Linhas demais (máximo 400).');
    const anoCtx = mesValido(mesContexto) ? parseInt(String(mesContexto).slice(0, 4), 10) : new Date().getFullYear();

    return arr.map((l, idx) => {
        const rawData = String((l && l.data) || '').trim();
        let data = '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(rawData)) {
            data = rawData;
        } else if (rawData) {
            const p = parseDataDDMM(rawData, anoCtx);
            if (p) data = `${p.ano}-${pad2(p.mes)}-${pad2(p.dia)}`;
        }
        const avulsa = !!(l && l.avulsa);
        const observacao = String((l && l.observacao) || '').slice(0, 500);
        if (avulsa && !observacao.trim()) {
            throw new Error(`Preencha obrigatoriamente o campo de Observação na linha avulsa (${data ? fmtDataCurtaBR(data) : 'linha ' + (idx + 1)}).`);
        }
        return {
            data,
            quantidade: Math.max(0, Math.round(parseNumeroBR(l && l.quantidade))),
            valor: round2(Math.max(0, parseNumeroBR(l && l.valor))),
            observacao,
            avulsa
        };
    });
}

const fmtDataCurtaBR = iso => {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1].slice(-2)}` : '';
};

const totaisLinhas = linhas => ({
    qtd: linhas.reduce((a, l) => a + (Number(l.quantidade) || 0), 0),
    valor: round2(linhas.reduce((a, l) => a + (Number(l.valor) || 0), 0))
});

module.exports = function registerPadariaRoutes(app, db, authenticateToken, r2, sendMailHelper) {

    const PAGE_ID = 'rh-padaria';
    const CFG_DEFAULTS = {
        padaria_email_financeiro: 'contas@americarental.com.br',
        padaria_pagto_favorecido: 'Pedro Lucas Silva dos Santos',
        padaria_pagto_cpf: '454.522.508-08',
        padaria_pagto_pix: '(17) 98170-4008'
    };

    // ── Helpers de banco (promises) ────────────────────────────────────────────
    const dbRun = (sql, params = []) => new Promise((resolve, reject) => {
        db.run(sql, params, function (err) { if (err) reject(err); else resolve({ lastID: this.lastID, changes: this.changes }); });
    });
    const dbGet = (sql, params = []) => new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => err ? reject(err) : resolve(row || null));
    });
    const dbAll = (sql, params = []) => new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows || []));
    });

    // ── Migração ────────────────────────────────────────────────────────────────
    db.serialize(() => {
        db.run(`CREATE TABLE IF NOT EXISTS configuracoes_sistema (chave TEXT PRIMARY KEY, valor TEXT)`);
        db.run(`CREATE TABLE IF NOT EXISTS padaria_fechamentos (
            id                  INTEGER PRIMARY KEY AUTOINCREMENT,
            mes_ref             TEXT NOT NULL UNIQUE,
            linhas_json         TEXT NOT NULL DEFAULT '[]',
            qtd_total           INTEGER NOT NULL DEFAULT 0,
            valor_total         REAL NOT NULL DEFAULT 0,
            valor_total_escrito REAL,
            observacao_geral    TEXT,
            r2_key              TEXT,
            imagem_base64       TEXT,
            mime                TEXT,
            nome_arquivo        TEXT,
            criado_por          TEXT,
            criado_em           DATETIME DEFAULT CURRENT_TIMESTAMP,
            atualizado_em       DATETIME DEFAULT CURRENT_TIMESTAMP,
            enviado_em          DATETIME,
            enviado_por         TEXT,
            email_destino       TEXT,
            enviado_valor       REAL
        )`);
    });

    // ── Configurações ──────────────────────────────────────────────────────────
    async function getConfig() {
        const keys = Object.keys(CFG_DEFAULTS);
        const rows = await dbAll(`SELECT chave, valor FROM configuracoes_sistema WHERE chave IN (${keys.map(() => '?').join(',')})`, keys);
        const cfg = { ...CFG_DEFAULTS };
        rows.forEach(r => { if (r.valor !== null && String(r.valor).trim() !== '') cfg[r.chave] = String(r.valor).trim(); });
        return cfg;
    }
    async function setConfig(chave, valor) {
        await dbRun(`INSERT INTO configuracoes_sistema (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor`, [chave, String(valor)]);
    }

    // ── Utilidades ──────────────────────────────────────────────────────────────
    const isoHoje = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
    const brl = v => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const usuarioReq = req => (req.user && (req.user.username || req.user.nome)) || 'Sistema';
    function parseEmails(str) {
        const lista = String(str || '').split(/[;,\s]+/).map(s => s.trim()).filter(Boolean);
        if (lista.length === 0) return { ok: false, lista };
        return { ok: lista.every(e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)), lista };
    }

    // ── Permissão da tela (Controle de Acesso → página 'rh-padaria') ───────────
    function isTopAdmin(u) {
        return !!u && (u.role === 'Diretoria' || u.role === 'Administrador' || u.departamento === 'Diretoria'
            || (u.grupo_nome && String(u.grupo_nome).toLowerCase() === 'diretoria'));
    }
    async function requirePadaria(req, res, next) {
        try {
            if (isTopAdmin(req.user)) return next();
            const gid = req.user && req.user.grupo_permissao_id;
            if (!gid) return res.status(403).json({ error: 'Sem permissão para acessar a tela Padaria.' });
            const row = await dbGet('SELECT visualizar FROM permissoes_grupo WHERE grupo_id = ? AND pagina_id = ?', [gid, PAGE_ID]);
            const v = row && row.visualizar;
            if (v === 1 || v === '1' || v === true || v === 'true') return next();
            return res.status(403).json({ error: 'Sem permissão para acessar a tela Padaria.' });
        } catch (e) {
            return res.status(500).json({ error: e.message });
        }
    }
    const guard = [authenticateToken, requirePadaria];

    // ── R2 (somente leitura para eventuais registros históricos; nunca apagar do R2) ──
    const r2Pronto = () => !!(r2 && typeof r2.isReady === 'function' && r2.isReady());
    async function r2Baixar(key) {
        const f = await r2.downloadStreamFromR2(key);
        if (f && f.stream && typeof f.stream.transformToByteArray === 'function') return Buffer.from(await f.stream.transformToByteArray());
        if (f && f.stream) { const chunks = []; for await (const c of f.stream) chunks.push(Buffer.from(c)); return Buffer.concat(chunks); }
        throw new Error('Arquivo não encontrado no R2');
    }

    // ── Planilha XLSX ───────────────────────────────────────────────────────────
    async function gerarPlanilhaBuffer(mes, linhas, pagto) {
        const wb = new ExcelJS.Workbook();
        wb.creator = 'América Rental';
        const ws = wb.addWorksheet('Padaria');
        ws.columns = [{ key: 'data', width: 16 }, { key: 'qtd', width: 14 }, { key: 'valor', width: 16 }, { key: 'obs', width: 52 }];
        ws.mergeCells('A1:D1');
        ws.getCell('A1').value = `Padaria — Fechamento — ${mesLabel(mes)}`;
        ws.getCell('A1').font = { bold: true, size: 14 };
        ws.getRow(1).height = 24;
        ws.addRow([]);
        const head = ws.addRow(['Data', 'Quantidade', 'Valor (R$)', 'Observação']);
        head.eachCell(c => {
            c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB45309' } };
            c.alignment = { vertical: 'middle', horizontal: 'center' };
        });
        const ordenadas = linhas.slice().sort((a, b) => String(a.data || '9999').localeCompare(String(b.data || '9999')));
        ordenadas.forEach(l => {
            const obsTxt = l.avulsa && l.observacao
                ? `[Avulsa] ${l.observacao}`
                : (l.observacao || '');
            const r = ws.addRow([fmtDataCurtaBR(l.data), l.quantidade, l.valor, obsTxt]);
            r.getCell(1).alignment = { horizontal: 'center' };
            r.getCell(2).alignment = { horizontal: 'center' };
            r.getCell(3).numFmt = '"R$" #,##0.00';
            r.getCell(4).alignment = { wrapText: true, vertical: 'top' };
        });
        const t = totaisLinhas(linhas);
        const tr = ws.addRow([`TOTAL — ${linhas.length} item(ns)`, t.qtd, t.valor, '']);
        tr.font = { bold: true };
        tr.getCell(2).alignment = { horizontal: 'center' };
        tr.getCell(3).numFmt = '"R$" #,##0.00';
        tr.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } }; });
        if (pagto) {
            ws.addRow([]);
            const h = ws.addRow(['Dados para pagamento']);
            h.font = { bold: true };
            ws.addRow(['Prazo de pagamento', 'Deve ser pago até o 5º (quinto) dia útil do mês']);
            ws.addRow(['Favorecido', pagto.favorecido || '']);
            ws.addRow(['CPF', pagto.cpf || '']);
            ws.addRow(['Chave PIX (celular)', pagto.pix || '']);
        }
        ws.views = [{ state: 'frozen', ySplit: 3 }];
        return Buffer.from(await wb.xlsx.writeBuffer());
    }

    // ── E-mail padrão do sistema (logo no topo) ─────────────────────────────────
    const LOGO_PATH = path.join(__dirname, '..', 'frontend', 'assets', 'logo-header.png');
    function emailShell(titulo, corpoHtml) {
        return `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #ddd;border-radius:8px;overflow:hidden;">
            <div style="text-align:center;background:#fff;border-bottom:1px solid #eee;">
                <img src="cid:empresa-logo" alt="América Rental" style="width:100%;max-width:600px;height:auto;display:block;">
            </div>
            <div style="padding:24px;">
                <h2 style="color:#b45309;text-align:center;margin-top:0;">${esc(titulo)}</h2>
                ${corpoHtml}
                <p style="font-size:12px;color:#999;text-align:center;margin-top:24px;"><i>Mensagem enviada pelo Sistema América Rental.</i></p>
            </div>
        </div>`;
    }
    const logoAttachment = () => ({ filename: 'logo-header.png', path: LOGO_PATH, cid: 'empresa-logo' });
    const paragrafos = txt => String(txt || '').split(/\n{2,}/).map(p => `<p style="margin:0 0 12px;line-height:1.5;color:#334155;">${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
    const caixaResumo = (linhas, titulo) => `<div style="background:#fffbeb;padding:16px;border-radius:8px;margin:16px 0;border-left:4px solid #b45309;">${
        titulo ? `<p style="margin:0 0 8px;font-weight:bold;color:#92400e;">${esc(titulo)}</p>` : ''}${
        linhas.map(([k, v]) => `<p style="margin:4px 0;"><strong>${esc(k)}:</strong> ${esc(v)}</p>`).join('')}</div>`;

    // ── Serialização de um fechamento para o frontend ──────────────────────────
    function paraCliente(row, feriadosExcluidos) {
        if (!row) return null;
        let linhas = [];
        try { linhas = JSON.parse(row.linhas_json || '[]'); } catch (e) { linhas = []; }
        linhas = linhas.map(l => ({
            data: l.data || '',
            quantidade: Number(l.quantidade) || 0,
            valor: round2(Number(l.valor) || 0),
            observacao: String(l.observacao || ''),
            avulsa: !!l.avulsa
        }));
        const t = totaisLinhas(linhas);
        const calcFer = feriadosExcluidos || gerarDiasUteisMesPadaria(row.mes_ref).feriadosExcluidos;
        return {
            id: row.id,
            mes_ref: row.mes_ref,
            linhas,
            feriados_excluidos: calcFer,
            qtd_total: t.qtd,
            valor_total: t.valor,
            observacao_geral: row.observacao_geral || '',
            criado_por: row.criado_por,
            criado_em: row.criado_em,
            atualizado_em: row.atualizado_em,
            enviado_em: row.enviado_em,
            enviado_por: row.enviado_por,
            email_destino: row.email_destino,
            enviado_valor: row.enviado_valor,
            alterado_apos_envio: row.enviado_em ? Math.round((row.enviado_valor || 0) * 100) !== Math.round(t.valor * 100) : false
        };
    }
    const cfgParaCliente = cfg => ({
        email_financeiro: cfg.padaria_email_financeiro,
        favorecido: cfg.padaria_pagto_favorecido,
        cpf: cfg.padaria_pagto_cpf,
        pix: cfg.padaria_pagto_pix
    });

    // ── Rotas ───────────────────────────────────────────────────────────────────
    app.get('/api/padaria/config', guard, async (req, res) => {
        try { res.json(cfgParaCliente(await getConfig())); }
        catch (e) { res.status(500).json({ error: e.message }); }
    });
    app.put('/api/padaria/config', guard, async (req, res) => {
        try {
            const b = req.body || {};
            if (b.email_financeiro !== undefined) {
                if (!parseEmails(b.email_financeiro).ok) return res.status(400).json({ error: 'E-mail do financeiro inválido.' });
                await setConfig('padaria_email_financeiro', String(b.email_financeiro).trim());
            }
            if (b.favorecido !== undefined) await setConfig('padaria_pagto_favorecido', String(b.favorecido).trim().slice(0, 200));
            if (b.cpf !== undefined) await setConfig('padaria_pagto_cpf', String(b.cpf).trim().slice(0, 40));
            if (b.pix !== undefined) await setConfig('padaria_pagto_pix', String(b.pix).trim().slice(0, 120));
            res.json({ success: true });
        } catch (e) { res.status(500).json({ error: e.message }); }
    });

    // Fechamento do mês (gera automaticamente os dias úteis Seg–Sex sem feriados quando ainda não existir no mês)
    app.get('/api/padaria/fechamento', guard, async (req, res) => {
        try {
            const mes = mesValido(req.query.mes) ? req.query.mes : isoHoje().slice(0, 7);
            let row = await dbGet('SELECT id, mes_ref, linhas_json, qtd_total, valor_total, valor_total_escrito, observacao_geral, r2_key, imagem_base64, nome_arquivo, criado_por, criado_em, atualizado_em, enviado_em, enviado_por, email_destino, enviado_valor FROM padaria_fechamentos WHERE mes_ref = ?', [mes]);
            const { linhas: linhasGeradas, feriadosExcluidos } = gerarDiasUteisMesPadaria(mes);

            if (!row) {
                const t = totaisLinhas(linhasGeradas);
                await dbRun(
                    `INSERT OR IGNORE INTO padaria_fechamentos (mes_ref, linhas_json, qtd_total, valor_total, criado_por)
                     VALUES (?, ?, ?, ?, ?)`,
                    [mes, JSON.stringify(linhasGeradas), t.qtd, t.valor, usuarioReq(req)]
                );
                row = await dbGet('SELECT id, mes_ref, linhas_json, qtd_total, valor_total, valor_total_escrito, observacao_geral, r2_key, imagem_base64, nome_arquivo, criado_por, criado_em, atualizado_em, enviado_em, enviado_por, email_destino, enviado_valor FROM padaria_fechamentos WHERE mes_ref = ?', [mes]);
            }

            res.json({ mes, fechamento: paraCliente(row, feriadosExcluidos), config: cfgParaCliente(await getConfig()) });
        } catch (e) {
            console.error('[PADARIA] GET fechamento:', e);
            res.status(500).json({ error: e.message });
        }
    });

    // Restaurar / regerar os dias úteis padrão do mês (Seg–Sex, excluindo sábados, domingos e feriados)
    app.post('/api/padaria/gerar-mes', guard, async (req, res) => {
        try {
            const mes = mesValido(req.body && req.body.mes) ? req.body.mes : isoHoje().slice(0, 7);
            const { linhas, feriadosExcluidos } = gerarDiasUteisMesPadaria(mes);
            const t = totaisLinhas(linhas);
            const existente = await dbGet('SELECT id FROM padaria_fechamentos WHERE mes_ref = ?', [mes]);
            if (existente) {
                await dbRun(
                    `UPDATE padaria_fechamentos
                     SET linhas_json = ?, qtd_total = ?, valor_total = ?, criado_por = ?, atualizado_em = CURRENT_TIMESTAMP,
                         enviado_em = NULL, enviado_por = NULL, email_destino = NULL, enviado_valor = NULL
                     WHERE id = ?`,
                    [JSON.stringify(linhas), t.qtd, t.valor, usuarioReq(req), existente.id]
                );
            } else {
                await dbRun(
                    `INSERT INTO padaria_fechamentos (mes_ref, linhas_json, qtd_total, valor_total, criado_por)
                     VALUES (?, ?, ?, ?, ?)`,
                    [mes, JSON.stringify(linhas), t.qtd, t.valor, usuarioReq(req)]
                );
            }
            const row = await dbGet('SELECT * FROM padaria_fechamentos WHERE mes_ref = ?', [mes]);
            res.json({ success: true, mes, fechamento: paraCliente(row, feriadosExcluidos) });
        } catch (e) {
            console.error('[PADARIA] Erro ao gerar dias úteis do mês:', e);
            res.status(500).json({ error: e.message });
        }
    });

    // Salvar edição das linhas
    app.put('/api/padaria/fechamento/:id', guard, async (req, res) => {
        try {
            const row = await dbGet('SELECT id, mes_ref FROM padaria_fechamentos WHERE id = ?', [req.params.id]);
            if (!row) return res.status(404).json({ error: 'Fechamento não encontrado.' });
            const linhas = sanitizarLinhas(req.body && req.body.linhas, row.mes_ref);
            const t = totaisLinhas(linhas);
            await dbRun('UPDATE padaria_fechamentos SET linhas_json = ?, qtd_total = ?, valor_total = ?, atualizado_em = CURRENT_TIMESTAMP WHERE id = ?',
                [JSON.stringify(linhas), t.qtd, t.valor, row.id]);
            res.json({ success: true, qtd_total: t.qtd, valor_total: t.valor, linhas });
        } catch (e) { res.status(400).json({ error: e.message }); }
    });

    // Remover fechamento no banco (mantendo eventuais arquivos antigos intactos no R2)
    app.delete('/api/padaria/fechamento/:id', guard, async (req, res) => {
        try {
            const row = await dbGet('SELECT id FROM padaria_fechamentos WHERE id = ?', [req.params.id]);
            if (!row) return res.status(404).json({ error: 'Fechamento não encontrado.' });
            await dbRun('DELETE FROM padaria_fechamentos WHERE id = ?', [row.id]);
            res.json({ success: true });
        } catch (e) { res.status(500).json({ error: e.message }); }
    });

    // Imagem anexada legada (stream privado para registros antigos)
    app.get('/api/padaria/fechamento/:id/imagem', guard, async (req, res) => {
        try {
            const row = await dbGet('SELECT r2_key, imagem_base64, mime, nome_arquivo FROM padaria_fechamentos WHERE id = ?', [req.params.id]);
            if (!row) return res.status(404).json({ error: 'Fechamento não encontrado.' });
            let buf;
            if (row.r2_key && r2Pronto()) buf = await r2Baixar(row.r2_key);
            else if (row.imagem_base64) buf = Buffer.from(row.imagem_base64, 'base64');
            else return res.status(404).json({ error: 'Imagem não encontrada.' });
            res.setHeader('Content-Type', row.mime || 'image/jpeg');
            res.setHeader('Content-Disposition', `inline; filename="${row.nome_arquivo || 'Padaria.jpg'}"`);
            res.send(buf);
        } catch (e) { res.status(500).json({ error: e.message }); }
    });

    // Planilha (download)
    app.get('/api/padaria/fechamento/:id/planilha', guard, async (req, res) => {
        try {
            const row = await dbGet('SELECT mes_ref, linhas_json FROM padaria_fechamentos WHERE id = ?', [req.params.id]);
            if (!row) return res.status(404).json({ error: 'Fechamento não encontrado.' });
            const cfg = await getConfig();
            const buf = await gerarPlanilhaBuffer(row.mes_ref, JSON.parse(row.linhas_json || '[]'),
                { favorecido: cfg.padaria_pagto_favorecido, cpf: cfg.padaria_pagto_cpf, pix: cfg.padaria_pagto_pix });
            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            res.setHeader('Content-Disposition', `attachment; filename="Padaria_${row.mes_ref}.xlsx"`);
            res.send(buf);
        } catch (e) { res.status(500).json({ error: e.message }); }
    });

    // Enviar ao financeiro (planilha em anexo + dados para pagamento e prazo até o 5º dia útil do mês)
    app.post('/api/padaria/fechamento/:id/enviar', guard, async (req, res) => {
        try {
            const row = await dbGet('SELECT * FROM padaria_fechamentos WHERE id = ?', [req.params.id]);
            if (!row) return res.status(404).json({ error: 'Fechamento não encontrado.' });
            const b = req.body || {};
            const em = parseEmails(b.email_destino);
            if (!em.ok) return res.status(400).json({ error: 'E-mail do financeiro inválido.' });

            const linhas = sanitizarLinhas(JSON.parse(row.linhas_json || '[]'), row.mes_ref);
            if (!linhas.length) return res.status(400).json({ error: 'O fechamento não possui linhas.' });
            const t = totaisLinhas(linhas);
            if (t.valor <= 0) return res.status(400).json({ error: 'O valor total do fechamento é zero.' });

            const cfg = await getConfig();
            const pagto = {
                favorecido: String(b.favorecido !== undefined ? b.favorecido : cfg.padaria_pagto_favorecido).trim(),
                cpf: String(b.cpf !== undefined ? b.cpf : cfg.padaria_pagto_cpf).trim(),
                pix: String(b.pix !== undefined ? b.pix : cfg.padaria_pagto_pix).trim()
            };
            const mes = row.mes_ref;
            const nomeArq = `Padaria_${mes}.xlsx`;
            const buf = await gerarPlanilhaBuffer(mes, linhas, pagto);
            const assunto = String(b.assunto || '').trim() || `Padaria — Fechamento para pagamento — ${mesLabel(mes)}`;
            const mensagem = String(b.mensagem || '').trim()
                || `Prezados,\n\nSegue em anexo a planilha de fechamento da padaria referente a ${mesLabel(mes)}, para pagamento.\n\nImportante: O pagamento deve ser realizado até o 5º (quinto) dia útil do mês.\n\nAbaixo seguem o valor total e os dados para pagamento.\n\nAtenciosamente,\nRH — América Rental`;

            const avisoPrazoHtml = `<div style="background:#fef2f2;border:1px solid #fecaca;border-left:4px solid #dc2626;padding:12px 16px;border-radius:8px;margin:16px 0;color:#991b1b;font-size:14px;">
                <strong>Prazo de pagamento:</strong> Deve ser pago até o <strong>5º (quinto) dia útil do mês</strong>.
            </div>`;

            const html = emailShell('Padaria — Fechamento para Pagamento', paragrafos(mensagem)
                + avisoPrazoHtml
                + caixaResumo([
                    ['Mês de referência', mesLabel(mes)],
                    ['Lançamentos', String(linhas.length)],
                    ['Quantidade total', String(t.qtd)],
                    ['Valor total', brl(t.valor)]
                ], 'Resumo do fechamento')
                + caixaResumo([
                    ['Prazo de pagamento', 'Até o 5º (quinto) dia útil do mês'],
                    ['Favorecido', pagto.favorecido || '-'],
                    ['CPF', pagto.cpf || '-'],
                    ['Chave PIX (celular)', pagto.pix || '-']
                ], 'Dados para pagamento'));

            await sendMailHelper({
                to: em.lista.join(', '),
                subject: assunto,
                html,
                attachments: [logoAttachment(), { filename: nomeArq, content: buf, contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }]
            });

            await dbRun('UPDATE padaria_fechamentos SET enviado_em = CURRENT_TIMESTAMP, enviado_por = ?, email_destino = ?, enviado_valor = ? WHERE id = ?',
                [usuarioReq(req), em.lista.join(', '), t.valor, row.id]);
            if (b.salvar_padrao) {
                await setConfig('padaria_email_financeiro', em.lista.join(', '));
                await setConfig('padaria_pagto_favorecido', pagto.favorecido);
                await setConfig('padaria_pagto_cpf', pagto.cpf);
                await setConfig('padaria_pagto_pix', pagto.pix);
            }
            res.json({ success: true, valor_total: t.valor });
        } catch (e) {
            console.error('[PADARIA] Erro ao enviar ao financeiro:', e);
            res.status(500).json({ error: 'Falha ao enviar e-mail: ' + e.message });
        }
    });

    console.log('[PADARIA] Rotas registradas com sucesso.');
};

module.exports.gerarDiasUteisMesPadaria = gerarDiasUteisMesPadaria;
module.exports.sanitizarLinhas = sanitizarLinhas;
