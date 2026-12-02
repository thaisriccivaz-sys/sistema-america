/* ==========================================================================
 * Utilitário Global de Nomes de Arquivos Anexados (UTF-8 + Escapamento Seguro)
 * - Reverte mojibake UTF-8 lido como Latin-1 (ex: "ConvenÃ§Ã£o" -> "Convenção")
 * - Normaliza Unicode para NFC (macOS envia NFD decomposto)
 * - Escapa com segurança nomes de arquivos para HTML e onclick="..." inline
 * ========================================================================== */
(function () {
    'use strict';

    const CP1252_CHAR_TO_BYTE = {
        0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86,
        0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C,
        0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95,
        0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B,
        0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F
    };

    /**
     * Normaliza o nome de exibição de um arquivo anexado em UTF-8 (NFC).
     * Idempotente: se o nome já estiver correto, permanece intacto.
     */
    window.normalizarNomeArquivoExibicao = function (rawName, fallback = 'Documento') {
        if (rawName === null || rawName === undefined) return fallback;
        let s = String(rawName).replace(/[\x00-\x1F\x7F]/g, '').trim();
        if (!s) return fallback;

        // Remove caminho completo caso algum navegador antigo tenha incluído barras
        s = s.replace(/^.*[/\\]/, '');
        if (!s) return fallback;

        // Detecta sequência UTF-8 multi-byte interpretada como Latin-1 ou Windows-1252 (ex: AMÃ‰RICA -> AMÉRICA)
        if (/[\xC2-\xF4](?:[\x80-\xBF]|[\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018-\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178])/.test(s)) {
            let conversivel = true;
            const bytes = new Uint8Array(s.length);
            for (let i = 0; i < s.length; i++) {
                const code = s.charCodeAt(i);
                if (code <= 0xFF) {
                    bytes[i] = code;
                } else if (CP1252_CHAR_TO_BYTE[code] !== undefined) {
                    bytes[i] = CP1252_CHAR_TO_BYTE[code];
                } else {
                    conversivel = false;
                    break;
                }
            }
            if (conversivel && typeof TextDecoder !== 'undefined') {
                try {
                    const dec = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
                    if (dec && !dec.includes('\uFFFD')) {
                        s = dec;
                    }
                } catch (_) {}
            }
        }

        try {
            s = s.normalize('NFC');
        } catch (_) {}

        return s.trim() || fallback;
    };

    /**
     * Escapa caracteres especiais para exibição segura em HTML e atributos title="...".
     */
    window.escaparHtmlNomeArquivo = function (str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    /**
     * Escapa string para ser passada dentro de aspas simples em um atributo HTML onclick="fn('...')",
     * protegendo simultaneamente contra quebra do atributo HTML (", &, <, >) e da string JS (', \, quebras de linha).
     */
    window.escaparJsEmAtributoHtml = function (str) {
        const jsSafe = String(str ?? '')
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r/g, '')
            .replace(/\n/g, ' ');
        return jsSafe
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    };
})();
