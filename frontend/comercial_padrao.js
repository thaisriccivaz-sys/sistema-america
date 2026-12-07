// frontend/comercial_padrao.js
// Comercial → Padrão: Textos Prontos por Pastas, Mídias (Imagens e PDFs) por Pastas,
// Upload Múltiplo / Drag & Drop / Ctrl+C + Ctrl+V e Vínculo Bidirecional Texto ↔ Mídia.

(function () {
    'use strict';

    const state = {
        pastas: [],
        textos: [],
        midias: [],
        abaAtiva: 'textos', // 'textos' | 'midias'
        pastaTextoSelecionada: 'todas', // 'todas' | 'sem_pasta' | number
        pastaMidiaSelecionada: 'todas', // 'todas' | 'sem_pasta' | number
        buscaPastaTexto: '',
        buscaPastaMidia: '',
        buscaTexto: '',
        buscaMidia: '',
        filtroTipoMidia: 'todos', // 'todos' | 'imagem' | 'pdf'
        carregando: false,
        enviandoMidias: false,
        modalTextoAberto: false,
        modalTextoIdAtual: null,
        modalTextoMidiasSel: new Set(),
        modalTextoRascunhoUploadIds: new Set(),
        mostrarVincBibliotecaNoTexto: false,
        modalVincMidiasTextoId: null,
        podeEditarServidor: null,
        blobUrlsCache: {}
    };

    function ehMidiaBiblioteca(m) {
        return Boolean(m && m.escopo !== 'texto' && !m.exclusivo_texto_id);
    }

    function usuarioPodeEditarPadrao() {
        if (window.isTopAdmin) return true;
        if (typeof state.podeEditarServidor === 'boolean') return state.podeEditarServidor;
        if (window.comercialPadraoPerms && typeof window.comercialPadraoPerms.podeEditar === 'boolean') {
            return window.comercialPadraoPerms.podeEditar;
        }
        const perms = window.activeUserPerms || {};
        return !!(perms['comercial-padrao-edicao'] || perms['comercial-padrao']);
    }

    function getApiBase() {
        return (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';
    }

    function getToken() {
        return window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
    }

    function normBusca(str) {
        return String(str || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();
    }

    function escHtml(str) {
        if (typeof window.escaparHtmlNomeArquivo === 'function') {
            return window.escaparHtmlNomeArquivo(str);
        }
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normNomeArq(str, fallback = 'Arquivo') {
        if (typeof window.normalizarNomeArquivoExibicao === 'function') {
            return window.normalizarNomeArquivoExibicao(str, fallback);
        }
        return String(str || fallback).trim() || fallback;
    }

    function escJsAttr(str) {
        if (typeof window.escaparJsEmAtributoHtml === 'function') {
            return window.escaparJsEmAtributoHtml(str);
        }
        return escHtml(String(str ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
    }

    function formatarBytes(bytes) {
        const b = Number(bytes) || 0;
        if (b <= 0) return '';
        if (b < 1024) return b + ' B';
        if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
        return (b / (1024 * 1024)).toFixed(1) + ' MB';
    }

    function montarUrlMidia(midia, modo) {
        const apiBase = getApiBase();
        const tok = encodeURIComponent(getToken());
        const sufixo = modo === 'download' ? 'download' : 'arquivo';
        return `${apiBase}/comercial-padrao/midias/${midia.id}/${sufixo}?token=${tok}`;
    }

    function mostrarToastPadrao(mensagem, tipo = 'success') {
        const corBg = tipo === 'error' ? '#dc2626' : (tipo === 'info' ? '#7048e8' : '#16a34a');
        const icone = tipo === 'error' ? 'ph-warning-circle' : (tipo === 'info' ? 'ph-circle-notch ph-spin' : 'ph-check-circle');
        const el = document.createElement('div');
        el.style.cssText = `position:fixed;bottom:26px;right:26px;background:${corBg};color:#fff;padding:10px 18px;border-radius:10px;font-weight:600;font-size:0.86rem;z-index:100050;box-shadow:0 10px 25px rgba(15,23,42,0.25);display:inline-flex;align-items:center;gap:8px;font-family:'Inter',sans-serif;`;
        el.innerHTML = `<i class="ph-bold ${icone}" style="font-size:1.05rem;"></i><span>${escHtml(mensagem)}</span>`;
        document.body.appendChild(el);
        setTimeout(() => {
            el.style.opacity = '0';
            el.style.transition = 'opacity 0.25s ease';
            setTimeout(() => el.remove(), 260);
        }, 2400);
        return el;
    }

    function injetarEstilosPadrao() {
        if (document.getElementById('comercial-padrao-styles')) return;
        const st = document.createElement('style');
        st.id = 'comercial-padrao-styles';
        st.textContent = `
            #view-comercial-padrao input,
            #view-comercial-padrao textarea,
            #view-comercial-padrao select,
            .cp-modal-overlay input,
            .cp-modal-overlay textarea,
            .cp-modal-overlay select {
                text-transform: none !important;
                font-family: 'Inter', sans-serif;
            }
            .cp-shell-grid-dual {
                display: grid;
                grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
                gap: 1.15rem;
                align-items: start;
            }
            @media (max-width: 1200px) {
                .cp-shell-grid-dual {
                    grid-template-columns: 1fr;
                }
            }
            .cp-section-layout {
                display: grid;
                grid-template-columns: 235px minmax(0, 1fr);
                gap: 1rem;
                align-items: start;
            }
            .cp-shell-grid-dual .cp-section-layout {
                grid-template-columns: 195px minmax(0, 1fr);
            }
            @media (max-width: 860px) {
                .cp-section-layout,
                .cp-shell-grid-dual .cp-section-layout {
                    grid-template-columns: 1fr;
                }
            }
            .cp-folder-item {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 6px;
                padding: 7px 10px;
                border-radius: 8px;
                cursor: pointer;
                font-size: 0.82rem;
                font-weight: 500;
                color: #334155;
                transition: all 0.14s ease;
                border: 1px solid transparent;
                user-select: none;
            }
            .cp-folder-item:hover {
                background: #f8fafc;
                border-color: #e2e8f0;
            }
            .cp-folder-item.active {
                background: #f3f0ff;
                color: #5f3dc4;
                border-color: #d0bfff;
                font-weight: 700;
            }
            .cp-folder-actions {
                display: inline-flex;
                align-items: center;
                gap: 2px;
                opacity: 0.25;
                transition: opacity 0.15s;
            }
            .cp-folder-item:hover .cp-folder-actions,
            .cp-folder-item.active .cp-folder-actions {
                opacity: 1;
            }
            .cp-card-texto {
                background: #fff;
                border: 1.5px solid #e2e8f0;
                border-radius: 12px;
                padding: 14px 16px;
                transition: border-color 0.15s, box-shadow 0.15s;
                display: flex;
                flex-direction: column;
                gap: 10px;
            }
            .cp-card-texto:hover {
                border-color: #c4b5fd;
                box-shadow: 0 4px 14px rgba(112, 72, 232, 0.07);
            }
            .cp-midias-grid {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
                gap: 12px;
            }
            .cp-card-midia {
                background: #fff;
                border: 1.5px solid #e2e8f0;
                border-radius: 12px;
                overflow: hidden;
                display: flex;
                flex-direction: column;
                transition: border-color 0.15s, box-shadow 0.15s;
            }
            .cp-card-midia:hover {
                border-color: #c4b5fd;
                box-shadow: 0 4px 14px rgba(112, 72, 232, 0.08);
            }
            .cp-dropzone {
                border: 2px dashed #c4b5fd;
                background: #faf8ff;
                border-radius: 12px;
                padding: 12px 16px;
                transition: all 0.15s ease;
            }
            .cp-dropzone.drag-over {
                border-color: #7048e8;
                background: #ede9fe;
                transform: scale(1.005);
            }
            .cp-modal-overlay {
                position: fixed;
                inset: 0;
                background: rgba(15, 23, 42, 0.62);
                backdrop-filter: blur(2px);
                z-index: 99950;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 16px;
                box-sizing: border-box;
            }
        `;
        (document.head || document.documentElement).appendChild(st);
    }

    // ── Renderização inicial do Shell (Regra Anti-Tela em Branco) ─────────────
    function montarShellHtml() {
        const podeEd = usuarioPodeEditarPadrao();
        return `
            <div style="font-family:'Inter',sans-serif;">
                <!-- Cabeçalho da Tela Padrão -->
                <div style="display:flex;flex-direction:column;align-items:flex-start;gap:12px;margin-bottom:1rem;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px 18px;box-shadow:0 1px 3px rgba(15,23,42,0.03);">
                    <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                        <div style="width:40px;height:40px;border-radius:11px;background:#f3f0ff;color:#7048e8;display:flex;align-items:center;justify-content:center;font-size:1.35rem;flex-shrink:0;border:1px solid #e5dbff;">
                            <i class="ph ph-chat-teardrop-text"></i>
                        </div>
                        <h2 style="margin:0;font-size:1.22rem;font-weight:800;color:#0f172a;letter-spacing:-0.01em;">Padrão — Textos e Mídias</h2>
                        <span id="cp-badge-modo-visualizacao" style="display:${podeEd ? 'none' : 'inline-flex'};align-items:center;gap:4px;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;border-radius:999px;padding:2px 10px;font-size:0.73rem;font-weight:700;">
                            <i class="ph ph-eye"></i> Somente Visualização
                        </span>
                    </div>

                    <!-- Abas Textos e Mídias alinhadas à esquerda embaixo do título -->
                    <div style="display:inline-flex;background:#f1f5f9;padding:3px;border-radius:10px;border:1px solid #e2e8f0;">
                        <button type="button" id="cp-tab-btn-textos" onclick="window._cpMudarAba('textos')" style="border:none;padding:6px 14px;border-radius:8px;font-size:0.82rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px;">
                            <i class="ph ph-article"></i> Textos <span id="cp-badge-count-textos" style="background:#e2e8f0;color:#334155;border-radius:999px;padding:1px 7px;font-size:0.72rem;">0</span>
                        </button>
                        <button type="button" id="cp-tab-btn-midias" onclick="window._cpMudarAba('midias')" style="border:none;padding:6px 14px;border-radius:8px;font-size:0.82rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px;">
                            <i class="ph ph-images"></i> Mídias <span id="cp-badge-count-midias" style="background:#e2e8f0;color:#334155;border-radius:999px;padding:1px 7px;font-size:0.72rem;">0</span>
                        </button>
                    </div>
                </div>

                <!-- Corpo principal (Textos | Mídias) -->
                <div id="cp-main-body"></div>
            </div>
        `;
    }

    function atualizarPermissoesHeaderDom() {
        const podeEd = usuarioPodeEditarPadrao();
        const badgeVis = document.getElementById('cp-badge-modo-visualizacao');
        if (badgeVis) badgeVis.style.display = podeEd ? 'none' : 'inline-flex';
    }

    function atualizarBotoesAbas() {
        ['textos', 'midias'].forEach(modo => {
            const btn = document.getElementById('cp-tab-btn-' + modo);
            if (!btn) return;
            const ativo = state.abaAtiva === modo;
            btn.style.background = ativo ? '#fff' : 'transparent';
            btn.style.color = ativo ? '#5f3dc4' : '#475569';
            btn.style.boxShadow = ativo ? '0 1px 3px rgba(15,23,42,0.1)' : 'none';
        });
        const bTxt = document.getElementById('cp-badge-count-textos');
        if (bTxt) bTxt.textContent = String(state.textos.length);
        const bMid = document.getElementById('cp-badge-count-midias');
        if (bMid) bMid.textContent = String(state.midias.filter(ehMidiaBiblioteca).length);
    }

    // ── Carregar dados do Backend ─────────────────────────────────────────────
    async function carregarDadosPadrao(silencioso = false) {
        const apiBase = getApiBase();
        if (!silencioso) {
            state.carregando = true;
            renderCorpoPadrao();
        }
        try {
            const res = await fetch(`${apiBase}/comercial-padrao/tudo`, {
                headers: { 'Authorization': `Bearer ${getToken()}` }
            });
            let data = {};
            try { data = await res.json(); } catch (_) {}
            if (!res.ok) throw new Error(data.error || 'Erro ao carregar dados da tela Padrão.');

            state.pastas = Array.isArray(data.pastas) ? data.pastas : [];
            state.textos = Array.isArray(data.textos) ? data.textos : [];
            state.midias = Array.isArray(data.midias) ? data.midias : [];
            if (data.permissoes && typeof data.permissoes.pode_editar === 'boolean') {
                state.podeEditarServidor = data.permissoes.pode_editar;
            }

            // Validar se pasta selecionada ainda existe
            if (typeof state.pastaTextoSelecionada === 'number') {
                const existe = state.pastas.some(p => p.tipo === 'texto' && Number(p.id) === state.pastaTextoSelecionada);
                if (!existe) state.pastaTextoSelecionada = 'todas';
            }
            if (typeof state.pastaMidiaSelecionada === 'number') {
                const existe = state.pastas.some(p => p.tipo === 'midia' && Number(p.id) === state.pastaMidiaSelecionada);
                if (!existe) state.pastaMidiaSelecionada = 'todas';
            }
        } catch (err) {
            console.error('[COMERCIAL-PADRAO]', err);
            mostrarToastPadrao(err.message || 'Falha ao carregar dados.', 'error');
        } finally {
            state.carregando = false;
            atualizarBotoesAbas();
            renderCorpoPadrao();
        }
    }

    // ── Renderização dos Painéis ──────────────────────────────────────────────
    function renderCorpoPadrao() {
        const body = document.getElementById('cp-main-body');
        if (!body) return;
        if (state.abaAtiva !== 'midias') state.abaAtiva = 'textos';
        atualizarPermissoesHeaderDom();
        atualizarBotoesAbas();

        if (state.abaAtiva === 'midias') {
            body.innerHTML = montarPainelMidiasHtml();
            atualizarListaMidiasDom();
            atualizarSidebarPastasDom('midia');
        } else {
            body.innerHTML = montarPainelTextosHtml();
            atualizarListaTextosDom();
            atualizarSidebarPastasDom('texto');
        }
    }

    function montarPainelTextosHtml() {
        const podeEd = usuarioPodeEditarPadrao();
        return `
            <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;box-shadow:0 1px 3px rgba(15,23,42,0.03);">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid #f1f5f9;">
                    <div style="display:flex;align-items:center;gap:8px;">
                        <i class="ph-fill ph-article" style="color:#7048e8;font-size:1.2rem;"></i>
                        <span style="font-weight:800;font-size:0.98rem;color:#0f172a;">Textos Prontos</span>
                    </div>
                    ${podeEd ? `<div style="display:flex;align-items:center;gap:6px;">
                        <button type="button" onclick="window._cpAbrirModalPasta('texto', null)" style="background:#f3f0ff;color:#5f3dc4;border:1px solid #d0bfff;border-radius:8px;padding:5px 10px;font-size:0.78rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;">
                            <i class="ph-bold ph-folder-plus"></i> Nova Pasta
                        </button>
                        <button type="button" onclick="window._cpAbrirModalTexto(null)" style="background:#7048e8;color:#fff;border:none;border-radius:8px;padding:5px 11px;font-size:0.78rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;">
                            <i class="ph-bold ph-plus"></i> Adicionar Texto
                        </button>
                    </div>` : ''}
                </div>

                <div class="cp-section-layout">
                    <!-- Coluna de Pastas de Texto -->
                    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:11px;padding:10px;">
                        <div style="font-size:0.73rem;font-weight:700;color:#64748b;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;">
                            <span>PASTAS DE TEXTOS</span>
                        </div>
                        <div style="position:relative;margin-bottom:8px;">
                            <i class="ph ph-magnifying-glass" style="position:absolute;left:8px;top:50%;transform:translateY(-50%);color:#94a3b8;font-size:0.85rem;"></i>
                            <input type="text" id="cp-busca-pasta-texto" value="${escHtml(state.buscaPastaTexto)}" placeholder="Filtrar pasta..." autocomplete="off"
                                oninput="window._cpFiltrarPastas('texto', this.value)"
                                style="width:100%;padding:5px 8px 5px 26px;border:1px solid #cbd5e1;border-radius:7px;font-size:0.78rem;box-sizing:border-box;background:#fff;outline:none;">
                        </div>
                        <div id="cp-lista-pastas-texto" style="display:flex;flex-direction:column;gap:3px;max-height:460px;overflow-y:auto;"></div>
                    </div>

                    <!-- Coluna de Cards de Textos -->
                    <div>
                        <div style="position:relative;margin-bottom:10px;">
                            <i class="ph ph-magnifying-glass" style="position:absolute;left:11px;top:50%;transform:translateY(-50%);color:#64748b;font-size:0.95rem;"></i>
                            <input type="text" id="cp-busca-texto-input" value="${escHtml(state.buscaTexto)}" placeholder="Pesquisar texto por título, conteúdo, pasta ou mídia vinculada..." autocomplete="off"
                                oninput="window._cpFiltrarTextos(this.value)"
                                style="width:100%;padding:8px 12px 8px 34px;border:1.5px solid #cbd5e1;border-radius:9px;font-size:0.84rem;box-sizing:border-box;outline:none;background:#fff;">
                        </div>
                        <div id="cp-lista-textos-cards" style="display:flex;flex-direction:column;gap:10px;"></div>
                    </div>
                </div>
            </div>
        `;
    }

    function montarPainelMidiasHtml() {
        const podeEd = usuarioPodeEditarPadrao();
        const pastasMidia = state.pastas.filter(p => p.tipo === 'midia');
        const pastaDestinoId = typeof state.pastaMidiaSelecionada === 'number' ? state.pastaMidiaSelecionada : '';
        const optsPastaUpload = `<option value="">Sem pasta</option>` + pastasMidia.map(p =>
            `<option value="${p.id}" ${String(p.id) === String(pastaDestinoId) ? 'selected' : ''}>📁 ${escHtml(p.nome)}</option>`
        ).join('');

        return `
            <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;box-shadow:0 1px 3px rgba(15,23,42,0.03);">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid #f1f5f9;">
                    <div style="display:flex;align-items:center;gap:8px;">
                        <i class="ph-fill ph-images" style="color:#0f766e;font-size:1.2rem;"></i>
                        <span style="font-weight:800;font-size:0.98rem;color:#0f172a;">Mídias (Imagens e PDFs)</span>
                    </div>
                    ${podeEd ? `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        <button type="button" onclick="window._cpAbrirModalPasta('midia', null)" style="background:#f0fdfa;color:#0f766e;border:1px solid #99f6e4;border-radius:8px;padding:5px 10px;font-size:0.78rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;">
                            <i class="ph-bold ph-folder-plus"></i> Nova Pasta
                        </button>
                        <label id="cp-btn-painel-upload" style="background:#0f766e;color:#fff;border:none;border-radius:8px;padding:5px 11px;font-size:0.78rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;margin:0;">
                            <i class="ph-bold ph-plus"></i> Adicionar Mídias
                            <input type="file" multiple accept="image/*,application/pdf,.pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg" style="display:none;" onchange="window._cpEnviarArquivosInput(this, 'cp-btn-painel-upload')">
                        </label>
                    </div>` : ''}
                </div>

                ${podeEd ? `<!-- Zona de Upload Múltiplo + Drag & Drop + Ctrl+C / Ctrl+V -->
                <div id="cp-dropzone-midias" class="cp-dropzone" style="margin-bottom:12px;"
                    ondragover="event.preventDefault(); this.classList.add('drag-over');"
                    ondragleave="this.classList.remove('drag-over');"
                    ondrop="window._cpOnDropMidias(event, this)">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                        <div style="display:flex;align-items:center;gap:10px;min-width:210px;flex:1;">
                            <div style="width:36px;height:36px;border-radius:9px;background:#ede9fe;color:#7048e8;display:flex;align-items:center;justify-content:center;font-size:1.2rem;flex-shrink:0;">
                                <i class="ph ph-cloud-arrow-up"></i>
                            </div>
                            <div style="font-size:0.8rem;color:#334155;line-height:1.35;">
                                <b>Arraste várias mídias aqui</b>, selecione arquivos ou pressione <kbd style="background:#fff;border:1px solid #cbd5e1;border-radius:4px;padding:1px 5px;font-size:0.74rem;font-weight:700;color:#5f3dc4;">Ctrl + V</kbd> para colar imagens/arquivos copiados!
                            </div>
                        </div>
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                            <select id="cp-upload-pasta-destino" title="Pasta onde salvar novas mídias"
                                style="padding:6px 9px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.78rem;background:#fff;color:#334155;max-width:170px;">
                                ${optsPastaUpload}
                            </select>
                            <button type="button" id="cp-btn-colar-clipboard" onclick="window._cpColarDaAreaTransferencia(this)"
                                style="background:#fff;color:#5f3dc4;border:1.5px solid #c4b5fd;border-radius:8px;padding:6px 10px;font-size:0.78rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;" title="Colar imagem copiada (Ctrl+V)">
                                <i class="ph-bold ph-clipboard"></i> Colar (Ctrl+V)
                            </button>
                            <label id="cp-lbl-upload-zone" style="background:#0f766e;color:#fff;border-radius:8px;padding:6px 11px;font-size:0.78rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:5px;margin:0;">
                                <i class="ph-bold ph-upload-simple"></i> Selecionar Arquivos
                                <input type="file" multiple accept="image/*,application/pdf,.pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg" style="display:none;" onchange="window._cpEnviarArquivosInput(this, 'cp-lbl-upload-zone')">
                            </label>
                        </div>
                    </div>
                </div>` : ''}

                <div class="cp-section-layout">
                    <!-- Coluna de Pastas de Mídia -->
                    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:11px;padding:10px;">
                        <div style="font-size:0.73rem;font-weight:700;color:#64748b;margin-bottom:6px;">
                            <span>PASTAS DE MÍDIAS</span>
                        </div>
                        <div style="position:relative;margin-bottom:8px;">
                            <i class="ph ph-magnifying-glass" style="position:absolute;left:8px;top:50%;transform:translateY(-50%);color:#94a3b8;font-size:0.85rem;"></i>
                            <input type="text" id="cp-busca-pasta-midia" value="${escHtml(state.buscaPastaMidia)}" placeholder="Filtrar pasta..." autocomplete="off"
                                oninput="window._cpFiltrarPastas('midia', this.value)"
                                style="width:100%;padding:5px 8px 5px 26px;border:1px solid #cbd5e1;border-radius:7px;font-size:0.78rem;box-sizing:border-box;background:#fff;outline:none;">
                        </div>
                        <div id="cp-lista-pastas-midia" style="display:flex;flex-direction:column;gap:3px;max-height:460px;overflow-y:auto;"></div>
                    </div>

                    <!-- Coluna de Cards de Mídias -->
                    <div>
                        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px;">
                            <div style="position:relative;flex:1;min-width:190px;">
                                <i class="ph ph-magnifying-glass" style="position:absolute;left:11px;top:50%;transform:translateY(-50%);color:#64748b;font-size:0.95rem;"></i>
                                <input type="text" id="cp-busca-midia-input" value="${escHtml(state.buscaMidia)}" placeholder="Pesquisar mídia por nome, pasta ou texto vinculado..." autocomplete="off"
                                    oninput="window._cpFiltrarMidias(this.value)"
                                    style="width:100%;padding:8px 12px 8px 34px;border:1.5px solid #cbd5e1;border-radius:9px;font-size:0.84rem;box-sizing:border-box;outline:none;background:#fff;">
                            </div>
                            <select onchange="window._cpMudarFiltroTipoMidia(this.value)"
                                style="padding:8px 10px;border:1.5px solid #cbd5e1;border-radius:9px;font-size:0.82rem;background:#fff;color:#334155;font-weight:600;">
                                <option value="todos" ${state.filtroTipoMidia === 'todos' ? 'selected' : ''}>Todos os tipos</option>
                                <option value="imagem" ${state.filtroTipoMidia === 'imagem' ? 'selected' : ''}>🖼️ Apenas Imagens</option>
                                <option value="pdf" ${state.filtroTipoMidia === 'pdf' ? 'selected' : ''}>📄 Apenas PDFs</option>
                            </select>
                        </div>
                        <div id="cp-lista-midias-cards"></div>
                    </div>
                </div>
            </div>
        `;
    }

    function atualizarSidebarPastasDom(tipo) {
        const container = document.getElementById(tipo === 'texto' ? 'cp-lista-pastas-texto' : 'cp-lista-pastas-midia');
        if (!container) return;

        const itensFonte = tipo === 'texto' ? state.textos : state.midias.filter(ehMidiaBiblioteca);
        const selecionada = tipo === 'texto' ? state.pastaTextoSelecionada : state.pastaMidiaSelecionada;
        const termo = normBusca(tipo === 'texto' ? state.buscaPastaTexto : state.buscaPastaMidia);

        const qtdTodas = itensFonte.length;
        const qtdSemPasta = itensFonte.filter(x => !x.pasta_id).length;
        const contagemPorPasta = {};
        itensFonte.forEach(x => {
            if (x.pasta_id) contagemPorPasta[x.pasta_id] = (contagemPorPasta[x.pasta_id] || 0) + 1;
        });

        const pastasDoTipo = state.pastas
            .filter(p => p.tipo === tipo)
            .filter(p => !termo || normBusca(p.nome).includes(termo));

        let html = '';
        if (!termo) {
            html += `
                <div class="cp-folder-item ${selecionada === 'todas' ? 'active' : ''}" onclick="window._cpSelecionarPasta('${tipo}', 'todas')">
                    <span style="display:flex;align-items:center;gap:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                        <i class="ph-fill ph-folders" style="color:#7048e8;font-size:0.98rem;flex-shrink:0;"></i>
                        <span>Todas</span>
                    </span>
                    <span style="background:#e2e8f0;color:#475569;border-radius:999px;padding:1px 7px;font-size:0.7rem;font-weight:700;">${qtdTodas}</span>
                </div>
                <div class="cp-folder-item ${selecionada === 'sem_pasta' ? 'active' : ''}" onclick="window._cpSelecionarPasta('${tipo}', 'sem_pasta')">
                    <span style="display:flex;align-items:center;gap:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                        <i class="ph ph-tray" style="color:#64748b;font-size:0.98rem;flex-shrink:0;"></i>
                        <span>Sem pasta</span>
                    </span>
                    <span style="background:#e2e8f0;color:#475569;border-radius:999px;padding:1px 7px;font-size:0.7rem;font-weight:700;">${qtdSemPasta}</span>
                </div>
            `;
        }

        if (pastasDoTipo.length === 0 && termo) {
            html += `<div style="padding:10px 6px;text-align:center;color:#94a3b8;font-size:0.76rem;">Nenhuma pasta encontrada</div>`;
        } else {
            const podeEd = usuarioPodeEditarPadrao();
            pastasDoTipo.forEach(p => {
                const isAtiva = Number(selecionada) === Number(p.id);
                const qtd = contagemPorPasta[p.id] || 0;
                const cor = p.cor || (tipo === 'texto' ? '#7048e8' : '#0f766e');
                html += `
                    <div class="cp-folder-item ${isAtiva ? 'active' : ''}" onclick="window._cpSelecionarPasta('${tipo}', ${p.id})">
                        <span style="display:flex;align-items:center;gap:6px;min-width:0;flex:1;" title="${escHtml(p.nome)}">
                            <i class="ph-fill ph-folder" style="color:${escHtml(cor)};font-size:0.98rem;flex-shrink:0;"></i>
                            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(p.nome)}</span>
                        </span>
                        <span style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0;">
                            ${podeEd ? `<span class="cp-folder-actions" onclick="event.stopPropagation();">
                                <button type="button" onclick="window._cpAbrirModalPasta('${tipo}', ${p.id})" title="Renomear pasta" style="border:none;background:transparent;color:#475569;cursor:pointer;padding:2px 3px;border-radius:4px;font-size:0.8rem;"><i class="ph ph-pencil-simple"></i></button>
                                <button type="button" onclick="window._cpExcluirPasta(${p.id})" title="Excluir pasta" style="border:none;background:transparent;color:#ef4444;cursor:pointer;padding:2px 3px;border-radius:4px;font-size:0.8rem;"><i class="ph ph-trash"></i></button>
                            </span>` : ''}
                            <span style="background:#e2e8f0;color:#475569;border-radius:999px;padding:1px 7px;font-size:0.7rem;font-weight:700;">${qtd}</span>
                        </span>
                    </div>
                `;
            });
        }

        container.innerHTML = html;

        // Sincronizar o select de pasta destino de upload quando seleciona pasta de mídia
        if (tipo === 'midia') {
            const selDest = document.getElementById('cp-upload-pasta-destino');
            if (selDest) {
                selDest.value = typeof state.pastaMidiaSelecionada === 'number' ? String(state.pastaMidiaSelecionada) : '';
            }
        }
    }

    function obterNomePasta(pastaId) {
        if (!pastaId) return '';
        const p = state.pastas.find(x => Number(x.id) === Number(pastaId));
        return p ? p.nome : '';
    }

    function obterPastaObj(pastaId) {
        if (!pastaId) return null;
        return state.pastas.find(x => Number(x.id) === Number(pastaId)) || null;
    }

    // ── Renderização da Lista de Textos ───────────────────────────────────────
    function atualizarListaTextosDom() {
        const container = document.getElementById('cp-lista-textos-cards');
        if (!container) return;

        if (state.carregando && state.textos.length === 0) {
            container.innerHTML = `<div style="padding:28px;text-align:center;color:#64748b;font-size:0.88rem;"><i class="ph-bold ph-circle-notch ph-spin"></i> Carregando textos...</div>`;
            return;
        }

        const midiasPorId = {};
        state.midias.forEach(m => { midiasPorId[m.id] = m; });

        const q = normBusca(state.buscaTexto);
        const filtrados = state.textos.filter(t => {
            if (state.pastaTextoSelecionada === 'sem_pasta' && t.pasta_id) return false;
            if (typeof state.pastaTextoSelecionada === 'number' && Number(t.pasta_id) !== state.pastaTextoSelecionada) return false;
            if (!q) return true;
            const pastaNome = obterNomePasta(t.pasta_id);
            const nomesMidiasVinc = (t.midia_ids || []).map(id => midiasPorId[id]?.titulo || '').join(' ');
            const alvo = normBusca(`${t.titulo} ${t.conteudo} ${pastaNome} ${nomesMidiasVinc}`);
            return alvo.includes(q);
        });

        const podeEd = usuarioPodeEditarPadrao();
        if (filtrados.length === 0) {
            container.innerHTML = `
                <div style="padding:32px 18px;text-align:center;background:#f8fafc;border:1.5px dashed #cbd5e1;border-radius:12px;color:#64748b;">
                    <i class="ph ph-chat-teardrop-text" style="font-size:2rem;color:#94a3b8;display:block;margin-bottom:6px;"></i>
                    <div style="font-weight:700;font-size:0.9rem;color:#334155;margin-bottom:4px;">Nenhum texto encontrado</div>
                    <div style="font-size:0.8rem;">${podeEd ? 'Clique em <b>Novo Texto</b> para cadastrar mensagens prontas para enviar aos clientes.' : 'Não há textos cadastrados nesta pasta ou filtro.'}</div>
                </div>
            `;
            return;
        }

        container.innerHTML = filtrados.map(t => {
            const pasta = obterPastaObj(t.pasta_id);
            const pastaBadge = pasta
                ? `<span style="display:inline-flex;align-items:center;gap:4px;background:#f3f0ff;color:#5f3dc4;border:1px solid #d0bfff;border-radius:999px;padding:2px 9px;font-size:0.71rem;font-weight:700;"><i class="ph-fill ph-folder" style="color:${escHtml(pasta.cor || '#7048e8')};"></i> ${escHtml(pasta.nome)}</span>`
                : `<span style="display:inline-flex;align-items:center;gap:4px;background:#f1f5f9;color:#64748b;border-radius:999px;padding:2px 8px;font-size:0.71rem;font-weight:600;">Sem pasta</span>`;

            const midiasVinc = (t.midia_ids || []).map(id => midiasPorId[id]).filter(Boolean);
            let midiasHtml = '';
            if (midiasVinc.length > 0) {
                midiasHtml = `
                    <div style="border-top:1px dashed #e2e8f0;padding-top:9px;margin-top:2px;">
                        <div style="font-size:0.72rem;font-weight:700;color:#64748b;margin-bottom:6px;display:flex;align-items:center;gap:5px;">
                            <i class="ph-bold ph-link" style="color:#7048e8;"></i> Mídias vinculadas (${midiasVinc.length}):
                        </div>
                        <div style="display:flex;flex-wrap:wrap;gap:6px;">
                            ${midiasVinc.map(m => renderMiniaturaMidiaVinculadaHtml(m)).join('')}
                        </div>
                    </div>
                `;
            }

            return `
                <div class="cp-card-texto">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;">
                            <span style="font-weight:800;font-size:0.94rem;color:#0f172a;">${escHtml(t.titulo)}</span>
                            ${pastaBadge}
                        </div>
                        <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
                            <button type="button" id="cp-btn-copy-txt-${t.id}" onclick="window._cpCopiarTexto(${t.id}, this)"
                                style="background:#16a34a;color:#fff;border:none;border-radius:7px;padding:5px 11px;font-size:0.78rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:5px;box-shadow:0 1px 3px rgba(22,163,74,0.25);" title="Copiar texto para colar no WhatsApp / E-mail">
                                <i class="ph-bold ph-copy"></i> Copiar Texto
                            </button>
                            ${podeEd ? `<button type="button" onclick="window._cpAbrirModalVincularMidiasAoTexto(${t.id})"
                                style="background:#f3f0ff;color:#5f3dc4;border:1px solid #d0bfff;border-radius:7px;padding:5px 9px;font-size:0.76rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;" title="Vincular ou desvincular mídias deste texto">
                                <i class="ph-bold ph-link"></i> Mídias (${midiasVinc.length})
                            </button>
                            <button type="button" onclick="window._cpAbrirModalTexto(${t.id})"
                                style="background:#f8fafc;color:#334155;border:1px solid #cbd5e1;border-radius:7px;padding:5px 8px;font-size:0.8rem;cursor:pointer;" title="Editar texto">
                                <i class="ph ph-pencil-simple"></i>
                            </button>
                            <button type="button" onclick="window._cpExcluirTexto(${t.id})"
                                style="background:#fef2f2;color:#ef4444;border:1px solid #fecaca;border-radius:7px;padding:5px 8px;font-size:0.8rem;cursor:pointer;" title="Excluir texto">
                                <i class="ph ph-trash"></i>
                            </button>` : ''}
                        </div>
                    </div>

                    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:9px;padding:10px 12px;font-size:0.84rem;color:#1e293b;white-space:pre-wrap;overflow-wrap:break-word;line-height:1.48;max-height:210px;overflow-y:auto;">${escHtml(t.conteudo)}</div>

                    ${midiasHtml}
                </div>
            `;
        }).join('');

        if (typeof window.hidratarMiniaturasDocumentos === 'function') {
            window.hidratarMiniaturasDocumentos(container);
        }
    }

    function montarImgMiniaturaMidiaHtml(m, opts = {}) {
        const nomeLimpo = normNomeArq(m.titulo || m.original_name, 'Mídia');
        const urlArq = montarUrlMidia(m, 'inline');
        const cacheKey = 'cp-midia-' + m.id;
        const largura = opts.largura || '48px';
        const altura = opts.altura || '52px';
        const borderRadius = opts.borderRadius || '7px';
        const onClickJs = opts.onClickJs !== undefined ? opts.onClickJs : `window._cpVisualizarMidia(${m.id})`;

        if (typeof window.montarHtmlMiniaturaDocumento === 'function') {
            return window.montarHtmlMiniaturaDocumento({
                url: urlArq,
                nome: nomeLimpo,
                mimeType: m.mime_type,
                ehImagem: m.eh_imagem,
                ehPdf: m.eh_pdf,
                cacheKey,
                largura,
                altura,
                borderRadius,
                objectFit: 'cover',
                onClickJs
            });
        }

        const nomeHtml = escHtml(nomeLimpo);
        const clickAttr = onClickJs ? ` onclick="${onClickJs}"` : '';
        if (m.eh_imagem) {
            return `<img src="${escHtml(urlArq)}" alt="${nomeHtml}" loading="lazy"${clickAttr} style="width:${largura};height:${altura};object-fit:cover;border-radius:${borderRadius};border:1px solid #cbd5e1;flex-shrink:0;cursor:pointer;">`;
        }
        return `<img src="" data-pdf-thumb-url="${escHtml(urlArq)}" data-pdf-thumb-key="${escHtml(cacheKey)}" alt="${nomeHtml}"${clickAttr} style="width:${largura};height:${altura};object-fit:cover;object-position:top center;border-radius:${borderRadius};border:1px solid #fca5a5;background:#fff;flex-shrink:0;cursor:pointer;">`;
    }

    function renderMiniaturaMidiaVinculadaHtml(m) {
        const nomeLimpo = normNomeArq(m.titulo || m.original_name, 'Mídia');
        const nomeHtml = escHtml(nomeLimpo);
        const thumbHtml = montarImgMiniaturaMidiaHtml(m, { largura: '48px', altura: '52px', borderRadius: '7px' });

        if (m.eh_imagem) {
            return `
                <div style="display:inline-flex;align-items:center;gap:8px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:5px 9px 5px 5px;max-width:100%;">
                    ${thumbHtml}
                    <div style="display:flex;flex-direction:column;gap:3px;min-width:0;">
                        <span onclick="window._cpVisualizarMidia(${m.id})" style="font-size:0.76rem;font-weight:700;color:#1e293b;max-width:165px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;" title="${nomeHtml}">${nomeHtml}</span>
                        <div style="display:flex;align-items:center;gap:5px;">
                            <button type="button" onclick="window._cpCopiarImagem(${m.id}, this)" title="Copiar imagem para colar (Ctrl+V)"
                                style="background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;border-radius:6px;padding:2px 7px;font-size:0.71rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:3px;">
                                <i class="ph-bold ph-copy"></i> Copiar
                            </button>
                            <button type="button" onclick="window._cpBaixarMidia(${m.id})" title="Baixar imagem"
                                style="background:#fff;color:#334155;border:1px solid #cbd5e1;border-radius:6px;padding:2px 7px;font-size:0.71rem;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:3px;">
                                <i class="ph-bold ph-download-simple"></i> Baixar
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }

        // PDF (ou outro documento): miniatura real da 1ª página + visualização ao clicar + apenas baixando (sem botão Copiar imagem!)
        return `
            <div style="display:inline-flex;align-items:center;gap:8px;background:#fff5f5;border:1px solid #fecaca;border-radius:10px;padding:5px 9px 5px 5px;max-width:100%;">
                ${thumbHtml}
                <div style="display:flex;flex-direction:column;gap:3px;min-width:0;">
                    <span onclick="window._cpVisualizarMidia(${m.id})" style="font-size:0.76rem;font-weight:700;color:#7f1d1d;max-width:175px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;" title="Clique para visualizar: ${nomeHtml}">${nomeHtml}</span>
                    <div style="display:flex;align-items:center;gap:5px;">
                        <button type="button" onclick="window._cpBaixarMidia(${m.id})" title="Baixar PDF"
                            style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:3px 8px;font-size:0.71rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:3px;">
                            <i class="ph-bold ph-download-simple"></i> Baixar PDF
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    // ── Renderização da Grade de Mídias (apenas biblioteca da aba Mídias) ─────
    function atualizarListaMidiasDom() {
        const container = document.getElementById('cp-lista-midias-cards');
        if (!container) return;

        const midiasBib = state.midias.filter(ehMidiaBiblioteca);
        if (state.carregando && midiasBib.length === 0) {
            container.innerHTML = `<div style="padding:28px;text-align:center;color:#64748b;font-size:0.88rem;"><i class="ph-bold ph-circle-notch ph-spin"></i> Carregando mídias...</div>`;
            return;
        }

        const textosPorId = {};
        state.textos.forEach(t => { textosPorId[t.id] = t; });

        const q = normBusca(state.buscaMidia);
        const filtradas = midiasBib.filter(m => {
            if (state.pastaMidiaSelecionada === 'sem_pasta' && m.pasta_id) return false;
            if (typeof state.pastaMidiaSelecionada === 'number' && Number(m.pasta_id) !== state.pastaMidiaSelecionada) return false;
            if (state.filtroTipoMidia === 'imagem' && !m.eh_imagem) return false;
            if (state.filtroTipoMidia === 'pdf' && !m.eh_pdf) return false;
            if (!q) return true;
            const pastaNome = obterNomePasta(m.pasta_id);
            const nomesTextosVinc = (m.texto_ids || []).map(id => textosPorId[id]?.titulo || '').join(' ');
            const alvo = normBusca(`${m.titulo} ${m.original_name} ${pastaNome} ${nomesTextosVinc}`);
            return alvo.includes(q);
        });

        const podeEd = usuarioPodeEditarPadrao();
        if (filtradas.length === 0) {
            container.innerHTML = `
                <div style="padding:32px 18px;text-align:center;background:#f8fafc;border:1.5px dashed #cbd5e1;border-radius:12px;color:#64748b;">
                    <i class="ph ph-images" style="font-size:2rem;color:#94a3b8;display:block;margin-bottom:6px;"></i>
                    <div style="font-weight:700;font-size:0.9rem;color:#334155;margin-bottom:4px;">Nenhuma mídia encontrada</div>
                    <div style="font-size:0.8rem;">${podeEd ? 'Selecione vários arquivos de uma vez ou cole imagens com <b>Ctrl + V</b>.' : 'Não há mídias cadastradas nesta pasta ou filtro.'}</div>
                </div>
            `;
            return;
        }

        container.innerHTML = `<div class="cp-midias-grid">${filtradas.map(m => {
            const nomeLimpo = normNomeArq(m.titulo || m.original_name, 'Mídia');
            const nomeHtml = escHtml(nomeLimpo);
            const pasta = obterPastaObj(m.pasta_id);
            const pastaBadge = pasta
                ? `<span style="display:inline-flex;align-items:center;gap:3px;background:#f0fdfa;color:#0f766e;border:1px solid #99f6e4;border-radius:999px;padding:1px 8px;font-size:0.68rem;font-weight:700;"><i class="ph-fill ph-folder" style="color:${escHtml(pasta.cor || '#0f766e')};"></i> ${escHtml(pasta.nome)}</span>`
                : `<span style="display:inline-flex;align-items:center;background:#f1f5f9;color:#64748b;border-radius:999px;padding:1px 7px;font-size:0.68rem;font-weight:600;">Sem pasta</span>`;

            const tamStr = formatarBytes(m.tamanho_bytes);
            const textosVinc = (m.texto_ids || []).map(id => textosPorId[id]).filter(Boolean);
            const thumbCardHtml = montarImgMiniaturaMidiaHtml(m, {
                largura: '100%',
                altura: '100%',
                borderRadius: '0px',
                onClickJs: ''
            });

            const previewHtml = m.eh_imagem
                ? `<div onclick="window._cpVisualizarMidia(${m.id})" style="height:155px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;overflow:hidden;cursor:zoom-in;position:relative;border-bottom:1px solid #e2e8f0;" title="Clique para ampliar imagem">
                        ${thumbCardHtml}
                        <span style="position:absolute;top:7px;left:7px;background:rgba(15,23,42,0.72);color:#fff;border-radius:6px;padding:2px 7px;font-size:0.67rem;font-weight:700;">IMAGEM</span>
                   </div>`
                : `<div onclick="window._cpVisualizarMidia(${m.id})" style="height:155px;background:#fef2f2;display:flex;align-items:center;justify-content:center;overflow:hidden;cursor:pointer;position:relative;border-bottom:1px solid #fecaca;" title="Clique para visualizar o documento">
                        ${thumbCardHtml}
                        <span style="position:absolute;top:7px;left:7px;background:#dc2626;color:#fff;border-radius:6px;padding:2px 8px;font-size:0.67rem;font-weight:800;box-shadow:0 1px 4px rgba(0,0,0,0.2);">${m.eh_pdf ? 'PDF' : 'ARQUIVO'}</span>
                   </div>`;

            // Ações principais: Imagem -> Copiar Imagem + Baixar | PDF -> Apenas Baixar (sem botão Copiar!)
            const botoesMidiaHtml = m.eh_imagem
                ? `<div style="display:flex;gap:6px;">
                        <button type="button" onclick="window._cpCopiarImagem(${m.id}, this)"
                            style="flex:1;background:#1d4ed8;color:#fff;border:none;border-radius:7px;padding:6px 8px;font-size:0.76rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;" title="Copiar imagem para colar com Ctrl+V">
                            <i class="ph-bold ph-copy"></i> Copiar
                        </button>
                        <button type="button" onclick="window._cpBaixarMidia(${m.id})"
                            style="background:#f8fafc;color:#0f172a;border:1px solid #cbd5e1;border-radius:7px;padding:6px 10px;font-size:0.76rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;" title="Baixar imagem">
                            <i class="ph-bold ph-download-simple"></i> Baixar
                        </button>
                   </div>`
                : `<div style="display:flex;gap:6px;">
                        <button type="button" onclick="window._cpBaixarMidia(${m.id})"
                            style="flex:1;background:#dc2626;color:#fff;border:none;border-radius:7px;padding:6px 10px;font-size:0.76rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;" title="Baixar PDF">
                            <i class="ph-bold ph-download-simple"></i> Baixar PDF
                        </button>
                   </div>`;

            const textosVincHtml = textosVinc.length > 0
                ? `<div style="border-top:1px dashed #e2e8f0;padding-top:7px;margin-top:4px;display:flex;flex-direction:column;gap:4px;">
                        <div style="font-size:0.69rem;font-weight:700;color:#64748b;">Textos vinculados (${textosVinc.length}):</div>
                        ${textosVinc.map(t => `
                            <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:3px 6px;">
                                <span onclick="window._cpVerTextoVinculado(${t.id})" style="font-size:0.72rem;font-weight:600;color:#5f3dc4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;flex:1;" title="Clique para ver o texto: ${escHtml(t.titulo)}">📝 ${escHtml(t.titulo)}</span>
                                <button type="button" onclick="window._cpCopiarTexto(${t.id}, this)" title="Copiar este texto"
                                    style="background:#dcfce7;color:#15803d;border:1px solid #86efac;border-radius:5px;padding:1px 6px;font-size:0.68rem;font-weight:700;cursor:pointer;flex-shrink:0;">
                                    Copiar
                                </button>
                            </div>
                        `).join('')}
                   </div>`
                : '';

            return `
                <div class="cp-card-midia">
                    ${previewHtml}
                    <div style="padding:10px 11px;display:flex;flex-direction:column;gap:7px;flex:1;justify-content:space-between;">
                        <div>
                            <div style="font-weight:700;font-size:0.82rem;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-bottom:4px;" title="${nomeHtml}">${nomeHtml}</div>
                            <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap;">
                                ${pastaBadge}
                                ${tamStr ? `<span style="font-size:0.68rem;color:#94a3b8;">${escHtml(tamStr)}</span>` : ''}
                            </div>
                        </div>

                        <div style="display:flex;flex-direction:column;gap:6px;">
                            ${botoesMidiaHtml}

                            ${podeEd ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:4px;padding-top:2px;">
                                <button type="button" onclick="window._cpAbrirModalVincularTextosAMidia(${m.id})"
                                    style="flex:1;background:#f3f0ff;color:#5f3dc4;border:1px solid #d0bfff;border-radius:6px;padding:4px 7px;font-size:0.72rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;" title="Vincular textos a esta mídia">
                                    <i class="ph-bold ph-link"></i> Textos (${textosVinc.length})
                                </button>
                                <button type="button" onclick="window._cpAbrirModalEditarMidia(${m.id})"
                                    style="background:#f8fafc;color:#334155;border:1px solid #cbd5e1;border-radius:6px;padding:4px 7px;font-size:0.76rem;cursor:pointer;" title="Renomear ou mover de pasta">
                                    <i class="ph ph-pencil-simple"></i>
                                </button>
                                <button type="button" onclick="window._cpExcluirMidia(${m.id})"
                                    style="background:#fef2f2;color:#ef4444;border:1px solid #fecaca;border-radius:6px;padding:4px 7px;font-size:0.76rem;cursor:pointer;" title="Excluir mídia">
                                    <i class="ph ph-trash"></i>
                                </button>
                            </div>` : ''}
                            ${textosVincHtml}
                        </div>
                    </div>
                </div>
            `;
        }).join('')}</div>`;

        if (typeof window.hidratarMiniaturasDocumentos === 'function') {
            window.hidratarMiniaturasDocumentos(container);
        }
    }

    // ── Ações de Cópia (Texto e Imagem) e Download ────────────────────────────
    window._cpCopiarTexto = async function (textoId, btnEl) {
        const t = state.textos.find(x => Number(x.id) === Number(textoId));
        if (!t) return;
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(t.conteudo);
            } else {
                const ta = document.createElement('textarea');
                ta.value = t.conteudo;
                ta.style.position = 'fixed';
                ta.style.left = '-9999px';
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                ta.remove();
            }
            if (btnEl) {
                const origHtml = btnEl.innerHTML;
                const origBg = btnEl.style.background;
                btnEl.innerHTML = '<i class="ph-bold ph-check"></i> Copiado!';
                btnEl.style.background = '#15803d';
                setTimeout(() => {
                    btnEl.innerHTML = origHtml;
                    btnEl.style.background = origBg;
                }, 1700);
            }
            mostrarToastPadrao('Texto copiado para a área de transferência!');
        } catch (err) {
            mostrarToastPadrao('Não foi possível copiar o texto: ' + err.message, 'error');
        }
    };

    async function converterBlobImagemParaPng(blob) {
        if (blob.type === 'image/png') return blob;
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(blob);
            const img = new Image();
            img.onload = () => {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = img.naturalWidth || img.width || 1;
                    canvas.height = img.naturalHeight || img.height || 1;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0);
                    canvas.toBlob((pngBlob) => {
                        URL.revokeObjectURL(url);
                        if (pngBlob) resolve(pngBlob);
                        else reject(new Error('Falha ao converter imagem para PNG.'));
                    }, 'image/png');
                } catch (e) {
                    URL.revokeObjectURL(url);
                    reject(e);
                }
            };
            img.onerror = () => {
                URL.revokeObjectURL(url);
                reject(new Error('Falha ao carregar imagem para cópia.'));
            };
            img.src = url;
        });
    }

    window._cpCopiarImagem = async function (midiaId, btnEl) {
        const m = state.midias.find(x => Number(x.id) === Number(midiaId));
        if (!m || !m.eh_imagem) return;

        if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
            mostrarToastPadrao('Seu navegador não suporta cópia direta de imagem. Use o botão Baixar.', 'error');
            return;
        }

        const origHtml = btnEl ? btnEl.innerHTML : '';
        try {
            if (btnEl) {
                btnEl.disabled = true;
                btnEl.innerHTML = '<i class="ph-bold ph-circle-notch ph-spin"></i> Copiando...';
            }

            // Passar uma Promise para ClipboardItem preserva o gesto do usuário no Chrome/Edge/Safari
            const pngPromise = (async () => {
                const res = await fetch(`${getApiBase()}/comercial-padrao/midias/${m.id}/arquivo`, {
                    headers: { 'Authorization': `Bearer ${getToken()}` }
                });
                if (!res.ok) throw new Error('Falha ao buscar imagem no servidor.');
                const rawBlob = await res.blob();
                return await converterBlobImagemParaPng(rawBlob);
            })();

            try {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngPromise })]);
            } catch (_) {
                // Fallback para navegadores que exigem Blob já resolvido no ClipboardItem
                const pngBlob = await pngPromise;
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
            }

            if (btnEl) {
                btnEl.disabled = false;
                btnEl.innerHTML = '<i class="ph-bold ph-check"></i> Copiada!';
                setTimeout(() => { btnEl.innerHTML = origHtml; }, 1800);
            }
            mostrarToastPadrao('Imagem copiada! Agora é só dar Ctrl+V onde desejar.');
        } catch (err) {
            console.error('[COMERCIAL-PADRAO] Erro ao copiar imagem:', err);
            if (btnEl) {
                btnEl.disabled = false;
                btnEl.innerHTML = origHtml;
            }
            mostrarToastPadrao('Não foi possível copiar a imagem: ' + (err.message || 'erro'), 'error');
        }
    };

    window._cpBaixarMidia = function (midiaId) {
        const m = state.midias.find(x => Number(x.id) === Number(midiaId));
        if (!m) return;
        const url = montarUrlMidia(m, 'download');
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener';
        a.setAttribute('download', normNomeArq(m.original_name || m.titulo, 'arquivo'));
        document.body.appendChild(a);
        a.click();
        a.remove();
    };

    window._cpVisualizarMidia = function (midiaId) {
        const m = state.midias.find(x => Number(x.id) === Number(midiaId));
        if (!m) return;
        if (m.eh_imagem) {
            window._cpAmpliarImagem(midiaId);
            return;
        }
        const old = document.getElementById('cp-pdf-preview-modal');
        if (old) old.remove();

        const nomeHtml = escHtml(normNomeArq(m.titulo || m.original_name, 'Documento'));
        const url = montarUrlMidia(m, 'inline');

        const ov = document.createElement('div');
        ov.id = 'cp-pdf-preview-modal';
        ov.className = 'cp-modal-overlay';
        ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
        ov.innerHTML = `
            <div style="background:#fff;border-radius:16px;width:92vw;max-width:980px;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 25px 60px rgba(0,0,0,0.45);">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px;border-bottom:1px solid #e2e8f0;background:#f8fafc;">
                    <div style="font-weight:700;font-size:0.95rem;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📄 ${nomeHtml}</div>
                    <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                        <a href="${escHtml(url)}" target="_blank" rel="noopener" style="background:#fff;color:#334155;border:1px solid #cbd5e1;border-radius:8px;padding:6px 11px;font-size:0.79rem;font-weight:700;text-decoration:none;display:inline-flex;align-items:center;gap:5px;">
                            <i class="ph-bold ph-arrow-square-out"></i> Abrir em nova guia
                        </a>
                        <button type="button" onclick="window._cpBaixarMidia(${m.id})" style="background:#dc2626;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-size:0.8rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:5px;">
                            <i class="ph-bold ph-download-simple"></i> Baixar PDF
                        </button>
                        <button type="button" onclick="document.getElementById('cp-pdf-preview-modal')?.remove()" style="background:#e2e8f0;color:#334155;border:none;border-radius:8px;width:32px;height:32px;cursor:pointer;font-size:1.1rem;font-weight:700;">&times;</button>
                    </div>
                </div>
                <div style="background:#334155;height:78vh;display:flex;">
                    <iframe src="${escHtml(url)}#toolbar=1&navpanes=0" title="${nomeHtml}" style="width:100%;height:100%;border:none;background:#fff;"></iframe>
                </div>
            </div>
        `;
        document.body.appendChild(ov);
    };

    window._cpAmpliarImagem = function (midiaId) {
        const m = state.midias.find(x => Number(x.id) === Number(midiaId));
        if (!m || !m.eh_imagem) return;
        const old = document.getElementById('cp-lightbox-modal');
        if (old) old.remove();

        const nomeHtml = escHtml(normNomeArq(m.titulo || m.original_name, 'Imagem'));
        const url = montarUrlMidia(m, 'inline');

        const ov = document.createElement('div');
        ov.id = 'cp-lightbox-modal';
        ov.className = 'cp-modal-overlay';
        ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
        ov.innerHTML = `
            <div style="background:#fff;border-radius:16px;max-width:92vw;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 25px 60px rgba(0,0,0,0.45);min-width:320px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px;border-bottom:1px solid #e2e8f0;background:#f8fafc;">
                    <div style="font-weight:700;font-size:0.95rem;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">🖼️ ${nomeHtml}</div>
                    <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                        <button type="button" onclick="window._cpCopiarImagem(${m.id}, this)" style="background:#1d4ed8;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-size:0.8rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:5px;">
                            <i class="ph-bold ph-copy"></i> Copiar Imagem
                        </button>
                        <button type="button" onclick="window._cpBaixarMidia(${m.id})" style="background:#fff;color:#0f172a;border:1px solid #cbd5e1;border-radius:8px;padding:6px 12px;font-size:0.8rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:5px;">
                            <i class="ph-bold ph-download-simple"></i> Baixar
                        </button>
                        <button type="button" onclick="document.getElementById('cp-lightbox-modal')?.remove()" style="background:#e2e8f0;color:#334155;border:none;border-radius:8px;width:32px;height:32px;cursor:pointer;font-size:1.1rem;font-weight:700;">&times;</button>
                    </div>
                </div>
                <div style="padding:18px;background:#0f172a;display:flex;align-items:center;justify-content:center;overflow:auto;">
                    <img src="${escHtml(url)}" alt="${nomeHtml}" style="max-width:86vw;max-height:76vh;object-fit:contain;border-radius:8px;">
                </div>
            </div>
        `;
        document.body.appendChild(ov);
    };

    window._cpVerTextoVinculado = function (textoId) {
        const t = state.textos.find(x => Number(x.id) === Number(textoId));
        if (!t) return;
        const old = document.getElementById('cp-preview-texto-modal');
        if (old) old.remove();
        const ov = document.createElement('div');
        ov.id = 'cp-preview-texto-modal';
        ov.className = 'cp-modal-overlay';
        ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
        ov.innerHTML = `
            <div style="background:#fff;border-radius:14px;width:100%;max-width:560px;box-shadow:0 20px 50px rgba(15,23,42,0.35);overflow:hidden;">
                <div style="padding:14px 18px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;background:#f8fafc;">
                    <div style="font-weight:800;font-size:0.96rem;color:#0f172a;">📝 ${escHtml(t.titulo)}</div>
                    <button type="button" onclick="document.getElementById('cp-preview-texto-modal')?.remove()" style="border:none;background:#e2e8f0;color:#334155;width:30px;height:30px;border-radius:8px;cursor:pointer;font-weight:700;">&times;</button>
                </div>
                <div style="padding:16px 18px;">
                    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;font-size:0.86rem;color:#1e293b;white-space:pre-wrap;max-height:50vh;overflow-y:auto;line-height:1.5;">${escHtml(t.conteudo)}</div>
                    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
                        <button type="button" onclick="window._cpCopiarTexto(${t.id}, this)" style="background:#16a34a;color:#fff;border:none;border-radius:8px;padding:8px 16px;font-size:0.84rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px;">
                            <i class="ph-bold ph-copy"></i> Copiar Texto
                        </button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(ov);
    };

    // ── Upload Múltiplo / Drag & Drop / Ctrl+V ────────────────────────────────
    async function enviarListaArquivosMidia(filesList, opcoes = {}) {
        if (!usuarioPodeEditarPadrao()) {
            mostrarToastPadrao('Seu perfil possui apenas permissão de visualização na tela Padrão.', 'error');
            return [];
        }
        const arquivos = Array.from(filesList || []).filter(f => f && f.size > 0);
        if (arquivos.length === 0) return [];
        if (state.enviandoMidias) {
            mostrarToastPadrao('Aguarde o envio atual terminar...', 'info');
            return [];
        }

        state.enviandoMidias = true;
        const escopo = opcoes.escopo === 'texto' ? 'texto' : 'biblioteca';
        const btnRef = opcoes.btnRef || document.getElementById('cp-lbl-upload-zone') || document.getElementById('cp-btn-painel-upload');
        if (btnRef && typeof window.ativarLoadingBotao === 'function') {
            window.ativarLoadingBotao(btnRef, `Anexando (${arquivos.length})...`);
        }
        const toastLoad = mostrarToastPadrao(`Enviando ${arquivos.length} arquivo(s)...`, 'info');

        try {
            // Pré-gerar miniaturas locais em paralelo para exibição instantânea sem piscar
            const thumbsLocaisProm = (typeof window.gerarMiniaturaArquivoLocal === 'function')
                ? Promise.all(arquivos.map(f => window.gerarMiniaturaArquivoLocal(f).catch(() => null)))
                : Promise.resolve([]);

            let pastaDestino = null;
            if (escopo === 'biblioteca') {
                pastaDestino = opcoes.pastaId !== undefined ? opcoes.pastaId : null;
                if (pastaDestino === null) {
                    const selEl = document.getElementById('cp-upload-pasta-destino');
                    if (selEl && selEl.value) {
                        pastaDestino = parseInt(selEl.value, 10) || null;
                    } else if (typeof state.pastaMidiaSelecionada === 'number') {
                        pastaDestino = state.pastaMidiaSelecionada;
                    }
                }
            }

            const formData = new FormData();
            formData.append('escopo', escopo);
            if (pastaDestino) formData.append('pasta_id', String(pastaDestino));
            if (opcoes.exclusivoTextoId) formData.append('exclusivo_texto_id', String(opcoes.exclusivoTextoId));
            if (Array.isArray(opcoes.textoIds) && opcoes.textoIds.length > 0) {
                formData.append('texto_ids', JSON.stringify(opcoes.textoIds));
            }

            const agora = new Date();
            const stamp = `${String(agora.getDate()).padStart(2, '0')}-${String(agora.getMonth() + 1).padStart(2, '0')}-${agora.getFullYear()} ${String(agora.getHours()).padStart(2, '0')}h${String(agora.getMinutes()).padStart(2, '0')}m${String(agora.getSeconds()).padStart(2, '0')}s`;

            arquivos.forEach((file, idx) => {
                let nome = file.name || '';
                if (!nome || /^image\.(png|jpe?g|webp)$/i.test(nome)) {
                    const ext = (file.type === 'application/pdf') ? '.pdf' : (file.type === 'image/jpeg' ? '.jpg' : '.png');
                    nome = `Imagem colada ${stamp}${arquivos.length > 1 ? ' (' + (idx + 1) + ')' : ''}${ext}`;
                }
                formData.append('arquivos', file, nome);
            });

            const res = await fetch(`${getApiBase()}/comercial-padrao/midias/upload`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${getToken()}` },
                body: formData
            });
            let data = {};
            try { data = await res.json(); } catch (_) {}
            if (!res.ok) throw new Error(data.error || 'Erro ao enviar mídias.');

            const criadas = Array.isArray(data.midias) ? data.midias : [];
            const thumbsLocais = await thumbsLocaisProm;
            if (typeof window.registrarCacheMiniaturaDocumento === 'function') {
                criadas.forEach((m, idx) => {
                    if (m && m.id && thumbsLocais[idx]) {
                        window.registrarCacheMiniaturaDocumento('cp-midia-' + m.id, thumbsLocais[idx]);
                    }
                });
            }

            await carregarDadosPadrao(true);
            if (toastLoad) toastLoad.remove();
            mostrarToastPadrao(`${criadas.length || arquivos.length} arquivo(s) anexado(s) com sucesso!`);
            return criadas;
        } catch (err) {
            if (toastLoad) toastLoad.remove();
            mostrarToastPadrao(err.message || 'Erro no upload de mídias.', 'error');
            return [];
        } finally {
            state.enviandoMidias = false;
            if (btnRef && typeof window.restaurarLoadingBotao === 'function') {
                window.restaurarLoadingBotao(btnRef);
            }
        }
    }

    window._cpEnviarArquivosInput = async function (inputEl, btnId) {
        if (!inputEl || !inputEl.files || inputEl.files.length === 0) return;
        const files = Array.from(inputEl.files);
        const btn = btnId ? document.getElementById(btnId) : inputEl.closest('label');
        try {
            await enviarListaArquivosMidia(files, { btnRef: btn, escopo: 'biblioteca' });
        } finally {
            try { inputEl.value = ''; } catch (_) {}
        }
    };

    window._cpOnDropMidias = async function (event, zoneEl) {
        event.preventDefault();
        if (zoneEl) zoneEl.classList.remove('drag-over');
        const dt = event.dataTransfer;
        if (!dt || !dt.files || dt.files.length === 0) return;
        await enviarListaArquivosMidia(dt.files, { escopo: 'biblioteca' });
    };

    window._cpColarDaAreaTransferencia = async function (btnEl) {
        if (!navigator.clipboard || !navigator.clipboard.read) {
            mostrarToastPadrao('Pressione Ctrl + V no teclado para colar as mídias copiadas.', 'info');
            return;
        }
        try {
            const items = await navigator.clipboard.read();
            const files = [];
            for (const item of items) {
                const imgType = item.types.find(t => t.startsWith('image/')) || item.types.find(t => t === 'application/pdf');
                if (imgType) {
                    const blob = await item.getType(imgType);
                    const ext = imgType === 'application/pdf' ? '.pdf' : (imgType === 'image/jpeg' ? '.jpg' : '.png');
                    files.push(new File([blob], `image${ext}`, { type: imgType }));
                }
            }
            if (files.length === 0) {
                mostrarToastPadrao('Nenhuma imagem encontrada na área de transferência. Copie uma imagem e pressione Ctrl+V.', 'error');
                return;
            }
            await enviarListaArquivosMidia(files, { btnRef: btnEl, escopo: 'biblioteca' });
        } catch (_) {
            mostrarToastPadrao('Pressione Ctrl + V diretamente na tela para colar sua imagem ou arquivo.', 'info');
        }
    };

    // Listener global de Ctrl+V (ativo dentro de Mídias ou dentro de um modal de Texto)
    function instalarListenerPasteGlobal() {
        if (window._cpPasteListenerInstalled) return;
        window._cpPasteListenerInstalled = true;

        document.addEventListener('paste', async (e) => {
            if (!usuarioPodeEditarPadrao()) return;
            const viewEl = document.getElementById('view-comercial-padrao');
            const telaAtiva = viewEl && viewEl.classList.contains('active');
            const modalTexto = document.getElementById('cp-modal-texto');
            const modalVincMid = document.getElementById('cp-modal-vinc-midias');
            if (!modalTexto && !modalVincMid && !(telaAtiva && state.abaAtiva === 'midias')) return;

            const cd = e.clipboardData;
            if (!cd) return;

            const arquivosColados = [];
            const seenKeys = new Set();
            if (cd.items && cd.items.length > 0) {
                for (let i = 0; i < cd.items.length; i++) {
                    const it = cd.items[i];
                    if (it.kind === 'file') {
                        const f = it.getAsFile();
                        if (f && f.size > 0) {
                            const k = `${f.name}|${f.size}|${f.type}`;
                            if (!seenKeys.has(k)) {
                                seenKeys.add(k);
                                arquivosColados.push(f);
                            }
                        }
                    }
                }
            }
            if (cd.files && cd.files.length > 0) {
                for (let i = 0; i < cd.files.length; i++) {
                    const f = cd.files[i];
                    if (f && f.size > 0) {
                        const k = `${f.name}|${f.size}|${f.type}`;
                        if (!seenKeys.has(k)) {
                            seenKeys.add(k);
                            arquivosColados.push(f);
                        }
                    }
                }
            }

            // Se não há arquivos (ex.: usuário colando texto puro num input/textarea), deixar comportamento normal
            if (arquivosColados.length === 0) return;

            e.preventDefault();

            // Se estiver dentro do modal de Novo/Editar Texto, anexa exclusivamente a este texto!
            if (modalTexto) {
                const criadas = await enviarListaArquivosMidia(arquivosColados, {
                    escopo: 'texto',
                    exclusivoTextoId: state.modalTextoIdAtual || null,
                    btnRef: document.getElementById('cp-modal-txt-upload-lbl')
                });
                criadas.forEach(m => {
                    state.modalTextoMidiasSel.add(Number(m.id));
                    state.modalTextoRascunhoUploadIds.add(Number(m.id));
                });
                renderSeletorMidiasDentroModalTexto();
                return;
            }

            // Se estiver dentro do modal rápido de Mídias de um Texto existente, anexa exclusivamente a este texto!
            if (modalVincMid && state.modalVincMidiasTextoId) {
                const criadas = await enviarListaArquivosMidia(arquivosColados, {
                    escopo: 'texto',
                    exclusivoTextoId: state.modalVincMidiasTextoId,
                    textoIds: [state.modalVincMidiasTextoId],
                    btnRef: document.getElementById('cp-vinc-mid-upload-lbl')
                });
                criadas.forEach(m => state.modalTextoMidiasSel.add(Number(m.id)));
                renderListaCheckboxMidiasModal('cp-vinc-midias-lista', 'cp-vinc-midias-busca', 'cp-vinc-midias-pasta', state.modalVincMidiasTextoId);
                return;
            }

            // Aba Mídias aberta: envia direto para a pasta de mídia selecionada na biblioteca
            await enviarListaArquivosMidia(arquivosColados, { escopo: 'biblioteca' });
        });
    }

    // ── Filtros e Seleção de Pastas ───────────────────────────────────────────
    window._cpMudarAba = function (aba) {
        state.abaAtiva = aba;
        renderCorpoPadrao();
    };

    window._cpSelecionarPasta = function (tipo, valor) {
        if (tipo === 'texto') {
            state.pastaTextoSelecionada = valor;
            atualizarSidebarPastasDom('texto');
            atualizarListaTextosDom();
        } else {
            state.pastaMidiaSelecionada = valor;
            atualizarSidebarPastasDom('midia');
            atualizarListaMidiasDom();
        }
    };

    window._cpFiltrarPastas = function (tipo, valor) {
        if (tipo === 'texto') {
            state.buscaPastaTexto = valor;
            atualizarSidebarPastasDom('texto');
        } else {
            state.buscaPastaMidia = valor;
            atualizarSidebarPastasDom('midia');
        }
    };

    window._cpFiltrarTextos = function (valor) {
        state.buscaTexto = valor;
        atualizarListaTextosDom();
    };

    window._cpFiltrarMidias = function (valor) {
        state.buscaMidia = valor;
        atualizarListaMidiasDom();
    };

    window._cpMudarFiltroTipoMidia = function (valor) {
        state.filtroTipoMidia = valor;
        atualizarListaMidiasDom();
    };

    // ── Modal: Criar / Editar Pasta ───────────────────────────────────────────
    window._cpAbrirModalPasta = function (tipo, pastaId) {
        if (!usuarioPodeEditarPadrao()) return;
        const old = document.getElementById('cp-modal-pasta');
        if (old) old.remove();

        const pasta = pastaId ? state.pastas.find(p => Number(p.id) === Number(pastaId)) : null;
        const corDefault = pasta ? (pasta.cor || '#7048e8') : (tipo === 'midia' ? '#0f766e' : '#7048e8');
        const cores = ['#7048e8', '#0f766e', '#2563eb', '#16a34a', '#e67700', '#dc2626', '#db2777', '#475569'];

        const ov = document.createElement('div');
        ov.id = 'cp-modal-pasta';
        ov.className = 'cp-modal-overlay';
        ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
        ov.innerHTML = `
            <div style="background:#fff;border-radius:14px;width:100%;max-width:420px;box-shadow:0 20px 50px rgba(15,23,42,0.32);overflow:hidden;">
                <div style="padding:14px 18px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;background:#f8fafc;">
                    <div style="font-weight:800;font-size:0.96rem;color:#0f172a;">
                        <i class="ph-fill ph-folder-plus" style="color:${corDefault};"></i>
                        ${pasta ? 'Editar Pasta' : (tipo === 'midia' ? 'Nova Pasta de Mídias' : 'Nova Pasta de Textos')}
                    </div>
                    <button type="button" onclick="document.getElementById('cp-modal-pasta')?.remove()" style="border:none;background:#e2e8f0;color:#334155;width:28px;height:28px;border-radius:7px;cursor:pointer;font-weight:700;">&times;</button>
                </div>
                <div style="padding:16px 18px;">
                    <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:5px;">Nome da Pasta *</label>
                    <input type="text" id="cp-inp-pasta-nome" value="${escHtml(pasta ? pasta.nome : '')}" placeholder="Ex: Banheiro Químico Obra, Catálogos..."
                        onkeydown="if(event.key==='Enter'){event.preventDefault();document.getElementById('cp-btn-salvar-pasta')?.click();}"
                        style="width:100%;padding:9px 11px;border:1.5px solid #cbd5e1;border-radius:9px;font-size:0.88rem;box-sizing:border-box;outline:none;margin-bottom:12px;">

                    <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:6px;">Cor da Pasta</label>
                    <input type="hidden" id="cp-inp-pasta-cor" value="${escHtml(corDefault)}">
                    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
                        ${cores.map(c => `
                            <button type="button" class="cp-cor-swatch" data-cor="${c}" onclick="document.getElementById('cp-inp-pasta-cor').value='${c}';document.querySelectorAll('.cp-cor-swatch').forEach(b=>b.style.outline='none');this.style.outline='2.5px solid #0f172a';"
                                style="width:26px;height:26px;border-radius:50%;background:${c};border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,0.25);cursor:pointer;outline:${c === corDefault ? '2.5px solid #0f172a' : 'none'};"></button>
                        `).join('')}
                    </div>

                    <div style="display:flex;justify-content:flex-end;gap:8px;">
                        <button type="button" onclick="document.getElementById('cp-modal-pasta')?.remove()" style="background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;border-radius:8px;padding:8px 14px;font-size:0.83rem;font-weight:600;cursor:pointer;">Cancelar</button>
                        <button type="button" id="cp-btn-salvar-pasta" onclick="window._cpSalvarPasta('${tipo}', ${pasta ? pasta.id : 'null'}, this)"
                            style="background:#7048e8;color:#fff;border:none;border-radius:8px;padding:8px 16px;font-size:0.83rem;font-weight:700;cursor:pointer;">
                            Salvar Pasta
                        </button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(ov);
        setTimeout(() => document.getElementById('cp-inp-pasta-nome')?.focus(), 40);
    };

    window._cpSalvarPasta = async function (tipo, pastaId, btnEl) {
        const nome = String(document.getElementById('cp-inp-pasta-nome')?.value || '').trim();
        const cor = String(document.getElementById('cp-inp-pasta-cor')?.value || '#7048e8').trim();
        if (!nome) {
            mostrarToastPadrao('Informe o nome da pasta.', 'error');
            return;
        }
        const exec = async () => {
            const url = pastaId
                ? `${getApiBase()}/comercial-padrao/pastas/${pastaId}`
                : `${getApiBase()}/comercial-padrao/pastas`;
            const res = await fetch(url, {
                method: pastaId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
                body: JSON.stringify({ nome, tipo, cor })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao salvar pasta.');
            if (!pastaId && data.pasta && data.pasta.id) {
                if (tipo === 'texto') state.pastaTextoSelecionada = Number(data.pasta.id);
                else state.pastaMidiaSelecionada = Number(data.pasta.id);
            }
            await carregarDadosPadrao(true);
            document.getElementById('cp-modal-pasta')?.remove();
            mostrarToastPadrao(pastaId ? 'Pasta atualizada!' : 'Pasta criada!');
        };

        try {
            if (typeof window.executarComLoadingBotao === 'function') {
                await window.executarComLoadingBotao(btnEl, 'Salvando...', exec);
            } else {
                await exec();
            }
        } catch (err) {
            mostrarToastPadrao(err.message || 'Erro ao salvar pasta.', 'error');
        }
    };

    window._cpExcluirPasta = async function (pastaId) {
        if (!usuarioPodeEditarPadrao()) return;
        const pasta = state.pastas.find(p => Number(p.id) === Number(pastaId));
        if (!pasta) return;
        const confirmar = typeof Swal !== 'undefined'
            ? (await Swal.fire({
                title: 'Excluir pasta?',
                text: `A pasta "${pasta.nome}" será removida e seus itens ficarão em "Sem pasta" (nenhum texto ou mídia será apagado).`,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#ef4444',
                cancelButtonText: 'Cancelar',
                confirmButtonText: 'Sim, excluir pasta'
            })).isConfirmed
            : window.confirm(`Excluir a pasta "${pasta.nome}"? Os itens continuarão salvos em "Sem pasta".`);
        if (!confirmar) return;

        try {
            const res = await fetch(`${getApiBase()}/comercial-padrao/pastas/${pastaId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${getToken()}` }
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao excluir pasta.');
            await carregarDadosPadrao(true);
            mostrarToastPadrao('Pasta excluída!');
        } catch (err) {
            mostrarToastPadrao(err.message || 'Erro ao excluir pasta.', 'error');
        }
    };

    // ── Modal: Novo / Editar Texto (+ Anexo exclusivo deste texto com miniatura real e vínculo opcional com Mídias) ──
    function renderListaCheckboxMidiasModal(listId, searchInputId, folderSelectId, textoIdPermitido = null) {
        const listEl = document.getElementById(listId);
        if (!listEl) return;

        const termo = normBusca(document.getElementById(searchInputId)?.value || '');
        const pastaFiltro = document.getElementById(folderSelectId)?.value || 'todas';

        const filtradas = state.midias.filter(m => {
            const pertenceAEsteTexto = textoIdPermitido && Number(m.exclusivo_texto_id) === Number(textoIdPermitido);
            // Nunca listar mídias que foram anexadas exclusivamente dentro de OUTRO texto
            if (!ehMidiaBiblioteca(m) && !pertenceAEsteTexto) return false;
            if (pastaFiltro === 'sem_pasta' && m.pasta_id) return false;
            if (pastaFiltro !== 'todas' && pastaFiltro !== 'sem_pasta' && String(m.pasta_id) !== String(pastaFiltro)) return false;
            if (!termo) return true;
            const pastaNome = obterNomePasta(m.pasta_id);
            return normBusca(`${m.titulo} ${m.original_name} ${pastaNome}`).includes(termo);
        });

        const countEl = document.getElementById(listId + '-count');
        if (countEl) countEl.textContent = `${state.modalTextoMidiasSel.size} selecionada(s)`;

        if (filtradas.length === 0) {
            listEl.innerHTML = `<div style="grid-column:1/-1;padding:14px;text-align:center;color:#94a3b8;font-size:0.79rem;">Nenhuma mídia da aba Mídias encontrada para este filtro.</div>`;
            return;
        }

        listEl.innerHTML = filtradas.map(m => {
            const checked = state.modalTextoMidiasSel.has(Number(m.id));
            const nomeLimpo = normNomeArq(m.titulo || m.original_name, 'Mídia');
            const pastaNome = obterNomePasta(m.pasta_id);
            const ehExclusiva = !ehMidiaBiblioteca(m);
            const thumb = montarImgMiniaturaMidiaHtml(m, {
                largura: '44px',
                altura: '48px',
                borderRadius: '6px',
                onClickJs: ''
            });

            return `
                <label style="display:flex;align-items:center;gap:9px;padding:7px 9px;border:1.5px solid ${checked ? '#7048e8' : '#e2e8f0'};background:${checked ? '#f3f0ff' : '#fff'};border-radius:9px;cursor:pointer;transition:all 0.12s;">
                    <input type="checkbox" ${checked ? 'checked' : ''} onchange="window._cpToggleSelMidiaModal(${m.id}, this.checked, '${listId}', '${searchInputId}', '${folderSelectId}', ${textoIdPermitido ? Number(textoIdPermitido) : 'null'})"
                        style="width:16px;height:16px;accent-color:#7048e8;cursor:pointer;margin:0;flex-shrink:0;">
                    ${thumb}
                    <div style="min-width:0;flex:1;">
                        <div style="font-size:0.8rem;font-weight:700;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escHtml(nomeLimpo)}">${escHtml(nomeLimpo)}</div>
                        <div style="font-size:0.7rem;color:#64748b;">${m.eh_imagem ? '🖼️ Imagem' : '📄 PDF'}${ehExclusiva ? ' • 📎 Anexo deste texto' : (pastaNome ? ' • 📁 ' + escHtml(pastaNome) : ' • Biblioteca')}</div>
                    </div>
                </label>
            `;
        }).join('');

        if (typeof window.hidratarMiniaturasDocumentos === 'function') {
            window.hidratarMiniaturasDocumentos(listEl);
        }
    }

    function renderSeletorMidiasDentroModalTexto() {
        const anexadasGrid = document.getElementById('cp-modal-txt-anexadas-grid');
        const countEl = document.getElementById('cp-modal-txt-midias-list-count');
        const btnToggleBib = document.getElementById('cp-btn-toggle-bib-texto');
        const boxBib = document.getElementById('cp-box-vinc-biblioteca-texto');

        const midiasPorId = {};
        state.midias.forEach(m => { midiasPorId[Number(m.id)] = m; });
        const selecionadas = Array.from(state.modalTextoMidiasSel)
            .map(id => midiasPorId[Number(id)])
            .filter(Boolean);

        if (countEl) countEl.textContent = `${selecionadas.length} anexada(s)`;

        if (anexadasGrid) {
            if (selecionadas.length === 0) {
                anexadasGrid.innerHTML = `
                    <div style="grid-column:1/-1;padding:14px 12px;text-align:center;background:#fff;border:1.5px dashed #cbd5e1;border-radius:10px;color:#64748b;font-size:0.8rem;">
                        Nenhum arquivo anexado a este texto. Clique em <b>+ Anexar Mídia</b> ou pressione <b>Ctrl + V</b> para anexar documentos/imagens exclusivos deste texto.
                    </div>
                `;
            } else {
                anexadasGrid.innerHTML = selecionadas.map(m => {
                    const nomeLimpo = normNomeArq(m.titulo || m.original_name, 'Arquivo');
                    const nomeHtml = escHtml(nomeLimpo);
                    const ehExclusiva = !ehMidiaBiblioteca(m);
                    const thumbHtml = montarImgMiniaturaMidiaHtml(m, {
                        largura: '48px',
                        altura: '52px',
                        borderRadius: '7px',
                        onClickJs: `window._cpVisualizarMidia(${m.id})`
                    });
                    return `
                        <div style="display:flex;align-items:center;gap:9px;padding:7px 9px;background:#fff;border:1.5px solid #d0bfff;border-radius:10px;">
                            ${thumbHtml}
                            <div style="min-width:0;flex:1;">
                                <div onclick="window._cpVisualizarMidia(${m.id})" style="font-size:0.8rem;font-weight:700;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;" title="Clique para visualizar: ${nomeHtml}">${nomeHtml}</div>
                                <div style="font-size:0.7rem;color:#64748b;">${m.eh_imagem ? '🖼️ Imagem' : '📄 PDF'} • ${ehExclusiva ? 'Anexo deste texto' : 'Vinculada de Mídias'}</div>
                            </div>
                            <button type="button" onclick="window._cpRemoverMidiaDoModalTexto(${m.id})" title="Remover deste texto"
                                style="border:none;background:#fef2f2;color:#dc2626;width:26px;height:26px;border-radius:7px;cursor:pointer;font-weight:800;font-size:0.9rem;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;">&times;</button>
                        </div>
                    `;
                }).join('');

                if (typeof window.hidratarMiniaturasDocumentos === 'function') {
                    window.hidratarMiniaturasDocumentos(anexadasGrid);
                }
            }
        }

        const qtdBib = state.midias.filter(ehMidiaBiblioteca).length;
        if (btnToggleBib) {
            btnToggleBib.style.display = qtdBib > 0 ? 'inline-flex' : 'none';
            btnToggleBib.innerHTML = state.mostrarVincBibliotecaNoTexto
                ? `<i class="ph-bold ph-caret-up"></i> Ocultar Mídias da Biblioteca`
                : `<i class="ph-bold ph-link"></i> Vincular da aba Mídias (${qtdBib})`;
        }
        if (boxBib) {
            boxBib.style.display = (state.mostrarVincBibliotecaNoTexto && qtdBib > 0) ? 'block' : 'none';
            if (state.mostrarVincBibliotecaNoTexto && qtdBib > 0) {
                renderListaCheckboxMidiasModal('cp-modal-txt-midias-list', 'cp-modal-txt-midias-busca', 'cp-modal-txt-midias-pasta', null);
            }
        }
    }

    window._cpToggleVincBibliotecaNoTexto = function () {
        state.mostrarVincBibliotecaNoTexto = !state.mostrarVincBibliotecaNoTexto;
        renderSeletorMidiasDentroModalTexto();
    };

    window._cpRemoverMidiaDoModalTexto = async function (midiaId) {
        const idNum = Number(midiaId);
        state.modalTextoMidiasSel.delete(idNum);
        // Se foi enviada como rascunho ainda não salvo nesta abertura do modal, remove do banco (R2 preservado!)
        if (state.modalTextoRascunhoUploadIds.has(idNum)) {
            state.modalTextoRascunhoUploadIds.delete(idNum);
            try {
                await fetch(`${getApiBase()}/comercial-padrao/midias/${idNum}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${getToken()}` }
                });
                state.midias = state.midias.filter(m => Number(m.id) !== idNum);
            } catch (_) {}
        }
        renderSeletorMidiasDentroModalTexto();
    };

    window._cpFecharModalTexto = async function (foiSalvo = false) {
        document.getElementById('cp-modal-texto')?.remove();
        const rascunhos = Array.from(state.modalTextoRascunhoUploadIds || []);
        state.modalTextoRascunhoUploadIds = new Set();
        state.modalTextoIdAtual = null;
        state.mostrarVincBibliotecaNoTexto = false;

        if (!foiSalvo && rascunhos.length > 0) {
            for (const mId of rascunhos) {
                try {
                    await fetch(`${getApiBase()}/comercial-padrao/midias/${mId}`, {
                        method: 'DELETE',
                        headers: { 'Authorization': `Bearer ${getToken()}` }
                    });
                } catch (_) {}
            }
            await carregarDadosPadrao(true);
        }
    };

    window._cpToggleSelMidiaModal = function (midiaId, isChecked, listId, searchInputId, folderSelectId, textoIdPermitido = null) {
        const idNum = Number(midiaId);
        if (isChecked) state.modalTextoMidiasSel.add(idNum);
        else state.modalTextoMidiasSel.delete(idNum);
        if (document.getElementById('cp-modal-texto')) {
            renderSeletorMidiasDentroModalTexto();
        } else {
            renderListaCheckboxMidiasModal(listId, searchInputId, folderSelectId, textoIdPermitido);
        }
    };

    window._cpUploadDentroModalTexto = async function (inputEl) {
        if (!inputEl || !inputEl.files || inputEl.files.length === 0) return;
        const files = Array.from(inputEl.files);
        try {
            const criadas = await enviarListaArquivosMidia(files, {
                escopo: 'texto',
                exclusivoTextoId: state.modalTextoIdAtual || null,
                btnRef: document.getElementById('cp-modal-txt-upload-lbl')
            });
            criadas.forEach(m => {
                state.modalTextoMidiasSel.add(Number(m.id));
                state.modalTextoRascunhoUploadIds.add(Number(m.id));
            });
            renderSeletorMidiasDentroModalTexto();
        } finally {
            try { inputEl.value = ''; } catch (_) {}
        }
    };

    window._cpAbrirModalTexto = function (textoId) {
        if (!usuarioPodeEditarPadrao()) return;
        const old = document.getElementById('cp-modal-texto');
        if (old) old.remove();

        const texto = textoId ? state.textos.find(t => Number(t.id) === Number(textoId)) : null;
        state.modalTextoIdAtual = texto ? Number(texto.id) : null;
        state.modalTextoRascunhoUploadIds = new Set();
        state.mostrarVincBibliotecaNoTexto = false;
        state.modalTextoMidiasSel = new Set((texto && Array.isArray(texto.midia_ids)) ? texto.midia_ids.map(Number) : []);

        const pastaInicial = texto
            ? (texto.pasta_id || '')
            : (typeof state.pastaTextoSelecionada === 'number' ? state.pastaTextoSelecionada : '');

        const pastasTexto = state.pastas.filter(p => p.tipo === 'texto');
        const pastasMidia = state.pastas.filter(p => p.tipo === 'midia');

        const optsPastaTexto = `<option value="">Sem pasta</option>` + pastasTexto.map(p =>
            `<option value="${p.id}" ${String(p.id) === String(pastaInicial) ? 'selected' : ''}>📁 ${escHtml(p.nome)}</option>`
        ).join('');

        const optsFiltroPastaMidia = `<option value="todas">Todas as pastas de mídias</option><option value="sem_pasta">Sem pasta</option>` +
            pastasMidia.map(p => `<option value="${p.id}">📁 ${escHtml(p.nome)}</option>`).join('');

        const ov = document.createElement('div');
        ov.id = 'cp-modal-texto';
        ov.className = 'cp-modal-overlay';
        ov.onclick = (e) => { if (e.target === ov) window._cpFecharModalTexto(false); };
        ov.innerHTML = `
            <div style="background:#fff;border-radius:16px;width:100%;max-width:780px;max-height:92vh;display:flex;flex-direction:column;box-shadow:0 25px 60px rgba(15,23,42,0.36);overflow:hidden;">
                <div style="padding:14px 20px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;background:#f8fafc;flex-shrink:0;">
                    <div style="font-weight:800;font-size:1rem;color:#0f172a;display:flex;align-items:center;gap:8px;">
                        <i class="ph-fill ph-article" style="color:#7048e8;font-size:1.2rem;"></i>
                        ${texto ? 'Editar Texto Padrão' : 'Novo Texto Padrão'}
                    </div>
                    <button type="button" onclick="window._cpFecharModalTexto(false)" style="border:none;background:#e2e8f0;color:#334155;width:30px;height:30px;border-radius:8px;cursor:pointer;font-weight:700;">&times;</button>
                </div>

                <div style="padding:16px 20px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;">
                    <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:10px;">
                        <div>
                            <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;">Título de Identificação *</label>
                            <input type="text" id="cp-inp-texto-titulo" value="${escHtml(texto ? texto.titulo : '')}" placeholder="Ex: Apresentação Banheiro Luxo, Dados para PIX..."
                                style="width:100%;padding:8px 11px;border:1.5px solid #cbd5e1;border-radius:9px;font-size:0.86rem;box-sizing:border-box;outline:none;">
                        </div>
                        <div>
                            <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;">Pasta do Texto</label>
                            <select id="cp-inp-texto-pasta" style="width:100%;padding:8px 10px;border:1.5px solid #cbd5e1;border-radius:9px;font-size:0.86rem;background:#fff;box-sizing:border-box;">
                                ${optsPastaTexto}
                            </select>
                        </div>
                    </div>

                    <div>
                        <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;">Conteúdo do Texto (pronto para copiar e enviar ao cliente) *</label>
                        <textarea id="cp-inp-texto-conteudo" rows="6" placeholder="Digite aqui a mensagem completa..."
                            style="width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.87rem;box-sizing:border-box;resize:vertical;line-height:1.48;outline:none;">${escHtml(texto ? texto.conteudo : '')}</textarea>
                    </div>

                    <!-- Mídias anexadas exclusivamente a este texto (+ vínculo opcional com biblioteca de Mídias) -->
                    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px;">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                            <div style="display:flex;align-items:center;gap:6px;">
                                <i class="ph-bold ph-paperclip" style="color:#7048e8;"></i>
                                <span style="font-size:0.82rem;font-weight:800;color:#0f172a;">Mídias deste Texto</span>
                                <span id="cp-modal-txt-midias-list-count" style="background:#ede9fe;color:#5f3dc4;border-radius:999px;padding:1px 8px;font-size:0.72rem;font-weight:700;">0 anexada(s)</span>
                            </div>
                            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                                <button type="button" id="cp-btn-toggle-bib-texto" onclick="window._cpToggleVincBibliotecaNoTexto()"
                                    style="background:#fff;color:#5f3dc4;border:1px solid #c4b5fd;border-radius:7px;padding:5px 10px;font-size:0.74rem;font-weight:700;cursor:pointer;display:none;align-items:center;gap:4px;">
                                    <i class="ph-bold ph-link"></i> Vincular da aba Mídias
                                </button>
                                <label id="cp-modal-txt-upload-lbl" style="background:#0f766e;color:#fff;border-radius:7px;padding:5px 10px;font-size:0.75rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;margin:0;" title="Anexar arquivo exclusivo deste texto (ou colar com Ctrl+V)">
                                    <i class="ph-bold ph-upload-simple"></i> + Anexar Mídia (ou Ctrl+V)
                                    <input type="file" multiple accept="image/*,application/pdf,.pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg" style="display:none;" onchange="window._cpUploadDentroModalTexto(this)">
                                </label>
                            </div>
                        </div>

                        <div id="cp-modal-txt-anexadas-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;"></div>

                        <div id="cp-box-vinc-biblioteca-texto" style="display:none;margin-top:10px;padding-top:10px;border-top:1px dashed #cbd5e1;">
                            <div style="font-size:0.75rem;font-weight:700;color:#475569;margin-bottom:6px;">Selecionar mídia compartilhada da aba Mídias:</div>
                            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                                <input type="text" id="cp-modal-txt-midias-busca" placeholder="Pesquisar mídia da aba Mídias..." autocomplete="off"
                                    oninput="window._cpFiltrarMidiasModalTexto()"
                                    style="flex:1;min-width:180px;padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.8rem;background:#fff;outline:none;">
                                <select id="cp-modal-txt-midias-pasta" onchange="window._cpFiltrarMidiasModalTexto()"
                                    style="padding:6px 9px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.78rem;background:#fff;">
                                    ${optsFiltroPastaMidia}
                                </select>
                            </div>
                            <div id="cp-modal-txt-midias-list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:6px;max-height:180px;overflow-y:auto;"></div>
                        </div>
                    </div>
                </div>

                <div style="padding:12px 20px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:flex-end;gap:8px;flex-shrink:0;">
                    <button type="button" onclick="window._cpFecharModalTexto(false)" style="background:#fff;color:#475569;border:1px solid #cbd5e1;border-radius:9px;padding:8px 15px;font-size:0.84rem;font-weight:600;cursor:pointer;">Cancelar</button>
                    <button type="button" id="cp-btn-salvar-texto" onclick="window._cpSalvarTexto(${texto ? texto.id : 'null'}, this)"
                        style="background:#7048e8;color:#fff;border:none;border-radius:9px;padding:8px 18px;font-size:0.84rem;font-weight:700;cursor:pointer;">
                        Salvar Texto
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(ov);
        renderSeletorMidiasDentroModalTexto();
        setTimeout(() => document.getElementById('cp-inp-texto-titulo')?.focus(), 40);
    };

    window._cpFiltrarMidiasModalTexto = function () {
        renderListaCheckboxMidiasModal('cp-modal-txt-midias-list', 'cp-modal-txt-midias-busca', 'cp-modal-txt-midias-pasta', null);
    };

    window._cpSalvarTexto = async function (textoId, btnEl) {
        const titulo = String(document.getElementById('cp-inp-texto-titulo')?.value || '').trim();
        const conteudo = String(document.getElementById('cp-inp-texto-conteudo')?.value || '');
        const pastaVal = document.getElementById('cp-inp-texto-pasta')?.value || '';
        const pasta_id = pastaVal ? (parseInt(pastaVal, 10) || null) : null;
        const midia_ids = Array.from(state.modalTextoMidiasSel);

        if (!titulo) {
            mostrarToastPadrao('Informe o título do texto.', 'error');
            return;
        }
        if (!conteudo.trim()) {
            mostrarToastPadrao('Digite o conteúdo do texto.', 'error');
            return;
        }

        const exec = async () => {
            const url = textoId
                ? `${getApiBase()}/comercial-padrao/textos/${textoId}`
                : `${getApiBase()}/comercial-padrao/textos`;
            const res = await fetch(url, {
                method: textoId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
                body: JSON.stringify({ titulo, conteudo, pasta_id, midia_ids })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao salvar texto.');
            if (!textoId) state.abaAtiva = 'textos';
            state.modalTextoRascunhoUploadIds = new Set();
            await carregarDadosPadrao(true);
            await window._cpFecharModalTexto(true);
            mostrarToastPadrao(textoId ? 'Texto atualizado!' : 'Texto cadastrado!');
        };

        try {
            if (typeof window.executarComLoadingBotao === 'function') {
                await window.executarComLoadingBotao(btnEl, 'Salvando...', exec);
            } else {
                await exec();
            }
        } catch (err) {
            mostrarToastPadrao(err.message || 'Erro ao salvar texto.', 'error');
        }
    };

    window._cpExcluirTexto = async function (textoId) {
        if (!usuarioPodeEditarPadrao()) return;
        const texto = state.textos.find(t => Number(t.id) === Number(textoId));
        if (!texto) return;
        const confirmar = typeof Swal !== 'undefined'
            ? (await Swal.fire({
                title: 'Excluir texto?',
                text: `Deseja excluir o texto "${texto.titulo}"?`,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#ef4444',
                cancelButtonText: 'Cancelar',
                confirmButtonText: 'Sim, excluir'
            })).isConfirmed
            : window.confirm(`Excluir o texto "${texto.titulo}"?`);
        if (!confirmar) return;

        try {
            const res = await fetch(`${getApiBase()}/comercial-padrao/textos/${textoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${getToken()}` }
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao excluir texto.');
            await carregarDadosPadrao(true);
            mostrarToastPadrao('Texto excluído!');
        } catch (err) {
            mostrarToastPadrao(err.message || 'Erro ao excluir texto.', 'error');
        }
    };

    // ── Modal Rápido: Mídias de um Texto existente ────────────────────────────
    window._cpAbrirModalVincularMidiasAoTexto = function (textoId) {
        if (!usuarioPodeEditarPadrao()) return;
        const texto = state.textos.find(t => Number(t.id) === Number(textoId));
        if (!texto) return;
        const old = document.getElementById('cp-modal-vinc-midias');
        if (old) old.remove();

        state.modalVincMidiasTextoId = Number(texto.id);
        state.modalTextoMidiasSel = new Set((texto.midia_ids || []).map(Number));

        const pastasMidia = state.pastas.filter(p => p.tipo === 'midia');
        const optsFiltroPastaMidia = `<option value="todas">Todas as pastas de mídias</option><option value="sem_pasta">Sem pasta</option>` +
            pastasMidia.map(p => `<option value="${p.id}">📁 ${escHtml(p.nome)}</option>`).join('');

        const ov = document.createElement('div');
        ov.id = 'cp-modal-vinc-midias';
        ov.className = 'cp-modal-overlay';
        ov.onclick = (e) => { if (e.target === ov) { state.modalVincMidiasTextoId = null; ov.remove(); } };
        ov.innerHTML = `
            <div style="background:#fff;border-radius:15px;width:100%;max-width:680px;max-height:88vh;display:flex;flex-direction:column;box-shadow:0 24px 55px rgba(15,23,42,0.35);overflow:hidden;">
                <div style="padding:14px 18px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;background:#f8fafc;">
                    <div style="font-weight:800;font-size:0.95rem;color:#0f172a;">
                        📎 Mídias do Texto: <span style="color:#7048e8;">${escHtml(texto.titulo)}</span>
                    </div>
                    <button type="button" onclick="window._cpFecharModalVincMidias()" style="border:none;background:#e2e8f0;color:#334155;width:28px;height:28px;border-radius:7px;cursor:pointer;font-weight:700;">&times;</button>
                </div>
                <div style="padding:14px 18px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                        <span id="cp-vinc-midias-lista-count" style="background:#ede9fe;color:#5f3dc4;border-radius:999px;padding:2px 10px;font-size:0.76rem;font-weight:700;">0 selecionada(s)</span>
                        <label id="cp-vinc-mid-upload-lbl" style="background:#0f766e;color:#fff;border-radius:7px;padding:5px 10px;font-size:0.75rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;margin:0;">
                            <i class="ph-bold ph-upload-simple"></i> + Anexar Nova Mídia (ou Ctrl+V)
                            <input type="file" multiple accept="image/*,application/pdf,.pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg" style="display:none;" onchange="window._cpUploadDentroModalVincMidia(this)">
                        </label>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <input type="text" id="cp-vinc-midias-busca" placeholder="Pesquisar mídia por nome ou pasta..." autocomplete="off"
                            oninput="window._cpRefiltrarModalVincMidias()"
                            style="flex:1;min-width:180px;padding:7px 10px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:0.82rem;outline:none;">
                        <select id="cp-vinc-midias-pasta" onchange="window._cpRefiltrarModalVincMidias()"
                            style="padding:7px 10px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:0.8rem;background:#fff;">
                            ${optsFiltroPastaMidia}
                        </select>
                    </div>
                    <div id="cp-vinc-midias-lista" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:7px;max-height:50vh;overflow-y:auto;"></div>
                </div>
                <div style="padding:12px 18px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:flex-end;gap:8px;">
                    <button type="button" onclick="window._cpFecharModalVincMidias()" style="background:#fff;color:#475569;border:1px solid #cbd5e1;border-radius:8px;padding:7px 14px;font-size:0.83rem;font-weight:600;cursor:pointer;">Cancelar</button>
                    <button type="button" onclick="window._cpSalvarVinculosMidiasDoTexto(${texto.id}, this)"
                        style="background:#7048e8;color:#fff;border:none;border-radius:8px;padding:7px 16px;font-size:0.83rem;font-weight:700;cursor:pointer;">
                        Salvar Vínculos
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(ov);
        renderListaCheckboxMidiasModal('cp-vinc-midias-lista', 'cp-vinc-midias-busca', 'cp-vinc-midias-pasta', texto.id);
    };

    window._cpFecharModalVincMidias = function () {
        state.modalVincMidiasTextoId = null;
        document.getElementById('cp-modal-vinc-midias')?.remove();
    };

    window._cpRefiltrarModalVincMidias = function () {
        renderListaCheckboxMidiasModal('cp-vinc-midias-lista', 'cp-vinc-midias-busca', 'cp-vinc-midias-pasta', state.modalVincMidiasTextoId);
    };

    window._cpUploadDentroModalVincMidia = async function (inputEl) {
        if (!inputEl || !inputEl.files || inputEl.files.length === 0) return;
        const files = Array.from(inputEl.files);
        try {
            const criadas = await enviarListaArquivosMidia(files, {
                escopo: 'texto',
                exclusivoTextoId: state.modalVincMidiasTextoId || null,
                textoIds: state.modalVincMidiasTextoId ? [state.modalVincMidiasTextoId] : [],
                btnRef: document.getElementById('cp-vinc-mid-upload-lbl')
            });
            criadas.forEach(m => state.modalTextoMidiasSel.add(Number(m.id)));
            renderListaCheckboxMidiasModal('cp-vinc-midias-lista', 'cp-vinc-midias-busca', 'cp-vinc-midias-pasta', state.modalVincMidiasTextoId);
        } finally {
            try { inputEl.value = ''; } catch (_) {}
        }
    };

    window._cpSalvarVinculosMidiasDoTexto = async function (textoId, btnEl) {
        const exec = async () => {
            const res = await fetch(`${getApiBase()}/comercial-padrao/textos/${textoId}/vinculos`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
                body: JSON.stringify({ midia_ids: Array.from(state.modalTextoMidiasSel) })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao salvar vínculos.');
            await carregarDadosPadrao(true);
            window._cpFecharModalVincMidias();
            mostrarToastPadrao('Vínculos atualizados!');
        };
        try {
            if (typeof window.executarComLoadingBotao === 'function') {
                await window.executarComLoadingBotao(btnEl, 'Salvando...', exec);
            } else {
                await exec();
            }
        } catch (err) {
            mostrarToastPadrao(err.message || 'Erro ao salvar vínculos.', 'error');
        }
    };

    // ── Modal: Editar Mídia e/ou Vincular Textos a uma Mídia ──────────────────
    let _modalMidiaTextosSel = new Set();

    function renderListaCheckboxTextosModal() {
        const listEl = document.getElementById('cp-vinc-textos-lista');
        if (!listEl) return;
        const termo = normBusca(document.getElementById('cp-vinc-textos-busca')?.value || '');
        const pastaFiltro = document.getElementById('cp-vinc-textos-pasta')?.value || 'todas';

        const filtrados = state.textos.filter(t => {
            if (pastaFiltro === 'sem_pasta' && t.pasta_id) return false;
            if (pastaFiltro !== 'todas' && pastaFiltro !== 'sem_pasta' && String(t.pasta_id) !== String(pastaFiltro)) return false;
            if (!termo) return true;
            const pastaNome = obterNomePasta(t.pasta_id);
            return normBusca(`${t.titulo} ${t.conteudo} ${pastaNome}`).includes(termo);
        });

        const countEl = document.getElementById('cp-vinc-textos-count');
        if (countEl) countEl.textContent = `${_modalMidiaTextosSel.size} selecionado(s)`;

        if (filtrados.length === 0) {
            listEl.innerHTML = `<div style="padding:16px;text-align:center;color:#94a3b8;font-size:0.8rem;">Nenhum texto encontrado para este filtro.</div>`;
            return;
        }

        listEl.innerHTML = filtrados.map(t => {
            const checked = _modalMidiaTextosSel.has(Number(t.id));
            const pastaNome = obterNomePasta(t.pasta_id);
            const resumo = String(t.conteudo || '').replace(/\s+/g, ' ').trim().slice(0, 95);
            return `
                <label style="display:flex;align-items:flex-start;gap:9px;padding:8px 10px;border:1.5px solid ${checked ? '#7048e8' : '#e2e8f0'};background:${checked ? '#f3f0ff' : '#fff'};border-radius:9px;cursor:pointer;">
                    <input type="checkbox" ${checked ? 'checked' : ''} onchange="window._cpToggleSelTextoModal(${t.id}, this.checked)"
                        style="width:16px;height:16px;accent-color:#7048e8;cursor:pointer;margin-top:2px;flex-shrink:0;">
                    <div style="min-width:0;flex:1;">
                        <div style="font-size:0.82rem;font-weight:700;color:#0f172a;">${escHtml(t.titulo)} ${pastaNome ? `<span style="font-weight:600;color:#7048e8;font-size:0.72rem;">• 📁 ${escHtml(pastaNome)}</span>` : ''}</div>
                        <div style="font-size:0.74rem;color:#64748b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(resumo)}</div>
                    </div>
                </label>
            `;
        }).join('');
    }

    window._cpToggleSelTextoModal = function (textoId, isChecked) {
        const idNum = Number(textoId);
        if (isChecked) _modalMidiaTextosSel.add(idNum);
        else _modalMidiaTextosSel.delete(idNum);
        renderListaCheckboxTextosModal();
    };

    window._cpRefiltrarModalVincTextos = function () {
        renderListaCheckboxTextosModal();
    };

    function abrirModalMidiaUnificado(midiaId, focoVinculos) {
        if (!usuarioPodeEditarPadrao()) return;
        const m = state.midias.find(x => Number(x.id) === Number(midiaId));
        if (!m) return;
        const old = document.getElementById('cp-modal-midia-edit');
        if (old) old.remove();

        _modalMidiaTextosSel = new Set((m.texto_ids || []).map(Number));
        const pastasMidia = state.pastas.filter(p => p.tipo === 'midia');
        const pastasTexto = state.pastas.filter(p => p.tipo === 'texto');

        const optsPastaMidia = `<option value="">Sem pasta</option>` + pastasMidia.map(p =>
            `<option value="${p.id}" ${String(p.id) === String(m.pasta_id || '') ? 'selected' : ''}>📁 ${escHtml(p.nome)}</option>`
        ).join('');

        const optsFiltroPastaTexto = `<option value="todas">Todas as pastas de textos</option><option value="sem_pasta">Sem pasta</option>` +
            pastasTexto.map(p => `<option value="${p.id}">📁 ${escHtml(p.nome)}</option>`).join('');

        const ov = document.createElement('div');
        ov.id = 'cp-modal-midia-edit';
        ov.className = 'cp-modal-overlay';
        ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
        ov.innerHTML = `
            <div style="background:#fff;border-radius:16px;width:100%;max-width:650px;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 24px 55px rgba(15,23,42,0.35);overflow:hidden;">
                <div style="padding:14px 18px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;background:#f8fafc;">
                    <div style="font-weight:800;font-size:0.96rem;color:#0f172a;">
                        ${focoVinculos ? '🔗 Vincular Textos à Mídia' : '✏️ Editar Mídia e Vínculos'}
                    </div>
                    <button type="button" onclick="document.getElementById('cp-modal-midia-edit')?.remove()" style="border:none;background:#e2e8f0;color:#334155;width:28px;height:28px;border-radius:7px;cursor:pointer;font-weight:700;">&times;</button>
                </div>
                <div style="padding:16px 18px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;">
                    <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:10px;">
                        <div>
                            <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;">Nome de Exibição da Mídia *</label>
                            <input type="text" id="cp-inp-midia-titulo" value="${escHtml(normNomeArq(m.titulo || m.original_name, 'Mídia'))}"
                                style="width:100%;padding:8px 10px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:0.85rem;box-sizing:border-box;outline:none;">
                        </div>
                        <div>
                            <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;">Pasta da Mídia</label>
                            <select id="cp-inp-midia-pasta" style="width:100%;padding:8px 10px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:0.85rem;background:#fff;box-sizing:border-box;">
                                ${optsPastaMidia}
                            </select>
                        </div>
                    </div>

                    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px;">
                        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                            <span style="font-size:0.82rem;font-weight:800;color:#0f172a;"><i class="ph-bold ph-link" style="color:#7048e8;"></i> Textos Vinculados a esta Mídia</span>
                            <span id="cp-vinc-textos-count" style="background:#ede9fe;color:#5f3dc4;border-radius:999px;padding:1px 9px;font-size:0.73rem;font-weight:700;">0 selecionado(s)</span>
                        </div>
                        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                            <input type="text" id="cp-vinc-textos-busca" placeholder="Pesquisar texto por título ou conteúdo..." autocomplete="off"
                                oninput="window._cpRefiltrarModalVincTextos()"
                                style="flex:1;min-width:180px;padding:7px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.8rem;background:#fff;outline:none;">
                            <select id="cp-vinc-textos-pasta" onchange="window._cpRefiltrarModalVincTextos()"
                                style="padding:7px 9px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.78rem;background:#fff;">
                                ${optsFiltroPastaTexto}
                            </select>
                        </div>
                        <div id="cp-vinc-textos-lista" style="display:flex;flex-direction:column;gap:6px;max-height:240px;overflow-y:auto;"></div>
                    </div>
                </div>
                <div style="padding:12px 18px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:flex-end;gap:8px;">
                    <button type="button" onclick="document.getElementById('cp-modal-midia-edit')?.remove()" style="background:#fff;color:#475569;border:1px solid #cbd5e1;border-radius:8px;padding:8px 14px;font-size:0.83rem;font-weight:600;cursor:pointer;">Cancelar</button>
                    <button type="button" onclick="window._cpSalvarEdicaoMidia(${m.id}, this)"
                        style="background:#7048e8;color:#fff;border:none;border-radius:8px;padding:8px 16px;font-size:0.83rem;font-weight:700;cursor:pointer;">
                        Salvar Alterações
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(ov);
        renderListaCheckboxTextosModal();
        setTimeout(() => {
            if (focoVinculos) document.getElementById('cp-vinc-textos-busca')?.focus();
            else document.getElementById('cp-inp-midia-titulo')?.focus();
        }, 40);
    }

    window._cpAbrirModalEditarMidia = function (midiaId) {
        abrirModalMidiaUnificado(midiaId, false);
    };

    window._cpAbrirModalVincularTextosAMidia = function (midiaId) {
        abrirModalMidiaUnificado(midiaId, true);
    };

    window._cpSalvarEdicaoMidia = async function (midiaId, btnEl) {
        const titulo = String(document.getElementById('cp-inp-midia-titulo')?.value || '').trim();
        const pastaVal = document.getElementById('cp-inp-midia-pasta')?.value || '';
        const pasta_id = pastaVal ? (parseInt(pastaVal, 10) || null) : null;
        const texto_ids = Array.from(_modalMidiaTextosSel);

        if (!titulo) {
            mostrarToastPadrao('Informe o nome da mídia.', 'error');
            return;
        }

        const exec = async () => {
            const res = await fetch(`${getApiBase()}/comercial-padrao/midias/${midiaId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
                body: JSON.stringify({ titulo, pasta_id, texto_ids })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao salvar mídia.');
            await carregarDadosPadrao(true);
            document.getElementById('cp-modal-midia-edit')?.remove();
            mostrarToastPadrao('Mídia atualizada!');
        };

        try {
            if (typeof window.executarComLoadingBotao === 'function') {
                await window.executarComLoadingBotao(btnEl, 'Salvando...', exec);
            } else {
                await exec();
            }
        } catch (err) {
            mostrarToastPadrao(err.message || 'Erro ao atualizar mídia.', 'error');
        }
    };

    window._cpExcluirMidia = async function (midiaId) {
        if (!usuarioPodeEditarPadrao()) return;
        const m = state.midias.find(x => Number(x.id) === Number(midiaId));
        if (!m) return;
        const nomeLimpo = normNomeArq(m.titulo || m.original_name, 'Mídia');
        const confirmar = typeof Swal !== 'undefined'
            ? (await Swal.fire({
                title: 'Excluir mídia?',
                text: `Deseja remover "${nomeLimpo}" da tela Padrão?`,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#ef4444',
                cancelButtonText: 'Cancelar',
                confirmButtonText: 'Sim, excluir'
            })).isConfirmed
            : window.confirm(`Excluir a mídia "${nomeLimpo}"?`);
        if (!confirmar) return;

        try {
            const res = await fetch(`${getApiBase()}/comercial-padrao/midias/${midiaId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${getToken()}` }
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao excluir mídia.');
            await carregarDadosPadrao(true);
            mostrarToastPadrao('Mídia removida da lista!');
        } catch (err) {
            mostrarToastPadrao(err.message || 'Erro ao excluir mídia.', 'error');
        }
    };

    // ── Ponto de entrada obrigatório (Checklist Anti-Tela em Branco) ──────────
    window.renderTelaPadraoComercial = async function () {
        injetarEstilosPadrao();
        instalarListenerPasteGlobal();

        const root = document.getElementById('comercial-padrao-root') || document.getElementById('view-comercial-padrao');
        if (!root) return;

        if (!root.dataset.initialized || !root.innerHTML.trim() || !document.getElementById('cp-main-body')) {
            root.dataset.initialized = '1';
            root.innerHTML = montarShellHtml();
            renderCorpoPadrao();
        }

        await carregarDadosPadrao(false);
    };
})();
