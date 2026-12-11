---
trigger: always_on
---

# Plural Dinâmico sem Parênteses — Proibido usar `(s)`, `(ns)`, `(es)` (Regra Obrigatória)

Sempre que criar ou editar qualquer texto, rótulo, badge, título, mensagem, contador, rodapé de tabela ou resumo em qualquer tela, modal, PDF ou e-mail do sistema:

1. **Proibido escrever plural com parênteses:**
   - **NUNCA** utilizar formas ambíguas com parênteses como `dia(s)`, `item(ns)`, `endereço(s)`, `proposta(s)`, `exibida(s)`, `registro(s)`, `pendência(s)`, `colaborador(es)`, `arquivo(s)`, `mês(es)`, `opção(ões)`, etc.

2. **Interpretar dinamicamente a quantidade para aplicar singular ou plural real:**
   - Sempre avaliar o número/quantidade real de elementos (`n === 1` vs `n > 1` / `n !== 1`) e exibir a palavra flexionada corretamente em português **sem parênteses**:
     - `n === 1` → singular (`1 dia`, `1 item`, `1 proposta exibida`, `ENDEREÇO DE INSTALAÇÃO`)
     - `n !== 1` → plural real (`30 dias`, `3 itens`, `5 propostas exibidas`, `ENDEREÇOS DE INSTALAÇÃO`, `2 meses`, `4 colaboradores`)
   - Quando um título de seção representar uma lista cuja quantidade é conhecida na renderização, flexionar o título conforme a quantidade (`lista.length > 1 ? 'ENDEREÇOS...' : 'ENDEREÇO...'`).
