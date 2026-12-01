/**
 * padaria.js
 * RH › Pagamentos › Padaria
 *
 * - Gera automaticamente todos os dias úteis do mês (segunda a sexta, excluindo sábados, domingos e feriados)
 * - Cada dia útil nasce com Data (DD/MM/AA), Quantidade = 55 (editável), Valor = 41,25 (editável), Observação e botão Excluir
 * - Permite adicionar linha avulsa com quantidade e valor separados e Observação obrigatória
 * - Gera planilha XLSX e envia ao Financeiro informando pagamento até o 5º dia útil do mês
 */
(function () {
    'use strict';

    const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    let _mes = null;
    let _data = null;      // resposta de GET /padaria/fechamento
    let _linhas = [];      // linhas em edição
    let _sujo = false;     // há alterações não salvas

    // ── Utilidades ───────────────────────────────────────────────────────────────
    const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const brl = v => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const mesLabel = m => { const p = String(m || '').split('-'); return p.length === 2 ? MESES[parseInt(p[1], 10) - 1] + '/' + p[0] : ''; };
    const fmtDataHora = s => {
        if (!s) return '';
        const d = new Date(String(s).replace(' ', 'T') + (String(s).includes('Z') || String(s).includes('T') ? '' : 'Z'));
        return isNaN(d.getTime()) ? String(s) : d.toLocaleString('pt-BR');
    };
    const mesAtual = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
    const getToken = () => window.currentToken || (typeof currentToken !== 'undefined' ? currentToken : '') || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
    const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/\./g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
    const fmtNum2 = v => (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const erroSwal = (titulo, msg) => Swal.fire({ icon: 'error', title: titulo, text: msg, confirmButtonColor: '#b45309' });

    function isoParaDDMMAA(iso) {
        const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return String(iso || '');
        return `${m[3]}/${m[2]}/${m[1].slice(-2)}`;
    }

    function diaSemanaCurtoIso(iso) {
        const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return '';
        const dt = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10), 12, 0, 0);
        return isNaN(dt.getTime()) ? '' : DIAS_CURTOS[dt.getDay()];
    }

    function parseTextoDataParaIso(txt) {
        const limpo = String(txt || '').trim();
        if (!limpo) return '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(limpo)) return limpo;
        const m = limpo.match(/^(\d{1,2})\s*[\/.\-]\s*(\d{1,2})(?:\s*[\/.\-]\s*(\d{2,4}))?$/);
        if (!m) return null;
        const dd = parseInt(m[1], 10);
        const mm = parseInt(m[2], 10);
        let yyyy = _mes ? parseInt(_mes.slice(0, 4), 10) : new Date().getFullYear();
        if (m[3]) {
            yyyy = parseInt(m[3], 10);
            if (yyyy < 100) yyyy += 2000;
        }
        if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
        const dt = new Date(yyyy, mm - 1, dd, 12, 0, 0);
        if (dt.getFullYear() !== yyyy || dt.getMonth() !== mm - 1 || dt.getDate() !== dd) return null;
        return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }

    async function api(path, opts) {
        opts = opts || {};
        const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';
        const headers = Object.assign({ Authorization: 'Bearer ' + getToken() }, opts.headers || {});
        if (opts.body && !(opts.body instanceof FormData) && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
        const r = await fetch(apiBase + path, Object.assign({}, opts, { headers }));
        let b = null;
        try { b = await r.json(); } catch (e) { /* resposta sem JSON */ }
        if (!r.ok) throw new Error((b && b.error) || ('Erro HTTP ' + r.status));
        return b;
    }

    async function baixarArquivo(path, nomeFallback) {
        const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';
        const r = await fetch(apiBase + path, { headers: { Authorization: 'Bearer ' + getToken() } });
        if (!r.ok) { let b = null; try { b = await r.json(); } catch (e) { /* sem JSON */ } throw new Error((b && b.error) || ('Erro HTTP ' + r.status)); }
        const blob = await r.blob();
        const cd = r.headers.get('Content-Disposition') || '';
        const m = cd.match(/filename="?([^";]+)"?/i);
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = (m && m[1]) || nomeFallback;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }

    // ── Tela ─────────────────────────────────────────────────────────────────────
    window.renderPadaria = async function () {
        const c = document.getElementById('rh-padaria-container') || document.getElementById('view-rh-padaria');
        if (!c) return;
        if (!_mes) _mes = mesAtual();
        c.innerHTML = `
        <div style="padding:1.5rem 2rem;max-width:1400px;margin:0 auto;">
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:1.25rem;">
                <div style="display:flex;align-items:center;gap:12px;">
                    <div style="width:46px;height:46px;border-radius:12px;background:#fef3c7;display:flex;align-items:center;justify-content:center;"><i class="ph ph-cookie" style="font-size:1.6rem;color:#b45309;"></i></div>
                    <div>
                        <h2 style="margin:0;font-size:1.35rem;color:#0f172a;">Padaria</h2>
                        <div style="font-size:0.82rem;color:#64748b;">Dias úteis do mês (segunda a sexta, excluindo sábados, domingos e feriados) • fechamento para pagamento</div>
                    </div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <label style="font-size:0.8rem;font-weight:700;color:#475569;">Mês</label>
                    <input type="month" id="pad-mes" value="${esc(_mes)}" onchange="window._padMudarMes(this.value)" style="border:1.5px solid #cbd5e1;border-radius:8px;padding:7px 10px;font-size:0.9rem;text-transform:none;">
                    <button class="btn btn-secondary" onclick="window._padRestaurarMes()" title="Restaurar os dias úteis padrão do mês (55 un. / R$ 41,25)"><i class="ph ph-arrows-clockwise"></i> Restaurar dias úteis</button>
                    <button class="btn btn-secondary" onclick="window._padConfig()" title="Configurações (e-mail do financeiro e dados para pagamento)"><i class="ph ph-gear"></i></button>
                </div>
            </div>
            <div id="pad-body"><div style="padding:3rem;text-align:center;color:#64748b;"><i class="ph ph-spinner ph-spin"></i> Carregando dias úteis...</div></div>
        </div>`;
        await carregar();
    };

    async function carregar() {
        const body = document.getElementById('pad-body');
        if (!body) return;
        try {
            _data = await api('/padaria/fechamento?mes=' + encodeURIComponent(_mes));
            _linhas = (_data.fechamento && Array.isArray(_data.fechamento.linhas))
                ? JSON.parse(JSON.stringify(_data.fechamento.linhas))
                : [];
            _sujo = false;
            body.innerHTML = renderCorpo();
            atualizarTotais();
        } catch (e) {
            body.innerHTML = `<div style="padding:2rem;text-align:center;color:#dc2626;background:#fef2f2;border:1px solid #fecaca;border-radius:10px;"><i class="ph ph-warning-circle"></i> ${esc(e.message)}</div>`;
        }
    }

    window._padMudarMes = async function (v) {
        if (!/^\d{4}-\d{2}$/.test(v || '')) return;
        if (_sujo && !(await confirmarDescarte())) { const i = document.getElementById('pad-mes'); if (i) i.value = _mes; return; }
        _mes = v;
        carregar();
    };

    async function confirmarDescarte() {
        const r = await Swal.fire({ icon: 'warning', title: 'Alterações não salvas', text: 'Há alterações na tabela que ainda não foram salvas. Descartar?', showCancelButton: true, confirmButtonText: 'Descartar', cancelButtonText: 'Voltar', confirmButtonColor: '#b45309' });
        return r.isConfirmed;
    }

    function card(titulo, valor, cor, icone, sub, idValor) {
        return `<div style="flex:1;min-width:190px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;border-left:4px solid ${cor};">
            <div style="font-size:0.75rem;font-weight:700;color:#64748b;text-transform:uppercase;display:flex;align-items:center;gap:6px;"><i class="ph ${icone}" style="color:${cor};"></i>${esc(titulo)}</div>
            <div ${idValor ? `id="${idValor}"` : ''} style="font-size:1.5rem;font-weight:800;color:#0f172a;margin-top:4px;">${valor}</div>
            ${sub ? `<div ${idValor ? `id="${idValor}-sub"` : ''} style="font-size:0.75rem;color:#64748b;margin-top:2px;">${sub}</div>` : ''}
        </div>`;
    }

    function renderCorpo() {
        const f = _data && _data.fechamento;
        if (!f) {
            return `<div style="background:#fff;border:1px dashed #cbd5e1;border-radius:12px;padding:2.5rem;text-align:center;color:#475569;">
                <i class="ph ph-calendar-blank" style="font-size:2.4rem;color:#b45309;"></i>
                <div style="font-weight:700;margin:8px 0 8px;">Nenhum lançamento em ${esc(mesLabel(_mes))}</div>
                <button class="btn btn-primary" onclick="window._padRestaurarMes(true)" style="background:#b45309;border-color:#b45309;"><i class="ph ph-calendar-plus"></i> Gerar dias úteis do mês</button>
            </div>`;
        }

        const feriadosMes = Array.isArray(f.feriados_excluidos) ? f.feriados_excluidos : [];
        const txtFeriados = feriadosMes.length
            ? feriadosMes.map(fer => `${isoParaDDMMAA(fer.data)} (${fer.nome})`).join(' • ')
            : 'Nenhum feriado em dia de semana neste mês';

        const cards = `<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:1rem;">
            ${card('Total — ' + esc(mesLabel(f.mes_ref)), esc(brl(f.valor_total)), '#b45309', 'ph-currency-dollar', 'Padrão dia útil: R$ 41,25', 'pad-card-total')}
            ${card('Quantidade total', f.qtd_total, '#0ea5e9', 'ph-stack', 'Padrão dia útil: 55 un.', 'pad-card-qtd')}
            ${card('Lançamentos', f.linhas.length, '#16a34a', 'ph-calendar-check', 'Seg a sex (sem sáb, dom e feriados)', 'pad-card-dias')}
        </div>`;

        const infoBarra = `<div style="background:#fffbeb;border:1px solid #fde68a;color:#92400e;border-radius:10px;padding:9px 14px;margin-bottom:10px;font-size:0.82rem;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <span><i class="ph ph-calendar-x"></i> <b>Feriados excluídos automaticamente:</b> ${esc(txtFeriados)}</span>
            ${f.atualizado_em ? `<span style="color:#78350f;font-size:0.78rem;">Atualizado em ${esc(fmtDataHora(f.atualizado_em))}</span>` : ''}
        </div>`;

        const tabela = `<div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;margin-bottom:1rem;">
            <div style="overflow-x:auto;">
                <table style="table-layout:fixed;width:990px;min-width:100%;border-collapse:collapse;font-size:0.88rem;">
                    <colgroup>
                        <col style="width:185px;">
                        <col style="width:140px;">
                        <col style="width:160px;">
                        <col style="width:445px;">
                        <col style="width:60px;">
                    </colgroup>
                    <thead>
                        <tr style="background:#f8fafc;color:#475569;font-size:0.75rem;text-transform:uppercase;border-bottom:1px solid #e2e8f0;">
                            <th style="padding:10px 12px;text-align:left;">Data (DD/MM/AA)</th>
                            <th style="padding:10px 12px;text-align:center;">Quantidade</th>
                            <th style="padding:10px 12px;text-align:right;">Valor R$</th>
                            <th style="padding:10px 12px;text-align:left;">Observação</th>
                            <th style="padding:10px 8px;text-align:center;">Ação</th>
                        </tr>
                    </thead>
                    <tbody id="pad-tbody">${_linhas.length ? _linhas.map((l, i) => renderLinha(l, i)).join('') : `<tr><td colspan="5" style="padding:2rem;text-align:center;color:#94a3b8;">Nenhuma linha lançada neste mês. Clique em <b>Adicionar linha avulsa</b> ou <b>Restaurar dias úteis</b>.</td></tr>`}</tbody>
                    <tfoot>
                        <tr style="background:#fffbeb;font-weight:800;border-top:2px solid #fde68a;">
                            <td style="padding:10px 12px;">TOTAL</td>
                            <td style="padding:10px 12px;text-align:center;" id="pad-foot-qtd">0</td>
                            <td style="padding:10px 12px;text-align:right;" id="pad-foot-valor">R$ 0,00</td>
                            <td colspan="2"></td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        </div>`;

        const acoes = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:1.25rem;">
            <button class="btn btn-secondary" onclick="window._padAddLinhaAvulsa()" style="border-color:#b45309;color:#b45309;font-weight:600;"><i class="ph ph-plus-circle"></i> Adicionar linha avulsa</button>
            <button class="btn btn-secondary" id="pad-btn-salvar" onclick="window._padSalvar()"><i class="ph ph-floppy-disk"></i> Salvar alterações</button>
            <button class="btn btn-secondary" onclick="window._padGerarPlanilha()"><i class="ph ph-file-xls"></i> Gerar Planilha</button>
            <button class="btn btn-primary" onclick="window._padEnviar()" style="background:#16a34a;border-color:#16a34a;"><i class="ph ph-paper-plane-tilt"></i> Enviar para o Financeiro</button>
        </div>`;

        let envio = '';
        if (f.enviado_em) {
            envio = `<div style="font-size:0.85rem;color:#166534;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:10px 14px;"><i class="ph ph-check-circle"></i> Enviado ao financeiro (${esc(f.email_destino)}) em ${esc(fmtDataHora(f.enviado_em))} por ${esc(f.enviado_por || '-')} — valor enviado: <b>${esc(brl(f.enviado_valor))}</b>.${f.alterado_apos_envio ? ' <span style="color:#92400e;"><i class="ph ph-warning"></i> O valor mudou depois do envio. Envie novamente se necessário.</span>' : ''}</div>`;
        }
        return cards + infoBarra + tabela + acoes + envio;
    }

    function renderLinha(l, i) {
        const inpBase = 'border:1px solid #cbd5e1;border-radius:6px;padding:6px 8px;font-size:0.85rem;width:100%;box-sizing:border-box;text-transform:none;background:#fff;';
        const isAvulsa = !!l.avulsa;
        const obsVaziaAvulsa = isAvulsa && !String(l.observacao || '').trim();
        const obsBorder = obsVaziaAvulsa ? 'border:1.5px solid #ef4444;background:#fef2f2;' : 'border:1px solid #cbd5e1;background:#fff;';
        const ddmmaa = isoParaDDMMAA(l.data);
        const dowTxt = diaSemanaCurtoIso(l.data);
        const badgeLateral = isAvulsa
            ? `<span style="background:#fef3c7;color:#b45309;border:1px solid #fde68a;border-radius:4px;padding:1px 5px;font-size:0.68rem;font-weight:700;flex-shrink:0;" title="Linha avulsa (observação obrigatória)">Avulsa</span>`
            : (dowTxt ? `<span style="color:#94a3b8;font-size:0.74rem;font-weight:600;width:26px;text-align:center;flex-shrink:0;">${esc(dowTxt)}</span>` : '');

        return `<tr data-i="${i}" style="border-bottom:1px solid #f1f5f9;${isAvulsa ? 'background:#fffdf7;' : ''}">
            <td style="padding:6px 12px;overflow-wrap:break-word;">
                <div style="display:flex;align-items:center;gap:6px;">
                    <div style="position:relative;flex:1;min-width:0;">
                        <input type="text" id="pad-data-txt-${i}" value="${esc(ddmmaa)}" placeholder="DD/MM/AA" maxlength="10"
                            oninput="window._padEditarDataTexto(${i}, this.value)"
                            onblur="window._padFormatarDataBlur(${i}, this)"
                            style="${inpBase}padding-right:26px;font-variant-numeric:tabular-nums;">
                        <label title="Selecionar no calendário" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);cursor:pointer;color:#64748b;display:flex;align-items:center;">
                            <i class="ph ph-calendar-blank" style="font-size:0.95rem;pointer-events:none;"></i>
                            <input type="date" value="${esc(/^\d{4}-\d{2}-\d{2}$/.test(l.data || '') ? l.data : '')}"
                                onchange="window._padEscolherDataCalendario(${i}, this.value)"
                                style="position:absolute;inset:0;opacity:0;width:18px;height:18px;cursor:pointer;">
                        </label>
                    </div>
                    ${badgeLateral}
                </div>
            </td>
            <td style="padding:6px 12px;">
                <input type="number" id="pad-qtd-${i}" min="0" step="1" value="${esc(l.quantidade)}"
                    onfocus="this.select()"
                    oninput="window._padCampo(${i},'quantidade',this.value)"
                    style="${inpBase}text-align:center;">
            </td>
            <td style="padding:6px 12px;">
                <input type="text" id="pad-val-${i}" inputmode="decimal" value="${esc(fmtNum2(l.valor))}"
                    onfocus="this.select()"
                    oninput="window._padCampo(${i},'valor',this.value)"
                    onblur="this.value=window._padFmt(this.value)"
                    style="${inpBase}text-align:right;">
            </td>
            <td style="padding:6px 12px;overflow-wrap:break-word;">
                <input type="text" id="pad-obs-${i}" maxlength="500" value="${esc(l.observacao)}"
                    placeholder="${isAvulsa ? 'Observação obrigatória na linha avulsa *' : 'Inserir observação...'}"
                    oninput="window._padCampo(${i},'observacao',this.value)"
                    style="${inpBase}${obsBorder}">
            </td>
            <td style="padding:6px 8px;text-align:center;">
                <button type="button" class="btn btn-secondary" title="Excluir linha" onclick="window._padDelLinha(${i})" style="padding:5px 8px;color:#dc2626;border-color:#fecaca;background:#fff;">
                    <i class="ph ph-trash"></i>
                </button>
            </td>
        </tr>`;
    }

    window._padFmt = v => fmtNum2(num(v));

    function marcarSujo() {
        _sujo = true;
        const b = document.getElementById('pad-btn-salvar');
        if (b) { b.style.background = '#b45309'; b.style.borderColor = '#b45309'; b.style.color = '#fff'; }
    }

    function atualizarTotais() {
        const f = _data && _data.fechamento;
        if (!f) return;
        const qtd = _linhas.reduce((a, l) => a + (Number(l.quantidade) || 0), 0);
        const total = Math.round(_linhas.reduce((a, l) => a + (Number(l.valor) || 0), 0) * 100) / 100;
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        set('pad-card-total', brl(total));
        set('pad-card-qtd', qtd);
        set('pad-card-dias', _linhas.length);
        set('pad-foot-qtd', qtd);
        set('pad-foot-valor', brl(total));
    }

    window._padEditarDataTexto = function (i, texto) {
        const l = _linhas[i];
        if (!l) return;
        // Auto-barra simples ao digitar números (ex: 051226 -> 05/12/26)
        const parsed = parseTextoDataParaIso(texto);
        if (parsed !== null) {
            l.data = parsed;
        }
        marcarSujo();
    };

    window._padFormatarDataBlur = function (i, inpEl) {
        const l = _linhas[i];
        if (!l || !inpEl) return;
        let txt = String(inpEl.value || '').trim();
        if (/^\d{6}$/.test(txt)) {
            txt = `${txt.slice(0, 2)}/${txt.slice(2, 4)}/${txt.slice(4, 6)}`;
        } else if (/^\d{8}$/.test(txt)) {
            txt = `${txt.slice(0, 2)}/${txt.slice(2, 4)}/${txt.slice(4, 8)}`;
        }
        const parsed = parseTextoDataParaIso(txt);
        if (parsed) {
            l.data = parsed;
            inpEl.value = isoParaDDMMAA(parsed);
            inpEl.style.borderColor = '#cbd5e1';
            const tb = document.getElementById('pad-tbody');
            if (tb) tb.innerHTML = _linhas.map((item, k) => renderLinha(item, k)).join('');
        } else if (!txt) {
            l.data = '';
        } else {
            inpEl.style.borderColor = '#ef4444';
        }
    };

    window._padEscolherDataCalendario = function (i, isoVal) {
        const l = _linhas[i];
        if (!l || !isoVal) return;
        l.data = isoVal;
        marcarSujo();
        const tb = document.getElementById('pad-tbody');
        if (tb) tb.innerHTML = _linhas.map((item, k) => renderLinha(item, k)).join('');
        atualizarTotais();
    };

    window._padCampo = function (i, campo, valor) {
        const l = _linhas[i];
        if (!l) return;
        if (campo === 'valor') {
            l.valor = Math.round(num(valor) * 100) / 100;
        } else if (campo === 'quantidade') {
            l.quantidade = Math.max(0, Math.round(parseFloat(valor) || 0));
        } else if (campo === 'observacao') {
            l.observacao = valor;
            if (l.avulsa) {
                const inpObs = document.getElementById('pad-obs-' + i);
                if (inpObs) {
                    const vazia = !String(valor || '').trim();
                    inpObs.style.border = vazia ? '1.5px solid #ef4444' : '1px solid #cbd5e1';
                    inpObs.style.background = vazia ? '#fef2f2' : '#fff';
                }
            }
        } else {
            l[campo] = valor;
        }
        marcarSujo();
        atualizarTotais();
    };

    window._padAddLinhaAvulsa = function () {
        if (!_data || !_data.fechamento) return;
        const hoje = new Date();
        const mesHoje = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
        const dataSugerida = (_mes === mesHoje)
            ? `${mesHoje}-${String(hoje.getDate()).padStart(2, '0')}`
            : `${_mes}-01`;

        _linhas.push({
            data: dataSugerida,
            quantidade: 0,
            valor: 0,
            observacao: '',
            avulsa: true
        });
        const tb = document.getElementById('pad-tbody');
        if (tb) tb.innerHTML = _linhas.map((l, k) => renderLinha(l, k)).join('');
        marcarSujo();
        atualizarTotais();

        const novoIdx = _linhas.length - 1;
        setTimeout(() => {
            const qtdEl = document.getElementById('pad-qtd-' + novoIdx);
            if (qtdEl) { qtdEl.focus(); qtdEl.select(); }
        }, 40);
    };

    window._padDelLinha = function (i) {
        _linhas.splice(i, 1);
        const tb = document.getElementById('pad-tbody');
        if (tb) {
            tb.innerHTML = _linhas.length
                ? _linhas.map((l, k) => renderLinha(l, k)).join('')
                : `<tr><td colspan="5" style="padding:2rem;text-align:center;color:#94a3b8;">Nenhuma linha lançada neste mês. Clique em <b>Adicionar linha avulsa</b> ou <b>Restaurar dias úteis</b>.</td></tr>`;
        }
        marcarSujo();
        atualizarTotais();
    };

    function validarLinhasAntesDeSalvar() {
        for (let i = 0; i < _linhas.length; i++) {
            const l = _linhas[i];
            if (!l.data || !/^\d{4}-\d{2}-\d{2}$/.test(l.data)) {
                const dtInp = document.getElementById('pad-data-txt-' + i);
                if (dtInp) dtInp.focus();
                erroSwal('Data inválida', `Informe uma data válida (DD/MM/AA) na linha ${i + 1}.`);
                return false;
            }
            if (l.avulsa && !String(l.observacao || '').trim()) {
                const obsInp = document.getElementById('pad-obs-' + i);
                if (obsInp) {
                    obsInp.style.border = '1.5px solid #ef4444';
                    obsInp.style.background = '#fef2f2';
                    obsInp.focus();
                }
                erroSwal('Observação obrigatória', `Preencha o campo de Observação na linha avulsa do dia ${isoParaDDMMAA(l.data)}.`);
                return false;
            }
        }
        return true;
    }

    window._padSalvar = async function (silencioso) {
        const f = _data && _data.fechamento;
        if (!f) return true;
        if (!validarLinhasAntesDeSalvar()) return false;
        try {
            const r = await api('/padaria/fechamento/' + f.id, { method: 'PUT', body: JSON.stringify({ linhas: _linhas }) });
            f.linhas = JSON.parse(JSON.stringify(_linhas));
            f.valor_total = r.valor_total;
            f.qtd_total = r.qtd_total;
            _sujo = false;
            const b = document.getElementById('pad-btn-salvar');
            if (b) { b.style.background = ''; b.style.borderColor = ''; b.style.color = ''; }
            if (silencioso !== true) Swal.fire({ icon: 'success', title: 'Alterações salvas', timer: 1400, showConfirmButton: false });
            return true;
        } catch (e) { erroSwal('Erro ao salvar', e.message); return false; }
    };

    async function salvarSeSujo() { return _sujo ? window._padSalvar(true) : validarLinhasAntesDeSalvar(); }

    window._padRestaurarMes = async function (semConfirmacao) {
        if (!semConfirmacao) {
            const r = await Swal.fire({
                icon: 'question',
                title: 'Restaurar dias úteis do mês?',
                html: `Isso irá recriar todas as linhas dos dias úteis (segunda a sexta, sem sábados, domingos e feriados) de <b>${esc(mesLabel(_mes))}</b> com Quantidade <b>55</b> e Valor <b>R$ 41,25</b>, substituindo edições ou linhas avulsas deste mês.`,
                showCancelButton: true,
                confirmButtonText: 'Sim, restaurar',
                cancelButtonText: 'Cancelar',
                confirmButtonColor: '#b45309'
            });
            if (!r.isConfirmed) return;
        }
        try {
            await api('/padaria/gerar-mes', { method: 'POST', body: JSON.stringify({ mes: _mes }) });
            await carregar();
            Swal.fire({ icon: 'success', title: 'Dias úteis gerados!', timer: 1400, showConfirmButton: false });
        } catch (e) {
            erroSwal('Erro ao gerar mês', e.message);
        }
    };

    window._padGerarPlanilha = async function () {
        const f = _data && _data.fechamento;
        if (!f) return;
        if (!(await salvarSeSujo())) return;
        try { await baixarArquivo('/padaria/fechamento/' + f.id + '/planilha', 'Padaria_' + f.mes_ref + '.xlsx'); }
        catch (e) { erroSwal('Erro ao gerar planilha', e.message); }
    };

    // ── Envio ao financeiro ──────────────────────────────────────────────────────
    function campoModal(rotulo, html) {
        return `<div style="text-align:left;margin-bottom:10px;"><label style="font-size:0.8rem;font-weight:700;color:#475569;display:block;margin-bottom:3px;">${rotulo}</label>${html}</div>`;
    }
    const estiloInput = 'width:100%;box-sizing:border-box;border:1.5px solid #cbd5e1;border-radius:8px;padding:8px 10px;font-size:0.9rem;font-family:inherit;text-transform:none;';

    window._padEnviar = async function () {
        const f = _data && _data.fechamento;
        if (!f) return;
        if (!_linhas.length) return erroSwal('Sem linhas', 'O fechamento não possui linhas.');
        if (!(await salvarSeSujo())) return;
        const cfg = _data.config;
        const assunto = 'Padaria — Fechamento para pagamento — ' + mesLabel(f.mes_ref);
        const msg = 'Prezados,\n\nSegue em anexo a planilha de fechamento da padaria referente a ' + mesLabel(f.mes_ref) + ', para pagamento.\n\nImportante: O pagamento deve ser realizado até o 5º (quinto) dia útil do mês.\n\nAbaixo seguem o valor total e os dados para pagamento.\n\nAtenciosamente,\nRH — América Rental';
        const r = await Swal.fire({
            title: 'Enviar para o Financeiro',
            width: 660,
            html: campoModal('Para (e-mail do financeiro — pode ser editado)', `<input id="pad-em-to" type="text" value="${esc(cfg.email_financeiro)}" style="${estiloInput}">`)
                + campoModal('Assunto', `<input id="pad-em-subj" type="text" value="${esc(assunto)}" style="${estiloInput}">`)
                + campoModal('Mensagem', `<textarea id="pad-em-msg" rows="8" style="${estiloInput}resize:vertical;">${esc(msg)}</textarea>`)
                + `<div style="text-align:left;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:8px 12px;font-size:0.82rem;color:#991b1b;margin-bottom:10px;"><i class="ph ph-calendar-check"></i> <b>Prazo informado no e-mail:</b> Deve ser pago até o 5º (quinto) dia útil do mês.</div>`
                + `<div style="text-align:left;font-size:0.8rem;font-weight:800;color:#92400e;margin:6px 0;">Dados para pagamento (seguem no e-mail)</div>`
                + campoModal('Favorecido', `<input id="pad-em-fav" type="text" value="${esc(cfg.favorecido)}" style="${estiloInput}">`)
                + `<div style="display:flex;gap:10px;"><div style="flex:1;">${campoModal('CPF', `<input id="pad-em-cpf" type="text" value="${esc(cfg.cpf)}" style="${estiloInput}">`)}</div><div style="flex:1;">${campoModal('Chave PIX (celular)', `<input id="pad-em-pix" type="text" value="${esc(cfg.pix)}" style="${estiloInput}">`)}</div></div>`
                + `<label style="display:flex;align-items:center;gap:8px;font-size:0.82rem;color:#475569;text-align:left;"><input id="pad-em-def" type="checkbox"> Salvar e-mail e dados de pagamento como padrão</label>
                   <div style="text-align:left;font-size:0.78rem;color:#64748b;margin-top:8px;"><i class="ph ph-paperclip"></i> Anexo: planilha de ${esc(mesLabel(f.mes_ref))} — ${_linhas.length} lançamento(s), total <b>${esc(brl(f.valor_total))}</b>.</div>`,
            showCancelButton: true, confirmButtonText: 'Enviar', cancelButtonText: 'Cancelar', confirmButtonColor: '#16a34a',
            preConfirm: () => {
                const to = document.getElementById('pad-em-to').value.trim();
                if (!to) { Swal.showValidationMessage('Informe o e-mail do financeiro.'); return false; }
                return {
                    email_destino: to, assunto: document.getElementById('pad-em-subj').value.trim(), mensagem: document.getElementById('pad-em-msg').value.trim(),
                    favorecido: document.getElementById('pad-em-fav').value.trim(), cpf: document.getElementById('pad-em-cpf').value.trim(), pix: document.getElementById('pad-em-pix').value.trim(),
                    salvar_padrao: document.getElementById('pad-em-def').checked
                };
            }
        });
        if (!r.isConfirmed) return;
        Swal.fire({ title: 'Enviando...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
        try {
            await api('/padaria/fechamento/' + f.id + '/enviar', { method: 'POST', body: JSON.stringify(r.value) });
            await Swal.fire({ icon: 'success', title: 'Enviado ao financeiro!', text: 'Planilha e dados para pagamento enviados para ' + r.value.email_destino + '.', confirmButtonColor: '#16a34a' });
            carregar();
        } catch (e) { erroSwal('Falha no envio', e.message); }
    };

    window._padConfig = async function () {
        let cfg;
        try { cfg = await api('/padaria/config'); } catch (e) { return erroSwal('Erro', e.message); }
        const r = await Swal.fire({
            title: 'Configurações da Padaria',
            width: 560,
            html: campoModal('E-mail padrão do financeiro', `<input id="pad-cf-em" type="text" value="${esc(cfg.email_financeiro)}" style="${estiloInput}">`)
                + campoModal('Favorecido (dados para pagamento)', `<input id="pad-cf-fav" type="text" value="${esc(cfg.favorecido)}" style="${estiloInput}">`)
                + campoModal('CPF', `<input id="pad-cf-cpf" type="text" value="${esc(cfg.cpf)}" style="${estiloInput}">`)
                + campoModal('Chave PIX (celular)', `<input id="pad-cf-pix" type="text" value="${esc(cfg.pix)}" style="${estiloInput}">`),
            showCancelButton: true, confirmButtonText: 'Salvar', cancelButtonText: 'Cancelar', confirmButtonColor: '#b45309',
            preConfirm: () => ({
                email_financeiro: document.getElementById('pad-cf-em').value.trim(),
                favorecido: document.getElementById('pad-cf-fav').value.trim(),
                cpf: document.getElementById('pad-cf-cpf').value.trim(),
                pix: document.getElementById('pad-cf-pix').value.trim()
            })
        });
        if (!r.isConfirmed) return;
        try {
            await api('/padaria/config', { method: 'PUT', body: JSON.stringify(r.value) });
            if (_data) _data.config = Object.assign(_data.config || {}, r.value);
        } catch (e) { erroSwal('Erro ao salvar', e.message); }
    };
})();
