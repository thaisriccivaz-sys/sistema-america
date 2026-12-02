# Nomes de Arquivos Anexados com Acentos e Caracteres Especiais — UTF-8, Storage e `Content-Disposition` (Regra Obrigatória)

Sempre que criar ou alterar qualquer funcionalidade que envolva **upload, armazenamento, listagem, visualização ou download de arquivos anexados** (PDFs, imagens, planilhas, documentos Word, vídeos, etc.), cumprir obrigatoriamente os **5 pontos abaixo** para evitar nomes corrompidos (`ConvenÃ§Ã£o`), erros de servidor (`ERR_INVALID_CHAR`) ou quebra de botões HTML:

---

## Por que os erros acontecem

1. **Mojibake no Upload (`multer` / `busboy`):** Por padrão, o `busboy` decodifica o parâmetro `filename="..."` de `multipart/form-data` como `latin1` em vez de `utf8`, transformando `"Convenção"` em `"ConvenÃ§Ã£o"`. Além disso, arquivos vindos do macOS vêm em Unicode decomposto (`NFD`).
2. **Dupla decodificação acidental:** Chamar `Buffer.from(nome, 'latin1').toString('utf8')` de forma cega em uma string que já está em UTF-8 corrompe caracteres acentuados (`\uFFFD`).
3. **Crash no Download/Visualização (`TypeError [ERR_INVALID_CHAR]`):** Passar nomes com acentos ou caracteres fora de ASCII diretamente em `res.setHeader('Content-Disposition', 'inline; filename="' + nome + '"')` derruba a requisição HTTP no Node.js ou gera nomes quebrados no navegador.
4. **Chaves inválidas no Cloudflare R2 / Disco:** Usar espaços, acentos, `#`, `%`, `?` ou `&` diretamente na chave física (`r2_key` / `file_path`) quebra URLs públicas e rotas de stream.
5. **Quebra de `onclick` / HTML no Frontend:** Nomes de arquivos reais frequentemente contêm apóstrofos (`'`), aspas (`"`), `&`, parênteses `()`, colchetes `[]` e `#`. Interpolá-los sem escape dentro de `title="..."` ou `onclick="excluir('${nome}')"` quebra o card ou trava o botão.

---

## Regras Obrigatórias de Implementação

### 1. Normalização UTF-8 Idempotente no Upload (Backend)
- Todo `multer` do sistema já recebe `defParamCharset: 'utf8'` + normalização automática via `instalarMulterUtf8Global()` (`backend/utils/filenames.js`), instalado no topo do `backend/server.js`.
- Ao ler nomes de arquivos no backend (`req.file.originalname`, `req.files`, `req.body.nome_arquivo`), **SEMPRE** usar `normalizarNomeArquivo(nome, fallback)` de `backend/utils/filenames.js`:
  ```js
  const { normalizarNomeArquivo, sanitizarNomeParaStorage, montarContentDisposition } = require('./utils/filenames');
  const originalName = normalizarNomeArquivo(req.file.originalname, 'documento.pdf');
  ```
- **PROIBIDO** usar `Buffer.from(str, 'latin1').toString('utf8')` diretamente sem validação idempotente.

### 2. Separação Obrigatória entre Chave Física (`r2_key`) e Nome de Exibição (`original_name`)
- **Chave física (`r2_key` / `file_name` em disco):** SEMPRE gerar apenas com caracteres ASCII seguros (`sanitizarNomeParaStorage(originalName)`), sem acentos, espaços ou símbolos especiais:
  ```js
  const safeFile = sanitizarNomeParaStorage(originalName, 'documento.pdf');
  const r2Key = `Modulo/${ano}/${Date.now()}_${safeFile}`;
  ```
- **Nome humano para exibição (`original_name` / `nome_arquivo`):** SEMPRE gravar em coluna própria no SQLite em UTF-8 limpo (`NFC`, caixa normal, sem forçar `.toUpperCase()`), preservando acentos (`ç`, `ã`, `é`, `õ`) para mostrar ao usuário na tela.

### 3. Header `Content-Disposition` Obrigatório no Padrão RFC 5987 (Visualizar / Baixar)
- Ao servir qualquer arquivo (`inline` ou `attachment`), **NUNCA** concatenar o nome cru em `filename="..."`.
- **SEMPRE** usar `montarContentDisposition(dispType, nomeOriginal, fallback)` de `backend/utils/filenames.js`, que gera simultaneamente o fallback ASCII e o `filename*=UTF-8''...`:
  ```js
  res.setHeader('Content-Disposition', montarContentDisposition('inline', row.original_name || row.file_name, 'documento.pdf'));
  ```

### 4. Exibição e Escapamento Seguro no Frontend (`frontend/filenames_utf8.js`)
- Ao exibir o nome de um arquivo anexado em cards, tabelas, tooltips ou históricos no frontend, **SEMPRE** passar por `window.normalizarNomeArquivoExibicao(nome)` e `window.escaparHtmlNomeArquivo(...)`:
  ```js
  const nomeLimpo = window.normalizarNomeArquivoExibicao(anexo.original_name || anexo.file_name, 'Documento.pdf');
  const nomeHtml  = window.escaparHtmlNomeArquivo(nomeLimpo);
  ```
- Ao passar o nome do arquivo para dentro de um atributo inline `onclick="minhaFuncao('${nomeJs}')"`, **SEMPRE** usar `window.escaparJsEmAtributoHtml(nomeLimpo)` (que protege tanto apóstrofos/barras do JS quanto aspas duplas/`&` do HTML).

### 5. Checklist Rápido Antes de `git push` em Telas com Anexos
- [ ] Testar mentalmente (ou via script Node) um arquivo chamado: `Convenção Coletiva (2026) - Aditivo #1 & Revisão "A" d'Ávila.pdf`
- [ ] Upload salva `original_name` com `ç`, `ã`, `á` corretos (sem `Ã§Ã£`)?
- [ ] `r2_key` gerada contém apenas ASCII limpo?
- [ ] Rota de visualização/download usa `montarContentDisposition(...)` sem risco de `ERR_INVALID_CHAR`?
- [ ] Renderização HTML e botões `onclick` usam `escaparHtmlNomeArquivo` e `escaparJsEmAtributoHtml`?
