const path = require('path');

/**
 * Detecta se uma string parece conter bytes UTF-8 decodificados incorretamente como Latin-1 (mojibake),
 * ex: "ConvenÃ§Ã£o" -> "Convenção", "RevisÃ£o â€“ 2026" -> "Revisão – 2026".
 * Função 100% idempotente: nomes já válidos em UTF-8 permanecem intactos.
 */
function normalizarNomeArquivo(rawName, fallback = '') {
    if (rawName === null || rawName === undefined) return fallback;
    let s = String(rawName)
        .replace(/[\x00-\x1F\x7F]/g, '')
        .trim();
    if (!s) return fallback;

    // Remove diretórios caso algum navegador antigo envie caminho completo no filename
    s = s.replace(/^.*[/\\]/, '');
    if (!s) return fallback;

    // Sequências típicas de UTF-8 multi-byte (2, 3 ou 4 bytes) interpretadas como Latin-1 (0xC2..0xF4 seguido de 0x80..0xBF)
    if (/[\xC2-\xF4][\x80-\xBF]/.test(s)) {
        let todosAteFF = true;
        for (let i = 0; i < s.length; i++) {
            if (s.charCodeAt(i) > 0xFF) {
                todosAteFF = false;
                break;
            }
        }
        if (todosAteFF) {
            try {
                const decoded = Buffer.from(s, 'latin1').toString('utf8');
                if (decoded && !decoded.includes('\uFFFD')) {
                    s = decoded;
                }
            } catch (_) {}
        }
    }

    try {
        s = s.normalize('NFC');
    } catch (_) {}

    return s.trim() || fallback;
}

/**
 * Gera versão estritamente ASCII segura para chaves do Cloudflare R2 e nomes físicos em disco,
 * preservando a extensão original em minúsculas e evitando problemas de URL/encoding no storage.
 */
function sanitizarNomeParaStorage(rawName, fallback = 'arquivo') {
    const limpo = normalizarNomeArquivo(rawName, fallback) || fallback;
    const extRaw = path.extname(limpo);
    const baseRaw = extRaw ? limpo.slice(0, -extRaw.length) : limpo;

    const baseSafe = baseRaw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9._-]+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^[_.-]+|[_.-]+$/g, '')
        .slice(0, 120) || 'arquivo';

    const extSafe = extRaw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9.]+/g, '')
        .toLowerCase();

    return extSafe ? `${baseSafe}${extSafe}` : baseSafe;
}

/**
 * Monta o header HTTP Content-Disposition compatível com RFC 5987 / RFC 6266.
 * Evita erros ERR_INVALID_CHAR do Node.js e preserva acentos/caracteres especiais no navegador.
 */
function montarContentDisposition(dispType = 'inline', rawName = 'documento.pdf', fallback = 'documento.pdf') {
    const tipo = String(dispType || 'inline').toLowerCase() === 'attachment' ? 'attachment' : 'inline';
    const limpo = normalizarNomeArquivo(rawName, fallback) || fallback;

    const asciiFallback = limpo
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\x20-\x7E]/g, '_')
        .replace(/["\\;\r\n]/g, '_')
        .trim() || fallback;

    const utf8Encoded = encodeURIComponent(limpo)
        .replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

    return `${tipo}; filename="${asciiFallback}"; filename*=UTF-8''${utf8Encoded}`;
}

function normalizarObjetoFileMulter(file) {
    if (file && typeof file.originalname === 'string') {
        file.originalname = normalizarNomeArquivo(file.originalname, 'arquivo');
    }
}

function normalizarReqArquivosMulter(req) {
    if (!req) return;
    if (req.file) normalizarObjetoFileMulter(req.file);
    if (Array.isArray(req.files)) {
        req.files.forEach(normalizarObjetoFileMulter);
    } else if (req.files && typeof req.files === 'object') {
        Object.values(req.files).forEach((arr) => {
            if (Array.isArray(arr)) arr.forEach(normalizarObjetoFileMulter);
        });
    }
}

/**
 * Envolve o módulo multer para que TODAS as rotas do sistema:
 * 1) Usem defParamCharset: 'utf8' por padrão no busboy;
 * 2) Normalizem req.file.originalname e req.files (NFC + reversão segura de eventual mojibake).
 */
function envolverMulterComUtf8(multerOrig) {
    if (!multerOrig || multerOrig._utf8Wrapped) return multerOrig;

    function multerUtf8Wrapper(options) {
        const opts = (options === undefined)
            ? { defParamCharset: 'utf8' }
            : (typeof options === 'object' && options !== null
                ? { defParamCharset: 'utf8', ...options }
                : options);

        const instance = multerOrig(opts);
        ['single', 'array', 'fields', 'any'].forEach((method) => {
            if (typeof instance[method] === 'function') {
                const origMethod = instance[method].bind(instance);
                instance[method] = function (...args) {
                    const mw = origMethod(...args);
                    return function (req, res, next) {
                        return mw(req, res, function (err) {
                            try { normalizarReqArquivosMulter(req); } catch (_) {}
                            return next(err);
                        });
                    };
                };
            }
        });
        return instance;
    }

    Object.keys(multerOrig).forEach((k) => {
        multerUtf8Wrapper[k] = multerOrig[k];
    });
    multerUtf8Wrapper._utf8Wrapped = true;
    return multerUtf8Wrapper;
}

function instalarMulterUtf8Global() {
    try {
        const resolved = require.resolve('multer');
        const multerOrig = require(resolved);
        const wrapped = envolverMulterComUtf8(multerOrig);
        if (require.cache[resolved]) {
            require.cache[resolved].exports = wrapped;
        }
        return wrapped;
    } catch (_) {
        const multerOrig = require('multer');
        return envolverMulterComUtf8(multerOrig);
    }
}

module.exports = {
    normalizarNomeArquivo,
    sanitizarNomeParaStorage,
    montarContentDisposition,
    normalizarReqArquivosMulter,
    envolverMulterComUtf8,
    instalarMulterUtf8Global
};
