/* ==========================================================================
 * Utilitário Global de Nomes de Arquivos Anexados (UTF-8 + Escapamento Seguro)
 * - Reverte mojibake UTF-8 lido como Latin-1 (ex: "ConvenÃ§Ã£o" -> "Convenção")
 * - Normaliza Unicode para NFC (macOS envia NFD decomposto)
 * - Escapa com segurança nomes de arquivos para HTML e onclick="..." inline
 * ========================================================================== */
(function () {
    'use strict';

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

        // Detecta sequência UTF-8 multi-byte interpretada como Latin-1 (0xC2..0xF4 seguido de 0x80..0xBF)
        if (/[\xC2-\xF4][\x80-\xBF]/.test(s)) {
            let todosAteFF = true;
            const bytes = new Uint8Array(s.length);
            for (let i = 0; i < s.length; i++) {
                const code = s.charCodeAt(i);
                if (code > 0xFF) {
                    todosAteFF = false;
                    break;
                }
                bytes[i] = code;
            }
            if (todosAteFF && typeof TextDecoder !== 'undefined') {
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
