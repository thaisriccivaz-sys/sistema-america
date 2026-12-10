---
trigger: always_on
---

# Nome de Usuário → Exibir Nome do Colaborador Vinculado (Máximo 15 Caracteres) (Regra Obrigatória)

Sempre que qualquer tela, modal, tabela de histórico, auditoria, barra superior ou campo informativo do sistema se referir ao **nome do usuário** (ex.: coluna *Usuário* no Histórico de Alterações e na Trilha de Auditoria, *Aberto por*, *Criado por*, *Registrado por*, nome exibido no topo do sistema ao lado do avatar, logs de versões, etc.):

1. **Sempre exibir o nome do Colaborador vinculado ao usuário:**
   - Nunca exibir o `username` / login técnico (ex.: `caroline.florencio`, `thais.ricci`).
   - Resolver sempre o identificador do usuário (`username`, `email`, `id` ou `nome`) para o `nome_completo` do **colaborador vinculado** na tabela `colaboradores` (usando `global.enriquecerListaUsuariosColaborador15` / `global.matchUsuarioComColaborador` no backend e `window.resolverNomeColaboradorDeUsuario(valor)` no frontend).
   - Manter sempre em caixa normal (`text-transform: none`).

2. **Limitar a exibição a 15 caracteres:**
   - Em todos os campos/colunas onde aparece o nome do usuário, limitar o texto exibido a **no máximo 15 caracteres** (`nomeColaborador.slice(0, 15)`), preservando o nome completo no atributo `title="..."` para consulta ao passar o mouse.
   - No frontend, utilizar sempre `window.formatarNomeUsuarioColaborador15(valor)` (texto puro até 15 caracteres) ou `window.montarHtmlNomeUsuarioColaborador15(valor)` (`<span title="Nome Completo">Nome até 15c</span>`), definidos em `frontend/app.js`.
