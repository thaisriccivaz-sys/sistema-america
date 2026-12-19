const { Client } = require('@microsoft/microsoft-graph-client');
require('isomorphic-fetch');
const msal = require('@azure/msal-node');

// Configurações via Variáveis de Ambiente
const config = {
    auth: {
        clientId: process.env.ONEDRIVE_CLIENT_ID,
        authority: `https://login.microsoftonline.com/${process.env.ONEDRIVE_TENANT_ID}`,
        clientSecret: process.env.ONEDRIVE_CLIENT_SECRET,
    }
};

const cca = (process.env.ONEDRIVE_CLIENT_ID && process.env.ONEDRIVE_CLIENT_SECRET && process.env.ONEDRIVE_TENANT_ID)
    ? new msal.ConfidentialClientApplication(config)
    : null;
const CLIENT_ID = process.env.ONEDRIVE_CLIENT_ID;
const USER_ID = process.env.ONEDRIVE_USER_EMAIL;
// O Drive ID correto da pasta "Documentos - America Rental" no SharePoint (Site AmericaRental)
const DRIVE_ID = "b!Be9k6f_8_kmsGL8Mnu39wfJym1DJsPBBlDmJk3t4OhKZcofnrz5mTrfXg4xZqnTF"; 
const ONEDRIVE_FIXED_BASE = "RH/1.Colaboradores/Sistema";

/**
 * Obtém o token de acesso para o Microsoft Graph
 */
async function getAccessToken() {
    if (!cca) {
        throw new Error('OneDrive não configurado nas variáveis de ambiente.');
    }
    const tokenRequest = {
        scopes: ['https://graph.microsoft.com/.default'],
    };

    console.log(`[OneDrive-Auth] Requisitando token com timeout de 15s...`);
    
    // Promise com Timeout de 15s para não travar o processo
    const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error("Timeout ao obter token Microsoft (15s)")), 15000);
    });

    try {
        const response = await Promise.race([
            cca.acquireTokenByClientCredential(tokenRequest),
            timeoutPromise
        ]);
        console.log(`[OneDrive-Auth] Token obtido com sucesso.`);
        return response.accessToken;
    } catch (error) {
        console.error("ERRO AO OBTER TOKEN ONEDRIVE:", error.message);
        throw error;
    }
}

/**
 * Inicializa o cliente do Microsoft Graph
 */
// Cache do token com expiração (tokens do Graph expiram em ~1h)
let cachedToken = null;
let tokenExpiresAt = 0;

async function getGraphClient() {
    const now = Date.now();
    // Renova o token se faltar menos de 5 minutos para expirar (ou já expirou)
    if (!cachedToken || now >= tokenExpiresAt - 5 * 60 * 1000) {
        console.log('[OneDrive-Auth] Renovando token do Graph...');
        cachedToken = await getAccessToken();
        // Tokens do Graph Client Credentials expiram em 3600s; usamos 55min como margem
        tokenExpiresAt = now + 55 * 60 * 1000;
        console.log('[OneDrive-Auth] Token renovado, válido por 55 minutos.');
    }

    return Client.init({
        authProvider: (done) => {
            done(null, cachedToken);
        },
    });
}

/**
 * Garante que um caminho completo de pastas exista no OneDrive (Recursivo)
 * DESATIVADO PERMANENTEMENTE: Nenhuma pasta ou arquivo deve ser criado/salvo no OneDrive (tudo centralizado no Cloudflare R2).
 */
async function ensurePath(fullPath) {
    if (!fullPath) return true;
    console.log(`[OneDrive] Criação de pasta bloqueada (armazenamento centralizado no Cloudflare R2): ${fullPath}`);
    return true;
}

/**
 * Cria uma única pasta no OneDrive se não existir
 * DESATIVADO PERMANENTEMENTE: Nenhuma pasta deve ser criada no OneDrive.
 */
async function ensureFolder(folderPath) {
    if (!folderPath) return true;
    console.log(`[OneDrive] ensureFolder bloqueado (armazenamento centralizado no Cloudflare R2): ${folderPath}`);
    return true;
}

/**
 * Faz o upload de um arquivo para o OneDrive
 * DESATIVADO PERMANENTEMENTE: Nenhum arquivo deve ser salvo no OneDrive (tudo centralizado no Cloudflare R2).
 */
async function uploadToOneDrive(remotePath, fileName, fileBuffer) {
    console.log(`[OneDrive] Upload bloqueado (armazenamento centralizado no Cloudflare R2): ${remotePath}/${fileName}`);
    return true;
}

/**
 * DIAGNÓSTICO: Listar itens da pasta raiz ou base
 */
async function listChildren(folderPath) {
    try {
        const client = await getGraphClient();
        const userId = USER_ID;
        const driveId = DRIVE_ID;
        const drivePrefix = driveId ? `/drives/${driveId}/root` : `/users/${userId}/drive/root`;
        
        const pathSuffix = folderPath ? `:/${folderPath.split('/').map(p => encodeURIComponent(p)).join('/')}:/children` : '/children';
        const endpoint = `${drivePrefix}${pathSuffix}`;
        
        const result = await client.api(endpoint).get();
        return result.value || [];
    } catch (e) {
        console.error(`[OneDrive Debug] Falha ao listar ${folderPath}:`, e.message);
        throw e;
    }
}

/**
 * Obtém URL de download temporária de um arquivo
 */
async function getDownloadUrl(filePath) {
    if (!CLIENT_ID) return null;
    try {
        const client = await getGraphClient();
        const driveId = DRIVE_ID;
        const drivePrefix = driveId ? `/drives/${driveId}/root` : `/users/${USER_ID}/drive/root`;
        
        const encodedPath = filePath.split('/').map(p => encodeURIComponent(p)).join('/');
        const endpoint = `${drivePrefix}:/${encodedPath}`;
        
        const result = await client.api(endpoint).get();
        return result['@microsoft.graph.downloadUrl'];
    } catch (e) {
        console.error(`[OneDrive Debug] Falha ao obter URL de download de ${filePath}:`, e.message);
        throw e;
    }
}

/**
 * Converte um arquivo do OneDrive para JPEG via Graph API (suporta PDF, DOCX, etc.)
 * Retorna uma string data:image/jpeg;base64,...
 */
async function getFileAsJpeg(filePath) {
    if (!CLIENT_ID) return null;
    const token = await getAccessToken();
    const encodedPath = filePath.split('/').map(p => encodeURIComponent(p)).join('/');
    const url = `https://graph.microsoft.com/v1.0/drives/${DRIVE_ID}/root:/${encodedPath}:/content?format=jpg`;
    const res = await fetch(url, {
        headers: { 'Authorization': `Bearer ${token}` },
        redirect: 'follow'
    });
    if (!res.ok) throw new Error(`Graph PDF→JPG falhou: ${res.status} ${res.statusText}`);
    const buffer = Buffer.from(await res.arrayBuffer());
    return `data:image/jpeg;base64,${buffer.toString('base64')}`;
}

module.exports = {
    uploadToOneDrive,
    ensureFolder,
    ensurePath,
    getAccessToken,
    getGraphClient,
    listChildren,
    getDownloadUrl,
    getFileAsJpeg
};
