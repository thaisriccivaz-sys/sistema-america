// ═══════════════════════════════════════════════════════════════════════════════
// UTILITÁRIO DE INTEGRAÇÃO CRM ABIL (HighLevel / LeadConnector API v2)
// - Busca Contato por WhatsApp/Telefone ou E-mail e localiza Oportunidade Aberta
// - Preenche Valor nativo (monetaryValue), Nº da Proposta, Link da Proposta,
//   Nº do Contrato e Nº da OS na Oportunidade da Abil
// - Dispara envio do link da proposta ao cliente (Workflow via Tag, Inbound Webhook
//   ou Mensagem Direta via API de Conversas)
// ═══════════════════════════════════════════════════════════════════════════════
"use strict";

const ABIL_API_BASE = 'https://services.leadconnectorhq.com';
const ABIL_API_VERSION = '2021-07-28';
const DEFAULT_LOCATION_ID = 'jKMV7vDm5W16rbEry9H3';

// Compatibilidade obrigatória com objeto `db` do SQLite ou funções promisificadas
function _wrapDb(dbOrFn, secondFn) {
    if (dbOrFn && typeof dbOrFn === 'object' && typeof dbOrFn.all === 'function') {
        const db = dbOrFn;
        const dbAll = (sql, params = []) => new Promise((resolve, reject) => {
            db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows || []));
        });
        const dbGet = (sql, params = []) => new Promise((resolve, reject) => {
            db.get(sql, params, (err, row) => err ? reject(err) : resolve(row || null));
        });
        const dbRun = (sql, params = []) => new Promise((resolve, reject) => {
            db.run(sql, params, function (err) {
                err ? reject(err) : resolve({ lastID: this.lastID, changes: this.changes });
            });
        });
        return { dbAll, dbGet, dbRun };
    }
    if (typeof dbOrFn === 'function') {
        const dbAll = dbOrFn;
        const dbRun = typeof secondFn === 'function' ? secondFn : async () => ({ lastID: 0, changes: 0 });
        const dbGet = async (sql, params = []) => {
            const rows = await dbAll(sql, params);
            return Array.isArray(rows) ? (rows[0] || null) : (rows || null);
        };
        return { dbAll, dbGet, dbRun };
    }
    throw new Error('[ABIL-CRM] Instância de banco de dados inválida em _wrapDb.');
}

function limparPrefixoEmojiCliente(nome) {
    return String(nome || '').replace(/^(?:💎|🥇|🥈|🥉|\s)+/u, '').trim();
}

function normalizarTextoComparacao(str) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function agoraBrSql() {
    return new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19);
}

function obterNumeroExibicaoProposta(prop) {
    if (!prop) return '';
    const ehPlural = String(prop.origem_tela || '').trim().toLowerCase() === 'propostas';
    const bruto = ehPlural
        ? (String(prop.numero_propostas_tela || '').trim() || String(prop.codigo || prop.id || '').trim())
        : String(prop.codigo || prop.id || '').trim();
    return /^\d+$/.test(bruto) ? bruto.padStart(2, '0') : bruto;
}

function sanitizarTokenAbil(raw) {
    let s = String(raw || '').trim();
    if (!s) return '';
    // Remove aspas simples/duplas acidentais ao redor do valor colado
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
        s = s.slice(1, -1).trim();
    }
    // Remove prefixo Bearer duplicado caso tenha sido colado junto
    s = s.replace(/^Bearer\s+/i, '').trim();
    return s;
}

function ehIdCurtoNaoTokenAbil(tok) {
    const s = sanitizarTokenAbil(tok);
    if (!s) return false;
    if (/^pit[-_]/i.test(s) || s.startsWith('eyJ')) return false;
    // IDs de Custom Field / Location na Abil têm ~20 caracteres alfanuméricos
    return s.length < 28;
}

async function inicializarTabelasAbil(dbOrFn, secondFn) {
    const { dbGet, dbRun } = _wrapDb(dbOrFn, secondFn);
    await dbRun(`
        CREATE TABLE IF NOT EXISTS config_integracao_abil (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            api_token TEXT,
            location_id TEXT DEFAULT 'jKMV7vDm5W16rbEry9H3',
            field_id_numero_proposta TEXT,
            field_id_link_proposta TEXT,
            field_id_numero_contrato TEXT,
            field_id_numero_os TEXT,
            modo_disparo TEXT DEFAULT 'tag_workflow',
            tag_envio_proposta TEXT DEFAULT 'enviar-proposta',
            inbound_webhook_url TEXT,
            canal_mensagem_direta TEXT DEFAULT 'WhatsApp',
            mensagem_direta_template TEXT,
            atualizado_em TEXT,
            atualizado_por TEXT
        )
    `);

    await dbRun(
        `INSERT OR IGNORE INTO config_integracao_abil (
            id, location_id, modo_disparo, tag_envio_proposta, canal_mensagem_direta, mensagem_direta_template
        ) VALUES (
            1, ?, 'tag_workflow', 'enviar-proposta', 'WhatsApp',
            'Olá {{contato_nome}}, segue o link da sua Proposta Nº {{numero_proposta}} da América Rental: {{link_proposta}}'
        )`,
        [process.env.ABIL_LOCATION_ID || DEFAULT_LOCATION_ID]
    );

    // Limpa automaticamente do banco caso algum ID curto de campo personalizado (ex.: gT9q9c...5WjC) tenha sido salvo no campo api_token
    const cfgRow = await dbGet('SELECT api_token FROM config_integracao_abil WHERE id = 1').catch(() => null);
    if (cfgRow && cfgRow.api_token && ehIdCurtoNaoTokenAbil(cfgRow.api_token)) {
        await dbRun(`UPDATE config_integracao_abil SET api_token = '' WHERE id = 1`).catch(() => {});
    }

    const colsConfigAbil = [
        'contact_field_id_url_pdf TEXT',
        'contact_field_key_url_pdf TEXT',
        'contact_field_id_mensagem_proposta TEXT',
        'contact_field_key_mensagem_proposta TEXT'
    ];
    for (const colCfg of colsConfigAbil) {
        await dbRun(`ALTER TABLE config_integracao_abil ADD COLUMN ${colCfg}`).catch(() => {});
    }

    const colsPropostas = [
        'abil_contact_id TEXT',
        'abil_opportunity_id TEXT',
        'abil_opportunity_nome TEXT',
        'abil_enviado_em TEXT',
        'abil_ultimo_sync_em TEXT',
        'abil_ultimo_erro TEXT',
        'pdf_enviado_r2_key TEXT',
        'pdf_enviado_nome TEXT'
    ];
    for (const colDef of colsPropostas) {
        await dbRun(`ALTER TABLE propostas ADD COLUMN ${colDef}`).catch(() => {});
    }

    // Cria automaticamente os 2 campos personalizados do Contato e a etiqueta "enviar-proposta" na Abil assim que o servidor iniciar
    if (!inicializarTabelasAbil._autoSetupContatoDisparado) {
        inicializarTabelasAbil._autoSetupContatoDisparado = true;
        setImmediate(() => {
            garantirCamposETagWorkflowContatoAbil(dbOrFn, secondFn).catch((errAuto) => {
                if (errAuto && errAuto.codigo !== 'ABIL_SEM_TOKEN') {
                    console.warn('[ABIL-CRM] Aviso no auto-setup de campos de Contato:', errAuto.message);
                }
            });
        });
    }
}

async function obterConfigAbil(dbOrFn, secondFn) {
    const { dbGet } = _wrapDb(dbOrFn, secondFn);
    const row = await dbGet('SELECT * FROM config_integracao_abil WHERE id = 1').catch(() => null);
    const envToken = sanitizarTokenAbil(
        process.env.ABIL_API_TOKEN ||
        process.env.ABIL_TOKEN ||
        process.env.ABIL_PRIVATE_TOKEN ||
        ''
    );
    const dbTokenRaw = sanitizarTokenAbil((row && row.api_token) || '');
    const dbToken = ehIdCurtoNaoTokenAbil(dbTokenRaw) ? '' : dbTokenRaw;
    const envLoc = String(process.env.ABIL_LOCATION_ID || '').trim();

    // Prioridade máxima para o ABIL_API_TOKEN configurado com segurança no Environment do Render
    const apiToken = envToken || dbToken;
    const origemToken = envToken ? 'render_env' : (dbToken ? 'banco_tela' : 'nenhum');
    const locationId = String((row && row.location_id) || envLoc || DEFAULT_LOCATION_ID).trim();

    return {
        api_token: apiToken,
        possui_token: Boolean(apiToken),
        origem_token: origemToken,
        possui_env_token: Boolean(envToken),
        possui_db_token: Boolean(dbTokenRaw),
        token_mascarado: apiToken
            ? (apiToken.length > 10 ? `${apiToken.slice(0, 6)}...${apiToken.slice(-4)}` : '********')
            : '',
        location_id: locationId,
        field_id_numero_proposta: String((row && row.field_id_numero_proposta) || process.env.ABIL_FIELD_NUMERO_PROPOSTA || '').trim(),
        field_id_link_proposta: String((row && row.field_id_link_proposta) || process.env.ABIL_FIELD_LINK_PROPOSTA || '').trim(),
        field_id_numero_contrato: String((row && row.field_id_numero_contrato) || process.env.ABIL_FIELD_NUMERO_CONTRATO || '').trim(),
        field_id_numero_os: String((row && row.field_id_numero_os) || process.env.ABIL_FIELD_NUMERO_OS || '').trim(),
        contact_field_id_url_pdf: String((row && row.contact_field_id_url_pdf) || '').trim(),
        contact_field_key_url_pdf: String((row && row.contact_field_key_url_pdf) || 'contact.url_pdf_proposta_erp').trim(),
        contact_field_id_mensagem_proposta: String((row && row.contact_field_id_mensagem_proposta) || '').trim(),
        contact_field_key_mensagem_proposta: String((row && row.contact_field_key_mensagem_proposta) || 'contact.mensagem_proposta_erp').trim(),
        modo_disparo: String((row && row.modo_disparo) || 'tag_workflow').trim(),
        tag_envio_proposta: String((row && row.tag_envio_proposta) ?? 'enviar-proposta').trim(),
        inbound_webhook_url: String((row && row.inbound_webhook_url) || process.env.ABIL_INBOUND_WEBHOOK_URL || '').trim(),
        canal_mensagem_direta: String((row && row.canal_mensagem_direta) || 'WhatsApp').trim(),
        mensagem_direta_template: String(
            (row && row.mensagem_direta_template) ||
            'Olá {{contato_nome}}, segue o link da sua Proposta Nº {{numero_proposta}} da América Rental: {{link_proposta}}'
        ).trim(),
        atualizado_em: (row && row.atualizado_em) || '',
        atualizado_por: (row && row.atualizado_por) || ''
    };
}

async function salvarConfigAbil(dbOrFn, payload, autorNome = 'Administrador') {
    const { dbGet, dbRun } = _wrapDb(dbOrFn);
    await inicializarTabelasAbil(dbOrFn);
    const atual = await dbGet('SELECT * FROM config_integracao_abil WHERE id = 1');

    let novoToken = atual ? sanitizarTokenAbil(atual.api_token || '') : '';
    if (ehIdCurtoNaoTokenAbil(novoToken)) novoToken = '';

    if (payload && payload.limpar_token === true) {
        novoToken = '';
    } else if (payload && payload.api_token !== undefined) {
        const tReq = sanitizarTokenAbil(payload.api_token || '');
        if (tReq && !tReq.includes('...')) {
            if (ehIdCurtoNaoTokenAbil(tReq)) {
                throw new Error('O código informado parece ser um ID de Campo Personalizado (~20 caracteres) e não um Token de API da Abil (que começa com "pit-..."). Cole os IDs dos campos nos quadros abaixo.');
            }
            novoToken = tReq;
        }
    }

    const locationId = String((payload && payload.location_id) ?? (atual && atual.location_id) ?? DEFAULT_LOCATION_ID).trim() || DEFAULT_LOCATION_ID;
    const fProp = String((payload && payload.field_id_numero_proposta) ?? (atual && atual.field_id_numero_proposta) ?? '').trim();
    const fLink = String((payload && payload.field_id_link_proposta) ?? (atual && atual.field_id_link_proposta) ?? '').trim();
    const fCtr = String((payload && payload.field_id_numero_contrato) ?? (atual && atual.field_id_numero_contrato) ?? '').trim();
    const fOs = String((payload && payload.field_id_numero_os) ?? (atual && atual.field_id_numero_os) ?? '').trim();
    const modo = String((payload && payload.modo_disparo) ?? (atual && atual.modo_disparo) ?? 'tag_workflow').trim() || 'tag_workflow';
    const tagEnv = String((payload && payload.tag_envio_proposta) ?? (atual && atual.tag_envio_proposta) ?? 'enviar-proposta').trim();
    const hookUrl = String((payload && payload.inbound_webhook_url) ?? (atual && atual.inbound_webhook_url) ?? '').trim();
    const canalMsg = String((payload && payload.canal_mensagem_direta) ?? (atual && atual.canal_mensagem_direta) ?? 'WhatsApp').trim() || 'WhatsApp';
    const tplMsg = String(
        (payload && payload.mensagem_direta_template) ??
        (atual && atual.mensagem_direta_template) ??
        'Olá {{contato_nome}}, segue o link da sua Proposta Nº {{numero_proposta}} da América Rental: {{link_proposta}}'
    ).trim();
    const agora = agoraBrSql();

    await dbRun(
        `UPDATE config_integracao_abil
         SET api_token = ?,
             location_id = ?,
             field_id_numero_proposta = ?,
             field_id_link_proposta = ?,
             field_id_numero_contrato = ?,
             field_id_numero_os = ?,
             modo_disparo = ?,
             tag_envio_proposta = ?,
             inbound_webhook_url = ?,
             canal_mensagem_direta = ?,
             mensagem_direta_template = ?,
             atualizado_em = ?,
             atualizado_por = ?
         WHERE id = 1`,
        [novoToken, locationId, fProp, fLink, fCtr, fOs, modo, tagEnv, hookUrl, canalMsg, tplMsg, agora, autorNome]
    );

    return obterConfigAbil(dbOrFn);
}

async function requisitarAbilApi(cfg, method, pathOrUrl, bodyObj = undefined, extraHeaders = {}) {
    const token = String((cfg && cfg.api_token) || '').trim();
    if (!token) {
        const err = new Error('Integração Abil ainda não configurada: informe o Token de Integração Privada da Abil.');
        err.codigo = 'ABIL_SEM_TOKEN';
        throw err;
    }

    const url = pathOrUrl.startsWith('http')
        ? pathOrUrl
        : `${ABIL_API_BASE}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;

    const headers = Object.assign({
        'Authorization': `Bearer ${token}`,
        'Version': ABIL_API_VERSION,
        'Accept': 'application/json'
    }, extraHeaders);

    let bodyStr = undefined;
    if (bodyObj !== undefined && bodyObj !== null) {
        headers['Content-Type'] = 'application/json';
        bodyStr = JSON.stringify(bodyObj);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 22000);
    let resp;
    let rawText = '';
    try {
        resp = await fetch(url, {
            method,
            headers,
            body: bodyStr,
            signal: controller.signal
        });
        rawText = await resp.text();
    } catch (netErr) {
        clearTimeout(timer);
        const ehTimeout = netErr && netErr.name === 'AbortError';
        throw new Error(ehTimeout
            ? 'Tempo limite excedido ao comunicar com a API da Abil. Tente novamente.'
            : `Falha de conexão com a API da Abil: ${netErr.message || netErr}`);
    }
    clearTimeout(timer);

    let json = null;
    try { json = rawText ? JSON.parse(rawText) : {}; } catch (_) { json = { raw: rawText }; }

    if (!resp.ok) {
        const msgOrig = (json && (json.message || json.error || json.msg))
            ? (Array.isArray(json.message) ? json.message.join('; ') : String(json.message || json.error || json.msg))
            : `HTTP ${resp.status}`;
        if (resp.status === 401) {
            throw new Error(`Token da Abil inválido ou revogado (HTTP 401). Verifique o Token nas configurações da integração. Detalhe: ${msgOrig}`);
        }
        if (resp.status === 403) {
            throw new Error(`O Token da Abil não tem permissão para esta operação (HTTP 403). Habilite os escopos de Contatos e Oportunidades na Abil. Detalhe: ${msgOrig}`);
        }
        const err = new Error(`Erro retornado pela Abil (HTTP ${resp.status}): ${msgOrig}`);
        err.status = resp.status;
        err.detalhe_json = json;
        throw err;
    }

    return json || {};
}

function sugerirMapeamentoCamposPersonalizados(customFields = []) {
    const lista = Array.isArray(customFields) ? customFields : [];
    const sugerido = {
        field_id_numero_proposta: '',
        field_id_link_proposta: '',
        field_id_numero_contrato: '',
        field_id_numero_os: ''
    };

    for (const cf of lista) {
        if (!cf || !cf.id) continue;
        const nm = normalizarTextoComparacao(cf.name || '');
        const fk = normalizarTextoComparacao(String(cf.fieldKey || '').replace(/^opportunity\./i, ''));
        const alvo = `${nm} ${fk}`.trim();

        if (!sugerido.field_id_numero_proposta && (
            nm === 'numero da proposta' ||
            nm === 'numero proposta' ||
            nm === 'n da proposta' ||
            nm === 'num proposta' ||
            fk.includes('numero_da_proposta') ||
            (alvo.includes('numero') && alvo.includes('proposta') && !alvo.includes('link'))
        )) {
            sugerido.field_id_numero_proposta = String(cf.id);
            continue;
        }

        if (!sugerido.field_id_link_proposta && (
            nm === 'link da proposta' ||
            nm === 'link proposta' ||
            nm === 'url da proposta' ||
            (alvo.includes('link') && alvo.includes('proposta')) ||
            (alvo.includes('url') && alvo.includes('proposta'))
        )) {
            sugerido.field_id_link_proposta = String(cf.id);
            continue;
        }

        if (!sugerido.field_id_numero_contrato && (
            nm === 'numero do contrato' ||
            nm === 'numero contrato' ||
            nm === 'n do contrato' ||
            nm === 'num contrato' ||
            nm === 'contrato' ||
            (alvo.includes('numero') && alvo.includes('contrato'))
        )) {
            sugerido.field_id_numero_contrato = String(cf.id);
            continue;
        }

        if (!sugerido.field_id_numero_os && (
            nm === 'numero da os' ||
            nm === 'numero os' ||
            nm === 'n da os' ||
            nm === 'os' ||
            nm === 'ordem de servico' ||
            nm === 'numero ordem de servico' ||
            (alvo.includes('numero') && /\bos\b/.test(alvo)) ||
            alvo.includes('ordem de servico')
        )) {
            sugerido.field_id_numero_os = String(cf.id);
        }
    }

    return sugerido;
}

async function listarCamposPersonalizadosOportunidadeAbil(dbOrFn, tokenOverride = '', locationOverride = '') {
    const cfgBase = await obterConfigAbil(dbOrFn);
    const cfg = Object.assign({}, cfgBase);
    if (tokenOverride && !String(tokenOverride).includes('...')) {
        cfg.api_token = String(tokenOverride).trim();
    }
    if (locationOverride) {
        cfg.location_id = String(locationOverride).trim();
    }
    if (!cfg.location_id) {
        throw new Error('Informe o Location ID da conta na Abil.');
    }

    const resp = await requisitarAbilApi(
        cfg,
        'GET',
        `/locations/${encodeURIComponent(cfg.location_id)}/customFields?model=opportunity`
    );
    const rawArr = Array.isArray(resp.customFields)
        ? resp.customFields
        : (Array.isArray(resp.data) ? resp.data : []);

    const campos = rawArr
        .filter(c => c && c.id && (!c.model || String(c.model).toLowerCase() === 'opportunity'))
        .map(c => ({
            id: String(c.id),
            name: String(c.name || ''),
            fieldKey: String(c.fieldKey || ''),
            dataType: String(c.dataType || 'TEXT')
        }));

    const sugerido = sugerirMapeamentoCamposPersonalizados(campos);
    return {
        campos,
        sugerido,
        location_id: cfg.location_id
    };
}

async function criarCamposFaltantesOportunidadeAbil(dbOrFn, opcoes = {}, autorNome = 'Administrador') {
    const cfgBase = await obterConfigAbil(dbOrFn);
    const cfg = Object.assign({}, cfgBase);
    if (opcoes.api_token && !String(opcoes.api_token).includes('...')) {
        cfg.api_token = String(opcoes.api_token).trim();
    }
    if (opcoes.location_id) {
        cfg.location_id = String(opcoes.location_id).trim();
    }

    const descoberta = await listarCamposPersonalizadosOportunidadeAbil(dbOrFn, cfg.api_token, cfg.location_id);
    const mapIds = {
        field_id_numero_proposta: cfg.field_id_numero_proposta || descoberta.sugerido.field_id_numero_proposta || '',
        field_id_link_proposta: cfg.field_id_link_proposta || descoberta.sugerido.field_id_link_proposta || '',
        field_id_numero_contrato: cfg.field_id_numero_contrato || descoberta.sugerido.field_id_numero_contrato || '',
        field_id_numero_os: cfg.field_id_numero_os || descoberta.sugerido.field_id_numero_os || ''
    };

    const definicoes = [
        { chave: 'field_id_numero_proposta', nome: 'Número da proposta' },
        { chave: 'field_id_link_proposta', nome: 'Link da proposta' },
        { chave: 'field_id_numero_contrato', nome: 'Número do contrato' },
        { chave: 'field_id_numero_os', nome: 'Número da OS' }
    ];

    const criados = [];
    for (const def of definicoes) {
        const idExistenteValido = mapIds[def.chave] && descoberta.campos.some(c => c.id === mapIds[def.chave]);
        if (idExistenteValido) continue;

        const respCreate = await requisitarAbilApi(
            cfg,
            'POST',
            `/locations/${encodeURIComponent(cfg.location_id)}/customFields`,
            {
                name: def.nome,
                dataType: 'TEXT',
                model: 'opportunity'
            }
        );
        const novoCampo = (respCreate && (respCreate.customField || respCreate.data || respCreate)) || {};
        if (novoCampo && novoCampo.id) {
            mapIds[def.chave] = String(novoCampo.id);
            criados.push({ chave: def.chave, id: String(novoCampo.id), name: def.nome });
        }
    }

    const cfgSalva = await salvarConfigAbil(
        dbOrFn,
        Object.assign({}, opcoes, mapIds, { location_id: cfg.location_id }),
        autorNome
    );
    await garantirCamposETagWorkflowContatoAbil(dbOrFn).catch(() => null);
    const cfgFinal = await obterConfigAbil(dbOrFn);
    const listaAtualizada = await listarCamposPersonalizadosOportunidadeAbil(dbOrFn, cfg.api_token, cfg.location_id);

    return {
        config: cfgFinal || cfgSalva,
        criados,
        campos: listaAtualizada.campos
    };
}

async function garantirCamposETagWorkflowContatoAbil(dbOrFn, secondFn) {
    const { dbRun } = _wrapDb(dbOrFn, secondFn);
    const cfg = await obterConfigAbil(dbOrFn, secondFn);
    if (!cfg.possui_token || !cfg.location_id) {
        const err = new Error('Token da Abil não configurado.');
        err.codigo = 'ABIL_SEM_TOKEN';
        throw err;
    }

    const resp = await requisitarAbilApi(
        cfg,
        'GET',
        `/locations/${encodeURIComponent(cfg.location_id)}/customFields?model=contact`
    );
    const rawArr = Array.isArray(resp.customFields)
        ? resp.customFields
        : (Array.isArray(resp.data) ? resp.data : []);
    const camposContato = rawArr.filter(c => c && c.id && (!c.model || String(c.model).toLowerCase() === 'contact'));

    const encontrarCampo = (idSalvo, nomeAlvo, keyFragment) => {
        if (idSalvo) {
            const porId = camposContato.find(c => String(c.id) === String(idSalvo));
            if (porId) return porId;
        }
        const alvoNorm = normalizarTextoComparacao(nomeAlvo);
        return camposContato.find(c => {
            const nm = normalizarTextoComparacao(c.name || '');
            const fk = normalizarTextoComparacao(String(c.fieldKey || '').replace(/^contact\./i, ''));
            return nm === alvoNorm || (keyFragment && fk === normalizarTextoComparacao(keyFragment));
        }) || null;
    };

    let campoUrlPdf = encontrarCampo(cfg.contact_field_id_url_pdf, 'URL PDF Proposta ERP', 'url_pdf_proposta_erp');
    if (!campoUrlPdf) {
        const rCreatePdf = await requisitarAbilApi(
            cfg,
            'POST',
            `/locations/${encodeURIComponent(cfg.location_id)}/customFields`,
            {
                name: 'URL PDF Proposta ERP',
                dataType: 'TEXT',
                model: 'contact'
            }
        );
        campoUrlPdf = (rCreatePdf && (rCreatePdf.customField || rCreatePdf.data || rCreatePdf)) || null;
        if (campoUrlPdf && campoUrlPdf.id) {
            console.log(`[ABIL-CRM] Campo personalizado de Contato criado: "URL PDF Proposta ERP" (${campoUrlPdf.id} · ${campoUrlPdf.fieldKey || ''})`);
        }
    }

    let campoMsgProp = encontrarCampo(cfg.contact_field_id_mensagem_proposta, 'Mensagem Proposta ERP', 'mensagem_proposta_erp');
    if (!campoMsgProp) {
        const rCreateMsg = await requisitarAbilApi(
            cfg,
            'POST',
            `/locations/${encodeURIComponent(cfg.location_id)}/customFields`,
            {
                name: 'Mensagem Proposta ERP',
                dataType: 'LARGE_TEXT',
                model: 'contact'
            }
        );
        campoMsgProp = (rCreateMsg && (rCreateMsg.customField || rCreateMsg.data || rCreateMsg)) || null;
        if (campoMsgProp && campoMsgProp.id) {
            console.log(`[ABIL-CRM] Campo personalizado de Contato criado: "Mensagem Proposta ERP" (${campoMsgProp.id} · ${campoMsgProp.fieldKey || ''})`);
        }
    }

    const idPdf = campoUrlPdf && campoUrlPdf.id ? String(campoUrlPdf.id) : cfg.contact_field_id_url_pdf;
    const keyPdf = campoUrlPdf && campoUrlPdf.fieldKey ? String(campoUrlPdf.fieldKey) : (cfg.contact_field_key_url_pdf || 'contact.url_pdf_proposta_erp');
    const idMsg = campoMsgProp && campoMsgProp.id ? String(campoMsgProp.id) : cfg.contact_field_id_mensagem_proposta;
    const keyMsg = campoMsgProp && campoMsgProp.fieldKey ? String(campoMsgProp.fieldKey) : (cfg.contact_field_key_mensagem_proposta || 'contact.mensagem_proposta_erp');

    if (idPdf || idMsg) {
        await dbRun(
            `UPDATE config_integracao_abil
             SET contact_field_id_url_pdf = ?,
                 contact_field_key_url_pdf = ?,
                 contact_field_id_mensagem_proposta = ?,
                 contact_field_key_mensagem_proposta = ?
             WHERE id = 1`,
            [idPdf || '', keyPdf, idMsg || '', keyMsg]
        ).catch(() => {});
    }

    // Garante também que a etiqueta "enviar-proposta" já exista na lista de Tags da Abil para seleção fácil no Workflow
    const tagNome = String(cfg.tag_envio_proposta || 'enviar-proposta').trim();
    if (tagNome) {
        await requisitarAbilApi(
            cfg,
            'POST',
            `/locations/${encodeURIComponent(cfg.location_id)}/tags`,
            { name: tagNome }
        ).catch(() => {});
    }

    return {
        contact_field_id_url_pdf: idPdf || '',
        contact_field_key_url_pdf: keyPdf,
        contact_field_id_mensagem_proposta: idMsg || '',
        contact_field_key_mensagem_proposta: keyMsg
    };
}

async function atualizarCamposPropostaNoContatoAbil(cfg, contactId, { urlPdf, mensagem }) {
    const cid = String(contactId || '').trim();
    if (!cid) return null;
    const idPdf = String(cfg.contact_field_id_url_pdf || '').trim();
    const idMsg = String(cfg.contact_field_id_mensagem_proposta || '').trim();
    if (!idPdf && !idMsg) return null;

    const montarPayload = (propName) => {
        const customFields = [];
        if (idPdf && urlPdf !== undefined) {
            customFields.push({ id: idPdf, [propName]: String(urlPdf || '') });
        }
        if (idMsg && mensagem !== undefined) {
            customFields.push({ id: idMsg, [propName]: String(mensagem || '') });
        }
        return { customFields };
    };

    try {
        return await requisitarAbilApi(cfg, 'PUT', `/contacts/${encodeURIComponent(cid)}`, montarPayload('fieldValue'));
    } catch (err1) {
        if (err1 && (err1.status === 400 || err1.status === 422)) {
            try {
                return await requisitarAbilApi(cfg, 'PUT', `/contacts/${encodeURIComponent(cid)}`, montarPayload('field_value'));
            } catch (_) {
                return await requisitarAbilApi(cfg, 'PUT', `/contacts/${encodeURIComponent(cid)}`, montarPayload('value'));
            }
        }
        throw err1;
    }
}

function extrairDigitosTelefone(tel) {
    let d = String(tel || '').replace(/\D+/g, '');
    if (!d) return '';
    if (d.startsWith('0055')) d = d.slice(4);
    else if (d.startsWith('55') && d.length >= 12) d = d.slice(2);
    if (d.startsWith('0') && d.length >= 11) d = d.slice(1);
    return d;
}

function gerarVariantesBuscaTelefone(tel) {
    const nac = extrairDigitosTelefone(tel);
    if (nac.length < 10) return [];
    const set = new Set();
    set.add(`+55${nac}`);
    set.add(`55${nac}`);
    set.add(nac);
    if (nac.length === 11 && nac[2] === '9') {
        const sem9 = nac.slice(0, 2) + nac.slice(3);
        set.add(`+55${sem9}`);
        set.add(sem9);
    } else if (nac.length === 10) {
        const com9 = nac.slice(0, 2) + '9' + nac.slice(2);
        set.add(`+55${com9}`);
        set.add(com9);
    }
    return Array.from(set);
}

function telefoneBateComContatoAbil(telProposta, telContatoAbil) {
    const a = extrairDigitosTelefone(telProposta);
    const b = extrairDigitosTelefone(telContatoAbil);
    if (a.length < 8 || b.length < 8) return false;
    if (a === b) return true;
    const dddA = a.slice(0, 2);
    const dddB = b.slice(0, 2);
    if (dddA !== dddB) return false;
    return a.slice(-8) === b.slice(-8);
}

async function resolverDadosContatoDaProposta(dbOrFn, prop) {
    const { dbGet, dbAll } = _wrapDb(dbOrFn);
    const clienteLimpo = limparPrefixoEmojiCliente(prop.cliente_nome || '');
    const contatoNome = String(prop.contato_nome || '').trim();

    let clienteRow = null;
    if (clienteLimpo) {
        const ehPlural = String(prop.origem_tela || '').trim().toLowerCase() === 'propostas';
        if (ehPlural) {
            clienteRow = await dbGet(
                `SELECT * FROM clientes
                 WHERE (UPPER(TRIM(nome_razao_social)) = UPPER(?) OR UPPER(TRIM(nome_fantasia)) = UPPER(?))
                 ORDER BY CASE WHEN LOWER(TRIM(COALESCE(origem_cadastro, ''))) = 'propostas' THEN 0 ELSE 1 END, id DESC
                 LIMIT 1`,
                [clienteLimpo, clienteLimpo]
            );
        } else {
            clienteRow = await dbGet(
                `SELECT * FROM clientes
                 WHERE (UPPER(TRIM(nome_razao_social)) = UPPER(?) OR UPPER(TRIM(nome_fantasia)) = UPPER(?))
                 ORDER BY id DESC
                 LIMIT 1`,
                [clienteLimpo, clienteLimpo]
            );
        }
    }

    let contatoRow = null;
    if (clienteRow && clienteRow.id && contatoNome) {
        const contatosTabela = await dbAll(
            'SELECT * FROM contatos WHERE cliente_id = ? AND COALESCE(inativo, 0) = 0 ORDER BY id DESC',
            [clienteRow.id]
        ).catch(() => []);
        let contatosJson = [];
        if (clienteRow.contatos) {
            try {
                const parsed = typeof clienteRow.contatos === 'string'
                    ? JSON.parse(clienteRow.contatos)
                    : clienteRow.contatos;
                if (Array.isArray(parsed)) {
                    contatosJson = parsed.filter(c => c && !Number(c.inativo));
                }
            } catch (_) {}
        }
        const contatosCli = [...contatosTabela, ...contatosJson];
        const alvoNorm = normalizarTextoComparacao(contatoNome);
        contatoRow = contatosCli.find(c => normalizarTextoComparacao(c.nome) === alvoNorm)
            || contatosCli.find(c => {
                const cn = normalizarTextoComparacao(c.nome);
                return cn && alvoNorm && (cn.includes(alvoNorm) || alvoNorm.includes(cn));
            })
            || null;
    }

    if (!contatoRow && contatoNome) {
        contatoRow = await dbGet(
            'SELECT * FROM contatos WHERE UPPER(TRIM(nome)) = UPPER(TRIM(?)) AND COALESCE(inativo, 0) = 0 ORDER BY id DESC LIMIT 1',
            [contatoNome]
        ).catch(() => null);
    }

    const whatsapp = String(
        (contatoRow && (contatoRow.whatsapp || contatoRow.celular || contatoRow.telefone)) ||
        (clienteRow && (clienteRow.whatsapp || clienteRow.celular || clienteRow.telefone)) ||
        ''
    ).trim();

    const email = String(
        (contatoRow && contatoRow.email) ||
        (clienteRow && clienteRow.email) ||
        ''
    ).trim();

    return {
        cliente_nome_limpo: clienteLimpo,
        contato_nome: contatoNome || (contatoRow && contatoRow.nome) || clienteLimpo,
        whatsapp,
        email,
        cliente_id: clienteRow ? clienteRow.id : null,
        contato_id: contatoRow ? contatoRow.id : null
    };
}

async function buscarContatosNaAbil(cfg, dadosContato) {
    const encontradosMap = new Map();
    const emailAlvo = String(dadosContato.email || '').trim().toLowerCase();
    const variantesTel = gerarVariantesBuscaTelefone(dadosContato.whatsapp);

    const consultas = [];
    if (variantesTel.length > 0) {
        consultas.push(variantesTel[0]);
        if (variantesTel[2]) consultas.push(variantesTel[2]);
    }
    if (emailAlvo && emailAlvo.includes('@')) {
        consultas.push(emailAlvo);
    }

    for (const q of consultas) {
        const resp = await requisitarAbilApi(
            cfg,
            'GET',
            `/contacts/?locationId=${encodeURIComponent(cfg.location_id)}&query=${encodeURIComponent(q)}&limit=20`
        );
        const lista = Array.isArray(resp.contacts) ? resp.contacts : [];
        for (const c of lista) {
            if (!c || !c.id) continue;
            const telC = String(c.phone || c.whatsapp || '').trim();
            const emC = String(c.email || '').trim().toLowerCase();
            const bateTel = dadosContato.whatsapp && telefoneBateComContatoAbil(dadosContato.whatsapp, telC);
            const bateEmail = emailAlvo && emC && emC === emailAlvo;
            if (bateTel || bateEmail) {
                encontradosMap.set(String(c.id), c);
            }
        }
        if (encontradosMap.size > 0 && variantesTel.length > 0 && q === variantesTel[0]) {
            break;
        }
    }

    return Array.from(encontradosMap.values());
}

const _cachePipelinesAbil = { loadedAt: 0, locId: '', pipelines: new Map(), stages: new Map(), stagesByPipeline: new Map() };

async function obterMapaPipelinesAbil(cfg, forceRefresh = false) {
    const loc = String((cfg && cfg.location_id) || '').trim();
    if (!loc) return { pipelines: new Map(), stages: new Map(), stagesByPipeline: new Map() };
    if (!forceRefresh && _cachePipelinesAbil.locId === loc && (Date.now() - _cachePipelinesAbil.loadedAt) < 60000 && _cachePipelinesAbil.pipelines.size > 0) {
        return {
            pipelines: _cachePipelinesAbil.pipelines,
            stages: _cachePipelinesAbil.stages,
            stagesByPipeline: _cachePipelinesAbil.stagesByPipeline
        };
    }
    try {
        const resp = await requisitarAbilApi(cfg, 'GET', `/opportunities/pipelines?locationId=${encodeURIComponent(loc)}`);
        const lista = Array.isArray(resp.pipelines) ? resp.pipelines : [];
        const pMap = new Map();
        const sMap = new Map();
        const sbMap = new Map();
        for (const p of lista) {
            if (!p || !p.id) continue;
            const pid = String(p.id);
            pMap.set(pid, String(p.name || ''));
            const arrStages = [];
            if (Array.isArray(p.stages)) {
                for (const st of p.stages) {
                    if (st && st.id) {
                        const sid = String(st.id);
                        const sname = String(st.name || '');
                        sMap.set(sid, sname);
                        arrStages.push({ id: sid, name: sname });
                    }
                }
            }
            sbMap.set(pid, arrStages);
        }
        _cachePipelinesAbil.loadedAt = Date.now();
        _cachePipelinesAbil.locId = loc;
        _cachePipelinesAbil.pipelines = pMap;
        _cachePipelinesAbil.stages = sMap;
        _cachePipelinesAbil.stagesByPipeline = sbMap;
        return { pipelines: pMap, stages: sMap, stagesByPipeline: sbMap };
    } catch (_) {
        return { pipelines: new Map(), stages: new Map(), stagesByPipeline: new Map() };
    }
}

async function resolverStageDaOportunidadePorNome(cfg, pipelineId, nomeFaseAlvo) {
    const alvoNorm = normalizarTextoComparacao(nomeFaseAlvo);
    if (!alvoNorm) return null;
    const pipIdLimpo = String(pipelineId || '').trim();

    const buscarNoMapa = (mapa) => {
        const encontrarEmLista = (pId, listaStages) => {
            if (!Array.isArray(listaStages) || !listaStages.length) return null;
            const exato = listaStages.find(st => normalizarTextoComparacao(st.name) === alvoNorm);
            if (exato) return { pipelineId: pId, stageId: exato.id, stageName: exato.name };
            const parcial = listaStages.find(st => normalizarTextoComparacao(st.name).includes(alvoNorm));
            if (parcial) return { pipelineId: pId, stageId: parcial.id, stageName: parcial.name };
            return null;
        };

        if (pipIdLimpo) {
            const lista = mapa.stagesByPipeline.get(pipIdLimpo);
            return encontrarEmLista(pipIdLimpo, lista);
        }

        // Fallback quando pipelineId não veio preenchido: prioriza pipeline "Comercial"
        const entradas = Array.from(mapa.stagesByPipeline.entries());
        entradas.sort((a, b) => {
            const aCom = normalizarTextoComparacao(mapa.pipelines.get(a[0]) || '').includes('comercial') ? 0 : 1;
            const bCom = normalizarTextoComparacao(mapa.pipelines.get(b[0]) || '').includes('comercial') ? 0 : 1;
            return aCom - bCom;
        });
        for (const [pId, lista] of entradas) {
            const achou = encontrarEmLista(pId, lista);
            if (achou) return achou;
        }
        return null;
    };

    let mapa = await obterMapaPipelinesAbil(cfg, false);
    let achado = buscarNoMapa(mapa);
    if (!achado) {
        mapa = await obterMapaPipelinesAbil(cfg, true);
        achado = buscarNoMapa(mapa);
    }
    return achado;
}

async function buscarOportunidadesAbertasPorContatos(cfg, contatosAbil = []) {
    const oportMap = new Map();
    const { pipelines, stages } = await obterMapaPipelinesAbil(cfg);
    for (const c of contatosAbil) {
        if (!c || !c.id) continue;
        const resp = await requisitarAbilApi(
            cfg,
            'GET',
            `/opportunities/search?location_id=${encodeURIComponent(cfg.location_id)}&contact_id=${encodeURIComponent(c.id)}&status=open`
        );
        const lista = Array.isArray(resp.opportunities) ? resp.opportunities : [];
        for (const op of lista) {
            if (!op || !op.id) continue;
            const st = String(op.status || 'open').trim().toLowerCase();
            if (st !== 'open') continue;
            const pipId = String(op.pipelineId || '');
            const stgId = String(op.pipelineStageId || '');
            const cId = String((op.contact && op.contact.id) || op.contactId || c.id);
            oportMap.set(String(op.id), {
                id: String(op.id),
                name: String(op.name || 'Oportunidade sem título'),
                status: st,
                monetaryValue: Number(op.monetaryValue || 0),
                pipelineId: pipId,
                pipelineName: pipelines.get(pipId) || '',
                pipelineStageId: stgId,
                pipelineStageName: stages.get(stgId) || '',
                contactId: cId,
                contactName: String((op.contact && op.contact.name) || c.contactName || c.name || `${c.firstName || ''} ${c.lastName || ''}`.trim() || ''),
                contactPhone: String((op.contact && op.contact.phone) || c.phone || ''),
                contactEmail: String((op.contact && op.contact.email) || c.email || ''),
                source: String(op.source || ''),
                createdAt: String(op.createdAt || ''),
                updatedAt: String(op.updatedAt || op.lastStatusChangeAt || ''),
                locationId: String(cfg.location_id || ''),
                abilContactUrl: `https://crm.abilcrm.com/v2/location/${encodeURIComponent(cfg.location_id)}/contacts/detail/${encodeURIComponent(cId)}`
            });
        }
    }
    return Array.from(oportMap.values());
}

function montarCustomFieldsPayload(cfg, valores, propKeyName = 'field_value') {
    const customFields = [];
    const pushSeConfigurado = (fieldId, val) => {
        const idLimpo = String(fieldId || '').trim();
        if (!idLimpo) return;
        if (val === undefined || val === null) return;
        customFields.push({
            id: idLimpo,
            [propKeyName]: String(val)
        });
    };

    if (valores.numero_proposta !== undefined) {
        pushSeConfigurado(cfg.field_id_numero_proposta, valores.numero_proposta);
    }
    if (valores.link_proposta !== undefined) {
        pushSeConfigurado(cfg.field_id_link_proposta, valores.link_proposta);
    }
    if (valores.numero_contrato !== undefined) {
        pushSeConfigurado(cfg.field_id_numero_contrato, valores.numero_contrato);
    }
    if (valores.numero_os !== undefined) {
        pushSeConfigurado(cfg.field_id_numero_os, valores.numero_os);
    }
    return customFields;
}

async function atualizarOportunidadeNaAbil(cfg, opportunityId, valores) {
    const valorNum = Number(Number(valores.valor_proposta || 0).toFixed(2));
    const montarBody = (propKey) => {
        const body = {};
        if (!isNaN(valorNum) && valores.valor_proposta !== undefined) {
            body.monetaryValue = valorNum;
        }
        if (valores.pipeline_id) {
            body.pipelineId = String(valores.pipeline_id).trim();
        }
        if (valores.pipeline_stage_id) {
            body.pipelineStageId = String(valores.pipeline_stage_id).trim();
        }
        const cf = montarCustomFieldsPayload(cfg, valores, propKey);
        if (cf.length > 0) {
            body.customFields = cf;
        }
        return body;
    };

    try {
        return await requisitarAbilApi(
            cfg,
            'PUT',
            `/opportunities/${encodeURIComponent(opportunityId)}`,
            montarBody('field_value')
        );
    } catch (err1) {
        const msg1 = String(err1 && err1.message ? err1.message : '');
        if ((err1.status === 400 || err1.status === 422) && msg1.includes('field_value')) {
            return await requisitarAbilApi(
                cfg,
                'PUT',
                `/opportunities/${encodeURIComponent(opportunityId)}`,
                montarBody('fieldValue')
            );
        }
        throw err1;
    }
}

function parseArrayJsonSeguroAbil(raw) {
    if (Array.isArray(raw)) return raw;
    if (!raw) return [];
    try {
        const p = JSON.parse(raw);
        return Array.isArray(p) ? p : [];
    } catch (_) {
        return [];
    }
}

function itemPropostaSemManutencaoAbil(it) {
    if (!it || typeof it !== 'object') return false;
    const texto = normalizarTextoComparacao(`${it.codigo || ''} ${it.produto || ''} ${it.descricao || ''} ${it.nome || ''}`);
    if (!texto) return false;
    return (
        texto.includes('hidraulic') ||
        texto.includes('chuveiro') ||
        texto.includes('guarita') ||
        texto.includes('lavatorio') ||
        /\bpia\b/.test(texto) ||
        /\bpb\s*ii+\b/.test(texto) ||
        /\bpb[23]\b/.test(texto) ||
        texto.includes('torneira') ||
        texto.includes('carrinho') ||
        (texto.includes('caixa') && texto.includes('agua'))
    );
}

function propostaPossuiManutencaoVinculadaAbil(prop) {
    if (!prop || typeof prop !== 'object') return false;
    const tipoNorm = normalizarTextoComparacao(prop.tipo || '').toUpperCase().replace(/^PROPOSTA\s+/, '').trim();
    const itens = parseArrayJsonSeguroAbil(prop.itens).filter(it => it && !it._substituido_por_aditivo);
    const servicos = parseArrayJsonSeguroAbil(prop.itens_servicos).filter(sv => sv && !sv._substituido_por_aditivo);

    const textoTemManutOuSuccao = (obj) => {
        const txt = normalizarTextoComparacao(`${obj?.codigo || ''} ${obj?.servico || ''} ${obj?.produto || ''} ${obj?.descricao || ''} ${obj?.nome || ''}`);
        return txt.includes('manutencao') || txt.includes('succao') || txt.includes('limpa fossa');
    };

    if (servicos.some(textoTemManutOuSuccao)) {
        return true;
    }

    if (tipoNorm.startsWith('OBRA')) {
        return itens.some(it => {
            if (it.eh_servico) return textoTemManutOuSuccao(it);
            const grp = normalizarTextoComparacao(it.grupo_produto || it.grupo || it.categoria || '');
            if (grp.includes('servico') || grp.includes('parceiro')) return textoTemManutOuSuccao(it);
            if (itemPropostaSemManutencaoAbil(it)) return false;
            const nomeOuCod = `${it.codigo || ''} ${it.produto || ''} ${it.descricao || ''} ${it.nome || ''}`.trim();
            if (!nomeOuCod) return false;
            if (it.manut_semana !== undefined && it.manut_semana !== null && String(it.manut_semana).trim() !== '') {
                const n = parseInt(String(it.manut_semana).replace(/\D+/g, ''), 10);
                return !isNaN(n) && n > 0;
            }
            if (it.qtd_manutencao !== undefined && it.qtd_manutencao !== null && String(it.qtd_manutencao).trim() !== '') {
                const n = parseInt(String(it.qtd_manutencao).replace(/\D+/g, ''), 10);
                return !isNaN(n) && n > 0;
            }
            return true;
        });
    }

    if (tipoNorm.startsWith('EVENTO')) {
        const diasProp = parseArrayJsonSeguroAbil(prop.dias_evento).filter(Boolean);
        return itens.some(it => {
            if (textoTemManutOuSuccao(it)) return true;
            if (it.eh_servico) return false;
            if (itemPropostaSemManutencaoAbil(it)) return false;
            const nSem = parseInt(String(it.manut_semana || it.qtd_manutencao || '').replace(/\D+/g, ''), 10);
            if (!isNaN(nSem) && nSem > 0) return true;
            const manutTxt = String(it.manutencao || it.frequencia_manutencao || '').trim();
            if (manutTxt && !/^0\b|sem\s+manut/i.test(manutTxt)) return true;
            const diasIt = Array.isArray(it.dias_evento) ? it.dias_evento.filter(Boolean) : [];
            const qtdDiarias = diasIt.length > 0 ? diasIt.length : diasProp.length;
            // Em Evento com equipamento químico, 2 ou mais diárias possuem sucção/manutenção entre os dias
            return qtdDiarias >= 2;
        });
    }

    return false;
}

function montarMensagensEnvioPropostaAbil(prop, linkProposta) {
    const link = String(linkProposta || '').trim();
    const mensagemLink = `*Proposta*: ${link}`;
    const tipoNorm = normalizarTextoComparacao((prop && prop.tipo) || '').toUpperCase().replace(/^PROPOSTA\s+/, '').trim();

    // 1. Limpa Fossa
    if (tipoNorm.startsWith('LIMPA FOSSA')) {
        const mensagemTexto = [
            'Agradecemos pelo seu interesse em nossos serviços.',
            'Conforme solicitado, segue link da proposta comercial com todos os detalhes sobre valores e condições.',
            '',
            'Qualquer dúvida estou a disposição! 😊'
        ].join('\n');
        return { mensagemTexto, mensagemLink };
    }

    // 2. Equipamentos e Venda (e demais tipos que dispensam aprovação logística: Aditivo / Avaria)
    if (
        tipoNorm.startsWith('EQUIPAMENTO') ||
        tipoNorm.startsWith('VENDA') ||
        tipoNorm.startsWith('ADITIVO') ||
        tipoNorm.startsWith('AVARIA')
    ) {
        const mensagemTexto = [
            'Agradecemos pelo seu interesse em nossos produtos e serviços.',
            'Conforme solicitado, segue link da proposta comercial com todos os detalhes sobre valores e condições.',
            '',
            'Qualquer dúvida estou a disposição! 😊'
        ].join('\n');
        return { mensagemTexto, mensagemLink };
    }

    const temManut = propostaPossuiManutencaoVinculadaAbil(prop);

    // 3. Evento (inclui retirada; inclui manutenções apenas se tiver manutenção vinculada)
    if (tipoNorm.startsWith('EVENTO')) {
        const linhaLogEvento = temManut
            ? 'Em alguns minutos a logística enviará uma mensagem passando a disponibilidade de entrega, retirada e de manutenções.'
            : 'Em alguns minutos a logística enviará uma mensagem passando a disponibilidade de entrega e retirada.';
        const mensagemTexto = [
            'Agradecemos pelo seu interesse em nossos produtos e serviços.',
            'Conforme solicitado, segue link da proposta comercial com todos os detalhes sobre valores e condições.',
            '',
            linhaLogEvento,
            '',
            'Qualquer dúvida estou a disposição! 😊'
        ].join('\n');
        return { mensagemTexto, mensagemLink };
    }

    // 4. Obra (sem retirada; inclui manutenções apenas se tiver manutenção vinculada)
    const linhaLogObra = temManut
        ? 'Em alguns minutos a logística enviará uma mensagem passando a disponibilidade de entrega e de manutenções.'
        : 'Em alguns minutos a logística enviará uma mensagem passando a disponibilidade de entrega.';

    const mensagemTexto = [
        'Agradecemos pelo seu interesse em nossos produtos e serviços.',
        'Conforme solicitado, segue link da proposta comercial com todos os detalhes sobre valores e condições.',
        '',
        linhaLogObra,
        '',
        'Qualquer dúvida estou a disposição! 😊'
    ].join('\n');
    return { mensagemTexto, mensagemLink };
}

function montarMensagemEnvioPropostaAbil(prop, linkProposta) {
    const { mensagemTexto, mensagemLink } = montarMensagensEnvioPropostaAbil(prop, linkProposta);
    return `${mensagemTexto}\n\n${mensagemLink}`;
}

async function detectarCanalAtivoConversaContatoAbil(cfg, contactId) {
    try {
        const rSearch = await requisitarComFallbackVersaoAbil(
            cfg,
            `/conversations/search?locationId=${encodeURIComponent(cfg.location_id)}&contactId=${encodeURIComponent(contactId)}&limit=5`,
            ['2021-04-15', '2021-07-28']
        );
        const convs = Array.isArray(rSearch.conversations) ? rSearch.conversations : [];
        let primeiraConvId = '';
        for (const conv of convs) {
            if (!conv || !conv.id) continue;
            const convId = String(conv.id).trim();
            if (!primeiraConvId) primeiraConvId = convId;
            const rMsg = await requisitarComFallbackVersaoAbil(
                cfg,
                `/conversations/${encodeURIComponent(convId)}/messages?limit=15`,
                ['2021-04-15', '2023-02-21', '2021-07-28']
            ).catch(() => ({}));
            const rawList = Array.isArray(rMsg.messages)
                ? rMsg.messages
                : (rMsg.messages && Array.isArray(rMsg.messages.messages) ? rMsg.messages.messages : []);

            for (const m of rawList) {
                if (!m) continue;
                const provId = String(m.conversationProviderId || '').trim();
                const mType = String(m.messageType || m.type || '').toUpperCase();
                if (provId) {
                    const tipoEnv = mType.includes('WHATSAPP') ? 'WhatsApp' : (mType.includes('SMS') ? 'SMS' : 'Custom');
                    return { type: tipoEnv, conversationProviderId: provId, conversationId: convId };
                }
                if (mType.includes('WHATSAPP')) {
                    return { type: 'WhatsApp', conversationProviderId: '', conversationId: convId };
                }
                if (mType.includes('SMS') || mType === '2') {
                    return { type: 'SMS', conversationProviderId: '', conversationId: convId };
                }
            }

            const lastT = String(conv.lastMessageType || '').toUpperCase();
            if (lastT.includes('WHATSAPP')) return { type: 'WhatsApp', conversationProviderId: '', conversationId: convId };
            if (lastT.includes('CUSTOM')) return { type: 'Custom', conversationProviderId: '', conversationId: convId };
            if (lastT.includes('SMS')) return { type: 'SMS', conversationProviderId: '', conversationId: convId };
        }
        if (primeiraConvId) {
            return { type: '', conversationProviderId: '', conversationId: primeiraConvId };
        }
    } catch (_) {}
    return null;
}

function sanitizarWinAnsiPdfLib(texto) {
    const s = limparPrefixoEmojiCliente(String(texto || ''))
        .replace(/[—–]/g, '-')
        .replace(/[•·]/g, '-')
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'");
    let out = '';
    for (let i = 0; i < s.length; i++) {
        const code = s.charCodeAt(i);
        if (code === 10 || (code >= 32 && code <= 126) || (code >= 160 && code <= 255)) {
            out += s[i];
        }
    }
    return out;
}

async function gerarPdfFallbackPropostaPdfLib(prop, linkProposta = '') {
    const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
    const fs = require('fs');
    const path = require('path');

    const pdfDoc = await PDFDocument.create();
    const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const pageW = 595.28;
    const pageH = 841.89;
    const marginX = 36;
    const contentW = pageW - marginX * 2;
    let page = pdfDoc.addPage([pageW, pageH]);
    let curY = pageH - 34;

    const garantirEspaco = (alturaNecessaria) => {
        if (curY - alturaNecessaria < 42) {
            page = pdfDoc.addPage([pageW, pageH]);
            curY = pageH - 38;
        }
    };

    const quebrarLinhas = (txt, font, size, maxW) => {
        const limpo = sanitizarWinAnsiPdfLib(txt);
        if (!limpo) return [''];
        const paragrafos = limpo.split('\n');
        const linhas = [];
        for (const par of paragrafos) {
            const palavras = par.split(/\s+/).filter(Boolean);
            if (!palavras.length) { linhas.push(''); continue; }
            let atual = palavras[0];
            for (let i = 1; i < palavras.length; i++) {
                const cand = `${atual} ${palavras[i]}`;
                if (font.widthOfTextAtSize(cand, size) <= maxW) {
                    atual = cand;
                } else {
                    linhas.push(atual);
                    atual = palavras[i];
                }
            }
            linhas.push(atual);
        }
        return linhas;
    };

    // Cabeçalho com logo América Rental (se disponível)
    try {
        const logoPath = path.join(__dirname, '..', '..', 'frontend', 'assets', 'logo-header.png');
        if (fs.existsSync(logoPath)) {
            const logoBytes = fs.readFileSync(logoPath);
            const pngImg = await pdfDoc.embedPng(logoBytes);
            const imgH = Math.min(62, (contentW / pngImg.width) * pngImg.height);
            page.drawImage(pngImg, { x: marginX, y: curY - imgH, width: contentW, height: imgH });
            curY -= (imgH + 14);
        }
    } catch (_) {}

    const numProp = obterNumeroExibicaoProposta(prop) || String((prop && prop.id) || '');
    const tipoTxt = sanitizarWinAnsiPdfLib(String((prop && prop.tipo) || 'PROPOSTA COMERCIAL').toUpperCase());
    page.drawRectangle({ x: marginX, y: curY - 34, width: contentW, height: 34, color: rgb(0.08, 0.19, 0.48) });
    page.drawText(sanitizarWinAnsiPdfLib(`PROPOSTA COMERCIAL Nº ${numProp} - ${tipoTxt}`), {
        x: marginX + 12,
        y: curY - 22,
        size: 11.5,
        font: fontBold,
        color: rgb(1, 1, 1)
    });
    curY -= 48;

    const fmtDataBr = (iso) => {
        const s = String(iso || '').trim().slice(0, 10);
        return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('/') : sanitizarWinAnsiPdfLib(s || '-');
    };
    const fmtMoedaBr = (v) => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const desenharLinhaCampo = (rotulo, valor) => {
        const valStr = sanitizarWinAnsiPdfLib(valor || '-');
        const linhas = quebrarLinhas(valStr, fontReg, 9.5, contentW - 135);
        const alt = Math.max(18, linhas.length * 13 + 5);
        garantirEspaco(alt + 4);
        page.drawText(sanitizarWinAnsiPdfLib(rotulo), { x: marginX, y: curY - 11, size: 9, font: fontBold, color: rgb(0.28, 0.33, 0.41) });
        linhas.forEach((ln, idx) => {
            page.drawText(ln, { x: marginX + 130, y: curY - 11 - idx * 13, size: 9.5, font: fontReg, color: rgb(0.08, 0.11, 0.18) });
        });
        curY -= alt;
    };

    desenharLinhaCampo('Cliente:', limparPrefixoEmojiCliente(prop.cliente_nome || '-'));
    if (prop.contato_nome) desenharLinhaCampo('Contato:', prop.contato_nome);
    if (prop.periodo_inicio || prop.periodo_fim) {
        desenharLinhaCampo('Período:', `${fmtDataBr(prop.periodo_inicio)} até ${fmtDataBr(prop.periodo_fim)}`);
    }
    if (prop.condicao_pagamento) desenharLinhaCampo('Condição de Pagto:', prop.condicao_pagamento);
    if (prop.validade_proposta) desenharLinhaCampo('Validade da Proposta:', fmtDataBr(prop.validade_proposta));

    const enderecos = parseArrayJsonSeguroAbil(prop.enderecos_instalacao);
    if (enderecos.length > 0) {
        const txtEnd = enderecos.map(e => [e.logradouro || e.endereco, e.numero, e.bairro, e.cidade, e.uf].filter(Boolean).join(', ')).filter(Boolean).join(' | ');
        if (txtEnd) desenharLinhaCampo(enderecos.length > 1 ? 'Endereços:' : 'Endereço:', txtEnd);
    } else if (prop.endereco_evento || prop.endereco_obra) {
        desenharLinhaCampo('Endereço:', prop.endereco_evento || prop.endereco_obra);
    }

    curY -= 8;
    const itens = parseArrayJsonSeguroAbil(prop.itens).filter(it => it && !it._substituido_por_aditivo);
    const servicos = parseArrayJsonSeguroAbil(prop.itens_servicos).filter(sv => sv && !sv._substituido_por_aditivo);
    const todosItens = [
        ...itens.map(it => ({
            nome: it.produto || it.descricao || it.nome || it.codigo || 'Item',
            qtd: Number(it.quantidade ?? it.qtde ?? 1) || 1,
            unit: Number(it.valor_unitario ?? it.preco_unitario ?? 0) || 0,
            total: Number(it.valor_total ?? it.subtotal ?? ((Number(it.quantidade ?? 1) || 1) * (Number(it.valor_unitario ?? 0) || 0))) || 0
        })),
        ...servicos.map(sv => ({
            nome: sv.servico || sv.produto || sv.descricao || sv.nome || 'Serviço',
            qtd: Number(sv.quantidade ?? sv.qtde ?? 1) || 1,
            unit: Number(sv.valor_unitario ?? sv.preco_unitario ?? 0) || 0,
            total: Number(sv.valor_total ?? sv.subtotal ?? ((Number(sv.quantidade ?? 1) || 1) * (Number(sv.valor_unitario ?? 0) || 0))) || 0
        }))
    ];

    if (todosItens.length > 0) {
        garantirEspaco(28);
        page.drawRectangle({ x: marginX, y: curY - 20, width: contentW, height: 20, color: rgb(0.93, 0.95, 0.98) });
        page.drawText('PRODUTOS E SERVICOS', { x: marginX + 8, y: curY - 14, size: 8.5, font: fontBold, color: rgb(0.08, 0.19, 0.48) });
        page.drawText('QTD', { x: marginX + contentW - 165, y: curY - 14, size: 8.5, font: fontBold, color: rgb(0.08, 0.19, 0.48) });
        page.drawText('UNIT.', { x: marginX + contentW - 125, y: curY - 14, size: 8.5, font: fontBold, color: rgb(0.08, 0.19, 0.48) });
        page.drawText('TOTAL', { x: marginX + contentW - 58, y: curY - 14, size: 8.5, font: fontBold, color: rgb(0.08, 0.19, 0.48) });
        curY -= 24;

        for (const item of todosItens) {
            const linhasNome = quebrarLinhas(item.nome, fontReg, 9, contentW - 180);
            const altItem = Math.max(18, linhasNome.length * 12 + 6);
            garantirEspaco(altItem + 4);
            linhasNome.forEach((ln, idx) => {
                page.drawText(ln, { x: marginX + 6, y: curY - 11 - idx * 12, size: 9, font: fontReg, color: rgb(0.1, 0.13, 0.2) });
            });
            page.drawText(String(item.qtd), { x: marginX + contentW - 162, y: curY - 11, size: 9, font: fontReg, color: rgb(0.1, 0.13, 0.2) });
            page.drawText(sanitizarWinAnsiPdfLib(fmtMoedaBr(item.unit)), { x: marginX + contentW - 128, y: curY - 11, size: 8.5, font: fontReg, color: rgb(0.25, 0.3, 0.38) });
            page.drawText(sanitizarWinAnsiPdfLib(fmtMoedaBr(item.total)), { x: marginX + contentW - 64, y: curY - 11, size: 9, font: fontBold, color: rgb(0.08, 0.19, 0.48) });
            curY -= altItem;
            page.drawLine({ start: { x: marginX, y: curY + 2 }, end: { x: marginX + contentW, y: curY + 2 }, thickness: 0.5, color: rgb(0.88, 0.91, 0.94) });
        }
    }

    curY -= 10;
    garantirEspaco(42);
    page.drawRectangle({ x: marginX, y: curY - 32, width: contentW, height: 32, color: rgb(0.94, 0.99, 0.96), borderColor: rgb(0.08, 0.55, 0.38), borderWidth: 1 });
    page.drawText('VALOR TOTAL DA PROPOSTA:', { x: marginX + 12, y: curY - 20, size: 10, font: fontBold, color: rgb(0.06, 0.38, 0.26) });
    const totalTxt = sanitizarWinAnsiPdfLib(fmtMoedaBr(prop.valor_total || 0));
    const wTot = fontBold.widthOfTextAtSize(totalTxt, 12);
    page.drawText(totalTxt, { x: marginX + contentW - wTot - 14, y: curY - 20, size: 12, font: fontBold, color: rgb(0.06, 0.38, 0.26) });
    curY -= 44;

    if (linkProposta) {
        garantirEspaco(34);
        page.drawText('Acesse e aprove sua proposta online pelo link:', { x: marginX, y: curY - 10, size: 8.5, font: fontBold, color: rgb(0.3, 0.35, 0.43) });
        page.drawText(sanitizarWinAnsiPdfLib(linkProposta), { x: marginX, y: curY - 23, size: 8.5, font: fontReg, color: rgb(0.05, 0.36, 0.75) });
    }

    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
}

async function uploadPdfMediaLibraryAbil(cfg, { pdfBuffer, fileName, fallbackPublicUrl = '', debugLogs = [] }) {
    if (typeof FormData === 'undefined' || typeof Blob === 'undefined') return '';

    const token = String((cfg && cfg.api_token) || '').trim();
    if (!token) return '';

    const nomeLimpo = String(fileName || 'Proposta.pdf').replace(/[^\w.\-() ]+/g, '_').trim() || 'Proposta.pdf';
    const versoes = ['v3', '2021-07-28', '2021-04-15'];

    if (Buffer.isBuffer(pdfBuffer) && pdfBuffer.length > 0 && pdfBuffer.length <= 25 * 1024 * 1024) {
        for (const ver of versoes) {
            const form = new FormData();
            form.append('file', new Blob([pdfBuffer], { type: 'application/pdf' }), nomeLimpo);
            form.append('name', nomeLimpo);

            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 25000);
            try {
                const resp = await fetch(`${ABIL_API_BASE}/medias/upload-file`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Version': ver,
                        'Accept': 'application/json'
                    },
                    body: form,
                    signal: controller.signal
                });
                clearTimeout(timer);
                const rawText = await resp.text().catch(() => '');
                debugLogs.push({ step: `medias_upload_bin_${ver}`, status: resp.status, body: rawText.slice(0, 220) });
                if (!resp.ok) continue;
                let json = null;
                try { json = rawText ? JSON.parse(rawText) : {}; } catch (_) { json = {}; }
                const urlPublica = String((json && (json.url || (json.data && json.data.url))) || '').trim();
                if (/^https?:\/\//i.test(urlPublica)) {
                    return urlPublica;
                }
            } catch (errUp) {
                clearTimeout(timer);
                debugLogs.push({ step: `medias_upload_bin_${ver}_err`, error: String(errUp.message || errUp) });
            }
        }
    }

    if (fallbackPublicUrl && /^https?:\/\//i.test(fallbackPublicUrl)) {
        for (const ver of ['v3', '2021-07-28']) {
            const form = new FormData();
            form.append('hosted', 'true');
            form.append('fileUrl', fallbackPublicUrl);
            form.append('name', nomeLimpo);
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 20000);
            try {
                const resp = await fetch(`${ABIL_API_BASE}/medias/upload-file`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Version': ver,
                        'Accept': 'application/json'
                    },
                    body: form,
                    signal: controller.signal
                });
                clearTimeout(timer);
                const rawText = await resp.text().catch(() => '');
                debugLogs.push({ step: `medias_upload_hosted_${ver}`, status: resp.status, body: rawText.slice(0, 220) });
                if (!resp.ok) continue;
                let json = null;
                try { json = rawText ? JSON.parse(rawText) : {}; } catch (_) { json = {}; }
                const urlPublica = String((json && (json.url || (json.data && json.data.url))) || '').trim();
                if (/^https?:\/\//i.test(urlPublica)) {
                    return urlPublica;
                }
            } catch (errH) {
                clearTimeout(timer);
                debugLogs.push({ step: `medias_upload_hosted_${ver}_err`, error: String(errH.message || errH) });
            }
        }
    }

    return '';
}

async function enviarMensagemConversaContatoAbil(cfg, contextoEnvio, mensagensOuTexto, opcoesAnexo = {}) {
    const contactId = String(contextoEnvio.contact_id || '').trim();
    if (!contactId) return null;

    const listaMsgs = Array.isArray(mensagensOuTexto)
        ? mensagensOuTexto.map(m => String(m || '').trim()).filter(Boolean)
        : [String(mensagensOuTexto || '').trim()].filter(Boolean);
    if (!listaMsgs.length) return null;

    const temTelefone = Boolean(String(contextoEnvio.contato_whatsapp || '').trim());
    const temEmail = Boolean(String(contextoEnvio.contato_email || '').trim());

    const tentativas = [];
    const detectado = await detectarCanalAtivoConversaContatoAbil(cfg, contactId);
    const conversationIdDetectada = (detectado && detectado.conversationId) || '';

    if (detectado && detectado.conversationProviderId && detectado.type) {
        tentativas.push({ type: detectado.type, conversationProviderId: detectado.conversationProviderId });
        if (detectado.type !== 'Custom') {
            tentativas.push({ type: 'Custom', conversationProviderId: detectado.conversationProviderId });
        }
        if (detectado.type !== 'SMS') {
            tentativas.push({ type: 'SMS', conversationProviderId: detectado.conversationProviderId });
        }
    } else if (detectado && detectado.type) {
        tentativas.push({ type: detectado.type });
    }

    if (temTelefone) {
        const canalPref = String(cfg.canal_mensagem_direta || 'WhatsApp').trim();
        if (!tentativas.some(t => !t.conversationProviderId && t.type === canalPref)) {
            tentativas.push({ type: canalPref });
        }
        if (!tentativas.some(t => !t.conversationProviderId && t.type === 'WhatsApp')) {
            tentativas.push({ type: 'WhatsApp' });
        }
        if (!tentativas.some(t => !t.conversationProviderId && t.type === 'SMS')) {
            tentativas.push({ type: 'SMS' });
        }
    }

    if (temEmail && (!temTelefone || String(cfg.canal_mensagem_direta || '').toLowerCase() === 'email')) {
        tentativas.push({ type: 'Email' });
    }

    // Prepara URL(s) 100% públicas do PDF para anexar na mensagem (compatível com Meta WhatsApp Cloud API e Abil)
    const urlsAnexoPdfCandidatas = [];
    const debugUploadLogs = [];
    const nomePdfAnexo = String(opcoesAnexo.pdf_filename || `Proposta_${contextoEnvio.numero_proposta || ''}.pdf`).trim();
    const fallbackUrlExterna = String(opcoesAnexo.pdf_r2_public_url || opcoesAnexo.pdf_public_url || '').trim();
    if (opcoesAnexo && ((Buffer.isBuffer(opcoesAnexo.pdf_buffer) && opcoesAnexo.pdf_buffer.length > 0) || fallbackUrlExterna)) {
        const urlMediaAbil = await uploadPdfMediaLibraryAbil(cfg, {
            pdfBuffer: opcoesAnexo.pdf_buffer,
            fileName: nomePdfAnexo,
            fallbackPublicUrl: fallbackUrlExterna,
            debugLogs: debugUploadLogs
        }).catch(() => '');
        if (urlMediaAbil) {
            urlsAnexoPdfCandidatas.push(urlMediaAbil);
        }
    }
    if (opcoesAnexo && opcoesAnexo.pdf_r2_public_url) {
        const uR2 = String(opcoesAnexo.pdf_r2_public_url).trim();
        if (/^https?:\/\//i.test(uR2) && !urlsAnexoPdfCandidatas.includes(uR2)) {
            urlsAnexoPdfCandidatas.push(uR2);
        }
    }
    if (opcoesAnexo && opcoesAnexo.pdf_public_url) {
        const uPub = String(opcoesAnexo.pdf_public_url).trim();
        if (/^https?:\/\//i.test(uPub) && !urlsAnexoPdfCandidatas.includes(uPub)) {
            urlsAnexoPdfCandidatas.push(uPub);
        }
    }
    const diagnosticoPdf = {
        pdf_bytes: (opcoesAnexo && Buffer.isBuffer(opcoesAnexo.pdf_buffer)) ? opcoesAnexo.pdf_buffer.length : 0,
        canal_detectado: detectado || null,
        conversation_id: conversationIdDetectada,
        urls_candidatas: urlsAnexoPdfCandidatas,
        upload_logs: debugUploadLogs,
        envios_logs: []
    };
    console.log(`[ABIL-CRM] Proposta Nº ${contextoEnvio.numero_proposta}: PDF=${diagnosticoPdf.pdf_bytes}B · URLs=${JSON.stringify(urlsAnexoPdfCandidatas)}`);

    const dispararUmaMensagem = async (tent, textoMsg, attachmentsArr = null) => {
        const payloadMsg = {
            type: tent.type,
            contactId
        };
        if (textoMsg !== undefined && textoMsg !== null && String(textoMsg).length > 0) {
            payloadMsg.message = String(textoMsg);
        }
        if (Array.isArray(attachmentsArr) && attachmentsArr.length > 0) {
            payloadMsg.attachments = attachmentsArr;
        }
        if (tent.conversationProviderId) {
            payloadMsg.conversationProviderId = tent.conversationProviderId;
        }
        if (String(tent.type).toLowerCase() === 'email') {
            payloadMsg.subject = `Proposta Comercial Nº ${contextoEnvio.numero_proposta} - América Rental`;
            payloadMsg.html = String(textoMsg || '').replace(/\n/g, '<br>');
        }
        return await requisitarAbilApi(
            cfg,
            'POST',
            '/conversations/messages',
            payloadMsg,
            { 'Version': '2021-04-15' }
        );
    };

    const dispararPrimeiraMensagemComPdf = async (tent, textoMsg1) => {
        if (urlsAnexoPdfCandidatas.length === 0) {
            const rSemPdf = await dispararUmaMensagem(tent, textoMsg1, null);
            return { resp: rSemPdf, pdfAnexado: false };
        }

        // 1ª tentativa: enviar o texto + o PDF anexado na mesma mensagem
        let ultimoErroAnexo = null;
        for (const urlCand of urlsAnexoPdfCandidatas) {
            try {
                const rComPdf = await dispararUmaMensagem(tent, textoMsg1, [urlCand]);
                const msgId = (rComPdf && (rComPdf.messageId || rComPdf.id)) || '';
                diagnosticoPdf.envios_logs.push({ modo: 'combinado', canal: tent.type, url: urlCand, resp: rComPdf });

                // Verificação pós-envio: checa se a Abil realmente gravou o attachment na mensagem criada
                if (msgId) {
                    try {
                        await new Promise(resolve => setTimeout(resolve, 650));
                        const rChk = await requisitarComFallbackVersaoAbil(
                            cfg,
                            `/conversations/messages/${encodeURIComponent(msgId)}`,
                            ['2021-04-15', '2021-07-28']
                        );
                        const msgObj = (rChk && (rChk.message || rChk)) || null;
                        diagnosticoPdf.verificacao_mensagem = {
                            id: msgId,
                            status: msgObj && msgObj.status,
                            messageType: msgObj && (msgObj.messageType || msgObj.type),
                            attachments: msgObj && msgObj.attachments
                        };
                        // Se a Abil ignorou o attachments ao enviar junto com texto/link, dispara o PDF sozinho em seguida
                        if (msgObj && Array.isArray(msgObj.attachments) && msgObj.attachments.length === 0) {
                            const rPdfSolo = await dispararUmaMensagem(tent, '', [urlCand]).catch(() =>
                                dispararUmaMensagem(tent, nomePdfAnexo, [urlCand])
                            );
                            diagnosticoPdf.envios_logs.push({ modo: 'pdf_solo_pos_strip', canal: tent.type, url: urlCand, resp: rPdfSolo });
                        }
                    } catch (errChk) {
                        diagnosticoPdf.verificacao_erro = String(errChk.message || errChk);
                    }
                }
                return { resp: rComPdf, pdfAnexado: true, urlUsada: urlCand };
            } catch (eComb) {
                ultimoErroAnexo = eComb;
                diagnosticoPdf.envios_logs.push({ modo: 'combinado_erro', canal: tent.type, url: urlCand, error: String(eComb.message || eComb) });
            }
        }

        // 2ª tentativa (fallback para provedores WhatsApp que exigem texto e documento em chamadas separadas)
        const rTexto = await dispararUmaMensagem(tent, textoMsg1, null);
        let pdfFoiSeparado = false;
        for (const urlCand of urlsAnexoPdfCandidatas) {
            try {
                await new Promise(resolve => setTimeout(resolve, 450));
                const rSolo = await dispararUmaMensagem(tent, '', [urlCand]);
                diagnosticoPdf.envios_logs.push({ modo: 'pdf_solo_fallback', canal: tent.type, url: urlCand, resp: rSolo });
                pdfFoiSeparado = true;
                break;
            } catch (eSolo1) {
                diagnosticoPdf.envios_logs.push({ modo: 'pdf_solo_fallback_err1', canal: tent.type, url: urlCand, error: String(eSolo1.message || eSolo1) });
                try {
                    const rSolo2 = await dispararUmaMensagem(tent, nomePdfAnexo, [urlCand]);
                    diagnosticoPdf.envios_logs.push({ modo: 'pdf_solo_com_nome', canal: tent.type, url: urlCand, resp: rSolo2 });
                    pdfFoiSeparado = true;
                    break;
                } catch (eSolo2) {
                    diagnosticoPdf.envios_logs.push({ modo: 'pdf_solo_fallback_err2', canal: tent.type, url: urlCand, error: String(eSolo2.message || eSolo2) });
                }
            }
        }
        if (!pdfFoiSeparado && ultimoErroAnexo) {
            console.warn('[ABIL-CRM] Aviso: mensagem enviada, mas provedor não aceitou anexo PDF:', ultimoErroAnexo.message);
        }
        return { resp: rTexto, pdfAnexado: pdfFoiSeparado };
    };

    let ultimoErro = null;
    for (const tent of tentativas) {
        try {
            const ehEmail = String(tent.type).toLowerCase() === 'email';
            if (ehEmail) {
                const corpoUnicoEmail = listaMsgs.join('\n\n');
                const res1 = await dispararPrimeiraMensagemComPdf(tent, corpoUnicoEmail);
                return {
                    enviado: true,
                    canal: tent.type,
                    quantidade_mensagens: 1,
                    pdf_anexado: res1.pdfAnexado,
                    diagnostico_pdf: diagnosticoPdf,
                    message_id: (res1.resp && (res1.resp.messageId || res1.resp.id)) || ''
                };
            }

            // Envia a 1ª mensagem (texto + PDF da proposta em anexo) e em seguida a 2ª mensagem (*Proposta*: link)
            const idsEnviados = [];
            let pdfAnexadoFinal = false;
            for (let i = 0; i < listaMsgs.length; i++) {
                if (i === 0) {
                    const res1 = await dispararPrimeiraMensagemComPdf(tent, listaMsgs[0]);
                    pdfAnexadoFinal = Boolean(res1.pdfAnexado);
                    idsEnviados.push((res1.resp && (res1.resp.messageId || res1.resp.id)) || '');
                } else {
                    await new Promise(resolve => setTimeout(resolve, 850));
                    const rEnv = await dispararUmaMensagem(tent, listaMsgs[i], null);
                    idsEnviados.push((rEnv && (rEnv.messageId || rEnv.id)) || '');
                }
            }
            console.log('[ABIL-CRM] Diagnóstico envio PDF:', JSON.stringify(diagnosticoPdf));
            return {
                enviado: true,
                canal: tent.type,
                quantidade_mensagens: listaMsgs.length,
                pdf_anexado: pdfAnexadoFinal,
                diagnostico_pdf: diagnosticoPdf,
                message_id: idsEnviados.filter(Boolean).join(',')
            };
        } catch (errEnv) {
            ultimoErro = errEnv;
        }
    }

    if (ultimoErro) {
        throw ultimoErro;
    }
    return null;
}

async function dispararAcaoEnvioMensagemCliente(cfg, contextoEnvio, prop, opcoesAnexo = {}, dbOrFn = null) {
    const modo = String(cfg.modo_disparo || 'tag_workflow').trim();
    const resultadosDisparo = [];
    let pdfAnexado = false;
    let diagnosticoPdf = null;

    const { mensagemTexto, mensagemLink } = montarMensagensEnvioPropostaAbil(prop, contextoEnvio.link_proposta);
    const msgCombinada = `${mensagemTexto}\n\n${mensagemLink}`;
    const nomePdfAnexo = String(opcoesAnexo.pdf_filename || `Proposta_${contextoEnvio.numero_proposta || ''}.pdf`).trim();

    // 1. Faz upload do PDF na Media Library pública da Abil (e mantém R2 / rota pública como fallback)
    const debugUploadLogs = [];
    const fallbackUrlExterna = String(opcoesAnexo.pdf_r2_public_url || opcoesAnexo.pdf_public_url || '').trim();
    let urlMediaAbil = '';
    if (opcoesAnexo && ((Buffer.isBuffer(opcoesAnexo.pdf_buffer) && opcoesAnexo.pdf_buffer.length > 0) || fallbackUrlExterna)) {
        urlMediaAbil = await uploadPdfMediaLibraryAbil(cfg, {
            pdfBuffer: opcoesAnexo.pdf_buffer,
            fileName: nomePdfAnexo,
            fallbackPublicUrl: fallbackUrlExterna,
            debugLogs: debugUploadLogs
        }).catch(() => '');
    }
    const urlPdfFinal = urlMediaAbil || String(opcoesAnexo.pdf_r2_public_url || opcoesAnexo.pdf_public_url || '').trim();

    // 2. Modo recomendado (tag_workflow / tag_e_webhook): grava URL do PDF + Mensagem nos campos do Contato e dispara o Fluxo de Trabalho da Abil via Tag
    if ((modo === 'tag_workflow' || modo === 'tag_e_webhook') && contextoEnvio.contact_id) {
        if ((!cfg.contact_field_id_url_pdf || !cfg.contact_field_id_mensagem_proposta) && dbOrFn) {
            const garantidos = await garantirCamposETagWorkflowContatoAbil(dbOrFn).catch(() => null);
            if (garantidos) {
                cfg.contact_field_id_url_pdf = garantidos.contact_field_id_url_pdf || cfg.contact_field_id_url_pdf;
                cfg.contact_field_key_url_pdf = garantidos.contact_field_key_url_pdf || cfg.contact_field_key_url_pdf;
                cfg.contact_field_id_mensagem_proposta = garantidos.contact_field_id_mensagem_proposta || cfg.contact_field_id_mensagem_proposta;
                cfg.contact_field_key_mensagem_proposta = garantidos.contact_field_key_mensagem_proposta || cfg.contact_field_key_mensagem_proposta;
            }
        }

        await atualizarCamposPropostaNoContatoAbil(cfg, contextoEnvio.contact_id, {
            urlPdf: urlPdfFinal,
            mensagem: msgCombinada
        });

        // Breve intervalo para garantir que os campos personalizados do contato já estejam indexados antes do gatilho da Tag iniciar o Workflow
        await new Promise(resolve => setTimeout(resolve, 450));

        const tag = String(cfg.tag_envio_proposta || 'enviar-proposta').trim() || 'enviar-proposta';
        await requisitarAbilApi(
            cfg,
            'DELETE',
            `/contacts/${encodeURIComponent(contextoEnvio.contact_id)}/tags`,
            { tags: [tag] }
        ).catch(() => {});

        await new Promise(resolve => setTimeout(resolve, 250));

        await requisitarAbilApi(
            cfg,
            'POST',
            `/contacts/${encodeURIComponent(contextoEnvio.contact_id)}/tags`,
            { tags: [tag] }
        );

        pdfAnexado = Boolean(urlPdfFinal);
        diagnosticoPdf = {
            modo_disparo: modo,
            tag_disparada: tag,
            pdf_url_gravada_no_contato: urlPdfFinal,
            contact_field_id_url_pdf: cfg.contact_field_id_url_pdf,
            contact_field_key_url_pdf: cfg.contact_field_key_url_pdf,
            contact_field_id_mensagem_proposta: cfg.contact_field_id_mensagem_proposta,
            contact_field_key_mensagem_proposta: cfg.contact_field_key_mensagem_proposta,
            upload_logs: debugUploadLogs
        };
        resultadosDisparo.push(`Fluxo de Trabalho da Abil acionado via Tag "${tag}" com PDF + mensagem no contato`);
    } else if (modo === 'mensagem_direta' && contextoEnvio.contact_id) {
        // Modo alternativo: envio direto pela API de Conversas (sem Workflow)
        const envConv = await enviarMensagemConversaContatoAbil(cfg, contextoEnvio, [msgCombinada], opcoesAnexo);
        if (envConv && envConv.enviado) {
            pdfAnexado = Boolean(envConv.pdf_anexado);
            diagnosticoPdf = envConv.diagnostico_pdf || null;
            resultadosDisparo.push(`Mensagem enviada via API de Conversas da Abil (${envConv.canal})`);
        }
    }

    // 3. Inbound Webhook opcional do Workflow da Abil (caso configurado)
    if ((modo === 'webhook_workflow' || modo === 'tag_e_webhook') && cfg.inbound_webhook_url) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
            const rHook = await fetch(cfg.inbound_webhook_url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(Object.assign({}, contextoEnvio, {
                    mensagem_enviada: msgCombinada,
                    mensagem_texto: mensagemTexto,
                    mensagem_link: mensagemLink,
                    pdf_url: urlPdfFinal
                })),
                signal: controller.signal
            });
            if (!rHook.ok) {
                const txtH = await rHook.text().catch(() => '');
                throw new Error(`Webhook do Workflow Abil retornou HTTP ${rHook.status}${txtH ? ': ' + txtH.slice(0, 140) : ''}`);
            }
            pdfAnexado = Boolean(urlPdfFinal);
            resultadosDisparo.push('Webhook do Workflow da Abil acionado com sucesso');
        } finally {
            clearTimeout(timer);
        }
    }

    return {
        resultadosDisparo,
        pdfAnexado,
        diagnosticoPdf,
        mensagemEnviada: msgCombinada,
        mensagensEnviadas: [msgCombinada]
    };
}

async function enviarPropostaParaClienteAbil(dbOrFn, opcoes = {}) {
    const { dbAll, dbGet, dbRun } = _wrapDb(dbOrFn);
    const propostaId = Number(opcoes.proposta_id);
    if (!propostaId) throw new Error('ID da proposta inválido.');

    const cfg = await obterConfigAbil(dbOrFn);
    if (!cfg.possui_token) {
        const err = new Error('A integração com o CRM Abil ainda não está configurada com o Token da API.');
        err.codigo = 'ABIL_NAO_CONFIGURADA';
        throw err;
    }

    // Auto-descobrir IDs de campos personalizados na 1ª vez caso ainda estejam em branco
    if (!cfg.field_id_numero_proposta || !cfg.field_id_link_proposta) {
        try {
            const desc = await listarCamposPersonalizadosOportunidadeAbil(dbOrFn);
            const patchAuto = {};
            if (!cfg.field_id_numero_proposta && desc.sugerido.field_id_numero_proposta) {
                patchAuto.field_id_numero_proposta = desc.sugerido.field_id_numero_proposta;
                cfg.field_id_numero_proposta = desc.sugerido.field_id_numero_proposta;
            }
            if (!cfg.field_id_link_proposta && desc.sugerido.field_id_link_proposta) {
                patchAuto.field_id_link_proposta = desc.sugerido.field_id_link_proposta;
                cfg.field_id_link_proposta = desc.sugerido.field_id_link_proposta;
            }
            if (!cfg.field_id_numero_contrato && desc.sugerido.field_id_numero_contrato) {
                patchAuto.field_id_numero_contrato = desc.sugerido.field_id_numero_contrato;
                cfg.field_id_numero_contrato = desc.sugerido.field_id_numero_contrato;
            }
            if (!cfg.field_id_numero_os && desc.sugerido.field_id_numero_os) {
                patchAuto.field_id_numero_os = desc.sugerido.field_id_numero_os;
                cfg.field_id_numero_os = desc.sugerido.field_id_numero_os;
            }
            if (Object.keys(patchAuto).length > 0) {
                await salvarConfigAbil(dbOrFn, patchAuto, 'Auto-descoberta Abil');
            }
        } catch (_) {}
    }

    const prop = await dbGet('SELECT * FROM propostas WHERE id = ?', [propostaId]);
    if (!prop) throw new Error('Proposta não encontrada.');

    const linkProposta = String(opcoes.link_proposta || '').trim();
    if (!linkProposta) throw new Error('Não foi possível obter o link público da proposta.');

    const dadosContato = await resolverDadosContatoDaProposta(dbOrFn, prop);
    if (!dadosContato.whatsapp && !dadosContato.email) {
        const err = new Error(`O contato "${dadosContato.contato_nome || 'selecionado'}" não possui WhatsApp/telefone nem e-mail cadastrado no sistema. Atualize o contato antes de enviar.`);
        err.codigo = 'CONTATO_SEM_TELEFONE_EMAIL';
        throw err;
    }

    const contatosAbil = await buscarContatosNaAbil(cfg, dadosContato);
    if (!contatosAbil.length) {
        const err = new Error('Nenhuma oportunidade aberta encontrada na Abil para este contato');
        err.codigo = 'NENHUMA_OPORTUNIDADE_ABERTA';
        err.detalhe_contato = dadosContato;
        throw err;
    }

    const oportunidadesAbertas = await buscarOportunidadesAbertasPorContatos(cfg, contatosAbil);
    if (!oportunidadesAbertas.length) {
        const err = new Error('Nenhuma oportunidade aberta encontrada na Abil para este contato');
        err.codigo = 'NENHUMA_OPORTUNIDADE_ABERTA';
        err.detalhe_contato = dadosContato;
        throw err;
    }

    const idEscolhido = String(opcoes.opportunity_id || '').trim();
    const idJaVinculado = String(prop.abil_opportunity_id || '').trim();
    let oportAlvo = null;

    if (idEscolhido) {
        oportAlvo = oportunidadesAbertas.find(o => o.id === idEscolhido) || null;
    }

    // Sempre exige a seleção/confirmação da oportunidade pelo usuário antes de disparar o envio e mudar a situação para Proposta Enviada
    if (!oportAlvo) {
        const idsOps = oportunidadesAbertas.map(o => String(o.id || '').trim()).filter(Boolean);
        const mapaOutrasPropsPorLead = new Map();
        if (idsOps.length > 0) {
            try {
                const placeholders = idsOps.map(() => '?').join(',');
                const rowsVinc = await dbAll(
                    `SELECT id, codigo, origem_tela, numero_propostas_tela, abil_opportunity_id
                     FROM propostas
                     WHERE abil_opportunity_id IN (${placeholders})`,
                    idsOps
                );
                for (const rv of rowsVinc) {
                    const opIdVinc = String(rv.abil_opportunity_id || '').trim();
                    if (!opIdVinc) continue;
                    if (Number(rv.id) === Number(propostaId)) continue;
                    const numExib = obterNumeroExibicaoProposta(rv) || String(rv.id);
                    if (!mapaOutrasPropsPorLead.has(opIdVinc)) {
                        mapaOutrasPropsPorLead.set(opIdVinc, []);
                    }
                    const listaNums = mapaOutrasPropsPorLead.get(opIdVinc);
                    if (!listaNums.includes(numExib)) {
                        listaNums.push(numExib);
                    }
                }
            } catch (_) {}
        }

        const oportunidadesEnriquecidas = oportunidadesAbertas
            .map(op => Object.assign({}, op, {
                vinculada_proposta_atual: Boolean(idJaVinculado && String(op.id) === String(idJaVinculado)),
                outras_propostas_vinculadas: mapaOutrasPropsPorLead.get(String(op.id)) || []
            }))
            .sort((a, b) => {
                if (a.vinculada_proposta_atual !== b.vinculada_proposta_atual) {
                    return a.vinculada_proposta_atual ? -1 : 1;
                }
                return 0;
            });

        return {
            ok: false,
            precisa_escolher_oportunidade: true,
            oportunidades: oportunidadesEnriquecidas,
            oportunidade_vinculada_id: idJaVinculado,
            oportunidade_vinculada_nome: String(prop.abil_opportunity_nome || '').trim(),
            contato: dadosContato
        };
    }

    const ehPlural = String(prop.origem_tela || '').trim().toLowerCase() === 'propostas';
    const numeroProposta = obterNumeroExibicaoProposta(prop);
    const numeroContrato = (!ehPlural && prop.contrato && String(prop.contrato).trim())
        ? String(prop.contrato).trim().padStart(2, '0')
        : undefined;
    const statusOsNorm = String(prop.status_os || '').trim().toUpperCase();
    const numeroOs = (!ehPlural && prop.numero_os && String(prop.numero_os).trim() && statusOsNorm !== 'OS ESTORNADA')
        ? String(prop.numero_os).trim().padStart(2, '0')
        : undefined;
    const valorProposta = Number(prop.valor_total || 0);

    const stageEnviada = await resolverStageDaOportunidadePorNome(cfg, oportAlvo.pipelineId, 'Proposta Enviada').catch(() => null);

    await atualizarOportunidadeNaAbil(cfg, oportAlvo.id, {
        valor_proposta: valorProposta,
        numero_proposta: numeroProposta,
        link_proposta: linkProposta,
        numero_contrato: numeroContrato,
        numero_os: numeroOs,
        pipeline_id: (stageEnviada && stageEnviada.pipelineId) || oportAlvo.pipelineId || undefined,
        pipeline_stage_id: (stageEnviada && stageEnviada.stageId) || undefined
    });

    const contextoEnvio = {
        evento: 'enviar_proposta_cliente',
        proposta_id: propostaId,
        origem_tela: ehPlural ? 'propostas' : 'proposta',
        opportunity_id: oportAlvo.id,
        opportunity_name: oportAlvo.name,
        contact_id: oportAlvo.contactId,
        numero_proposta: numeroProposta,
        link_proposta: linkProposta,
        valor_proposta: valorProposta,
        numero_contrato: numeroContrato || '',
        numero_os: numeroOs || '',
        cliente_nome: dadosContato.cliente_nome_limpo,
        contato_nome: dadosContato.contato_nome,
        contato_whatsapp: dadosContato.whatsapp,
        contato_email: dadosContato.email,
        atendente: String(prop.atendente || opcoes.autor_nome || '').trim()
    };

    const disp = await dispararAcaoEnvioMensagemCliente(cfg, contextoEnvio, prop, {
        pdf_buffer: opcoes.pdf_buffer || null,
        pdf_filename: opcoes.pdf_filename || `Proposta_${numeroProposta}.pdf`,
        pdf_r2_public_url: opcoes.pdf_r2_public_url || '',
        pdf_public_url: opcoes.pdf_public_url || ''
    }, dbOrFn);
    const detalhesDisparo = disp.resultadosDisparo || [];
    const mensagemEnviada = disp.mensagemEnviada || '';
    const mensagensEnviadas = disp.mensagensEnviadas || [];
    const pdfAnexado = Boolean(disp.pdfAnexado);
    if (stageEnviada && stageEnviada.stageName) {
        detalhesDisparo.push(`Fase da oportunidade alterada para "${stageEnviada.stageName}" na Abil`);
    }
    const agora = agoraBrSql();

    await dbRun(
        `UPDATE propostas
         SET abil_contact_id = ?,
             abil_opportunity_id = ?,
             abil_opportunity_nome = ?,
             abil_enviado_em = ?,
             abil_ultimo_sync_em = ?,
             abil_ultimo_erro = NULL
         WHERE id = ?`,
        [oportAlvo.contactId, oportAlvo.id, oportAlvo.name, agora, agora, propostaId]
    );

    const autorAudit = String(opcoes.autor_nome || prop.atendente || 'Sistema').trim();
    const txtFaseAbilAudit = (stageEnviada && stageEnviada.stageName) ? ` · Fase Abil: ${stageEnviada.stageName}` : '';
    const txtPdfAudit = pdfAnexado ? ' · PDF anexado' : '';
    const resumoAudit = `Proposta Nº ${numeroProposta} enviada via CRM Abil para ${dadosContato.contato_nome} (Oportunidade: "${oportAlvo.name}"${txtFaseAbilAudit}${txtPdfAudit} · Valor: R$ ${valorProposta.toFixed(2)} · Link: ${linkProposta})`;
    await dbRun(
        `INSERT INTO auditoria (usuario, programa, campo, conteudo_anterior, conteudo_atual, registro_id)
         VALUES (?, 'Proposta', 'Enviar Proposta (CRM Abil)', ?, ?, ?)`,
        [autorAudit, prop.abil_opportunity_id ? `Oportunidade ${prop.abil_opportunity_id}` : 'Não enviada à Abil', resumoAudit, propostaId]
    ).catch(() => {});

    return {
        ok: true,
        opportunity_id: oportAlvo.id,
        opportunity_name: oportAlvo.name,
        contact_id: oportAlvo.contactId,
        numero_proposta: numeroProposta,
        link_proposta: linkProposta,
        valor_proposta: valorProposta,
        fase_abil_atualizada: (stageEnviada && stageEnviada.stageName) || '',
        pdf_anexado: pdfAnexado,
        pdf_filename: opcoes.pdf_filename || `Proposta_${numeroProposta}.pdf`,
        diagnostico_pdf: disp.diagnosticoPdf || null,
        detalhes_disparo: detalhesDisparo,
        mensagem_enviada: mensagemEnviada,
        mensagens_enviadas: mensagensEnviadas
    };
}

// Sincronização silenciosa e automática quando a Proposta muda de valor, vira Contrato ou gera OS
async function sincronizarCamposOportunidadeDaProposta(dbOrFn, propostaId, opcoes = {}) {
    try {
        const { dbGet, dbRun } = _wrapDb(dbOrFn);
        const pid = Number(propostaId);
        if (!pid) return { sincronizado: false, motivo: 'id_invalido' };

        const prop = await dbGet('SELECT * FROM propostas WHERE id = ?', [pid]);
        if (!prop) return { sincronizado: false, motivo: 'proposta_nao_encontrada' };

        let opportunityId = String(prop.abil_opportunity_id || '').trim();
        let contactId = String(prop.abil_contact_id || '').trim();
        let opportunityName = String(prop.abil_opportunity_nome || '').trim();

        const cfg = await obterConfigAbil(dbOrFn);
        if (!cfg.possui_token) {
            return { sincronizado: false, motivo: 'abil_sem_token' };
        }

        // Caso a proposta tenha sido aprovada/virado contrato sem ter abil_opportunity_id salvo ainda,
        // tenta localizar se existe exatamente 1 oportunidade aberta para o contato na Abil
        if (!opportunityId && opcoes.tentar_vincular_unico !== false) {
            const dadosContato = await resolverDadosContatoDaProposta(dbOrFn, prop);
            if (dadosContato.whatsapp || dadosContato.email) {
                const contatos = await buscarContatosNaAbil(cfg, dadosContato).catch(() => []);
                if (contatos.length > 0) {
                    const abertas = await buscarOportunidadesAbertasPorContatos(cfg, contatos).catch(() => []);
                    if (abertas.length === 1) {
                        opportunityId = abertas[0].id;
                        contactId = abertas[0].contactId;
                        opportunityName = abertas[0].name;
                    }
                }
            }
        }

        if (!opportunityId) {
            return { sincronizado: false, motivo: 'sem_oportunidade_vinculada' };
        }

        // Auto-descobrir IDs de Contrato e OS caso tenham sido criados depois na Abil
        if ((!cfg.field_id_numero_contrato && prop.contrato) || (!cfg.field_id_numero_os && prop.numero_os)) {
            try {
                const desc = await listarCamposPersonalizadosOportunidadeAbil(dbOrFn);
                const patch = {};
                if (!cfg.field_id_numero_proposta && desc.sugerido.field_id_numero_proposta) {
                    patch.field_id_numero_proposta = desc.sugerido.field_id_numero_proposta;
                    cfg.field_id_numero_proposta = desc.sugerido.field_id_numero_proposta;
                }
                if (!cfg.field_id_numero_contrato && desc.sugerido.field_id_numero_contrato) {
                    patch.field_id_numero_contrato = desc.sugerido.field_id_numero_contrato;
                    cfg.field_id_numero_contrato = desc.sugerido.field_id_numero_contrato;
                }
                if (!cfg.field_id_numero_os && desc.sugerido.field_id_numero_os) {
                    patch.field_id_numero_os = desc.sugerido.field_id_numero_os;
                    cfg.field_id_numero_os = desc.sugerido.field_id_numero_os;
                }
                if (Object.keys(patch).length > 0) {
                    await salvarConfigAbil(dbOrFn, patch, 'Auto-descoberta Abil');
                }
            } catch (_) {}
        }

        const ehPlural = String(prop.origem_tela || '').trim().toLowerCase() === 'propostas';
        const numeroProposta = obterNumeroExibicaoProposta(prop);
        const valorProposta = Number(prop.valor_total || 0);
        const temContrato = !ehPlural && prop.contrato && String(prop.contrato).trim();
        const numeroContrato = temContrato ? String(prop.contrato).trim().padStart(2, '0') : undefined;

        const statusOsNorm = String(prop.status_os || '').trim().toUpperCase();
        const temOsAtiva = !ehPlural && prop.numero_os && String(prop.numero_os).trim() && statusOsNorm !== 'OS ESTORNADA';
        const numeroOs = temOsAtiva ? String(prop.numero_os).trim().padStart(2, '0') : (statusOsNorm === 'OS ESTORNADA' ? '' : undefined);

        await atualizarOportunidadeNaAbil(cfg, opportunityId, {
            valor_proposta: valorProposta,
            numero_proposta: numeroProposta,
            numero_contrato: numeroContrato,
            numero_os: numeroOs
        });

        const agora = agoraBrSql();
        await dbRun(
            `UPDATE propostas
             SET abil_contact_id = COALESCE(NULLIF(TRIM(abil_contact_id), ''), ?),
                 abil_opportunity_id = ?,
                 abil_opportunity_nome = COALESCE(NULLIF(TRIM(abil_opportunity_nome), ''), ?),
                 abil_ultimo_sync_em = ?,
                 abil_ultimo_erro = NULL
             WHERE id = ?`,
            [contactId || null, opportunityId, opportunityName || null, agora, pid]
        );

        if (opcoes.registrar_auditoria) {
            const partes = [`Proposta Nº ${numeroProposta}`, `Valor R$ ${valorProposta.toFixed(2)}`];
            if (numeroContrato) partes.push(`Contrato Nº ${numeroContrato}`);
            if (numeroOs) partes.push(`OS Nº ${numeroOs}`);
            await dbRun(
                `INSERT INTO auditoria (usuario, programa, campo, conteudo_anterior, conteudo_atual, registro_id)
                 VALUES (?, 'Proposta', 'Sincronização Automática (CRM Abil)', ?, ?, ?)`,
                [
                    String(opcoes.autor_nome || 'Sistema'),
                    String(opcoes.motivo || 'Atualização'),
                    `Oportunidade Abil atualizada (${partes.join(' · ')})`,
                    pid
                ]
            ).catch(() => {});
        }

        return {
            sincronizado: true,
            opportunity_id: opportunityId,
            numero_proposta: numeroProposta,
            numero_contrato: numeroContrato || null,
            numero_os: numeroOs || null,
            valor_proposta: valorProposta
        };
    } catch (err) {
        try {
            const { dbRun } = _wrapDb(dbOrFn);
            await dbRun(
                'UPDATE propostas SET abil_ultimo_erro = ? WHERE id = ?',
                [String(err.message || err).slice(0, 300), Number(propostaId)]
            );
        } catch (_) {}
        console.warn('[ABIL-CRM] Aviso ao sincronizar proposta/contrato/OS com a Abil:', err.message);
        return { sincronizado: false, error: err.message };
    }
}

function traduzirTipoCanalMensagemAbil(rawType) {
    const t = String(rawType || '').toUpperCase();
    if (t.includes('WHATSAPP')) return 'WhatsApp';
    if (t.includes('EMAIL') || t === '3') return 'E-mail';
    if (t.includes('SMS') || t === '2') return 'SMS';
    if (t.includes('CALL') || t === '1') return 'Ligação';
    if (t.includes('IG') || t.includes('INSTAGRAM')) return 'Instagram';
    if (t.includes('FB') || t.includes('FACEBOOK')) return 'Facebook';
    if (t.includes('LIVE_CHAT') || t.includes('WEBCHAT')) return 'Webchat';
    if (t.includes('ACTIVITY')) return 'Atividade';
    return 'Mensagem';
}

async function requisitarComFallbackVersaoAbil(cfg, path, versions = ['2021-04-15', '2021-07-28', '2023-02-21']) {
    let ultimoErro = null;
    for (const ver of versions) {
        try {
            return await requisitarAbilApi(cfg, 'GET', path, undefined, { 'Version': ver });
        } catch (err) {
            ultimoErro = err;
            if (err && (err.status === 400 || err.status === 404 || err.status === 422)) {
                continue;
            }
            // Se não for erro de versão/rota, interrompe (ex.: 401/403)
            break;
        }
    }
    if (ultimoErro) throw ultimoErro;
    return {};
}

async function obterConversaLeadOportunidadeAbil(dbOrFn, opcoes = {}) {
    const cfg = await obterConfigAbil(dbOrFn);
    if (!cfg.possui_token) {
        throw new Error('A integração com o CRM Abil ainda não está configurada.');
    }
    let contactId = String(opcoes.contact_id || '').trim();
    const opportunityId = String(opcoes.opportunity_id || '').trim();

    let oportunidadeDetalhe = null;
    if (opportunityId) {
        try {
            const rOp = await requisitarAbilApi(cfg, 'GET', `/opportunities/${encodeURIComponent(opportunityId)}`);
            const opObj = (rOp && (rOp.opportunity || rOp)) || null;
            if (opObj && opObj.id) {
                const { pipelines, stages } = await obterMapaPipelinesAbil(cfg);
                if (!contactId) {
                    contactId = String((opObj.contact && opObj.contact.id) || opObj.contactId || '').trim();
                }
                oportunidadeDetalhe = {
                    id: String(opObj.id),
                    name: String(opObj.name || ''),
                    status: String(opObj.status || ''),
                    monetaryValue: Number(opObj.monetaryValue || 0),
                    pipelineName: pipelines.get(String(opObj.pipelineId || '')) || '',
                    pipelineStageName: stages.get(String(opObj.pipelineStageId || '')) || '',
                    source: String(opObj.source || ''),
                    createdAt: String(opObj.createdAt || ''),
                    updatedAt: String(opObj.updatedAt || '')
                };
            }
        } catch (_) {}
    }

    if (!contactId) {
        throw new Error('Contato da oportunidade não identificado na Abil.');
    }

    // 1. Buscar conversas vinculadas ao contato
    let conversas = [];
    try {
        const rSearch = await requisitarComFallbackVersaoAbil(
            cfg,
            `/conversations/search?locationId=${encodeURIComponent(cfg.location_id)}&contactId=${encodeURIComponent(contactId)}&limit=10`,
            ['2021-04-15', '2021-07-28']
        );
        if (Array.isArray(rSearch.conversations)) {
            conversas = rSearch.conversations;
        }
    } catch (_) {}

    const convPrincipal = conversas[0] || null;
    const conversationId = convPrincipal && convPrincipal.id ? String(convPrincipal.id) : '';

    // 2. Buscar histórico de mensagens da conversa
    const mensagens = [];
    for (const conv of conversas.slice(0, 3)) {
        if (!conv || !conv.id) continue;
        try {
            const rMsg = await requisitarComFallbackVersaoAbil(
                cfg,
                `/conversations/${encodeURIComponent(conv.id)}/messages?limit=50`,
                ['2021-04-15', '2023-02-21', '2021-07-28']
            );
            const rawList = Array.isArray(rMsg.messages)
                ? rMsg.messages
                : (rMsg.messages && Array.isArray(rMsg.messages.messages) ? rMsg.messages.messages : []);

            for (const m of rawList) {
                if (!m) continue;
                const anexos = Array.isArray(m.attachments) ? m.attachments.filter(Boolean) : [];
                const corpo = String(m.body || m.text || m.subject || m.altId || '').trim();
                const tipoStr = String(m.messageType || m.type || '');
                // Ignora eventos internos vazios de sistema sem texto nem anexo
                if (!corpo && anexos.length === 0) continue;
                mensagens.push({
                    id: String(m.id || `${conv.id}_${mensagens.length}`),
                    conversationId: String(conv.id),
                    body: corpo,
                    direction: String(m.direction || 'inbound').toLowerCase() === 'outbound' ? 'outbound' : 'inbound',
                    canal: traduzirTipoCanalMensagemAbil(tipoStr),
                    messageType: tipoStr,
                    status: String(m.status || ''),
                    dateAdded: m.dateAdded || m.createdAt || '',
                    attachments: anexos
                });
            }
        } catch (_) {}
    }

    // Ordenar mensagens da mais antiga para a mais recente
    mensagens.sort((a, b) => {
        const ta = a.dateAdded ? new Date(a.dateAdded).getTime() : 0;
        const tb = b.dateAdded ? new Date(b.dateAdded).getTime() : 0;
        return (isNaN(ta) ? 0 : ta) - (isNaN(tb) ? 0 : tb);
    });

    // 3. Buscar notas do contato/lead para ajudar a diferenciar oportunidades
    let notas = [];
    try {
        const rNotes = await requisitarAbilApi(cfg, 'GET', `/contacts/${encodeURIComponent(contactId)}/notes`);
        const rawNotes = Array.isArray(rNotes.notes) ? rNotes.notes : [];
        notas = rawNotes
            .filter(n => n && String(n.bodyText || n.body || '').trim())
            .map(n => ({
                id: String(n.id || ''),
                body: String(n.bodyText || n.body || '').trim(),
                dateAdded: n.dateAdded || ''
            }))
            .slice(0, 10);
    } catch (_) {}

    const abilUrl = conversationId
        ? `https://crm.abilcrm.com/v2/location/${encodeURIComponent(cfg.location_id)}/conversations/conversations/${encodeURIComponent(conversationId)}`
        : `https://crm.abilcrm.com/v2/location/${encodeURIComponent(cfg.location_id)}/contacts/detail/${encodeURIComponent(contactId)}`;
    const abilContactUrl = `https://crm.abilcrm.com/v2/location/${encodeURIComponent(cfg.location_id)}/contacts/detail/${encodeURIComponent(contactId)}`;

    return {
        contact_id: contactId,
        opportunity_id: opportunityId,
        conversation_id: conversationId,
        ultimo_resumo: convPrincipal ? String(convPrincipal.lastMessageBody || '') : '',
        oportunidade: oportunidadeDetalhe,
        mensagens,
        notas,
        abil_url: abilUrl,
        abil_contact_url: abilContactUrl
    };
}

async function moverFaseOportunidadeDaPropostaNaAbil(dbOrFn, propostaId, nomeFaseAlvo, opcoes = {}) {
    try {
        const { dbGet, dbRun } = _wrapDb(dbOrFn);
        const pid = Number(propostaId);
        if (!pid || !String(nomeFaseAlvo || '').trim()) {
            return { movido: false, motivo: 'parametros_invalidos' };
        }

        const prop = await dbGet('SELECT * FROM propostas WHERE id = ?', [pid]);
        if (!prop) return { movido: false, motivo: 'proposta_nao_encontrada' };

        const cfg = await obterConfigAbil(dbOrFn);
        if (!cfg.possui_token) {
            return { movido: false, motivo: 'abil_sem_token' };
        }

        let opportunityId = String(prop.abil_opportunity_id || '').trim();
        let contactId = String(prop.abil_contact_id || '').trim();
        let opportunityName = String(prop.abil_opportunity_nome || '').trim();
        let pipelineIdAtual = '';
        let stageIdAtual = '';

        if (!opportunityId && opcoes.tentar_vincular_unico !== false) {
            const dadosContato = await resolverDadosContatoDaProposta(dbOrFn, prop);
            if (dadosContato.whatsapp || dadosContato.email) {
                const contatos = await buscarContatosNaAbil(cfg, dadosContato).catch(() => []);
                if (contatos.length > 0) {
                    const abertas = await buscarOportunidadesAbertasPorContatos(cfg, contatos).catch(() => []);
                    if (abertas.length === 1) {
                        opportunityId = abertas[0].id;
                        contactId = abertas[0].contactId;
                        opportunityName = abertas[0].name;
                        pipelineIdAtual = abertas[0].pipelineId || '';
                        stageIdAtual = abertas[0].pipelineStageId || '';
                    }
                }
            }
        }

        if (!opportunityId) {
            return { movido: false, motivo: 'sem_oportunidade_vinculada' };
        }

        if (!pipelineIdAtual) {
            try {
                const rOp = await requisitarAbilApi(cfg, 'GET', `/opportunities/${encodeURIComponent(opportunityId)}`);
                const opObj = (rOp && (rOp.opportunity || rOp)) || null;
                if (opObj) {
                    pipelineIdAtual = String(opObj.pipelineId || '').trim();
                    stageIdAtual = String(opObj.pipelineStageId || '').trim();
                    if (!opportunityName && opObj.name) opportunityName = String(opObj.name).trim();
                    if (!contactId) {
                        contactId = String((opObj.contact && opObj.contact.id) || opObj.contactId || '').trim();
                    }
                }
            } catch (_) {}
        }

        const alvoStage = await resolverStageDaOportunidadePorNome(cfg, pipelineIdAtual, nomeFaseAlvo);
        if (!alvoStage || !alvoStage.stageId) {
            return { movido: false, motivo: 'fase_nao_encontrada_no_pipeline', fase_alvo: nomeFaseAlvo };
        }

        const { stages } = await obterMapaPipelinesAbil(cfg);
        const nomeStageAnterior = (stageIdAtual && stages.get(stageIdAtual)) || 'Fase anterior';

        if (alvoStage.stageId !== stageIdAtual) {
            const bodyPut = {
                pipelineStageId: alvoStage.stageId
            };
            if (alvoStage.pipelineId || pipelineIdAtual) {
                bodyPut.pipelineId = alvoStage.pipelineId || pipelineIdAtual;
            }
            try {
                await requisitarAbilApi(
                    cfg,
                    'PUT',
                    `/opportunities/${encodeURIComponent(opportunityId)}`,
                    bodyPut
                );
            } catch (errPut) {
                if (bodyPut.pipelineId && (errPut.status === 400 || errPut.status === 422)) {
                    await requisitarAbilApi(
                        cfg,
                        'PUT',
                        `/opportunities/${encodeURIComponent(opportunityId)}`,
                        { pipelineStageId: alvoStage.stageId }
                    );
                } else {
                    throw errPut;
                }
            }
        }

        const agora = agoraBrSql();
        await dbRun(
            `UPDATE propostas
             SET abil_contact_id = COALESCE(NULLIF(TRIM(abil_contact_id), ''), ?),
                 abil_opportunity_id = ?,
                 abil_opportunity_nome = COALESCE(NULLIF(TRIM(abil_opportunity_nome), ''), ?),
                 abil_ultimo_sync_em = ?,
                 abil_ultimo_erro = NULL
             WHERE id = ?`,
            [contactId || null, opportunityId, opportunityName || null, agora, pid]
        );

        await dbRun(
            `INSERT INTO auditoria (usuario, programa, campo, conteudo_anterior, conteudo_atual, registro_id)
             VALUES (?, 'Proposta', 'Fase da Oportunidade (CRM Abil)', ?, ?, ?)`,
            [
                String(opcoes.autor_nome || 'Sistema'),
                nomeStageAnterior,
                `Fase na Abil alterada para "${alvoStage.stageName}"${opcoes.motivo ? ' (' + opcoes.motivo + ')' : ''}`,
                pid
            ]
        ).catch(() => {});

        return {
            movido: true,
            opportunity_id: opportunityId,
            pipeline_id: alvoStage.pipelineId || pipelineIdAtual,
            stage_id: alvoStage.stageId,
            stage_name: alvoStage.stageName
        };
    } catch (err) {
        try {
            const { dbRun } = _wrapDb(dbOrFn);
            await dbRun(
                'UPDATE propostas SET abil_ultimo_erro = ? WHERE id = ?',
                [String(err.message || err).slice(0, 300), Number(propostaId)]
            );
        } catch (_) {}
        console.warn(`[ABIL-CRM] Aviso ao mover oportunidade da proposta #${propostaId} para "${nomeFaseAlvo}":`, err.message);
        return { movido: false, error: err.message };
    }
}

module.exports = {
    _wrapDb,
    inicializarTabelasAbil,
    obterConfigAbil,
    salvarConfigAbil,
    listarCamposPersonalizadosOportunidadeAbil,
    criarCamposFaltantesOportunidadeAbil,
    garantirCamposETagWorkflowContatoAbil,
    resolverDadosContatoDaProposta,
    enviarPropostaParaClienteAbil,
    sincronizarCamposOportunidadeDaProposta,
    moverFaseOportunidadeDaPropostaNaAbil,
    resolverStageDaOportunidadePorNome,
    obterConversaLeadOportunidadeAbil,
    gerarPdfFallbackPropostaPdfLib,
    montarMensagensEnvioPropostaAbil,
    montarMensagemEnvioPropostaAbil,
    propostaPossuiManutencaoVinculadaAbil
};
