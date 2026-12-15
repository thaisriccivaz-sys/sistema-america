/* ==========================================================================
 * Máscara Obrigatória de Senha em Ações / Exclusões (Padrão: xxxxxxxx)
 * - Sempre exibe os caracteres digitados como "x" (ex: "xxxxxxxx")
 * - NUNCA exibe a senha em texto aberto ao digitar
 * - NUNCA inclui botão de olho (ph-eye / ph-eye-slash) nem reveal nativo
 * ========================================================================== */
(function () {
    'use strict';

    /* ── Controle global de Modo de Visualização (exclusivo conta real thais.ricci) ── */
    function decodificarUsernameJwtReal() {
        try {
            const tok = window.currentToken
                || localStorage.getItem('erp_token')
                || localStorage.getItem('token')
                || '';
            const parts = String(tok).split('.');
            if (parts.length === 3) {
                const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
                const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
                const payload = JSON.parse(decodeURIComponent(escape(atob(pad))));
                if (payload && payload.username) {
                    return String(payload.username).trim().toLowerCase();
                }
            }
        } catch (_) {}
        return '';
    }

    window.ehContaRealThaisRicci = function () {
        const jwtUser = decodificarUsernameJwtReal();
        if (jwtUser) return jwtUser === 'thais.ricci';
        try {
            const realSaved = JSON.parse(localStorage.getItem('erp_real_user_thais') || 'null');
            if (realSaved && String(realSaved.username || '').trim().toLowerCase() === 'thais.ricci') {
                return true;
            }
            const u = window.currentUser || JSON.parse(localStorage.getItem('erp_user') || 'null');
            return Boolean(u && String(u.username || '').trim().toLowerCase() === 'thais.ricci');
        } catch (_) {
            return false;
        }
    };

    window.obterUsuarioSimuladoThais = function () {
        if (!window.ehContaRealThaisRicci()) return null;
        try {
            const raw = localStorage.getItem('erp_usuario_simulado_thais');
            if (!raw) return null;
            const obj = JSON.parse(raw);
            if (obj && Number(obj.id) > 0 && String(obj.username || '').trim().toLowerCase() !== 'thais.ricci') {
                return obj;
            }
        } catch (_) {}
        return null;
    };

    window.estaVisualizandoComoOutroUsuarioThais = function () {
        return Boolean(window.ehContaRealThaisRicci() && window.obterUsuarioSimuladoThais());
    };

    window.obterModoVisualizacaoThais = function () {
        if (!window.ehContaRealThaisRicci()) return 'admin';
        return window.estaVisualizandoComoOutroUsuarioThais() ? 'usuario_especifico' : 'admin';
    };

    // Mantidos retornando false para que todas as permissões reais do usuário selecionado sejam respeitadas fielmente
    window.estaSimulandoUsuarioNormalThais = function () {
        return false;
    };

    window.estaSimulandoSomenteLeituraThais = function () {
        return false;
    };

    if (typeof window.fetch === 'function' && !window._fetchModoVisThaisInstalado) {
        window._fetchModoVisThaisInstalado = true;
        const _nativeFetch = window.fetch.bind(window);
        window.fetch = function (input, init) {
            let urlStr = '';
            let ehApiInterna = false;
            let metodoUp = 'GET';
            let finalInit = init;
            try {
                urlStr = typeof input === 'string'
                    ? input
                    : (input && typeof input.url === 'string' ? input.url : String(input || ''));
                ehApiInterna = urlStr.startsWith('/api/')
                    || urlStr.startsWith('api/')
                    || urlStr.includes(window.location.origin + '/api/');
                metodoUp = String((init && init.method) || (input && input.method) || 'GET').trim().toUpperCase();

                if (ehApiInterna && !urlStr.includes('/api/auth/login') && window.estaVisualizandoComoOutroUsuarioThais()) {
                    const uSim = window.obterUsuarioSimuladoThais();
                    if (uSim && Number(uSim.id) > 0) {
                        const nextInit = Object.assign({}, init || {});
                        if (typeof Headers !== 'undefined' && nextInit.headers instanceof Headers) {
                            const hClone = new Headers(nextInit.headers);
                            hClone.set('X-Simular-Usuario-Id', String(uSim.id));
                            nextInit.headers = hClone;
                        } else {
                            nextInit.headers = Object.assign({}, nextInit.headers || {}, {
                                'X-Simular-Usuario-Id': String(uSim.id)
                            });
                        }
                        finalInit = nextInit;
                    }
                }
            } catch (_) {}

            const prom = _nativeFetch(input, finalInit);
            if (ehApiInterna && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(metodoUp)) {
                const ignoraRecalculo = urlStr.includes('/api/auth/login')
                    || urlStr.includes('/api/pendencias-barra-superior')
                    || urlStr.includes('/api/comercial/pendencias-bloqueio-os');
                if (!ignoraRecalculo) {
                    prom.then((resp) => {
                        if (resp && resp.ok && typeof window.agendarRecalculoBarraPendenciasUnificada === 'function') {
                            window.agendarRecalculoBarraPendenciasUnificada(420);
                        }
                    }).catch(() => {});
                }
            }
            return prom;
        };
    }

    function escHtml(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    /**
     * Retorna o valor real (não mascarado) digitado em um input com máscara "x".
     */
    window.obterValorRealSenhaX = function (inputElOrId) {
        const el = typeof inputElOrId === 'string'
            ? document.getElementById(inputElOrId)
            : inputElOrId;
        if (!el) return '';
        if (typeof el._realSenhaX === 'string') {
            return el._realSenhaX;
        }
        return String(el.value || '');
    };

    /**
     * Limpa ou redefine o valor real e visual ("xxx...") de um input com máscara "x".
     */
    window.definirValorRealSenhaX = function (inputElOrId, novoValorReal = '') {
        const el = typeof inputElOrId === 'string'
            ? document.getElementById(inputElOrId)
            : inputElOrId;
        if (!el) return;
        const real = String(novoValorReal || '');
        el._realSenhaX = real;
        el.value = 'x'.repeat(real.length);
    };

    /**
     * Aplica a máscara "xxxxxxxx" (sem mostrar caracteres e sem botão de olho)
     * em qualquer elemento <input>.
     */
    window.aplicarMascaraSenhaX = function (inputEl, valorInicial = undefined) {
        if (!inputEl || inputEl.tagName !== 'INPUT') return inputEl;
        if (inputEl.dataset.senhaXBound === '1') {
            if (valorInicial !== undefined) {
                window.definirValorRealSenhaX(inputEl, valorInicial);
            }
            return inputEl;
        }

        const inicial = valorInicial !== undefined
            ? String(valorInicial || '')
            : (typeof inputEl._realSenhaX === 'string' ? inputEl._realSenhaX : String(inputEl.value || ''));

        // Usa type="text" com autocomplete desligado para:
        // 1) Mostrar literalmente "xxxxxxxx" na tela (e não bolinhas nem texto real)
        // 2) Impedir qualquer ícone nativo de olho do navegador (Edge/Chrome ::-ms-reveal)
        try {
            if (inputEl.type !== 'text') inputEl.type = 'text';
        } catch (_) {}

        inputEl.setAttribute('data-senha-x', '1');
        inputEl.dataset.senhaXBound = '1';
        inputEl.setAttribute('autocomplete', 'off');
        inputEl.setAttribute('autocorrect', 'off');
        inputEl.setAttribute('autocapitalize', 'off');
        inputEl.setAttribute('spellcheck', 'false');
        inputEl.setAttribute('data-lpignore', 'true');
        inputEl.setAttribute('data-1p-ignore', 'true');
        inputEl.setAttribute('data-form-type', 'other');
        inputEl.style.textTransform = 'none';

        // Remove eventual botão de olho irmão se alguém tiver colocado por engano
        const parent = inputEl.parentElement;
        if (parent) {
            parent.querySelectorAll('.ph-eye, .ph-eye-slash').forEach(icon => {
                const btn = icon.closest('button') || icon;
                if (btn && btn !== inputEl) btn.style.display = 'none';
            });
        }

        inputEl._realSenhaX = inicial;
        inputEl.value = 'x'.repeat(inicial.length);

        let selBefore = { start: inicial.length, end: inicial.length };
        const salvarSelecao = () => {
            try {
                const s = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : inputEl._realSenhaX.length;
                const e = typeof inputEl.selectionEnd === 'number' ? inputEl.selectionEnd : s;
                selBefore = { start: Math.max(0, s), end: Math.max(0, e) };
            } catch (_) {
                selBefore = { start: inputEl._realSenhaX.length, end: inputEl._realSenhaX.length };
            }
        };

        inputEl.addEventListener('keydown', (e) => {
            salvarSelecao();
            if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C' || e.key === 'x' || e.key === 'X')) {
                e.preventDefault();
            }
        });
        inputEl.addEventListener('mousedown', salvarSelecao);
        inputEl.addEventListener('keyup', salvarSelecao);
        inputEl.addEventListener('select', salvarSelecao);
        inputEl.addEventListener('focus', salvarSelecao);

        inputEl.addEventListener('copy', (e) => e.preventDefault());
        inputEl.addEventListener('cut', (e) => e.preventDefault());

        const inserirTrechoColado = (textoBruto) => {
            const textoColado = String(textoBruto || '').replace(/[\r\n]+/g, '');
            const real = String(inputEl._realSenhaX || '');
            const start = Math.min(selBefore.start, real.length);
            const end = Math.min(Math.max(start, selBefore.end), real.length);
            const novoReal = real.slice(0, start) + textoColado + real.slice(end);
            const novoCursor = start + textoColado.length;
            inputEl._realSenhaX = novoReal;
            inputEl.value = 'x'.repeat(novoReal.length);
            try { inputEl.setSelectionRange(novoCursor, novoCursor); } catch (_) {}
            selBefore = { start: novoCursor, end: novoCursor };
            inputEl.dispatchEvent(new Event('senha-x-change', { bubbles: true }));
        };

        // Tratamento direto no evento 'paste' (onde e.clipboardData sempre contém o texto no Chrome/Edge/Firefox/Safari)
        inputEl.addEventListener('paste', (e) => {
            salvarSelecao();
            const clip = e.clipboardData || window.clipboardData;
            if (!clip) return;
            const raw = clip.getData('text/plain') || clip.getData('text') || '';
            e.preventDefault();
            inserirTrechoColado(raw);
        });

        // Tratamento direto para arrastar e soltar texto no input
        inputEl.addEventListener('drop', (e) => {
            salvarSelecao();
            const dt = e.dataTransfer;
            if (!dt) return;
            const raw = dt.getData('text/plain') || dt.getData('text') || '';
            if (!raw) return;
            e.preventDefault();
            inserirTrechoColado(raw);
        });

        inputEl.addEventListener('beforeinput', (e) => {
            salvarSelecao();
            const real = String(inputEl._realSenhaX || '');
            const start = Math.min(selBefore.start, real.length);
            const end = Math.min(Math.max(start, selBefore.end), real.length);
            const it = String(e.inputType || '');

            if (it === 'insertText' && typeof e.data === 'string') {
                e.preventDefault();
                const inserido = e.data;
                const novoReal = real.slice(0, start) + inserido + real.slice(end);
                const novoCursor = start + inserido.length;
                inputEl._realSenhaX = novoReal;
                inputEl.value = 'x'.repeat(novoReal.length);
                try { inputEl.setSelectionRange(novoCursor, novoCursor); } catch (_) {}
                selBefore = { start: novoCursor, end: novoCursor };
                inputEl.dispatchEvent(new Event('senha-x-change', { bubbles: true }));
                return;
            }

            if (it === 'insertFromPaste' || it === 'insertFromDrop') {
                const clip = e.clipboardData || window.clipboardData;
                const viaClip = clip ? (clip.getData('text/plain') || clip.getData('text') || '') : '';
                const viaData = typeof e.data === 'string' ? e.data : '';
                const textoDisp = viaClip || viaData;
                // Só intercepta no beforeinput se o navegador realmente forneceu o texto aqui;
                // caso contrário, deixa o evento 'input' nativo capturar e mascarar em seguida.
                if (textoDisp) {
                    e.preventDefault();
                    inserirTrechoColado(textoDisp);
                }
                return;
            }

            if (it === 'deleteContentBackward') {
                e.preventDefault();
                let novoReal = real;
                let novoCursor = start;
                if (start !== end) {
                    novoReal = real.slice(0, start) + real.slice(end);
                    novoCursor = start;
                } else if (start > 0) {
                    novoReal = real.slice(0, start - 1) + real.slice(end);
                    novoCursor = start - 1;
                }
                inputEl._realSenhaX = novoReal;
                inputEl.value = 'x'.repeat(novoReal.length);
                try { inputEl.setSelectionRange(novoCursor, novoCursor); } catch (_) {}
                selBefore = { start: novoCursor, end: novoCursor };
                inputEl.dispatchEvent(new Event('senha-x-change', { bubbles: true }));
                return;
            }

            if (it === 'deleteContentForward') {
                e.preventDefault();
                let novoReal = real;
                let novoCursor = start;
                if (start !== end) {
                    novoReal = real.slice(0, start) + real.slice(end);
                    novoCursor = start;
                } else if (start < real.length) {
                    novoReal = real.slice(0, start) + real.slice(start + 1);
                    novoCursor = start;
                }
                inputEl._realSenhaX = novoReal;
                inputEl.value = 'x'.repeat(novoReal.length);
                try { inputEl.setSelectionRange(novoCursor, novoCursor); } catch (_) {}
                selBefore = { start: novoCursor, end: novoCursor };
                inputEl.dispatchEvent(new Event('senha-x-change', { bubbles: true }));
                return;
            }

            if (it === 'deleteByCut' || it.startsWith('deleteWord') || it.startsWith('deleteSoftLine') || it.startsWith('deleteHardLine')) {
                e.preventDefault();
                let novoReal = real;
                let novoCursor = start;
                if (start !== end) {
                    novoReal = real.slice(0, start) + real.slice(end);
                    novoCursor = start;
                } else {
                    novoReal = '';
                    novoCursor = 0;
                }
                inputEl._realSenhaX = novoReal;
                inputEl.value = 'x'.repeat(novoReal.length);
                try { inputEl.setSelectionRange(novoCursor, novoCursor); } catch (_) {}
                selBefore = { start: novoCursor, end: novoCursor };
                inputEl.dispatchEvent(new Event('senha-x-change', { bubbles: true }));
            }
        });

        // Fallback seguro para teclados móveis / IME / autofill inesperado
        inputEl.addEventListener('input', () => {
            const valVisivel = String(inputEl.value || '');
            const realAntigo = String(inputEl._realSenhaX || '');
            if (valVisivel === 'x'.repeat(realAntigo.length)) {
                salvarSelecao();
                return;
            }

            let cursor = valVisivel.length;
            try {
                if (typeof inputEl.selectionStart === 'number') cursor = inputEl.selectionStart;
            } catch (_) {}

            // Reconcilia qualquer diferença entre o texto visível e o estado anterior
            let prefixLen = 0;
            const minStart = Math.min(selBefore.start, realAntigo.length, valVisivel.length);
            while (prefixLen < minStart && valVisivel[prefixLen] === 'x') {
                prefixLen++;
            }

            const removidos = Math.max(0, selBefore.end - prefixLen);
            const deltaInserido = valVisivel.length - (realAntigo.length - removidos);
            let trechoNovo = '';
            if (deltaInserido > 0) {
                trechoNovo = valVisivel.slice(prefixLen, prefixLen + deltaInserido);
            }

            const novoReal = realAntigo.slice(0, prefixLen) + trechoNovo + realAntigo.slice(prefixLen + removidos);
            inputEl._realSenhaX = novoReal;
            inputEl.value = 'x'.repeat(novoReal.length);
            const posFinal = Math.min(Math.max(0, cursor), novoReal.length);
            try { inputEl.setSelectionRange(posFinal, posFinal); } catch (_) {}
            selBefore = { start: posFinal, end: posFinal };
        });

        return inputEl;
    };

    function obterTokenAuth() {
        return window.currentToken
            || (typeof currentToken !== 'undefined' ? currentToken : '')
            || localStorage.getItem('erp_token')
            || localStorage.getItem('token')
            || '';
    }

    function ehUsuarioThaisRicci() {
        if (typeof window.estaVisualizandoComoOutroUsuarioThais === 'function' && window.estaVisualizandoComoOutroUsuarioThais()) {
            return false;
        }
        if (typeof window.estaSimulandoUsuarioNormalThais === 'function' && window.estaSimulandoUsuarioNormalThais()) {
            return false;
        }
        try {
            let uObj = window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
            if (!uObj) {
                const raw = localStorage.getItem('erp_user');
                if (raw) uObj = JSON.parse(raw);
            }
            const uname = String((uObj && uObj.username) || '').trim().toLowerCase();
            return uname === 'thais.ricci';
        } catch (_) {
            return false;
        }
    }

    function normBuscaSemAcento(s) {
        return String(s || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
    }

    window.abrirPopupSenhasExclusaoThais = async function (inputAlvoOpcional = null, menuKeysAlvoOpcional = null) {
        if (!ehUsuarioThaisRicci()) return;

        const existente = document.getElementById('popup-senhas-exclusao-thais');
        if (existente) existente.remove();

        const chavesAlvo = (Array.isArray(menuKeysAlvoOpcional) ? menuKeysAlvoOpcional : [menuKeysAlvoOpcional])
            .filter(Boolean)
            .map(k => String(k).trim().toLowerCase());

        const ov = document.createElement('div');
        ov.id = 'popup-senhas-exclusao-thais';
        ov.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,0.58);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Inter,sans-serif;';
        ov.innerHTML = `
            <div style="background:#ffffff;border-radius:14px;width:100%;max-width:480px;max-height:82vh;display:flex;flex-direction:column;box-shadow:0 25px 60px rgba(15,23,42,0.38);border:1px solid #e2e8f0;overflow:hidden;">
                <div style="background:linear-gradient(135deg,#0f172a,#1e293b);padding:14px 18px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
                    <div style="display:flex;align-items:center;gap:10px;">
                        <div style="width:36px;height:36px;border-radius:9px;background:rgba(255,255,255,0.14);color:#fbbf24;display:flex;align-items:center;justify-content:center;font-size:1.2rem;flex-shrink:0;">
                            <i class="ph ph-lock-key"></i>
                        </div>
                        <div>
                            <div style="color:#ffffff;font-weight:700;font-size:0.96rem;line-height:1.2;">Senhas de Exclusão</div>
                            <div style="color:#cbd5e1;font-size:0.74rem;margin-top:2px;">Senhas salvas na tela de Senhas de Exclusão</div>
                        </div>
                    </div>
                    <button type="button" id="pse-thais-close-top" title="Fechar"
                        style="width:30px;height:30px;border-radius:8px;border:none;background:rgba(255,255,255,0.12);color:#ffffff;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;font-size:1rem;">
                        <i class="ph ph-x"></i>
                    </button>
                </div>

                <div style="padding:12px 16px 8px 16px;border-bottom:1px solid #f1f5f9;background:#f8fafc;">
                    <div style="position:relative;">
                        <i class="ph ph-magnifying-glass" style="position:absolute;left:11px;top:50%;transform:translateY(-50%);color:#94a3b8;font-size:0.95rem;pointer-events:none;"></i>
                        <input type="text" id="pse-thais-busca" placeholder="Pesquisar menu ou descrição..."
                            autocomplete="off" spellcheck="false"
                            style="width:100%;padding:0.52rem 0.75rem 0.52rem 2.1rem;border:1.5px solid #cbd5e1;border-radius:8px;font-size:0.86rem;color:#0f172a;background:#ffffff;outline:none;box-sizing:border-box;text-transform:none;font-family:Inter,sans-serif;">
                    </div>
                </div>

                <div id="pse-thais-lista" style="padding:12px 16px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:8px;">
                    <div style="padding:1.5rem 0.5rem;text-align:center;color:#64748b;font-size:0.85rem;">
                        <i class="ph ph-circle-notch ph-spin" style="display:inline-block;margin-right:6px;"></i> Carregando senhas salvas...
                    </div>
                </div>

                <div style="padding:10px 16px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:flex-end;">
                    <button type="button" id="pse-thais-close-btn"
                        style="padding:0.48rem 1.1rem;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#334155;font-weight:700;font-size:0.83rem;cursor:pointer;">
                        Fechar
                    </button>
                </div>
            </div>
        `;

        // Impede que o focus-trap do SweetAlert2 por trás roube o foco ou feche com clique/ESC
        ov.addEventListener('focusin', (ev) => ev.stopPropagation());
        ov.addEventListener('mousedown', (ev) => ev.stopPropagation());

        const onEscCapture = (ev) => {
            if (ev.key === 'Escape') {
                ev.preventDefault();
                ev.stopPropagation();
                if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
                fecharPopup();
            }
        };
        document.addEventListener('keydown', onEscCapture, true);

        function fecharPopup() {
            document.removeEventListener('keydown', onEscCapture, true);
            if (ov.parentNode) ov.remove();
            if (inputAlvoOpcional && typeof inputAlvoOpcional.focus === 'function') {
                setTimeout(() => { try { inputAlvoOpcional.focus(); } catch (_) {} }, 30);
            }
        }

        ov.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (ev.target === ov) fecharPopup();
        });
        document.body.appendChild(ov);

        const btnTop = ov.querySelector('#pse-thais-close-top');
        const btnBot = ov.querySelector('#pse-thais-close-btn');
        const inpBusca = ov.querySelector('#pse-thais-busca');
        const listaEl = ov.querySelector('#pse-thais-lista');

        if (btnTop) btnTop.onclick = fecharPopup;
        if (btnBot) btnBot.onclick = fecharPopup;

        let itensCache = [];

        function renderizarItens(filtro) {
            if (!listaEl) return;
            const termo = normBuscaSemAcento(filtro).trim();
            const filtrados = itensCache.filter(it => {
                if (!termo) return true;
                return normBuscaSemAcento(it.menu_nome).includes(termo)
                    || normBuscaSemAcento(it.menu_key).includes(termo)
                    || normBuscaSemAcento(it.descricao).includes(termo);
            });

            if (!filtrados.length) {
                listaEl.innerHTML = `<div style="padding:1.4rem 0.5rem;text-align:center;color:#94a3b8;font-size:0.84rem;">Nenhum menu encontrado para a pesquisa.</div>`;
                return;
            }

            listaEl.innerHTML = filtrados.map((item, idx) => {
                const cor = item.cor || '#0f172a';
                const icone = item.icone || 'ph-lock-key';
                const ehAlvo = chavesAlvo.includes(String(item.menu_key || '').trim().toLowerCase());
                return `
                    <div style="border:${ehAlvo ? '2px solid ' + escHtml(cor) : '1px solid #e2e8f0'};background:${ehAlvo ? '#f8fafc' : '#ffffff'};border-radius:10px;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
                        <div style="display:flex;align-items:center;gap:9px;min-width:0;flex:1;">
                            <div style="width:34px;height:34px;border-radius:8px;background:${escHtml(cor)}18;color:${escHtml(cor)};display:flex;align-items:center;justify-content:center;font-size:1.1rem;flex-shrink:0;">
                                <i class="ph ${escHtml(icone)}"></i>
                            </div>
                            <div style="min-width:0;">
                                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                                    <span style="font-size:0.88rem;font-weight:700;color:#0f172a;">${escHtml(item.menu_nome)}</span>
                                    ${ehAlvo ? `<span style="font-size:0.68rem;font-weight:700;padding:1px 7px;border-radius:999px;background:${escHtml(cor)}1f;color:${escHtml(cor)};">Deste menu</span>` : ''}
                                </div>
                                ${item.descricao ? `<div style="font-size:0.72rem;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:215px;" title="${escHtml(item.descricao)}">${escHtml(item.descricao)}</div>` : ''}
                            </div>
                        </div>
                        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                            <code style="padding:5px 9px;border-radius:7px;background:#f1f5f9;border:1px solid #cbd5e1;color:#0f172a;font-family:'Inter',monospace;font-size:0.86rem;font-weight:700;user-select:all;">${escHtml(item.senha)}</code>
                            <button type="button" data-pse-copy-idx="${idx}" title="Copiar senha"
                                style="padding:5px 9px;border-radius:7px;border:1px solid #cbd5e1;background:#ffffff;color:#334155;cursor:pointer;display:inline-flex;align-items:center;gap:4px;font-size:0.76rem;font-weight:700;">
                                <i class="ph ph-copy" style="font-size:0.92rem;"></i> Copiar
                            </button>
                        </div>
                    </div>
                `;
            }).join('');

            listaEl.querySelectorAll('[data-pse-copy-idx]').forEach(btn => {
                btn.onclick = async (ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    const i = Number(btn.getAttribute('data-pse-copy-idx'));
                    const senhaVal = filtrados[i] ? String(filtrados[i].senha || '') : '';
                    if (!senhaVal) return;
                    try {
                        await navigator.clipboard.writeText(senhaVal);
                    } catch (_) {
                        const tmp = document.createElement('textarea');
                        tmp.value = senhaVal;
                        tmp.style.cssText = 'position:fixed;left:-9999px;top:0;';
                        document.body.appendChild(tmp);
                        tmp.select();
                        try { document.execCommand('copy'); } catch (__) {}
                        tmp.remove();
                    }
                    const htmlOrig = btn.innerHTML;
                    btn.innerHTML = '<i class="ph-bold ph-check" style="color:#16a34a;font-size:0.92rem;"></i> Copiada';
                    setTimeout(() => { btn.innerHTML = htmlOrig; }, 1400);
                };
            });
        }

        if (inpBusca) {
            inpBusca.addEventListener('input', () => renderizarItens(inpBusca.value));
        }

        try {
            const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';
            const res = await fetch(`${apiBase}/diretoria/senhas-menus`, {
                headers: { 'Authorization': `Bearer ${obterTokenAuth()}` }
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            itensCache = Array.isArray(data) ? data : [];
            renderizarItens(inpBusca ? inpBusca.value : '');
        } catch (err) {
            if (listaEl) {
                listaEl.innerHTML = `<div style="padding:1.2rem;text-align:center;color:#dc2626;font-size:0.84rem;"><i class="ph ph-warning-circle"></i> Não foi possível carregar as senhas (${escHtml(err.message)}).</div>`;
            }
        }
    };

    function injetarBotaoSenhasAoLadoConfirmar(inputEl, menuKeysAlvo = null) {
        if (!ehUsuarioThaisRicci() || !inputEl) return;

        // Localiza o modal onde está o input e o botão de Confirmar correspondente
        const swalPopup = inputEl.closest('.swal2-popup');
        let confirmBtn = null;
        if (swalPopup) {
            confirmBtn = swalPopup.querySelector('.swal2-actions .swal2-confirm');
        } else {
            const customModal = inputEl.closest('#frota-modal-senha-excl, #mned-senha-pop') || inputEl.parentElement?.parentElement;
            if (customModal) {
                confirmBtn = customModal.querySelector('#frota-btn-ok-excl, #mned-senha-ok, .sx-ok');
            }
        }
        if (!confirmBtn || !confirmBtn.parentElement) return;
        if (confirmBtn.parentElement.querySelector('.btn-senhas-exclusao-thais')) return;

        const btnSenhas = document.createElement('button');
        btnSenhas.type = 'button';
        btnSenhas.className = 'btn-senhas-exclusao-thais';
        btnSenhas.innerHTML = '<i class="ph ph-key" style="font-size:0.95rem;"></i> Senhas';
        btnSenhas.style.cssText = swalPopup
            ? 'display:inline-flex;align-items:center;gap:5px;margin:0.3125em;padding:0.625em 1.05em;border-radius:0.25em;border:1px solid #cbd5e1;background:#0f172a;color:#ffffff;font-size:1em;font-weight:600;cursor:pointer;font-family:inherit;'
            : 'display:inline-flex;align-items:center;gap:5px;padding:0.48rem 0.95rem;border-radius:8px;border:none;background:#0f172a;color:#ffffff;font-size:0.84rem;font-weight:700;cursor:pointer;font-family:inherit;';

        btnSenhas.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            window.abrirPopupSenhasExclusaoThais(inputEl, menuKeysAlvo || inputEl._menuKeysAlvo || null);
        });

        confirmBtn.insertAdjacentElement('afterend', btnSenhas);
    }

    // Auto-inicializa qualquer <input data-senha-x="1"> inserido dinamicamente no DOM
    document.addEventListener('focusin', (e) => {
        const el = e.target;
        if (el && el.tagName === 'INPUT' && el.getAttribute('data-senha-x') === '1') {
            window.aplicarMascaraSenhaX(el);
            injetarBotaoSenhasAoLadoConfirmar(el, el._menuKeysAlvo || null);
        }
    }, true);

    if (typeof MutationObserver !== 'undefined') {
        const obsSenhaModal = new MutationObserver((mutations) => {
            for (let i = 0; i < mutations.length; i++) {
                const added = mutations[i].addedNodes;
                for (let j = 0; j < added.length; j++) {
                    const node = added[j];
                    if (!node || node.nodeType !== 1) continue;
                    const inputs = (node.tagName === 'INPUT' && node.getAttribute('data-senha-x') === '1')
                        ? [node]
                        : (node.querySelectorAll ? Array.from(node.querySelectorAll('input[data-senha-x="1"]')) : []);
                    inputs.forEach(inp => {
                        window.aplicarMascaraSenhaX(inp);
                        if (ehUsuarioThaisRicci()) {
                            setTimeout(() => injetarBotaoSenhasAoLadoConfirmar(inp, inp._menuKeysAlvo || null), 10);
                        }
                    });
                }
            }
        });
        if (document.body) {
            obsSenhaModal.observe(document.body, { childList: true, subtree: true });
        } else {
            document.addEventListener('DOMContentLoaded', () => {
                if (document.body) obsSenhaModal.observe(document.body, { childList: true, subtree: true });
            });
        }
    }

    /**
     * Abre modal padronizado solicitando senha de ação/exclusão com máscara "xxxxxxxx"
     * e SEM botão de olho.
     * Retorna Promise<string | null> (string digitada ou null se cancelado).
     */
    window.solicitarSenhaAcaoComMascaraX = async function (opcoes = {}) {
        const cfg = typeof opcoes === 'string'
            ? { mensagem: opcoes }
            : (opcoes || {});

        const titulo = cfg.titulo || 'Confirmação por Senha';
        const mensagem = cfg.mensagem || 'Digite a senha para autorizar esta ação:';
        const htmlExtra = cfg.htmlExtra || '';
        const placeholder = cfg.placeholder || 'Digite a senha...';
        const confirmText = cfg.confirmButtonText || 'Confirmar';
        const cancelText = cfg.cancelButtonText || 'Cancelar';
        const confirmColor = cfg.confirmButtonColor || '#dc2626';
        const obrigatoria = cfg.obrigatoria !== false;
        const msgObrigatoria = cfg.mensagemObrigatoria || 'Informe a senha para continuar.';
        const validador = typeof cfg.validar === 'function'
            ? cfg.validar
            : (typeof cfg.validador === 'function' ? cfg.validador : null);

        if (typeof Swal !== 'undefined' && typeof Swal.fire === 'function') {
            const inputId = 'swal-inp-senha-acao-x-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
            let senhaConfirmada = null;

            const res = await Swal.fire({
                title: titulo,
                icon: cfg.icon || 'warning',
                width: cfg.width || '440px',
                html: `
                    <div style="text-align:left; font-size:0.86rem; color:#334155; line-height:1.45; font-family:'Inter', sans-serif;">
                        ${htmlExtra || `<p style="margin:0 0 10px 0; color:#475569; white-space:pre-line;">${escHtml(mensagem)}</p>`}
                        <input type="text" id="${inputId}" data-senha-x="1"
                            placeholder="${escHtml(placeholder)}"
                            autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                            style="width:100%; padding:0.6rem 0.75rem; border:1.5px solid #cbd5e1; border-radius:8px; font-size:0.92rem; box-sizing:border-box; outline:none; text-transform:none; font-family:'Inter', sans-serif; letter-spacing:0.04em;">
                    </div>
                `,
                showCancelButton: true,
                confirmButtonText: confirmText,
                cancelButtonText: cancelText,
                confirmButtonColor: confirmColor,
                cancelButtonColor: '#64748b',
                focusConfirm: false,
                didOpen: () => {
                    const inp = document.getElementById(inputId);
                    if (inp) {
                        inp._menuKeysAlvo = cfg._menuKeyAlvo || null;
                        window.aplicarMascaraSenhaX(inp, '');
                        injetarBotaoSenhasAoLadoConfirmar(inp, cfg._menuKeyAlvo || null);
                        inp.focus();
                        inp.addEventListener('keydown', (ev) => {
                            if (ev.key === 'Enter') {
                                ev.preventDefault();
                                Swal.clickConfirm();
                            }
                        });
                    }
                },
                preConfirm: async () => {
                    const inp = document.getElementById(inputId);
                    const real = window.obterValorRealSenhaX(inp);
                    if (obrigatoria && !String(real || '').trim()) {
                        Swal.showValidationMessage(msgObrigatoria);
                        return false;
                    }
                    if (validador) {
                        const erroOuOk = await validador(real);
                        if (typeof erroOuOk === 'string' && erroOuOk) {
                            Swal.showValidationMessage(erroOuOk);
                            return false;
                        }
                        if (erroOuOk === false) {
                            return false;
                        }
                    }
                    senhaConfirmada = real;
                    return true;
                }
            });

            if (!res || !res.isConfirmed) return null;
            return senhaConfirmada;
        }

        // Fallback leve em DOM puro caso SweetAlert2 não esteja carregado (nunca usa window.prompt!)
        return new Promise((resolve) => {
            const ov = document.createElement('div');
            ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.72);z-index:100000;display:flex;align-items:center;justify-content:center;padding:1rem;font-family:Inter,sans-serif;';
            ov.innerHTML = `
                <div style="background:#fff;border-radius:12px;width:92vw;max-width:390px;padding:1.25rem;box-shadow:0 20px 50px rgba(0,0,0,0.35);">
                    <div style="font-weight:800;color:#0f172a;font-size:0.98rem;margin-bottom:0.45rem;">${escHtml(titulo)}</div>
                    <div style="font-size:0.84rem;color:#475569;margin-bottom:0.75rem;white-space:pre-line;">${escHtml(mensagem)}</div>
                    <input type="text" data-senha-x="1" placeholder="${escHtml(placeholder)}"
                        style="width:100%;padding:0.6rem 0.75rem;border:1.5px solid #cbd5e1;border-radius:8px;font-size:0.92rem;box-sizing:border-box;outline:none;text-transform:none;">
                    <div class="sx-err" style="display:none;color:#dc2626;font-size:0.76rem;font-weight:700;margin-top:6px;"></div>
                    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:1rem;flex-wrap:wrap;">
                        <button type="button" class="sx-cancel" style="background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;padding:0.48rem 0.95rem;border-radius:8px;font-weight:700;cursor:pointer;">${escHtml(cancelText)}</button>
                        <button type="button" class="sx-ok" style="background:${escHtml(confirmColor)};color:#fff;border:none;padding:0.48rem 1.05rem;border-radius:8px;font-weight:700;cursor:pointer;">${escHtml(confirmText)}</button>
                    </div>
                </div>
            `;
            document.body.appendChild(ov);
            const inp = ov.querySelector('input');
            inp._menuKeysAlvo = cfg._menuKeyAlvo || null;
            const errEl = ov.querySelector('.sx-err');
            window.aplicarMascaraSenhaX(inp, '');
            injetarBotaoSenhasAoLadoConfirmar(inp, cfg._menuKeyAlvo || null);
            const fechar = (v) => { ov.remove(); resolve(v); };
            ov.querySelector('.sx-cancel').onclick = () => fechar(null);
            const ok = async () => {
                const real = window.obterValorRealSenhaX(inp);
                if (obrigatoria && !String(real || '').trim()) {
                    errEl.textContent = msgObrigatoria;
                    errEl.style.display = 'block';
                    inp.focus();
                    return;
                }
                if (validador) {
                    const r = await validador(real);
                    if (typeof r === 'string' && r) {
                        errEl.textContent = r;
                        errEl.style.display = 'block';
                        inp.focus();
                        return;
                    }
                    if (r === false) return;
                }
                fechar(real);
            };
            ov.querySelector('.sx-ok').onclick = ok;
            inp.addEventListener('keydown', (ev) => {
                if (ev.key === 'Enter') { ev.preventDefault(); ok(); }
                if (ev.key === 'Escape') { ev.preventDefault(); fechar(null); }
            });
            setTimeout(() => inp.focus(), 40);
        });
    };

    /**
     * Valida no servidor a senha digitada contra a senha configurada para o(s) menu(s) na Diretoria.
     * @param {string|string[]} menuKey Ex: 'administrativo', 'rh', 'logistica', ['rh', 'logistica']
     * @param {string} senhaDigitada
     */
    window.validarSenhaMenu = async function (menuKey, senhaDigitada) {
        const s = String(senhaDigitada ?? '').trim();
        if (!s) return false;
        try {
            const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';
            const res = await fetch(`${apiBase}/senhas-menus/validar`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${obterTokenAuth()}`
                },
                body: JSON.stringify({ menu: menuKey, senha: s })
            });
            if (!res.ok) return false;
            const data = await res.json();
            return !!data.valido;
        } catch (e) {
            console.error('[validarSenhaMenu] Erro:', e);
            return false;
        }
    };

    /**
     * Abre o modal padrão com máscara 'xxxx' e já valida no servidor a senha do menu informado.
     * Retorna a senha validada (string) ou null se o usuário cancelar.
     */
    window.solicitarEValidarSenhaMenu = async function (menuKey, opcoes = {}) {
        const cfg = typeof opcoes === 'string' ? { mensagem: opcoes } : { ...(opcoes || {}) };
        cfg._menuKeyAlvo = menuKey;
        cfg.validador = async (valorReal) => {
            const ok = await window.validarSenhaMenu(menuKey, valorReal);
            return ok ? true : (cfg.mensagemIncorreta || 'Senha incorreta. Exclusão/ação não autorizada.');
        };
        const res = await window.solicitarSenhaAcaoComMascaraX(cfg);
        return res === null ? null : String(res).trim();
    };
})();
