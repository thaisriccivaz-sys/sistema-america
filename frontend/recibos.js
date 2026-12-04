// ─────────────────────────────────────────────────────────────────────────────
// recibos.js — Recibos de Benefícios em Massa (VR, VT, VC)
// v3.0 — campo nome_completo corrigido, sem "dias úteis globais",
//         VC proporcional via diasTrab+faltas, erro RHID detalhado
// ─────────────────────────────────────────────────────────────────────────────

// ─── Estado Global ────────────────────────────────────────────────────────────
let _recibosAllColabs   = [];
let _recibosFiltrados   = [];
let _recibosDeptTipoMap = {}; // { 'Logística': 'Operacional', 'RH': 'Administrativo' }
let _recibosSelecoes    = {}; // { id: { selecionado, diasTrabalhados, faltas, diasExtra, pontoStatus, isAutoSupervisao, historicoEncontrado, apuracaoDiaria } }
let _recibosSortCol     = 'nome';
let _recibosSortAsc     = true;

// ─── Calendário de Feriados ───────────────────────────────────────────────────
let _feriadosBrasil = {};

// ─── Helper: Verifica se colaborador Intermitente tem valor TOTAL = R$ 0,00 ──────
// Retorna true quando é Intermitente E todos os recibos (VR + VC/VT) somam zero.
function _isIntermitenteZerado(c, s) {
    if ((c.tipo_contrato || '').toLowerCase().indexOf('intermitente') === -1) return false;
    const valorVR   = window._recibosValorVR || 35.00;
    const dtrab     = (s && s.diasTrabalhados) || 0;
    const dVR       = (s && s.diasVR != null && s.diasVR > 0) ? s.diasVR : dtrab;
    const dExtra    = (s && s.diasExtra) || 0;
    const folgas    = (s && s.folgasVR) || 0;
    const faltas    = (s && s.faltasVR) || 0;
    // VR
    const diasBruto = (window._recibos_diasBruto && window._recibos_diasBruto > 0) ? window._recibos_diasBruto : dVR;
    const brutoVR   = diasBruto * valorVR + dExtra * valorVR;
    const descVR    = (folgas + faltas) * valorVR;
    let totalVR     = Math.max(0, brutoVR - descVR);
    if (s && s.valVREdit != null) totalVR = parseFloat(s.valVREdit);
    // VC / VT
    const mTransp   = (c.meio_transporte || '').toLowerCase();
    let   valTransp = parseFloat(c.valor_transporte) || 0;
    let   totalVCVT = 0;
    if (_isVT(mTransp)) {
        const vt = valTransp * 2;
        const diasVT = Math.max(0, 30 - ((s && s.folgasVT) || 0) - ((s && s.faltasVT) || 0));
        totalVCVT = s && s.valVTEdit != null ? parseFloat(s.valVTEdit) : diasVT * vt;
    } else if (_isVC(mTransp)) {
        const diariaVC = valTransp / 30;
        const faltasVC = (s && s.faltasVT) || 0;
        totalVCVT = s && s.valVTEdit != null ? parseFloat(s.valVTEdit) : Math.max(0, valTransp - faltasVC * diariaVC);
    }
    return (totalVR + totalVCVT) === 0;
}

/**
 * Busca feriados do ano e retorna a lista de datas ('YYYY-MM-DD').
 */
async function _getFeriados(ano) {
    if (!_feriadosBrasil[ano]) {
        try {
            const res = await fetch(`https://brasilapi.com.br/api/feriados/v1/${ano}`);
            if (res.ok) {
                const data = await res.json();
                _feriadosBrasil[ano] = data.map(f => f.date);
            } else {
                _feriadosBrasil[ano] = [];
            }
        } catch(e) {
            _feriadosBrasil[ano] = [];
        }
    }
    return _feriadosBrasil[ano];
}

/**
 * Retorna o número de dias úteis (legado — mantido para compatibilidade).
 */
async function _getDiasUteis(ano, mes, segASex = false) {
    const feriados = await _getFeriados(ano);
    let diasUteis = 0;
    const d = new Date(ano, mes - 1, 1);
    while (d.getMonth() === mes - 1) {
        const diaSemana = d.getDay();
        const ignora = segASex ? (diaSemana === 0 || diaSemana === 6) : (diaSemana === 0);
        if (!ignora) {
            const dataStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
            if (!feriados.includes(dataStr)) {
                diasUteis++;
            }
        }
        d.setDate(d.getDate() + 1);
    }
    return diasUteis;
}

/**
 * Feriados fixos do Estado de SP e do Município de Guarulhos.
 * Formato: 'MM-DD' (independente do ano).
 */
function _feriadosSPGuarulhos() {
    return [
        '01-25', // Aniversário de São Paulo (Estado)
        '07-09', // Revolução Constitucionalista (Estado SP)
        '06-13', // Santo Antônio de Pádua — Padroeiro de Guarulhos
    ];
}

/**
 * Verifica se uma data (objeto Date) é feriado SP/Guarulhos.
 */
function _isFeriadoSPGru(d) {
    const mmdd = `${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    return _feriadosSPGuarulhos().includes(mmdd);
}

/**
 * Retorna true se a data (string 'YYYY-MM-DD') é um dia de FOLGA PROGRAMADA
 * pela escala do colaborador. Usado para não descontar VR/VT/VC em dias de
 * atestado/justificativa que caem em folgas da escala.
 *
 * Escalas suportadas:
 *   padrao_seg_sexta / null → folga = Sáb e Dom
 *   padrao_seis_dias / padrao_sab_4h → folga = Dom
 *   padrao_sab_alternado → folga = Dom + Sábs ímpares (pelo ciclo)
 *   escala_duas_folgas → folga = dias fixos + domingos rotativos
 *   12x36 → folga = dias de descanso de 36h (calculado pelo ciclo)
 *   24x72 → folga = dias de descanso de 72h (calculado pelo ciclo)
 */
function _ehDiaFolgaEscala(colab, dateStr) {
    if (!dateStr) return false;
    const d = new Date(dateStr + 'T12:00:00');
    if (isNaN(d)) return false;
    const ds = d.getDay(); // 0=Dom, 1=Seg ... 6=Sáb
    const escalaTipo = (colab.escala_tipo || '').trim().toLowerCase();
    const cicloRef = colab.escala_ciclo_inicio
        ? new Date(colab.escala_ciclo_inicio + 'T00:00:00')
        : null;

    // ── 12x36: dia de trabalho ou folga baseado no ciclo ──────────────────
    // Ciclo: [TRABALHO, FOLGA, TRABALHO, FOLGA, ...] alternando por dia
    // O ciclo_inicio marca um dia de TRABALHO (dia 0 do ciclo).
    // Dias pares do ciclo = trabalho, dias ímpares = folga.
    if (escalaTipo === '12x36' || escalaTipo.includes('12x36')) {
        if (!cicloRef) return false; // sem referência, não é possível determinar
        const MS_DIA = 24 * 60 * 60 * 1000;
        // Zerar horas para comparação de dias
        const refDay = new Date(cicloRef.getFullYear(), cicloRef.getMonth(), cicloRef.getDate());
        const curDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        const diffDias = Math.round((curDay - refDay) / MS_DIA);
        // diffDias par = mesmo ciclo que ciclo_inicio (dia de TRABALHO)
        // diffDias ímpar = dia de FOLGA (36h de descanso)
        const ehFolga12x36 = ((diffDias % 2) + 2) % 2 === 1;
        return ehFolga12x36;
    }

    // ── 24x72: folga nos 3 dias de descanso após 1 dia de trabalho ─────────
    if (escalaTipo === '24x72' || escalaTipo.includes('24x72')) {
        if (!cicloRef) return false;
        const MS_DIA = 24 * 60 * 60 * 1000;
        const refDay = new Date(cicloRef.getFullYear(), cicloRef.getMonth(), cicloRef.getDate());
        const curDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        const diffDias = Math.round((curDay - refDay) / MS_DIA);
        // Ciclo de 4 dias: [TRABALHO=0, FOLGA=1, FOLGA=2, FOLGA=3]
        const posNoCiclo = ((diffDias % 4) + 4) % 4;
        return posNoCiclo !== 0; // 1,2,3 = folga; 0 = trabalho
    }

    // ── padrao_seis_dias / padrao_sab_4h: Seg-Sáb, folga = Dom ──────────
    if (escalaTipo === 'padrao_seis_dias' || escalaTipo === 'padrao_sab_4h') {
        return ds === 0; // Domingo = folga
    }

    // ── padrao_sab_alternado: Seg-Sex + Sábs alternados ───────────────────
    if (escalaTipo === 'padrao_sab_alternado') {
        if (ds === 0) return true; // Dom sempre folga
        if (ds !== 6) return false; // Seg-Sex nunca folga
        // Sáb: verificar ciclo (par=trabalho, ímpar=folga)
        if (!cicloRef) return false;
        const MS_SEMANA = 7 * 24 * 60 * 60 * 1000;
        const refSab = new Date(cicloRef);
        while (refSab.getDay() !== 6) refSab.setDate(refSab.getDate() + 1);
        const semanas = Math.round((d - refSab) / MS_SEMANA);
        return ((semanas % 2) + 2) % 2 !== 0; // ímpar = folga
    }

    // ── escala_duas_folgas: folgas fixas + domingos rotativos ─────────────
    if (escalaTipo === 'escala_duas_folgas') {
        const DIAS_NOME = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
        let diasFolgaFixos = [];
        let temDomingoNasFolgas = false;
        try {
            const folgas = JSON.parse(colab.escala_folgas || '[]');
            temDomingoNasFolgas = folgas.some(f => f.toLowerCase() === 'dom');
            diasFolgaFixos = folgas.map(f => DIAS_NOME.indexOf(f)).filter(n => n > 0);
        } catch(e) {}
        if (diasFolgaFixos.includes(ds)) return true; // folga fixa
        if (ds === 0 && temDomingoNasFolgas) {
            // Dom rotativo: posição 2 no ciclo de 3 = folga
            if (!cicloRef) return false;
            const MS_SEMANA = 7 * 24 * 60 * 60 * 1000;
            const refDom = new Date(cicloRef);
            while (refDom.getDay() !== 0) refDom.setDate(refDom.getDate() + 1);
            const semanas = Math.round((d - refDom) / MS_SEMANA);
            const pos = ((semanas % 3) + 3) % 3;
            return pos === 0; // posição 0 = folga no ciclo
        }
        return false;
    }

    // ── padrao_seg_sexta / null / padrão → folga = Sáb e Dom ────────────
    return ds === 0 || ds === 6; // Sábado e Domingo = folga
}

// ─── CLASSIFICAÇÃO UNIFICADA DO DIA, BATIDAS REAIS E JANTAR ─────────────────

/**
 * Extrai { diaStr: 'YYYY-MM-DD', dt: Date(12:00) } de um registro diário do RHID.
 */
function _parseDataDiaRecibo(d) {
    if (!d) return null;
    const raw = String(d.date || d.dateTimeStr || d.data || d.dia || '').trim();
    if (!raw) return null;
    let iso = raw.substring(0, 10);
    if (iso.includes('/')) {
        const p = iso.split('/');
        if (p.length === 3) {
            iso = p[2].length === 4 ? `${p[2]}-${p[1].padStart(2,'0')}-${p[0].padStart(2,'0')}` : `${p[0]}-${p[1].padStart(2,'0')}-${p[2].padStart(2,'0')}`;
        }
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const dt = new Date(iso + 'T12:00:00');
    if (isNaN(dt.getTime())) return null;
    return { diaStr: iso, dt };
}

/**
 * Retorna os minutos efetivamente trabalhados no dia sem duplicar adicional noturno.
 * Inclui chegada antecipada e saída após o horário (total apurado pelo RHID).
 */
function _getMinutosTrabalhadosDiaRecibo(d) {
    if (!d) return 0;
    const norm = parseInt(d.totalHorasTrabalhadas, 10) || 0;
    if (norm > 0) return norm;
    return parseInt(d.horasTotalNoturno, 10) || 0;
}

/**
 * Calcula os minutos previstos da jornada contratual do dia, suportando múltiplos
 * intervalos (separados por espaço ou quebra de linha) e turnos que viram a meia-noite.
 */
function _calcularHorasPrevistasDiaRecibo(d) {
    if (!d) return 0;
    const hu = parseInt(d.horasUteis, 10) || 0;
    if (hu > 0) return hu;
    const horStr = String(d.strHorarioContratualSimples || '').trim();
    if (!horStr) return 0;
    let total = 0;
    const regex = /(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/g;
    let m;
    while ((m = regex.exec(horStr)) !== null) {
        const ent = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
        const sai = parseInt(m[3], 10) * 60 + parseInt(m[4], 10);
        if (sai > ent) {
            total += (sai - ent);
        } else if (sai < ent) {
            // Turno noturno cruzando 00:00 (ex.: 23:00-05:00)
            total += ((sai + 1440) - ent);
        }
    }
    return total;
}

/**
 * Filtra marcações falsas/internas do RHID para exibição e detecção de presença:
 * - Ignora marcadores internos de ausência (_typeClassification='F', _typeEntradaSaida='D', 'Falta')
 * - Ignora pré-assinaladas (P) e ocultas
 * - Ignora 00:00 quando o dia tem 0 minutos trabalhados (preserva 00:00 real em turno noturno trabalhado)
 */
function _filtrarMarcacoesReaisRecibo(d) {
    if (!d) return [];
    const minTrab = _getMinutosTrabalhadosDiaRecibo(d);
    const out = [];

    if (Array.isArray(d.listAfdtManutencao) && d.listAfdtManutencao.length > 0) {
        d.listAfdtManutencao.forEach(m => {
            if (!m) return;
            if (m.oculto === true) return;
            if (m._typeClassification === 'F' || m._typeEntradaSaida === 'D') return;
            if (m._typeRegister === 'P' || m.isPreAssigned === true || m.preAssigned === true) return;
            if (typeof m.reason === 'string' && /^falta\b/i.test(m.reason.trim())) return;

            const horaRaw = parseInt(m.hora, 10);
            const horaNum = isNaN(horaRaw) ? 0 : horaRaw;
            if (horaNum === 0 && minTrab === 0) return; // 00:00 fantasma em dia sem trabalho

            const h = Math.floor(horaNum / 100).toString().padStart(2, '0');
            const mn = (horaNum % 100).toString().padStart(2, '0');
            const isManual = Boolean(m.isManual || m._typeRegister === 'I');
            out.push({
                texto: `${h}:${mn}${isManual ? ' (I)' : ''}`,
                isManual,
                horaNum
            });
        });
        return out;
    }

    if (Array.isArray(d.marcacoes) && d.marcacoes.length > 0) {
        d.marcacoes.forEach(m => {
            const txt = String((m && (m.hora || m.time)) || m || '').trim();
            if (!txt) return;
            if (/^falta\b/i.test(txt)) return;
            if (txt.includes('(P)')) return;
            if ((txt === '00:00' || txt === '0:00') && minTrab === 0) return;
            const isManual = txt.includes('(I)');
            out.push({ texto: txt, isManual, horaNum: null });
        });
    }
    return out;
}

function _normStrRecibo(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/**
 * Retorna true quando o departamento do colaborador é do TIPO "Administrativo" (não recebe Jantar),
 * COM EXCEÇÃO do departamento da Logística (que recebe Jantar mesmo se seu tipo for Administrativo).
 */
function _isDeptoAdministrativoRecibo(c) {
    if (!c) return false;
    const depRaw = String(c.departamento || '').trim();
    if (!depRaw) return false;
    const depNorm = _normStrRecibo(depRaw);

    // Exceção explícita: departamento da Logística SEMPRE pode receber jantar
    if (depNorm === 'logistica' || depNorm.includes('logistica')) {
        return false;
    }

    if (_recibosDeptTipoMap && Object.keys(_recibosDeptTipoMap).length > 0) {
        if (_recibosDeptTipoMap[depRaw]) {
            return _normStrRecibo(_recibosDeptTipoMap[depRaw]) === 'administrativo';
        }
        const chaveEq = Object.keys(_recibosDeptTipoMap).find(k => _normStrRecibo(k) === depNorm);
        if (chaveEq) {
            return _normStrRecibo(_recibosDeptTipoMap[chaveEq]) === 'administrativo';
        }
        if (depRaw.includes('/')) {
            const partes = depRaw.split('/').map(p => _normStrRecibo(p)).filter(Boolean);
            for (const p of partes) {
                const kParte = Object.keys(_recibosDeptTipoMap).find(k => _normStrRecibo(k) === p);
                if (kParte && _normStrRecibo(_recibosDeptTipoMap[kParte]) === 'administrativo') {
                    return true;
                }
            }
        }
    }

    return /\b(administrativ|financeir|comercial|recursos humanos|rh|compras|juridic|contabil|marketing|diretoria)\b/.test(depNorm);
}

/**
 * Regra única de classificação do dia (usada pela Tabela, Conferência e Cartão PDF).
 */
function _classificarDiaRecibo(c, d) {
    const parsed = _parseDataDiaRecibo(d);
    const diaStr = parsed ? parsed.diaStr : '';
    const minTrab = _getMinutosTrabalhadosDiaRecibo(d);
    const marcReais = _filtrarMarcacoesReaisRecibo(d);

    const stRaw = String((d && (d.status || d.situacao || d.tipo)) || '').toLowerCase().trim();
    const tipLow = String((d && d.toolTipAlert) || '').toLowerCase();
    const abrLow = String((d && d.abreviationJustification) || '').toLowerCase().trim();
    const justNomeRaw = String((d && (d.nomeJustificativa || d.justificativa || d.tipoJustificativa || d.motivoJustificativa || d.ocorrencia || d.descricaoOcorrencia)) || '').trim();
    const justNomeLow = justNomeRaw.toLowerCase();

    const escalaLow = String((c && (c.escala_tipo || c.escala)) || '').toLowerCase();
    const ehEscala12x36 = escalaLow.includes('12x36');
    const semHor = (((d && d.idHorarioContratual) || 0) === 0 && String((d && d.strHorarioContratualSimples) || '').trim() === '');
    const isHoliday = !ehEscala12x36 && Boolean(d && (d.isHoliday === true || d.isHoliday === 1 || stRaw.includes('feriado')));
    const isFolga12x36Ciclo = ehEscala12x36 && diaStr && typeof _ehDiaFolgaEscala === 'function'
        ? _ehDiaFolgaEscala(c || {}, diaStr)
        : false;
    const isFolgaRHID = ehEscala12x36
        ? Boolean(isFolga12x36Ciclo || (d && (
            d.folga === true ||
            (d.dsrConsideradoMinutos || 0) > 0 ||
            stRaw.includes('folg') ||
            stRaw.includes('dsr') ||
            stRaw.includes('f.c.') ||
            (!c.escala_ciclo_inicio && semHor)
        )))
        : Boolean(d && (
            d.folga === true ||
            (d.dsrConsideradoMinutos || 0) > 0 ||
            stRaw.includes('folg') ||
            stRaw.includes('dsr') ||
            stRaw.includes('f.c.') ||
            semHor
        ));
    const temJustif = Boolean(d && (
        (d.idJustification && d.idJustification > 0) ||
        d.isAtestadoProntuario === true ||
        stRaw.includes('justif') ||
        stRaw.includes('atest')
    ));
    const isFolgaEscalaJust = temJustif && diaStr && typeof _ehDiaFolgaEscala === 'function'
        ? _ehDiaFolgaEscala(c || {}, diaStr)
        : false;

    const ovMap = (typeof window !== 'undefined' && window._pontoTipoOverride) ? window._pontoTipoOverride : {};
    const ov = (c && diaStr) ? ovMap[String(c.id) + '_' + diaStr] : undefined;

    // 1. Férias
    const isFerias = Boolean(d && (
        d.isFerias === true ||
        tipLow.includes('férias') || tipLow.includes('ferias') || tipLow.includes('vacation') ||
        justNomeLow.includes('férias') || justNomeLow.includes('ferias') ||
        stRaw.includes('férias') || stRaw.includes('ferias')
    ));
    if (isFerias) {
        return {
            tipo: 'ferias',
            minTrab,
            marcReais: [],
            isFolgaOuFeriadoOrigem: true,
            textoJustificativa: 'Férias'
        };
    }

    // 2. Feriado, Folga ou DSR (ignora justificativa quando não houve trabalho >= 2h)
    if (isHoliday) {
        if (minTrab >= 120) {
            return {
                tipo: 'trabalhado_feriado',
                minTrab,
                marcReais,
                isFolgaOuFeriadoOrigem: true,
                textoJustificativa: ''
            };
        }
        return {
            tipo: 'feriado',
            minTrab,
            marcReais: minTrab > 0 ? marcReais : [],
            isFolgaOuFeriadoOrigem: true,
            textoJustificativa: 'Feriado' + (d && d.holidayName ? ': ' + d.holidayName : '')
        };
    }

    if ((isFolgaRHID || isFolgaEscalaJust) && minTrab < 120 && ov !== 'externo') {
        return {
            tipo: 'folga',
            minTrab,
            marcReais: minTrab > 0 ? marcReais : [],
            isFolgaOuFeriadoOrigem: true,
            textoJustificativa: 'Folga'
        };
    }

    // 3 e 4. Justificativa em dia de trabalho
    if (temJustif || ov === 'externo' || ov === 'justificado') {
        const allMarcJson = ((d && (d.listAfdtManutencao || d.marcacoes)) || [])
            .map(m => JSON.stringify(m || '')).join(' ').toLowerCase();
        const isErroPonto = tipLow.includes('erro no ponto') || justNomeLow.includes('erro no ponto');
        const isExternoAuto = (
            tipLow.includes('trabalho externo') || tipLow.includes('trab. externo') ||
            tipLow.includes('trab externo') || tipLow.includes('externo') ||
            stRaw.includes('externo') || stRaw.includes('trab. ext') || stRaw === 'te' ||
            abrLow === 'te' || abrLow === 't.e.' || abrLow.startsWith('te ') || abrLow.includes('ext') ||
            justNomeLow.includes('externo') ||
            allMarcJson.includes('externo') || allMarcJson.includes('trabalho ext')
        );

        if (ov === 'externo' || (ov !== 'justificado' && isExternoAuto)) {
            return {
                tipo: 'trab_externo',
                minTrab,
                marcReais,
                isFolgaOuFeriadoOrigem: false,
                textoJustificativa: 'Trab. Externo'
            };
        }

        if (isErroPonto || minTrab >= 120) {
            const ehFolgaTrab = Boolean(isFolgaRHID || isFolgaEscalaJust);
            return {
                tipo: ehFolgaTrab ? 'trabalhado_folga' : 'trabalhado',
                minTrab,
                marcReais,
                isFolgaOuFeriadoOrigem: ehFolgaTrab,
                textoJustificativa: ''
            };
        }

        const ehAtestado = Boolean(
            (d && d.isAtestadoProntuario === true) ||
            tipLow.includes('atestado') || tipLow.includes('medic') || tipLow.includes('licen') ||
            justNomeLow.includes('atestado') || justNomeLow.includes('medic') ||
            abrLow.includes('atest') || abrLow === 'am'
        );
        return {
            tipo: ehAtestado ? 'atestado' : 'justificado',
            minTrab,
            // Quando minTrab === 0, ignora horários (I) espelhados da escala para exibir o texto da justificativa
            marcReais: minTrab > 0 ? marcReais : [],
            isFolgaOuFeriadoOrigem: false,
            textoJustificativa: ehAtestado ? 'Atestado Médico' : 'Justificado'
        };
    }

    // 5. Folga ou DSR com horas trabalhadas (>= 2h)
    if (isFolgaRHID && minTrab >= 120) {
        return {
            tipo: 'trabalhado_folga',
            minTrab,
            marcReais,
            isFolgaOuFeriadoOrigem: true,
            textoJustificativa: ''
        };
    }

    // 6. Dia de trabalho sem horas e sem justificativa = Falta injustificada
    const isEmAndamento = Boolean(d && d.isTurnoEmAndamentoSistema === true);
    const flagFalta = Boolean(d && (
        d.faltaDiaInteiro === true ||
        parseInt(d.faltasDiasInteiro, 10) > 0 ||
        parseInt(d.faltaDiaInteiro, 10) > 0
    ));
    if (!isEmAndamento && minTrab === 0 && marcReais.length === 0 && (flagFalta || !semHor)) {
        return {
            tipo: 'falta',
            minTrab: 0,
            marcReais: [],
            isFolgaOuFeriadoOrigem: false,
            textoJustificativa: 'Falta'
        };
    }

    // 7. Demais dias = Trabalhado
    return {
        tipo: 'trabalhado',
        minTrab,
        marcReais,
        isFolgaOuFeriadoOrigem: false,
        textoJustificativa: ''
    };
}

/**
 * Regra unificada de elegibilidade ao Jantar (usada pela coluna Jantar e pela cor Roxa da Conferência):
 * - Dias fora de 01/M..fim/M (ex.: 26 a 31 do mês anterior): NUNCA contam e NUNCA ficam roxos.
 * - Departamentos do TIPO Administrativo: NUNCA recebem jantar, COM EXCEÇÃO do departamento da Logística.
 * - Chegada antecipada e saída após o horário contam integralmente (via minTrab = totalHorasTrabalhadas).
 * - Sem desconto de tolerância: 3h00 em ponto além do previsto já libera jantar (minTrab >= hPrev + 180).
 * - Dia útil normal: minTrab >= 540 (9h) E minTrab >= hPrev + 180.
 * - Sábado com jornada curta (<= 5h): minTrab >= 661 (11h01) E minTrab >= hPrev + 180.
 * - Domingo sem escala regular, folga, feriado ou Intermitente: minTrab >= 720 (12h00).
 */
function _elegivelJantarRecibo(c, d, classificacao, dentroPeriodoVR) {
    if (!dentroPeriodoVR) return false;
    if (_isDeptoAdministrativoRecibo(c)) return false;

    const cls = classificacao || _classificarDiaRecibo(c, d);
    const minTrab = cls.minTrab;
    if (minTrab <= 0) return false;

    const isIntermitente = String((c && c.tipo_contrato) || '').toLowerCase().includes('intermitente');
    if (isIntermitente) return minTrab >= 720;

    // Se o dia é originalmente folga, feriado ou DSR trabalhado, exige sempre 12h (720 min)
    if (cls.isFolgaOuFeriadoOrigem) return minTrab >= 720;

    const parsed = _parseDataDiaRecibo(d);
    const dow = parsed ? parsed.dt.getDay() : -1;
    const hPrev = _calcularHorasPrevistasDiaRecibo(d);

    // Domingo sem escala explícita (ou sem horário previsto) exige 12h
    if (hPrev <= 0) return minTrab >= 720;
    if (dow === 0 && typeof _ehDiaFolgaEscala === 'function' && parsed && _ehDiaFolgaEscala(c || {}, parsed.diaStr)) {
        return minTrab >= 720;
    }

    const limiarExtra = hPrev + 180; // Previsto + 3h00 em ponto (sem tolerância)

    // Sábado com jornada curta (até 5h = 300 min): exige pelo menos 11h01 (661 min)
    if (dow === 6 && hPrev <= 300) {
        return minTrab >= 661 && minTrab >= limiarExtra;
    }

    // Dia normal de escala: mínimo 9h (540 min) E pelo menos previsto + 3h00 em ponto
    return minTrab >= 540 && minTrab >= limiarExtra;
}

/**
 * Calcula de forma unificada os contadores do período 01/M..fim/M (Folgas VR, Faltas VR, Faltas VC, Jantar e diasVR)
 * usando exatamente a mesma classificação da Conferência de Ponto.
 */
function _recalcularResumoVRVCDeApuracao(c, apuracaoParaCartao, ano, mes, feriadosNacionaisOpt) {
    const janelaIniStr = `${ano}-${String(mes).padStart(2,'0')}-01`;
    const ultimoDia = new Date(ano, mes, 0).getDate();
    const janelaFimStr = `${ano}-${String(mes).padStart(2,'0')}-${String(ultimoDia).padStart(2,'0')}`;
    const admissaoIso = (c && c.data_admissao) ? String(c.data_admissao).substring(0, 10) : null;

    const mTr = String((c && c.meio_transporte) || '').toLowerCase();
    const isVC = typeof _isVC === 'function' ? _isVC(mTr) : false;
    const isIntermitente = String((c && c.tipo_contrato) || '').toLowerCase().includes('intermitente');

    const deptLow = String((c && c.departamento) || '').toLowerCase();
    const cargoLow = String((c && c.cargo) || '').toLowerCase();
    const nomeLow = _recNome(c || {}).toLowerCase();
    const isCargoSupervisao = deptLow.includes('supervis') || cargoLow.includes('supervis')
        || cargoLow.includes('sup.') || cargoLow.startsWith('sup ') || nomeLow.includes('thais ricci vaz');
    const lista = Array.isArray(apuracaoParaCartao) ? apuracaoParaCartao : [];
    const temBatidaReal = lista.some(d => _getMinutosTrabalhadosDiaRecibo(d) > 0 || _filtrarMarcacoesReaisRecibo(d).length > 0);
    const isSupervisaoSemPonto = isCargoSupervisao && !temBatidaReal;

    let folgasTotal = 0;
    let faltasTotal = 0;
    let folgasVR = 0;
    let faltasVR = 0;
    let folgasVT = 0;
    let faltasVT = 0;
    let diasExtra = 0;
    let diasVR = 0;

    const feriadosRHIDNoMes = new Set();

    lista.forEach(d => {
        const parsed = _parseDataDiaRecibo(d);
        if (!parsed) return;
        if (parsed.diaStr < janelaIniStr || parsed.diaStr > janelaFimStr) return; // Dias 26-31 do M-1 não entram em VR/VC/Jantar
        if (admissaoIso && parsed.diaStr < admissaoIso) return;

        if (d.isHoliday === true || d.isHoliday === 1) {
            feriadosRHIDNoMes.add(parsed.diaStr);
        }

        const cls = _classificarDiaRecibo(c, d);
        d.perdeVRPorHoras = false;

        if (cls.tipo === 'trabalhado' || cls.tipo === 'trabalhado_folga' || cls.tipo === 'trabalhado_feriado' || cls.tipo === 'trab_externo') {
            diasVR++;
        } else if (cls.tipo === 'folga' || cls.tipo === 'feriado') {
            folgasTotal++;
            folgasVR++;
            folgasVT++;
        } else if (cls.tipo === 'ferias') {
            folgasTotal++;
            folgasVR++;
            if (isVC) {
                faltasVT++; // No VC, férias descontam
            } else {
                folgasVT++;
            }
        } else if (cls.tipo === 'atestado' || cls.tipo === 'justificado') {
            // Atestado/justificado sem horas -> soma em Folgas VR (não vai para Faltas VR), mas continua descontando no VC
            folgasTotal++;
            folgasVR++;
            faltasVT++;
        } else if (cls.tipo === 'falta') {
            // Apenas faltas sem justificativa vão para Faltas VR (e descontam VC)
            faltasTotal++;
            faltasVR++;
            faltasVT++;
        }

        if (_elegivelJantarRecibo(c, d, cls, true)) {
            diasExtra++;
        }
    });

    if (isSupervisaoSemPonto) {
        const feriadosNacSet = new Set(feriadosNacionaisOpt || (_feriadosBrasil && _feriadosBrasil[ano]) || []);
        let folgasSup = 0;
        for (let dia = 1; dia <= ultimoDia; dia++) {
            const iso = `${ano}-${String(mes).padStart(2,'0')}-${String(dia).padStart(2,'0')}`;
            if (admissaoIso && iso < admissaoIso) continue;
            const dtIt = new Date(iso + 'T12:00:00');
            const dow = dtIt.getDay();
            if (dow === 0 || dow === 6) {
                folgasSup++;
            } else if (feriadosNacSet.has(iso) || _isFeriadoSPGru(dtIt) || feriadosRHIDNoMes.has(iso)) {
                folgasSup++;
            }
        }
        folgasTotal = folgasSup;
        folgasVR = folgasSup;
        folgasVT = folgasSup;
        faltasTotal = 0;
        faltasVR = 0;
        faltasVT = 0;
    }

    if (isIntermitente) {
        faltasTotal = 0;
        faltasVR = 0;
        faltasVT = 0;
    }

    if (_isDeptoAdministrativoRecibo(c)) {
        diasExtra = 0;
    }

    return {
        folgas: folgasTotal,
        folgasVR,
        faltasVR,
        folgasVT,
        faltasVT,
        faltas: faltasTotal,
        diasExtra,
        diasVR
    };
}

if (typeof window !== 'undefined') {
    window._parseDataDiaRecibo = _parseDataDiaRecibo;
    window._getMinutosTrabalhadosDiaRecibo = _getMinutosTrabalhadosDiaRecibo;
    window._calcularHorasPrevistasDiaRecibo = _calcularHorasPrevistasDiaRecibo;
    window._filtrarMarcacoesReaisRecibo = _filtrarMarcacoesReaisRecibo;
    window._classificarDiaRecibo = _classificarDiaRecibo;
    window._elegivelJantarRecibo = _elegivelJantarRecibo;
    window._recalcularResumoVRVCDeApuracao = _recalcularResumoVRVCDeApuracao;
}

/**
 * ─── NOVA REGRA DE CRÉDITO ──────────────────────────────────────────────────
 *
 * Calcula os dias de benefício (crédito) do colaborador no mês/ano
 * com base na escala cadastrada.
 *
 * Regras gerais:
 *   • Operacional: feriados que caem em dias de trabalho da escala CONTAM
 *     (= geram benefício, pois recebem mesmo nos feriados).
 *   • Supervisores e Administrativos: feriados nacionais, estaduais (SP)
 *     e municipais (Guarulhos) NÃO CONTAM (= não recebem nesses dias).
 *
 * Escalas suportadas:
 *   padrao_seg_sexta / null   → Seg a Sex
 *   padrao_seis_dias          → Seg a Sáb
 *   padrao_sab_4h             → Seg a Sáb (Sáb gera benefício)
 *   padrao_sab_alternado      → Seg–Sex + Sábados calculados pelo ciclo
 *                               (usa escala_ciclo_inicio como referência)
 *   escala_duas_folgas        → Todos os dias menos os fixos de folga
 *                               + rotação de domingo (2 trabalhados, 1 folga)
 *                               calculada pelo ciclo
 */
async function _calcularDiasEscala(colab, ano, mes) {
    const feriadosNacionais = await _getFeriados(ano);

    // ── Detecta Supervisor ou ADM (não recebem feriados) ──────────────────
    const isSupervisao = (window._isSupervisao && window._isSupervisao(colab)) || false;
    const isAdm = (_recibosDeptTipoMap[(colab.departamento||'').trim()] || '') === 'Administrativo';
    const isSemFeriado = isSupervisao || isAdm;

    // ── Data de início de contagem (admissão proporcional) ────────────────
    // Se o colaborador foi admitido neste mês, contar apenas da admissão.
    // Se foi admitido antes, contar do dia 1 do mês.
    let diaInicio = 1; // padrão: início do mês
    if (colab.data_admissao) {
        const admissao = new Date(colab.data_admissao + 'T00:00:00');
        // Só aplica se a admissão foi neste mesmo mês/ano
        if (admissao.getFullYear() === ano && admissao.getMonth() + 1 === mes) {
            diaInicio = admissao.getDate();
        }
    }

    // Feriado para o dia: para operacionais, feriados sempre contam; para sup/ADM, não.
    function ehFeriado(d) {
        if (!isSemFeriado) return false;
        const dataStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        return feriadosNacionais.includes(dataStr) || _isFeriadoSPGru(d);
    }

    const DIAS_NOME = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const escalaTipo = (colab.escala_tipo || '').trim();

    // Sábado alternado: par = trabalhado, ímpar = folga (a partir do cicloRef)
    function sabadoTrabalhado(dataSab, cicloRef) {
        if (!cicloRef) return false;
        const MS_SEMANA = 7 * 24 * 60 * 60 * 1000;
        const refSab = new Date(cicloRef);
        while (refSab.getDay() !== 6) refSab.setDate(refSab.getDate() + 1);
        const semanas = Math.round((dataSab - refSab) / MS_SEMANA);
        return ((semanas % 2) + 2) % 2 === 0;
    }

    // Domingo rotativo: 2 trabalhados, 1 folga (ciclo de 3)
    function domingoTrabalhado(dataDom, cicloRef) {
        if (!cicloRef) return false;
        const MS_SEMANA = 7 * 24 * 60 * 60 * 1000;
        const refDom = new Date(cicloRef);
        while (refDom.getDay() !== 0) refDom.setDate(refDom.getDate() + 1);
        const semanas = Math.round((dataDom - refDom) / MS_SEMANA);
        const pos = ((semanas % 3) + 3) % 3; // 0=folga, 1=trab, 2=trab
        return pos !== 0;
    }

    const cicloRef = colab.escala_ciclo_inicio
        ? new Date(colab.escala_ciclo_inicio + 'T00:00:00')
        : null;

    let count = 0;
    // Começa na data de admissão (se for este mês) ou no dia 1
    const cur = new Date(ano, mes - 1, diaInicio);

    if (escalaTipo === 'padrao_seis_dias' || escalaTipo === 'padrao_sab_4h') {
        // Seg–Sáb
        while (cur.getMonth() === mes - 1) {
            const ds = cur.getDay();
            if (ds >= 1 && ds <= 6 && !ehFeriado(cur)) count++;
            cur.setDate(cur.getDate() + 1);
        }

    } else if (escalaTipo === 'padrao_sab_alternado') {
        // Seg–Sex + Sábados alternados pelo cicloRef
        while (cur.getMonth() === mes - 1) {
            const ds = cur.getDay();
            if (ds >= 1 && ds <= 5) {
                if (!ehFeriado(cur)) count++;
            } else if (ds === 6 && sabadoTrabalhado(cur, cicloRef)) {
                if (!ehFeriado(cur)) count++;
            }
            cur.setDate(cur.getDate() + 1);
        }

    } else if (escalaTipo === 'escala_duas_folgas') {
        // Folgas fixas (escala_folgas) + domingos rotativos pelo cicloRef
        let diasFolgaFixos = [];
        let temDomingoNasFolgas = false;
        try {
            const folgas = JSON.parse(colab.escala_folgas || '[]');
            temDomingoNasFolgas = folgas.some(f => f.toLowerCase() === 'dom');
            diasFolgaFixos = folgas
                .map(f => DIAS_NOME.indexOf(f))
                .filter(n => n > 0); // exclui dom (0) — tratado separado
        } catch(e) {}

        while (cur.getMonth() === mes - 1) {
            const ds = cur.getDay();
            if (diasFolgaFixos.includes(ds)) {
                // Folga fixa → não conta
            } else if (ds === 0) {
                if (temDomingoNasFolgas) {
                    // Domingo rotativo: 2 trabalhados, 1 folga
                    if (domingoTrabalhado(cur, cicloRef) && !ehFeriado(cur)) count++;
                } else {
                    // Domingo não é folga fixa → sempre trabalha
                    if (!ehFeriado(cur)) count++;
                }
            } else {
                // Dia normal de trabalho
                if (!ehFeriado(cur)) count++;
            }
            cur.setDate(cur.getDate() + 1);
        }

    } else if (escalaTipo === 'escala_12x36' || escalaTipo.toLowerCase().includes('12x36')) {
        // 12x36: dia sim, dia não a partir de escala_ciclo_inicio (par = trabalho, ímpar = folga 36h)
        while (cur.getMonth() === mes - 1) {
            if (cicloRef) {
                const MS_DIA = 24 * 60 * 60 * 1000;
                const refDay = new Date(cicloRef.getFullYear(), cicloRef.getMonth(), cicloRef.getDate());
                const curDay = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate());
                const diffDias = Math.round((curDay - refDay) / MS_DIA);
                if (((diffDias % 2) + 2) % 2 === 0 && !ehFeriado(cur)) count++;
            } else {
                // Fallback caso ciclo_inicio não esteja preenchido: metade dos dias do período
                if ((cur.getDate() % 2) === 1 && !ehFeriado(cur)) count++;
            }
            cur.setDate(cur.getDate() + 1);
        }

    } else {
        while (cur.getMonth() === mes - 1) {
            const ds = cur.getDay();
            if (ds >= 1 && ds <= 5 && !ehFeriado(cur)) count++;
            cur.setDate(cur.getDate() + 1);
        }
    }

    return count;
}


// ─── Helper: nome seguro do colaborador ──────────────────────────────────────
function _recNome(c) {
    return c.nome_completo || c.nome || c.NOME_COMPLETO || c.nome_colab || '(sem nome)';
}

// ─── Init da view ─────────────────────────────────────────────────────────────
window.initRecibosView = async function () {
    const container = document.getElementById('recibos-container');
    if (!container) return;

    _recibosAllColabs = []; _recibosFiltrados = [];
    _recibosDeptTipoMap = {}; _recibosSelecoes = {};

    const hoje  = new Date();
    const mesAt = hoje.getMonth() + 1;
    const anoAt = hoje.getFullYear();

    container.innerHTML = _buildRecibosLayout(mesAt, anoAt);
    _ensureSpinCss();

    window._recibosValorVR = 35.00;
    try {
        const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');
        const res = await fetch(`${API_URL}/configuracoes/valor_vr`, { headers: { 'Authorization': `Bearer ${token}` } });
        if (res.ok) {
            const cfg = await res.json();
            if (cfg.valor_vr) window._recibosValorVR = parseFloat(cfg.valor_vr);
        }
    } catch(e) { /* usa padrão 35.00 */ }

    // Se há um processo de anexação em andamento, atualiza o botão
    if (window._recibosAnexandoStatus && window._recibosAnexandoStatus.ativo) {
        const btn = document.getElementById('btn-anexar-massa');
        if (btn) {
            btn.disabled = true;
            const s = window._recibosAnexandoStatus;
            btn.innerHTML = `<i class="ph ph-spinner" style="animation:rec-spin 1s linear infinite;"></i> Anexando (${s.progresso}/${s.total})...`;
        }
    }

    await _loadDeptsTipo();
    await _loadColabs();
};

// ─── CSS spin ─────────────────────────────────────────────────────────────────
function _ensureSpinCss() {
    if (document.getElementById('rec-spin-css')) return;
    const s = document.createElement('style');
    s.id = 'rec-spin-css';
    s.textContent = '@keyframes rec-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}';
    document.head.appendChild(s);
}

// ─── Banner flutuante de background ──────────────────────────────────────────
window._recibosAnexandoStatus = { ativo: false, progresso: 0, total: 0 };

function _recShowBannerAnexando(progresso, total) {
    window._recibosAnexandoStatus = { ativo: true, progresso, total };
    const banner = document.getElementById('banner-anexando-recibos');
    const texto  = document.getElementById('banner-anexando-texto');
    const icon   = document.getElementById('banner-anexando-icon');
    if (banner) {
        banner.style.display = 'flex';
        document.body.style.paddingTop = '42px'; // empurra o conteúdo para baixo do banner
    }
    if (texto) texto.textContent = total > 0
        ? `Anexando recibos em background: ${progresso} / ${total}...`
        : 'Preparando anexação de recibos...';
    if (icon) icon.style.animation = 'rec-spin 1s linear infinite';
}


function _recHideBannerAnexando() {
    window._recibosAnexandoStatus = { ativo: false, progresso: 0, total: 0 };
    const banner = document.getElementById('banner-anexando-recibos');
    if (banner) banner.style.display = 'none';
    document.body.style.paddingTop = '';
}

// ─── LOG DE AUDITORIA DAS AÇÕES (Persistido no Banco SQLite + cache local) ──
// Tipos: 'ponto' (VC/VR), 'vt', 'recibos', 'anexo'
window._recLogsCache = window._recLogsCache || {};

function _recLog_key(mes, ano) {
    return `recibos_log_${String(mes).padStart(2,'0')}_${ano}`;
}

function _recLog_obterAtual(mes, ano) {
    const key = _recLog_key(mes, ano);
    let local = {};
    try { local = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { local = {}; }
    const mem = (window._recLogsCache && window._recLogsCache[key]) || {};
    return Object.assign({}, local, mem);
}

async function _recLog_carregarDoBanco(mes, ano) {
    if (!mes || !ano) return;
    const key = _recLog_key(mes, ano);
    let local = {};
    try { local = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { local = {}; }
    window._recLogsCache[key] = Object.assign({}, local, window._recLogsCache[key] || {});

    try {
        const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';
        const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');
        const res = await fetch(`${apiBase}/recibos/logs/${parseInt(mes, 10)}/${parseInt(ano, 10)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) return;
        const dbLogs = await res.json() || {};

        // Migrar automaticamente para o banco eventuais logs antigos que só existiam no localStorage
        ['ponto', 'vt', 'recibos', 'anexo'].forEach(tipo => {
            if (!dbLogs[tipo] && local[tipo] && local[tipo].dataHora) {
                dbLogs[tipo] = local[tipo];
                fetch(`${apiBase}/recibos/logs`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({
                        mes: parseInt(mes, 10),
                        ano: parseInt(ano, 10),
                        tipo,
                        dataHora: local[tipo].dataHora,
                        nomes: Array.isArray(local[tipo].nomes) ? local[tipo].nomes : []
                    })
                }).catch(() => {});
            }
        });

        window._recLogsCache[key] = dbLogs;
        try { localStorage.setItem(key, JSON.stringify(dbLogs)); } catch (e) {}
        _recLog_renderizarPainel();
    } catch (e) {
        console.warn('[Recibos] Falha ao carregar logs de auditoria:', e.message);
    }
}

function _recLog_registrar(tipo, mes, ano, nomes) {
    if (!nomes || !nomes.length || !mes || !ano) return;
    const key = _recLog_key(mes, ano);
    const log = _recLog_obterAtual(mes, ano);
    const agora = new Date();
    const dt = `${String(agora.getDate()).padStart(2,'0')}/${String(agora.getMonth()+1).padStart(2,'0')}/${agora.getFullYear()} ${String(agora.getHours()).padStart(2,'0')}:${String(agora.getMinutes()).padStart(2,'0')}`;
    const entry = { dataHora: dt, nomes: nomes };
    log[tipo] = entry;
    window._recLogsCache[key] = log;
    try { localStorage.setItem(key, JSON.stringify(log)); } catch (e) {}

    // Persistir no banco de dados para todos os usuários e computadores
    try {
        const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';
        const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');
        fetch(`${apiBase}/recibos/logs`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({
                mes: parseInt(mes, 10),
                ano: parseInt(ano, 10),
                tipo,
                dataHora: dt,
                nomes: Array.isArray(nomes) ? nomes : []
            })
        }).catch(err => console.warn('[Recibos] Erro ao persistir log no servidor:', err.message));
    } catch (e) {}
}

function _recLog_renderizarPainel() {
    const painel = document.getElementById('rec-log-painel');
    if (!painel) return;
    const mes = parseInt(document.getElementById('rec-mes')?.value || new Date().getMonth()+1);
    const ano = parseInt(document.getElementById('rec-ano')?.value || new Date().getFullYear());
    const log = _recLog_obterAtual(mes, ano);

    const cfg = [
        { tipo: 'ponto',   icon: 'ph-fingerprint',  label: 'VC e VR buscados',  cor: '#475569', bg: '#f1f5f9', borda: '#e2e8f0' },
        { tipo: 'vt',      icon: 'ph-bus',          label: 'VT buscado',        cor: '#9d174d', bg: '#fce7f3', borda: '#fbcfe8' },
        { tipo: 'recibos', icon: 'ph-printer',      label: 'Recibos gerados',   cor: '#1d4ed8', bg: '#eff6ff', borda: '#bfdbfe' },
        { tipo: 'anexo',   icon: 'ph-paperclip',    label: 'Docs anexados',     cor: '#059669', bg: '#d1fae5', borda: '#6ee7b7' },
    ];

    // Garante que o tooltip global existe
    if (!document.getElementById('rec-log-tooltip')) {
        const tt = document.createElement('div');
        tt.id = 'rec-log-tooltip';
        tt.style.cssText = 'position:fixed;z-index:9999;background:#0f172a;color:#f8fafc;padding:10px 14px;border-radius:10px;font-size:.78rem;line-height:1.6;max-width:320px;pointer-events:none;opacity:0;transition:opacity .15s;box-shadow:0 8px 24px rgba(0,0,0,.35);white-space:pre-wrap;';
        document.body.appendChild(tt);
    }

    const badges = cfg.map(c => {
        const entry = log[c.tipo];
        if (!entry || !entry.dataHora) return null;
        const listaNomes = Array.isArray(entry.nomes) ? entry.nomes : [];
        const nomesCurtos = listaNomes.slice(0, 5);
        const extraNum = listaNomes.length - 5;
        const extra = extraNum > 0 ? `\n+${extraNum} mais... (Clique para ver todos)` : '';
        const porUsuario = entry.usuario ? ` (${entry.usuario})` : '';
        const tooltipText = `${c.label}\n${entry.dataHora}${porUsuario}\n\n${nomesCurtos.join('\n')}${extra}`;
        const html = `<div
            style="display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:8px;background:${c.bg};border:1px solid ${c.borda};cursor:pointer;transition:filter 0.2s;"
            data-reclog="${encodeURIComponent(tooltipText)}"
            onclick="window._recLogShowModal('${c.tipo}')" onmouseover="this.style.filter='brightness(0.95)'" onmouseout="this.style.filter='brightness(1)'"
            onmouseenter="window._recLogShowTip(this,event)" onmouseleave="window._recLogHideTip()">
            <i class="ph ${c.icon}" style="font-size:.9rem;color:${c.cor};"></i>
            <span style="font-size:.72rem;font-weight:700;color:${c.cor};">${c.label}</span>
            <span style="font-size:.7rem;color:#64748b;font-weight:500;">${entry.dataHora}</span>
        </div>`;
        return { tipo: c.tipo, html };
    }).filter(Boolean);

    const row1 = badges.filter(b => ['ponto', 'vt'].includes(b.tipo)).map(b => b.html).join('');
    const row2 = badges.filter(b => ['recibos', 'anexo'].includes(b.tipo)).map(b => b.html).join('');

    let finalHtml = '';
    if (row1) finalHtml += `<div style="display:flex;gap:8px;">${row1}</div>`;
    if (row2) finalHtml += `<div style="display:flex;gap:8px;">${row2}</div>`;
    
    painel.style.flexDirection = 'column';
    painel.style.alignItems = 'flex-end';
    painel.innerHTML = finalHtml;
}

window._recLogShowModal = function(tipo) {
    const mes = parseInt(document.getElementById('rec-mes')?.value || new Date().getMonth()+1);
    const ano = parseInt(document.getElementById('rec-ano')?.value || new Date().getFullYear());
    const log = _recLog_obterAtual(mes, ano);
    const entry = log[tipo];
    if (!entry) return;

    const lbl = {
        'ponto': 'VC e VR buscados',
        'vt': 'VT buscado',
        'recibos': 'Recibos gerados',
        'anexo': 'Docs anexados'
    }[tipo] || tipo;

    const listaNomes = Array.isArray(entry.nomes) ? entry.nomes : [];
    const listHtml = listaNomes.map(n => `<div style="padding:6px 0;border-bottom:1px solid #e2e8f0;font-size:0.85rem;color:#333;">${n}</div>`).join('');
    const porUsuario = entry.usuario ? ` por <strong>${entry.usuario}</strong>` : '';

    if (typeof Swal !== 'undefined') {
        window._recLogHideTip();
        Swal.fire({
            title: lbl,
            html: `<div style="margin-bottom:10px;font-size:0.8rem;color:#64748b;">${entry.dataHora}${porUsuario} — ${listaNomes.length} colaborador(es)</div>
                   <div style="text-align:left;max-height:300px;overflow-y:auto;padding-right:8px;">${listHtml}</div>`,
            showConfirmButton: true,
            confirmButtonText: 'Fechar',
            width: 500
        });
    }
};

window._recLogShowTip = function(el, e) {
    const tt = document.getElementById('rec-log-tooltip');
    if (!tt) return;
    tt.textContent = decodeURIComponent(el.dataset.reclog || '');
    tt.style.opacity = '1';
    const rect = el.getBoundingClientRect();
    tt.style.top  = (rect.bottom + 8) + 'px';
    tt.style.left = Math.max(8, rect.left) + 'px';
};
window._recLogHideTip = function() {
    const tt = document.getElementById('rec-log-tooltip');
    if (tt) tt.style.opacity = '0';
};

window.mostrarRegrasRecibos = function() {
    if (typeof Swal !== 'undefined') {
        Swal.fire({
            title: 'Regras de Benefícios',
            html: `<div style="text-align:left; font-size: 0.9rem; line-height: 1.5; color: #334155;">
                <p><strong>Cálculo do VR:</strong> Baseado nos dias do mês seguinte, descontando feriados e faltas cadastradas.</p>
                <p><strong>Cálculo do VT:</strong> Dias trabalhados reais do período selecionado, excluindo folgas fixas e feriados.</p>
                <p><strong>Jantar:</strong> Considera dias com mais de 3 horas extras registradas.</p>
            </div>`,
            icon: 'info',
            confirmButtonText: 'Entendido'
        });
    }
};

function _buildRecibosLayout(mesAt, anoAt) {
    const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
                   'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
    return `
<div style="padding:1.5rem;max-width:1300px;margin:0 auto;">

  <!-- CABEÇALHO -->
  <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:1.5rem;flex-wrap:wrap;">
    <div style="display:flex;align-items:center;gap:14px;">
      <div style="width:52px;height:52px;border-radius:14px;background:linear-gradient(135deg,#1e3a5f,#2563eb);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
        <i class="ph ph-receipt" style="font-size:1.7rem;color:#fff;"></i>
      </div>
      <div>
        <h2 style="margin:0;font-size:1.4rem;color:#1e293b;font-weight:700;">Recibos de Benefícios</h2>
      </div>
    </div>
    <div style="display:flex;gap:.5rem;">
      <button id="btn-calcular-totais" onclick="window.calcularTotalRecibos()"
        style="display:flex;align-items:center;gap:6px;padding:.5rem .75rem;background:#dcfce7;color:#166534;border:1px solid #bbf7d0;border-radius:8px;font-size:.8rem;font-weight:700;cursor:pointer;transition:background .2s;"
        onmouseover="this.style.background='#bbf7d0'" onmouseout="this.style.background='#dcfce7'">
        <i class="ph ph-calculator" style="font-size:1rem;"></i> Total
      </button>
      <button id="btn-conferencia-ponto" onclick="window.baixarConferenciaPonto(false)"
        style="display:flex;align-items:center;gap:6px;padding:.5rem .75rem;background:#f8fafc;color:#475569;border:1px solid #cbd5e1;border-radius:8px;font-size:.8rem;font-weight:700;cursor:pointer;transition:background .2s;"
        onmouseover="this.style.background='#f1f5f9'" onmouseout="this.style.background='#f8fafc'">
        <i class="ph ph-list-numbers" style="font-size:1rem;"></i> Conferência
      </button>
      <button id="btn-conferencia-simples" onclick="window.baixarConferenciaSimples()"
        style="display:flex;align-items:center;gap:6px;padding:.5rem .75rem;background:#f8fafc;color:#475569;border:1px solid #cbd5e1;border-radius:8px;font-size:.8rem;font-weight:700;cursor:pointer;transition:background .2s;"
        onmouseover="this.style.background='#f1f5f9'" onmouseout="this.style.background='#f8fafc'">
        <i class="ph ph-list-checks" style="font-size:1rem;"></i> Conferência Simples
      </button>
      <button id="btn-exportar-excel" onclick="window.exportarExcelRecibos()" title="Exportar Excel"
        style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;background:#f0fdf4;color:#15803d;border:1px solid #bbf7d0;border-radius:8px;cursor:pointer;transition:background .2s;flex-shrink:0;padding:0;"
        onmouseover="this.style.background='#dcfce7'" onmouseout="this.style.background='#f0fdf4'">
        <i class="ph ph-file-xls" style="font-size:1.1rem;"></i>
      </button>
      <button id="btn-anexar-massa" onclick="window.anexarRecibosDocsMassa()"
        style="display:none;align-items:center;gap:6px;padding:.5rem .75rem;background:linear-gradient(135deg,#10b981,#059669);color:#fff;border:none;border-radius:8px;font-size:.8rem;font-weight:700;cursor:pointer;box-shadow:0 2px 10px rgba(16,185,129,.35);">
        <i class="ph ph-paperclip" style="font-size:1rem;"></i> Anexar em Massa
      </button>
      <button id="btn-gerar-massa" onclick="window.gerarRecibosEmMassa()"
        style="display:flex;align-items:center;gap:6px;padding:.5rem .75rem;background:linear-gradient(135deg,#1e3a5f,#2563eb);color:#fff;border:none;border-radius:8px;font-size:.8rem;font-weight:700;cursor:pointer;box-shadow:0 2px 10px rgba(37,99,235,.35);">
        <i class="ph ph-printer" style="font-size:1rem;"></i> Gerar Recibos
      </button>
      <button id="btn-regras-recibos" onclick="window.mostrarRegrasRecibos()" title="Regras de Benefícios"
        style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;background:#fef08a;color:#854d0e;border:1px solid #fde047;border-radius:8px;cursor:pointer;transition:background .2s;flex-shrink:0;padding:0;"
        onmouseover="this.style.background='#fde047'" onmouseout="this.style.background='#fef08a'">
        <i class="ph ph-lightbulb" style="font-size:1.1rem;"></i>
      </button>
    </div>
  </div>

  <!-- PERÍODO + VR -->
  <div class="card" style="padding:1.25rem 1.5rem;margin-bottom:1rem;border-radius:12px;box-shadow:0 1px 4px rgba(0,0,0,.06);">
    <div style="display:flex;gap:1.5rem;align-items:flex-end;flex-wrap:wrap;">
      <div>
        <label style="font-size:.79rem;font-weight:600;color:#475569;display:block;margin-bottom:.3rem;"><i class="ph ph-calendar-blank" style="color:#2563eb;"></i> Mês</label>
        <select id="rec-mes" onchange="window.carregarHistoricoRecibos()"
          style="padding:.54rem .85rem;border:1px solid #cbd5e1;border-radius:8px;font-size:.93rem;background:#fff;cursor:pointer;">
          ${MESES.map((m,i)=>`<option value="${i+1}" ${i+1===mesAt?'selected':''}>${m}</option>`).join('')}
        </select>
      </div>
      <div>
        <label style="font-size:.79rem;font-weight:600;color:#475569;display:block;margin-bottom:.3rem;">Ano</label>
        <select id="rec-ano" onchange="window.carregarHistoricoRecibos()"
          style="padding:.54rem .85rem;border:1px solid #cbd5e1;border-radius:8px;font-size:.93rem;background:#fff;cursor:pointer;">
          ${[anoAt-1,anoAt,anoAt+1].map(a=>`<option value="${a}" ${a===anoAt?'selected':''}>${a}</option>`).join('')}
        </select>
      </div>
      <div>
        <label style="font-size:.79rem;font-weight:600;color:#64748b;display:block;margin-bottom:.3rem;" title="Total de dias do mês seguinte — usado como base (bruto) para o VR">
          <i class="ph ph-calendar-check" style="color:#2563eb;"></i> Dias (Mês)
        </label>
        <input type="number" id="rec-dias-bruto" min="1" max="31" value="0"
          style="width:72px;padding:.52rem .6rem;border:1.5px solid #2563eb;border-radius:8px;font-size:.97rem;font-weight:700;color:#1e3a8a;background:#eff6ff;text-align:center;"
          title="Total de dias do mês seguinte (base bruto VR) — editável"
          onchange="window._recibos_diasBruto = parseInt(this.value)||0">
        <span id="rec-dias-bruto-ref" style="margin-left:8px;font-size:.85rem;font-weight:700;color:#2563eb;"></span>
      </div>
      <div style="width:1px;height:42px;background:#e2e8f0;align-self:flex-end;"></div>
      <!-- PAINEL DE AUDITORIA -->
      <div id="rec-log-painel" style="margin-left:auto;display:flex;flex-direction:row;flex-wrap:wrap;gap:8px;align-items:center;"></div>
    </div>
  </div>

  <!-- FILTROS -->
  <div class="card" style="padding:1rem 1.5rem;margin-bottom:.75rem;border-radius:12px;box-shadow:0 1px 4px rgba(0,0,0,.06);">
    <div style="display:flex;gap:.75rem;align-items:flex-end;flex-wrap:wrap;">
      <div style="flex:2;min-width:170px;">
        <label style="font-size:.77rem;font-weight:600;color:#475569;display:block;margin-bottom:.25rem;">Nome</label>
        <input type="text" id="rec-f-nome" placeholder="Buscar colaborador..."
          style="width:100%;padding:.46rem .75rem;border:1px solid #e2e8f0;border-radius:8px;font-size:.88rem;box-sizing:border-box;"
          autocomplete="new-password" spellcheck="false" readonly onfocus="this.removeAttribute('readonly')"
          oninput="window.aplicarFiltrosRecibos()">
      </div>
      <div style="flex:2;min-width:155px;">
        <label style="font-size:.77rem;font-weight:600;color:#475569;display:block;margin-bottom:.25rem;">Departamento</label>
        <select id="rec-f-dept" onchange="window.aplicarFiltrosRecibos()"
          style="width:100%;padding:.46rem .65rem;border:1px solid #e2e8f0;border-radius:8px;font-size:.88rem;background:#fff;">
          <option value="">Todos</option>
        </select>
      </div>
      <div style="flex:1;min-width:130px;">
        <label style="font-size:.77rem;font-weight:600;color:#475569;display:block;margin-bottom:.25rem;">Férias</label>
        <select id="rec-f-ferias" onchange="window.aplicarFiltrosRecibos()"
          style="width:100%;padding:.46rem .65rem;border:1px solid #e2e8f0;border-radius:8px;font-size:.88rem;background:#fff;">
          <option value="">Todos</option>
          <option value="sim">Sim</option>
          <option value="nao">Não</option>
        </select>
      </div>
      <div style="flex:1;min-width:130px;">
        <label style="font-size:.77rem;font-weight:600;color:#475569;display:block;margin-bottom:.25rem;">Tipo</label>
        <select id="rec-f-tipo" onchange="window.aplicarFiltrosRecibos()"
          style="width:100%;padding:.46rem .65rem;border:1px solid #e2e8f0;border-radius:8px;font-size:.88rem;background:#fff;">
          <option value="">Todos</option>
          <option value="Operacional">Operacional</option>
          <option value="Administrativo">Administrativo</option>
        </select>
      </div>
      <div style="flex:1;min-width:125px;">
        <label style="font-size:.77rem;font-weight:600;color:#475569;display:block;margin-bottom:.25rem;">Transporte</label>
        <select id="rec-f-transp" onchange="window.aplicarFiltrosRecibos()"
          style="width:100%;padding:.46rem .65rem;border:1px solid #e2e8f0;border-radius:8px;font-size:.88rem;background:#fff;">
          <option value="">Todos</option>
          <option value="vt">VT</option>
          <option value="vc">VC</option>
          <option value="proprio">Outros</option>
        </select>
      </div>
      <div>
        <label style="font-size:.77rem;font-weight:600;color:#475569;display:block;margin-bottom:.25rem;">&nbsp;</label>
        <div style="display:flex;flex-direction:column;gap:4px;">
          <button id="btn-buscar-vt" onclick="window._recBuscarVT()"
            style="display:flex;align-items:center;gap:6px;padding:.42rem .85rem;background:#be185d;color:#fff;border:none;border-radius:8px;font-size:.82rem;font-weight:600;cursor:pointer;white-space:nowrap;">
            <i class="ph ph-bus"></i> Buscar VT
          </button>
          <button id="btn-buscar-vcvr" onclick="window._recBuscarVCVR()"
            style="display:flex;align-items:center;gap:6px;padding:.42rem .85rem;background:#0f172a;color:#fff;border:none;border-radius:8px;font-size:.82rem;font-weight:600;cursor:pointer;white-space:nowrap;">
            <i class="ph ph-fingerprint"></i> Buscar VC e VR
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- BARRA DE SELEÇÃO -->
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:.5rem;padding:0 .25rem;">
    <label style="display:flex;align-items:center;gap:8px;cursor:pointer;user-select:none;">
      <input type="checkbox" id="rec-select-all" onchange="window.toggleSelectAllRecibos(this.checked)"
        style="width:16px;height:16px;accent-color:#2563eb;cursor:pointer;">
      <span style="font-size:.88rem;font-weight:600;color:#475569;">Selecionar todos</span>
    </label>
    <div style="display:flex;align-items:center;gap:1rem;">
      <div style="display:flex;flex-direction:column;gap:2px;font-size:.78rem;">
        <span id="rec-ponto-badge"></span>
        <span id="rec-vt-badge"></span>
      </div>
      <span id="rec-contador" style="font-size:.85rem;color:#64748b;font-weight:500;">0 selecionados</span>
    </div>
  </div>

  <!-- TABELA -->
  <div class="card" style="border-radius:12px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.06);">
    <div style="overflow-x:auto;overflow-y:auto;max-height:65vh;">
      <table style="table-layout:fixed;width:1032px;min-width:100%;border-collapse:collapse;font-size:.85rem;">
        <colgroup>
          <col style="width:40px;">
          <col style="width:170px;">
          <col style="width:130px;">
          <col style="width:62px;">
          <col style="width:62px;">
          <col style="width:80px;">
          <col style="width:62px;">
          <col style="width:80px;">
          <col style="width:62px;">
          <col style="width:62px;">
          <col style="width:62px;">
          <col style="width:80px;">
          <col style="width:80px;">
        </colgroup>
        <thead style="position:sticky;top:0;z-index:10;box-shadow:0 2px 4px rgba(0,0,0,0.05);">
          <tr id="rec-thead-tr" style="background:#f1f5f9;border-bottom:2px solid #e2e8f0;">
            <th style="position:sticky;top:0;background:#f1f5f9;padding:.7rem .5rem;width:40px;z-index:11;"></th>
            <th style="position:sticky;top:0;background:#f1f5f9;padding:.7rem 1rem;text-align:left;color:#475569;font-weight:600;font-size:.76rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" onclick="window.ordenarRecibos('nome')">Colaborador <i class="ph ${_recibosSortCol==='nome'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='nome'?'1':'0.3'}"></i></th>
            <th style="position:sticky;top:0;background:#f1f5f9;padding:.7rem .5rem;text-align:left;color:#475569;font-weight:600;font-size:.76rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" onclick="window.ordenarRecibos('cargo')">Depto <i class="ph ${_recibosSortCol==='cargo'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='cargo'?'1':'0.3'}"></i></th>
            <th style="position:sticky;top:0;background:#fbb6ce;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" title="Dias VT (26→25, já somado com extras)" onclick="window.ordenarRecibos('diasUteisVT')">Dias<br>VT <i class="ph ${_recibosSortCol==='diasUteisVT'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='diasUteisVT'?'1':'0.3'};vertical-align:middle;margin-left:4px;"></i></th>
            <th style="position:sticky;top:0;background:#fbb6ce;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" title="Faltas VT (26→25)" onclick="window.ordenarRecibos('faltasVTN')">Faltas<br>VT <i class="ph ${_recibosSortCol==='faltasVTN'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='faltasVTN'?'1':'0.3'};vertical-align:middle;margin-left:4px;"></i></th>
            <th style="position:sticky;top:0;background:#fbb6ce;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" title="Valor VT" onclick="window.ordenarRecibos('valorVT')">Valor<br>VT <i class="ph ${_recibosSortCol==='valorVT'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='valorVT'?'1':'0.3'};vertical-align:middle;margin-left:4px;"></i></th>
            
            <th style="position:sticky;top:0;background:#8aa0fe;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" title="Faltas VC" onclick="window.ordenarRecibos('faltasVT')">Faltas<br>VC <i class="ph ${_recibosSortCol==='faltasVT'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='faltasVT'?'1':'0.3'};vertical-align:middle;margin-left:4px;"></i></th>
            <th style="position:sticky;top:0;background:#8aa0fe;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;white-space:nowrap;" title="Valor Total VC">Valor<br>VC</th>
            <th style="position:sticky;top:0;background:#adfca9;padding:.7rem .5rem;text-align:center;color:#475569;font-weight:600;font-size:.76rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" title="Dias > 3h extra" onclick="window.ordenarRecibos('jantar')">Jantar <i class="ph ${_recibosSortCol==='jantar'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='jantar'?'1':'0.3'}"></i></th>
            <th style="position:sticky;top:0;background:#adfca9;padding:.7rem .5rem;text-align:center;color:#475569;font-weight:600;font-size:.76rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" title="Folgas VR" onclick="window.ordenarRecibos('folgasVR')">Folgas<br>VR <i class="ph ${_recibosSortCol==='folgasVR'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='folgasVR'?'1':'0.3'}"></i></th>
            <th style="position:sticky;top:0;background:#adfca9;padding:.7rem .5rem;text-align:center;color:#475569;font-weight:600;font-size:.76rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" title="Faltas VR" onclick="window.ordenarRecibos('faltasVR')">Faltas<br>VR <i class="ph ${_recibosSortCol==='faltasVR'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='faltasVR'?'1':'0.3'}"></i></th>
            <th style="position:sticky;top:0;background:#adfca9;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;white-space:nowrap;" title="Valor Total VR">Valor<br>VR</th>
            <th style="position:sticky;top:0;background:#fef9c3;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;white-space:nowrap;" title="Vale Alimentação (fixo mensal)">Valor<br>VA</th>
          </tr>
        </thead>
        <tbody id="rec-tbody">
          <tr><td colspan="13" style="text-align:center;padding:3rem;color:#94a3b8;">
            <i class="ph ph-spinner" style="font-size:1.5rem;animation:rec-spin 1s linear infinite;display:block;margin-bottom:.6rem;"></i>
            Carregando colaboradores...
          </td></tr>
        </tbody>
      </table>
    </div>
  </div>

</div>`;
}

// ─── Carregar departamentos → mapa nome→tipo ──────────────────────────────────
async function _loadDeptsTipo() {
    try {
        const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');
        const res   = await fetch(`${API_URL}/departamentos`, { headers: { 'Authorization': `Bearer ${token}` } });
        const data  = await res.json();
        const list  = Array.isArray(data) ? data : (data.departamentos || []);
        _recibosDeptTipoMap = {};
        list.forEach(d => { if (d.nome && d.tipo) _recibosDeptTipoMap[d.nome.trim()] = d.tipo.trim(); });
    } catch (e) { console.warn('[Recibos] Depts:', e.message); }
}

// ─── Carregar colaboradores ativos ────────────────────────────────────────────
async function _loadColabs() {
    try {
        const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');
        const res   = await fetch(`${API_URL}/colaboradores?status=Ativo&limit=2000`, { headers: { 'Authorization': `Bearer ${token}` } });
        const data  = await res.json();
        let list    = Array.isArray(data) ? data : (data.colaboradores || []);
        _recibosAllColabs = list.filter(c => c.status !== 'Desligado').sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));

        // Inicializar seleções com 0 — aguarda RHID ou preenchimento manual
        _recibosSelecoes = {};
        _recibosAllColabs.forEach(c => {
            _recibosSelecoes[c.id] = { selecionado: false, diasTrabalhados: 0, diasVR: 0, faltas: 0, folgas: 0, diasExtra: 0, pontoStatus: null, isAutoSupervisao: false, historicoEncontrado: false };
        });

        _popularFiltros();
        await window.carregarHistoricoRecibos(); // Carrega histórico e depois filtra/renderiza

    } catch (e) {
        console.error('[Recibos] Erro ao carregar:', e);
        const tbody = document.getElementById('rec-tbody');
        if (tbody) tbody.innerHTML = `<tr><td colspan="13" style="text-align:center;padding:2rem;color:#ef4444;">
            <i class="ph ph-warning-circle" style="font-size:1.5rem;display:block;margin-bottom:.5rem;"></i>
            Erro ao carregar colaboradores: ${e.message}</td></tr>`;
    }
}

// ─── Popular dropdowns de filtro ──────────────────────────────────────────────
function _popularFiltros() {
    const depts  = [...new Set(_recibosAllColabs.map(c => c.departamento).filter(Boolean))].sort();
    const cargos = [...new Set(_recibosAllColabs.map(c => c.cargo).filter(Boolean))].sort();

    const dSel = document.getElementById('rec-f-dept');
    if (dSel) dSel.innerHTML = '<option value="">Todos os Departamentos</option>' +
        depts.map(d => `<option value="${d}">${d}</option>`).join('');

    const cSel = document.getElementById('rec-f-cargo');
    if (cSel) cSel.innerHTML = '<option value="">Todos os Cargos</option>' +
        cargos.map(c => `<option value="${c}">${c}</option>`).join('');
}

// ─── Filtros ──────────────────────────────────────────────────────────────────
window.aplicarFiltrosRecibos = function () { _filtrarERendar(); };

window.ordenarRecibos = function(col) {
    if (_recibosSortCol === col) {
        _recibosSortAsc = !_recibosSortAsc;
    } else {
        _recibosSortCol = col;
        _recibosSortAsc = true;
    }
    _filtrarERendar();
};

function _filtrarERendar() {
    const nome   = (document.getElementById('rec-f-nome')?.value || '').toLowerCase().trim();
    const dept   = document.getElementById('rec-f-dept')?.value  || '';
    const feriasFiltro = document.getElementById('rec-f-ferias')?.value || '';
    const tipo   = document.getElementById('rec-f-tipo')?.value  || '';
    const transp = document.getElementById('rec-f-transp')?.value || '';
    
    const mesAt = parseInt(document.getElementById('rec-mes')?.value || (new Date().getMonth()+1));
    const anoAt = parseInt(document.getElementById('rec-ano')?.value || new Date().getFullYear());

    _recibosFiltrados = _recibosAllColabs.filter(c => {
        // Ocultar colaboradores Intermitentes cujo cálculo de recibo seja zerado
        if (_isIntermitenteZerado(c, _recibosSelecoes[c.id])) return false;
        // Não mostrar colaborador ainda não admitido no mês selecionado
        if (c.data_admissao) {
            const admDt = new Date(c.data_admissao + 'T00:00:00');
            const fimMesSel = new Date(anoAt, mesAt, 0); // último dia do mês selecionado
            if (!isNaN(admDt) && admDt > fimMesSel) return false;
        }
        const nomeC = _recNome(c).toLowerCase();
        if (nome   && !nomeC.includes(nome))               return false;
        if (dept   && c.departamento !== dept)             return false;
        if (feriasFiltro) {
            const temFerias = window._temFeriasJanela ? window._temFeriasJanela(c, anoAt, mesAt) : false;
            if (feriasFiltro === 'sim' && !temFerias) return false;
            if (feriasFiltro === 'nao' && temFerias) return false;
        }
        if (tipo) {
            const t = _recibosDeptTipoMap[(c.departamento||'').trim()] || 'Administrativo';
            if (t !== tipo) return false;
        }
        if (transp) {
            const m = (c.meio_transporte||'').toLowerCase();
            if (transp === 'vt'      && !_isVT(m))              return false;
            if (transp === 'vc'      && !_isVC(m))              return false;
            if (transp === 'proprio' && (_isVT(m)||_isVC(m)))   return false;
        }
        return true;
    });

    _recibosFiltrados.sort((a, b) => {
        let valA, valB;
        const selA = _recibosSelecoes[a.id] || {};
        const selB = _recibosSelecoes[b.id] || {};

        switch(_recibosSortCol) {
            case 'nome':
                valA = _recNome(a).toLowerCase();
                valB = _recNome(b).toLowerCase();
                break;
            case 'cargo':
                valA = (a.cargo || '').toLowerCase() + (a.departamento || '').toLowerCase();
                valB = (b.cargo || '').toLowerCase() + (b.departamento || '').toLowerCase();
                break;
            case 'transporte':
                valA = selA.diasTrabalhados || 0;
                valB = selB.diasTrabalhados || 0;
                break;
            case 'vr':
                valA = selA.diasVR != null ? selA.diasVR : (selA.diasTrabalhados || 0);
                valB = selB.diasVR != null ? selB.diasVR : (selB.diasTrabalhados || 0);
                break;
            case 'jantar':
                valA = selA.diasExtra || 0;
                valB = selB.diasExtra || 0;
                break;
            case 'diasUteisVT':
                valA = (selA.diasUteisVT || 0) + (selA.extrasVT || 0);
                valB = (selB.diasUteisVT || 0) + (selB.extrasVT || 0);
                break;
            case 'faltasVTN':
                valA = selA.faltasVTN || 0;
                valB = selB.faltasVTN || 0;
                break;
            case 'valorVT':
                valA = selA.valVTEdit != null ? Number(selA.valVTEdit) : (selA.valorVT || 0);
                valB = selB.valVTEdit != null ? Number(selB.valVTEdit) : (selB.valorVT || 0);
                break;
            case 'folgas':
            case 'folgasVT':
            case 'folgasVR':
                valA = selA[_recibosSortCol] || 0;
                valB = selB[_recibosSortCol] || 0;
                break;
            case 'faltas':
            case 'faltasVT':
            case 'faltasVR':
                valA = selA[_recibosSortCol] || 0;
                valB = selB[_recibosSortCol] || 0;
                break;
            case 'ponto':
                valA = selA.pontoStatus || '';
                valB = selB.pontoStatus || '';
                break;
            default:
                valA = _recNome(a).toLowerCase();
                valB = _recNome(b).toLowerCase();
        }

        if (valA < valB) return _recibosSortAsc ? -1 : 1;
        if (valA > valB) return _recibosSortAsc ? 1 : -1;
        return 0;
    });

    _renderTabela();
}

// ─── Helpers meio de transporte ───────────────────────────────────────────────
function _isVT(m) { return m.includes('vale transporte') || m.includes('(vt)') || m === 'vt'; }
function _isVC(m) { return m.includes('combustivel') || m.includes('combustível') || m.includes('(vc)') || m === 'vc'; }

function _calcTotaisRecibo(c, s) {
    const valorVR = (c && c.folha_vr && parseFloat(c.folha_vr_valor) > 0) ? parseFloat(c.folha_vr_valor) : (window._recibosValorVR || 35.00);
    const mTransp = (c.meio_transporte||'').toLowerCase();

    // VR — crédito = M+1 (campo Dias Mês Seg.) para todos os colaboradores.
    // Deduções (folgasVR, faltasVR) já são calculadas apenas a partir da data de admissão
    // pelo filtro admissaoColab no loop de apuração (dias anteriores à admissão são ignorados).
    const totalDiasMes = (window._recibos_diasBruto && window._recibos_diasBruto > 0)
        ? window._recibos_diasBruto
        : ((s.diasVR != null && s.diasVR > 0) ? s.diasVR : (s.diasTrabalhados || 0));
    const brutoVR     = totalDiasMes * valorVR;
    const brutoJantar = (s.diasExtra || 0) * valorVR;
    const totalDescVR = ((s.folgasVR || 0) * valorVR) + ((s.faltasVR || 0) * valorVR);
    const totalFinalVR = Math.max(0, brutoVR + brutoJantar - totalDescVR);

    // VC = base 30 (abate apenas faltas)
    // VT = baseado em dias úteis (26→25), salvo no state s.valorVT
    let totalFinalTransp = 0;
    let valTransp = parseFloat(c.valor_transporte) || 0;
    if (_isVT(mTransp)) {
        if (s.valorVT != null && !isNaN(s.valorVT) && !s.edited_fields?.diasUteisVT && !s.edited_fields?.faltasVTN && !s.edited_fields?.extrasVT) {
            totalFinalTransp = parseFloat(s.valorVT); // Já calculado pela api (ou histórico sem edições locais nessas colunas)
        } else {
            const tarifaDupla = valTransp * 2;
            const d = s.diasUteisVT || 0;
            const f = s.faltasVTN || 0;
            const e = s.extrasVT || 0;
            totalFinalTransp = Math.max(0, d - f + e) * tarifaDupla;
            // O valor recalculado precisa se refletir no state, para salvar certinho
            s.valorVT = totalFinalTransp;
        }
    } else if (_isVC(mTransp)) {
        const diariaVC = valTransp / 30;
        const descVC = (s.faltasVT || 0) * diariaVC;
        totalFinalTransp = Math.max(0, valTransp - descVC);
    }

    return { totalFinalVR, totalFinalTransp };
}

// ─── Renderizar tabela ────────────────────────────────────────────────────────
function _renderTabela() {
    if (!document.getElementById('recibos-spin-style')) {
        const s = document.createElement('style');
        s.id = 'recibos-spin-style';
        s.innerHTML = `input[type="number"].no-spin::-webkit-inner-spin-button, input[type="number"].no-spin::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; } input[type="number"].no-spin { -moz-appearance: textfield; }`;
        document.head.appendChild(s);
    }

    const tbody = document.getElementById('rec-tbody');
    if (!tbody) return;

    const trHead = document.getElementById('rec-thead-tr');
    if (trHead) {
        trHead.innerHTML = `
            <th style="position:sticky;top:0;background:#f1f5f9;padding:.7rem .5rem;width:40px;z-index:11;"></th>
            <th style="position:sticky;top:0;background:#f1f5f9;padding:.7rem 1rem;text-align:left;color:#475569;font-weight:600;font-size:.76rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" onclick="window.ordenarRecibos('nome')">Colaborador <i class="ph ${_recibosSortCol==='nome'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='nome'?'1':'0.3'};vertical-align:middle;margin-left:4px;"></i></th>
            <th style="position:sticky;top:0;background:#f1f5f9;padding:.7rem 1rem;text-align:left;color:#475569;font-weight:600;font-size:.76rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" onclick="window.ordenarRecibos('cargo')">Cargo / Depto <i class="ph ${_recibosSortCol==='cargo'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='cargo'?'1':'0.3'};vertical-align:middle;margin-left:4px;"></i></th>
            <th style="position:sticky;top:0;background:#fbb6ce;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" title="Dias VT (26→25, já somado com extras)" onclick="window.ordenarRecibos('diasUteisVT')">Dias<br>VT <i class="ph ${_recibosSortCol==='diasUteisVT'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='diasUteisVT'?'1':'0.3'};vertical-align:middle;margin-left:4px;"></i></th>
            <th style="position:sticky;top:0;background:#fbb6ce;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" title="Faltas VT (26→25)" onclick="window.ordenarRecibos('faltasVTN')">Faltas<br>VT <i class="ph ${_recibosSortCol==='faltasVTN'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='faltasVTN'?'1':'0.3'};vertical-align:middle;margin-left:4px;"></i></th>
            <th style="position:sticky;top:0;background:#fbb6ce;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" title="Valor VT" onclick="window.ordenarRecibos('valorVT')">Valor<br>VT <i class="ph ${_recibosSortCol==='valorVT'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='valorVT'?'1':'0.3'};vertical-align:middle;margin-left:4px;"></i></th>
            
            <th style="position:sticky;top:0;background:#8aa0fe;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" title="Faltas VC" onclick="window.ordenarRecibos('faltasVT')">Faltas<br>VC <i class="ph ${_recibosSortCol==='faltasVT'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='faltasVT'?'1':'0.3'};vertical-align:middle;margin-left:4px;"></i></th>
            <th style="position:sticky;top:0;background:#8aa0fe;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;white-space:nowrap;" title="Valor Total VC">Valor<br>VC</th>
            <th style="position:sticky;top:0;background:#adfca9;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" title="Dias > 3h extra" onclick="window.ordenarRecibos('jantar')">Jantar <i class="ph ${_recibosSortCol==='jantar'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='jantar'?'1':'0.3'};vertical-align:middle;margin-left:4px;"></i></th>
            <th style="position:sticky;top:0;background:#adfca9;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" title="Folgas VR" onclick="window.ordenarRecibos('folgasVR')">Folgas<br>VR <i class="ph ${_recibosSortCol==='folgasVR'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='folgasVR'?'1':'0.3'};vertical-align:middle;margin-left:4px;"></i></th>
            <th style="position:sticky;top:0;background:#adfca9;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;cursor:pointer;user-select:none;white-space:nowrap;" title="Faltas VR" onclick="window.ordenarRecibos('faltasVR')">Faltas<br>VR <i class="ph ${_recibosSortCol==='faltasVR'?(_recibosSortAsc?'ph-caret-up':'ph-caret-down'):'ph-caret-up'}" style="opacity:${_recibosSortCol==='faltasVR'?'1':'0.3'};vertical-align:middle;margin-left:4px;"></i></th>
            <th style="position:sticky;top:0;background:#adfca9;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;white-space:nowrap;" title="Valor Total VR">Valor<br>VR</th>
            <th style="position:sticky;top:0;background:#fef9c3;padding:.7rem .4rem;text-align:center;color:#475569;font-weight:600;font-size:.65rem;text-transform:uppercase;letter-spacing:.04em;z-index:11;white-space:nowrap;" title="Vale Alimentação (fixo mensal)">Valor<br>VA</th>
        `;
    }

    if (!_recibosFiltrados.length) {
        tbody.innerHTML = `<tr><td colspan="13" style="text-align:center;padding:2.5rem;color:#94a3b8;">
            <i class="ph ph-users" style="font-size:2rem;display:block;margin-bottom:.5rem;"></i>
            Nenhum colaborador encontrado.</td></tr>`;
        _atualizarContador(); return;
    }

    const mesAt = parseInt(document.getElementById('rec-mes')?.value || (new Date().getMonth()+1));
    const anoAt = parseInt(document.getElementById('rec-ano')?.value || new Date().getFullYear());

    tbody.innerHTML = _recibosFiltrados.map(c => {
        const s    = _recibosSelecoes[c.id] || { selecionado:false, diasTrabalhados:0, diasVR:0, faltas:0, folgas:0, diasExtra:0, pontoStatus:null, vtStatus:null, folgasVT:0, faltasVT:0, folgasVR:0, faltasVR:0, diasUteisVT:0, faltasVTN:0, extrasVT:0, valorVT:null };
        const nomeCompleto = _recNome(c);
        const nome = nomeCompleto.length > 15 ? nomeCompleto.substring(0, 15) + '...' : nomeCompleto;
        const tipo = _recibosDeptTipoMap[(c.departamento||'').trim()] || '';
        
        const temFeriasJanela = window._temFeriasJanela ? window._temFeriasJanela(c, anoAt, mesAt) : false;
        let nomeCor = '#1e293b'; // Default text color for everyone
        
        // --- Lógica de observações ---
        const obsAtual = (window._recibosObservacoes || []).find(o => o.colaborador_id == c.id && o.mes == mesAt && o.ano == anoAt);
        const mesAnt = mesAt === 1 ? 12 : mesAt - 1;
        const anoAnt = mesAt === 1 ? anoAt - 1 : anoAt;
        const obsAnterior = (window._recibosObservacoes || []).find(o => o.colaborador_id == c.id && o.mes == mesAnt && o.ano == anoAnt);

        const mesesArr = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
        let tooltipObs = '';
        if (obsAtual && obsAnterior) {
            nomeCor = '#ef4444'; // Vermelho (tem observação no mês atual)
            tooltipObs = `${mesesArr[mesAnt-1]}: ${obsAnterior.observacao.replace(/"/g, '&quot;')}\n${mesesArr[mesAt-1]}: ${obsAtual.observacao.replace(/"/g, '&quot;')}`;
        } else if (obsAtual) {
            nomeCor = '#ef4444'; // Vermelho (tem observação no mês atual)
            tooltipObs = `${mesesArr[mesAt-1]}: ${obsAtual.observacao.replace(/"/g, '&quot;')}`;
        } else if (obsAnterior) {
            nomeCor = '#eab308'; // Amarelo (tem observação no mês anterior)
            tooltipObs = `${mesesArr[mesAnt-1]}: ${obsAnterior.observacao.replace(/"/g, '&quot;')}`;
        }

        const btnObs = `<button onclick="window.abrirModalObservacao(${c.id}, '${nomeCompleto.replace(/'/g, "\\'")}')" 
            title="${tooltipObs}"
            style="background:transparent;border:1px solid ${nomeCor};border-radius:4px;color:${nomeCor};cursor:pointer;padding:0 4px;font-size:0.8rem;margin-left:5px;display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;">
            <i class="ph ph-plus"></i>
        </button>`;

        const tipoBadge = tipo === 'Operacional'
            ? `<span style="font-size:.72rem;background:#fef3c7;color:#92400e;padding:2px 9px;border-radius:10px;font-weight:600;">OP</span>`
            : tipo === 'Administrativo'
            ? `<span style="font-size:.72rem;background:#eff6ff;color:#1d4ed8;padding:2px 9px;border-radius:10px;font-weight:600;">ADM</span>`
            : `<span style="font-size:.72rem;color:#94a3b8;">—</span>`;

        const m = (c.meio_transporte||'').toLowerCase();
        const transpBadge = _isVT(m)
            ? `<span style="background:#eff6ff;color:#1d4ed8;padding:3px 10px;border-radius:10px;font-size:.78rem;font-weight:600;">VT</span>`
            : _isVC(m)
            ? `<span style="background:#fffbeb;color:#d97706;padding:3px 10px;border-radius:10px;font-size:.78rem;font-weight:600;">VC</span>`
            : `<span style="background:#f1f5f9;color:#94a3b8;padding:3px 10px;border-radius:10px;font-size:.78rem;font-weight:600;">Outros</span>`;

        let pontoIcon = s.pontoStatus === 'ok'
            ? `<i class="ph ph-check-circle" style="color:#10b981;font-size:1.1rem;" title="Importado do RHID"></i>`
            : s.pontoStatus === 'erro'
            ? `<i class="ph ph-warning" style="color:#f59e0b;font-size:1.1rem;" title="Não encontrado no RHID — preencha manualmente"></i>`
            : `<i class="ph ph-minus-circle" style="color:#cbd5e1;font-size:1.1rem;" title="Ponto não buscado"></i>`;

        const { bg, hoverBg, isAmarelo, isFerias } = window._getRowColors(c, s);

        if (isAmarelo && s.pontoStatus !== null) {
            pontoIcon = `<i class="ph ph-warning" style="color:#d97706;font-size:1.1rem;" title="0 dias trabalhados identificados no RHID"></i>`;
        } else if (isFerias && s.pontoStatus !== null) {
            pontoIcon = `<i class="ph ph-check-circle" style="color:#a855f7;font-size:1.1rem;" title="Férias (Importado do RHID)"></i>`;
        }

        const dtrabColor = isFerias ? '#a855f7' : (s.diasTrabalhados > 0 ? '#1e293b' : '#94a3b8');
        const faltaColor = isFerias ? '#a855f7' : (s.faltas > 0 ? '#ef4444' : '#94a3b8');

        const totais = _calcTotaisRecibo(c, s);

        return `<tr id="rec-row-${c.id}"
            style="border-bottom:1px solid #f1f5f9;background:${bg};transition:background .12s;"
            onmouseover="this.style.background='${hoverBg}';"
            onmouseout="this.style.background='${bg}';">
          <td style="padding:.55rem .5rem;text-align:center;">
            <input type="checkbox" id="rec-cb-${c.id}" data-id="${c.id}" ${s.selecionado?'checked':''}
              style="width:16px;height:16px;accent-color:#2563eb;cursor:pointer;"
              onchange="window.toggleReciboColab(${c.id},this.checked)">
          </td>
          <td style="padding:.55rem .5rem;max-width:140px;">
            <div style="display:flex;align-items:center;gap:4px;font-weight:600;color:${nomeCor};font-size:.88rem;white-space:nowrap;" title="${nomeCompleto}"><span style="overflow:hidden;text-overflow:ellipsis;min-width:0;">${nome}</span>${btnObs}</div>
            <div style="font-size:.74rem;color:#94a3b8;">CPF: ${c.cpf||'—'}</div>
          </td>
          <td style="padding:.55rem .5rem;max-width:110px;">
            <div style="color:#475569;font-size:.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${c.departamento||''}">${c.departamento||'—'}</div>
          </td>
          <td style="padding:.45rem .2rem;text-align:center;background:#fbb6ce;">
            ${window._isVT(m) ? `
            <input type="number" min="0" max="35" value="${((s.diasUteisVT||0)+(s.extrasVT||0))||''}"
              style="width:36px;padding:.2rem .1rem;border:1px solid #f9a8d4;border-radius:6px;text-align:center;font-size:.75rem;font-weight:600;color:${(s.edited_fields && (s.edited_fields.diasUteisVT || s.edited_fields.extrasVT)) ? '#dc2626' : (((s.diasUteisVT||0)+(s.extrasVT||0))>0?'#1e293b':'#94a3b8')};"
              placeholder="0" title="Dias VT (26→25, já somado com extras)"
              onchange="window.atualizarDadosReciboColab(${c.id},'diasUteisVT',this.value)">` : '<span style="color:#cbd5e1;font-size:.8rem;">—</span>'}
          </td>
          <td style="padding:.45rem .2rem;text-align:center;background:#fbb6ce;">
            ${window._isVT(m) ? `
            <input type="number" min="0" max="35" value="${s.faltasVTN||''}"
              style="width:36px;padding:.2rem .1rem;border:1px solid #f9a8d4;border-radius:6px;text-align:center;font-size:.75rem;font-weight:600;color:${(s.edited_fields && s.edited_fields.faltasVTN) ? '#dc2626' : ((s.faltasVTN||0)>0?'#1e293b':'#94a3b8')};"
              placeholder="0" title="Faltas VT (26→25)"
              onchange="window.atualizarDadosReciboColab(${c.id},'faltasVTN',this.value)">` : '<span style="color:#cbd5e1;font-size:.8rem;">—</span>'}
          </td>
          <td style="padding:.45rem .2rem;text-align:center;background:#fbb6ce;">
            ${window._isVT(m) ? `
            <input type="number" step="0.01" min="0" class="no-spin" id="inp-valvt-${c.id}"
              value="${s.valorVT != null ? Number(s.valorVT).toFixed(2) : (s.valVTEdit != null ? s.valVTEdit.toFixed(2) : '0.00')}"
              style="width:58px;padding:.2rem .1rem;border:1px solid #f9a8d4;border-radius:6px;text-align:center;font-size:.75rem;font-weight:600;color:${(s.valVTEdit != null) ? '#dc2626' : '#1e293b'};"
              onchange="window.atualizarValorEditado(${c.id},'valVTEdit',this.value)">` : '<span style="color:#cbd5e1;font-size:.8rem;">—</span>'}
          </td>
          
          <td style="padding:.45rem .2rem;text-align:center;background:#8aa0fe;">
            ${window._isVC(m) ? `
            <input type="number" min="0" max="35" value="${s.faltasVT||''}"
              style="width:36px;padding:.2rem .1rem;border:1px solid #e2e8f0;border-radius:6px;text-align:center;font-size:.75rem;font-weight:600;color:${(s.edited_fields && s.edited_fields.faltasVT) ? '#dc2626' : ((s.faltasVT||0)>0?'#1e3a5f':'#94a3b8')};"
              placeholder="0" title="Faltas VC"
              onchange="window.atualizarDadosReciboColab(${c.id},'faltasVT',this.value)">` : '<span style="color:#cbd5e1;font-size:.8rem;">—</span>'}
          </td>
          <td style="padding:.45rem .2rem;text-align:center;background:#8aa0fe;">
            ${window._isVC(m) ? `
            <input type="number" step="0.01" min="0" class="no-spin" id="inp-valvc-${c.id}"
              value="${s.valVTEdit != null ? s.valVTEdit.toFixed(2) : totais.totalFinalTransp.toFixed(2)}"
              style="width:58px;padding:.2rem .1rem;border:1px solid #e2e8f0;border-radius:6px;text-align:center;font-size:.75rem;font-weight:600;color:${(s.valVTEdit != null) ? '#dc2626' : '#1e3a5f'};"
              onchange="window.atualizarValorEditado(${c.id},'valVTEdit',this.value)">` : '<span style="color:#cbd5e1;font-size:.8rem;">—</span>'}
          </td>
          <td style="padding:.45rem .2rem;text-align:center;background:#adfca9;">
            <input type="number" min="0" max="35" value="${s.diasExtra||''}"
              style="width:36px;padding:.2rem .1rem;border:1px solid #e2e8f0;border-radius:6px;text-align:center;font-size:.75rem;font-weight:600;color:${(s.edited_fields && s.edited_fields.diasExtra) ? '#dc2626' : (s.diasExtra>0?'#8b5cf6':'#94a3b8')};"
              placeholder="0"
              onchange="window.atualizarDadosReciboColab(${c.id},'diasExtra',this.value)">
          </td>
          <td style="padding:.45rem .2rem;text-align:center;background:#adfca9;">
            <input type="number" min="0" max="35" value="${s.folgasVR||''}"
              style="width:36px;padding:.2rem .1rem;border:1px solid #e2e8f0;border-radius:6px;text-align:center;font-size:.75rem;font-weight:600;color:${(s.edited_fields && s.edited_fields.folgasVR) ? '#dc2626' : ((s.folgasVR||0)>0?'#0891b2':'#94a3b8')};"
              placeholder="0"
              title="Folgas VR"
              onchange="window.atualizarDadosReciboColab(${c.id},'folgasVR',this.value)">
          </td>
          <td style="padding:.45rem .2rem;text-align:center;background:#adfca9;">
            <input type="number" min="0" max="35" value="${s.faltasVR||''}"
              style="width:36px;padding:.2rem .1rem;border:1px solid #e2e8f0;border-radius:6px;text-align:center;font-size:.75rem;font-weight:600;color:${(s.edited_fields && s.edited_fields.faltasVR) ? '#dc2626' : ((s.faltasVR||0)>0?'#064e3b':'#94a3b8')};"
              placeholder="0"
              onchange="window.atualizarDadosReciboColab(${c.id},'faltasVR',this.value)">
          </td>
          <td style="padding:.45rem .2rem;text-align:center;background:#adfca9;">
            <input type="number" step="0.01" min="0" class="no-spin" id="inp-valvr-${c.id}" value="${s.valVREdit != null ? s.valVREdit.toFixed(2) : totais.totalFinalVR.toFixed(2)}"
              style="width:58px;padding:.2rem .1rem;border:1px solid #e2e8f0;border-radius:6px;text-align:center;font-size:.75rem;font-weight:600;color:${(s.valVREdit != null) ? '#dc2626' : '#064e3b'};"
              onchange="window.atualizarValorEditado(${c.id},'valVREdit',this.value)">
          </td>
          <td style="padding:.45rem .2rem;text-align:center;background:#fef9c3;font-weight:700;color:${c.folha_va && c.folha_va_valor > 0 ? '#854d0e' : '#94a3b8'};font-size:.78rem;">
            ${c.folha_va && c.folha_va_valor > 0 ? 'R$\u00a0' + _recFmt(c.folha_va_valor) : '—'}
          </td>
        </tr>`;
    }).join('');

    _atualizarContador();
}

window._isColabFerias = function(c, ano, mes) {
    if (c.status === 'Férias') return true;
    if (c.ferias_programadas_inicio && c.ferias_programadas_fim) {
        const ini = new Date(c.ferias_programadas_inicio + 'T00:00:00');
        const fim = new Date(c.ferias_programadas_fim + 'T23:59:59');
        const dIni = new Date(ano, mes - 1, 1);
        const dFim = new Date(ano, mes, 0); 
        if (ini <= dFim && fim >= dIni) return true;
    }
    return false;
};

window._temFeriasJanela = function(c, ano, mes) {
    let proxMes = mes + 1;
    let proxAno = ano;
    if (proxMes > 12) { proxMes = 1; proxAno++; }
    return window._isColabFerias(c, ano, mes) || window._isColabFerias(c, proxAno, proxMes);
};

window._isSupervisao = function(c) {
    // Se o colaborador tem dados reais de ponto do RHID (apuracaoDiaria),
    // ele bate ponto e deve ser tratado como operacional (não supervisão)
    const sel = _recibosSelecoes ? _recibosSelecoes[c.id] : null;
    if (sel && sel.apuracaoDiaria && sel.apuracaoDiaria.length > 0) {
        const temPontoReal = sel.apuracaoDiaria.some(d => {
            return _getMinutosTrabalhadosDiaRecibo(d) > 0 || _filtrarMarcacoesReaisRecibo(d).length > 0;
        });
        if (temPontoReal) return false;
    }

    const dept = (c.departamento || '').toLowerCase();
    const cargo = (c.cargo || '').toLowerCase();
    const nome = _recNome(c).toLowerCase();
    return dept.includes('supervis') || cargo.includes('supervis') || cargo.includes('sup.') || cargo.startsWith('sup ') || nome.includes('thais ricci vaz');
};



window._getRowColors = function(c, s) {
    const mesAt = parseInt(document.getElementById('rec-mes')?.value);
    const anoAt = parseInt(document.getElementById('rec-ano')?.value);
    
    const isFerias = window._isColabFerias(c, anoAt, mesAt);
    const isSupervisao = window._isSupervisao(c);
    
    // AMARELO: Pesquisados (pontoStatus != null), 0 comparecimentos, NÃO são supervisão.
    const isAmarelo = !isFerias && !isSupervisao && (s.diasTrabalhados === 0) && (s.pontoStatus !== null);
    
    // AZUL CLARO: Qualquer colaborador que seja da supervisão (a não ser que esteja de férias)
    const isSupervisorAzul = !isFerias && isSupervisao;

    // VERDE: pontoStatus 'ok', desde que não seja Amarelo, nem Férias, nem Supervisão
    const isVerde = !isFerias && !isSupervisorAzul && !isAmarelo && (s.pontoStatus === 'ok');
    
    const isCinza   = !isFerias && !isSupervisorAzul && !isVerde && !isAmarelo && (s.diasTrabalhados === 0) && (s.pontoStatus === null);

    let bg = '#fff';
    let hoverBg = '#f8fafc';

    if (!s.selecionado) {
        if (isFerias) { bg = '#e9d5ff'; hoverBg = '#d8b4fe'; }
        else if (isSupervisorAzul) { bg = '#bae6fd'; hoverBg = '#7dd3fc'; }
        else if (isCinza) { bg = '#f1f5f9'; hoverBg = '#e2e8f0'; }
        // All others (isVerde, isAmarelo, etc) are white
        else { bg = '#fff'; hoverBg = '#f8fafc'; }
    } else {
        if (isFerias) { bg = '#d8b4fe'; hoverBg = '#c084fc'; }
        else if (isSupervisorAzul) { bg = '#7dd3fc'; hoverBg = '#38bdf8'; }
        else if (isCinza) { bg = '#e2e8f0'; hoverBg = '#cbd5e1'; }
        // Selected rows gets a light blue tint
        else { bg = '#f0f9ff'; hoverBg = '#e0f2fe'; }
    }
    
    return { bg, hoverBg, isAmarelo, isFerias };
};

// ─── Toggle individual ────────────────────────────────────────────────────────
window.toggleReciboColab = function (id, checked) {
    if (!_recibosSelecoes[id]) return;
    _recibosSelecoes[id].selecionado = checked;
    const row = document.getElementById(`rec-row-${id}`);
    if (row) {
        const c = _recibosAllColabs.find(x => x.id === id);
        if (c) {
            const { bg, hoverBg } = window._getRowColors(c, _recibosSelecoes[id]);
            row.style.background = bg;
            row.onmouseover = () => row.style.background = hoverBg;
            row.onmouseout = () => row.style.background = bg;
        }
    }
    _atualizarContador();
    const sa = document.getElementById('rec-select-all');
    if (sa) sa.checked = _recibosFiltrados.length > 0 && _recibosFiltrados.every(c => _recibosSelecoes[c.id]?.selecionado);
};

// ─── Selecionar todos ─────────────────────────────────────────────────────────

window.calcularTotalRecibos = function() {
    let totalVR = 0;
    let totalVT = 0;
    let totalVC = 0;
    let totalVA = 0;
    
    if (!_recibosFiltrados || !_recibosFiltrados.length) {
        if(typeof mostrarToastAviso === 'function') mostrarToastAviso('Nenhum colaborador na lista para calcular totais.');
        return;
    }
    
    _recibosFiltrados.forEach(c => {
        const inpVR = document.getElementById(`inp-valvr-${c.id}`);
        const inpVT = document.getElementById(`inp-valvt-${c.id}`);
        const inpVC = document.getElementById(`inp-valvc-${c.id}`);
        
        if (inpVR) totalVR += parseFloat(inpVR.value) || 0;
        if (inpVT) totalVT += parseFloat(inpVT.value) || 0;
        if (inpVC) totalVC += parseFloat(inpVC.value) || 0;
        if (c.folha_va && c.folha_va_valor > 0) totalVA += parseFloat(c.folha_va_valor) || 0;
    });

    const modalHtml = `
    <div id="modal-totais-recibos" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(15,23,42,0.6);z-index:9999;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(4px);">
        <div style="background:#fff;border-radius:16px;width:90%;max-width:400px;box-shadow:0 10px 25px rgba(0,0,0,0.1);overflow:hidden;animation:slideUp .2s ease-out;">
            <div style="background:linear-gradient(135deg,#a16207,#ca8a04);padding:1rem 1.5rem;display:flex;align-items:center;justify-content:space-between;">
                <h3 style="margin:0;color:#fff;font-size:1.1rem;display:flex;align-items:center;gap:8px;">
                    <i class="ph ph-calculator"></i> Totais Calculados
                </h3>
                <button onclick="document.getElementById('modal-totais-recibos').remove()" style="background:transparent;border:none;color:#fff;cursor:pointer;font-size:1.2rem;"><i class="ph ph-x"></i></button>
            </div>
            <div style="padding:1.5rem;">
                <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #e2e8f0;">
                    <span style="font-weight:600;color:#475569;">Vale Refeição (VR)</span>
                    <span style="font-weight:700;color:#064e3b;font-size:1.1rem;">R$ ${_recFmt(totalVR)}</span>
                </div>
                <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #e2e8f0;">
                    <span style="font-weight:600;color:#475569;">Vale Transporte (VT)</span>
                    <span style="font-weight:700;color:#1e3a5f;font-size:1.1rem;">R$ ${_recFmt(totalVT)}</span>
                </div>
                <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #e2e8f0;">
                    <span style="font-weight:600;color:#475569;">Vale Combustível (VC)</span>
                    <span style="font-weight:700;color:#92400e;font-size:1.1rem;">R$ ${_recFmt(totalVC)}</span>
                </div>
                <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #e2e8f0;">
                    <span style="font-weight:600;color:#475569;">Vale Alimentação (VA)</span>
                    <span style="font-weight:700;color:#854d0e;font-size:1.1rem;">R$ ${_recFmt(totalVA)}</span>
                </div>
                <div style="display:flex;justify-content:space-between;padding:10px 0;margin-top:0.5rem;background:#f8fafc;border-radius:8px;padding-left:10px;padding-right:10px;">
                    <span style="font-weight:800;color:#0f172a;">TOTAL GERAL</span>
                    <span style="font-weight:800;color:#2563eb;font-size:1.2rem;">R$ ${_recFmt(totalVR + totalVT + totalVC + totalVA)}</span>
                </div>
            </div>
            <div style="padding:1rem 1.5rem;background:#f8fafc;border-top:1px solid #e2e8f0;text-align:right;">
                <button onclick="document.getElementById('modal-totais-recibos').remove()" style="padding:0.6rem 1.5rem;background:#cbd5e1;color:#334155;border:none;border-radius:8px;font-weight:700;cursor:pointer;">Fechar</button>
            </div>
        </div>
    </div>`;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
};

window.exportarExcelRecibos = async function() {
    if (!_recibosFiltrados || !_recibosFiltrados.length) {
        if(typeof mostrarToastAviso === 'function') mostrarToastAviso('Nenhum colaborador na lista para exportar.');
        return;
    }

    if (typeof ExcelJS === 'undefined') {
        if(typeof mostrarToastAviso === 'function') mostrarToastAviso('Biblioteca ExcelJS não carregada.');
        return;
    }

    const btn = document.getElementById('btn-exportar-excel');
    const btnHtml = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="ph ph-spinner" style="animation:rec-spin 1s linear infinite;font-size:1.4rem;"></i>'; }

    try {
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Recibos');

        sheet.columns = [
            { header: 'COLABORADOR', key: 'colaborador', width: 40 },
            { header: 'CARGO / DEPTO', key: 'cargoDepto', width: 30 },
            { header: 'MEIO TRANSP.', key: 'transporte', width: 20 },
            { header: 'FOLGAS VT', key: 'folgasVT', width: 15 },
            { header: 'FALTAS TRANSP.', key: 'faltasVT', width: 18 },
            { header: 'VALOR TRANSP.', key: 'valorVT', width: 18 },
            { header: 'VALOR VC', key: 'valorVC', width: 15 },
            { header: 'JANTAR', key: 'jantar', width: 12 },
            { header: 'FOLGAS VR', key: 'folgasVR', width: 15 },
            { header: 'FALTAS VR', key: 'faltasVR', width: 15 },
            { header: 'VALOR VR', key: 'valorVR', width: 15 },
            { header: 'VALOR VA', key: 'valorVA', width: 15 }
        ];

        sheet.getRow(1).font = { bold: true };
        sheet.getRow(1).alignment = { horizontal: 'center' };

        let somaVT = 0, somaVC = 0, somaVR = 0, somaVA = 0;

        _recibosFiltrados.forEach(c => {
            const s = _recibosSelecoes[c.id] || {};
            
            const inpVR = document.getElementById(`inp-valvr-${c.id}`);
            const inpVT = document.getElementById(`inp-valvt-${c.id}`);
            const inpVC = document.getElementById(`inp-valvc-${c.id}`);
            const mTransp = (c.meio_transporte || '').toLowerCase();
            const totais = _calcTotaisRecibo(c, s);
            
            let vr = 0, vt = 0, vc = 0;
            if (inpVR) vr = parseFloat(inpVR.value) || 0;
            else vr = (s.valVREdit != null ? Number(s.valVREdit) : totais.totalFinalVR) || 0;
            if (inpVT) vt = parseFloat(inpVT.value) || 0;
            else if (window._isVT(mTransp)) vt = (s.valorVT != null ? Number(s.valorVT) : (s.valVTEdit != null ? Number(s.valVTEdit) : totais.totalFinalTransp)) || 0;
            if (inpVC) vc = parseFloat(inpVC.value) || 0;
            else if (window._isVC(mTransp)) vc = (s.valVTEdit != null ? Number(s.valVTEdit) : totais.totalFinalTransp) || 0;
            const va = (c.folha_va && c.folha_va_valor > 0) ? (parseFloat(c.folha_va_valor) || 0) : 0;

            somaVT += vt;
            somaVC += vc;
            somaVR += vr;
            somaVA += va;

            const cargo = c.cargo || '—';
            const depto = c.departamento || '—';

            sheet.addRow({
                colaborador: _recNome(c),
                cargoDepto: `${cargo} / ${depto}`,
                transporte: c.meio_transporte || '—',
                folgasVT: s.folgasVT || 0,
                faltasVT: s.faltasVT || 0,
                valorVT: vt,
                valorVC: vc,
                jantar: s.diasExtra || 0,
                folgasVR: s.folgasVR || 0,
                faltasVR: s.faltasVR || 0,
                valorVR: vr,
                valorVA: va
            });
        });

        const rowTotal = sheet.addRow({
            colaborador: 'TOTAL',
            cargoDepto: '',
            transporte: '',
            folgasVT: '',
            faltasVT: '',
            valorVT: Math.round(somaVT * 100) / 100,
            valorVC: Math.round(somaVC * 100) / 100,
            jantar: '',
            folgasVR: '',
            faltasVR: '',
            valorVR: Math.round(somaVR * 100) / 100,
            valorVA: Math.round(somaVA * 100) / 100
        });
        rowTotal.font = { bold: true };

        sheet.getColumn('valorVT').numFmt = '"R$" #,##0.00';
        sheet.getColumn('valorVC').numFmt = '"R$" #,##0.00';
        sheet.getColumn('valorVR').numFmt = '"R$" #,##0.00';
        sheet.getColumn('valorVA').numFmt = '"R$" #,##0.00';
        
        sheet.getColumn('folgasVT').alignment = { horizontal: 'center' };
        sheet.getColumn('faltasVT').alignment = { horizontal: 'center' };
        sheet.getColumn('jantar').alignment = { horizontal: 'center' };
        sheet.getColumn('folgasVR').alignment = { horizontal: 'center' };
        sheet.getColumn('faltasVR').alignment = { horizontal: 'center' };

        const mes = document.getElementById('rec-mes')?.value || '';
        const ano = document.getElementById('rec-ano')?.value || '';
        const fileName = `Recibos_${mes}_${ano}.xlsx`;

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        saveAs(blob, fileName);
    } catch (err) {
        console.error(err);
        if(typeof mostrarToastErro === 'function') mostrarToastErro('Erro ao exportar Excel.');
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = btnHtml; }
    }
};
window.toggleSelectAllRecibos = function (checked) {
    _recibosFiltrados.forEach(c => {
        if (!_recibosSelecoes[c.id]) return;
        _recibosSelecoes[c.id].selecionado = checked;
        const cb  = document.getElementById(`rec-cb-${c.id}`);  if (cb)  cb.checked = checked;
        const row = document.getElementById(`rec-row-${c.id}`);
        if (row) {
            const { bg, hoverBg } = window._getRowColors(c, _recibosSelecoes[c.id]);
            row.style.background = bg;
            row.onmouseover = () => row.style.background = hoverBg;
            row.onmouseout = () => row.style.background = bg;
        }
    });
    _atualizarContador();
};

// ─── Atualizar dado individual ────────────────────────────────────────────────
let _recibosSaveTimeout = null;
window.atualizarDadosReciboColab = function (id, campo, valor) {
    if (!_recibosSelecoes[id]) return;
    _recibosSelecoes[id][campo] = Math.max(0, parseInt(valor) || 0);
    _recibosSelecoes[id].is_editado = true;
    _recibosSelecoes[id].edited_fields = _recibosSelecoes[id].edited_fields || {};
    _recibosSelecoes[id].edited_fields[campo] = true;
    if (campo === 'diasUteisVT') {
        _recibosSelecoes[id].extrasVT = 0;
        delete _recibosSelecoes[id].edited_fields.extrasVT;
    }
    
    if (window.event && window.event.target) {
        window.event.target.style.color = '#dc2626';
    }

    const c = _recibosAllColabs.find(x => x.id === id);
    if (c) {
        const vrFields = ['folgasVR', 'faltasVR', 'diasExtra', 'diasVR', 'diasTrabalhados'];
        const transpFields = ['diasUteisVT', 'faltasVTN', 'extrasVT', 'faltasVT'];

        if (vrFields.includes(campo)) {
            _recibosSelecoes[id].valVREdit = null;
            const totais = _calcTotaisRecibo(c, _recibosSelecoes[id]);
            const inp = document.getElementById(`inp-valvr-${id}`);
            if (inp) inp.value = totais.totalFinalVR.toFixed(2);
        }
        if (transpFields.includes(campo)) {
            _recibosSelecoes[id].valVTEdit = null;
            const totais = _calcTotaisRecibo(c, _recibosSelecoes[id]);
            const mTransp = (c.meio_transporte || '').toLowerCase();
            if (typeof _isVT === 'function' && _isVT(mTransp)) {
                const inp = document.getElementById(`inp-valvt-${id}`);
                if (inp) inp.value = totais.totalFinalTransp.toFixed(2);
            } else if (typeof _isVC === 'function' && _isVC(mTransp)) {
                const inp = document.getElementById(`inp-valvc-${id}`);
                if (inp) inp.value = totais.totalFinalTransp.toFixed(2);
            }
        }
    }

    window._autoSalvarRecibo(id);
};

window._autoSalvarRecibo = function(id) {
    if (_recibosSaveTimeout) clearTimeout(_recibosSaveTimeout);
    _recibosSaveTimeout = setTimeout(() => {
        const mes = parseInt(document.getElementById('rec-mes')?.value);
        const ano = parseInt(document.getElementById('rec-ano')?.value);
        if(!mes || !ano) return;
        
        const _colabObj = _recibosAllColabs ? _recibosAllColabs.find(x => x.id === id) : null;
        const valorVR = (_colabObj && _colabObj.folha_vr && parseFloat(_colabObj.folha_vr_valor) > 0) ? parseFloat(_colabObj.folha_vr_valor) : (window._recibosValorVR || 35.00);
        const s = _recibosSelecoes[id];
        if (!s) return;
        
        const itensSalvar = [{
            colaborador_id: id,
            dias_trabalhados: s.diasTrabalhados,
            dias_vr: s.diasVR,
            faltas: s.faltas,
            folgas: s.folgas || 0,
            folgas_vt: s.folgasVT || 0,
            faltas_vt: s.faltasVT || 0,
            folgas_vr: s.folgasVR || 0,
            faltas_vr: s.faltasVR || 0,
            dias_extra: s.diasExtra,
            valor_vr: valorVR,
            valor_vt_editado: s.valVTEdit !== undefined ? s.valVTEdit : null,
            valor_vr_editado: s.valVREdit !== undefined ? s.valVREdit : null,
            dias_uteis_vt: s.diasUteisVT || 0,
            faltas_vtn: s.faltasVTN || 0,
            extras_vt: s.extrasVT || 0,
            valor_vt: s.valorVT || 0,
                        edited_fields: s.edited_fields && Object.keys(s.edited_fields).length > 0 ? JSON.stringify(s.edited_fields) : "{}",
            apuracao_diaria: (s.apuracaoDiaria && s.apuracaoDiaria.length > 0) ? JSON.stringify(s.apuracaoDiaria) : null
        }];
        
        const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');
        fetch(`${typeof API_URL !== 'undefined' ? API_URL : '/api'}/recibos/salvar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ mes, ano, itens: itensSalvar })
        }).catch(e => console.warn('Erro ao auto-salvar edição manual:', e));
    }, 800);
};

window.atualizarValorEditado = function(id, campo, valor) {
    if (!_recibosSelecoes[id]) return;
    const v = parseFloat(valor);
    if (!isNaN(v) && valor.trim() !== '') {
        _recibosSelecoes[id][campo] = v;
        _recibosSelecoes[id].is_editado = true;
        _recibosSelecoes[id].edited_fields = _recibosSelecoes[id].edited_fields || {};
        _recibosSelecoes[id].edited_fields[campo] = true;
    } else {
        _recibosSelecoes[id][campo] = null;
        if (_recibosSelecoes[id].edited_fields) {
            delete _recibosSelecoes[id].edited_fields[campo];
        }
        if (window.event && window.event.target) {
            window.event.target.style.color = (campo === 'valVTEdit') ? '#1e3a5f' : '#064e3b';
        }
        // Recalcular para mostrar o valor padrão se o usuário apagar o campo
        const c = _recibosAllColabs.find(x => x.id === id);
        if (c) {
            const totais = _calcTotaisRecibo(c, _recibosSelecoes[id]);
            if (campo === 'valVTEdit') {
                const inp = document.getElementById(`inp-valvt-${id}`);
                if (inp) inp.value = totais.totalFinalTransp.toFixed(2);
            } else {
                const inp = document.getElementById(`inp-valvr-${id}`);
                if (inp) inp.value = totais.totalFinalVR.toFixed(2);
            }
        }
    }
    window._autoSalvarRecibo(id);
};

// ─── Contador de selecionados ─────────────────────────────────────────────────
function _atualizarContador() {
    const n  = _recibosFiltrados.filter(c => _recibosSelecoes[c.id]?.selecionado).length;
    const el = document.getElementById('rec-contador');
    if (!el) return;
    el.textContent = n === 0 ? '0 selecionados' : `${n} colaborador${n>1?'es':''} selecionado${n>1?'s':''}`;
    el.style.color      = n > 0 ? '#2563eb' : '#64748b';
    el.style.fontWeight = n > 0 ? '700' : '500';
}

// ─── Colaboradores mantidos na tela de Recibos, mas ignorados na busca de ponto (RHID) ──
function _ignorarBuscaPontoRecibo(c) {
    if (!c) return false;
    const n = _recNome(c).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    return n.includes('nicolle') && n.includes('mez');
}
if (typeof window !== 'undefined') {
    window._ignorarBuscaPontoRecibo = _ignorarBuscaPontoRecibo;
}

// ─── Buscar VC e VR (RHID) em lote ───────────────────────────────────────────
window._recBuscarVCVR = async function () {
    const selecionadosRaw = _recibosFiltrados.filter(c => _recibosSelecoes[c.id]?.selecionado);
    if (!selecionadosRaw.length) {
        if (typeof Swal !== 'undefined') Swal.fire('Atenção', 'Selecione ao menos um colaborador antes de buscar o ponto.', 'warning');
        return;
    }
    const sels = selecionadosRaw.filter(c => !_ignorarBuscaPontoRecibo(c));
    if (!sels.length) {
        if (typeof Swal !== 'undefined') Swal.fire('Informação', 'A colaboradora selecionada não participa da busca automática de ponto.', 'info');
        return;
    }

    // Verifica se algum colaborador selecionado já tem ponto preenchido (RHID ou edição manual)
    const comPontoJaPreenchido = sels.filter(c => {
        const sel = _recibosSelecoes[c.id];
        return sel && (sel.pontoStatus === 'ok' || sel.pontoStatus === 'erro' || sel.is_editado);
    });

    const comPontoEditado = sels.filter(c => {
        const sel = _recibosSelecoes[c.id];
        return sel && sel.is_editado;
    });

    let manterEditados = false;

    if (comPontoEditado.length > 0) {
        const swalRes = await Swal.fire({
            icon: 'warning',
            title: 'Substituir dados editados?',
            html: `<p style="margin:0 0 0.5rem;color:#374151;">
                       Existem <strong>${comPontoEditado.length}</strong> colaborador(es) com valores de VT/VR alterados manualmente.
                   </p>
                   <p style="margin:0;color:#6b7280;font-size:0.9rem;">
                       Deseja manter essas edições ou apagar e substituir tudo pelo RHID?
                   </p>`,
            showDenyButton: true,
            showCancelButton: true,
            confirmButtonText: '<i class="ph ph-arrow-clockwise"></i> Substituir TODOS',
            denyButtonText: 'Manter editados',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#d97706',
            denyButtonColor: '#059669',
            cancelButtonColor: '#64748b',
        });
        if (swalRes.isDismissed) return;
        if (swalRes.isDenied) manterEditados = true;
    } else if (comPontoJaPreenchido.length > 0) {
        const { isConfirmed } = await Swal.fire({
            icon: 'warning',
            title: 'Dados anteriores serão apagados',
            html: `<p style="margin:0 0 0.5rem;color:#374151;">
                       ${comPontoJaPreenchido.length} colaborador(es) já possuem dados de ponto preenchidos.
                   </p>
                   <p style="margin:0;color:#6b7280;font-size:0.9rem;">
                       Ao continuar, <strong>todos os dados de ponto serão apagados</strong> e substituídos pelos novos dados buscados do RHID.<br>Tem certeza que deseja continuar?
                   </p>`,
            showCancelButton: true,
            confirmButtonText: '<i class="ph ph-arrow-clockwise"></i> Sim, buscar e substituir',
            cancelButtonText: 'Não, cancelar',
            confirmButtonColor: '#d97706',
            cancelButtonColor: '#64748b',
        });
        if (!isConfirmed) return;
    }

    window._recManterEditados = manterEditados;

    const mes   = parseInt(document.getElementById('rec-mes')?.value);
    const ano   = parseInt(document.getElementById('rec-ano')?.value);

    // ── CRÉDITO: mês seguinte (M+1) ──────────────────────────────────
    const creditMes = mes === 12 ? 1  : mes + 1;
    const creditAno = mes === 12 ? ano + 1 : ano;

    // ── JANELA de desconto: 01/M ao último dia de M (mês selecionado completo) ─────
    // Ex: selecionando Maio → desconta faltas de 01/05 a 31/05
    const mesPrev = mes === 1 ? 12 : mes - 1;
    const anoPrev = mes === 1 ? ano - 1 : ano;
    const janelaIni = new Date(ano, mes - 1, 1);      // 01/M
    const janelaFim = new Date(ano, mes, 0);           // último dia de M
    const janelaConfIni = new Date(anoPrev, mesPrev - 1, 26);
    const janelaConfFim = new Date(ano, mes, 0);


    const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');
    const badge = document.getElementById('rec-ponto-badge');
    const btn   = document.getElementById('btn-buscar-vcvr');

    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="ph ph-spinner" style="animation:rec-spin 1s linear infinite;"></i> Buscando...'; }
    if (badge) {
        badge.style.cssText = 'display:inline-flex;align-items:center;gap:5px;font-size:.78rem;font-weight:600;color:#1d4ed8;';
        badge.innerHTML = `<i class="ph ph-spinner" style="animation:rec-spin 1s linear infinite;"></i> Buscando VC/VR ${sels.length} colaborador${sels.length>1?'es':''}...`;
    }

    const feriadosAnoAtual = await _getFeriados(ano);
    const janelaIniStr = `${ano}-${String(mes).padStart(2,'0')}-01`;
    const ultimoDiaMes = new Date(ano, mes, 0).getDate();
    const janelaFimStr = `${ano}-${String(mes).padStart(2,'0')}-${String(ultimoDiaMes).padStart(2,'0')}`;
    const janelaConfIniStr = `${anoPrev}-${String(mesPrev).padStart(2,'0')}-26`;
    const ultimoDiaMesAnt = new Date(anoPrev, mesPrev, 0).getDate();
    const fimMesAntStr = `${anoPrev}-${String(mesPrev).padStart(2,'0')}-${String(ultimoDiaMesAnt).padStart(2,'0')}`;

    let ok = 0, semCadastro = 0, semApuracao = 0, erroApi = 0;
    const errosDetalhes = [];
    const nomesSemCadastro = [];
    const nomesErroApi = [];
    const idsParaSalvar = new Set();

    // Concorrência controlada (4 colaboradores × 2 meses = máx. 8 requisições simultâneas) + retry automático
    const maxConcurrency = 4;
    let i = 0;

    async function _fetchPontoComRetry(cpfLimpo, m, a) {
        const url = `${API_URL}/diretoria/controlid/ponto-colaborador?cpf=${encodeURIComponent(cpfLimpo)}&mes=${m}&ano=${a}`;
        for (let tent = 0; tent < 2; tent++) {
            try {
                const res = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` } });
                if (!res.ok) {
                    if (tent === 0) { await new Promise(r => setTimeout(r, 800)); continue; }
                    return { okHttp: false, data: null, erroApi: `HTTP ${res.status}` };
                }
                const data = await res.json();
                if (data && (data.error || data.apuracaoErro)) {
                    if (tent === 0) { await new Promise(r => setTimeout(r, 800)); continue; }
                    return { okHttp: true, data, erroApi: String(data.error || data.apuracaoErro) };
                }
                return { okHttp: true, data, erroApi: null };
            } catch (err) {
                if (tent === 0) { await new Promise(r => setTimeout(r, 800)); continue; }
                return { okHttp: false, data: null, erroApi: err.message || 'Falha de rede' };
            }
        }
        return { okHttp: false, data: null, erroApi: 'Falha desconhecida' };
    }

    const RHID_ARRAY_FIELDS = ['records','listaDias','lista','itens','dias','data','items','apuracao','result','results'];
    function extrairDiaria(dataRaw) {
        if (!dataRaw || !dataRaw.apuracaoRaw) return [];
        try {
            const p = typeof dataRaw.apuracaoRaw === 'string' ? JSON.parse(dataRaw.apuracaoRaw) : dataRaw.apuracaoRaw;
            if (Array.isArray(p)) return p;
            if (p && typeof p === 'object') {
                for (const field of RHID_ARRAY_FIELDS) {
                    if (Array.isArray(p[field]) && p[field].length > 0) return p[field];
                }
                const k = Object.keys(p).find(key => Array.isArray(p[key]) && p[key].length > 0);
                if (k) return p[k];
                if (p.date || p.dateTimeStr) return [p];
            }
        } catch (e) { console.error('[extrairDiaria] erro:', e.message); }
        return [];
    }

    const worker = async () => {
        while (i < sels.length) {
            const c = sels[i++];
            const _snapshotEditado = (window._recManterEditados && _recibosSelecoes[c.id]?.is_editado)
                ? {
                    diasTrabalhados: _recibosSelecoes[c.id].diasTrabalhados,
                    diasVR:          _recibosSelecoes[c.id].diasVR,
                    faltas:          _recibosSelecoes[c.id].faltas,
                    faltasVR:        _recibosSelecoes[c.id].faltasVR,
                    faltasVT:        _recibosSelecoes[c.id].faltasVT,
                    folgas:          _recibosSelecoes[c.id].folgas,
                    folgasVR:        _recibosSelecoes[c.id].folgasVR,
                    folgasVT:        _recibosSelecoes[c.id].folgasVT,
                    diasExtra:       _recibosSelecoes[c.id].diasExtra,
                    valVTEdit:       _recibosSelecoes[c.id].valVTEdit,
                    valVREdit:       _recibosSelecoes[c.id].valVREdit,
                    edited_fields:   Object.assign({}, _recibosSelecoes[c.id].edited_fields),
                }
                : null;

            const cpf = (c.cpf || '').replace(/\D/g, '');
            if (!cpf || cpf.length < 8) {
                _recibosSelecoes[c.id].pontoStatus = 'erro';
                semCadastro++;
                nomesSemCadastro.push(_recNome(c));
                errosDetalhes.push(`${_recNome(c)}: CPF inválido ou ausente`);
                continue;
            }

            try {
                const admissaoIso = c.data_admissao ? String(c.data_admissao).substring(0, 10) : null;
                const precisaMesAnt = !admissaoIso || admissaoIso <= fimMesAntStr;

                const [r1, r2] = await Promise.all([
                    _fetchPontoComRetry(cpf, mes, ano),
                    precisaMesAnt ? _fetchPontoComRetry(cpf, mesPrev, anoPrev) : Promise.resolve({ okHttp: true, data: { encontrado: false, apuracaoRaw: [] }, erroApi: null })
                ]);

                // ── Proteção contra erro silencioso do RHID: nunca gravar zeros quando a API falhar ──
                if (r1.erroApi || (precisaMesAnt && r2.erroApi)) {
                    const msgErro = r1.erroApi || r2.erroApi;
                    _recibosSelecoes[c.id].pontoStatus = 'erro';
                    erroApi++;
                    nomesErroApi.push(_recNome(c));
                    errosDetalhes.push(`${_recNome(c)}: erro RHID (${msgErro})`);
                    continue;
                }

                const data1 = r1.data;
                const data2 = r2.data;
                const diaria1 = extrairDiaria(data1);
                const diaria2 = extrairDiaria(data2);

                // Deduplicar por dia ISO e ordenar cronologicamente na janela 26/M-1 -> fim/M
                const mapaDias = new Map();
                [...diaria2, ...diaria1].forEach(d => {
                    const parsed = _parseDataDiaRecibo(d);
                    if (!parsed) return;
                    if (parsed.diaStr < janelaConfIniStr || parsed.diaStr > janelaFimStr) return;
                    if (admissaoIso && parsed.diaStr < admissaoIso) return;
                    mapaDias.set(parsed.diaStr, d);
                });
                const apuracaoParaCartao = Array.from(mapaDias.entries())
                    .sort((a, b) => a[0].localeCompare(b[0]))
                    .map(entry => entry[1]);

                const deptLow = (c.departamento || '').toLowerCase();
                const cargoLow = (c.cargo || '').toLowerCase();
                const nomeLow = _recNome(c).toLowerCase();
                const isCargoSupervisao = deptLow.includes('supervis') || cargoLow.includes('supervis')
                    || cargoLow.includes('sup.') || cargoLow.startsWith('sup ') || nomeLow.includes('thais ricci vaz');
                const temBatidaReal = apuracaoParaCartao.some(d => _getMinutosTrabalhadosDiaRecibo(d) > 0 || _filtrarMarcacoesReaisRecibo(d).length > 0);
                const isSupervisaoSemPonto = isCargoSupervisao && !temBatidaReal;

                const encontrado = Boolean(data1?.encontrado || data2?.encontrado || apuracaoParaCartao.length > 0);

                if (!encontrado && !isSupervisaoSemPonto) {
                    // Colaborador comum não encontrado / sem apuração no RHID -> sinaliza erro amarelo e não grava zeros
                    _recibosSelecoes[c.id].pontoStatus = 'erro';
                    if (data1?.aviso && String(data1.aviso).toLowerCase().includes('cpf')) {
                        semCadastro++;
                        nomesSemCadastro.push(_recNome(c));
                        errosDetalhes.push(`${_recNome(c)}: não encontrado no RHID`);
                    } else {
                        semApuracao++;
                        errosDetalhes.push(`${_recNome(c)}: sem apuração no período selecionado`);
                    }
                    continue;
                }

                // ── Contagem unificada (01/M a fim/M) usando a mesma regra da Conferência ──
                const resumo = _recalcularResumoVRVCDeApuracao(c, apuracaoParaCartao, ano, mes, feriadosAnoAtual);

                const isIntermitente = (c.tipo_contrato || '').toLowerCase().includes('intermitente');
                let diasCredito;
                if (isIntermitente) {
                    diasCredito = apuracaoParaCartao.filter(d => {
                        const parsed = _parseDataDiaRecibo(d);
                        if (!parsed || parsed.diaStr < janelaIniStr || parsed.diaStr > janelaFimStr) return false;
                        return _getMinutosTrabalhadosDiaRecibo(d) > 0;
                    }).length;
                } else {
                    diasCredito = await _calcularDiasEscala(c, creditAno, creditMes);
                }

                const s = _recibosSelecoes[c.id];
                s.diasTrabalhados = diasCredito;
                s.diasVR          = apuracaoParaCartao.length > 0 ? resumo.diasVR : diasCredito;
                s.folgas          = resumo.folgas;
                s.folgasVR        = resumo.folgasVR;
                s.faltasVR        = resumo.faltasVR;
                s.folgasVT        = resumo.folgasVT;
                s.faltasVT        = resumo.faltasVT;
                s.faltas          = resumo.faltas;
                s.diasExtra       = resumo.diasExtra;
                s.isAutoSupervisao = isSupervisaoSemPonto;

                if (apuracaoParaCartao.length > 0) {
                    s.apuracaoDiaria = apuracaoParaCartao;
                }

                if (window._isColabFerias(c, ano, mes)) {
                    s.faltas = 0;
                    s.faltasVR = 0;
                }

                s.pontoStatus = 'ok';
                ok++;
                idsParaSalvar.add(c.id);

                // Manter editados: preserva edições manuais, mas recalcula Jantar (diasExtra) salvo se o próprio Jantar foi editado manualmente
                if (_snapshotEditado) {
                    const _novaApuracao = s.apuracaoDiaria;
                    const _novoJantar   = s.diasExtra;
                    Object.assign(s, _snapshotEditado);
                    s.apuracaoDiaria = _novaApuracao;
                    if (!_snapshotEditado.edited_fields || !_snapshotEditado.edited_fields.diasExtra) {
                        s.diasExtra = _novoJantar;
                    }
                    s.is_editado = true;
                } else {
                    s.is_editado = false;
                    s.edited_fields = {};
                    s.valVTEdit = null;
                    s.valVREdit = null;
                }
            } catch (ex) {
                _recibosSelecoes[c.id].pontoStatus = 'erro';
                erroApi++;
                nomesErroApi.push(_recNome(c));
                errosDetalhes.push(`${_recNome(c)}: ${ex.message}`);
            }
        }
    };

    const workers = Array.from({ length: maxConcurrency }).map(() => worker());
    await Promise.all(workers);

    // ── Consolidação pós-busca (roda DEPOIS dos workers, corrigindo supervisores sem ponto) ──
    for (const c of sels) {
        const s = _recibosSelecoes[c.id];
        if (!s || !idsParaSalvar.has(c.id)) continue;
        if (window._isSupervisao(c)) {
            if (!s.diasTrabalhados) {
                const diasEscala = await _calcularDiasEscala(c, creditAno, creditMes);
                s.diasTrabalhados = diasEscala;
                s.diasVR = diasEscala;
            }
            s.faltas = 0;
            s.faltasVT = 0;
            s.faltasVR = 0;
        }
    }

    _renderTabela();

    // Salvar apuração automaticamente no backend APENAS dos colaboradores importados com sucesso
    try {
        const colabsSalvar = sels.filter(c => idsParaSalvar.has(c.id));
        if (colabsSalvar.length > 0) {
            const itensSalvar = colabsSalvar.map(c => ({
                colaborador_id: c.id,
                dias_trabalhados: _recibosSelecoes[c.id].diasTrabalhados,
                dias_vr: _recibosSelecoes[c.id].diasVR,
                faltas: _recibosSelecoes[c.id].faltas,
                folgas: _recibosSelecoes[c.id].folgas || 0,
                folgas_vt: _recibosSelecoes[c.id].folgasVT || 0,
                faltas_vt: _recibosSelecoes[c.id].faltasVT || 0,
                folgas_vr: _recibosSelecoes[c.id].folgasVR || 0,
                faltas_vr: _recibosSelecoes[c.id].faltasVR || 0,
                dias_extra: _recibosSelecoes[c.id].diasExtra,
                valor_vr: (c.folha_vr && parseFloat(c.folha_vr_valor) > 0) ? parseFloat(c.folha_vr_valor) : (window._recibosValorVR || 35.00),
                dias_uteis_vt: _recibosSelecoes[c.id].diasUteisVT || 0,
                faltas_vtn: _recibosSelecoes[c.id].faltasVTN || 0,
                extras_vt: _recibosSelecoes[c.id].extrasVT || 0,
                valor_vt: _recibosSelecoes[c.id].valorVT || 0,
                apuracao_diaria: (_recibosSelecoes[c.id].apuracaoDiaria && _recibosSelecoes[c.id].apuracaoDiaria.length > 0) ? JSON.stringify(_recibosSelecoes[c.id].apuracaoDiaria) : null,
                valor_vr_editado: _recibosSelecoes[c.id].valVREdit !== undefined ? _recibosSelecoes[c.id].valVREdit : null,
                valor_vt_editado: _recibosSelecoes[c.id].valVTEdit !== undefined ? _recibosSelecoes[c.id].valVTEdit : null,
                edited_fields: _recibosSelecoes[c.id].edited_fields && Object.keys(_recibosSelecoes[c.id].edited_fields).length > 0 ? JSON.stringify(_recibosSelecoes[c.id].edited_fields) : "{}"
            }));
            fetch(`${API_URL}/recibos/salvar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ mes, ano, itens: itensSalvar })
            }).catch(e => console.warn('Erro ao auto-salvar histórico após busca do ponto:', e));
        }
    } catch (e) {
        console.warn('Erro preparatorio ao auto-salvar:', e);
    }

    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ph ph-fingerprint"></i> Buscar VC e VR'; }

    // Badge de resultado
    if (badge) {
        const partes = [];
        if (ok         > 0) partes.push(`<span style="color:#059669;"><i class="ph ph-check-circle"></i> ${ok} importado${ok>1?'s':''}</span>`);
        if (semApuracao> 0) partes.push(`<span style="color:#f59e0b;"><i class="ph ph-warning"></i> ${semApuracao} sem apuração</span>`);
        if (semCadastro> 0) partes.push(`<span style="color:#f59e0b;" title="${nomesSemCadastro.join('&#10;')}"><i class="ph ph-user-minus"></i> ${semCadastro} sem cadastro RHID</span>`);
        if (erroApi    > 0) partes.push(`<span style="color:#ef4444;" title="${nomesErroApi.join('&#10;')}"><i class="ph ph-x-circle"></i> ${erroApi} erro API</span>`);
        badge.innerHTML = partes.join(' &nbsp; ');
    }

    // Mostrar detalhes dos erros se houver
    if (errosDetalhes.length > 0 && typeof Swal !== 'undefined') {
        // Escapa texto para evitar renderização de HTML nos erros
        const esc = (s) => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

        // Se TODOS falharam com erro de API — provavelmente RHID fora do ar
        const totalFalha = erroApi + semCadastro + semApuracao;
        const todosFalharam = (totalFalha === sels.length && ok === 0);

        if (todosFalharam) {
            // Primeira mensagem de erro para diagnose
            const primeiroErro = errosDetalhes[0] || '';
            const erroLimpo = esc(primeiroErro).substring(0, 300);
            Swal.fire({
                title: '⚠️ RHID Indisponível',
                html: `
                  <div style="font-size:.9rem;text-align:left;line-height:1.7;">
                    <p style="margin-bottom:.75rem;">Não foi possível consultar o ponto de <strong>${sels.length} colaborador${sels.length>1?'es':''}</strong>.<br>
                    O sistema de ponto (RHID / Control ID) retornou erro.</p>
                    <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:6px;padding:.6rem .85rem;font-size:.8rem;color:#b91c1c;margin-bottom:.85rem;">
                      <strong>Detalhe:</strong> ${erroLimpo}
                    </div>
                    <p style="font-size:.82rem;color:#64748b;">O que fazer:</p>
                    <ul style="font-size:.82rem;color:#475569;padding-left:1.2rem;">
                      <li>Verifique se as credenciais RHID estão corretas (menu Admin › Control ID)</li>
                      <li>Confirme se o sistema de ponto está online</li>
                      <li>Preencha os dias manualmente na tabela</li>
                    </ul>
                  </div>`,
                icon: 'error',
                confirmButtonText: 'Entendido'
            });
        } else {
            // Falha parcial — mostra lista de erros individuais (sem HTML)
            const listHtml = errosDetalhes.slice(0, 8).map(e => `• ${esc(e)}`).join('<br>');
            const extra = errosDetalhes.length > 8 ? `<br><i style="color:#94a3b8;">...e mais ${errosDetalhes.length - 8}</i>` : '';
            Swal.fire({
                title: 'Resultado do Ponto',
                html: `<div style="font-size:.85rem;text-align:left;max-height:280px;overflow-y:auto;line-height:1.6;">${listHtml}${extra}</div>`,
                icon: erroApi > 0 ? 'warning' : 'info',
                confirmButtonText: 'OK'
            });
        }
    }

    // ── Registrar log de busca de ponto ──────────────────────────────────
    const _nomesBuscados = sels
        .filter(c => _recibosSelecoes[c.id]?.pontoStatus === 'ok')
        .map(c => _recNome(c));
    _recLog_registrar('ponto', mes, ano, _nomesBuscados);
    _recLog_renderizarPainel();
};

// ─── Helper: determinar se um dia é folga para VT (replica getFolga do backend) ──
function _vtIsFolga(c, dateStr) {
    const escalaStr = (c.escala_tipo || '').toLowerCase();
    const d = new Date(dateStr + 'T12:00:00');
    if (isNaN(d)) return false;
    const dow = d.getDay(); // 0=Dom, 1=Seg, ..., 6=Sáb

    // 12×36: ciclo alternado dia trabalha/dia folga
    if (escalaStr.includes('12x36')) {
        if (c.escala_ciclo_inicio) {
            const rawCiclo = String(c.escala_ciclo_inicio).trim();
            const isoCiclo = rawCiclo.includes('/') ? rawCiclo.split('/').reverse().join('-') : rawCiclo.substring(0, 10);
            const ciclo = new Date(isoCiclo + 'T12:00:00');
            const diffDias = Math.round((d - ciclo) / 86400000);
            return ((diffDias % 2) + 2) % 2 === 1; // par=trabalha, ímpar=folga
        }
        return false;
    }

    // Parse escala_folgas (JSON array ou CSV)
    let folgasExplicitas = [];
    const DIA_MAP = { dom:0, domingo:0, seg:1, segunda:1, ter:2, 'terça':2, terca:2,
                      qua:3, quarta:3, qui:4, quinta:4, sex:5, sexta:5,
                      'sáb':6, sab:6, sabado:6, 'sábado':6 };
    try {
        const parsed = JSON.parse(c.escala_folgas || '[]');
        folgasExplicitas = (Array.isArray(parsed) ? parsed : [parsed])
            .map(f => String(f).trim().toLowerCase());
    } catch(e) {
        folgasExplicitas = (c.escala_folgas || '').split(/[,;]+/)
            .map(f => f.trim().toLowerCase()).filter(Boolean);
    }
    const folgasDow = folgasExplicitas.map(f => DIA_MAP[f]).filter(v => v !== undefined);

    // Sábados alternados
    if (escalaStr.includes('sab_alternado') || escalaStr.includes('sabado_alternado')) {
        if (dow === 0) return true; // Dom sempre folga
        if (dow === 6 && c.escala_ciclo_inicio) {
            const sabRef = new Date(c.escala_ciclo_inicio + 'T12:00:00');
            const diffSem = Math.round((d - sabRef) / (86400000 * 7));
            if (diffSem < 0) return false;
            return diffSem % 2 === 1; // alternado
        }
        return false;
    }

    // Folgas explícitas do cadastro
    if (escalaStr.includes('uma_folga') || escalaStr.includes('duas_folgas') ||
        escalaStr.includes('escala_uma') || escalaStr.includes('escala_duas')) {
        if (folgasDow.length > 0) return folgasDow.includes(dow);
    }

    // Tipos padrão
    if (escalaStr.includes('seg_sexta') || escalaStr.includes('5x2') || escalaStr.includes('5 x 2')) {
        return dow === 0 || dow === 6;
    }
    if (escalaStr.includes('6x1') || escalaStr.includes('6 x 1') || escalaStr.includes('seg_sab') || escalaStr.includes('seg_sabado')) {
        return dow === 0;
    }

    // Folgas explícitas como fallback
    if (folgasDow.length > 0) return folgasDow.includes(dow);

    return dow === 0; // padrão: só domingo é folga
}

// ─── Buscar VT em lote (janela 26→25, baseado na escala) ─────────────────────
window._recBuscarVT = async function () {
    const selecionadosRaw = _recibosFiltrados.filter(c => _recibosSelecoes[c.id]?.selecionado && window._isVT((c.meio_transporte||'').toLowerCase()));
    if (!selecionadosRaw.length) {
        if (typeof Swal !== 'undefined') Swal.fire('Atenção', 'Nenhum colaborador VT selecionado para buscar.', 'warning');
        return;
    }
    const sels = selecionadosRaw.filter(c => !_ignorarBuscaPontoRecibo(c));
    if (!sels.length) {
        if (typeof Swal !== 'undefined') Swal.fire('Informação', 'A colaboradora selecionada não participa da busca automática de ponto.', 'info');
        return;
    }

    // Confirm se já tem dados VT
    const comVTPreenchido = sels.filter(c => {
        const sel = _recibosSelecoes[c.id];
        return sel && (sel.vtStatus === 'ok' || (sel.diasUteisVT > 0));
    });

    let manterEditadosVT = false;
    if (comVTPreenchido.length > 0) {
        const swalRes = await Swal.fire({
            icon: 'warning',
            title: 'Substituir dados de VT?',
            html: `<p style="margin:0 0 0.5rem;color:#374151;">
                       <strong>${comVTPreenchido.length}</strong> colaborador(es) já possuem dados de VT preenchidos.
                   </p>
                   <p style="margin:0;color:#6b7280;font-size:0.9rem;">
                       Deseja manter as edições manuais ou substituir tudo pelo cálculo da escala?
                   </p>`,
            showDenyButton: true,
            showCancelButton: true,
            confirmButtonText: '<i class="ph ph-arrow-clockwise"></i> Substituir TODOS',
            denyButtonText: 'Manter editados',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#be185d',
            denyButtonColor: '#059669',
            cancelButtonColor: '#64748b',
        });
        if (swalRes.isDismissed) return;
        if (swalRes.isDenied) manterEditadosVT = true;
    }

    const mes = parseInt(document.getElementById('rec-mes')?.value);
    const ano = parseInt(document.getElementById('rec-ano')?.value);
    const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');

    // Janela VT: dia 26 do mês anterior → dia 25 do mês selecionado
    const mesPrevVT = mes === 1 ? 12 : mes - 1;
    const anoPrevVT = mes === 1 ? ano - 1 : ano;
    const janelaVTIni = new Date(anoPrevVT, mesPrevVT - 1, 26, 0, 0, 0);
    const janelaVTFim = new Date(ano, mes - 1, 25, 23, 59, 59);

    const btnVT  = document.getElementById('btn-buscar-vt');
    const badgeVT = document.getElementById('rec-vt-badge');

    if (btnVT)  { btnVT.disabled = true; btnVT.innerHTML = '<i class="ph ph-spinner" style="animation:rec-spin 1s linear infinite;"></i> Calculando VT...'; }
    if (badgeVT) {
        badgeVT.style.cssText = 'display:inline-flex;align-items:center;gap:5px;font-size:.78rem;font-weight:600;color:#be185d;';
        badgeVT.innerHTML = `<i class="ph ph-spinner" style="animation:rec-spin 1s linear infinite;"></i> Buscando VT ${sels.length} colaborador${sels.length>1?'es':''}...`;
    }

    let okVT = 0, erroVT = 0;
    const maxConcVT = 4;
    let iVT = 0;
    const nomesVTBuscados = [];

    const janelaConfIniVT = `${anoPrevVT}-${String(mesPrevVT).padStart(2,'0')}-26`;
    const ultimoDiaMesVT = new Date(ano, mes, 0).getDate();
    const janelaConfFimVT = `${ano}-${String(mes).padStart(2,'0')}-${String(ultimoDiaMesVT).padStart(2,'0')}`;
    const ultimoDiaMesAntVT = new Date(anoPrevVT, mesPrevVT, 0).getDate();
    const fimMesAntStrVT = `${anoPrevVT}-${String(mesPrevVT).padStart(2,'0')}-${String(ultimoDiaMesAntVT).padStart(2,'0')}`;

    async function _fetchVTComRetry(cpfLimpo, m, a) {
        const url = `${API_URL}/diretoria/controlid/ponto-colaborador?cpf=${encodeURIComponent(cpfLimpo)}&mes=${m}&ano=${a}`;
        for (let tent = 0; tent < 2; tent++) {
            try {
                const res = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` } });
                if (!res.ok) {
                    if (tent === 0) { await new Promise(r => setTimeout(r, 800)); continue; }
                    return { okHttp: false, data: null, erroApi: `HTTP ${res.status}` };
                }
                const data = await res.json();
                if (data && (data.error || data.apuracaoErro)) {
                    if (tent === 0) { await new Promise(r => setTimeout(r, 800)); continue; }
                    return { okHttp: true, data, erroApi: String(data.error || data.apuracaoErro) };
                }
                return { okHttp: true, data, erroApi: null };
            } catch (err) {
                if (tent === 0) { await new Promise(r => setTimeout(r, 800)); continue; }
                return { okHttp: false, data: null, erroApi: err.message || 'Falha de rede' };
            }
        }
        return { okHttp: false, data: null, erroApi: 'Falha desconhecida' };
    }

    const workerVT = async () => {
        while (iVT < sels.length) {
            const c = sels[iVT++];
            const s = _recibosSelecoes[c.id];
            if (!s) continue;

            // Manter editados VT: salva snapshot antes de buscar o ponto
            const _snapshotVT = (manterEditadosVT && s.edited_fields &&
                (s.edited_fields.diasUteisVT || s.edited_fields.faltasVTN || s.edited_fields.extrasVT))
                ? {
                    diasUteisVT:  s.diasUteisVT,
                    faltasVTN:    s.faltasVTN,
                    extrasVT:     s.extrasVT,
                    valorVT:      s.valorVT,
                    valVTEdit:    s.valVTEdit,
                    edited_fields: Object.assign({}, s.edited_fields),
                }
                : null;

            const cpf = (c.cpf || '').replace(/\D/g, '');
            if (!cpf || cpf.length < 8) {
                s.vtStatus = 'erro';
                erroVT++;
                continue;
            }

            try {
                const admissaoIso = c.data_admissao ? String(c.data_admissao).substring(0, 10) : null;
                const precisaMesAnt = !admissaoIso || admissaoIso <= fimMesAntStrVT;

                // Buscar ponto dos dois meses que compõem a janela 26→25
                const [rMes, rMesAnt] = await Promise.all([
                    _fetchVTComRetry(cpf, mes, ano),
                    precisaMesAnt ? _fetchVTComRetry(cpf, mesPrevVT, anoPrevVT) : Promise.resolve({ okHttp: true, data: { encontrado: false, apuracaoRaw: [] }, erroApi: null })
                ]);

                if (rMes.erroApi || (precisaMesAnt && rMesAnt.erroApi)) {
                    s.vtStatus = 'erro';
                    erroVT++;
                    continue;
                }

                const dataMes    = rMes.data;
                const dataMesAnt = rMesAnt.data;

                const extrair = (dataRaw) => {
                    if (!dataRaw || !dataRaw.apuracaoRaw) return [];
                    try {
                        let p = typeof dataRaw.apuracaoRaw === 'string' ? JSON.parse(dataRaw.apuracaoRaw) : dataRaw.apuracaoRaw;
                        if (Array.isArray(p)) return p;
                        if (p && typeof p === 'object') {
                            const arrKeys = ['records','listaDias','lista','itens','dias','data','items','apuracao','result','results'];
                            for (const k of arrKeys) if (Array.isArray(p[k])) return p[k];
                            const firstArr = Object.keys(p).find(k => Array.isArray(p[k]));
                            if (firstArr) return p[firstArr];
                            if (p.date || p.dateTimeStr) return [p];
                        }
                    } catch(e) { }
                    return [];
                };

                const diasMes    = extrair(dataMes);
                const diasMesAnt = extrair(dataMesAnt);
                const mapaTodos  = new Map();
                [...diasMesAnt, ...diasMes].forEach(d => {
                    const parsed = _parseDataDiaRecibo(d);
                    if (!parsed) return;
                    mapaTodos.set(parsed.diaStr, d);
                });
                const todosDias = Array.from(mapaTodos.entries())
                    .sort((a, b) => a[0].localeCompare(b[0]))
                    .map(e => e[1]);

                let diasUteisVT = 0;
                let faltasVTN   = 0;
                let extrasVT    = 0;
                
                const admissaoColab = c.data_admissao ? new Date(c.data_admissao + 'T00:00:00') : null;
                const janelaVTIniStr = `${anoPrevVT}-${String(mesPrevVT).padStart(2,'0')}-26`;
                const janelaVTFimStr = `${ano}-${String(mes).padStart(2,'0')}-25`;

                todosDias.forEach(d => {
                    const parsed = _parseDataDiaRecibo(d);
                    if (!parsed) return;
                    const dateStr = parsed.diaStr;
                    if (dateStr < janelaVTIniStr || dateStr > janelaVTFimStr) return;
                    if (admissaoIso && dateStr < admissaoIso) return;

                    const statusRHID = (d.status || d.situacao || d.tipo || '').toString().toLowerCase();
                    const semHor = ((d.idHorarioContratual||0)===0 && (d.strHorarioContratualSimples||'').trim()==='');
                    const isFolgaRaw = semHor || statusRHID.includes('folg') || statusRHID.includes('dsr') ||
                                    statusRHID.includes('feriado') || statusRHID.includes('f.c.') ||
                                    d.folga === true || d.isHoliday === true || d.isHoliday === 1;
                    const isFolga = isFolgaRaw;

                    const horasTrab = _getMinutosTrabalhadosDiaRecibo(d);
                    const manualExterno = (window._pontoTipoOverride || {})[String(c.id) + '_' + dateStr] === 'externo';
                    const trabalhou = horasTrab > 0 || manualExterno;
                    
                    // Se não trabalhou num dia útil (mesmo que atestado), é falta pro VT (não usou o passe)
                    const isFalta = !isFolga && !trabalhou;

                    if (!isFolga) {
                        diasUteisVT++;
                        if (isFalta) faltasVTN++;
                    } else if (isFolga && trabalhou) {
                        extrasVT++;
                    }
                });

                // Se não veio nenhum dado do RHID, usar cálculo de escala puro apenas se for supervisão sem ponto
                if (todosDias.length === 0) {
                    if (!window._isSupervisao(c)) {
                        s.vtStatus = 'erro';
                        erroVT++;
                        continue;
                    }
                    const dt = new Date(janelaVTIni);
                    while (dt <= janelaVTFim) {
                        if (!admissaoColab || dt >= admissaoColab) {
                            const dateStr = dt.toISOString().split('T')[0];
                            if (!_vtIsFolga(c, dateStr)) diasUteisVT++;
                        }
                        dt.setDate(dt.getDate() + 1);
                    }
                    faltasVTN = 0;
                    extrasVT  = 0;
                }

                const diasTotaisVT = diasUteisVT + extrasVT;
                const tarifaDiaria = (parseFloat(c.valor_transporte) || 0) * 2;
                const valorVT = Math.max(0, (diasTotaisVT - faltasVTN)) * tarifaDiaria;

                s.diasUteisVT = diasTotaisVT;
                s.faltasVTN   = faltasVTN;
                s.extrasVT    = 0;
                s.valorVT     = valorVT;
                s.vtStatus    = 'ok';
                s.valVTEdit   = null;
                if (s.edited_fields) {
                    delete s.edited_fields.diasUteisVT;
                    delete s.edited_fields.faltasVTN;
                    delete s.edited_fields.extrasVT;
                    delete s.edited_fields.valorVT;
                }
                okVT++;
                nomesVTBuscados.push(_recNome(c));

                // Preservar a conferência completa (26/M-1 até fim/M), NUNCA truncando no dia 25/M
                if (todosDias.length > 0) {
                    const diasJanelaCompleta = todosDias.filter(d => {
                        const parsed = _parseDataDiaRecibo(d);
                        if (!parsed) return false;
                        if (admissaoIso && parsed.diaStr < admissaoIso) return false;
                        return parsed.diaStr >= janelaConfIniVT && parsed.diaStr <= janelaConfFimVT;
                    });
                    if (diasJanelaCompleta.length > 0) {
                        s.apuracaoDiaria = diasJanelaCompleta;
                    }
                }

                // Manter editados VT: restaurar campos da tabela VT — ponto já foi atualizado
                if (_snapshotVT) Object.assign(s, _snapshotVT);

                const itensSalvar = [{
                    colaborador_id: c.id,
                    dias_trabalhados: s.diasTrabalhados,
                    dias_vr: s.diasVR,
                    faltas: s.faltas,
                    folgas: s.folgas || 0,
                    folgas_vt: s.folgasVT || 0,
                    faltas_vt: s.faltasVT || 0,
                    folgas_vr: s.folgasVR || 0,
                    faltas_vr: s.faltasVR || 0,
                    dias_extra: s.diasExtra,
                    valor_vr: (c.folha_vr && parseFloat(c.folha_vr_valor) > 0) ? parseFloat(c.folha_vr_valor) : (window._recibosValorVR || 35.00),
                    apuracao_diaria: (s.apuracaoDiaria && s.apuracaoDiaria.length > 0) ? JSON.stringify(s.apuracaoDiaria) : null,
                    dias_uteis_vt: s.diasUteisVT,
                    faltas_vtn: s.faltasVTN,
                    extras_vt: s.extrasVT,
                    valor_vt: s.valorVT,
                    valor_vt_editado: s.valVTEdit !== undefined ? s.valVTEdit : null,
                    valor_vr_editado: s.valVREdit !== undefined ? s.valVREdit : null,
                    edited_fields: s.edited_fields && Object.keys(s.edited_fields).length > 0 ? JSON.stringify(s.edited_fields) : "{}"
                }];
                fetch(`${API_URL}/recibos/salvar`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ mes, ano, itens: itensSalvar })
                }).catch(()=>{});

            } catch(e) {
                console.warn('Erro ao buscar VT para', c.nome_completo, e);
                s.vtStatus = 'erro';
                erroVT++;
            }
        }
    };

    await Promise.all(Array.from({ length: maxConcVT }, workerVT));
    _renderTabela();

    if (btnVT)  { btnVT.disabled = false; btnVT.innerHTML = '<i class="ph ph-bus"></i> Buscar VT'; }
    if (badgeVT) {
        const partes = [];
        if (okVT   > 0) partes.push(`<span style="color:#be185d;"><i class="ph ph-check-circle"></i> ${okVT} VT calculado${okVT>1?'s':''}</span>`);
        if (erroVT > 0) partes.push(`<span style="color:#f59e0b;"><i class="ph ph-warning"></i> ${erroVT} erro/sem dados</span>`);
        badgeVT.style.cssText = 'display:inline-flex;align-items:center;gap:5px;font-size:.78rem;font-weight:600;';
        badgeVT.innerHTML = partes.join(' &nbsp; ');
    }
    
    if (mes && ano && nomesVTBuscados.length > 0) {
        _recLog_registrar('vt', mes, ano, nomesVTBuscados);
        _recLog_renderizarPainel();
    }
};

// ─── Geração em massa ─────────────────────────────────────────────────────────
window.gerarRecibosEmMassa = async function () {
    const sels = _recibosFiltrados.filter(c => _recibosSelecoes[c.id]?.selecionado);
    if (!sels.length) {
        if (typeof Swal !== 'undefined') Swal.fire('Atenção', 'Selecione ao menos um colaborador para gerar os recibos.', 'warning');
        return;
    }

    const mes     = parseInt(document.getElementById('rec-mes')?.value);
    const ano     = parseInt(document.getElementById('rec-ano')?.value);
    const valorVR = window._recibosValorVR || 35.00;
    const mesNome = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'][mes-1];

    // Aviso se algum selecionado tem dias = 0 e ponto não buscado
    const semDados = sels.filter(c => {
        const s = _recibosSelecoes[c.id];
        return s && s.diasTrabalhados === 0 && s.pontoStatus === null;
    });
    if (semDados.length > 0 && typeof Swal !== 'undefined') {
        const r = await Swal.fire({
            title: 'Atenção: Dias zerados',
            html: `<span style="font-size:.9rem;">${semDados.length} colaborador${semDados.length>1?'es estão':'está'} com <b>0 dias trabalhados</b> e sem ponto buscado.<br>Deseja continuar mesmo assim?</span>`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Continuar',
            cancelButtonText: 'Cancelar'
        });
        if (!r.isConfirmed) return;
    }

    const btn = document.getElementById('btn-gerar-massa');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="ph ph-spinner" style="animation:rec-spin 1s linear infinite;"></i> Gerando...'; }

    const logo = await _recGetLogo();

    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ph ph-printer"></i> Gerar Recibos Selecionados'; }

    const btnAnexar = document.getElementById('btn-anexar-massa');
    if (btnAnexar) btnAnexar.style.display = 'flex'; // Exibe o botão de anexar

    // Filtrar intermitentes com valor total zero — eles não recebem recibos
    const selsValidos = sels.filter(c => {
        if (_isIntermitenteZerado(c, _recibosSelecoes[c.id])) {
            console.info(`[Recibos] Intermitente ${_recNome(c)} ignorado — valor R$ 0,00.`);
            return false;
        }
        return true;
    });
    if (!selsValidos.length) {
        if (typeof Swal !== 'undefined') Swal.fire('Atenção', 'Todos os colaboradores selecionados são intermitentes com valor R$ 0,00 e não receberão recibos.', 'info');
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ph ph-printer"></i> Gerar Recibos Selecionados'; }
        return;
    }
    let corpo = '';
    selsValidos.forEach((c, idx) => {
        if (idx > 0) corpo += '<div class="pb"></div>';
        const s = _recibosSelecoes[c.id] || { diasTrabalhados: 0, diasVR: 0, faltas: 0, folgas: 0, diasExtra: 0 };
        const m = (c.meio_transporte||'').toLowerCase();

        // VR — sempre para todos
        const _vrColab = (c.folha_vr && c.folha_vr_valor > 0) ? c.folha_vr_valor : valorVR;
        corpo += _buildReciboBlock('VR', c, s, mes, mesNome, ano, _vrColab, logo);

        // VT ou VC — conforme meio_transporte cadastrado
        if (_isVT(m)) { corpo += '<div class="pb"></div>' + _buildReciboBlock('VT', c, s, mes, mesNome, ano, _vrColab, logo); }
        if (_isVC(m)) { corpo += '<div class="pb"></div>' + _buildReciboBlock('VC', c, s, mes, mesNome, ano, _vrColab, logo); }
    });

    const fullHtml = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">
<title>Recibos — ${mesNome}/${ano}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;}
  body{font-family:Arial,Helvetica,sans-serif;font-size:12px;background:#fff;color:#111;}
  .bar{display:flex;}
  .pb{page-break-before:always;}
  .via{page-break-inside:avoid;}
  @media print{.bar{display:none!important;}}
</style>
</head><body>
<div class="bar" style="background:#1e3a5f;color:#fff;padding:10px 24px;align-items:center;justify-content:space-between;gap:12px;position:sticky;top:0;z-index:999;flex-wrap:wrap;">
  <span style="font-weight:700;font-size:.95rem;">Recibos de Benefícios — ${mesNome}/${ano} · ${selsValidos.length} colaborador${selsValidos.length>1?'es':''}</span>
  <button onclick="window.print()" style="background:#fff;color:#1e3a5f;border:none;padding:8px 24px;border-radius:6px;font-weight:700;cursor:pointer;font-size:.93rem;">🖨 Imprimir / Salvar PDF</button>
</div>
${corpo}
</body></html>`;

    const win = window.open('', '_blank', 'width=920,height=840');
    if (!win) { if (typeof Swal !== 'undefined') Swal.fire('Pop-up bloqueado', 'Habilite pop-ups no navegador para gerar os recibos.', 'warning'); return; }
    win.document.write(fullHtml);
    win.document.close();

    // ── Registrar log de geração de recibos ──────────────────────────────
    _recLog_registrar('recibos', mes, ano, selsValidos.map(c => _recNome(c)));
    _recLog_renderizarPainel();
};


window.carregarHistoricoRecibos = async function () {
    const mes = document.getElementById('rec-mes')?.value;
    const ano = document.getElementById('rec-ano')?.value;
    if (!mes || !ano) return;

    // ── Atualiza o campo "Dias (Mês Seg.)" automaticamente ─────────────────
    // Selecionando Maio (mes=5) → conta dias de Junho: new Date(ano, 6, 0) = 30
    const elBruto = document.getElementById('rec-dias-bruto');
    if (elBruto) {
        const diasProxMes = new Date(parseInt(ano), parseInt(mes) + 1, 0).getDate();
        elBruto.value = diasProxMes;
        window._recibos_diasBruto = diasProxMes;
        const _nomesMes = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
        const elRefMes = document.getElementById('rec-dias-bruto-ref');
        if (elRefMes) elRefMes.textContent = 'ref. ' + _nomesMes[parseInt(mes) % 12] + (parseInt(mes) === 12 ? '/' + (parseInt(ano) + 1) : '');
    }
    
    try {
        const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');
        
        // Buscar observações
        try {
            const resObs = await fetch(`${API_URL}/recibos/observacoes/${mes}/${ano}`, { headers: { 'Authorization': `Bearer ${token}` } });
            if (resObs.ok) {
                window._recibosObservacoes = await resObs.json();
            } else {
                window._recibosObservacoes = [];
            }
        } catch(e) {
            window._recibosObservacoes = [];
            console.warn('Erro ao carregar observações:', e);
        }

        const badgePonto = document.getElementById('rec-ponto-badge');
        if (badgePonto) badgePonto.innerHTML = '';
        const badgeVT = document.getElementById('rec-vt-badge');
        if (badgeVT) badgeVT.innerHTML = '';

        const res = await fetch(`${API_URL}/recibos/historico/${mes}/${ano}`, { headers: { 'Authorization': `Bearer ${token}` } });
        if (res.ok) {
            const hist = await res.json();
            // Reseta TODOS os campos para o padrão sem histórico (impede vazar valores do mês anterior)
            _recibosAllColabs.forEach(c => {
                if (_recibosSelecoes[c.id]) {
                    _recibosSelecoes[c.id].selecionado = false;
                    _recibosSelecoes[c.id].diasTrabalhados = 0;
                    _recibosSelecoes[c.id].diasVR = 0;
                    _recibosSelecoes[c.id].faltas = 0;
                    _recibosSelecoes[c.id].folgas = 0;
                    _recibosSelecoes[c.id].folgasVR = 0;
                    _recibosSelecoes[c.id].faltasVR = 0;
                    _recibosSelecoes[c.id].folgasVT = 0;
                    _recibosSelecoes[c.id].faltasVT = 0;
                    _recibosSelecoes[c.id].diasExtra = 0;
                    _recibosSelecoes[c.id].diasUteisVT = 0;
                    _recibosSelecoes[c.id].faltasVTN = 0;
                    _recibosSelecoes[c.id].extrasVT = 0;
                    _recibosSelecoes[c.id].valorVT = null;
                    _recibosSelecoes[c.id].vtStatus = null;
                    _recibosSelecoes[c.id].valVTEdit = null;
                    _recibosSelecoes[c.id].valVREdit = null;
                    _recibosSelecoes[c.id].is_editado = false;
                    _recibosSelecoes[c.id].edited_fields = {};
                    _recibosSelecoes[c.id]._faltasBase = undefined;
                    _recibosSelecoes[c.id].historicoEncontrado = false;
                    _recibosSelecoes[c.id].isAutoSupervisao = false;
                    _recibosSelecoes[c.id].apuracaoDiaria = [];
                    _recibosSelecoes[c.id].pontoStatus = null;
                }
            });
            // Aplica o histórico
            hist.forEach(h => {
                if (_recibosSelecoes[h.colaborador_id]) {
                    _recibosSelecoes[h.colaborador_id].diasTrabalhados = h.dias_trabalhados;
                    // Se dias_vr foi salvo como 0 mas dias_trabalhados é válido, usa dias_trabalhados
                    _recibosSelecoes[h.colaborador_id].diasVR = (h.dias_vr != null && h.dias_vr > 0)
                        ? h.dias_vr
                        : h.dias_trabalhados;

                    _recibosSelecoes[h.colaborador_id].faltas = h.faltas;
                    _recibosSelecoes[h.colaborador_id].folgas = h.folgas || 0;
                    _recibosSelecoes[h.colaborador_id].folgasVT = h.folgas_vt != null ? h.folgas_vt : (h.folgas || 0);
                    _recibosSelecoes[h.colaborador_id].faltasVT = h.faltas_vt != null ? h.faltas_vt : h.faltas;
                    _recibosSelecoes[h.colaborador_id].folgasVR = h.folgas_vr != null ? h.folgas_vr : (h.folgas || 0);
                    _recibosSelecoes[h.colaborador_id].faltasVR = h.faltas_vr != null ? h.faltas_vr : h.faltas;
                    _recibosSelecoes[h.colaborador_id].valVTEdit = h.valor_vt_editado != null ? h.valor_vt_editado : null;
                    _recibosSelecoes[h.colaborador_id].valVREdit = h.valor_vr_editado != null ? h.valor_vr_editado : null;
                    
                    // Fields exclusivos do VT (Extras VT já unificado em Dias VT)
                    const _histDiasVT = (Number(h.dias_uteis_vt) || 0) + (Number(h.extras_vt) || 0);
                    _recibosSelecoes[h.colaborador_id].diasUteisVT = _histDiasVT;
                    _recibosSelecoes[h.colaborador_id].faltasVTN = h.faltas_vtn != null ? h.faltas_vtn : 0;
                    _recibosSelecoes[h.colaborador_id].extrasVT = 0;
                    _recibosSelecoes[h.colaborador_id].valorVT = h.valor_vt != null ? h.valor_vt : 0;
                    if (_histDiasVT > 0 || h.faltas_vtn > 0) {
                        _recibosSelecoes[h.colaborador_id].vtStatus = 'ok';
                    }

                    if (h.edited_fields) {
                        try {
                            const _efParsed = JSON.parse(h.edited_fields) || {};
                            if (_efParsed.extrasVT) {
                                _efParsed.diasUteisVT = true;
                                delete _efParsed.extrasVT;
                            }
                            _recibosSelecoes[h.colaborador_id].edited_fields = _efParsed;
                            if (Object.keys(_recibosSelecoes[h.colaborador_id].edited_fields).length > 0) {
                                _recibosSelecoes[h.colaborador_id].is_editado = true;
                            }
                        } catch(e) {
                            _recibosSelecoes[h.colaborador_id].edited_fields = {};
                        }
                    } else {
                        _recibosSelecoes[h.colaborador_id].edited_fields = {};
                    }
                    if (_recibosSelecoes[h.colaborador_id].valVTEdit != null || _recibosSelecoes[h.colaborador_id].valVREdit != null) {
                        _recibosSelecoes[h.colaborador_id].is_editado = true;
                    }
                    _recibosSelecoes[h.colaborador_id].diasExtra = h.dias_extra;
                    _recibosSelecoes[h.colaborador_id].historicoEncontrado = true;
                    _recibosSelecoes[h.colaborador_id].selecionado = true; // Auto-seleciona os que já estavam salvos
                    if (h.apuracao_diaria) {
                        try {
                            const parsed = JSON.parse(h.apuracao_diaria);
                            _recibosSelecoes[h.colaborador_id].apuracaoDiaria = Array.isArray(parsed) ? parsed : [];
                        } catch(e){}
                    }
                    _recibosSelecoes[h.colaborador_id].pontoStatus = 'ok'; // Mantém a cor verde/azul após carregamento
                }
            });
        }
    } catch(e) { console.warn('Erro ao carregar histórico:', e); }
    
    // Auto-fill pela escala cadastrada (para quem ainda não tem histórico)
    for (const c of _recibosAllColabs) {
        const s = _recibosSelecoes[c.id];
        if (!s) continue;
        const isSupervisao = window._isSupervisao(c);
        if (!s.historicoEncontrado) {
            // Calcula crédito pela escala do mês de crédito (M+1)
            const cMesAuto = parseInt(mes) === 12 ? 1 : parseInt(mes) + 1;
            const cAnoAuto = parseInt(mes) === 12 ? parseInt(ano) + 1 : parseInt(ano);
            const diasEscala = await _calcularDiasEscala(c, cAnoAuto, cMesAuto);
            s.diasTrabalhados = diasEscala;
            s.diasVR          = diasEscala; // dias de escala = base do bruto VR
            // Faltas/folgas ficam 0 até o RHID ser consultado
            s.faltas = 0;
            s.folgas = 0;
        }
        if (isSupervisao) {
            s.isAutoSupervisao = true; // Garante a cor azul para supervisores
            s.faltas = 0;
            s.faltasVT = 0;
            s.faltasVR = 0;
        }
    }

    _filtrarERendar();
    
    // Atualiza checkbox 'Selecionar todos'
    const sa = document.getElementById('rec-select-all');
    if (sa) sa.checked = _recibosFiltrados.length > 0 && _recibosFiltrados.every(c => _recibosSelecoes[c.id]?.selecionado);

    // Atualiza painel de auditoria ao trocar mês/ano (cache imediato + sincronização do banco)
    _recLog_renderizarPainel();
    await _recLog_carregarDoBanco(mes, ano);
};

window.anexarRecibosDocsMassa = async function () {
    const sels = _recibosFiltrados.filter(c => _recibosSelecoes[c.id]?.selecionado);
    if (!sels.length) {
        if (typeof Swal !== 'undefined') Swal.fire('Atenção', 'Selecione ao menos um colaborador para anexar os recibos.', 'warning');
        return;
    }

    const mesValue = document.getElementById('rec-mes')?.value;
    const mes = mesValue ? String(mesValue).padStart(2, '0') : '';
    const ano = document.getElementById('rec-ano')?.value;
    const mesNome = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'][parseInt(mesValue)-1];
    const valorVR = window._recibosValorVR || 35.00;

    const btnAnexar = document.getElementById('btn-anexar-massa');
    if (btnAnexar) { btnAnexar.disabled = true; btnAnexar.innerHTML = '<i class="ph ph-spinner" style="animation:rec-spin 1s linear infinite;"></i> Gerando PDFs...'; }
    _recShowBannerAnexando(0, sels.length);
    _ensureSpinCss();

    try {
        const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');

        // 1. Salvar os dados (histórico)
        const itensSalvar = sels.map(c => ({
            colaborador_id: c.id,
            dias_trabalhados: _recibosSelecoes[c.id].diasTrabalhados,
            dias_vr: _recibosSelecoes[c.id].diasVR,
            faltas: _recibosSelecoes[c.id].faltas,
            folgas: _recibosSelecoes[c.id].folgas || 0,
            folgas_vt: _recibosSelecoes[c.id].folgasVT || 0,
            faltas_vt: _recibosSelecoes[c.id].faltasVT || 0,
            folgas_vr: _recibosSelecoes[c.id].folgasVR || 0,
            faltas_vr: _recibosSelecoes[c.id].faltasVR || 0,
            dias_extra: _recibosSelecoes[c.id].diasExtra,
            valor_vr: valorVR,
            dias_uteis_vt: _recibosSelecoes[c.id].diasUteisVT || 0,
            faltas_vtn: _recibosSelecoes[c.id].faltasVTN || 0,
            extras_vt: _recibosSelecoes[c.id].extrasVT || 0,
            valor_vt: _recibosSelecoes[c.id].valorVT || 0,
            apuracao_diaria: JSON.stringify(_recibosSelecoes[c.id].apuracaoDiaria || []),
            valor_vr_editado: _recibosSelecoes[c.id].valVREdit !== undefined ? _recibosSelecoes[c.id].valVREdit : null,
            valor_vt_editado: _recibosSelecoes[c.id].valVTEdit !== undefined ? _recibosSelecoes[c.id].valVTEdit : null,
            edited_fields: _recibosSelecoes[c.id].edited_fields && Object.keys(_recibosSelecoes[c.id].edited_fields).length > 0 ? JSON.stringify(_recibosSelecoes[c.id].edited_fields) : "{}"
        }));
        await fetch(`${API_URL}/recibos/salvar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ mes, ano, itens: itensSalvar })
        });

        // 2. Gerar PDFs NO BROWSER (sem Chromium no servidor) e enviar o binário
        const logo = await _recGetLogo();
        let sucesso = 0, falha = 0;

        // Usar iframe isolado: CSS não vaza para o sistema, não bloqueia cliques, não pisca fontes
        const pdfIframe = document.createElement('iframe');
        pdfIframe.style.cssText = 'position:fixed;left:0;top:0;width:794px;height:1px;border:none;visibility:hidden;pointer-events:none;z-index:-1;';
        document.body.appendChild(pdfIframe);

        // Filtrar intermitentes com valor total zero antes de gerar PDFs
        const selsParaAnexar = sels.filter(c => {
            if (_isIntermitenteZerado(c, _recibosSelecoes[c.id])) {
                console.info(`[AnexarMassa] Intermitente ${_recNome(c)} ignorado — valor R$ 0,00.`);
                return false;
            }
            return true;
        });
        for (let idx = 0; idx < selsParaAnexar.length; idx++) {
            const c = selsParaAnexar[idx];
            const s = _recibosSelecoes[c.id] || { diasTrabalhados: 0, diasVR: 0, faltas: 0, diasExtra: 0 };
            const m = (c.meio_transporte||'').toLowerCase();

            // Atualizar progresso
            const btnAn = document.getElementById('btn-anexar-massa');
            if (btnAn) btnAn.innerHTML = `<i class="ph ph-spinner" style="animation:rec-spin 1s linear infinite;"></i> Gerando PDF ${idx+1}/${selsParaAnexar.length}...`;
            _recShowBannerAnexando(idx, selsParaAnexar.length);

            try {
                // Montar HTML do recibo
                let corpo = '';
                // 1123px é a altura proporcional a 794px de largura para o formato A4 (297/210 = 1.414)
                const pageDiv = '<div style="width:794px; height:1123px; position:relative; overflow:hidden; background:#fff;">';
                const _vrColabD = (c.folha_vr && c.folha_vr_valor > 0) ? c.folha_vr_valor : valorVR;
                corpo += pageDiv + _buildReciboBlock('VR', c, s, mes, mesNome, ano, _vrColabD, logo) + '</div>';
                if (_isVT(m)) { corpo += pageDiv + _buildReciboBlock('VT', c, s, mes, mesNome, ano, _vrColabD, logo) + '</div>'; }
                if (_isVC(m)) { corpo += pageDiv + _buildReciboBlock('VC', c, s, mes, mesNome, ano, _vrColabD, logo) + '</div>'; }

                // Escrever HTML no iframe isolado (CSS fica dentro do iframe, não afeta o sistema)
                const iDoc = pdfIframe.contentDocument || pdfIframe.contentWindow.document;
                iDoc.open();
                iDoc.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
                  *{box-sizing:border-box;margin:0;padding:0;}
                  body{font-family:Arial,Helvetica,sans-serif;font-size:12px;background:#fff;color:#111;width:794px;}
                </style></head><body>${corpo}</body></html>`);
                iDoc.close();

                // Aguardar render do iframe
                await new Promise(r => setTimeout(r, 150));

                // Capturar com html2canvas o body do iframe
                const canvas = await html2canvas(iDoc.body, {
                    scale: 2,
                    useCORS: true,
                    logging: false,
                    allowTaint: false,
                    backgroundColor: '#ffffff',
                    width: 794,
                    windowWidth: 794
                });

                // Gerar PDF com jsPDF a partir do canvas
                const { jsPDF } = window.jspdf;
                const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
                const pageW = pdf.internal.pageSize.getWidth();
                const pageH = pdf.internal.pageSize.getHeight();
                const imgW = pageW;
                const imgH = (canvas.height * pageW) / canvas.width;
                let posY = 0;
                let remaining = imgH;
                let firstPage = true;

                while (remaining > 1) { // > 1 ignora sobras minúsculas de arredondamento que geram páginas em branco
                    if (!firstPage) pdf.addPage();
                    const srcY = posY * (canvas.width / pageW) * (canvas.height / imgH);
                    const sliceH = Math.min(pageH, remaining);

                    // Recortar a fatia desta página do canvas
                    const sliceCanvas = document.createElement('canvas');
                    sliceCanvas.width = canvas.width;
                    sliceCanvas.height = Math.round(sliceH * canvas.height / imgH);
                    const ctx = sliceCanvas.getContext('2d');
                    ctx.drawImage(canvas, 0, Math.round(posY * canvas.height / imgH), canvas.width, sliceCanvas.height, 0, 0, sliceCanvas.width, sliceCanvas.height);

                    pdf.addImage(sliceCanvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pageW, sliceH);
                    posY += sliceH;
                    remaining -= sliceH;
                    firstPage = false;
                }

                const pdfBlob = pdf.output('blob');


                // Enviar o PDF pronto para o servidor (só salva, não gera nada)
                const safeNome = (c.nome_completo || 'Colaborador').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9 ]/g, '').trim().replace(/\s+/g, '_');
                const nomeArquivo = `Pagamentos_${safeNome}_${mes}${ano}.pdf`;

                const formData = new FormData();
                formData.append('pdf', pdfBlob, nomeArquivo);
                formData.append('colaborador_id', c.id);
                formData.append('mes', mes);
                formData.append('ano', ano);
                formData.append('nomeArquivo', nomeArquivo);

                const resUpload = await fetch(`${API_URL}/recibos/upload-pdf-colab`, {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}` },
                    body: formData
                });

                if (resUpload.ok) {
                    sucesso++;
                } else {
                    falha++;
                    console.error(`Falha upload colaborador ${c.nome_completo}`);
                }
            } catch (errColab) {
                falha++;
                console.error(`Erro colaborador ${c.nome_completo}:`, errColab.message);
            }

            // Pequena pausa entre colaboradores para não travar o browser
            await new Promise(r => setTimeout(r, 100));
        }

        // Remover iframe após processar todos
        if (pdfIframe && pdfIframe.parentNode) pdfIframe.parentNode.removeChild(pdfIframe);

        if (typeof Swal !== 'undefined') {
            Swal.fire({
                title: sucesso > 0 ? 'Concluído!' : 'Atenção',
                html: `<strong>${sucesso}</strong> recibo(s) salvo(s) com sucesso nos prontuários.${falha > 0 ? `<br><span style="color:#ef4444;">⚠️ ${falha} com erro</span>` : ''}`,
                icon: sucesso > 0 ? 'success' : 'warning',
                confirmButtonText: 'OK'
            });
        }
    } catch(e) {
        // Garantir limpeza do iframe mesmo em caso de erro
        const iframeEl = document.querySelector('iframe[style*="z-index:-1"]');
        if (iframeEl && iframeEl.parentNode) iframeEl.parentNode.removeChild(iframeEl);
        if (typeof Swal !== 'undefined') Swal.fire('Erro', 'Ocorreu um erro ao anexar: ' + e.message, 'error');
    }

    _recHideBannerAnexando();
    const btnAn2 = document.getElementById('btn-anexar-massa');
    if (btnAn2) { btnAn2.disabled = false; btnAn2.innerHTML = '<i class="ph ph-paperclip"></i> Anexar aos Docs. em Massa'; }

    // ── Registrar log de anexo em docs em massa ───────────────────────────
    const _mesAnexo = parseInt(document.getElementById('rec-mes')?.value || new Date().getMonth()+1);
    const _anoAnexo = parseInt(document.getElementById('rec-ano')?.value || new Date().getFullYear());
    const _selsFinal = _recibosFiltrados.filter(c => _recibosSelecoes[c.id]?.selecionado);
    _recLog_registrar('anexo', _mesAnexo, _anoAnexo, _selsFinal.map(c => _recNome(c)));
    _recLog_renderizarPainel();
};

// ─── Relatório de Conferência (Completa e Simples) ───────────────────────────
window.baixarConferenciaSimples = function () {
    return window.baixarConferenciaPonto(true);
};

window.baixarConferenciaPonto = async function (modoSimples = false) {
    const isSimples = modoSimples === true;
    const selecionadosRaw = _recibosFiltrados.filter(c => _recibosSelecoes[c.id]?.selecionado);
    if (!selecionadosRaw.length) {
        if (typeof Swal !== 'undefined') Swal.fire('Atenção', 'Selecione ao menos um colaborador.', 'warning');
        return;
    }
    const sels = selecionadosRaw.filter(c => !_ignorarBuscaPontoRecibo(c));
    if (!sels.length) {
        if (typeof Swal !== 'undefined') Swal.fire('Informação', 'A colaboradora selecionada não participa da conferência de ponto.', 'info');
        return;
    }

    const mes = document.getElementById('rec-mes')?.value;
    const ano = document.getElementById('rec-ano')?.value;
    const mesInt = parseInt(mes);
    const anoInt = parseInt(ano);
    const mesNome = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'][mesInt-1];
    const valorVR = window._recibosValorVR || 35.00;

    // Verificar se há apuração de ponto para o mês selecionado
    const temPontoNoMes = sels.some(c =>
        _recibosSelecoes[c.id]?.apuracaoDiaria &&
        Array.isArray(_recibosSelecoes[c.id].apuracaoDiaria) &&
        _recibosSelecoes[c.id].apuracaoDiaria.length > 0
    );
    if (!temPontoNoMes) {
        if (typeof Swal !== 'undefined') {
            Swal.fire('Ponto não disponível', `Não há ponto buscado para ${mesNome}/${anoInt}.\n\nFaça a busca do ponto (botão "Buscar VC e VR") antes de abrir a conferência.`, 'warning');
        } else {
            alert(`Não há ponto buscado para ${mesNome}/${anoInt}. Faça a busca do ponto primeiro.`);
        }
        return;
    }

    // Período da conferência: 26 do mês anterior → último dia de M (cobre VT e VR)
    const dtIniConf = new Date(anoInt, mesInt - 2, 26);
    const dtFimConf = new Date(anoInt, mesInt, 0);       // último dia de M
    const fmtDate = (d) => `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
    const periodoTexto = `${fmtDate(dtIniConf)} a ${fmtDate(dtFimConf)}`;

    // Salvar apuração no backend para guardar o histórico da conferência
    try {
        const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');
        const itensSalvar = sels.map(c => ({
            colaborador_id: c.id,
            dias_trabalhados: _recibosSelecoes[c.id].diasTrabalhados,
            dias_vr: _recibosSelecoes[c.id].diasVR,
            faltas: _recibosSelecoes[c.id].faltas,
            folgas: _recibosSelecoes[c.id].folgas || 0,
            folgas_vt: _recibosSelecoes[c.id].folgasVT || 0,
            faltas_vt: _recibosSelecoes[c.id].faltasVT || 0,
            folgas_vr: _recibosSelecoes[c.id].folgasVR || 0,
            faltas_vr: _recibosSelecoes[c.id].faltasVR || 0,
            dias_extra: _recibosSelecoes[c.id].diasExtra,
            valor_vr: valorVR,
            dias_uteis_vt: _recibosSelecoes[c.id].diasUteisVT || 0,
            faltas_vtn: _recibosSelecoes[c.id].faltasVTN || 0,
            extras_vt: _recibosSelecoes[c.id].extrasVT || 0,
            valor_vt: _recibosSelecoes[c.id].valorVT || 0,
            apuracao_diaria: (_recibosSelecoes[c.id].apuracaoDiaria && _recibosSelecoes[c.id].apuracaoDiaria.length > 0) ? JSON.stringify(_recibosSelecoes[c.id].apuracaoDiaria) : null,
            valor_vr_editado: _recibosSelecoes[c.id].valVREdit !== undefined ? _recibosSelecoes[c.id].valVREdit : null,
            valor_vt_editado: _recibosSelecoes[c.id].valVTEdit !== undefined ? _recibosSelecoes[c.id].valVTEdit : null,
            edited_fields: _recibosSelecoes[c.id].edited_fields && Object.keys(_recibosSelecoes[c.id].edited_fields).length > 0 ? JSON.stringify(_recibosSelecoes[c.id].edited_fields) : "{}"
        }));
        // Executar de forma assíncrona sem aguardar (sem await) para evitar bloqueio de pop-up
        fetch(`${API_URL}/recibos/salvar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ mes, ano, itens: itensSalvar })
        }).catch(e => console.warn('Erro ao salvar histórico da conferência:', e));
    } catch (e) {
        console.warn('Erro preparatorio ao salvar histórico:', e);
    }

    let corpo = '';
    sels.forEach(c => {
        const s = _recibosSelecoes[c.id];
        const nome = _recNome(c);
        let linhas = '';

        if (!s.apuracaoDiaria || !Array.isArray(s.apuracaoDiaria) || s.apuracaoDiaria.length === 0) {
            // Verificar se o colaborador tem data de admissão dentro do período → gera linhas placeholder
            const admStr = c.data_admissao || '';
            let admDt = null;
            if (admStr) {
                const admParsed = admStr.includes('/')
                    ? admStr.split('/').reverse().join('-') + 'T00:00:00'
                    : admStr + 'T00:00:00';
                admDt = new Date(admParsed);
                if (isNaN(admDt)) admDt = null;
            }
            const inicioReal = (admDt && admDt > dtIniConf) ? admDt : dtIniConf;

            if (admDt && admDt <= dtFimConf) {
                // Gera linhas para dias úteis do período (seg-sex), marcados como SEM REGISTRO
                const placeholders = [];
                const cur = new Date(inicioReal);
                while (cur <= dtFimConf) {
                    const dow = cur.getDay();
                    if (dow !== 0 && dow !== 6) {
                        const dd = String(cur.getDate()).padStart(2,'0');
                        const mm = String(cur.getMonth()+1).padStart(2,'0');
                        const yy = cur.getFullYear();
                        placeholders.push(`
                        <tr style="background:#fff8f0;">
                          <td style="padding:4px 3px;border-bottom:1px solid #e2e8f0;white-space:nowrap;font-size:10.5px;">${dd}/${mm}/${yy}</td>
                          <td colspan="14" style="padding:4px 3px;border-bottom:1px solid #e2e8f0;color:#f59e0b;font-weight:600;font-size:10.5px;">SEM REGISTRO NO RHID</td>
                        </tr>`);
                    }
                    cur.setDate(cur.getDate() + 1);
                }
                linhas = placeholders.length > 0
                    ? placeholders.join('')
                    : `<tr><td colspan="15" style="padding:12px;text-align:center;color:#94a3b8;">Nenhum dia útil no período (${fmtDate(inicioReal)} a ${fmtDate(dtFimConf)}).</td></tr>`;
            } else {
                linhas = `<tr><td colspan="15" style="padding:15px;text-align:center;color:#ef4444;">Nenhuma apuração diária encontrada. Certifique-se de "Buscar Ponto (RHID)" antes.</td></tr>`;
            }

        } else {
            // ── Acumuladores para linha de TOTAIS ────────────────────────────────
            let totNormais=0, totNoturno=0, totFaltaAtraso=0, totAbono=0;
            let totExtra60=0, totExtra100=0, totExtraDiurna=0, totExtraNoturna=0;
            const DS_CONF = ['DOM','SEG','TER','QUA','QUI','SEX','SAB'];
            const fmtHM = m => m ? Math.floor(m/60).toString().padStart(2,'0')+':'+(m%60).toString().padStart(2,'0') : '';
            const mesAnoSelPrefix = `${anoInt}-${String(mesInt).padStart(2,'0')}`;

            const listaOrdenada = [...s.apuracaoDiaria].sort((a, b) => {
                const pa = _parseDataDiaRecibo(a);
                const pb = _parseDataDiaRecibo(b);
                return (pa ? pa.diaStr : '').localeCompare(pb ? pb.diaStr : '');
            });

            const rowsArr = listaOrdenada.map((d, idxRow) => {
                const parsed = _parseDataDiaRecibo(d);
                const diaStr = parsed ? parsed.diaStr : String(d.date || d.dateTimeStr || '').substring(0, 10);
                let diaFmt = diaStr, dsStr = '';
                if (parsed) {
                    const p = diaStr.split('-');
                    diaFmt = `${p[2]}/${p[1]}/${p[0]}`;
                    dsStr = DS_CONF[parsed.dt.getDay()];
                }

                const dentroPeriodoVR = Boolean(diaStr && diaStr.startsWith(mesAnoSelPrefix));
                const nextItem = idxRow + 1 < listaOrdenada.length ? listaOrdenada[idxRow + 1] : null;
                const nextParsed = nextItem ? _parseDataDiaRecibo(nextItem) : null;
                const nextDentroPeriodoVR = Boolean(nextParsed && nextParsed.diaStr.startsWith(mesAnoSelPrefix));
                // Linha preta em negrito logo abaixo do último dia do mês anterior (separa período VT de VR/VC)
                const isUltimoDiaMesAnterior = !dentroPeriodoVR && (nextDentroPeriodoVR || idxRow === listaOrdenada.length - 1);
                const borderBottomCss = isUltimoDiaMesAnterior ? 'border-bottom:2.5px solid #000 !important;' : 'border-bottom:1px solid #e2e8f0;';
                const tdC = (v, st='') => `<td style="padding:4px 3px;${borderBottomCss}font-size:10.5px;${st}">${v||''}</td>`;

                // ── Classificação unificada e marcações reais (sem 00:00 fantasma, sem (P), sem marcador interno de Falta) ──
                const cls = _classificarDiaRecibo(c, d);
                const tipo = cls.tipo;
                const marcObjs = cls.marcReais;
                const marc = marcObjs.map(m => m.texto);
                const e1 = marc[0] || '', s1 = marc[1] || '', e2 = marc[2] || '', s2 = marc[3] || '';
                const hasPunches = marc.length > 0;

                const prevStr = (d.strHorarioContratualSimples || '').trim().replace(/[\r\n]+/g, ' ') || c.escala || '';
                const _rowId = `pconf-${c.id}-${diaStr.replace(/-/g, '')}`;
                const _isManualExt = ((window._pontoTipoOverride || {})[String(c.id) + '_' + diaStr] === 'externo');

                let previsto = prevStr;
                let ent1 = e1, sai1 = s1, ent2 = e2, sai2 = s2;
                const emptyPunchCols = [];
                if (!e1) emptyPunchCols.push(2);
                if (!s1) emptyPunchCols.push(3);
                if (!e2) emptyPunchCols.push(4);
                if (!s2) emptyPunchCols.push(5);

                const _ehEscala12x36Conf = String((c && (c.escala_tipo || c.escala)) || '').toLowerCase().includes('12x36');
                if (tipo === 'feriado' || tipo === 'folga') {
                    if (hasPunches) {
                        previsto = (tipo === 'feriado' && !_ehEscala12x36Conf) ? 'Feriado HE' : 'Folga HE';
                    } else {
                        previsto = cls.textoJustificativa; // 'Folga' ou 'Feriado...'
                        ent1 = ''; sai1 = ''; ent2 = ''; sai2 = '';
                    }
                } else if (tipo === 'trabalhado_feriado') {
                    previsto = _ehEscala12x36Conf ? prevStr : 'Feriado HE';
                } else if (tipo === 'trabalhado_folga') {
                    previsto = 'Folga HE';
                } else if (tipo === 'ferias') {
                    previsto = 'Férias';
                    ent1 = ''; sai1 = ''; ent2 = ''; sai2 = '';
                } else if (tipo === 'falta') {
                    previsto = prevStr;
                    if (!ent1) ent1 = 'Falta';
                    if (!sai1) sai1 = 'Falta';
                    if (!ent2) ent2 = 'Falta';
                    if (!sai2) sai2 = 'Falta';
                } else if (tipo === 'atestado') {
                    previsto = prevStr;
                    if (!ent1) ent1 = 'Atestado Médico';
                    if (!sai1) sai1 = 'Atestado Médico';
                    if (!ent2) ent2 = 'Atestado Médico';
                    if (!sai2) sai2 = 'Atestado Médico';
                } else if (tipo === 'justificado') {
                    previsto = prevStr;
                    const linkJust = `<span onclick="window._toggleJustExternoPopup('${c.id}','${diaStr}','${_rowId}')" title="Clique para marcar como Trabalho Externo" style="cursor:pointer;border-bottom:1px dashed #b91c1c;padding-bottom:1px;">Justificado ⇕</span>`;
                    let usouLinkJust = false;
                    const preencherJust = (valAtual) => {
                        if (valAtual) return valAtual;
                        if (!usouLinkJust) { usouLinkJust = true; return linkJust; }
                        return 'Justificado';
                    };
                    ent1 = preencherJust(ent1);
                    sai1 = preencherJust(sai1);
                    ent2 = preencherJust(ent2);
                    sai2 = preencherJust(sai2);
                } else if (tipo === 'trab_externo') {
                    previsto = prevStr;
                    const txtExt = _isManualExt
                        ? `<span onclick="window._toggleJustExternoPopup('${c.id}','${diaStr}','${_rowId}')" title="Clique para marcar como Justificado" style="cursor:pointer;border-bottom:1px dashed #374151;padding-bottom:1px;">Externo ⇕</span>`
                        : 'Trab. Externo';
                    if (!hasPunches) {
                        ent1 = txtExt; sai1 = _isManualExt ? 'Externo' : 'Trab. Externo'; ent2 = ''; sai2 = '';
                    } else if (_isManualExt) {
                        let usouLinkExt = false;
                        const preencherExt = (valAtual) => {
                            if (valAtual) return valAtual;
                            if (!usouLinkExt) { usouLinkExt = true; return txtExt; }
                            return 'Externo';
                        };
                        ent1 = preencherExt(ent1);
                        sai1 = preencherExt(sai1);
                        ent2 = preencherExt(ent2);
                        sai2 = preencherExt(sai2);
                    }
                } else if (!previsto && cls.isFolgaOuFeriadoOrigem) {
                    if (!_ehEscala12x36Conf && d && (d.isHoliday === true || d.isHoliday === 1)) {
                        previsto = hasPunches ? 'Feriado HE' : ('Feriado' + (d.holidayName ? ': ' + d.holidayName : ''));
                    } else {
                        previsto = hasPunches ? 'Folga HE' : 'Folga';
                    }
                }

                // Horas e extras (sem duplicar horas noturnas)
                const normMin = _getMinutosTrabalhadosDiaRecibo(d);
                const notMin  = (d.totalHorasTrabalhadas > 0) ? (d.horasTotalNoturno || 0) : 0;
                const fatMin  = d.horasFaltaAtraso || 0;
                const aboMin  = d.horasAbono || d.abono || 0;
                const exDMin  = Math.max(0, d.extraDiurna || d.extraAdicionadaDiurna || 0);
                const exNMin  = Math.max(0, d.extraNoturna || d.extraAdicionadaNoturna || 0);

                let ex60 = 0, ex100 = 0;
                if (d.horaExtraDeCadaPercentual && Array.isArray(d.horaExtraDeCadaPercentual) && d.horaExtraDeCadaPercentual.length >= 2) {
                    ex60 = d.horaExtraDeCadaPercentual[0] || 0;
                    ex100 = d.horaExtraDeCadaPercentual[1] || 0;
                } else {
                    const totEx = exDMin + exNMin || Math.max(0, d.horasExtrasCalculadas || 0) || 0;
                    if (d.isHoliday || dsStr === 'DOM') ex100 = totEx; else ex60 = totEx;
                }

                // Acumular totais
                totNormais += normMin; totNoturno += notMin; totFaltaAtraso += fatMin; totAbono += aboMin;
                totExtra60 += ex60; totExtra100 += ex100; totExtraDiurna += exDMin; totExtraNoturna += exNMin;

                // Elegibilidade ao Jantar — EXATAMENTE a mesma função usada na coluna Jantar
                const elegivelJantar = _elegivelJantarRecibo(c, d, cls, dentroPeriodoVR);
                const isEdicaoManual = marcObjs.some(m => m.isManual);
                const isJustificado = (tipo === 'justificado' || tipo === 'atestado');
                const isFolgaNaoTrabalhada = (tipo === 'folga' || tipo === 'feriado') && !hasPunches;
                const atrasoMinutos = fatMin || 0;

                // ── Hierarquia de Cores ─────────────────────────────────────────────
                let bg = '#fff';
                let fontColor = '#1e293b';
                let exibirUmFalta = false;

                if (!dentroPeriodoVR) {
                    // Dias 26 a 31 do mês anterior (conferência de VT):
                    if (tipo === 'falta') {
                        bg = '#fe7884';
                        exibirUmFalta = true;
                    } else if (tipo === 'ferias') {
                        bg = '#ede9fe';
                    } else if (isJustificado) {
                        bg = '#fee2e2';
                        fontColor = '#b91c1c';
                    } else if (isFolgaNaoTrabalhada) {
                        bg = '#cdd1d4';
                    } else if (!isSimples && atrasoMinutos > 0) {
                        bg = '#fde047';
                    } else if (ex100 > 15) {
                        bg = '#93c5fd';
                    } else {
                        bg = '#fff';
                    }
                } else if (isSimples) {
                    // Conferência Simples (01/M até fim/M — VC e VR):
                    if (tipo === 'falta') {
                        bg = '#fe7884';
                        exibirUmFalta = true;
                    } else if (tipo === 'ferias') {
                        bg = '#ede9fe';
                    } else if (isJustificado) {
                        bg = '#fee2e2';
                        fontColor = '#b91c1c';
                    } else if (isFolgaNaoTrabalhada) {
                        bg = '#cdd1d4';
                    } else if (elegivelJantar) {
                        bg = '#cb79ff';
                    } else {
                        bg = '#fff';
                    }
                } else {
                    if (tipo === 'falta') {
                        bg = '#fe7884'; // 1. Falta não justificada — sempre vermelho com "1" e "Falta"
                        exibirUmFalta = true;
                    } else if (tipo === 'ferias') {
                        bg = '#ede9fe'; // 2. Férias — lilás claro (diferente de dias neutros/atraso)
                    } else if (isJustificado) {
                        bg = '#fee2e2'; // 3. Atestado / Justificado sem horas — rosa claro
                        fontColor = '#b91c1c';
                    } else if (isFolgaNaoTrabalhada) {
                        bg = '#cdd1d4'; // 4. Folga ou Feriado — cinza
                    } else if (elegivelJantar) {
                        bg = '#cb79ff'; // 5. Jantar — ROXO (tem prioridade sobre batida manual laranja)
                    } else if (atrasoMinutos > 0) {
                        bg = '#fde047'; // 6. Atraso — amarelo
                    } else if (isEdicaoManual) {
                        bg = '#feae67'; // 7. Batida manual (I) — laranja
                    } else if (tipo === 'trab_externo' && _isManualExt) {
                        bg = '#fffde7';
                    } else if (ex100 > 15) {
                        bg = '#93c5fd'; // 8. Extra 100%
                    } else if (ex60 > 15) {
                        bg = '#dbeafe'; // 9. Extra 60%
                    } else if (notMin > 0) {
                        bg = '#fbcfe8'; // 10. Noturno
                    }
                }

                // Negrito nas inserções manuais (I) apenas na Conferência Completa e no mês selecionado
                const formatManual = (str) => (!isSimples && dentroPeriodoVR && typeof str === 'string' && str.includes('(I)')) ? `<b>${str}</b>` : str;
                const ent1_td = formatManual(ent1);
                const sai1_td = formatManual(sai1);
                const ent2_td = formatManual(ent2);
                const sai2_td = formatManual(sai2);

                return `<tr id="${_rowId}" data-empty-cols="${emptyPunchCols.join(',')}" style="background:${bg};color:${fontColor};">
                    ${tdC(diaFmt+(dsStr?' - '+dsStr:''),'white-space:nowrap;')}
                    ${tdC(previsto,'font-size:9.5px;word-break:break-word;max-width:90px;')}
                    ${tdC(ent1_td,'white-space:nowrap;')}
                    ${tdC(sai1_td,'white-space:nowrap;')}
                    ${tdC(ent2_td,'white-space:nowrap;')}
                    ${tdC(sai2_td,'white-space:nowrap;')}
                    ${tdC(normMin?fmtHM(normMin):'','text-align:center;font-weight:600;')}
                    ${tdC(notMin?fmtHM(notMin):'','text-align:center;')}
                    ${tdC(exibirUmFalta?'1':'','text-align:center;font-weight:700;color:'+(exibirUmFalta?'#dc2626':'#111')+';')}
                    ${tdC(fatMin?fmtHM(fatMin):'','text-align:center;')}
                    ${tdC(aboMin?fmtHM(aboMin):'','text-align:center;')}
                    ${tdC(ex60?fmtHM(ex60):'','text-align:center;')}
                    ${tdC(ex100?fmtHM(ex100):'','text-align:center;')}
                    ${tdC(exDMin?fmtHM(exDMin):'','text-align:center;')}
                    ${tdC(exNMin?fmtHM(exNMin):'','text-align:center;')}
                </tr>`;
            });

            // Linha de TOTAIS
            const totTd = v => `<td style="padding:5px 3px;text-align:center;font-size:10.5px;border-top:2px solid #1e3a5f;">${v||''}</td>`;
            rowsArr.push(`<tr style="background:#dbeafe;font-weight:700;">
                <td colspan="6" style="padding:5px 3px;font-size:11px;border-top:2px solid #1e3a5f;">TOTAIS</td>
                ${totTd(fmtHM(totNormais))}
                ${totTd(fmtHM(totNoturno))}
                ${totTd('')}
                ${totTd(totFaltaAtraso?fmtHM(totFaltaAtraso):'')}
                ${totTd(totAbono?fmtHM(totAbono):'')}
                ${totTd(totExtra60?fmtHM(totExtra60):'')}
                ${totTd(totExtra100?fmtHM(totExtra100):'')}
                ${totTd(totExtraDiurna?fmtHM(totExtraDiurna):'')}
                ${totTd(totExtraNoturna?fmtHM(totExtraNoturna):'')}
            </tr>`);

            linhas = rowsArr.join('');
        }

        const thSt = 'padding:5px 3px;border:1px solid #1a335a;text-align:left;font-size:9px;white-space:nowrap;';
        const tituloConf = isSimples ? 'Conferência Simples de Ponto' : 'Conferência de Ponto';
        corpo += `
        <div style="page-break-after:always;padding:12px;">
          <h2 style="margin:0 0 3px;color:#1e3a5f;font-size:14px;">${tituloConf} — ${nome}</h2>
          <p style="margin:0 0 10px;font-size:11px;color:#475569;"><strong>Período de desconto:</strong> ${periodoTexto}</p>
          <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;font-size:11px;table-layout:fixed;">
            <colgroup>
              <col style="width:13%"><col style="width:13%">
              <col style="width:7%"><col style="width:7%"><col style="width:7%"><col style="width:7%">
              <col style="width:6%"><col style="width:6%"><col style="width:4%"><col style="width:6%">
              <col style="width:4%"><col style="width:5%"><col style="width:5%"><col style="width:5%"><col style="width:5%">
            </colgroup>
            <thead>
              <tr style="background:#1e3a5f;color:#fff;">
                <th style="${thSt}">DIA</th>
                <th style="${thSt}">PREVISTO</th>
                <th style="${thSt}">ENT. 1</th>
                <th style="${thSt}">SAÍ. 1</th>
                <th style="${thSt}">ENT. 2</th>
                <th style="${thSt}">SAÍ. 2</th>
                <th style="${thSt}">TOTAL NORMAIS</th>
                <th style="${thSt}">TOTAL NOTURNO</th>
                <th style="${thSt}">DIA FALTA</th>
                <th style="${thSt}">FALTA E ATRASO</th>
                <th style="${thSt}">ABONO</th>
                <th style="${thSt}">EXTRA 60%</th>
                <th style="${thSt}">EXTRA 100%</th>
                <th style="${thSt}">EXTRA DIURNA</th>
                <th style="${thSt}">EXTRA NOTURNA</th>
              </tr>
            </thead>
            <tbody>${linhas}</tbody>
          </table>
          </div>
        </div>`;
    });

    const tituloJanela = isSimples ? 'Conferência Simples de Apuração' : 'Conferência de Apuração';
    const html = `<!DOCTYPE html><html><head><title>${isSimples ? 'Conferência Simples de Ponto' : 'Conferência de Ponto'}</title>
      <style>
        body{font-family:Arial,sans-serif;font-size:12px;color:#111;margin:0;}
        @media print{.bar{display:none!important;} tr{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}
      </style>
      <script>
        window._localOverrides = {};
        window._toggleJustExternoPopup = function(colabId, date, rowId) {
          var key = String(colabId) + '_' + date;
          var isNowExt = window._localOverrides[key] !== 'externo';
          window._localOverrides[key] = isNowExt ? 'externo' : 'justificado';
          var tr = document.getElementById(rowId);
          if (tr) {
            tr.style.background = isNowExt ? '${isSimples ? '#fff' : '#fffde7'}' : '#fee2e2';
            tr.style.color = isNowExt ? '#1e293b' : '#b91c1c';
            var tds = tr.querySelectorAll('td');
            var rawCols = tr.getAttribute('data-empty-cols') || '';
            var cols = rawCols ? rawCols.split(',').map(function(n){ return parseInt(n, 10); }).filter(function(n){ return !isNaN(n); }) : [2,3,4,5];
            for (var ci = 0; ci < cols.length; ci++) {
              var colIdx = cols[ci];
              if (!tds[colIdx]) continue;
              if (ci === 0) {
                tds[colIdx].innerHTML = isNowExt
                  ? '<span onclick="window._toggleJustExternoPopup(\\''+colabId+'\\',\\''+date+'\\',\\''+rowId+'\\')" title="Clique para marcar como Justificado" style="cursor:pointer;border-bottom:1px dashed #374151;padding-bottom:1px;">Externo &#8661;</span>'
                  : '<span onclick="window._toggleJustExternoPopup(\\''+colabId+'\\',\\''+date+'\\',\\''+rowId+'\\')" title="Clique para marcar como Trabalho Externo" style="cursor:pointer;border-bottom:1px dashed #b91c1c;padding-bottom:1px;">Justificado &#8661;</span>';
              } else {
                tds[colIdx].textContent = isNowExt ? (cols.length === 4 && ci >= 2 ? '' : 'Externo') : 'Justificado';
              }
            }
          }
          if (window.opener && typeof window.opener._toggleJustExterno === 'function') {
            window.opener._toggleJustExterno(colabId, date, rowId);
          }
        };
      <\/script>
      </head><body>
      <div class="bar" style="background:#1e3a5f;color:#fff;padding:12px 20px;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-weight:bold;">${tituloJanela} - ${mesNome}/${ano}</span>
        <button onclick="window.print()" style="background:#fff;border:none;padding:8px 16px;border-radius:4px;cursor:pointer;font-weight:bold;">🖨 Imprimir / Salvar PDF</button>
      </div>
      ${corpo}
      </body></html>`;

    const win = window.open('', '_blank', `width=${screen.availWidth},height=${screen.availHeight},top=0,left=0`);
    if (win) { win.document.write(html); win.document.close(); }
    else if (typeof Swal !== 'undefined') Swal.fire('Erro', 'Pop-up bloqueado.', 'warning');
};

// ─── Separador de corte removido ─────────────────────────────────────────────

// ─── Obter logo em base64 ─────────────────────────────────────────────────────
async function _recGetLogo() {
    try {
        const base = (typeof API_URL !== 'undefined' ? API_URL : '').replace('/api','');
        const res  = await fetch(`${base}/assets/logo-header.png`);
        if (!res.ok) return null;
        const blob = await res.blob();
        return new Promise(r => { const fr = new FileReader(); fr.onloadend = () => r(fr.result); fr.readAsDataURL(blob); });
    } catch { return null; }
}

// ─── Formatar moeda ───────────────────────────────────────────────────────────
function _recFmt(v) { return (parseFloat(v)||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}); }

// ─── Bloco HTML de Cartão de Ponto (Control iD) ──────────────────────────────
function _buildCartaoPontoBlock(c, apuracaoDiaria, mes, ano, mesNome, logoB64) {
    const safe = (v) => v || '';
    const numMatricula = safe(c.matricula_esocial) || safe(c.numero_registro) || safe(c.matricula) || '0';
    
    const fmtMin = (m) => {
        if (!m) return '';
        const hrs = Math.floor(m / 60).toString().padStart(2, '0');
        const mns = (m % 60).toString().padStart(2, '0');
        return `${hrs}:${mns}`;
    };

    let rowsHtml = '';
    let totalNormais = 0, totalNoturno = 0, totalExtra60 = 0, totalExtra100 = 0;
    let totalExtraDiurna = 0, totalExtraNoturna = 0, totalFaltaAtraso = 0;
    const diasSemana = ['DOM','SEG','TER','QUA','QUI','SEX','SAB'];
    let horarioContratualInfo = null;
    
    apuracaoDiaria.forEach(d => {
        let diaStr = String(d.date || d.dateTimeStr || '').substring(0,10);
        let diaNum = diaStr;
        let diaSemanaStr = '';
        if (diaStr.includes('-')) {
            const p = diaStr.split('-');
            if (p.length === 3) {
                diaNum = `${p[2]}/${p[1]}/${p[0]}`;
                const dtFmt = p[0].length === 4 ? `${p[0]}-${p[1]}-${p[2]}` : `${p[2]}-${p[1]}-${p[0]}`;
                const dt = new Date(`${dtFmt}T12:00:00`);
                if (!isNaN(dt.getTime())) diaSemanaStr = diasSemana[dt.getDay()];
            }
        }
        
        // ── Classificação unificada do status e marcações reais ──
        const cls3 = _classificarDiaRecibo(c, d);
        let status = '';
        if (cls3.tipo === 'ferias') status = 'Férias';
        else if (cls3.tipo === 'feriado') status = cls3.textoJustificativa;
        else if (cls3.tipo === 'folga') status = 'Folga';
        else if (cls3.tipo === 'atestado') status = 'Atestado Médico';
        else if (cls3.tipo === 'justificado') status = 'Justificado';
        else if (cls3.tipo === 'trab_externo') status = 'Trabalho Externo';
        else if (cls3.tipo === 'falta') status = 'Falta';

        const marcacoes = status === 'Férias'
            ? ['Férias', '', 'Férias', '']
            : cls3.marcReais.map(m => m.texto);

        const e1 = marcacoes[0] || '';
        const s1 = marcacoes[1] || '';
        const e2 = marcacoes[2] || '';
        const s2 = marcacoes[3] || '';

        const normaisMin = _getMinutosTrabalhadosDiaRecibo(d);
        const normais = fmtMin(normaisMin);

        const noturnMin = (d.totalHorasTrabalhadas > 0)
            ? (d.horasNoturnasNaoExtra || 0)
            : 0;
        const noturn = fmtMin(noturnMin);


        // EXTRA DIURNA / EXTRA NOTURNA
        const extraDiurnaMin = d.extraDiurna || d.extraAdicionadaDiurna || 0;
        const extraNocturnaMin = d.extraNoturna || d.extraAdicionadaNoturna || 0;
        const extraDiurna = fmtMin(extraDiurnaMin);
        const extraNoturna = fmtMin(extraNocturnaMin);

        // EXTRA 60% / EXTRA 100% por dia da semana
        let extra60Min = 0, extra100Min = 0;
        const totalExtraMin = extraDiurnaMin + extraNocturnaMin || Math.max(0, d.horasExtrasCalculadas || 0) || 0;
        if (d.isHoliday || diaSemanaStr === 'DOM') extra100Min = totalExtraMin;
        else extra60Min = totalExtraMin;
        const extra60 = fmtMin(extra60Min);
        const extra100 = fmtMin(extra100Min);

        // FALTA E ATRASO
        const faltaAtrasoMin = d.horasFaltaAtraso || 0;

        // ACUMULADORES
        totalNormais      += normaisMin;
        totalNoturno      += noturnMin;
        totalExtra60      += extra60Min;
        totalExtra100     += extra100Min;
        totalExtraDiurna  += extraDiurnaMin;
        totalExtraNoturna += extraNocturnaMin;
        totalFaltaAtraso  += faltaAtrasoMin;

        // HORÁRIO CONTRATUAL
        if (!horarioContratualInfo && d.idHorarioContratual && d.strHorarioContratualSimples && d.strHorarioContratualSimples.trim()) {
            horarioContratualInfo = {
                codigo: String(d.idHorarioContratual).padStart(5, '0'),
                horario: d.strHorarioContratualSimples
            };
        }

        // OBSERVAÇÕES
        const obsLinhas = [];
        if (d.toolTipAlert && d.toolTipAlert.trim()) {
            const alertText = d.toolTipAlert.trim();
            if (!alertText.toLowerCase().includes('extra acima de 10 min')) {
                obsLinhas.push(alertText);
            }
        }
        if (d.listAfdtManutencao) {
            d.listAfdtManutencao.forEach(m => {
                if (m.reason && m.reason.trim()) {
                    const tipoOcorr = m.oculto ? '[D] ' : (m.isManual ? '[I] ' : '');
                    obsLinhas.push(tipoOcorr + m.reason.trim());
                }
            });
        }
        const obsText = obsLinhas.join(' | ');

        // ── PREVISTO e células de marcação (igual ao backend) ─────────────────────
        const prevStr = (d.strHorarioContratualSimples||'').trim().replace(/[\r\n]+/g,' ') || c.escala || '08:00-12:00 13:00-17:48';
        let previsto = prevStr;
        let ent1_td, sai1_td, ent2_td, sai2_td;

        if (status.startsWith('Feriado')) {
            previsto = 'FERIADO';
            ent1_td = status; sai1_td = ''; ent2_td = ''; sai2_td = '';
        } else if (status === 'Folga') {
            ent1_td = 'Folga'; sai1_td = ''; ent2_td = ''; sai2_td = '';
        } else if (status === 'Férias') {
            ent1_td = 'Férias'; sai1_td = ''; ent2_td = 'Férias'; sai2_td = '';
        } else if (status === 'Atestado Médico') {
            ent1_td = 'Atestado Médico'; sai1_td = ''; ent2_td = 'Atestado Médico'; sai2_td = '';
        } else if (status === 'Justificado') {
            ent1_td = 'Justificado'; sai1_td = ''; ent2_td = ''; sai2_td = '';
        } else if (status === 'Falta') {
            previsto = '';
            ent1_td = 'Falta'; sai1_td = 'Falta'; ent2_td = 'Falta'; sai2_td = 'Falta';
        } else {
            ent1_td = e1; sai1_td = s1; ent2_td = e2; sai2_td = s2;
        }

        const bgRow = d.perdeVRPorHoras ? 'background-color:#fde047;' : '';
        rowsHtml += `
        <tr style="${bgRow}">
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;">${diaNum} - ${diaSemanaStr}</td>
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;word-break:break-all;">${previsto}</td>
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;">${ent1_td}</td>
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;">${sai1_td}</td>
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;">${ent2_td}</td>
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;">${sai2_td}</td>
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;">${normais}</td>
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;">${noturn}</td>
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;text-align:center;">${status === 'Falta' ? '1' : ''}</td>
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;">${fmtMin(faltaAtrasoMin)}</td>
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;">${extra60}</td>
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;">${extra100}</td>
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;">${extraDiurna}</td>
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;">${extraNoturna}</td>
            <td style="padding:3px 1px;border-bottom:1px solid #f1f5f9;overflow:hidden;color:#111;font-size:6.5px;word-break:break-word;white-space:normal;">${obsText}</td>
        </tr>`;
    });

    const dataAdmissao = c.data_admissao ? c.data_admissao.split('-').reverse().join('/') : '';
    const cpfFmt = safe(c.cpf).replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
    const tzOpts = { timeZone: 'America/Sao_Paulo' };
    const dataEmissao = new Date().toLocaleDateString('pt-BR', tzOpts) + ' \u00e0s ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', ...tzOpts });
    const ultimoDia = new Date(ano, mes, 0).getDate();

    // Bloco Horários Contratuais
    let horarioBlock = '';
    if (horarioContratualInfo) {
        const periodos = horarioContratualInfo.horario.split(/[\r\n]+/).filter(p => p.trim());
        let headerCols = '', dataCols = '';
        periodos.forEach(p => {
            const parts = p.trim().split('-');
            const ent = parts[0] ? parts[0].trim() : '';
            const sai = parts[1] ? parts[1].trim() : '';
            headerCols += `<th style="padding:2px 8px;border:1px solid #ccc;background:#f1f5f9;">ENT</th><th style="padding:2px 8px;border:1px solid #ccc;background:#f1f5f9;">SAI</th>`;
            dataCols   += `<td style="padding:3px 8px;border:1px solid #ccc;">${ent}</td><td style="padding:3px 8px;border:1px solid #ccc;">${sai}</td>`;
        });
        horarioBlock = `
        <div style="margin-top:20px;">
            <div style="font-size:11px;font-weight:bold;margin-bottom:6px;">Hor\u00e1rios Contratuais do Empregado</div>
            <table style="border-collapse:collapse;font-size:8px;">
                <thead><tr>
                    <th style="padding:2px 8px;border:1px solid #ccc;background:#f1f5f9;">C\u00d3DIGO DO HOR\u00c1RIO (CH)</th>
                    ${headerCols}
                </tr></thead>
                <tbody><tr>
                    <td style="padding:3px 8px;border:1px solid #ccc;">${horarioContratualInfo.codigo}</td>
                    ${dataCols}
                </tr></tbody>
            </table>
            <div style="margin-top:8px;font-size:7px;color:#64748b;">(I)=Inclu\u00eddo, (P)=Pr\u00e9-assinalado, (D)=Desconsiderado</div>
        </div>`;
    }

    return `
    <div style="font-family: Arial, sans-serif; font-size: 8px; color: #111; page-break-inside: avoid; padding: 15px;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 5px;">
            <tr>
                <td style="width: 30%; vertical-align: top;">
                    <img src="${logoB64}" style="max-height: 35px;" />
                </td>
                <td style="width: 40%; vertical-align: top; text-align: center;">
                    <div style="font-size: 20px; font-weight: bold; line-height: 1;">Cart\u00e3o</div>
                    <div style="font-size: 20px; font-weight: normal; color: #4b4b4b; line-height: 1;">de Ponto</div>
                    <div style="font-size: 10px; font-weight: bold; color: #e30613; margin-top: 5px;">DE 01/${mes}/${ano} AT\u00c9 ${ultimoDia}/${mes}/${ano}</div>
                </td>
                <td style="width: 30%; vertical-align: top; text-align: right;">
                    <span style="font-family: Arial, sans-serif; font-size: 20px; font-weight: normal; color: #4b4b4b; letter-spacing: -0.5px;">Control </span><span style="font-family: Arial, sans-serif; font-size: 20px; font-weight: bold; color: #e30613;">iD</span><br/>
                    <div style="font-size: 8px; color: #e30613; margin-top: 4px;">P\u00e1gina 1 de 1</div>
                    <div style="font-size: 7px; color: #666; margin-top: 2px;">Emitido em ${dataEmissao}</div>
                </td>
            </tr>
        </table>
        
        <div style="border-top: 1px solid #999; margin-bottom: 5px;"></div>
        
        <table style="width: 100%; border-collapse: collapse; font-size: 8px; margin-bottom: 5px;">
            <tr><td colspan="2" style="padding: 2px 0;"><strong>NOME DA EMPRESA:</strong> AMERICA RENTAL EQUIPAMENTOS LTDA</td></tr>
            <tr>
                <td style="padding: 2px 0; width: 50%;"><strong>CNPJ DA EMPRESA:</strong> 03434448000101</td>
                <td style="padding: 2px 0; width: 50%;"><strong>INSCRI\u00c7\u00c3O ESTADUAL DA EMPRESA:</strong> 336.715.410.116</td>
            </tr>
            <tr>
                <td style="padding: 2px 0;"><strong>NOME DO FUNCION\u00c1RIO:</strong> ${c.nome_completo}</td>
                <td style="padding: 2px 0;"><strong>CPF DO FUNCION\u00c1RIO:</strong> ${cpfFmt}</td>
            </tr>
            <tr>
                <td style="padding: 2px 0;"><strong>PIS DO FUNCION\u00c1RIO:</strong> ${safe(c.pis)}</td>
                <td style="padding: 2px 0;"><strong>DATA DE ADMISS\u00c3O DO FUNCION\u00c1RIO:</strong> ${dataAdmissao}</td>
            </tr>
            <tr>
                <td style="padding: 2px 0;"><strong>NOME DO CARGO:</strong> ${safe(c.cargo)}</td>
                <td style="padding: 2px 0;"><strong>N\u00daMERO DE MATR\u00cdCULA:</strong> ${numMatricula}</td>
            </tr>
            <tr><td colspan="2" style="padding: 2px 0;"><strong>NOME DO DEPARTAMENTO:</strong> ${safe(c.departamento)}</td></tr>
        </table>
        
        <div style="border-top: 1px solid #999; margin-bottom: 5px;"></div>
        
        <table style="width: 100%; border-collapse: collapse; font-size: 7px; text-align: left; table-layout: fixed;"><colgroup><col style="width:10%"><col style="width:12%"><col style="width:4%"><col style="width:4%"><col style="width:4%"><col style="width:4%"><col style="width:6%"><col style="width:5%"><col style="width:4%"><col style="width:5%"><col style="width:4%"><col style="width:4%"><col style="width:5%"><col style="width:5%"><col style="width:24%"></colgroup>
            <thead>
                <tr style="border-bottom: 1px solid #ccc; font-weight: bold; color: #475569;">
                    <th style="padding: 2px 1px;">DIA</th>
                    <th style="padding: 2px 1px; min-width:90px; white-space:nowrap;">PREVISTO</th>
                    <th style="padding: 2px 1px;">ENT. 1</th>
                    <th style="padding: 2px 1px;">SA\u00cd. 1</th>
                    <th style="padding: 2px 1px;">ENT. 2</th>
                    <th style="padding: 2px 8px 2px 1px;">SA\u00cd. 2</th>
                    <th style="padding: 2px 1px;">TOTAL NORMAIS</th>
                    <th style="padding: 2px 1px;">TOTAL NOTURNO</th>
                    <th style="padding: 2px 1px;">DIA FALTA</th>
                    <th style="padding: 2px 1px;">FALTA E ATRASO</th>
                    <th style="padding: 2px 1px;">EXTRA 60%</th>
                    <th style="padding: 2px 1px;">EXTRA 100%</th>
                    <th style="padding: 2px 1px;">EXTRA DIURNA</th>
                    <th style="padding: 2px 1px;">EXTRA NOTURNA</th>
                    <th style="padding: 2px 1px; width: 100px;">OBSERVAÇÕES</th>
                </tr>
            </thead>
            <tbody>
                ${rowsHtml}
            </tbody>
            <tfoot>
                <tr style="font-weight: bold; border-top: 1px solid #999; background: #f8fafc;">
                    <td colspan="6" style="padding: 3px 1px;">TOTAIS</td>
                    <td style="padding: 3px 1px;">${fmtMin(totalNormais)}</td>
                    <td style="padding: 3px 1px;">${fmtMin(totalNoturno)}</td>
                    <td style="padding: 3px 1px;"></td>
                    <td style="padding: 3px 1px;">${fmtMin(totalFaltaAtraso)}</td>
                    <td style="padding: 3px 1px;">${fmtMin(totalExtra60)}</td>
                    <td style="padding: 3px 1px;">${fmtMin(totalExtra100)}</td>
                    <td style="padding: 3px 1px;">${fmtMin(totalExtraDiurna)}</td>
                    <td style="padding: 3px 1px;">${fmtMin(totalExtraNoturna)}</td>
                    <td style="padding: 3px 1px;"></td>
                </tr>
            </tfoot>
        </table>

        ${horarioBlock}

    </div>`;
}

// ─── Bloco HTML de recibo (Separado) ──────────────────────────────────────────
function _buildReciboBlock(tipo, colab, dados, mes, mesNome, ano, valorVR, logoB64) {

    const mesesArr = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    const idxMesAtual = mesesArr.findIndex(m => m.toLowerCase() === mesNome.toLowerCase());
    let refMesNome = mesNome;
    let refAno = ano;
    if (idxMesAtual !== -1) {
        let nextIdx = (idxMesAtual + 1) % 12;
        refMesNome = mesesArr[nextIdx];
        if (nextIdx === 0) refAno = parseInt(ano, 10) + 1;
    }

    const nome    = _recNome(colab);
    const logoHtml = logoB64
        ? `<div style="margin:0;padding:0;line-height:0;"><img src="${logoB64}" style="width:100%;display:block;margin:0;padding:0;" alt="America Rental"></div>`
        : `<div style="background:#1e3a5f;padding:16px 32px;"><span style="color:#fff;font-size:1.3rem;font-weight:900;letter-spacing:1px;">AMERICA RENTAL</span></div>`;

    const dtrab     = dados.diasTrabalhados || 0;
    // diasVR: usa o valor específico APENAS se for um número positivo (> 0)
    // Evita que diasVR=0 (inicialização padrão) sobrescreva diasTrabalhados correto
    const dVR       = (dados.diasVR != null && dados.diasVR > 0) ? dados.diasVR : dtrab;

    const faltas    = dados.faltasVR || 0; // Use faltasVR for VR, and we will extract faltasVT in VT/VC blocks
    const dExtra    = dados.diasExtra || 0;
    
    const mTransp = (colab.meio_transporte||'').toLowerCase();
    let valTransp = parseFloat(colab.valor_transporte) || 0;
    // Para VT, o valor cadastrado é de uma passagem, então dobra-se (ida e volta)
    if (_isVT(mTransp)) {
        valTransp = valTransp * 2;
    }

    let titulo = '', beneficio = '', linhas = '', totalFinal = 0, obs = '';

    if (tipo === 'VR') {
        titulo    = 'RECIBO DE VALE REFEIÇÃO';
        beneficio = 'Vale Refeição';

        // BRUTO = total de dias do próximo mês (campo "Dias Mês Seg." da tela)
        // Ex: selecionando Maio → bruto = dias de Junho (30)
        // Fonte: window._recibos_diasBruto (campo rec-dias-bruto, auto-calculado)
        // Fallback: conta a partir do campo diasVR ou diasTrabalhados se o bruto não foi calculado
        const totalDiasMes = (window._recibos_diasBruto && window._recibos_diasBruto > 0)
            ? window._recibos_diasBruto
            : ((dados.diasVR != null && dados.diasVR > 0) ? dados.diasVR : (dados.diasTrabalhados || 0));
        const folgas = dados.folgasVR || 0;

        // Cálculo Bruto
        const bruttoVR     = totalDiasMes * valorVR;
        const bruttoJantar = dExtra * valorVR;
        const totalBruto   = bruttoVR + bruttoJantar;

        // Cálculo Descontos
        const descFolgas = folgas * valorVR;
        const descFaltas = faltas * valorVR;
        const totalDesc  = descFolgas + descFaltas;

        totalFinal = Math.max(0, totalBruto - totalDesc);
        if (dados.valVREdit != null) totalFinal = parseFloat(dados.valVREdit);

        linhas = `
<tr>
  <td colspan="3" style="padding:0;border:none;">
    <table style="width:100%;border-collapse:collapse;font-size:12px;">
      <thead>
        <tr style="background:#e8edf5;">
          <th style="padding:6px 12px;border:1px solid #ddd;text-align:left;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:#374151;width:45%;">Indicativos</th>
          <th style="padding:6px 12px;border:1px solid #ddd;text-align:right;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:#374151;width:27.5%;">Bruto</th>
          <th style="padding:6px 12px;border:1px solid #ddd;text-align:right;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:#374151;width:27.5%;">Descontos</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="padding:7px 12px;border:1px solid #ddd;">* &nbsp; ${totalDiasMes} PERÍODO DE DIAS</td>
          <td style="padding:7px 12px;border:1px solid #ddd;text-align:right;">R$&nbsp;${_recFmt(bruttoVR)}</td>
          <td style="padding:7px 12px;border:1px solid #ddd;"></td>
        </tr>
        ${dExtra > 0 ? `<tr>
          <td style="padding:7px 12px;border:1px solid #ddd;">* &nbsp; ${dExtra} JANTA${dExtra > 1 ? 'S' : ''}</td>
          <td style="padding:7px 12px;border:1px solid #ddd;text-align:right;">R$&nbsp;${_recFmt(bruttoJantar)}</td>
          <td style="padding:7px 12px;border:1px solid #ddd;"></td>
        </tr>` : `<tr>
          <td style="padding:7px 12px;border:1px solid #ddd;color:#94a3b8;">* &nbsp; 0 JANTAS</td>
          <td style="padding:7px 12px;border:1px solid #ddd;text-align:right;color:#94a3b8;">R$&nbsp;-</td>
          <td style="padding:7px 12px;border:1px solid #ddd;"></td>
        </tr>`}
        <tr>
          <td style="padding:7px 12px;border:1px solid #ddd;">* &nbsp; ${folgas} FOLGA${folgas !== 1 ? 'S' : ''} / FERIADO${folgas !== 1 ? 'S' : ''} / ATESTADO${folgas !== 1 ? 'S' : ''}</td>
          <td style="padding:7px 12px;border:1px solid #ddd;"></td>
          <td style="padding:7px 12px;border:1px solid #ddd;text-align:right;${descFolgas > 0 ? 'color:#b91c1c;' : 'color:#94a3b8;'}">R$&nbsp;${descFolgas > 0 ? _recFmt(descFolgas) : '-'}</td>
        </tr>
        <tr>
          <td style="padding:7px 12px;border:1px solid #ddd;">* &nbsp; ${faltas} FALTA${faltas !== 1 ? 'S' : ''}</td>
          <td style="padding:7px 12px;border:1px solid #ddd;"></td>
          <td style="padding:7px 12px;border:1px solid #ddd;text-align:right;${descFaltas > 0 ? 'color:#b91c1c;' : 'color:#94a3b8;'}">R$&nbsp;${descFaltas > 0 ? _recFmt(descFaltas) : '-'}</td>
        </tr>
        <tr style="background:#f1f5f9;font-weight:700;">
          <td style="padding:8px 12px;border:1px solid #ddd;">Total:</td>
          <td style="padding:8px 12px;border:1px solid #ddd;text-align:right;">R$&nbsp;${_recFmt(totalBruto)}</td>
          <td style="padding:8px 12px;border:1px solid #ddd;text-align:right;color:#b91c1c;">R$&nbsp;${_recFmt(totalDesc)}</td>
        </tr>
        <tr style="background:#1e3a5f;color:#fff;font-weight:700;">
          <td style="padding:9px 12px;border:1px solid #1e3a5f;font-size:11px;letter-spacing:.5px;">TOTAL RECEBIDO:</td>
          <td colspan="2" style="padding:9px 12px;border:1px solid #1e3a5f;text-align:right;font-size:1.05rem;">R$&nbsp;${_recFmt(totalFinal)}</td>
        </tr>
      </tbody>
    </table>
  </td>
</tr>`;

    // Vale Alimentação extra line (fora do template literal acima)
    if (tipo === 'VR' && colab.folha_va && parseFloat(colab.folha_va_valor) > 0) {
        linhas += `<tr><td colspan="3" style="padding:0;"><table style="width:100%;border-collapse:collapse;"><tr style="background:#fef9c3;"><td style="padding:9px 16px;font-size:11px;font-weight:700;color:#854d0e;border-top:2px solid #f6d860;">VALE ALIMENTAÇÃO (VA):</td><td style="padding:9px 16px;text-align:right;font-size:14px;font-weight:800;color:#854d0e;border-top:2px solid #f6d860;">R$&nbsp;${_recFmt(parseFloat(colab.folha_va_valor))}</td></tr></table></td></tr>`;
    }

    } else if (tipo === 'VT') {
        titulo    = 'RECIBO DE VALE TRANSPORTE';
        beneficio = 'Vale Transporte';
        
        // Use exact same calculation variables as UI
        const diasUteisVT = dados.diasUteisVT || 0;
        const faltasVTN = dados.faltasVTN || 0;
        const extrasVT = dados.extrasVT || 0;
        const diasVT = Math.max(0, diasUteisVT - faltasVTN + extrasVT);
        
        totalFinal = diasVT * valTransp;
        if (dados.valVTEdit != null) totalFinal = parseFloat(dados.valVTEdit);
        linhas = `
<tr><td style="padding:7px 12px;border:1px solid #ddd;">Meio de Transporte</td><td style="padding:7px 12px;border:1px solid #ddd;text-align:center;">—</td><td style="padding:7px 12px;border:1px solid #ddd;text-align:right;">${colab.meio_transporte||'—'}</td></tr>
<tr><td style="padding:7px 12px;border:1px solid #ddd;">Dias Trabalhados</td><td style="padding:7px 12px;border:1px solid #ddd;text-align:center;">${diasVT}</td><td style="padding:7px 12px;border:1px solid #ddd;text-align:right;">${diasVT} dias</td></tr>
<tr><td style="padding:7px 12px;border:1px solid #ddd;">Valor por Dia</td><td style="padding:7px 12px;border:1px solid #ddd;text-align:center;">—</td><td style="padding:7px 12px;border:1px solid #ddd;text-align:right;">R$&nbsp;${_recFmt(valTransp)}</td></tr>
<tr style="background:#1e3a5f;color:#fff;font-weight:700;"><td colspan="2" style="padding:9px 12px;border:1px solid #1e3a5f;">TOTAL A RECEBER</td><td style="padding:9px 12px;border:1px solid #1e3a5f;text-align:right;font-size:1.05rem;">R$&nbsp;${_recFmt(totalFinal)}</td></tr>`;
        obs = 'Conforme Decreto nº 95.247/87. O desconto de até 6% do salário base pode ser aplicado conforme legislação vigente.';

    } else if (tipo === 'VC') {
        titulo    = 'RECIBO DE VALE COMBUSTÍVEL';
        beneficio = 'Vale Combustível';
        // Cálculo proporcional: apenas faltas (com e sem atestado) geram desconto
        // Folgas, feriados e trabalho externo NÃO são descontados
        // Diária = valor mensal / 30 dias
        const diariaVC = valTransp / 30;
        const faltasVC = dados.faltasVT || 0;
        const descVC   = faltasVC * diariaVC;
        totalFinal = Math.max(0, valTransp - descVC);
        if (dados.valVTEdit != null) totalFinal = parseFloat(dados.valVTEdit);
        linhas = `
<tr><td style="padding:7px 12px;border:1px solid #ddd;">Valor Integral Mensal</td><td style="padding:7px 12px;border:1px solid #ddd;text-align:center;">30 dias</td><td style="padding:7px 12px;border:1px solid #ddd;text-align:right;">R$&nbsp;${_recFmt(valTransp)}</td></tr>
<tr><td style="padding:7px 12px;border:1px solid #ddd;">Descontos</td><td style="padding:7px 12px;border:1px solid #ddd;text-align:center;">${faltasVC}</td><td style="padding:7px 12px;border:1px solid #ddd;text-align:right;color:#ef4444;">${descVC > 0 ? '-R$&nbsp;' + _recFmt(descVC) : '-'}</td></tr>
<tr style="background:#1e3a5f;color:#fff;font-weight:700;"><td colspan="2" style="padding:9px 12px;border:1px solid #1e3a5f;">TOTAL A RECEBER</td><td style="padding:9px 12px;border:1px solid #1e3a5f;text-align:right;font-size:1.05rem;">R$&nbsp;${_recFmt(totalFinal)}</td></tr>`;
        obs = '';
    }

    const via = () => `
<div class="via" style="page-break-after:always;">
  ${logoHtml}
  <div style="padding:14px 32px 24px 32px;">
    <table style="width:100%;border-collapse:collapse;font-size:11px;border:1.5px solid #1e3a5f;margin-bottom:0;">
      <tr style="background:#1e3a5f;color:#fff;">
        <td colspan="4" style="padding:6px 12px;font-weight:700;font-size:10.5px;letter-spacing:.5px;text-transform:uppercase;">
          Dados do Colaborador
        </td>
      </tr>
      <tr style="background:#f8fafc;">
        <td style="padding:6px 10px;font-weight:600;color:#475569;width:16%;font-size:10.5px;">Empresa:</td>
        <td style="padding:6px 10px;font-weight:700;font-size:11px;">AMERICA RENTAL EQUIPAMENTOS LTDA</td>
        <td style="padding:6px 10px;font-weight:600;color:#475569;width:10%;font-size:10.5px;">CNPJ:</td>
        <td style="padding:6px 10px;font-size:11px;">03.434.448/0001-01</td>
      </tr>
      <tr>
        <td style="padding:6px 10px;font-weight:600;color:#475569;font-size:10.5px;">Colaborador:</td>
        <td style="padding:6px 10px;font-weight:700;font-size:11px;">${nome}</td>
        <td style="padding:6px 10px;font-weight:600;color:#475569;font-size:10.5px;">CPF:</td>
        <td style="padding:6px 10px;font-size:11px;">${colab.cpf||'—'}</td>
      </tr>
      <tr style="background:#f8fafc;">
        <td style="padding:6px 10px;font-weight:600;color:#475569;font-size:10.5px;">Cargo:</td>
        <td style="padding:6px 10px;font-size:11px;">${colab.cargo||'—'}</td>
        <td style="padding:6px 10px;font-weight:600;color:#475569;font-size:10.5px;">Departamento:</td>
        <td style="padding:6px 10px;font-size:11px;">${colab.departamento||'—'}</td>
      </tr>
      <tr>
        <td style="padding:6px 10px;font-weight:600;color:#475569;font-size:10.5px;">Referência:</td>
        <td style="padding:6px 10px;font-weight:700;font-size:11px;">${refMesNome.toUpperCase()} / ${refAno}</td>
        <td style="padding:6px 10px;font-weight:600;color:#475569;font-size:10.5px;">Matrícula:</td>
        <td style="padding:6px 10px;font-size:11px;">${colab.matricula_esocial||colab.numero_registro||colab.id||'—'}</td>
      </tr>
    </table>

    <div style="text-align:center;background:#1e3a5f;color:#fff;padding:9px;font-size:13px;font-weight:700;letter-spacing:1.5px;margin:10px 0;">
      ${titulo}
    </div>

    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:10px;">
      <thead>
        <tr style="background:#e8edf5;">
          <th style="padding:7px 12px;border:1px solid #ddd;text-align:left;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:#374151;">Descrição</th>
          <th style="padding:7px 12px;border:1px solid #ddd;text-align:center;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:#374151;width:100px;">Quant.</th>
          <th style="padding:7px 12px;border:1px solid #ddd;text-align:right;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:#374151;width:175px;">Valor</th>
        </tr>
      </thead>
      <tbody>${linhas}</tbody>
    </table>

    ${obs?`<div style="font-size:10px;color:#64748b;background:#f8fafc;border-left:3px solid #94a3b8;padding:5px 10px;margin-bottom:10px;">⚠ ${obs}</div>`:''}
  </div>
</div>`;

    return `<div style="max-width:794px;margin:0 auto;">${via()}</div>`;
}

// ─── Geração Individual (usada pelos Geradores) ───────────────────────────────
window.gerarReciboIndividual = async function (tipo, colabId, mes, ano, valorVRParam) {
    const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');
    let colab = (_recibosAllColabs||[]).find(c => String(c.id)===String(colabId));
    if (!colab) {
        try {
            const r = await fetch(`${API_URL}/colaboradores/${colabId}`, { headers: { 'Authorization': `Bearer ${token}` } });
            colab = await r.json();
        } catch { alert('Colaborador não encontrado.'); return; }
    }
    const mesNome = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'][mes-1];
    const valorVR = valorVRParam || 35.00;
    const logo    = await _recGetLogo();
    // Dados vazios — usuário verá 0 e poderá imprimir após conferir
    const dados   = { diasTrabalhados: 0, diasVR: 0, faltas: 0, diasExtra: 0 };
    const benef   = tipo==='VR'?'Vale Refeição':tipo==='VT'?'Vale Transporte':'Vale Combustível';
    const nome    = _recNome(colab);

    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">
<title>${benef} — ${nome}</title>
<style>*{box-sizing:border-box;margin:0;padding:0;}body{font-family:Arial,Helvetica,sans-serif;font-size:12px;background:#fff;}
.bar{display:flex;}.via{page-break-inside:avoid;}@media print{.bar{display:none!important;}}</style>
</head><body>
<div class="bar" style="background:#1e3a5f;color:#fff;padding:10px 24px;align-items:center;justify-content:space-between;position:sticky;top:0;z-index:999;">
  <span style="font-weight:700;">${benef} — ${nome} — ${mesNome}/${ano}</span>
  <button onclick="window.print()" style="background:#fff;color:#1e3a5f;border:none;padding:7px 20px;border-radius:6px;font-weight:700;cursor:pointer;">🖨 Imprimir</button>
</div>
${_buildReciboBlock(tipo, colab, dados, mes, mesNome, ano, valorVR, logo)}
</body></html>`;

    const win = window.open('', '_blank', 'width=880,height=760');
    if (win) { win.document.write(html); win.document.close(); }
};

// ─── Toggle manual Justificado ↔ Externo na conferência de ponto ─────────────
// Chamado ao clicar em "Justificado ⇕" ou "Externo ⇕" na linha da conferência.
window._toggleJustExterno = function(colabId, date, rowId) {
    window._pontoTipoOverride = window._pontoTipoOverride || {};
    const key = String(colabId) + '_' + date;
    const isNowExterno = (window._pontoTipoOverride[key] !== 'externo');
    window._pontoTipoOverride[key] = isNowExterno ? 'externo' : 'justificado';

    // Atualiza visual caso esteja na mesma janela
    const tr = rowId ? document.getElementById(rowId) : null;
    if (tr) {
        tr.style.background = isNowExterno ? '#fffde7' : '#fee2e2';
        tr.style.color      = isNowExterno ? '#1e293b' : '#b91c1c';
    }

    // Recalcula contadores unificados do colaborador (Folgas VR, Faltas VR, Faltas VC, Jantar) e persiste
    const idNum = isNaN(Number(colabId)) ? colabId : Number(colabId);
    const s = _recibosSelecoes ? (_recibosSelecoes[idNum] || _recibosSelecoes[colabId]) : null;
    const c = (_recibosAllColabs || []).find(x => String(x.id) === String(colabId));
    const mes = parseInt(document.getElementById('rec-mes')?.value || (new Date().getMonth() + 1), 10);
    const ano = parseInt(document.getElementById('rec-ano')?.value || new Date().getFullYear(), 10);

    if (s && c && Array.isArray(s.apuracaoDiaria) && s.apuracaoDiaria.length > 0) {
        const resumo = _recalcularResumoVRVCDeApuracao(c, s.apuracaoDiaria, ano, mes);
        s.folgas   = resumo.folgas;
        s.folgasVR = resumo.folgasVR;
        s.faltasVR = resumo.faltasVR;
        s.folgasVT = resumo.folgasVT;
        s.faltasVT = resumo.faltasVT;
        s.faltas   = resumo.faltas;
        s.diasExtra = resumo.diasExtra;
        s.diasVR    = resumo.diasVR;
        _renderTabela();
        window._autoSalvarRecibo(c.id);
    }
};

window.abrirModalObservacao = function(colabId, colabNome) {
    const mes = parseInt(document.getElementById('rec-mes')?.value || new Date().getMonth()+1);
    const ano = parseInt(document.getElementById('rec-ano')?.value || new Date().getFullYear());
    
    const obsAtual = (window._recibosObservacoes || []).find(o => o.colaborador_id == colabId && o.mes == mes && o.ano == ano);
    
    let modal = document.getElementById('modal-obs-recibo');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-obs-recibo';
        modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:9999;';
        document.body.appendChild(modal);
    }
    
    modal.innerHTML = `
        <div style="background:#fff;border-radius:12px;width:400px;max-width:90%;box-shadow:0 10px 25px rgba(0,0,0,0.2);overflow:hidden;">
            <div style="padding:15px 20px;border-bottom:1px solid #f1f5f9;display:flex;justify-content:space-between;align-items:center;background:#f8fafc;">
                <h3 style="margin:0;font-size:1.1rem;color:#0f172a;font-weight:700;">Observação (${mes}/${ano})</h3>
                <button onclick="document.getElementById('modal-obs-recibo').style.display='none'" style="background:none;border:none;font-size:1.5rem;color:#94a3b8;cursor:pointer;padding:0;">&times;</button>
            </div>
            <div style="padding:20px;">
                <p style="margin:0 0 10px 0;font-size:0.9rem;color:#64748b;">Colaborador: <strong>${colabNome}</strong></p>
                <textarea id="obs-texto" rows="4" style="width:100%;padding:10px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.9rem;font-family:inherit;resize:vertical;outline:none;" placeholder="Digite a observação...">${obsAtual ? obsAtual.observacao : ''}</textarea>
            </div>
            <div style="padding:15px 20px;border-top:1px solid #f1f5f9;display:flex;justify-content:flex-end;gap:10px;">
                <button onclick="document.getElementById('modal-obs-recibo').style.display='none'" style="padding:8px 15px;border:1px solid #cbd5e1;background:#fff;border-radius:6px;cursor:pointer;font-weight:600;color:#64748b;">Cancelar</button>
                ${obsAtual ? `<button onclick="if(confirm('Deseja realmente excluir esta observação?')) { document.getElementById('obs-texto').value = ''; window.salvarObservacao(${colabId}, ${mes}, ${ano}); }" style="padding:8px 15px;border:none;background:#ef4444;color:#fff;border-radius:6px;cursor:pointer;font-weight:600;"><i class="ph ph-trash"></i> Excluir</button>` : ''}
                <button onclick="window.salvarObservacao(${colabId}, ${mes}, ${ano})" style="padding:8px 15px;border:none;background:#2563eb;color:#fff;border-radius:6px;cursor:pointer;font-weight:600;">Salvar Observação</button>
            </div>
        </div>
    `;
    modal.style.display = 'flex';
};

window.salvarObservacao = async function(colabId, mes, ano) {
    const texto = document.getElementById('obs-texto').value;
    const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');
    
    try {
        const res = await fetch(`${API_URL}/recibos/observacoes`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ colaborador_id: colabId, mes, ano, observacao: texto })
        });
        
        if (res.ok) {
            document.getElementById('modal-obs-recibo').style.display = 'none';
            if (typeof showToast !== 'undefined') showToast('Observação salva com sucesso', 'success');
            // Recarrega os dados
            await window.carregarHistoricoRecibos();
            if (typeof window.renderRecibosTable === 'function') {
                window.renderRecibosTable(); // re-render para atualizar as cores
            }
        } else {
            const data = await res.json();
            alert('Erro ao salvar: ' + (data.error || 'Desconhecido'));
        }
    } catch(e) {
        alert('Erro de conexão: ' + e.message);
    }
};

window.mostrarRegrasRecibos = function() {
    let modal = document.getElementById('modal-regras-recibo');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-regras-recibo';
        modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:9999;';
        document.body.appendChild(modal);
        
        modal.innerHTML = `
            <div style="background:#fff;border-radius:12px;width:750px;max-width:95%;height:85vh;box-shadow:0 10px 25px rgba(0,0,0,0.2);overflow:hidden;display:flex;flex-direction:column;text-align:left;">
                <div style="padding:15px 20px;border-bottom:1px solid #f1f5f9;display:flex;justify-content:space-between;align-items:center;background:#f8fafc;">
                    <h3 style="margin:0;font-size:1.1rem;color:#0f172a;font-weight:700;"><i class="ph ph-lightbulb" style="color:#eab308;margin-right:8px;"></i> Regras de Benefícios</h3>
                    <button onclick="document.getElementById('modal-regras-recibo').style.display='none'" style="background:none;border:none;font-size:1.5rem;color:#94a3b8;cursor:pointer;padding:0;">&times;</button>
                </div>
                <div style="padding:20px;overflow-y:auto;flex:1;font-size:0.9rem;color:#334155;line-height:1.6;">
                    <h4 style="color:#0f172a;margin-top:0;">🍔 1. Vale Refeição (VR)</h4>
                    <p><strong>Cálculo do Crédito (Dias do Mês Seguinte):</strong><br>
                    O crédito base de VR é pago de forma antecipada para o mês seguinte (ex: Folha de Agosto paga os dias úteis/corridos de Setembro).</p>
                    
                    <p><strong>Período de Apuração de Descontos:</strong> Do dia <strong>01 ao último dia</strong> do mês de fechamento.</p>

                    <p><strong>Regra de Carga Horária Mínima:</strong><br>
                    O colaborador recebe VR em <strong>qualquer dia em que trabalhou 2 horas ou mais (120 minutos)</strong>, independente do dia da semana, da escala ou de ser folga/sábado/domingo.<br>
                    * Mínimo de <strong>2 horas (120 minutos)</strong> trabalhadas &rarr; garante o VR do dia.<br>
                    * <strong>Menos de 2 horas trabalhadas:</strong> O dia conta como folga e gera desconto no VR.<br>
                    * <strong>Não trabalhou:</strong> Conta como falta ou folga (conforme a escala) e gera desconto.</p>

                    <p><strong>Faltas, Atestados e Justificativas no VR:</strong><br>
                    * <strong>Folgas VR:</strong> Reúne os dias de folga, feriados, férias e também os <strong>atestados / ausências justificadas sem horas</strong>.<br>
                    * <strong>Faltas VR:</strong> Contabiliza exclusivamente as <strong>faltas não justificadas</strong>.<br>
                    * <strong>Atestado/Justificativa com horas registradas (≥ 2h):</strong> Conta como dia trabalhado (não desconta).<br>
                    * <strong>Atestado/Justificativa em dia de folga da escala:</strong> Ignora a justificativa e mantém como folga (cinza).<br>
                    * <strong>Trabalho Externo e Erro no Ponto:</strong> NÃO descontam o VR.</p>

                    <hr style="border:0;border-top:1px solid #e2e8f0;margin:20px 0;">

                    <h4 style="color:#0f172a;">🚌 2. Vale Transporte (VT)</h4>
                    <p><strong>Período de Apuração (Diferente):</strong> Do dia <strong>26 do mês anterior ao dia 25 do mês atual</strong> (na conferência, uma linha preta em negrito separa os dias do mês anterior dos dias do mês atual).</p>
                    <p><strong>Cálculo:</strong> Baseado exclusivamente nos dias úteis da escala em que o colaborador precisou se deslocar.<br>
                    * O sistema calcula quantos <strong>Dias Úteis</strong> haviam na janela 26 a 25.<br>
                    * Se o colaborador <strong>faltar</strong> num dia útil (mesmo justificado), leva falta no VT.<br>
                    * Se o colaborador <strong>trabalhar numa folga</strong>, ganha um dia <strong>Extra</strong> de VT.<br>
                    * <strong>Sem Regra de Horas:</strong> Se foi trabalhar, mesmo por 10 minutos, o VT não é descontado.<br>
                    * <strong>Férias:</strong> Não desconta como falta, apenas não conta como dia útil de escala (folga).</p>

                    <hr style="border:0;border-top:1px solid #e2e8f0;margin:20px 0;">

                    <h4 style="color:#0f172a;">⛽ 3. Vale Combustível (VC)</h4>
                    <p><strong>Período de Apuração:</strong> Do dia <strong>01 ao último dia</strong> do mês de fechamento (Igual ao VR).</p>
                    <p><strong>Cálculo Base 30 Dias:</strong><br>
                    * O VC sempre considera uma base fixa de pagamento mensal integral.</p>
                    <p><strong>Descontos:</strong><br>
                    * <strong>Faltas VC:</strong> Tanto as faltas não justificadas quanto os <strong>atestados / ausências justificadas sem trabalho</strong> descontam no VC.<br>
                    * <strong>Folgas:</strong> Dias de folga e feriados (inclusive quando houver justificativa lançada no dia de folga) <strong>NÃO</strong> descontam do VC.<br>
                    * <strong>Férias:</strong> Entram como Falta e descontam o VC proporcionalmente.</p>

                    <hr style="border:0;border-top:1px solid #e2e8f0;margin:20px 0;">

                    <h4 style="color:#0f172a;">🍽️ 4. Benefício de Jantar</h4>
                    <p>O Jantar e o destaque <span style="background:#cb79ff;padding:2px 6px;border-radius:4px;font-weight:bold;color:#fff;">ROXO</span> da conferência usam exatamente a mesma regra (apenas de 01 até o último dia do mês, tendo prioridade sobre batida manual laranja):</p>
                    <p><strong>Regras para Liberação do Jantar:</strong><br>
                    1. <strong>Dias Normais (Seg a Sex):</strong> Cumprir a jornada prevista <strong>+ 3 horas extras (a partir de 3h00 em ponto)</strong> E totalizar no mínimo <strong>9 horas</strong> trabalhadas no dia. <strong>Tanto a chegada antecipada quanto a saída após o horário contam.</strong><br>
                    2. <strong>Sábados (Jornadas Curtas &le; 5h):</strong> Atingir no mínimo <strong>11 horas e 1 minuto</strong> de trabalho (661 minutos).<br>
                    3. <strong>Domingos, Folgas, Feriados e Intermitentes:</strong> Exige no mínimo <strong>12 horas totais</strong> trabalhadas no dia.</p>
                    <p><strong>Departamentos do Tipo Administrativo:</strong> <strong>NUNCA recebem jantar</strong> (com exceção do departamento de <strong>Logística</strong>).</p></div>
            </div>
        `;
    }
    modal.style.display = 'flex';
};
