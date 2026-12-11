---
trigger: always_on
---

# Formatação e Validação Obrigatória de CPF e CNPJ em Todo o Sistema (Regra Obrigatória)

Sempre que houver qualquer campo, listagem, modal de pesquisa, resumo, relatório, PDF ou documento que exiba, pesquise ou receba um **CPF** ou **CNPJ** em qualquer tela do sistema:

1. **Padrão Obrigatório de Formatação:**
   - **CPF (11 números / 14 caracteres formatados):** `xxx.xxx.xxx-xx` (ex.: `123.456.789-39`)
   - **CNPJ (14 números / 18 caracteres formatados):** `xx.xxx.xxx/xxxx-xx` (ex.: `12.345.678/0001-90`)

2. **Máscara Automática em Tempo Real nos Campos de Digitação:**
   - Todo `<input>` destinado ao preenchimento de CPF, CNPJ ou CPF/CNPJ **DEVE** aplicar máscara em tempo real (`oninput` / `paste`) via `window.aplicarMascaraCpfCnpjInput(input, modo)` ou atributo `data-mask-cpf-cnpj="ambos|cpf|cnpj"` (`frontend/cpf_cnpj_padrao.js`), limitando a no máximo **11 dígitos** (14 caracteres `xxx.xxx.xxx-xx`) em campos exclusivos de CPF e **14 dígitos** (18 caracteres `xx.xxx.xxx/xxxx-xx`) em campos de CNPJ ou mistos CPF/CNPJ.

3. **Obrigatoriedade da Quantidade Exata de Caracteres/Dígitos ao Salvar:**
   - **NUNCA** permitir salvar um CPF ou CNPJ com quantidade incompleta ou excedente de dígitos:
     - Campo de **CPF**: exigir exatamente **11 números** (`xxx.xxx.xxx-xx`).
     - Campo de **CNPJ**: exigir exatamente **14 números** (`xx.xxx.xxx/xxxx-xx`).
     - Campo misto **CPF / CNPJ**: exigir exatamente **11 números** (`xxx.xxx.xxx-xx`) **OU 14 números** (`xx.xxx.xxx/xxxx-xx`).
   - Validar sempre no **Frontend** (`window.validarCpfCnpjQuantidadeDigitos(valor, modo)`) **e** no **Backend** (`global.validarCpfCnpjPadraoServer(valor, modo)`), salvando o valor já formatado no banco de dados.

4. **Exibição Padronizada em Todas as Telas e Modais de Pesquisa:**
   - Em todas as tabelas, modais de pesquisa de clientes/propostas/contratos/OS, resumos, cards e impressões, sempre passar o valor por `window.formatarCpfCnpjPadrao(valor, '—')` no frontend e `global.formatarCpfCnpjPadraoServer(valor, '')` no backend, garantindo que mesmo cadastros legados apareçam sempre na formatação `xxx.xxx.xxx-xx` ou `xx.xxx.xxx/xxxx-xx`.
   - Em barras de busca/filtro por CPF/CNPJ, comparar sempre tanto o texto formatado quanto os dígitos limpos (`replace(/\D/g, '')`), permitindo pesquisar com ou sem pontuação.
