// ============================================================
// MÓDULO: GESTÃO → SORTEIO (Exclusivo thais.ricci)
// ============================================================
(function () {
    let _gsSaveTimer = null;
    let _gsSpinning = false;
    let _gsAudioCtx = null;
    let _gsConfettiId = null;
    let _gsEstado = {
        nomes_texto: '',
        participantes: [],
        quantidade_ganhadores: 1,
        nao_repetir: true,
        sorteados: [],
        bg_url: '/assets/sorteio-bg-clean.jpg'
    };

    function _gsEhThaisRicci() {
        let usr = '';
        if (window.currentUser && window.currentUser.username) {
            usr = String(window.currentUser.username).trim().toLowerCase();
        } else {
            try {
                const raw = JSON.parse(localStorage.getItem('erp_user') || '{}');
                usr = String(raw.username || '').trim().toLowerCase();
            } catch (_) {}
        }
        return usr === 'thais.ricci';
    }

    function _gsGetToken() {
        return (typeof currentToken !== 'undefined' && currentToken)
            ? currentToken
            : (window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '');
    }

    function _gsEsc(s) {
        return String(s || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function _gsParseNomes(txt) {
        return String(txt || '')
            .split(/\r?\n/)
            .map(l => l.trim())
            .filter(Boolean);
    }

    function _gsSetSaveStatus(texto, cor) {
        const el = document.getElementById('gs-save-status');
        if (!el) return;
        el.textContent = texto;
        el.style.color = cor || '#16a34a';
    }

    function _gsInjetarEstilos() {
        if (document.getElementById('gs-sorteio-styles')) return;
        const st = document.createElement('style');
        st.id = 'gs-sorteio-styles';
        st.textContent = `
            .gs-top-bar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                flex-wrap: wrap;
                gap: 10px;
                background: #ffffff;
                border: 1px solid #e2e8f0;
                border-radius: 12px;
                padding: 10px 16px;
                margin-bottom: 12px;
                box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
            }
            .gs-link-pill {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                background: #f8fafc;
                border: 1px solid #cbd5e1;
                border-radius: 8px;
                padding: 6px 12px;
                font-size: 0.85rem;
                color: #0f172a;
                font-weight: 600;
            }
            .gs-btn-open-link {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                background: #c90a56;
                color: #ffffff;
                border: none;
                border-radius: 8px;
                padding: 8px 14px;
                font-size: 0.85rem;
                font-weight: 700;
                cursor: pointer;
                text-decoration: none;
                transition: background 0.2s, transform 0.15s;
            }
            .gs-btn-open-link:hover {
                background: #a50443;
                transform: translateY(-1px);
            }
            .gs-btn-sec {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                background: #f1f5f9;
                color: #334155;
                border: 1px solid #cbd5e1;
                border-radius: 8px;
                padding: 7px 12px;
                font-size: 0.82rem;
                font-weight: 600;
                cursor: pointer;
                transition: background 0.18s;
            }
            .gs-btn-sec:hover {
                background: #e2e8f0;
            }
            .gs-stage-outer {
                display: flex;
                justify-content: center;
                width: 100%;
            }
            .gs-stage {
                position: relative;
                width: min(100%, calc((100vh - 175px) * 16 / 9));
                min-width: 680px;
                aspect-ratio: 16 / 9;
                background-image: url('/assets/sorteio-bg-clean.jpg');
                background-size: 100% 100%;
                background-position: center;
                background-repeat: no-repeat;
                border-radius: 14px;
                box-shadow: 0 14px 40px rgba(4, 41, 79, 0.25);
                overflow: hidden;
                container-type: inline-size;
            }
            .gs-card-left {
                position: absolute;
                left: 9.8%;
                top: 35.0%;
                width: 22.0%;
                height: 32.9%;
                display: flex;
                flex-direction: column;
                justify-content: space-between;
                padding: 0.45cqw 0.75cqw;
                z-index: 10;
            }
            .gs-card-title {
                display: flex;
                align-items: center;
                gap: 0.5cqw;
                color: #06396b;
                font-weight: 800;
                font-size: 1.38cqw;
                margin-bottom: 0.4cqw;
            }
            .gs-card-title i {
                font-size: 1.6cqw;
            }
            .gs-textarea {
                flex: 1;
                min-height: 0;
                width: 100%;
                resize: none;
                background: #ffffff;
                border: 1.5px solid #dfd5c5;
                border-radius: 0.65cqw;
                padding: 0.55cqw 0.7cqw;
                font-family: 'Inter', sans-serif;
                font-size: 0.98cqw;
                line-height: 1.42;
                color: #1e293b;
                text-transform: none !important;
                outline: none;
            }
            .gs-textarea:focus {
                border-color: #c90a56;
                box-shadow: 0 0 0 2px rgba(201, 10, 86, 0.14);
            }
            .gs-total-row {
                display: flex;
                align-items: center;
                gap: 0.45cqw;
                margin: 0.42cqw 0;
                font-size: 0.98cqw;
                font-weight: 700;
                color: #1e293b;
            }
            .gs-total-badge {
                background: #fbd39a;
                color: #1e293b;
                font-weight: 800;
                font-size: 1.0cqw;
                padding: 0.1cqw 0.55cqw;
                border-radius: 0.4cqw;
                min-width: 1.9cqw;
                text-align: center;
            }
            .gs-btn-limpar {
                width: 100%;
                background: #ffffff;
                color: #b1064c;
                border: 1.5px solid #b1064c;
                border-radius: 0.6cqw;
                padding: 0.42cqw 0.6cqw;
                font-family: 'Inter', sans-serif;
                font-size: 0.96cqw;
                font-weight: 700;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 0.4cqw;
                transition: background 0.18s, color 0.18s;
                text-transform: none;
            }
            .gs-btn-limpar:hover {
                background: #fdf2f8;
            }

            /* Card Direito — Configurações editáveis */
            .gs-card-right {
                position: absolute;
                left: 69.0%;
                top: 35.0%;
                width: 22.1%;
                height: 32.5%;
                display: flex;
                flex-direction: column;
                justify-content: space-between;
                padding: 0.5cqw 0.85cqw;
                z-index: 10;
            }
            .gs-cfg-label {
                font-size: 0.98cqw;
                font-weight: 700;
                color: #1e293b;
                margin-top: 0.25cqw;
            }
            .gs-stepper-row {
                display: flex;
                align-items: center;
                justify-content: flex-start;
                gap: 0.65cqw;
                margin: 0.6cqw 0;
            }
            .gs-step-btn {
                width: 2.9cqw;
                height: 2.9cqw;
                border-radius: 0.55cqw;
                border: none;
                background: #b1064c;
                color: #ffffff;
                font-size: 1.45cqw;
                font-weight: 800;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                transition: filter 0.15s, transform 0.12s;
            }
            .gs-step-btn:hover {
                filter: brightness(1.1);
                transform: scale(1.04);
            }
            .gs-step-input {
                width: 5.4cqw;
                height: 2.9cqw;
                border-radius: 0.55cqw;
                border: 1.5px solid #dfd5c5;
                background: #ffffff;
                text-align: center;
                font-family: 'Inter', sans-serif;
                font-size: 1.35cqw;
                font-weight: 800;
                color: #0f172a;
                outline: none;
            }
            .gs-check-label {
                display: flex;
                align-items: center;
                gap: 0.55cqw;
                font-size: 0.94cqw;
                font-weight: 600;
                color: #1e293b;
                line-height: 1.3;
                cursor: pointer;
                text-transform: none;
            }
            .gs-check-label input[type="checkbox"] {
                width: 1.55cqw;
                height: 1.55cqw;
                accent-color: #b1064c;
                cursor: pointer;
                flex-shrink: 0;
            }

            /* Botão Central Realizar Sorteio */
            .gs-btn-sortear {
                position: absolute;
                left: 35.16%;
                top: 59.1%;
                width: 29.69%;
                height: 7.75%;
                border-radius: 999px;
                border: 0.22cqw solid #f19ab8;
                background: linear-gradient(180deg, #c90a56 0%, #a50443 100%);
                color: #ffffff;
                font-weight: 800;
                font-size: 1.5cqw;
                letter-spacing: 0.03em;
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 0.75cqw;
                cursor: pointer;
                z-index: 15;
                box-shadow: 0 8px 22px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.28);
                transition: transform 0.16s ease, filter 0.2s ease;
            }
            .gs-btn-sortear:hover:not(:disabled) {
                transform: translateY(-2px) scale(1.02);
                filter: brightness(1.07);
            }
            .gs-btn-sortear:disabled {
                cursor: wait;
                opacity: 0.88;
            }
            .gs-play-tri {
                width: 0;
                height: 0;
                border-top: 0.65cqw solid transparent;
                border-bottom: 0.65cqw solid transparent;
                border-left: 1.08cqw solid #ffffff;
                display: inline-block;
            }

            /* Marquee GANHADOR(A) */
            .gs-marquee {
                position: absolute;
                left: 24.0%;
                top: 75.4%;
                width: 52.0%;
                height: 13.7%;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                z-index: 12;
                padding: 0.2cqw 1.1cqw;
            }
            .gs-marquee-title {
                font-weight: 900;
                font-size: 1.68cqw;
                color: #06396b;
                letter-spacing: 0.03em;
                line-height: 1.1;
                margin-bottom: 0.12cqw;
            }
            .gs-marquee-row {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 1.1cqw;
                width: 100%;
                min-height: 4.3cqw;
            }
            .gs-rays {
                width: 3.0cqw;
                height: 3.0cqw;
                flex-shrink: 0;
            }
            .gs-slot {
                max-width: 82%;
                text-align: center;
                font-weight: 900;
                font-size: 3.2cqw;
                line-height: 1.08;
                color: #06396b;
                text-transform: none;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .gs-slot.is-name {
                font-size: 2.25cqw;
                white-space: nowrap;
            }
            .gs-slot.is-multi {
                font-size: 1.48cqw;
                white-space: normal;
            }
            .gs-slot.winner-final {
                color: #b1064c;
            }

            /* Comemoração interna */
            .gs-confetti-canvas {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                pointer-events: none;
                z-index: 35;
            }
            .gs-celebration {
                position: absolute;
                inset: 0;
                z-index: 40;
                background: rgba(4, 30, 62, 0.72);
                backdrop-filter: blur(4px);
                display: none;
                align-items: center;
                justify-content: center;
                padding: 2cqw;
            }
            .gs-celebration.visible {
                display: flex;
            }
            .gs-celebration-card {
                background: linear-gradient(180deg, #fffdf7 0%, #fcf1db 100%);
                border: 0.32cqw solid #fbbf24;
                border-radius: 2.0cqw;
                padding: 2.2cqw 3.2cqw;
                max-width: 68%;
                min-width: 42%;
                text-align: center;
                box-shadow: 0 22px 60px rgba(0, 0, 0, 0.5);
            }
            .gs-celebration-badge {
                display: inline-block;
                background: linear-gradient(90deg, #c90a56 0%, #e11d48 50%, #c90a56 100%);
                color: #ffffff;
                font-weight: 900;
                font-size: 2.15cqw;
                padding: 0.4cqw 1.8cqw;
                border-radius: 999px;
                margin: 0.4cqw 0 1.0cqw 0;
            }
            .gs-celebration-name {
                font-weight: 900;
                font-size: 2.7cqw;
                color: #06396b;
                margin-bottom: 1.3cqw;
                line-height: 1.2;
                text-transform: none;
            }
        `;
        document.head.appendChild(st);
    }

    function _gsAtualizarContadoresLocais() {
        const ta = document.getElementById('gs-nomes-textarea');
        const totEl = document.getElementById('gs-total-nomes');
        const nomes = _gsParseNomes(ta ? ta.value : '');
        if (totEl) totEl.textContent = String(nomes.length);

        const sortInfo = document.getElementById('gs-sorteados-count');
        const btnResetSort = document.getElementById('gs-btn-reset-sorteados');
        const qtdSort = Array.isArray(_gsEstado.sorteados) ? _gsEstado.sorteados.length : 0;
        if (sortInfo) sortInfo.textContent = `Já sorteados: ${qtdSort}`;
        if (btnResetSort) btnResetSort.style.display = qtdSort > 0 ? 'inline-flex' : 'none';
    }

    async function _gsSalvarConfigAgora(extraPayload) {
        clearTimeout(_gsSaveTimer);
        const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';
        const token = _gsGetToken();
        const ta = document.getElementById('gs-nomes-textarea');
        const qtdIn = document.getElementById('gs-qtd-input');
        const chkNaoRep = document.getElementById('gs-chk-nao-repetir');

        const payload = {
            nomes_texto: ta ? ta.value : _gsEstado.nomes_texto,
            quantidade_ganhadores: Math.max(1, Math.min(50, parseInt(qtdIn ? qtdIn.value : _gsEstado.quantidade_ganhadores, 10) || 1)),
            nao_repetir: chkNaoRep ? Boolean(chkNaoRep.checked) : Boolean(_gsEstado.nao_repetir),
            ...(extraPayload || {})
        };

        _gsSetSaveStatus('Salvando...', '#d97706');
        try {
            const r = await fetch(`${apiBase}/gestao/sorteio/config`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                },
                body: JSON.stringify(payload)
            });
            const data = await r.json();
            if (!r.ok || !data.ok) {
                throw new Error(data.error || 'Falha ao salvar configuração.');
            }
            if (data.estado) {
                _gsEstado = data.estado;
                if (extraPayload && (extraPayload.limpar_lista || extraPayload.reiniciar_sorteados)) {
                    if (ta && extraPayload.limpar_lista) ta.value = '';
                    const slot = document.getElementById('gs-ganhador-slot');
                    if (slot) {
                        slot.className = 'gs-slot';
                        slot.textContent = '?';
                    }
                }
                _gsAtualizarContadoresLocais();
            }
            _gsSetSaveStatus('Sincronizado com o link ✓', '#16a34a');
            return true;
        } catch (err) {
            console.error('[SORTEIO SAVE]', err);
            _gsSetSaveStatus('Erro ao sincronizar', '#dc2626');
            return false;
        }
    }

    function _gsAgendarAutoSave() {
        _gsAtualizarContadoresLocais();
        _gsSetSaveStatus('Alterações pendentes...', '#64748b');
        clearTimeout(_gsSaveTimer);
        _gsSaveTimer = setTimeout(() => {
            _gsSalvarConfigAgora();
        }, 380);
    }

    window._gsAlterarQtd = function (delta) {
        const qtdIn = document.getElementById('gs-qtd-input');
        if (!qtdIn) return;
        const atual = parseInt(qtdIn.value, 10) || 1;
        const novo = Math.max(1, Math.min(50, atual + delta));
        qtdIn.value = String(novo);
        const titleEl = document.getElementById('gs-marquee-title');
        if (titleEl) titleEl.textContent = novo > 1 ? 'GANHADORES(AS)' : 'GANHADOR(A)';
        _gsAgendarAutoSave();
    };

    window._gsOnQtdInput = function () {
        const qtdIn = document.getElementById('gs-qtd-input');
        if (!qtdIn) return;
        let val = parseInt(qtdIn.value, 10);
        if (!Number.isFinite(val) || val < 1) val = 1;
        if (val > 50) val = 50;
        qtdIn.value = String(val);
        const titleEl = document.getElementById('gs-marquee-title');
        if (titleEl) titleEl.textContent = val > 1 ? 'GANHADORES(AS)' : 'GANHADOR(A)';
        _gsAgendarAutoSave();
    };

    window._gsLimparLista = async function () {
        const ta = document.getElementById('gs-nomes-textarea');
        if (ta && !ta.value.trim() && (!_gsEstado.sorteados || _gsEstado.sorteados.length === 0)) return;

        if (typeof Swal !== 'undefined') {
            const conf = await Swal.fire({
                icon: 'warning',
                title: 'Limpar lista de participantes?',
                text: 'Todos os nomes colados e o histórico de sorteados serão limpos.',
                showCancelButton: true,
                confirmButtonText: 'Sim, limpar lista',
                cancelButtonText: 'Cancelar',
                confirmButtonColor: '#b1064c'
            });
            if (!conf.isConfirmed) return;
        } else if (!window.confirm('Deseja limpar toda a lista de participantes?')) {
            return;
        }

        await _gsSalvarConfigAgora({ limpar_lista: true, nomes_texto: '' });
    };

    window._gsReiniciarSorteados = async function () {
        await _gsSalvarConfigAgora({ reiniciar_sorteados: true });
        if (typeof Swal !== 'undefined') {
            Swal.fire({
                toast: true,
                position: 'top-end',
                icon: 'success',
                title: 'Histórico de sorteados zerado! Todos os nomes estão disponíveis novamente.',
                showConfirmButton: false,
                timer: 2600
            });
        }
    };

    window._gsAbrirLinkPublico = async function () {
        await _gsSalvarConfigAgora();
        const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
        const urlDestino = isLocal ? '/sorteio' : 'https://fluxoar.com.br/sorteio';
        window.open(urlDestino, '_blank', 'noopener');
    };

    window._gsCopiarLinkPublico = async function () {
        const urlOficial = 'https://fluxoar.com.br/sorteio';
        try {
            await navigator.clipboard.writeText(urlOficial);
            const btn = document.getElementById('gs-btn-copy-link');
            if (btn) {
                const orig = btn.innerHTML;
                btn.innerHTML = '<i class="ph ph-check"></i> Link copiado!';
                setTimeout(() => { btn.innerHTML = orig; }, 2000);
            }
        } catch (_) {
            window.prompt('Copie o link do sorteio:', urlOficial);
        }
    };

    function _gsTocarTick(freq, dur, vol) {
        try {
            if (!_gsAudioCtx) _gsAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
            if (_gsAudioCtx.state === 'suspended') _gsAudioCtx.resume();
            const osc = _gsAudioCtx.createOscillator();
            const gain = _gsAudioCtx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, _gsAudioCtx.currentTime);
            gain.gain.setValueAtTime(vol, _gsAudioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, _gsAudioCtx.currentTime + dur);
            osc.connect(gain);
            gain.connect(_gsAudioCtx.destination);
            osc.start();
            osc.stop(_gsAudioCtx.currentTime + dur);
        } catch (_) {}
    }

    function _gsTocarVitoria() {
        try {
            if (!_gsAudioCtx) _gsAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
            if (_gsAudioCtx.state === 'suspended') _gsAudioCtx.resume();
            [523.25, 659.25, 783.99, 1046.50].forEach((f, idx) => {
                const osc = _gsAudioCtx.createOscillator();
                const gain = _gsAudioCtx.createGain();
                const t0 = _gsAudioCtx.currentTime + idx * 0.11;
                osc.type = 'sine';
                osc.frequency.setValueAtTime(f, t0);
                gain.gain.setValueAtTime(0.11, t0);
                gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
                osc.connect(gain);
                gain.connect(_gsAudioCtx.destination);
                osc.start(t0);
                osc.stop(t0 + 0.42);
            });
        } catch (_) {}
    }

    function _gsIniciarConfetes() {
        const canvas = document.getElementById('gs-confetti-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        canvas.width = canvas.offsetWidth;
        canvas.height = canvas.offsetHeight;
        const cores = ['#fbbf24', '#e11d48', '#10b981', '#38bdf8', '#f97316', '#ffffff', '#a855f7'];
        const pecas = Array.from({ length: 130 }, () => ({
            x: Math.random() * canvas.width,
            y: -20 - Math.random() * canvas.height * 0.5,
            w: 6 + Math.random() * 7,
            h: 9 + Math.random() * 9,
            cor: cores[Math.floor(Math.random() * cores.length)],
            vx: -2.2 + Math.random() * 4.4,
            vy: 2.5 + Math.random() * 4.2,
            rot: Math.random() * Math.PI * 2,
            vrot: -0.14 + Math.random() * 0.28
        }));
        cancelAnimationFrame(_gsConfettiId);
        const fim = performance.now() + 6500;
        function tick(now) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (now > fim) return;
            pecas.forEach(p => {
                p.x += p.vx;
                p.y += p.vy;
                p.rot += p.vrot;
                if (p.y > canvas.height + 15) { p.y = -12; p.x = Math.random() * canvas.width; }
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.fillStyle = p.cor;
                ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
                ctx.restore();
            });
            _gsConfettiId = requestAnimationFrame(tick);
        }
        _gsConfettiId = requestAnimationFrame(tick);
    }

    window._gsFecharComemoracao = function () {
        const el = document.getElementById('gs-celebration-overlay');
        if (el) el.classList.remove('visible');
    };

    window._gsRealizarSorteioInterno = async function () {
        if (_gsSpinning) return;
        await _gsSalvarConfigAgora();

        const btn = document.getElementById('gs-btn-sortear');
        const lbl = document.getElementById('gs-btn-sortear-lbl');
        const slot = document.getElementById('gs-ganhador-slot');
        const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';

        window._gsFecharComemoracao();
        _gsSpinning = true;
        if (btn) btn.disabled = true;
        if (lbl) lbl.textContent = 'SORTEANDO...';

        try {
            const r = await fetch(`${apiBase}/public/sorteio/realizar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });
            const res = await r.json();
            if (!r.ok || !res.ok) {
                throw new Error(res.error || 'Erro ao realizar o sorteio.');
            }

            const ganhadores = Array.isArray(res.ganhadores) ? res.ganhadores : [];
            const base = Array.isArray(res.pool_animacao) && res.pool_animacao.length > 0 ? [...res.pool_animacao] : [...ganhadores];
            const totalPassos = Math.max(36, Math.min(58, base.length * 2 + 22));
            const seq = [];
            while (seq.length < totalPassos) {
                const c = [...base];
                for (let i = c.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [c[i], c[j]] = [c[j], c[i]];
                }
                seq.push(...c);
            }
            seq.length = totalPassos;

            if (slot) {
                slot.className = 'gs-slot is-name';
                for (let i = 0; i < seq.length; i++) {
                    const prog = i / (seq.length - 1);
                    const delay = Math.round(42 + Math.pow(prog, 3.1) * 290);
                    slot.textContent = seq[i];
                    _gsTocarTick(480 + Math.round(prog * 220), 0.028, 0.045);
                    await new Promise(rs => setTimeout(rs, delay));
                }
                await new Promise(rs => setTimeout(rs, 160));
                slot.className = ganhadores.length > 1 ? 'gs-slot is-multi winner-final' : 'gs-slot is-name winner-final';
                slot.textContent = ganhadores.join(' • ');
            }

            if (res.estado) {
                _gsEstado = res.estado;
                _gsAtualizarContadoresLocais();
            }

            // Exibir animação "Você ganhou!"
            const ov = document.getElementById('gs-celebration-overlay');
            const badge = document.getElementById('gs-celebration-badge');
            const nameEl = document.getElementById('gs-celebration-name');
            if (ov && nameEl) {
                if (badge) badge.textContent = ganhadores.length > 1 ? '🎉 Vocês ganharam! 🎉' : '🎉 Você ganhou! 🎉';
                nameEl.innerHTML = ganhadores.map(g => _gsEsc(g)).join('<br>');
                ov.classList.add('visible');
                _gsTocarVitoria();
                _gsIniciarConfetes();
            }
        } catch (err) {
            if (typeof Swal !== 'undefined') {
                Swal.fire('Atenção', err.message || 'Não foi possível realizar o sorteio.', 'warning');
            } else {
                alert(err.message || 'Não foi possível realizar o sorteio.');
            }
        } finally {
            _gsSpinning = false;
            if (btn) btn.disabled = false;
            if (lbl) lbl.textContent = 'REALIZAR SORTEIO';
        }
    };

    window.renderGestaoSorteio = async function () {
        const root = document.getElementById('gestao-sorteio-root') || document.getElementById('view-gestao-sorteio');
        if (!root) return;

        if (!_gsEhThaisRicci()) {
            root.innerHTML = `
                <div class="card" style="padding:2rem; text-align:center; color:#64748b;">
                    <i class="ph ph-lock-key" style="font-size:2.4rem; color:#dc2626;"></i>
                    <h3 style="margin-top:0.75rem; color:#1e293b;">Acesso restrito</h3>
                    <p style="margin-top:0.35rem;">Esta tela está disponível exclusivamente para o usuário <b>thais.ricci</b>.</p>
                </div>`;
            return;
        }

        _gsInjetarEstilos();

        // 1. Montar shell imediatamente antes do fetch (Checklist Anti-Tela em Branco)
        if (!root.dataset.initialized || !root.innerHTML.trim() || !document.getElementById('gs-nomes-textarea')) {
            root.dataset.initialized = '1';
            root.innerHTML = `
                <div class="gs-top-bar">
                    <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                        <span style="font-weight:800; color:#0f172a; font-size:0.98rem; display:inline-flex; align-items:center; gap:6px;">
                            <i class="ph-fill ph-trophy" style="color:#c90a56; font-size:1.2rem;"></i>
                            Sorteio de Nomes
                        </span>
                        <span class="gs-link-pill">
                            <i class="ph ph-globe" style="color:#0284c7;"></i>
                            <span>https://fluxoar.com.br/sorteio</span>
                        </span>
                        <button type="button" class="gs-btn-open-link" onclick="window._gsAbrirLinkPublico()">
                            <i class="ph ph-arrow-square-out"></i> Abrir tela do sorteio
                        </button>
                        <button type="button" class="gs-btn-sec" id="gs-btn-copy-link" onclick="window._gsCopiarLinkPublico()">
                            <i class="ph ph-copy"></i> Copiar link
                        </button>
                    </div>
                    <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                        <span id="gs-sorteados-count" style="font-size:0.82rem; font-weight:600; color:#475569;">Já sorteados: 0</span>
                        <button type="button" class="gs-btn-sec" id="gs-btn-reset-sorteados" style="display:none;" onclick="window._gsReiniciarSorteados()">
                            <i class="ph ph-arrow-counter-clockwise"></i> Reiniciar sorteados
                        </button>
                        <span id="gs-save-status" style="font-size:0.82rem; font-weight:700; color:#16a34a;">Sincronizado ✓</span>
                    </div>
                </div>

                <div class="gs-stage-outer">
                    <div class="gs-stage" id="gs-stage-el">
                        <!-- Card Esquerdo: Participantes (editável com Ctrl+C / Ctrl+V + botão Limpar Lista) -->
                        <div class="gs-card-left">
                            <div class="gs-card-title">
                                <i class="ph-fill ph-users-three"></i>
                                <span>Participantes</span>
                            </div>
                            <textarea id="gs-nomes-textarea" class="gs-textarea"
                                placeholder="Digite ou cole os nomes aqui, um por linha:"
                                oninput="window._gsOnTextareaInput()"></textarea>
                            <div class="gs-total-row">
                                <span>Total de nomes:</span>
                                <span class="gs-total-badge" id="gs-total-nomes">0</span>
                            </div>
                            <button type="button" class="gs-btn-limpar" onclick="window._gsLimparLista()">
                                <i class="ph ph-trash"></i> Limpar Lista
                            </button>
                        </div>

                        <!-- Botão Central: Realizar Sorteio -->
                        <button type="button" class="gs-btn-sortear" id="gs-btn-sortear" onclick="window._gsRealizarSorteioInterno()">
                            <span class="gs-play-tri"></span>
                            <span id="gs-btn-sortear-lbl">REALIZAR SORTEIO</span>
                        </button>

                        <!-- Card Direito: Configurações (editável dentro do sistema) -->
                        <div class="gs-card-right">
                            <div>
                                <div class="gs-card-title">
                                    <i class="ph-fill ph-gear-six"></i>
                                    <span>Configurações</span>
                                </div>
                                <div class="gs-cfg-label">Quantidade de ganhadores:</div>
                                <div class="gs-stepper-row">
                                    <button type="button" class="gs-step-btn" onclick="window._gsAlterarQtd(-1)">−</button>
                                    <input type="number" id="gs-qtd-input" class="gs-step-input" min="1" max="50" value="1"
                                        oninput="window._gsOnQtdInput()" onchange="window._gsOnQtdInput()">
                                    <button type="button" class="gs-step-btn" onclick="window._gsAlterarQtd(1)">+</button>
                                </div>
                            </div>
                            <label class="gs-check-label">
                                <input type="checkbox" id="gs-chk-nao-repetir" checked onchange="window._gsOnTextareaInput()">
                                <span>Não permitir o mesmo nome em novos sorteios</span>
                            </label>
                        </div>

                        <!-- Letreiro GANHADOR(A) -->
                        <div class="gs-marquee">
                            <div class="gs-marquee-title" id="gs-marquee-title">GANHADOR(A)</div>
                            <div class="gs-marquee-row">
                                <svg class="gs-rays" viewBox="0 0 48 48" fill="none">
                                    <path d="M40 12L14 4" stroke="#FBBF24" stroke-width="5" stroke-linecap="round"/>
                                    <path d="M38 24L8 24" stroke="#FBBF24" stroke-width="5" stroke-linecap="round"/>
                                    <path d="M40 36L14 44" stroke="#FBBF24" stroke-width="5" stroke-linecap="round"/>
                                </svg>
                                <div class="gs-slot" id="gs-ganhador-slot">?</div>
                                <svg class="gs-rays" viewBox="0 0 48 48" fill="none">
                                    <path d="M8 12L34 4" stroke="#FBBF24" stroke-width="5" stroke-linecap="round"/>
                                    <path d="M10 24L40 24" stroke="#FBBF24" stroke-width="5" stroke-linecap="round"/>
                                    <path d="M8 36L34 44" stroke="#FBBF24" stroke-width="5" stroke-linecap="round"/>
                                </svg>
                            </div>
                        </div>

                        <!-- Confetes + Animação Você ganhou! -->
                        <canvas class="gs-confetti-canvas" id="gs-confetti-canvas"></canvas>
                        <div class="gs-celebration" id="gs-celebration-overlay" onclick="if(event.target===this) window._gsFecharComemoracao()">
                            <div class="gs-celebration-card">
                                <div style="font-size:3.8cqw; line-height:1;">🏆</div>
                                <div>
                                    <span class="gs-celebration-badge" id="gs-celebration-badge">🎉 Você ganhou! 🎉</span>
                                </div>
                                <div class="gs-celebration-name" id="gs-celebration-name"></div>
                                <button type="button" class="gs-btn-open-link" style="background:#06396b; border-radius:999px; padding:0.6cqw 1.8cqw; font-size:1.0cqw;" onclick="window._gsFecharComemoracao()">
                                    Continuar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }

        window._gsOnTextareaInput = _gsAgendarAutoSave;

        // 2. Carregar estado salvo no servidor
        const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';
        try {
            const r = await fetch(`${apiBase}/public/sorteio/estado`, { cache: 'no-store' });
            if (r.ok) {
                const est = await r.json();
                _gsEstado = est;
                const ta = document.getElementById('gs-nomes-textarea');
                const qtdIn = document.getElementById('gs-qtd-input');
                const chk = document.getElementById('gs-chk-nao-repetir');
                const stg = document.getElementById('gs-stage-el');
                const titleEl = document.getElementById('gs-marquee-title');

                if (ta && document.activeElement !== ta) ta.value = est.nomes_texto || '';
                if (qtdIn && document.activeElement !== qtdIn) qtdIn.value = String(est.quantidade_ganhadores || 1);
                if (chk) chk.checked = Boolean(est.nao_repetir);
                if (titleEl) titleEl.textContent = (est.quantidade_ganhadores || 1) > 1 ? 'GANHADORES(AS)' : 'GANHADOR(A)';
                if (stg && est.bg_url) {
                    const img = new Image();
                    img.onload = () => { stg.style.backgroundImage = `url('${est.bg_url}')`; };
                    img.onerror = () => { stg.style.backgroundImage = `url('${est.bg_fallback_url || '/assets/sorteio-bg-clean.jpg'}')`; };
                    img.src = est.bg_url;
                }
                _gsAtualizarContadoresLocais();
                _gsSetSaveStatus('Sincronizado com o link ✓', '#16a34a');
            }
        } catch (err) {
            console.warn('[GESTAO SORTEIO] Erro ao carregar estado:', err);
        }
    };
})();
