/**
 * ============================================================================
 * MÓDULO: COMERCIAL → APROVAÇÃO (Kanban)
 * Colunas do Kanban:
 *   1. Solicitação (com barra de SLA correndo de 15 minutos, igual ao SAC)
 *   2. Respondida  (movimentação automática ao responder nos Comentários pela Logística)
 *   3. Aprovado
 *   4. Reprovado
 * ============================================================================
 */
(function () {
    'use strict';

    const COLUNAS_KANBAN = [
        { key: 'Solicitação',        titulo: 'Solicitação',        cor: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe', icon: 'ph-paper-plane-tilt' },
        { key: 'Respondida',         titulo: 'Respondida',         cor: '#0284c7', bg: '#f0f9ff', border: '#bae6fd', icon: 'ph-chat-circle-text' },
        { key: 'Aguardando Cliente', titulo: 'Aguardando Cliente', cor: '#d97706', bg: '#fffbeb', border: '#fde68a', icon: 'ph-hourglass-medium' },
        { key: 'Aprovado',           titulo: 'Aprovado',           cor: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0', icon: 'ph-check-circle' },
        { key: 'Reprovado',          titulo: 'Reprovado',          cor: '#dc2626', bg: '#fef2f2', border: '#fecaca', icon: 'ph-x-circle' }
    ];

    window.COMERCIAL_APROVACAO_COLUNAS = COLUNAS_KANBAN;

    const COLUNAS_KANBAN_VALORES = [
        { key: 'Solicitação',          titulo: 'Solicitação',          cor: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe', icon: 'ph-paper-plane-tilt' },
        { key: 'Aguardando Comercial', titulo: 'Aguardando Comercial', cor: '#d97706', bg: '#fffbeb', border: '#fde68a', icon: 'ph-chat-circle-text' },
        { key: 'Aprovado',             titulo: 'Aprovado',             cor: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0', icon: 'ph-check-circle' },
        { key: 'Reprovado',            titulo: 'Reprovado',            cor: '#dc2626', bg: '#fef2f2', border: '#fecaca', icon: 'ph-x-circle' }
    ];
    window.COMERCIAL_APROVACAO_VALORES_COLUNAS = COLUNAS_KANBAN_VALORES;

    const SLA_APROVACAO_LIMITE_MS = 15 * 60 * 1000; // 15 minutos

    // Tipos de proposta sem ícone (Anexo 1)
    const TIPOS_PROPOSTA_APROVACAO = [
        { value: 'OBRA MENSAL',    label: 'OBRA MENSAL' },
        { value: 'OBRA QUINZENAL', label: 'OBRA QUINZENAL' },
        { value: 'OBRA SEMANAL',   label: 'OBRA SEMANAL' },
        { value: 'EVENTO',         label: 'EVENTO' },
        { value: 'LIMPA FOSSA',    label: 'LIMPA FOSSA' }
    ];

    const EQUIPAMENTOS_OS_OBRA = [
        { codigo: 'STD OBRA',                icone: '💙', label: '💙 STD OBRA' },
        { codigo: 'LX OBRA',                 icone: '🟦', label: '🟦 LX OBRA' },
        { codigo: 'EXL OBRA',                icone: '🔵', label: '🔵 EXL OBRA' },
        { codigo: 'PCD OBRA',                icone: '♿', label: '♿ PCD OBRA' },
        { codigo: 'CHUVEIRO OBRA',           icone: '🚿', label: '🚿 CHUVEIRO OBRA' },
        { codigo: 'HIDRÁULICO OBRA',         icone: '🚽', label: '🚽 HIDRÁULICO OBRA' },
        { codigo: 'MICTÓRIO OBRA',           icone: '💦', label: '💦 MICTÓRIO OBRA' },
        { codigo: 'PBII OBRA',               icone: '🧼', label: '🧼 PBII OBRA' },
        { codigo: 'PBIII OBRA',              icone: '🧼', label: '🧼 PBIII OBRA' },
        { codigo: 'GUARITA INDIVIDUAL OBRA', icone: '⬜', label: '⬜ GUARITA INDIVIDUAL OBRA' },
        { codigo: 'GUARITA DUPLA OBRA',      icone: '⚪', label: '⚪ GUARITA DUPLA OBRA' },
        { codigo: 'LIMPA FOSSA OBRA',        icone: '💧', label: '💧 LIMPA FOSSA OBRA' },
        { codigo: 'CARRINHO',                icone: '🛤', label: '🛤 CARRINHO' },
        { codigo: 'CAIXA DAGUA',             icone: '🧊', label: '🧊 CAIXA DAGUA' }
    ];

    const EQUIPAMENTOS_OS_EVENTO = [
        { codigo: 'STD EVENTO',                icone: '💜', label: '💜 STD EVENTO' },
        { codigo: 'LX EVENTO',                 icone: '🟣', label: '🟣 LX EVENTO' },
        { codigo: 'EXL EVENTO',                icone: '🟣', label: '🟣 EXL EVENTO' },
        { codigo: 'PCD EVENTO',                icone: '♿', label: '♿ PCD EVENTO' },
        { codigo: 'CHUVEIRO EVENTO',           icone: '🚿', label: '🚿 CHUVEIRO EVENTO' },
        { codigo: 'HIDRÁULICO EVENTO',         icone: '🚽', label: '🚽 HIDRÁULICO EVENTO' },
        { codigo: 'MICTÓRIO EVENTO',           icone: '💦', label: '💦 MICTÓRIO EVENTO' },
        { codigo: 'PBII EVENTO',               icone: '🧼', label: '🧼 PBII EVENTO' },
        { codigo: 'PBIII EVENTO',              icone: '🧼', label: '🧼 PBIII EVENTO' },
        { codigo: 'GUARITA INDIVIDUAL EVENTO', icone: '⬜', label: '⬜ GUARITA INDIVIDUAL EVENTO' },
        { codigo: 'GUARITA DUPLA EVENTO',      icone: '⚪', label: '⚪ GUARITA DUPLA EVENTO' },
        { codigo: 'LIMPA FOSSA EVENTO',        icone: '💧', label: '💧 LIMPA FOSSA EVENTO' },
        { codigo: 'CARRINHO',                  icone: '🛤', label: '🛤 CARRINHO' },
        { codigo: 'CAIXA DAGUA',               icone: '🧊', label: '🧊 CAIXA DAGUA' }
    ];

    const CORES_SCORE_CREDITHUB = {
        A: '#15803d', // Verde escuro (Excelente)
        B: '#16a34a', // Verde (Bom)
        C: '#ca8a04', // Amarelo / Âmbar (Regular)
        D: '#ea580c', // Laranja (Atenção)
        E: '#dc2626', // Vermelho (Alto Risco)
        F: '#991b1b'  // Vermelho escuro (Risco Muito Elevado)
    };

    const state = {
        abaPrincipal: 'logistica', // 'logistica' | 'valores'
        aprovacoes: [],
        aprovacoesValores: [],
        buscaTexto: '',
        filtroUsuario: '',
        filtroUsuarioUidAplicado: null,
        filtroUsuarioModoAplicado: null,
        filtroUsuarioAlteradoManualmente: false,
        contextoUsuarioServidor: null,
        apenasUrgentes: false,
        draggingId: null,
        draggingValoresId: null,
        slaTimerId: null,
        autoRefreshTimerId: null
    };

    function obterPermissoesAbasAprovacao() {
        if (ehUsuarioThaisRicci()) {
            return { logistica: true, logisticaSolicitacao: true, logisticaAprovacao: true, valores: true, valoresUsuario: true, valoresGestor: true };
        }
        const perms = window.comercialAprovacaoPerms;
        if (perms && typeof perms === 'object') {
            const lAprov = Boolean(perms.logisticaAprovacao);
            const lSolic = Boolean(perms.logisticaSolicitacao || perms.logistica);
            const vGestor = Boolean(perms.valoresGestor);
            const vUser = Boolean(perms.valoresUsuario || perms.valores);
            return {
                logistica: Boolean(lSolic || lAprov),
                logisticaSolicitacao: lSolic,
                logisticaAprovacao: lAprov,
                valores: Boolean(vUser || vGestor),
                valoresUsuario: vUser,
                valoresGestor: vGestor
            };
        }
        return { logistica: true, logisticaSolicitacao: true, logisticaAprovacao: false, valores: true, valoresUsuario: true, valoresGestor: false };
    }

    function obterContextoServidorUsuarioAtivo() {
        const ctx = state.contextoUsuarioServidor;
        if (!ctx || typeof ctx !== 'object') return null;
        const currId = window.currentUser && window.currentUser.id ? Number(window.currentUser.id) : 0;
        const ctxId = ctx.usuario_id ? Number(ctx.usuario_id) : 0;
        if (currId > 0 && ctxId > 0 && currId !== ctxId) {
            return null;
        }
        return ctx;
    }

    function obterNomeMeuUsuarioLogadoAprovacao() {
        const ctxAtivo = obterContextoServidorUsuarioAtivo();
        if (ctxAtivo && ctxAtivo.nome_colaborador) {
            return String(ctxAtivo.nome_colaborador).trim();
        }
        const topNameEl = document.getElementById('user-name-display') || document.querySelector('.user-name');
        if (topNameEl && String(topNameEl.textContent || '').trim()) {
            return String(topNameEl.textContent || '').trim();
        }
        if (window.currentUser) {
            return String(window.currentUser.nome_completo || window.currentUser.nome || window.currentUser.username || '').trim();
        }
        return '';
    }

    function ehUsuarioGestorDeAlgumaAreaAprovacao() {
        if (typeof window.estaSimulandoUsuarioNormalThais === 'function' && window.estaSimulandoUsuarioNormalThais()) {
            return false;
        }
        if (ehUsuarioThaisRicci()) return true;
        if (window.isTopAdmin) return true;

        // 1. Permissões explícitas de aprovação: Aprovação Logística (Aprovação) ou Aprovação de Valores (Gestor)
        const p = obterPermissoesAbasAprovacao();
        if (p.logisticaAprovacao || p.valoresGestor) return true;
        if (window.activeUserPerms && (
            window.activeUserPerms['comercial-aprovacao-logistica-aprovacao'] ||
            window.activeUserPerms['comercial-aprovacao-valores-gestor']
        )) {
            return true;
        }

        // 2. Contexto validado pelo servidor (Gestor de qualquer departamento, Aprovação Logística (Aprovação) ou Aprovação de Valores (Gestor))
        const ctxAtivo = obterContextoServidorUsuarioAtivo();
        if (ctxAtivo && (
            ctxAtivo.entrar_sem_filtro_usuario === true ||
            ctxAtivo.eh_gestor_qualquer_area === true ||
            ctxAtivo.pode_aprovar_valores === true ||
            ctxAtivo.pode_aprovar_logistica === true
        )) {
            return true;
        }

        // 3. Gestores de departamentos identificados no frontend
        if (typeof window.usuarioEhGestorComercialAtivo === 'function' && window.usuarioEhGestorComercialAtivo()) {
            return true;
        }
        if (Array.isArray(window._myManagedDeptsGlob) && window._myManagedDeptsGlob.length > 0) {
            return true;
        }

        const u = window.currentUser || {};
        if (
            u.role === 'admin' ||
            u.role === 'Administrador' ||
            u.role === 'Diretoria' ||
            u.departamento === 'Diretoria' ||
            normStr(u.grupo_nome || '').includes('gestor') ||
            normStr(u.grupo_nome || '').includes('diretor')
        ) {
            return true;
        }
        return false;
    }

    function sincronizarFiltroUsuarioPadraoAprovacao() {
        const u = window.currentUser || {};
        const uidAtual = String(u.id || u.username || 'anon').trim().toLowerCase();
        const entrarSemFiltro = ehUsuarioGestorDeAlgumaAreaAprovacao();
        const modoAtual = `${uidAtual}::${entrarSemFiltro ? 'sem_filtro' : 'comum'}`;

        if (state.filtroUsuarioUidAplicado !== uidAtual) {
            state.filtroUsuarioUidAplicado = uidAtual;
            state.filtroUsuarioModoAplicado = modoAtual;
            state.filtroUsuarioAlteradoManualmente = false;
            state.filtroUsuario = entrarSemFiltro ? '' : obterNomeMeuUsuarioLogadoAprovacao();
            return;
        }

        if (state.filtroUsuarioModoAplicado !== modoAtual) {
            state.filtroUsuarioModoAplicado = modoAtual;
            if (!state.filtroUsuarioAlteradoManualmente) {
                state.filtroUsuario = entrarSemFiltro ? '' : obterNomeMeuUsuarioLogadoAprovacao();
            }
        } else if (!entrarSemFiltro && !state.filtroUsuarioAlteradoManualmente && !state.filtroUsuario) {
            const meuNome = obterNomeMeuUsuarioLogadoAprovacao();
            if (meuNome) state.filtroUsuario = meuNome;
        }
    }

    function passaFiltroUsuarioSolicitante(item) {
        const f = normStr(state.filtroUsuario).replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (!f) return true;
        const autor = normStr(item?.criado_por || '').replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (!autor) return false;
        if (autor === f || autor.includes(f) || f.includes(autor)) return true;
        const pFiltro = f.split(' ').filter(w => w.length >= 2);
        const pAutor = autor.split(' ').filter(w => w.length >= 2);
        if (pFiltro.length >= 2 && pFiltro.every(w => pAutor.includes(w))) return true;
        if (pAutor.length >= 2 && pAutor.every(w => pFiltro.includes(w))) return true;
        return false;
    }

    function obterOpcoesUsuariosSolicitantes() {
        const mapa = new Map();
        const registrar = (nomeRaw, fotoRaw, colabIdRaw) => {
            const nome = String(nomeRaw || '').trim();
            if (!nome) return;
            const k = normStr(nome).replace(/\s+/g, ' ');
            if (!k) return;
            const foto = String(fotoRaw || (colabIdRaw ? `/api/colaboradores/foto/${colabIdRaw}` : '')).trim();
            const atual = mapa.get(k);
            if (!atual) {
                mapa.set(k, { nome, foto_url: foto });
            } else {
                if (nome.length > atual.nome.length) atual.nome = nome;
                if (!atual.foto_url && foto) atual.foto_url = foto;
            }
        };
        (state.aprovacoes || []).forEach(a => registrar(a.criado_por, a.criado_por_foto_url, a.criado_por_colaborador_id));
        (state.aprovacoesValores || []).forEach(a => registrar(a.criado_por, a.criado_por_foto_url, a.criado_por_colaborador_id));
        const meuNome = obterNomeMeuUsuarioLogadoAprovacao();
        if (meuNome) {
            const minhaFoto = (state.contextoUsuarioServidor && state.contextoUsuarioServidor.foto_url) || '';
            const meuColabId = (state.contextoUsuarioServidor && state.contextoUsuarioServidor.colaborador_id) || null;
            registrar(meuNome, minhaFoto, meuColabId);
        }
        return Array.from(mapa.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    }

    if (!window._caprvUserFilterOutsideListenerBound) {
        window._caprvUserFilterOutsideListenerBound = true;
        const fecharDropUserFilter = (ev) => {
            const wrap = document.getElementById('caprv-user-filter-wrap');
            const drop = document.getElementById('caprv-user-filter-dropdown');
            if (!drop || drop.style.display === 'none') return;
            if (!wrap || !wrap.contains(ev.target)) {
                drop.style.display = 'none';
            }
        };
        document.addEventListener('mousedown', fecharDropUserFilter, true);
        document.addEventListener('focusin', fecharDropUserFilter, true);
    }

    function garantirAbaPrincipalPermitida() {
        const p = obterPermissoesAbasAprovacao();
        if (window._comercialAprovacaoAbaInicial) {
            const pedida = window._comercialAprovacaoAbaInicial;
            window._comercialAprovacaoAbaInicial = null;
            if (pedida === 'valores' && p.valores) state.abaPrincipal = 'valores';
            else if (pedida === 'logistica' && p.logistica) state.abaPrincipal = 'logistica';
        }
        if (state.abaPrincipal === 'logistica' && !p.logistica && p.valores) {
            state.abaPrincipal = 'valores';
        } else if (state.abaPrincipal === 'valores' && !p.valores && p.logistica) {
            state.abaPrincipal = 'logistica';
        }
    }

    function normStr(s) {
        return String(s || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();
    }

    function esc(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function escJsSingle(s) {
        return String(s ?? '')
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r?\n/g, ' ');
    }

    function ehUsuarioThaisRicci() {
        if (typeof window.estaVisualizandoComoOutroUsuarioThais === 'function' && window.estaVisualizandoComoOutroUsuarioThais()) {
            return false;
        }
        try {
            const candidatos = [];
            if (window.currentUser) {
                candidatos.push(window.currentUser.username, window.currentUser.email, window.currentUser.nome, window.currentUser.nome_completo);
            }
            const lsUser = localStorage.getItem('erp_user') || localStorage.getItem('user');
            if (lsUser) {
                try {
                    const u = JSON.parse(lsUser);
                    candidatos.push(u.username, u.email, u.nome, u.nome_completo);
                } catch (_) {
                    candidatos.push(lsUser);
                }
            }
            const topNameEl = document.getElementById('user-name-display') || document.querySelector('.user-name');
            if (topNameEl && topNameEl.textContent) {
                candidatos.push(topNameEl.textContent);
            }
            if (typeof window.estaSimulandoUsuarioNormalThais === 'function' && window.estaSimulandoUsuarioNormalThais()) {
                return false;
            }
            return candidatos.some(c => {
                const n = normStr(c);
                if (!n) return false;
                return n === 'thais.ricci' || n.startsWith('thais.ricci@') || (n.includes('thais') && n.includes('ricci'));
            });
        } catch (_) {
            return false;
        }
    }

    function limparIconeCliente(nome) {
        let str = String(nome || '')
            .replace(/[\uFFFD\uD800-\uDFFF]/g, '')
            .replace(/^(?:💎|🥇|🥈|🥉|\s)+/u, '')
            .trim();
        if (typeof window.limparPrefixoGrupoCliente === 'function') {
            str = window.limparPrefixoGrupoCliente(str);
        }
        return String(str || '').replace(/[\uFFFD\uD800-\uDFFF]/g, '').trim();
    }

    function obterIconeGrupoSeguro(grupoRaw) {
        const g = normStr(grupoRaw);
        if (!g) return '';
        if (g.includes('diamante') || g.startsWith('1')) return '💎';
        if (g.includes('ouro') || g.startsWith('2')) return '🥇';
        if (g.includes('prata') || g.startsWith('3')) return '🥈';
        if (g.includes('bronze') || g.startsWith('4')) return '🥉';
        return '';
    }

    function formatarClienteComIcone(nome, grupoOpcional = '') {
        const limpo = limparIconeCliente(nome);
        if (!limpo) return '—';
        let icone = obterIconeGrupoSeguro(grupoOpcional);
        if (!icone && Array.isArray(window._clientesCache) && window._clientesCache.length > 0) {
            const alvo = normStr(limpo);
            const cli = window._clientesCache.find(c =>
                normStr(limparIconeCliente(c.nome_razao_social)) === alvo ||
                normStr(limparIconeCliente(c.nome_fantasia)) === alvo
            );
            if (cli) {
                icone = obterIconeGrupoSeguro(cli.grupo_clientes || cli.grupo_cliente || cli.classificacao);
            }
        }
        if (!icone && typeof window.formatarNomeClienteComIcone === 'function') {
            const res = window.formatarNomeClienteComIcone(limpo, grupoOpcional);
            return String(res || limpo).replace(/[\uFFFD]/g, '').trim();
        }
        return icone ? `${icone} ${limpo}` : limpo;
    }

    function fmtDataHoraBr(isoStr) {
        if (!isoStr) return '—';
        const s = String(isoStr).trim();
        const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}:\d{2}))?/);
        if (m) {
            return `${m[3]}/${m[2]}/${m[1]}${m[4] ? ' ' + m[4] : ''}`;
        }
        return s;
    }

    function parseListaEnderecosInstalacao(raw) {
        if (Array.isArray(raw)) {
            const seenA = new Set();
            const outA = [];
            raw.forEach(item => {
                const s = String(item || '').trim();
                if (!s) return;
                s.split('|').forEach(part => {
                    const p = String(part || '').trim();
                    if (!p) return;
                    const k = normStr(p);
                    if (!seenA.has(k)) {
                        seenA.add(k);
                        outA.push(p);
                    }
                });
            });
            return outA;
        }
        const str = String(raw || '').trim();
        if (!str) return [];
        const seen = new Set();
        const out = [];
        str.split('|').forEach(part => {
            const p = String(part || '').trim();
            if (!p) return;
            const k = normStr(p);
            if (!seen.has(k)) {
                seen.add(k);
                out.push(p);
            }
        });
        return out;
    }

    function renderChipsEnderecosDraftHtml(enderecosDraft) {
        if (!Array.isArray(enderecosDraft) || !enderecosDraft.length) {
            return `<div style="font-size:0.75rem; color:#94a3b8; font-style:italic; padding:4px 2px;">Nenhum endereço de instalação adicionado ainda.</div>`;
        }
        return enderecosDraft.map((endStr, idx) => `
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; background:#fff7ed; border:1px solid #fed7aa; border-radius:6px; padding:4px 8px; font-size:0.77rem; color:#0f172a;">
                <div style="display:flex; align-items:center; gap:6px; min-width:0;">
                    <i class="ph ph-map-pin" style="color:#ea580c; flex-shrink:0;"></i>
                    <span style="font-weight:700; word-break:break-word;">${enderecosDraft.length > 1 ? `<strong style="color:#ea580c;">${idx + 1}º:</strong> ` : ''}${esc(endStr)}</span>
                </div>
                <button type="button" onclick="window._removerEnderecoModalAprov(${idx})"
                    title="Remover este endereço"
                    style="background:#fef2f2; color:#dc2626; border:1px solid #fecaca; border-radius:4px; width:22px; height:22px; font-size:0.8rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">&times;</button>
            </div>
        `).join('');
    }

    /**
     * Calcula os detalhes da barra de SLA de 15 minutos (padrão SAC) para cards na coluna "Solicitação".
     */
    function resolverSlaStartMs(aprv) {
        if (aprv && Number(aprv.sla_inicio_ms) > 1000000000000) {
            return Number(aprv.sla_inicio_ms);
        }
        const raw = String((aprv && (aprv.sla_inicio_em || aprv.criado_em)) || '').trim();
        if (!raw) return Date.now();
        const iso = raw.includes('T') ? raw : (raw.replace(' ', 'T') + '-03:00');
        const ms = Date.parse(iso);
        return !isNaN(ms) ? ms : Date.now();
    }

    function formatarTempoSlaMMSS(msAbs) {
        const totalSec = Math.floor(Math.max(0, msAbs) / 1000);
        const hh = Math.floor(totalSec / 3600);
        const mm = Math.floor((totalSec % 3600) / 60).toString().padStart(2, '0');
        const ss = (totalSec % 60).toString().padStart(2, '0');
        return hh > 0 ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;
    }

    function calcularDetalhesSlaPorStartMs(startMs) {
        const agora = Date.now();
        const elapsedMs = Math.max(0, agora - startMs);
        const remainMs = SLA_APROVACAO_LIMITE_MS - elapsedMs;
        const isOverdue = remainMs < 0;
        const consumedPct = isOverdue ? 100 : Math.min(100, Math.max(0, Math.round((elapsedMs / SLA_APROVACAO_LIMITE_MS) * 100)));

        let barColor;
        if (isOverdue) barColor = '#dc2626';
        else if (consumedPct <= 40) barColor = '#15803d';
        else if (consumedPct <= 70) barColor = '#2563eb';
        else barColor = '#d97706';

        const label = isOverdue
            ? `-${formatarTempoSlaMMSS(Math.abs(remainMs))} (SLA estourado)`
            : `⏳ ${formatarTempoSlaMMSS(remainMs)}`;

        return {
            startMs,
            elapsedMs,
            remainMs,
            isOverdue,
            consumedPct,
            barColor,
            label
        };
    }

    function parseDataHoraBrMs(rawVal) {
        const raw = String(rawVal || '').trim();
        if (!raw) return 0;
        const iso = raw.includes('T') ? raw : (raw.replace(' ', 'T') + '-03:00');
        const ms = Date.parse(iso);
        return !isNaN(ms) ? ms : 0;
    }

    function fmtIsoDataBrCard(isoVal) {
        const s = String(isoVal || '').trim().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
        const [y, m, d] = s.split('-');
        return `${d}/${m}/${y}`;
    }

    function iniciarTickerSlaAprovacao() {
        if (state.slaTimerId) return;
        state.slaTimerId = setInterval(() => {
            const nodes = document.querySelectorAll('.caprv-sla-wrap[data-sla-start-ms]');
            nodes.forEach(node => {
                const startMs = Number(node.getAttribute('data-sla-start-ms'));
                if (!startMs) return;
                const sla = calcularDetalhesSlaPorStartMs(startMs);
                const fillEl = node.querySelector('.caprv-sla-fill');
                const lblEl = node.querySelector('.caprv-sla-label');
                if (fillEl) {
                    fillEl.style.width = `${sla.consumedPct}%`;
                    fillEl.style.background = sla.barColor;
                }
                if (lblEl) {
                    lblEl.textContent = sla.label;
                    lblEl.style.color = sla.barColor;
                }
            });

            const waitNodes = document.querySelectorAll('.caprv-wait-wrap[data-wait-start-ms]');
            if (waitNodes.length) {
                const agoraMs = Date.now();
                waitNodes.forEach(wNode => {
                    const wStart = Number(wNode.getAttribute('data-wait-start-ms'));
                    if (!wStart) return;
                    const lblW = wNode.querySelector('.caprv-wait-label');
                    if (lblW) {
                        lblW.textContent = formatarTempoSlaMMSS(Math.max(0, agoraMs - wStart));
                    }
                });
            }
        }, 1000);
    }

    function iniciarAutoRefreshKanbanAprovacao() {
        if (state.autoRefreshTimerId) return;
        state.autoRefreshTimerId = setInterval(async () => {
            try {
                const container = document.getElementById('view-comercial-aprovacao');
                if (!container || container.offsetParent === null) return;
                if (state.draggingId || state.draggingValoresId) return;
                if (document.getElementById('caprv-modal-overlay') || document.getElementById('modal-aprovacao-entrega-propostas-overlay')) return;
                await Promise.all([
                    carregarAprovacoesServidor(),
                    carregarAprovacoesValoresServidor()
                ]);
                renderKanbanBoard();
            } catch (_) {}
        }, 30000);
    }

    function obterEquipamentosCatalogoPorTipo(tipoProposta) {
        const t = normStr(tipoProposta);
        if (t.includes('evento')) {
            return EQUIPAMENTOS_OS_EVENTO;
        }
        return EQUIPAMENTOS_OS_OBRA;
    }

    function formatarNomeEquipamentoComIcone(nomeRaw, tipoProposta = '') {
        const raw = String(nomeRaw || '').trim();
        if (!raw) return '';

        const tProp = normStr(tipoProposta);
        const n = normStr(raw);
        const temCodObra = /\bO0\d[A-Z]*(?:ZC|ZA|ZV|VZ)\b/i.test(raw);
        const explicitoEvento = n.includes('evento') || (tProp.includes('evento') && !n.includes('obra') && !temCodObra);
        const sufixo = explicitoEvento ? 'EVENTO' : 'OBRA';

        const todos = [...EQUIPAMENTOS_OS_OBRA, ...EQUIPAMENTOS_OS_EVENTO];
        const achadoDireto = todos.find(item => normStr(item.codigo) === n || normStr(item.label) === n);
        if (achadoDireto) {
            if (tProp) {
                const catAlvo = explicitoEvento ? EQUIPAMENTOS_OS_EVENTO : EQUIPAMENTOS_OS_OBRA;
                const prefixoMod = achadoDireto.codigo.replace(/\s+(?:OBRA|EVENTO)$/i, '').trim();
                const equivalente = catAlvo.find(item => item.codigo.replace(/\s+(?:OBRA|EVENTO)$/i, '').trim() === prefixoMod);
                if (equivalente) return equivalente.label;
            }
            return achadoDireto.label;
        }

        if (n.includes('carrinho')) return '🛤 CARRINHO';
        if (n.includes('caixa') && n.includes('agua')) return '🧊 CAIXA DAGUA';
        if (n.includes('fossa') || n.includes('succao') || n.includes('caminhao')) return `💧 LIMPA FOSSA ${sufixo}`;
        if (n.includes('extra lux') || /\b(exl|elx)\b/.test(n)) {
            const ic = sufixo === 'OBRA' ? '🔵' : '🟣';
            return `${ic} EXL ${sufixo}`;
        }
        if (n.includes('luxo') || n.includes('luxury') || /\blx\b/.test(n)) {
            const ic = sufixo === 'OBRA' ? '🟦' : '🟣';
            return `${ic} LX ${sufixo}`;
        }
        if (n.includes('pcd') || n.includes('pne') || n.includes('deficiente') || n.includes('acessivel')) return `♿ PCD ${sufixo}`;
        if (n.includes('chuveiro')) return `🚿 CHUVEIRO ${sufixo}`;
        if (n.includes('hidraulic')) return `🚽 HIDRÁULICO ${sufixo}`;
        if (n.includes('mictorio') || n.includes('kros')) return `💦 MICTÓRIO ${sufixo}`;
        if (n.includes('pbiii') || n.includes('pia iii') || n.includes('pia 3') || n.includes('3 torneiras')) return `🧼 PBIII ${sufixo}`;
        if (n.includes('pia') || n.includes('pbii') || n.includes('lavatorio') || n.includes('2 torneiras')) return `🧼 PBII ${sufixo}`;
        if (n.includes('guarita') && n.includes('dupla')) return `⚪ GUARITA DUPLA ${sufixo}`;
        if (n.includes('guarita')) return `⬜ GUARITA INDIVIDUAL ${sufixo}`;
        if (n.includes('standard') || n.includes('standart') || /\bstd\b/.test(n) || n.includes('banheiro') || n.includes('cabine')) {
            const ic = sufixo === 'OBRA' ? '💙' : '💜';
            return `${ic} STD ${sufixo}`;
        }

        const cat = obterEquipamentosCatalogoPorTipo(tipoProposta);
        const parcial = cat.find(item => n.includes(normStr(item.codigo)));
        if (parcial) return parcial.label;

        return raw;
    }

    function extrairQtdManutencaoItem(it, tipoProposta = '') {
        if (!it || typeof it !== 'object') return 0;
        const textoSemManut = normStr(`${it.codigo || ''} ${it.produto || ''} ${it.descricao || ''} ${it.nome || ''}`);
        if (
            textoSemManut.includes('hidraulic') ||
            textoSemManut.includes('chuveiro') ||
            textoSemManut.includes('guarita') ||
            textoSemManut.includes('lavatorio') ||
            /\bpia\b/.test(textoSemManut) ||
            /\bpb\s*ii+\b/.test(textoSemManut) ||
            /\bpb[23]\b/.test(textoSemManut) ||
            textoSemManut.includes('torneira') ||
            textoSemManut.includes('carrinho') ||
            (textoSemManut.includes('caixa') && textoSemManut.includes('agua'))
        ) {
            return 0;
        }
        if (it.qtd_manutencao !== undefined && it.qtd_manutencao !== null && it.qtd_manutencao !== '') {
            const qm = parseInt(it.qtd_manutencao, 10);
            if (!isNaN(qm) && qm >= 0) return qm;
        }
        if (it.manutencao !== undefined && it.manutencao !== null && it.manutencao !== '') {
            const m0 = parseInt(it.manutencao, 10);
            if (!isNaN(m0) && m0 >= 0) return m0;
        }
        if (it.manut_semana !== undefined && it.manut_semana !== null && it.manut_semana !== '') {
            const ms = parseInt(it.manut_semana, 10);
            if (!isNaN(ms) && ms >= 0) return ms;
        }
        const nomeOuCod = String(it.produto || it.descricao || it.nome || it.codigo || '');
        const matchCod = nomeOuCod.match(/\bO0(\d)[A-Z]*(?:ZC|ZA|ZV|VZ)\b/i);
        if (matchCod && parseInt(matchCod[1], 10) > 0) {
            return parseInt(matchCod[1], 10);
        }
        if (typeof window.extrairManutSemanaDeProduto === 'function') {
            const ext = parseInt(window.extrairManutSemanaDeProduto(nomeOuCod), 10);
            if (!isNaN(ext) && ext > 0) return ext;
        }
        const ehEvento = normStr(tipoProposta).includes('evento');
        return ehEvento ? 0 : 1;
    }

    function parseEquipamentosLista(rawJson) {
        let arr = [];
        try {
            arr = typeof rawJson === 'string' ? JSON.parse(rawJson || '[]') : (Array.isArray(rawJson) ? rawJson : []);
        } catch (_) { arr = []; }
        return (Array.isArray(arr) ? arr : []).filter(it => {
            if (!it || it._substituido_por_aditivo) return false;
            const grp = normStr(it.grupo || it.categoria || '');
            if (grp.includes('parceiro')) return false;
            return true;
        });
    }

    function formatarResumoEquipamentos(rawJson, tipoProposta = '') {
        const arr = parseEquipamentosLista(rawJson);
        if (!arr.length) return [];
        return arr.map(it => {
            const rawNome = String(it.produto || it.descricao || it.nome || 'Equipamento').trim();
            const nome = formatarNomeEquipamentoComIcone(rawNome, tipoProposta);
            const qtd = Math.max(1, parseInt(it.quantidade ?? it.qtde ?? 1, 10) || 1);
            const qtdManut = extrairQtdManutencaoItem(it, tipoProposta);
            return { nome, qtd, qtd_manutencao: qtdManut, observacao: String(it.observacao || '').trim() };
        });
    }

    function normalizarColuna(colRaw) {
        const n = normStr(colRaw);
        for (const c of COLUNAS_KANBAN) {
            if (normStr(c.key) === n) return c.key;
        }
        if (n.includes('aguardando cliente') || n.includes('cliente')) return 'Aguardando Cliente';
        if (n.includes('respond')) return 'Respondida';
        if (n.includes('reprov')) return 'Reprovado';
        if (n.includes('aprov') || n.includes('finaliz')) return 'Aprovado';
        return 'Solicitação';
    }

    function obterIniciaisNome(nome) {
        const limpo = String(nome || '').trim();
        if (!limpo) return 'AR';
        const partes = limpo.split(/\s+/).filter(Boolean);
        if (partes.length === 1) return partes[0].substring(0, 2).toUpperCase();
        return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
    }

    function renderAtendenteAvatarHtml(aprv, tamanhoPx = 22, fontSizeRem = 0.72) {
        const nome = String(aprv.criado_por || 'Comercial').trim() || 'Comercial';
        const fotoUrl = String(aprv.criado_por_foto_url || (aprv.criado_por_colaborador_id ? `/api/colaboradores/foto/${aprv.criado_por_colaborador_id}` : '')).trim();
        const iniciais = obterIniciaisNome(nome);
        return `
            <div style="display:inline-flex; align-items:center; gap:6px; min-width:0;" title="Atendente: ${esc(nome)}">
                <div style="width:${tamanhoPx}px; height:${tamanhoPx}px; border-radius:999px; background:#ede9fe; border:1px solid #c4b5fd; color:#5b21b6; font-size:${Math.max(0.58, fontSizeRem - 0.1)}rem; font-weight:800; display:inline-flex; align-items:center; justify-content:center; overflow:hidden; flex-shrink:0; position:relative;">
                    <span>${esc(iniciais)}</span>
                    ${fotoUrl ? `
                        <img src="${esc(fotoUrl)}" alt="${esc(nome)}"
                            onerror="this.style.display='none';"
                            style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover;">
                    ` : ''}
                </div>
                <span style="font-size:${fontSizeRem}rem; font-weight:700; color:#334155; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(nome)}</span>
            </div>
        `;
    }

    function parseComentariosAprovacao(aprv) {
        let arr = [];
        try {
            arr = typeof aprv.comentarios_json === 'string'
                ? JSON.parse(aprv.comentarios_json || '[]')
                : (Array.isArray(aprv.comentarios_json) ? aprv.comentarios_json : []);
        } catch (_) { arr = []; }
        if (!Array.isArray(arr)) arr = [];
        if (arr.length === 0 && aprv && aprv.resposta_setor && String(aprv.resposta_setor).trim()) {
            arr.push({
                id: 1,
                texto: String(aprv.resposta_setor).trim(),
                usuario_nome: 'Setor / Logística',
                colaborador_id: null,
                foto_url: '',
                departamento: 'Logística',
                data_hora: aprv.atualizado_em || aprv.criado_em || ''
            });
        }
        return arr;
    }

    async function garantirCachesClientes() {
        let clientes = Array.isArray(window._clientesCache) ? window._clientesCache : [];
        if (!clientes.length && typeof window.obterClientesCache === 'function') {
            try {
                clientes = await window.obterClientesCache();
            } catch (_) {}
        }
        if ((!Array.isArray(clientes) || !clientes.length) && typeof window.apiGet === 'function') {
            try {
                clientes = await window.apiGet('/clientes');
                if (Array.isArray(clientes)) window._clientesCache = clientes;
            } catch (_) {}
        }
        return Array.isArray(clientes) ? clientes : [];
    }

    async function carregarAprovacoesServidor() {
        try {
            const pClientes = garantirCachesClientes().catch(() => []);
            let lista = [];
            if (typeof window.apiGet === 'function') {
                lista = await window.apiGet('/comercial/aprovacoes');
            } else {
                const tk = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
                const r = await fetch('/api/comercial/aprovacoes', {
                    headers: tk ? { 'Authorization': 'Bearer ' + tk } : {}
                });
                if (r.ok) lista = await r.json();
            }
            await pClientes;
            state.aprovacoes = Array.isArray(lista) ? lista : [];
            window._comercialAprovacoesCache = state.aprovacoes;
            return state.aprovacoes;
        } catch (e) {
            console.error('[COMERCIAL_APROVACAO] Erro ao carregar aprovações:', e);
            return state.aprovacoes || [];
        }
    }

    function filtrarAprovacoesMemoria() {
        const q = normStr(state.buscaTexto);
        return (state.aprovacoes || []).filter(a => {
            if (!passaFiltroUsuarioSolicitante(a)) return false;
            if (state.apenasUrgentes && Number(a.urgente) !== 1) return false;
            if (!q) return true;
            const dtEntBr = fmtIsoDataBrCard(a.prop_periodo_inicio);
            const datasSugBr = Array.isArray(a.prop_datas_sugeridas) ? a.prop_datas_sugeridas.map(fmtIsoDataBrCard).join(' ') : '';
            const blob = normStr([
                a.numero_aprovacao,
                a.proposta_codigo || a.prop_codigo_real,
                a.cliente_nome,
                a.contato_nome,
                a.endereco_instalacao,
                a.tipo_proposta,
                a.observacoes,
                a.resposta_setor,
                a.criado_por,
                dtEntBr,
                a.prop_aprov_entrega_horario_solicitado,
                datasSugBr,
                a.prop_fase_real
            ].join(' '));
            return blob.includes(q);
        });
    }

    function renderCardHtml(a) {
        const numAprv = String(a.numero_aprovacao || a.id || '').padStart(2, '0');
        const ehUrgente = Number(a.urgente) === 1;
        const propId = Number(a.proposta_id) || 0;
        const propCod = String(a.prop_codigo_real || a.proposta_codigo || '').trim().padStart(2, '0');
        const cliFmt = formatarClienteComIcone(a.cliente_nome, a.cliente_grupo || '');
        const equips = formatarResumoEquipamentos(a.equipamentos_json, a.tipo_proposta || '');
        const ehAdminLivre = ehUsuarioThaisRicci();
        const podeExcluir = ehAdminLivre;
        const colNorm = normalizarColuna(a.coluna);
        const comentarios = parseComentariosAprovacao(a);

        // Extrai data e horário de entrega limpos para badge dedicada (sem repetir no itálico)
        const rawObsPartes = String(a.observacoes || '').split(' | ').map(s => s.trim()).filter(Boolean);
        let dataEntregaLegada = '';
        let horarioEntregaLegado = '';
        const obsPartesLimpas = [];
        rawObsPartes.forEach(parte => {
            const mDt = parte.match(/^Entrega\/In[ií]cio:\s*(.+)$/i);
            const mHr = parte.match(/^Hor[aá]rio desejado:\s*(.+)$/i);
            if (mDt) {
                if (!dataEntregaLegada) dataEntregaLegada = String(mDt[1] || '').trim();
            } else if (mHr) {
                if (!horarioEntregaLegado) horarioEntregaLegado = String(mHr[1] || '').trim();
            } else {
                obsPartesLimpas.push(parte);
            }
        });
        const dataEntregaBr = fmtIsoDataBrCard(a.prop_periodo_inicio) || dataEntregaLegada;
        const horarioSolicitado = String(a.prop_aprov_entrega_horario_solicitado || horarioEntregaLegado || '').trim();
        const obsLimpaCard = obsPartesLimpas.join(' | ');

        // Badges de status da etapa / resposta
        const stEnt = String(a.prop_aprov_entrega_status || '').trim().toLowerCase();
        const resEnt = String(a.prop_aprov_entrega_resultado || '').trim().toLowerCase();
        const fasePropNorm = normStr(a.prop_fase_real || '').toUpperCase();
        const propCanceladaCliente = fasePropNorm.includes('REPROVAD') || fasePropNorm.includes('RECUSAD') || fasePropNorm.includes('CANCELAD') || fasePropNorm.includes('SEM RESPOSTA');
        const recusadoPorRegiaoLogistica = (resEnt === 'regiao_nao_atendida' || resEnt === 'regiao_apenas_hidraulicos');
        const adiadoAteMs = Number(a.prop_aprov_entrega_adiado_ate_ms || 0);
        const agoraMsCard = Date.now();

        let statusEtapaBadgeHtml = '';
        if (colNorm === 'Solicitação') {
            if (String(a.prop_aprov_entrega_respondido_em || '').trim()) {
                statusEtapaBadgeHtml = `
                    <span style="background:#fff7ed; color:#c2410c; border:1px solid #fdba74; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        🔄 Retorno do Comercial
                    </span>
                `;
            }
        } else if (colNorm === 'Respondida') {
            const manutStCard = String(a.prop_aprov_entrega_manut_status || '').trim().toLowerCase();
            const qtdManutAprvCard = Number(a.prop_aprov_entrega_qtd_manut_aprovada || 0);
            const diasManutAprvCard = String(a.prop_aprov_entrega_dias_manut_aprovados || '').trim();
            const dataAceitaCard = Number(a.prop_aprov_entrega_data_aceita || 0) === 1;
            const temRestricaoManutCard = manutStCard === 'outra_quantidade' && qtdManutAprvCard > 0;
            const badgeManutExtraHtml = temRestricaoManutCard
                ? `<span style="background:#fff7ed; color:#9a3412; border:1px solid #fdba74; font-size:0.67rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                    🔧 ${dataAceitaCard ? `Ajustar p/ ${qtdManutAprvCard}x/sem` : `Manut. disp.: ${qtdManutAprvCard}x/sem`}${diasManutAprvCard ? ` (${esc(diasManutAprvCard)})` : ''}
                   </span>`
                : '';

            if (adiadoAteMs > agoraMsCard) {
                const hhmmAd = new Date(adiadoAteMs).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                statusEtapaBadgeHtml = `
                    <span style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        📨 Enviado ao cliente (até ${esc(hhmmAd)})
                    </span>
                    ${badgeManutExtraHtml}
                `;
            } else if (resEnt === 'solicitar_mais_informacoes') {
                statusEtapaBadgeHtml = `
                    <span style="background:#f5f3ff; color:#6d28d9; border:1px solid #ddd6fe; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        ❓ Aguardando informações do Comercial
                    </span>
                `;
            } else if (resEnt === 'nao_outra_data' && !dataAceitaCard) {
                const datasSugBr = (Array.isArray(a.prop_datas_sugeridas) ? a.prop_datas_sugeridas : [])
                    .map(fmtIsoDataBrCard)
                    .filter(Boolean);
                const dtUnicaFallback = fmtIsoDataBrCard(a.prop_aprov_entrega_data_sugerida);
                const listaDatasTxt = datasSugBr.length ? datasSugBr.join(', ') : (dtUnicaFallback || 'Ver opções');
                const prefixoSug = datasSugBr.length > 1 ? 'Novas datas sugeridas' : 'Nova data sugerida';
                statusEtapaBadgeHtml = `
                    <span style="background:#e0f2fe; color:#0369a1; border:1px solid #7dd3fc; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        📅 ${esc(prefixoSug)}: ${esc(listaDatasTxt)}
                    </span>
                    ${badgeManutExtraHtml}
                `;
            } else if (temRestricaoManutCard) {
                statusEtapaBadgeHtml = `
                    <span style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-size:0.67rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        ✅ Data OK
                    </span>
                    ${badgeManutExtraHtml}
                `;
            } else if (resEnt === 'regiao_apenas_hidraulicos') {
                statusEtapaBadgeHtml = `
                    <span style="background:#ffedd5; color:#c2410c; border:1px solid #fdba74; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        ⚠️ Região: apenas hidráulicos
                    </span>
                `;
            } else if (resEnt === 'regiao_nao_atendida') {
                statusEtapaBadgeHtml = `
                    <span style="background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        ❌ Região não atendida
                    </span>
                `;
            }
        } else if (colNorm === 'Aguardando Cliente') {
            const datasSugBrCli = (Array.isArray(a.prop_datas_sugeridas) ? a.prop_datas_sugeridas : [])
                .map(fmtIsoDataBrCard)
                .filter(Boolean);
            const dtUnicaFallbackCli = fmtIsoDataBrCard(a.prop_aprov_entrega_data_sugerida);
            const listaDatasTxtCli = datasSugBrCli.length ? datasSugBrCli.join(', ') : dtUnicaFallbackCli;
            const manutStCli = String(a.prop_aprov_entrega_manut_status || '').trim().toLowerCase();
            const qtdManutAprvCli = Number(a.prop_aprov_entrega_qtd_manut_aprovada || 0);
            const diasManutAprvCli = String(a.prop_aprov_entrega_dias_manut_aprovados || '').trim();
            const badgeManutCliHtml = (manutStCli === 'outra_quantidade' && qtdManutAprvCli > 0)
                ? `<span style="background:#fff7ed; color:#9a3412; border:1px solid #fdba74; font-size:0.67rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                    🔧 Manut. disp.: ${qtdManutAprvCli}x/sem${diasManutAprvCli ? ` (${esc(diasManutAprvCli)})` : ''}
                   </span>`
                : '';
            statusEtapaBadgeHtml = `
                <span style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                    📨 Enviado para o Cliente${listaDatasTxtCli ? ` · ${esc(listaDatasTxtCli)}` : ''}
                </span>
                ${badgeManutCliHtml}
            `;
        } else if (colNorm === 'Aprovado') {
            if (stEnt === 'aguardando_solicitante') {
                statusEtapaBadgeHtml = `
                    <span style="background:#dcfce7; color:#15803d; border:1px solid #86efac; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        ✅ Entrega aprovada · Aguardando OK Comercial
                    </span>
                `;
            } else {
                statusEtapaBadgeHtml = `
                    <span style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        ✅ Entrega Aprovada
                    </span>
                `;
            }
        } else if (colNorm === 'Reprovado') {
            if (propCanceladaCliente && !recusadoPorRegiaoLogistica) {
                const detMotivoCli = fasePropNorm.includes('SEM RESPOSTA')
                    ? 'Proposta marcada como Sem Resposta'
                    : 'Proposta recusada / reprovada pelo cliente';
                statusEtapaBadgeHtml = `
                    <span title="${esc(detMotivoCli)}" style="background:#f1f5f9; color:#334155; border:1px solid #94a3b8; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        🚫 Recusado Cliente
                    </span>
                `;
            } else {
                const detMotivoLog = resEnt === 'regiao_nao_atendida'
                    ? 'Não atendemos a região com nenhum equipamento'
                    : (resEnt === 'regiao_apenas_hidraulicos'
                        ? 'Região atendida apenas com hidráulicos'
                        : 'Solicitação recusada / não aprovada pela Logística');
                statusEtapaBadgeHtml = `
                    <span title="${esc(detMotivoLog)}" style="background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        ❌ Recusado Logística
                    </span>
                `;
            }
        }

        const entregaBadgeHtml = dataEntregaBr ? `
            <span style="background:#f0fdf4; color:#166534; border:1px solid #bbf7d0; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                📅 Entrega: ${esc(dataEntregaBr)}${horarioSolicitado ? ` · ${esc(horarioSolicitado)}` : ''}
            </span>
        ` : '';

        let slaHtml = '';
        if (colNorm === 'Solicitação') {
            const startMs = resolverSlaStartMs(a);
            const sla = calcularDetalhesSlaPorStartMs(startMs);
            slaHtml = `
                <div class="caprv-sla-wrap" data-aprv-id="${Number(a.id)}" data-sla-start-ms="${startMs}" style="margin-top:2px;">
                    <div class="sac-sla-bar" style="height:6px; background:#e2e8f0; border-radius:999px; overflow:hidden;">
                        <div class="sac-sla-fill caprv-sla-fill" style="height:100%; width:${sla.consumedPct}%; background:${sla.barColor}; transition:width 0.3s;"></div>
                    </div>
                    <div style="font-size:0.66rem; margin-top:3px; display:flex; justify-content:space-between; align-items:center;">
                        <span style="color:#64748b; font-weight:700;">SLA (15 min)</span>
                        <span class="caprv-sla-label" style="color:${sla.barColor}; font-weight:800;">${esc(sla.label)}</span>
                    </div>
                </div>
            `;
        } else if (colNorm === 'Respondida') {
            const waitStartMs = parseDataHoraBrMs(a.prop_aprov_entrega_respondido_em || a.atualizado_em || a.criado_em) || agoraMsCard;
            const waitTxt = formatarTempoSlaMMSS(Math.max(0, agoraMsCard - waitStartMs));
            slaHtml = `
                <div class="caprv-wait-wrap" data-aprv-id="${Number(a.id)}" data-wait-start-ms="${waitStartMs}" style="margin-top:2px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:3px 7px; font-size:0.66rem; display:flex; justify-content:space-between; align-items:center; gap:6px;">
                    <span style="color:#475569; font-weight:700;">⏱️ Aguardando retorno Comercial</span>
                    <span class="caprv-wait-label" style="color:#0369a1; font-weight:800;">${esc(waitTxt)}</span>
                </div>
            `;
        } else if (colNorm === 'Aguardando Cliente') {
            const waitCliStartMs = parseDataHoraBrMs(a.prop_aprov_entrega_enviado_cliente_em || a.atualizado_em || a.prop_aprov_entrega_respondido_em || a.criado_em) || agoraMsCard;
            const waitCliTxt = formatarTempoSlaMMSS(Math.max(0, agoraMsCard - waitCliStartMs));
            slaHtml = `
                <div class="caprv-wait-wrap" data-aprv-id="${Number(a.id)}" data-wait-start-ms="${waitCliStartMs}" style="margin-top:2px; background:#fffbeb; border:1px solid #fde68a; border-radius:6px; padding:3px 7px; font-size:0.66rem; display:flex; justify-content:space-between; align-items:center; gap:6px;">
                    <span style="color:#92400e; font-weight:700;">⏱️ Aguardando retorno do cliente</span>
                    <span class="caprv-wait-label" style="color:#b45309; font-weight:800;">${esc(waitCliTxt)}</span>
                </div>
            `;
        }

        const podeArrastarCard = ehAdminLivre || colNorm === 'Respondida';

        return `
            <div class="caprv-card" draggable="${podeArrastarCard ? 'true' : 'false'}"
                ondragstart="window._comercialAprovacao.onDragStart(event, ${Number(a.id)})"
                onclick="window._comercialAprovacao.abrirModalDetalhesAprovacao(${Number(a.id)})"
                style="background:#ffffff; border:${ehUrgente ? '1.5px solid #ef4444' : '1px solid #e2e8f0'}; border-left:${ehUrgente ? '4px solid #dc2626' : '4px solid #7c3aed'}; border-radius:10px; padding:10px 11px; box-shadow:0 2px 6px rgba(15,23,42,0.05); cursor:pointer; display:flex; flex-direction:column; gap:6px; transition:transform 0.12s, box-shadow 0.12s;"
                onmouseover="this.style.transform='translateY(-1px)'; this.style.boxShadow='0 6px 14px rgba(15,23,42,0.09)';"
                onmouseout="this.style.transform=''; this.style.boxShadow='0 2px 6px rgba(15,23,42,0.05)';">

                <!-- Cabeçalho do Card -->
                <div style="display:flex; align-items:center; justify-content:space-between; gap:3px; flex-wrap:nowrap; width:100%; min-width:0;">
                    <div style="display:inline-flex; align-items:center; gap:3px; flex-wrap:nowrap; min-width:0; overflow:hidden;">
                        <span style="background:#ea580c; color:#ffffff; font-weight:800; font-size:0.63rem; padding:2px 5px; border-radius:5px; display:inline-flex; align-items:center; gap:2px; white-space:nowrap; flex-shrink:0;">
                            <i class="ph ph-seal-check"></i> Aprov. ${esc(numAprv)}
                        </span>
                        ${propId ? `
                            <button type="button"
                                onclick="event.stopPropagation(); if(typeof window.abrirPropostaDiretoId === 'function') window.abrirPropostaDiretoId(${propId});"
                                title="Abrir Proposta Nº ${esc(propCod)}"
                                style="background:#2563eb; color:#ffffff; border:1px solid #1d4ed8; padding:2px 5px; border-radius:5px; font-size:0.63rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:2px; white-space:nowrap; flex-shrink:0;">
                                <i class="ph ph-file-text"></i> Props. ${esc(propCod)}
                            </button>
                        ` : ''}
                    </div>

                    ${podeExcluir ? `
                        <button type="button"
                            onclick="event.stopPropagation(); window._comercialAprovacao.excluirAprovacao(${Number(a.id)});"
                            title="Excluir Aprovação Nº ${esc(numAprv)}"
                            style="background:#fef2f2; color:#dc2626; border:1px solid #fecaca; width:21px; height:21px; border-radius:5px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                            <i class="ph ph-trash" style="font-size:0.78rem;"></i>
                        </button>
                    ` : ''}
                </div>
                ${(() => {
                    const diasManutSabNorm = normStr(a.prop_aprov_entrega_dias_manut_aprovados || '');
                    const mostrarBadgeManutSab = colNorm !== 'Solicitação'
                        && colNorm !== 'Reprovado'
                        && (resEnt === 'sim_data_proposta' || resEnt === 'nao_outra_data')
                        && /\bsab/.test(diasManutSabNorm);
                    const badgeManutSabHtml = mostrarBadgeManutSab
                        ? `<span style="background:#ffedd5; color:#c2410c; border:1px solid #fb923c; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:3px;">⚠️Manutenção Sab.</span>`
                        : '';
                    if (!ehUrgente && !statusEtapaBadgeHtml && !badgeManutSabHtml) return '';
                    return `
                        <div style="display:flex; flex-wrap:wrap; gap:4px; align-items:center;">
                            ${ehUrgente ? `
                                <span style="background:#fef2f2; color:#dc2626; border:1px solid #fca5a5; font-weight:800; font-size:0.67rem; padding:1px 7px; border-radius:999px; display:inline-flex; align-items:center; gap:3px;">
                                    <i class="ph ph-warning-circle"></i> URGENTE
                                </span>
                            ` : ''}
                            ${statusEtapaBadgeHtml}
                            ${badgeManutSabHtml}
                        </div>
                    `;
                })()}

                <!-- Nome do Cliente -->
                <div style="font-size:0.82rem; font-weight:800; color:#0f172a; line-height:1.28;">
                    ${esc(cliFmt)}
                </div>

                <!-- Data e Horário de Entrega -->
                ${entregaBadgeHtml ? `<div style="display:flex; flex-wrap:wrap; gap:4px;">${entregaBadgeHtml}</div>` : ''}

                <!-- Endereço(s) de Instalação -->
                ${(() => {
                    const endsCard = parseListaEnderecosInstalacao(a.endereco_instalacao);
                    if (!endsCard.length) return '';
                    return `
                        <div style="display:flex; flex-direction:column; gap:3px;">
                            ${endsCard.map((endItem, idxEnd) => `
                                <div style="font-size:0.72rem; color:#334155; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:4px 6px; display:flex; align-items:flex-start; gap:4px;">
                                    <i class="ph ph-map-pin" style="color:#ea580c; margin-top:2px; flex-shrink:0;"></i>
                                    <span style="line-height:1.25; word-break:break-word;">${endsCard.length > 1 ? `<strong>${idxEnd + 1}º:</strong> ` : ''}${esc(endItem)}</span>
                                </div>
                            `).join('')}
                        </div>
                    `;
                })()}

                <!-- Equipamentos na Proposta -->
                ${equips.length > 0 ? `
                    <div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:2px;">
                        ${equips.slice(0, 4).map(eq => `
                            <span style="background:#eef2ff; color:#3730a3; border:1px solid #c7d2fe; font-size:0.68rem; font-weight:700; padding:2px 6px; border-radius:5px;">
                                ${eq.qtd} ${esc(eq.nome)}${eq.qtd_manutencao > 0 ? ` ${eq.qtd_manutencao}x manut.` : ''}
                            </span>
                        `).join('')}
                        ${equips.length > 4 ? `<span style="font-size:0.68rem; color:#64748b; font-weight:700;">+${equips.length - 4} ${(equips.length - 4) === 1 ? 'item' : 'itens'}</span>` : ''}
                    </div>
                ` : ''}

                ${obsLimpaCard ? `
                    <div style="font-size:0.71rem; color:#64748b; font-style:italic; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; white-space:pre-wrap; line-height:1.3;">"${esc(obsLimpaCard)}"</div>
                ` : ''}

                ${comentarios.length > 0 ? `
                    <div style="font-size:0.69rem; color:#0369a1; background:#f0f9ff; border:1px solid #bae6fd; border-radius:6px; padding:3px 7px; display:flex; align-items:center; gap:5px;">
                        <i class="ph ph-chat-circle-dots" style="flex-shrink:0;"></i>
                        <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"><strong>${esc(comentarios[comentarios.length - 1].usuario_nome)}:</strong> ${esc(comentarios[comentarios.length - 1].texto)}</span>
                    </div>
                ` : ''}

                <!-- Barra de SLA (Solicitação) ou Tempo Aguardando Retorno (Respondida) -->
                ${slaHtml}

                <!-- Rodapé do card: Foto + Nome do Atendente que abriu a solicitação e Data -->
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding-top:6px; border-top:1px dashed #e2e8f0; margin-top:2px;">
                    ${renderAtendenteAvatarHtml(a, 22, 0.71)}
                    <span style="font-size:0.65rem; color:#94a3b8; white-space:nowrap;">${esc(fmtDataHoraBr(a.criado_em))}</span>
                </div>
            </div>
        `;
    }

    function renderKanbanBoard() {
        const container = document.getElementById('view-comercial-aprovacao');
        if (!container) return;

        // Preservar posição de scroll de cada coluna e foco da barra de busca (ex.: durante auto-refresh de 30s)
        const scrollPorColuna = {};
        container.querySelectorAll('.caprv-coluna-scroll[data-col-key]').forEach(el => {
            scrollPorColuna[el.getAttribute('data-col-key')] = el.scrollTop;
        });
        const prevInp = document.getElementById('caprv-search-input');
        const tinhaFocoBusca = Boolean(prevInp && document.activeElement === prevInp);
        const posSelIni = tinhaFocoBusca ? prevInp.selectionStart : null;
        const posSelFim = tinhaFocoBusca ? prevInp.selectionEnd : null;
        const prevUserInp = document.getElementById('caprv-user-filter-input');
        const tinhaFocoUser = Boolean(prevUserInp && document.activeElement === prevUserInp);
        const posUserIni = tinhaFocoUser ? prevUserInp.selectionStart : null;
        const posUserFim = tinhaFocoUser ? prevUserInp.selectionEnd : null;
        const dropUserEstavaAberto = Boolean(document.getElementById('caprv-user-filter-dropdown')?.style.display === 'block');

        sincronizarFiltroUsuarioPadraoAprovacao();
        iniciarTickerSlaAprovacao();
        iniciarAutoRefreshKanbanAprovacao();
        garantirAbaPrincipalPermitida();
        const permsAbas = obterPermissoesAbasAprovacao();
        const ehAbaValores = state.abaPrincipal === 'valores';
        const filtradas = ehAbaValores ? filtrarAprovacoesValoresMemoria() : filtrarAprovacoesMemoria();
        const pendLogCount = (state.aprovacoes || []).filter(a => passaFiltroUsuarioSolicitante(a) && normalizarColuna(a.coluna) === 'Solicitação').length;
        const pendValCount = (state.aprovacoesValores || []).filter(a => passaFiltroUsuarioSolicitante(a) && normalizarColunaValores(a.coluna) === 'Solicitação').length;
        const opcoesUsuarios = obterOpcoesUsuariosSolicitantes();
        const qUserFiltro = tinhaFocoUser ? normStr(state.filtroUsuario) : '';
        const opcoesUsuariosVisiveis = qUserFiltro
            ? opcoesUsuarios.filter(u => normStr(u.nome).includes(qUserFiltro))
            : opcoesUsuarios;

        container.innerHTML = `
            <div style="font-family:'Inter',sans-serif; display:flex; flex-direction:column; gap:0.75rem;">
                <!-- Barra Superior com Abas Aprovação Logística e Aprovação Valores -->
                <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:12px; padding:0.65rem 1.15rem; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.75rem; box-shadow:0 2px 8px rgba(15,23,42,0.04);">
                    <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <div style="width:34px; height:34px; border-radius:9px; background:${ehAbaValores ? '#f0fdf4' : '#fff7ed'}; border:1px solid ${ehAbaValores ? '#bbf7d0' : '#fed7aa'}; display:flex; align-items:center; justify-content:center; color:${ehAbaValores ? '#15803d' : '#ea580c'};">
                                <i class="ph ${ehAbaValores ? 'ph-currency-circle-dollar' : 'ph-seal-check'}" style="font-size:1.25rem;"></i>
                            </div>
                            <h3 style="margin:0; font-size:1.05rem; font-weight:800; color:#0f172a;">Aprovação</h3>
                        </div>

                        <div style="display:inline-flex; align-items:center; gap:4px; background:#f1f5f9; padding:3px; border-radius:9px; border:1px solid #e2e8f0;">
                            ${permsAbas.logistica ? `
                                <button type="button" onclick="window._comercialAprovacao.trocarAbaPrincipal('logistica')"
                                    style="height:30px; padding:0 12px; border-radius:7px; border:none; font-size:0.77rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px; transition:all 0.15s; background:${!ehAbaValores ? '#ffffff' : 'transparent'}; color:${!ehAbaValores ? '#ea580c' : '#475569'}; box-shadow:${!ehAbaValores ? '0 1px 4px rgba(15,23,42,0.09)' : 'none'};">
                                    <i class="ph ph-truck"></i>
                                    <span>Aprovação Logística</span>
                                    <span style="background:${pendLogCount > 0 ? '#ea580c' : '#cbd5e1'}; color:${pendLogCount > 0 ? '#ffffff' : '#334155'}; font-size:0.68rem; font-weight:900; padding:1px 7px; border-radius:999px;">${pendLogCount}</span>
                                </button>
                            ` : ''}
                            ${permsAbas.valores ? `
                                <button type="button" onclick="window._comercialAprovacao.trocarAbaPrincipal('valores')"
                                    style="height:30px; padding:0 12px; border-radius:7px; border:none; font-size:0.77rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px; transition:all 0.15s; background:${ehAbaValores ? '#ffffff' : 'transparent'}; color:${ehAbaValores ? '#0f766e' : '#475569'}; box-shadow:${ehAbaValores ? '0 1px 4px rgba(15,23,42,0.09)' : 'none'};">
                                    <i class="ph ph-currency-circle-dollar"></i>
                                    <span>Aprovação Valores</span>
                                    <span style="background:${pendValCount > 0 ? '#dc2626' : '#cbd5e1'}; color:${pendValCount > 0 ? '#ffffff' : '#334155'}; font-size:0.68rem; font-weight:900; padding:1px 7px; border-radius:999px;">${pendValCount}</span>
                                </button>
                            ` : ''}
                        </div>
                    </div>

                    <div style="display:flex; align-items:center; gap:0.55rem; flex-wrap:wrap; flex:1; justify-content:flex-end;">
                        <div style="position:relative; min-width:220px; max-width:320px; flex:1;">
                            <i class="ph ph-magnifying-glass" style="position:absolute; left:10px; top:50%; transform:translateY(-50%); color:#94a3b8; font-size:0.9rem;"></i>
                            <input type="text" id="caprv-search-input" value="${esc(state.buscaTexto)}"
                                placeholder="${ehAbaValores ? 'Pesquisar por nº, cliente, CPF/CNPJ, condição, valor...' : 'Pesquisar por nº, cliente, endereço, data entrega, proposta...'}"
                                oninput="window._comercialAprovacao.onInputBusca(this.value)"
                                style="width:100%; height:32px; padding:4px 10px 4px 30px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.78rem; box-sizing:border-box; text-transform:none;">
                        </div>

                        <!-- Filtro digitável por Nome do Usuário que abriu a solicitação -->
                        <div id="caprv-user-filter-wrap" style="position:relative; min-width:215px; max-width:255px;">
                            <i class="ph ph-user-focus" style="position:absolute; left:9px; top:50%; transform:translateY(-50%); color:${state.filtroUsuario ? '#7c3aed' : '#94a3b8'}; font-size:0.92rem; pointer-events:none;"></i>
                            <input type="text" id="caprv-user-filter-input" value="${esc(state.filtroUsuario)}"
                                autocomplete="off"
                                placeholder="Todos os usuários..."
                                title="Filtrar pelo nome do usuário que abriu a solicitação (limpe para ver todos)"
                                onfocus="window._comercialAprovacao.abrirDropdownFiltroUsuario(true)"
                                onclick="window._comercialAprovacao.abrirDropdownFiltroUsuario(true)"
                                oninput="window._comercialAprovacao.onInputFiltroUsuario(this.value)"
                                style="width:100%; height:32px; padding:4px ${state.filtroUsuario ? '46px' : '26px'} 4px 29px; border:1px solid ${state.filtroUsuario ? '#c4b5fd' : '#cbd5e1'}; background:${state.filtroUsuario ? '#f5f3ff' : '#ffffff'}; color:#0f172a; font-weight:${state.filtroUsuario ? '700' : '500'}; border-radius:6px; font-size:0.77rem; box-sizing:border-box; text-transform:none;">
                            ${state.filtroUsuario ? `
                                <button type="button" onclick="event.stopPropagation(); window._comercialAprovacao.limparFiltroUsuario();"
                                    title="Retirar filtro de usuário (mostrar todos)"
                                    style="position:absolute; right:22px; top:50%; transform:translateY(-50%); background:transparent; border:none; color:#7c3aed; cursor:pointer; padding:2px 4px; display:inline-flex; align-items:center; justify-content:center;">
                                    <i class="ph ph-x-circle" style="font-size:0.92rem;"></i>
                                </button>
                            ` : ''}
                            <button type="button" tabindex="-1" onclick="event.stopPropagation(); window._comercialAprovacao.toggleDropdownFiltroUsuario();"
                                style="position:absolute; right:4px; top:50%; transform:translateY(-50%); background:transparent; border:none; color:#64748b; cursor:pointer; padding:3px; display:inline-flex; align-items:center; justify-content:center;">
                                <i class="ph ph-caret-down" style="font-size:0.82rem;"></i>
                            </button>
                            <div id="caprv-user-filter-dropdown" style="display:${dropUserEstavaAberto ? 'block' : 'none'}; position:absolute; top:calc(100% + 4px); left:0; right:0; max-height:250px; overflow-y:auto; background:#ffffff; border:1px solid #cbd5e1; border-radius:8px; box-shadow:0 10px 24px rgba(15,23,42,0.14); z-index:1200; padding:4px;">
                                <div onmousedown="event.preventDefault(); window._comercialAprovacao.selecionarFiltroUsuario('');"
                                    style="padding:6px 9px; border-radius:6px; font-size:0.77rem; font-weight:${!state.filtroUsuario ? '800' : '600'}; color:${!state.filtroUsuario ? '#6d28d9' : '#334155'}; background:${!state.filtroUsuario ? '#f5f3ff' : 'transparent'}; cursor:pointer; display:flex; align-items:center; gap:7px;"
                                    onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='${!state.filtroUsuario ? '#f5f3ff' : 'transparent'}'">
                                    <i class="ph ph-users" style="font-size:0.95rem; color:#6d28d9;"></i>
                                    <span>Todos os usuários</span>
                                </div>
                                ${opcoesUsuariosVisiveis.length > 0 ? opcoesUsuariosVisiveis.map(u => {
                                    const ativoU = normStr(state.filtroUsuario) === normStr(u.nome);
                                    const iniU = obterIniciaisNome(u.nome);
                                    return `
                                        <div onmousedown="event.preventDefault(); window._comercialAprovacao.selecionarFiltroUsuario('${escJsSingle(u.nome)}');"
                                            style="padding:6px 9px; border-radius:6px; font-size:0.77rem; font-weight:${ativoU ? '800' : '600'}; color:${ativoU ? '#6d28d9' : '#1e293b'}; background:${ativoU ? '#f5f3ff' : 'transparent'}; cursor:pointer; display:flex; align-items:center; gap:7px;"
                                            onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='${ativoU ? '#f5f3ff' : 'transparent'}'">
                                            <span style="width:20px; height:20px; border-radius:999px; background:#ede9fe; border:1px solid #c4b5fd; color:#5b21b6; font-size:0.58rem; font-weight:800; display:inline-flex; align-items:center; justify-content:center; overflow:hidden; flex-shrink:0; position:relative;">
                                                <span>${esc(iniU)}</span>
                                                ${u.foto_url ? `<img src="${esc(u.foto_url)}" alt="" onerror="this.style.display='none';" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover;">` : ''}
                                            </span>
                                            <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(u.nome)}</span>
                                        </div>
                                    `;
                                }).join('') : `<div style="padding:8px 10px; font-size:0.75rem; color:#94a3b8; text-align:center;">Nenhum usuário encontrado</div>`}
                            </div>
                        </div>

                        ${!ehAbaValores ? `
                            <label style="display:inline-flex; align-items:center; gap:6px; height:32px; padding:0 10px; border:1px solid ${state.apenasUrgentes ? '#fca5a5' : '#cbd5e1'}; background:${state.apenasUrgentes ? '#fef2f2' : '#ffffff'}; color:${state.apenasUrgentes ? '#dc2626' : '#475569'}; border-radius:6px; font-size:0.76rem; font-weight:700; cursor:pointer; user-select:none;">
                                <input type="checkbox" ${state.apenasUrgentes ? 'checked' : ''}
                                    onchange="window._comercialAprovacao.onToggleFiltroUrgente(this.checked)"
                                    style="margin:0; accent-color:#dc2626;">
                                <span>🚨 Apenas Urgentes</span>
                            </label>
                        ` : ''}

                        <button type="button" onclick="window._comercialAprovacao.recarregar()"
                            style="background:#f8fafc; color:#334155; border:1px solid #cbd5e1; height:32px; padding:0 10px; border-radius:6px; font-size:0.76rem; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:4px;">
                            <i class="ph ph-arrows-clockwise"></i> Atualizar
                        </button>
                    </div>
                </div>

                ${ehAbaValores ? `
                    <!-- Grid das 4 Colunas do Kanban Aprovação Valores -->
                    <div style="display:grid; grid-template-columns:repeat(4, minmax(240px, 1fr)); gap:0.75rem; overflow-x:auto; padding-bottom:0.5rem; align-items:start;">
                        ${COLUNAS_KANBAN_VALORES.map(col => {
                            const cardsCol = filtradas.filter(a => normalizarColunaValores(a.coluna) === col.key);
                            return `
                                <div class="caprv-coluna"
                                    ondragover="if(window._comercialAprovacao && window._comercialAprovacao.ehAdminLivre && window._comercialAprovacao.ehAdminLivre()){ event.preventDefault(); this.style.outline='2px dashed ${col.cor}'; }"
                                    ondragleave="this.style.outline='';"
                                    ondrop="this.style.outline=''; window._comercialAprovacao.onDropColunaValores(event, '${esc(col.key)}')"
                                    style="background:${col.bg}; border:1px solid ${col.border}; border-radius:12px; display:flex; flex-direction:column; min-height:70vh; max-height:calc(100vh - 180px);">

                                    <div style="padding:10px 12px; border-bottom:2px solid ${col.border}; display:flex; align-items:center; justify-content:space-between; gap:6px; background:rgba(255,255,255,0.65); border-top-left-radius:12px; border-top-right-radius:12px;">
                                        <span style="font-size:0.78rem; font-weight:800; color:${col.cor}; display:flex; align-items:center; gap:6px; text-transform:uppercase; letter-spacing:0.02em;">
                                            <i class="ph ${col.icon}" style="font-size:1rem;"></i> ${esc(col.titulo)}
                                        </span>
                                        <span style="background:${col.cor}; color:#ffffff; font-size:0.7rem; font-weight:800; padding:1px 8px; border-radius:999px;">
                                            ${cardsCol.length}
                                        </span>
                                    </div>

                                    <div class="caprv-coluna-scroll" data-col-key="val_${esc(col.key)}" style="padding:8px; display:flex; flex-direction:column; gap:8px; overflow-y:auto; flex:1;">
                                        ${cardsCol.length > 0
                                            ? cardsCol.map(a => renderCardValoresHtml(a)).join('')
                                            : `<div style="text-align:center; color:#94a3b8; font-size:0.74rem; padding:1.75rem 0.5rem; border:1px dashed ${col.border}; border-radius:8px; background:rgba(255,255,255,0.4);">Nenhuma solicitação nesta etapa</div>`
                                        }
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                ` : `
                    <!-- Grid das 5 Colunas do Kanban Aprovação Logística (Solicitação, Respondida, Aguardando Cliente, Aprovado, Reprovado) -->
                    <div style="display:grid; grid-template-columns:repeat(5, minmax(220px, 1fr)); gap:0.7rem; overflow-x:auto; padding-bottom:0.5rem; align-items:start;">
                        ${COLUNAS_KANBAN.map(col => {
                            const cardsCol = filtradas.filter(a => normalizarColuna(a.coluna) === col.key);
                            return `
                                <div class="caprv-coluna"
                                    ondragover="if(window._comercialAprovacao && window._comercialAprovacao.ehAdminLivre && window._comercialAprovacao.ehAdminLivre()){ event.preventDefault(); this.style.outline='2px dashed ${col.cor}'; }"
                                    ondragleave="this.style.outline='';"
                                    ondrop="this.style.outline=''; window._comercialAprovacao.onDropColuna(event, '${esc(col.key)}')"
                                    style="background:${col.bg}; border:1px solid ${col.border}; border-radius:12px; display:flex; flex-direction:column; min-height:70vh; max-height:calc(100vh - 180px);">

                                    <div style="padding:10px 12px; border-bottom:2px solid ${col.border}; display:flex; align-items:center; justify-content:space-between; gap:6px; background:rgba(255,255,255,0.65); border-top-left-radius:12px; border-top-right-radius:12px;">
                                        <span style="font-size:0.78rem; font-weight:800; color:${col.cor}; display:flex; align-items:center; gap:6px; text-transform:uppercase; letter-spacing:0.02em;">
                                            <i class="ph ${col.icon}" style="font-size:1rem;"></i> ${esc(col.titulo)}
                                        </span>
                                        <span style="background:${col.cor}; color:#ffffff; font-size:0.7rem; font-weight:800; padding:1px 8px; border-radius:999px;">
                                            ${cardsCol.length}
                                        </span>
                                    </div>

                                    <div class="caprv-coluna-scroll" data-col-key="${esc(col.key)}" style="padding:8px; display:flex; flex-direction:column; gap:8px; overflow-y:auto; flex:1;">
                                        ${cardsCol.length > 0
                                            ? cardsCol.map(a => renderCardHtml(a)).join('')
                                            : `<div style="text-align:center; color:#94a3b8; font-size:0.74rem; padding:1.75rem 0.5rem; border:1px dashed ${col.border}; border-radius:8px; background:rgba(255,255,255,0.4);">Nenhuma aprovação nesta etapa</div>`
                                        }
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                `}
            </div>
        `;

        container.querySelectorAll('.caprv-coluna-scroll[data-col-key]').forEach(el => {
            const k = el.getAttribute('data-col-key');
            if (scrollPorColuna[k]) el.scrollTop = scrollPorColuna[k];
        });
        if (tinhaFocoBusca) {
            const novoInp = document.getElementById('caprv-search-input');
            if (novoInp) {
                novoInp.focus();
                if (posSelIni !== null && posSelFim !== null) {
                    try { novoInp.setSelectionRange(posSelIni, posSelFim); } catch (_) {}
                }
            }
        } else if (tinhaFocoUser) {
            const novoUserInp = document.getElementById('caprv-user-filter-input');
            if (novoUserInp) {
                novoUserInp.focus();
                if (posUserIni !== null && posUserFim !== null) {
                    try { novoUserInp.setSelectionRange(posUserIni, posUserFim); } catch (_) {}
                }
            }
        }
    }

    function abrirOverlayModalAprovacao(htmlInterno, maxWidthPx = 980) {
        fecharOverlayModalAprovacao();
        const overlay = document.createElement('div');
        overlay.id = 'caprv-modal-overlay';
        overlay.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.52); z-index:1000; display:flex; align-items:center; justify-content:center; padding:16px; overflow-y:auto; font-family:"Inter",sans-serif;';
        overlay.innerHTML = `
            <div id="caprv-modal-dialog" style="background:#ffffff; width:100%; max-width:${maxWidthPx}px; border-radius:14px; box-shadow:0 22px 50px rgba(15,23,42,0.28); border:1px solid #e2e8f0; overflow:visible; position:relative; margin:auto;">
                ${htmlInterno}
            </div>
        `;
        // Fechar o popup ao clicar fora do diálogo
        overlay.addEventListener('mousedown', (ev) => {
            if (ev.target === overlay) {
                fecharOverlayModalAprovacao();
            }
        });
        document.body.appendChild(overlay);
        return overlay;
    }

    function fecharOverlayModalAprovacao() {
        window._onAprovacaoClienteSalvo = null;
        window._onAprovacaoContatoSalvo = null;
        window._onAprovacaoEnderecoSalvo = null;
        const el = document.getElementById('caprv-modal-overlay');
        if (el) el.remove();
    }

    function renderTabelaEquipamentosDraftHtml(equipsDraft) {
        if (!Array.isArray(equipsDraft) || !equipsDraft.length) {
            return `<div style="color:#94a3b8; font-size:0.78rem; font-style:italic; padding:10px; text-align:center;">Nenhum equipamento adicionado. Selecione o produto, informe a quantidade de produtos e a quantidade de manutenção e clique em "+ Incluir".</div>`;
        }
        return `
            <table style="width:100%; border-collapse:collapse; font-size:0.8rem; text-align:left;">
                <thead>
                    <tr style="background:#f8fafc; border-bottom:1.5px solid #cbd5e1; color:#475569; font-size:0.71rem; text-transform:uppercase;">
                        <th style="padding:6px 10px;">Nome do Produto</th>
                        <th style="padding:6px 10px; width:155px; text-align:center;">Qtd. de Produtos</th>
                        <th style="padding:6px 10px; width:165px; text-align:center;">Qtd. de Manutenção</th>
                        <th style="padding:6px 10px; width:60px; text-align:center;">Ação</th>
                    </tr>
                </thead>
                <tbody>
                    ${equipsDraft.map((eq, idx) => `
                        <tr style="border-bottom:1px solid #e2e8f0; background:#ffffff;">
                            <td style="padding:6px 10px; font-weight:800; color:#0f172a;">
                                ${esc(eq.produto)}
                            </td>
                            <td style="padding:6px 10px; text-align:center;">
                                <input type="number" min="1" value="${Number(eq.quantidade) || 1}"
                                    onchange="window._atualizarCampoEquipModalAprov(${idx}, 'quantidade', this.value)"
                                    style="width:78px; height:28px; padding:2px 6px; border:1px solid #cbd5e1; border-radius:5px; font-size:0.8rem; font-weight:800; text-align:center; color:#0f172a;">
                            </td>
                            <td style="padding:6px 10px; text-align:center;">
                                <input type="number" min="0" value="${Number(eq.qtd_manutencao) || 0}"
                                    onchange="window._atualizarCampoEquipModalAprov(${idx}, 'qtd_manutencao', this.value)"
                                    style="width:78px; height:28px; padding:2px 6px; border:1px solid #93c5fd; border-radius:5px; font-size:0.8rem; font-weight:800; text-align:center; color:#1e40af; background:#eff6ff;">
                            </td>
                            <td style="padding:6px 10px; text-align:center;">
                                <button type="button" onclick="window._removerEquipModalAprov(${idx})"
                                    title="Remover produto"
                                    style="background:#fef2f2; color:#dc2626; border:1px solid #fecaca; border-radius:5px; width:26px; height:26px; font-size:0.85rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;">&times;</button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    }

    /**
     * Renderiza o histórico de troca de Comentários com Nome, Foto, Departamento e Dia/Hora.
     */
    function renderListaComentariosHtml(comentariosArr) {
        if (!Array.isArray(comentariosArr) || !comentariosArr.length) {
            return `
                <div style="text-align:center; color:#94a3b8; font-size:0.77rem; padding:16px 8px; font-style:italic;">
                    Nenhum comentário registrado ainda. Quando a Logística responder aqui, a aprovação irá automaticamente para "Respondida"; quando o Comercial comentar, voltará para "Solicitação" com nova contagem de SLA.
                </div>
            `;
        }
        return comentariosArr.map(c => {
            const nome = String(c.usuario_nome || 'Colaborador').trim();
            const iniciais = obterIniciaisNome(nome);
            const fotoUrl = String(c.foto_url || (c.colaborador_id ? `/api/colaboradores/foto/${c.colaborador_id}` : '')).trim();
            const depto = String(c.departamento || '').trim();
            const depNorm = normStr(depto);
            const ehLog = depNorm.includes('logistic') || depNorm.includes('operac');
            const ehCom = depNorm.includes('comercial') || depNorm.includes('venda');
            const badgeBg = ehLog ? '#f0fdf4' : (ehCom ? '#fff7ed' : '#f1f5f9');
            const badgeColor = ehLog ? '#15803d' : (ehCom ? '#ea580c' : '#475569');
            const badgeBorder = ehLog ? '#bbf7d0' : (ehCom ? '#fed7aa' : '#cbd5e1');

            return `
                <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:8px 10px; display:flex; flex-direction:column; gap:5px;">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                        <div style="display:inline-flex; align-items:center; gap:7px;">
                            <div style="width:24px; height:24px; border-radius:999px; background:#ede9fe; border:1px solid #c4b5fd; color:#5b21b6; font-size:0.62rem; font-weight:800; display:inline-flex; align-items:center; justify-content:center; overflow:hidden; flex-shrink:0; position:relative;">
                                <span>${esc(iniciais)}</span>
                                ${fotoUrl ? `<img src="${esc(fotoUrl)}" alt="${esc(nome)}" onerror="this.style.display='none';" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover;">` : ''}
                            </div>
                            <span style="font-size:0.78rem; font-weight:800; color:#0f172a;">${esc(nome)}</span>
                            ${depto ? `<span style="background:${badgeBg}; color:${badgeColor}; border:1px solid ${badgeBorder}; font-size:0.66rem; font-weight:800; padding:1px 7px; border-radius:999px;">${esc(depto)}</span>` : ''}
                        </div>
                        <span style="font-size:0.69rem; color:#64748b; font-weight:600;">${esc(fmtDataHoraBr(c.data_hora))}</span>
                    </div>
                    <div style="font-size:0.8rem; color:#1e293b; white-space:pre-wrap; line-height:1.4; padding-left:31px;">${esc(c.texto)}</div>
                </div>
            `;
        }).join('');
    }

    async function abrirModalHistoricoAprovacao(aprovacaoId) {
        const aprv = (state.aprovacoes || []).find(x => Number(x.id) === Number(aprovacaoId));
        if (!aprv) return;
        const numFmt = String(aprv.numero_aprovacao || aprv.id).padStart(2, '0');

        let hist = [];
        try {
            hist = typeof aprv.historico_json === 'string'
                ? JSON.parse(aprv.historico_json || '[]')
                : (Array.isArray(aprv.historico_json) ? aprv.historico_json : []);
        } catch (_) { hist = []; }

        if (!Array.isArray(hist) || hist.length === 0) {
            hist = [{
                data_hora: aprv.criado_em || '',
                usuario: aprv.criado_por || 'Sistema',
                de_coluna: '—',
                para_coluna: aprv.coluna || 'Solicitação',
                acao: 'Criação da Solicitação',
                detalhe: 'Solicitação de aprovação registrada'
            }];
        }

        const linhasHtml = [...hist].reverse().map(h => `
            <tr style="border-bottom:1px solid #e2e8f0;">
                <td style="padding:8px 10px; white-space:nowrap; font-weight:700; color:#334155;">${esc(fmtDataHoraBr(h.data_hora))}</td>
                <td style="padding:8px 10px; font-weight:700; color:#0f172a;">${esc(h.usuario || '—')}</td>
                <td style="padding:8px 10px; white-space:nowrap;">
                    <span style="background:#f1f5f9; color:#475569; padding:2px 7px; border-radius:5px; font-size:0.72rem; font-weight:700;">${esc(h.de_coluna || '—')}</span>
                    <i class="ph ph-arrow-right" style="margin:0 4px; color:#94a3b8; font-size:0.75rem;"></i>
                    <span style="background:#fff7ed; color:#ea580c; border:1px solid #fed7aa; padding:2px 7px; border-radius:5px; font-size:0.72rem; font-weight:800;">${esc(h.para_coluna || '—')}</span>
                </td>
                <td style="padding:8px 10px; color:#475569; font-size:0.76rem;">
                    <strong>${esc(h.acao || 'Movimentação')}:</strong> ${esc(h.detalhe || '')}
                </td>
            </tr>
        `).join('');

        await Swal.fire({
            title: `Histórico de Movimentação — Aprovação Nº ${numFmt}`,
            width: '900px',
            html: `
                <div style="text-align:left; font-family:'Inter',sans-serif;">
                    <div style="max-height:420px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px; background:#ffffff;">
                        <table style="width:100%; border-collapse:collapse; font-size:0.79rem; text-align:left;">
                            <thead>
                                <tr style="background:#f8fafc; border-bottom:2px solid #cbd5e1; color:#475569; font-size:0.7rem; text-transform:uppercase; position:sticky; top:0;">
                                    <th style="padding:8px 10px; width:135px;">Data / Hora</th>
                                    <th style="padding:8px 10px; width:185px;">Usuário</th>
                                    <th style="padding:8px 10px; width:235px;">Movimentação de Coluna</th>
                                    <th style="padding:8px 10px;">Detalhe</th>
                                </tr>
                            </thead>
                            <tbody>${linhasHtml}</tbody>
                        </table>
                    </div>
                </div>
            `,
            confirmButtonText: 'Fechar Histórico',
            confirmButtonColor: '#64748b'
        });
    }

    async function abrirModalPesquisaClienteAprovacao(termoInicial, onSelectCliente) {
        const clientes = await garantirCachesClientes();
        const qIni = limparIconeCliente(termoInicial || '');

        const filtrar = (termo) => {
            const q = normStr(limparIconeCliente(termo));
            const qDigits = String(termo || '').replace(/\D/g, '');
            if (!q && !qDigits) return clientes.slice(0, 150);
            return clientes.filter(c => {
                const rz = normStr(c.nome_razao_social || '');
                const ft = normStr(c.nome_fantasia || '');
                const cod = normStr(c.codigo || '');
                const doc = String(c.cpf_cnpj || '').replace(/\D/g, '');
                return rz.includes(q) || ft.includes(q) || cod.includes(q) || (qDigits && doc.includes(qDigits));
            }).slice(0, 150);
        };

        const renderLinhas = (termo) => {
            const lista = filtrar(termo);
            if (!lista.length) {
                return `
                    <tr>
                        <td colspan="3" style="padding:1.5rem; text-align:center; color:#64748b;">
                            <div style="margin-bottom:8px; font-weight:600;">Nenhum cliente encontrado para "${esc(termo)}".</div>
                            <button type="button" onclick="Swal.close(); if(typeof window.abrirModalCadastroCliente==='function') window.abrirModalCadastroCliente(null, '${escJsSingle(limparIconeCliente(termo))}');"
                                style="background:#eab308; color:#fff; border:none; padding:6px 14px; border-radius:6px; font-weight:700; cursor:pointer; font-size:0.78rem;">
                                <i class="ph ph-plus"></i> Cadastrar Novo Cliente
                            </button>
                        </td>
                    </tr>
                `;
            }
            return lista.map(c => {
                const nomeFmt = formatarClienteComIcone(c.nome_razao_social, c.grupo_clientes);
                return `
                    <tr onclick="window._selecionarClienteSubModalAprov('${escJsSingle(c.nome_razao_social)}', '${escJsSingle(c.grupo_clientes || '')}')"
                        style="cursor:pointer; border-bottom:1px solid #e2e8f0;"
                        onmouseover="this.style.background='#f5f3ff'" onmouseout="this.style.background='#ffffff'">
                        <td style="padding:7px 10px; font-weight:800; color:#7c3aed;">${esc(c.codigo || c.id || '')}</td>
                        <td style="padding:7px 10px; font-weight:700; color:#0f172a;">${esc(nomeFmt)}</td>
                        <td style="padding:7px 10px; color:#475569; white-space:nowrap;">${esc(window.formatarCpfCnpjPadrao ? window.formatarCpfCnpjPadrao(c.cpf_cnpj, '—', c.nome_razao_social) : (c.cpf_cnpj || '—'))}</td>
                    </tr>
                `;
            }).join('');
        };

        window._selecionarClienteSubModalAprov = (razao, grupo) => {
            Swal.close();
            if (typeof onSelectCliente === 'function') onSelectCliente(razao, grupo);
        };

        await Swal.fire({
            title: 'Pesquisar Cliente',
            width: '780px',
            html: `
                <div style="text-align:left; font-family:'Inter',sans-serif; display:flex; flex-direction:column; gap:8px;">
                    <input type="text" id="swal-sub-pesq-cli-inp" value="${esc(qIni)}"
                        placeholder="Digite razão social, nome fantasia, código ou CPF/CNPJ..."
                        style="width:100%; height:34px; padding:4px 10px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; box-sizing:border-box; text-transform:none;">
                    <div style="max-height:360px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px; background:#fff;">
                        <table style="width:100%; border-collapse:collapse; font-size:0.8rem; text-align:left;">
                            <thead>
                                <tr style="background:#f8fafc; border-bottom:2px solid #cbd5e1; position:sticky; top:0;">
                                    <th style="padding:7px 10px; width:85px;">Código</th>
                                    <th style="padding:7px 10px;">Nome / Razão Social</th>
                                    <th style="padding:7px 10px; width:165px;">CPF / CNPJ</th>
                                </tr>
                            </thead>
                            <tbody id="swal-sub-pesq-cli-tbody">${renderLinhas(qIni)}</tbody>
                        </table>
                    </div>
                </div>
            `,
            showCancelButton: true,
            showConfirmButton: true,
            confirmButtonText: '<i class="ph ph-plus"></i> Cadastrar Novo Cliente',
            confirmButtonColor: '#eab308',
            cancelButtonText: 'Fechar',
            didOpen: () => {
                const inp = document.getElementById('swal-sub-pesq-cli-inp');
                const tb = document.getElementById('swal-sub-pesq-cli-tbody');
                if (inp && tb) {
                    inp.addEventListener('input', () => { tb.innerHTML = renderLinhas(inp.value); });
                    inp.addEventListener('keydown', (ev) => {
                        if (ev.key === 'Enter') {
                            ev.preventDefault();
                            const tr = tb.querySelector('tr[onclick]');
                            if (tr) tr.click();
                        }
                    });
                    inp.focus();
                    inp.select();
                }
            }
        }).then(res => {
            if (res.isConfirmed && typeof window.abrirModalCadastroCliente === 'function') {
                const t = document.getElementById('swal-sub-pesq-cli-inp')?.value || qIni;
                window.abrirModalCadastroCliente(null, limparIconeCliente(t));
            }
        });
    }

    async function abrirModalPesquisaContatoAprovacao(clienteNomeLimpo, termoInicial, onSelectContato) {
        let contatos = [];
        if (typeof window._obterDadosContatosClienteProposta === 'function') {
            try {
                const dados = await window._obterDadosContatosClienteProposta(clienteNomeLimpo);
                contatos = Array.isArray(dados?.contatosDoCliente) ? dados.contatosDoCliente : [];
            } catch (_) {}
        }

        const renderLinhas = (termo) => {
            const q = normStr(termo);
            const lista = contatos.filter(c => {
                if (!q) return true;
                return normStr(`${c.nome} ${c.cargo} ${c.email} ${c.celular}`).includes(q);
            });
            if (!lista.length) {
                return `
                    <tr>
                        <td colspan="4" style="padding:1.5rem; text-align:center; color:#64748b;">
                            <div style="margin-bottom:8px; font-weight:600;">Nenhum contato encontrado para este cliente.</div>
                            <button type="button" onclick="Swal.close(); if(typeof window.cadastrarNovoContatoProposta==='function') window.cadastrarNovoContatoProposta('${escJsSingle(termo)}', false, 'aprovacao');"
                                style="background:#eab308; color:#fff; border:none; padding:6px 14px; border-radius:6px; font-weight:700; cursor:pointer; font-size:0.78rem;">
                                <i class="ph ph-plus"></i> Cadastrar Novo Contato
                            </button>
                        </td>
                    </tr>
                `;
            }
            return lista.map(c => `
                <tr onclick="window._selecionarContatoSubModalAprov('${escJsSingle(c.nome)}')"
                    style="cursor:pointer; border-bottom:1px solid #e2e8f0;"
                    onmouseover="this.style.background='#f5f3ff'" onmouseout="this.style.background='#ffffff'">
                    <td style="padding:7px 10px; font-weight:700; color:#0f172a;">${esc(c.nome)}</td>
                    <td style="padding:7px 10px; color:#475569;">${esc(c.cargo || '—')}</td>
                    <td style="padding:7px 10px; color:#475569;">${esc(c.celular || '—')}</td>
                    <td style="padding:7px 10px; color:#475569;">${esc(c.email || '—')}</td>
                </tr>
            `).join('');
        };

        window._selecionarContatoSubModalAprov = (nomeContato) => {
            Swal.close();
            if (typeof onSelectContato === 'function') onSelectContato(nomeContato);
        };

        await Swal.fire({
            title: `Contatos do Cliente${clienteNomeLimpo ? ' — ' + formatarClienteComIcone(clienteNomeLimpo) : ''}`,
            width: '760px',
            html: `
                <div style="text-align:left; font-family:'Inter',sans-serif; display:flex; flex-direction:column; gap:8px;">
                    <input type="text" id="swal-sub-pesq-con-inp" value="${esc(termoInicial || '')}"
                        placeholder="Digite o nome, cargo, telefone ou e-mail do contato..."
                        style="width:100%; height:34px; padding:4px 10px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; box-sizing:border-box; text-transform:none;">
                    <div style="max-height:340px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px; background:#fff;">
                        <table style="width:100%; border-collapse:collapse; font-size:0.8rem; text-align:left;">
                            <thead>
                                <tr style="background:#f8fafc; border-bottom:2px solid #cbd5e1; position:sticky; top:0;">
                                    <th style="padding:7px 10px;">Nome</th>
                                    <th style="padding:7px 10px;">Cargo / Depto</th>
                                    <th style="padding:7px 10px;">Celular / Tel</th>
                                    <th style="padding:7px 10px;">E-mail</th>
                                </tr>
                            </thead>
                            <tbody id="swal-sub-pesq-con-tbody">${renderLinhas(termoInicial || '')}</tbody>
                        </table>
                    </div>
                </div>
            `,
            showCancelButton: true,
            showConfirmButton: true,
            confirmButtonText: '<i class="ph ph-plus"></i> Cadastrar Novo Contato',
            confirmButtonColor: '#eab308',
            cancelButtonText: 'Fechar',
            didOpen: () => {
                const inp = document.getElementById('swal-sub-pesq-con-inp');
                const tb = document.getElementById('swal-sub-pesq-con-tbody');
                if (inp && tb) {
                    inp.addEventListener('input', () => { tb.innerHTML = renderLinhas(inp.value); });
                    inp.addEventListener('keydown', (ev) => {
                        if (ev.key === 'Enter') {
                            ev.preventDefault();
                            const tr = tb.querySelector('tr[onclick]');
                            if (tr) tr.click();
                        }
                    });
                    inp.focus();
                }
            }
        }).then(res => {
            if (res.isConfirmed && typeof window.cadastrarNovoContatoProposta === 'function') {
                const t = document.getElementById('swal-sub-pesq-con-inp')?.value || termoInicial || '';
                window.cadastrarNovoContatoProposta(t, false, 'aprovacao');
            }
        });
    }

    async function abrirModalPesquisaEnderecoAprovacao(clienteNomeLimpo, termoInicial, onSelectEndereco) {
        let enderecos = [];
        let foundCli = null;
        if (typeof window._obterDadosEnderecosClienteProposta === 'function') {
            try {
                const dados = await window._obterDadosEnderecosClienteProposta(clienteNomeLimpo);
                enderecos = Array.isArray(dados?.enderecosDoCliente) ? dados.enderecosDoCliente : [];
                foundCli = dados?.foundCli || null;
            } catch (_) {}
        }

        const renderLinhas = (termo) => {
            const q = normStr(termo);
            const lista = enderecos.filter(e => {
                if (!q) return true;
                return normStr(`${e.nome_local} ${e.texto_completo} ${e.endereco} ${e.bairro} ${e.municipio} ${e.cep}`).includes(q);
            });
            if (!lista.length) {
                return `
                    <tr>
                        <td colspan="3" style="padding:1.5rem; text-align:center; color:#64748b;">
                            <div style="margin-bottom:8px; font-weight:600;">Nenhum endereço cadastrado encontrado para este cliente.</div>
                            <button type="button" onclick="Swal.close(); window._abrirCadastroEnderecoDoClienteAprov();"
                                style="background:#eab308; color:#fff; border:none; padding:6px 14px; border-radius:6px; font-weight:700; cursor:pointer; font-size:0.78rem;">
                                <i class="ph ph-plus"></i> Cadastrar Novo Endereço
                            </button>
                        </td>
                    </tr>
                `;
            }
            return lista.map(e => `
                <tr onclick="window._selecionarEnderecoSubModalAprov('${escJsSingle(e.texto_completo)}')"
                    style="cursor:pointer; border-bottom:1px solid #e2e8f0;"
                    onmouseover="this.style.background='#f5f3ff'" onmouseout="this.style.background='#ffffff'">
                    <td style="padding:7px 10px; font-weight:700; color:#0f172a;">${esc(e.nome_local || 'Local')}</td>
                    <td style="padding:7px 10px; color:#334155;">${esc(e.texto_completo || e.endereco || '')}</td>
                    <td style="padding:7px 10px; color:#475569; white-space:nowrap;">${esc(e.municipio || '')}${e.uf ? '/' + esc(e.uf) : ''}</td>
                </tr>
            `).join('');
        };

        window._selecionarEnderecoSubModalAprov = (textoEnd) => {
            Swal.close();
            if (typeof onSelectEndereco === 'function') onSelectEndereco(textoEnd);
        };

        window._abrirCadastroEnderecoDoClienteAprov = () => {
            if (typeof window.abrirModalEnderecosEntrega === 'function') {
                window.abrirModalEnderecosEntrega(foundCli);
            }
        };

        await Swal.fire({
            title: `Endereços de Instalação${clienteNomeLimpo ? ' — ' + formatarClienteComIcone(clienteNomeLimpo) : ''}`,
            width: '820px',
            html: `
                <div style="text-align:left; font-family:'Inter',sans-serif; display:flex; flex-direction:column; gap:8px;">
                    <input type="text" id="swal-sub-pesq-end-inp" value="${esc(termoInicial || '')}"
                        placeholder="Digite nome do local, rua, bairro, cidade ou CEP..."
                        style="width:100%; height:34px; padding:4px 10px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; box-sizing:border-box; text-transform:none;">
                    <div style="max-height:340px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px; background:#fff;">
                        <table style="width:100%; border-collapse:collapse; font-size:0.8rem; text-align:left;">
                            <thead>
                                <tr style="background:#f8fafc; border-bottom:2px solid #cbd5e1; position:sticky; top:0;">
                                    <th style="padding:7px 10px; width:170px;">Local</th>
                                    <th style="padding:7px 10px;">Endereço Completo</th>
                                    <th style="padding:7px 10px; width:140px;">Cidade / UF</th>
                                </tr>
                            </thead>
                            <tbody id="swal-sub-pesq-end-tbody">${renderLinhas(termoInicial || '')}</tbody>
                        </table>
                    </div>
                </div>
            `,
            showCancelButton: true,
            showConfirmButton: true,
            confirmButtonText: '<i class="ph ph-plus"></i> Cadastrar Novo Endereço',
            confirmButtonColor: '#eab308',
            cancelButtonText: 'Fechar',
            didOpen: () => {
                const inp = document.getElementById('swal-sub-pesq-end-inp');
                const tb = document.getElementById('swal-sub-pesq-end-tbody');
                if (inp && tb) {
                    inp.addEventListener('input', () => { tb.innerHTML = renderLinhas(inp.value); });
                    inp.addEventListener('keydown', (ev) => {
                        if (ev.key === 'Enter') {
                            ev.preventDefault();
                            const tr = tb.querySelector('tr[onclick]');
                            if (tr) tr.click();
                        }
                    });
                    inp.focus();
                }
            }
        }).then(res => {
            if (res.isConfirmed) {
                window._abrirCadastroEnderecoDoClienteAprov();
            }
        });
    }

    async function visualizarPdfPropostaNoModal(propostaId) {
        const idNum = Number(propostaId);
        if (!idNum) return;
        if (typeof window.gerarHtmlImpressaoLinkProposta !== 'function') {
            if (typeof window.baixarPdfProposta === 'function') {
                await window.baixarPdfProposta(idNum);
            }
            return;
        }
        try {
            Swal.fire({
                title: 'Carregando documento da proposta...',
                allowOutsideClick: false,
                didOpen: () => Swal.showLoading()
            });
            const { htmlCorpo } = await window.gerarHtmlImpressaoLinkProposta(idNum);
            Swal.close();

            const docFull = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><style>html,body{margin:0;padding:12px;background:#fff;}</style></head><body>${htmlCorpo}</body></html>`;

            await Swal.fire({
                title: `Documento PDF da Proposta`,
                width: '1040px',
                html: `
                    <div style="display:flex; flex-direction:column; gap:8px; text-align:left; font-family:'Inter',sans-serif;">
                        <div style="display:flex; justify-content:flex-end; gap:8px;">
                            <button type="button" onclick="if(typeof window.baixarPdfProposta==='function') window.baixarPdfProposta(${idNum});"
                                style="background:#0f172a; color:#fff; border:none; padding:6px 14px; border-radius:6px; font-size:0.78rem; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
                                <i class="ph ph-printer"></i> Imprimir / Salvar PDF
                            </button>
                        </div>
                        <iframe id="caprv-pdf-preview-iframe" style="width:100%; height:68vh; border:1px solid #cbd5e1; border-radius:8px; background:#ffffff;"></iframe>
                    </div>
                `,
                showConfirmButton: true,
                confirmButtonText: 'Fechar Visualização',
                confirmButtonColor: '#64748b',
                didOpen: () => {
                    const ifr = document.getElementById('caprv-pdf-preview-iframe');
                    if (ifr) {
                        ifr.srcdoc = docFull;
                    }
                }
            });
        } catch (e) {
            Swal.fire('Erro', 'Não foi possível visualizar o PDF da proposta: ' + (e.message || e), 'error');
        }
    }

    function propostaJaPossuiAprovacao(propostaObjOuId, ignorarAprovacaoId = 0) {
        const pid = typeof propostaObjOuId === 'object' ? Number(propostaObjOuId?.id) : Number(propostaObjOuId);
        if (!pid) return false;
        if (typeof propostaObjOuId === 'object' && propostaObjOuId?.aprovacao_id && Number(propostaObjOuId.aprovacao_id) !== Number(ignorarAprovacaoId)) {
            return true;
        }
        return (state.aprovacoes || []).some(a => Number(a.proposta_id) === pid && Number(a.id) !== Number(ignorarAprovacaoId));
    }

    async function abrirSeletorPropostaParaNovaAprovacao(clienteFiltroInicial, onSelectPropostaObj) {
        let propostas = [];
        try {
            propostas = await window.apiGet('/propostas');
            if (Array.isArray(propostas)) window._propostasData = propostas;
        } catch (_) {
            propostas = Array.isArray(window._propostasData) ? window._propostasData : [];
        }

        const isSituacaoExcluida = (faseRaw) => {
            const f = normStr(faseRaw || 'Em Elaboração');
            return f.includes('aprovad') || f.includes('reprovad') || f.includes('sem resposta') || f.includes('cancelad');
        };

        const cliNorm = normStr(limparIconeCliente(clienteFiltroInicial || ''));
        const elegiveis = (propostas || [])
            .filter(p => !isSituacaoExcluida(p.fase_negociacao) && !propostaJaPossuiAprovacao(p))
            .sort((a, b) => {
                const aM = cliNorm && normStr(limparIconeCliente(a.cliente_nome)) === cliNorm ? 1 : 0;
                const bM = cliNorm && normStr(limparIconeCliente(b.cliente_nome)) === cliNorm ? 1 : 0;
                if (bM !== aM) return bM - aM;
                return Number(b.id || 0) - Number(a.id || 0);
            });

        const renderBadgeSituacao = (fase) => {
            const f = String(fase || 'Em Elaboração').trim();
            if (typeof window.renderBadgeFaseNegociacaoHtml === 'function') {
                return window.renderBadgeFaseNegociacaoHtml(f);
            }
            return `<span style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; padding:2px 8px; border-radius:999px; font-size:0.71rem; font-weight:700; white-space:nowrap;">${esc(f)}</span>`;
        };

        const renderLinhas = (termo) => {
            const q = normStr(termo);
            const fil = elegiveis.filter(p => {
                if (!q) return true;
                return normStr(`${p.codigo} ${p.cliente_nome} ${p.endereco_instalacao} ${p.tipo} ${p.fase_negociacao}`).includes(q);
            }).slice(0, 80);

            if (!fil.length) {
                return `<tr><td colspan="6" style="padding:1.25rem; text-align:center; color:#94a3b8;">Nenhuma proposta sem aprovação vinculada encontrada.</td></tr>`;
            }
            return fil.map(p => {
                const cod = String(p.codigo || p.id).padStart(2, '0');
                return `
                    <tr style="border-bottom:1px solid #e2e8f0;"
                        onmouseover="this.style.background='#fff7ed'" onmouseout="this.style.background='#ffffff'">
                        <td style="padding:8px 10px; font-weight:800; color:#2563eb; white-space:nowrap;">Nº ${esc(cod)}</td>
                        <td style="padding:8px 10px; font-weight:700; color:#0f172a;">${esc(formatarClienteComIcone(p.cliente_nome))}</td>
                        <td style="padding:8px 10px; color:#475569; font-size:0.75rem;">${esc(p.endereco_instalacao || '—')}</td>
                        <td style="padding:8px 10px; color:#475569; font-size:0.74rem; white-space:nowrap;">${esc(p.tipo || '—')}</td>
                        <td style="padding:8px 10px; text-align:center; white-space:nowrap;">${renderBadgeSituacao(p.fase_negociacao)}</td>
                        <td style="padding:8px 10px; text-align:center; white-space:nowrap;">
                            <div style="display:inline-flex; align-items:center; gap:6px; white-space:nowrap;">
                                <button type="button"
                                    onclick="event.stopPropagation(); window._verPdfPropSubPicker(${Number(p.id)});"
                                    title="Visualizar Documento PDF da Proposta Nº ${esc(cod)}"
                                    style="background:#0f172a; color:#ffffff; border:none; width:30px; height:28px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;">
                                    <i class="ph ph-eye" style="font-size:0.95rem;"></i>
                                </button>
                                <button type="button"
                                    onclick="event.stopPropagation(); window._escolherPropSubPicker(${Number(p.id)});"
                                    style="background:#ea580c; color:#ffffff; border:none; height:28px; padding:0 11px; border-radius:6px; font-size:0.73rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:4px; white-space:nowrap;">
                                    <i class="ph ph-check"></i> Selecionar
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');
        };

        window._verPdfPropSubPicker = async (prId) => {
            await visualizarPdfPropostaNoModal(prId);
        };

        window._escolherPropSubPicker = (prId) => {
            const pObj = elegiveis.find(x => Number(x.id) === Number(prId));
            Swal.close();
            if (pObj && typeof onSelectPropostaObj === 'function') {
                onSelectPropostaObj(pObj);
            }
        };

        const qIni = limparIconeCliente(clienteFiltroInicial || '');
        const temDoCli = qIni && elegiveis.some(p => normStr(limparIconeCliente(p.cliente_nome)).includes(normStr(qIni)));
        const filtroIni = temDoCli ? qIni : '';

        await Swal.fire({
            title: 'Selecionar Proposta para Vincular',
            width: '1120px',
            showConfirmButton: false,
            showCancelButton: true,
            cancelButtonText: 'Fechar',
            html: `
                <div style="text-align:left; font-family:'Inter',sans-serif; display:flex; flex-direction:column; gap:10px;">
                    <input type="text" id="swal-pick-prop-nova-inp" value="${esc(filtroIni)}"
                        placeholder="Digite o nº da proposta, cliente, endereço ou situação..."
                        style="width:100%; height:35px; padding:4px 12px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; box-sizing:border-box; text-transform:none;">
                    <div style="max-height:400px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px; background:#fff;">
                        <table style="width:100%; border-collapse:collapse; font-size:0.79rem; text-align:left;">
                            <thead>
                                <tr style="background:#f8fafc; border-bottom:2px solid #cbd5e1; color:#475569; font-size:0.71rem; text-transform:uppercase; position:sticky; top:0;">
                                    <th style="padding:8px 10px; width:85px;">Proposta</th>
                                    <th style="padding:8px 10px;">Cliente</th>
                                    <th style="padding:8px 10px;">Endereço de Instalação</th>
                                    <th style="padding:8px 10px; width:130px;">Tipo</th>
                                    <th style="padding:8px 10px; text-align:center; width:145px;">Situação</th>
                                    <th style="padding:8px 10px; text-align:center; width:145px;">Ação</th>
                                </tr>
                            </thead>
                            <tbody id="swal-pick-prop-nova-tbody">${renderLinhas(filtroIni)}</tbody>
                        </table>
                    </div>
                </div>
            `,
            didOpen: () => {
                const inp = document.getElementById('swal-pick-prop-nova-inp');
                const tb = document.getElementById('swal-pick-prop-nova-tbody');
                if (inp && tb) {
                    inp.addEventListener('input', () => { tb.innerHTML = renderLinhas(inp.value); });
                    inp.focus();
                }
            }
        });
    }

    async function configurarFormularioAprovacaoInterativo(onTipoPropostaChange = null) {
        const clientes = await garantirCachesClientes();
        let contatosClienteAtual = [];
        let enderecosClienteAtual = [];
        let foundCliAtual = null;

        const inpCli = document.getElementById('caprv-inp-cliente');
        const dropCli = document.getElementById('caprv-drop-cliente');
        const inpCon = document.getElementById('caprv-inp-contato');
        const dropCon = document.getElementById('caprv-drop-contato');
        const inpEnd = document.getElementById('caprv-inp-endereco');
        const dropEnd = document.getElementById('caprv-drop-endereco');
        const chkNaoCliente = document.getElementById('caprv-chk-nao-cliente');
        const selTipo = document.getElementById('caprv-sel-tipo-proposta');
        const inpEq = document.getElementById('caprv-inp-equip-nome');
        const dropEq = document.getElementById('caprv-drop-equip');

        const atualizarVisibilidadeBotoesCadastro = () => {
            const naoEhCli = Boolean(chkNaoCliente && chkNaoCliente.checked);
            document.querySelectorAll('.caprv-btn-only-cliente').forEach(btn => {
                btn.style.display = naoEhCli ? 'none' : 'inline-flex';
            });
            if (inpCli) {
                inpCli.placeholder = naoEhCli
                    ? 'Digite o nome do prospect / empresa que ainda não é cliente...'
                    : 'Digite e tecle Enter ou clique na lupa para pesquisar cliente...';
            }
            if (inpCon) {
                inpCon.placeholder = naoEhCli
                    ? 'Digite o nome do contato...'
                    : 'Selecione ou pesquise o contato do cliente...';
            }
            if (inpEnd) {
                inpEnd.placeholder = naoEhCli
                    ? 'Digite o endereço completo de instalação...'
                    : 'Selecione ou pesquise o endereço de instalação do cliente...';
            }
        };

        const carregarVinculosDoCliente = async (nomeClienteRaw) => {
            const limpo = limparIconeCliente(nomeClienteRaw);
            if (!limpo) {
                contatosClienteAtual = [];
                enderecosClienteAtual = [];
                foundCliAtual = null;
                return;
            }
            if (typeof window._obterDadosContatosClienteProposta === 'function') {
                try {
                    const dc = await window._obterDadosContatosClienteProposta(limpo);
                    contatosClienteAtual = Array.isArray(dc?.contatosDoCliente) ? dc.contatosDoCliente : [];
                    foundCliAtual = dc?.foundCli || foundCliAtual;
                } catch (_) {}
            }
            if (typeof window._obterDadosEnderecosClienteProposta === 'function') {
                try {
                    const de = await window._obterDadosEnderecosClienteProposta(limpo);
                    enderecosClienteAtual = Array.isArray(de?.enderecosDoCliente) ? de.enderecosDoCliente : [];
                    foundCliAtual = de?.foundCli || foundCliAtual;
                } catch (_) {}
            }
        };

        const selecionarClienteNoForm = async (razaoSocial, grupoOpcional = '') => {
            const fmt = formatarClienteComIcone(razaoSocial, grupoOpcional);
            if (inpCli) inpCli.value = fmt === '—' ? '' : fmt;
            if (dropCli) dropCli.style.display = 'none';
            await carregarVinculosDoCliente(razaoSocial);
        };

        window._onAprovacaoClienteSalvo = async (razaoSocial, grupo) => {
            await garantirCachesClientes();
            await selecionarClienteNoForm(razaoSocial, grupo);
        };
        window._onAprovacaoContatoSalvo = async (nomeContato, empRazao) => {
            if (empRazao && inpCli && !limparIconeCliente(inpCli.value)) {
                await selecionarClienteNoForm(empRazao);
            } else if (inpCli) {
                await carregarVinculosDoCliente(inpCli.value);
            }
            if (inpCon) inpCon.value = nomeContato || '';
        };
        window._onAprovacaoEnderecoSalvo = async (enderecoCompleto) => {
            if (inpCli) await carregarVinculosDoCliente(inpCli.value);
            if (enderecoCompleto && typeof window._adicionarEnderecoModalAprov === 'function') {
                window._adicionarEnderecoModalAprov(enderecoCompleto);
            } else if (inpEnd) {
                inpEnd.value = enderecoCompleto || '';
            }
        };

        if (chkNaoCliente) {
            chkNaoCliente.addEventListener('change', () => {
                atualizarVisibilidadeBotoesCadastro();
                if (dropCli) dropCli.style.display = 'none';
                if (dropCon) dropCon.style.display = 'none';
                if (dropEnd) dropEnd.style.display = 'none';
            });
        }
        atualizarVisibilidadeBotoesCadastro();

        if (inpCli && limparIconeCliente(inpCli.value)) {
            await carregarVinculosDoCliente(inpCli.value);
        }

        if (inpCli && dropCli) {
            const renderDropCli = () => {
                if (chkNaoCliente && chkNaoCliente.checked) {
                    dropCli.style.display = 'none';
                    return;
                }
                const q = normStr(limparIconeCliente(inpCli.value));
                const matches = (clientes || []).filter(c => {
                    if (!q) return true;
                    return normStr(c.nome_razao_social || '').includes(q) ||
                           normStr(c.nome_fantasia || '').includes(q) ||
                           String(c.cpf_cnpj || '').includes(q);
                }).slice(0, 30);

                if (!matches.length) {
                    dropCli.innerHTML = `
                        <div onmousedown="event.preventDefault(); if(typeof window.abrirModalCadastroCliente==='function') window.abrirModalCadastroCliente(null, '${escJsSingle(limparIconeCliente(inpCli.value))}');"
                            style="padding:8px 10px; font-size:0.78rem; color:#ca8a04; font-weight:700; cursor:pointer; background:#fefce8;">
                            <i class="ph ph-plus-circle"></i> Cliente não encontrado. Clique para cadastrar "${esc(limparIconeCliente(inpCli.value))}"
                        </div>
                    `;
                    dropCli.style.display = 'block';
                    return;
                }
                dropCli.innerHTML = matches.map(c => {
                    const fmt = formatarClienteComIcone(c.nome_razao_social, c.grupo_clientes);
                    return `
                        <div onmousedown="event.preventDefault(); window._caprvSelectCliDrop('${escJsSingle(c.nome_razao_social)}', '${escJsSingle(c.grupo_clientes || '')}');"
                            style="padding:7px 10px; font-size:0.79rem; cursor:pointer; border-bottom:1px solid #f1f5f9; display:flex; align-items:center; justify-content:space-between; gap:8px;"
                            onmouseover="this.style.background='#f5f3ff'" onmouseout="this.style.background='#ffffff'">
                            <span style="font-weight:700; color:#0f172a;">${esc(fmt)}</span>
                            <span style="font-size:0.71rem; color:#64748b; white-space:nowrap;">${esc(window.formatarCpfCnpjPadrao ? window.formatarCpfCnpjPadrao(c.cpf_cnpj, '', c.nome_razao_social) : (c.cpf_cnpj || ''))}</span>
                        </div>
                    `;
                }).join('');
                dropCli.style.display = 'block';
            };

            window._caprvSelectCliDrop = async (rz, grp) => {
                await selecionarClienteNoForm(rz, grp);
            };

            inpCli.addEventListener('input', renderDropCli);
            inpCli.addEventListener('focus', renderDropCli);
            inpCli.addEventListener('blur', () => setTimeout(() => { dropCli.style.display = 'none'; }, 160));
            inpCli.addEventListener('keydown', (ev) => {
                if (ev.key === 'Enter') {
                    ev.preventDefault();
                    dropCli.style.display = 'none';
                    if (chkNaoCliente && chkNaoCliente.checked) return;
                    abrirModalPesquisaClienteAprovacao(inpCli.value, selecionarClienteNoForm);
                }
            });
        }

        window._caprvClickLupaCliente = () => {
            if (chkNaoCliente && chkNaoCliente.checked) return;
            abrirModalPesquisaClienteAprovacao(inpCli ? inpCli.value : '', selecionarClienteNoForm);
        };
        window._caprvClickAddCliente = () => {
            if (typeof window.abrirModalCadastroCliente === 'function') {
                window.abrirModalCadastroCliente(null, limparIconeCliente(inpCli ? inpCli.value : ''));
            }
        };

        if (inpCon && dropCon) {
            const renderDropCon = async () => {
                if (chkNaoCliente && chkNaoCliente.checked) {
                    dropCon.style.display = 'none';
                    return;
                }
                const cliLimpo = limparIconeCliente(inpCli ? inpCli.value : '');
                if (cliLimpo && !contatosClienteAtual.length) {
                    await carregarVinculosDoCliente(cliLimpo);
                }
                const q = normStr(inpCon.value);
                const matches = (contatosClienteAtual || []).filter(c => {
                    if (!q) return true;
                    return normStr(`${c.nome} ${c.cargo} ${c.email} ${c.celular}`).includes(q);
                }).slice(0, 30);

                if (!matches.length) {
                    dropCon.innerHTML = `
                        <div style="padding:7px 10px; font-size:0.76rem; color:#64748b;">
                            ${cliLimpo ? 'Nenhum contato vinculado encontrado.' : 'Selecione um cliente primeiro.'}
                        </div>
                    `;
                    dropCon.style.display = 'block';
                    return;
                }
                dropCon.innerHTML = matches.map(c => `
                    <div onmousedown="event.preventDefault(); document.getElementById('caprv-inp-contato').value='${escJsSingle(c.nome)}'; document.getElementById('caprv-drop-contato').style.display='none';"
                        style="padding:7px 10px; font-size:0.79rem; cursor:pointer; border-bottom:1px solid #f1f5f9; display:flex; align-items:center; justify-content:space-between; gap:8px;"
                        onmouseover="this.style.background='#f5f3ff'" onmouseout="this.style.background='#ffffff'">
                        <span style="font-weight:700; color:#0f172a;">${esc(c.nome)}</span>
                        <span style="font-size:0.71rem; color:#64748b;">${esc([c.cargo, c.celular || c.email].filter(Boolean).join(' • '))}</span>
                    </div>
                `).join('');
                dropCon.style.display = 'block';
            };

            inpCon.addEventListener('input', renderDropCon);
            inpCon.addEventListener('focus', renderDropCon);
            inpCon.addEventListener('blur', () => setTimeout(() => { dropCon.style.display = 'none'; }, 160));
            inpCon.addEventListener('keydown', (ev) => {
                if (ev.key === 'Enter') {
                    ev.preventDefault();
                    dropCon.style.display = 'none';
                    if (chkNaoCliente && chkNaoCliente.checked) return;
                    window._caprvClickLupaContato();
                }
            });
        }

        window._caprvClickLupaContato = () => {
            if (chkNaoCliente && chkNaoCliente.checked) return;
            const cliLimpo = limparIconeCliente(inpCli ? inpCli.value : '');
            abrirModalPesquisaContatoAprovacao(cliLimpo, inpCon ? inpCon.value : '', (nomeSel) => {
                if (inpCon) inpCon.value = nomeSel;
            });
        };
        window._caprvClickAddContato = () => {
            if (typeof window.cadastrarNovoContatoProposta === 'function') {
                window.cadastrarNovoContatoProposta(inpCon ? inpCon.value : '', false, 'aprovacao');
            }
        };

        if (inpEnd && dropEnd) {
            const renderDropEnd = async () => {
                if (chkNaoCliente && chkNaoCliente.checked) {
                    dropEnd.style.display = 'none';
                    return;
                }
                const cliLimpo = limparIconeCliente(inpCli ? inpCli.value : '');
                if (cliLimpo && !enderecosClienteAtual.length) {
                    await carregarVinculosDoCliente(cliLimpo);
                }
                const q = normStr(inpEnd.value);
                const matches = (enderecosClienteAtual || []).filter(e => {
                    if (!q) return true;
                    return normStr(`${e.nome_local} ${e.texto_completo} ${e.endereco} ${e.bairro} ${e.municipio}`).includes(q);
                }).slice(0, 30);

                if (!matches.length) {
                    dropEnd.innerHTML = `
                        <div style="padding:7px 10px; font-size:0.76rem; color:#64748b;">
                            ${cliLimpo ? 'Nenhum endereço cadastrado para este cliente. Clique no botão + para adicionar.' : 'Selecione um cliente primeiro para listar os endereços.'}
                        </div>
                    `;
                    dropEnd.style.display = 'block';
                    return;
                }
                dropEnd.innerHTML = matches.map(e => `
                    <div onmousedown="event.preventDefault(); if(typeof window._adicionarEnderecoModalAprov==='function'){window._adicionarEnderecoModalAprov('${escJsSingle(e.texto_completo)}');}else{document.getElementById('caprv-inp-endereco').value='${escJsSingle(e.texto_completo)}';} document.getElementById('caprv-drop-endereco').style.display='none';"
                        style="padding:7px 10px; font-size:0.78rem; cursor:pointer; border-bottom:1px solid #f1f5f9;"
                        onmouseover="this.style.background='#f5f3ff'" onmouseout="this.style.background='#ffffff'">
                        <div style="font-weight:700; color:#0f172a;">${esc(e.nome_local || 'Endereço')}</div>
                        <div style="font-size:0.72rem; color:#475569;">${esc(e.texto_completo)}</div>
                    </div>
                `).join('');
                dropEnd.style.display = 'block';
            };

            inpEnd.addEventListener('input', renderDropEnd);
            inpEnd.addEventListener('focus', renderDropEnd);
            inpEnd.addEventListener('blur', () => setTimeout(() => { dropEnd.style.display = 'none'; }, 160));
            inpEnd.addEventListener('keydown', (ev) => {
                if (ev.key === 'Enter') {
                    ev.preventDefault();
                    dropEnd.style.display = 'none';
                    if (chkNaoCliente && chkNaoCliente.checked) {
                        if (typeof window._adicionarEnderecoModalAprov === 'function' && inpEnd.value.trim()) {
                            window._adicionarEnderecoModalAprov(inpEnd.value.trim());
                        }
                        return;
                    }
                    window._caprvClickLupaEndereco();
                }
            });
        }

        window._caprvClickLupaEndereco = () => {
            if (chkNaoCliente && chkNaoCliente.checked) return;
            const cliLimpo = limparIconeCliente(inpCli ? inpCli.value : '');
            abrirModalPesquisaEnderecoAprovacao(cliLimpo, inpEnd ? inpEnd.value : '', (endSel) => {
                if (typeof window._adicionarEnderecoModalAprov === 'function') {
                    window._adicionarEnderecoModalAprov(endSel);
                } else if (inpEnd) {
                    inpEnd.value = endSel;
                }
            });
        };
        window._caprvClickAddEndereco = async () => {
            const cliLimpo = limparIconeCliente(inpCli ? inpCli.value : '');
            if (cliLimpo && !foundCliAtual) {
                await carregarVinculosDoCliente(cliLimpo);
            }
            if (typeof window.abrirModalEnderecosEntrega === 'function') {
                window.abrirModalEnderecosEntrega(foundCliAtual);
            }
        };

        if (inpEq && dropEq) {
            const renderDropEq = () => {
                const tipoAtual = selTipo ? selTipo.value : 'OBRA MENSAL';
                const catalogo = obterEquipamentosCatalogoPorTipo(tipoAtual);
                const q = normStr(inpEq.value);
                const matches = catalogo.filter(item => !q || normStr(item.label).includes(q) || normStr(item.codigo).includes(q));
                if (!matches.length) {
                    dropEq.style.display = 'none';
                    return;
                }
                dropEq.innerHTML = matches.map(item => `
                    <div onmousedown="event.preventDefault(); document.getElementById('caprv-inp-equip-nome').value='${escJsSingle(item.label)}'; document.getElementById('caprv-drop-equip').style.display='none';"
                        style="padding:7px 10px; font-size:0.8rem; font-weight:700; color:#0f172a; cursor:pointer; border-bottom:1px solid #f1f5f9;"
                        onmouseover="this.style.background='#f5f3ff'" onmouseout="this.style.background='#ffffff'">
                        ${esc(item.label)}
                    </div>
                `).join('');
                dropEq.style.display = 'block';
            };

            inpEq.addEventListener('input', renderDropEq);
            inpEq.addEventListener('focus', renderDropEq);
            inpEq.addEventListener('click', renderDropEq);
            inpEq.addEventListener('blur', () => setTimeout(() => { dropEq.style.display = 'none'; }, 160));
            if (selTipo) {
                selTipo.addEventListener('change', () => {
                    if (inpEq.value) inpEq.value = '';
                    if (typeof onTipoPropostaChange === 'function') {
                        onTipoPropostaChange(selTipo.value);
                    }
                });
            }
        }
    }

    // ══════════════════════════════════════════════════════════════════════════
    // SUBMÓDULO: APROVAÇÃO VALORES (Kanban 4 Colunas + Score CreditHub A/B + Ajuste do Gestor)
    // ══════════════════════════════════════════════════════════════════════════
    function normalizarColunaValores(col) {
        const c = normStr(col);
        if (c.includes('aguardando')) return 'Aguardando Comercial';
        if (c === 'aprovado' || c === 'aprovada') return 'Aprovado';
        if (c === 'reprovado' || c === 'reprovada' || c === 'recusado') return 'Reprovado';
        return 'Solicitação';
    }

    function fmtMoedaVal(v) {
        const n = Number(v) || 0;
        return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function parseMoedaVal(v) {
        if (typeof window.parseMoedaProposta === 'function') {
            return Math.max(0, Number(window.parseMoedaProposta(v)) || 0);
        }
        const s = String(v ?? '0').replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
        return Math.max(0, parseFloat(s) || 0);
    }

    function condicaoExigeScoreABFront(cond) {
        if (typeof window.condicaoPagamentoExigeScoreABProposta === 'function') {
            return window.condicaoPagamentoExigeScoreABProposta(cond);
        }
        const c = String(cond || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
        if (!c) return false;
        return ![
            'PIX 100% ANTECIPADO',
            'PIX 100% ADIANTADO',
            'PIX 50% RESERVA + 50% ANTES DA ENTREGA',
            'BOLETO ANTECIPADO',
            'BOLETO ADIANTADO',
            'REMESSA SEM COBRANCA',
            '50% NA FORMALIZACAO DO PEDIDO / 50% NA COLETA DO MATERIAL'
        ].includes(c);
    }

    async function carregarAprovacoesValoresServidor() {
        try {
            const tk = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
            const r = await fetch('/api/comercial/aprovacoes-valores', {
                headers: tk ? { 'Authorization': 'Bearer ' + tk } : {},
                cache: 'no-store'
            });
            const data = await r.json().catch(() => ({}));
            if (r.ok && data && Array.isArray(data.aprovacoes)) {
                state.aprovacoesValores = data.aprovacoes;
                if (data.contexto_usuario && typeof data.contexto_usuario === 'object') {
                    state.contextoUsuarioServidor = data.contexto_usuario;
                    sincronizarFiltroUsuarioPadraoAprovacao();
                }
                // Sincroniza cache frontal CreditHub para aparecer imediatamente em Proposta / Propostas / Contratos
                if (!window._credithubStatusCacheFront) window._credithubStatusCacheFront = {};
                state.aprovacoesValores.forEach(av => {
                    const sc = av && av.credithub_score;
                    if (sc && sc.cached && sc.documento) {
                        window._credithubStatusCacheFront[sc.documento] = sc;
                    }
                });
            }
        } catch (err) {
            console.warn('[APROVACAO_VALORES] Erro ao carregar aprovações de valores:', err);
        }
    }

    function filtrarAprovacoesValoresMemoria() {
        const q = normStr(state.buscaTexto);
        const qDigits = String(state.buscaTexto || '').replace(/\D/g, '');
        const lista = (Array.isArray(state.aprovacoesValores) ? state.aprovacoesValores : [])
            .filter(a => passaFiltroUsuarioSolicitante(a));
        if (!q && !qDigits) return lista;
        return lista.filter(a => {
            const alvo = normStr([
                a.numero_aprovacao,
                a.proposta_codigo,
                a.cliente_nome,
                a.cliente_cpf_cnpj,
                a.contato_nome,
                a.tipo_proposta,
                a.condicao_atual,
                a.condicao_solicitada,
                a.condicao_aprovada,
                a.ultimo_comentario,
                a.resposta_gestor,
                a.criado_por
            ].join(' '));
            const docLimpo = String(a.cliente_cpf_cnpj || '').replace(/\D/g, '');
            return (q && alvo.includes(q)) || (qDigits.length >= 3 && docLimpo.includes(qDigits));
        });
    }

    function renderBadgeScoreCreditHubHtml(av, tamanho = 'card') {
        const sc = (av && av.credithub_score) || {};
        const docDigits = String(av?.cliente_cpf_cnpj_digits || sc.documento || av?.cliente_cpf_cnpj || '').replace(/\D/g, '');
        const avId = Number(av?.id || 0);
        if (docDigits.length !== 11 && docDigits.length !== 14) {
            return `<span style="background:#f1f5f9; color:#64748b; border:1px solid #cbd5e1; font-size:0.68rem; font-weight:700; padding:2px 7px; border-radius:6px;">Sem CPF/CNPJ</span>`;
        }
        if (sc && sc.cached && sc.notaScore) {
            const nota = String(sc.notaScore).trim().toUpperCase();
            const cor = (window._credithubCoresPorNota && window._credithubCoresPorNota[nota])
                || CORES_SCORE_CREDITHUB[nota]
                || (nota === 'A' || nota === 'B' ? '#16a34a' : '#dc2626');
            const pad = tamanho === 'modal' ? '6px 13px' : '2px 8px';
            const fz = tamanho === 'modal' ? '0.8rem' : '0.68rem';
            const diasRestTxt = (sc.diasRestantes !== undefined && sc.diasRestantes !== null)
                ? ` (válido por mais ${Number(sc.diasRestantes)} ${Number(sc.diasRestantes) === 1 ? 'dia' : 'dias'})`
                : '';
            return `
                <button type="button"
                    onclick="event.stopPropagation(); window._comercialAprovacao.verRelatorioScoreNaAprovacaoValores('${esc(docDigits)}', ${avId}, this)"
                    title="Score CreditHub Nota ${esc(nota)}${esc(diasRestTxt)} — clique para visualizar o relatório completo"
                    style="background:${cor}; color:#ffffff; border:none; padding:${pad}; border-radius:6px; font-size:${fz}; font-weight:900; cursor:pointer; display:inline-flex; align-items:center; gap:5px; white-space:nowrap; box-shadow:0 1px 3px rgba(15,23,42,0.16);">
                    <i class="ph ph-shield-check"></i> Score ${esc(nota)}
                </button>
            `;
        }
        const padCinza = tamanho === 'modal' ? '6px 13px' : '2px 8px';
        const fzCinza = tamanho === 'modal' ? '0.78rem' : '0.68rem';
        const reabrirFlag = tamanho === 'modal' ? 'true' : 'false';
        return `
            <button type="button"
                onclick="event.stopPropagation(); window._comercialAprovacao.consultarScoreNaAprovacaoValores('${esc(docDigits)}', ${avId}, this, ${reabrirFlag})"
                title="Nenhuma consulta nos últimos 90 dias — clique para consultar o Score CreditHub agora (fica salvo em Proposta, Propostas e Contrato)"
                style="background:#64748b; color:#ffffff; border:none; padding:${padCinza}; border-radius:6px; font-size:${fzCinza}; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px; white-space:nowrap;">
                <i class="ph ph-shield-check"></i> Consultar Score
            </button>
        `;
    }

    function renderCardValoresHtml(a) {
        const colNorm = normalizarColunaValores(a.coluna);
        const numAprv = String(a.numero_aprovacao || a.id).padStart(2, '0');
        const propId = Number(a.proposta_id || 0);
        const propCod = String(a.proposta_codigo || propId).padStart(2, '0');
        const ehPlural = String(a.origem_tela || '').toLowerCase() === 'propostas';
        const lblBtnProp = ehPlural ? `Propos. ${propCod}` : `Prop. ${propCod}`;
        const cliFmt = formatarClienteComIcone(a.cliente_nome, a.cliente_grupo || '');
        const docFmt = (typeof window.formatarCpfCnpjPadrao === 'function' && a.cliente_cpf_cnpj)
            ? window.formatarCpfCnpjPadrao(a.cliente_cpf_cnpj, '')
            : String(a.cliente_cpf_cnpj || '');
        const podeArrastar = ehUsuarioThaisRicci();
        const podeExcluir = ehUsuarioThaisRicci();

        let statusBadgesHtml = '';
        const stInt = String(a.status_interno || '').toLowerCase();
        const temAjuste = Number(a.aprovado_com_ajuste) === 1;

        if (temAjuste) {
            statusBadgesHtml += `
                <span style="background:#e0f2fe; color:#0369a1; border:1px solid #7dd3fc; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                    ✏️ Aprovado com ajuste
                </span>
            `;
        }
        if (colNorm === 'Aguardando Comercial') {
            if (temAjuste || stInt === 'aguardando_comercial_ajuste') {
                statusBadgesHtml += `
                    <span style="background:#fef3c7; color:#92400e; border:1px solid #fcd34d; font-size:0.67rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:3px;">
                        ⏳ Aguardando envio ao cliente
                    </span>
                `;
            } else {
                statusBadgesHtml += `
                    <span style="background:#ffedd5; color:#9a3412; border:1px solid #fdba74; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        ❓ Aguardando resposta Comercial
                    </span>
                `;
            }
        } else if (colNorm === 'Aprovado' && !temAjuste) {
            statusBadgesHtml += `
                <span style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                    ✅ Aprovado como solicitado
                </span>
            `;
        } else if (colNorm === 'Reprovado') {
            if (String(a.motivo_reprovacao_origem || '').toLowerCase() === 'cliente' || stInt === 'recusado_cliente') {
                statusBadgesHtml += `
                    <span style="background:#f1f5f9; color:#334155; border:1px solid #94a3b8; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        🚫 Recusado Cliente
                    </span>
                `;
            } else {
                statusBadgesHtml += `
                    <span style="background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5; font-size:0.68rem; font-weight:800; padding:2px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        ❌ Reprovado Gestor
                    </span>
                `;
            }
        }

        // Resumo financeiro (Condição + Desconto)
        let condHtml = '';
        if (Number(a.solicita_condicao_pagamento) === 1 || a.condicao_aprovada) {
            const condDest = a.condicao_aprovada || a.condicao_solicitada || '';
            if (condDest) {
                condHtml = `
                    <div style="background:#f0f9ff; border:1px solid #bae6fd; border-radius:6px; padding:4px 7px; font-size:0.7rem; color:#0c4a6e; line-height:1.3;">
                        <strong>💳 Pagto:</strong> ${esc(a.condicao_atual || '—')} <i class="ph ph-arrow-right"></i> <strong style="color:#0369a1;">${esc(condDest)}</strong>
                    </div>
                `;
            }
        }

        let descHtml = '';
        if (Number(a.solicita_desconto) === 1) {
            if (a.escopo_desconto === 'total') {
                const subT = Number(a.subtotal_tabela_proposta || 0);
                const valFinal = (colNorm === 'Aprovado' || temAjuste) && Number(a.valor_total_aprovado) > 0
                    ? Number(a.valor_total_aprovado)
                    : Number(a.valor_total_solicitado || subT);
                const descRs = Math.max(0, subT - valFinal);
                descHtml = `
                    <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:6px; padding:4px 7px; font-size:0.71rem; color:#14532d; line-height:1.3;">
                        <strong>💰 Total:</strong> R$ ${fmtMoedaVal(subT)} <i class="ph ph-arrow-right"></i> <strong>R$ ${fmtMoedaVal(valFinal)}</strong>
                        ${descRs > 0 ? `<span style="color:#15803d; font-weight:800;"> (-R$ ${fmtMoedaVal(descRs)})</span>` : ''}
                    </div>
                `;
            } else {
                let itensArr = [];
                try { itensArr = typeof a.itens_solicitados_json === 'string' ? JSON.parse(a.itens_solicitados_json || '[]') : (a.itens_solicitados_json || []); } catch (_) {}
                if (Array.isArray(itensArr) && itensArr.length > 0) {
                    descHtml = `
                        <div style="display:flex; flex-direction:column; gap:3px;">
                            ${itensArr.slice(0, 3).map(it => {
                                const vDest = (colNorm === 'Aprovado' || temAjuste) && it.valor_aprovado_unit !== undefined
                                    ? Number(it.valor_aprovado_unit)
                                    : Number(it.valor_solicitado_unit ?? it.valor_tabela_unit ?? 0);
                                const nomeFmt = formatarNomeEquipamentoComIcone(it.nome, a.tipo_proposta) || it.nome;
                                return `
                                    <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:5px; padding:3px 6px; font-size:0.69rem; color:#14532d;">
                                        <strong>${Number(it.quantidade || 1)} ${esc(nomeFmt)}:</strong> R$ ${fmtMoedaVal(it.valor_tabela_unit)} <i class="ph ph-arrow-right"></i> <strong>R$ ${fmtMoedaVal(vDest)}</strong>
                                    </div>
                                `;
                            }).join('')}
                            ${itensArr.length > 3 ? `<span style="font-size:0.67rem; color:#64748b; font-weight:700;">+${itensArr.length - 3} ${(itensArr.length - 3) === 1 ? 'item' : 'itens'}</span>` : ''}
                        </div>
                    `;
                }
            }
        }

        let fobHtml = '';
        if (Number(a.solicita_frete_fob) === 1) {
            let resumoFobCard = '';
            try {
                const parsedAlvo = typeof a.frete_fob_alvo_json === 'string' ? JSON.parse(a.frete_fob_alvo_json || '{}') : (a.frete_fob_alvo_json || {});
                if (parsedAlvo && parsedAlvo.resumo) resumoFobCard = String(parsedAlvo.resumo).trim();
            } catch (_) {}
            const jaLibFobCard = Number(a.frete_fob_aprovado) === 1 && (colNorm === 'Aprovado' || colNorm === 'Aguardando Comercial');
            fobHtml = `
                <div style="background:${jaLibFobCard ? '#dcfce7' : '#fffbeb'}; border:1px solid ${jaLibFobCard ? '#86efac' : '#fde68a'}; border-radius:6px; padding:4px 7px; font-size:0.7rem; color:${jaLibFobCard ? '#166534' : '#92400e'}; font-weight:800;">
                    🚚 Frete FOB: <strong>${jaLibFobCard ? 'Liberado' : 'Solicitado'}</strong>${resumoFobCard ? ` <span style="font-weight:600;">(${esc(resumoFobCard)})</span>` : ''}
                </div>
            `;
        }

        let slaHtml = '';
        if (colNorm === 'Solicitação') {
            const startMs = resolverSlaStartMs(a);
            const sla = calcularDetalhesSlaPorStartMs(startMs);
            slaHtml = `
                <div class="caprv-sla-wrap" data-sla-start-ms="${startMs}" style="display:flex; flex-direction:column; gap:3px; margin-top:2px;">
                    <div style="height:5px; width:100%; background:#e2e8f0; border-radius:999px; overflow:hidden;">
                        <div class="caprv-sla-fill" style="height:100%; width:${sla.consumedPct}%; background:${sla.barColor}; transition:width 0.4s;"></div>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.67rem; font-weight:800;">
                        <span style="color:#64748b;">SLA (15 min)</span>
                        <span class="caprv-sla-label" style="color:${sla.barColor};">${esc(sla.label)}</span>
                    </div>
                </div>
            `;
        }

        const msgPreview = (colNorm === 'Solicitação' ? a.ultimo_comentario : (a.resposta_gestor || a.ultimo_comentario)) || '';

        return `
            <div class="caprv-card" draggable="${podeArrastar ? 'true' : 'false'}"
                ondragstart="window._comercialAprovacao.onDragStartValores(event, ${Number(a.id)})"
                onclick="window._comercialAprovacao.abrirModalDetalhesAprovacaoValores(${Number(a.id)})"
                style="background:#ffffff; border:1px solid #e2e8f0; border-left:4px solid #0f766e; border-radius:10px; padding:10px 11px; box-shadow:0 2px 6px rgba(15,23,42,0.05); cursor:pointer; display:flex; flex-direction:column; gap:6px; transition:transform 0.12s, box-shadow 0.12s;"
                onmouseover="this.style.transform='translateY(-1px)'; this.style.boxShadow='0 6px 14px rgba(15,23,42,0.09)';"
                onmouseout="this.style.transform=''; this.style.boxShadow='0 2px 6px rgba(15,23,42,0.05)';">

                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px; flex-wrap:nowrap;">
                    <div style="display:inline-flex; align-items:center; gap:4px; flex-wrap:nowrap; min-width:0; overflow:hidden;">
                        <span style="background:#0f766e; color:#ffffff; font-weight:800; font-size:0.63rem; padding:2px 6px; border-radius:5px; display:inline-flex; align-items:center; gap:3px; white-space:nowrap;">
                            <i class="ph ph-currency-circle-dollar"></i> Aprov. Val. ${esc(numAprv)}
                        </span>
                        ${propId ? `
                            <button type="button"
                                onclick="event.stopPropagation(); if(typeof window.abrirPropostaDiretoId === 'function') window.abrirPropostaDiretoId(${propId});"
                                title="Abrir Proposta Nº ${esc(propCod)}"
                                style="background:#2563eb; color:#ffffff; border:1px solid #1d4ed8; padding:2px 6px; border-radius:5px; font-size:0.63rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:3px; white-space:nowrap;">
                                <i class="ph ph-file-text"></i> ${esc(lblBtnProp)}
                            </button>
                        ` : ''}
                    </div>
                    ${podeExcluir ? `
                        <button type="button"
                            onclick="event.stopPropagation(); window._comercialAprovacao.excluirAprovacaoValores(${Number(a.id)});"
                            title="Excluir Aprovação Valores Nº ${esc(numAprv)}"
                            style="background:#fef2f2; color:#dc2626; border:1px solid #fecaca; width:21px; height:21px; border-radius:5px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                            <i class="ph ph-trash" style="font-size:0.78rem;"></i>
                        </button>
                    ` : ''}
                </div>

                ${statusBadgesHtml ? `<div style="display:flex; flex-wrap:wrap; gap:4px;">${statusBadgesHtml}</div>` : ''}

                <div style="font-size:0.82rem; font-weight:800; color:#0f172a; line-height:1.28;">
                    ${esc(cliFmt)}
                </div>

                <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
                    <span style="font-size:0.7rem; color:#64748b; font-weight:700;">${docFmt ? esc(docFmt) : 'CPF/CNPJ não informado'}</span>
                    ${renderBadgeScoreCreditHubHtml(a, 'card')}
                </div>

                ${a.tipo_proposta ? `
                    <div style="font-size:0.69rem; font-weight:800; color:#475569;">
                        Tipo: <span style="color:#0f172a;">${esc(a.tipo_proposta)}</span>
                    </div>
                ` : ''}

                ${condHtml}
                ${fobHtml}
                ${descHtml}

                ${msgPreview ? `
                    <div style="font-size:0.7rem; color:#475569; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:4px 7px; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; line-height:1.3;">
                        💬 ${esc(msgPreview)}
                    </div>
                ` : ''}

                ${slaHtml}

                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding-top:6px; border-top:1px dashed #e2e8f0; margin-top:2px;">
                    ${renderAtendenteAvatarHtml(a, 22, 0.71)}
                    <span style="font-size:0.65rem; color:#94a3b8; white-space:nowrap;">${esc(fmtDataHoraBr(a.atualizado_em || a.criado_em))}</span>
                </div>
            </div>
        `;
    }

    function renderComentariosComAnexosValoresHtml(comentariosArr) {
        if (!Array.isArray(comentariosArr) || !comentariosArr.length) {
            return `<div style="text-align:center; color:#94a3b8; font-size:0.77rem; padding:14px; font-style:italic;">Nenhum comentário registrado nesta proposta ainda.</div>`;
        }
        return comentariosArr.map(c => {
            const nome = String(c.autor_nome || c.usuario_username || 'Colaborador').trim();
            const iniciais = obterIniciaisNome(nome);
            const fotoUrl = String(c.autor_foto_url || (c.colaborador_id ? `/api/colaboradores/foto/${c.colaborador_id}` : '')).trim();
            const depto = String(c.autor_departamento || '').trim();
            let anexos = [];
            try { anexos = typeof c.anexos_json === 'string' ? JSON.parse(c.anexos_json || '[]') : (c.anexos_json || []); } catch (_) {}

            const anexosHtml = (Array.isArray(anexos) && anexos.length > 0) ? `
                <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:6px; padding-left:31px;">
                    ${anexos.map(an => {
                        const urlAn = an.id ? `/api/propostas/anexos-contrato/${an.id}/arquivo` : (an.url || '');
                        const nomeArq = (typeof window.normalizarNomeArquivoExibicao === 'function')
                            ? window.normalizarNomeArquivoExibicao(an.nome_arquivo || an.titulo || 'anexo')
                            : String(an.nome_arquivo || an.titulo || 'anexo');
                        const thumb = (typeof window.montarHtmlMiniaturaDocumento === 'function' && urlAn)
                            ? window.montarHtmlMiniaturaDocumento({
                                url: urlAn,
                                nomeArquivo: nomeArq,
                                mimeType: an.mime_type || '',
                                largura: 64,
                                altura: 64
                            })
                            : `<i class="ph ph-file" style="font-size:1.3rem; color:#6d28d9;"></i>`;
                        return `
                            <a href="${esc(urlAn)}" target="_blank" rel="noopener"
                                style="display:inline-flex; align-items:center; gap:7px; background:#ffffff; border:1px solid #ddd6fe; border-radius:8px; padding:4px 8px; text-decoration:none; color:#1e293b; font-size:0.73rem; font-weight:700; max-width:240px;">
                                <span style="flex-shrink:0;">${thumb}</span>
                                <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(nomeArq)}</span>
                            </a>
                        `;
                    }).join('')}
                </div>
            ` : '';

            return `
                <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:8px 10px; display:flex; flex-direction:column; gap:4px;">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                        <div style="display:inline-flex; align-items:center; gap:7px;">
                            <div style="width:24px; height:24px; border-radius:999px; background:#ede9fe; border:1px solid #c4b5fd; color:#5b21b6; font-size:0.62rem; font-weight:800; display:inline-flex; align-items:center; justify-content:center; overflow:hidden; position:relative;">
                                <span>${esc(iniciais)}</span>
                                ${fotoUrl ? `<img src="${esc(fotoUrl)}" alt="${esc(nome)}" onerror="this.style.display='none';" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover;">` : ''}
                            </div>
                            <span style="font-size:0.78rem; font-weight:800; color:#0f172a;">${esc(nome)}</span>
                            ${depto ? `<span style="background:#eef2ff; color:#4338ca; border:1px solid #c7d2fe; font-size:0.65rem; font-weight:800; padding:1px 7px; border-radius:999px;">${esc(depto)}</span>` : ''}
                        </div>
                        <span style="font-size:0.68rem; color:#64748b; font-weight:600;">${esc(fmtDataHoraBr(c.criado_em))}</span>
                    </div>
                    <div style="font-size:0.79rem; color:#1e293b; white-space:pre-wrap; line-height:1.4; padding-left:31px;">${esc(c.comentario || '')}</div>
                    ${anexosHtml}
                </div>
            `;
        }).join('');
    }

    window._comercialAprovacao = {
        async init() {
            garantirAbaPrincipalPermitida();
            renderKanbanBoard();
            await Promise.all([
                carregarAprovacoesServidor(),
                carregarAprovacoesValoresServidor()
            ]);
            garantirAbaPrincipalPermitida();
            renderKanbanBoard();
            if (window._comercialAprovacaoValoresIdAbrir) {
                const idAbrir = Number(window._comercialAprovacaoValoresIdAbrir);
                window._comercialAprovacaoValoresIdAbrir = 0;
                if (idAbrir > 0) {
                    setTimeout(() => this.abrirModalDetalhesAprovacaoValores(idAbrir), 100);
                }
            }
        },

        async recarregar() {
            await Promise.all([
                carregarAprovacoesServidor(),
                carregarAprovacoesValoresServidor()
            ]);
            renderKanbanBoard();
        },

        async trocarAbaPrincipal(novaAba, idAbrirValores = 0) {
            const p = obterPermissoesAbasAprovacao();
            if (novaAba === 'valores' && !p.valores) return;
            if (novaAba === 'logistica' && !p.logistica) return;
            state.abaPrincipal = novaAba === 'valores' ? 'valores' : 'logistica';
            if (state.abaPrincipal === 'valores') {
                await carregarAprovacoesValoresServidor();
            } else {
                await carregarAprovacoesServidor();
            }
            renderKanbanBoard();
            if (idAbrirValores && state.abaPrincipal === 'valores') {
                await this.abrirModalDetalhesAprovacaoValores(Number(idAbrirValores));
            }
        },

        onInputBusca(val) {
            state.buscaTexto = val || '';
            const pos = document.getElementById('caprv-search-input')?.selectionStart || state.buscaTexto.length;
            renderKanbanBoard();
            const inp = document.getElementById('caprv-search-input');
            if (inp) {
                inp.focus();
                try { inp.setSelectionRange(pos, pos); } catch (_) {}
            }
        },

        abrirDropdownFiltroUsuario(forcarAbrir = true) {
            const drop = document.getElementById('caprv-user-filter-dropdown');
            if (drop) drop.style.display = forcarAbrir ? 'block' : 'none';
        },

        toggleDropdownFiltroUsuario() {
            const drop = document.getElementById('caprv-user-filter-dropdown');
            if (!drop) return;
            const abrindo = drop.style.display !== 'block';
            drop.style.display = abrindo ? 'block' : 'none';
            if (abrindo) {
                const inp = document.getElementById('caprv-user-filter-input');
                if (inp) inp.focus();
            }
        },

        onInputFiltroUsuario(val) {
            state.filtroUsuarioAlteradoManualmente = true;
            state.filtroUsuario = val || '';
            const drop = document.getElementById('caprv-user-filter-dropdown');
            if (drop) drop.style.display = 'block';
            renderKanbanBoard();
        },

        selecionarFiltroUsuario(nomeEscolhido) {
            state.filtroUsuarioAlteradoManualmente = true;
            state.filtroUsuario = String(nomeEscolhido || '').trim();
            const drop = document.getElementById('caprv-user-filter-dropdown');
            if (drop) drop.style.display = 'none';
            renderKanbanBoard();
        },

        limparFiltroUsuario() {
            state.filtroUsuarioAlteradoManualmente = true;
            state.filtroUsuario = '';
            const drop = document.getElementById('caprv-user-filter-dropdown');
            if (drop) drop.style.display = 'none';
            renderKanbanBoard();
        },

        onToggleFiltroUrgente(checked) {
            state.apenasUrgentes = Boolean(checked);
            renderKanbanBoard();
        },

        ehAdminLivre() {
            return ehUsuarioThaisRicci();
        },

        onDragStart(event, id) {
            const aprvDrag = (state.aprovacoes || []).find(x => Number(x.id) === Number(id));
            const colDrag = aprvDrag ? normalizarColuna(aprvDrag.coluna) : '';
            if (!ehUsuarioThaisRicci() && colDrag !== 'Respondida') {
                event.preventDefault();
                state.draggingId = null;
                return;
            }
            state.draggingId = Number(id);
            if (event.dataTransfer) {
                event.dataTransfer.setData('text/plain', String(id));
            }
        },

        async onDropColuna(event, novaColuna) {
            event.preventDefault();
            const id = Number(state.draggingId || (event.dataTransfer && event.dataTransfer.getData('text/plain')));
            state.draggingId = null;
            if (!id) return;
            await this.mudarColunaRapido(id, novaColuna);
        },

        async mudarColunaRapido(id, novaColuna) {
            const aprv = (state.aprovacoes || []).find(x => Number(x.id) === Number(id));
            if (!aprv) return;
            const colOrigem = normalizarColuna(aprv.coluna);
            const colDestino = normalizarColuna(novaColuna);
            if (colOrigem === colDestino) return;

            // Usuário comum: permitido mover manualmente APENAS de "Respondida" para "Aguardando Cliente"
            const ehTransicaoPermitidaComum = (colOrigem === 'Respondida' && colDestino === 'Aguardando Cliente');
            if (!ehUsuarioThaisRicci() && !ehTransicaoPermitidaComum) {
                Swal.fire({
                    icon: 'info',
                    title: 'Movimentação Restrita',
                    html: colOrigem === 'Respondida'
                        ? `A partir da coluna <strong>Respondida</strong>, só é permitido mover manualmente para a coluna <strong>Aguardando Cliente</strong>.`
                        : `A movimentação manual só é permitida da coluna <strong>Respondida</strong> para <strong>Aguardando Cliente</strong>.<br><br>As demais movimentações ocorrem automaticamente pelas ações da <strong>Aprovação de Entrega</strong>.`
                });
                return;
            }

            try {
                const tk = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
                const r = await fetch(`/api/comercial/aprovacoes/${id}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(tk ? { 'Authorization': 'Bearer ' + tk } : {})
                    },
                    body: JSON.stringify({ coluna: novaColuna })
                });
                const res = await r.json();
                if (r.ok && res.success) {
                    if (res.aprovacao && typeof res.aprovacao === 'object') {
                        Object.assign(aprv, res.aprovacao);
                    }
                    aprv.coluna = novaColuna;
                    renderKanbanBoard();
                    if (typeof window.atualizarBarraPendenciasUnificada === 'function') {
                        window.atualizarBarraPendenciasUnificada();
                    }
                    if (typeof mostrarToastSucesso === 'function') {
                        mostrarToastSucesso(`Aprovação Nº ${aprv.numero_aprovacao} movida para "${novaColuna}"!`);
                    }
                } else {
                    Swal.fire('Aviso', (res && res.error) || 'Não foi possível mover a aprovação.', 'warning');
                }
            } catch (e) {
                console.error(e);
            }
        },

        async abrirHistorico(id) {
            await abrirModalHistoricoAprovacao(id);
        },

        async excluirAprovacao(id, fecharModalApos = false) {
            if (!ehUsuarioThaisRicci()) {
                Swal.fire('Acesso Restrito', 'Apenas o usuário thais.ricci pode excluir uma aprovação.', 'warning');
                return false;
            }
            const aprv = (state.aprovacoes || []).find(x => Number(x.id) === Number(id));
            const numFmt = aprv ? String(aprv.numero_aprovacao || aprv.id).padStart(2, '0') : String(id);

            const ask = await Swal.fire({
                icon: 'warning',
                title: `Excluir Aprovação Nº ${numFmt}?`,
                html: `Tem certeza que deseja excluir a <strong>Aprovação Nº ${esc(numFmt)}</strong>?<br><span style="font-size:0.78rem; color:#64748b;">Caso esteja vinculada a uma proposta, o vínculo será removido.</span>`,
                showCancelButton: true,
                confirmButtonText: '<i class="ph ph-trash"></i> Sim, Excluir',
                confirmButtonColor: '#dc2626',
                cancelButtonText: 'Cancelar'
            });
            if (!ask.isConfirmed) return false;

            try {
                const tk = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
                const r = await fetch(`/api/comercial/aprovacoes/${id}`, {
                    method: 'DELETE',
                    headers: tk ? { 'Authorization': 'Bearer ' + tk } : {}
                });
                const res = await r.json();
                if (!r.ok || !res.success) {
                    Swal.fire('Erro', (res && res.error) || 'Não foi possível excluir a aprovação.', 'error');
                    return false;
                }
                if (Array.isArray(window._propostasData)) {
                    window._propostasData.forEach(p => {
                        if (Number(p.aprovacao_id) === Number(id)) {
                            p.aprovacao_id = null;
                            p.numero_aprovacao = null;
                        }
                    });
                }
                if (typeof window.atualizarVisibilidadeBotoesPosSalvoProposta === 'function') {
                    window.atualizarVisibilidadeBotoesPosSalvoProposta();
                }
                if (fecharModalApos) {
                    fecharOverlayModalAprovacao();
                }
                await carregarAprovacoesServidor();
                renderKanbanBoard();
                if (typeof mostrarToastSucesso === 'function') {
                    mostrarToastSucesso(`Aprovação Nº ${numFmt} excluída com sucesso!`);
                }
                return true;
            } catch (e) {
                Swal.fire('Erro', e.message || 'Erro ao excluir aprovação.', 'error');
                return false;
            }
        },

        async abrirModalNovaAprovacao(dadosIniciais = {}, onCreatedCallback = null) {
            await garantirCachesClientes();
            let propIdSelecionada = dadosIniciais.proposta_id ? Number(dadosIniciais.proposta_id) : null;
            let propCodigoSelecionado = String(dadosIniciais.proposta_codigo || '').trim();
            let desejarVincularProp = Boolean(propIdSelecionada);

            const tipoIniRaw = String(dadosIniciais.tipo_proposta || 'OBRA MENSAL').trim().toUpperCase().replace(/^PROPOSTA\s+/i, '');
            const tipoIni = TIPOS_PROPOSTA_APROVACAO.some(t => t.value === tipoIniRaw) ? tipoIniRaw : 'OBRA MENSAL';
            const cliIni = limparIconeCliente(dadosIniciais.cliente_nome || '');
            const contIni = String(dadosIniciais.contato_nome || '').trim();
            const endIni = String(dadosIniciais.endereco_instalacao || '').trim();
            let enderecosDraft = parseListaEnderecosInstalacao(endIni);
            const equipsIni = Array.isArray(dadosIniciais.equipamentos)
                ? dadosIniciais.equipamentos
                : parseEquipamentosLista(dadosIniciais.equipamentos_json || '[]');
            const obsIni = String(dadosIniciais.observacoes || '').trim();

            let equipsDraft = equipsIni.map(it => {
                const rawNome = String(it.produto || it.descricao || it.nome || '').trim();
                return {
                    produto: formatarNomeEquipamentoComIcone(rawNome, tipoIni),
                    quantidade: Math.max(1, parseInt(it.quantidade ?? it.qtde ?? 1, 10) || 1),
                    qtd_manutencao: extrairQtdManutencaoItem(it, tipoIni),
                    observacao: String(it.observacao || '').trim()
                };
            }).filter(it => it.produto);

            const atualizarChipsEnderecosDom = () => {
                const w = document.getElementById('caprv-enderecos-chips-list');
                if (w) w.innerHTML = renderChipsEnderecosDraftHtml(enderecosDraft);
            };

            window._adicionarEnderecoModalAprov = (endRawOpcional) => {
                const inpE = document.getElementById('caprv-inp-endereco');
                const valRaw = endRawOpcional !== undefined ? String(endRawOpcional || '') : String(inpE?.value || '');
                const novos = parseListaEnderecosInstalacao(valRaw);
                if (!novos.length) return;
                novos.forEach(item => {
                    if (!enderecosDraft.some(ex => normStr(ex) === normStr(item))) {
                        enderecosDraft.push(item);
                    }
                });
                if (inpE) inpE.value = '';
                atualizarChipsEnderecosDom();
            };

            window._removerEnderecoModalAprov = (idx) => {
                enderecosDraft.splice(idx, 1);
                atualizarChipsEnderecosDom();
            };

            const atualizarTabelaEquipsDom = () => {
                const w = document.getElementById('caprv-equips-list');
                if (w) w.innerHTML = renderTabelaEquipamentosDraftHtml(equipsDraft);
            };

            const atualizarPainelVinculoPropHtml = () => {
                const wrap = document.getElementById('caprv-nova-vinc-prop-box');
                if (!wrap) return;
                if (!desejarVincularProp) {
                    wrap.innerHTML = `<span style="font-size:0.76rem; color:#64748b;">Esta aprovação será criada sem proposta vinculada (poderá ser vinculada depois).</span>`;
                    return;
                }
                if (propIdSelecionada) {
                    const codFmt = String(propCodigoSelecionado || propIdSelecionada).padStart(2, '0');
                    wrap.innerHTML = `
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            <span style="background:#2563eb; color:#ffffff; font-weight:800; font-size:0.76rem; padding:3px 10px; border-radius:6px; display:inline-flex; align-items:center; gap:5px;">
                                <i class="ph ph-file-text"></i> Vinculada à Proposta Nº ${esc(codFmt)}
                            </span>
                            <button type="button" onclick="window._abrirSeletorPropostaModalNovaAprov()"
                                style="background:#ffffff; color:#ea580c; border:1px solid #fdba74; padding:3px 10px; border-radius:6px; font-size:0.74rem; font-weight:700; cursor:pointer;">
                                Trocar Proposta
                            </button>
                        </div>
                    `;
                } else {
                    wrap.innerHTML = `
                        <button type="button" onclick="window._abrirSeletorPropostaModalNovaAprov()"
                            style="background:#ea580c; color:#ffffff; border:none; padding:5px 12px; border-radius:6px; font-size:0.76rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px;">
                            <i class="ph ph-magnifying-glass"></i> Selecionar Proposta para Vincular
                        </button>
                    `;
                }
            };

            window._onToggleDesejaVincularPropNovaAprov = (val) => {
                desejarVincularProp = (val === 'sim');
                if (!desejarVincularProp) {
                    propIdSelecionada = null;
                    propCodigoSelecionado = '';
                }
                atualizarPainelVinculoPropHtml();
                if (desejarVincularProp && !propIdSelecionada) {
                    window._abrirSeletorPropostaModalNovaAprov();
                }
            };

            window._abrirSeletorPropostaModalNovaAprov = () => {
                const cliAtual = document.getElementById('caprv-inp-cliente')?.value || '';
                abrirSeletorPropostaParaNovaAprovacao(cliAtual, (pObj) => {
                    propIdSelecionada = Number(pObj.id);
                    propCodigoSelecionado = String(pObj.codigo || pObj.id);
                    desejarVincularProp = true;
                    const selVinc = document.getElementById('caprv-sel-deseja-vincular');
                    if (selVinc) selVinc.value = 'sim';
                    atualizarPainelVinculoPropHtml();

                    const inpCli = document.getElementById('caprv-inp-cliente');
                    if (inpCli && pObj.cliente_nome) {
                        inpCli.value = formatarClienteComIcone(pObj.cliente_nome);
                        inpCli.dispatchEvent(new Event('input'));
                    }
                    const dropCli = document.getElementById('caprv-drop-cliente');
                    if (dropCli) dropCli.style.display = 'none';

                    const inpCon = document.getElementById('caprv-inp-contato');
                    if (inpCon && pObj.contato_nome) inpCon.value = pObj.contato_nome;

                    const inpEnd = document.getElementById('caprv-inp-endereco');
                    if (inpEnd) inpEnd.value = '';
                    if (pObj.endereco_instalacao) {
                        enderecosDraft = parseListaEnderecosInstalacao(pObj.endereco_instalacao);
                        atualizarChipsEnderecosDom();
                    }

                    const selTipo = document.getElementById('caprv-sel-tipo-proposta');
                    const tPropUp = String(pObj.tipo || '').trim().toUpperCase().replace(/^PROPOSTA\s+/i, '');
                    if (selTipo && TIPOS_PROPOSTA_APROVACAO.some(t => t.value === tPropUp)) {
                        selTipo.value = tPropUp;
                    }

                    const itensProp = parseEquipamentosLista(pObj.itens);
                    if (itensProp.length > 0) {
                        const tUsar = selTipo ? selTipo.value : 'OBRA MENSAL';
                        equipsDraft = itensProp.map(it => ({
                            produto: formatarNomeEquipamentoComIcone(it.produto || it.descricao || it.nome || '', tUsar),
                            quantidade: Math.max(1, parseInt(it.quantidade ?? it.qtde ?? 1, 10) || 1),
                            qtd_manutencao: extrairQtdManutencaoItem(it, tUsar),
                            observacao: String(it.observacao || '').trim()
                        })).filter(it => it.produto);
                        atualizarTabelaEquipsDom();
                    }
                });
            };

            window._removerEquipModalAprov = (idx) => {
                equipsDraft.splice(idx, 1);
                atualizarTabelaEquipsDom();
            };

            window._atualizarCampoEquipModalAprov = (idx, campo, valor) => {
                if (!equipsDraft[idx]) return;
                if (campo === 'quantidade') {
                    equipsDraft[idx].quantidade = Math.max(1, parseInt(valor || '1', 10) || 1);
                } else if (campo === 'qtd_manutencao') {
                    equipsDraft[idx].qtd_manutencao = Math.max(0, parseInt(valor || '0', 10) || 0);
                }
            };

            window._adicionarEquipModalAprov = () => {
                const tipoSel = document.getElementById('caprv-sel-tipo-proposta')?.value || 'OBRA MENSAL';
                const nmRaw = String(document.getElementById('caprv-inp-equip-nome')?.value || '').trim();
                const qt = Math.max(1, parseInt(document.getElementById('caprv-inp-equip-qtd')?.value || '1', 10) || 1);
                const qm = Math.max(0, parseInt(document.getElementById('caprv-inp-equip-manut')?.value || '0', 10) || 0);
                if (!nmRaw) return;
                const nmFmt = formatarNomeEquipamentoComIcone(nmRaw, tipoSel);
                equipsDraft.push({ produto: nmFmt, quantidade: qt, qtd_manutencao: qm, observacao: '' });
                const inpN = document.getElementById('caprv-inp-equip-nome');
                if (inpN) inpN.value = '';
                atualizarTabelaEquipsDom();
            };

            return new Promise(async (resolve) => {
                window._fecharModalNovaAprovCancel = () => {
                    fecharOverlayModalAprovacao();
                    resolve(null);
                };

                window._salvarModalNovaAprovConfirm = async () => {
                    const cliRaw = limparIconeCliente(document.getElementById('caprv-inp-cliente')?.value || '');
                    if (!cliRaw) {
                        Swal.fire('Campo Obrigatório', 'Informe o Nome do Cliente.', 'warning');
                        return;
                    }
                    if (desejarVincularProp && !propIdSelecionada) {
                        Swal.fire('Selecione a Proposta', 'Você marcou que deseja vincular a uma proposta. Selecione a proposta ou mude a opção para "Não vincular a uma proposta agora".', 'warning');
                        return;
                    }
                    const endDigitado = String(document.getElementById('caprv-inp-endereco')?.value || '').trim();
                    if (endDigitado) {
                        parseListaEnderecosInstalacao(endDigitado).forEach(item => {
                            if (!enderecosDraft.some(ex => normStr(ex) === normStr(item))) {
                                enderecosDraft.push(item);
                            }
                        });
                    }
                    const payload = {
                        proposta_id: desejarVincularProp ? propIdSelecionada : null,
                        proposta_codigo: desejarVincularProp ? propCodigoSelecionado : '',
                        tipo_proposta: document.getElementById('caprv-sel-tipo-proposta')?.value || 'OBRA MENSAL',
                        ainda_nao_e_cliente: Boolean(document.getElementById('caprv-chk-nao-cliente')?.checked),
                        cliente_nome: cliRaw,
                        contato_nome: String(document.getElementById('caprv-inp-contato')?.value || '').trim(),
                        endereco_instalacao: enderecosDraft.join(' | '),
                        equipamentos: equipsDraft,
                        coluna: 'Solicitação',
                        urgente: Boolean(document.getElementById('caprv-chk-urgente')?.checked),
                        observacoes: String(document.getElementById('caprv-inp-obs')?.value || '').trim()
                    };

                    try {
                        const tk = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
                        const r = await fetch('/api/comercial/aprovacoes', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                ...(tk ? { 'Authorization': 'Bearer ' + tk } : {})
                            },
                            body: JSON.stringify(payload)
                        });
                        const res = await r.json();
                        if (!r.ok || !res.success) {
                            Swal.fire('Erro', (res && res.error) || 'Não foi possível criar a aprovação.', 'error');
                            return;
                        }
                        if (payload.proposta_id && Array.isArray(window._propostasData)) {
                            const pMem = window._propostasData.find(p => Number(p.id) === Number(payload.proposta_id));
                            if (pMem) {
                                pMem.aprovacao_id = res.aprovacao?.id;
                                pMem.numero_aprovacao = res.numero_aprovacao;
                            }
                        }
                        if (typeof window.atualizarVisibilidadeBotoesPosSalvoProposta === 'function') {
                            window.atualizarVisibilidadeBotoesPosSalvoProposta();
                        }
                        fecharOverlayModalAprovacao();
                        await carregarAprovacoesServidor();
                        renderKanbanBoard();
                        if (typeof mostrarToastSucesso === 'function') {
                            mostrarToastSucesso(`Aprovação Nº ${res.numero_aprovacao} criada com sucesso!`);
                        }
                        if (typeof onCreatedCallback === 'function') {
                            onCreatedCallback(res.aprovacao);
                        }
                        resolve(res.aprovacao);
                    } catch (e) {
                        Swal.fire('Erro', e.message || 'Erro ao criar aprovação.', 'error');
                    }
                };

                const cliFmtIni = cliIni ? formatarClienteComIcone(cliIni) : '';

                abrirOverlayModalAprovacao(`
                    <div style="padding:1.25rem 1.5rem; display:flex; flex-direction:column; gap:13px;">
                        <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; border-bottom:1px solid #e2e8f0; padding-bottom:10px; flex-wrap:wrap;">
                            <div style="display:flex; align-items:center; gap:10px;">
                                <div style="width:36px; height:36px; border-radius:9px; background:#fff7ed; border:1px solid #fed7aa; color:#ea580c; display:flex; align-items:center; justify-content:center;">
                                    <i class="ph ph-seal-check" style="font-size:1.3rem;"></i>
                                </div>
                                <h3 style="margin:0; font-size:1.15rem; font-weight:800; color:#0f172a;">
                                    Nova Solicitação de Aprovação
                                </h3>
                            </div>

                            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                                <label style="display:inline-flex; align-items:center; gap:6px; background:#f8fafc; border:1px solid #cbd5e1; color:#334155; padding:5px 11px; border-radius:6px; font-size:0.78rem; font-weight:700; cursor:pointer; user-select:none;">
                                    <input type="checkbox" id="caprv-chk-nao-cliente" style="margin:0; width:14px; height:14px; accent-color:#ea580c;">
                                    <span>Ainda não é cliente</span>
                                </label>

                                <label style="display:inline-flex; align-items:center; gap:6px; background:#fef2f2; border:1.5px solid #ef4444; color:#dc2626; padding:5px 12px; border-radius:6px; font-size:0.78rem; font-weight:800; cursor:pointer; user-select:none;">
                                    <input type="checkbox" id="caprv-chk-urgente" style="margin:0; width:14px; height:14px; accent-color:#dc2626;">
                                    <span>🚨 APROVAÇÃO URGENTE</span>
                                </label>
                            </div>
                        </div>

                        <div style="background:#fff7ed; border:1px solid #fed7aa; border-radius:8px; padding:8px 12px; display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
                            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                                <label style="font-size:0.78rem; font-weight:800; color:#9a3412; display:inline-flex; align-items:center; gap:5px;">
                                    <i class="ph ph-link"></i> Gostaria de vincular a uma proposta?
                                </label>
                                <select id="caprv-sel-deseja-vincular"
                                    onchange="window._onToggleDesejaVincularPropNovaAprov(this.value)"
                                    style="height:30px; padding:2px 10px; border:1px solid #fdba74; border-radius:6px; font-size:0.78rem; font-weight:700; color:#0f172a; background:#ffffff; text-transform:none;">
                                    <option value="nao" ${!desejarVincularProp ? 'selected' : ''}>Não vincular a uma proposta agora</option>
                                    <option value="sim" ${desejarVincularProp ? 'selected' : ''}>Sim, vincular a uma proposta</option>
                                </select>
                            </div>
                            <div id="caprv-nova-vinc-prop-box"></div>
                        </div>

                        <div style="display:grid; grid-template-columns:1fr 1.8fr 1.2fr; gap:12px; align-items:end;">
                            <div>
                                <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Tipo de Proposta <span style="color:#dc2626;">*</span></label>
                                <select id="caprv-sel-tipo-proposta"
                                    style="width:100%; height:34px; padding:4px 8px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; font-weight:700; color:#0f172a; background:#fff; box-sizing:border-box; text-transform:none;">
                                    ${TIPOS_PROPOSTA_APROVACAO.map(t => `<option value="${esc(t.value)}" ${tipoIni === t.value ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}
                                </select>
                            </div>

                            <div style="position:relative;">
                                <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Cliente <span style="color:#dc2626;">*</span></label>
                                <div style="display:flex; align-items:center; gap:4px;">
                                    <input type="text" id="caprv-inp-cliente" value="${esc(cliFmtIni === '—' ? '' : cliFmtIni)}"
                                        autocomplete="off"
                                        style="flex:1; height:34px; padding:4px 10px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; box-sizing:border-box; text-transform:none;">
                                    <button type="button" class="caprv-btn-only-cliente" onclick="window._caprvClickLupaCliente()"
                                        title="Pesquisar Cliente (ou pressione Enter)"
                                        style="background:#2563eb; color:#ffffff; border:none; width:34px; height:34px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                                        <i class="ph ph-magnifying-glass" style="font-size:1rem;"></i>
                                    </button>
                                    <button type="button" class="caprv-btn-only-cliente" onclick="window._caprvClickAddCliente()"
                                        title="Adicionar Novo Cliente"
                                        style="background:#eab308; color:#ffffff; border:none; width:34px; height:34px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                                        <i class="ph ph-plus" style="font-size:1rem; font-weight:bold;"></i>
                                    </button>
                                </div>
                                <div id="caprv-drop-cliente" style="display:none; position:absolute; top:100%; left:0; right:0; max-height:220px; overflow-y:auto; background:#ffffff; border:1px solid #cbd5e1; border-radius:8px; box-shadow:0 10px 25px rgba(15,23,42,0.15); z-index:2500; margin-top:2px;"></div>
                            </div>

                            <div style="position:relative;">
                                <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Contato</label>
                                <div style="display:flex; align-items:center; gap:4px;">
                                    <input type="text" id="caprv-inp-contato" value="${esc(contIni)}"
                                        autocomplete="off"
                                        style="flex:1; height:34px; padding:4px 10px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; box-sizing:border-box; text-transform:none;">
                                    <button type="button" class="caprv-btn-only-cliente" onclick="window._caprvClickLupaContato()"
                                        title="Pesquisar Contatos do Cliente"
                                        style="background:#2563eb; color:#ffffff; border:none; width:34px; height:34px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                                        <i class="ph ph-magnifying-glass" style="font-size:1rem;"></i>
                                    </button>
                                    <button type="button" class="caprv-btn-only-cliente" onclick="window._caprvClickAddContato()"
                                        title="Cadastrar Novo Contato"
                                        style="background:#eab308; color:#ffffff; border:none; width:34px; height:34px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                                        <i class="ph ph-plus" style="font-size:1rem; font-weight:bold;"></i>
                                    </button>
                                </div>
                                <div id="caprv-drop-contato" style="display:none; position:absolute; top:100%; left:0; right:0; max-height:210px; overflow-y:auto; background:#ffffff; border:1px solid #cbd5e1; border-radius:8px; box-shadow:0 10px 25px rgba(15,23,42,0.15); z-index:2500; margin-top:2px;"></div>
                            </div>
                        </div>

                        <div style="position:relative;">
                            <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Endereço(s) de Instalação</label>
                            <div style="display:flex; align-items:center; gap:4px; position:relative;">
                                <input type="text" id="caprv-inp-endereco" value=""
                                    placeholder="Selecione na lista, pesquise na lupa ou digite e clique em + Incluir..."
                                    autocomplete="off"
                                    style="flex:1; height:34px; padding:4px 10px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; box-sizing:border-box; text-transform:none;">
                                <button type="button" class="caprv-btn-only-cliente" onclick="window._caprvClickLupaEndereco()"
                                    title="Pesquisar Endereços do Cliente"
                                    style="background:#2563eb; color:#ffffff; border:none; width:34px; height:34px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                                    <i class="ph ph-magnifying-glass" style="font-size:1rem;"></i>
                                </button>
                                <button type="button" class="caprv-btn-only-cliente" onclick="window._caprvClickAddEndereco()"
                                    title="Cadastrar Novo Endereço no Cliente"
                                    style="background:#eab308; color:#ffffff; border:none; width:34px; height:34px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                                    <i class="ph ph-plus" style="font-size:1rem; font-weight:bold;"></i>
                                </button>
                                <button type="button" onclick="window._adicionarEnderecoModalAprov()"
                                    title="Incluir Endereço na Lista"
                                    style="background:#ea580c; color:#ffffff; border:none; height:34px; padding:0 12px; border-radius:6px; font-size:0.78rem; font-weight:800; cursor:pointer; white-space:nowrap; flex-shrink:0;">
                                    + Incluir
                                </button>
                                <div id="caprv-drop-endereco" style="display:none; position:absolute; top:100%; left:0; right:0; max-height:220px; overflow-y:auto; background:#ffffff; border:1px solid #cbd5e1; border-radius:8px; box-shadow:0 10px 25px rgba(15,23,42,0.15); z-index:2500; margin-top:2px;"></div>
                            </div>
                            <div id="caprv-enderecos-chips-list" style="margin-top:6px;">
                                ${renderChipsEnderecosDraftHtml(enderecosDraft)}
                            </div>
                        </div>

                        <div>
                            <div style="display:grid; grid-template-columns:1fr 140px 150px auto; gap:8px; align-items:end; margin-bottom:6px;">
                                <div style="position:relative;">
                                    <label style="display:block; font-size:0.74rem; font-weight:700; color:#475569; margin-bottom:3px;">Nome do Produto / Equipamento</label>
                                    <input type="text" id="caprv-inp-equip-nome"
                                        placeholder="Clique ou digite para selecionar o produto..."
                                        autocomplete="off"
                                        onkeydown="if(event.key==='Enter'){event.preventDefault(); window._adicionarEquipModalAprov();}"
                                        style="width:100%; height:34px; padding:4px 10px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; box-sizing:border-box; text-transform:none;">
                                    <div id="caprv-drop-equip" style="display:none; position:absolute; top:100%; left:0; right:0; max-height:220px; overflow-y:auto; background:#ffffff; border:1px solid #cbd5e1; border-radius:8px; box-shadow:0 10px 25px rgba(15,23,42,0.15); z-index:2500; margin-top:2px;"></div>
                                </div>
                                <div>
                                    <label style="display:block; font-size:0.74rem; font-weight:700; color:#475569; margin-bottom:3px;">Qtd. de Produtos</label>
                                    <input type="number" id="caprv-inp-equip-qtd" value="1" min="1"
                                        style="width:100%; height:34px; padding:4px 8px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; text-align:center; font-weight:800; box-sizing:border-box;">
                                </div>
                                <div>
                                    <label style="display:block; font-size:0.74rem; font-weight:700; color:#475569; margin-bottom:3px;">Qtd. de Manutenção</label>
                                    <input type="number" id="caprv-inp-equip-manut" value="${normStr(tipoIni).includes('evento') ? '0' : '1'}" min="0"
                                        style="width:100%; height:34px; padding:4px 8px; border:1px solid #93c5fd; border-radius:6px; font-size:0.82rem; text-align:center; font-weight:800; color:#1e40af; background:#eff6ff; box-sizing:border-box;">
                                </div>
                                <button type="button" onclick="window._adicionarEquipModalAprov()"
                                    style="background:#ea580c; color:#fff; border:none; border-radius:6px; padding:0 16px; height:34px; font-size:0.8rem; font-weight:800; cursor:pointer; white-space:nowrap;">+ Incluir</button>
                            </div>
                            <div id="caprv-equips-list" style="max-height:175px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px; background:#ffffff;">
                                ${renderTabelaEquipamentosDraftHtml(equipsDraft)}
                            </div>
                        </div>

                        <div>
                            <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Observações da Solicitação</label>
                            <textarea id="caprv-inp-obs" rows="5"
                                placeholder="Digite todas as observações e detalhes necessários para a aprovação (pressione Enter para pular linha)..."
                                style="width:100%; min-height:105px; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.83rem; line-height:1.45; box-sizing:border-box; resize:vertical; font-family:'Inter',sans-serif; text-transform:none;">${esc(obsIni)}</textarea>
                        </div>

                        <div style="display:flex; align-items:center; justify-content:flex-end; gap:10px; border-top:1px solid #e2e8f0; padding-top:12px;">
                            <button type="button" onclick="window._fecharModalNovaAprovCancel()"
                                style="background:#64748b; color:#ffffff; border:none; padding:8px 18px; border-radius:7px; font-size:0.82rem; font-weight:700; cursor:pointer;">
                                Cancelar
                            </button>
                            <button type="button" onclick="window._salvarModalNovaAprovConfirm()"
                                style="background:#ea580c; color:#ffffff; border:none; padding:8px 20px; border-radius:7px; font-size:0.84rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
                                <i class="ph ph-check"></i> Gerar Aprovação
                            </button>
                        </div>
                    </div>
                `, 980);

                atualizarPainelVinculoPropHtml();
                await configurarFormularioAprovacaoInterativo((novoTipo) => {
                    equipsDraft = equipsDraft.map(eq => ({
                        ...eq,
                        produto: formatarNomeEquipamentoComIcone(eq.produto, novoTipo)
                    }));
                    atualizarTabelaEquipsDom();
                });
            });
        },

        /**
         * Modal para editar / visualizar detalhes de uma Solicitação de Aprovação.
         * - Campo "Etapa / Coluna do Kanban" ocultado conforme solicitado.
         * - Campo "Comentários" no lugar de "Resposta do Setor / Parecer", com histórico
         *   de troca de comentários (nome, foto, departamento, dia e hora).
         * - Quando Logística comenta na coluna Solicitação -> vai automaticamente para Respondida.
         * - Quando Comercial comenta -> volta automaticamente para Solicitação com novo SLA de 15 min.
         */
        async abrirModalDetalhesAprovacao(id) {
            await garantirCachesClientes();
            if (!state.aprovacoes || !state.aprovacoes.length || !(state.aprovacoes || []).some(x => Number(x.id) === Number(id))) {
                await carregarAprovacoesServidor();
            }
            const aprv = (state.aprovacoes || []).find(x => Number(x.id) === Number(id));
            if (!aprv) return;
            const numAprv = String(aprv.numero_aprovacao || aprv.id).padStart(2, '0');
            const propId = Number(aprv.proposta_id) || 0;
            if (propId > 0 && typeof window.abrirModalAprovacaoEntregaPropostas === 'function') {
                return window.abrirModalAprovacaoEntregaPropostas(propId);
            }
            const propCod = String(aprv.prop_codigo_real || aprv.proposta_codigo || '').trim().padStart(2, '0');
            const tipoIniRaw = String(aprv.tipo_proposta || 'OBRA MENSAL').trim().toUpperCase().replace(/^PROPOSTA\s+/i, '');
            const tipoIni = TIPOS_PROPOSTA_APROVACAO.some(t => t.value === tipoIniRaw) ? tipoIniRaw : 'OBRA MENSAL';
            const naoEhCliIni = Number(aprv.ainda_nao_e_cliente) === 1;
            const podeExcluir = ehUsuarioThaisRicci();

            let enderecosDraft = parseListaEnderecosInstalacao(aprv.endereco_instalacao || '');
            const snapshotEnderecosInicial = enderecosDraft.join(' | ');

            const atualizarChipsEnderecosDom = () => {
                const w = document.getElementById('caprv-enderecos-chips-list');
                if (w) w.innerHTML = renderChipsEnderecosDraftHtml(enderecosDraft);
            };

            window._adicionarEnderecoModalAprov = (endRawOpcional) => {
                const inpE = document.getElementById('caprv-inp-endereco');
                const valRaw = endRawOpcional !== undefined ? String(endRawOpcional || '') : String(inpE?.value || '');
                const novos = parseListaEnderecosInstalacao(valRaw);
                if (!novos.length) return;
                novos.forEach(item => {
                    if (!enderecosDraft.some(ex => normStr(ex) === normStr(item))) {
                        enderecosDraft.push(item);
                    }
                });
                if (inpE) inpE.value = '';
                atualizarChipsEnderecosDom();
            };

            window._removerEnderecoModalAprov = (idx) => {
                enderecosDraft.splice(idx, 1);
                atualizarChipsEnderecosDom();
            };

            let equipsDraft = parseEquipamentosLista(aprv.equipamentos_json).map(it => {
                const rawNome = String(it.produto || it.descricao || it.nome || '').trim();
                return {
                    produto: formatarNomeEquipamentoComIcone(rawNome, tipoIni),
                    quantidade: Math.max(1, parseInt(it.quantidade ?? it.qtde ?? 1, 10) || 1),
                    qtd_manutencao: extrairQtdManutencaoItem(it, tipoIni),
                    observacao: String(it.observacao || '').trim()
                };
            }).filter(it => it.produto);

            let comentariosAtuais = parseComentariosAprovacao(aprv);
            const snapshotEquipsInicial = JSON.stringify(equipsDraft);
            const colOriginal = normalizarColuna(aprv.coluna);

            const atualizarTabelaEquipsDom = () => {
                const w = document.getElementById('caprv-equips-list');
                if (w) w.innerHTML = renderTabelaEquipamentosDraftHtml(equipsDraft);
            };

            const atualizarListaComentariosDom = () => {
                const box = document.getElementById('caprv-comentarios-history');
                if (box) {
                    box.innerHTML = renderListaComentariosHtml(comentariosAtuais);
                    box.scrollTop = box.scrollHeight;
                }
            };

            window._removerEquipModalAprov = (idx) => {
                equipsDraft.splice(idx, 1);
                atualizarTabelaEquipsDom();
            };

            window._atualizarCampoEquipModalAprov = (idx, campo, valor) => {
                if (!equipsDraft[idx]) return;
                if (campo === 'quantidade') {
                    equipsDraft[idx].quantidade = Math.max(1, parseInt(valor || '1', 10) || 1);
                } else if (campo === 'qtd_manutencao') {
                    equipsDraft[idx].qtd_manutencao = Math.max(0, parseInt(valor || '0', 10) || 0);
                }
            };

            window._adicionarEquipModalAprov = () => {
                const tipoSel = document.getElementById('caprv-sel-tipo-proposta')?.value || 'OBRA MENSAL';
                const nmRaw = String(document.getElementById('caprv-inp-equip-nome')?.value || '').trim();
                const qt = Math.max(1, parseInt(document.getElementById('caprv-inp-equip-qtd')?.value || '1', 10) || 1);
                const qm = Math.max(0, parseInt(document.getElementById('caprv-inp-equip-manut')?.value || '0', 10) || 0);
                if (!nmRaw) return;
                const nmFmt = formatarNomeEquipamentoComIcone(nmRaw, tipoSel);
                equipsDraft.push({ produto: nmFmt, quantidade: qt, qtd_manutencao: qm, observacao: '' });
                const inpN = document.getElementById('caprv-inp-equip-nome');
                if (inpN) inpN.value = '';
                atualizarTabelaEquipsDom();
            };

            window._enviarComentarioModalAprov = async () => {
                const inpCom = document.getElementById('caprv-inp-novo-comentario');
                const texto = String(inpCom?.value || '').trim();
                if (!texto) {
                    Swal.fire('Aviso', 'Digite o comentário antes de clicar em Enviar Comentário.', 'info');
                    return false;
                }
                const btnEnv = document.getElementById('caprv-btn-enviar-comentario');
                if (btnEnv) btnEnv.disabled = true;
                try {
                    const tk = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
                    const r = await fetch(`/api/comercial/aprovacoes/${aprv.id}/comentarios`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            ...(tk ? { 'Authorization': 'Bearer ' + tk } : {})
                        },
                        body: JSON.stringify({ texto })
                    });
                    const res = await r.json();
                    if (!r.ok || !res.success) {
                        Swal.fire('Erro', (res && res.error) || 'Não foi possível enviar o comentário.', 'error');
                        return false;
                    }
                    if (inpCom) inpCom.value = '';
                    await carregarAprovacoesServidor();
                    const aprvAtualizada = (state.aprovacoes || []).find(x => Number(x.id) === Number(aprv.id));
                    if (aprvAtualizada) {
                        Object.assign(aprv, aprvAtualizada);
                        comentariosAtuais = parseComentariosAprovacao(aprvAtualizada);
                    } else if (res.comentario) {
                        comentariosAtuais.push(res.comentario);
                    }
                    atualizarListaComentariosDom();
                    renderKanbanBoard();

                    if (typeof mostrarToastSucesso === 'function') {
                        if (res.mudou_coluna) {
                            mostrarToastSucesso(`Comentário enviado! Aprovação Nº ${numAprv} movida automaticamente para "${res.nova_coluna}".`);
                        } else {
                            mostrarToastSucesso('Comentário registrado com sucesso!');
                        }
                    }
                    return true;
                } catch (e) {
                    Swal.fire('Erro', e.message || 'Erro ao enviar comentário.', 'error');
                    return false;
                } finally {
                    if (btnEnv) btnEnv.disabled = false;
                }
            };

            window._fecharModalDetAprov = () => {
                fecharOverlayModalAprovacao();
            };

            window._salvarModalDetAprov = async () => {
                // Se houver um comentário digitado no campo e ainda não enviado, envia-o primeiro
                const textoPendente = String(document.getElementById('caprv-inp-novo-comentario')?.value || '').trim();
                if (textoPendente) {
                    await window._enviarComentarioModalAprov();
                }

                const cliRaw = limparIconeCliente(document.getElementById('caprv-inp-cliente')?.value || '');
                if (!cliRaw) {
                    Swal.fire('Campo Obrigatório', 'Informe o Nome do Cliente.', 'warning');
                    return;
                }
                const novoTipo = document.getElementById('caprv-sel-tipo-proposta')?.value || tipoIni;
                const novoNaoCli = Boolean(document.getElementById('caprv-chk-nao-cliente')?.checked);
                const novoContato = String(document.getElementById('caprv-inp-contato')?.value || '').trim();
                const endDigitado = String(document.getElementById('caprv-inp-endereco')?.value || '').trim();
                if (endDigitado) {
                    parseListaEnderecosInstalacao(endDigitado).forEach(item => {
                        if (!enderecosDraft.some(ex => normStr(ex) === normStr(item))) {
                            enderecosDraft.push(item);
                        }
                    });
                }
                const novoEndereco = enderecosDraft.join(' | ');
                const novaObs = String(document.getElementById('caprv-inp-obs')?.value || '').trim();
                const novoUrgente = Boolean(document.getElementById('caprv-chk-urgente')?.checked);
                const colAtualRecente = normalizarColuna(aprv.coluna);

                const editouSolicitacao = Boolean(
                    novoTipo !== tipoIni ||
                    novoNaoCli !== naoEhCliIni ||
                    cliRaw !== limparIconeCliente(aprv.cliente_nome || '') ||
                    novoContato !== String(aprv.contato_nome || '').trim() ||
                    novoEndereco !== snapshotEnderecosInicial ||
                    novaObs !== String(aprv.observacoes || '').trim() ||
                    novoUrgente !== (Number(aprv.urgente) === 1) ||
                    JSON.stringify(equipsDraft) !== snapshotEquipsInicial
                );

                const deveRetornarParaSolicitacao = Boolean(editouSolicitacao && colAtualRecente !== 'Solicitação');

                const payload = {
                    tipo_proposta: novoTipo,
                    ainda_nao_e_cliente: novoNaoCli,
                    cliente_nome: cliRaw,
                    contato_nome: novoContato,
                    endereco_instalacao: novoEndereco,
                    equipamentos: equipsDraft,
                    coluna: deveRetornarParaSolicitacao ? 'Solicitação' : colAtualRecente,
                    retornar_para_solicitacao: deveRetornarParaSolicitacao,
                    urgente: novoUrgente,
                    observacoes: novaObs
                };

                try {
                    const tk = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
                    const r = await fetch(`/api/comercial/aprovacoes/${aprv.id}`, {
                        method: 'PUT',
                        headers: {
                            'Content-Type': 'application/json',
                            ...(tk ? { 'Authorization': 'Bearer ' + tk } : {})
                        },
                        body: JSON.stringify(payload)
                    });
                    const res = await r.json();
                    if (r.ok && res.success) {
                        fecharOverlayModalAprovacao();
                        await carregarAprovacoesServidor();
                        renderKanbanBoard();
                        if (typeof mostrarToastSucesso === 'function') {
                            if (res.retornou_para_solicitacao || deveRetornarParaSolicitacao) {
                                mostrarToastSucesso(`Aprovação Nº ${numAprv} editada e retornada para "Solicitação" (novo SLA iniciado)!`);
                            } else {
                                mostrarToastSucesso(`Aprovação Nº ${numAprv} atualizada!`);
                            }
                        }
                    } else {
                        Swal.fire('Erro', (res && res.error) || 'Erro ao atualizar aprovação.', 'error');
                    }
                } catch (e) {
                    Swal.fire('Erro', e.message || 'Erro ao atualizar aprovação.', 'error');
                }
            };

            const cliFmtAtual = formatarClienteComIcone(aprv.cliente_nome, aprv.cliente_grupo || '');
            const propAbertaNaTela = Number(window._propostasEditandoId || 0);
            const metaCol = COLUNAS_KANBAN.find(c => c.key === colOriginal) || COLUNAS_KANBAN[0];

            abrirOverlayModalAprovacao(`
                <div style="padding:1.25rem 1.5rem; display:flex; flex-direction:column; gap:13px;">
                    <!-- Cabeçalho -->
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; border-bottom:1px solid #e2e8f0; padding-bottom:10px; flex-wrap:wrap;">
                        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                            <div style="display:flex; align-items:center; gap:8px;">
                                <div style="width:36px; height:36px; border-radius:9px; background:#fff7ed; border:1px solid #fed7aa; color:#ea580c; display:flex; align-items:center; justify-content:center;">
                                    <i class="ph ph-seal-check" style="font-size:1.3rem;"></i>
                                </div>
                                <h3 style="margin:0; font-size:1.15rem; font-weight:800; color:#0f172a;">Aprovação Nº ${esc(numAprv)}</h3>
                            </div>

                            <span style="background:${metaCol.bg}; color:${metaCol.cor}; border:1px solid ${metaCol.border}; padding:3px 10px; border-radius:999px; font-size:0.73rem; font-weight:800; display:inline-flex; align-items:center; gap:4px;">
                                <i class="ph ${metaCol.icon}"></i> ${esc(metaCol.titulo)}
                            </span>

                            <!-- Foto e Nome do Atendente que abriu a solicitação -->
                            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:999px; padding:3px 11px 3px 5px; display:inline-flex; align-items:center; gap:6px;">
                                ${renderAtendenteAvatarHtml(aprv, 26, 0.76)}
                                <span style="font-size:0.68rem; color:#64748b;">• ${esc(fmtDataHoraBr(aprv.criado_em))}</span>
                            </div>
                        </div>

                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            <button type="button"
                                onclick="window._comercialAprovacao.abrirHistorico(${Number(aprv.id)})"
                                title="Ver histórico de movimentação entre as colunas"
                                style="background:#7048e8; color:#ffffff; border:none; padding:5px 12px; border-radius:6px; font-size:0.76rem; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:5px;">
                                <i class="ph ph-clock-counter-clockwise" style="font-size:0.95rem;"></i> Histórico
                            </button>

                            ${propId ? (propAbertaNaTela === propId ? `
                                <span style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; padding:5px 11px; border-radius:6px; font-size:0.76rem; font-weight:800; display:inline-flex; align-items:center; gap:5px;">
                                    <i class="ph ph-file-text"></i> Vinculada à Proposta Nº ${esc(propCod)}
                                </span>
                            ` : `
                                <button type="button"
                                    onclick="window._fecharModalDetAprov(); if(typeof window.abrirPropostaDiretoId==='function') window.abrirPropostaDiretoId(${propId});"
                                    style="background:#2563eb; color:#fff; border:none; padding:5px 11px; border-radius:6px; font-size:0.76rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px;">
                                    <i class="ph ph-file-text"></i> Proposta Nº ${esc(propCod)}
                                </button>
                            `) : `
                                <button type="button"
                                    onclick="window._fecharModalDetAprov(); window._comercialAprovacao.abrirModalVincularProposta(${Number(aprv.id)});"
                                    style="background:#ea580c; color:#fff; border:none; padding:5px 11px; border-radius:6px; font-size:0.76rem; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:5px;">
                                    <i class="ph ph-link"></i> Vincular a uma Proposta
                                </button>
                            `}

                            <label style="display:inline-flex; align-items:center; gap:6px; background:#f8fafc; border:1px solid #cbd5e1; color:#334155; padding:5px 10px; border-radius:6px; font-size:0.76rem; font-weight:700; cursor:pointer;">
                                <input type="checkbox" id="caprv-chk-nao-cliente" ${naoEhCliIni ? 'checked' : ''} style="margin:0; accent-color:#ea580c;">
                                <span>Ainda não é cliente</span>
                            </label>

                            <label style="display:inline-flex; align-items:center; gap:6px; background:#fef2f2; border:1.5px solid #ef4444; color:#dc2626; padding:5px 11px; border-radius:6px; font-size:0.76rem; font-weight:800; cursor:pointer;">
                                <input type="checkbox" id="caprv-chk-urgente" ${Number(aprv.urgente) === 1 ? 'checked' : ''} style="margin:0; accent-color:#dc2626;">
                                <span>🚨 URGENTE</span>
                            </label>
                        </div>
                    </div>

                    <!-- Linha 1: Tipo de Proposta + Cliente + Contato -->
                    <div style="display:grid; grid-template-columns:1fr 1.8fr 1.2fr; gap:12px; align-items:end;">
                        <div>
                            <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Tipo de Proposta <span style="color:#dc2626;">*</span></label>
                            <select id="caprv-sel-tipo-proposta"
                                style="width:100%; height:34px; padding:4px 8px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; font-weight:700; color:#0f172a; background:#fff; box-sizing:border-box; text-transform:none;">
                                ${TIPOS_PROPOSTA_APROVACAO.map(t => `<option value="${esc(t.value)}" ${tipoIni === t.value ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}
                            </select>
                        </div>

                        <div style="position:relative;">
                            <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Cliente <span style="color:#dc2626;">*</span></label>
                            <div style="display:flex; align-items:center; gap:4px;">
                                <input type="text" id="caprv-inp-cliente" value="${esc(cliFmtAtual === '—' ? '' : cliFmtAtual)}"
                                    autocomplete="off"
                                    style="flex:1; height:34px; padding:4px 10px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; box-sizing:border-box; text-transform:none;">
                                <button type="button" class="caprv-btn-only-cliente" onclick="window._caprvClickLupaCliente()"
                                    title="Pesquisar Cliente"
                                    style="background:#2563eb; color:#ffffff; border:none; width:34px; height:34px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                                    <i class="ph ph-magnifying-glass" style="font-size:1rem;"></i>
                                </button>
                                <button type="button" class="caprv-btn-only-cliente" onclick="window._caprvClickAddCliente()"
                                    title="Adicionar Novo Cliente"
                                    style="background:#eab308; color:#ffffff; border:none; width:34px; height:34px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                                    <i class="ph ph-plus" style="font-size:1rem; font-weight:bold;"></i>
                                </button>
                            </div>
                            <div id="caprv-drop-cliente" style="display:none; position:absolute; top:100%; left:0; right:0; max-height:220px; overflow-y:auto; background:#ffffff; border:1px solid #cbd5e1; border-radius:8px; box-shadow:0 10px 25px rgba(15,23,42,0.15); z-index:2500; margin-top:2px;"></div>
                        </div>

                        <div style="position:relative;">
                            <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Contato</label>
                            <div style="display:flex; align-items:center; gap:4px;">
                                <input type="text" id="caprv-inp-contato" value="${esc(aprv.contato_nome || '')}"
                                    autocomplete="off"
                                    style="flex:1; height:34px; padding:4px 10px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; box-sizing:border-box; text-transform:none;">
                                <button type="button" class="caprv-btn-only-cliente" onclick="window._caprvClickLupaContato()"
                                    title="Pesquisar Contatos do Cliente"
                                    style="background:#2563eb; color:#ffffff; border:none; width:34px; height:34px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                                    <i class="ph ph-magnifying-glass" style="font-size:1rem;"></i>
                                </button>
                                <button type="button" class="caprv-btn-only-cliente" onclick="window._caprvClickAddContato()"
                                    title="Cadastrar Novo Contato"
                                    style="background:#eab308; color:#ffffff; border:none; width:34px; height:34px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                                    <i class="ph ph-plus" style="font-size:1rem; font-weight:bold;"></i>
                                </button>
                            </div>
                            <div id="caprv-drop-contato" style="display:none; position:absolute; top:100%; left:0; right:0; max-height:210px; overflow-y:auto; background:#ffffff; border:1px solid #cbd5e1; border-radius:8px; box-shadow:0 10px 25px rgba(15,23,42,0.15); z-index:2500; margin-top:2px;"></div>
                        </div>
                    </div>

                    <!-- Linha 2: Endereço(s) de Instalação (Campo Etapa / Coluna do Kanban ocultado conforme solicitado) -->
                    <div style="position:relative;">
                        <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Endereço(s) de Instalação</label>
                        <div style="display:flex; align-items:center; gap:4px; position:relative;">
                            <input type="text" id="caprv-inp-endereco" value=""
                                placeholder="Selecione na lista, pesquise na lupa ou digite e clique em + Incluir..."
                                autocomplete="off"
                                style="flex:1; height:34px; padding:4px 10px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; box-sizing:border-box; text-transform:none;">
                            <button type="button" class="caprv-btn-only-cliente" onclick="window._caprvClickLupaEndereco()"
                                title="Pesquisar Endereços do Cliente"
                                style="background:#2563eb; color:#ffffff; border:none; width:34px; height:34px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                                <i class="ph ph-magnifying-glass" style="font-size:1rem;"></i>
                            </button>
                            <button type="button" class="caprv-btn-only-cliente" onclick="window._caprvClickAddEndereco()"
                                title="Cadastrar Novo Endereço no Cliente"
                                style="background:#eab308; color:#ffffff; border:none; width:34px; height:34px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                                <i class="ph ph-plus" style="font-size:1rem; font-weight:bold;"></i>
                            </button>
                            <button type="button" onclick="window._adicionarEnderecoModalAprov()"
                                title="Incluir Endereço na Lista"
                                style="background:#ea580c; color:#ffffff; border:none; height:34px; padding:0 12px; border-radius:6px; font-size:0.78rem; font-weight:800; cursor:pointer; white-space:nowrap; flex-shrink:0;">
                                + Incluir
                            </button>
                            <div id="caprv-drop-endereco" style="display:none; position:absolute; top:100%; left:0; right:0; max-height:220px; overflow-y:auto; background:#ffffff; border:1px solid #cbd5e1; border-radius:8px; box-shadow:0 10px 25px rgba(15,23,42,0.15); z-index:2500; margin-top:2px;"></div>
                        </div>
                        <div id="caprv-enderecos-chips-list" style="margin-top:6px;">
                            ${renderChipsEnderecosDraftHtml(enderecosDraft)}
                        </div>
                    </div>

                    <!-- Linha 3: Equipamentos (3 campos + Tabela com 3 colunas de dados + ação) -->
                    <div>
                        <div style="display:grid; grid-template-columns:1fr 140px 150px auto; gap:8px; align-items:end; margin-bottom:6px;">
                            <div style="position:relative;">
                                <label style="display:block; font-size:0.74rem; font-weight:700; color:#475569; margin-bottom:3px;">Nome do Produto / Equipamento</label>
                                <input type="text" id="caprv-inp-equip-nome"
                                    placeholder="Clique ou digite para selecionar o produto..."
                                    autocomplete="off"
                                    onkeydown="if(event.key==='Enter'){event.preventDefault(); window._adicionarEquipModalAprov();}"
                                    style="width:100%; height:34px; padding:4px 10px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; box-sizing:border-box; text-transform:none;">
                                <div id="caprv-drop-equip" style="display:none; position:absolute; top:100%; left:0; right:0; max-height:220px; overflow-y:auto; background:#ffffff; border:1px solid #cbd5e1; border-radius:8px; box-shadow:0 10px 25px rgba(15,23,42,0.15); z-index:2500; margin-top:2px;"></div>
                            </div>
                            <div>
                                <label style="display:block; font-size:0.74rem; font-weight:700; color:#475569; margin-bottom:3px;">Qtd. de Produtos</label>
                                <input type="number" id="caprv-inp-equip-qtd" value="1" min="1"
                                    style="width:100%; height:34px; padding:4px 8px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem; text-align:center; font-weight:800; box-sizing:border-box;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.74rem; font-weight:700; color:#475569; margin-bottom:3px;">Qtd. de Manutenção</label>
                                <input type="number" id="caprv-inp-equip-manut" value="${normStr(tipoIni).includes('evento') ? '0' : '1'}" min="0"
                                    style="width:100%; height:34px; padding:4px 8px; border:1px solid #93c5fd; border-radius:6px; font-size:0.82rem; text-align:center; font-weight:800; color:#1e40af; background:#eff6ff; box-sizing:border-box;">
                            </div>
                            <button type="button" onclick="window._adicionarEquipModalAprov()"
                                style="background:#ea580c; color:#fff; border:none; border-radius:6px; padding:0 16px; height:34px; font-size:0.8rem; font-weight:800; cursor:pointer; white-space:nowrap;">+ Incluir</button>
                        </div>
                        <div id="caprv-equips-list" style="max-height:155px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px; background:#ffffff;">
                            ${renderTabelaEquipamentosDraftHtml(equipsDraft)}
                        </div>
                    </div>

                    <!-- Linha 4: Observações da Solicitação + Comentários (com foto, nome, dia e hora) -->
                    <div style="display:grid; grid-template-columns:1fr 1.25fr; gap:12px; align-items:start;">
                        <div>
                            <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Observações da Solicitação</label>
                            <textarea id="caprv-inp-obs" rows="7"
                                placeholder="Observações da solicitação..."
                                style="width:100%; min-height:175px; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.82rem; line-height:1.45; box-sizing:border-box; resize:vertical; font-family:'Inter',sans-serif; text-transform:none;">${esc(aprv.observacoes || '')}</textarea>
                        </div>

                        <div style="display:flex; flex-direction:column; gap:6px;">
                            <label style="display:flex; align-items:center; justify-content:space-between; font-size:0.75rem; font-weight:700; color:#475569;">
                                <span><i class="ph ph-chats-circle" style="color:#0284c7;"></i> Comentários</span>
                                <span style="font-size:0.68rem; color:#64748b; font-weight:600;">Logística → Respondida • Comercial → Solicitação (novo SLA)</span>
                            </label>

                            <!-- Histórico de Comentários -->
                            <div id="caprv-comentarios-history" style="height:115px; overflow-y:auto; border:1px solid #cbd5e1; border-radius:8px; padding:8px; background:#ffffff; display:flex; flex-direction:column; gap:6px;">
                                ${renderListaComentariosHtml(comentariosAtuais)}
                            </div>

                            <!-- Input para novo comentário -->
                            <div style="display:flex; gap:6px; align-items:flex-start;">
                                <textarea id="caprv-inp-novo-comentario" rows="2"
                                    placeholder="Escreva um comentário..."
                                    style="flex:1; min-height:48px; padding:6px 10px; border:1px solid #cbd5e1; border-radius:7px; font-size:0.8rem; line-height:1.35; box-sizing:border-box; resize:vertical; font-family:'Inter',sans-serif; text-transform:none;"></textarea>
                                <button type="button" id="caprv-btn-enviar-comentario" onclick="window._enviarComentarioModalAprov()"
                                    style="background:#0284c7; color:#ffffff; border:none; height:48px; padding:0 14px; border-radius:7px; font-size:0.78rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px; white-space:nowrap; flex-shrink:0;">
                                    <i class="ph ph-paper-plane-right"></i> Enviar Comentário
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- Rodapé -->
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; border-top:1px solid #e2e8f0; padding-top:12px; flex-wrap:wrap;">
                        <div>
                            ${podeExcluir ? `
                                <button type="button" onclick="window._comercialAprovacao.excluirAprovacao(${Number(aprv.id)}, true)"
                                    style="background:#fef2f2; color:#dc2626; border:1px solid #fecaca; padding:8px 14px; border-radius:7px; font-size:0.8rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px;">
                                    <i class="ph ph-trash"></i> Excluir Aprovação
                                </button>
                            ` : ''}
                        </div>
                        <div style="display:flex; align-items:center; gap:10px;">
                            <button type="button" onclick="window._fecharModalDetAprov()"
                                style="background:#64748b; color:#ffffff; border:none; padding:8px 18px; border-radius:7px; font-size:0.82rem; font-weight:700; cursor:pointer;">
                                Fechar
                            </button>
                            <button type="button" onclick="window._salvarModalDetAprov()"
                                style="background:#ea580c; color:#ffffff; border:none; padding:8px 20px; border-radius:7px; font-size:0.84rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
                                <i class="ph ph-check"></i> Salvar Alterações
                            </button>
                        </div>
                    </div>
                </div>
            `, 1020);

            atualizarListaComentariosDom();
            await configurarFormularioAprovacaoInterativo((novoTipo) => {
                equipsDraft = equipsDraft.map(eq => ({
                    ...eq,
                    produto: formatarNomeEquipamentoComIcone(eq.produto, novoTipo)
                }));
                atualizarTabelaEquipsDom();
            });
        },

        async abrirModalVincularProposta(aprovacaoId) {
            await garantirCachesClientes();
            const aprv = (state.aprovacoes || []).find(x => Number(x.id) === Number(aprovacaoId));
            if (!aprv) return;

            let propostas = [];
            try {
                propostas = await window.apiGet('/propostas');
                if (Array.isArray(propostas)) window._propostasData = propostas;
            } catch (_) {
                propostas = Array.isArray(window._propostasData) ? window._propostasData : [];
            }

            const isSituacaoExcluida = (faseRaw) => {
                const f = normStr(faseRaw || 'Em Elaboração');
                if (f.includes('aprovad')) return true;
                if (f.includes('reprovad')) return true;
                if (f.includes('sem resposta')) return true;
                if (f.includes('cancelad')) return true;
                return false;
            };

            const cliAprvNorm = normStr(limparIconeCliente(aprv.cliente_nome));
            const listaElegivel = (propostas || [])
                .filter(p => !isSituacaoExcluida(p.fase_negociacao) && !propostaJaPossuiAprovacao(p, aprv.id))
                .sort((a, b) => {
                    const aMesmoCli = cliAprvNorm && normStr(limparIconeCliente(a.cliente_nome)) === cliAprvNorm ? 1 : 0;
                    const bMesmoCli = cliAprvNorm && normStr(limparIconeCliente(b.cliente_nome)) === cliAprvNorm ? 1 : 0;
                    if (bMesmoCli !== aMesmoCli) return bMesmoCli - aMesmoCli;
                    return Number(b.id || 0) - Number(a.id || 0);
                });

            const renderBadgeSituacao = (fase) => {
                const f = String(fase || 'Em Elaboração').trim();
                if (typeof window.renderBadgeFaseNegociacaoHtml === 'function') {
                    return window.renderBadgeFaseNegociacaoHtml(f);
                }
                return `<span style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; padding:2px 8px; border-radius:999px; font-size:0.71rem; font-weight:700; white-space:nowrap;">${esc(f)}</span>`;
            };

            const renderLinhasPropostas = (filtro = '') => {
                const q = normStr(filtro);
                const fil = listaElegivel.filter(p => {
                    if (!q) return true;
                    return normStr(`${p.codigo} ${p.cliente_nome} ${p.endereco_instalacao} ${p.tipo} ${p.fase_negociacao}`).includes(q);
                }).slice(0, 80);

                if (!fil.length) {
                    return `<tr><td colspan="6" style="text-align:center; padding:1.25rem; color:#94a3b8;">Nenhuma proposta elegível sem aprovação encontrada.</td></tr>`;
                }
                return fil.map(p => {
                    const cod = String(p.codigo || p.id).padStart(2, '0');
                    const mesmoCli = cliAprvNorm && normStr(limparIconeCliente(p.cliente_nome)) === cliAprvNorm;
                    return `
                        <tr style="border-bottom:1px solid #e2e8f0; background:${mesmoCli ? '#fff7ed' : '#ffffff'};"
                            onmouseover="this.style.background='#ffedd5'" onmouseout="this.style.background='${mesmoCli ? '#fff7ed' : '#ffffff'}'">
                            <td style="padding:8px 10px; font-weight:800; color:#2563eb; white-space:nowrap;">Nº ${esc(cod)}</td>
                            <td style="padding:8px 10px; font-weight:700; color:#0f172a;">${esc(formatarClienteComIcone(p.cliente_nome))}</td>
                            <td style="padding:8px 10px; color:#475569; font-size:0.75rem;">${esc(p.endereco_instalacao || '—')}</td>
                            <td style="padding:8px 10px; color:#475569; font-size:0.74rem; white-space:nowrap;">${esc(p.tipo || '—')}</td>
                            <td style="padding:8px 10px; text-align:center; white-space:nowrap;">${renderBadgeSituacao(p.fase_negociacao)}</td>
                            <td style="padding:8px 10px; text-align:center; white-space:nowrap;">
                                <div style="display:inline-flex; align-items:center; justify-content:center; gap:6px; white-space:nowrap;">
                                    <button type="button"
                                        onclick="event.stopPropagation(); window._visualizarPdfPropostaVinc(${Number(p.id)});"
                                        title="Visualizar Documento PDF da Proposta Nº ${esc(cod)}"
                                        style="background:#0f172a; color:#ffffff; border:none; width:30px; height:28px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
                                        <i class="ph ph-eye" style="font-size:0.95rem;"></i>
                                    </button>
                                    <button type="button"
                                        onclick="event.stopPropagation(); window._confirmarVinculoAprovacaoProposta(${Number(aprv.id)}, ${Number(p.id)});"
                                        style="background:#ea580c; color:#ffffff; border:none; height:28px; padding:0 11px; border-radius:6px; font-size:0.73rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:4px; white-space:nowrap; flex-shrink:0;">
                                        <i class="ph ph-link"></i> Vincular
                                    </button>
                                </div>
                            </td>
                        </tr>
                    `;
                }).join('');
            };

            window._visualizarPdfPropostaVinc = async (prId) => {
                await visualizarPdfPropostaNoModal(prId);
            };

            window._confirmarVinculoAprovacaoProposta = async (apId, prId) => {
                fecharOverlayModalAprovacao();
                await this.vincularAprovacaoComProposta(apId, prId);
            };

            window._fecharModalVincularProp = () => {
                fecharOverlayModalAprovacao();
            };

            const qIni = limparIconeCliente(aprv.cliente_nome);
            const temDoCliente = listaElegivel.some(p => normStr(limparIconeCliente(p.cliente_nome)).includes(normStr(qIni)));
            const filtroInicial = temDoCliente ? qIni : '';

            abrirOverlayModalAprovacao(`
                <div style="padding:1.25rem 1.5rem; display:flex; flex-direction:column; gap:12px;">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; border-bottom:1px solid #e2e8f0; padding-bottom:10px;">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <div style="width:36px; height:36px; border-radius:9px; background:#fff7ed; border:1px solid #fed7aa; color:#ea580c; display:flex; align-items:center; justify-content:center;">
                                <i class="ph ph-link" style="font-size:1.25rem;"></i>
                            </div>
                            <h3 style="margin:0; font-size:1.1rem; font-weight:800; color:#0f172a;">
                                Vincular Aprovação Nº ${esc(String(aprv.numero_aprovacao).padStart(2, '0'))} a uma Proposta
                            </h3>
                        </div>
                        <button type="button" onclick="window._fecharModalVincularProp()"
                            style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; padding:5px 12px; border-radius:6px; font-size:0.78rem; font-weight:700; cursor:pointer;">
                            Fechar
                        </button>
                    </div>

                    <input type="text" id="caprv-vinc-prop-search" value="${esc(filtroInicial)}"
                        placeholder="Digite o nº da proposta, nome do cliente, endereço, tipo ou situação..."
                        style="width:100%; height:36px; padding:4px 12px; border:1px solid #cbd5e1; border-radius:7px; font-size:0.83rem; box-sizing:border-box; text-transform:none;">

                    <div style="max-height:440px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px;">
                        <table style="width:100%; border-collapse:collapse; font-size:0.79rem; text-align:left;">
                            <thead>
                                <tr style="background:#f8fafc; border-bottom:2px solid #cbd5e1; color:#475569; font-size:0.71rem; text-transform:uppercase; position:sticky; top:0; z-index:1;">
                                    <th style="padding:9px 10px; width:85px;">Proposta</th>
                                    <th style="padding:9px 10px;">Cliente</th>
                                    <th style="padding:9px 10px;">Endereço de Instalação</th>
                                    <th style="padding:9px 10px; width:130px;">Tipo</th>
                                    <th style="padding:9px 10px; text-align:center; width:145px;">Situação</th>
                                    <th style="padding:9px 10px; text-align:center; width:145px;">Ação</th>
                                </tr>
                            </thead>
                            <tbody id="caprv-vinc-prop-tbody">
                                ${renderLinhasPropostas(filtroInicial)}
                            </tbody>
                        </table>
                    </div>
                </div>
            `, 1120);

            const inp = document.getElementById('caprv-vinc-prop-search');
            const tb = document.getElementById('caprv-vinc-prop-tbody');
            if (inp && tb) {
                inp.addEventListener('input', () => {
                    tb.innerHTML = renderLinhasPropostas(inp.value);
                });
                inp.focus();
                inp.select();
            }
        },

        async vincularAprovacaoComProposta(aprovacaoId, propostaId) {
            try {
                const tk = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
                const r = await fetch(`/api/comercial/aprovacoes/${aprovacaoId}/vincular-proposta`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(tk ? { 'Authorization': 'Bearer ' + tk } : {})
                    },
                    body: JSON.stringify({ proposta_id: Number(propostaId) })
                });
                const res = await r.json();
                if (!r.ok || !res.success) {
                    Swal.fire('Erro', (res && res.error) || 'Não foi possível vincular a aprovação.', 'error');
                    return null;
                }
                if (Array.isArray(window._propostasData)) {
                    const pMem = window._propostasData.find(p => Number(p.id) === Number(propostaId));
                    if (pMem) {
                        pMem.aprovacao_id = Number(aprovacaoId);
                        pMem.numero_aprovacao = res.numero_aprovacao;
                    }
                }
                if (typeof window.atualizarVisibilidadeBotoesPosSalvoProposta === 'function') {
                    window.atualizarVisibilidadeBotoesPosSalvoProposta();
                }
                await carregarAprovacoesServidor();
                renderKanbanBoard();
                if (typeof mostrarToastSucesso === 'function') {
                    mostrarToastSucesso(`Proposta vinculada à Aprovação Nº ${res.numero_aprovacao}!`);
                }
                return res.aprovacao;
            } catch (e) {
                Swal.fire('Erro', e.message || 'Erro ao vincular aprovação.', 'error');
                return null;
            }
        },

        async abrirModalSelecaoAprovacoesDoClienteNaProposta(propIdOpcional) {
            const propId = Number(propIdOpcional || window._propostasEditandoId_proposta);
            if (!propId) {
                Swal.fire('Salve a proposta primeiro', 'Salve a proposta antes de gerar ou vincular uma Aprovação.', 'info');
                return null;
            }

            await carregarAprovacoesServidor();

            const obterValDom = (id) => document.getElementById(id)?.value || '';
            const pMem = (Array.isArray(window._propostasData))
                ? window._propostasData.find(p => Number(p.id) === propId)
                : null;

            const jaVinc = (pMem && pMem.aprovacao_id)
                ? state.aprovacoes.find(a => Number(a.id) === Number(pMem.aprovacao_id))
                : state.aprovacoes.find(a => Number(a.proposta_id) === propId);
            if (jaVinc) {
                await this.abrirModalDetalhesAprovacao(jaVinc.id);
                return jaVinc;
            }

            const clienteNome = limparIconeCliente(obterValDom('prop-cliente') || (pMem && pMem.cliente_nome) || '');
            const contatoNome = String(obterValDom('prop-contato') || (pMem && pMem.contato_nome) || '').trim();
            const listaEndDom = (typeof window.obterListaEnderecosInstalacao === 'function' && document.getElementById('prop-endereco'))
                ? window.obterListaEnderecosInstalacao()
                : parseListaEnderecosInstalacao(obterValDom('prop-endereco'));
            const listaEndMem = parseListaEnderecosInstalacao((pMem && pMem.endereco_instalacao) || '');
            const listaEndFinal = [];
            [...listaEndDom, ...listaEndMem].forEach(item => {
                if (item && !listaEndFinal.some(ex => normStr(ex) === normStr(item))) {
                    listaEndFinal.push(item);
                }
            });
            const enderecoInst = listaEndFinal.join(' | ');
            const codigoProp = String(obterValDom('prop-codigo') || (pMem && pMem.codigo) || propId).trim();
            const tipoProp = String(obterValDom('prop-tipo') || (pMem && pMem.tipo) || 'OBRA MENSAL').trim();
            const equipsAtuais = Array.isArray(window._propProdutosAdicionados) && window._propProdutosAdicionados.length > 0
                ? window._propProdutosAdicionados
                : (pMem ? parseEquipamentosLista(pMem.itens) : []);

            const cliNorm = normStr(clienteNome);
            const etapasPermitidas = ['Solicitação', 'Respondida'];

            const aprovacoesCliente = (state.aprovacoes || []).filter(a => {
                if (a.proposta_id && Number(a.proposta_id) !== propId) return false;
                const col = normalizarColuna(a.coluna);
                if (!etapasPermitidas.includes(col)) return false;
                if (!cliNorm) return false;
                return normStr(limparIconeCliente(a.cliente_nome)) === cliNorm;
            });

            if (!aprovacoesCliente.length) {
                return await this.abrirModalNovaAprovacao({
                    proposta_id: propId,
                    proposta_codigo: codigoProp,
                    tipo_proposta: tipoProp,
                    cliente_nome: clienteNome,
                    contato_nome: contatoNome,
                    endereco_instalacao: enderecoInst,
                    equipamentos: equipsAtuais
                }, (novaAprv) => {
                    if (novaAprv && pMem) {
                        pMem.aprovacao_id = novaAprv.id;
                        pMem.numero_aprovacao = novaAprv.numero_aprovacao;
                    }
                    if (typeof window.atualizarVisibilidadeBotoesPosSalvoProposta === 'function') {
                        window.atualizarVisibilidadeBotoesPosSalvoProposta();
                    }
                });
            }

            const renderBadgeColuna = (colRaw) => {
                const colKey = normalizarColuna(colRaw);
                const meta = COLUNAS_KANBAN.find(c => c.key === colKey) || COLUNAS_KANBAN[0];
                return `<span style="background:${meta.bg}; color:${meta.cor}; border:1px solid ${meta.border}; padding:3px 9px; border-radius:999px; font-size:0.72rem; font-weight:800; white-space:nowrap; display:inline-flex; align-items:center; gap:4px;"><i class="ph ${meta.icon}"></i> ${esc(meta.titulo)}</span>`;
            };

            const renderLinhasAprovacoesCli = () => {
                return aprovacoesCliente.map(a => {
                    const numAprv = String(a.numero_aprovacao || a.id).padStart(2, '0');
                    const equips = formatarResumoEquipamentos(a.equipamentos_json, a.tipo_proposta || '');
                    const nomesHtml = equips.length
                        ? equips.map(eq => `<div style="font-weight:700; color:#0f172a; padding:2px 0;">${esc(eq.nome)}</div>`).join('')
                        : '<span style="color:#94a3b8;">—</span>';
                    const qtdProdHtml = equips.length
                        ? equips.map(eq => `<div style="font-weight:800; color:#0f172a; padding:2px 0;">${eq.qtd}</div>`).join('')
                        : '<span style="color:#94a3b8;">—</span>';
                    const qtdManutHtml = equips.length
                        ? equips.map(eq => `<div style="font-weight:800; color:#1e40af; padding:2px 0;">${eq.qtd_manutencao}</div>`).join('')
                        : '<span style="color:#94a3b8;">—</span>';

                    return `
                        <tr style="border-bottom:1px solid #e2e8f0; background:#ffffff;"
                            onmouseover="this.style.background='#fff7ed'" onmouseout="this.style.background='#ffffff'">
                            <td style="padding:9px 10px; font-weight:800; color:#ea580c; white-space:nowrap;">
                                Aprovação Nº ${esc(numAprv)}
                                <div style="font-size:0.68rem; color:#94a3b8; font-weight:600;">${esc(fmtDataHoraBr(a.criado_em))}</div>
                            </td>
                            <td style="padding:9px 10px; white-space:nowrap;">
                                ${renderBadgeColuna(a.coluna)}
                            </td>
                            <td style="padding:9px 10px; color:#334155; font-size:0.77rem;">
                                ${(() => {
                                    const ends = parseListaEnderecosInstalacao(a.endereco_instalacao);
                                    if (!ends.length) return '<span style="color:#94a3b8;">—</span>';
                                    return ends.map((endItem, idxE) => `<div style="padding:2px 0; display:flex; align-items:flex-start; gap:4px;"><i class="ph ph-map-pin" style="color:#ea580c; margin-top:2px; flex-shrink:0;"></i><span>${ends.length > 1 ? `<strong>${idxE + 1}.</strong> ` : ''}${esc(endItem)}</span></div>`).join('');
                                })()}
                            </td>
                            <td style="padding:9px 10px;">${nomesHtml}</td>
                            <td style="padding:9px 10px; text-align:center;">${qtdProdHtml}</td>
                            <td style="padding:9px 10px; text-align:center;">${qtdManutHtml}</td>
                            <td style="padding:9px 10px; text-align:center; white-space:nowrap;">
                                <button type="button"
                                    onclick="window._selecionarAprovacaoExistenteDaProposta(${Number(a.id)}, ${propId})"
                                    style="background:#ea580c; color:#ffffff; border:none; padding:5px 12px; border-radius:6px; font-size:0.75rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px;">
                                    <i class="ph ph-check"></i> Selecionar e Editar
                                </button>
                            </td>
                        </tr>
                    `;
                }).join('');
            };

            return new Promise((resolve) => {
                window._fecharModalSelAprovProp = () => {
                    fecharOverlayModalAprovacao();
                    resolve(null);
                };

                window._selecionarAprovacaoExistenteDaProposta = async (apId, prId) => {
                    fecharOverlayModalAprovacao();
                    const vinc = await this.vincularAprovacaoComProposta(apId, prId);
                    if (vinc) {
                        const apMem = (state.aprovacoes || []).find(x => Number(x.id) === Number(apId));
                        if (apMem && listaEndFinal.length > 0) {
                            const endsAtuais = parseListaEnderecosInstalacao(apMem.endereco_instalacao);
                            let adicionouNovo = false;
                            listaEndFinal.forEach(endProp => {
                                if (endProp && !endsAtuais.some(ex => normStr(ex) === normStr(endProp))) {
                                    endsAtuais.push(endProp);
                                    adicionouNovo = true;
                                }
                            });
                            if (adicionouNovo) {
                                apMem.endereco_instalacao = endsAtuais.join(' | ');
                            }
                        }
                        await this.abrirModalDetalhesAprovacao(apId);
                    }
                    resolve(vinc);
                };

                abrirOverlayModalAprovacao(`
                    <div style="padding:1.25rem 1.5rem; display:flex; flex-direction:column; gap:12px;">
                        <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; border-bottom:1px solid #e2e8f0; padding-bottom:10px; flex-wrap:wrap;">
                            <div style="display:flex; align-items:center; gap:10px;">
                                <div style="width:36px; height:36px; border-radius:9px; background:#fff7ed; border:1px solid #fed7aa; color:#ea580c; display:flex; align-items:center; justify-content:center;">
                                    <i class="ph ph-seal-check" style="font-size:1.3rem;"></i>
                                </div>
                                <div>
                                    <h3 style="margin:0; font-size:1.08rem; font-weight:800; color:#0f172a;">
                                        Solicitações de Aprovação do Cliente — ${esc(formatarClienteComIcone(clienteNome))}
                                    </h3>
                                    <span style="font-size:0.75rem; color:#64748b;">
                                        Proposta Nº ${esc(String(codigoProp).padStart(2, '0'))} • Selecione a solicitação de aprovação existente para vincular e editar
                                    </span>
                                </div>
                            </div>

                            <button type="button" onclick="window._fecharModalSelAprovProp()"
                                style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; padding:7px 14px; border-radius:7px; font-size:0.78rem; font-weight:700; cursor:pointer;">
                                Fechar
                            </button>
                        </div>

                        <div style="max-height:420px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px; background:#ffffff;">
                            <table style="width:100%; border-collapse:collapse; font-size:0.8rem; text-align:left;">
                                <thead>
                                    <tr style="background:#f8fafc; border-bottom:2px solid #cbd5e1; color:#475569; font-size:0.71rem; text-transform:uppercase; position:sticky; top:0; z-index:1;">
                                        <th style="padding:9px 10px; width:135px;">Solicitação</th>
                                        <th style="padding:9px 10px; width:145px;">Situação</th>
                                        <th style="padding:9px 10px;">Endereço de Instalação</th>
                                        <th style="padding:9px 10px;">Nome do Produto</th>
                                        <th style="padding:9px 10px; text-align:center; width:115px;">Qtd. Produtos</th>
                                        <th style="padding:9px 10px; text-align:center; width:125px;">Qtd. Manutenção</th>
                                        <th style="padding:9px 10px; text-align:center; width:150px;">Ação</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${renderLinhasAprovacoesCli()}
                                </tbody>
                            </table>
                        </div>
                    </div>
                `, 1120);
            });
        },

        async acaoBotaoAprovacaoNaProposta(propIdOpcional) {
            const propId = Number(propIdOpcional || window._propostasEditandoId || window._propostasEditandoId_proposta || window._propostasEditandoId_contrato);
            if (!propId) {
                Swal.fire('Salve a proposta primeiro', 'Salve a proposta antes de abrir ou vincular uma Aprovação.', 'info');
                return null;
            }

            await carregarAprovacoesServidor();

            const pMem = (Array.isArray(window._propostasData))
                ? window._propostasData.find(p => Number(p.id) === propId)
                : null;

            const aprvVinculada = (pMem && pMem.aprovacao_id)
                ? state.aprovacoes.find(a => Number(a.id) === Number(pMem.aprovacao_id))
                : state.aprovacoes.find(a => Number(a.proposta_id) === propId);

            if (aprvVinculada) {
                if (pMem && !pMem.aprovacao_id) {
                    pMem.aprovacao_id = aprvVinculada.id;
                    pMem.numero_aprovacao = aprvVinculada.numero_aprovacao;
                }
                await this.abrirModalDetalhesAprovacao(aprvVinculada.id);
                return aprvVinculada;
            }

            return await this.abrirModalSelecaoAprovacoesDoClienteNaProposta(propId);
        },

        async garantirAprovacaoVinculadaAntesDeAprovarProposta(propId) {
            const idNum = Number(propId);
            if (!idNum) return false;
            await carregarAprovacoesServidor();

            const pMem = (Array.isArray(window._propostasData))
                ? window._propostasData.find(p => Number(p.id) === idNum)
                : null;

            const validarColunaAprovada = (aprvObj) => {
                if (!aprvObj) return false;
                const colAtual = normalizarColuna(aprvObj.coluna);
                if (colAtual !== 'Aprovado') {
                    const numAp = String(aprvObj.numero_aprovacao || aprvObj.id).padStart(2, '0');
                    Swal.fire({
                        icon: 'warning',
                        title: `Aprovação Nº ${numAp} — Status: ${colAtual}`,
                        html: `A <strong>Aprovação Nº ${esc(numAp)}</strong> vinculada a esta proposta está na coluna <strong>"${esc(colAtual)}"</strong>.<br><br>Uma proposta apenas pode ser aprovada para virar contrato quando a aprovação estiver na coluna <strong>"Aprovado"</strong>.`
                    });
                    return false;
                }
                return true;
            };

            const jaVinculada = (pMem && pMem.aprovacao_id)
                ? state.aprovacoes.find(a => Number(a.id) === Number(pMem.aprovacao_id))
                : state.aprovacoes.find(a => Number(a.proposta_id) === idNum);

            if (jaVinculada) {
                if (pMem) {
                    pMem.aprovacao_id = jaVinculada.id;
                    pMem.numero_aprovacao = jaVinculada.numero_aprovacao;
                }
                return validarColunaAprovada(jaVinculada);
            }

            const selecionadaOuCriada = await this.abrirModalSelecaoAprovacoesDoClienteNaProposta(idNum);
            if (!selecionadaOuCriada) return false;
            return validarColunaAprovada(selecionadaOuCriada);
        },

        onDragStartValores(event, id) {
            if (!ehUsuarioThaisRicci()) {
                event.preventDefault();
                state.draggingValoresId = null;
                return;
            }
            state.draggingValoresId = Number(id);
            if (event.dataTransfer) {
                event.dataTransfer.setData('text/plain', String(id));
            }
        },

        async onDropColunaValores(event, novaColuna) {
            event.preventDefault();
            const id = Number(state.draggingValoresId || (event.dataTransfer && event.dataTransfer.getData('text/plain')));
            state.draggingValoresId = null;
            if (!id || !ehUsuarioThaisRicci()) return;
            try {
                const tk = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
                const r = await fetch(`/api/comercial/aprovacoes-valores/${id}/coluna`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(tk ? { 'Authorization': 'Bearer ' + tk } : {})
                    },
                    body: JSON.stringify({ coluna: novaColuna })
                });
                const res = await r.json().catch(() => ({}));
                if (r.ok && res.success) {
                    await carregarAprovacoesValoresServidor();
                    renderKanbanBoard();
                    if (typeof window.atualizarBarraPendenciasUnificada === 'function') window.atualizarBarraPendenciasUnificada(true);
                } else {
                    Swal.fire('Aviso', res.error || 'Não foi possível mover o cartão.', 'warning');
                }
            } catch (err) {
                Swal.fire('Erro', err.message || 'Erro ao mover cartão.', 'error');
            }
        },

        async excluirAprovacaoValores(id) {
            if (!ehUsuarioThaisRicci()) return;
            const ok = await Swal.fire({
                icon: 'warning',
                title: 'Excluir Aprovação de Valores?',
                text: 'Esta ação removerá o cartão desta aprovação.',
                showCancelButton: true,
                confirmButtonColor: '#dc2626',
                confirmButtonText: 'Sim, excluir',
                cancelButtonText: 'Cancelar'
            });
            if (!ok || !ok.isConfirmed) return;
            const tk = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
            const r = await fetch(`/api/comercial/aprovacoes-valores/${id}`, {
                method: 'DELETE',
                headers: tk ? { 'Authorization': 'Bearer ' + tk } : {}
            });
            const res = await r.json().catch(() => ({}));
            if (r.ok && res.success) {
                await carregarAprovacoesValoresServidor();
                renderKanbanBoard();
                if (typeof window.atualizarBarraPendenciasUnificada === 'function') window.atualizarBarraPendenciasUnificada(true);
            } else {
                Swal.fire('Erro', res.error || 'Falha ao excluir.', 'error');
            }
        },

        async consultarScoreNaAprovacaoValores(docDigits, aprovId, btnEl, reabrirModal = false) {
            const doc = String(docDigits || '').replace(/\D/g, '');
            if (doc.length !== 11 && doc.length !== 14) {
                Swal.fire('CPF/CNPJ Inválido', 'Este cliente não possui CPF ou CNPJ válido cadastrado para consulta de Score.', 'warning');
                return;
            }
            const modalEstavaAberto = Boolean(reabrirModal || document.getElementById('caprv-modal-overlay'));
            const executar = async () => {
                const tk = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
                const r = await fetch('/api/credithub/consultar', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(tk ? { 'Authorization': 'Bearer ' + tk } : {})
                    },
                    body: JSON.stringify({ documento: doc, forcarNova: false })
                });
                const resp = await r.json().catch(() => ({}));
                if (!r.ok || !resp.ok) {
                    throw new Error(resp.error || 'Falha ao consultar Score na CreditHub.');
                }
                if (!window._credithubStatusCacheFront) window._credithubStatusCacheFront = {};
                window._credithubStatusCacheFront[doc] = {
                    cached: true,
                    documento: doc,
                    consultadoEm: resp.consultadoEm,
                    expiraEm: resp.expiraEm,
                    diasRestantes: resp.diasRestantes,
                    notaScore: resp.notaScore,
                    pontosScore: resp.pontosScore
                };
                if (typeof window.atualizarEstadoBotaoCreditHubContrato === 'function') {
                    window.atualizarEstadoBotaoCreditHubContrato();
                }
                await carregarAprovacoesValoresServidor();
                if (document.getElementById('view-comercial-aprovacao')?.offsetParent !== null) {
                    renderKanbanBoard();
                }
                if (modalEstavaAberto && aprovId) {
                    await this.abrirModalDetalhesAprovacaoValores(aprovId);
                }
                if (typeof window.abrirModalRelatorioCreditHub === 'function') {
                    window.abrirModalRelatorioCreditHub(resp);
                }
            };
            try {
                if (btnEl && typeof window.executarComLoadingBotao === 'function') {
                    await window.executarComLoadingBotao(btnEl, 'Consultando...', executar);
                } else {
                    await executar();
                }
            } catch (err) {
                Swal.fire('Erro na Consulta CreditHub', err.message || 'Falha ao consultar Score.', 'error');
            }
        },

        async verRelatorioScoreNaAprovacaoValores(docDigits, aprovId, btnEl) {
            await this.consultarScoreNaAprovacaoValores(docDigits, aprovId, btnEl, false);
        },

        async abrirHistoricoValores(aprovacaoValoresId) {
            const aprv = (state.aprovacoesValores || []).find(x => Number(x.id) === Number(aprovacaoValoresId));
            if (!aprv) return;
            const numFmt = String(aprv.numero_aprovacao || aprv.id).padStart(2, '0');
            let hist = [];
            try {
                hist = typeof aprv.historico_json === 'string'
                    ? JSON.parse(aprv.historico_json || '[]')
                    : (Array.isArray(aprv.historico_json) ? aprv.historico_json : []);
            } catch (_) { hist = []; }

            const linhasHtml = [...hist].reverse().map(h => `
                <tr style="border-bottom:1px solid #e2e8f0;">
                    <td style="padding:8px 10px; white-space:nowrap; font-weight:700; color:#334155;">${esc(fmtDataHoraBr(h.data_hora))}</td>
                    <td style="padding:8px 10px; font-weight:700; color:#0f172a;">${esc(h.usuario || '—')}</td>
                    <td style="padding:8px 10px; white-space:nowrap;">
                        <span style="background:#f1f5f9; color:#475569; padding:2px 7px; border-radius:5px; font-size:0.72rem; font-weight:700;">${esc(h.de_coluna || '—')}</span>
                        <i class="ph ph-arrow-right" style="margin:0 4px; color:#94a3b8; font-size:0.75rem;"></i>
                        <span style="background:#f0fdf4; color:#0f766e; border:1px solid #99f6e4; padding:2px 7px; border-radius:5px; font-size:0.72rem; font-weight:800;">${esc(h.para_coluna || '—')}</span>
                    </td>
                    <td style="padding:8px 10px; color:#475569; font-size:0.76rem;">
                        <strong>${esc(h.acao || 'Movimentação')}:</strong> ${esc(h.detalhe || '')}
                    </td>
                </tr>
            `).join('');

            await Swal.fire({
                title: `Histórico — Aprovação Valores Nº ${numFmt}`,
                width: '900px',
                html: `
                    <div style="text-align:left; font-family:'Inter',sans-serif;">
                        <div style="max-height:420px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px; background:#ffffff;">
                            <table style="width:100%; border-collapse:collapse; font-size:0.79rem; text-align:left;">
                                <thead>
                                    <tr style="background:#f8fafc; border-bottom:2px solid #cbd5e1; color:#475569; font-size:0.7rem; text-transform:uppercase; position:sticky; top:0;">
                                        <th style="padding:8px 10px; width:135px;">Data / Hora</th>
                                        <th style="padding:8px 10px; width:185px;">Usuário</th>
                                        <th style="padding:8px 10px; width:245px;">Movimentação</th>
                                        <th style="padding:8px 10px;">Detalhe</th>
                                    </tr>
                                </thead>
                                <tbody>${linhasHtml}</tbody>
                            </table>
                        </div>
                    </div>
                `,
                confirmButtonText: 'Fechar Histórico',
                confirmButtonColor: '#64748b'
            });
        },

        async abrirModalDetalhesAprovacaoValores(aprovacaoValoresId, propostaIdFallback = null) {
            await carregarAprovacoesValoresServidor();
            let idAlvo = Number(aprovacaoValoresId || 0);
            if (!idAlvo && propostaIdFallback) {
                const achado = (state.aprovacoesValores || []).find(x => Number(x.proposta_id) === Number(propostaIdFallback));
                if (achado) idAlvo = Number(achado.id);
            }
            if (!idAlvo) {
                Swal.fire('Não encontrada', 'Nenhuma solicitação de Aprovação Valores encontrada para esta proposta.', 'info');
                return;
            }

            const tk = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
            const r = await fetch(`/api/comercial/aprovacoes-valores/${idAlvo}`, {
                headers: tk ? { 'Authorization': 'Bearer ' + tk } : {},
                cache: 'no-store'
            });
            const data = await r.json().catch(() => ({}));
            if (!r.ok || !data.aprovacao) {
                Swal.fire('Erro', data.error || 'Não foi possível carregar os detalhes da aprovação.', 'error');
                return;
            }

            const aprv = data.aprovacao;
            const comentarios = Array.isArray(data.comentarios) ? data.comentarios : [];
            const idxMem = state.aprovacoesValores.findIndex(x => Number(x.id) === Number(aprv.id));
            if (idxMem >= 0) state.aprovacoesValores[idxMem] = aprv;

            const colNorm = normalizarColunaValores(aprv.coluna);
            const metaCol = COLUNAS_KANBAN_VALORES.find(c => c.key === colNorm) || COLUNAS_KANBAN_VALORES[0];
            const numAprv = String(aprv.numero_aprovacao || aprv.id).padStart(2, '0');
            const propId = Number(aprv.proposta_id || 0);
            const propCod = String(aprv.proposta_codigo || propId).padStart(2, '0');
            const ehPlural = String(aprv.origem_tela || '').toLowerCase() === 'propostas';
            const lblProp = ehPlural ? `Propostas Nº ${propCod}` : `Proposta Nº ${propCod}`;
            const cliFmt = formatarClienteComIcone(aprv.cliente_nome, aprv.cliente_grupo || '');
            const docFmt = (typeof window.formatarCpfCnpjPadrao === 'function' && aprv.cliente_cpf_cnpj)
                ? window.formatarCpfCnpjPadrao(aprv.cliente_cpf_cnpj, '—')
                : (aprv.cliente_cpf_cnpj || '—');
            const docDigits = String(aprv.cliente_cpf_cnpj_digits || aprv.cliente_cpf_cnpj || '').replace(/\D/g, '');
            const sc = aprv.credithub_score || { cached: false };
            const notaScore = sc.cached && sc.notaScore ? String(sc.notaScore).toUpperCase() : '';
            const scoreEhAB = notaScore === 'A' || notaScore === 'B';

            const permsAbas = obterPermissoesAbasAprovacao();
            const ehGestorAprovador = Boolean(
                ehUsuarioThaisRicci() ||
                (typeof window.usuarioEhGestorComercialAtivo === 'function' && window.usuarioEhGestorComercialAtivo()) ||
                permsAbas.valoresGestor ||
                (state.contextoUsuarioServidor && state.contextoUsuarioServidor.pode_aprovar_valores)
            );

            let itensSolic = [];
            try { itensSolic = typeof aprv.itens_solicitados_json === 'string' ? JSON.parse(aprv.itens_solicitados_json || '[]') : (aprv.itens_solicitados_json || []); } catch (_) {}
            if (!Array.isArray(itensSolic)) itensSolic = [];

            const opcoesCondLista = (typeof PROP_COND_PAG !== 'undefined' && Array.isArray(PROP_COND_PAG))
                ? PROP_COND_PAG
                : [
                    'BOLETO ANTECIPADO', 'BOLETO - DDL 7 DIAS', 'BOLETO - DDL 10 DIAS', 'BOLETO - DDL 15 DIAS',
                    'BOLETO - DDL 21 DIAS', 'BOLETO - DDL 28 DIAS', 'BOLETO - DDL 30 DIAS', 'BOLETO - DDL 45 DIAS',
                    'BOLETO - DDL 60 DIAS', 'PIX 100% ANTECIPADO', 'PIX 50% RESERVA + 50% ANTES DA ENTREGA'
                ];

            const condSolicOriginal = String(aprv.condicao_solicitada || aprv.condicao_aprovada || '').trim();
            const exigeScoreNaSolicitada = Boolean(Number(aprv.solicita_condicao_pagamento) === 1 && condSolicOriginal && condicaoExigeScoreABFront(condSolicOriginal));
            const temSolicFreteFobModal = Number(aprv.solicita_frete_fob) === 1;
            let alvoFobModal = {};
            try { alvoFobModal = typeof aprv.frete_fob_alvo_json === 'string' ? JSON.parse(aprv.frete_fob_alvo_json || '{}') : (aprv.frete_fob_alvo_json || {}); } catch (_) {}
            const bloqAprovarDiretoPorScore = (exigeScoreNaSolicitada && (!sc.cached || !scoreEhAB)) || (temSolicFreteFobModal && !sc.cached);

            let bannerScoreRegraHtml = '';
            if (Number(aprv.solicita_condicao_pagamento) === 1 && condSolicOriginal) {
                if (!exigeScoreNaSolicitada) {
                    bannerScoreRegraHtml = `
                        <div style="background:#f0fdf4; border:1px solid #86efac; border-radius:8px; padding:8px 12px; font-size:0.79rem; color:#14532d;">
                            <i class="ph ph-check-circle"></i> A condição solicitada (<strong>${esc(condSolicOriginal)}</strong>) é antecipada e pode ser aprovada pelo Gestor.
                        </div>
                    `;
                } else if (!sc.cached || !notaScore) {
                    bannerScoreRegraHtml = `
                        <div style="background:#fff7ed; border:1.5px solid #fb923c; border-radius:8px; padding:9px 12px; font-size:0.8rem; color:#9a3412; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
                            <span><strong>🛡️ Busca de Score Obrigatória:</strong> Para aprovar a condição faturada <strong>${esc(condSolicOriginal)}</strong>, clique em <strong>Consultar Score</strong> ao lado e verifique se a nota é <strong>A ou B</strong>.</span>
                        </div>
                    `;
                } else if (!scoreEhAB) {
                    const corNotaBanner = (window._credithubCoresPorNota && window._credithubCoresPorNota[notaScore]) || CORES_SCORE_CREDITHUB[notaScore] || '#dc2626';
                    bannerScoreRegraHtml = `
                        <div style="background:#fef2f2; border:1.5px solid ${corNotaBanner}; border-radius:8px; padding:9px 12px; font-size:0.8rem; color:#991b1b;">
                            <strong>🚫 Score CreditHub Nota ${esc(notaScore)} (exigido A ou B):</strong> Não é permitido aprovar condição faturada (<strong>${esc(condSolicOriginal)}</strong>). Se houver desconto ou Frete FOB solicitado junto, você pode usar <strong>Aprovar com Ajuste</strong> mantendo <strong>PIX</strong> ou <strong>BOLETO ANTECIPADO</strong>.
                        </div>
                    `;
                }
            } else if (temSolicFreteFobModal && (!sc.cached || !notaScore)) {
                bannerScoreRegraHtml = `
                    <div style="background:#fff7ed; border:1.5px solid #fb923c; border-radius:8px; padding:9px 12px; font-size:0.8rem; color:#9a3412;">
                        <strong>🛡️ Consulta de Score Obrigatória:</strong> Clique em <strong>Consultar Score</strong> ao lado antes de decidir sobre a liberação do <strong>Frete FOB</strong>.
                    </div>
                `;
            }

            const subtotalTab = Number(aprv.subtotal_tabela_proposta || aprv.prop_valor_total || 0);
            const condAjusteIni = aprv.condicao_aprovada || aprv.condicao_solicitada || aprv.condicao_atual || 'PIX 100% ANTECIPADO';
            const descTipoIni = aprv.desconto_total_tipo || 'valor';
            const descRsIni = Number(aprv.desconto_total_aprovado_rs || aprv.desconto_total_solicitado_rs || 0);
            const descPctIni = Number(aprv.desconto_total_aprovado_pct || aprv.desconto_total_solicitado_pct || 0);

            window._caprvValTogglePainelAjuste = () => {
                const box = document.getElementById('caprv-val-painel-ajuste');
                if (box) box.style.display = box.style.display === 'none' ? 'flex' : 'none';
            };

            window._caprvValRecalcAjusteTotal = () => {
                const selTipo = document.getElementById('caprv-val-aj-desc-tipo');
                const inpVal = document.getElementById('caprv-val-aj-desc-val');
                const lblNovo = document.getElementById('caprv-val-aj-novo-total');
                if (!inpVal || !lblNovo) return;
                const tp = selTipo ? selTipo.value : 'valor';
                if (tp === 'valor' && typeof window.aplicarMascaraCentavosInput === 'function') {
                    window.aplicarMascaraCentavosInput(inpVal);
                }
                let rs = 0;
                if (tp === 'pct') {
                    const pct = Math.min(100, Math.max(0, parseFloat(String(inpVal.value || '0').replace(',', '.')) || 0));
                    rs = (subtotalTab * pct) / 100;
                } else {
                    rs = Math.min(subtotalTab, parseMoedaVal(inpVal.value));
                }
                lblNovo.textContent = 'R$ ' + fmtMoedaVal(Math.max(0, subtotalTab - rs));
            };

            window._caprvValExecutarResposta = async (acaoTipo, btnEl) => {
                const obs = String(document.getElementById('caprv-val-obs-gestor')?.value || '').trim();
                const payload = { acao: acaoTipo, observacao: obs };

                if (acaoTipo === 'perguntar' && !obs) {
                    Swal.fire('Digite a Pergunta', 'Escreva no campo de observação/resposta abaixo qual informação o atendente precisa esclarecer.', 'warning');
                    document.getElementById('caprv-val-obs-gestor')?.focus();
                    return;
                }
                if (acaoTipo === 'reprovar' && !obs) {
                    Swal.fire('Motivo Obrigatório', 'Informe o motivo da reprovação no campo abaixo para orientar o atendente.', 'warning');
                    document.getElementById('caprv-val-obs-gestor')?.focus();
                    return;
                }

                if (acaoTipo === 'aprovar_com_ajuste') {
                    const boxAj = document.getElementById('caprv-val-painel-ajuste');
                    if (boxAj && boxAj.style.display === 'none') {
                        boxAj.style.display = 'flex';
                        return;
                    }
                    const condAj = String(document.getElementById('caprv-val-aj-cond')?.value || '').trim();
                    if (condAj) {
                        if (condicaoExigeScoreABFront(condAj)) {
                            if (!sc.cached) {
                                Swal.fire('Consulte o Score Primeiro', `Para aprovar a condição faturada "${condAj}", clique primeiro em Consultar Score acima.`, 'warning');
                                return;
                            }
                            if (!scoreEhAB) {
                                Swal.fire('Score Insuficiente', `Score Nota ${notaScore}: não é permitido aprovar condição faturada ("${condAj}"). Selecione PIX Antecipado ou Boleto Antecipado no ajuste.`, 'error');
                                return;
                            }
                        }
                        payload.condicao_aprovada = condAj;
                    }
                    if (temSolicFreteFobModal) {
                        const chkFobAj = document.getElementById('caprv-val-aj-fob');
                        const aprovarFobAj = chkFobAj ? Boolean(chkFobAj.checked) : true;
                        if (aprovarFobAj && !sc.cached) {
                            Swal.fire('Consulte o Score Primeiro', 'Clique em Consultar Score acima antes de aprovar a liberação de Frete FOB.', 'warning');
                            return;
                        }
                        payload.frete_fob_aprovado = aprovarFobAj;
                    }
                    if (Number(aprv.solicita_desconto) === 1) {
                        payload.escopo_desconto = aprv.escopo_desconto;
                        if (aprv.escopo_desconto === 'itens') {
                            payload.itens_aprovados = itensSolic.map((it, idx) => {
                                const inpIt = document.getElementById(`caprv-val-aj-item-${idx}`);
                                const vAprv = inpIt ? parseMoedaVal(inpIt.value) : Number(it.valor_solicitado_unit ?? it.valor_tabela_unit ?? 0);
                                return {
                                    ...it,
                                    valor_aprovado_unit: vAprv,
                                    subtotal_aprovado: Number((vAprv * Number(it.quantidade || 1) * Number(it.diarias || 1)).toFixed(2))
                                };
                            });
                        } else {
                            const tp = document.getElementById('caprv-val-aj-desc-tipo')?.value || 'valor';
                            const rawV = document.getElementById('caprv-val-aj-desc-val')?.value || '0';
                            payload.desconto_total_tipo = tp;
                            if (tp === 'pct') {
                                const pct = Math.min(100, Math.max(0, parseFloat(String(rawV).replace(',', '.')) || 0));
                                payload.desconto_total_aprovado_pct = pct;
                                payload.desconto_total_aprovado_rs = Number(((subtotalTab * pct) / 100).toFixed(2));
                            } else {
                                const rs = Math.min(subtotalTab, parseMoedaVal(rawV));
                                payload.desconto_total_aprovado_rs = rs;
                                payload.desconto_total_aprovado_pct = subtotalTab > 0 ? Number(((rs / subtotalTab) * 100).toFixed(2)) : 0;
                            }
                        }
                    }
                }

                const enviarReq = async () => {
                    const resp = await fetch(`/api/comercial/aprovacoes-valores/${aprv.id}/responder`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            ...(tk ? { 'Authorization': 'Bearer ' + tk } : {})
                        },
                        body: JSON.stringify(payload)
                    });
                    const resJson = await resp.json().catch(() => ({}));
                    if (!resp.ok || !resJson.success) {
                        throw new Error(resJson.error || 'Falha ao processar resposta.');
                    }
                    fecharOverlayModalAprovacao();
                    await carregarAprovacoesValoresServidor();
                    if (document.getElementById('view-comercial-aprovacao')?.offsetParent !== null) {
                        renderKanbanBoard();
                    }
                    if (typeof window.atualizarBarraPendenciasUnificada === 'function') {
                        window.atualizarBarraPendenciasUnificada(true);
                    }
                    if (typeof mostrarToastSucesso === 'function') {
                        const msgOk = acaoTipo === 'aprovar'
                            ? `Aprovação Valores Nº ${numAprv} aprovada e já aplicada na proposta!`
                            : (acaoTipo === 'aprovar_com_ajuste'
                                ? `Aprovado com ajuste! Valores aplicados na proposta e card movido para Aguardando Comercial.`
                                : (acaoTipo === 'perguntar' ? 'Pergunta enviada ao Comercial!' : 'Solicitação reprovada.'));
                        mostrarToastSucesso(msgOk);
                    }
                };

                try {
                    if (btnEl && typeof window.executarComLoadingBotao === 'function') {
                        await window.executarComLoadingBotao(btnEl, 'Salvando...', enviarReq);
                    } else {
                        await enviarReq();
                    }
                } catch (err) {
                    Swal.fire('Atenção', err.message || 'Erro ao responder solicitação.', 'warning');
                }
            };

            abrirOverlayModalAprovacao(`
                <div style="padding:1.25rem 1.5rem; display:flex; flex-direction:column; gap:12px; max-height:90vh; overflow-y:auto;">
                    <!-- Cabeçalho -->
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; border-bottom:1px solid #e2e8f0; padding-bottom:10px; flex-wrap:wrap;">
                        <div style="display:flex; align-items:center; gap:9px; flex-wrap:wrap;">
                            <div style="width:36px; height:36px; border-radius:9px; background:#f0fdf4; border:1px solid #bbf7d0; color:#0f766e; display:flex; align-items:center; justify-content:center;">
                                <i class="ph ph-currency-circle-dollar" style="font-size:1.35rem;"></i>
                            </div>
                            <h3 style="margin:0; font-size:1.12rem; font-weight:800; color:#0f172a;">Aprovação Valores Nº ${esc(numAprv)}</h3>
                            <span style="background:${metaCol.bg}; color:${metaCol.cor}; border:1px solid ${metaCol.border}; padding:3px 10px; border-radius:999px; font-size:0.73rem; font-weight:800; display:inline-flex; align-items:center; gap:4px;">
                                <i class="ph ${metaCol.icon}"></i> ${esc(metaCol.titulo)}
                            </span>
                            ${Number(aprv.aprovado_com_ajuste) === 1 ? `
                                <span style="background:#e0f2fe; color:#0369a1; border:1px solid #7dd3fc; padding:3px 10px; border-radius:999px; font-size:0.72rem; font-weight:800;">
                                    ✏️ Aprovado com ajuste
                                </span>
                            ` : ''}
                            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:999px; padding:3px 10px 3px 5px; display:inline-flex; align-items:center; gap:6px;">
                                ${renderAtendenteAvatarHtml(aprv, 24, 0.74)}
                                <span style="font-size:0.68rem; color:#64748b;">• ${esc(fmtDataHoraBr(aprv.criado_em))}</span>
                            </div>
                        </div>

                        <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
                            <button type="button" onclick="window._comercialAprovacao.abrirHistoricoValores(${Number(aprv.id)})"
                                style="background:#7048e8; color:#ffffff; border:none; padding:6px 12px; border-radius:6px; font-size:0.76rem; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:5px;">
                                <i class="ph ph-clock-counter-clockwise"></i> Histórico
                            </button>
                            ${propId ? `
                                <button type="button" onclick="document.getElementById('caprv-modal-overlay')?.remove(); if(typeof window.abrirPropostaDiretoId==='function') window.abrirPropostaDiretoId(${propId});"
                                    style="background:#2563eb; color:#ffffff; border:none; padding:6px 12px; border-radius:6px; font-size:0.76rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px;">
                                    <i class="ph ph-file-text"></i> Abrir ${esc(lblProp)}
                                </button>
                            ` : ''}
                            <button type="button" onclick="document.getElementById('caprv-modal-overlay')?.remove()"
                                style="background:#fee2e2; color:#dc2626; border:1px solid #fecaca; width:30px; height:30px; border-radius:7px; font-size:0.95rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;">
                                <i class="ph ph-x"></i>
                            </button>
                        </div>
                    </div>

                    <!-- Dados do Cliente + Score CreditHub integrado -->
                    <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px 14px; display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
                        <div style="display:flex; flex-direction:column; gap:3px;">
                            <div style="font-size:0.92rem; font-weight:800; color:#0f172a;">${esc(cliFmt)}</div>
                            <div style="font-size:0.76rem; color:#475569; display:flex; gap:12px; flex-wrap:wrap;">
                                <span><strong>CPF/CNPJ:</strong> ${esc(docFmt)}</span>
                                ${aprv.contato_nome ? `<span><strong>Contato:</strong> ${esc(aprv.contato_nome)}</span>` : ''}
                                ${aprv.tipo_proposta ? `<span><strong>Tipo:</strong> ${esc(aprv.tipo_proposta)}</span>` : ''}
                                ${aprv.prop_fase_negociacao ? `<span><strong>Situação Proposta:</strong> ${esc(aprv.prop_fase_negociacao)}</span>` : ''}
                            </div>
                        </div>
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            ${renderBadgeScoreCreditHubHtml(aprv, 'modal')}
                        </div>
                    </div>

                    ${bannerScoreRegraHtml}

                    <!-- Quadro Comparativo De -> Para da Solicitação -->
                    <div style="border:1px solid #cbd5e1; border-radius:10px; padding:11px 14px; background:#ffffff; display:flex; flex-direction:column; gap:10px;">
                        <div style="font-size:0.78rem; font-weight:800; color:#0f172a; text-transform:uppercase; letter-spacing:0.03em;">
                            Resumo da Solicitação do Comercial
                        </div>

                        ${Number(aprv.solicita_condicao_pagamento) === 1 ? `
                            <div style="background:#f0f9ff; border:1px solid #bae6fd; border-radius:8px; padding:9px 12px; font-size:0.82rem; color:#0c4a6e; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
                                <div>
                                    <strong>💳 Condição de Pagamento:</strong>
                                    <span style="color:#475569;">${esc(aprv.condicao_atual || '—')}</span>
                                    <i class="ph ph-arrow-right" style="margin:0 6px; color:#0284c7;"></i>
                                    <strong style="color:#0369a1;">${esc(aprv.condicao_solicitada || '—')}</strong>
                                </div>
                                ${aprv.condicao_aprovada ? `
                                    <span style="background:#dcfce7; color:#166534; border:1px solid #86efac; padding:2px 9px; border-radius:999px; font-size:0.74rem; font-weight:800;">
                                        Liberada: ${esc(aprv.condicao_aprovada)}
                                    </span>
                                ` : ''}
                            </div>
                        ` : ''}

                        ${temSolicFreteFobModal ? `
                            <div style="background:#fffbeb; border:1px solid #fcd34d; border-radius:8px; padding:9px 12px; font-size:0.82rem; color:#92400e; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
                                <div>
                                    <strong>🚚 Liberação de Frete FOB:</strong>
                                    <span>${esc((alvoFobModal && alvoFobModal.resumo) || 'Solicitado pelo Comercial (Score abaixo de B)')}</span>
                                </div>
                                ${Number(aprv.frete_fob_aprovado) === 1 ? `
                                    <span style="background:#dcfce7; color:#166534; border:1px solid #86efac; padding:2px 9px; border-radius:999px; font-size:0.74rem; font-weight:800;">
                                        Frete FOB Liberado
                                    </span>
                                ` : ''}
                            </div>
                        ` : ''}

                        ${Number(aprv.solicita_desconto) === 1 ? (
                            aprv.escopo_desconto === 'total' ? `
                                <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; padding:9px 12px; font-size:0.82rem; color:#14532d; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
                                    <div>
                                        <strong>💰 Desconto no Valor Total da Proposta:</strong>
                                        Subtotal Tabela <strong>R$ ${fmtMoedaVal(subtotalTab)}</strong>
                                        <i class="ph ph-arrow-right" style="margin:0 6px;"></i>
                                        Desconto Solicitado: <strong>-R$ ${fmtMoedaVal(aprv.desconto_total_solicitado_rs)} (${Number(aprv.desconto_total_solicitado_pct || 0).toFixed(2)}%)</strong>
                                        <i class="ph ph-arrow-right" style="margin:0 6px;"></i>
                                        Novo Total: <strong>R$ ${fmtMoedaVal(aprv.valor_total_solicitado)}</strong>
                                    </div>
                                    ${Number(aprv.valor_total_aprovado) > 0 ? `
                                        <span style="background:#16a34a; color:#ffffff; padding:2px 9px; border-radius:999px; font-size:0.74rem; font-weight:800;">
                                            Total Aprovado: R$ ${fmtMoedaVal(aprv.valor_total_aprovado)}
                                        </span>
                                    ` : ''}
                                </div>
                            ` : `
                                <div style="border:1px solid #e2e8f0; border-radius:8px; overflow:hidden;">
                                    <table style="width:100%; border-collapse:collapse; font-size:0.78rem; table-layout:fixed;">
                                        <colgroup>
                                            <col style="width:38%;">
                                            <col style="width:12%;">
                                            <col style="width:16%;">
                                            <col style="width:17%;">
                                            <col style="width:17%;">
                                        </colgroup>
                                        <thead>
                                            <tr style="background:#f8fafc; border-bottom:1px solid #e2e8f0; color:#475569; text-align:left;">
                                                <th style="padding:6px 10px;">Produto / Serviço</th>
                                                <th style="padding:6px 6px; text-align:center;">Qtd</th>
                                                <th style="padding:6px 8px; text-align:right;">Tabela Unit.</th>
                                                <th style="padding:6px 8px; text-align:right;">Solicitado Unit.</th>
                                                <th style="padding:6px 10px; text-align:right;">Subtotal Solic.</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            ${itensSolic.map(it => `
                                                <tr style="border-bottom:1px solid #f1f5f9;">
                                                    <td style="padding:6px 10px; font-weight:700; color:#0f172a;">${esc(it.nome)}</td>
                                                    <td style="padding:6px 6px; text-align:center; font-weight:700;">${Number(it.quantidade || 1)}${Number(it.diarias || 1) > 1 ? ` × ${it.diarias}d` : ''}</td>
                                                    <td style="padding:6px 8px; text-align:right; color:#64748b;">R$ ${fmtMoedaVal(it.valor_tabela_unit)}</td>
                                                    <td style="padding:6px 8px; text-align:right; font-weight:800; color:#15803d;">R$ ${fmtMoedaVal(it.valor_solicitado_unit)}</td>
                                                    <td style="padding:6px 10px; text-align:right; font-weight:800; color:#0f172a;">R$ ${fmtMoedaVal(it.subtotal_solicitado)}</td>
                                                </tr>
                                            `).join('')}
                                        </tbody>
                                    </table>
                                </div>
                            `
                        ) : ''}

                        ${(Number(aprv.solicita_condicao_pagamento) !== 1 && Number(aprv.solicita_desconto) !== 1 && !temSolicFreteFobModal) ? `
                            <div style="font-size:0.8rem; color:#475569; background:#f8fafc; border:1px dashed #cbd5e1; border-radius:7px; padding:8px 11px;">
                                Comentário / Solicitação geral enviada na proposta (veja o histórico de mensagens abaixo).
                            </div>
                        ` : ''}
                    </div>

                    <!-- Painel de Ajuste do Gestor (expansível ao clicar em Aprovar com Ajuste) -->
                    ${ehGestorAprovador ? `
                        <div id="caprv-val-painel-ajuste" style="display:none; flex-direction:column; gap:9px; background:#eff6ff; border:1.5px solid #60a5fa; border-radius:10px; padding:11px 14px;">
                            <div style="display:flex; align-items:center; justify-content:space-between;">
                                <span style="font-size:0.81rem; font-weight:900; color:#1e40af;">✏️ Ajuste do Gestor Comercial (aplicado automaticamente na proposta)</span>
                                <button type="button" onclick="window._caprvValTogglePainelAjuste()" style="background:transparent; border:none; color:#64748b; font-size:0.75rem; font-weight:700; cursor:pointer;">Ocultar</button>
                            </div>

                            ${Number(aprv.solicita_condicao_pagamento) === 1 ? `
                                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                                    <label style="font-size:0.77rem; font-weight:800; color:#1e3a8a;">Condição de Pagamento Aprovada:</label>
                                    <select id="caprv-val-aj-cond" style="height:32px; padding:0 10px; border:1px solid #93c5fd; border-radius:6px; font-size:0.8rem; font-weight:700; color:#0f172a; background:#ffffff; min-width:260px; text-transform:none;">
                                        ${opcoesCondLista.map(op => `<option value="${esc(op)}" ${op === condAjusteIni ? 'selected' : ''}>${esc(op)}</option>`).join('')}
                                        ${(!opcoesCondLista.includes(condAjusteIni) && condAjusteIni) ? `<option value="${esc(condAjusteIni)}" selected>${esc(condAjusteIni)}</option>` : ''}
                                    </select>
                                </div>
                            ` : ''}

                            ${temSolicFreteFobModal ? `
                                <label style="display:inline-flex; align-items:center; gap:8px; font-size:0.8rem; font-weight:800; color:#92400e; background:#fffbeb; border:1px solid #fcd34d; border-radius:7px; padding:7px 11px; cursor:pointer;">
                                    <input type="checkbox" id="caprv-val-aj-fob" ${(aprv.frete_fob_aprovado === undefined || aprv.frete_fob_aprovado === null || Number(aprv.frete_fob_aprovado) === 1 || aprv.coluna === 'Solicitação') ? 'checked' : ''} style="width:16px; height:16px; margin:0;">
                                    <span>🚚 Liberar Frete FOB nesta proposta (${esc((alvoFobModal && alvoFobModal.resumo) || 'Mobilização / Desmobilização')})</span>
                                </label>
                            ` : ''}

                            ${Number(aprv.solicita_desconto) === 1 ? (
                                aprv.escopo_desconto === 'itens' ? `
                                    <div style="display:flex; flex-direction:column; gap:5px;">
                                        <span style="font-size:0.76rem; font-weight:800; color:#1e3a8a;">Defina o Valor Unitário Aprovado para cada item:</span>
                                        ${itensSolic.map((it, idx) => `
                                            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; background:#ffffff; border:1px solid #bfdbfe; border-radius:6px; padding:5px 10px; font-size:0.78rem;">
                                                <span><strong>${Number(it.quantidade || 1)}x ${esc(it.nome)}</strong> <span style="color:#64748b;">(Tabela: R$ ${fmtMoedaVal(it.valor_tabela_unit)} · Pedido: R$ ${fmtMoedaVal(it.valor_solicitado_unit)})</span></span>
                                                <div style="display:inline-flex; align-items:center; gap:5px;">
                                                    <span style="font-weight:700; color:#1e40af;">R$</span>
                                                    <input type="text" id="caprv-val-aj-item-${idx}"
                                                        value="${fmtMoedaVal(it.valor_aprovado_unit ?? it.valor_solicitado_unit ?? it.valor_tabela_unit)}"
                                                        oninput="if(typeof window.aplicarMascaraCentavosInput==='function') window.aplicarMascaraCentavosInput(this);"
                                                        style="width:110px; height:28px; padding:2px 8px; border:1px solid #60a5fa; border-radius:5px; font-weight:800; text-align:right; color:#0f172a; text-transform:none;">
                                                </div>
                                            </div>
                                        `).join('')}
                                    </div>
                                ` : `
                                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                                        <label style="font-size:0.77rem; font-weight:800; color:#1e3a8a;">Desconto Total Aprovado:</label>
                                        <select id="caprv-val-aj-desc-tipo" onchange="window._caprvValRecalcAjusteTotal()"
                                            style="height:31px; padding:0 8px; border:1px solid #93c5fd; border-radius:6px; font-size:0.77rem; font-weight:700; background:#ffffff; text-transform:none;">
                                            <option value="valor" ${descTipoIni === 'valor' ? 'selected' : ''}>Em R$</option>
                                            <option value="pct" ${descTipoIni === 'pct' ? 'selected' : ''}>Em %</option>
                                        </select>
                                        <input type="text" id="caprv-val-aj-desc-val"
                                            value="${descTipoIni === 'pct' ? String(descPctIni) : fmtMoedaVal(descRsIni)}"
                                            oninput="window._caprvValRecalcAjusteTotal()"
                                            style="width:115px; height:31px; padding:2px 8px; border:1px solid #60a5fa; border-radius:6px; font-size:0.8rem; font-weight:800; text-align:right; text-transform:none;">
                                        <span style="font-size:0.79rem; font-weight:800; color:#15803d; margin-left:auto;">
                                            Novo Total Aprovado: <strong id="caprv-val-aj-novo-total">R$ ${fmtMoedaVal(Math.max(0, subtotalTab - descRsIni))}</strong>
                                        </span>
                                    </div>
                                `
                            ) : ''}
                        </div>
                    ` : ''}

                    <!-- Histórico completo de Comentários e Anexos da Proposta -->
                    <div style="display:flex; flex-direction:column; gap:6px;">
                        <span style="font-size:0.78rem; font-weight:800; color:#334155;">
                            <i class="ph ph-chats-circle" style="color:#6d28d9;"></i> Histórico de Comentários da Proposta (${comentarios.length})
                        </span>
                        <div style="max-height:210px; overflow-y:auto; display:flex; flex-direction:column; gap:6px; padding:8px; background:#ffffff; border:1px solid #e2e8f0; border-radius:8px;">
                            ${renderComentariosComAnexosValoresHtml(comentarios)}
                        </div>
                    </div>

                    <!-- Ações do Gestor Comercial -->
                    ${ehGestorAprovador ? `
                        <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; padding:11px 14px; display:flex; flex-direction:column; gap:9px;">
                            <label style="font-size:0.77rem; font-weight:800; color:#0f172a; text-transform:none;">
                                Observação / Pergunta / Motivo da Decisão (gravado nos Comentários da Proposta):
                            </label>
                            <textarea id="caprv-val-obs-gestor" rows="2"
                                placeholder="Opcional ao aprovar · Obrigatório ao enviar pergunta ao Comercial ou reprovar..."
                                style="width:100%; padding:7px 10px; border:1px solid #cbd5e1; border-radius:7px; font-size:0.82rem; resize:vertical; box-sizing:border-box; text-transform:none; font-family:inherit;"></textarea>

                            <div style="display:flex; align-items:center; justify-content:flex-end; gap:8px; flex-wrap:wrap;">
                                <button type="button" onclick="window._caprvValExecutarResposta('perguntar', this)"
                                    style="height:36px; padding:0 13px; background:#fffbeb; color:#b45309; border:1.5px solid #fcd34d; border-radius:8px; font-size:0.78rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
                                    <i class="ph ph-question"></i> Perguntar ao Comercial
                                </button>
                                <button type="button" onclick="window._caprvValExecutarResposta('reprovar', this)"
                                    style="height:36px; padding:0 13px; background:#fef2f2; color:#dc2626; border:1.5px solid #fca5a5; border-radius:8px; font-size:0.78rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
                                    <i class="ph ph-x-circle"></i> Reprovar
                                </button>
                                <button type="button" onclick="window._caprvValExecutarResposta('aprovar_com_ajuste', this)"
                                    style="height:36px; padding:0 14px; background:#0284c7; color:#ffffff; border:none; border-radius:8px; font-size:0.79rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
                                    <i class="ph ph-pencil-simple"></i> Aprovar com Ajuste
                                </button>
                                <button type="button" onclick="window._caprvValExecutarResposta('aprovar', this)"
                                    ${bloqAprovarDiretoPorScore ? 'disabled title="Consulte o Score CreditHub (exigido Nota A ou B) para aprovar condição faturada"' : ''}
                                    style="height:36px; padding:0 15px; background:${bloqAprovarDiretoPorScore ? '#94a3b8' : '#16a34a'}; color:#ffffff; border:none; border-radius:8px; font-size:0.8rem; font-weight:800; cursor:${bloqAprovarDiretoPorScore ? 'not-allowed' : 'pointer'}; display:inline-flex; align-items:center; gap:6px;">
                                    <i class="ph ph-check-circle"></i> Aprovar como Solicitado
                                </button>
                            </div>
                        </div>
                    ` : ''}
                </div>
            `, 960);
        }
    };

    window.renderTelaAprovacaoComercial = async function () {
        return await window._comercialAprovacao.init();
    };
})();
