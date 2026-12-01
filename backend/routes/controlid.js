const express = require('express');
const router = express.Router();
const axios = require('axios');

const RHID_BASE_URL = 'https://www.rhid.com.br/v2/api.svc';

// Headers padrão para chamadas RHID
const RHID_GET_HEADERS  = { 'Accept': 'application/json' };                                    // GET não deve ter Content-Type
const RHID_POST_HEADERS = { 'Accept': 'application/json', 'Content-Type': 'application/json' }; // POST/PUT precisam de Content-Type

// Sanitiza erros do RHID (remove HTML/CSS de páginas de erro)
function rhidSanitize(d) {
    if (!d) return null;
    if (typeof d === 'string') {
        return d
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .substring(0, 300);
    }
    if (typeof d === 'object') {
        return (d.message || d.detail || d.title || d.error || JSON.stringify(d)).toString().substring(0, 300);
    }
    return String(d).substring(0, 300);
}

// Credenciais padrão (fallback para variáveis de ambiente)
const DEFAULT_EMAIL    = process.env.RHID_EMAIL     || 'thais.ricci@americarental.com.br';
const DEFAULT_PASSWORD = process.env.RHID_PASSWORD  || 'g@31DOMt';

// Cache do token e listas auxiliares em memória (evita rajada simultânea de 80 logins e 320 GET /person)
let currentToken = null;
let tokenExpiresAt = null;
let tokenInFlightPromise = null;

let personsMapCache = null;
let personsCacheFetchedAt = 0;
let personsCacheExpiresAt = 0;
let personsInFlightPromise = null;

let justMapCache = null;
let justCacheExpiresAt = 0;
let justInFlightPromise = null;

function _sleepMs(ms) {
    return new Promise(r => setTimeout(r, ms));
}

function invalidarCachesRHID() {
    currentToken = null;
    tokenExpiresAt = null;
    personsMapCache = null;
    personsCacheFetchedAt = 0;
    personsCacheExpiresAt = 0;
    justMapCache = null;
    justCacheExpiresAt = 0;
}

/**
 * Busca as credenciais salvas no banco de dados.
 * Se não houver, usa as credenciais padrão.
 */
function getCredentialsFromDB(db) {
    return new Promise((resolve) => {
        db.all(
            "SELECT chave, valor FROM configuracoes_sistema WHERE chave IN ('rhid_email', 'rhid_password')",
            [],
            (err, rows) => {
                if (err || !rows || rows.length === 0) {
                    return resolve({ email: DEFAULT_EMAIL, password: DEFAULT_PASSWORD });
                }
                const map = {};
                rows.forEach(r => { map[r.chave] = r.valor; });
                resolve({
                    email: map['rhid_email'] || DEFAULT_EMAIL,
                    password: map['rhid_password'] || DEFAULT_PASSWORD
                });
            }
        );
    });
}

/**
 * Autentica no RHID e retorna o Bearer token.
 * Faz cache em memória por 3h50m e usa single-flight para evitar 80 logins paralelos.
 */
async function getRHIDToken(db, forceRefresh = false) {
    if (!forceRefresh && currentToken && tokenExpiresAt && Date.now() < tokenExpiresAt) {
        return currentToken;
    }
    if (tokenInFlightPromise) {
        return tokenInFlightPromise;
    }

    tokenInFlightPromise = (async () => {
        const { email, password } = await getCredentialsFromDB(db);
        let lastErr = null;
        for (let tent = 1; tent <= 2; tent++) {
            try {
                const response = await axios.post(`${RHID_BASE_URL}/login`, {
                    email,
                    password
                }, {
                    headers: RHID_POST_HEADERS,
                    timeout: 20000
                });

                if (response.data && response.data.accessToken) {
                    currentToken = response.data.accessToken;
                    tokenExpiresAt = Date.now() + (3 * 60 * 60 * 1000) + (50 * 60 * 1000);
                    console.log('[ControlID] Novo token RHID gerado com sucesso.');
                    return currentToken;
                }
                throw new Error('Falha ao obter accessToken na resposta.');
            } catch (error) {
                lastErr = error;
                if (tent < 2) await _sleepMs(750);
            }
        }
        console.error('[ControlID] Erro ao autenticar no RHID:', lastErr?.response?.data || lastErr?.message);
        throw new Error('Não foi possível autenticar na API do RHID. Verifique as credenciais ou tente novamente em instantes.');
    })();

    try {
        return await tokenInFlightPromise;
    } finally {
        tokenInFlightPromise = null;
    }
}

async function carregarMapaPessoasRHID(db, forceReload = false) {
    const agora = Date.now();
    if (!forceReload && personsMapCache && agora < personsCacheExpiresAt) {
        return personsMapCache;
    }
    if (personsInFlightPromise) {
        return personsInFlightPromise;
    }

    personsInFlightPromise = (async () => {
        let token = await getRHIDToken(db);
        const novoMapa = new Map();
        let start = 0;
        const pageSize = 50;
        const maxPaginas = 100;
        let pagina = 0;

        while (pagina < maxPaginas) {
            pagina++;
            let pessoasRes = null;
            let lastErr = null;
            for (let tent = 1; tent <= 2; tent++) {
                try {
                    pessoasRes = await axios.get(`${RHID_BASE_URL}/person`, {
                        headers: { ...RHID_GET_HEADERS, Authorization: `Bearer ${token}` },
                        params: { start, length: pageSize },
                        timeout: 20000
                    });
                    lastErr = null;
                    break;
                } catch (personErr) {
                    lastErr = personErr;
                    if (personErr?.response?.status === 401 && tent === 1) {
                        token = await getRHIDToken(db, true);
                    } else if (tent < 2) {
                        await _sleepMs(650);
                    }
                }
            }
            if (lastErr) {
                const msg = rhidSanitize(lastErr.response?.data) || lastErr.message;
                throw new Error(`Falha ao buscar pessoas no RHID (pág ${pagina}): ${msg}`);
            }

            const registros = pessoasRes.data?.records || (Array.isArray(pessoasRes.data) ? pessoasRes.data : []);
            if (!Array.isArray(registros) || registros.length === 0) break;

            registros.forEach(p => {
                const cpfRHID = String(p.cpf || '').replace(/\D/g, '').replace(/^0+/, '') || '0';
                if (cpfRHID && cpfRHID !== '0') {
                    novoMapa.set(cpfRHID, { id: p.id, name: p.name });
                }
            });

            if (registros.length < pageSize) break;
            start += pageSize;
        }

        personsMapCache = novoMapa;
        personsCacheFetchedAt = Date.now();
        personsCacheExpiresAt = personsCacheFetchedAt + (15 * 60 * 1000); // 15 min de cache
        console.log(`[ControlID] Lista de pessoas RHID em cache: ${novoMapa.size} CPFs.`);
        return personsMapCache;
    })();

    try {
        return await personsInFlightPromise;
    } finally {
        personsInFlightPromise = null;
    }
}

async function encontrarPessoaPorCPFRHID(db, cpfLimpo) {
    const chave = String(cpfLimpo || '').replace(/\D/g, '').replace(/^0+/, '') || '0';
    let mapa = await carregarMapaPessoasRHID(db, false);
    if (mapa.has(chave)) return mapa.get(chave);
    // Se não achou e o cache tem mais de 45s, recarrega 1 vez (caso o colaborador tenha acabado de ser cadastrado no RHID)
    if (Date.now() - personsCacheFetchedAt > 45000) {
        mapa = await carregarMapaPessoasRHID(db, true);
        if (mapa.has(chave)) return mapa.get(chave);
    }
    return null;
}

async function obterMapaJustificativasRHID(authHeader) {
    if (justMapCache && Date.now() < justCacheExpiresAt) {
        return justMapCache;
    }
    if (justInFlightPromise) {
        return justInFlightPromise;
    }
    justInFlightPromise = (async () => {
        const justMap = {};
        try {
            const justRes = await axios.get(`${RHID_BASE_URL}/justification`, {
                headers: { ...RHID_GET_HEADERS, Authorization: authHeader },
                params: { start: 0, length: 2000 },
                timeout: 15000
            });
            const justList = Array.isArray(justRes.data) ? justRes.data
                : (justRes.data?.data || justRes.data?.list || justRes.data?.items || []);
            justList.forEach(j => {
                if (j.id != null) {
                    justMap[j.id] = (j.name || j.nome || j.descricao || j.description || '');
                }
            });
            console.log(`[ControlID] Justificativas mapeadas: ${Object.keys(justMap).length} IDs.`);
        } catch (jErr) {
            // Cacheia mapa vazio por 30min quando o endpoint /justification retorna 404 para não disparar 80x por busca
        }
        justMapCache = justMap;
        justCacheExpiresAt = Date.now() + (30 * 60 * 1000);
        return justMapCache;
    })();
    try {
        return await justInFlightPromise;
    } finally {
        justInFlightPromise = null;
    }
}

// ─── ROTA: Diagnóstico da API RHID ────────────────────────────────────────────
// GET /diretoria/controlid/diagnostico
// Testa vários endpoints do RHID e retorna as respostas brutas para debug.
// Acesse em: /api/diretoria/controlid/diagnostico
router.get('/diagnostico', async (req, res) => {
    const db = req.app.get('db');
    const resultados = [];

    let authHeader;
    try {
        const token = await getRHIDToken(db);
        authHeader = `Bearer ${token}`;
        resultados.push({ endpoint: 'LOGIN', status: 'OK', info: 'Token obtido com sucesso' });
    } catch (e) {
        return res.json({ erro: 'Falha no login: ' + e.message, resultados });
    }

    // Lista de tentativas a explorar
    const tentativas = [
        { label: 'GET /person (sem params)',     method: 'get', url: `${RHID_BASE_URL}/person`,          params: {} },
        { label: 'GET /person?start=0&length=5', method: 'get', url: `${RHID_BASE_URL}/person`,          params: { start: 0, length: 5 } },
        { label: 'GET /person?cpf=',             method: 'get', url: `${RHID_BASE_URL}/person`,          params: { cpf: '00000000000' } },
        { label: 'GET /persons',                 method: 'get', url: `${RHID_BASE_URL}/persons`,         params: {} },
        { label: 'GET /employee',                method: 'get', url: `${RHID_BASE_URL}/employee`,        params: {} },
        { label: 'GET /employees',               method: 'get', url: `${RHID_BASE_URL}/employees`,       params: {} },
        { label: 'GET /timecard',                method: 'get', url: `${RHID_BASE_URL}/timecard`,        params: {} },
        { label: 'GET /apuracao_ponto (sem id)', method: 'get', url: `${RHID_BASE_URL}/apuracao_ponto`,  params: {} },
    ];

    for (const t of tentativas) {
        try {
            const r = await axios.get(t.url, {
                headers: { ...RHID_GET_HEADERS, Authorization: authHeader },
                params: t.params,
                validateStatus: () => true // não lança erro em 4xx/5xx
            });
            const bodyPreview = typeof r.data === 'string'
                ? rhidSanitize(r.data).substring(0, 200)
                : JSON.stringify(r.data).substring(0, 300);
            resultados.push({
                endpoint: t.label,
                status: r.status,
                contentType: r.headers['content-type'] || '?',
                body: bodyPreview
            });
        } catch (e) {
            resultados.push({ endpoint: t.label, status: 'EXCEPTION', body: e.message });
        }
    }

    return res.json({ resultados });
});


router.get('/credenciais', (req, res) => {
    const db = req.app.get('db');
    db.all(
        "SELECT chave, valor FROM configuracoes_sistema WHERE chave IN ('rhid_email', 'rhid_password')",
        [],
        (err, rows) => {
            const map = {};
            if (rows) rows.forEach(r => { map[r.chave] = r.valor; });
            res.json({
                email: map['rhid_email'] || DEFAULT_EMAIL,
                // Indica se há senha salva no banco, mas NÃO retorna ela
                tem_senha_salva: !!map['rhid_password']
            });
        }
    );
});

// ROTA: Salvar credenciais no banco
router.post('/credenciais', (req, res) => {
    const db = req.app.get('db');
    const { email, password } = req.body;

    if (!email) {
        return res.status(400).json({ success: false, message: 'Email é obrigatório.' });
    }

    const updates = [];
    updates.push(new Promise((resolve, reject) => {
        db.run(
            "INSERT OR REPLACE INTO configuracoes_sistema (chave, valor) VALUES ('rhid_email', ?)",
            [email.trim()],
            (err) => err ? reject(err) : resolve()
        );
    }));

    if (password && password.trim() !== '') {
        updates.push(new Promise((resolve, reject) => {
            db.run(
                "INSERT OR REPLACE INTO configuracoes_sistema (chave, valor) VALUES ('rhid_password', ?)",
                [password.trim()],
                (err) => err ? reject(err) : resolve()
            );
        }));
    }

    Promise.all(updates)
        .then(() => {
            // Invalida o cache para forçar nova autenticação com as novas credenciais
            invalidarCachesRHID();
            console.log('[ControlID] Credenciais atualizadas. Cache de token invalidado.');
            res.json({ success: true, message: 'Credenciais salvas com sucesso!' });
        })
        .catch(err => {
            console.error('[ControlID] Erro ao salvar credenciais:', err.message);
            res.status(500).json({ success: false, message: 'Erro ao salvar no banco de dados.' });
        });
});

// ROTA: Status do token
router.get('/status', async (req, res) => {
    const db = req.app.get('db');
    try {
        await getRHIDToken(db);
        res.json({
            status: 'Conectado',
            token_valido: true,
            expires_in_minutes: Math.round((tokenExpiresAt - Date.now()) / 60000)
        });
    } catch (error) {
        res.status(500).json({
            status: 'Desconectado',
            token_valido: false,
            error: error.message
        });
    }
});

// ROTA: Forçar novo login (invalida cache e reautentica)
router.post('/login', async (req, res) => {
    const db = req.app.get('db');
    try {
        invalidarCachesRHID();
        await getRHIDToken(db, true);
        res.json({ success: true, message: 'Autenticado com sucesso na Control iD (RHID).' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ROTA: Sincronização futura
router.post('/sync-funcionarios', async (req, res) => {
    const db = req.app.get('db');
    try {
        await getRHIDToken(db);
        res.json({ success: true, message: 'Sincronização iniciada.', count: 0 });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ─── HELPER: remove pontuação do CPF ─────────────────────────────────────────
function normalizarCPF(cpf) {
    if (!cpf) return '';
    return String(cpf).replace(/\D/g, '').replace(/^0+/, '');
}

// ─── ROTA: Buscar ponto de um colaborador pelo CPF e mês/ano ─────────────────
// GET /diretoria/controlid/ponto-colaborador?cpf=12345678901&mes=6&ano=2025
router.get('/ponto-colaborador', async (req, res) => {
    const db = req.app.get('db');
    const { cpf, mes, ano } = req.query;

    if (!cpf || !mes || !ano) {
        return res.status(400).json({ success: false, message: 'Parâmetros obrigatórios: cpf, mes, ano.' });
    }

    const cpfLimpo = normalizarCPF(cpf);
    if (!cpfLimpo || cpfLimpo.length < 8) {
        return res.status(400).json({ success: false, message: 'CPF inválido.' });
    }

    // Buscar cadastro do colaborador no banco APENAS para:
    // - Férias lançadas no Sistema América
    // - Horário de entrada/saída (para saber se o turno do próprio dia atual ainda está em andamento)
    // - Salário (cálculo financeiro de adicional noturno) e data de admissão
    // Faltas, folgas, escalas e atestados consideram exclusivamente o Ponto (RHID).
    let colaborador = null;
    try {
        colaborador = await new Promise(function(resolve, reject) {
            db.get(
                `SELECT id, nome_completo, salario, status, tipo_contrato, data_admissao,
                        horario_entrada, horario_saida,
                        ferias_programadas_inicio, ferias_programadas_fim,
                        ferias_fracionadas, ferias_fracionadas_tipo, ferias_fracionadas_inicio2, ferias_fracionadas_fim2
                 FROM colaboradores
                 WHERE REPLACE(REPLACE(REPLACE(cpf,'.',''),'-',''),' ','') = ?
                 ORDER BY CASE WHEN LOWER(TRIM(COALESCE(status,''))) = 'desligado' THEN 1 ELSE 0 END ASC, id DESC
                 LIMIT 1`,
                [cpfLimpo],
                function(err, row) { if (err) reject(err); else resolve(row || null); }
            );
        });
        console.log('[ControlID] colaborador CPF=' + cpfLimpo + ':', colaborador ? colaborador.nome_completo : 'NÃO ENCONTRADO');
    } catch(e) { colaborador = null; console.warn('[ControlID] Erro ao buscar cadastro:', e.message); }


    try {
        let token = await getRHIDToken(db);
        let authHeader = `Bearer ${token}`;

        // ── PASSO 1: Encontrar o idPerson pelo CPF (usando cache compartilhado de 15 min) ──
        let idPerson = null;
        let nomeRHID = null;
        const pessoa = await encontrarPessoaPorCPFRHID(db, cpfLimpo);
        if (pessoa) {
            idPerson = pessoa.id;
            nomeRHID = pessoa.name;
            // Caso getRHIDToken tenha sido renovado internamente durante carregarMapaPessoasRHID
            token = await getRHIDToken(db);
            authHeader = `Bearer ${token}`;
        }

        if (!idPerson) {
            return res.json({
                success: false,
                encontrado: false,
                message: `Colaborador com CPF ${cpf} não encontrado no RHID. Verifique se o CPF está cadastrado no sistema de ponto.`
            });
        }

        // ── PASSO 2: Calcular o período do mês ───────────────────────────────
        const mesNum = parseInt(mes, 10);
        const anoNum = parseInt(ano, 10);
        const dataIni = `${anoNum}-${String(mesNum).padStart(2, '0')}-01`;
        const ultimoDia = new Date(anoNum, mesNum, 0).getDate(); // último dia real do mês (28, 29, 30 ou 31)
        const dataFinal = `${anoNum}-${String(mesNum).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;

        // ── PASSO 3: Buscar apuração do ponto (com retry automático contra oscilação/rate-limit) ──
        let apuracaoData = null;
        let apuracaoErro = null;
        let lastApErr = null;
        for (let tentAp = 1; tentAp <= 2; tentAp++) {
            try {
                const apuracaoRes = await axios.get(`${RHID_BASE_URL}/apuracao_ponto`, {
                    headers: { ...RHID_GET_HEADERS, Authorization: authHeader },
                    params: { dataIni, dataFinal, idPerson },
                    timeout: 25000
                });
                apuracaoData = apuracaoRes.data;
                lastApErr = null;
                break;
            } catch (apErr) {
                lastApErr = apErr;
                if (apErr?.response?.status === 401 && tentAp === 1) {
                    token = await getRHIDToken(db, true);
                    authHeader = `Bearer ${token}`;
                } else if (tentAp < 2) {
                    await _sleepMs(650);
                }
            }
        }
        if (lastApErr) {
            // Captura o erro da apuração mas NÃO deixa derrubar toda a resposta.
            // O colaborador foi encontrado no RHID; só a apuração falhou.
            const rhidMsg = lastApErr.response?.data?.message || lastApErr.response?.data || lastApErr.message;
            apuracaoErro = `Apuração indisponível no RHID para ${dataIni} a ${dataFinal}: ${rhidMsg}`;
            console.warn('[ControlID] Erro ao buscar apuracao_ponto:', rhidMsg);
        }

        // ── PASSO 3b-pre: Parsear apuracaoData se vier como string da API ──────
        // O RHID às vezes retorna o array serializado como string JSON.
        // Precisamos parsear ANTES do bloco de enriquecimento (que checa Array.isArray).
        if (typeof apuracaoData === 'string') {
            try {
                apuracaoData = JSON.parse(apuracaoData);
                console.log('[ControlID] apuracaoData parseado de string para array. Length:', Array.isArray(apuracaoData) ? apuracaoData.length : 'nao-array');
            } catch(parseErr) {
                console.warn('[ControlID] Falha ao parsear apuracaoData como JSON:', parseErr.message);
            }
        }

        // ── PASSO 3b: Enriquecer dias de férias com nome da justificativa ────
        // O ControlID não retorna toolTipAlert preenchido nos dias de férias.
        // Tentamos buscar o nome via cache de justificativas (30 min); se funcionar, ótimo.
        // Independentemente, sempre rodamos a detecção por padrão de campos.
        if (Array.isArray(apuracaoData) && apuracaoData.length > 0) {
            try {
                const justMap = await obterMapaJustificativasRHID(authHeader);
                apuracaoData.forEach(d => {
                    if (d.idJustification && justMap[d.idJustification]) {
                        d.nomeJustificativa = justMap[d.idJustification];
                        const nomeLow = d.nomeJustificativa.toLowerCase();
                        if (nomeLow.includes('férias') || nomeLow.includes('ferias') || nomeLow.includes('vacation') || d.idJustification == 3916) {
                            d.toolTipAlert = d.nomeJustificativa;
                            d.isFerias = true;
                        }
                    }
                });
            } catch (jErr) {
                console.warn('[ControlID] Não foi possível buscar lista de justificativas:', jErr.message);
            }

            // Detecção 2 (SEMPRE roda): Férias por padrão de campos do RHID
            // Critério A: idJustification + zero trabalho + TODAS marcações _typeRegister='I'
            // Critério B: SAB/DOM + zero trabalho + TODAS marcações com hora=0 (ControlID injeta meia-noite nos fds de férias)
            // Dias de esquecimento de ponto NÃO passam porque têm marcações 'O' com hora != 0
            apuracaoData.forEach(d => {
                if (d.isFerias) return; // já marcado pela lookup acima

                // Ferias = justificativa do tipo 4 (idJustificationType). O idJustification e' o id de CADA
                // lancamento (ex.: 3916 so e' o lancamento do Pedro), nao do tipo. Outros tipos (5, 12...)
                // sao afastamento/abono/atestado e NAO sao ferias.
                if (d.idJustification && parseInt(d.idJustificationType) === 4) {
                    d.isFerias = true;
                    d.toolTipAlert = d.nomeJustificativa || 'Férias';
                    return;
                }

                const marcacoesF = d.listAfdtManutencao || [];
                const semTrabalho = (d.diasTrabalhados || 0) === 0 && (d.totalHorasTrabalhadas || 0) === 0;
                if (!semTrabalho) return;

                const dtStr = String(d.date || d.dateTimeStr || '').substring(0, 10);
                const dtObj = new Date(dtStr + 'T12:00:00');
                const diaSem = !isNaN(dtObj.getTime()) ? dtObj.getDay() : -1;

                // Critério A removido: justificativa + marcacoes 'I' tambem ocorre em afastamento/abono/atestado
                // (tipos 5, 12...). Ferias agora so por idJustificationType === 4 (acima) ou nome da justificativa.

                // Critério B: SAB ou DOM + todas as marcações têm hora=0 (injeção automática ControlID)
                const todasHoraZero = marcacoesF.length > 0 && marcacoesF.every(m => (m.hora || 0) === 0);
                if ((diaSem === 0 || diaSem === 6) && todasHoraZero) {
                    // So candidato: vira ferias apenas se encostado em dia de ferias confirmado (passo 2 abaixo)
                    d._fdsHoraZero = true;
                    return;
                }

                // Critério C: SAB ou DOM sem NENHUMA marcação + sem trabalho + tem idJustification nos dias vizinhos
                // (às vezes o ControlID não envia marcações nenhuma para SAB/DOM de férias)
                if ((diaSem === 0 || diaSem === 6) && marcacoesF.length === 0 && !d.faltaDiaInteiro) {
                    // Só marca como férias se o campo de status ou strHorarioContratualSimples indicar horário previsto
                    // (para não confundir com folga/DSR normal)
                    const temHorarioPrevisto = !!(d.idHorarioContratual || (d.strHorarioContratualSimples || '').trim());
                    if (temHorarioPrevisto) {
                        // Não marca automaticamente — deixa cair na lógica de folga abaixo
                        // (só usamos o critério B de hora=0 para fins de semana de férias confirmados por marcações)
                    }
                }
            });
        }

        // ── PASSO 4: Processar resposta ───────────────────────────────────────
        // Passo 2: fim de semana com marcacao zerada so conta como ferias se estiver colado em dia de
        // ferias confirmado (tipo 4 / nome). Isso inclui sab/dom dentro do periodo e evita falso positivo.
        if (Array.isArray(apuracaoData)) {
            let _mudou = true;
            while (_mudou) {
                _mudou = false;
                apuracaoData.forEach((d, i) => {
                    if (d.isFerias || !d._fdsHoraZero) return;
                    const ant = apuracaoData[i - 1];
                    const prox = apuracaoData[i + 1];
                    if ((ant && ant.isFerias) || (prox && prox.isFerias)) {
                        d.isFerias = true;
                        d.toolTipAlert = 'Férias';
                        _mudou = true;
                    }
                });
            }
        }

        // ── PASSO 4b: Férias do Sistema + Turno do Dia em Andamento pelo Sistema; Faltas/Folgas/Atestados 100% pelo Ponto ──
        if (Array.isArray(apuracaoData) && apuracaoData.length > 0) {
            const _normIsoDate = (raw) => {
                const s = String(raw || '').trim().substring(0, 10);
                if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
                const m = s.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/);
                if (m) return `${m[3]}-${m[2]}-${m[1]}`;
                return '';
            };
            const _epochDayIdx = (iso) => {
                if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
                const [yy, mm2, dd] = iso.split('-').map(Number);
                return Math.round(Date.UTC(yy, mm2 - 1, dd) / 86400000);
            };
            const _isoFromEpochIdx = (idx) => {
                const dt = new Date(idx * 86400000);
                return dt.toISOString().substring(0, 10);
            };
            const _parseHM = (s) => {
                const m = String(s || '').trim().match(/^(\d{1,2}):(\d{2})$/);
                if (!m) return null;
                const hh = parseInt(m[1], 10), mm = parseInt(m[2], 10);
                if (isNaN(hh) || isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
                return hh * 60 + mm;
            };
            // Em dias encerrados, marcações com _typeEntradaSaida === 'D' (ex.: "Falta" ou "Entrada sem saída" por esquecimento)
            // seguem estritamente o que o ponto (RHID) apurou.
            const _ehMarcacaoBatidaReal = (m) => {
                if (!m) return false;
                if (m._typeClassification === 'F' || m._typeEntradaSaida === 'D') return false;
                if (m._typeRegister === 'P' || m.isPreAssigned || m.preAssigned) return false;
                if (m.oculto === true) return false;
                const rs = String(m.reason || '').trim().toLowerCase();
                if (rs.startsWith('falta')) return false;
                return (parseInt(m.hora, 10) || 0) > 0;
            };
            const _temBatidaRealDia = (d) => {
                if ((parseInt(d.totalHorasTrabalhadas, 10) || 0) > 0) return true;
                if ((parseInt(d.horasTotalNoturno, 10) || 0) > 0) return true;
                if ((parseInt(d.horasTotalNaoExtra, 10) || 0) > 0) return true;
                if (Array.isArray(d.listAfdtManutencao) && d.listAfdtManutencao.some(_ehMarcacaoBatidaReal)) return true;
                if (Array.isArray(d.marcacoes) && d.marcacoes.some(m => {
                    if (m && typeof m === 'object' && (m._typeClassification === 'F' || m._typeEntradaSaida === 'D')) return false;
                    const h = typeof m === 'object' ? (m.hora || m.time) : m;
                    if (typeof h === 'string' && h.toLowerCase().includes('falta')) return false;
                    const dig = String(h || '').replace(/\D/g, '');
                    return dig !== '' && parseInt(dig, 10) > 0;
                })) return true;
                return false;
            };

            const nowLocalMs = Date.now() - 3 * 3600 * 1000;
            const nowLocal = new Date(nowLocalMs);
            const hojeIso = nowLocal.toISOString().substring(0, 10);
            const admIso = colaborador ? _normIsoDate(colaborador.data_admissao) : '';

            const entSisMin = colaborador ? _parseHM(colaborador.horario_entrada) : null;
            const saiSisMin = colaborador ? _parseHM(colaborador.horario_saida) : null;

            // Verifica pelo Sistema América se o turno referente ao dia dtIso ainda está em andamento (ou é futuro)
            const _turnoDiaEmAndamentoSistema = (d, dtIso) => {
                if (!dtIso) return false;
                if (dtIso > hojeIso) return true;
                const [yy, mm2, dd] = dtIso.split('-').map(Number);
                if (entSisMin !== null && saiSisMin !== null) {
                    const viraNoite = saiSisMin <= entSisMin;
                    const fimTurnoMs = Date.UTC(yy, mm2 - 1, dd + (viraNoite ? 1 : 0), Math.floor(saiSisMin / 60), saiSisMin % 60, 0) + (30 * 60 * 1000);
                    return nowLocalMs <= fimTurnoMs;
                }
                // Sem horário cadastrado no sistema: se for o próprio dia de hoje (ou madrugada seguinte com "Entrada sem saída"), ainda está aberto
                if (dtIso === hojeIso) return true;
                const idxOntem = _epochDayIdx(hojeIso) - 1;
                if (_epochDayIdx(dtIso) === idxOntem && nowLocal.getUTCHours() < 8) {
                    const temEntradaAberta = Array.isArray(d.listAfdtManutencao) && d.listAfdtManutencao.some(m => m && m._typeClassification === 'X');
                    if (temEntradaAberta) return true;
                }
                return false;
            };

            // 1. Mapa de Férias cadastradas no Sistema América (mantido conforme regra definida)
            const feriasCadastroSet = {};
            const _addRangeSet = (target, rawIni, rawFim, val) => {
                const ini = _normIsoDate(rawIni);
                const fim = _normIsoDate(rawFim) || ini;
                if (!ini || !fim || ini > fim) return;
                const i0 = _epochDayIdx(ini), i1 = _epochDayIdx(fim);
                if (i0 === null || i1 === null || (i1 - i0) > 370) return;
                for (let k = i0; k <= i1; k++) target[_isoFromEpochIdx(k)] = val;
            };
            if (colaborador) {
                if (colaborador.ferias_programadas_inicio && colaborador.ferias_programadas_fim) {
                    _addRangeSet(feriasCadastroSet, colaborador.ferias_programadas_inicio, colaborador.ferias_programadas_fim, true);
                }
                if (colaborador.ferias_fracionadas_inicio2 && colaborador.ferias_fracionadas_fim2) {
                    _addRangeSet(feriasCadastroSet, colaborador.ferias_fracionadas_inicio2, colaborador.ferias_fracionadas_fim2, true);
                }
            }

            // 2. Aplicar regras dia a dia (Faltas, Folgas e Atestados vêm 100% do Ponto RHID)
            apuracaoData.forEach(d => {
                const dtIso = _normIsoDate(d.date || d.dateTimeStr);
                const temPresenca = _temBatidaRealDia(d);
                const turnoEmAndamento = _turnoDiaEmAndamentoSistema(d, dtIso);

                // 2a. Férias cadastradas no Sistema América
                if (dtIso && feriasCadastroSet[dtIso]) {
                    d.isFerias = true;
                    d.toolTipAlert = d.toolTipAlert || 'Férias';
                    d.faltasDiasInteiro = 0;
                    d.faltaDiaInteiro = false;
                    if (!temPresenca) d.horasFaltaAtraso = 0;
                }

                // 2b. Turno do próprio dia ainda em andamento (pelo Sistema América): não considerar falta/atraso temporário
                if (turnoEmAndamento) {
                    d.faltasDiasInteiro = 0;
                    d.faltaDiaInteiro = false;
                    if (!temPresenca) {
                        d.horasFaltaAtraso = 0;
                        d.horasApenasFalta = 0;
                    }
                    return;
                }

                // 2c. Falta sem justificativa: 100% conforme o Ponto (apenas dia inteiro sem horas trabalhadas)
                const temFlagFaltaInt = d.faltaDiaInteiro === true || (parseInt(d.faltasDiasInteiro, 10) || 0) > 0 || (parseInt(d.faltaDiaInteiro, 10) || 0) > 0;
                if (temFlagFaltaInt) {
                    if (temPresenca || d.isFerias || d.isHoliday || d.folga || d.idJustification
                        || (admIso && dtIso && dtIso < admIso)) {
                        d.faltasDiasInteiro = 0;
                        d.faltaDiaInteiro = false;
                    } else if ((parseInt(d.faltasDiasInteiro, 10) || 0) <= 0) {
                        d.faltasDiasInteiro = 1;
                    }
                }
            });
        }

        // IMPORTANTE: calcular diasFerias ANTES de processarApuracao.
        // Dentro de processarApuracao ha um JSON.parse que reconstroi os objetos,
        // perdendo as propriedades isFerias setadas por referencia no bloco acima.
        const diasFeriasPre = Array.isArray(apuracaoData)
            ? apuracaoData.filter(d => d.isFerias === true).length
            : 0;
        console.log(`[ControlID] diasFeriasPre (antes de processarApuracao): ${diasFeriasPre}`);
        // --- DEBUG FERIAS ---
        if (Array.isArray(apuracaoData)) {
            console.log('[DEBUG FERIAS] apuracaoData.length:', apuracaoData.length);
            const comId3916 = apuracaoData.filter(d => d.idJustification == 3916);
            console.log('[DEBUG FERIAS] dias com idJustification==3916:', comId3916.length);
            const comIsFerias = apuracaoData.filter(d => d.isFerias === true);
            console.log('[DEBUG FERIAS] dias com isFerias===true:', comIsFerias.length);
            if (comId3916.length > 0) {
                console.log('[DEBUG FERIAS] primeiro dia 3916:', JSON.stringify(comId3916[0]).substring(0, 200));
            }
            if (apuracaoData.length > 0) {
                console.log('[DEBUG FERIAS] primeiro dia qualquer:', JSON.stringify({
                    date: apuracaoData[0].date,
                    idJustification: apuracaoData[0].idJustification,
                    isFerias: apuracaoData[0].isFerias,
                    diasTrabalhados: apuracaoData[0].diasTrabalhados
                }));
            }
        } else {
            console.log('[DEBUG FERIAS] apuracaoData NAO e array. Tipo:', typeof apuracaoData, '| valor:', String(apuracaoData).substring(0, 100));
        }
        // --- FIM DEBUG ---

        const resultado = processarApuracao(apuracaoData, mesNum, anoNum, idPerson, nomeRHID);

        // Sobrescreve diasFerias com o valor correto calculado antes do parse interno
        resultado.diasFerias = diasFeriasPre;

        // Dias de falta JUSTIFICADA inteira (atestado/justificativa sem trabalho no dia): contam no desconto de dias
        // da insalubridade, mas NAO geram DSR. Ferias e feriados ficam de fora; faltas injustificadas tambem.
        resultado.diasJustificados = Array.isArray(apuracaoData)
            ? apuracaoData.filter(d => !d.isFerias && !d.isHoliday && !d.folga && d.idJustification
                && (parseInt(d.faltasDiasInteiro) || 0) === 0
                && (parseInt(d.diasTrabalhados) || 0) === 0
                && (parseInt(d.totalHorasTrabalhadas) || 0) === 0
                && (parseInt(d.horasTotalNoturno) || 0) === 0
                && (parseInt(d.horasUteis) || 0) > 0).length
            : 0;

        // Se houve erro na apuração, sobrescreve o aviso com o erro real do RHID
        if (apuracaoErro && !resultado.aviso) {
            resultado.aviso = apuracaoErro;
        } else if (apuracaoErro) {
            resultado.aviso = apuracaoErro + ' | ' + resultado.aviso;
        }

        // Calcular horas noturnas e adicional noturno
        const _minNot = resultado.minutosNoturnos || 0;
        let _horasNotStr = '';
        let _adicionalNotVal = 0;
        if (_minNot > 0) {
            // Adicional noturno 20%: baseado nas horas brutas da coluna Total Noturno
            const _hNot = _minNot / 60; // horas decimais brutas
            const _salario = parseFloat(colaborador && colaborador.salario) || 0;
            const _hNorm = 220; // base padrão CLT
            const _valHora = _salario > 0 ? (_salario / _hNorm) : 0;
            _adicionalNotVal = Math.round(_hNot * _valHora * 0.20 * 100) / 100;
            // Formatar HH:MM com horas brutas reais
            const _hBruto = Math.floor(_minNot / 60);
            const _mBruto = _minNot % 60;
            _horasNotStr = String(_hBruto).padStart(2, '0') + ':' + String(_mBruto).padStart(2, '0');
        }

        return res.json({
            success: true,
            encontrado: true,
            idRHID: idPerson,
            nomeRHID,
            dataIni,
            dataFinal,
            horasNoturnas: _horasNotStr,
            adicionalNoturnoValor: _adicionalNotVal,
            apuracaoRaw: apuracaoData,
            apuracaoErro,
            ...resultado
        });

    } catch (error) {
        // Erro na autenticação RHID ou na busca de pessoa — esse sim é 500
        const detalhe = rhidSanitize(error.response?.data) || error.message;
        console.error('[ControlID] Erro em /ponto-colaborador:', detalhe);
        return res.status(500).json({
            success: false,
            message: 'Erro RHID: ' + detalhe
        });
    }
});

// ─── Helper: extrai horas trabalhadas de um registro diário do RHID ─────────────
function parsearHorasDia(d) {
    // Tenta vários nomes de campo que a API RHID pode usar (inclui horasTotalNoturno p/ 12x36 noturno)
    const candidatos = [
        d.horasTrabalhadas, d.horas_trabalhadas, d.totalHoras, d.total_horas,
        d.hrsTrab, d.horasLiquidas, d.horas_liquidas, d.workedHours,
        d.horasNormais, d.horas_normais, d.horasApuradas, d.horas_apuradas,
        d.totalHorasTrabalhadas, d.horasTotalNoturno, d.horasTotalNaoExtra
    ];
    let viuZero = false;
    for (const v of candidatos) {
        if (v == null || v === '') continue;
        if (typeof v === 'number') {
            if (v === 0) { viuZero = true; continue; }
            return v > 60 ? v / 60 : v; // minutos ou horas
        }
        if (typeof v === 'string') {
            const m = v.match(/^(\d+):(\d+)/);
            if (m) {
                const hDec = parseInt(m[1]) + parseInt(m[2]) / 60;
                if (hDec === 0) { viuZero = true; continue; }
                return hDec;
            }
            const n = parseFloat(v);
            if (!isNaN(n)) {
                if (n === 0) { viuZero = true; continue; }
                return n > 60 ? n / 60 : n;
            }
        }
    }
    if (viuZero) return 0;
    // Fallback: calcular por entrada/saída se disponíveis
    if (d.entrada && d.saida) {
        try {
            const [hE, mE] = String(d.entrada).split(':').map(Number);
            const [hS, mS] = String(d.saida).split(':').map(Number);
            if (!isNaN(hE) && !isNaN(hS)) {
                return Math.max(0, ((hS * 60 + mS) - (hE * 60 + mE)) / 60);
            }
        } catch (_) {}
    }
    return null; // não foi possível determinar
}

// ─── Processador flexível da apuração ─────────────────────────────────────────
const fs = require('fs');
const path = require('path');

function processarApuracao(data, mes, ano, idPerson, nomeRHID) {
    // Dias úteis do mês (seg-sáb)
    const diasNoMes = new Date(ano, mes, 0).getDate();
    let diasUteisTotal = 0;
    for (let d = 1; d <= diasNoMes; d++) {
        const ds = new Date(ano, mes - 1, d).getDay();
        if (ds !== 0) diasUteisTotal++; // exclui domingo
    }

    if (!data) {
        return {
            diasUteis: diasUteisTotal,
            diasTrabalhados: null,
            faltas: null,
            diasComHoraExtra: null,
            aviso: 'Apuração não disponível no RHID para o período informado. Preencha manualmente.'
        };
    }

    // Tenta extrair dos campos mais comuns que a API RHID pode retornar
    let diasTrabalhados = null; // TODOS os dias com presença (base para VT)
    let diasVR          = null; // Dias com >6h trabalhadas (base para VR)
    let faltas          = null;
    let dataFaltas      = [];    // Dias do mês com falta inteira (ex: [15, 20])
    let diasDsrFalta    = 0;     // Dias de DSR perdidos: 1 por SEMANA (seg-dom) com falta injustificada
    let diasComHoraExtra = null; // Dias com ≥3h extra (janta)
    let minutosNoturnos  = 0;   // Total de minutos em horário noturno (22h-5h) no mês
    let minutosNormais   = 0;   // H. Normais (diurnas não-extra, em minutos)
    let minutosExt60     = 0;   // Horas extras 60% (extraDiurna, em minutos)
    let minutosExt100    = 0;   // Horas extras 100% (extraNoturna, em minutos)
    let minutosFaltaAtrasoBruto = 0; // soma bruta de "Falta e Atraso" do RHID (min)
    let minutosFaltaDescontados = 0; // horas dos dias de falta inteira retiradas do atraso (min)
    let minutosAtraso    = 0;   // Atrasos + saída antecipada (em minutos)

    // O RHID pode retornar a resposta como uma string JSON dupla (stringificada)
    if (typeof data === 'string') {
        try {
            data = JSON.parse(data);
        } catch(e) {}
    }

    // ── Caso seja um array de registros diários ──────────────────────────────
    if (Array.isArray(data)) {
        const _ehMarcacaoBatidaApur = (m) => {
            if (!m) return false;
            if (m._typeClassification === 'F' || m._typeEntradaSaida === 'D') return false;
            if (m._typeRegister === 'P' || m.isPreAssigned || m.preAssigned) return false;
            if (m.oculto === true) return false;
            const rs = String(m.reason || '').trim().toLowerCase();
            if (rs.startsWith('falta')) return false;
            return (parseInt(m.hora, 10) || 0) > 0;
        };
        const _temBatidaRealApur = (d) => {
            if ((parseInt(d.totalHorasTrabalhadas, 10) || 0) > 0) return true;
            if ((parseInt(d.horasTotalNoturno, 10) || 0) > 0) return true;
            if ((parseInt(d.horasTotalNaoExtra, 10) || 0) > 0) return true;
            if (Array.isArray(d.listAfdtManutencao) && d.listAfdtManutencao.some(_ehMarcacaoBatidaApur)) return true;
            return false;
        };
        const _ehFaltaDiaInteiroSemJust = (d) => {
            const fi = d.faltaDiaInteiro === true ? 1 : (parseInt(d.faltasDiasInteiro, 10) || parseInt(d.faltaDiaInteiro, 10) || 0);
            if (fi <= 0) return false;
            if (d.isFerias || d.isHoliday || d.folga || d.idJustification || d.isAtestadoProntuario) return false;
            if (_temBatidaRealApur(d)) return false;
            return true;
        };

        const diasComPresenca = data.filter(d => {
            const status = (d.status || d.situacao || d.tipo || '').toString().toLowerCase();
            return status === 'normal' || status === 'trabalhado' || status === '1' ||
                   (d.entrada && d.saida) || (d.marcacoes && d.marcacoes.length >= 2) ||
                   _temBatidaRealApur(d);
        });

        diasTrabalhados = diasComPresenca.length; // VT: todos os dias com presença
        // Somar minutos noturnos de todos os dias (campo RHID: horasNoturnasNaoExtra + extraNoturna)
        minutosNoturnos = data.reduce(function(acc, d) {
            return acc + (parseInt(d.horasTotalNoturno) || 0); // horasTotalNoturno já inclui extras noturnas
        }, 0);
        minutosNormais = data.reduce(function(acc, d) {
            return acc + (parseInt(d.horasDiurnasNaoExtra) || 0);
        }, 0);
        // horaExtraDeCadaPercentual é um ARRAY paralelo a percentuaisExtra
        // ATENÇÃO: percentuaisExtra vem como STRINGS do RHID, ex: "  60,0% " ou "  100,0% "
        // Função auxiliar para normalizar: "  60,0% " → 60
        function _parsePercStr(s) {
            return Math.round(parseFloat(String(s).trim().replace(',', '.').replace('%', '')) || 0);
        }
        minutosExt60 = data.reduce(function(acc, d) {
            const percentuais = Array.isArray(d.percentuaisExtra) ? d.percentuaisExtra : [];
            const horas       = Array.isArray(d.horaExtraDeCadaPercentual) ? d.horaExtraDeCadaPercentual : [];
            var v60 = 0;
            percentuais.forEach(function(pct, i) { if (_parsePercStr(pct) === 60) v60 += (parseInt(horas[i]) || 0); });
            return acc + v60;
        }, 0);
        minutosExt100 = data.reduce(function(acc, d) {
            const percentuais = Array.isArray(d.percentuaisExtra) ? d.percentuaisExtra : [];
            const horas       = Array.isArray(d.horaExtraDeCadaPercentual) ? d.horaExtraDeCadaPercentual : [];
            var v100 = 0;
            percentuais.forEach(function(pct, i) { if (_parsePercStr(pct) === 100) v100 += (parseInt(horas[i]) || 0); });
            return acc + v100;
        }, 0);
        // Atrasos = "Falta e Atraso" do RHID MENOS as horas dos dias de FALTA INTEIRA
        // (esses dias ja entram na coluna Faltas). Em dia de falta inteira desconta-se a jornada
        // do dia (horasUteis; se nao vier, horasApenasFalta), limitada ao que o RHID lancou no dia.
        data.forEach(function(d) {
            const fa = parseInt(d.horasFaltaAtraso) || 0; // FALTA E ATRASO do PDF
            minutosFaltaAtrasoBruto += fa;
            if (_ehFaltaDiaInteiroSemJust(d) && fa > 0) {
                const jornadaDia = (parseInt(d.horasUteis) || 0) || (parseInt(d.horasApenasFalta) || 0) || fa;
                minutosFaltaDescontados += Math.min(fa, jornadaDia);
            }
        });
        minutosAtraso = minutosFaltaAtrasoBruto - minutosFaltaDescontados;
        console.log('[ControlID] atraso bruto (falta+atraso):', minutosFaltaAtrasoBruto, 'min | horas de falta descontadas:', minutosFaltaDescontados, 'min | atraso liquido:', minutosAtraso, 'min');
        console.log('[ControlID] processarApuracao → noturnos:', minutosNoturnos, 'ext60:', minutosExt60, 'ext100:', minutosExt100, 'atraso:', minutosAtraso);

        // VR: dias com > 6h trabalhadas (ou >= 2h se for sábado da escala)
        diasVR = diasComPresenca.filter(d => {
            const h = parsearHorasDia(d);
            if (h !== null) {
                let isSabado = false;
                if (d.date || d.dateTimeStr) {
                    const diaStr = String(d.date || d.dateTimeStr || '').substring(0,10);
                    if (diaStr.includes('-')) {
                        const p = diaStr.split('-');
                        if (p.length === 3) {
                            const dtStr = p[0].length === 4 ? `${p[0]}-${p[1]}-${p[2]}T12:00:00` : `${p[2]}-${p[1]}-${p[0]}T12:00:00`;
                            const dt = new Date(dtStr);
                            if (!isNaN(dt.getTime()) && dt.getDay() === 6) isSabado = true;
                        }
                    }
                }
                const isFolga = (d.dsrConsideradoMinutos > 0 || (d.diasTrabalhados === 0 && (d.horasUteis || 0) === 0));
                
                if (isSabado && !isFolga) {
                    return h >= 2;
                }
                return h > 6;
            }
            // Sem info de horas — fallback conservador: conta como VR
            return true;
        }).length;

        
        dataFaltas = data.filter(d => _ehFaltaDiaInteiroSemJust(d)).map(d => {
            const str = String(d.date || d.dateTimeStr || '').substring(0, 10);
            if (!str) return null;
            const parts = str.split('-');
            return parseInt(parts.length === 3 && parts[0].length === 4 ? parts[2] : parts[0], 10);
        }).filter(Boolean);
        
        // DSR sob faltas: perde-se 1 DSR por semana (seg-dom) que tenha ao menos 1 falta injustificada
        (function() {
            const semanas = new Set();
            dataFaltas.forEach(function(dia) {
                const dt = new Date(ano, mes - 1, dia);
                const offSeg = (dt.getDay() + 6) % 7; // 0=segunda ... 6=domingo
                semanas.add(new Date(ano, mes - 1, dia - offSeg).getTime());
            });
            diasDsrFalta = semanas.size;
        })();

        faltas = dataFaltas.length;

        diasComHoraExtra = data.filter(d => {
            const he    = parseFloat(d.horasExtras || d.horas_extras || d.extra || d.overtime || 0);
            const heMin = parseInt(d.minHE || d.minutos_extras || d.horasExtrasCalculadas || ((d.extraDiurna || 0) + (d.extraNoturna || 0)) || 0);
            const hTotais = parseInt(d.totalHorasTrabalhadas || 0);
            
            let isSabado = false;
            if (d.date || d.dateTimeStr) {
                const diaStr = String(d.date || d.dateTimeStr || '').substring(0,10);
                if (diaStr.includes('-')) {
                    const p = diaStr.split('-');
                    if (p.length === 3) {
                        const dtStr = p[0].length === 4 ? `${p[0]}-${p[1]}-${p[2]}T12:00:00` : `${p[2]}-${p[1]}-${p[0]}T12:00:00`;
                        const dt = new Date(dtStr);
                        if (!isNaN(dt.getTime()) && dt.getDay() === 6) isSabado = true;
                    }
                }
            }
            const isFolga = (d.dsrConsideradoMinutos > 0 || (d.diasTrabalhados === 0 && (d.horasUteis || 0) === 0));

            if (isFolga || isSabado) {
                return hTotais > 720; // Mais de 12 horas (em minutos)
            } else {
                return (he >= 3 || heMin >= 180) && hTotais >= 540;
            }
        }).length;
    }

    // ── Caso seja um objeto com totais ──────────────────────────────────────
    if (data && typeof data === 'object' && !Array.isArray(data)) {
        const keys = Object.keys(data);
        const find = (...names) => {
            for (const n of names) {
                const k = keys.find(k => k.toLowerCase().includes(n.toLowerCase()));
                if (k !== undefined && data[k] !== null && data[k] !== undefined) return data[k];
            }
            return null;
        };

        diasTrabalhados  = find('diasTrabalhados', 'dias_trabalhados', 'trabalhados', 'worked', 'daysWorked');
        diasVR           = find('diasVR', 'dias_vr', 'diasRefeicao', 'dias_refeicao', 'diasMaisSeis', 'dias6h', 'diasSeis');
        faltas           = find('faltas', 'ausencias', 'absences', 'falt', 'absent');
        diasComHoraExtra = find('diasHE', 'dias_he', 'horaExtra', 'overtime', 'extra', 'janta');

        // Se tiver array de dias dentro do objeto — processa também
        const arrKey = keys.find(k => Array.isArray(data[k]) && data[k].length > 0);
        if (arrKey && diasTrabalhados === null) {
            const arr = data[arrKey];
            const diasComPresenca = arr.filter(d => {
                const s = (d.status || d.situacao || '').toString().toLowerCase();
                return s === 'normal' || s === 'trabalhado' || (d.entrada && d.saida);
            });
            diasTrabalhados = diasComPresenca.length;
            diasVR = diasComPresenca.filter(d => {
                const h = parsearHorasDia(d);
                return h !== null ? h > 6 : true;
            }).length;
        }

        // Fallback: se não encontrou diasVR mas tem diasTrabalhados, usa como estimativa
        if (diasVR === null && diasTrabalhados !== null) {
            diasVR = diasTrabalhados;
        }
    }

    let payloadDebug = '';
    try {
        if (Array.isArray(data) && data.length > 0) {
            payloadDebug = 'Exemplo Dia 1: ' + JSON.stringify(data[0]).substring(0, 800);
            try { fs.writeFileSync(path.join(__dirname, '../../frontend/apuracao.txt'), JSON.stringify(data[0])); } catch(e){}
            // DEBUG AMPLIADO: gravar todos os dias para inspecionar dias de férias
            try {
                // Procura dias suspeitos de férias: toolTipAlert, justificativas, ou dias mid/late-month
                const diasSuspeitos = data.filter(d => {
                    const tip = (d.toolTipAlert || '').toLowerCase();
                    const abr = (d.abreviationJustification || '').toLowerCase();
                    const nome = (d.nomeJustificativa || '').toLowerCase();
                    const marcacoes = d.listAfdtManutencao || [];
                    const todasI = marcacoes.length > 0 && marcacoes.every(m => m._typeRegister === 'I');
                    return tip.includes('rias') || tip.includes('vacat') || abr.includes('fe') || nome.includes('rias')
                        || d.idJustification || todasI;
                });
                const debugData = {
                    totalDias: data.length,
                    diasSuspeitos: diasSuspeitos.map(d => ({
                        date: d.date || d.dateTimeStr,
                        toolTipAlert: d.toolTipAlert,
                        idJustification: d.idJustification,
                        abreviationJustification: d.abreviationJustification,
                        nomeJustificativa: d.nomeJustificativa,
                        status: d.status,
                        situacao: d.situacao,
                        tipo: d.tipo,
                        diasTrabalhados: d.diasTrabalhados,
                        totalHorasTrabalhadas: d.totalHorasTrabalhadas,
                        listAfdtManutencao: (d.listAfdtManutencao || []).map(m => ({
                            hora: m.hora, _typeRegister: m._typeRegister, isPreAssigned: m.isPreAssigned,
                            idJustification: m.idJustification, reason: m.reason
                        }))
                    })),
                    // Também salvar o dia 14 e 15 de qualquer mês para comparação
                    dia14a16: data.filter(d => {
                        const dt = String(d.date || d.dateTimeStr || '').substring(8, 10);
                        return ['14','15','16'].includes(dt);
                    }).map(d => ({
                        date: d.date || d.dateTimeStr,
                        toolTipAlert: d.toolTipAlert,
                        idJustification: d.idJustification,
                        abreviationJustification: d.abreviationJustification,
                        nomeJustificativa: d.nomeJustificativa,
                        status: d.status, diasTrabalhados: d.diasTrabalhados,
                        listAfdtManutencao: (d.listAfdtManutencao || []).map(m => ({
                            hora: m.hora, _typeRegister: m._typeRegister,
                            isPreAssigned: m.isPreAssigned, reason: m.reason,
                            idJustification: m.idJustification
                        }))
                    }))
                };
                fs.writeFileSync(path.join(__dirname, '../../frontend/apuracao_ferias_debug.txt'), JSON.stringify(debugData, null, 2));
            } catch(e){ console.warn('Debug ferias write error:', e.message); }
        } else {
            payloadDebug = JSON.stringify(data).substring(0, 800);
            try { fs.writeFileSync(path.join(__dirname, '../../frontend/apuracao.txt'), JSON.stringify(data)); } catch(e){}
        }
    } catch(e) { payloadDebug = String(data).substring(0, 800); }

    // Contar dias de férias (dias marcados como isFerias = true no enriquecimento)
    const diasFerias = Array.isArray(data) ? data.filter(d => d.isFerias === true).length : 0;

    // Soma total de minutos trabalhados — para Intermitentes
    // ATENÇÃO: totalHorasTrabalhadas já inclui horas noturnas, NÃO somar horasTotalNoturno novamente
    const minutosTotalTrabalhado = Array.isArray(data)
        ? data.reduce(function(acc, d) {
            return acc + (parseInt(d.totalHorasTrabalhadas) || 0);
          }, 0)
        : 0;

    return {
        diasUteis: diasUteisTotal,
        diasTrabalhados,
        diasVR,
        faltas,
        data_faltas: JSON.stringify(dataFaltas),
        diasDsrFalta,
        diasComHoraExtra,
        minutosNoturnos,
        minutosNormais,
        minutosExt60,
        minutosExt100,
        minutosAtraso,
        minutosFaltaAtrasoBruto,
        minutosFaltaDescontados,
        diasFerias,
        minutosTotalTrabalhado,
        aviso: (diasTrabalhados === null)
            ? 'Não foi possível interpretar a resposta do RHID. ' + payloadDebug
            : null
    };
}


module.exports = router;

