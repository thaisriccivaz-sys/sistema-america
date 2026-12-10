
// Helper para garantir que não haja duplicação de Motorista/Ajudante e reparar linhas genéricas "AVISO IMPORTANTE!"
window._rrLimparLinksVideo = function(str) {
    if (!str) return '';
    return String(str)
        .replace(/(?:📸\s*)?(?:V[ÍIíi]DEO\s*:\s*)?HTTPS?:\/\/\S+/giu, '')
        .replace(/\bV[ÍIíi]DEO\s*:\s*/giu, '')
        .replace(/\s+[—–-]\s*$/g, '')
        .replace(/^\s*[—–-]\s+/g, '')
        .trim();
};

window._rrNormNomeColab = function(s) {
    return String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
};

window._rrResolverFotoColab = function(nome, mapOpcional) {
    const fMap = mapOpcional || window._rrColabFotoMap || {};
    if (!nome || !fMap) return null;
    const rawKey = String(nome).toLowerCase().trim();
    if (fMap[rawKey]) return fMap[rawKey];
    const normKey = window._rrNormNomeColab(nome);
    if (!normKey) return null;
    if (fMap[normKey]) return fMap[normKey];
    const qParts = normKey.split(' ').filter(Boolean);
    for (const [k, url] of Object.entries(fMap)) {
        const kn = window._rrNormNomeColab(k);
        if (!kn) continue;
        if (kn === normKey || kn.startsWith(normKey) || normKey.startsWith(kn)) return url;
        const kParts = kn.split(' ').filter(Boolean);
        if (qParts.length >= 2 && qParts.every(p => kParts.includes(p))) return url;
    }
    return null;
};

window._rrEhDetalheInvalidoResumo = function(detStr) {
    if (!detStr) return true;
    const d = String(detStr)
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/^[\u{1F000}-\u{1FFFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\u{200D}\s\u26BD\u23D5\u25C6\u267B\u267F\u26AA\u26AB\u26FC🏗🎉⭕🔶💧💦⚙️📋🛒♦️♻️🔗❗⏰📞🌀🚨🦺👷🔛🌘💙💜🟦🟣🔵♿🚿🚽🧼⬜⚪🛤🧊🧑🏾‍🦽🔧🛠️🛻]+/gu, '')
        .trim();
    if (!d) return true;
    if (d.includes('[OBJECT OBJECT]')) return true;
    if (/^(?:\[OBJECT\s+OBJECT\]|CARGA|TANQUE|UTILITARIO|CAMINHAO|NOTURNO|DIURNO|AVULSO)(?:\s*[/,;-]\s*(?:\[OBJECT\s+OBJECT\]|CARGA|TANQUE|UTILITARIO|CAMINHAO|NOTURNO|DIURNO|AVULSO))*$/i.test(d)) {
        return true;
    }
    return false;
};

window._rrObterColBBaseLimpa = function(v) {
    let base = v.colBEditado || window._rrMontarColB(v);
    const suffixMark = '\nMotorista:';
    const suffIdx = base.indexOf(suffixMark);
    if (suffIdx !== -1) {
        base = base.substring(0, suffIdx);
    }
    if (!base) return '';
    if (/\?{2,}\s*ATTEND AMBIENTAL/i.test(base)) {
        base = base.replace(/\?{2,}\s*ATTEND AMBIENTAL/gi, '💦🚨 ATTEND AMBIENTAL');
    }
    base = base.replace(/\bGUARITA\s+OBRA\b/gi, 'GUARITA INDIVIDUAL OBRA')
               .replace(/\bGUARITA\s+EVENTO\b/gi, 'GUARITA INDIVIDUAL EVENTO');

    const fresh = (v && Array.isArray(v.os) && v.os.length > 0) ? window._rrMontarColB(v) : '';
    const freshLines = fresh ? fresh.split('\n') : [];

    const stripEmojis = (str) => String(str || '')
        .replace(/^[\u{1F000}-\u{1FFFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\u{200D}\s\u26BD\u23D5\u25C6\u267B\u267F\u26AA\u26AB\u26FC🏗🎉⭕🔶💧💦⚙️📋🛒♦️♻️🔗❗⏰📞🌀🚨🦺👷🔛🌘💙💜🟦🟣🔵♿🚿🚽🧼⬜⚪🛤🧊🧑🏾‍🦽🔧🛠️🛻]+/gu, '')
        .trim();

    const normCli = (str) => stripEmojis(str)
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toUpperCase().replace(/[^A-Z0-9\s]/g, '').trim().substring(0, 20).trim();

    const obsComClienteTextos = [];
    base.split('\n').forEach(l => {
        const tr = l.trim();
        const cIdx = tr.indexOf(':');
        if (cIdx !== -1 && !tr.endsWith(':')) {
            const detRaw = tr.substring(cIdx + 1).trim();
            if (window._rrEhDetalheInvalidoResumo(detRaw)) return;
            const det = detRaw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9\s]/g, '').trim();
            if (det && det.length >= 8) obsComClienteTextos.push(det);
        }
    });

    const linhasProcessadas = base.split('\n').map(line => {
        const tr = line.trim();
        if (!tr) return '';

        if (tr.indexOf(':') === -1 && /LIMPA\s+FOSSA/i.test(tr)) {
            const partesDash = tr.split(/\s+[-–]\s+/);
            if (partesDash.length > 1) {
                const detDash = partesDash.slice(1).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9\s]/g, '').trim();
                if (detDash && obsComClienteTextos.some(oc => oc.includes(detDash) || detDash.includes(oc))) {
                    return null;
                }
            }
            return null;
        }

        const cIdxCheck = tr.indexOf(':');
        if (cIdxCheck !== -1 && !tr.endsWith(':')) {
            const detAfterColon = tr.substring(cIdxCheck + 1).trim();
            if (window._rrEhDetalheInvalidoResumo(detAfterColon)) {
                return null;
            }
        }

        const temVideo = /V[ÍIíi]DEO\s*:\s*HTTPS?:\/\/|HTTPS?:\/\/[^\s]*FLUXOAR/i.test(tr);
        const temAviso = tr.includes('AVISO IMPORTANTE!') || tr.includes('VERIFICAR DETALHES!');
        if (temVideo || temAviso) {
            const colonIdx = tr.indexOf(':');
            if (colonIdx === -1) return null;
            const prefix = normCli(tr.substring(0, colonIdx));
            if (!prefix) return null;
            const matchFresh = freshLines.find(fl => {
                const cIdx = fl.indexOf(':');
                if (cIdx === -1 || fl.trim().endsWith(':')) return false;
                return normCli(fl.substring(0, cIdx)) === prefix
                    && !fl.includes('AVISO IMPORTANTE!')
                    && !fl.includes('VERIFICAR DETALHES!')
                    && !/V[ÍIíi]DEO\s*:\s*HTTPS?:\/\/|HTTPS?:\/\/[^\s]*FLUXOAR/i.test(fl);
            });
            if (matchFresh) return matchFresh;
            const semVid = window._rrLimparLinksVideo(tr.substring(colonIdx + 1));
            if (semVid && !temAviso && !window._rrEhDetalheInvalidoResumo(semVid)) {
                return tr.substring(0, colonIdx + 1) + ' ' + semVid;
            }
            return null;
        }
        return line;
    }).filter(l => l !== null);

    // Deduplicar linhas de observação com mesmo CLIENTE + DETALHE (mantendo a versão que possui ícone/emoji no início)
    const obsIndexByCore = new Map();
    const linhasDedup = [];
    for (const l of linhasProcessadas) {
        const tr = l.trim();
        const cIdx = tr.indexOf(':');
        if (cIdx !== -1 && !tr.endsWith(':')) {
            const coreKey = stripEmojis(tr).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
            if (obsIndexByCore.has(coreKey)) {
                const prevIdx = obsIndexByCore.get(coreKey);
                const prevLine = linhasDedup[prevIdx];
                if (tr.length > prevLine.trim().length) {
                    linhasDedup[prevIdx] = l;
                }
                continue;
            }
            obsIndexByCore.set(coreKey, linhasDedup.length);
        }
        linhasDedup.push(l);
    }

    return linhasDedup
        .filter((l, idx, arr) => !(l === '' && idx > 0 && arr[idx - 1] === ''))
        .join('\n')
        .replace(/^\n+/, '');
};
// ══════════════════════════════════════════════════════════════
//  RESUMO DE ROTA  –  Logística América Rental
// ══════════════════════════════════════════════════════════════

const RR_EQ = {
    'STD O':  { nome: 'STD OBRA',              icon: '💙' },
    'STD E':  { nome: 'STD EVENTO',            icon: '💜' },
    'LX O':   { nome: 'LX OBRA',               icon: '🟦' },
    'LX E':   { nome: 'LX EVENTO',             icon: '🟪' },
    'ELX O':  { nome: 'ELX OBRA',              icon: '🔵' },
    'ELX E':  { nome: 'ELX EVENTO',            icon: '🟣' },
    'SLX O':  { nome: 'ELX OBRA',              icon: '🔵' },
    'SLX E':  { nome: 'ELX EVENTO',            icon: '🟣' },
    'PCD O':  { nome: 'PCD OBRA',              icon: '♿' },
    'PCD E':  { nome: 'PCD EVENTO',            icon: '🧑🏾‍🦽' },
    'CHUVEIRO O':  { nome: 'CHUVEIRO OBRA',    icon: '🚿' },
    'CHUVEIRO E':  { nome: 'CHUVEIRO EVENTO',  icon: '🚿' },
    'HIDRAULICO O':{ nome: 'HIDRÁULICO OBRA',  icon: '🚽' },
    'HIDRAULICO E':{ nome: 'HIDRÁULICO EVENTO',icon: '🚽' },
    'MICTORIO O':  { nome: 'MICTÓRIO OBRA',    icon: '💦' },
    'MICTORIO E':  { nome: 'MICTÓRIO EVENTO',  icon: '💦' },
    'PIA II O':    { nome: 'PBII OBRA',         icon: '🧼' },
    'PIA II E':    { nome: 'PBII EVENTO',       icon: '🧼' },
    'PIA III O':   { nome: 'PBIII OBRA',        icon: '🧼' },
    'PIA III E':   { nome: 'PBIII EVENTO',      icon: '🧼' },
    'PBII O':    { nome: 'PBII OBRA',         icon: '🧼' },
    'PBII E':    { nome: 'PBII EVENTO',       icon: '🧼' },
    'PBIII O':   { nome: 'PBIII OBRA',        icon: '🧼' },
    'PBIII E':   { nome: 'PBIII EVENTO',      icon: '🧼' },
    'PB II O':    { nome: 'PBII OBRA',         icon: '🧼' },
    'PB II E':    { nome: 'PBII EVENTO',       icon: '🧼' },
    'PB III O':   { nome: 'PBIII OBRA',        icon: '🧼' },
    'PB III E':   { nome: 'PBIII EVENTO',      icon: '🧼' },
    'GUARITA INDIVIDUAL O': { nome: 'GUARITA INDIVIDUAL OBRA',  icon: '⬜' },
    'GUARITA INDIVIDUAL E': { nome: 'GUARITA INDIVIDUAL EVENTO',icon: '⬜' },
    'GUARITA DUPLA O': { nome: 'GUARITA DUPLA OBRA',   icon: '⚪' },
    'GUARITA DUPLA E': { nome: 'GUARITA DUPLA EVENTO', icon: '⚪' },
    'GUARITA INDIVIDUAL OBRA':   { nome: 'GUARITA INDIVIDUAL OBRA',  icon: '⬜' },
    'GUARITA INDIVIDUAL EVENTO': { nome: 'GUARITA INDIVIDUAL EVENTO',icon: '⬜' },
    'GUARITA DUPLA OBRA':        { nome: 'GUARITA DUPLA OBRA',       icon: '⚪' },
    'GUARITA DUPLA EVENTO':      { nome: 'GUARITA DUPLA EVENTO',     icon: '⚪' },
    'GUARITA OBRA':              { nome: 'GUARITA INDIVIDUAL OBRA',  icon: '⬜' },
    'GUARITA EVENTO':            { nome: 'GUARITA INDIVIDUAL EVENTO',icon: '⬜' },
    'GUARITA O':                 { nome: 'GUARITA INDIVIDUAL OBRA',  icon: '⬜' },
    'GUARITA E':                 { nome: 'GUARITA INDIVIDUAL EVENTO',icon: '⬜' },
    'LIMPA FOSSA':    { nome: 'LIMPA FOSSA',    icon: '💧' },
    'VISITA TECNICA': { nome: 'VISITA TÉCNICA', icon: '⚙️' },
    'CARRINHO':       { nome: 'CARRINHO',        icon: '🛞' },
    // Aliases de nome longo (SimpliRoute exporta nome completo na coluna Notas)
    'STD OBRA':    { nome: 'STD OBRA',    icon: '💙' },
    'STD EVENTO':  { nome: 'STD EVENTO',  icon: '💜' },
    'LX OBRA':     { nome: 'LX OBRA',     icon: '🟦' },
    'LX EVENTO':   { nome: 'LX EVENTO',   icon: '🟪' },
    'ELX OBRA':    { nome: 'ELX OBRA',    icon: '🔵' },
    'ELX EVENTO':  { nome: 'ELX EVENTO',  icon: '🟣' },
    'PCD OBRA':    { nome: 'PCD OBRA',    icon: '♿' },
    'PCD EVENTO':  { nome: 'PCD EVENTO',  icon: '🧑🏾‍🦽' },
    'PBII OBRA':   { nome: 'PBII OBRA',   icon: '🧼' },
    'PBII EVENTO': { nome: 'PBII EVENTO', icon: '🧼' },
    'PBIII OBRA':  { nome: 'PBIII OBRA',  icon: '🧼' },
    'PBIII EVENTO':{ nome: 'PBIII EVENTO',icon: '🧼' },
    'CHUVEIRO OBRA':  { nome: 'CHUVEIRO OBRA',  icon: '🚿' },
    'CHUVEIRO EVENTO':{ nome: 'CHUVEIRO EVENTO', icon: '🚿' },
    'MICTORIO OBRA':  { nome: 'MICTÓRIO OBRA',  icon: '💦' },
    'MICTORIO EVENTO':{ nome: 'MICTÓRIO EVENTO', icon: '💦' },
};

const RR_VAR_ICONS = {
    'LEVAR CARRINHO':          '🛒',
    '🛒':                      '🛒',
    'NOTURNO':                 '🌘',
    '🌘':                      '🌘',
    'INFORMACOES IMPORTANTES': '🚨',
    'INFORMAÇÕES IMPORTANTES': '🚨',
    '🚨':                      '🚨',
    'ATENCAO AO HORARIO':      '⏰',
    'ATENÇÃO AO HORÁRIO':      '⏰',
    '⏰':                      '⏰',
    'LEVAR EXTENSORA':         '🌀',
    '🌀':                      '🌀',
    'VAC':                     '🏗️',
    '🏗️':                      '🏗️',
    'CARRETINHA':              '🔗',
    '🔗':                      '🔗',
    'LEVAR EPI':               '🦺',
    '🦺':                      '🦺',
    'TROCA DE CABINE':         '♻️',
    '♻️':                      '♻️',
    'INTEGRACAO':              '👷',
    'INTEGRAÇÃO':              '👷',
    '👷':                      '👷',
    'APOIO DE SUCCAO':         '💧',
    'APOIO DE SUCÇÃO':         '💧',
    '💧':                      '💧',
    'AVULSO':                  '❗',
    '❗':                      '❗',
    'REPAROS':                 '🔧',
    'REPARO':                  '🔧',
    '🔧':                      '🔧',
    'MONTAGEM':                '🛠️',
    'DESMONTAGEM':             '🛠️',
    '🛠️':                      '🛠️',
    // Habilidades de veículo
    'UTILITARIO':              '🛻',
    'UTILITÁRIO':              '🛻',
    '🛻':                      '🛻',
    'BANHEIRO ITINERANTE':     '🔛',
    '🔛':                      '🔛',
};

function _rrEhApenasTipoServico(str) {
    if (!str) return false;
    const nucleo = String(str)
        .toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/^[\u{1F000}-\u{1FFFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\u{200D}\u{200C}\u{200B}\u{FEFF}\s🧑🏾‍🦽❗⭕🔗🌀🚨🔧🛠️]+/gu, '')
        .replace(/[.,;:!?-]+$/g, '')
        .trim();
    if (!nucleo) return false;
    return /^(ENTREGA|RETIRADA|MANUTENCAO|COMPRAS|VISITA|LIMPA\s+FOSSA|APOIO\s+DE\s+SUCCAO|SUCCAO|TROCA\s+DE\s+EQUIPAMENTO)(\s+(DE|DO|DA|EM|OBRA|EVENTO|AVULSA|AVULSO|TOTAL|PARCIAL|TECNICA|AMERICA|EQUIPAMENTO|SUCCAO|\d+\s*M[3³]?))*$/.test(nucleo);
}

function _rrExtrairObsValida(obsMotorista, obsInternas, servico, allowServiceName = false) {
    const limparCandidata = (raw, allowServ) => {
        if (!raw || typeof raw === 'object') return '';
        let s = window._rrLimparLinksVideo(String(raw))
            .replace(/^[,s]+|[,s]+$/g, '')
            .trim();
        if (!s || /AVISO IMPORTANTE!|VERIFICAR DETALHES!/i.test(s)) return '';
        if (window._rrEhDetalheInvalidoResumo && window._rrEhDetalheInvalidoResumo(s)) return '';
        s = s.replace(/^[\u{1F000}-\u{1FFFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\s❗⭕🔗🌀🚨]*MANUTEN[CÇ][AÃ]O\s+AVULSA\s*[-–:]\s*/iu, '').trim();
        if (!s || (window._rrEhDetalheInvalidoResumo && window._rrEhDetalheInvalidoResumo(s))) return '';
        const sNorm = s.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^[\u{1F000}-\u{1FFFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\s🧑🏾‍🦽❗⭕🔗🌀🚨🔧🛠️]+/gu, '').trim();
        const servNorm = String(servico || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^[\u{1F000}-\u{1FFFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\s🧑🏾‍🦽❗⭕🔗🌀🚨🔧🛠️]+/gu, '').trim();
        if (!allowServ) {
            if (_rrEhApenasTipoServico(s)) return '';
            if (servNorm && sNorm === servNorm) return '';
        } else {
            if (servNorm && sNorm === servNorm) return '';
        }
        return s;
    };
    const c1 = limparCandidata(obsMotorista, allowServiceName);
    if (c1) return c1;
    if (servico && /\s[-–]\s/.test(String(servico))) {
        const c3 = limparCandidata(String(servico).split(/\s[-–]\s/).slice(1).join(' - '), false);
        if (c3) return c3;
    }
    return '';
}
window._rrEhApenasTipoServico = _rrEhApenasTipoServico;
window._rrExtrairObsValida = _rrExtrairObsValida;

function _rrObsIcon(t) {
    const up = (t || '').toUpperCase();
    const icons = [];
    for (const [k, ic] of Object.entries(RR_VAR_ICONS)) {
        if (up.includes(k) && !icons.includes(ic)) {
            icons.push(ic);
        }
    }
    return icons.join('');
}

function _rrEquip(codigo) {
    const original = (codigo || '').trim().toUpperCase();
    const c = original.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    
    if (RR_EQ[c]) return RR_EQ[c];
    for (const [k, v] of Object.entries(RR_EQ)) {
        if (c.startsWith(k)) return v;
    }
    return { nome: original, icon: '' };
}

function _rrTipoServico(s) {
    const u = (s || '').toUpperCase();
    if (u.includes('ENTREGA'))   return 'ENTREGA';
    if (u.includes('RETIRADA'))  return 'RETIRADA';
    if (u.includes('MANUTENCAO AVULSA') || u.includes('MANUTENÇÃO AVULSA')) return 'AVULSA';
    if (u.includes('MANUTENCAO') || u.includes('MANUTENÇÃO')) return 'MANUTENCAO';
    if (u.includes('COMPRAS'))   return 'COMPRAS';
    return 'OUTROS';
}

function _rrParseProduto(p) {
    const m = (p || '').trim().match(/^(\d+)\s+(.+)/);
    if (m) return { qtd: parseInt(m[1]), codigo: m[2].trim() };
    return null;
}

function _rrParseNotas(notas) {
    const normalizado = (notas || '')
        .replace(/\r\r\n/g, '\n')
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n');

    const linhas = normalizado.split('\n').map(l => l.trim()).filter(Boolean);

    let servico  = '';
    const obsParts = [];
    const prodParts = [];

    for (const linha of linhas) {
        const upLinha = linha.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

        // Linha de tipo de serviço (somente se a linha inteira for o nome do serviço)
        if (_rrEhApenasTipoServico(upLinha)) {
            if (!servico) servico = linha;
            continue;
        }

        // Linha de produto: começa com número(s) seguido de espaço e código de equipamento válido
        if (/^\d+\s+\S/.test(linha) && !/^\d+\s*(HS|H|HORAS|HRS|MIN|DIAS|CABINES?)\b/i.test(upLinha)) {
            const mProd = linha.match(/^(\d+)\s+(.+)/);
            const codUp = mProd ? mProd[2].trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') : '';
            const ehEquipConhecido = Object.keys(RR_EQ).some(k => codUp === k || codUp.startsWith(k));
            if (ehEquipConhecido || /\b(STD|LX|ELX|SLX|PCD|PBII|PBIII|PB\s*II|PB\s*III|PIA|CHUVEIRO|HIDRAULICO|MICTORIO|GUARITA|LIMPA\s+FOSSA|CARRINHO|CAIXA)\b/.test(codUp)) {
                prodParts.push(linha);
                continue;
            }
        }

        // Ignorar linha de dias da semana do Pipeline (ex: "2X - TER, SEX")
        if (/^\d+X\s*-/.test(upLinha)) {
            continue;
        }

        // Ignorar links de vídeo no resumo do veículo
        const linhaSemVideo = window._rrLimparLinksVideo(linha);
        if (!linhaSemVideo) {
            continue;
        }

        // Resto é observação livre
        obsParts.push(linhaSemVideo);
    }

    return {
        servico,
        produto:  prodParts[0] || '',
        produtos: prodParts,
        obs:      obsParts.join(' — '),
    };
}

function _rrAgruparProdutos(lista) {
    const ag = {};
    lista.forEach(os => {
        // Suporta array de produtos (novo) ou produto único (retrocompativel)
        const prods = (os.produtos && os.produtos.length > 0) ? os.produtos : [os.produto];
        prods.forEach(prodStr => {
            const prod = _rrParseProduto(prodStr);
            if (!prod) return;
            const eq = _rrEquip(prod.codigo);
            const nome = eq.nome || prod.codigo;
            if (!ag[nome]) ag[nome] = { qtd: 0, icon: eq.icon };
            ag[nome].qtd += prod.qtd;
        });
    });
    return ag;
}

function _rrTipoObraEvento(lista) {
    const s = lista.map(o => (o.servico || '').toUpperCase()).join(' ');
    if (s.includes('EVENTO')) return 'EVENTO';
    return 'OBRA';
}

function _rrMontarColB(v) {
    const lines = [];

    // 1. OBS + Ícone de informações importantes (sem duplicatas)
    const obsPorChaveCore = new Map();
    const obsLinhas = [];
    v.os.forEach(os => {
        const strList = (val) => {
            if (!val) return '';
            const arr = Array.isArray(val) ? val : [val];
            return arr.map(x => (x && typeof x === 'object') ? (x.nome || x.label || x.valor || '') : String(x || '')).filter(Boolean).join(' ');
        };
        let habs = strList(os.habilidades);
        let vars = strList(os.variaveis);
        let habEq = strList(os.habilidade_equipe);
        const textoParaIcone = [os.cliente, os.obs, os.notas_raw, habs, vars, habEq].filter(Boolean).join(' ');
        let icon = _rrObsIcon(textoParaIcone);

        const temInfoImportante = textoParaIcone.toUpperCase().includes('INFORMA') && textoParaIcone.toUpperCase().includes('IMPORTANTE');
        if (temInfoImportante && !icon.includes('🚨')) {
            icon = '🚨' + icon;
        }

        if (!os.obs && !os.notas_raw && !icon) return;

        let nomeOriginal = (os.cliente || '').trim();
        let nome = nomeOriginal;
        nome = nome.replace(/^[\u{1F000}-\u{1FFFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\s\u26BD\u23D5\u25C6\u267B\u267F\u26AA\u26AB\u26FC🏗🎉⭕🔶💧💦⚙️📋🛒♦️♻️🔗❗⏰📞🌀🚨🦺👷🔛🌘💙💜🟦🟣🔵♿🚿🚽🧼⬜⚪🛤🧊🔧🛠️]+/gu, '').trim();
        nome = nome.replace(/^[\ud83c\udf00-\ud83e\uddff\u2600-\u27bf\u{1F000}-\u{1FFFF}\u2b00-\u2bff\uFE0F\s]+/gu, '').trim();
        if (nome.length > 20) {
            nome = nome.substring(0, 20).trim();
        }

        let obsExtraida = _rrExtrairObsValida(os.obs, '', os.servico);
        if (!obsExtraida && os.notas_raw) {
            const parsedRaw = _rrParseNotas(os.notas_raw);
            obsExtraida = _rrExtrairObsValida(parsedRaw.obs, '', os.servico);
        }

        let obsLimpa = (obsExtraida || '').replace(/^[\u{1F000}-\u{1FFFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\s\u26BD\u23D5\u25C6\u267B\u267F\u26AA\u26AB\u26FC🏗🎉⭕🔶💧💦⚙️📋🛒♦️♻️🔗❗⏰📞🌀🚨🦺👷🔛🌘💙💜🟦🟣🔵♿🚿🚽🧼⬜⚪🛤🧊🧑🏾‍🦽🔧🛠️]+/gu, '').trim().toUpperCase();
        if (window._rrEhDetalheInvalidoResumo && window._rrEhDetalheInvalidoResumo(obsLimpa)) {
            obsLimpa = '';
        }

        if (obsLimpa) {
            const coreKey = `${nome}: ${obsLimpa}`;
            const linhaObs = `${icon ? icon + ' ' : ''}${coreKey}`;
            if (obsPorChaveCore.has(coreKey)) {
                const idxExist = obsPorChaveCore.get(coreKey);
                if (icon && obsLinhas[idxExist].length < linhaObs.length) {
                    obsLinhas[idxExist] = linhaObs;
                }
            } else {
                obsPorChaveCore.set(coreKey, obsLinhas.length);
                obsLinhas.push(linhaObs);
            }
        }
    });
    if (obsLinhas.length) { lines.push(...obsLinhas); lines.push(''); }

    // 2. ENTREGAS
    const entregas = v.os.filter(o => o.tipo === 'ENTREGA');
    if (entregas.length) {
        const ag = _rrAgruparProdutos(entregas);
        // Usar nome do serviço real (ex: ENTREGA EVENTO) como título da seção
        const _entregaServico = entregas.map(o => (o.servico || '').replace(/^[\u{1F000}-\u{1FFFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\u{200D}\s\u{1F9BC}❗⭕🔗🌀🚨]+/gu, '').trim().toUpperCase()).find(s => s) || 'ENTREGA';
        lines.push(_entregaServico + ':');
        for (const [nome, { qtd, icon }] of Object.entries(ag))
            lines.push(`   ${icon ? icon + ' ' : ''}${qtd} × ${nome}`);
        lines.push('');
    }

    // 3. RETIRADAS
    const retiradas = v.os.filter(o => o.tipo === 'RETIRADA');
    if (retiradas.length) {
        const ag = _rrAgruparProdutos(retiradas);
        lines.push('⭕ RETIRADA:');
        for (const [nome, { qtd, icon }] of Object.entries(ag))
            lines.push(`   ${qtd} ${nome}`);
        lines.push('');
    }

    // 4. AVULSA
    const avulsas = v.os.filter(o => o.tipo === 'AVULSA');
    if (avulsas.length) {
        const ag = _rrAgruparProdutos(avulsas);
        lines.push('❗ MANUTENÇÃO AVULSA:');
        for (const [nome, { qtd, icon }] of Object.entries(ag))
            lines.push('   ' + qtd + ' × ' + nome);
        lines.push('');
    }

    // 5. MANUTENÇÕES
    const manut = v.os.filter(o => o.tipo === 'MANUTENCAO');
    if (manut.length) {
        const ag = _rrAgruparProdutos(manut);
        lines.push('MANUTENÇÃO:');
        for (const [nome, { qtd, icon }] of Object.entries(ag))
            lines.push(`   ${qtd} × ${nome}`);
        lines.push('');
    }

    // 6. OUTROS
    const outros = v.os.filter(o => o.tipo === 'OUTROS');
    if (outros.length) {
        outros.forEach(o => {
            const srvClean = String(o.servico || '').split(/\s+[-–]\s+/)[0].trim().toUpperCase();
            if (srvClean && !/LIMPA\s+FOSSA/i.test(srvClean)) {
                lines.push(srvClean);
            }
        });
        if (lines[lines.length - 1] !== '') lines.push('');
    }

    // 7. COMPRAS
    const compras = v.os.filter(o => o.tipo === 'COMPRAS');
    if (compras.length) {
        lines.push('💳Compras América:');
        compras.forEach(o => {
            const cliente = (o.cliente || '').substring(0, 25).trim();
            if (cliente) lines.push(`   ${cliente}`);
        });
        lines.push('');
    }

    return lines.join('\n');
}

// ── Estado global ──────────────────────────────────────────────
let _rrVeiculos      = [];
let _rrCurrentId     = null;
let _rrHistoricoList = [];
let _rrSearchTerm = '';
let _rrDate = null;
let _rrColabDisponiveisObs = {};
let _rrPeriodoSelecionado = 'todos'; // todos, diurno, noturno
window._rrOriginalFileBase64 = null;
window._rrOriginalFileName   = null;
window._rrDefaultNomeResumo  = '';

window._rrChangePeriodo = function(val) {
    window._rrPeriodoSelecionado = val;
    window._rrRenderColabDisponiveis();
};
window._rrColabFotoMap = {};
window._rrColabNomes   = [];

// ── Token helper ───────────────────────────────────────────────
function _rrAuthHeaders() {
    const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
    return { 'Authorization': 'Bearer ' + token };
}

// ══════════════════════════════════════════════════════════════
//  RENDER DA TELA
// ══════════════════════════════════════════════════════════════
window._rrIsThaisRicci = function() {
    try {
        if (typeof window.estaSimulandoUsuarioNormalThais === 'function' && window.estaSimulandoUsuarioNormalThais()) {
            return false;
        }
        const u = window.currentUser || JSON.parse(localStorage.getItem('erp_user') || '{}');
        const un = String(u.username || u.login || '').toLowerCase().trim();
        const nm = String(u.nome || '').toLowerCase().trim();
        return un === 'thais.ricci' || nm === 'thais.ricci' || nm.includes('thais ricci');
    } catch (e) {
        return false;
    }
};

window.rrAbrirModalEnviarRelatorio = async function() {
    if (!_rrVeiculos || !_rrVeiculos.length) {
        showToast('Importe uma planilha ou selecione um resumo salvo primeiro.', 'warning');
        return;
    }

    // Sincronizar eventuais edições nos textareas
    _rrVeiculos.forEach((v, i) => {
        const ta = document.querySelector(`.rr-textarea-edit[data-index="${i}"]`);
        if (ta) v.colBEditado = ta.value;
        const to = document.querySelector(`.rr-textarea-obs[data-index="${i}"]`);
        if (to) v.obsRoteirizador = to.value;
        const taAlt = document.querySelector(`.rr-textarea-alt[data-index="${i}"]`);
        if (taAlt) v.obsAlteracoes = taAlt.value;
    });

    const { value: emailDest, isConfirmed } = await Swal.fire({
        title: '📊 Enviar Relatório da Rota',
        html: '<p style="font-size:0.9rem;color:#475569;margin:0 0 8px;">Para qual e-mail o relatório deve ser enviado?<br><small style="color:#94a3b8;">(Para mais de um destinatário, separe por vírgula)</small></p>',
        input: 'text',
        inputPlaceholder: 'exemplo@americarental.com.br',
        inputValue: 'thais.ricci@americarental.com.br',
        showCancelButton: true,
        confirmButtonText: '<i class="ph ph-paper-plane-tilt"></i> Enviar Relatório',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#7c3aed',
        inputValidator: (val) => {
            if (!val || !val.trim() || !val.includes('@')) {
                return 'Digite pelo menos um e-mail válido.';
            }
        }
    });

    if (!isConfirmed || !emailDest) return;

    const btn = document.getElementById('rr-btn-enviar-relatorio');
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="ph ph-spinner ph-spin"></i> Enviando...';
    }

    try {
        const sel = document.getElementById('rr-historico-select');
        const histOptText = (sel && sel.selectedIndex > 0 && sel.options[sel.selectedIndex])
            ? sel.options[sel.selectedIndex].textContent.replace(/\s*\([^)]*\)\s*$/, '').trim()
            : '';
        const nomeResumo = histOptText || window._rrDefaultNomeResumo || window._rrDataRotaAtual || new Date().toLocaleDateString('pt-BR');

        const res = await fetch('/api/logistica/resumo-rota/enviar-relatorio', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ..._rrAuthHeaders() },
            body: JSON.stringify({
                email: emailDest.trim(),
                nome: nomeResumo,
                dataRota: window._rrDataRotaAtual || null,
                veiculos: _rrVeiculos
            })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
            throw new Error(data.error || 'Erro ao enviar relatório.');
        }
        showToast((data.mensal ? '✅ 2 relatórios enviados (resumo do dia + acumulado do mês) para ' : '✅ Relatório do dia enviado para ') + (data.sentTo || [emailDest]).join(', ') + '!', 'success');
    } catch (e) {
        console.error('[RR] Erro ao enviar relatório:', e);
        showToast('Erro ao enviar relatório: ' + e.message, 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }
    }
};

window.renderResumoRota = function() {
    const container = document.getElementById('resumo-rota-container');
    if (!container) return;
    container.innerHTML = `
    <div style="background:#2d9e5f;padding:20px 24px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
        <div style="display:flex;align-items:center;gap:14px;">
            <div style="background:rgba(255,255,255,0.15);border-radius:12px;padding:10px 14px;">
                <i class="ph ph-list-bullets" style="font-size:1.8rem;color:#fff;"></i>
            </div>
            <div>
                <h2 style="margin:0;color:#fff;font-size:1.4rem;font-weight:700;">Resumo de Rota</h2>
                <select id="rr-historico-select" onchange="window.rrCarregarHistorico(this.value)"
                    style="margin-top:4px;padding:4px 10px;border-radius:4px;border:none;outline:none;font-size:0.85rem;color:#1e293b;background:#fff;cursor:pointer;min-width:220px;">
                    <option value="">Carregando histórico...</option>
                </select>
            </div>
        </div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
            <label style="background:#fff;color:#2d9e5f;border-radius:8px;padding:9px 18px;font-weight:700;font-size:0.9rem;cursor:pointer;display:flex;align-items:center;gap:7px;box-shadow:0 2px 8px rgba(0,0,0,0.15);">
                <i class="ph ph-upload-simple"></i> Importar Planilha
                <input type="file" accept=".xlsx" style="display:none;" onchange="window.rrImportarPlanilha(this)">
            </label>
            <button id="rr-btn-limpar-resumo" onclick="window.rrLimparResumo()"
                style="background:rgba(255,255,255,0.15);color:#fff;border:1px solid rgba(255,255,255,0.4);border-radius:8px;padding:9px 18px;font-weight:700;font-size:0.9rem;cursor:pointer;display:flex;align-items:center;gap:7px;" title="Limpa o resumo atual da tela">
                <i class="ph ph-eraser"></i> Limpar
            </button>
            <button id="rr-btn-salvar" onclick="window.rrSalvarResumo()"
                style="background:#2563eb;color:#fff;border:1px solid #1d4ed8;border-radius:8px;padding:9px 18px;font-weight:700;font-size:0.9rem;cursor:pointer;display:none;align-items:center;gap:7px;box-shadow:0 2px 8px rgba(37,99,235,0.4);">
                <i class="ph ph-floppy-disk"></i> Salvar
            </button>
            ${window._rrIsThaisRicci && window._rrIsThaisRicci() ? `
            <button id="rr-btn-enviar-relatorio" onclick="window.rrAbrirModalEnviarRelatorio()"
                style="background:#7c3aed;color:#fff;border:1px solid #6d28d9;border-radius:8px;padding:9px 18px;font-weight:700;font-size:0.9rem;cursor:pointer;display:flex;align-items:center;gap:7px;box-shadow:0 2px 8px rgba(124,58,237,0.4);" title="Enviar relatório executivo da rota por e-mail">
                <i class="ph ph-paper-plane-tilt"></i> Enviar Relatório
            </button>` : ''}
            <button id="rr-btn-exportar" onclick="window.rrExportarExcel()"
                style="background:rgba(255,255,255,0.2);color:#fff;border:1px solid rgba(255,255,255,0.4);border-radius:8px;padding:9px 18px;font-weight:700;font-size:0.9rem;cursor:pointer;display:none;align-items:center;gap:7px;">
                <i class="ph ph-microsoft-excel-logo"></i> Exportar Resumo
            </button>
            <button id="rr-btn-baixar-original" onclick="window.rrBaixarOriginal()"
                style="background:rgba(255,255,255,0.2);color:#fff;border:1px solid rgba(255,255,255,0.4);border-radius:8px;padding:9px 18px;font-weight:700;font-size:0.9rem;cursor:pointer;display:none;align-items:center;gap:7px;">
                <i class="ph ph-file-xls"></i> Baixar Rota Original
            </button>
        </div>
    </div>
    <div id="rr-corpo" style="padding:20px;"></div>`;

    if (!document.getElementById('rr-colabs-list')) {
        const dl = document.createElement('datalist');
        dl.id = 'rr-colabs-list';
        document.body.appendChild(dl);
    }
    if (!window._rrColabNomes.length) {
        window._rrCarregarDicionarioColaboradores();
    } else {
        window._rrAtualizarDatalistColabs();
    }

    _rrRenderCorpo();
    window.rrListarHistorico();
};

// ══════════════════════════════════════════════════════════════
//  HISTÓRICO
// ══════════════════════════════════════════════════════════════
window.rrListarHistorico = async function() {
    const sel = document.getElementById('rr-historico-select');
    if (!sel) return;
    try {
        const res = await fetch('/api/logistica/resumo-rota', { headers: _rrAuthHeaders() });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        _rrHistoricoList = await res.json();

        // Desativa o onchange temporariamente para não disparar rrCarregarHistorico('') ao reconstruir as options
        const savedOnchange = sel.onchange;
        sel.onchange = null;

        if (!_rrHistoricoList.length) {
            sel.innerHTML = '<option value="">Nenhum resumo salvo ainda</option>';
            sel.onchange = savedOnchange;
            return;
        }
        sel.innerHTML = '<option value="">Selecione um resumo anterior...</option>';
        _rrHistoricoList.forEach(h => {
            const opt = document.createElement('option');
            opt.value = h.id;
            opt.textContent = h.nome + (h.usuario_nome ? ' (' + h.usuario_nome + ')' : '');
            sel.appendChild(opt);
        });
        if (_rrCurrentId) sel.value = _rrCurrentId;

        // Restaura o onchange após reconstruir as options
        sel.onchange = savedOnchange;
    } catch (e) {
        console.error('[RR] Erro ao listar histórico:', e);
        sel.innerHTML = '<option value="">Erro ao carregar histórico</option>';
    }
};


window.rrCarregarHistorico = async function(id) {
    const btnExportar = document.getElementById('rr-btn-exportar');
    const btnOrig     = document.getElementById('rr-btn-baixar-original');

    if (!id) {
        _rrVeiculos  = [];
        _rrCurrentId = null;
        window._rrOriginalFileBase64 = null;
        window._rrOriginalFileName   = null;
        window._rrDataRotaAtual = null;
        _rrRenderCorpo();
        if (typeof window._rrCapturarSnapshot === "function") window._rrCapturarSnapshot();
        const btnSalvar = document.getElementById('rr-btn-salvar');
        if (btnSalvar) btnSalvar.style.display = 'none';
        if (btnExportar) btnExportar.style.display = 'none';
        if (btnOrig)     btnOrig.style.display = 'none';
        const btnExcluir = document.getElementById('rr-btn-excluir');
        if (btnExcluir) btnExcluir.style.display = 'none';
        return;
    }

    try {
        const res = await fetch('/api/logistica/resumo-rota/' + id, { headers: _rrAuthHeaders() });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (!data || !data.dados) throw new Error('Sem dados');

        const dadosObj = JSON.parse(data.dados);
        if (Array.isArray(dadosObj)) {
            _rrVeiculos = dadosObj;
            window._rrOriginalFileBase64 = null;
            window._rrOriginalFileName   = null;
        } else {
            _rrVeiculos = dadosObj.veiculos || [];
            window._rrOriginalFileBase64 = dadosObj.originalFileBase64 || null;
            window._rrOriginalFileName   = dadosObj.originalFileName   || null;
        }

        // Limpa disponibilidade antiga (pode estar desatualizada se o resumo é de outro dia)
        // Re-aplica fotos pois sao campos transientes (nao salvos no JSON do banco)
        _rrVeiculos.forEach(v => {
            v._dispMotorista = null;
            v._dispAjudante = null;
            v._fotoMotorista = window._rrResolverFotoColab(v.motorista);
            v._fotoAjudante  = window._rrResolverFotoColab(v.ajudante);
        });

        // Tenta extrair a data do nome (formato "DD-MM-YYYY ...") para re-consultar disponibilidade
        const nomeResumo = data.nome || '';
        if (nomeResumo) window._rrDefaultNomeResumo = nomeResumo;
        const mData = nomeResumo.match(/(\d{2})-(\d{2})-(\d{4})/);
        const dataHistorico = mData ? `${mData[3]}-${mData[2]}-${mData[1]}` : null;
        window._rrDataRotaAtual = dataHistorico;

        _rrCurrentId = data.id;
        _rrRenderCorpo(); // renderiza sem disp (limpo)
        const btnSalvar = document.getElementById('rr-btn-salvar');
        if (btnSalvar) btnSalvar.style.display = 'flex';
        if (btnExportar) btnExportar.style.display = 'flex';
        if (btnOrig) btnOrig.style.display = window._rrOriginalFileBase64 ? 'flex' : 'none';
        
        const btnExcluir = document.getElementById('rr-btn-excluir');
        if (btnExcluir) btnExcluir.style.display = 'flex';

        // Re-consulta disponibilidade em background se tiver data detectada
        if (dataHistorico) {
            const nomesRota = new Set();
            _rrVeiculos.forEach(v => {
                if (v.motorista && v.motorista.trim()) nomesRota.add(v.motorista.trim());
                if (v.ajudante  && v.ajudante.trim())  nomesRota.add(v.ajudante.trim());
            });
            if (nomesRota.size > 0) {
                try {
                    const nomesParam = Array.from(nomesRota).join(',');
                    const resDisp = await fetch(
                        `/api/logistica/disponibilidade-rota?data=${dataHistorico}&nomes=${encodeURIComponent(nomesParam)}`,
                        { headers: _rrAuthHeaders() }
                    );
                    if (resDisp.ok) {
                        const dispMap = await resDisp.json();
                        _rrVeiculos.forEach(v => {
                            const motKey = (v.motorista || '').trim().toLowerCase();
                            const ajuKey = (v.ajudante  || '').trim().toLowerCase();
                            v._dispMotorista = dispMap[motKey] || null;
                            v._dispAjudante  = dispMap[ajuKey] || null;
                        });
                        _rrRenderCorpo(); // re-renderiza com disponibilidade atualizada
                    }
                } catch(e) {
                    console.warn('[RR] Não foi possível verificar disponibilidade no histórico:', e.message);
                }
            }
        }

        showToast('Resumo carregado!', 'success');
    } catch (e) {
        console.error('[RR] Erro ao carregar histórico:', e);
        showToast('Erro ao carregar resumo: ' + e.message, 'error');
    }
};



window.rrBaixarOriginal = function() {
    if (!window._rrOriginalFileBase64) {
        showToast('Planilha original não disponível neste resumo.', 'error');
        return;
    }
    const a = document.createElement('a');
    a.href     = window._rrOriginalFileBase64;
    a.download = window._rrOriginalFileName || 'SimpliRoute_Original.xlsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
};

// ══════════════════════════════════════════════════════════════
//  IMPORTAR E PROCESSAR
// ══════════════════════════════════════════════════════════════
// Limpa o resumo atual sem recarregar a página
window.rrLimparResumo = function() {
    _rrVeiculos  = [];
    _rrCurrentId = null;
    window._rrOriginalFileBase64 = null;
    window._rrOriginalFileName   = null;
    _rrRenderCorpo();
    if (typeof window._rrCapturarSnapshot === "function") window._rrCapturarSnapshot();
    const btnSalvar = document.getElementById('rr-btn-salvar');
    const btnExp  = document.getElementById('rr-btn-exportar');
    const btnOrig = document.getElementById('rr-btn-baixar-original');
    if (btnSalvar) btnSalvar.style.display = 'none';
    if (btnExp)  btnExp.style.display  = 'none';
    if (btnOrig) btnOrig.style.display = 'none';
    const sel = document.getElementById('rr-historico-select');
    if (sel) sel.value = '';
    showToast('Resumo limpo.', 'success');
};

window.rrImportarPlanilha = async function(input) {
    const file = input.files[0];
    if (!file) return;

    // Limpa o resumo atual antes de carregar a nova planilha
    _rrVeiculos  = [];
    _rrCurrentId = null;
    window._rrOriginalFileBase64 = null;
    window._rrOriginalFileName   = null;
    _rrRenderCorpo(); // mostra estado vazio enquanto processa

    // Salvar Base64 do arquivo original para histórico
    const reader = new FileReader();
    reader.onload = e => {
        window._rrOriginalFileBase64 = e.target.result;
        window._rrOriginalFileName   = file.name;
    };
    reader.readAsDataURL(file);

    const buf = await file.arrayBuffer();
    let rows = [];
    try {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(buf);
        const ws = wb.worksheets[0];
        ws.eachRow((row, n) => { if (n > 1) rows.push(row.values); });
    } catch(e) {
        showToast('Erro ao ler planilha: ' + e.message, 'error');
        return;
    }
    if (!rows.length) { showToast('Planilha vazia.', 'error'); return; }

    // ── Helper: ExcelJS retorna células com quebra de linha como objeto {richText:[...]}
    // em vez de string simples. Essa função extrai o texto de qualquer formato.
    function _rrCellStr(val) {
        if (!val && val !== 0) return '';
        if (typeof val === 'string') return val;
        if (typeof val === 'number') return String(val);
        if (val && Array.isArray(val.richText)) return val.richText.map(function(rt) { return rt.text || ''; }).join('');
        if (val && typeof val.text === 'string') return val.text;
        if (val && val.result !== undefined) return String(val.result);
        return String(val);
    }

    const map = {};
    rows.forEach(r => {
        // ExcelJS row.values é 1-based
        // Col 7  = Veículo
        // Col 5  = Motorista
        // Col 6  = Co-pilotos (Ajudante)
        // Col 8  = Título (cliente / nome da OS)
        // Col 29 = Observações
        // Col 36 = Notas (tipo de serviço + produto)
        // Col 23 = Load (qtd banheiro principal)
        // Col 24 = Load 2
        // Col 25 = Load 3
        // Col 26 = Load 4
        const veiculo   = _rrCellStr(r[7]).trim();
        if (!veiculo) return;
        const motorista = _rrCellStr(r[5]).replace(/^[\p{Emoji}\u{1F300}-\u{1FFFF}\u2600-\u26FF\u2700-\u27BF\s]+/u, '').trim();
        const ajudante  = _rrCellStr(r[6]).replace(/^[\p{Emoji}\u{1F300}-\u{1FFFF}\u2600-\u26FF\u2700-\u27BF\s]+/u, '').trim();
        const cliente   = _rrCellStr(r[8]).trim();
        const obsCol    = _rrCellStr(r[29]).trim();
        let notas       = _rrCellStr(r[36]).trim();

        // ── FALLBACK: quando SimpliRoute não exporta a col Notas ──────────────
        // Reconstruir notas a partir do Título (emojis) + colunas Load
        if (!notas) {
            const load1 = parseInt(r[23]) || 0; // banheiro STD principal (obra)
            const load2 = parseInt(r[24]) || 0; // ELX / STD evento / Retirada
            const load3 = parseInt(r[25]) || 0; // PCD / grande evento (🦽)
            const load4 = parseInt(r[26]) || 0;
            const titulo = cliente; // col 8 = Título = nome do cliente com emojis
            const tUp = titulo.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

            // Detectar tipo de serviço pelos emojis do Título
            const isEvento   = titulo.includes('💜') || titulo.includes('🟪');
            const isRetirada = titulo.includes('⭕');
            const isAvulsa   = titulo.includes('❗') || tUp.includes('AVULSA') || tUp.includes('AVULSO');
            const isCarret   = titulo.includes('🔗');
            const isPCD      = titulo.includes('🦽') || titulo.includes('♿');
            const isEntrega  = !isRetirada; // padrão é entrega/manutenção

            // Linha de serviço
            let servicoLine = '';
            if (isRetirada) servicoLine = 'RETIRADA OBRA TOTAL';
            else if (isAvulsa) servicoLine = isEvento ? 'MANUTENCAO AVULSA EVENTO' : 'MANUTENCAO AVULSA OBRA';
            else if (isEvento) servicoLine = 'ENTREGA EVENTO';
            else servicoLine = 'MANUTENCAO OBRA';

            // Linhas de produto
            const prodLines = [];
            if (load3 > 0) {
                // Load 3 = total da carga (eventos grandes com carretinha)
                // No padrão com 🦽: PCD EVENTO
                if (isPCD) prodLines.push(`${load3} PCD EVENTO`);
                else if (isEvento) prodLines.push(`${load3} STD EVENTO`);
                else prodLines.push(`${load3} STD OBRA`);
            }
            if (load2 > 0) {
                if (isEvento) prodLines.push(`${load2} STD EVENTO`);
                else if (isRetirada && load1 > 0) {/* load2 em retirada = parte do total, load1 já conta */}
                else prodLines.push(`${load2} ELX OBRA`);
            }
            if (load1 > 0) {
                if (isEvento) prodLines.push(`${load1} STD EVENTO`);
                else prodLines.push(`${load1} STD OBRA`);
            }
            if (load4 > 0) prodLines.push(`${load4} STD OBRA`);

            if (servicoLine || prodLines.length > 0) {
                notas = [servicoLine, ...prodLines].filter(Boolean).join('\n');
            }
        }
        // ─────────────────────────────────────────────────────────────────────

        if (!map[veiculo]) map[veiculo] = { veiculo, motorista, ajudante, os: [] };
        // Atualiza motorista se estiver vazio (primeiras linhas podem ter emoji diferente)
        if (!map[veiculo].motorista && motorista) map[veiculo].motorista = motorista;
        if (!map[veiculo].ajudante  && ajudante)  map[veiculo].ajudante  = ajudante;

        const numero_os = (r[3] || '').toString().trim(); // Col 3 = Referência ID = numero_os no sistema
        const p = _rrParseNotas(notas);

        // ── DIAGNÓSTICO: logar cada linha processada ────────────────────────────
        const _clienteCurto = (cliente || '').substring(0, 25);
        if (notas) {
            console.log('[RR-DIAG] cliente="' + _clienteCurto + '" | notas_raw="' + notas.replace(/\r\r\n|\r\n|\r|\n/g, '↵').substring(0, 60) + '"');
            console.log('          → servico="' + p.servico + '" | tipo=' + _rrTipoServico(p.servico) + ' | produtos=' + JSON.stringify(p.produtos) + ' | obs="' + p.obs + '"');
            if (!p.servico && !p.produtos.length && !p.obs) {
                console.warn('          ⚠️ DESCARTADA (sem servico, produto ou obs)!');
            }
        }
        // ────────────────────────────────────────────────────────────────────────

        if (!p.servico && !p.produtos.length && !p.obs) return; // linha sem info relevante
        map[veiculo].os.push({
            cliente,
            tipo:     _rrTipoServico(p.servico),
            servico:  p.servico,
            produto:  p.produto,
            produtos: p.produtos,
            obs:      obsCol || p.obs, // será sobrescrito pelo Obs. Motoristas da OS abaixo
            notas_raw: notas, // guarda notas brutas para detectar habilidades (ex: INFORMAÇÕES IMPORTANTES)
            _numero_os: numero_os, // referência para buscar obs no banco
        });
    });

    _rrVeiculos  = Object.values(map).sort((a, b) => (a.veiculo || '').localeCompare(b.veiculo || '', 'pt-BR', { sensitivity: 'base' }));
    _rrCurrentId = null;

    // ── DIAGNÓSTICO FINAL: resumo de _rrVeiculos ────────────────────────────────
    console.log('[RR-DIAG] ── RESUMO _rrVeiculos (' + _rrVeiculos.length + ' veículos) ──');
    _rrVeiculos.forEach(v => {
        const resumoOS = v.os.map(o => o.tipo + '(' + o.produtos.length + 'prod)').join(', ');
        console.log('[RR-DIAG] ' + v.veiculo.substring(0,20) + ': ' + v.os.length + ' OS → [' + resumoOS + ']');
    });
    const totalEntregas = _rrVeiculos.reduce((acc, v) => acc + v.os.filter(o => o.tipo === 'ENTREGA').length, 0);
    console.log('[RR-DIAG] Total OS tipo=ENTREGA em todos veículos:', totalEntregas, totalEntregas > 0 ? '✅' : '❌ NENHUMA!');
    // ────────────────────────────────────────────────────────────────────────────

    // --- DETECTAR DATA DA ROTA (col 4 = Coluna D, ou col 25 = "Data agendada") ---
    let _rrDataRota = null;
    for (const r of rows) {
        // Tenta Coluna D (r[4]) primeiro, depois Coluna Y (r[25])
        const dataCells = [r[4], r[25]];
        for (const dataCell of dataCells) {
            if (dataCell) {
                let dt = null;
                if (dataCell instanceof Date) {
                    dt = dataCell.toISOString().split('T')[0];
                } else {
                    const s = String(dataCell).trim();
                    // Pode vir com hora junto: 15/05/2026 08:00 ou 2026-05-15 08:00
                    const dataParte = s.split(' ')[0]; 
                    
                    const m = dataParte.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/);
                    if (m) dt = `${m[3]}-${m[2]}-${m[1]}`;
                    else if (/^\d{4}-\d{2}-\d{2}$/.test(dataParte)) dt = dataParte;
                }
                if (dt) { 
                    _rrDataRota = dt; 
                    break; 
                }
            }
        }
        if (_rrDataRota) break;
    }
    // Se não achou na planilha, usa data de hoje
    if (!_rrDataRota) {
        const hoje = new Date();
        _rrDataRota = hoje.toISOString().split('T')[0];
    }

    // --- AUTO-DETECTAR TURNO (NOTURNO/DIURNO) pela coluna AD = Janela de horário Inicial 1 ---
    // ExcelJS r[30] = fração decimal do dia (0..1). Ex: 20:00 = 0.8333...
    // Noturno: >= 18h (0.75) OU <= 3h (0.125)
    // Diurno:  >= 5h (0.2083) E <= 16h (0.6667)
    // Regra de maioria: se > 50% das linhas com horário válido forem de um turno, usar esse turno.
    {
        let qtdNoturno = 0, qtdDiurno = 0, qtdIgnorado = 0;
        for (const r of rows) {
            const janelaVal = r[30]; // ExcelJS 1-based → col AD
            if (!janelaVal && janelaVal !== 0) { qtdIgnorado++; continue; }
            let fracDia = null;
            if (typeof janelaVal === 'number' && janelaVal >= 0 && janelaVal <= 1) {
                fracDia = janelaVal;
            } else if (typeof janelaVal === 'string' && /^\d{1,2}:\d{2}/.test(janelaVal.trim())) {
                const [hh, mm] = janelaVal.trim().split(':').map(Number);
                fracDia = (hh * 60 + (mm || 0)) / (24 * 60);
            }
            if (fracDia === null) { qtdIgnorado++; continue; }
            // Noturno: 18:00 (0.75) a 23:59 ou 00:00 a 03:00 (0.125)
            if (fracDia >= 0.75 || fracDia <= 0.125) {
                qtdNoturno++;
            // Diurno: 05:00 (0.2083) a 16:00 (0.6667)
            } else if (fracDia >= (5/24) && fracDia <= (16/24)) {
                qtdDiurno++;
            } else {
                qtdIgnorado++;
            }
        }
        const totalValido = qtdNoturno + qtdDiurno;
        if (totalValido > 0) {
            const periodoDetectado = qtdNoturno >= qtdDiurno ? 'noturno' : 'diurno';
            window._rrPeriodoSelecionado = periodoDetectado;
            console.log('[RR] Turno auto-detectado:', periodoDetectado, '| Noturno:', qtdNoturno, '| Diurno:', qtdDiurno);
        }
    }

    // --- CARREGAR FOTOS, CAPACIDADES E OBS MOTORISTAS EM PARALELO ---
    let frotaMap = {}; // placa_norm -> capacidade_carga
    let fotoMap  = {}; // nome_lower -> foto_base64
    let osObsMap = {}; // numero_os  -> observacoes (Obs. Motoristas)
    let osHabsMap = {}; // chave -> habilidades[]
    let osVarsMap = {}; // chave -> variaveis[]
    let osHabEquipeMap = {}; // chave -> habilidade_equipe[]
    let osListByNum = {}; // numero_os -> [ db_record, ... ] (FALLBACK INTELIGENTE)
    let osListByCliente = {}; // cliente_norm -> [ db_record, ... ]
    window._rrObsMetaMap = {}; // obs_text -> {habs, vars} (mapa secundário)
    try {
        // Busca cirúrgica: coleta numero_os únicos da planilha para não depender de LIMIT
        const _numerosOsRota = [...new Set(
            _rrVeiculos.flatMap(v => v.os.map(o => o._numero_os).filter(Boolean))
        )];
        const _osQuery = _numerosOsRota.length
            ? '?numero_os=' + _numerosOsRota.join(',')
            : '';
        console.log('[RR-DEBUG] Buscando', _numerosOsRota.length, 'OS específicas (busca cirúrgica):', _numerosOsRota.slice(0,5));

        const [resFrota, resColab, resOS] = await Promise.all([
            fetch('/api/frota/veiculos',      { headers: _rrAuthHeaders() }),
            fetch('/api/colaboradores/resumo', { headers: _rrAuthHeaders() }),
            fetch('/api/logistica/os/buscar' + _osQuery, { headers: _rrAuthHeaders() }),
        ]);
        if (resFrota.ok) {
            const list = await resFrota.json();
            window._rrFrotaTipoMap = window._rrFrotaTipoMap || {};
            list.forEach(item => {
                const placaNorm = (item.placa || '').replace(/[-\s]/g, '').toUpperCase();
                const tipoVeic = (item.tipo_veiculo || '').toLowerCase().trim();
                window._rrFrotaTipoMap[placaNorm] = tipoVeic;
                frotaMap[placaNorm] = { carga: parseInt(item.capacidade_carga) || 0, temCadastro: item.capacidade_carga !== null && item.capacidade_carga !== '', em_manutencao: item.em_manutencao, tipo_veiculo: tipoVeic };
            });
        }
        if (resColab.ok) {
            const list = await resColab.json();
            // Usa URL do endpoint de foto (suporta foto_base64 E foto_path)
            window._rrColabHabsMap = window._rrColabHabsMap || {}; // nome_lower → habilidades_equipe[]
            list.forEach(c => {
                const nomeKey = (c.nome_completo || '').toLowerCase().trim();
                const nomeNorm = window._rrNormNomeColab(c.nome_completo);
                fotoMap[nomeKey] = `/api/colaboradores/foto/${c.id}`;
                if (nomeNorm) fotoMap[nomeNorm] = `/api/colaboradores/foto/${c.id}`;
                window._rrColabFotoMap = window._rrColabFotoMap || {};
                window._rrColabFotoMap[nomeKey] = `/api/colaboradores/foto/${c.id}`;
                if (nomeNorm) window._rrColabFotoMap[nomeNorm] = `/api/colaboradores/foto/${c.id}`;
                // Mapa de avaliadores: nome_lower → true/false (para filtrar dropdown de candidatos)
                if ((c.departamento || '').toLowerCase().includes('motorista')) {
                    window._rrColabAvaliadorMap = window._rrColabAvaliadorMap || {};
                    window._rrColabAvaliadorMap[nomeKey] = (c.motorista_avaliador || 'Não') === 'Sim';
                }
                // Habilidades da equipe
                let habsColab = [];
                try {
                    if (c.habilidades_equipe) {
                        habsColab = typeof c.habilidades_equipe === 'string'
                            ? JSON.parse(c.habilidades_equipe)
                            : c.habilidades_equipe;
                    }
                } catch(e) {}
                if (!Array.isArray(habsColab)) habsColab = [];
                window._rrColabHabsMap[nomeKey] = habsColab;
            });
        }
        if (resOS.ok) {
            const list = await resOS.json();
            console.log('[RR-DEBUG] API /os/buscar retornou', list.length, 'registros');
            // Log a amostra das 3 primeiras com obs+vars para inspeção
            list.slice(0,3).forEach(o => console.log('[RR-DEBUG] amostra:', o.numero_os, '| obs:', o.observacoes && o.observacoes.substring(0,40), '| vars:', o.variaveis, '| habs:', o.habilidades));
                        window._rrCleanTs = (str) => {
                let s = (str || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                s = s.replace(/^[\u{1F000}-\u{1FFFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\s\u26BD\u23D5\u25C6\u267B\u267F\u26AA\u26AB\u26FC🏗🎉⭕🔶💧💦⚙️📋🛒♦️♻️🔗❗⏰📞🌀🚨🦺👷🔛🌘💙💜🟦🟣🔵♿🚿🚽🧼⬜⚪🛤🧊]+/gu, '');
                s = s.replace(/^[\ud83c\udf00-\ud83e\uddff\u2600-\u27bf\u{1F000}-\u{1FFFF}\u2b00-\u2bff\uFE0F\s]+/gu, '');
                return s.trim();
            };
            
            list.forEach(os => {
                // Ignorar OS de datas antigas quando temos a data da rota detectada
                const dataOsIso = os.data_os ? String(os.data_os).slice(0, 10) : '';
                const ehMesmaDataRota = !_rrDataRota || !dataOsIso || dataOsIso === _rrDataRota;

                const ts = window._rrCleanTs(os.tipo_servico);
                const key = String(os.numero_os || '').trim() + '___' + ts;
                const numKey = String(os.numero_os || '').trim();
                if (numKey && ehMesmaDataRota) {
                    if (!osListByNum[numKey]) osListByNum[numKey] = [];
                    osListByNum[numKey].push(os);
                }
                const obsValida = ehMesmaDataRota ? _rrExtrairObsValida(os.observacoes, '', os.tipo_servico, false) : '';
                if (os.numero_os && obsValida && !osObsMap[key]) {
                    osObsMap[key] = obsValida;
                }
                if (os.numero_os && ehMesmaDataRota) {
                    let habs = [];
                    if (os.habilidades) {
                        try {
                            habs = typeof os.habilidades === 'string' ? JSON.parse(os.habilidades) : os.habilidades;
                        } catch (e) {
                            habs = [os.habilidades];
                        }
                    }
                    if (!Array.isArray(habs)) habs = [habs];
                    
                    let vars = [];
                    if (os.variaveis) {
                        try {
                            vars = typeof os.variaveis === 'string' ? JSON.parse(os.variaveis) : os.variaveis;
                        } catch (e) {
                            vars = [os.variaveis];
                        }
                    }
                    if (!Array.isArray(vars)) vars = [vars];

                    let habEquipe = [];
                    if (os.habilidade_equipe) {
                        try {
                            habEquipe = typeof os.habilidade_equipe === 'string' ? JSON.parse(os.habilidade_equipe) : os.habilidade_equipe;
                        } catch (e) {
                            habEquipe = [os.habilidade_equipe];
                        }
                    }
                    if (!Array.isArray(habEquipe)) habEquipe = [];

                    if (!osHabsMap[key] && habs.length) osHabsMap[key] = habs;
                    if (!osVarsMap[key] && vars.length) osVarsMap[key] = vars;
                    if (!osHabEquipeMap[key] && habEquipe.length) osHabEquipeMap[key] = habEquipe;
                    if (obsValida && (habs.length || vars.length)) {
                        const _ok = obsValida.trim().toUpperCase().substring(0, 80);
                        if (_ok && !window._rrObsMetaMap[_ok]) window._rrObsMetaMap[_ok] = { habs, vars };
                    }
                }
            });
            console.log('[RR-DEBUG] osVarsMap chaves:', Object.keys(osVarsMap).length, Object.keys(osVarsMap).slice(0,5));
            console.log('[RR-DEBUG] _rrObsMetaMap chaves:', Object.keys(window._rrObsMetaMap).length, Object.keys(window._rrObsMetaMap).slice(0,3));
        }
    } catch(e) {
        console.error('[RR] Erro ao buscar dados para insights', e);
    }

    // Preencher obs, habilidades e variaveis de cada OS com valores do banco (somente da mesma data e mesmo tipo de serviço)
    _rrVeiculos.forEach(v => {
        v.os.forEach(os => {
            if (os.obs) os.obs = window._rrLimparLinksVideo(os.obs);
            const numKey = String(os._numero_os || '').trim();
            const ts = window._rrCleanTs(os.servico);
            const key = numKey ? (numKey + '___' + ts) : '';
            let matchedKey = key;

            if (numKey && osListByNum[numKey]) {
                const dbList = osListByNum[numKey];
                const osTipoBase = os.tipo || '';
                const matchByTipoEstrito = (r) => {
                    const rTs = window._rrCleanTs(r.tipo_servico);
                    if (osTipoBase === 'AVULSA') return rTs.includes('AVULSA');
                    if (osTipoBase === 'MANUTENCAO') return rTs.includes('MANUTEN') && !rTs.includes('AVULSA');
                    if (osTipoBase === 'ENTREGA') return rTs.includes('ENTREGA');
                    if (osTipoBase === 'RETIRADA') return rTs.includes('RETIRADA');
                    return rTs === ts;
                };
                if (!osObsMap[key] && !osHabsMap[key] && !osVarsMap[key]) {
                    const chosenMeta = dbList.find(matchByTipoEstrito);
                    if (chosenMeta) matchedKey = numKey + '___' + window._rrCleanTs(chosenMeta.tipo_servico);
                }
                if (!os.obs && osObsMap[matchedKey]) {
                    os.obs = osObsMap[matchedKey];
                }
                if (osHabsMap[matchedKey] && (!os.habilidades || !os.habilidades.length)) {
                    os.habilidades = osHabsMap[matchedKey];
                }
                if (osVarsMap[matchedKey] && (!os.variaveis || !os.variaveis.length)) {
                    os.variaveis = osVarsMap[matchedKey];
                }
                if (osHabEquipeMap[matchedKey] && (!os.habilidade_equipe || !os.habilidade_equipe.length)) {
                    os.habilidade_equipe = osHabEquipeMap[matchedKey];
                }
            }
        });
    });

    // Salvar foto e capacidade nos objetos de veículo
    _rrVeiculos.forEach(v => {
        // Fotos dos tripulantes
        v._fotoMotorista = window._rrResolverFotoColab(v.motorista, fotoMap);
        v._fotoAjudante  = window._rrResolverFotoColab(v.ajudante, fotoMap);

        // Capacidade e Manutenção
        const placaNorm = (v.veiculo || '').split(' ')[0].replace(/[-\s]/g, '').toUpperCase();
        const info = frotaMap[placaNorm];
        v._maxCarga = info ? info.carga : null;
        v._temCadastroCarga = info ? info.temCadastro : false;
        v._em_manutencao = info ? info.em_manutencao : 0;
    });

    // --- INSIGHT 1: CAPACIDADE DE CARGA ---
    // Helper: soma todos os produtos de uma OS
    function _rrSomaProdutos(os) {
        const prods = (os.produtos && os.produtos.length > 0) ? os.produtos : [os.produto];
        let total = 0;
        prods.forEach(prodStr => { const p = _rrParseProduto(prodStr); if (p) total += p.qtd; });
        return total;
    }

    _rrVeiculos.forEach(v => {
        if (!v._temCadastroCarga) return; // Sem capacidade cadastrada no sistema, sem verificação

        let totalEntregas = 0;
        v.os.forEach(os => {
            // COMPRAS não ocupa capacidade e não gera tempo de serviço
            if (os.tipo === 'COMPRAS') return;
            if (os.tipo === 'ENTREGA') totalEntregas += _rrSomaProdutos(os);
        });

        let cargaAtual = totalEntregas;
        let sobrecarga = false;
        let erroAtingido = 0;

        if (cargaAtual > v._maxCarga) { sobrecarga = true; erroAtingido = cargaAtual; }

        v.os.forEach(os => {
            if (sobrecarga) return;
            const qtd = _rrSomaProdutos(os);
            if (!qtd) return;
            if (os.tipo === 'ENTREGA') {
                cargaAtual -= qtd;
            } else if (os.tipo === 'RETIRADA') {
                cargaAtual += qtd;
                if (cargaAtual > v._maxCarga) { sobrecarga = true; erroAtingido = cargaAtual; }
            }
        });

        if (sobrecarga) {
            v.alertaCarga = `Capacidade excedida! Este veículo suporta ${v._maxCarga} banheiros, mas a rota projeta ${erroAtingido} simultâneos. Verifique a rota.`;
        }
    });


    // --- INSIGHT 3: HABILIDADE DA EQUIPE ---
    // Para cada veículo, verifica se a "piscina" de habilidades (motorista + ajudante)
    // cobre todas as habilidades de equipe exigidas pelas OS da rota.
    _rrVeiculos.forEach(v => {
        const motKey = (v.motorista || '').trim().toLowerCase();
        const ajuKey = (v.ajudante  || '').trim().toLowerCase();
        const colabHabsMap = window._rrColabHabsMap || {};

        // Piscina de habilidades da equipe (motorista + ajudante combinados)
        const piscina = new Set([
            ...(colabHabsMap[motKey] || []),
            ...(colabHabsMap[ajuKey] || [])
        ]);

        // Habilidades exigidas por todas as OS da rota deste veículo
        const faltantes = new Set();
        v.os.forEach(os => {
            const habsExigidas = Array.isArray(os.habilidade_equipe)
                ? os.habilidade_equipe
                : [];
            habsExigidas.forEach(h => {
                if (h && !piscina.has(h)) {
                    faltantes.add(h);
                }
            });
        });

        v.alertasHabEquipe = window._rrFiltrarHabEquipePorVeiculo(v, [...faltantes]);
    });


    // Nome sugerido
    let isNoturno = false;
    _rrVeiculos.forEach(v => v.os.forEach(o => {
        if (o.obs && _rrObsIcon(o.obs) === '🌘') isNoturno = true;
    }));
    const dateStr = (_rrDataRota
        ? new Date(_rrDataRota + 'T12:00:00').toLocaleDateString('pt-BR')
        : new Date().toLocaleDateString('pt-BR')).replace(/\//g, '-');
    window._rrDefaultNomeResumo = dateStr + ' ' + (isNoturno ? 'NOTURNO' : 'PADRÃO');
    window._rrDataRotaAtual = _rrDataRota;

    // --- INSIGHT 2: DISPONIBILIDADE DE COLABORADORES ---
    // Coletar todos os nomes únicos de motoristas e ajudantes
    const nomesRota = new Set();
    _rrVeiculos.forEach(v => {
        if (v.motorista && v.motorista.trim()) nomesRota.add(v.motorista.trim());
        if (v.ajudante  && v.ajudante.trim())  nomesRota.add(v.ajudante.trim());
    });

    if (nomesRota.size > 0 && _rrDataRota) {
        const nomesParam = Array.from(nomesRota).join(',');
        try {
            const resDisp = await fetch(
                `/api/logistica/disponibilidade-rota?data=${_rrDataRota}&nomes=${encodeURIComponent(nomesParam)}`,
                { headers: _rrAuthHeaders() }
            );
            if (resDisp.ok) {
                const dispMap = await resDisp.json();
                // Armazenar disponibilidade em cada veículo
                _rrVeiculos.forEach(v => {
                    const motKey = (v.motorista || '').trim().toLowerCase();
                    const ajuKey = (v.ajudante  || '').trim().toLowerCase();
                    v._dispMotorista = dispMap[motKey] || null;
                    v._dispAjudante  = dispMap[ajuKey] || null;
                });
            }
        } catch(e) {
            console.warn('[RR] Não foi possível verificar disponibilidade:', e.message);
        }
    }

    _rrRenderCorpo();
    if (typeof window._rrCapturarSnapshot === "function") window._rrCapturarSnapshot();
    const btnSalvar = document.getElementById('rr-btn-salvar');
    if (btnSalvar) btnSalvar.style.display = 'flex';
    const btnExportar = document.getElementById('rr-btn-exportar');
    if (btnExportar) btnExportar.style.display = 'flex';
    const btnOrig = document.getElementById('rr-btn-baixar-original');
    if (btnOrig) btnOrig.style.display = 'none'; // só aparece após salvar

    showToast(`✅ ${_rrVeiculos.length} veículos carregados! Edite e clique em Exportar para salvar.`, 'success');
};

// ══════════════════════════════════════════════════════════════
//  RENDER PREVIEW
// ══════════════════════════════════════════════════════════════
function _rrRenderCorpo() {
    const corpo = document.getElementById('rr-corpo');
    if (!corpo) return;
    if (!_rrVeiculos.length) {
        corpo.innerHTML = `<div style="text-align:center;padding:60px;color:#94a3b8;">
            <i class="ph ph-list-bullets" style="font-size:3rem;"></i>
            <p>Importe uma planilha do SimpliRoute ou selecione um resumo no histórico acima.</p>
        </div>`;
        return;
    }

    // Mostrar data da rota detectada
    const dataRota = window._rrDataRotaAtual;
    const dataRotaLabel = dataRota
        ? `<div style="background:#e0f2fe;color:#0369a1;padding:8px 20px;font-size:0.83rem;font-weight:600;display:flex;align-items:center;gap:8px;border-bottom:1px solid #bae6fd;">
               <i class="ph ph-calendar-check"></i> Data da rota detectada: <b>${new Date(dataRota + 'T12:00:00').toLocaleDateString('pt-BR', {weekday:'long', year:'numeric', month:'long', day:'numeric'})}</b>
               — Verificando disponibilidade dos colaboradores para este dia
           </div>`
        : '';

    corpo.innerHTML = dataRotaLabel + '<div id="rr-candidatos-teste-painel"></div>' + _rrVeiculos.map((v, i) => {
        const colA   = `${v.veiculo} - Saída`;
        const _colBBase = window._rrObterColBBaseLimpa(v);
        // Append motorista / ajudante / candidato to colB for export
        let _colBSuffix = '';
        let hasCandidate = false;
        (function() {
            const parts = [];
            parts.push('Motorista: ' + (v.motorista && v.motorista.trim() ? v.motorista.trim() : '—'));
            parts.push('Ajudante: ' + (v.ajudante && v.ajudante.trim() ? v.ajudante.trim() : '—'));
            const cands = (window._rrCandidatosTesteData || []).filter(function(c) {
                let cMot = c.rota_motorista || '';
                if (cMot.startsWith('{')) { try { cMot = JSON.parse(cMot)[dataRota] || ''; } catch(e){} }
                return cMot && v.motorista && cMot.toLowerCase().trim() === (v.motorista || '').toLowerCase().trim();
            });
            cands.forEach(function(c) {
                const tipo = (c.tipo || '').toLowerCase().includes('motorista') ? 'Motorista' : 'Ajudante';
                parts.push('Candidato: ' + c.nome + ' - ' + tipo);
                hasCandidate = true;
            });
            _colBSuffix = '\n' + parts.join('\n');
        })();
        
        let colB = _colBBase;
        if (hasCandidate && !colB.startsWith('⚠️ ATENÇÃO: LEVAR CANDIDATO DE TESTE')) {
            colB = '⚠️ ATENÇÃO: LEVAR CANDIDATO DE TESTE\n\n' + colB.replace(/^\s+/, '');
        } else if (!hasCandidate) {
            if (colB.startsWith('⚠️ ATENÇÃO: LEVAR CANDIDATO DE TESTE\n\n')) {
                colB = colB.substring('⚠️ ATENÇÃO: LEVAR CANDIDATO DE TESTE\n\n'.length);
            } else if (colB.startsWith('⚠️ ATENÇÃO: LEVAR CANDIDATO DE TESTE')) {
                colB = colB.substring('⚠️ ATENÇÃO: LEVAR CANDIDATO DE TESTE'.length).replace(/^\s+/, '');
            }
        }
        colB = colB + _colBSuffix;
        const total  = v.os.length;
        const nLines = (colB.match(/\n/g) || []).length + 2;
        const h      = Math.max(120, nLines * 20);
        
        const manutAviso = v._em_manutencao ? `<div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:6px;padding:4px 8px;font-size:0.75rem;font-weight:700;color:#64748b;display:flex;align-items:center;gap:6px;margin-bottom:8px;"><i class="ph ph-wrench" style="font-size:1rem;"></i> VEÍCULO EM MANUTENÇÃO</div>` : '';
        
        // Helper de avatar (foto ou inicial) — cor diferente para motorista e ajudante
        const _avatarMot = (foto, nome) => foto
            ? `<img src="${foto}" title="${nome||''}" style="width:34px;height:34px;border-radius:50%;object-fit:cover;border:3px solid #1d4ed8;box-shadow:0 0 0 1px #93c5fd;">`
            : `<div style="width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,0.2);display:flex;align-items:center;justify-content:center;font-size:0.9rem;font-weight:700;color:#fff;border:3px solid #1d4ed8;">${(nome&&nome.trim()) ? nome.trim()[0].toUpperCase() : '+'}</div>`;
        const _avatarAju = (foto, nome) => foto
            ? `<img src="${foto}" title="${nome||''}" style="width:34px;height:34px;border-radius:50%;object-fit:cover;border:3px solid #d97706;box-shadow:0 0 0 1px #fcd34d;">`
            : `<div style="width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,0.2);display:flex;align-items:center;justify-content:center;font-size:0.9rem;font-weight:700;color:#fff;border:3px solid #d97706;">${(nome&&nome.trim()) ? nome.trim()[0].toUpperCase() : '+'}</div>`;

        // Helper de input editável inline (sempre visível, inclusive se vazio) com datalist
        const _inp = (campo, val, placeholder) =>
            `<input value="${(val||'').replace(/"/g,'&quot;')}" placeholder="${placeholder}" list="rr-colabs-list"
                style="font-size:0.78rem;color:#fff;background:rgba(0,0,0,0.12);border:none;border-bottom:1px dashed rgba(255,255,255,0.5);outline:none;width:150px;padding:2px 5px;border-radius:3px;"
                onfocus="this.style.background='rgba(0,0,0,0.25)'"
                onblur="this.style.background='rgba(0,0,0,0.12)'"
                onchange="window._rrAtualizarVeiculo(${i},'${campo}',this.value)"
                title="Editar ${placeholder}">`;

        if (!v._fotoMotorista && v.motorista) v._fotoMotorista = window._rrResolverFotoColab(v.motorista);
        if (!v._fotoAjudante && v.ajudante) v._fotoAjudante = window._rrResolverFotoColab(v.ajudante);
        const fotosMot = `<div style="display:flex;align-items:center;gap:6px;" title="Motorista">
            <span id="rr-avatar-mot-${i}">${_avatarMot(v._fotoMotorista, v.motorista)}</span>
            ${_inp('motorista', v.motorista, 'Motorista...')}</div>`;
        const fotosAju = `<div style="display:flex;align-items:center;gap:6px;" title="Ajudante">
            <span id="rr-avatar-aju-${i}">${_avatarAju(v._fotoAjudante, v.ajudante)}</span>
            ${_inp('ajudante', v.ajudante, 'Ajudante...')}</div>`;
        const _candidatosDeste = (window._rrCandidatosTesteData || []).filter(function(c) {
            return c.rota_motorista && c.rota_motorista.toLowerCase().trim() === (v.motorista || '').toLowerCase().trim();
        });
        const fotosCand = _candidatosDeste.map(function(c) {
            const tipoCand = (c.tipo || '').toLowerCase().includes('motorista') ? 'Motorista' : 'Ajudante';
            const avatarCand = c.foto_base64
                ? '<img src="' + c.foto_base64 + '" title="' + c.nome + '" style="width:34px;height:34px;border-radius:50%;object-fit:cover;border:3px solid #7c3aed;box-shadow:0 0 0 1px #c4b5fd;">'
                : '<div style="width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,0.2);display:flex;align-items:center;justify-content:center;font-size:0.9rem;font-weight:700;color:#fff;border:3px solid #7c3aed;">' + (c.nome&&c.nome.trim() ? c.nome.trim()[0].toUpperCase() : '?') + '</div>';
            return '<div style="display:flex;align-items:center;gap:6px;" title="Candidato em Teste">' + avatarCand + '<span style="font-size:0.78rem;font-weight:600;color:rgba(255,255,255,0.9);">' + c.nome + '<br><span style="font-size:0.68rem;color:rgba(255,255,255,0.65);">🧪 ' + tipoCand + '</span></span></div>';
        }).join('');
        const fotosDiv = `<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;">${fotosMot}${fotosAju}</div>`;

        // Badge de capacidade
        let capacidadeBadge = '';
        if (v._temCadastroCarga) {
            // Mostra a capacidade cadastrada, inclusive se for 0 (não carrega nada)
            capacidadeBadge = `<span style="background:rgba(255,255,255,0.15);border-radius:6px;padding:3px 10px;font-size:0.8rem;color:#fff;"><i class="ph ph-truck"></i> Carga máx: ${v._maxCarga}</span>`;
        } else {
            capacidadeBadge = `<span style="background:rgba(255,165,0,0.3);border-radius:6px;padding:3px 10px;font-size:0.8rem;color:#ffe0a0;" title="Cadastre a capacidade na tela Frota"><i class="ph ph-warning"></i> Cap. não cadastrada</span>`;
        }

        const badgeAlerta = v.alertaCarga 
            ? `<div style="background:#fef2f2;color:#dc2626;padding:10px 18px;border-bottom:1px solid #fecaca;font-size:0.85rem;font-weight:700;display:flex;align-items:center;gap:8px;">
                 <i class="ph ph-warning" style="font-size:1.1rem;"></i> ${v.alertaCarga}
               </div>` 
            : '';

        // Badge de disponibilidade por colaborador
        const _dispInfo = (disp, nome) => {
            if (!disp || !nome || !nome.trim()) return null;
            const { status, motivo } = disp;
            if (status === 'disponivel') return null; // só alerta se indisponível

            // Colaborador desligado — banner diferenciado, mais urgente
            if (status === 'desligado') {
                return `<div style="background:#7f1d1d;color:#fca5a5;padding:10px 16px;border-bottom:2px solid #991b1b;font-size:0.83rem;font-weight:700;display:flex;align-items:center;gap:8px;">
                    <i class="ph ph-user-minus" style="font-size:1.1rem;color:#f87171;"></i>
                    <span><b style="color:#fff;">${nome}</b> — <span style="color:#fde047;letter-spacing:0.03em;">⚠️ COLABORADOR DESLIGADO</span> — Este colaborador não faz mais parte do quadro de funcionários</span>
                </div>`;
            }

            if (status === 'terapia') {
                return `<div style="background:#fdf2f8;color:#db2777;padding:8px 16px;border-bottom:1px solid #fbcfe8;font-size:0.82rem;font-weight:600;display:flex;align-items:center;gap:8px;">
                    <i class="ph ph-brain" style="font-size:1rem;"></i>
                    <span><b>${nome}</b> — Terapia${motivo && motivo !== 'Terapia' && motivo !== 'Terapia agendada para hoje' ? ': ' + motivo : ' agendada para o dia da rota'}</span>
                </div>`;
            }

            if (String(status || '').toLowerCase() === 'aviso') {
                return `<div style="background:#fff7ed;color:#ea580c;padding:8px 16px;border-bottom:1px solid #fed7aa;font-size:0.82rem;font-weight:600;display:flex;align-items:center;gap:8px;">
                    <i class="ph ph-warning-circle" style="font-size:1rem;color:#ea580c;"></i>
                    <span><b>${nome}</b> — Aviso${motivo ? ': ' + motivo : ''}</span>
                </div>`;
            }

            const label = {
                'ferias':   'Férias',
                'afastado': 'Afastado',
                'falta':    'Falta',
                'folga':    'Folga',
                'aso':      'ASO Agendado',
            }[status] || status;
            return `<div style="background:#fef2f2;color:#dc2626;padding:8px 16px;border-bottom:1px solid #fecaca;font-size:0.82rem;font-weight:600;display:flex;align-items:center;gap:8px;">
                <i class="ph ph-warning-circle" style="font-size:1rem;"></i>
                <span><b>${nome}</b> — ${label}${motivo && motivo !== label ? ': ' + motivo : ''}</span>
            </div>`;
        };


        const _motDisp = _dispInfo(v._dispMotorista, v.motorista);
        const _ajuDisp = _dispInfo(v._dispAjudante,  v.ajudante);
        const badgeDisp = [_motDisp, _ajuDisp].filter(Boolean).join('');

        // Badges de Aviso da Agenda Logística (em laranja)
        const _avisoInfo = (disp, nome) => {
            if (!disp || !nome || !nome.trim()) return null;
            const avisos = disp.avisos || [];
            if (!avisos.length) return null;
            return avisos.map(titulo => `<div style="background:#fff7ed;color:#ea580c;padding:8px 16px;border-bottom:1px solid #fed7aa;font-size:0.82rem;font-weight:600;display:flex;align-items:center;gap:8px;">
                <i class="ph ph-warning-circle" style="font-size:1rem;color:#ea580c;"></i>
                <span><b>${nome}</b> — Aviso: ${titulo}</span>
            </div>`).join('');
        };
        const _motAviso = _avisoInfo(v._dispMotorista, v.motorista);
        const _ajuAviso = _avisoInfo(v._dispAjudante,  v.ajudante);
        const badgeAviso = [_motAviso, _ajuAviso].filter(Boolean).join('');

        return `
        <div style="background:#fff;border-radius:12px;box-shadow:0 2px 12px rgba(0,0,0,0.07);margin-bottom:16px;overflow:hidden;border:1px solid #e2e8f0;">
            ${manutAviso}
            <div style="background:${v._em_manutencao ? '#dc2626' : '#2d9e5f'};padding:12px 18px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                <div style="display:flex;flex-direction:column;gap:8px;">
                    <div style="display:flex;align-items:center;gap:8px;">
                        <i class="ph ph-truck" style="color:rgba(255,255,255,0.7);font-size:0.9rem;"></i>
                        <input value="${v.veiculo.replace(/"/g,'&quot;')}"
                            style="color:#fff;font-weight:700;font-size:1rem;background:transparent;border:none;border-bottom:1px dashed rgba(255,255,255,0.4);outline:none;min-width:120px;max-width:240px;"
                            onfocus="this.style.borderBottomColor='rgba(255,255,255,0.9)'"
                            onblur="this.style.borderBottomColor='rgba(255,255,255,0.4)'"
                            onchange="window._rrAtualizarVeiculo(${i},'veiculo',this.value)"
                            title="Editar placa / veículo">
                        <span style="color:rgba(255,255,255,0.6);font-size:0.9rem;">- Saída</span>
                    </div>
                    ${fotosDiv}
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    ${capacidadeBadge}
                    <div style="background:rgba(255,255,255,0.2);border-radius:6px;padding:4px 12px;color:#fff;font-size:0.85rem;">${total} OS</div>
                </div>
            </div>
            ${badgeAlerta}
            ${badgeDisp}
            ${badgeAviso}
            ${(() => {
                const _habsFiltradas = window._rrFiltrarHabEquipePorVeiculo ? window._rrFiltrarHabEquipePorVeiculo(v, v.alertasHabEquipe) : (v.alertasHabEquipe || []);
                return (_habsFiltradas && _habsFiltradas.length > 0)
                    ? `<div style="background:#fef3c7;color:#92400e;padding:10px 18px;border-bottom:1px solid #fde68a;font-size:0.83rem;font-weight:700;display:flex;align-items:center;gap:8px;">
                        <i class="ph ph-shield-warning" style="font-size:1.1rem;color:#d97706;"></i>
                        <span>⚠️ Habilidade da Equipe ausente nesta rota: <b>${_habsFiltradas.join(', ')}</b> — Nenhum membro da equipe possui esta habilidade cadastrada.</span>
                       </div>`
                    : '';
            })()}
            <div style="display:flex;gap:0;border-top:1px solid #e2e8f0;">
                <div style="flex:1 1 40%;padding:14px 18px;background:#f8fafc;border-right:1px solid #e2e8f0;">
                    <div style="font-size:0.7rem;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:6px;">Resumo da Rota</div>
                    <textarea class="rr-textarea-edit" data-index="${i}" spellcheck="false"
                        style="width:100%;height:${h}px;border:1px solid #cbd5e1;border-radius:6px;padding:12px;font-size:0.85rem;color:#1e293b;line-height:1.7;font-family:monospace;resize:vertical;outline:none;box-sizing:border-box;"
                        onfocus="this.style.borderColor='#2d9e5f';this.style.boxShadow='0 0 0 3px rgba(45,158,95,0.1)'"
                        onblur="this.style.borderColor='#cbd5e1';this.style.boxShadow='none'"
                    >${colB}</textarea>
                </div>
                <div style="flex:0 0 30%;max-width:30%;padding:14px 14px;background:#fff;border-right:1px solid #e2e8f0;">
                    <div style="font-size:0.7rem;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:6px;">Observações do Roteirizador <span style="color:#dc2626;">*</span></div>
                    <textarea class="rr-textarea-obs" data-index="${i}" spellcheck="false"
                        placeholder="Digite as observações do roteirizador (obrigatório)..."
                        style="width:100%;height:${h}px;border:1px solid #cbd5e1;border-radius:6px;padding:12px;font-size:0.85rem;color:#1e293b;line-height:1.7;font-family:sans-serif;resize:vertical;outline:none;box-sizing:border-box;background:#fefce8;"
                        onfocus="this.style.borderColor='#ca8a04';this.style.boxShadow='0 0 0 3px rgba(202,138,4,0.1)'"
                        onblur="this.style.borderColor='#cbd5e1';this.style.boxShadow='none'; window._rrAtualizarVeiculo(${i}, 'obsRoteirizador', this.value);"
                        required
                    >${v.obsRoteirizador || ''}</textarea>
                </div>
                <div style="flex:0 0 30%;max-width:30%;padding:14px 14px;background:#fff;">
                    <div style="font-size:0.7rem;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:6px;">Observações de Alterações</div>
                    <textarea class="rr-textarea-alt" data-index="${i}" spellcheck="false"
                        placeholder="Observações de alterações (opcional)..."
                        style="width:100%;height:${h}px;border:1px solid #cbd5e1;border-radius:6px;padding:12px;font-size:0.85rem;color:#1e293b;line-height:1.7;font-family:sans-serif;resize:vertical;outline:none;box-sizing:border-box;background:#f8fafc;"
                        onfocus="this.style.borderColor='#3b82f6';this.style.boxShadow='0 0 0 3px rgba(59,130,246,0.1)'"
                        onblur="this.style.borderColor='#cbd5e1';this.style.boxShadow='none'; window._rrAtualizarVeiculo(${i}, 'obsAlteracoes', this.value);"
                    >${v.obsAlteracoes || ''}</textarea>
                </div>
            </div>
        </div>
        `;
    }).join('');

    // Mostrar candidatos em teste NO TOPO (antes dos colaboradores)
    _rrRenderCandidatosTeste();
    // Append painel de colaboradores disponíveis
    _rrRenderColabDisponiveis();
}

// ══════════════════════════════════════════════════════════════
//  PAINEL: COLABORADORES DISPONÍVEIS NO DIA
// ══════════════════════════════════════════════════════════════
window._rrColabDisponiveisObs = window._rrColabDisponiveisObs || {}; // id -> { obs, obsAlt }

async function _rrRenderColabDisponiveis() {
    const corpo = document.getElementById('rr-corpo');
    if (!corpo) return;

    // Insere container placeholder se não existir
    let painel = document.getElementById('rr-colab-disp-painel');
    if (!painel) {
        painel = document.createElement('div');
        painel.id = 'rr-colab-disp-painel';
        corpo.appendChild(painel);
    }
    painel.innerHTML = `<div style="display:flex;align-items:center;gap:10px;padding:16px 0 8px;"
        ><i class="ph ph-users" style="font-size:1.4rem;color:#2d9e5f;"></i
        ><span style="font-size:1rem;font-weight:700;color:#1e293b;">Colaboradores Disponíveis para Trabalho hoje</span
        ><span id="rr-colab-disp-loading" style="font-size:0.8rem;color:#94a3b8;margin-left:6px;">carregando...</span></div>`;

    // Dados da rota para cruzar nomes na rota
    const dataRota = window._rrDataRotaAtual || new Date().toISOString().split('T')[0];
    const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
    const headers = { 'Authorization': 'Bearer ' + token };

    let colabs = [];
    try {
        const res = await fetch(`/api/equipes/colaboradores-disponiveis?data=${dataRota}`, { headers });
        if (res.ok) colabs = await res.json();
    } catch(e) {
        console.error('[RR] Erro ao carregar colaboradores disponíveis:', e);
    }

    // Função para checar se está de folga no dia
    function _rrIsFolga(c, dataStr) {
        const hoje = new Date(dataStr + 'T00:00:00');
        const ds = hoje.getDay();
        const escalaTipo = (c.escala_tipo || '').trim();
        if (!escalaTipo || escalaTipo === 'null') return ds === 0 || ds === 6;
        if (escalaTipo === 'padrao_seis_dias' || escalaTipo === 'padrao_sab_4h') return ds === 0;
        if (escalaTipo === 'padrao_sab_alternado') {
            if (ds === 0) return true;
            if (ds === 6) {
                if (!c.escala_ciclo_inicio) return false;
                const MS_SEMANA = 7 * 24 * 60 * 60 * 1000;
                const refSab = new Date(c.escala_ciclo_inicio + 'T00:00:00');
                while (refSab.getDay() !== 6) refSab.setDate(refSab.getDate() + 1);
                const semanas = Math.round((hoje - refSab) / MS_SEMANA);
                return ((semanas % 2) + 2) % 2 !== 0;
            }
            return false;
        }
        if (escalaTipo === 'escala_duas_folgas') {
            let folgas = [];
            try { folgas = JSON.parse(c.escala_folgas || '[]'); } catch(e) {}
            const DIAS_NOME = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
            const diasFolgaFixos = folgas.map(f => DIAS_NOME.indexOf(f)).filter(n => n >= 0);
            if (diasFolgaFixos.includes(ds)) return true;
            if (ds === 0) {
                if (!c.escala_ciclo_inicio) return false;
                const MS_SEMANA = 7 * 24 * 60 * 60 * 1000;
                const refDom = new Date(c.escala_ciclo_inicio + 'T00:00:00');
                while (refDom.getDay() !== 0) refDom.setDate(refDom.getDate() + 1);
                const semanas = Math.round((hoje - refDom) / MS_SEMANA);
                return ((semanas % 3) + 3) % 3 === 0;
            }
            return false;
        }
        if (escalaTipo === 'escala_12x36') {
            if (!c.escala_ciclo_inicio) return false;
            const MS_DIA = 24 * 60 * 60 * 1000;
            const ref = new Date(c.escala_ciclo_inicio + 'T00:00:00');
            const diasDif = Math.round((hoje - ref) / MS_DIA);
            return Math.abs(diasDif) % 2 !== 0;
        }
        if (escalaTipo === 'padrao_seg_sexta') return ds === 0 || ds === 6;
        return ds === 0 || ds === 6;
    }

    function _rrIsFeriasAfastado(c, dataStr) {
        const st = (c.colab_status || '').toLowerCase();
        if (st.includes('afastado')) return 'afastado';
        if (st.includes('falta')) return 'falta';
        if (c.ferias_programadas_inicio && c.ferias_programadas_fim) {
            const parse = d => { if (!d) return null; if (d.includes('/')) { const p = d.split('/'); return new Date(`${p[2]}-${p[1]}-${p[0]}T00:00:00`); } return new Date(d + 'T00:00:00'); };
            const ini = parse(c.ferias_programadas_inicio), fim = parse(c.ferias_programadas_fim);
            const ref = new Date(dataStr + 'T00:00:00');
            if (ini && fim && ref >= ini && ref <= fim) return 'ferias';
        }
        return null;
    }

    // Nomes que estão na rota
    const nomesNaRota = new Set();
    (_rrVeiculos || []).forEach(v => {
        if (v.motorista && v.motorista.trim()) nomesNaRota.add(v.motorista.trim().toLowerCase());
        if (v.ajudante && v.ajudante.trim()) nomesNaRota.add(v.ajudante.trim().toLowerCase());
    });

    // Filtrar: remover folga, férias, afastados, intermitentes, limpeza, manutenção, colaborador Teste e Thais Ricci
    let disponiveis = colabs.filter(c => {
        const nome = (c.nome_completo || '').toLowerCase().trim();
        const cargo = (c.cargo || c.funcao || '').toLowerCase().trim();
        const depto = (c.departamento || '').toLowerCase().trim();
        const equipe = (c.equipe_nome || '').toLowerCase().trim();

        // 1. Colaborador Teste
        if (nome.includes('teste')) return false;

        // 2. Colaborador Thais Ricci
        if (nome.includes('thais ricci') || nome.includes('thais.ricci')) return false;

        // 3. Manutenção (cargo, departamento ou equipe)
        if (cargo.includes('manuten') || depto.includes('manuten') || equipe.includes('manuten')) return false;

        // 4. Limpeza (cargo, departamento ou equipe)
        if (cargo.includes('limpeza') || depto.includes('limpeza') || equipe.includes('limpeza')) return false;

        // 5. Intermitentes
        if ((c.tipo_contrato || '').toLowerCase().includes('intermitente')) return false;

        // 6. Férias, afastados ou falta
        const indisponivel = _rrIsFeriasAfastado(c, dataRota);
        if (indisponivel) return false;

        // 7. Folga no dia
        if (_rrIsFolga(c, dataRota)) return false;

        return true;
    });

    // Filtro por Período
    if (window._rrPeriodoSelecionado && window._rrPeriodoSelecionado !== 'todos') {
        disponiveis = disponiveis.filter(c => {
            let isNoturno = false;
            const eqNome = (c.equipe_nome || '').toLowerCase();
            if (eqNome.includes('noturn')) {
                isNoturno = true;
            } else if (eqNome.includes('lider') || eqNome.includes('líder')) {
                // Checa lideranca
                const entrada = c.horario_entrada || '';
                if (entrada >= '17:00' || entrada >= '18:00' || entrada >= '19:00' || entrada >= '20:00') {
                    isNoturno = true;
                }
                const nomeLower = (c.nome_completo || '').toLowerCase();
                if (nomeLower.includes('vitor leandro')) {
                    isNoturno = true; // explicitly noturno according to user
                } else if (nomeLower.includes('vivian') || nomeLower.includes('eduardo') || nomeLower.includes('joaquim')) {
                    isNoturno = false;
                }
            }
            if (window._rrPeriodoSelecionado === 'noturno') {
                return isNoturno;
            } else if (window._rrPeriodoSelecionado === 'diurno') {
                return !isNoturno;
            }
            return true;
        });
    }

    // Separar em rota vs sem atribuição
    const naRota = disponiveis.filter(c => nomesNaRota.has((c.nome_completo || '').toLowerCase().trim()));
    const semAtribuicao = disponiveis.filter(c => !nomesNaRota.has((c.nome_completo || '').toLowerCase().trim()));

    const fotoUrl = c => c.id ? `/api/colaboradores/foto/${c.id}` : null;
    const avatarHtml = c => {
        const f = fotoUrl(c);
        const iniciais = (c.nome_completo || '?').split(' ').slice(0, 2).map(p => p[0]).join('').toUpperCase();
        const bg = ['#6366f1','#8b5cf6','#ec4899','#14b8a6','#f97316','#84cc16'][c.id % 6];
        return f
            ? `<img src="${f}" alt="${c.nome_completo}" style="width:52px;height:52px;border-radius:50%;object-fit:cover;border:2px solid #e2e8f0;" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';"><div style="width:52px;height:52px;border-radius:50%;background:${bg};display:none;align-items:center;justify-content:center;font-size:1.1rem;font-weight:700;color:#fff;flex-shrink:0;">${iniciais}</div>`
            : `<div style="width:52px;height:52px;border-radius:50%;background:${bg};display:flex;align-items:center;justify-content:center;font-size:1.1rem;font-weight:700;color:#fff;flex-shrink:0;">${iniciais}</div>`;
    };

    const cardRota = c => {
        const cargo = (c.cargo || c.funcao || '').replace(/Motorista/i,'Mot.').replace(/Ajudante/i,'Aj.');
        return `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px;background:#f0fdf4;border-radius:10px;border:1.5px solid #bbf7d0;min-width:90px;max-width:110px;text-align:center;">
            <div style="display:flex;justify-content:center;">${avatarHtml(c)}</div>
            <div style="font-size:0.72rem;font-weight:700;color:#15803d;line-height:1.2;">${(c.nome_completo||'').split(' ').slice(0,2).join(' ')}</div>
            ${cargo ? `<div style="font-size:0.65rem;color:#6b7280;background:#d1fae5;padding:2px 6px;border-radius:4px;">${cargo}</div>` : ''}
            <div style="font-size:0.62rem;color:#22c55e;font-weight:600;"><i class="ph ph-check-circle"></i> Na Rota</div>
        </div>`;
    };

    const cardSemAtribuicao = c => {
        const savedObs = (window._rrColabDisponiveisObs[c.id] || {});
        const cargo = (c.cargo || '').replace(/Motorista/i,'Mot.').replace(/Ajudante/i,'Aj.');
        return `<div style="display:flex;flex-direction:column;gap:8px;padding:12px;background:#fff;border-radius:10px;border:1.5px solid #e2e8f0;min-width:200px;max-width:240px;">
            <div style="display:flex;align-items:center;gap:10px;">
                <div style="flex-shrink:0;display:flex;">${avatarHtml(c)}</div>
                <div>
                    <div style="font-size:0.8rem;font-weight:700;color:#1e293b;line-height:1.3;">${c.nome_completo||''}</div>
                    ${cargo ? `<div style="font-size:0.68rem;color:#6b7280;margin-top:2px;">${cargo}</div>` : ''}
                    <div style="font-size:0.65rem;color:#f59e0b;font-weight:600;margin-top:2px;"><i class="ph ph-warning"></i> Sem atribuição</div>
                </div>
            </div>
            <div>
                <div style="font-size:0.65rem;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:3px;">Obs. Roteirizador</div>
                <textarea rows="2" data-colab-id="${c.id}" data-colab-field="obs"
                    placeholder="Observação para este colaborador..."
                    style="width:100%;border:1px solid #e2e8f0;border-radius:6px;padding:6px 8px;font-size:0.75rem;color:#1e293b;resize:vertical;outline:none;box-sizing:border-box;background:#fefce8;"
                    onfocus="this.style.borderColor='#ca8a04'"
                    onblur="this.style.borderColor='#e2e8f0'; window._rrSalvarColabObs(${c.id},'obs',this.value)"
                >${savedObs.obs || ''}</textarea>
            </div>
            <div>
                <div style="font-size:0.65rem;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:3px;">Obs. Alterações</div>
                <textarea rows="2" data-colab-id="${c.id}" data-colab-field="obsAlt"
                    placeholder="Obs. de alterações..."
                    style="width:100%;border:1px solid #e2e8f0;border-radius:6px;padding:6px 8px;font-size:0.75rem;color:#1e293b;resize:vertical;outline:none;box-sizing:border-box;background:#f8fafc;"
                    onfocus="this.style.borderColor='#3b82f6'"
                    onblur="this.style.borderColor='#e2e8f0'; window._rrSalvarColabObs(${c.id},'obsAlt',this.value)"
                >${savedObs.obsAlt || ''}</textarea>
            </div>
        </div>`;
    };

    const dataLabel = new Date(dataRota + 'T12:00:00').toLocaleDateString('pt-BR', {weekday:'long', day:'numeric', month:'long'});
    const totalDisp = disponiveis.length;
    const totalFora = semAtribuicao.length;

    painel.innerHTML = `
    <div style="margin-top:24px;border-radius:14px;overflow:hidden;border:1.5px solid #e2e8f0;background:#fff;">
        <div style="background:linear-gradient(135deg,#2d9e5f 0%,#1a7a48 100%);padding:14px 20px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
            <div style="display:flex;align-items:center;gap:12px;">
                <i class="ph ph-users" style="font-size:1.5rem;color:rgba(255,255,255,0.9);"></i>
                <div>
                    <div style="color:#fff;font-weight:800;font-size:1rem;">Colaboradores Disponíveis para Trabalho</div>
                    <div style="color:rgba(255,255,255,0.75);font-size:0.78rem;margin-top:2px;"><i class="ph ph-calendar"></i> ${dataLabel}</div>
                </div>
            </div>
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
                <div style="color:rgba(255,255,255,0.95);font-size:0.8rem;font-weight:600;display:flex;gap:16px;margin-right:12px;">
                    <label style="cursor:pointer;display:flex;align-items:center;gap:4px;" title="Mostrar todos">
                        <input type="radio" name="rr_periodo" value="todos" ${window._rrPeriodoSelecionado==='todos'?'checked':''} onchange="window._rrChangePeriodo(this.value)"> Todos
                    </label>
                    <label style="cursor:pointer;display:flex;align-items:center;gap:4px;" title="Diurnos">
                        <input type="radio" name="rr_periodo" value="diurno" ${window._rrPeriodoSelecionado==='diurno'?'checked':''} onchange="window._rrChangePeriodo(this.value)"> Diurno
                    </label>
                    <label style="cursor:pointer;display:flex;align-items:center;gap:4px;" title="Noturnos">
                        <input type="radio" name="rr_periodo" value="noturno" ${window._rrPeriodoSelecionado==='noturno'?'checked':''} onchange="window._rrChangePeriodo(this.value)"> Noturno
                    </label>
                </div>
                <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:6px 14px;text-align:center;">
                    <div style="color:#fff;font-size:1.2rem;font-weight:800;">${totalDisp}</div>
                    <div style="color:rgba(255,255,255,0.75);font-size:0.7rem;">disponíveis</div>
                </div>
                <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:6px 14px;text-align:center;">
                    <div style="color:#fff;font-size:1.2rem;font-weight:800;">${naRota.length}</div>
                    <div style="color:rgba(255,255,255,0.75);font-size:0.7rem;">na rota</div>
                </div>
                <div style="background:rgba(255,165,0,0.3);border-radius:8px;padding:6px 14px;text-align:center;">
                    <div style="color:#fde047;font-size:1.2rem;font-weight:800;">${totalFora}</div>
                    <div style="color:rgba(255,255,255,0.75);font-size:0.7rem;">sem atribuição</div>
                </div>
            </div>
        </div>

        ${semAtribuicao.length ? `
        <div style="padding:16px 20px;">
            <div style="font-size:0.7rem;font-weight:700;color:#d97706;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:12px;display:flex;align-items:center;gap:6px;">
                <i class="ph ph-warning-circle"></i> Sem Atribuição — Aguardam Designação (${semAtribuicao.length})
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:12px;">${semAtribuicao.map(cardSemAtribuicao).join('')}</div>
        </div>` : `
        <div style="padding:20px;text-align:center;color:#22c55e;font-size:0.9rem;">
            <i class="ph ph-check-circle" style="font-size:1.5rem;"></i>
            <p>Todos os colaboradores disponíveis hoje estão com atribuição na rota! 🎉</p>
        </div>`}
    </div>`;
}

// ══════════════════════════════════════════════════════════════
//  CANDIDATOS EM TESTE — seção no Resumo de Rota
// ══════════════════════════════════════════════════════════════
window._rrObterMotoristaCandidatoNaData = function(c, dataRota) {
    if (!c || !c.rota_motorista) return '';
    const d = dataRota || window._rrDataRotaAtual || '';
    let cMot = String(c.rota_motorista).trim();
    if (cMot.startsWith('{')) {
        try {
            const parsed = JSON.parse(cMot);
            cMot = (d && parsed[d]) ? String(parsed[d]).trim() : '';
        } catch (e) {
            cMot = '';
        }
    }
    return cMot;
};

async function _rrRenderCandidatosTeste() {
    const dataRota = window._rrDataRotaAtual;
    window._rrCandidatosTesteData = [];
    if (!dataRota) return;

    const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
    const headers = { 'Authorization': 'Bearer ' + token };

    let candidatos = [];
    try {
        const res = await fetch('/api/candidatos-teste/por-data?data=' + dataRota, { headers });
        if (res.ok) candidatos = await res.json();
    } catch(e) {
        console.error('[RR] Erro ao carregar candidatos em teste:', e);
        return;
    }

    // No Resumo da Rota do Rota Redonda, candidatos de 1º dia de teste NÃO aparecem para distribuição;
    // aparecem APENAS os candidatos do 2º dia de teste (data_teste_2) e do dia extra (data_teste_extra).
    const candidatosVisiveis = (candidatos || []).filter(function(c) {
        const e2 = c.data_teste_2 === dataRota;
        const eExtra = c.data_teste_extra === dataRota;
        return e2 || eExtra;
    });

    // Guardar globalmente apenas os candidatos elegíveis para rota (2º dia e dia extra)
    window._rrCandidatosTesteData = candidatosVisiveis;
    // Atualizar in-place os cards de veículo (textarea colB + avatar candidato no header)
    _rrPatchVehicleCards();
    if (!candidatosVisiveis.length) {
        const p = document.getElementById('rr-candidatos-teste-painel');
        if (p) { p.innerHTML = ''; p.style.cssText = 'display:none;'; }
        return;
    }

    const corpo = document.getElementById('rr-corpo');
    if (!corpo) return;

    const painel = document.getElementById('rr-candidatos-teste-painel');
    if (!painel) { console.warn('[RR] Placeholder rr-candidatos-teste-painel not found'); return; }
    painel.style.cssText = 'margin-bottom:16px;border-radius:14px;overflow:hidden;border:2px solid rgba(124,58,237,0.3);background:#fff;';

    function avatarCandidato(c) {
        if (c.foto_base64) {
            return '<img src="' + c.foto_base64 + '" style="width:48px;height:48px;border-radius:50%;object-fit:cover;border:3px solid #7c3aed;flex-shrink:0;">';
        }
        const cor = (c.tipo||'').toLowerCase().includes('motorista') ? '#2563eb' : '#d97706';
        const ini = (c.nome||'?')[0].toUpperCase();
        return '<div style="width:48px;height:48px;border-radius:50%;background:' + cor + '22;display:flex;align-items:center;justify-content:center;font-size:1.3rem;font-weight:700;color:' + cor + ';border:3px solid ' + cor + ';flex-shrink:0;">' + ini + '</div>';
    }

    function diaInfo(c) {
        if (c.data_teste_extra === dataRota) return '<span style="background:#fce7f3;color:#be185d;border-radius:4px;padding:2px 8px;font-size:0.65rem;font-weight:700;">DIA EXTRA</span>';
        if (c.data_teste_2 === dataRota) return '<span style="background:#ede9fe;color:#7c3aed;border-radius:4px;padding:2px 8px;font-size:0.65rem;font-weight:700;">2º DIA</span>';
        return '';
    }

    function cardCandidato(c) {
        const isMot = (c.tipo||'').toLowerCase().includes('motorista');
        const assignedMot = window._rrObterMotoristaCandidatoNaData(c, dataRota);

        const tipoLabel = isMot ? '🚚 Motorista' : '🪣 Ajudante';
        const tipoCor = isMot ? '#2563eb' : '#d97706';
        const avaliadorMap = window._rrColabAvaliadorMap || {};
        const hasAvaliadorData = Object.keys(avaliadorMap).length > 0;
        let veiculosCandidato = (_rrVeiculos || []).filter(function(v) {
            if (!hasAvaliadorData) return true;
            const nomeKey = (v.motorista || '').toLowerCase().trim();
            return avaliadorMap[nomeKey] === true;
        });
        if (!veiculosCandidato.length) veiculosCandidato = _rrVeiculos || [];
        const opts = veiculosCandidato.map(function(v) {
            const sel = assignedMot && v.motorista && assignedMot.toLowerCase().trim() === v.motorista.toLowerCase().trim() ? ' selected' : '';
            return '<option value="' + _rrVeiculos.indexOf(v) + '"' + sel + '>' + (v.motorista || v.veiculo || ('Veículo ' + (_rrVeiculos.indexOf(v)+1))) + '</option>';
        }).join('');
        return '<div style="background:#fff;border-radius:12px;border:2px solid rgba(124,58,237,0.2);padding:16px;min-width:280px;max-width:320px;display:flex;flex-direction:column;gap:12px;">' +
            '<div style="display:flex;align-items:center;gap:12px;">' +
                avatarCandidato(c) +
                '<div style="flex:1;min-width:0;">' +
                    '<div style="font-size:0.9rem;font-weight:700;color:#1e293b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + c.nome + '</div>' +
                    '<div style="font-size:0.72rem;font-weight:700;color:' + tipoCor + ';margin-top:2px;">' + tipoLabel + '</div>' +
                    '<div style="display:flex;gap:4px;margin-top:4px;flex-wrap:wrap;">' + diaInfo(c) + '</div>' +
                '</div>' +
            '</div>' +
            '<div>' +
                '<div style="font-size:0.65rem;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;">Atribuir ao motorista <span style="color:#dc2626;">*</span></div>' +
                '<select id="rr-select-cand-' + c.id + '" data-cand-id="' + c.id + '" onchange="this.style.borderColor=\'#c4b5fd\'; window._rrAtribuirCandidato(' + c.id + ', this.value, \'' + dataRota + '\')" style="width:100%;border:1px solid #c4b5fd;border-radius:8px;padding:6px 10px;font-size:0.8rem;color:#1e293b;background:#faf5ff;outline:none;cursor:pointer;">' +
                    '<option value="">— Selecionar motorista —</option>' +
                    opts +
                '</select>' +
            '</div>' +
        '</div>';
    }

    const header = '<div style="background:linear-gradient(135deg,#7c3aed,#6d28d9);padding:14px 20px;display:flex;align-items:center;gap:14px;">' +
        '<i class="ph ph-clipboard-text" style="font-size:1.5rem;color:rgba(255,255,255,0.9);"></i>' +
        '<div>' +
            '<div style="color:#fff;font-weight:800;font-size:1rem;">Candidatos em Dia de Teste (2º Dia / Dia Extra)</div>' +
            '<div style="color:rgba(255,255,255,0.75);font-size:0.78rem;margin-top:2px;">Obrigatório atribuir cada candidato a um motorista da rota antes de salvar</div>' +
        '</div>' +
        '<div style="margin-left:auto;background:rgba(255,255,255,0.2);border-radius:8px;padding:6px 14px;text-align:center;">' +
            '<div style="color:#fff;font-size:1.2rem;font-weight:800;">' + candidatosVisiveis.length + '</div>' +
            '<div style="color:rgba(255,255,255,0.75);font-size:0.7rem;">para rota hoje</div>' +
        '</div>' +
    '</div>';

    const body = '<div style="padding:16px 20px;display:flex;flex-wrap:wrap;gap:14px;">' +
        candidatosVisiveis.map(cardCandidato).join('') +
    '</div>';

    painel.innerHTML = header + body;
}

// Atualiza in-place textareas colB e avatares de candidato no cabeçalho de cada veículo
function _rrPatchVehicleCards() {
    if (!_rrVeiculos || !_rrVeiculos.length) return;
    const cands = window._rrCandidatosTesteData || [];
    const dataRota = window._rrDataRotaAtual || '';

    _rrVeiculos.forEach(function(v, i) {
        const vMotNorm = (v.motorista || '').toLowerCase().trim();

        // ── 1. Atualizar textarea (colB + sufixo motorista/ajudante/candidato) ──
        const ta = document.querySelector('.rr-textarea-edit[data-index="' + i + '"]');
        if (ta) {
            // Pegar o texto base (remover sufixo anterior se existir)
            let base = window._rrObterColBBaseLimpa(v);
            const suffixMark = '\nMotorista:';
            const suffIdx = base.indexOf(suffixMark);
            if (suffIdx !== -1) base = base.substring(0, suffIdx);

            const parts = [];
            parts.push('Motorista: ' + (v.motorista && v.motorista.trim() ? v.motorista.trim() : '—'));
            parts.push('Ajudante: ' + (v.ajudante && v.ajudante.trim() ? v.ajudante.trim() : '—'));

            let hasCandidate = false;
            cands.forEach(function(c) {
                let cMot = c.rota_motorista || '';
                if (cMot.startsWith('{')) { try { cMot = JSON.parse(cMot)[dataRota] || ''; } catch(e){} }
                const motNorm = cMot.toLowerCase().trim();
                if (motNorm && vMotNorm && motNorm === vMotNorm) {
                    const tipo = (c.tipo || '').toLowerCase().includes('motorista') ? 'Motorista' : 'Ajudante';
                    parts.push('Candidato: ' + c.nome + ' - ' + tipo);
                    hasCandidate = true;
                }
            });

            let finalBase = base;
            if (hasCandidate) {
                if (!finalBase.startsWith('⚠️ ATENÇÃO: LEVAR CANDIDATO DE TESTE')) {
                    finalBase = '⚠️ ATENÇÃO: LEVAR CANDIDATO DE TESTE\n\n' + finalBase.replace(/^\s+/, '');
                }
            } else {
                if (finalBase.startsWith('⚠️ ATENÇÃO: LEVAR CANDIDATO DE TESTE\n\n')) {
                    finalBase = finalBase.substring('⚠️ ATENÇÃO: LEVAR CANDIDATO DE TESTE\n\n'.length);
                } else if (finalBase.startsWith('⚠️ ATENÇÃO: LEVAR CANDIDATO DE TESTE')) {
                    finalBase = finalBase.substring('⚠️ ATENÇÃO: LEVAR CANDIDATO DE TESTE'.length).replace(/^\s+/, '');
                }
            }

            ta.value = finalBase + '\n' + parts.join('\n');
        }

        // ── 2. Atualizar header: adicionar avatar(s) de candidato ao fotosDiv ──
        const ajuSpan = document.getElementById('rr-avatar-aju-' + i);
        if (ajuSpan) {
            const parent = ajuSpan.parentElement; // div.display:flex (ajudante wrap)
            const fotosDiv = parent && parent.parentElement; // div.display:flex (fotosDiv)
            if (fotosDiv) {
                // Remove candidato avatares anteriores para evitar duplicatas
                Array.from(fotosDiv.querySelectorAll('.rr-cand-avatar-wrap')).forEach(function(el) { el.remove(); });

                // Adicionar avatares dos candidatos deste motorista
                cands.forEach(function(c) {
                    let cMot = c.rota_motorista || '';
                if (cMot.startsWith('{')) { try { cMot = JSON.parse(cMot)[dataRota] || ''; } catch(e){} }
                const motNorm = cMot.toLowerCase().trim();
                    if (!motNorm || !vMotNorm || motNorm !== vMotNorm) return;
                    const tipoCand = (c.tipo || '').toLowerCase().includes('motorista') ? 'Motorista' : 'Ajudante';
                    const wrap = document.createElement('div');
                    wrap.className = 'rr-cand-avatar-wrap';
                    wrap.style.cssText = 'display:flex;align-items:center;gap:6px;';
                    wrap.title = 'Candidato em Teste: ' + c.nome;
                    const avatarHtml = c.foto_base64
                        ? '<img src="' + c.foto_base64 + '" style="width:34px;height:34px;border-radius:50%;object-fit:cover;border:3px solid #7c3aed;box-shadow:0 0 0 1px #c4b5fd;">'
                        : '<div style="width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,0.2);display:flex;align-items:center;justify-content:center;font-size:0.9rem;font-weight:700;color:#fff;border:3px solid #7c3aed;">' + ((c.nome || '?')[0].toUpperCase()) + '</div>';
                    wrap.innerHTML = avatarHtml + '<span style="font-size:0.78rem;font-weight:600;color:rgba(255,255,255,0.95);">' + c.nome + '<br><span style="font-size:0.68rem;color:rgba(255,255,255,0.65);">🧪 ' + tipoCand + '</span></span>';
                    fotosDiv.appendChild(wrap);
                });
            }
        }
    });
}

window._rrAtribuirCandidato
window._rrAtribuirCandidato = async function(candidatoId, veiculoIdx, dataRotaParam) {
    let motoristaNome = '';
    if (veiculoIdx !== '') {
        const v = _rrVeiculos[parseInt(veiculoIdx)];
        if (v) motoristaNome = v.motorista || '';
    }
    const dataRota = dataRotaParam || window._rrDataRotaAtual || '';
    if (!dataRota) return (typeof showToast === 'function' ? showToast('Data da rota inválida.', 'error') : alert('Data da rota inválida.'));
    const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
    const headers = { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' };
    try {
        const r = await fetch('/api/candidatos-teste/' + candidatoId + '/rota-motorista', {
            method: 'PUT', headers,
            body: JSON.stringify({ data_rota: dataRota, motorista: motoristaNome })
        });
        if (r.ok) {
            const resData = await r.json();
            if (typeof showToast === 'function') showToast(motoristaNome ? 'Candidato atribuído a ' + motoristaNome + '!' : 'Atribuição removida!', 'success');
            if (!window._rrCandidatosTesteData) window._rrCandidatosTesteData = [];
            const cand = window._rrCandidatosTesteData.find(function(x) { return String(x.id) === String(candidatoId); });
            if (cand) {
                cand.rota_motorista = resData.rota_motorista;
            } else {
                window._rrCandidatosTesteData.push({ id: candidatoId, nome: '...', tipo: '', rota_motorista: resData.rota_motorista });
            }
            _rrPatchVehicleCards();
        }
    } catch(e) {
        console.error('[RR] Erro ao atribuir candidato:', e);
    }
};


window._rrSalvarColabObs = function(colabId, field, value) {
    if (!window._rrColabDisponiveisObs[colabId]) window._rrColabDisponiveisObs[colabId] = {};
    window._rrColabDisponiveisObs[colabId][field] = value;
};

window._rrAtualizarVeiculo = function(idx, campo, valor) {
    if (!_rrVeiculos[idx]) return;
    _rrVeiculos[idx][campo] = valor;

    if (campo === 'motorista' || campo === 'ajudante') {
        const fotoKey = campo === 'motorista' ? '_fotoMotorista' : '_fotoAjudante';
        const ringColor = campo === 'motorista' ? '#1d4ed8' : '#d97706';
        const ringGlow  = campo === 'motorista' ? '#93c5fd' : '#fcd34d';
        const spanId  = campo === 'motorista' ? `rr-avatar-mot-${idx}` : `rr-avatar-aju-${idx}`;
        const nomeLower = (valor || '').trim().toLowerCase();
        
        // Atualiza a foto (suporta correspondência com ou sem acento)
        _rrVeiculos[idx][fotoKey] = window._rrResolverFotoColab(valor);

        // Atualiza o DOM do avatar diretamente (preserva foco/tab)
        const spanEl = document.getElementById(spanId);
        if (spanEl) {
            const f = _rrVeiculos[idx][fotoKey];
            const n = valor;
            spanEl.innerHTML = f 
                ? `<img src="${f}" title="${n||''}" style="width:34px;height:34px;border-radius:50%;object-fit:cover;border:2px solid rgba(255,255,255,0.6);">`
                : `<div style="width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,0.2);display:flex;align-items:center;justify-content:center;font-size:0.9rem;font-weight:700;color:#fff;border:1px dashed rgba(255,255,255,0.5);">${(n&&n.trim()) ? n.trim()[0].toUpperCase() : '+'}</div>`;
        }

        // Sincroniza no textarea de colB
        const ta = document.querySelector(`.rr-textarea-edit[data-index="${idx}"]`);
        if (ta) {
            const label  = campo === 'motorista' ? 'Motorista' : 'Ajudante';
            const regex  = new RegExp(`^${label}: .+$`, 'm');
            let txt = ta.value;
            if (regex.test(txt)) {
                txt = valor
                    ? txt.replace(regex, `${label}: ${valor}`)
                    : txt.replace(regex, '').replace(/\n{3,}/g, '\n\n');
            } else if (valor) {
                txt = txt.trimEnd() + `\n${label}: ${valor}`;
            }
            ta.value = txt;
            _rrVeiculos[idx].colBEditado = txt;
        }
    }
};

window._rrFiltrarHabEquipePorVeiculo = function(v, habsList) {
    if (!Array.isArray(habsList) || !habsList.length) return [];
    const vStr = String((v && v.veiculo) || '').toUpperCase();
    const placaNorm = vStr.split(' ')[0].replace(/[-\s]/g, '').toUpperCase();
    const tipoFrota = String((window._rrFrotaTipoMap && window._rrFrotaTipoMap[placaNorm]) || (v && v._tipoVeiculo) || '').toLowerCase().trim();
    const ehCaminhaoTanque = tipoFrota === 'caminhão tanque' || tipoFrota === 'caminhao tanque' || vStr.includes('TANQUE');
    const ehCaminhaoCarroceria = tipoFrota === 'caminhão' || tipoFrota === 'caminhao' || ((vStr.includes('CAMINHÃO') || vStr.includes('CAMINHAO')) && !vStr.includes('CAMINHONETE') && !vStr.includes('TANQUE'));
    return habsList.filter(h => {
        const hNorm = String(h || '').toLowerCase().trim();
        if (hNorm === 'caminhão tanque' || hNorm === 'caminhao tanque') return ehCaminhaoTanque;
        if (hNorm === 'caminhão carroceria' || hNorm === 'caminhao carroceria') return ehCaminhaoCarroceria;
        return true;
    });
};

window._rrCarregarDicionarioColaboradores = async function() {
    try {
        fetch('/api/frota/veiculos', { headers: _rrAuthHeaders() }).then(r => r.ok ? r.json() : []).then(list => {
            window._rrFrotaTipoMap = window._rrFrotaTipoMap || {};
            (list || []).forEach(item => {
                const placaNorm = (item.placa || '').replace(/[-\s]/g, '').toUpperCase();
                if (placaNorm) window._rrFrotaTipoMap[placaNorm] = (item.tipo_veiculo || '').toLowerCase().trim();
            });
            if (typeof _rrVeiculos !== 'undefined' && _rrVeiculos && _rrVeiculos.length && typeof _rrRenderCorpo === 'function') {
                _rrRenderCorpo();
            }
        }).catch(() => {});
        const res = await fetch('/api/colaboradores/resumo', { headers: _rrAuthHeaders() });
        if (!res.ok) return;
        const list = await res.json();
        window._rrColabNomes = [];
        window._rrColabFotoMap = {};
        window._rrColabAvaliadorMap = {};
        list.forEach(c => {
            const nome = (c.nome_completo || '').trim();
            if (nome) {
                window._rrColabNomes.push(nome);
                const nomeKey = nome.toLowerCase();
                const nomeNorm = window._rrNormNomeColab(nome);
                window._rrColabFotoMap[nomeKey] = `/api/colaboradores/foto/${c.id}`;
                if (nomeNorm) window._rrColabFotoMap[nomeNorm] = `/api/colaboradores/foto/${c.id}`;
                // Registra motoristas avaliadores para filtro do dropdown de candidatos
                if ((c.departamento || '').toLowerCase().includes('motorista')) {
                    window._rrColabAvaliadorMap[nomeKey] = (c.motorista_avaliador || 'Não') === 'Sim';
                    if (nomeNorm) window._rrColabAvaliadorMap[nomeNorm] = (c.motorista_avaliador || 'Não') === 'Sim';
                }
            }
        });
        window._rrAtualizarDatalistColabs();
        if (typeof _rrVeiculos !== 'undefined' && Array.isArray(_rrVeiculos) && _rrVeiculos.length > 0) {
            let atualizouAlgumaFoto = false;
            _rrVeiculos.forEach(v => {
                const fMot = window._rrResolverFotoColab(v.motorista);
                const fAju = window._rrResolverFotoColab(v.ajudante);
                if (fMot && v._fotoMotorista !== fMot) { v._fotoMotorista = fMot; atualizouAlgumaFoto = true; }
                if (fAju && v._fotoAjudante !== fAju) { v._fotoAjudante = fAju; atualizouAlgumaFoto = true; }
            });
            if (atualizouAlgumaFoto && typeof _rrRenderCorpo === 'function') _rrRenderCorpo();
        }
    } catch(e) {
        console.error('[RR] Erro ao carregar dicionário de colaboradores globais', e);
    }
};

window._rrAtualizarDatalistColabs = function() {
    const dl = document.getElementById('rr-colabs-list');
    if (!dl) return;
    dl.innerHTML = '';
    window._rrColabNomes.forEach(nome => {
        const opt = document.createElement('option');
        opt.value = nome;
        dl.appendChild(opt);
    });
};

// ══════════════════════════════════════════════════════════════
//  EXPORTAR EXCEL E SALVAR NO HISTÓRICO
// ══════════════════════════════════════════════════════════════
window.rrExportarExcel = async function() {
    if (!_rrVeiculos.length) {
        showToast('Importe uma planilha primeiro.', 'error');
        return;
    }

    // Captura edições manuais e valida campos obrigatórios
    let faltouObs = false;
    _rrVeiculos.forEach((v, i) => {
        const ta = document.querySelector(`.rr-textarea-edit[data-index="${i}"]`);
        if (ta) v.colBEditado = ta.value;
        const to = document.querySelector(`.rr-textarea-obs[data-index="${i}"]`);
        if (to) {
            v.obsRoteirizador = to.value;
            if (!v.obsRoteirizador || !v.obsRoteirizador.trim()) {
                faltouObs = true;
                to.style.borderColor = '#dc2626';
            } else {
                to.style.borderColor = '#cbd5e1';
            }
        }
        const taAlt = document.querySelector(`.rr-textarea-alt[data-index="${i}"]`);
        if (taAlt) v.obsAlteracoes = taAlt.value;
    });

    if (faltouObs) {
        showToast('Preencha as Observações do Roteirizador para todas as saídas!', 'error');
        return;
    }

    // Validar que todos os candidatos de 2º dia / dia extra estão vinculados a um motorista da rota
    const candsRotaDia = window._rrCandidatosTesteData || [];
    if (candsRotaDia.length > 0) {
        const dataRotaVal = window._rrDataRotaAtual || '';
        const motoristasNaRota = new Set(
            (_rrVeiculos || []).map(v => String(v.motorista || '').toLowerCase().trim()).filter(Boolean)
        );
        const candsSemMotorista = [];
        candsRotaDia.forEach(c => {
            const motAtrib = (window._rrObterMotoristaCandidatoNaData ? window._rrObterMotoristaCandidatoNaData(c, dataRotaVal) : String(c.rota_motorista || '')).toLowerCase().trim();
            const selEl = document.getElementById('rr-select-cand-' + c.id);
            if (!motAtrib || !motoristasNaRota.has(motAtrib)) {
                candsSemMotorista.push(c.nome || 'Candidato');
                if (selEl) selEl.style.border = '2px solid #dc2626';
            } else if (selEl) {
                selEl.style.border = '1px solid #c4b5fd';
            }
        });

        if (candsSemMotorista.length > 0) {
            const painelCand = document.getElementById('rr-candidatos-teste-painel');
            if (painelCand && typeof painelCand.scrollIntoView === 'function') {
                painelCand.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            if (typeof Swal !== 'undefined') {
                Swal.fire({
                    icon: 'warning',
                    title: 'Candidato sem motorista vinculado',
                    html: 'Não é possível salvar o Resumo da Rota sem vincular todos os candidatos em teste (2º Dia / Dia Extra) a um motorista:<br><br><b>' + candsSemMotorista.join('<br>') + '</b>',
                    confirmButtonColor: '#7c3aed'
                });
            } else {
                showToast('Vincule o(s) candidato(s) a um motorista antes de salvar: ' + candsSemMotorista.join(', '), 'error');
            }
            return;
        }
    }

    // ── Se já veio do histórico, apenas baixa sem pedir nome ou salvar ──
    if (_rrCurrentId) {
        await _rrGerarExcel();
        return;
    }

    // ── Novo importe: verifica nome duplicado ─────────────────────────
    const nomeDefault = window._rrDefaultNomeResumo || 'Resumo de Rota';
    const nomeExistente = _rrHistoricoList.find(h => h.nome === nomeDefault);

    let nomeFinal;
    if (nomeExistente) {
        const { value, isConfirmed } = await Swal.fire({
            title: 'Nome já utilizado',
            html: `Já existe um resumo salvo com o nome <b>"${nomeDefault}"</b>.<br>Deseja salvar com um nome diferente?`,
            input: 'text',
            inputValue: nomeDefault + ' (2)',
            showCancelButton: true,
            confirmButtonText: 'Salvar com novo nome',
            cancelButtonText: 'Só baixar (sem salvar)',
            confirmButtonColor: '#2d9e5f',
        });
        if (!isConfirmed) { await _rrGerarExcel(); return; }
        nomeFinal = value || nomeDefault + ' (2)';
    } else {
        const { value, isConfirmed } = await Swal.fire({
            title: 'Salvar Resumo de Rota',
            input: 'text',
            inputLabel: 'Nome do resumo',
            inputValue: nomeDefault,
            showCancelButton: true,
            confirmButtonText: 'Exportar & Salvar',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#2d9e5f',
        });
        if (!isConfirmed) return;
        nomeFinal = value || nomeDefault;
    }

    // Salvar no banco
    try {
        const payload = {
            nome: nomeFinal,
            dados: {
                veiculos: _rrVeiculos,
                originalFileBase64: window._rrOriginalFileBase64 || null,
                originalFileName:   window._rrOriginalFileName   || null,
            }
        };
        const res = await fetch('/api/logistica/resumo-rota', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ..._rrAuthHeaders() },
            body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (data.success) {
            _rrCurrentId = data.id;
            window.rrListarHistorico();
            showToast('Resumo salvo no histórico com sucesso!', 'success');
        } else {
            showToast('Erro ao salvar resumo.', 'error');
        }
    } catch (e) {
        console.error(e);
        showToast('Erro de conexão ao salvar resumo.', 'error');
    }

    await _rrGerarExcel();
};

window.rrExcluirResumo = async function() {
    if (!_rrCurrentId) return;
    if (!confirm('Tem certeza que deseja excluir permanentemente este resumo da rota?')) return;
    try {
        const res = await fetch(`/api/logistica/resumo-rota/${_rrCurrentId}`, {
            method: 'DELETE',
            headers: _rrAuthHeaders()
        });
        const data = await res.json();
        if (data.success) {
            showToast('Resumo excluído com sucesso!', 'success');
            window.rrLimparResumo();
            window.rrListarHistorico();
        } else {
            showToast(data.error || 'Erro ao excluir.', 'error');
        }
    } catch (e) {
        console.error(e);
        showToast('Erro de conexão ao excluir.', 'error');
    }
};

window.rrSalvarResumo = async function() {
    // Captura snapshot antes de ler os textareas (para detectar mudanças)
    if (!_rrVeiculos.length) {
        showToast('Importe uma planilha primeiro.', 'error');
        return;
    }

    // Captura edições manuais e valida campos obrigatórios
    let faltouObs = false;
    _rrVeiculos.forEach((v, i) => {
        const ta = document.querySelector(`.rr-textarea-edit[data-index="${i}"]`);
        if (ta) v.colBEditado = ta.value;
        const to = document.querySelector(`.rr-textarea-obs[data-index="${i}"]`);
        if (to) {
            v.obsRoteirizador = to.value;
            if (!v.obsRoteirizador || !v.obsRoteirizador.trim()) {
                faltouObs = true;
                to.style.borderColor = '#dc2626';
            } else {
                to.style.borderColor = '#cbd5e1';
            }
        }
        const taAlt = document.querySelector(`.rr-textarea-alt[data-index="${i}"]`);
        if (taAlt) v.obsAlteracoes = taAlt.value;
    });

    if (faltouObs) {
        showToast('Preencha as Observações do Roteirizador para todas as saídas!', 'error');
        return;
    }

    let nomeFinal = window._rrDefaultNomeResumo || 'Resumo de Rota';

    // Se é um resumo novo
    if (!_rrCurrentId) {
        const nomeExistente = _rrHistoricoList.find(h => h.nome === nomeFinal);
        if (nomeExistente) {
            const { value, isConfirmed } = await Swal.fire({
                title: 'Nome já utilizado',
                html: `Já existe um resumo salvo com o nome <b>"${nomeFinal}"</b>.<br>Deseja salvar com um nome diferente?`,
                input: 'text',
                inputValue: nomeFinal + ' (2)',
                showCancelButton: true,
                confirmButtonText: 'Salvar com novo nome',
                cancelButtonText: 'Cancelar',
                confirmButtonColor: '#2d9e5f',
            });
            if (!isConfirmed) return;
            nomeFinal = value || nomeFinal + ' (2)';
        } else {
            const { value, isConfirmed } = await Swal.fire({
                title: 'Salvar Resumo de Rota',
                input: 'text',
                inputLabel: 'Nome do resumo',
                inputValue: nomeFinal,
                showCancelButton: true,
                confirmButtonText: 'Salvar',
                cancelButtonText: 'Cancelar',
                confirmButtonColor: '#2d9e5f',
            });
            if (!isConfirmed) return;
            nomeFinal = value || nomeFinal;
        }
    }

    try {
        const payload = {
            id: _rrCurrentId,
            nome: nomeFinal,
            dados: {
                veiculos: _rrVeiculos,
                originalFileBase64: window._rrOriginalFileBase64 || null,
                originalFileName:   window._rrOriginalFileName   || null,
            }
        };
        const res = await fetch('/api/logistica/resumo-rota', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ..._rrAuthHeaders() },
            body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (data.success) {
            _rrCurrentId = data.id;
            await window.rrListarHistorico();
            await window._rrRegistrarAlteracoes(nomeFinal);
            if (typeof window._rrCapturarSnapshot === "function") window._rrCapturarSnapshot();
            const sel = document.getElementById('rr-historico-select');
            if (sel) sel.value = _rrCurrentId;
            const btnOrig = document.getElementById('rr-btn-baixar-original');
            if (btnOrig) btnOrig.style.display = window._rrOriginalFileBase64 ? 'flex' : 'none';
        }
    } catch (e) {
        console.error('[RR] Erro ao salvar resumo:', e);
        showToast('Aviso: não foi possível salvar no histórico.', 'error');
    }

    await _rrGerarExcel();
};

// ══════════════════════════════════════════════════════════════
//  GERAR IMAGENS PNG DA ROTA  (1080 × 1920)
// ══════════════════════════════════════════════════════════════
async function _rrGerarImagensRota() {
    const W = 1080, H = 1920;
    const PAD = 28;
    const HDR_H = 96;          // altura do cabeçalho de página
    const V_HDR_H = 54;        // altura do header do card de veículo
    const CREW_R = 38;         // raio da foto circular
    const CREW_ROW_H = 90;     // altura por tripulante
    const LEFT_W = 270;        // largura da coluna esquerda (equipe)
    const RIGHT_X = PAD + LEFT_W + 16;
    const RIGHT_W = W - RIGHT_X - PAD;
    const SRV_LH = 30;         // line-height dos serviços
    const BODY_PAD_V = 18;     // padding vertical interno do card
    // Helper para calcular altura da equipe
    function getCrewCount(v) {
        let count = 2; // motorista + ajudante
        const cands = (window._rrCandidatosTesteData || []).filter(c => c.rota_motorista && c.rota_motorista.toLowerCase().trim() === (v.motorista || '').toLowerCase().trim());
        return count + cands.length;
    }
    function getCrewH(v) {
        const c = getCrewCount(v);
        return BODY_PAD_V + CREW_ROW_H * c + 8 * (c - 1) + BODY_PAD_V;
    }
    const CARD_GAP = 10;

    // ── Pre-carregar fotos via fetch + auth ─────────────────────
    // Re-aplica mapa de fotos antes de gerar (garante fotos carregadas do historico)
    {
        _rrVeiculos.forEach(v => {
            if (!v._fotoMotorista) v._fotoMotorista = window._rrResolverFotoColab(v.motorista);
            if (!v._fotoAjudante)  v._fotoAjudante  = window._rrResolverFotoColab(v.ajudante);
        });
    }
    const cache = {};
    const toLoad = new Set();
    _rrVeiculos.forEach(v => {
        if (v._fotoMotorista) toLoad.add(v._fotoMotorista);
        if (v._fotoAjudante)  toLoad.add(v._fotoAjudante);
    });
    const base64ToLoad = new Set();
    (window._rrCandidatosTesteData || []).forEach(c => {
        if (c.foto_base64) base64ToLoad.add(c.foto_base64);
    });
    await Promise.allSettled([...toLoad].map(async url => {
        try {
            // Não envia cabeçalho Authorization para não gerar erro de CORS no redirecionamento do R2
            const r = await fetch(url);
            if (!r.ok) throw 0;
            const b = await r.blob();
            const bu = URL.createObjectURL(b);
            await new Promise((ok, fail) => {
                const im = new Image();
                im.onload = () => { cache[url] = im; URL.revokeObjectURL(bu); ok(); };
                im.onerror = () => { cache[url] = null; ok(); };
                im.src = bu;
            });
        } catch { cache[url] = null; }
    }));
    await Promise.allSettled([...base64ToLoad].map(async b64 => {
        try {
            await new Promise((ok) => {
                const im = new Image();
                im.onload = () => { cache[b64] = im; ok(); };
                im.onerror = () => { cache[b64] = null; ok(); };
                im.src = b64;
            });
        } catch { cache[b64] = null; }
    }));

    function lineStyle(line) {
        const u = line.toUpperCase().trim();
        // Apenas títulos de seção (terminam com ':') recebem cor especial
        if (u.endsWith(':')) {
            if (u.includes('RETIRADA'))
                return { color: '#b91c1c', bold: true };   // vermelho
            if (u.includes('ENTREGA'))
                return { color: '#1e40af', bold: true };   // azul
            if (u.includes('MANUTENCAO') || u.includes('MANUTEN\u00c7\u00c3O') || u.includes('MANUTEN\u00c7\u00c3O'))
                return { color: '#78350f', bold: true };   // marrom
        }
        return { color: '#1e293b', bold: false };
    }

    // Quebra de texto em múltiplas linhas para evitar compressão
    function wrapText(ctx, text, maxW) {
        if (ctx.measureText(text).width <= maxW) return [text];
        const words = text.split(' ');
        const lines = [];
        let cur = '';
        for (const word of words) {
            const test = cur ? cur + ' ' + word : word;
            if (ctx.measureText(test).width > maxW && cur) {
                lines.push(cur);
                cur = word;
            } else {
                cur = test;
            }
        }
        if (cur) lines.push(cur);
        return lines.length ? lines : [text];
    }

    // ── Estimativa de altura do card ─────────────────────────────
    function cardH(v) {
        const colB = window._rrObterColBBaseLimpa(v);
        let sh = BODY_PAD_V;
        colB.split('\n').forEach(l => { sh += l.trim() ? SRV_LH + 3 : 8; });
        sh += BODY_PAD_V;
        return V_HDR_H + 1 + Math.max(getCrewH(v), sh) + 2 + CARD_GAP;
    }

    // ── Paginação ─────────────────────────────────────────────────
    const AVAIL = H - HDR_H - PAD;
    const pages = [[]];
    let used = 0;
    for (const v of _rrVeiculos) {
        const h = cardH(v);
        if (used + h > AVAIL && pages[pages.length - 1].length > 0) {
            pages.push([]);
            used = 0;
        }
        pages[pages.length - 1].push(v);
        used += h;
    }

    // ── Helpers de desenho ────────────────────────────────────────
    function roundRect(ctx, x, y, w, h, r, fill) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.arcTo(x + w, y, x + w, y + r, r);
        ctx.lineTo(x + w, y + h - r);
        ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
        ctx.lineTo(x + r, y + h);
        ctx.arcTo(x, y + h, x, y + h - r, r);
        ctx.lineTo(x, y + r);
        ctx.arcTo(x, y, x + r, y, r);
        ctx.closePath();
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    }

    function drawPhoto(ctx, img, cx, cy, r, initials, ring) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        // NÃO chamar closePath() para arco completo — evita linha diagonal na foto
        if (img) {
            ctx.clip();
            ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
        } else {
            ctx.fillStyle = ring || '#16a34a';
            ctx.fill();
            ctx.clip();
            ctx.fillStyle = '#fff';
            ctx.font = `bold ${Math.floor(r * 0.74)}px Arial`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(initials || '?').substring(0, 2).toUpperCase(), cx, cy + 1);
        }
        ctx.restore();
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r + 2.5, 0, Math.PI * 2);
        ctx.strokeStyle = ring || '#16a34a';
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.restore();
    }

    // ── Renderizar páginas ────────────────────────────────────────
    const canvases = [];

    for (let pi = 0; pi < pages.length; pi++) {
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const ctx = cv.getContext('2d');

        // Fundo da página
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(0, 0, W, H);

        // Cabeçalho verde
        const hg = ctx.createLinearGradient(0, 0, 0, HDR_H);
        hg.addColorStop(0, '#155d38');
        hg.addColorStop(1, '#2d9e5f');
        ctx.fillStyle = hg;
        ctx.fillRect(0, 0, W, HDR_H);

        ctx.fillStyle = '#fff';
        ctx.font = 'bold 40px Arial';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('AMÉRICA RENTAL', PAD + 6, HDR_H * 0.37);

        const ds = window._rrDataRotaAtual
            ? new Date(window._rrDataRotaAtual + 'T12:00:00').toLocaleDateString('pt-BR', {weekday:'long', day:'2-digit', month:'long', year:'numeric'})
            : new Date().toLocaleDateString('pt-BR', {weekday:'long', day:'2-digit', month:'long', year:'numeric'});
        ctx.font = '22px Arial';
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.fillText('Resumo de Rota — ' + ds.charAt(0).toUpperCase() + ds.slice(1), PAD + 6, HDR_H * 0.7);

        ctx.font = 'bold 22px Arial';
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.textAlign = 'right';
        ctx.fillText(`${pi + 1} / ${pages.length}`, W - PAD, HDR_H * 0.5);

        // Veículos
        let cy = HDR_H + PAD;

        for (const v of pages[pi]) {
            const colB = window._rrObterColBBaseLimpa(v);
            const lines = colB.split('\n');

            let sh = BODY_PAD_V;
            lines.forEach(l => { sh += l.trim() ? SRV_LH + 3 : 8; });
            sh += BODY_PAD_V;
            const bodyH = Math.max(getCrewH(v), sh);
            const totalH = V_HDR_H + 1 + bodyH;

            // Sombra suave + fundo branco do card
            ctx.shadowColor = 'rgba(0,0,0,0.09)';
            ctx.shadowBlur = 10;
            ctx.shadowOffsetY = 3;
            roundRect(ctx, PAD, cy, W - PAD * 2, totalH, 10, '#ffffff');
            ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;

            // Borda do card
            ctx.save();
            roundRect(ctx, PAD, cy, W - PAD * 2, totalH, 10);
            ctx.strokeStyle = '#dde3ea';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.restore();

            // Header do veículo (cinza)
            ctx.fillStyle = '#e8edf2';
            roundRect(ctx, PAD, cy, W - PAD * 2, V_HDR_H, 10, '#e8edf2');
            ctx.fillStyle = '#e8edf2';
            ctx.fillRect(PAD, cy + 10, W - PAD * 2, V_HDR_H - 10);

            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 26px Arial';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText('🚚  ' + (v.veiculo || ''), PAD + 18, cy + V_HDR_H / 2);

            // Linha divisória após header do veículo
            ctx.fillStyle = '#cdd5df';
            ctx.fillRect(PAD, cy + V_HDR_H, W - PAD * 2, 1);

            const bodyY = cy + V_HDR_H + 1;

            // Divisor vertical esquerda|direita
            ctx.fillStyle = '#e9eef3';
            ctx.fillRect(PAD + LEFT_W, bodyY, 1, bodyH);

            // ── Esquerda: Equipe ──
            let crY = bodyY + BODY_PAD_V;

            const drawMember = (nome, cargo, fotoUrl, ring) => {
                const photoX = PAD + CREW_R + 12;
                const photoY = crY + CREW_R + 4;
                const img = fotoUrl ? (cache[fotoUrl] || null) : null;
                const ini = (nome || '?').split(' ').filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
                drawPhoto(ctx, img, photoX, photoY, CREW_R, ini, ring);

                const tx = PAD + CREW_R * 2 + 22;
                const tw = LEFT_W - CREW_R * 2 - 30;

                ctx.fillStyle = '#0f172a';
                ctx.font = 'bold 21px Arial';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'top';
                let displayNome = (nome || '—').replace(/\s+/g, ' ').trim();
                if (ctx.measureText(displayNome).width > tw) {
                    const parts = displayNome.split(' ');
                    displayNome = parts.slice(0, 2).join(' ');
                    if (ctx.measureText(displayNome).width > tw) displayNome = parts[0];
                }
                ctx.fillText(displayNome, tx, crY + 10);

                ctx.fillStyle = '#64748b';
                ctx.font = '18px Arial';
                ctx.fillText(cargo || '', tx, crY + 37);
                crY += CREW_ROW_H;
            };

            drawMember(v.motorista, 'Motorista', v._fotoMotorista, '#1d4ed8');

            // Separador entre motorista e ajudante — desenhado ENTRE as duas fotos
            // crY após motor = bodyY + BODY_PAD_V + CREW_ROW_H
            // motor foto bottom = crY - CREW_ROW_H + CREW_R*2 + 4  
            // aju foto top    = crY + 4
            // meio da lacuna = crY - (CREW_ROW_H - CREW_R*2 - 4) / 2 = crY - 3
            ctx.strokeStyle = '#e9eef3';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(PAD + 10, crY - 4);
            ctx.lineTo(PAD + LEFT_W - 8, crY - 4);
            ctx.stroke();

            drawMember(v.ajudante, 'Ajudante Geral', v._fotoAjudante, '#d97706'); // amarelo
            
            // Desenhar candidatos em teste
            // rota_motorista pode ser JSON {"YYYY-MM-DD":"Nome"} — faz parse igual ao _rrPatchVehicleCards
            const _dataRota = window._rrDataRotaAtual || '';
            const cands = (window._rrCandidatosTesteData || []).filter(c => {
                if (!c.rota_motorista) return false;
                let cMot = c.rota_motorista;
                if (typeof cMot === 'string' && cMot.startsWith('{')) {
                    try { cMot = JSON.parse(cMot)[_dataRota] || ''; } catch(e) { cMot = ''; }
                }
                return cMot && cMot.toLowerCase().trim() === (v.motorista || '').toLowerCase().trim();
            });
            cands.forEach(cand => {
                ctx.strokeStyle = '#e9eef3';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(PAD + 8, crY - 4);
                ctx.lineTo(PAD + LEFT_W - 8, crY - 4);
                ctx.stroke();

                const tipoCand = (cand.tipo || '').toLowerCase().includes('motorista') ? 'Motorista' : 'Ajudante';
                drawMember(cand.nome, 'Candidato: ' + tipoCand, cand.foto_base64, '#7c3aed'); // roxo
            });

            // ── Direita: Serviços (word-wrap, sem compressão) ──
            let sy = bodyY + BODY_PAD_V;
            for (const line of lines) {
                if (!line.trim()) { sy += 8; continue; }
                const { color, bold } = lineStyle(line);
                const isIndent = /^\s{2,}/.test(line);
                const dx = isIndent ? 18 : 0;
                const fs = bold ? 21 : 20;
                ctx.fillStyle = color;
                ctx.font = `${bold ? 'bold ' : ''}${fs}px Arial`;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'top';
                // Quebra em múltiplas linhas se necessário
                const wrapped = wrapText(ctx, line.trim(), RIGHT_W - dx - 8);
                const isObsLine = !line.trim().endsWith(':') && line.includes(':') && !bold;
                
                for (let j = 0; j < wrapped.length; j++) {
                    const wl = wrapped[j];
                    if (j === 0 && isObsLine) {
                        const idx = wl.indexOf(':');
                        if (idx !== -1) {
                            const p1 = wl.substring(0, idx + 1);
                            const p2 = wl.substring(idx + 1);
                            ctx.font = `bold ${fs}px Arial`;
                            ctx.fillText(p1, RIGHT_X + dx, sy);
                            const w1 = ctx.measureText(p1).width;
                            ctx.font = `${fs}px Arial`;
                            ctx.fillText(p2, RIGHT_X + dx + w1, sy);
                        } else {
                            ctx.fillText(wl, RIGHT_X + dx, sy);
                        }
                    } else {
                        ctx.font = `${bold ? 'bold ' : ''}${fs}px Arial`;
                        ctx.fillText(wl, RIGHT_X + dx, sy);
                    }
                    sy += SRV_LH + 3;
                    if (sy > bodyY + bodyH - 10) break;
                }
                if (sy > bodyY + bodyH - 10) break;
            }

            cy += totalH + CARD_GAP;
        }

        // Rodapé
        ctx.fillStyle = '#94a3b8';
        ctx.font = '19px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('América Rental Equipamentos — Logística', W / 2, H - 20);

        canvases.push(cv);
    }

    return canvases;
}

// ── Gera e baixa o arquivo Excel ──────────────
async function _rrGerarExcel() {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'América Rental';
    const ws = wb.addWorksheet('Resumo de Rota');

    // ─── Cabeçalhos exatos da nova planilha de exemplo (26 colunas) ──────────
    const SR_HEADERS = [
        "Titulo*    Solicitado", "endereço completo*    Solicitado", "Carga",
        "Janela de horário inicial", "Janela de horário final", "Tempo de serviço",
        "Anotações", "Latitude", "Longitude", "Identificação de referência",
        "Habilidade necessária", "Habilidade opcional", "Pessoa de contato",
        "Telefone de contato", "Janela de horário inicial 2", "Janela de horário final 2",
        "Capacidade 2", "Capacidade 3", "Prioridade", "SMS", "Correio eletrônico de contato",
        "Carga pick", "Carga pick 2", "Carga pick 3", "Data agendada", "Tipo de visita"
    ];
    const ANOTACOES_COL = 7; // 1-based index of "Anotações" = column G
    const LAT_COL = 8;       // 1-based index of "Latitude" = column H
    const LON_COL = 9;       // 1-based index of "Longitude" = column I

    const darkGreen = { argb: 'FF1A3C2E' };
    const lightGreen = { argb: 'FFF0FBF4' };
    const borderThin = { style: 'thin', color: { argb: 'FFCBD5E1' } };
    const borderStyle = { top: borderThin, bottom: borderThin, left: borderThin, right: borderThin };

    // Adiciona os cabeçalhos na linha 1
    const hdr1 = ws.addRow(SR_HEADERS);
    SR_HEADERS.forEach((_, ci) => {
        const cell = hdr1.getCell(ci + 1);
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 9 };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: darkGreen };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.border = borderStyle;
    });
    hdr1.height = 22;

    // Ordena veículos em ordem alfabética na planilha
    const veiculosOrdenados = [..._rrVeiculos].sort((a, b) => (a.veiculo || '').localeCompare(b.veiculo || '', 'pt-BR', { sensitivity: 'base' }));

    veiculosOrdenados.forEach((v, i) => {
        let colB = window._rrObterColBBaseLimpa(v);
        
        let equipeText = [];
        if (v.motorista && v.motorista.trim()) equipeText.push(`MOTORISTA: ${v.motorista.trim().toUpperCase()}`);
        if (v.ajudante && v.ajudante.trim()) equipeText.push(`AJUDANTE: ${v.ajudante.trim().toUpperCase()}`);
        if (equipeText.length > 0) {
            colB = colB + '\n\n' + equipeText.join('\n');
        }

        const nLines = (colB.match(/\n/g) || []).length + 1;
        const rowH   = Math.max(20, nLines * 14);
        const zebra  = i % 2 === 0 ? lightGreen : null;
        const enderecoBase = `Rua Salto da Divisa, ${97 + i} - Pq. Alvorada - Guarulhos`;

        // --- Saída ---
        const dataSaida = new Array(26).fill('');
        dataSaida[0] = `${v.veiculo} - Saída`; // Coluna A (Titulo)
        dataSaida[1] = enderecoBase;                    // Coluna B
        dataSaida[ANOTACOES_COL - 1] = colB;            // Coluna G
        dataSaida[LAT_COL - 1] = '-23.433853765885214'; // Coluna H
        dataSaida[LON_COL - 1] = '-46.42011440858504';  // Coluna I

        const rowSaida = ws.addRow(dataSaida);
        rowSaida.getCell(1).font = { bold: true, size: 9 };
        rowSaida.getCell(ANOTACOES_COL).alignment = { vertical: 'top', wrapText: true };
        rowSaida.height = rowH;
        if (zebra) {
            [1, 2, ANOTACOES_COL, LAT_COL, LON_COL].forEach(c => {
                rowSaida.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: zebra };
            });
        }
        [1, 2, ANOTACOES_COL, LAT_COL, LON_COL].forEach(c => { rowSaida.getCell(c).border = borderStyle; });

        // --- Retorno ---
        const dataRetorno = new Array(26).fill('');
        dataRetorno[0] = `${v.veiculo} - Retorno`;
        dataRetorno[1] = enderecoBase;                    // Coluna B
        dataRetorno[LAT_COL - 1] = '-23.433853765885214'; // Coluna H
        dataRetorno[LON_COL - 1] = '-46.42011440858504';  // Coluna I

        const rowRetorno = ws.addRow(dataRetorno);
        rowRetorno.getCell(1).font = { bold: true, size: 9 };
        rowRetorno.height = 30;
        if (zebra) {
            [1, 2, LAT_COL, LON_COL].forEach(c => {
                rowRetorno.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: zebra };
            });
        }
        [1, 2, LAT_COL, LON_COL].forEach(c => { rowRetorno.getCell(c).border = borderStyle; });
    });

    // Larguras
    ws.getColumn(1).width = 38;  // A: Titulo
    ws.getColumn(2).width = 20;  // B: endereço completo
    ws.getColumn(3).width = 15;  // C: Carga
    ws.getColumn(4).width = 15;  // D: Janela inicial
    ws.getColumn(5).width = 15;  // E: Janela final
    ws.getColumn(6).width = 15;  // F: Tempo de serviço
    ws.getColumn(ANOTACOES_COL).width = 70; // G: Anotações/Resumo
    ws.getColumn(LAT_COL).width = 20; // H: Latitude
    ws.getColumn(LON_COL).width = 20; // I: Longitude
    
    // Demais colunas com largura padrão
    for (let c = 10; c <= 26; c++) {
        ws.getColumn(c).width = 12;
    }

    const buf  = await wb.xlsx.writeBuffer();
    const hoje = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-');
    const nomeBase = `Resumo_Rota_${hoje}`;

    // ── Gerar imagens ─────────────────────────────────────────────
    showToast('⏳ Gerando imagens da rota...', 'info');
    let canvases = [];
    try { canvases = await _rrGerarImagensRota() || []; }
    catch (e) { console.error('[RR] Erro ao gerar imagens:', e); }

    // ── Empacotar tudo em ZIP ────────────────────────────────────
    try {
        const zip = new JSZip();

        // Excel na raiz do ZIP
        zip.file(`${nomeBase}.xlsx`, buf);

        // Imagens em pasta Imagens/
        if (canvases.length > 0) {
            const imgFolder = zip.folder('Imagens');
            await Promise.all(canvases.map((cv, i) =>
                new Promise(res => cv.toBlob(b => {
                    if (b) imgFolder.file(`img_${String(i + 1).padStart(2, '0')}.png`, b);
                    res();
                }, 'image/png'))
            ));
        }

        const zipBlob = await zip.generateAsync({
            type: 'blob',
            compression: 'DEFLATE',
            compressionOptions: { level: 4 },
        });

        saveAs(zipBlob, `${nomeBase}.zip`);
        showToast(`✅ ZIP gerado: planilha + ${canvases.length} imagem(ns)!`, 'success');
    } catch (err) {
        console.error('[RR] Erro ao gerar ZIP:', err);
        // Fallback: baixa só o Excel
        const excelBlob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        saveAs(excelBlob, `${nomeBase}.xlsx`);
        showToast('⚠️ Erro no ZIP. Planilha baixada individualmente: ' + (err.message || err), 'warning');
    }
}


window._rrAbrirHistoricoAlteracoes = async function() {
    const overlay = document.createElement('div');
    overlay.id = 'rr-hist-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.7);z-index:9999;display:flex;align-items:flex-start;justify-content:center;padding:40px 20px;backdrop-filter:blur(3px);overflow-y:auto;';
    overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
    overlay.innerHTML = `<div style="background:#fff;border-radius:16px;width:100%;max-width:1100px;box-shadow:0 25px 60px rgba(0,0,0,.35);animation:rrHistSlide .25s ease;">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:1.2rem 1.5rem;background:linear-gradient(135deg,#2d9e5f,#1a7a46);border-radius:16px 16px 0 0;position:sticky;top:0;z-index:1;">
            <div style="display:flex;align-items:center;gap:10px;">
                <i class="ph ph-clock-counter-clockwise" style="font-size:1.4rem;color:rgba(255,255,255,0.8);"></i>
                <span style="color:#fff;font-weight:700;font-size:1.05rem;">Histórico de Alterações — Resumo de Rota</span>
            </div>
            <button onclick="document.getElementById('rr-hist-overlay').remove()" style="background:rgba(255,255,255,.2);border:none;border-radius:8px;color:#fff;width:32px;height:32px;cursor:pointer;font-size:1.1rem;display:flex;align-items:center;justify-content:center;">✕</button>
        </div>
        <div style="padding:1.5rem;" id="rr-hist-body"><div style="text-align:center;padding:2rem;color:#94a3b8;">Carregando...</div></div>
    </div>
    <style>@keyframes rrHistSlide{from{transform:translateY(-20px);opacity:0}to{transform:translateY(0);opacity:1}}</style>`;
    document.body.appendChild(overlay);

    try {
        const token = window.currentToken || localStorage.getItem('erp_token') || '';
        const res = await fetch('/api/logistica/resumo-rota-auditoria', {
            headers: { Authorization: 'Bearer ' + token }
        });
        const rows = await res.json();
        const body = document.getElementById('rr-hist-body');
        if (!rows || !rows.length) {
            body.innerHTML = '<div style="text-align:center;padding:3rem;color:#94a3b8;"><i class="ph ph-clock" style="font-size:3rem;opacity:0.4;"></i><p style="margin-top:1rem;">Nenhuma alteração registrada ainda.</p></div>';
            return;
        }
        body.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:0.85rem;">
            <thead><tr style="background:#f1f5f9;">
                <th style="padding:10px 12px;text-align:left;font-size:0.75rem;text-transform:uppercase;color:#64748b;border-bottom:2px solid #e2e8f0;">Data/Hora</th>
                <th style="padding:10px 12px;text-align:left;font-size:0.75rem;text-transform:uppercase;color:#64748b;border-bottom:2px solid #e2e8f0;">Dia da Rota</th>
                <th style="padding:10px 12px;text-align:left;font-size:0.75rem;text-transform:uppercase;color:#64748b;border-bottom:2px solid #e2e8f0;">Veículo</th>
                <th style="padding:10px 12px;text-align:left;font-size:0.75rem;text-transform:uppercase;color:#64748b;border-bottom:2px solid #e2e8f0;">Campo</th>
                <th style="padding:10px 12px;text-align:left;font-size:0.75rem;text-transform:uppercase;color:#64748b;border-bottom:2px solid #e2e8f0;">Usuário</th>
                <th style="padding:10px 12px;text-align:left;font-size:0.75rem;text-transform:uppercase;color:#64748b;border-bottom:2px solid #e2e8f0;">Conteúdo Anterior</th>
                <th style="padding:10px 12px;text-align:left;font-size:0.75rem;text-transform:uppercase;color:#64748b;border-bottom:2px solid #e2e8f0;">Conteúdo Atual</th>
            </tr></thead>
            <tbody>${rows.map((r, i) => {
                const dataFmt = r.data_rota ? r.data_rota.split('-').reverse().join('/') : '—';
                return `<tr style="background:${i%2===0?'#fff':'#f8fafc'};border-bottom:1px solid #f1f5f9;">
                    <td style="padding:10px 12px;color:#475569;white-space:nowrap;">${(r.created_at||'').slice(0,16).replace('T',' ')}</td>
                    <td style="padding:10px 12px;font-weight:600;color:#1e293b;">${dataFmt}</td>
                    <td style="padding:10px 12px;color:#475569;">${r.veiculo||'—'}</td>
                    <td style="padding:10px 12px;"><span style="background:#f0fdf4;color:#16a34a;border-radius:6px;padding:2px 8px;font-size:0.8rem;">${r.campo||'—'}</span></td>
                    <td style="padding:10px 12px;color:#7c3aed;font-weight:600;">${r.usuario_nome||'—'}</td>
                    <td style="padding:10px 12px;font-size:0.8rem;color:#ef4444;max-width:200px;overflow:hidden;text-overflow:ellipsis;">${r.valor_anterior||'—'}</td>
                    <td style="padding:10px 12px;font-size:0.8rem;color:#10b981;max-width:200px;overflow:hidden;text-overflow:ellipsis;">${r.valor_atual||'—'}</td>
                </tr>`;
            }).join('')}</tbody>
        </table>`;
    } catch(e) {
        document.getElementById('rr-hist-body').innerHTML = '<div style="text-align:center;padding:2rem;color:#dc2626;">Erro ao carregar histórico: ' + e.message + '</div>';
    }
};

window._rrSnapshot = null;
window._rrCapturarSnapshot = function() {
    window._rrSnapshot = JSON.parse(JSON.stringify(_rrVeiculos || []));
};

window._rrRegistrarAlteracoes = async function(nomeFinal) {
    if (!window._rrSnapshot) return;
    const token = window.currentToken || localStorage.getItem('erp_token') || '';
    const hoje = new Date().toISOString().split('T')[0];
    
    let dataRota = hoje;
    const infoData = document.getElementById('rr-data-info');
    if (infoData && infoData.innerText) {
        const m = infoData.innerText.match(/(\d{1,2})\s+de\s+([a-zA-Zç]+)\s+de\s+(\d{4})/);
        if (m) {
            const meses = {janeiro:'01',fevereiro:'02','março':'03',abril:'04',maio:'05',junho:'06',julho:'07',agosto:'08',setembro:'09',outubro:'10',novembro:'11',dezembro:'12'};
            dataRota = `${m[3]}-${meses[m[2].toLowerCase()]}-${m[1].padStart(2,'0')}`;
        }
    }

    const promises = [];
    _rrVeiculos.forEach((v, i) => {
        const snap = window._rrSnapshot[i];
        if (!snap) return;
        const placa = (v.veiculo || 'N/A').split(' ')[0];

        const checkDiff = (campo, oldVal, newVal) => {
            if ((oldVal || '') !== (newVal || '')) {
                promises.push(fetch('/api/logistica/resumo-rota-auditoria', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
                    body: JSON.stringify({
                        data_rota: dataRota,
                        nome_resumo: nomeFinal,
                        veiculo: placa,
                        campo: campo,
                        valor_anterior: oldVal || '',
                        valor_atual: newVal || ''
                    })
                }));
            }
        };

        checkDiff('Resumo da Rota', snap.colBEditado, v.colBEditado);
        checkDiff('Observações do Roteirizador', snap.obsRoteirizador, v.obsRoteirizador);
        checkDiff('Observações de Alterações', snap.obsAlteracoes, v.obsAlteracoes);
        checkDiff('Motorista', snap.motorista, v.motorista);
        checkDiff('Ajudante', snap.ajudante, v.ajudante);
        checkDiff('Veículo', snap.veiculo, v.veiculo);
    });

    if (promises.length === 0) {
        promises.push(fetch('/api/logistica/resumo-rota-auditoria', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify({
                data_rota: dataRota,
                nome_resumo: nomeFinal,
                veiculo: _rrVeiculos[0] ? _rrVeiculos[0].veiculo.split(' ')[0] : 'N/A',
                campo: 'SISTEMA',
                valor_anterior: '0',
                valor_atual: 'Salvo sem alterações'
            })
        }));
    }

    if (promises.length) {
        try {
            const resList = await Promise.all(promises);
            const badRes = resList.find(r => !r.ok);
            if (badRes) {
                if (typeof showToast === 'function') showToast('DEBUG: Backend Error HTTP ' + badRes.status, 'error');
            } else {
                if (typeof showToast === 'function') showToast('DEBUG: Auditoria registrada com sucesso!', 'success');
            }
            console.log('[RR] Auditoria salva:', promises.length, 'alterações');
        } catch (e) {
            console.error('Erro ao registrar auditoria de Resumo Rota', e);
            if (typeof showToast === 'function') showToast('DEBUG: Erro de rede na auditoria: ' + e.message, 'error');
        }
    } else {
        if (typeof showToast === 'function') showToast('DEBUG: Nenhuma alteração detectada (snapshot idêntico)', 'info');
    }
};
