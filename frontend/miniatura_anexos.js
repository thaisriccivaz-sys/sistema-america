/* ==========================================================================
 * Utilitário Global — Miniaturas Reais de Documentos e Arquivos Anexados
 * - Renderiza miniatura real da 1ª página de PDFs via PDF.js (window.pdfjsLib)
 * - Renderiza miniatura real de Imagens e Vídeos (local File/Blob ou URL da API)
 * - Hidrata automaticamente qualquer <img data-pdf-thumb-url="..."> no DOM via
 *   MutationObserver com cache em memória para evitar reprocessamento.
 * ========================================================================== */
(function () {
    'use strict';

    const PDFJS_CDN_MAIN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.min.js';
    const PDFJS_CDN_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';

    const thumbCache = new Map();       // chave (url ou customKey) -> dataUrl JPEG
    const inflightPromises = new Map(); // chave -> Promise<string|null>

    window._erpPdfThumbCache = thumbCache;

    // Placeholder SVG leve exibido enquanto a 1ª página do PDF está sendo renderizada
    const PDF_LOADING_SVG = 'data:image/svg+xml;utf8,' + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">' +
        '<rect width="160" height="160" rx="10" fill="#fef2f2"/>' +
        '<rect x="38" y="22" width="84" height="116" rx="8" fill="#ffffff" stroke="#fca5a5" stroke-width="2"/>' +
        '<rect x="50" y="42" width="44" height="6" rx="3" fill="#fecaca"/>' +
        '<rect x="50" y="56" width="60" height="5" rx="2.5" fill="#fee2e2"/>' +
        '<rect x="50" y="68" width="54" height="5" rx="2.5" fill="#fee2e2"/>' +
        '<rect x="52" y="92" width="56" height="24" rx="6" fill="#dc2626"/>' +
        '<text x="80" y="109" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="bold" fill="#ffffff">PDF</text>' +
        '</svg>'
    );

    function makeDocPlaceholderSvg(extLabel, bgHex, fgHex) {
        const lbl = String(extLabel || 'DOC').slice(0, 6).toUpperCase();
        return 'data:image/svg+xml;utf8,' + encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">` +
            `<rect width="160" height="160" rx="10" fill="${bgHex || '#eff6ff'}"/>` +
            `<rect x="38" y="22" width="84" height="116" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>` +
            `<rect x="50" y="44" width="46" height="6" rx="3" fill="#e2e8f0"/>` +
            `<rect x="50" y="58" width="60" height="5" rx="2.5" fill="#f1f5f9"/>` +
            `<rect x="50" y="70" width="52" height="5" rx="2.5" fill="#f1f5f9"/>` +
            `<rect x="48" y="92" width="64" height="24" rx="6" fill="${fgHex || '#2563eb'}"/>` +
            `<text x="80" y="109" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="bold" fill="#ffffff">${lbl}</text>` +
            `</svg>`
        );
    }

    function obterTokenAuth() {
        return window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token') || '';
    }

    let _pdfJsLoadPromise = null;
    async function garantirPdfJs() {
        const lib = window.pdfjsLib || window['pdfjs-dist/build/pdf'];
        if (lib) {
            window.pdfjsLib = lib;
            if (lib.GlobalWorkerOptions && !lib.GlobalWorkerOptions.workerSrc) {
                lib.GlobalWorkerOptions.workerSrc = PDFJS_CDN_WORKER;
            }
            return lib;
        }
        if (_pdfJsLoadPromise) return _pdfJsLoadPromise;
        _pdfJsLoadPromise = new Promise((resolve) => {
            const sc = document.createElement('script');
            sc.src = PDFJS_CDN_MAIN;
            sc.onload = () => {
                const loaded = window.pdfjsLib || window['pdfjs-dist/build/pdf'] || null;
                if (loaded) {
                    window.pdfjsLib = loaded;
                    if (loaded.GlobalWorkerOptions) {
                        loaded.GlobalWorkerOptions.workerSrc = PDFJS_CDN_WORKER;
                    }
                }
                resolve(loaded);
            };
            sc.onerror = () => resolve(null);
            (document.head || document.documentElement).appendChild(sc);
        });
        return _pdfJsLoadPromise;
    }

    async function renderizarArrayBufferPdfEmDataUrl(arrayBuffer, targetWidth = 360) {
        const pdfjs = await garantirPdfJs();
        if (!pdfjs || !arrayBuffer) return null;

        const loadingTask = pdfjs.getDocument({
            data: new Uint8Array(arrayBuffer),
            verbosity: 0
        });
        const pdf = await loadingTask.promise;
        const page = await pdf.getPage(1);
        const vpBase = page.getViewport({ scale: 1 });
        const baseW = vpBase.width || 600;
        const scale = Math.max(0.35, Math.min(1.5, targetWidth / baseW));
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d', { alpha: false });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, viewport }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);

        try { page.cleanup(); } catch (_) {}
        try { pdf.destroy(); } catch (_) {}
        return dataUrl;
    }

    async function obterMiniaturaPdfPorUrl(url, cacheKey) {
        if (!url) return null;
        const key = String(cacheKey || url);
        if (thumbCache.has(key)) return thumbCache.get(key);
        if (inflightPromises.has(key)) return inflightPromises.get(key);

        const prom = (async () => {
            try {
                const headers = {};
                const tok = obterTokenAuth();
                // Se for rota interna e ainda não tiver token na query, envia Authorization
                if (tok && (url.startsWith('/') || url.startsWith(window.location.origin))) {
                    headers['Authorization'] = `Bearer ${tok}`;
                }
                const res = await fetch(url, { headers });
                if (!res.ok) throw new Error('HTTP ' + res.status);
                const buf = await res.arrayBuffer();
                const dataUrl = await renderizarArrayBufferPdfEmDataUrl(buf, 360);
                if (dataUrl) {
                    thumbCache.set(key, dataUrl);
                    return dataUrl;
                }
                return null;
            } catch (err) {
                console.warn('[MINIATURA-ANEXOS] Falha ao gerar miniatura de PDF:', err && err.message);
                return null;
            } finally {
                inflightPromises.delete(key);
            }
        })();

        inflightPromises.set(key, prom);
        return prom;
    }

    /**
     * Gera miniatura DataURL instantânea a partir de um objeto File ou Blob local
     * (antes ou durante o upload). Se cacheKey for informado, já grava no cache global.
     */
    window.gerarMiniaturaArquivoLocal = async function (file, opcoes = {}) {
        if (!file) return null;
        const nome = String(file.name || '').toLowerCase();
        const mime = String(file.type || '').toLowerCase();
        const ehImg = mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(nome);
        const ehPdf = mime === 'application/pdf' || /\.pdf$/i.test(nome);
        const ehVideo = mime.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(nome);

        try {
            if (ehImg) {
                const dataUrl = await new Promise((resolve, reject) => {
                    const rd = new FileReader();
                    rd.onload = (e) => resolve(e.target.result);
                    rd.onerror = () => reject(new Error('Falha ao ler imagem'));
                    rd.readAsDataURL(file);
                });
                if (opcoes.cacheKey && dataUrl) thumbCache.set(String(opcoes.cacheKey), dataUrl);
                return dataUrl;
            }
            if (ehPdf) {
                const buf = await file.arrayBuffer();
                const dataUrl = await renderizarArrayBufferPdfEmDataUrl(buf, opcoes.larguraAlvo || 360);
                if (opcoes.cacheKey && dataUrl) thumbCache.set(String(opcoes.cacheKey), dataUrl);
                return dataUrl || PDF_LOADING_SVG;
            }
            if (ehVideo) {
                const frameUrl = await new Promise((resolve) => {
                    const objUrl = URL.createObjectURL(file);
                    const vid = document.createElement('video');
                    vid.preload = 'metadata';
                    vid.muted = true;
                    vid.playsInline = true;
                    const finalizar = (res) => {
                        try { URL.revokeObjectURL(objUrl); } catch (_) {}
                        resolve(res);
                    };
                    const timer = setTimeout(() => finalizar(makeDocPlaceholderSvg('VIDEO', '#f3e8ff', '#7e22ce')), 2500);
                    vid.onloadeddata = () => {
                        vid.currentTime = Math.min(0.5, (vid.duration || 0) / 2);
                    };
                    vid.onseeked = () => {
                        clearTimeout(timer);
                        try {
                            const c = document.createElement('canvas');
                            c.width = Math.max(1, Math.min(360, vid.videoWidth || 320));
                            c.height = Math.max(1, Math.round(c.width * ((vid.videoHeight || 180) / (vid.videoWidth || 320))));
                            c.getContext('2d').drawImage(vid, 0, 0, c.width, c.height);
                            finalizar(c.toDataURL('image/jpeg', 0.8));
                        } catch (_) {
                            finalizar(makeDocPlaceholderSvg('VIDEO', '#f3e8ff', '#7e22ce'));
                        }
                    };
                    vid.onerror = () => {
                        clearTimeout(timer);
                        finalizar(makeDocPlaceholderSvg('VIDEO', '#f3e8ff', '#7e22ce'));
                    };
                    vid.src = objUrl;
                });
                if (opcoes.cacheKey && frameUrl) thumbCache.set(String(opcoes.cacheKey), frameUrl);
                return frameUrl;
            }
        } catch (_) {}

        const extMatch = nome.match(/\.([a-z0-9]{2,5})$/i);
        const ext = extMatch ? extMatch[1].toUpperCase() : 'ARQ';
        return makeDocPlaceholderSvg(ext, '#eff6ff', '#2563eb');
    };

    /**
     * Aplica miniatura local diretamente em um elemento <img>.
     */
    window.aplicarMiniaturaArquivoEmImg = async function (imgEl, file, opcoes = {}) {
        if (!imgEl || !file) return;
        const url = await window.gerarMiniaturaArquivoLocal(file, opcoes);
        if (url && imgEl) imgEl.src = url;
    };

    /**
     * Registra no cache uma miniatura já gerada localmente para um ID/chave definitiva
     * (evita flicker após concluir o upload).
     */
    window.registrarCacheMiniaturaDocumento = function (cacheKey, dataUrl) {
        if (cacheKey && dataUrl) {
            thumbCache.set(String(cacheKey), dataUrl);
        }
    };

    window.obterPlaceholderPdfMiniatura = function (cacheKeyOrUrl) {
        if (cacheKeyOrUrl && thumbCache.has(String(cacheKeyOrUrl))) {
            return thumbCache.get(String(cacheKeyOrUrl));
        }
        return PDF_LOADING_SVG;
    };

    async function hidratarImgPdf(img) {
        if (!img || img.nodeType !== 1) return;
        const pdfUrl = img.getAttribute('data-pdf-thumb-url');
        if (!pdfUrl) return;
        const cacheKey = img.getAttribute('data-pdf-thumb-key') || pdfUrl;
        if (img.dataset.pdfThumbHydratedKey === cacheKey && thumbCache.has(cacheKey)) {
            const cached = thumbCache.get(cacheKey);
            if (img.src !== cached) img.src = cached;
            return;
        }
        img.dataset.pdfThumbHydratedKey = cacheKey;

        if (thumbCache.has(cacheKey)) {
            img.src = thumbCache.get(cacheKey);
            return;
        }
        if (!img.getAttribute('src')) {
            img.src = PDF_LOADING_SVG;
        }
        const dataUrl = await obterMiniaturaPdfPorUrl(pdfUrl, cacheKey);
        if (dataUrl && img.isConnected) {
            img.src = dataUrl;
        }
    }

    /**
     * Varre um container (ou document) e hidrata todas as tags <img data-pdf-thumb-url="...">.
     */
    window.hidratarMiniaturasDocumentos = function (root) {
        const base = (root && root.querySelectorAll) ? root : document;
        if (root && root.nodeType === 1 && root.hasAttribute && root.hasAttribute('data-pdf-thumb-url')) {
            hidratarImgPdf(root);
        }
        const imgs = base.querySelectorAll('img[data-pdf-thumb-url]');
        imgs.forEach(hidratarImgPdf);
    };

    /**
     * Helper pronto para montar HTML de miniatura de qualquer documento anexado (imagem, PDF ou outro arquivo).
     */
    window.montarHtmlMiniaturaDocumento = function (opts = {}) {
        const url = String(opts.url || '');
        const nome = String(opts.nome || 'Documento');
        const mime = String(opts.mimeType || '').toLowerCase();
        const cacheKey = String(opts.cacheKey || url);
        const largura = opts.largura || '48px';
        const altura = opts.altura || '48px';
        const borderRadius = opts.borderRadius || '8px';
        const fit = opts.objectFit || 'cover';
        const onClickAttr = opts.onClickJs ? ` onclick="${opts.onClickJs}"` : '';
        const cursorStyle = opts.onClickJs ? 'cursor:pointer;' : '';

        const esc = (s) => String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');

        const ehImg = Boolean(opts.ehImagem) || mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|svg)(\?|$)/i.test(nome || url);
        const ehPdf = Boolean(opts.ehPdf) || mime === 'application/pdf' || /\.pdf(\?|$)/i.test(nome || url);

        if (ehImg) {
            return `<img src="${esc(url)}" alt="${esc(nome)}" title="${esc(nome)}" loading="lazy"${onClickAttr} style="width:${largura};height:${altura};object-fit:${fit};border-radius:${borderRadius};border:1px solid #cbd5e1;background:#f8fafc;flex-shrink:0;display:block;${cursorStyle}">`;
        }
        if (ehPdf) {
            const initialSrc = thumbCache.has(cacheKey) ? thumbCache.get(cacheKey) : PDF_LOADING_SVG;
            return `<img src="${esc(initialSrc)}" data-pdf-thumb-url="${esc(url)}" data-pdf-thumb-key="${esc(cacheKey)}" alt="${esc(nome)}" title="${esc(nome)}"${onClickAttr} style="width:${largura};height:${altura};object-fit:${fit};object-position:top center;border-radius:${borderRadius};border:1px solid #fca5a5;background:#ffffff;flex-shrink:0;display:block;${cursorStyle}">`;
        }

        const extMatch = nome.match(/\.([a-z0-9]{2,5})$/i);
        const ext = extMatch ? extMatch[1].toUpperCase() : 'DOC';
        const svgDoc = makeDocPlaceholderSvg(ext, '#eff6ff', '#2563eb');
        return `<img src="${esc(svgDoc)}" alt="${esc(nome)}" title="${esc(nome)}"${onClickAttr} style="width:${largura};height:${altura};object-fit:contain;border-radius:${borderRadius};border:1px solid #cbd5e1;background:#f8fafc;flex-shrink:0;display:block;${cursorStyle}">`;
    };

    // Observador global automático para hidratar <img data-pdf-thumb-url="..."> assim que entram no DOM
    function iniciarObserverMiniaturas() {
        if (typeof MutationObserver === 'undefined' || !document.body) return;
        window.hidratarMiniaturasDocumentos(document.body);
        const obs = new MutationObserver((mutations) => {
            for (const m of mutations) {
                if (m.type === 'childList' && m.addedNodes && m.addedNodes.length > 0) {
                    m.addedNodes.forEach((node) => {
                        if (node.nodeType === 1) {
                            window.hidratarMiniaturasDocumentos(node);
                        }
                    });
                } else if (m.type === 'attributes' && m.target && m.target.nodeType === 1) {
                    hidratarImgPdf(m.target);
                }
            }
        });
        obs.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['data-pdf-thumb-url']
        });
    }

    if (typeof document !== 'undefined') {
        if (document.body) iniciarObserverMiniaturas();
        else document.addEventListener('DOMContentLoaded', iniciarObserverMiniaturas, { once: true });
    }
})();
