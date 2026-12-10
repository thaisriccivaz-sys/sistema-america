/**
 * novo_processo_assinafy.js
 *
 * Endpoint para envio ao Assinafy:
 * Apenas UM signatário obrigatório (Colaborador).
 * A empresa já pré-assina digitalmente em background via certificado A1 (.pfx).
 *
 * Endpoints confirmados:
 *  - Upload:      POST /v1/accounts/{accountId}/documents  (multipart)
 *  - Signatários: GET/POST/PUT /v1/accounts/{accountId}/signers
 *  - Status doc:  GET /v1/documents/{docId}
 *  - Assignment:  POST /v1/documents/{docId}/assignments
 */

'use strict';

const fs       = require('fs');
const path     = require('path');
const https    = require('https');
const FormData = require('form-data');
const db       = require('./database');

// ─── CONFIGURAÇÃO ────────────────────────────────────────────────────────────
const API_KEY    = '6mPX9DpdGQkzF2VOCokYQARRMIUgq5ddyKOucKvaSm8y9DIin9TN0UfxrOL_bHyt';
const ACCOUNT_ID = '10237785fb23cf473d54845a013e';
const HOSTNAME   = 'api.assinafy.com.br';

// (A empresa não é mais signatária virtual pois usamos o certificado A1 localmente)

// ─── HELPERS HTTP ─────────────────────────────────────────────────────────────

function req(method, urlPath, bodyObj) {
    return new Promise((resolve, reject) => {
        const body = bodyObj ? JSON.stringify(bodyObj) : null;
        const options = {
            hostname: HOSTNAME,
            path: urlPath,
            method,
            headers: {
                'X-Api-Key': API_KEY,
                'Accept': 'application/json',
                ...(body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {})
            }
        };
        const request = https.request(options, (res) => {
            const chunks = [];
            res.on('data', c => chunks.push(c));
            res.on('end', () => {
                const raw = Buffer.concat(chunks).toString('utf8');
                let json = null;
                try { json = JSON.parse(raw); } catch(e) {}
                console.log(`[ASSINAFY ${method}] ${urlPath} → ${res.statusCode} | ${raw.substring(0, 200)}`);
                resolve({ status: res.statusCode, json, raw });
            });
        });
        request.on('error', reject);
        request.setTimeout(30000, () => request.destroy(new Error(`Timeout ${method} ${urlPath}`)));
        if (body) request.write(body);
        request.end();
    });
}

function uploadForm(urlPath, form) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: HOSTNAME,
            path: urlPath,
            method: 'POST',
            headers: { 'X-Api-Key': API_KEY, ...form.getHeaders() }
        };
        const request = https.request(options, (res) => {
            const chunks = [];
            res.on('data', c => chunks.push(c));
            res.on('end', () => {
                const raw = Buffer.concat(chunks).toString('utf8');
                let json = null;
                try { json = JSON.parse(raw); } catch(e) {}
                console.log(`[ASSINAFY UPLOAD] ${urlPath} → ${res.statusCode} | ${raw.substring(0, 300)}`);
                resolve({ status: res.statusCode, json, raw });
            });
        });
        request.on('error', reject);
        request.setTimeout(60000, () => request.destroy(new Error('Timeout no upload para Assinafy')));
        form.pipe(request);
    });
}

// ─── CACHE EM MEMÓRIA DE SIGNATÁRIOS POR E-MAIL ─────────────────────────────
const _signerEmailCache = new Map();

// ─── HELPER: Busca paginada de signatário por e-mail ─────────────────────────
// A API Assinafy IGNORA o filtro ?email= e retorna apenas 20 por página.
// Esta função busca em lotes paralelos e popula o cache em memória.
async function buscarSignatarioPorEmail(emailLower) {
    if (_signerEmailCache.has(emailLower)) {
        return { id: _signerEmailCache.get(emailLower), email: emailLower };
    }
    const cachearLista = (lista) => {
        let match = null;
        for (const s of lista) {
            if (s && s.email && s.id) {
                const em = String(s.email).trim().toLowerCase();
                _signerEmailCache.set(em, s.id);
                if (em === emailLower) match = s;
            }
        }
        return match;
    };

    // Página 1 primeiro (mais rápida e comum)
    const res1 = await req('GET', `/v1/accounts/${ACCOUNT_ID}/signers?page=1&per_page=20`, null);
    const lista1 = Array.isArray(res1.json?.data) ? res1.json.data : [];
    console.log(`[SIGNER PAGE 1] ${lista1.length} registros`);
    const found1 = cachearLista(lista1);
    if (found1) return found1;
    if (lista1.length < 20) return null;

    // Demais páginas em lotes paralelos de 4 páginas por vez
    const MAX_PAGES = 21;
    const BATCH_SIZE = 4;
    for (let startPage = 2; startPage <= MAX_PAGES; startPage += BATCH_SIZE) {
        const pages = [];
        for (let p = startPage; p < startPage + BATCH_SIZE && p <= MAX_PAGES; p++) {
            pages.push(p);
        }
        const results = await Promise.all(
            pages.map(p => req('GET', `/v1/accounts/${ACCOUNT_ID}/signers?page=${p}&per_page=20`, null).catch(() => ({ json: { data: [] } })))
        );
        let acabou = false;
        for (let idx = 0; idx < results.length; idx++) {
            const lista = Array.isArray(results[idx].json?.data) ? results[idx].json.data : [];
            console.log(`[SIGNER PAGE ${pages[idx]}] ${lista.length} registros`);
            const found = cachearLista(lista);
            if (found) return found;
            if (lista.length < 20) acabou = true;
        }
        if (acabou) break;
    }
    return null;
}

// ─── HELPER: Resolve ou cria signatário ──────────────────────────────────────
async function resolverSignatario({ full_name, email, tax_id, whatsapp_phone_number }) {
    const emailLower = String(email || '').trim().toLowerCase();
    const cpfClean   = (tax_id || '').replace(/\D/g, '');

    if (_signerEmailCache.has(emailLower)) {
        const cachedId = _signerEmailCache.get(emailLower);
        console.log(`[SIGNER] Encontrado no cache em memória (${emailLower}): ID=${cachedId}`);
        return cachedId;
    }

    // Se não tiver CPF informado (caso padrão de contatos comerciais), tentar criar direto primeiro (1 request em vez de varrer páginas)
    if (cpfClean.length !== 11) {
        console.log(`[SIGNER] Tentando criar/resolver direto: ${full_name} (${emailLower})...`);
        const rDirect = await req('POST', `/v1/accounts/${ACCOUNT_ID}/signers`, {
            full_name,
            email: emailLower,
            ...(whatsapp_phone_number ? { whatsapp_phone_number } : {})
        });
        if (rDirect.status >= 200 && rDirect.status < 300) {
            const newId = rDirect.json?.data?.id || rDirect.json?.id;
            if (newId) {
                _signerEmailCache.set(emailLower, newId);
                console.log(`[SIGNER] Criado direto ID=${newId}`);
                return newId;
            }
        }
    }

    // 1. Buscar em todas as páginas por e-mail
    console.log(`[SIGNER] Buscando por e-mail (paginado): ${email}`);
    const porEmail = await buscarSignatarioPorEmail(emailLower);
    if (porEmail) {
        _signerEmailCache.set(emailLower, porEmail.id);
        console.log(`[SIGNER] Encontrado por e-mail: ID=${porEmail.id}`);
        return porEmail.id;
    }

    // 2. Tentar encontrar pelo CPF se tiver 11 dígitos válidos
    let exactCpfMatch = null;
    if (cpfClean.length === 11) {
        console.log(`[SIGNER] Não encontrado por e-mail. Buscando por CPF: ${cpfClean}`);
        const searchByCpf = await req('GET', `/v1/accounts/${ACCOUNT_ID}/signers?tax_id=${cpfClean}`, null);
        const listaCpf = Array.isArray(searchByCpf.json?.data) ? searchByCpf.json.data : [];
        exactCpfMatch = listaCpf.find(s => s.tax_id && s.tax_id.replace(/\D/g, '') === cpfClean) || null;
    }
    if (exactCpfMatch) {
        const id = exactCpfMatch.id;
        if (exactCpfMatch.email?.toLowerCase() === emailLower) {
            _signerEmailCache.set(emailLower, id);
            console.log(`[SIGNER] Encontrado por CPF com e-mail correto: ID=${id}`);
            return id;
        }
        // CPF encontrado mas e-mail diverge — atualiza
        console.warn(`[SIGNER] CPF encontrado (ID=${id}) com e-mail diferente. Atualizando para ${email}...`);
        const putRes = await req('PUT', `/v1/accounts/${ACCOUNT_ID}/signers/${id}`, {
            full_name, email, tax_id,
            ...(whatsapp_phone_number ? { whatsapp_phone_number } : {})
        });
        if (putRes.status >= 200 && putRes.status < 300) {
            _signerEmailCache.set(emailLower, id);
            console.log(`[SIGNER] E-mail atualizado OK → ${email} (ID=${id})`);
            return id;
        }
        console.error(`[SIGNER] Falha ao atualizar (HTTP ${putRes.status}). Tentando criar...`);
    }

    // 3. Criar novo signatário
    console.log(`[SIGNER] Criando: ${full_name} (${email})...`);
    const r = await req('POST', `/v1/accounts/${ACCOUNT_ID}/signers`, {
        full_name,
        email,
        ...(cpfClean.length === 11 ? { tax_id: cpfClean } : {}),
        ...(whatsapp_phone_number ? { whatsapp_phone_number } : {})
    });

    if (r.status >= 200 && r.status < 300) {
        const newId = r.json?.data?.id || r.json?.id;
        if (newId) _signerEmailCache.set(emailLower, newId);
        console.log(`[SIGNER] Criado ID=${newId}`);
        return newId;
    }

    // HTTP 400 "já existe" — a busca paginada deveria ter encontrado, mas tenta de novo como segurança
    const msgLower = (r.json?.message || r.raw || '').toLowerCase();
    if (r.status === 400 && (msgLower.includes('existe') || msgLower.includes('exist'))) {
        console.warn(`[SIGNER] POST 400 "já existe". Re-buscando por e-mail (pode ter sido criado agora)...`);
        const recheck = await buscarSignatarioPorEmail(emailLower);
        if (recheck) {
            _signerEmailCache.set(emailLower, recheck.id);
            console.log(`[SIGNER] Encontrado no re-check: ID=${recheck.id}`);
            return recheck.id;
        }
    }

    throw new Error(`Erro ao criar signatário (HTTP ${r.status}): ${r.json?.message || r.raw.substring(0, 150)}`);
}

// ─── FUNÇÃO PRINCIPAL ─────────────────────────────────────────────────────────
async function enviarDocumentoParaAssinafy(documentId, colaboradorId) {
    console.log(`\n${'='.repeat(50)}`);
    console.log(`[ASSINAFY] INÍCIO | Doc=${documentId} | Colab=${colaboradorId}`);

    // 1. Dados do banco
    const doc = await new Promise((res, rej) =>
        db.get('SELECT * FROM documentos WHERE id = ?', [documentId], (err, row) => err ? rej(err) : res(row)));
    const colab = await new Promise((res, rej) =>
        db.get('SELECT * FROM colaboradores WHERE id = ?', [colaboradorId], (err, row) => err ? rej(err) : res(row)));

    if (!doc)   throw new Error('Documento não encontrado no banco.');
    if (!colab) throw new Error('Colaborador não encontrado no banco.');

    const email = (colab.email || '').trim();
    const cpf   = (colab.cpf   || '').replace(/\D/g, '');
    // Normaliza telefone para E.164 (+55DDNNNNNNNNN) exigido pelo Assinafy.
    // O campo é opcional — se o número não tiver 9 dígitos após o DDD, não enviamos
    // para evitar o erro 400 "número de telefone inválido".
    const foneRaw = (colab.telefone || '').replace(/\D/g, '');
    let fone = '';
    if (foneRaw.length >= 10) {
        // Remove prefixo +55/55 se já vier formatado
        const semPais = foneRaw.startsWith('55') && foneRaw.length > 11 ? foneRaw.slice(2) : foneRaw;
        const ddd = semPais.slice(0, 2);
        const numero = semPais.slice(2);
        // Assinafy exige exatamente 9 dígitos após o DDD (celular BR moderno)
        // Números com 8 dígitos são válidos no Brasil mas não aceitos pelo Assinafy —
        // nesses casos omitimos o campo para não bloquear o envio.
        if (numero.length === 9) {
            fone = `+55${ddd}${numero}`;
        } else {
            console.warn(`[SIGNER] Telefone \"${colab.telefone}\" tem ${numero.length} dígitos (esperado 9) — campo whatsapp_phone_number omitido.`);
        }
    }
    const nome  = colab.nome_completo || 'Colaborador';

    console.log(`[1] ${nome} | email="${email}" | email_corp="${colab.email_corporativo || ''}" | CPF: ${cpf}`);

    if (!email) throw new Error(`Colaborador "${nome}" não tem e-mail pessoal cadastrado. Cadastre o e-mail no prontuário e tente novamente.`);
    if (!cpf)   throw new Error('CPF do colaborador é obrigatório.');

    // 2. Upload do arquivo
    let fileBuffer = null;
    let fileName = doc.file_name || 'documento.pdf';
    let filePath = doc.file_path ? path.resolve(doc.file_path) : '';

    const r2Utils = require('./utils/r2');
    if (doc.r2_key && r2Utils.isReady()) {
        try {
            console.log(`[ASSINAFY] Baixando do R2: ${doc.r2_key}`);
            const fileData = await r2Utils.downloadStreamFromR2(doc.r2_key);
            if (fileData.stream && typeof fileData.stream.transformToByteArray === 'function') {
                const bytes = await fileData.stream.transformToByteArray();
                fileBuffer = Buffer.from(bytes);
            }
        } catch (e) {
            console.warn(`[ASSINAFY] Falha ao baixar do R2: ${e.message}`);
        }
    }

    if (!fileBuffer && filePath && filePath.trim() !== '') {
        if (fs.existsSync(filePath) && fs.lstatSync(filePath).isFile()) {
            fileBuffer = fs.readFileSync(filePath);
            if (!doc.file_name) fileName = path.basename(filePath);
        } else {
            console.warn(`[ASSINAFY] Arquivo não encontrado localmente: ${filePath}`);
        }
    }

    if (!fileBuffer) {
        if (doc.assinafy_signed_url) {
            console.log(`[ASSINAFY] CUIDADO: O arquivo não está localmente, mas tem URL assinada.`);
        }
        throw new Error(`Arquivo não encontrado para assinatura. O arquivo pode ter sido removido do servidor ou ainda não foi sincronizado no R2. Faça o upload novamente.`);
    }

    const form = new FormData();
    form.append('file', fileBuffer, {
        filename: fileName,
        contentType: 'application/pdf'
    });

    console.log(`[2] Upload: "${fileName}"`);
    const uploadRes = await uploadForm(`/v1/accounts/${ACCOUNT_ID}/documents`, form);

    if (uploadRes.status < 200 || uploadRes.status >= 300)
        throw new Error(`Falha no upload (HTTP ${uploadRes.status}): ${uploadRes.json?.message || uploadRes.raw.substring(0, 150)}`);

    const assinafyDocId = (uploadRes.json?.data || uploadRes.json)?.id;
    if (!assinafyDocId) throw new Error(`Upload OK mas ID não retornado: ${uploadRes.raw.substring(0, 200)}`);
    console.log(`[2] Upload OK → ID: ${assinafyDocId}`);

    // 3. Aguardar processamento (polling)
    console.log(`[3] Aguardando documento ficar pronto...`);
    for (let i = 1; i <= 60; i++) {
        await new Promise(r => setTimeout(r, 3000));
        const statusRes = await req('GET', `/v1/documents/${assinafyDocId}`, null);
        const docStatus = (statusRes.json?.data?.status || statusRes.json?.status || '').toLowerCase();
        console.log(`[POLL ${i}/60] status="${docStatus}"`);
        if (!docStatus.includes('processing')) { console.log(`[3] Pronto!`); break; }
        if (i === 60) throw new Error('Timeout: Assinafy demorou mais de 3 min para processar o PDF.');
    }

    // 4. Resolver signatário (colaborador)
    console.log(`[4] Resolvendo signatário colaborador...`);
    const signerColabId = await resolverSignatario({ full_name: nome, email, tax_id: cpf, whatsapp_phone_number: fone || undefined });
    if (!signerColabId) throw new Error('ID do signatário (colaborador) não obtido.');
    console.log(`[4] Colaborador ID=${signerColabId}`);

    // 5. Assignment apenas com o colaborador.
    // A empresa assinará com Certificado Digital A1 DEPOIS que o colaborador assinar,
    // garantindo que ambas as assinaturas aparecem no validador gov.br.
    console.log(`[5] Criando assignment para o colaborador...`);
    const assignRes = await req('POST', `/v1/documents/${assinafyDocId}/assignments`, {
        signers: [
            {
                id: signerColabId,
                role: 'signer',
                notification_methods: ['Email'],
                require_initials: false   // desativa o campo de rúbrica — apenas 1 assinatura
            }
        ],
        method: 'virtual',
        copy_receivers: [{ email: 'americasistema48@gmail.com', name: 'Sistema America' }]
    });

    if (assignRes.status < 200 || assignRes.status >= 300)
        throw new Error(`Erro ao criar assignment (HTTP ${assignRes.status}): ${assignRes.json?.message || assignRes.raw.substring(0, 150)}`);

    const assignList = Array.isArray(assignRes.json?.data) ? assignRes.json.data : [assignRes.json?.data].filter(Boolean);
    const urlAssinatura = (
        assignList[0]?.url ||
        assignList[0]?.signature_url ||
        assignList[0]?.signing_url   ||
        assignRes.json?.data?.signing_urls?.[0]?.url ||
        `https://app.assinafy.com.br/sign/${assinafyDocId}`
    );
    console.log(`[5] Assignment OK! URL colaborador: ${urlAssinatura}`);


    // 6. Salvar no banco
    await new Promise((res, rej) =>
        db.run(
            `UPDATE documentos SET assinafy_id = ?, assinafy_status = 'Pendente', assinafy_url = ?, assinafy_sent_at = datetime('now') WHERE id = ?`,
            [assinafyDocId, urlAssinatura, documentId],
            (err) => err ? rej(err) : res()
        )
    );
    console.log(`[6] Banco atualizado OK.`);

    return { assinafyDocId, urlAssinatura, emailColaborador: email, nomeColab: nome, docType: doc.document_type };
}

async function cancelarDocumentoAssinafy(assinafyDocId) {
    if (!assinafyDocId || !String(assinafyDocId).trim()) return false;
    const docIdTrim = String(assinafyDocId).trim();
    console.log(`[ASSINAFY] Cancelando documento: ${docIdTrim}`);
    const r = await req('POST', `/v1/documents/${docIdTrim}/cancel`, {});
    if (r.status >= 200 && r.status < 300) {
        console.log(`[ASSINAFY] Documento cancelado com sucesso via /cancel.`);
        return true;
    }
    if (r.status === 404 || r.status === 405 || r.status === 400 || r.status === 422) {
        const rDel = await req('DELETE', `/v1/documents/${docIdTrim}`, null);
        if ((rDel.status >= 200 && rDel.status < 300) || rDel.status === 404 || rDel.status === 410) {
            console.log(`[ASSINAFY] Documento invalidado/excluído com sucesso via DELETE (HTTP ${rDel.status}).`);
            return true;
        }
    }
    throw new Error(`Erro ao cancelar documento (HTTP ${r.status}): ${r.json?.message || r.raw.substring(0, 150)}`);
}


async function enviarPdfBufferParaAssinafy({ pdfBuffer, nomeArquivoPdf, nomeSignatario, emailSignatario, cpfSignatario, whatsappSignatario, tipoSignatario, signatarios }) {
    console.log('\n========================================');
    console.log('[ASSINAFY ADITIVO] Iniciando envio de PDF em buffer');
    console.log('========================================');

    if (!API_KEY || !ACCOUNT_ID) {
        throw new Error('ASSINAFY_API_KEY ou ASSINAFY_ACCOUNT_ID não configuradas no ambiente.');
    }
    if (!pdfBuffer || pdfBuffer.length === 0) {
        throw new Error('Buffer do PDF do documento está vazio.');
    }

    const normalizarFoneE164 = (raw) => {
        const foneRaw = String(raw || '').replace(/\D/g, '');
        if (foneRaw.length >= 10) {
            const semPais = foneRaw.startsWith('55') && foneRaw.length > 11 ? foneRaw.slice(2) : foneRaw;
            const ddd = semPais.slice(0, 2);
            const numero = semPais.slice(2);
            if (numero.length === 9) {
                return `+55${ddd}${numero}`;
            }
        }
        return '';
    };

    const listaEntrada = (Array.isArray(signatarios) && signatarios.length > 0)
        ? signatarios
        : [{
            nome: nomeSignatario || 'Cliente',
            email: emailSignatario || '',
            cpf: cpfSignatario || '',
            whatsapp: whatsappSignatario || '',
            tipo: tipoSignatario || 'Responsável Legal'
        }];

    const listaNormalizada = listaEntrada.map((item, idx) => {
        const tipoLimpo = String(item.tipo || 'Responsável Legal').trim();
        const ehAmericaRental = tipoLimpo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase() === 'AMERICA RENTAL';
        const emailItem = ehAmericaRental
            ? 'nicolle.mezuraro@americarental.com.br'
            : String(item.email || '').trim().toLowerCase();
        const nomeItem = String(item.nome || (ehAmericaRental ? 'América Rental' : `Signatário ${idx + 1}`)).trim();
        const cpfDigits = String(item.cpf || '').replace(/\D/g, '');
        const cpfValido = cpfDigits.length === 11 ? cpfDigits : '';
        const foneE164 = normalizarFoneE164(item.whatsapp || '');
        if (!emailItem || !emailItem.includes('@')) {
            throw new Error(`O signatário "${nomeItem}" (${tipoLimpo}) não possui um e-mail válido para assinatura no Assinafy.`);
        }
        return {
            nome: nomeItem,
            email: emailItem,
            tipo: ehAmericaRental ? 'América Rental' : tipoLimpo,
            cpf: cpfValido,
            whatsapp: foneE164
        };
    });

    const fileNameSafe = String(nomeArquivoPdf || 'Proposta_Aditivo.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');

    // Executa upload + processamento do PDF em paralelo com a resolução/criação dos signatários
    const uploadAndPollPromise = (async () => {
        const form = new FormData();
        form.append('file', pdfBuffer, {
            filename: fileNameSafe,
            contentType: 'application/pdf'
        });

        console.log(`[ASSINAFY ADITIVO] Upload: "${fileNameSafe}" (${pdfBuffer.length} bytes)`);
        const upRes = await uploadForm(`/v1/accounts/${ACCOUNT_ID}/documents`, form);
        const docId = (upRes.json?.data || upRes.json)?.id;
        if (upRes.status < 200 || upRes.status >= 300 || !docId) {
            throw new Error(`Falha no upload do PDF para o Assinafy (HTTP ${upRes.status}): ${upRes.json?.message || upRes.raw.substring(0, 150)}`);
        }
        console.log(`[ASSINAFY ADITIVO] Upload OK! DocID: ${docId}`);

        for (let i = 0; i < 60; i++) {
            await new Promise(r => setTimeout(r, i === 0 ? 700 : 1000));
            const st = await req('GET', `/v1/documents/${docId}`, null);
            const s = String(st.json?.data?.status || st.json?.status || '').toLowerCase();
            console.log(`   [Polling ${i + 1}/60] status="${s}"`);
            if (s === 'failed') throw new Error('Assinafy falhou ao processar o PDF.');
            if (s && !['uploading', 'uploaded', 'processing', 'pending_processing'].includes(s) && !s.includes('processing')) break;
        }
        return docId;
    })();

    const signersResolvedPromise = (async () => {
        const resolved = [];
        for (const sig of listaNormalizada) {
            const sid = await resolverSignatario({
                full_name: sig.nome,
                email: sig.email,
                tax_id: sig.cpf,
                whatsapp_phone_number: sig.whatsapp || undefined
            });
            if (!sid) {
                throw new Error(`ID do signatário "${sig.nome}" (${sig.email}) não obtido no Assinafy.`);
            }
            resolved.push({
                ...sig,
                signer_id: sid
            });
        }
        return resolved;
    })();

    const [assinafyDocId, signatariosResolvidos] = await Promise.all([uploadAndPollPromise, signersResolvedPromise]);
    const uniqueSignerIds = [];
    const seenIds = new Set();
    for (const s of signatariosResolvidos) {
        if (!seenIds.has(s.signer_id)) {
            seenIds.add(s.signer_id);
            uniqueSignerIds.push(s.signer_id);
        }
    }
    console.log(`[ASSINAFY ADITIVO] SignerIDs=${uniqueSignerIds.join(', ')}`);

    const assignRes = await req('POST', `/v1/documents/${assinafyDocId}/assignments`, {
        signers: uniqueSignerIds.map(sid => ({
            id: sid,
            role: 'signer',
            notification_methods: ['Email'],
            require_initials: false
        })),
        method: 'virtual',
        copy_receivers: [{ email: 'americasistema48@gmail.com', name: 'Sistema America' }]
    });

    if (assignRes.status < 200 || assignRes.status >= 300) {
        throw new Error(`Falha ao criar solicitação de assinatura no Assinafy (HTTP ${assignRes.status}): ${assignRes.json?.message || assignRes.raw.substring(0, 200)}`);
    }

    const assignList = Array.isArray(assignRes.json?.data)
        ? assignRes.json.data
        : (Array.isArray(assignRes.json?.data?.assignments)
            ? assignRes.json.data.assignments
            : [assignRes.json?.data].filter(Boolean));
    const urlAssinatura = (
        assignList[0]?.url ||
        assignList[0]?.signature_url ||
        assignList[0]?.signing_url   ||
        assignRes.json?.data?.signing_urls?.[0]?.url ||
        `https://app.assinafy.com.br/sign/${assinafyDocId}`
    );
    console.log(`[ASSINAFY ADITIVO] Assignment OK! URL: ${urlAssinatura}`);

    const agoraEnvio = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19);
    const signatariosDetalhados = signatariosResolvidos.map((s, idx) => {
        const aMatch = assignList.find(a => (a && (a.signer_id === s.signer_id || (a.signer && a.signer.id === s.signer_id)))) || assignList[idx] || null;
        const urlSig = (aMatch && (aMatch.url || aMatch.signature_url || aMatch.signing_url)) || urlAssinatura;
        return {
            signer_id: s.signer_id,
            nome: s.nome,
            email: s.email,
            tipo: s.tipo,
            status: 'Aguardando Assinatura',
            enviado_em: agoraEnvio,
            assinado_em: null,
            url: urlSig
        };
    });

    return {
        assinafyDocId,
        signerId: signatariosResolvidos[0]?.signer_id || null,
        urlAssinatura,
        emailSignatario: signatariosResolvidos.map(s => s.email).join(', '),
        nomeSignatario: signatariosResolvidos.map(s => s.nome).join(', '),
        signatarios: signatariosDetalhados
    };
}

module.exports = { enviarDocumentoParaAssinafy, cancelarDocumentoAssinafy, enviarPdfBufferParaAssinafy };
