# Botões de Salvar / Anexar / Atualizar — Ícone Girando Enquanto Salva (Regra Obrigatória)

Sempre que criar ou alterar qualquer **botão de salvar, gravar, cadastrar, anexar documento ou atualizar registro** em qualquer tela ou modal do sistema (desktop ou APP mobile):

---

## Regras Obrigatórias

1. **Ícone girando visível do início ao fim do salvamento:**
   - Assim que o envio/upload/salvamento começar (`POST`, `PUT`, `PATCH`), o botão acionado **DEVE** exibir imediatamente um ícone girando (`<i class="ph-bold ph-circle-notch ph-spin"></i>`) acompanhado de texto de feedback (`Salvando...`, `Anexando...` ou `Analisando...`) e permanecer girando **até** a operação concluir (incluindo o recarregamento da lista/card na tela).
   - Ao terminar (ou cair em erro no `catch`), o botão **DEVE** ser restaurado ao estado original (`finally` / `catch`).

2. **Bloqueio contra duplo clique durante o salvamento:**
   - Enquanto estiver salvando, o botão deve ficar desabilitado (`disabled = true` / `pointer-events: none`) e preservar sua largura mínima (`minWidth`) para não pular no layout nem disparar envios duplicados.

3. **Atenção ao CSS de rotação (`display: inline-block`):**
   - Nunca colocar apenas `<i class="ph ph-spinner"></i>` sem `.ph-spin` (senão o ícone fica parado).
   - O CSS global de `frontend/btn_salvar_loading.js` garante `display: inline-block !important; animation: erpBtnSpin 0.85s linear infinite !important;` em `.ph-spin` (pois `<i>` com `display: inline` puro não rotaciona via `transform` em alguns contextos).

---

## Como Implementar no Frontend (`frontend/btn_salvar_loading.js`)

O sistema possui o utilitário global `frontend/btn_salvar_loading.js` carregado no `<head>` do `frontend/index.html`. Usar **sempre** os helpers abaixo:

### Opção 1 — Wrapper assíncrono automático (`executarComLoadingBotao`)
Ideal para funções `async` de botões `Salvar` / `Cadastrar`:
```js
await window.executarComLoadingBotao(btnSalvar, 'Salvando...', async () => {
    const res = await fetch('/api/meu-recurso', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao salvar');
    await recarregarLista();
});
```

### Opção 2 — Controle explícito (`ativarLoadingBotao` / `restaurarLoadingBotao`)
Ideal para botões de upload (`<label>...<input type="file"></label>`) ou fluxos em etapas (ex: `Analisando...` → modal → `Salvando...`), preservando `<input type="file">` internos sem destruí-los do DOM:
```js
const btn = input.closest('label') || btnTrigger;
try {
    window.ativarLoadingBotao(btn, 'Salvando...');
    const res = await fetch('/api/upload', { method: 'POST', headers: { 'Authorization': `Bearer ${token}` }, body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro no upload');
    await carregarDados();
    renderizarTela();
} catch (err) {
    window.restaurarLoadingBotao(btn);
    alert('Erro: ' + err.message);
}
```

### Proteção Global Automática (Fallback)
- Além do uso explícito obrigatório acima em toda tela nova/editada, `frontend/btn_salvar_loading.js` monitora cliques em botões de salvar (`Salvar`, `Gravar`, `Cadastrar`, `[data-btn-salvar="1"]`) que disparam requisições `POST`/`PUT`/`PATCH` no `window.fetch`, exibindo automaticamente o ícone girando até a resposta concluir.

---

## Checklist Antes do `git push`
- [ ] Todo botão de **Salvar**, **Anexar** ou **Atualizar** da tela passa `this` (ou possui `id` único) e chama `window.ativarLoadingBotao` / `window.executarComLoadingBotao`?
- [ ] Em caso de erro (`catch`) ou validação falha, o botão volta ao estado normal (`window.restaurarLoadingBotao`) sem ficar travado?
- [ ] Em uploads (`<label>` com `<input type="file">`), o spinner permanece girando durante todo o envio ao Cloudflare R2 até o card/tabela atualizar?
