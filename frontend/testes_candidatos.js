// ═══════════════════════════════════════════════════════════════════════════════
// TESTES DE CANDIDATOS — Kanban RH
// ═══════════════════════════════════════════════════════════════════════════════

(function() {
    "use strict";

    const COLUNAS = [
        { id: "Entrevistas",       cor: "#6366f1", icone: "ph-users" },
        { id: "Aguardando Data",   cor: "#f59e0b", icone: "ph-calendar-blank" },
        { id: "Respondido",        cor: "#8b5cf6", icone: "ph-check-square-offset" },
        { id: "Dias de Teste",     cor: "#3b82f6", icone: "ph-calendar-check" },
        { id: "Teste Finalizado",  cor: "#14b8a6", icone: "ph-flag-checkered" }
    ];

    let _candidatos = [];
    let _filtroNome = "";
    let _dragId = null;
    let _dragStatus = null;

    function _normBuscaCand(s) {
        return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    }
    function _escAttrCand(s) {
        return String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
    function _getCandidatosFiltrados() {
        const q = _normBuscaCand(_filtroNome);
        if (!q) return _candidatos;
        return _candidatos.filter(c => _normBuscaCand(c && c.nome).includes(q));
    }

    const API = (path) => (window.API_URL || "/api").replace(/\/$/, '') + path.replace(/^\/api/, '');
    const token = () => localStorage.getItem("erp_token") || "";
    const authH = () => ({ "Authorization": "Bearer " + token(), "Content-Type": "application/json" });

    
    function getProxTesteHTML(c) {
        const dates = [];
        if (c.data_teste_1) dates.push({d: c.data_teste_1, t: '1º Dia', color: '#3b82f6', bg: '#eff6ff'});
        if (c.data_teste_2) dates.push({d: c.data_teste_2, t: '2º Dia', color: '#8b5cf6', bg: '#f5f3ff'});
        if (c.data_teste_extra) dates.push({d: c.data_teste_extra, t: 'Extra', color: '#ec4899', bg: '#fdf2f8'});
        if (dates.length === 0) return '';
        dates.sort((a,b) => a.d.localeCompare(b.d));
        let todayStr;
        try { todayStr = new Date().toLocaleString("en-CA", {timeZone: "America/Sao_Paulo"}).split(',')[0]; } 
        catch(e) { todayStr = new Date().toISOString().split('T')[0]; }
        let prox = dates.find(x => x.d >= todayStr) || dates[dates.length - 1];
        return `<div style="display:flex;align-items:center;gap:6px;font-size:0.75rem;color:#475569;margin-top:4px;">
            <i class="ph ph-calendar"></i>
            <span style="font-weight:700;background:${prox.bg};color:${prox.color};padding:2px 6px;border-radius:4px;font-size:0.7rem;">${prox.t}</span>
            <span style="font-weight:500;">${fmtBR(prox.d)}</span>
        </div>`;
    }
    function fmtBR(s) {
        if (!s) return "—";
        const d = new Date(s + (s.includes("T") ? "" : "T12:00:00-03:00"));
        return d.toLocaleDateString("pt-BR");
    }

    function fmtDTBR(s) {
        if (!s) return "";
        let dStr = s.replace(' ', 'T');
        if (!dStr.endsWith('Z') && !dStr.includes('-03:00')) dStr += 'Z';
        return new Date(dStr).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    }

    /* inject spinner css */
    if (!document.getElementById('_tc-spin-style')) {
        const _st = document.createElement('style');
        _st.id = '_tc-spin-style';
        _st.textContent = '@keyframes _tcSpin { to { transform: rotate(360deg); } }';
        document.head.appendChild(_st);
    }
    window.initTestesCandidatos = async function() {
        const c = document.getElementById("view-testes-candidatos");
        if (!c) return;
        document.removeEventListener("paste", _onPasteGlobal);
        document.addEventListener("paste", _onPasteGlobal);
        await _load();
        _render();
    };

    async function _load() {
        try {
            const r = await fetch(API("/api/candidatos-teste"), { headers: { Authorization: "Bearer " + token() } });
            _candidatos = r.ok ? await r.json() : [];
        } catch(e) { _candidatos = []; }
    }

    function _atualizarTextoBadgeContagem(filtrados) {
        const total = _candidatos.length;
        const temFiltro = _normBuscaCand(_filtroNome).length > 0;
        return temFiltro ? `${filtrados.length} de ${total} candidato(s)` : `${total} candidato(s)`;
    }

    window._tcFiltrarNome = function(val) {
        _filtroNome = String(val ?? "");
        const filtrados = _getCandidatosFiltrados();
        const colsEl = document.getElementById("tc-kanban-cols");
        if (colsEl) {
            colsEl.innerHTML = COLUNAS.map(col => _renderCol(col, filtrados)).join("");
        }
        const badgeEl = document.getElementById("tc-count-badge");
        if (badgeEl) {
            badgeEl.textContent = _atualizarTextoBadgeContagem(filtrados);
        }
        const btnClear = document.getElementById("tc-filtro-clear-btn");
        if (btnClear) {
            btnClear.style.display = _filtroNome.trim() ? "inline-flex" : "none";
        }
    };

    window._tcLimparFiltroNome = function() {
        const inp = document.getElementById("tc-filtro-nome");
        if (inp) {
            inp.value = "";
            inp.focus();
        }
        window._tcFiltrarNome("");
    };

    function _render() {
        const el = document.getElementById("view-testes-candidatos");
        if (!el) return;
        const filtrados = _getCandidatosFiltrados();
        el.innerHTML = `
        <div style="padding:16px 20px 0;">
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
                <h2 style="margin:0;font-size:1.3rem;font-weight:700;color:#1e293b;display:flex;align-items:center;gap:8px;">
                    <i class="ph ph-clipboard-text" style="color:#7c3aed;font-size:1.5rem;"></i> Candidatos
                </h2>
                <span id="tc-count-badge" style="background:#f3f4f6;border-radius:99px;padding:2px 12px;font-size:0.8rem;color:#64748b;">${_atualizarTextoBadgeContagem(filtrados)}</span>
                <div style="position:relative;min-width:250px;max-width:340px;flex:1 1 250px;">
                    <i class="ph ph-magnifying-glass" style="position:absolute;left:11px;top:50%;transform:translateY(-50%);color:#64748b;font-size:0.95rem;pointer-events:none;"></i>
                    <input type="text" id="tc-filtro-nome" value="${_escAttrCand(_filtroNome)}"
                        oninput="window._tcFiltrarNome(this.value)"
                        placeholder="Filtrar candidato pelo nome..."
                        style="width:100%;height:36px;padding:6px 32px 6px 34px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.84rem;background:#ffffff;color:#1e293b;outline:none;box-sizing:border-box;text-transform:none !important;">
                    <button type="button" id="tc-filtro-clear-btn" onclick="window._tcLimparFiltroNome()" title="Limpar busca"
                        style="display:${_filtroNome.trim() ? 'inline-flex' : 'none'};position:absolute;right:7px;top:50%;transform:translateY(-50%);background:none;border:none;color:#94a3b8;cursor:pointer;padding:2px;align-items:center;justify-content:center;font-size:0.95rem;">
                        <i class="ph ph-x-circle"></i>
                    </button>
                </div>
                <button onclick="window._tcNovo()" style="margin-left:auto;background:linear-gradient(135deg,#7c3aed,#6d28d9);color:#fff;border:none;border-radius:8px;padding:8px 18px;font-size:0.85rem;font-weight:600;cursor:pointer;display:flex;align-items:center;gap:6px;"><i class="ph ph-plus"></i> Novo Candidato</button>
                <button onclick="window.initTestesCandidatos()" style="background:#f1f5f9;border:1px solid #e2e8f0;border-radius:8px;padding:8px 12px;cursor:pointer;color:#64748b;"><i class="ph ph-arrows-clockwise"></i></button>
            </div>
        </div>
        <div id="tc-kanban-cols" style="display:flex;gap:14px;overflow-x:auto;padding:0 20px 24px;min-height:calc(100vh - 180px);align-items:flex-start;">
            ${COLUNAS.map(col => _renderCol(col, filtrados)).join("")}
        </div>`;
    }

    function _renderCol(col, listaBase) {
        const base = Array.isArray(listaBase) ? listaBase : _getCandidatosFiltrados();
        const cards = base.filter(c => c.status === col.id);
        return `<div style="flex-shrink:0;width:230px;background:#f8fafc;border-radius:12px;border:2px solid ${col.cor}22;display:flex;flex-direction:column;"
             ondragover="event.preventDefault()" ondrop="window._tcDrop(event,'${col.id}')">
            <div style="padding:10px 12px;background:${col.cor}11;border-radius:10px 10px 0 0;border-bottom:2px solid ${col.cor}33;display:flex;align-items:center;gap:6px;">
                <i class="ph ${col.icone}" style="color:${col.cor};font-size:1rem;"></i>
                <span style="font-size:0.8rem;font-weight:700;color:${col.cor};">${col.id}</span>
                <span style="margin-left:auto;background:${col.cor};color:#fff;border-radius:99px;width:20px;height:20px;display:flex;align-items:center;justify-content:center;font-size:0.7rem;font-weight:700;">${cards.length}</span>
            </div>
            <div style="padding:8px;display:flex;flex-direction:column;gap:8px;min-height:60px;flex:1;">
                ${cards.map(c => _renderCard(c)).join("")}
            </div>
        </div>`;
    }


    function _getSLAHTML(c) {
        if (c.status !== 'Aguardando Data') return '';
        // Só mostra barra se tivermos aguardando_data_em (gravado no momento do arraste)
        const startField = c.aguardando_data_em;
        if (!startField) return '';
        if (!startField) return '';

        // Normaliza formato SQLite "YYYY-MM-DD HH:MM:SS" → "YYYY-MM-DDTHH:MM:SSZ"
        // (mesmo padrão que _normDate do SAC)
        // Render servers usam UTC para o SQLite. 
        // Forçamos o 'Z' para o JS entender corretamente que é UTC.
        const normDate = (s) => {
            if (!s || typeof s !== 'string') return s;
            let d = s.replace(' ', 'T');
            if (d.length === 19 && !d.endsWith('Z') && !d.includes('+') && !d.includes('-', 10)) d += 'Z';
            return d;
        };

        // SLA: 2 horas úteis (seg-sex 08h-17h BRT)
        const LIMIT_MS = 7200000; // 2h = 7.200.000 ms

        const startMs = new Date(normDate(startField)).getTime();
        if (isNaN(startMs)) return '';
        const endMs = Date.now();

        // Calcula tempo decorrido em horário comercial (seg-sex 08h-17h BRT),
        // ignorando fins de semana e horários fora do expediente
        let elapsed = 0;
        let cur = startMs;
        const WS = 8, WE = 17;
        const BRT_OFFSET = 3 * 3600 * 1000; // BRT = UTC-3
        let guard = 0;
        while (cur < endMs && ++guard < 5000) {
            const spMs = cur - BRT_OFFSET;
            const d = new Date(spMs);
            const dow = d.getUTCDay();
            const h = d.getUTCHours();
            if (dow === 0 || dow === 6) {
                // fim de semana: pula para próxima segunda 08h BRT
                const addDays = dow === 6 ? 2 : 1;
                cur = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + addDays, WS) + BRT_OFFSET;
                continue;
            }
            if (h < WS) { cur = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), WS) + BRT_OFFSET; continue; }
            if (h >= WE) {
                const addDays = dow === 5 ? 3 : 1;
                cur = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + addDays, WS) + BRT_OFFSET;
                continue;
            }
            const eodSp = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), WE);
            const eodMs = eodSp + BRT_OFFSET;
            const chunk = Math.min(endMs, eodMs) - cur;
            elapsed += chunk;
            cur = eodMs;
        }

        // Detecta se estamos fora do horário comercial BRT agora
        const nowSpMs = Date.now() - BRT_OFFSET;
        const nowSp = new Date(nowSpMs);
        const nowDow = nowSp.getUTCDay();
        const nowH = nowSp.getUTCHours();
        const isFrozen = (nowDow === 0 || nowDow === 6 || nowH < WS || nowH >= WE);
        const isOverdue = elapsed > LIMIT_MS;

        // Formata HH:MM — exibição minuto a minuto
        const fmtHM = (ms) => {
            const totalMin = Math.floor(Math.abs(ms) / 60000);
            const hh = Math.floor(totalMin / 60);
            const mm = totalMin % 60;
            return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
        };

        const remainMs = LIMIT_MS - elapsed;
        const displayMs = isOverdue ? (elapsed - LIMIT_MS) : remainMs;
        const timeStr = (isOverdue ? '-' : '') + (isFrozen ? '❄️ ' : '') + fmtHM(displayMs);

        // % preenchido (quanto do SLA foi consumido)
        const consumedPct = Math.min(100, Math.max(0, (elapsed / LIMIT_MS) * 100));

        // Cor progressiva: verde → azul → amarelo → vermelho
        let barColor, labelColor;
        if (isOverdue)         { barColor = '#dc2626'; labelColor = '#dc2626'; }
        else if (consumedPct <= 40) { barColor = '#15803d'; labelColor = '#15803d'; }
        else if (consumedPct <= 70) { barColor = '#2563eb'; labelColor = '#2563eb'; }
        else                   { barColor = '#d97706'; labelColor = '#d97706'; }

        const label = isOverdue
            ? `-${fmtHM(displayMs)} em atraso`
            : isFrozen
                ? `❄️ ${fmtHM(remainMs)}`
                : `${fmtHM(remainMs)}`;

        return `<div style="margin-top:8px;">
            <div style="height:4px;background:#f1f5f9;border-radius:2px;overflow:hidden;">
                <div style="width:${consumedPct.toFixed(1)}%;background:${barColor};height:100%;border-radius:2px;transition:width 0.9s linear;"></div>
            </div>
            <div style="font-size:0.68rem;margin-top:3px;display:flex;justify-content:space-between;align-items:center;">
                <span style="color:#94a3b8;">SLA</span>
                <span style="color:${labelColor};font-weight:700;">${label}</span>
            </div>
        </div>`;
    }


    function _renderCard(c) {
        const ct = (c.tipo||"").includes("Motorista") ? "#2563eb" : "#d97706";
        const fotoEl = c.foto_base64
            ? `<img src="${c.foto_base64}" style="width:38px;height:38px;border-radius:50%;object-fit:cover;border:2px solid ${ct};flex-shrink:0;">`
            : `<div style="width:38px;height:38px;border-radius:50%;background:${ct}22;display:flex;align-items:center;justify-content:center;font-size:1rem;font-weight:700;color:${ct};flex-shrink:0;">${(c.nome||"?")[0].toUpperCase()}</div>`;
        return `<div draggable="true" ondragstart="window._tcDragStart(event,${c.id},'${c.status}')" onclick="window._tcDetalhes(${c.id})"
             style="background:#fff;border-radius:8px;padding:10px;box-shadow:0 1px 4px rgba(0,0,0,0.08);cursor:grab;border:1px solid #e2e8f0;">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                ${fotoEl}
                <div style="min-width:0;flex:1;">
                    <div style="font-size:0.8rem;font-weight:700;color:#1e293b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${c.nome}">${c.nome.length > 15 ? c.nome.substring(0, 15) + "..." : c.nome}</div>
                    <span style="font-size:0.68rem;font-weight:700;color:${ct};background:${ct}18;border-radius:99px;padding:1px 6px;">${c.tipo === "Ajudante" ? "🪣 Ajudante" : (c.tipo === "Motorista B" ? "🛻 Motorista B" : (c.tipo === "Motorista D" ? "🚚 Motorista D" : "🚚 Motorista"))}</span>
                </div>
                <button onclick="event.stopPropagation(); window._tcExcluir(${c.id}, '${c.nome.replace(/'/g, "\\'")}')" style="display:none;background:#fee2e2;color:#ef4444;border:none;border-radius:6px;padding:4px;cursor:pointer;align-items:center;justify-content:center;margin-left:4px;flex-shrink:0;" title="Excluir Candidato"><i class="ph ph-trash"></i></button>
            </div>
            ${getProxTesteHTML(c)}
${c.resultado_teste ? `<div style="background:${c.resultado_teste === 'Aprovado' ? '#10b981' : '#ef4444'};color:#fff;font-size:0.7rem;font-weight:700;padding:2px 6px;border-radius:4px;display:inline-block;margin-top:4px;">${c.resultado_teste}</div>` : ""}
            <div style="display:flex;gap:4px;margin-top:4px;">
                <span style="font-size:0.68rem;color:${c.doc_url?"#10b981":"#ef4444"};background:${c.doc_url?"#f0fdf4":"#fef2f2"};border-radius:4px;padding:1px 5px;"><i class="ph ph-file-pdf"></i></span>
                ${(c.total_comentarios>0)?`<span style="font-size:0.68rem;color:#6366f1;background:#eef2ff;border-radius:4px;padding:1px 5px;"><i class="ph ph-chat-circle"></i> ${c.total_comentarios}</span>`:""}
                ${(c.rota_motorista && c.rota_motorista !== "{}" && c.rota_motorista !== "null") ? `<span style="font-size:0.68rem;color:#f59e0b;background:#fffbeb;border-radius:4px;padding:1px 5px;"><i class="ph ph-truck"></i></span>`:""}
            </div>
            ${_getSLAHTML(c)}
        </div>`;
    }

    window._tcDragStart = function(e, id, status) { _dragId=id; _dragStatus=status; e.dataTransfer.effectAllowed="move"; };

    window._tcDrop = async function(e, novoStatus) {
        e.preventDefault();
        if (!_dragId || novoStatus === _dragStatus) return;
        const cand = _candidatos.find(c => c.id === _dragId);
        if (!cand) return;
        if (novoStatus === "Respondido") { Swal.fire({icon: "warning", title: "Atenção", text: "A coluna Respondido é automática."}); return; }
        if (novoStatus === "Dias de Teste") {
            if (!cand.doc_url && !cand.doc_filename) { Swal.fire({icon: "warning", title: "Atenção", text: "É obrigatório anexar um documento antes de mover para o Teste."}); return; }
            if (cand.retornou_teste_extra) {
                if (!cand.data_teste_extra) { Swal.fire({icon: "warning", title: "Atenção", text: "Este candidato já retornou de testes antes. Preencha a data do Teste Extra nos detalhes antes de mover."}); return; }
            } else {
                if (!cand.data_teste_1 || !cand.data_teste_2) { Swal.fire({icon: "warning", title: "Atenção", text: "Preencha as datas do 1º Dia e 2º Dia nos detalhes antes de mover para esta coluna."}); return; }
            }
        }
        try {
            const r = await fetch(API(`/api/candidatos-teste/${_dragId}/status`), { method:"PUT", headers:authH(), body:JSON.stringify({status:novoStatus}) });
            const data = await r.json();
            if (!r.ok) { Swal.fire({icon:"error",title:"Não permitido",text:data.error||"Erro ao mover.",confirmButtonColor:"#7c3aed"}); return; }
            await _load(); _render();
        } catch(err) { Swal.fire({icon:"error",title:"Erro",text:err.message}); }
    };
    window._tcNovo = function() {
        window._tcModalFoto = null;
        _modal(`<div style="max-width:460px;width:100%;background:#fff;border-radius:16px;padding:28px;position:relative;">
            <button onclick="window._tcFecharModal()" style="position:absolute;top:12px;right:12px;background:none;border:none;font-size:1.3rem;cursor:pointer;color:#94a3b8;"><i class="ph ph-x"></i></button>
            <h3 style="margin:0 0 20px;color:#1e293b;font-size:1.1rem;display:flex;align-items:center;gap:8px;"><i class="ph ph-user-plus" style="color:#7c3aed;"></i> Novo Candidato</h3>
            <div style="margin-bottom:14px;">
                <label style="font-size:0.82rem;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Nome completo *</label>
                <input id="tc-n-nome" type="text" placeholder="Nome do candidato" style="width:100%;padding:8px 12px;border:1.5px solid #e2e8f0;border-radius:8px;font-size:0.88rem;box-sizing:border-box;">
            </div>
            <div style="margin-bottom:14px;">
                <label style="font-size:0.82rem;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Tipo *</label>
                <div style="display:flex;gap:10px;">
                    <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:0.85rem;"><input type="radio" name="tc-n-tipo" value="Ajudante" checked> 🪣 Ajudante</label>
                    <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:0.85rem;"><input type="radio" name="tc-n-tipo" value="Motorista B"> 🛻 Motorista B</label><label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:0.85rem;"><input type="radio" name="tc-n-tipo" value="Motorista D"> 🚚 Motorista D</label>
                </div>
            </div>
            <div style="margin-bottom:18px;">
                <label style="font-size:0.82rem;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Foto <span style="font-weight:400;color:#94a3b8;">(arquivo ou Ctrl+V)</span></label>
                <div id="tc-n-fprev" style="width:80px;height:80px;border-radius:50%;background:#f1f5f9;border:2px dashed #cbd5e1;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:2rem;cursor:pointer;overflow:hidden;margin-bottom:8px;" onclick="document.getElementById('tc-n-finput').click()"><i class="ph ph-camera"></i></div>
                <input id="tc-n-finput" type="file" accept="image/*" style="display:none;" onchange="window._tcFoto(this,'tc-n-fprev')">
                <button onclick="document.getElementById('tc-n-finput').click()" style="font-size:0.78rem;background:#f1f5f9;border:1px solid #e2e8f0;border-radius:6px;padding:4px 10px;cursor:pointer;color:#64748b;">Escolher arquivo</button>
            </div>
            <div style="display:flex;gap:10px;justify-content:flex-end;">
                <button onclick="window._tcFecharModal()" style="background:#f1f5f9;border:1px solid #e2e8f0;border-radius:8px;padding:8px 16px;cursor:pointer;font-size:0.85rem;color:#64748b;">Cancelar</button>
                <button id="tc-n-salvar-btn" onclick="window._tcSalvNovo()" style="background:linear-gradient(135deg,#7c3aed,#6d28d9);color:#fff;border:none;border-radius:8px;padding:8px 20px;font-size:0.85rem;font-weight:600;cursor:pointer;display:flex;align-items:center;gap:6px;min-width:90px;justify-content:center;">Salvar</button>
            </div>
        </div>`);
    };

    window._tcFoto = function(input, prevId) {
        if (!input.files || !input.files[0]) return;
        const reader = new FileReader();
        reader.onload = e => {
            window._tcModalFoto = e.target.result;
            const p = document.getElementById(prevId);
            if (p) p.innerHTML = `<img src="${e.target.result}" style="width:100%;height:100%;object-fit:cover;">`;
        };
        reader.readAsDataURL(input.files[0]);
    };

    function _onPasteGlobal(e) {
        const ov = document.getElementById("tc-modal-overlay");
        if (!ov || ov.style.display==="none") return;
        const items = e.clipboardData && e.clipboardData.items;
        if (!items) return;
        for (let i=0; i<items.length; i++) {
            if (items[i].type.startsWith("image/")) {
                const reader = new FileReader();
                reader.onload = ev => {
                    window._tcModalFoto = ev.target.result;
                    const p = document.getElementById("tc-n-fprev") || document.getElementById("tc-e-fprev");
                    if (p) p.innerHTML = `<img src="${ev.target.result}" style="width:100%;height:100%;object-fit:cover;">`;
                };
                reader.readAsDataURL(items[i].getAsFile());
                break;
            }
        }
    }

    window._tcSalvNovo = async function() {
        const nome = (document.getElementById("tc-n-nome")||{}).value||"";
        const tipo = document.querySelector("input[name=\"tc-n-tipo\"]:checked");
        if (!nome.trim()) { Swal.fire({icon:"warning",title:"Atenção",text:"Informe o nome."}); return; }
                const _salvarBtn = document.getElementById('tc-n-salvar-btn');
        if (_salvarBtn) { _salvarBtn.disabled = true; _salvarBtn.innerHTML = '<span style="width:14px;height:14px;border:2px solid #fff;border-top-color:transparent;border-radius:50%;display:inline-block;animation:_tcSpin 0.7s linear infinite;vertical-align:middle;"></span>&nbsp;Salvando...'; }
        try {
            const r = await fetch(API("/api/candidatos-teste"), { method:"POST", headers:authH(), body:JSON.stringify({nome:nome.trim(),tipo:tipo?tipo.value:"Ajudante",foto_base64:window._tcModalFoto||null}) });
            const d = await r.json();
            if (!r.ok) { Swal.fire({icon:"error",title:"Erro",text:d.error}); return; }
            window._tcFecharModal(); await _load(); _render();
            Swal.fire({icon:"success",title:"Candidato criado!",showConfirmButton:false,timer:1500});
        } catch(e) { if(_salvarBtn){_salvarBtn.disabled=false;_salvarBtn.innerHTML="Salvar";} Swal.fire({icon:"error",title:"Erro",text:e.message}); }
    };

    window._tcDetalhes = async function(id) {
        try {
            const r = await fetch(API(`/api/candidatos-teste/${id}`), { headers:{Authorization:"Bearer "+token()} });
            _renderDet(await r.json());
        } catch(e) { Swal.fire({icon:"error",title:"Erro",text:e.message}); }
    };

    function _renderDet(c) {
    let _podeExcluir = false;
    try {
        const uStr = localStorage.getItem('erp_user');
        if (uStr) {
            const u = JSON.parse(uStr);
            const simNormalTc = typeof window.estaSimulandoUsuarioNormalThais === 'function' && window.estaSimulandoUsuarioNormalThais();
            if (!simNormalTc && (u.departamento === 'RH' || u.username === 'Thais.Ricci')) _podeExcluir = true;
        }
    } catch(e) {}
    const ct = (c.tipo||"").includes("Motorista")?"#2563eb":"#d97706";
    const foto = c.foto_base64
        ? `<img src="${c.foto_base64}" onclick="Swal.fire({imageUrl: \`${c.foto_base64}\`, showConfirmButton: false})" style="width:70px;height:70px;border-radius:50%;object-fit:cover;border:3px solid ${ct};cursor:pointer;" title="Ver foto">`
        : `<div style="width:70px;height:70px;border-radius:50%;background:${ct}22;display:flex;align-items:center;justify-content:center;font-size:2rem;font-weight:700;color:${ct};">${(c.nome||"?")[0].toUpperCase()}</div>`;

    const timelineHtml = (c.comentarios||[])
        .map(x => {
            if (x.tipo === "comentario") {
                return `<div style="background:#f8fafc;border-radius:8px;padding:10px;margin-bottom:8px;border-left:3px solid #7c3aed;">
                    <div style="font-size:0.75rem;font-weight:700;color:#334155;">${x.usuario_nome||"Usuário"}</div>
                    <div style="font-size:0.7rem;color:#94a3b8;margin-bottom:4px;">${fmtDTBR(x.created_at)}</div>
                    <div style="font-size:0.82rem;">${x.texto}</div>
                </div>`;
            } else {
                return `<div style="background:#f1f5f9;border-radius:8px;padding:8px 12px;margin-bottom:6px;font-size:0.78rem;color:#475569;display:flex;gap:6px;">
                    <i class="ph ph-arrow-right" style="color:#7c3aed;flex-shrink:0;margin-top:2px;"></i><span style="line-height:1.4;">${x.texto.replace(/Motivo:\s*(.*)/g, 'Motivo: <b>$1</b>')} <span style="color:#94a3b8;">- ${fmtDTBR(x.created_at)}</span></span>
                </div>`;
            }
        }).join("") || "<p style=\"text-align:center;color:#94a3b8;font-size:0.82rem;\">Sem histórico.</p>";

    const rotaHtml = c.rota
        ? `<div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:14px;margin-bottom:15px;">
            <p style="margin:0 0 6px;"><b>Data:</b> ${fmtBR(c.rota.data_rota)}</p>
            <p style="margin:0 0 6px;"><b>Motorista:</b> ${c.rota.motorista_nome||"-"}</p>
            <p style="margin:0 0 6px;"><b>Veículo:</b> ${c.rota.veiculo_texto||c.rota.placa||"-"}</p>
            <p style="margin:0;"><b>Etapa:</b> ${c.rota.etapa_teste||"-"}</p>
            <button onclick="window._tcRemRota(${c.id})" style="margin-top:10px;background:#fee2e2;color:#ef4444;border:1px solid #fecaca;border-radius:6px;padding:5px 12px;font-size:0.78rem;cursor:pointer;font-weight:600;"><i class="ph ph-trash"></i> Remover Rota</button>
        </div>` : "";

    
    // Função para gerar o chip de motorista para uma data específica
    const getMotoristaChipHtml = function(dataTeste) {
        if (!c.rota_motorista || !dataTeste) return '';
        let assignedMot = c.rota_motorista;
        if (assignedMot.startsWith('{')) {
            try { assignedMot = JSON.parse(assignedMot)[dataTeste] || ''; } catch(e){}
        }
        if (!assignedMot || typeof assignedMot !== 'string' || assignedMot.startsWith('{')) return '';
        
        const fotoMap = window._rrColabFotoMap || {};
        const nomeKey = Object.keys(fotoMap).find(function(k){ return k.toLowerCase() === assignedMot.toLowerCase().trim(); });
        const fotoB64 = nomeKey ? fotoMap[nomeKey] : null;
        const avatar = fotoB64
            ? '<img src="' + fotoB64 + '" style="width:22px;height:22px;border-radius:50%;object-fit:cover;border:2px solid #7c3aed;vertical-align:middle;">'
            : '<span style="display:inline-flex;width:22px;height:22px;border-radius:50%;background:#7c3aed22;align-items:center;justify-content:center;font-size:0.68rem;font-weight:700;color:#7c3aed;border:2px solid #7c3aed;vertical-align:middle;">' + (assignedMot[0]||'?').toUpperCase() + '</span>';
        return '<div style="display:inline-flex;align-items:center;gap:5px;background:#ede9fe;border-radius:99px;padding:2px 9px;font-size:0.7rem;font-weight:700;color:#7c3aed;margin-top:5px;">' + avatar + ' 🚚 ' + assignedMot + '</div>';
    };

    const testesStr = [["1º Dia",c.data_teste_1,"Teste 1º Dia","#3b82f6"],["2º Dia",c.data_teste_2,"Teste 2º Dia","#8b5cf6"],["Extra",c.data_teste_extra,"Teste Extra","#ec4899"]].map(([label,data,status,cor])=>{
        let dId = label === '1º Dia' ? '1' : (label === '2º Dia' ? '2' : 'extra');
        let aval = (c.avaliacoes || []).find(a => String(a.dia) === dId);
        let rightSide = '';
        let extraModeHtml = '';
        
        if (aval) {
            let n = aval.media_notas || 0;
            let nColor = n >= 4 ? '#10b981' : (n >= 3 ? '#eab308' : '#ef4444');
            let nBg = n >= 4 ? '#f0fdf4' : (n >= 3 ? '#fefce8' : '#fef2f2');
            rightSide = `
                ${data ? `<button onclick="window._tcClearDTeste(${c.id}, '${status}')" style="background:none;border:1px solid #fee2e2;border-radius:6px;color:#ef4444;cursor:pointer;padding:4px 8px;font-size:1rem;display:flex;align-items:center;justify-content:center;" title="Limpar Data"><i class="ph ph-trash"></i></button>` : ""}
                <div onclick="window._tcVerAvaliacao(${c.id}, '${dId}')" style="cursor:pointer;background:${nBg};color:${nColor};border:1px solid ${nColor}44;padding:4px 8px;border-radius:6px;font-size:0.75rem;font-weight:700;display:flex;align-items:center;gap:4px;transition:0.2s;" onmouseover="this.style.opacity=0.8" onmouseout="this.style.opacity=1" title="Respondido por ${aval.avaliador_nome || 'Avaliador'}. Clique para ver.">
                    <i class="ph ph-star-fill"></i> Nota: ${n.toFixed(1)}
                </div>
            `;
        } else {
            if (label === 'Extra' && data) {
                const curModo = c.tipo_teste_extra || '';
                extraModeHtml = `
                    <div style="margin-top:6px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        <span style="font-size:0.72rem;font-weight:600;color:#475569;">Trabalhos:</span>
                        <button type="button" onclick="window._tcSetTipoExtra(${c.id}, 'interno')" style="padding:3px 8px;font-size:0.72rem;font-weight:700;border-radius:6px;cursor:pointer;border:1px solid ${curModo==='interno'?'#3b82f6':'#cbd5e1'};background:${curModo==='interno'?'#eff6ff':'#fff'};color:${curModo==='interno'?'#1d4ed8':'#475569'};">🏠 Internos (Dia 1)</button>
                        <button type="button" onclick="window._tcSetTipoExtra(${c.id}, 'externo')" style="padding:3px 8px;font-size:0.72rem;font-weight:700;border-radius:6px;cursor:pointer;border:1px solid ${curModo==='externo'?'#8b5cf6':'#cbd5e1'};background:${curModo==='externo'?'#f5f3ff':'#fff'};color:${curModo==='externo'?'#6d28d9':'#475569'};">🚚 Externos (Dia 2)</button>
                    </div>
                `;
            }
            rightSide = `
                ${data ? `<button onclick="window._tcClearDTeste(${c.id}, '${status}')" style="background:none;border:1px solid #fee2e2;border-radius:6px;color:#ef4444;cursor:pointer;padding:4px 8px;font-size:1rem;display:flex;align-items:center;justify-content:center;" title="Limpar Data"><i class="ph ph-trash"></i></button>` : ""}
                ${data ? `<button onclick="window._tcCopyLinkAval(${c.id}, '${label}')" style="background:#ede9fe;border:1px solid #c4b5fd;border-radius:6px;color:#7c3aed;cursor:pointer;padding:4px 8px;font-size:1rem;display:flex;align-items:center;justify-content:center;" title="Copiar Link do Formulário (${label})"><i class="ph ph-link"></i></button>` : ""}
                <button onclick="window._tcSetDTeste(${c.id},'${status}')" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:4px 8px;font-size:0.75rem;cursor:pointer;color:#475569;font-weight:600;">${data ? 'Alterar Data' : 'Definir Data'}</button>
            `;
        }
        
        return `
        <div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px;display:flex;align-items:center;gap:12px;">
            <div style="background:${cor}22;color:${cor};border-radius:50%;width:32px;height:32px;display:flex;align-items:center;justify-content:center;font-weight:700;"><i class="ph ph-check"></i></div>
            <div style="flex:1;"><div style="font-weight:700;font-size:0.85rem;color:#334155;">${label}</div><div style="font-size:0.75rem;color:#64748b;">${data?fmtBR(data):"Pendente"}</div>${data && c.rota_motorista ? getMotoristaChipHtml(data) : ''}${extraModeHtml}</div>
            <div style="display:flex;gap:4px;">
                ${rightSide}
            </div>
        </div>`;
    }).join("");

    
    const avaliacoesList = (c.avaliacoes || []);
    const avaliacoesHtml = avaliacoesList.length > 0
        ? avaliacoesList.map(function(av) {
            let resps = {};
            try { resps = JSON.parse(av.respostas_json || '{}'); } catch(e){}
            const modoExtra = resps._modo || c.tipo_teste_extra || null;
            const diaNome = av.dia === '1' ? '1º Dia' : (av.dia === '2' ? '2º Dia' : ('Extra' + (modoExtra === 'interno' ? ' (Internos)' : (modoExtra === 'externo' ? ' (Externos)' : ''))));
            const media = av.media_notas != null ? parseFloat(av.media_notas).toFixed(1) : '—';
            const mediaColor = parseFloat(av.media_notas) >= 4 ? '#10b981' : (parseFloat(av.media_notas) >= 3 ? '#f59e0b' : '#ef4444');
            return '<div style="background:#f8fafc;border-radius:8px;padding:12px;margin-bottom:8px;border-left:3px solid '+mediaColor+';">' +
                '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">' +
                  '<b style="font-size:0.82rem;color:#334155;">📅 '+diaNome+'</b>' +
                  '<span style="background:'+mediaColor+';color:#fff;border-radius:99px;padding:2px 10px;font-size:0.78rem;font-weight:700;">Média: '+media+'</span>' +
                '</div>' +
                '<div style="font-size:0.73rem;color:#64748b;">Por: '+(av.avaliador_nome||'—')+'</div>' +
                (av.audio_url ? '<audio controls src="'+av.audio_url+'" style="width:100%;height:34px;margin-top:6px;"></audio>' : '') +
            (function(){
                const ps = _getPerguntasCandidato(c.tipo, av.dia, resps, c.tipo_teste_extra);
                let qHtml = '<div style="margin-top:10px;padding-top:10px;border-top:1px solid #e2e8f0;">' + 
                            '<div style="font-weight:700;font-size:0.75rem;color:#334155;margin-bottom:6px;">Respostas detalhadas:</div>' + 
                            '<ul style="padding-left:15px;margin:0;font-size:0.75rem;color:#475569;">';
                ps.forEach((q, i) => {
                    let nota = resps[i] || '-';
                    let cor = nota >= 4 ? '#10b981' : (nota >= 3 ? '#eab308' : '#ef4444');
                    if(nota==='-') cor='#64748b';
                    qHtml += '<li style="margin-bottom:4px;">' + q + ' <strong style="color:'+cor+';">('+nota+')</strong></li>';
                });
                qHtml += '</ul></div>';
                return qHtml;
            })() +
            '</div>';
        }).join('')
        : '<p style="text-align:center;color:#94a3b8;font-size:0.82rem;padding:8px 0;">Nenhuma avaliação recebida ainda.</p>';

    const avaliacoesSection = avaliacoesList.length > 0
        ? `<div style="padding:16px 20px 0;"><div style="font-weight:700;font-size:0.88rem;color:#334155;margin-bottom:8px;display:flex;align-items:center;gap:6px;"><i class="ph ph-star" style="color:#f59e0b;"></i> Avaliações Recebidas</div>${avaliacoesHtml}</div>`
        : '';
const statusOptions = COLUNAS.map(col => `<option value="${col.id}" ${c.status === col.id ? 'selected' : ''}>${col.id}</option>`).join('');

    setTimeout(function(){ window._tcCarregarChecklistLider(c.id); }, 120);
    _modal(`<div style="width:85vw;max-width:1200px;background:#fff;border-radius:16px;overflow:hidden;display:flex;flex-direction:column;max-height:90vh;">
        <div style="background:linear-gradient(135deg,#7c3aed,#6d28d9);padding:20px 24px;display:flex;align-items:center;gap:16px;flex-shrink:0;">
            ${foto}
            <div style="flex:1;min-width:0;">
                <div style="font-size:1.4rem;font-weight:700;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${c.nome}</div>
                <div style="display:flex;gap:10px;margin-top:8px;flex-wrap:wrap;align-items:center;">
                    <span style="background:#fff3;color:#fff;border-radius:99px;padding:3px 12px;font-size:0.75rem;font-weight:700;">${c.tipo === "Ajudante" ? "🪣 Ajudante" : (c.tipo === "Motorista B" ? "🛻 Motorista B" : (c.tipo === "Motorista D" ? "🚚 Motorista D" : "🚚 Motorista"))}</span>
                    
                    <div style="display:flex;align-items:center;gap:6px;background:#fff;border-radius:6px;padding:3px 8px;">
                        <span style="font-size:0.75rem;font-weight:700;color:#7c3aed;">Status:</span>
                        <select onchange="window._tcChangeStatus(${c.id}, this.value)" style="border:none;background:transparent;font-size:0.8rem;font-weight:700;color:#334155;outline:none;cursor:pointer;">
                            ${statusOptions}
                        </select>
                    </div>

                    ${(function(){
    const datesArr = [c.data_teste_1, c.data_teste_2, c.data_teste_extra, c.data_teste].filter(d=>d).sort();
    let todayStr;
    try { todayStr = new Date().toLocaleString("en-CA", {timeZone: "America/Sao_Paulo"}).split(',')[0]; } catch(e) { todayStr = new Date().toISOString().split('T')[0]; }
    const proxData = datesArr.find(d => d >= todayStr) || datesArr[datesArr.length - 1] || "";
    return `<div style="display:flex;align-items:center;gap:6px;background:#fff;border-radius:6px;padding:3px 8px;">
        <span style="font-size:0.75rem;font-weight:700;color:#7c3aed;">Próx. Teste:</span>
        <span style="border:none;background:transparent;font-size:0.8rem;font-weight:700;color:#334155;outline:none;padding:2px;">${proxData ? fmtBR(proxData) : '-'}</span>
    </div>`;
})()}

                </div>
            </div>
            <div style="display:flex;gap:8px;align-self:flex-start;">
                
                <button onclick="window._tcEditar(${c.id})" style="background:#fff3;color:#fff;border:none;border-radius:8px;padding:8px 12px;cursor:pointer;" title="Editar"><i class="ph ph-pencil"></i></button>
                <button onclick="window._tcExcluir(${c.id},'${c.nome.replace(/'/g,"\\\\'")}')" style="display:${_podeExcluir ? 'inline-block' : 'none'};background:#fff3;color:#fff;border:none;border-radius:8px;padding:8px 12px;cursor:pointer;" title="Excluir"><i class="ph ph-trash"></i></button>
                <button onclick="window._tcFecharModal()" style="background:#fff3;color:#fff;border:none;border-radius:8px;padding:8px 12px;cursor:pointer;font-size:1.1rem;" title="Fechar"><i class="ph ph-x"></i></button>
            </div>
        </div>
        
        <div style="display:flex;flex:1;overflow:hidden;background:#f8fafc;">
            <!-- Coluna Esquerda: Dados, Docs, Testes -->
            <div style="flex:1;padding:24px;overflow-y:auto;border-right:1px solid #e2e8f0;display:flex;flex-direction:column;gap:20px;">
                
                <div style="background:#fff;border-radius:12px;padding:16px;box-shadow:0 1px 3px rgba(0,0,0,0.05);border:1px solid #f1f5f9;">
                    <h3 style="margin:0 0 12px 0;font-size:0.95rem;color:#334155;display:flex;align-items:center;gap:6px;"><i class="ph ph-user"></i> Informações</h3>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;font-size:0.85rem;">
                        <div><b style="color:#64748b;">Tipo:</b> ${c.tipo}</div>
                        <div><b style="color:#64748b;">Status Atual:</b> ${c.status}</div>
                        <div><b style="color:#64748b;">Próx. Teste:</b> ${(function(){
    const datesArr = [c.data_teste_1, c.data_teste_2, c.data_teste_extra, c.data_teste].filter(d=>d).sort();
    let todayStr;
    try { todayStr = new Date().toLocaleString("en-CA", {timeZone: "America/Sao_Paulo"}).split(',')[0]; } catch(e) { todayStr = new Date().toISOString().split('T')[0]; }
    const proxData = datesArr.find(d => d >= todayStr) || datesArr[datesArr.length - 1] || "";
    return proxData ? fmtBR(proxData) : "Não definida";
})()}</div>
                        <div><b style="color:#64748b;">Criado por:</b> ${typeof window.montarHtmlNomeUsuarioColaborador15 === "function" ? window.montarHtmlNomeUsuarioColaborador15(c.criado_por_nome || "-", "-") : (c.criado_por_nome || "-")}</div>
                    ${c.status === "Teste Finalizado" ? `
                    <div style="margin-top:12px;display:flex;gap:8px;">
                        <span style="font-size:0.8rem;font-weight:700;color:#475569;display:flex;align-items:center;">Resultado:</span>
                        <button onclick="window._tcSetResultado(${c.id}, 'Aprovado')" style="padding:4px 10px;border:none;border-radius:4px;font-size:0.75rem;font-weight:700;cursor:pointer;background:${c.resultado_teste==='Aprovado'?'#10b981':'#f1f5f9'};color:${c.resultado_teste==='Aprovado'?'#fff':'#64748b'};">Aprovado</button>
                        <button onclick="window._tcSetResultado(${c.id}, 'Reprovado')" style="padding:4px 10px;border:none;border-radius:4px;font-size:0.75rem;font-weight:700;cursor:pointer;background:${c.resultado_teste==='Reprovado'?'#ef4444':'#f1f5f9'};color:${c.resultado_teste==='Reprovado'?'#fff':'#64748b'};">Reprovado</button>
                    </div>` : ""}
                    ${c.status === 'Aguardando Data' ? `
                    <div style="margin-top:14px;padding-top:12px;border-top:1px solid #f1f5f9;">
                        <div style="font-size:0.75rem;font-weight:700;color:#64748b;margin-bottom:6px;display:flex;align-items:center;gap:5px;"><i class="ph ph-clock"></i> SLA de Agendamento</div>
                        ${_getSLAHTML(c)}
                    </div>` : ''}
                    </div>
                </div>

                <div style="background:#fff;border-radius:12px;padding:16px;box-shadow:0 1px 3px rgba(0,0,0,0.05);border:1px solid #f1f5f9;">
                    <h3 style="margin:0 0 12px 0;font-size:0.95rem;color:#334155;display:flex;align-items:center;gap:6px;"><i class="ph ph-file-pdf"></i> Documento</h3>
                    ${c.doc_url?`<div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:12px;margin-bottom:12px;display:flex;align-items:center;gap:10px;">
                        <i class="ph ph-file-pdf" style="color:#10b981;font-size:1.4rem;"></i>
                        <div style="flex:1;min-width:0;overflow:hidden;"><div style="font-size:0.82rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${c.doc_filename||"Documento"}</div>
                        <div style="font-size:0.72rem;color:#10b981;">${c.doc_tipo||""} anexado</div></div>
                        <a href="${c.doc_url}" target="_blank" style="background:#10b981;color:#fff;border-radius:6px;padding:5px 12px;text-decoration:none;font-size:0.8rem;font-weight:600;">Ver</a>
                    </div>`:`<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:12px;margin-bottom:12px;color:#ef4444;font-size:0.85rem;"><i class="ph ph-warning"></i> Nenhum documento anexado.</div>`}
                    <div style="display:flex;gap:8px;align-items:center;">
                        <input type="file" id="tc-doc-${c.id}" accept=".pdf" style="font-size:0.85rem;border:1px solid #cbd5e1;background:#f8fafc;border-radius:6px;padding:6px 10px;flex:1;">
                        <button onclick="window._tcUpDoc(${c.id},'\')" style="background:#6366f1;color:#fff;border:none;border-radius:6px;padding:8px 16px;cursor:pointer;font-size:0.85rem;font-weight:600;white-space:nowrap;"><i class="ph ph-upload"></i> Enviar</button>
                    </div>
                </div>

                <div style="background:#fff;border-radius:12px;padding:16px;box-shadow:0 1px 3px rgba(0,0,0,0.05);border:1px solid #f1f5f9;">
                    <h3 style="margin:0 0 12px 0;font-size:0.95rem;color:#334155;display:flex;align-items:center;gap:6px;"><i class="ph ph-calendar-check"></i> Testes</h3>
                    ${rotaHtml}
                    <div style="display:flex;flex-direction:column;gap:10px;">
                        ${testesStr}
                ${avaliacoesSection}<div id="tc-chk-lider"></div>
                    </div>
                </div>
            </div>

            <!-- Coluna Direita: Comentários, Histórico -->
            <div style="width:380px;background:#fff;border-left:1px solid #e2e8f0;display:flex;flex-direction:column;flex-shrink:0;">
                <div style="padding:16px;border-bottom:1px solid #e2e8f0;display:flex;flex-direction:column;gap:10px;background:#f8fafc;">
                    <h3 style="margin:0;font-size:0.95rem;color:#334155;display:flex;align-items:center;gap:6px;"><i class="ph ph-chat-circle"></i> Comentários</h3>
                    <div style="display:flex;gap:6px;">
                        <input type="text" id="tc-novo-coment-${c.id}" placeholder="Escrever comentário..." style="flex:1;border:1px solid #cbd5e1;border-radius:6px;padding:8px 12px;font-size:0.85rem;outline:none;">
                        <button onclick="window._tcEnvCom(${c.id})" style="background:#7c3aed;color:#fff;border:none;border-radius:6px;padding:0 14px;cursor:pointer;font-weight:600;"><i class="ph ph-paper-plane-right"></i></button>
                    </div>
                </div>
                <div style="flex:1;overflow-y:auto;padding:16px;background:#fff;">
                    <div style="margin-bottom:24px;">
                        ${timelineHtml}
                    </div>
                </div>
            </div>
        </div>
    </div>`);
}

    
    window._tcChangeStatus = async function(id, novoStatus) {
        const cand = _candidatos.find(x => x.id === id);
        if (!cand || cand.status === novoStatus) return;
        if (novoStatus === "Respondido") { Swal.fire({icon: "warning", title: "Atenção", text: "A coluna Respondido é automática."}); window._tcDetalhes(id); return; }
        if (novoStatus === "Dias de Teste") {
            if (!cand.doc_url && !cand.doc_filename) { Swal.fire({icon: "warning", title: "Atenção", text: "É obrigatório anexar um documento antes de mover para o Teste."}); window._tcDetalhes(id); return; }
            if (cand.retornou_teste_extra) {
                if (!cand.data_teste_extra) { Swal.fire({icon: "warning", title: "Atenção", text: "Este candidato já retornou de testes antes. Preencha a data do Teste Extra nos detalhes antes de mover."}); window._tcDetalhes(id); return; }
            } else {
                if (!cand.data_teste_1 || !cand.data_teste_2) { Swal.fire({icon: "warning", title: "Atenção", text: "Preencha as datas do 1º Dia e 2º Dia nos detalhes antes de mover para esta coluna."}); window._tcDetalhes(id); return; }
            }
        }
        try {
            const r = await fetch(API(`/api/candidatos-teste/${id}/status`), {
                method: "PUT",
                headers: authH(),
                body: JSON.stringify({ status: novoStatus })
            });
            if (!r.ok) throw new Error(await r.text());
            await _load(); _render(); window._tcDetalhes(id);
        } catch(e) { Swal.fire({icon:"error",title:"Erro",text:e.message}); }
    };

    window._tcUpdateDataTeste = async function(id, novaData) {
        try {
            const r = await fetch(API(`/api/candidatos-teste/${id}/data`), {
                method: "PUT",
                headers: authH(),
                body: JSON.stringify({ data_teste: novaData })
            });
            if (!r.ok) throw new Error(await r.text());
            await _load();
            _render();
            window._tcDetalhes(id);
            Swal.fire({ icon: "success", title: "Data atualizada!", showConfirmButton: false, timer: 1500 });
        } catch (e) {
            Swal.fire({ icon: "error", title: "Erro", text: e.message });
        }
    };

    window._tcUpDoc = async function(id, tipo) {
        const inp=document.getElementById(`tc-doc-${id}`);
        if(!inp||!inp.files||!inp.files[0]){ Swal.fire({icon:"warning",title:"Atenção",text:"Selecione um PDF."}); return; }
        const fd=new FormData(); fd.append("file",inp.files[0]); fd.append("doc_tipo",tipo);
        const r=await fetch(API(`/api/candidatos-teste/${id}/documento`),{method:"POST",headers:{Authorization:"Bearer "+token()},body:fd});
        const d=await r.json();
        if(!r.ok){ Swal.fire({icon:"error",title:"Erro",text:d.error}); return; }
        await _load(); _render(); window._tcDetalhes(id);
        Swal.fire({icon:"success",title:"Documento enviado!",showConfirmButton:false,timer:1500});
    };

    window._tcEnvCom = async function(id) {
        const ta=document.getElementById(`tc-novo-coment-${id}`);
        if(!ta||!ta.value.trim()){ Swal.fire({icon:"warning",title:"Atenção",text:"Comentário vazio."}); return; }
        const r=await fetch(API(`/api/candidatos-teste/${id}/comentario`),{method:"POST",headers:authH(),body:JSON.stringify({texto:ta.value.trim()})});
        const d=await r.json();
        if(!r.ok){ Swal.fire({icon:"error",title:"Erro",text:d.error}); return; }
        await _load(); _render(); window._tcDetalhes(id);
    };

    window._tcRemRota = async function(id) {
        const c=await Swal.fire({title:"Remover atribuição?",text:"O candidato será desvinculado da rota.",icon:"warning",showCancelButton:true,confirmButtonColor:"#ef4444",confirmButtonText:"Sim",cancelButtonText:"Cancelar"});
        if(!c.isConfirmed) return;
        const r=await fetch(API(`/api/candidatos-teste/${id}/atribuir-rota`),{method:"DELETE",headers:authH()});
        if(r.ok){ window._tcFecharModal(); await _load(); _render(); Swal.fire({icon:"success",title:"Removido!",showConfirmButton:false,timer:1200}); }
    };

    window._tcExcluir = async function(id, nome) {
        const c=await Swal.fire({title:`Excluir ${nome}?`,text:"Esta ação não pode ser desfeita.",icon:"warning",showCancelButton:true,confirmButtonColor:"#ef4444",confirmButtonText:"Sim",cancelButtonText:"Cancelar"});
        if(!c.isConfirmed) return;
        const r=await fetch(API(`/api/candidatos-teste/${id}`),{method:"DELETE",headers:authH()});
        if(r.ok){ window._tcFecharModal(); await _load(); _render(); Swal.fire({icon:"success",title:"Excluído!",showConfirmButton:false,timer:1200}); }
    };

    window._tcEditar = async function(id) {
        const cand=_candidatos.find(c=>c.id===id); if(!cand) return;
        window._tcModalFoto=null;
        _modal(`<div style="max-width:420px;width:100%;background:#fff;border-radius:16px;padding:24px;position:relative;">
            <button onclick="window._tcFecharModal()" style="position:absolute;top:10px;right:10px;background:none;border:none;font-size:1.2rem;cursor:pointer;color:#94a3b8;"><i class="ph ph-x"></i></button>
            <h3 style="margin:0 0 18px;color:#1e293b;font-size:1rem;">Editar Candidato</h3>
            <div style="margin-bottom:12px;"><label style="font-size:0.82rem;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Nome</label>
            <input id="tc-e-nome" type="text" value="${cand.nome.replace(/"/g,"&quot;")}" style="width:100%;padding:8px 12px;border:1.5px solid #e2e8f0;border-radius:8px;font-size:0.88rem;box-sizing:border-box;"></div>
            <div style="margin-bottom:12px;"><label style="font-size:0.82rem;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Tipo</label>
            <div style="display:flex;gap:10px;">
                <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:0.85rem;"><input type="radio" name="tc-e-tipo" value="Ajudante" ${cand.tipo==="Ajudante"?"checked":""}> Ajudante</label>
                <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:0.85rem;"><input type="radio" name="tc-e-tipo" value="Motorista B" ${cand.tipo==="Motorista B"?"checked":""}> Motorista B</label><label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:0.85rem;"><input type="radio" name="tc-e-tipo" value="Motorista D" ${cand.tipo==="Motorista D"?"checked":""}> Motorista D</label>
            </div></div>
            <div style="margin-bottom:16px;"><label style="font-size:0.82rem;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Foto <span style="font-weight:400;color:#94a3b8;">(ou Ctrl+V)</span></label>
            <div id="tc-e-fprev" style="width:70px;height:70px;border-radius:50%;background:#f1f5f9;border:2px dashed #cbd5e1;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:1.8rem;cursor:pointer;overflow:hidden;margin-bottom:6px;" onclick="document.getElementById('tc-e-finput').click()">
                ${cand.foto_base64?`<img src="${cand.foto_base64}" style="width:100%;height:100%;object-fit:cover;">`:"<i class=\"ph ph-camera\"></i>"}
            </div>
            <input id="tc-e-finput" type="file" accept="image/*" style="display:none;" onchange="window._tcFoto(this,'tc-e-fprev')">
            <button onclick="document.getElementById('tc-e-finput').click()" style="font-size:0.78rem;background:#f1f5f9;border:1px solid #e2e8f0;border-radius:6px;padding:4px 10px;cursor:pointer;color:#64748b;">Trocar foto</button></div>
            <div style="display:flex;gap:8px;justify-content:flex-end;">
                <button onclick="window._tcFecharModal()" style="background:#f1f5f9;border:1px solid #e2e8f0;border-radius:8px;padding:7px 14px;cursor:pointer;font-size:0.83rem;color:#64748b;">Cancelar</button>
                <button onclick="window._tcSalvEdit(${id})" style="background:linear-gradient(135deg,#7c3aed,#6d28d9);color:#fff;border:none;border-radius:8px;padding:7px 18px;font-size:0.83rem;font-weight:600;cursor:pointer;">Salvar</button>
            </div>
        </div>`);
    };

    
    window._tcLinksAvaliacao = async function(id) {
        try {
            const r = await fetch(API('/api/candidatos-teste/'+id+'/avaliacao-links'), { headers: { Authorization: 'Bearer '+token() } });
            const data = await r.json();
            if (!r.ok) { Swal.fire({icon:'error',title:'Erro',text:data.error||'Erro ao gerar links.'}); return; }
            let base = (window.API_URL || window.location.origin).replace(/\/api\/?$/, '').replace(/\/$/, '');
            let html = '<div style="font-family:Arial,sans-serif;text-align:left;max-height:60vh;overflow-y:auto;">';
            html += '<p style="font-size:0.82rem;color:#64748b;margin-top:0;">Envie o link ao avaliador (motorista) para cada dia de teste:</p>';
            const dias = [
                { dia: '1', label: '1º Dia', data: data.data_teste_1, color: '#3b82f6' },
                { dia: '2', label: '2º Dia', data: data.data_teste_2, color: '#8b5cf6' },
                { dia: 'extra', label: 'Extra', data: data.data_teste_extra, color: '#ec4899' },
            ];
            let hasDia = false;
            dias.forEach(function(d) {
                if (!d.data) return;
                hasDia = true;
                const url = base + '/avaliacao-candidato.html?id=' + id + '&dia=' + d.dia + '&t=' + data.token;
                html += '<div style="margin-bottom:14px;background:#f8fafc;border-radius:8px;padding:12px;border-left:4px solid '+d.color+';">';
                html += '<div style="font-weight:700;font-size:0.82rem;color:'+d.color+';margin-bottom:6px;">📅 '+d.label+' — '+d.data.split('-').reverse().join('/')+'</div>';
                html += '<div style="display:flex;align-items:center;gap:6px;">';
                html += '<input id="rr-lnk-'+d.dia+'" type="text" value="'+url+'" readonly style="flex:1;font-size:0.7rem;border:1px solid #e2e8f0;border-radius:6px;padding:5px 8px;color:#475569;background:#fff;">';
                html += '<button onclick="navigator.clipboard.writeText(document.getElementById(\'rr-lnk-'+d.dia+'\').value).then(()=>{this.textContent=\'✔ Copiado!\';setTimeout(()=>{this.textContent=\'Copiar\';},2000);})" style="background:#7c3aed;color:#fff;border:none;border-radius:6px;padding:5px 10px;font-size:0.75rem;cursor:pointer;white-space:nowrap;flex-shrink:0;">Copiar</button>';
                html += '</div></div>';
            });
            if (!hasDia) html += '<p style="color:#94a3b8;font-size:0.83rem;text-align:center;">Nenhuma data de teste definida ainda.</p>';
            html += '</div>';
            Swal.fire({ title: '🔗 Links de Avaliação', html: html, width: 560, showConfirmButton: false, showCloseButton: true });
        } catch(e) { Swal.fire({icon:'error',title:'Erro',text:e.message}); }
    };

window._tcSalvEdit = async function(id) {
        const nome=(document.getElementById("tc-e-nome")||{}).value||"";
        const tipo=document.querySelector("input[name=\"tc-e-tipo\"]:checked");
        const body={nome:nome.trim(),tipo:tipo?tipo.value:undefined};
        if(window._tcModalFoto) body.foto_base64=window._tcModalFoto;
        const r=await fetch(API(`/api/candidatos-teste/${id}`),{method:"PUT",headers:authH(),body:JSON.stringify(body)});
        if(r.ok){ window._tcFecharModal(); await _load(); _render(); Swal.fire({icon:"success",title:"Salvo!",showConfirmButton:false,timer:1200}); }
    };

    function _modal(html) {
        let ov=document.getElementById("tc-modal-overlay");
        if(!ov){ ov=document.createElement("div"); ov.id="tc-modal-overlay"; document.body.appendChild(ov); }
        ov.style.cssText="display:flex;position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:9000;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;";
        ov.innerHTML=html;
        ov.addEventListener("click",e=>{ if(e.target===ov) window._tcFecharModal(); },{once:true});
    }

    window._tcFecharModal = function() {
        const ov=document.getElementById("tc-modal-overlay");
        if(ov) ov.style.display="none";
        window._tcModalFoto=null;
    };


    
    window._tcClearDTeste = async function(id, etapa) {
        const { value: motivo } = await Swal.fire({
            title: "Excluir data?",
            text: "Por favor, informe o motivo para limpar esta data:",
            input: "text",
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Excluir",
            cancelButtonText: "Cancelar",
            inputValidator: (value) => {
                if (!value || value.trim().length === 0) {
                    return "Você precisa informar o motivo!";
                }
            }
        });
        if (!motivo) return;

        try {
            const r = await fetch(API('/api/candidatos-teste/' + id + '/data'), { 
                method:"PUT", 
                headers:authH(), 
                body:JSON.stringify({ etapa: etapa, data_teste: "", motivo: motivo }) 
            });
            if (!r.ok) throw new Error((await r.json()).error);
            await _load(); _render(); window._tcDetalhes(id);
        } catch(e) { Swal.fire({icon:"error", title:"Erro", text:e.message}); }
    };

    window._tcSetResultado = async function(id, res) {
        try {
            const r = await fetch(API('/api/candidatos-teste/' + id + '/resultado'), { method:"PUT", headers:authH(), body:JSON.stringify({resultado:res}) });
            if (!r.ok) throw new Error((await r.json()).error);
            if (typeof window.agendarRecalculoBarraPendenciasUnificada === "function") {
                window.agendarRecalculoBarraPendenciasUnificada(200);
            }
            await _load(); _render(); window._tcDetalhes(id);
        } catch(e) { Swal.fire({icon:"error", title:"Erro", text:e.message}); }
    };

window._tcSetDTeste = async function(id, status) {
        const { value: dt } = await Swal.fire({
            title: "Data para " + status,
            html: '<input type="date" id="swal-dt" class="swal2-input">',
            confirmButtonColor: "#7c3aed",
            confirmButtonText: "Salvar",
            showCancelButton: true,
            cancelButtonText: "Cancelar",
            preConfirm: () => {
                const val = document.getElementById("swal-dt").value;
                if (!val) {
                    Swal.showValidationMessage("Por favor, selecione uma data.");
                    return false;
                }
                if (status === "Teste 1º Dia") {
                    const parts = val.split('-');
                    const d = new Date(parts[0], parts[1] - 1, parts[2]);
                    const day = d.getDay(); // 0=Dom, 1=Seg, 2=Ter, 3=Qua, 4=Qui, 5=Sex, 6=Sab
                    if (day === 0 || day === 1 || day === 5 || day === 6) {
                        Swal.showValidationMessage("O 1º Dia só pode ser agendado de Terça a Quinta-feira.");
                        return false;
                    }
                }
                return val;
            }
        });
        if (!dt) return;
        try {
            const r = await fetch(API('/api/candidatos-teste/' + id + '/data'), { method:"PUT", headers:authH(), body:JSON.stringify({etapa:status,data_teste:dt}) });
            const data = await r.json();
            if (!r.ok) { Swal.fire({icon:"error",title:"Erro",text:data.error}); return; }
            await _load(); _render(); window._tcDetalhes(id);
        } catch(e) { Swal.fire({icon:"error",title:"Erro",text:e.message}); }
    };


function _getPerguntasCandidato(tipo, dia, resps, candTipoExtra) {
    const isMot = tipo && tipo.toLowerCase().includes('motorista');
    const pqLists = {
        A1:[
            'Demonstrou disposição e vontade de trabalhar?',
            'Demonstrou respeito, educação e bom comportamento com a equipe?',
            'Demonstrou capacidade e disposição para auxiliar no carregamento e descarregamento?',
            'Demonstrou capacidade de aprender a lavar os banheiros e executar a atividade corretamente, estando apto para acompanhar uma rota?',
            'Demonstrou atenção às normas de segurança e ao uso correto dos EPIs, sem precisar de advertências?',
            'Demonstrou iniciativa e procurou ajudar sem precisar ser constantemente orientado?',
            'Demonstrou facilidade e rapidez para aprender as atividades?',
            'Trabalhou com agilidade, atenção e foco nas atividades?',
            'Demonstrou tranquilidade e profissionalismo ao lidar com dejetos, sem demonstrar nojo ou repulsa?'
        ],
        A2:[
            'Demonstrou disposição e vontade de trabalhar?',
            'Demonstrou respeito, educação e bom comportamento com a equipe?',
            'Demonstrou capacidade e disposição para auxiliar no carregamento e descarregamento?',
            'Demonstrou atenção às normas de segurança, sem precisar de advertências?',
            'Demonstrou educação e postura adequada ao representar a imagem da empresa perante os clientes?',
            'Demonstrou facilidade e rapidez para aprender as atividades?',
            'Trabalhou com agilidade, atenção e foco nas atividades?',
            'Demonstrou tranquilidade e profissionalismo ao lidar com dejetos, sem demonstrar nojo ou repulsa?',
            'Demonstra proatividade em auxiliar o motorista em manobras e atividades do dia a dia?'
        ],
        M1:[
            'Demonstrou disposição e vontade de trabalhar?',
            'Demonstrou respeito, educação e bom comportamento com a equipe?',
            'Demonstrou capacidade e disposição para auxiliar no carregamento e descarregamento?',
            'Demonstrou capacidade de aprender a manusear o motor de sucção e executar a atividade corretamente, estando apto para acompanhar uma rota?',
            'Demonstrou atenção às normas de segurança e ao uso correto dos EPIs, sem precisar de advertências?',
            'Demonstrou iniciativa e procurou ajudar sem precisar ser constantemente orientado?',
            'Demonstrou facilidade e rapidez para aprender as atividades?',
            'Trabalhou com agilidade, atenção e foco nas atividades?',
            'Demonstrou tranquilidade e profissionalismo ao lidar com dejetos, sem demonstrar nojo ou repulsa?'
        ],
        M2:[
            'Demonstrou capacidade de verificar as condições básicas do veículo antes de sair?',
            'Demonstrou habilidade no manuseio correto do motor de sucção?',
            'Dirigiu com atenção, segurança e cuidado?',
            'Respeitou as leis e regras de trânsito durante o teste?',
            'Demonstrou disposição e vontade de trabalhar?',
            'Demonstrou respeito, educação e bom comportamento com a equipe?',
            'Demonstrou capacidade e disposição para auxiliar no carregamento e descarregamento?',
            'Demonstrou atenção às normas de segurança, sem precisar de advertências?',
            'Demonstrou educação e postura adequada ao representar a imagem da empresa perante os clientes?',
            'Demonstrou facilidade e rapidez para aprender as atividades?',
            'Trabalhou com agilidade, atenção e foco nas atividades?',
            'Demonstrou tranquilidade e profissionalismo ao lidar com dejetos, sem demonstrar nojo ou repulsa?'
        ]
    };
    const dStr = String(dia);
    let effDia = '2';
    if (dStr === '1') {
        effDia = (isMot && resps && resps[9] != null) ? '2' : '1';
    } else if (dStr === '2') {
        effDia = '2';
    } else {
        const modo = (resps && resps._modo) || candTipoExtra;
        if (modo === 'interno') effDia = '1';
        else if (modo === 'externo') effDia = '2';
        else if (isMot && resps && resps[9] != null) effDia = '2';
        else effDia = '2';
    }
    if (isMot) return effDia === '1' ? pqLists.M1 : pqLists.M2;
    return effDia === '1' ? pqLists.A1 : pqLists.A2;
}

// Checklist preenchido pelo líder no menu APP > Liderança > Candidatos (1º dia)
window._tcCarregarChecklistLider = async function(id) {
    const box = document.getElementById("tc-chk-lider");
    if (!box) return;
    try {
        const r = await fetch(API("/api/app/lideranca/candidatos/" + id + "/checklist-rh"), { headers: { Authorization: "Bearer " + token() } });
        if (!r.ok) return;
        const d = await r.json();
        if (!d.existe) return;
        const cor = d.concluido ? "#16a34a" : "#d97706";
        const itens = (d.itens || []).map(function(i) {
            return "<li style=\"display:flex;gap:8px;align-items:flex-start;margin-bottom:5px;\"><i class=\"ph " + (i.ok ? "ph-check-circle" : (i.nao ? "ph-x-circle" : "ph-circle")) + "\" style=\"color:" + (i.ok ? "#16a34a" : (i.nao ? "#dc2626" : "#94a3b8")) + ";font-size:1rem;flex-shrink:0;margin-top:1px;\"></i><span>" + i.texto + (i.obs ? " <em style=\"color:#64748b;\">— " + String(i.obs).replace(/</g, "&lt;") + "</em>" : "") + "</span></li>";
        }).join("");
        box.innerHTML = "<div style=\"padding:16px 20px 0;\"><div style=\"font-weight:700;font-size:0.88rem;color:#334155;margin-bottom:8px;display:flex;align-items:center;gap:6px;\"><i class=\"ph ph-list-checks\" style=\"color:" + cor + ";\"></i> Checklist do líder — 1º Dia</div>"
            + "<div style=\"background:#f8fafc;border-radius:8px;padding:12px;border-left:3px solid " + cor + ";\">"
            + "<div style=\"display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:6px;\"><span style=\"font-size:0.73rem;color:#64748b;\">Por: " + (d.lider_nome || "—") + (d.concluido_em ? " · " + fmtDTBR(d.concluido_em) : "") + (d.cnh_categoria ? " · CNH " + d.cnh_categoria : "") + "</span>"
            + "<span style=\"background:" + cor + ";color:#fff;border-radius:99px;padding:2px 10px;font-size:0.75rem;font-weight:700;\">" + d.feitos + "/" + d.total + (d.concluido ? " concluído" : " em andamento") + (d.nao_feitos ? " · " + d.nao_feitos + " não feito(s)" : "") + "</span></div>"
            + "<ul style=\"list-style:none;padding:0;margin:0;font-size:0.78rem;color:#475569;\">" + itens + "</ul></div></div>";
    } catch (e) { /* checklist é opcional na tela do RH */ }
};

window._tcSetTipoExtra = async function(id, tipoExtra) {
    try {
        await fetch(API('/api/candidatos-teste/' + id + '/tipo-extra'), {
            method: 'PUT',
            headers: authH(),
            body: JSON.stringify({ tipo_extra: tipoExtra })
        });
        await _load();
        await window._tcDetalhes(id);
        await window._tcCopyLinkAval(id, 'Extra', tipoExtra);
    } catch(e) {
        Swal.fire({icon:'error',title:'Erro',text:e.message});
    }
};

window._tcCopyLinkAval = async function(id, label, modoForcado) {
    try {
        const r = await fetch(API('/api/candidatos-teste/' + id + '/avaliacao-links'), { headers: { Authorization: 'Bearer ' + token() } });
        const d = await r.json();
        if (!r.ok) { Swal.fire({icon:'error',title:'Erro',text:d.error}); return; }
        var dId = label === '1º Dia' ? '1' : (label === '2º Dia' ? '2' : 'extra');
        var modoExtra = modoForcado || null;

        if (dId === 'extra' && !modoExtra) {
            const choice = await Swal.fire({
                title: 'Teste Extra — Tipo de Trabalho',
                html: '<p style="font-size:0.9rem;color:#475569;margin:0 0 8px;">O colaborador fez trabalhos <b>Internos</b> ou <b>Externos</b>?</p><p style="font-size:0.78rem;color:#64748b;margin:0;">• <b>Internos:</b> gera o link com as perguntas do 1º Dia<br>• <b>Externos:</b> gera o link com as perguntas do 2º Dia</p>',
                icon: 'question',
                showCancelButton: true,
                showDenyButton: true,
                confirmButtonColor: '#2563eb',
                denyButtonColor: '#7c3aed',
                confirmButtonText: '🏠 Internos (Dia 1)',
                denyButtonText: '🚚 Externos (Dia 2)',
                cancelButtonText: 'Cancelar'
            });
            if (choice.isConfirmed) {
                modoExtra = 'interno';
            } else if (choice.isDenied) {
                modoExtra = 'externo';
            } else {
                return;
            }
            await fetch(API('/api/candidatos-teste/' + id + '/tipo-extra'), {
                method: 'PUT',
                headers: authH(),
                body: JSON.stringify({ tipo_extra: modoExtra })
            });
            await _load();
            window._tcDetalhes(id);
        }

        var url = window.location.origin + '/avaliacao-candidato.html?id=' + id + '&dia=' + dId + (modoExtra ? '&modo=' + modoExtra : '') + '&t=' + d.token;
        var dataOriginal = dId === '1' ? d.data_teste_1 : (dId === '2' ? d.data_teste_2 : d.data_teste_extra);
        var dataFmt = "DD/MM/AAAA";
        if (dataOriginal && dataOriginal.includes('-')) {
            var pts = dataOriginal.split('-');
            dataFmt = pts[2] + '/' + pts[1] + '/' + pts[0];
        }
        var textToCopy = "*América Rental*\nA sua opinião é muito importante para continuarmos crescendo.\n\n" + url + "\n\nDeixe sua opinião sobre o teste do dia *" + dataFmt + "*";
        if (dId === 'extra' && modoExtra) {
            const labelModo = modoExtra === 'interno' ? 'Trabalhos Internos (Perguntas Dia 1)' : 'Trabalhos Externos (Perguntas Dia 2)';
            navigator.clipboard.writeText(textToCopy).catch(function(){});
            Swal.fire({
                icon: 'success',
                title: 'Link do Teste Extra Gerado!',
                html: '<div style="text-align:left;font-size:0.83rem;">'
                    + '<div style="margin-bottom:8px;color:#475569;">Modo selecionado: <b style="color:#7c3aed;">' + labelModo + '</b></div>'
                    + '<div style="display:flex;gap:6px;align-items:center;">'
                    + '<input id="swal-extra-link-inp" type="text" readonly value="' + url + '" style="flex:1;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:0.78rem;color:#334155;background:#f8fafc;">'
                    + '<button type="button" onclick="navigator.clipboard.writeText(document.getElementById(\'swal-extra-link-inp\').value);this.textContent=\'✔ Copiado!\';" style="background:#7c3aed;color:#fff;border:none;border-radius:6px;padding:8px 12px;font-size:0.78rem;font-weight:700;cursor:pointer;white-space:nowrap;">Copiar Link</button>'
                    + '</div>'
                    + '<div style="margin-top:8px;font-size:0.75rem;color:#10b981;font-weight:600;">✔ A mensagem com o link já foi copiada para a área de transferência!</div>'
                    + '</div>',
                confirmButtonColor: '#7c3aed',
                confirmButtonText: 'Fechar'
            });
            return;
        }
        navigator.clipboard.writeText(textToCopy).then(function() {
            if(typeof Swal !== 'undefined') Swal.fire({icon:'success',title:'Link Copiado!',text:'O link de avaliação foi copiado para a área de transferência.',timer:1500,showConfirmButton:false});
        }).catch(function(err) {
            prompt("Copie o link abaixo:", url);
        });
    } catch(e) {
        Swal.fire({icon:'error',title:'Erro',text:e.message});
    }
};


window._tcVerAvaliacao = function(cId, dia) {
    const c = _candidatos.find(x => x.id === cId);
    if (!c) return;
    const aval = (c.avaliacoes || []).find(a => String(a.dia) === String(dia));
    if (!aval) return;

    let resps = {};
    try { resps = JSON.parse(aval.respostas_json || '{}'); } catch(e){}

    const ps = _getPerguntasCandidato(c.tipo, dia, resps, c.tipo_teste_extra);

    let html = '<div style="text-align:left;font-size:0.85rem;font-family:sans-serif;">';
    html += '<p><b>Avaliador:</b> ' + (aval.avaliador_nome||'N/A') + '<br><b>Média Final:</b> ' + Number(aval.media_notas||0).toFixed(1) + '</p>';
    if (aval.audio_url) {
        html += '<div style="background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:8px;margin-bottom:15px;">';
        html += '<p style="margin:0 0 8px 0;font-weight:bold;color:#475569;">Áudio do Avaliador</p>';
        html += '<audio controls src="'+aval.audio_url+'" style="width:100%;height:35px;"></audio>';
        html += '</div>';
    }
    html += '<h4 style="margin:10px 0 5px 0;color:#334155;border-bottom:1px solid #e2e8f0;padding-bottom:5px;">Respostas</h4>';
    html += '<ul style="padding-left:15px;margin-top:10px;color:#475569;">';
    ps.forEach((q, i) => {
        let nota = resps[i] || '-';
        let cor = nota >= 4 ? '#10b981' : (nota >= 3 ? '#eab308' : '#ef4444');
        if(nota==='-') cor='#64748b';
        html += '<li style="margin-bottom:12px;">' + q + '<br><strong style="color:'+cor+';font-size:0.9rem;">Nota: '+nota+'</strong></li>';
    });
    html += '</ul></div>';

    Swal.fire({
        title: 'Detalhes da Avaliação',
        html: html,
        width: 500,
        showCloseButton: true,
        showConfirmButton: false
    });
};

    // ── Timer SLA: re-renderiza a cada 60s (minuto a minuto) quando há candidatos "Aguardando Data" ──
    if (window._tcSlaInt) clearInterval(window._tcSlaInt);
    window._tcSlaInt = setInterval(() => {
        const t = window.appOpenTabs ? window.appOpenTabs.find(x => x.active) : null;
        if (t && t.target === 'testes-candidatos') {
            if (_candidatos && _candidatos.some(c => c.status === 'Aguardando Data')) {
                _render();
            }
        }
    }, 60000);

    // ── Polling SLA Alertas: verifica a cada 30s se algum candidato estourou o SLA ──
    if (!window._tcSlaAlertasVisto) window._tcSlaAlertasVisto = new Set();

    async function _checkSlaAlertas() {
        // Só verifica se a aba de candidatos estiver ativa
        const t = window.appOpenTabs ? window.appOpenTabs.find(x => x.active) : null;
        if (!t || t.target !== 'testes-candidatos') return;
        try {
            const r = await fetch(API('/api/candidatos-teste/sla-alertas'), { headers: { Authorization: 'Bearer ' + token() } });
            if (!r.ok) return;
            const alertas = await r.json();
            for (const a of alertas) {
                const key = 'sla_' + a.id;
                if (window._tcSlaAlertasVisto.has(key)) continue;
                window._tcSlaAlertasVisto.add(key);
                Swal.fire({
                    icon: 'warning',
                    title: '⏰ SLA Estourado!',
                    html: `<div style="text-align:center;">
                        <p style="font-size:1rem;font-weight:700;color:#dc2626;margin:8px 0;">${a.nome}</p>
                        <p style="font-size:0.88rem;color:#666;margin:0;">${a.tipo}</p>
                        <p style="font-size:0.85rem;color:#dc2626;margin-top:10px;">Este candidato está em <strong>"Aguardando Data"</strong> há mais de 2 horas úteis sem marcação de data de teste.</p>
                    </div>`,
                    confirmButtonText: 'Entendido',
                    confirmButtonColor: '#dc2626',
                    showClass: { popup: 'animate__animated animate__shakeX' }
                });
            }
        } catch(e) { /* silencioso */ }
    }

    // Roda imediatamente e depois a cada 30 segundos
    _checkSlaAlertas();
    if (window._tcSlaPollingInt) clearInterval(window._tcSlaPollingInt);
    window._tcSlaPollingInt = setInterval(_checkSlaAlertas, 30000);

})();
