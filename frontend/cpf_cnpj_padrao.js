/**
 * ============================================================================
 * UTILITÁRIO GLOBAL OBRIGATÓRIO DE CPF E CNPJ
 * - CPF  (11 números / 14 caracteres): xxx.xxx.xxx-xx
 * - CNPJ (14 números / 18 caracteres): xx.xxx.xxx/xxxx-xx
 * ============================================================================
 */
(function () {
    'use strict';

    function validarDvCpf(cpf11) {
        const s = String(cpf11 || '').replace(/\D/g, '');
        if (s.length !== 11 || /^(\d)\1{10}$/.test(s)) return false;
        let soma = 0;
        for (let i = 0; i < 9; i++) soma += Number(s[i]) * (10 - i);
        let r1 = (soma * 10) % 11;
        if (r1 === 10) r1 = 0;
        if (r1 !== Number(s[9])) return false;
        soma = 0;
        for (let i = 0; i < 10; i++) soma += Number(s[i]) * (11 - i);
        let r2 = (soma * 10) % 11;
        if (r2 === 10) r2 = 0;
        return r2 === Number(s[10]);
    }

    function validarDvCnpj(cnpj14) {
        const s = String(cnpj14 || '').replace(/\D/g, '');
        if (s.length !== 14 || /^(\d)\1{13}$/.test(s)) return false;
        const calc = (len) => {
            let soma = 0;
            let peso = len - 7;
            for (let i = len; i >= 1; i--) {
                soma += Number(s[len - i]) * peso--;
                if (peso < 2) peso = 9;
            }
            const res = soma % 11;
            return res < 2 ? 0 : 11 - res;
        };
        return calc(12) === Number(s[12]) && calc(13) === Number(s[13]);
    }

    /**
     * Formata um CPF (xxx.xxx.xxx-xx) ou CNPJ (xx.xxx.xxx/xxxx-xx) para exibição.
     */
    window.formatarCpfCnpjPadrao = function formatarCpfCnpjPadrao(val, fallback = '', hintNome = '') {
        const raw = String(val ?? '').trim();
        if (!raw || raw === '—') return fallback;
        const dig = raw.replace(/\D/g, '');
        if (!dig) return fallback;
        if (dig.length === 11) {
            return `${dig.slice(0, 3)}.${dig.slice(3, 6)}.${dig.slice(6, 9)}-${dig.slice(9, 11)}`;
        }
        if (dig.length === 14) {
            return `${dig.slice(0, 2)}.${dig.slice(2, 5)}.${dig.slice(5, 8)}/${dig.slice(8, 12)}-${dig.slice(12, 14)}`;
        }
        if (dig.length === 12 || dig.length === 13) {
            const p14 = dig.padStart(14, '0');
            if (validarDvCnpj(p14)) {
                return `${p14.slice(0, 2)}.${p14.slice(2, 5)}.${p14.slice(5, 8)}/${p14.slice(8, 12)}-${p14.slice(12, 14)}`;
            }
        }
        if (dig.length === 9 || dig.length === 10) {
            const ehIndicioPj = /\b(LTDA|EIRELI|S\/A|S\.A|MEI|EPP|COMERCIO|ENGENHARIA|CONSTRUTORA|SERVICOS|EQUIPAMENTOS|INDUSTRIA|LOCACAO|EVENTOS)\b/i.test(String(hintNome || ''));
            if (!ehIndicioPj) {
                const p11 = dig.padStart(11, '0');
                if (validarDvCpf(p11)) {
                    return `${p11.slice(0, 3)}.${p11.slice(3, 6)}.${p11.slice(6, 9)}-${p11.slice(9, 11)}`;
                }
            }
            const p14 = dig.padStart(14, '0');
            if (validarDvCnpj(p14)) {
                return `${p14.slice(0, 2)}.${p14.slice(2, 5)}.${p14.slice(5, 8)}/${p14.slice(8, 12)}-${p14.slice(12, 14)}`;
            }
        }
        return raw;
    };

    window.formatarCnpjCpfProposta = function (val) {
        return window.formatarCpfCnpjPadrao(val, '—');
    };

    /**
     * Máscara progressiva durante a digitação ('cpf' = até 11 dígitos, 'cnpj' = até 14 dígitos, 'ambos' = até 11 CPF / 12..14 CNPJ).
     */
    window.aplicarMascaraCpfCnpjString = function aplicarMascaraCpfCnpjString(val, modo = 'ambos') {
        const maxDig = modo === 'cpf' ? 11 : 14;
        const dig = String(val ?? '').replace(/\D/g, '').slice(0, maxDig);
        if (!dig) return '';

        const usarCpf = modo === 'cpf' || (modo === 'ambos' && dig.length <= 11);
        if (usarCpf) {
            if (dig.length <= 3) return dig;
            if (dig.length <= 6) return `${dig.slice(0, 3)}.${dig.slice(3)}`;
            if (dig.length <= 9) return `${dig.slice(0, 3)}.${dig.slice(3, 6)}.${dig.slice(6)}`;
            return `${dig.slice(0, 3)}.${dig.slice(3, 6)}.${dig.slice(6, 9)}-${dig.slice(9, 11)}`;
        }
        if (dig.length <= 2) return dig;
        if (dig.length <= 5) return `${dig.slice(0, 2)}.${dig.slice(2)}`;
        if (dig.length <= 8) return `${dig.slice(0, 2)}.${dig.slice(2, 5)}.${dig.slice(5)}`;
        if (dig.length <= 12) return `${dig.slice(0, 2)}.${dig.slice(2, 5)}.${dig.slice(5, 8)}/${dig.slice(8)}`;
        return `${dig.slice(0, 2)}.${dig.slice(2, 5)}.${dig.slice(5, 8)}/${dig.slice(8, 12)}-${dig.slice(12, 14)}`;
    };

    /**
     * Aplica máscara em tempo real em um elemento <input>, preservando a posição lógica do cursor.
     */
    window.aplicarMascaraCpfCnpjInput = function aplicarMascaraCpfCnpjInput(inputEl, modo = 'ambos') {
        if (!inputEl || typeof inputEl.value !== 'string') return;
        const valorAntigo = inputEl.value;
        const selIni = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : valorAntigo.length;
        const digitosAntesCursor = valorAntigo.slice(0, selIni).replace(/\D/g, '').length;
        const formatado = window.aplicarMascaraCpfCnpjString(valorAntigo, modo);
        if (formatado === valorAntigo) return;
        inputEl.value = formatado;
        try {
            if (document.activeElement === inputEl && typeof inputEl.setSelectionRange === 'function') {
                let novaPos = 0;
                let contDig = 0;
                while (novaPos < formatado.length && contDig < digitosAntesCursor) {
                    if (/\d/.test(formatado[novaPos])) contDig++;
                    novaPos++;
                }
                inputEl.setSelectionRange(novaPos, novaPos);
            }
        } catch (_) {}
    };

    /**
     * Valida se o CPF ou CNPJ possui a quantidade exata de números obrigatória (11 para CPF, 14 para CNPJ).
     */
    window.validarCpfCnpjQuantidadeDigitos = function validarCpfCnpjQuantidadeDigitos(val, modo = 'ambos') {
        const dig = String(val ?? '').replace(/\D/g, '');
        if (modo === 'cpf') {
            if (dig.length !== 11) {
                return {
                    valido: false,
                    digitos: dig,
                    tipo: null,
                    formatado: '',
                    mensagem: 'Preencha o CPF completo com 11 números no formato xxx.xxx.xxx-xx.'
                };
            }
            return { valido: true, digitos: dig, tipo: 'cpf', formatado: window.formatarCpfCnpjPadrao(dig), mensagem: '' };
        }
        if (modo === 'cnpj') {
            if (dig.length !== 14) {
                return {
                    valido: false,
                    digitos: dig,
                    tipo: null,
                    formatado: '',
                    mensagem: 'Preencha o CNPJ completo com 14 números no formato xx.xxx.xxx/xxxx-xx.'
                };
            }
            return { valido: true, digitos: dig, tipo: 'cnpj', formatado: window.formatarCpfCnpjPadrao(dig), mensagem: '' };
        }
        if (dig.length !== 11 && dig.length !== 14) {
            return {
                valido: false,
                digitos: dig,
                tipo: null,
                formatado: '',
                mensagem: 'Preencha o CPF completo com 11 números (xxx.xxx.xxx-xx) ou o CNPJ completo com 14 números (xx.xxx.xxx/xxxx-xx).'
            };
        }
        return {
            valido: true,
            digitos: dig,
            tipo: dig.length === 11 ? 'cpf' : 'cnpj',
            formatado: window.formatarCpfCnpjPadrao(dig),
            mensagem: ''
        };
    };

    // Listener global automático em fase de captura para todos os inputs de cadastro de CPF e CNPJ
    const MAPA_IDS_CPF_CNPJ = {
        'cli-cpf-cnpj': 'ambos',
        'modal-cli-cpf-cnpj': 'ambos',
        'page-end-cnpj': 'ambos',
        'modal-end-cnpj': 'ambos',
        'colab-cpf': 'cpf'
    };

    function resolverModoInputCpfCnpj(el) {
        if (!el || el.tagName !== 'INPUT') return null;
        const attr = el.getAttribute('data-mask-cpf-cnpj');
        if (attr) return attr;
        const id = String(el.id || '').trim();
        if (id && MAPA_IDS_CPF_CNPJ[id]) return MAPA_IDS_CPF_CNPJ[id];
        if (id && /^sig-cpf-/i.test(id)) return 'cpf';
        return null;
    }

    if (typeof document !== 'undefined') {
        document.addEventListener('input', (ev) => {
            const modo = resolverModoInputCpfCnpj(ev.target);
            if (!modo) return;
            window.aplicarMascaraCpfCnpjInput(ev.target, modo);
        }, true);

        document.addEventListener('focusout', (ev) => {
            const modo = resolverModoInputCpfCnpj(ev.target);
            if (!modo) return;
            window.aplicarMascaraCpfCnpjInput(ev.target, modo);
        }, true);
    }
})();
