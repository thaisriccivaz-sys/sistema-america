# Miniaturas Visuais em Documentos e Arquivos Anexados (Regra Obrigatória)

Sempre que criar ou alterar qualquer funcionalidade de **anexar, enviar, colar (`Ctrl+V`), arrastar ou listar documentos e arquivos** em qualquer tela ou modal do sistema (desktop ou APP mobile):

---

## Regras Obrigatórias

1. **Sempre exibir a miniatura real do arquivo anexado:**
   - **Imagens (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.bmp`, `.svg`):** Exibir a miniatura real da imagem (`<img src="..." style="object-fit: cover;">`), nunca apenas o nome do arquivo ou um ícone genérico.
   - **PDFs (`.pdf` / `application/pdf`):** Exibir a **miniatura visual real da 1ª página do PDF** renderizada via `PDF.js` (`window.pdfjsLib`), nunca apenas um ícone estático de PDF.
   - **Vídeos (`.mp4`, `.webm`, `.mov`):** Exibir frame capturado do vídeo ou preview visual identificado.
   - **Demais documentos (`.docx`, `.xlsx`, etc.):** Exibir miniatura estruturada de documento com a extensão visível.

2. **Miniatura imediata tanto na seleção/upload quanto na listagem salva:**
   - **Antes / durante o upload (`<input type="file">`, Drag & Drop ou `Ctrl+V`):** Gerar a miniatura imediatamente a partir do objeto `File` local (`window.gerarMiniaturaArquivoLocal(file)` ou `window.aplicarMiniaturaArquivoEmImg(imgEl, file)`) e registrar no cache (`window.registrarCacheMiniaturaDocumento(cacheKey, dataUrl)`) para não piscar após salvar.
   - **Listagens e cards de anexos já salvos:** Usar `window.montarHtmlMiniaturaDocumento(...)` ou atributo `data-pdf-thumb-url="<url_inline>"` em tags `<img>` — o `MutationObserver` global de `frontend/miniatura_anexos.js` renderiza e faz cache em memória automaticamente da 1ª página do PDF.

3. **Clique na miniatura para visualizar:**
   - Clicar na miniatura de uma imagem deve abrir visualização ampliada (lightbox); clicar na miniatura de um PDF deve abrir visualização do documento (modal com `<iframe>` ou nova guia).

---

## Como Implementar no Frontend (`frontend/miniatura_anexos.js`)

O utilitário global `frontend/miniatura_anexos.js` já está carregado em `frontend/index.html`.

### 1. Renderizar miniatura de anexo salvo (Imagem, PDF ou Documento)
```js
const thumbHtml = window.montarHtmlMiniaturaDocumento({
    url: urlInlineDoArquivo,       // rota inline autenticada ou URL pública R2
    nome: nomeExibicaoArquivo,
    mimeType: row.mime_type,
    ehImagem: row.eh_imagem,
    ehPdf: row.eh_pdf,
    cacheKey: 'anexo-' + row.id,   // chave estável de cache em memória
    largura: '48px',
    altura: '52px',
    borderRadius: '7px',
    onClickJs: `abrirPreviewAnexo(${row.id})`
});
```

### 2. Gerar miniatura imediata ao selecionar / colar um `File` local
```js
// Aplicar direto em um <img> de preview antes de enviar:
await window.aplicarMiniaturaArquivoEmImg(imgPreviewEl, file);

// Ou obter o DataURL e pré-popular o cache para o ID retornado pela API:
const thumbDataUrl = await window.gerarMiniaturaArquivoLocal(file);
// após upload retornar { id }:
window.registrarCacheMiniaturaDocumento('anexo-' + novoId, thumbDataUrl);
```

---

## Checklist Antes do `git push`
- [ ] Todo campo/modal de anexar documento exibe a **miniatura visual** do arquivo selecionado/anexado (inclusive da 1ª página quando for PDF)?
- [ ] A listagem de documentos anexados nos cards/tabelas exibe a miniatura real via `window.montarHtmlMiniaturaDocumento` (ou `data-pdf-thumb-url`)?
- [ ] Clicar na miniatura permite visualizar o documento/imagem ampliado?
