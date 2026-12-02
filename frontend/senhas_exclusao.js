// ═══════════════════════════════════════════════════════════════════════════
//  DIRETORIA → SENHAS DE EXCLUSÃO E AUTORIZAÇÃO POR MENU
// ═══════════════════════════════════════════════════════════════════════════
(function () {
    let _senhasMenusLista = [];
    let _filtroBusca = '';

    function getToken() {
        return window.currentToken
            || (typeof currentToken !== 'undefined' ? currentToken : '')
            || localStorage.getItem('erp_token')
            || localStorage.getItem('token')
            || '';
    }

    function esc(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function normBusca(s) {
        return String(s || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
    }

    function formatarDataHora(raw) {
        if (!raw) return 'Padrão inicial';
        const str = String(raw).trim();
        const iso = str.includes('T') ? str : (str.replace(' ', 'T') + 'Z');
        const dt = new Date(iso);
        if (isNaN(dt.getTime())) return str;
        const dd = String(dt.getDate()).padStart(2, '0');
        const mm = String(dt.getMonth() + 1).padStart(2, '0');
        const yy = dt.getFullYear();
        const hh = String(dt.getHours()).padStart(2, '0');
        const mi = String(dt.getMinutes()).padStart(2, '0');
        return `${dd}/${mm}/${yy} às ${hh}:${mi}`;
    }

    function renderCards() {
        const grid = document.getElementById('dse-cards-grid');
        const empty = document.getElementById('dse-empty-msg');
        if (!grid) return;

        const termo = normBusca(_filtroBusca).trim();
        const filtrados = (_senhasMenusLista || []).filter(item => {
            if (!termo) return true;
            return normBusca(item.menu_nome).includes(termo)
                || normBusca(item.menu_key).includes(termo)
                || normBusca(item.descricao).includes(termo);
        });

        if (!filtrados.length) {
            grid.innerHTML = '';
            if (empty) empty.style.display = 'block';
            return;
        }
        if (empty) empty.style.display = 'none';

        grid.innerHTML = filtrados.map(item => {
            const cor = item.cor || '#d9480f';
            const icone = item.icone || 'ph-lock-key';
            return `
                <div class="dse-card" style="background:#ffffff; border:1.5px solid #e2e8f0; border-top:4px solid ${esc(cor)}; border-radius:12px; padding:1.1rem 1.2rem; box-shadow:0 2px 8px rgba(15,23,42,0.05); display:flex; flex-direction:column; gap:0.75rem;">
                    <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:10px;">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <div style="width:40px; height:40px; border-radius:10px; background:${esc(cor)}15; color:${esc(cor)}; display:flex; align-items:center; justify-content:center; font-size:1.3rem; flex-shrink:0;">
                                <i class="ph ${esc(icone)}"></i>
                            </div>
                            <div>
                                <div style="font-size:1rem; font-weight:700; color:#0f172a;">Menu: ${esc(item.menu_nome)}</div>
                                <div style="font-size:0.76rem; color:#64748b; line-height:1.35; margin-top:2px;">${esc(item.descricao || '')}</div>
                            </div>
                        </div>
                    </div>

                    <div>
                        <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:5px; text-transform:none;">
                            Senha ativa deste menu:
                        </label>
                        <div style="display:flex; gap:6px; align-items:center;">
                            <input type="text"
                                id="dse-inp-${esc(item.menu_key)}"
                                value="${esc(item.senha)}"
                                autocomplete="off"
                                spellcheck="false"
                                style="flex:1; padding:0.55rem 0.75rem; border:1.5px solid #cbd5e1; border-radius:8px; font-size:0.92rem; font-weight:600; color:#0f172a; background:#f8fafc; outline:none; text-transform:none; font-family:'Inter', monospace;"
                                onfocus="this.style.borderColor='${esc(cor)}'; this.style.background='#ffffff';"
                                onblur="this.style.borderColor='#cbd5e1'; this.style.background='#f8fafc';"
                                onkeydown="if(event.key==='Enter'){ event.preventDefault(); window.salvarSenhaMenuDiretoria('${esc(item.menu_key)}'); }">
                            <button type="button"
                                id="dse-copy-${esc(item.menu_key)}"
                                onclick="window.copiarSenhaMenuDiretoria('${esc(item.menu_key)}')"
                                title="Copiar senha"
                                style="padding:0.55rem 0.7rem; border-radius:8px; border:1px solid #cbd5e1; background:#f8fafc; color:#475569; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:4px; font-size:0.78rem; font-weight:600;">
                                <i class="ph ph-copy" style="font-size:1rem;"></i>
                            </button>
                            <button type="button"
                                id="dse-btn-${esc(item.menu_key)}"
                                onclick="window.salvarSenhaMenuDiretoria('${esc(item.menu_key)}')"
                                style="padding:0.55rem 0.95rem; border-radius:8px; border:none; background:${esc(cor)}; color:#ffffff; font-size:0.82rem; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:5px; white-space:nowrap;">
                                <i class="ph ph-floppy-disk"></i> Salvar
                            </button>
                        </div>
                    </div>

                    <div style="display:flex; align-items:center; justify-content:space-between; font-size:0.72rem; color:#94a3b8; border-top:1px solid #f1f5f9; padding-top:6px;">
                        <span><i class="ph ph-clock"></i> Atualizado: <strong style="color:#64748b;">${esc(formatarDataHora(item.updated_at))}</strong></span>
                        <span>Por: <strong style="color:#64748b;">${esc(item.updated_by || 'Sistema')}</strong></span>
                    </div>
                </div>
            `;
        }).join('');
    }

    window.filtrarSenhasMenusDiretoria = function (val) {
        _filtroBusca = String(val || '');
        renderCards();
    };

    window.copiarSenhaMenuDiretoria = async function (menuKey) {
        const inp = document.getElementById('dse-inp-' + menuKey);
        const btnCopy = document.getElementById('dse-copy-' + menuKey);
        if (!inp) return;
        const val = String(inp.value || '').trim();
        try {
            await navigator.clipboard.writeText(val);
        } catch (_) {
            inp.select();
            document.execCommand('copy');
        }
        if (btnCopy) {
            const orig = btnCopy.innerHTML;
            btnCopy.innerHTML = '<i class="ph-bold ph-check" style="color:#16a34a;font-size:1rem;"></i>';
            setTimeout(() => { btnCopy.innerHTML = orig; }, 1600);
        }
        if (typeof showToast === 'function') showToast('Senha copiada!', 'success');
    };

    window.salvarSenhaMenuDiretoria = async function (menuKey) {
        const inp = document.getElementById('dse-inp-' + menuKey);
        const btn = document.getElementById('dse-btn-' + menuKey);
        if (!inp) return;
        const novaSenha = String(inp.value ?? '').trim();
        if (!novaSenha) {
            alert('Informe uma senha válida (não pode ficar em branco).');
            inp.focus();
            return;
        }
        const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';
        try {
            if (btn && typeof window.ativarLoadingBotao === 'function') {
                window.ativarLoadingBotao(btn, 'Salvando...');
            } else if (btn) {
                btn.disabled = true;
                btn.innerHTML = '<i class="ph ph-spinner ph-spin"></i> Salvando...';
            }
            const res = await fetch(`${apiBase}/diretoria/senhas-menus/${encodeURIComponent(menuKey)}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${getToken()}`
                },
                body: JSON.stringify({ senha: novaSenha })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao atualizar senha.');
            if (typeof showToast === 'function') {
                showToast('Senha atualizada com sucesso!', 'success');
            }
            await carregarListaSenhasMenus();
        } catch (err) {
            if (btn && typeof window.restaurarLoadingBotao === 'function') {
                window.restaurarLoadingBotao(btn);
            } else if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="ph-bold ph-floppy-disk"></i> Salvar';
            }
            alert('Erro ao salvar senha: ' + err.message);
        }
    };

    async function carregarListaSenhasMenus() {
        const statusEl = document.getElementById('dse-loading-status');
        const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';
        try {
            if (statusEl) statusEl.style.display = 'block';
            const res = await fetch(`${apiBase}/diretoria/senhas-menus`, {
                headers: { 'Authorization': `Bearer ${getToken()}` }
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            _senhasMenusLista = await res.json();
            if (statusEl) statusEl.style.display = 'none';
            renderCards();
        } catch (e) {
            console.error('[Senhas de Exclusão] Erro ao carregar:', e);
            if (statusEl) {
                statusEl.style.display = 'block';
                statusEl.innerHTML = `<span style="color:#dc2626;"><i class="ph ph-warning-circle"></i> Erro ao carregar senhas (${esc(e.message)}). <button type="button" onclick="window.initSenhasExclusaoDiretoria()" style="margin-left:8px;padding:3px 10px;border-radius:6px;border:1px solid #fca5a5;background:#fef2f2;color:#dc2626;cursor:pointer;font-weight:700;">Tentar novamente</button></span>`;
            }
        }
    }

    window.initSenhasExclusaoDiretoria = async function () {
        const root = document.getElementById('diretoria-senhas-exclusao-root') || document.getElementById('view-diretoria-senhas-exclusao');
        if (!root) return;

        // Renderiza o shell imediatamente antes do fetch (Regra Anti-Tela em Branco)
        if (!root.dataset.initialized || !root.innerHTML.trim()) {
            root.dataset.initialized = '1';
            root.innerHTML = `
                <div class="page-header flex-between" style="flex-wrap:wrap; gap:1rem; margin-bottom:1.5rem;">
                    <div style="display:flex; align-items:center; gap:1.1rem;">
                        <div style="width:56px; height:56px; border-radius:50%; border:2px dashed #d9480f; display:flex; align-items:center; justify-content:center; background:#fff5ed; color:#d9480f; font-size:1.65rem;">
                            <i class="ph ph-lock-key"></i>
                        </div>
                        <div>
                            <h1 style="margin:0; font-size:1.55rem; font-weight:700; color:#1e293b;">Senhas de Exclusão por Menu</h1>
                            <p style="margin:4px 0 0; color:#64748b; font-size:0.88rem;">
                                Gerencie a senha de exclusão e autorização de cada menu do sistema. Qualquer alteração entra em vigor imediatamente.
                            </p>
                        </div>
                    </div>
                </div>

                <div style="margin-bottom:1.15rem; display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
                    <div style="position:relative; width:100%; max-width:380px;">
                        <i class="ph ph-magnifying-glass" style="position:absolute; left:12px; top:50%; transform:translateY(-50%); color:#94a3b8; font-size:1rem; pointer-events:none;"></i>
                        <input type="text"
                            id="dse-search-input"
                            placeholder="Pesquisar menu ou funcionalidade..."
                            oninput="window.filtrarSenhasMenusDiretoria(this.value)"
                            value="${esc(_filtroBusca)}"
                            style="width:100%; padding:0.6rem 0.85rem 0.6rem 2.25rem; border:1.5px solid #e2e8f0; border-radius:10px; font-size:0.9rem; color:#1e293b; background:#ffffff; outline:none; text-transform:none;">
                    </div>
                </div>

                <div id="dse-loading-status" style="padding:0.85rem 1rem; margin-bottom:1rem; border-radius:10px; background:#f8fafc; border:1px solid #e2e8f0; color:#64748b; font-size:0.86rem;">
                    <i class="ph ph-spinner ph-spin"></i> Carregando senhas cadastradas...
                </div>

                <div id="dse-cards-grid" style="display:grid; grid-template-columns:repeat(auto-fill, minmax(340px, 1fr)); gap:1rem;"></div>

                <div id="dse-empty-msg" style="display:none; padding:2.5rem 1rem; text-align:center; color:#94a3b8; background:#ffffff; border-radius:12px; border:1px dashed #cbd5e1;">
                    <i class="ph ph-magnifying-glass" style="font-size:2rem;"></i>
                    <p style="margin-top:8px;">Nenhum menu encontrado para a pesquisa informada.</p>
                </div>
            `;
        }

        await carregarListaSenhasMenus();
    };
})();
