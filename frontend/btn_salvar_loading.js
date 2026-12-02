/* ==========================================================================
 * Utilitário Global — Ícone Girando em Botões de Salvar / Anexar / Atualizar
 * - Exibe spinner girando (ph-circle-notch ph-spin) enquanto salva até concluir
 * - Compatível com <button>, <label> (com <input type="file"> interno) e <a>
 * - Também intercepta automaticamente cliques em botões de Salvar seguidos de
 *   requisições mutantes (POST / PUT / PATCH) na API caso a tela não tenha
 *   chamado window.ativarLoadingBotao manualmente.
 * ========================================================================== */
(function () {
    'use strict';

    // 1. Injeta CSS global garantindo rotação real em inline-block + botões desabilitados
    function injetarCssGlobalSpinner() {
        if (typeof document === 'undefined' || document.getElementById('erp-btn-salvar-loading-css')) return;
        const st = document.createElement('style');
        st.id = 'erp-btn-salvar-loading-css';
        st.textContent = `
            @keyframes erpBtnSpin {
                from { transform: rotate(0deg); }
                to   { transform: rotate(360deg); }
            }
            .ph-spin,
            .erp-btn-spinner,
            button:disabled i.ph-spinner,
            button:disabled i.ph-circle-notch,
            button:disabled i.ph-spinner-gap,
            .swal2-confirm.swal2-loading i {
                display: inline-block !important;
                animation: erpBtnSpin 0.85s linear infinite !important;
            }
            .erp-btn-loading-active {
                cursor: wait !important;
                pointer-events: none !important;
                opacity: 0.88 !important;
            }
            .erp-btn-loading-indicator {
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                gap: 6px !important;
                white-space: nowrap !important;
            }
        `;
        (document.head || document.documentElement).appendChild(st);
    }

    if (typeof document !== 'undefined') {
        if (document.head) injetarCssGlobalSpinner();
        else document.addEventListener('DOMContentLoaded', injetarCssGlobalSpinner, { once: true });
    }

    function resolverElementoBotao(elOrId) {
        if (!elOrId) return null;
        if (typeof elOrId === 'string') {
            return typeof document !== 'undefined' ? document.getElementById(elOrId) : null;
        }
        return elOrId;
    }

    function escTexto(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    /**
     * Ativa o estado "Salvando..." com ícone girando em qualquer <button> ou <label>,
     * preservando inputs internos (ex: <input type="file">) sem destruí-los do DOM.
     */
    window.ativarLoadingBotao = function (btnOrId, textoSalvando = 'Salvando...') {
        injetarCssGlobalSpinner();
        const el = resolverElementoBotao(btnOrId);
        if (!el || !el.nodeType) return el;

        // Se já estiver ativo, apenas atualiza o texto exibido
        if (el.dataset && el.dataset.erpBtnLoading === '1') {
            const txtSpan = el.querySelector('.erp-btn-loading-text');
            if (txtSpan && textoSalvando !== null && textoSalvando !== undefined) {
                txtSpan.textContent = String(textoSalvando);
            }
            return el;
        }

        // Preserva estado anterior para restauração exata
        const hiddenOrigNodes = [];
        const childNodes = Array.from(el.childNodes);
        childNodes.forEach((node) => {
            if (node.nodeType === 1) {
                // Elemento HTML: se for <input type="file"> escondido, mantém intacto
                const isHiddenInput = node.tagName === 'INPUT' && (node.type === 'file' || node.type === 'hidden');
                if (!isHiddenInput) {
                    hiddenOrigNodes.push({ node, prevDisplay: node.style.display });
                    node.style.display = 'none';
                }
            } else if (node.nodeType === 3 && node.nodeValue && node.nodeValue.trim() !== '') {
                // Nó de texto: guarda texto original e esvazia temporariamente
                hiddenOrigNodes.push({ node, prevText: node.nodeValue });
                node.nodeValue = '';
            }
        });

        const rectWidth = (typeof el.getBoundingClientRect === 'function') ? el.getBoundingClientRect().width : 0;
        el._erpBtnLoadingState = {
            hiddenOrigNodes,
            prevDisabled: 'disabled' in el ? el.disabled : undefined,
            prevPointerEvents: el.style.pointerEvents,
            prevOpacity: el.style.opacity,
            prevMinWidth: el.style.minWidth,
            prevAriaBusy: el.getAttribute('aria-busy')
        };

        if (rectWidth > 0 && !el.style.minWidth) {
            el.style.minWidth = Math.ceil(rectWidth) + 'px';
        }

        const indicator = document.createElement('span');
        indicator.className = 'erp-btn-loading-indicator';
        const labelHtml = (textoSalvando !== null && textoSalvando !== '')
            ? `<span class="erp-btn-loading-text">${escTexto(textoSalvando)}</span>`
            : '';
        indicator.innerHTML = `<i class="ph-bold ph-circle-notch ph-spin erp-btn-spinner"></i>${labelHtml}`;
        el.appendChild(indicator);

        el.dataset.erpBtnLoading = '1';
        el.classList.add('erp-btn-loading-active');
        el.setAttribute('aria-busy', 'true');
        if ('disabled' in el && el.tagName === 'BUTTON') {
            el.disabled = true;
        }

        return el;
    };

    /**
     * Restaura o botão/label ao seu estado visual e funcional original após concluir o salvamento.
     */
    window.restaurarLoadingBotao = function (btnOrId) {
        const el = resolverElementoBotao(btnOrId);
        if (!el || !el.dataset || el.dataset.erpBtnLoading !== '1') return el;

        const indicator = el.querySelector(':scope > .erp-btn-loading-indicator') || el.querySelector('.erp-btn-loading-indicator');
        if (indicator && indicator.parentNode === el) {
            el.removeChild(indicator);
        }

        const st = el._erpBtnLoadingState;
        if (st) {
            (st.hiddenOrigNodes || []).forEach((item) => {
                if ('prevDisplay' in item && item.node && item.node.style) {
                    item.node.style.display = item.prevDisplay;
                } else if ('prevText' in item && item.node) {
                    item.node.nodeValue = item.prevText;
                }
            });
            if (st.prevDisabled !== undefined && el.tagName === 'BUTTON') {
                el.disabled = st.prevDisabled;
            }
            el.style.pointerEvents = st.prevPointerEvents || '';
            el.style.opacity = st.prevOpacity || '';
            el.style.minWidth = st.prevMinWidth || '';
            if (st.prevAriaBusy === null || st.prevAriaBusy === undefined) {
                el.removeAttribute('aria-busy');
            } else {
                el.setAttribute('aria-busy', st.prevAriaBusy);
            }
            delete el._erpBtnLoadingState;
        } else {
            if (el.tagName === 'BUTTON') el.disabled = false;
            el.style.pointerEvents = '';
            el.style.opacity = '';
            el.removeAttribute('aria-busy');
        }

        delete el.dataset.erpBtnLoading;
        el.classList.remove('erp-btn-loading-active');
        return el;
    };

    /**
     * Helper assíncrono que ativa o spinner antes da função e garante a restauração no finally.
     */
    window.executarComLoadingBotao = async function (btnOrId, textoSalvando, asyncFn) {
        if (typeof textoSalvando === 'function') {
            asyncFn = textoSalvando;
            textoSalvando = 'Salvando...';
        }
        const el = resolverElementoBotao(btnOrId);
        if (el) window.ativarLoadingBotao(el, textoSalvando);
        try {
            return await asyncFn();
        } finally {
            if (el) window.restaurarLoadingBotao(el);
        }
    };

    // 2. Interceptação automática para botões de Salvar que disparam POST/PUT/PATCH na API
    function ehBotaoDeSalvarAutomatico(btn) {
        if (!btn || btn.nodeType !== 1) return false;
        if (btn.dataset && btn.dataset.noAutoLoading === '1') return false;
        if (btn.dataset && btn.dataset.btnSalvar === '1') return true;

        const txt = String(btn.textContent || '').replace(/\s+/g, ' ').trim();
        if (!txt || txt.length > 48) return false;

        // Ignora botões de cancelar, excluir, fechar, filtrar, exportar, imprimir, copiar ou visualizar
        if (/\b(cancelar|fechar|voltar|excluir|remover|apagar|filtrar|buscar|pesquisar|limpar|exportar|imprimir|copiar|ver\b|visualizar|baixar|download)\b/i.test(txt)) {
            return false;
        }

        // Botões claramente de salvamento/gravação
        if (/^(salvar|gravar|cadastrar|confirmar salvamento|salvar\s+\w+)/i.test(txt)) {
            return true;
        }
        if (btn.type === 'submit' && /\b(salvar|gravar|cadastrar|atualizar|confirmar|enviar)\b/i.test(txt)) {
            return true;
        }
        return false;
    }

    let _candidatoCliqueSalvar = null;

    if (typeof document !== 'undefined') {
        document.addEventListener('click', function (e) {
            if (!e.target || typeof e.target.closest !== 'function') return;
            const btn = e.target.closest('button, [data-btn-salvar="1"]');
            if (btn && !btn.disabled && ehBotaoDeSalvarAutomatico(btn)) {
                _candidatoCliqueSalvar = { btn, ts: Date.now() };
            }
        }, true);

        document.addEventListener('submit', function (e) {
            const submitter = e.submitter || (e.target && e.target.querySelector && e.target.querySelector('button[type="submit"]'));
            if (submitter && !submitter.disabled && ehBotaoDeSalvarAutomatico(submitter)) {
                _candidatoCliqueSalvar = { btn: submitter, ts: Date.now() };
            }
        }, true);
    }

    if (typeof window !== 'undefined' && typeof window.fetch === 'function' && !window.fetch._erpBtnLoadingWrapped) {
        const origFetch = window.fetch.bind(window);
        const wrappedFetch = function (input, init) {
            const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
            const isMutating = (method === 'POST' || method === 'PUT' || method === 'PATCH');

            let trackedBtn = null;
            if (isMutating && _candidatoCliqueSalvar && (Date.now() - _candidatoCliqueSalvar.ts) <= 250) {
                const cand = _candidatoCliqueSalvar.btn;
                if (cand && cand.isConnected && (!cand.dataset || cand.dataset.erpBtnLoading !== '1') && !cand.disabled) {
                    trackedBtn = cand;
                    trackedBtn._erpAutoFetchCount = (trackedBtn._erpAutoFetchCount || 0) + 1;
                    window.ativarLoadingBotao(trackedBtn, 'Salvando...');
                }
            }

            const p = origFetch(input, init);
            if (!trackedBtn) return p;

            const finalizar = () => {
                trackedBtn._erpAutoFetchCount = Math.max(0, (trackedBtn._erpAutoFetchCount || 1) - 1);
                if (trackedBtn._erpAutoFetchCount === 0) {
                    window.restaurarLoadingBotao(trackedBtn);
                }
            };
            p.then(finalizar, finalizar);
            return p;
        };
        wrappedFetch._erpBtnLoadingWrapped = true;
        window.fetch = wrappedFetch;
    }
})();
