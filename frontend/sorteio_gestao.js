// ============================================================
// MÓDULO: GESTÃO → SORTEIO (Exclusivo thais.ricci)
// ============================================================
(function () {
    let _gsSaveTimer = null;
    let _gsPollTimer = null;
    let _gsSpinning = false;
    let _gsAudioCtx = null;
    let _gsConfettiId = null;
    let _gsConfettiAtivo = false;
    let _gsOcultarCapaLocal = false;
    let _gsEstado = {
        nomes_texto: '',
        participantes: [],
        quantidade_ganhadores: 1,
        nao_repetir: true,
        sorteados: [],
        historico_ganhadores: [],
        rodada_atual: 1,
        capa_ativa: true,
        capa_presentes_url: '/assets/sorteio-capa-presentes.png',
        premio_atual_ordem: 0,
        proximo_premio_ordem: 1,
        premios_catalogo: [],
        frame_left_url: '/assets/sorteio-frame-left.png',
        frame_right_url: '/assets/sorteio-frame-right.png'
    };

    const _CATALOGO_PADRAO = [
        { ordem: 1,  nome: 'Liquidificador',             img_url: '/assets/sorteio-premio-v5-1.png' },
        { ordem: 2,  nome: 'Fritadeira',                 img_url: '/assets/sorteio-premio-v5-2.png' },
        { ordem: 3,  nome: 'Gift Card Shopee R$ 100,00', img_url: '/assets/sorteio-premio-v5-3.png' },
        { ordem: 4,  nome: 'Celular',                    img_url: '/assets/sorteio-premio-v5-4.png' },
        { ordem: 5,  nome: 'Fogão',                      img_url: '/assets/sorteio-premio-v5-5.png' },
        { ordem: 6,  nome: 'Notebook',                   img_url: '/assets/sorteio-premio-v6-notebook.png' },
        { ordem: 7,  nome: 'Gift Card Shopee R$ 100,00', img_url: '/assets/sorteio-premio-v5-6.png' },
        { ordem: 8,  nome: 'Geladeira',                  img_url: '/assets/sorteio-premio-v5-7.png' },
        { ordem: 9,  nome: 'Caixa de som',               img_url: '/assets/sorteio-premio-v5-8.png' },
        { ordem: 10, nome: 'Gift Card Shopee R$ 100,00', img_url: '/assets/sorteio-premio-v5-9.png' },
        { ordem: 11, nome: 'Smart TV',                   img_url: '/assets/sorteio-premio-v7-tv.png' },
        { ordem: 12, nome: 'Lava e seca',                img_url: '/assets/sorteio-premio-v5-10.png' }
    ];

    function _gsEhThaisRicci() {
        if (typeof window.estaSimulandoUsuarioNormalThais === 'function' && window.estaSimulandoUsuarioNormalThais()) {
            return false;
        }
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
        if (document.getElementById('gs-sorteio-styles-v8')) return;
        ['gs-sorteio-styles-v4', 'gs-sorteio-styles-v7'].forEach(id => {
            const oldSt = document.getElementById(id);
            if (oldSt) oldSt.remove();
        });
        if (!document.getElementById('gs-sorteio-fonts')) {
            const lk = document.createElement('link');
            lk.id = 'gs-sorteio-fonts';
            lk.rel = 'stylesheet';
            lk.href = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@700&family=Montserrat:ital,wght@0,700;0,800;0,900;1,800;1,900&display=swap';
            document.head.appendChild(lk);
        }
        const st = document.createElement('style');
        st.id = 'gs-sorteio-styles-v8';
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
                font-size: 0.84rem;
                color: #0f172a;
                font-weight: 600;
            }
            .gs-premio-badge {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                background: #fef3c7;
                border: 1px solid #fcd34d;
                color: #92400e;
                border-radius: 8px;
                padding: 6px 12px;
                font-size: 0.83rem;
                font-weight: 700;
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
                font-size: 0.84rem;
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

            /* Palco HD Responsivo sem cortes */
            .gs-stage {
                position: relative;
                width: 100%;
                min-height: calc(100vh - 220px);
                height: auto;
                background-color: #022e5d;
                border-radius: 16px;
                box-shadow: 0 14px 40px rgba(4, 41, 79, 0.28);
                overflow: hidden;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: space-between;
                padding: 0 clamp(24px, 7.5%, 120px) 16px;
                container-type: inline-size;
            }
            .gs-frame-left,
            .gs-frame-right {
                position: absolute;
                top: 0;
                bottom: 0;
                height: 100%;
                width: auto;
                max-width: 32%;
                pointer-events: none;
                z-index: 2;
            }
            .gs-frame-left {
                left: 0;
                object-fit: contain;
                object-position: left top;
            }
            .gs-frame-right {
                right: 0;
                object-fit: contain;
                object-position: right top;
            }

            .gs-top-brand-zone {
                display: flex;
                flex-direction: column;
                align-items: center;
                z-index: 12;
                width: 100%;
                flex-shrink: 0;
            }
            .gs-cream-logo-tab {
                background: linear-gradient(180deg, #fdf7e7 0%, #faedd3 100%);
                padding: 7px 32px 9px;
                border-radius: 0 0 20px 20px;
                box-shadow: 0 6px 20px rgba(2, 24, 48, 0.32);
            }
            .gs-cream-logo-tab img {
                height: clamp(26px, 3.6cqw, 48px);
                width: auto;
                display: block;
            }
            .gs-headline-wrap {
                display: flex;
                flex-direction: column;
                align-items: center;
                margin-top: 5px;
            }
            .gs-headline-row {
                display: flex;
                align-items: center;
                gap: 12px;
            }
            .gs-headline-sorteio {
                font-family: 'Fredoka', 'Montserrat', sans-serif;
                font-weight: 700;
                font-size: clamp(1.9rem, 4.6cqw, 4.1rem);
                line-height: 0.92;
                color: #fbbf24;
                transform: rotate(-1.5deg);
                text-shadow: 0 3px 0 #032244, 0 6px 16px rgba(0, 0, 0, 0.35);
            }
            .gs-headline-denomes {
                font-family: 'Montserrat', sans-serif;
                font-style: italic;
                font-weight: 900;
                font-size: clamp(1.25rem, 2.85cqw, 2.55rem);
                line-height: 0.98;
                color: #ffffff;
                margin-top: 2px;
                text-shadow: 0 3px 0 #032244;
            }
            .gs-headline-premio-sub {
                font-family: 'Montserrat', sans-serif;
                font-style: italic;
                font-weight: 900;
                font-size: clamp(1.2rem, 2.8cqw, 2.5rem);
                line-height: 0.96;
                color: #ffffff;
                transform: rotate(-1.5deg);
                text-shadow: 0 3px 0 #032244;
            }
            .gs-headline-ganho-main {
                font-family: 'Montserrat', 'Fredoka', sans-serif;
                font-style: italic;
                font-weight: 900;
                font-size: clamp(2.0rem, 4.8cqw, 4.2rem);
                line-height: 0.92;
                color: #fbbf24;
                transform: rotate(-1.5deg);
                text-shadow: 0 3px 0 #032244, 0 6px 16px rgba(0, 0, 0, 0.35);
            }

            .gs-middle-grid {
                width: 100%;
                max-width: 1380px;
                display: grid;
                grid-template-columns: minmax(215px, 1fr) minmax(260px, 1.3fr) minmax(215px, 1fr);
                align-items: center;
                gap: clamp(14px, 2.0cqw, 32px);
                z-index: 14;
                margin: 10px 0;
            }
            @media (max-width: 960px) {
                .gs-middle-grid {
                    grid-template-columns: 1fr;
                }
            }

            .gs-cream-card {
                background: linear-gradient(180deg, #fdf5e6 0%, #faecd4 100%);
                border-radius: 18px;
                padding: 12px 16px;
                height: clamp(265px, 28cqw, 345px);
                box-shadow: 0 12px 30px rgba(2, 22, 46, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.85);
                display: flex;
                flex-direction: column;
                justify-content: space-between;
            }
            .gs-card-title {
                display: flex;
                align-items: center;
                gap: 8px;
                color: #06396b;
                font-family: 'Montserrat', 'Inter', sans-serif;
                font-weight: 800;
                font-size: clamp(0.98rem, 1.35cqw, 1.22rem);
                margin-bottom: 6px;
            }
            .gs-textarea {
                flex: 1;
                min-height: 0;
                width: 100%;
                resize: none;
                background: #ffffff;
                border: 1.5px solid #dfd5c5;
                border-radius: 10px;
                padding: 8px 10px;
                font-family: 'Inter', sans-serif;
                font-size: 0.9rem;
                line-height: 1.44;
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
                gap: 6px;
                margin: 7px 0;
                font-size: 0.88rem;
                font-weight: 700;
                color: #1e293b;
            }
            .gs-total-badge {
                background: #fbd39a;
                color: #1e293b;
                font-weight: 800;
                font-size: 0.9rem;
                padding: 2px 9px;
                border-radius: 6px;
                min-width: 28px;
                text-align: center;
            }
            .gs-btn-limpar {
                width: 100%;
                background: #ffffff;
                color: #b1064c;
                border: 1.5px solid #b1064c;
                border-radius: 9px;
                padding: 7px 10px;
                font-family: 'Inter', sans-serif;
                font-size: 0.86rem;
                font-weight: 700;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                transition: background 0.18s;
                text-transform: none;
            }
            .gs-btn-limpar:hover {
                background: #fdf2f8;
            }

            .gs-center-col {
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 12px;
            }
            .gs-urna-wrap {
                position: relative;
                width: clamp(190px, 22cqw, 315px);
                aspect-ratio: 420 / 235;
                filter: drop-shadow(0 14px 20px rgba(2, 18, 38, 0.48));
            }
            .gs-urna-badge {
                position: absolute;
                top: 56%;
                left: 50%;
                transform: translate(-50%, -50%);
                width: clamp(38px, 4.2cqw, 58px);
                height: clamp(38px, 4.2cqw, 58px);
                border-radius: 50%;
                background: rgba(255, 255, 255, 0.94);
                padding: 7px;
                box-shadow: 0 4px 12px rgba(4, 41, 79, 0.3);
                display: flex;
                align-items: center;
                justify-content: center;
            }
            .gs-urna-badge img {
                width: 86%;
                height: 86%;
                object-fit: contain;
            }
            .gs-buttons-row {
                display: flex;
                align-items: center;
                justify-content: center;
                flex-wrap: wrap;
                gap: 10px;
            }
            .gs-btn-sortear {
                padding: 11px 20px;
                border-radius: 999px;
                border: 2.5px solid #f5a3c0;
                background: linear-gradient(180deg, #cf0b58 0%, #a50443 100%);
                color: #ffffff;
                font-family: 'Montserrat', 'Inter', sans-serif;
                font-weight: 900;
                font-size: clamp(0.84rem, 1.15cqw, 1.08rem);
                letter-spacing: 0.02em;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 8px;
                cursor: pointer;
                box-shadow: 0 10px 24px rgba(0, 0, 0, 0.38);
                transition: transform 0.16s ease, filter 0.2s ease;
                text-transform: none;
            }
            .gs-btn-sortear:hover:not(:disabled) {
                transform: translateY(-2px) scale(1.02);
                filter: brightness(1.07);
            }
            .gs-btn-sortear:disabled {
                cursor: wait;
                opacity: 0.85;
            }
            .gs-btn-resortear {
                padding: 11px 18px;
                border-radius: 999px;
                border: 2.5px solid #fde047;
                background: linear-gradient(180deg, #f59e0b 0%, #d97706 100%);
                color: #ffffff;
                font-family: 'Montserrat', 'Inter', sans-serif;
                font-weight: 900;
                font-size: clamp(0.82rem, 1.1cqw, 1.04rem);
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 7px;
                cursor: pointer;
                box-shadow: 0 10px 24px rgba(0, 0, 0, 0.35);
                transition: transform 0.16s ease, filter 0.2s ease;
                text-transform: none;
            }
            .gs-btn-resortear:hover:not(:disabled) {
                transform: translateY(-2px) scale(1.02);
                filter: brightness(1.07);
            }
            .gs-btn-resortear:disabled {
                cursor: not-allowed;
                opacity: 0.55;
            }
            .gs-play-tri {
                width: 0;
                height: 0;
                border-top: 7px solid transparent;
                border-bottom: 7px solid transparent;
                border-left: 12px solid #ffffff;
                display: inline-block;
            }

            .gs-cfg-top-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                margin: 2px 0 6px;
            }
            .gs-cfg-label {
                font-size: 0.82rem;
                font-weight: 700;
                color: #1e293b;
            }
            .gs-stepper-row {
                display: flex;
                align-items: center;
                gap: 6px;
                margin: 0;
            }
            .gs-step-btn {
                width: 30px;
                height: 30px;
                border-radius: 8px;
                border: none;
                background: #b1064c;
                color: #ffffff;
                font-size: 1.1rem;
                font-weight: 800;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
            }
            .gs-step-input {
                width: 52px;
                height: 30px;
                border-radius: 8px;
                border: 1.5px solid #dfd5c5;
                background: #ffffff;
                text-align: center;
                font-family: 'Inter', sans-serif;
                font-size: 1.0rem;
                font-weight: 800;
                color: #0f172a;
                outline: none;
            }
            .gs-hist-section {
                flex: 1;
                min-height: 0;
                display: flex;
                flex-direction: column;
                margin: 4px 0 6px;
            }
            .gs-hist-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 6px;
                margin-bottom: 4px;
            }
            .gs-hist-title {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                font-size: 0.8rem;
                font-weight: 800;
                color: #06396b;
            }
            .gs-hist-count {
                background: #fbd39a;
                color: #1e293b;
                font-weight: 800;
                font-size: 0.74rem;
                padding: 1px 7px;
                border-radius: 999px;
            }
            .gs-hist-actions {
                display: inline-flex;
                align-items: center;
                gap: 4px;
            }
            .gs-hist-mini-btn {
                background: #ffffff;
                border: 1px solid #d6cbb8;
                color: #475569;
                border-radius: 6px;
                padding: 2px 6px;
                font-size: 0.72rem;
                font-weight: 700;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                gap: 3px;
                transition: background 0.15s, color 0.15s;
                text-transform: none;
            }
            .gs-hist-mini-btn:hover {
                background: #f1f5f9;
                color: #0f172a;
            }
            .gs-hist-box {
                flex: 1;
                min-height: 0;
                background: #ffffff;
                border: 1.5px solid #dfd5c5;
                border-radius: 10px;
                padding: 6px 8px;
                overflow-y: auto;
                display: flex;
                flex-direction: column;
                gap: 5px;
            }
            .gs-hist-empty {
                margin: auto;
                text-align: center;
                font-size: 0.78rem;
                color: #94a3b8;
                font-weight: 600;
                padding: 8px 4px;
            }
            .gs-hist-rodada-sep {
                font-size: 0.68rem;
                font-weight: 800;
                color: #92400e;
                background: #fef3c7;
                border: 1px solid #fde68a;
                border-radius: 6px;
                padding: 2px 7px;
                align-self: flex-start;
                margin-top: 2px;
            }
            .gs-hist-item {
                display: flex;
                flex-direction: column;
                gap: 1px;
                background: #f8fafc;
                border: 1px solid #e2e8f0;
                border-left: 3px solid #c90a56;
                border-radius: 7px;
                padding: 4px 8px;
            }
            .gs-hist-premio-line {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 6px;
                font-size: 0.73rem;
                font-weight: 800;
                color: #b1064c;
            }
            .gs-hist-winner-line {
                font-size: 0.8rem;
                font-weight: 700;
                color: #0f172a;
                line-height: 1.25;
                word-break: break-word;
                text-transform: none;
            }
            .gs-check-label {
                display: flex;
                align-items: center;
                gap: 7px;
                font-size: 0.78rem;
                font-weight: 600;
                color: #1e293b;
                line-height: 1.22;
                cursor: pointer;
                text-transform: none;
            }
            .gs-check-label input[type="checkbox"] {
                width: 18px;
                height: 18px;
                accent-color: #b1064c;
                cursor: pointer;
                flex-shrink: 0;
            }

            .gs-bottom-zone {
                width: 100%;
                display: flex;
                flex-direction: column;
                align-items: center;
                z-index: 15;
                flex-shrink: 0;
            }
            .gs-marquee-outer {
                position: relative;
                width: min(76%, 820px);
                min-width: 320px;
                background: linear-gradient(180deg, #fcd34d 0%, #f59e0b 48%, #d97706 100%);
                border-radius: 24px;
                padding: 11px;
                box-shadow: 0 14px 32px rgba(0, 0, 0, 0.45), 0 0 24px rgba(251, 191, 36, 0.35), inset 0 2px 3px rgba(255, 255, 255, 0.75);
                margin-top: 8px;
            }
            .gs-trophy-svg {
                position: absolute;
                top: 0;
                left: 50%;
                transform: translate(-50%, -56%);
                width: 50px;
                height: 50px;
                z-index: 20;
                filter: drop-shadow(0 5px 8px rgba(0, 0, 0, 0.3));
            }
            .gs-bulbs-layer {
                position: absolute;
                inset: 0;
                pointer-events: none;
                z-index: 16;
            }
            .gs-bulb {
                position: absolute;
                width: 9px;
                height: 9px;
                border-radius: 50%;
                background: radial-gradient(circle, #ffffff 25%, #fef08a 65%, #f59e0b 100%);
                box-shadow: 0 0 7px 2px rgba(255, 251, 214, 0.95);
                transform: translate(-50%, -50%);
            }
            .gs-marquee-inner {
                background: linear-gradient(180deg, #fdf6e6 0%, #faedd2 100%);
                border-radius: 16px;
                border: 2px solid #d97706;
                padding: 8px 20px;
                min-height: 76px;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
            }
            .gs-marquee-title {
                font-family: 'Montserrat', 'Inter', sans-serif;
                font-weight: 900;
                font-size: clamp(1.0rem, 1.6cqw, 1.45rem);
                color: #06396b;
                letter-spacing: 0.04em;
                margin-bottom: 4px;
            }
            .gs-marquee-row {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 18px;
                width: 100%;
            }
            .gs-rays {
                width: 34px;
                height: 34px;
                flex-shrink: 0;
            }
            .gs-slot {
                max-width: 82%;
                text-align: center;
                font-family: 'Montserrat', 'Inter', sans-serif;
                font-weight: 900;
                font-size: clamp(1.8rem, 3.3cqw, 3.0rem);
                line-height: 1.08;
                color: #06396b;
                text-transform: none;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .gs-slot.is-name {
                font-size: clamp(1.3rem, 2.35cqw, 2.25rem);
                white-space: nowrap;
            }
            .gs-slot.is-multi {
                font-size: clamp(1.0rem, 1.6cqw, 1.45rem);
                white-space: normal;
            }
            .gs-slot.winner-final {
                color: #b1064c;
            }
            .gs-footer-party {
                margin-top: 6px;
                font-family: 'Montserrat', 'Inter', sans-serif;
                font-weight: 900;
                font-size: clamp(0.76rem, 1.15cqw, 1.02rem);
                letter-spacing: 0.06em;
                color: #ec297b;
                text-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
            }

            /* Overlay interno Responsivo da Capa do Sorteio (SORTEIO PRÊMIOS + Confetes + Iniciar sorteio) */
            .gs-capa-overlay {
                position: absolute;
                inset: 0;
                z-index: 38;
                background: #022e5d;
                display: none;
                flex-direction: column;
                align-items: center;
                justify-content: space-between;
                padding: 0 clamp(24px, 7.5%, 120px) 14px;
                overflow: hidden;
            }
            .gs-capa-overlay.visible {
                display: flex;
            }
            .gs-headline-capa-sorteio {
                font-family: 'Montserrat', 'Fredoka', sans-serif;
                font-style: italic;
                font-weight: 900;
                font-size: clamp(1.35rem, 3.1cqw, 2.8rem);
                line-height: 0.96;
                color: #ffffff;
                transform: rotate(-1.6deg);
                text-shadow: 0 3px 0 #032244, 0 6px 14px rgba(0, 0, 0, 0.4);
            }
            .gs-headline-capa-premios {
                font-family: 'Fredoka', 'Montserrat', sans-serif;
                font-weight: 700;
                font-size: clamp(2.05rem, 4.9cqw, 4.35rem);
                line-height: 0.92;
                color: #fbbf24;
                transform: rotate(-1.6deg);
                text-shadow: 0 4px 0 #032244, 0 7px 18px rgba(0, 0, 0, 0.42);
            }
            .gs-capa-presentes-zone {
                flex: 1;
                min-height: 0;
                width: 100%;
                display: flex;
                align-items: center;
                justify-content: center;
                z-index: 12;
            }
            .gs-capa-presentes-img {
                display: block;
                height: 100%;
                max-height: min(42vh, 305px);
                width: auto;
                max-width: 82%;
                object-fit: contain;
                pointer-events: none;
                filter: drop-shadow(0 12px 24px rgba(1, 14, 32, 0.45));
            }
            .gs-btn-iniciar-capa {
                padding: 12px 34px;
                border-radius: 999px;
                border: 3px solid #fde047;
                background: linear-gradient(180deg, #e11d48 0%, #be123c 55%, #9f1239 100%);
                color: #ffffff;
                font-family: 'Montserrat', 'Inter', sans-serif;
                font-weight: 900;
                font-size: clamp(0.96rem, 1.45cqw, 1.32rem);
                letter-spacing: 0.03em;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 10px;
                cursor: pointer;
                box-shadow: 0 12px 28px rgba(0, 0, 0, 0.48), 0 0 22px rgba(251, 191, 36, 0.42);
                transition: transform 0.16s ease, filter 0.2s ease;
                text-transform: none;
            }
            .gs-btn-iniciar-capa:hover {
                transform: translateY(-2px) scale(1.03);
                filter: brightness(1.08);
            }
            .gs-capa-edit-pill {
                position: absolute;
                top: 12px;
                right: 14px;
                z-index: 48;
                background: rgba(4, 35, 68, 0.78);
                color: #ffffff;
                border: 1px solid rgba(255, 255, 255, 0.45);
                border-radius: 999px;
                padding: 6px 13px;
                font-size: 0.78rem;
                font-weight: 700;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                gap: 5px;
                backdrop-filter: blur(5px);
                text-transform: none;
            }
            .gs-capa-edit-pill:hover {
                background: rgba(4, 35, 68, 0.95);
            }

            /* Overlay interno Responsivo do Prêmio Ganho */
            .gs-premio-overlay {
                position: absolute;
                inset: 0;
                z-index: 40;
                background: #022e5d;
                display: none;
                flex-direction: column;
                align-items: center;
                justify-content: space-between;
                padding: 0 clamp(24px, 7.5%, 120px) 12px;
                overflow: hidden;
            }
            .gs-premio-overlay.visible {
                display: flex;
            }
            .gs-premio-product-zone {
                flex: 1;
                min-height: 0;
                width: 100%;
                display: flex;
                align-items: flex-end;
                justify-content: center;
                z-index: 12;
            }
            .gs-premio-produto-img {
                display: block;
                height: 100%;
                max-height: min(35vh, 245px);
                width: auto;
                max-width: 80%;
                object-fit: contain;
                object-position: center bottom;
                margin-bottom: -12px;
            }
            .gs-premio-pill {
                display: inline-block;
                background: linear-gradient(90deg, #cf0b58 0%, #e11d48 50%, #cf0b58 100%);
                color: #ffffff;
                font-family: 'Montserrat', 'Inter', sans-serif;
                font-weight: 900;
                font-size: clamp(0.8rem, 1.2cqw, 1.05rem);
                padding: 4px 16px;
                border-radius: 999px;
                margin-bottom: 5px;
            }
            .gs-premio-winner-name {
                font-family: 'Montserrat', 'Inter', sans-serif;
                font-weight: 900;
                font-size: clamp(1.35rem, 2.5cqw, 2.35rem);
                color: #06396b;
                line-height: 1.1;
                text-transform: none;
            }
            .gs-premio-ctrls {
                position: absolute;
                bottom: 14px;
                right: 16px;
                z-index: 48;
                display: flex;
            }
            .gs-confetti-canvas {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                pointer-events: none;
                z-index: 45;
            }
        `;
        document.head.appendChild(st);
    }

    function _gsMontarLampadas() {
        const pts = [];
        for (let i = 0; i <= 14; i++) {
            const x = 4 + (i * 92 / 14);
            if (x > 44 && x < 56) continue;
            pts.push([x, 6]);
        }
        for (let i = 0; i <= 14; i++) {
            pts.push([4 + (i * 92 / 14), 94]);
        }
        [28, 50, 72].forEach(y => { pts.push([1.5, y]); pts.push([98.5, y]); });
        const html = pts.map(([x, y]) => `<span class="gs-bulb" style="left:${x}%; top:${y}%;"></span>`).join('');
        document.querySelectorAll('.js-gs-bulbs').forEach(layer => { layer.innerHTML = html; });
    }

    function _gsRenderizarHistoricoGanhadores() {
        const box = document.getElementById('gs-hist-box');
        const cntEl = document.getElementById('gs-hist-count');
        const btnCopy = document.getElementById('gs-btn-copy-hist');
        const btnClear = document.getElementById('gs-btn-clear-hist');
        if (!box) return;

        const hist = Array.isArray(_gsEstado.historico_ganhadores) ? _gsEstado.historico_ganhadores : [];
        if (cntEl) cntEl.textContent = String(hist.length);
        if (btnCopy) btnCopy.style.display = hist.length > 0 ? 'inline-flex' : 'none';
        if (btnClear) btnClear.style.display = hist.length > 0 ? 'inline-flex' : 'none';

        if (hist.length === 0) {
            box.innerHTML = '<div class="gs-hist-empty">Nenhum ganhador sorteado ainda.</div>';
            return;
        }

        const rodadasUnicas = new Set(hist.map(h => Number(h.rodada || 1)));
        const mostrarRodada = rodadasUnicas.size > 1 || Math.max(...rodadasUnicas) > 1;
        let ultimaRodadaRender = null;
        const html = [];

        hist.forEach((item, idx) => {
            const rod = Number(item.rodada || 1);
            if (mostrarRodada && rod !== ultimaRodadaRender) {
                ultimaRodadaRender = rod;
                html.push(`<div class="gs-hist-rodada-sep"><i class="ph-fill ph-flag-banner"></i> Sorteio ${rod}</div>`);
            }
            const ord = Number(item.premio_ordem || (idx + 1));
            const nomePremio = _gsEsc(item.premio_nome || `${ord}º Prêmio`);
            const nomesGanhadores = Array.isArray(item.ganhadores)
                ? item.ganhadores.map(g => _gsEsc(g)).join(' • ')
                : _gsEsc(item.ganhadores || '—');
            const tagResort = item.repetir_premio
                ? '<span style="background:#fef3c7;color:#92400e;border-radius:4px;padding:0 5px;font-size:0.65rem;font-weight:700;">Re-sorteio</span>'
                : '';
            html.push(`
                <div class="gs-hist-item">
                    <div class="gs-hist-premio-line">
                        <span>🎁 ${ord}º — ${nomePremio}</span>
                        ${tagResort}
                    </div>
                    <div class="gs-hist-winner-line">🏆 ${nomesGanhadores}</div>
                </div>
            `);
        });

        box.innerHTML = html.join('');
        box.scrollTop = box.scrollHeight;
    }

    function _gsAtualizarContadoresLocais() {
        const ta = document.getElementById('gs-nomes-textarea');
        const totEl = document.getElementById('gs-total-nomes');
        const nomes = _gsParseNomes(ta ? ta.value : '');
        if (totEl) totEl.textContent = String(nomes.length);

        const sortInfo = document.getElementById('gs-sorteados-count');
        const btnResetTudo = document.getElementById('gs-btn-reset-tudo');
        const premioInfo = document.getElementById('gs-prox-premio-info');
        const btnResortear = document.getElementById('gs-btn-resortear');

        const qtdSort = Array.isArray(_gsEstado.sorteados) ? _gsEstado.sorteados.length : 0;
        const ordAtual = Number(_gsEstado.premio_atual_ordem || 0);
        const proxOrd = Number(_gsEstado.proximo_premio_ordem || 1);
        const cat = Array.isArray(_gsEstado.premios_catalogo) && _gsEstado.premios_catalogo.length
            ? _gsEstado.premios_catalogo
            : _CATALOGO_PADRAO;
        const proxObj = cat.find(p => p.ordem === proxOrd) || cat[0];

        if (sortInfo) sortInfo.textContent = `Já sorteados na rodada: ${qtdSort}`;
        if (premioInfo && proxObj) {
            const resumoOrdem = cat.map(p => `${p.ordem}º ${p.nome}`).join(' | ');
            premioInfo.title = `Ordem dos prêmios: ${resumoOrdem}`;
            premioInfo.innerHTML = `<i class="ph-fill ph-gift"></i> Próximo: ${proxObj.ordem}º Prêmio (${_gsEsc(proxObj.nome)})`;
        }
        if (btnResetTudo) {
            btnResetTudo.style.display = 'inline-flex';
        }
        if (btnResortear && !_gsSpinning) {
            btnResortear.disabled = !(ordAtual >= 1);
        }
        _gsRenderizarHistoricoGanhadores();
        _gsSincronizarOverlayCapa();
    }

    function _gsSincronizarOverlayCapa() {
        const capaEl = document.getElementById('gs-capa-overlay');
        const premioEl = document.getElementById('gs-premio-overlay');
        const capaImg = document.getElementById('gs-capa-presentes-img');
        if (!capaEl || _gsSpinning) return;

        if (_gsEstado.capa_presentes_url && capaImg && capaImg.dataset.srcLoaded !== _gsEstado.capa_presentes_url) {
            capaImg.dataset.srcLoaded = _gsEstado.capa_presentes_url;
            capaImg.onerror = () => { capaImg.src = '/assets/sorteio-capa-presentes.png'; };
            capaImg.src = _gsEstado.capa_presentes_url;
        }

        const premioVisivel = premioEl && premioEl.classList.contains('visible');
        const deveMostrarCapa = Boolean(_gsEstado.capa_ativa) && !_gsOcultarCapaLocal;

        if (deveMostrarCapa) {
            if (premioVisivel) premioEl.classList.remove('visible');
            if (!capaEl.classList.contains('visible')) {
                capaEl.classList.add('visible');
            }
            if (!_gsConfettiAtivo) {
                setTimeout(() => {
                    if (capaEl.classList.contains('visible') && !_gsConfettiAtivo) {
                        _gsIniciarConfetesContinuos();
                    }
                }, 40);
            }
        } else {
            if (capaEl.classList.contains('visible')) {
                capaEl.classList.remove('visible');
                if (!premioVisivel) {
                    _gsConfettiAtivo = false;
                    cancelAnimationFrame(_gsConfettiId);
                    const canvas = document.getElementById('gs-confetti-canvas');
                    if (canvas) {
                        const ctx = canvas.getContext('2d');
                        ctx.clearRect(0, 0, canvas.width, canvas.height);
                    }
                }
            }
        }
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
                if (extraPayload && (extraPayload.limpar_lista || extraPayload.reiniciar_sorteados || extraPayload.reiniciar_premios)) {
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
                text: 'Todos os nomes colados e a fila da rodada atual serão reiniciados (o histórico de ganhadores será mantido).',
                showCancelButton: true,
                confirmButtonText: 'Sim, limpar lista',
                cancelButtonText: 'Cancelar',
                confirmButtonColor: '#b1064c'
            });
            if (!conf.isConfirmed) return;
        } else if (!window.confirm('Deseja limpar toda a lista de participantes? O histórico de ganhadores será mantido.')) {
            return;
        }

        await _gsSalvarConfigAgora({ limpar_lista: true, nomes_texto: '' });
    };

    window._gsReiniciarCicloCompleto = async function () {
        _gsOcultarCapaLocal = false;
        window._gsFecharComemoracao();
        await _gsSalvarConfigAgora({ reiniciar_sorteados: true, reiniciar_premios: true, capa_ativa: true });
        _gsSincronizarOverlayCapa();
        if (typeof Swal !== 'undefined') {
            Swal.fire({
                toast: true,
                position: 'top-end',
                icon: 'success',
                title: 'Novo sorteio preparado na tela de capa (histórico anterior mantido)!',
                showConfirmButton: false,
                timer: 3000
            });
        }
    };

    window._gsIniciarSorteioDaCapa = async function () {
        _gsOcultarCapaLocal = false;
        _gsEstado.capa_ativa = false;
        _gsSincronizarOverlayCapa();
        _gsTocarTick(660, 0.08, 0.08);
        const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';
        try {
            const r = await fetch(`${apiBase}/public/sorteio/iniciar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });
            const res = await r.json();
            if (r.ok && res && res.estado) {
                _gsEstado = res.estado;
                _gsAtualizarContadoresLocais();
            }
        } catch (_) {}
    };

    window._gsEditarListaComCapaNoLink = function () {
        _gsOcultarCapaLocal = true;
        _gsSincronizarOverlayCapa();
    };

    window._gsCopiarHistoricoGanhadores = async function () {
        const hist = Array.isArray(_gsEstado.historico_ganhadores) ? _gsEstado.historico_ganhadores : [];
        if (!hist.length) return;
        const linhas = hist.map((item, idx) => {
            const rod = Number(item.rodada || 1);
            const ord = Number(item.premio_ordem || (idx + 1));
            const pr = item.premio_nome || `${ord}º Prêmio`;
            const ganhs = Array.isArray(item.ganhadores) ? item.ganhadores.join(', ') : String(item.ganhadores || '');
            const sufixoRe = item.repetir_premio ? ' [Re-sorteio]' : '';
            return `[Sorteio ${rod}] ${ord}º Prêmio (${pr})${sufixoRe}: ${ganhs}`;
        });
        try {
            await navigator.clipboard.writeText(linhas.join('\n'));
            const btn = document.getElementById('gs-btn-copy-hist');
            if (btn) {
                const orig = btn.innerHTML;
                btn.innerHTML = '<i class="ph ph-check"></i> Copiado';
                setTimeout(() => { btn.innerHTML = orig; }, 1800);
            }
        } catch (_) {
            window.prompt('Copie o histórico de ganhadores:', linhas.join('\n'));
        }
    };

    window._gsLimparHistoricoGanhadores = async function () {
        const hist = Array.isArray(_gsEstado.historico_ganhadores) ? _gsEstado.historico_ganhadores : [];
        if (!hist.length) return;
        if (typeof Swal !== 'undefined') {
            const conf = await Swal.fire({
                icon: 'warning',
                title: 'Apagar histórico de ganhadores?',
                text: 'Isso removerá a lista de ganhadores anteriores exibida nas Configurações.',
                showCancelButton: true,
                confirmButtonText: 'Sim, apagar histórico',
                cancelButtonText: 'Cancelar',
                confirmButtonColor: '#dc2626'
            });
            if (!conf.isConfirmed) return;
        } else if (!window.confirm('Deseja apagar o histórico de ganhadores?')) {
            return;
        }
        await _gsSalvarConfigAgora({ limpar_historico_ganhadores: true });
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

    function _gsIniciarConfetesContinuos() {
        const canvas = document.getElementById('gs-confetti-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        canvas.width = canvas.offsetWidth;
        canvas.height = canvas.offsetHeight;
        const cores = ['#fbbf24', '#e11d48', '#10b981', '#38bdf8', '#f97316', '#ffffff', '#a855f7'];
        const pecas = Array.from({ length: 140 }, () => ({
            x: Math.random() * canvas.width,
            y: -20 - Math.random() * canvas.height,
            w: 6 + Math.random() * 7,
            h: 9 + Math.random() * 9,
            cor: cores[Math.floor(Math.random() * cores.length)],
            vx: -2.2 + Math.random() * 4.4,
            vy: 2.5 + Math.random() * 4.2,
            rot: Math.random() * Math.PI * 2,
            vrot: -0.14 + Math.random() * 0.28
        }));
        cancelAnimationFrame(_gsConfettiId);
        _gsConfettiAtivo = true;
        function tick() {
            if (!_gsConfettiAtivo) {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                return;
            }
            ctx.clearRect(0, 0, canvas.width, canvas.height);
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

    window._gsFecharComemoracao = async function (acaoUsuario = false) {
        const el = document.getElementById('gs-premio-overlay');
        if (el) el.classList.remove('visible');
        const capaEl = document.getElementById('gs-capa-overlay');

        const totalPremios = Number(_gsEstado.total_premios || _CATALOGO_PADRAO.length || 12);
        const ordemAtual = Number(_gsEstado.premio_atual_ordem || 0);
        const finalizouRodada = Boolean(acaoUsuario && ordemAtual >= totalPremios);

        if (finalizouRodada) {
            _gsOcultarCapaLocal = false;
            _gsEstado.capa_ativa = true;
            _gsEstado.premio_atual_ordem = 0;
            _gsEstado.proximo_premio_ordem = 1;
            _gsEstado.sorteados = [];
            const slot = document.getElementById('gs-ganhador-slot');
            if (slot) {
                slot.className = 'gs-slot';
                slot.textContent = '?';
            }
            _gsSincronizarOverlayCapa();

            const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';
            try {
                const r = await fetch(`${apiBase}/public/sorteio/finalizar-rodada`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' }
                });
                const res = await r.json();
                if (r.ok && res && res.estado) {
                    _gsEstado = res.estado;
                    _gsAtualizarContadoresLocais();
                }
            } catch (_) {}
            return;
        }

        if (!capaEl || !capaEl.classList.contains('visible')) {
            _gsConfettiAtivo = false;
            cancelAnimationFrame(_gsConfettiId);
            const canvas = document.getElementById('gs-confetti-canvas');
            if (canvas) {
                const ctx = canvas.getContext('2d');
                ctx.clearRect(0, 0, canvas.width, canvas.height);
            }
        }
    };

    window._gsRealizarSorteioInterno = async function (repetirPremio = false) {
        if (_gsSpinning) return;
        await _gsSalvarConfigAgora();

        const btn = document.getElementById('gs-btn-sortear');
        const btnRe = document.getElementById('gs-btn-resortear');
        const lbl = document.getElementById('gs-btn-sortear-lbl');
        const slot = document.getElementById('gs-ganhador-slot');
        const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';

        window._gsFecharComemoracao();
        _gsSpinning = true;
        if (btn) btn.disabled = true;
        if (btnRe) btnRe.disabled = true;
        if (lbl) lbl.textContent = repetirPremio ? 'Sorteando de novo...' : 'Sorteando...';

        try {
            const r = await fetch(`${apiBase}/public/sorteio/realizar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ repetir_premio: Boolean(repetirPremio) })
            });
            const res = await r.json();
            if (!r.ok || !res.ok) {
                throw new Error(res.error || 'Erro ao realizar o sorteio.');
            }

            const ganhadores = Array.isArray(res.ganhadores) ? res.ganhadores : [];
            const base = Array.isArray(res.pool_animacao) && res.pool_animacao.length > 0 ? [...res.pool_animacao] : [...ganhadores];
            const totalPassos = Math.max(36, Math.min(58, base.length * 2 + 22));
            const _letraIni = (s) => {
                const m = String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z]/);
                return m ? m[0] : '';
            };
            const seq = [];
            let ultLet = 'a';
            for (let p = 0; p < totalPassos; p++) {
                const dif = ultLet ? base.filter(n => _letraIni(n) !== ultLet) : base;
                const cand = dif.length > 0 ? dif : base;
                const esc = cand[Math.floor(Math.random() * cand.length)];
                seq.push(esc);
                ultLet = _letraIni(esc);
            }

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

            await new Promise(rs => setTimeout(rs, 600));

            const ov = document.getElementById('gs-premio-overlay');
            const prodImg = document.getElementById('gs-premio-produto-img');
            const pill = document.getElementById('gs-premio-pill');
            const nameEl = document.getElementById('gs-premio-winner-name');
            if (ov && prodImg && nameEl) {
                const pr = res.premio || {};
                const ord = pr.ordem || 1;
                const padraoPr = _CATALOGO_PADRAO.find(p => p.ordem === ord);
                const fallbackUrl = pr.fallback_url || (padraoPr ? padraoPr.img_url : `/assets/sorteio-premio-v5-1.png`);
                prodImg.onerror = () => { prodImg.src = fallbackUrl; };
                prodImg.src = pr.img_url || fallbackUrl;
                if (pill) pill.textContent = ganhadores.length > 1 ? '🎉 Vocês ganharam! 🎉' : '🎉 Você ganhou! 🎉';
                nameEl.textContent = ganhadores.join(' • ');
                ov.classList.add('visible');
                _gsTocarVitoria();
                _gsIniciarConfetesContinuos();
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
            if (btnRe) btnRe.disabled = !(Number(_gsEstado.premio_atual_ordem || 0) >= 1);
            if (lbl) lbl.textContent = 'Realizar sorteio';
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
                        <span class="gs-premio-badge" id="gs-prox-premio-info">
                            <i class="ph-fill ph-gift"></i> Próximo: 1º Prêmio (Liquidificador)
                        </span>
                        <span id="gs-sorteados-count" style="font-size:0.82rem; font-weight:600; color:#475569;">Já sorteados na rodada: 0</span>
                        <button type="button" class="gs-btn-sec" id="gs-btn-reset-tudo" onclick="window._gsReiniciarCicloCompleto()" title="Exibe a capa com confetes, zera quem saiu na rodada atual e volta para o 1º prêmio mantendo o histórico anterior">
                            <i class="ph ph-arrow-counter-clockwise"></i> Iniciar novo sorteio
                        </button>
                        <span id="gs-save-status" style="font-size:0.82rem; font-weight:700; color:#16a34a;">Sincronizado ✓</span>
                    </div>
                </div>

                <div class="gs-stage" id="gs-stage-el">
                    <img class="gs-frame-left" id="gs-main-frame-left" src="/assets/sorteio-frame-left.png" alt="">
                    <img class="gs-frame-right" id="gs-main-frame-right" src="/assets/sorteio-frame-right.png" alt="">

                    <!-- Topo Vetorial + Logo Oficial Nítido -->
                    <div class="gs-top-brand-zone">
                        <div class="gs-cream-logo-tab">
                            <img src="/assets/sorteio-logo-america-v4.png" alt="América Rental desde 1999">
                        </div>
                        <div class="gs-headline-wrap">
                            <div class="gs-headline-row">
                                <svg width="42" height="42" viewBox="0 0 56 56" fill="none">
                                    <path d="M46 14L14 4" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                    <path d="M44 28L6 28" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                    <path d="M46 42L14 52" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                </svg>
                                <div class="gs-headline-sorteio">SORTEIO</div>
                                <svg width="42" height="42" viewBox="0 0 56 56" fill="none">
                                    <path d="M10 14L42 4" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                    <path d="M12 28L50 28" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                    <path d="M10 42L42 52" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                </svg>
                            </div>
                            <div class="gs-headline-denomes">DE NOMES</div>
                            <svg width="210" height="16" viewBox="0 0 260 20" fill="none" style="margin-top:3px;">
                                <path d="M8 15C78 4 182 3 252 12" stroke="#EC1368" stroke-width="7" stroke-linecap="round"/>
                            </svg>
                        </div>
                    </div>

                    <!-- Centro: Participantes | Urna 3D + Realizar sorteio (esq) & Sortear novamente (dir) | Configurações -->
                    <div class="gs-middle-grid">
                        <div class="gs-cream-card">
                            <div class="gs-card-title">
                                <i class="ph-fill ph-users-three" style="font-size:1.35rem;"></i>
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

                        <div class="gs-center-col">
                            <div class="gs-urna-wrap">
                                <svg viewBox="0 0 420 235" width="100%" height="100%" fill="none">
                                    <ellipse cx="210" cy="224" rx="176" ry="9" fill="#021830" fill-opacity="0.55"/>
                                    <polygon points="48,14 372,14 348,196 72,196" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.65)" stroke-width="2"/>
                                    <polygon points="18,62 48,14 72,196 46,214" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.6)" stroke-width="2"/>
                                    <polygon points="402,62 372,14 348,196 374,214" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.6)" stroke-width="2"/>
                                    <polygon points="72,162 128,132 146,166 88,194" fill="#e5e7eb" stroke="#cbd5e1"/>
                                    <polygon points="135,145 194,118 210,154 150,180" fill="#ffffff" stroke="#cbd5e1"/>
                                    <polygon points="222,126 284,152 268,186 206,160" fill="#e5e7eb" stroke="#cbd5e1"/>
                                    <polygon points="276,134 336,112 350,148 290,172" fill="#ffffff" stroke="#cbd5e1"/>
                                    <polygon points="56,184 122,164 134,204 66,212" fill="#ffffff" stroke="#d1d5db"/>
                                    <polygon points="114,176 184,156 196,206 124,213" fill="#f8fafc" stroke="#d1d5db"/>
                                    <polygon points="172,166 248,176 242,213 166,212" fill="#ffffff" stroke="#cbd5e1"/>
                                    <polygon points="232,162 304,144 318,194 246,212" fill="#f8fafc" stroke="#d1d5db"/>
                                    <polygon points="286,174 358,158 366,208 296,213" fill="#ffffff" stroke="#cbd5e1"/>
                                    <polygon points="18,62 402,62 374,214 46,214" fill="rgba(255,255,255,0.20)" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"/>
                                    <polygon points="36,66 76,66 102,210 64,210" fill="rgba(255,255,255,0.22)"/>
                                    <polygon points="48,14 372,14 402,62 18,62" fill="rgba(255,255,255,0.14)" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"/>
                                </svg>
                                <div class="gs-urna-badge">
                                    <img src="/logo.png" alt="América Rental">
                                </div>
                            </div>

                            <div class="gs-buttons-row">
                                <button type="button" class="gs-btn-sortear" id="gs-btn-sortear" onclick="window._gsRealizarSorteioInterno(false)">
                                    <span class="gs-play-tri"></span>
                                    <span id="gs-btn-sortear-lbl">Realizar sorteio</span>
                                </button>
                                <button type="button" class="gs-btn-resortear" id="gs-btn-resortear" onclick="window._gsRealizarSorteioInterno(true)" disabled title="Sorteia novamente este mesmo prêmio mantendo quem saiu como sorteado">
                                    <i class="ph-bold ph-arrows-clockwise"></i>
                                    <span>Sortear novamente</span>
                                </button>
                            </div>
                        </div>

                        <div class="gs-cream-card">
                            <div>
                                <div class="gs-card-title" style="margin-bottom:4px;">
                                    <i class="ph-fill ph-gear-six" style="font-size:1.3rem;"></i>
                                    <span>Configurações</span>
                                </div>
                                <div class="gs-cfg-top-row">
                                    <div class="gs-cfg-label">Quantidade de ganhadores:</div>
                                    <div class="gs-stepper-row">
                                        <button type="button" class="gs-step-btn" onclick="window._gsAlterarQtd(-1)">−</button>
                                        <input type="number" id="gs-qtd-input" class="gs-step-input" min="1" max="50" value="1"
                                            oninput="window._gsOnQtdInput()" onchange="window._gsOnQtdInput()">
                                        <button type="button" class="gs-step-btn" onclick="window._gsAlterarQtd(1)">+</button>
                                    </div>
                                </div>
                            </div>

                            <div class="gs-hist-section">
                                <div class="gs-hist-header">
                                    <span class="gs-hist-title">
                                        <i class="ph-fill ph-trophy" style="color:#d97706;"></i>
                                        <span>Ganhadores e Prêmios</span>
                                        <span class="gs-hist-count" id="gs-hist-count">0</span>
                                    </span>
                                    <span class="gs-hist-actions">
                                        <button type="button" class="gs-hist-mini-btn" id="gs-btn-copy-hist" style="display:none;" onclick="window._gsCopiarHistoricoGanhadores()" title="Copiar histórico de ganhadores">
                                            <i class="ph ph-copy"></i> Copiar
                                        </button>
                                        <button type="button" class="gs-hist-mini-btn" id="gs-btn-clear-hist" style="display:none; color:#b91c1c;" onclick="window._gsLimparHistoricoGanhadores()" title="Apagar histórico de testes">
                                            <i class="ph ph-trash"></i>
                                        </button>
                                    </span>
                                </div>
                                <div class="gs-hist-box" id="gs-hist-box">
                                    <div class="gs-hist-empty">Nenhum ganhador sorteado ainda.</div>
                                </div>
                            </div>

                            <label class="gs-check-label">
                                <input type="checkbox" id="gs-chk-nao-repetir" checked onchange="window._gsOnTextareaInput()">
                                <span>Não permitir o mesmo nome na rodada (reinicia ao acabar a lista)</span>
                            </label>
                        </div>
                    </div>

                    <!-- Letreiro Dourado GANHADOR(A) + Rodapé -->
                    <div class="gs-bottom-zone">
                        <div class="gs-marquee-outer">
                            <svg class="gs-trophy-svg" viewBox="0 0 80 80" fill="none">
                                <path d="M22 14H58V30C58 41 49.5 49 40 49C30.5 49 22 41 22 30V14Z" stroke="#FFFFFF" stroke-width="9" stroke-linejoin="round"/>
                                <path d="M22 18H13C13 30 18 36 25 37" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
                                <path d="M58 18H67C67 30 62 36 55 37" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
                                <path d="M35 48H45V60H35V48Z" stroke="#FFFFFF" stroke-width="9" stroke-linejoin="round"/>
                                <rect x="24" y="59" width="32" height="9" rx="4" stroke="#FFFFFF" stroke-width="9"/>
                                <path d="M22 18H13C13 30 18 36 25 37" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
                                <path d="M58 18H67C67 30 62 36 55 37" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
                                <rect x="35" y="47" width="10" height="14" fill="#D97706"/>
                                <rect x="24" y="59" width="32" height="9" rx="4" fill="#F59E0B"/>
                                <path d="M22 14H58V30C58 41 49.5 49 40 49C30.5 49 22 41 22 30V14Z" fill="#FBBF24"/>
                            </svg>
                            <div class="gs-bulbs-layer js-gs-bulbs"></div>
                            <div class="gs-marquee-inner">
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
                        </div>
                        <div class="gs-footer-party">FESTA DE FIM DE ANO – AMÉRICA RENTAL</div>
                    </div>

                    <!-- Overlay interno Responsivo da Capa do Sorteio (SORTEIO PRÊMIOS + Confetes + Botão Iniciar sorteio) -->
                    <div class="gs-capa-overlay" id="gs-capa-overlay">
                        <img class="gs-frame-left" id="gs-capa-frame-left" src="/assets/sorteio-frame-left.png" alt="">
                        <img class="gs-frame-right" id="gs-capa-frame-right" src="/assets/sorteio-frame-right.png" alt="">

                        <button type="button" class="gs-capa-edit-pill" onclick="window._gsEditarListaComCapaNoLink()" title="Editar participantes/configurações aqui mantendo a capa aberta no link público">
                            <i class="ph ph-gear-six"></i> Configurar lista / histórico
                        </button>

                        <div class="gs-top-brand-zone">
                            <div class="gs-cream-logo-tab">
                                <img src="/assets/sorteio-logo-america-v4.png" alt="América Rental desde 1999">
                            </div>
                            <div class="gs-headline-wrap">
                                <div class="gs-headline-capa-sorteio">SORTEIO</div>
                                <div class="gs-headline-row">
                                    <svg width="40" height="40" viewBox="0 0 56 56" fill="none">
                                        <path d="M46 14L14 4" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                        <path d="M44 28L6 28" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                        <path d="M46 42L14 52" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                    </svg>
                                    <div class="gs-headline-capa-premios">PRÊMIOS</div>
                                    <svg width="40" height="40" viewBox="0 0 56 56" fill="none">
                                        <path d="M10 14L42 4" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                        <path d="M12 28L50 28" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                        <path d="M10 42L42 52" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                    </svg>
                                </div>
                            </div>
                        </div>

                        <div class="gs-capa-presentes-zone">
                            <img class="gs-capa-presentes-img" id="gs-capa-presentes-img" src="/assets/sorteio-capa-presentes.png" alt="Sorteio de Prêmios">
                        </div>

                        <div class="gs-bottom-zone" style="gap:8px;">
                            <button type="button" class="gs-btn-iniciar-capa" onclick="window._gsIniciarSorteioDaCapa()">
                                <span class="gs-play-tri"></span>
                                <span>Iniciar sorteio</span>
                            </button>
                            <div class="gs-footer-party" style="margin-top:2px;">FESTA DE FIM DE ANO – AMÉRICA RENTAL</div>
                        </div>
                    </div>

                    <!-- Overlay interno Responsivo do Prêmio Ganho + Botão único Voltar para o sorteio -->
                    <div class="gs-premio-overlay" id="gs-premio-overlay">
                        <img class="gs-frame-left" id="gs-premio-frame-left" src="/assets/sorteio-frame-left.png" alt="">
                        <img class="gs-frame-right" id="gs-premio-frame-right" src="/assets/sorteio-frame-right.png" alt="">

                        <div class="gs-top-brand-zone">
                            <div class="gs-cream-logo-tab">
                                <img src="/assets/sorteio-logo-america-v4.png" alt="América Rental desde 1999">
                            </div>
                            <div class="gs-headline-wrap">
                                <div class="gs-headline-premio-sub">PRÊMIO</div>
                                <div class="gs-headline-row">
                                    <svg width="40" height="40" viewBox="0 0 56 56" fill="none">
                                        <path d="M46 14L14 4" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                        <path d="M44 28L6 28" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                        <path d="M46 42L14 52" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                    </svg>
                                    <div class="gs-headline-ganho-main">GANHO!</div>
                                    <svg width="40" height="40" viewBox="0 0 56 56" fill="none">
                                        <path d="M10 14L42 4" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                        <path d="M12 28L50 28" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                        <path d="M10 42L42 52" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
                                    </svg>
                                </div>
                            </div>
                        </div>

                        <div class="gs-premio-product-zone">
                            <img class="gs-premio-produto-img" id="gs-premio-produto-img" src="/assets/sorteio-premio-v5-1.png" alt="Prêmio">
                        </div>

                        <div class="gs-bottom-zone">
                            <div class="gs-marquee-outer">
                                <svg class="gs-trophy-svg" viewBox="0 0 80 80" fill="none">
                                    <path d="M22 14H58V30C58 41 49.5 49 40 49C30.5 49 22 41 22 30V14Z" stroke="#FFFFFF" stroke-width="9" stroke-linejoin="round"/>
                                    <path d="M22 18H13C13 30 18 36 25 37" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
                                    <path d="M58 18H67C67 30 62 36 55 37" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
                                    <path d="M35 48H45V60H35V48Z" stroke="#FFFFFF" stroke-width="9" stroke-linejoin="round"/>
                                    <rect x="24" y="59" width="32" height="9" rx="4" stroke="#FFFFFF" stroke-width="9"/>
                                    <path d="M22 18H13C13 30 18 36 25 37" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
                                    <path d="M58 18H67C67 30 62 36 55 37" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
                                    <rect x="35" y="47" width="10" height="14" fill="#D97706"/>
                                    <rect x="24" y="59" width="32" height="9" rx="4" fill="#F59E0B"/>
                                    <path d="M22 14H58V30C58 41 49.5 49 40 49C30.5 49 22 41 22 30V14Z" fill="#FBBF24"/>
                                </svg>
                                <div class="gs-bulbs-layer js-gs-bulbs"></div>
                                <div class="gs-marquee-inner">
                                    <span class="gs-premio-pill" id="gs-premio-pill">🎉 Você ganhou! 🎉</span>
                                    <div class="gs-premio-winner-name" id="gs-premio-winner-name"></div>
                                </div>
                            </div>
                            <div class="gs-footer-party">FESTA DE FIM DE ANO – AMÉRICA RENTAL</div>
                        </div>

                        <div class="gs-premio-ctrls">
                            <button type="button" class="gs-btn-open-link" style="background:#06396b; border:2px solid rgba(255,255,255,0.6); border-radius:999px; padding:9px 18px; font-size:0.84rem;" onclick="window._gsFecharComemoracao(true)">
                                <i class="ph-bold ph-arrow-left"></i> Voltar para o sorteio
                            </button>
                        </div>
                    </div>
                    <canvas class="gs-confetti-canvas" id="gs-confetti-canvas"></canvas>
                </div>
            `;
            _gsMontarLampadas();
        }

        window._gsOnTextareaInput = _gsAgendarAutoSave;

        const apiBase = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '/api';
        try {
            const r = await fetch(`${apiBase}/public/sorteio/estado`, { cache: 'no-store' });
            if (r.ok) {
                const est = await r.json();
                _gsEstado = est;
                const ta = document.getElementById('gs-nomes-textarea');
                const qtdIn = document.getElementById('gs-qtd-input');
                const chk = document.getElementById('gs-chk-nao-repetir');
                const titleEl = document.getElementById('gs-marquee-title');

                if (ta && document.activeElement !== ta) ta.value = est.nomes_texto || '';
                if (qtdIn && document.activeElement !== qtdIn) qtdIn.value = String(est.quantidade_ganhadores || 1);
                if (chk) chk.checked = Boolean(est.nao_repetir);
                if (titleEl) titleEl.textContent = (est.quantidade_ganhadores || 1) > 1 ? 'GANHADORES(AS)' : 'GANHADOR(A)';

                if (est.frame_left_url) {
                    ['gs-main-frame-left', 'gs-premio-frame-left', 'gs-capa-frame-left'].forEach(id => {
                        const el = document.getElementById(id);
                        if (el) { el.onerror = () => { el.src = '/assets/sorteio-frame-left.png'; }; el.src = est.frame_left_url; }
                    });
                }
                if (est.frame_right_url) {
                    ['gs-main-frame-right', 'gs-premio-frame-right', 'gs-capa-frame-right'].forEach(id => {
                        const el = document.getElementById(id);
                        if (el) { el.onerror = () => { el.src = '/assets/sorteio-frame-right.png'; }; el.src = est.frame_right_url; }
                    });
                }
                _gsAtualizarContadoresLocais();
                _gsSetSaveStatus('Sincronizado com o link ✓', '#16a34a');
            }
        } catch (err) {
            console.warn('[GESTAO SORTEIO] Erro ao carregar estado:', err);
        }

        if (!_gsPollTimer) {
            _gsPollTimer = setInterval(async () => {
                const viewEl = document.getElementById('view-gestao-sorteio');
                if (!viewEl || !viewEl.classList.contains('active') || _gsSpinning || _gsSaveTimer) return;
                try {
                    const rp = await fetch(`${apiBase}/public/sorteio/estado`, { cache: 'no-store' });
                    if (!rp.ok) return;
                    const estNovo = await rp.json();
                    const histAntLen = Array.isArray(_gsEstado.historico_ganhadores) ? _gsEstado.historico_ganhadores.length : 0;
                    const histNovLen = Array.isArray(estNovo.historico_ganhadores) ? estNovo.historico_ganhadores.length : 0;
                    const sortAntLen = Array.isArray(_gsEstado.sorteados) ? _gsEstado.sorteados.length : 0;
                    const sortNovLen = Array.isArray(estNovo.sorteados) ? estNovo.sorteados.length : 0;
                    if (histNovLen !== histAntLen || sortNovLen !== sortAntLen || estNovo.premio_atual_ordem !== _gsEstado.premio_atual_ordem || Boolean(estNovo.capa_ativa) !== Boolean(_gsEstado.capa_ativa)) {
                        if (!estNovo.capa_ativa) _gsOcultarCapaLocal = false;
                        _gsEstado = estNovo;
                        _gsAtualizarContadoresLocais();
                    }
                } catch (_) {}
            }, 3500);
        }
    };
})();
