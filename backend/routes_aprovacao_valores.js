/**
 * ============================================================================
 * MÓDULO BACKEND: COMERCIAL → APROVAÇÃO VALORES (Kanban + Comentários Proposta + Score CreditHub A/B)
 * Colunas do Kanban (4 colunas):
 *   1. Solicitação          (aguardando análise do Gestor Comercial)
 *   2. Aguardando Comercial (pergunta do Gestor OU Aprovado com Ajuste aguardando envio da proposta editada ao cliente)
 *   3. Aprovado             (Aprovado como solicitado OU Aprovado com ajuste após envio da proposta editada ao cliente)
 *   4. Reprovado            (Reprovado pelo Gestor OU Recusado pelo Cliente)
 * ============================================================================
 */
'use strict';

const credithubUtil = require('./utils/credithub');

module.exports = function registerAprovacaoValoresRoutes(app, db, authenticateToken, helpers = {}) {
  const resolverContextoUsuarioComercial = helpers.resolverContextoUsuarioComercial;

  const dbGet = (sql, params = []) => new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null)));
  });
  const dbAll = (sql, params = []) => new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(Array.isArray(rows) ? rows : [])));
  });
  const dbRun = (sql, params = []) => new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });

  const normStr = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const normUp = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  const limparIconeCli = (s) => String(s || '').replace(/^(?:💎|🥇|🥈|🥉|\s)+/u, '').trim();
  const agoraBrStr = () => new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19);

  // ── 1. Migrations: Tabela comercial_aprovacoes_valores + colunas em propostas + migração de permissão ──
  db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS comercial_aprovacoes_valores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      numero_aprovacao TEXT,
      proposta_id INTEGER NOT NULL,
      proposta_codigo TEXT DEFAULT '',
      origem_tela TEXT DEFAULT 'proposta',
      tipo_proposta TEXT DEFAULT '',
      cliente_nome TEXT DEFAULT '',
      cliente_cpf_cnpj TEXT DEFAULT '',
      cliente_grupo TEXT DEFAULT '',
      contato_nome TEXT DEFAULT '',
      coluna TEXT DEFAULT 'Solicitação',
      status_interno TEXT DEFAULT 'aguardando_gestor',
      aprovado_com_ajuste INTEGER DEFAULT 0,
      motivo_reprovacao_origem TEXT DEFAULT '',
      atendente_visualizou_resposta INTEGER DEFAULT 0,
      solicita_condicao_pagamento INTEGER DEFAULT 0,
      condicao_atual TEXT DEFAULT '',
      condicao_solicitada TEXT DEFAULT '',
      condicao_aprovada TEXT DEFAULT '',
      solicita_desconto INTEGER DEFAULT 0,
      escopo_desconto TEXT DEFAULT '',
      itens_solicitados_json TEXT DEFAULT '[]',
      subtotal_tabela_proposta REAL DEFAULT 0,
      desconto_total_tipo TEXT DEFAULT 'valor',
      desconto_total_solicitado_pct REAL DEFAULT 0,
      desconto_total_solicitado_rs REAL DEFAULT 0,
      valor_total_solicitado REAL DEFAULT 0,
      desconto_total_aprovado_pct REAL DEFAULT 0,
      desconto_total_aprovado_rs REAL DEFAULT 0,
      valor_total_aprovado REAL DEFAULT 0,
      solicita_frete_fob INTEGER DEFAULT 0,
      frete_fob_aprovado INTEGER DEFAULT 0,
      frete_fob_alvo_json TEXT DEFAULT '{}',
      ultimo_comentario TEXT DEFAULT '',
      resposta_gestor TEXT DEFAULT '',
      respondido_por TEXT DEFAULT '',
      respondido_em TEXT,
      criado_por TEXT DEFAULT '',
      criado_por_usuario_id INTEGER,
      criado_por_colaborador_id INTEGER,
      criado_por_foto_url TEXT DEFAULT '',
      historico_json TEXT DEFAULT '[]',
      sla_inicio_em TEXT,
      sla_inicio_ms INTEGER,
      criado_em TEXT,
      atualizado_em TEXT
    )`, (errT) => {
      if (errT) console.error('[APROVACAO_VALORES] Erro ao criar tabela:', errT.message);
    });

    db.run('CREATE INDEX IF NOT EXISTS idx_aprov_val_proposta_id ON comercial_aprovacoes_valores(proposta_id)', () => {});
    db.run('CREATE INDEX IF NOT EXISTS idx_aprov_val_coluna ON comercial_aprovacoes_valores(coluna)', () => {});

    db.run('ALTER TABLE propostas ADD COLUMN aprovacao_valores_id INTEGER', () => {});
    db.run('ALTER TABLE propostas ADD COLUMN numero_aprovacao_valores TEXT', () => {});
    db.run('ALTER TABLE propostas ADD COLUMN aprov_valores_json TEXT', () => {});
    db.run('ALTER TABLE comercial_aprovacoes_valores ADD COLUMN solicita_frete_fob INTEGER DEFAULT 0', () => {});
    db.run('ALTER TABLE comercial_aprovacoes_valores ADD COLUMN frete_fob_aprovado INTEGER DEFAULT 0', () => {});
    db.run('ALTER TABLE comercial_aprovacoes_valores ADD COLUMN frete_fob_alvo_json TEXT DEFAULT "{}"', () => {});

    // Migração automática de permissão: quem já tinha 'comercial-aprovacao' recebe 'comercial-aprovacao-logistica-solicitacao' sem perder acesso
    db.all("SELECT grupo_id, modulo, visualizar, alterar, incluir, excluir FROM permissoes_grupo WHERE pagina_id = 'comercial-aprovacao' AND visualizar = 1", [], (errP, rowsP) => {
      if (errP || !Array.isArray(rowsP) || !rowsP.length) return;
      rowsP.forEach(r => {
        db.get(
          "SELECT 1 AS ok FROM permissoes_grupo WHERE grupo_id = ? AND pagina_id IN ('comercial-aprovacao-logistica', 'comercial-aprovacao-logistica-solicitacao', 'comercial-aprovacao-logistica-aprovacao', 'comercial-aprovacao-valores', 'comercial-aprovacao-valores-usuario', 'comercial-aprovacao-valores-gestor') LIMIT 1",
          [r.grupo_id],
          (eChk, jaTem) => {
            if (eChk || jaTem) return;
            db.run(
              `INSERT INTO permissoes_grupo (grupo_id, modulo, pagina_id, pagina_nome, visualizar, alterar, incluir, excluir)
               VALUES (?, ?, 'comercial-aprovacao-logistica-solicitacao', 'Aprovação Logística (Solicitação)', ?, ?, ?, ?)`,
              [r.grupo_id, r.modulo || 'Comercial', r.visualizar ? 1 : 0, r.alterar ? 1 : 0, r.incluir ? 1 : 0, r.excluir ? 1 : 0],
              () => {}
            );
          }
        );
      });
    });

    // Migração da chave 'comercial-aprovacao-logistica' para 'comercial-aprovacao-logistica-solicitacao' / 'comercial-aprovacao-logistica-aprovacao'
    db.all(
      `SELECT pg.grupo_id, pg.modulo, pg.visualizar, pg.alterar, pg.incluir, pg.excluir, gp.nome AS grupo_nome
       FROM permissoes_grupo pg
       LEFT JOIN grupos_permissao gp ON gp.id = pg.grupo_id
       WHERE pg.pagina_id = 'comercial-aprovacao-logistica' AND pg.visualizar = 1`,
      [],
      (errPl, rowsPl) => {
        if (errPl || !Array.isArray(rowsPl) || !rowsPl.length) return;
        rowsPl.forEach(r => {
          db.get(
            "SELECT 1 AS ok FROM permissoes_grupo WHERE grupo_id = ? AND pagina_id IN ('comercial-aprovacao-logistica-solicitacao', 'comercial-aprovacao-logistica-aprovacao') LIMIT 1",
            [r.grupo_id],
            (eChkL, jaTemL) => {
              if (eChkL || jaTemL) return;
              db.all(
                "SELECT departamento FROM usuarios WHERE grupo_permissao_id = ? AND COALESCE(ativo, 1) = 1",
                [r.grupo_id],
                (eUs, uRowsGrp) => {
                  const deps = Array.isArray(uRowsGrp) ? uRowsGrp.map(u => normStr(u.departamento || '')) : [];
                  const gNormL = normStr(r.grupo_nome || '');
                  const todosLogistica = deps.length > 0
                    ? deps.every(d => d.includes('logistic')) && !deps.some(d => d.includes('comercial'))
                    : (gNormL.includes('logistic') && !gNormL.includes('comercial'));
                  const novaPagIdL = todosLogistica ? 'comercial-aprovacao-logistica-aprovacao' : 'comercial-aprovacao-logistica-solicitacao';
                  const novaPagNomeL = todosLogistica ? 'Aprovação Logística (Aprovação)' : 'Aprovação Logística (Solicitação)';
                  db.run(
                    `INSERT INTO permissoes_grupo (grupo_id, modulo, pagina_id, pagina_nome, visualizar, alterar, incluir, excluir)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [r.grupo_id, r.modulo || 'Comercial', novaPagIdL, novaPagNomeL, r.visualizar ? 1 : 0, r.alterar ? 1 : 0, r.incluir ? 1 : 0, r.excluir ? 1 : 0],
                    () => {}
                  );
                }
              );
            }
          );
        });
      }
    );

    // Migração da chave intermediária 'comercial-aprovacao-valores' para 'comercial-aprovacao-valores-usuario' / 'comercial-aprovacao-valores-gestor'
    db.all(
      `SELECT pg.grupo_id, pg.modulo, pg.visualizar, pg.alterar, pg.incluir, pg.excluir, gp.nome AS grupo_nome
       FROM permissoes_grupo pg
       LEFT JOIN grupos_permissao gp ON gp.id = pg.grupo_id
       WHERE pg.pagina_id = 'comercial-aprovacao-valores' AND pg.visualizar = 1`,
      [],
      (errPv, rowsPv) => {
        if (errPv || !Array.isArray(rowsPv) || !rowsPv.length) return;
        rowsPv.forEach(r => {
          db.get(
            "SELECT 1 AS ok FROM permissoes_grupo WHERE grupo_id = ? AND pagina_id IN ('comercial-aprovacao-valores-usuario', 'comercial-aprovacao-valores-gestor') LIMIT 1",
            [r.grupo_id],
            (eChk2, jaTem2) => {
              if (eChk2 || jaTem2) return;
              const gNorm = normStr(r.grupo_nome || '');
              const ehGrupoGestor = gNorm.includes('gestor') || gNorm.includes('diretor') || gNorm.includes('admin') || gNorm.includes('gerente');
              const novaPagId = ehGrupoGestor ? 'comercial-aprovacao-valores-gestor' : 'comercial-aprovacao-valores-usuario';
              const novaPagNome = ehGrupoGestor ? 'Aprovação de Valores (Gestor)' : 'Aprovação de Valores (Usuário)';
              db.run(
                `INSERT INTO permissoes_grupo (grupo_id, modulo, pagina_id, pagina_nome, visualizar, alterar, incluir, excluir)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [r.grupo_id, r.modulo || 'Comercial', novaPagId, novaPagNome, r.visualizar ? 1 : 0, r.alterar ? 1 : 0, r.incluir ? 1 : 0, r.excluir ? 1 : 0],
                () => {}
              );
            }
          );
        });
      }
    );
  });

  // ── 2. Regra de Condição Faturada x Antecipada (Score CreditHub A ou B) ──
  function condicaoExigeScoreABServer(condRaw) {
    const c = normUp(condRaw);
    if (!c) return false;
    const isAntecipadaOuSemCobranca = [
      'PIX 100% ANTECIPADO',
      'PIX 100% ADIANTADO',
      'PIX 50% RESERVA + 50% ANTES DA ENTREGA',
      'BOLETO ANTECIPADO',
      'BOLETO ADIANTADO',
      'REMESSA SEM COBRANCA',
      '50% NA FORMALIZACAO DO PEDIDO / 50% NA COLETA DO MATERIAL'
    ].includes(c);
    return !isAntecipadaOuSemCobranca;
  }
  global.condicaoExigeScoreABServer = condicaoExigeScoreABServer;

  async function gerarNumeroAprovacaoValores() {
    const rows = await dbAll('SELECT numero_aprovacao FROM comercial_aprovacoes_valores WHERE numero_aprovacao IS NOT NULL').catch(() => []);
    let maxNum = 0;
    rows.forEach(r => {
      const n = parseInt(String(r.numero_aprovacao || '').replace(/\D+/g, ''), 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    });
    return String(maxNum + 1).padStart(2, '0');
  }

  function obterCodigoExibicaoProposta(row) {
    if (!row) return '';
    if (String(row.origem_tela || '').trim().toLowerCase() === 'propostas') {
      const n = String(row.numero_propostas_tela || '').trim();
      if (n) return n.padStart(2, '0');
      return String(row.codigo || row.id || '').trim().replace(/^P-/i, '').padStart(2, '0');
    }
    return String(row.codigo || row.id || '').trim().padStart(2, '0');
  }

  async function resolverDadosClienteDaProposta(propRow) {
    if (!propRow) return { nome: '', cpf_cnpj: '', grupo: '' };
    const nomeLimpo = limparIconeCli(propRow.cliente_nome || '').toUpperCase();
    if (!nomeLimpo) return { nome: '', cpf_cnpj: '', grupo: '' };

    const cli = await dbGet(
      `SELECT id, nome_razao_social, nome_fantasia, cpf_cnpj, grupo_clientes
       FROM clientes
       WHERE UPPER(TRIM(nome_razao_social)) = UPPER(TRIM(?))
          OR UPPER(TRIM(nome_fantasia)) = UPPER(TRIM(?))
       ORDER BY id DESC LIMIT 1`,
      [nomeLimpo, nomeLimpo]
    ).catch(() => null);

    const doc = cli && cli.cpf_cnpj ? String(cli.cpf_cnpj).replace(/\D/g, '') : '';
    const fmtDoc = (typeof global.formatarCpfCnpjPadraoServer === 'function' && doc)
      ? global.formatarCpfCnpjPadraoServer(doc)
      : (cli && cli.cpf_cnpj ? String(cli.cpf_cnpj).trim() : '');
    return {
      id: cli ? cli.id : null,
      nome: nomeLimpo,
      cpf_cnpj: fmtDoc,
      cpf_cnpj_digits: doc,
      grupo: (cli && cli.grupo_clientes) ? String(cli.grupo_clientes).trim() : ''
    };
  }

  function resolverColabEUsuarioDeListas(identificadores, listaColabs, listaUsuarios, colabIdHint = null, userIdHint = null) {
    const normEsp = (s) => normStr(s).replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
    let uMatch = null;
    let colab = null;

    if (userIdHint) {
      uMatch = (listaUsuarios || []).find(u => Number(u.id) === Number(userIdHint)) || null;
    }
    if (colabIdHint) {
      colab = (listaColabs || []).find(c => Number(c.id) === Number(colabIdHint)) || null;
    }
    if (!colab && uMatch && uMatch.colaborador_id) {
      colab = (listaColabs || []).find(c => Number(c.id) === Number(uMatch.colaborador_id)) || null;
    }

    const candidatos = (Array.isArray(identificadores) ? identificadores : [identificadores])
      .map(v => String(v || '').trim())
      .filter(Boolean);

    for (const rawTrim of candidatos) {
      if (colab) break;
      const kNorm = normStr(rawTrim);
      const kEsp = normEsp(rawTrim);
      const partes = kEsp.split(' ').filter(w => w.length >= 2);

      if (!uMatch) {
        uMatch = (listaUsuarios || []).find(u =>
          normStr(u.username) === kNorm ||
          normEsp(u.username) === kEsp ||
          normEsp(u.nome) === kEsp ||
          (u.email && normStr(u.email) === kNorm)
        ) || null;
        if (uMatch && uMatch.colaborador_id) {
          colab = (listaColabs || []).find(c => Number(c.id) === Number(uMatch.colaborador_id)) || null;
        }
        if (!colab && uMatch && uMatch.email) {
          const emU = normStr(uMatch.email);
          colab = (listaColabs || []).find(c => normStr(c.email_corporativo) === emU || normStr(c.email) === emU) || null;
        }
      }

      if (!colab) {
        colab = (listaColabs || []).find(c =>
          normEsp(c.nome_completo) === kEsp ||
          (c.email_corporativo && normStr(c.email_corporativo) === kNorm) ||
          (c.email && normStr(c.email) === kNorm)
        ) || null;
      }
      if (!colab && partes.length >= 2) {
        colab = (listaColabs || []).find(c => {
          const pCol = normEsp(c.nome_completo).split(' ').filter(w => w.length >= 2);
          return partes.every(w => pCol.includes(w));
        }) || null;
      }
      if (!colab && kEsp) {
        colab = (listaColabs || []).find(c => {
          const nC = normEsp(c.nome_completo);
          return nC && (nC.startsWith(kEsp) || kEsp.startsWith(nC) || nC.includes(kEsp));
        }) || null;
      }
    }

    if (colab && !uMatch) {
      uMatch = (listaUsuarios || []).find(u =>
        (u.colaborador_id && Number(u.colaborador_id) === Number(colab.id)) ||
        normEsp(u.nome) === normEsp(colab.nome_completo)
      ) || null;
    }

    const temFoto = Boolean(colab && ((colab.foto_base64 && String(colab.foto_base64).trim().length > 20) || (colab.foto_path && String(colab.foto_path).trim())));
    const fotoUrl = (colab && colab.id && temFoto) ? `/api/colaboradores/foto/${colab.id}` : '';
    const nomeFinal = (colab && colab.nome_completo)
      ? String(colab.nome_completo).trim()
      : ((uMatch && uMatch.nome && !String(uMatch.nome).includes('.'))
        ? String(uMatch.nome).trim()
        : (candidatos[0] || 'Comercial'));

    return {
      nome: nomeFinal,
      usuario_id: uMatch ? Number(uMatch.id) : (userIdHint ? Number(userIdHint) : null),
      colaborador_id: colab ? Number(colab.id) : (colabIdHint ? Number(colabIdHint) : null),
      foto_url: fotoUrl
    };
  }

  async function resolverAtendenteProposta(propRow, ctxFallback = null) {
    const listaColabs = await dbAll('/* INCLUIR_SERVICO */ SELECT id, nome_completo, email, email_corporativo, foto_base64, foto_path FROM colaboradores').catch(() => []);
    const listaUsuarios = await dbAll('SELECT id, username, nome, email, colaborador_id FROM usuarios').catch(() => []);
    const atendenteProp = String(propRow?.atendente || '').trim();
    const criadoPorProp = String(propRow?.criado_por || '').trim();
    const mesmoAutorCtx = Boolean(
      ctxFallback &&
      (!atendenteProp || normStr(ctxFallback.nome_colaborador || '').includes(normStr(atendenteProp)) || normStr(atendenteProp).includes(normStr(ctxFallback.nome_colaborador || '')))
    );
    return resolverColabEUsuarioDeListas(
      [atendenteProp, criadoPorProp, ctxFallback?.nome_colaborador],
      listaColabs,
      listaUsuarios,
      mesmoAutorCtx ? (ctxFallback?.colaborador_id || null) : null,
      mesmoAutorCtx ? (ctxFallback?.usuario_id || null) : null
    );
  }

  async function usuarioTemPermissaoGestorAprovacaoValores(reqUser, ctxComercial = null) {
    const ctx = ctxComercial || (resolverContextoUsuarioComercial ? await resolverContextoUsuarioComercial(reqUser).catch(() => ({})) : {});
    if (ctx.simulando_usuario_normal) return false;
    if (ctx.is_thais || ctx.is_gestor_comercial) return true;
    const uid = Number(ctx.usuario_id || reqUser?.id || 0);
    if (!uid) return false;
    const rowPerm = await dbGet(
      `SELECT pg.visualizar
       FROM usuarios u
       JOIN permissoes_grupo pg ON pg.grupo_id = u.grupo_permissao_id
       WHERE u.id = ? AND pg.pagina_id = 'comercial-aprovacao-valores-gestor' AND pg.visualizar = 1
       LIMIT 1`,
      [uid]
    ).catch(() => null);
    return Boolean(rowPerm);
  }

  async function usuarioTemPermissaoAprovacaoLogistica(reqUser, ctxComercial = null) {
    const ctx = ctxComercial || (resolverContextoUsuarioComercial ? await resolverContextoUsuarioComercial(reqUser).catch(() => ({})) : {});
    if (ctx.simulando_usuario_normal) return false;
    if (ctx.is_thais) return true;
    const uid = Number(ctx.usuario_id || reqUser?.id || 0);
    if (!uid) return false;
    const rowPerm = await dbGet(
      `SELECT pg.visualizar
       FROM usuarios u
       JOIN permissoes_grupo pg ON pg.grupo_id = u.grupo_permissao_id
       WHERE u.id = ? AND pg.pagina_id = 'comercial-aprovacao-logistica-aprovacao' AND pg.visualizar = 1
       LIMIT 1`,
      [uid]
    ).catch(() => null);
    return Boolean(rowPerm);
  }

  function obterQtdDiariasItemServer(it, tipoProposta) {
    const t = normUp(tipoProposta).replace(/^PROPOSTA\s+/, '');
    if (t !== 'EVENTO') return 1;
    if (!it || !Array.isArray(it.dias_evento) || it.dias_evento.length === 0) return 1;
    return Math.max(1, it.dias_evento.length);
  }

  function parseJsonSafe(raw, fallback) {
    if (raw === null || raw === undefined) return fallback;
    if (typeof raw === 'object') return raw;
    try {
      const p = JSON.parse(String(raw));
      return p !== null && p !== undefined ? p : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function calcularSubtotalTabelaPropostaServer(propRow) {
    const tipoUp = normUp(propRow?.tipo || '').replace(/^PROPOSTA\s+/, '');
    const ehObra = tipoUp.includes('OBRA');
    const prods = parseJsonSafe(propRow?.itens, []);
    const servs = parseJsonSafe(propRow?.itens_servicos, []);
    let soma = 0;

    (Array.isArray(prods) ? prods : []).forEach(p => {
      if (!p || p._substituido_por_aditivo) return;
      const qtd = Math.max(1, parseInt(p.quantidade ?? p.qtde ?? 1, 10) || 1);
      const vBase = Number(p.valor_base ?? p.valor ?? p.valor_unitario ?? 0) || 0;
      const multDias = obterQtdDiariasItemServer(p, propRow?.tipo);
      soma += (vBase * qtd * multDias);
    });

    if (!ehObra) {
      (Array.isArray(servs) ? servs : []).forEach(s => {
        if (!s || s._substituido_por_aditivo || s.frete_fob) return;
        const qtd = Math.max(1, parseInt(s.quantidade ?? s.qtde ?? 1, 10) || 1);
        const vBase = Number(s.valor_base ?? s.valor ?? s.valor_unitario ?? (Number(s.valor_total || 0) / qtd) ?? 0) || 0;
        soma += (vBase * qtd);
      });
    }

    if (soma <= 0 && Number(propRow?.valor_total) > 0) {
      soma = Number(propRow.valor_total);
    }
    return Number(soma.toFixed(2));
  }

  async function inserirComentarioSincronizadoProposta(propostaId, ctxAutor, texto, parentId = null) {
    const txt = String(texto || '').trim();
    if (!txt || !propostaId) return null;
    const agora = agoraBrStr();
    const ins = await dbRun(
      `INSERT INTO comercial_contratos_comentarios (
        proposta_id, parent_id, usuario_id, usuario_username, colaborador_id,
        autor_nome, autor_departamento, autor_foto_url, comentario, anexos_json, criado_em
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?)`,
      [
        Number(propostaId),
        parentId ? Number(parentId) : null,
        ctxAutor?.usuario_id || null,
        ctxAutor?.username || '',
        ctxAutor?.colaborador_id || null,
        ctxAutor?.nome_colaborador || 'Gestor Comercial',
        ctxAutor?.departamento || 'Comercial',
        ctxAutor?.foto_url || '',
        txt,
        agora
      ]
    );
    return ins ? ins.lastID : null;
  }

  function servicoPermiteFreteFobServer(nomeServico, codigoServico) {
    const s = normStr(nomeServico || '');
    const c = normStr(codigoServico || '');
    const comb = `${s} ${c}`.trim();
    if (/\b(des)?montag/.test(comb)) return false;
    if (!/(des)?mobilizac/.test(comb)) return false;
    return /z[cva]\s*$/i.test(s) || /z[cva]\s*$/i.test(c);
  }

  // ── 3. Aplica automaticamente na Proposta os Valores/Descontos, Condição e/ou Frete FOB aprovados pelo Gestor ──
  async function aplicarValoresECondicaoNaProposta({
    propRow,
    aprvRow,
    condicaoFinalAprovada,
    escopoDesconto,
    itensAprovados,
    descontoTotalTipo,
    descontoTotalPct,
    descontoTotalRs,
    aprovarFreteFob,
    freteFobAlvo,
    comAjuste,
    autorNome
  }) {
    const pid = Number(propRow.id);
    const agora = agoraBrStr();
    const tipoUp = normUp(propRow.tipo || '').replace(/^PROPOSTA\s+/, '');
    const ehObra = tipoUp.includes('OBRA');
    const prods = parseJsonSafe(propRow.itens, []);
    const servs = parseJsonSafe(propRow.itens_servicos, []);
    const listaProds = Array.isArray(prods) ? prods : [];
    const listaServs = Array.isArray(servs) ? servs : [];

    // Caso houvesse desconto especial anterior, restaura valores base antes de aplicar o novo desconto aprovado
    const restaurarBase = (arr, isServico = false) => {
      arr.forEach(it => {
        if (!it || it._substituido_por_aditivo) return;
        const qtd = Math.max(1, parseInt(it.quantidade ?? it.qtde ?? 1, 10) || 1);
        const vAtual = Number(it.valor ?? it.valor_unitario ?? (isServico ? (Number(it.valor_total || 0) / qtd) : 0)) || 0;
        if (!(Number(it.valor_base) > 0)) {
          if (it.desconto_tipo === 'pct' && Number(it.desconto_pct) > 0 && Number(it.desconto_pct) < 100) {
            it.valor_base = Number((vAtual / (1 - Number(it.desconto_pct) / 100)).toFixed(4));
          } else if (Number(it.desconto_rs) > 0) {
            it.valor_base = Number((((vAtual * qtd) + Number(it.desconto_rs)) / qtd).toFixed(4));
          } else {
            it.valor_base = vAtual;
          }
        }
        if (it._aprovado_valores) {
          const vb = Number(it.valor_base) || vAtual;
          it.valor = vb;
          it.valor_unitario = vb;
          it.desconto_tipo = '';
          it.desconto_pct = 0;
          it.desconto_rs = 0;
          it.valor_total = Number((vb * qtd).toFixed(2));
          delete it._aprovado_valores;
          delete it._aprovado_valores_escopo;
          delete it._aprovado_valores_id;
        }
      });
    };

    let novoDescPctHeader = Number(propRow.desconto_percent || 0);
    let novoDescRsHeader = Number(propRow.desconto_reais || 0);

    if (escopoDesconto === 'itens' && Array.isArray(itensAprovados) && itensAprovados.length > 0) {
      restaurarBase(listaProds, false);
      restaurarBase(listaServs, true);
      novoDescPctHeader = 0;
      novoDescRsHeader = 0;

      itensAprovados.forEach(ia => {
        if (!ia) return;
        const ehServ = String(ia.tipo_item || '').toLowerCase() === 'servico';
        const alvoArr = ehServ ? listaServs : listaProds;
        let itemAlvo = null;
        const idxCand = Number(ia.index);
        if (Number.isInteger(idxCand) && idxCand >= 0 && alvoArr[idxCand]) {
          itemAlvo = alvoArr[idxCand];
        } else {
          itemAlvo = alvoArr.find(x =>
            x &&
            ((ia.codigo && String(x.codigo || '').trim() === String(ia.codigo).trim()) ||
              normUp(x.produto || x.servico || x.descricao || x.nome) === normUp(ia.nome))
          ) || null;
        }
        if (!itemAlvo || itemAlvo._substituido_por_aditivo) return;

        const qtd = Math.max(1, parseInt(itemAlvo.quantidade ?? itemAlvo.qtde ?? 1, 10) || 1);
        const vBase = Number(itemAlvo.valor_base ?? ia.valor_tabela_unit ?? itemAlvo.valor ?? itemAlvo.valor_unitario ?? 0) || 0;
        itemAlvo.valor_base = vBase;

        let unitAprv = Number(ia.valor_aprovado_unit);
        if (isNaN(unitAprv) || unitAprv < 0) unitAprv = vBase;

        const subTab = vBase * qtd;
        const subAprv = Number((unitAprv * qtd).toFixed(2));
        const descRsLinha = Math.max(0, Number((subTab - subAprv).toFixed(2)));
        const descPctLinha = subTab > 0 ? Math.max(0, Number(((descRsLinha / subTab) * 100).toFixed(4))) : 0;

        itemAlvo.valor = Number(unitAprv.toFixed(4));
        itemAlvo.valor_unitario = Number(unitAprv.toFixed(4));
        itemAlvo.valor_total = subAprv;
        if (descRsLinha > 0.004) {
          itemAlvo.desconto_tipo = ia.desconto_tipo === 'pct' ? 'pct' : 'valor';
          itemAlvo.desconto_rs = descRsLinha;
          itemAlvo.desconto_pct = Number(descPctLinha.toFixed(2));
        } else {
          itemAlvo.desconto_tipo = '';
          itemAlvo.desconto_rs = 0;
          itemAlvo.desconto_pct = 0;
        }
        itemAlvo._aprovado_valores = true;
        itemAlvo._aprovado_valores_escopo = 'itens';
        itemAlvo._aprovado_valores_id = Number(aprvRow.id);
        itemAlvo._aprovado_qtd_min = qtd;
        itemAlvo._aprovado_diarias_min = ehServ ? 1 : obterQtdDiariasItemServer(itemAlvo, propRow.tipo);
        itemAlvo._liberado_senha_gestor = true;
      });
    } else if (escopoDesconto === 'total') {
      restaurarBase(listaProds, false);
      restaurarBase(listaServs, true);

      // Coleta linhas elegíveis que compõem o valor total da proposta
      const linhasElegiveis = [];
      let somaBaseTotal = 0;
      listaProds.forEach((p, idx) => {
        if (!p || p._substituido_por_aditivo) return;
        const qtd = Math.max(1, parseInt(p.quantidade ?? p.qtde ?? 1, 10) || 1);
        const vBase = Number(p.valor_base ?? p.valor ?? p.valor_unitario ?? 0) || 0;
        p.valor_base = vBase;
        const multDias = obterQtdDiariasItemServer(p, propRow.tipo);
        const subLinha = vBase * qtd * multDias;
        if (subLinha > 0) {
          somaBaseTotal += subLinha;
          linhasElegiveis.push({ ref: p, ehServ: false, idx, qtd, multDias, vBase, subLinha });
        }
      });
      if (!ehObra) {
        listaServs.forEach((s, idx) => {
          if (!s || s._substituido_por_aditivo || s.frete_fob) return;
          const qtd = Math.max(1, parseInt(s.quantidade ?? s.qtde ?? 1, 10) || 1);
          const vBase = Number(s.valor_base ?? s.valor ?? s.valor_unitario ?? (Number(s.valor_total || 0) / qtd) ?? 0) || 0;
          s.valor_base = vBase;
          const subLinha = vBase * qtd;
          if (subLinha > 0) {
            somaBaseTotal += subLinha;
            linhasElegiveis.push({ ref: s, ehServ: true, idx, qtd, multDias: 1, vBase, subLinha });
          }
        });
      }

      let descTotalRsFinal = 0;
      let descTotalPctFinal = 0;
      if (descontoTotalTipo === 'pct' && Number(descontoTotalPct) > 0) {
        descTotalPctFinal = Math.min(100, Math.max(0, Number(descontoTotalPct)));
        descTotalRsFinal = Number(((somaBaseTotal * descTotalPctFinal) / 100).toFixed(2));
      } else {
        descTotalRsFinal = Math.min(somaBaseTotal, Math.max(0, Number(descontoTotalRs) || 0));
        descTotalPctFinal = somaBaseTotal > 0 ? Number(((descTotalRsFinal / somaBaseTotal) * 100).toFixed(2)) : 0;
      }

      novoDescPctHeader = descTotalPctFinal;
      novoDescRsHeader = descTotalRsFinal;

      if (linhasElegiveis.length > 0 && somaBaseTotal > 0 && descTotalRsFinal > 0) {
        let descRestante = descTotalRsFinal;
        linhasElegiveis.forEach((ln, iLn) => {
          const ehUltima = iLn === linhasElegiveis.length - 1;
          const descNoTotalLinha = ehUltima
            ? Math.max(0, Number(descRestante.toFixed(2)))
            : Number(((descTotalRsFinal * ln.subLinha) / somaBaseTotal).toFixed(2));
          descRestante = Number((descRestante - descNoTotalLinha).toFixed(2));

          const novoTotalComDias = Math.max(0, Number((ln.subLinha - descNoTotalLinha).toFixed(2)));
          const novoPorDia = Number((novoTotalComDias / ln.multDias).toFixed(2));
          const novoUnit = Number((novoPorDia / ln.qtd).toFixed(4));
          const descPorDiaRs = Math.max(0, Number(((ln.vBase * ln.qtd) - novoPorDia).toFixed(2)));
          const descPctItem = (ln.vBase * ln.qtd) > 0 ? Number(((descPorDiaRs / (ln.vBase * ln.qtd)) * 100).toFixed(2)) : 0;

          ln.ref.valor = novoUnit;
          ln.ref.valor_unitario = novoUnit;
          ln.ref.valor_total = novoPorDia;
          ln.ref.desconto_tipo = descontoTotalTipo === 'pct' ? 'pct' : 'valor';
          ln.ref.desconto_rs = descPorDiaRs;
          ln.ref.desconto_pct = descPctItem;
          ln.ref._aprovado_valores = true;
          ln.ref._aprovado_valores_escopo = 'total';
          ln.ref._aprovado_valores_id = Number(aprvRow.id);
          ln.ref._aprovado_qtd_min = ln.qtd;
          ln.ref._aprovado_diarias_min = ln.multDias;
          ln.ref._liberado_senha_gestor = true;
        });
      }
    }

    // Aplicar liberação de Frete FOB nos serviços elegíveis e/ou no tipo_frete
    let novoServFreteFob = Number(propRow.servico_frete_fob || 0) ? 1 : 0;
    let novoTipoFrete = String(propRow.tipo_frete || '').trim();
    const alvoFobObj = (freteFobAlvo && typeof freteFobAlvo === 'object') ? freteFobAlvo : {};
    if (aprovarFreteFob) {
      const indicesAlvo = Array.isArray(alvoFobObj.servicos_indices)
        ? alvoFobObj.servicos_indices.map(n => Number(n)).filter(n => Number.isInteger(n) && n >= 0)
        : [];
      let marcouAlgumServFob = false;
      listaServs.forEach((s, idx) => {
        if (!s || s._substituido_por_aditivo) return;
        const nomeS = String(s.servico || s.descricao || s.nome || '').trim();
        if (!servicoPermiteFreteFobServer(nomeS, s.codigo)) return;
        if (indicesAlvo.length === 0 || indicesAlvo.includes(idx)) {
          if (!(Number(s.valor_base) > 0)) {
            s.valor_base = Number(s.valor ?? s.valor_unitario ?? s.valor_total ?? 0) || 0;
          }
          s.frete_fob = true;
          s.cortesia = false;
          s.valor = 0;
          s.valor_unitario = 0;
          s.valor_total = 0;
          s.desconto_tipo = '';
          s.desconto_pct = 0;
          s.desconto_rs = 0;
          s._fob_aprovado_valores = true;
          marcouAlgumServFob = true;
        }
      });
      if (!marcouAlgumServFob && alvoFobObj.servico_rascunho && alvoFobObj.servico_rascunho.nome) {
        const sr = alvoFobObj.servico_rascunho;
        if (servicoPermiteFreteFobServer(sr.nome, sr.codigo)) {
          listaServs.push({
            codigo: String(sr.codigo || '—'),
            servico: String(sr.nome).trim(),
            descricao: String(sr.nome).trim(),
            observacao: String(sr.observacao || '').trim(),
            quantidade: 1,
            frete_fob: true,
            cortesia: false,
            valor_base: Number(sr.valor_base || 0) || 0,
            tem_valor_tabela: Number(sr.valor_base || 0) > 0,
            desconto_tipo: '',
            desconto_pct: 0,
            desconto_rs: 0,
            valor: 0,
            valor_unitario: 0,
            valor_total: 0,
            _fob_aprovado_valores: true
          });
          marcouAlgumServFob = true;
        }
      }
      if (marcouAlgumServFob || ehObra) {
        novoServFreteFob = 1;
      }
      if (alvoFobObj.usar_tipo_frete || tipoUp.includes('VENDA') || normUp(novoTipoFrete) === 'FOB') {
        novoTipoFrete = 'FOB';
      }
    }

    // Recalcular valor_total final exato da proposta
    let novoValorTotal = 0;
    listaProds.forEach(p => {
      if (!p || p._substituido_por_aditivo) return;
      const qtd = Math.max(1, parseInt(p.quantidade ?? p.qtde ?? 1, 10) || 1);
      const vu = Number(p.valor ?? p.valor_unitario ?? 0) || 0;
      const porDia = (p.valor_total !== undefined && !isNaN(Number(p.valor_total))) ? Number(p.valor_total) : (qtd * vu);
      const multDias = obterQtdDiariasItemServer(p, propRow.tipo);
      novoValorTotal += (porDia * multDias);
    });
    if (!ehObra) {
      listaServs.forEach(s => {
        if (!s || s._substituido_por_aditivo || s.frete_fob) return;
        novoValorTotal += (Number(s.valor_total ?? s.valor ?? s.valor_unitario ?? 0) || 0);
      });
    }
    if (novoValorTotal <= 0 && listaProds.length === 0 && listaServs.length === 0) {
      const baseSemItens = Number(propRow.valor_total || 0);
      novoValorTotal = escopoDesconto === 'total'
        ? Math.max(0, baseSemItens - (Number(novoDescRsHeader) || 0))
        : baseSemItens;
    }
    novoValorTotal = Number(novoValorTotal.toFixed(2));

    const condFinal = condicaoFinalAprovada ? String(condicaoFinalAprovada).trim() : String(propRow.condicao_pagamento || '').trim();

    // Se a proposta estava como "Proposta Enviada", volta automaticamente para "Em Elaboração"
    // revogando o link antigo, MAS preservando 100% a Aprovação Logística (aprov_entrega_status / aprov_entrega_liberada)!
    const faseAtualNorm = normUp(propRow.fase_negociacao || 'Em Elaboração');
    const estavaEnviada = ['PROPOSTA ENVIADA', 'ENVIADA', 'PROPOSTA ENVIADA PARA ASSINATURA', 'ENVIADO PARA ASSINATURA'].includes(faseAtualNorm);
    const novaFase = estavaEnviada ? 'Em Elaboração' : (propRow.fase_negociacao || 'Em Elaboração');
    const revogarToken = estavaEnviada && propRow.token_publico ? 1 : Number(propRow.token_publico_revogado || 0);

    // Monta snapshot baseline para detectar reduções futuras de quantidade/diárias/remoção de itens
    const baselineItens = [
      ...listaProds.filter(p => p && !p._substituido_por_aditivo).map((p, idx) => ({
        tipo_item: 'produto',
        index: idx,
        codigo: String(p.codigo || '').trim(),
        nome: String(p.produto || p.descricao || p.nome || '').trim(),
        quantidade: Math.max(1, parseInt(p.quantidade ?? p.qtde ?? 1, 10) || 1),
        diarias: obterQtdDiariasItemServer(p, propRow.tipo),
        valor_base: Number(p.valor_base ?? p.valor ?? 0) || 0,
        valor_aprovado_unit: Number(p.valor ?? p.valor_unitario ?? 0) || 0
      })),
      ...listaServs.filter(s => s && !s._substituido_por_aditivo).map((s, idx) => ({
        tipo_item: 'servico',
        index: idx,
        codigo: String(s.codigo || '').trim(),
        nome: String(s.servico || s.produto || s.descricao || s.nome || '').trim(),
        quantidade: Math.max(1, parseInt(s.quantidade ?? s.qtde ?? 1, 10) || 1),
        diarias: 1,
        valor_base: Number(s.valor_base ?? s.valor ?? 0) || 0,
        valor_aprovado_unit: Number(s.valor ?? s.valor_unitario ?? 0) || 0
      }))
    ];

    const prevMetaProp = parseJsonSafe(propRow.aprov_valores_json, {}) || {};
    const freteFobLiberadoMeta = Boolean(aprovarFreteFob || prevMetaProp.frete_fob_aprovado);

    const aprovValoresMeta = {
      aprovacao_id: Number(aprvRow.id),
      numero_aprovacao: String(aprvRow.numero_aprovacao || aprvRow.id).padStart(2, '0'),
      aprovado_em: agora,
      aprovado_por: autorNome,
      com_ajuste: Boolean(comAjuste),
      condicao_aprovada: condFinal,
      solicita_desconto: Boolean(escopoDesconto === 'itens' || escopoDesconto === 'total'),
      escopo_desconto: escopoDesconto || '',
      desconto_total_aprovado_pct: Number(novoDescPctHeader || 0),
      desconto_total_aprovado_rs: Number(novoDescRsHeader || 0),
      valor_total_aprovado: novoValorTotal,
      frete_fob_aprovado: freteFobLiberadoMeta,
      baseline_itens: baselineItens
    };

    await dbRun(
      `UPDATE propostas SET
        condicao_pagamento = ?,
        itens = ?,
        itens_servicos = ?,
        servico_frete_fob = ?,
        tipo_frete = ?,
        desconto_percent = ?,
        desconto_reais = ?,
        valor_total = ?,
        fase_negociacao = ?,
        token_publico_revogado = ?,
        aprovacao_valores_id = ?,
        numero_aprovacao_valores = ?,
        aprov_valores_json = ?,
        atualizado_em = ?
       WHERE id = ?`,
      [
        condFinal,
        JSON.stringify(listaProds),
        JSON.stringify(listaServs),
        novoServFreteFob,
        novoTipoFrete,
        Number(novoDescPctHeader || 0),
        Number(novoDescRsHeader || 0),
        novoValorTotal,
        novaFase,
        revogarToken,
        Number(aprvRow.id),
        String(aprvRow.numero_aprovacao || aprvRow.id).padStart(2, '0'),
        JSON.stringify(aprovValoresMeta),
        agora,
        pid
      ]
    );

    // Registrar auditoria da proposta
    const detalhesAudit = [];
    if (condicaoFinalAprovada && normUp(condicaoFinalAprovada) !== normUp(propRow.condicao_pagamento)) {
      detalhesAudit.push(`Condição: ${propRow.condicao_pagamento || '—'} → ${condFinal}`);
    }
    if (aprovarFreteFob) {
      detalhesAudit.push('Frete FOB: Liberado pelo Gestor');
    }
    if (Number(propRow.valor_total || 0) !== novoValorTotal) {
      detalhesAudit.push(`Valor Total: R$ ${Number(propRow.valor_total || 0).toFixed(2)} → R$ ${novoValorTotal.toFixed(2)}`);
    }
    if (estavaEnviada) {
      detalhesAudit.push('Situação retornada automaticamente para Em Elaboração (Aprovação Logística preservada)');
    }
    await dbRun(
      `INSERT INTO auditoria (usuario, programa, campo, conteudo_anterior, conteudo_atual, registro_id)
       VALUES (?, 'Proposta', ?, ?, ?, ?)`,
      [
        autorNome,
        comAjuste ? 'Aprovação de Valores (Com Ajuste do Gestor)' : 'Aprovação de Valores (Aprovado)',
        `Condição: ${propRow.condicao_pagamento || '—'} | Total: R$ ${Number(propRow.valor_total || 0).toFixed(2)}`,
        detalhesAudit.join(' | ') || `Aprovação Val. Nº ${aprvRow.numero_aprovacao} aplicada`,
        pid
      ]
    ).catch(() => {});

    return {
      condicao_pagamento: condFinal,
      valor_total: novoValorTotal,
      fase_negociacao: novaFase,
      voltou_em_elaboracao: estavaEnviada,
      aprov_valores_json: aprovValoresMeta
    };
  }

  // ── 4. Hook global: Criar / Atualizar Solicitação de Aprovação Valores via Comentários da Proposta ──
  global.registrarOuAtualizarAprovacaoValoresPorComentario = async function registrarOuAtualizarAprovacaoValoresPorComentario(propostaId, reqUser, payload = {}) {
    const pid = Number(propostaId);
    if (!pid) return null;

    const propRow = await dbGet('SELECT * FROM propostas WHERE id = ?', [pid]);
    if (!propRow) return null;

    // Se já é um contrato ativo sendo comentado na tela de Contratos (sem flag explícita de proposta), não cria card em Aprovação Valores
    if (payload.origem_comentario === 'contrato') return null;

    const ctx = resolverContextoUsuarioComercial
      ? await resolverContextoUsuarioComercial(reqUser)
      : { usuario_id: reqUser?.id || null, username: reqUser?.username || '', nome_colaborador: reqUser?.nome || reqUser?.username || 'Comercial', departamento: 'Comercial', is_gestor_comercial: false };

    const agora = agoraBrStr();
    const agoraMs = Date.now();
    const codProp = obterCodigoExibicaoProposta(propRow);
    const origemTela = String(propRow.origem_tela || '').trim().toLowerCase() === 'propostas' ? 'propostas' : 'proposta';
    const cliInfo = await resolverDadosClienteDaProposta(propRow);
    const atendInfo = await resolverAtendenteProposta(propRow, ctx);

    const solicitaCond = Boolean(payload.solicita_condicao_pagamento && String(payload.condicao_solicitada || '').trim());
    const condSolic = solicitaCond ? String(payload.condicao_solicitada || '').trim() : '';
    const condAtual = String(propRow.condicao_pagamento || '').trim();

    const solicitaDesc = Boolean(payload.solicita_desconto && (payload.escopo_desconto === 'itens' || payload.escopo_desconto === 'total'));
    const escopoDesc = solicitaDesc ? String(payload.escopo_desconto).trim() : '';
    const itensSolic = (solicitaDesc && escopoDesc === 'itens' && Array.isArray(payload.itens_solicitados))
      ? payload.itens_solicitados
      : [];

    const subtotalTab = Number(payload.subtotal_tabela_proposta) > 0
      ? Number(payload.subtotal_tabela_proposta)
      : calcularSubtotalTabelaPropostaServer(propRow);

    const descTotTipo = payload.desconto_total_tipo === 'pct' ? 'pct' : 'valor';
    const descTotPct = solicitaDesc && escopoDesc === 'total' ? (Number(payload.desconto_total_solicitado_pct) || 0) : 0;
    const descTotRs = solicitaDesc && escopoDesc === 'total' ? (Number(payload.desconto_total_solicitado_rs) || 0) : 0;
    let valTotSolic = subtotalTab;
    if (solicitaDesc && escopoDesc === 'total') {
      valTotSolic = Math.max(0, Number((subtotalTab - descTotRs).toFixed(2)));
    } else if (solicitaDesc && escopoDesc === 'itens' && itensSolic.length > 0) {
      const economiaItens = itensSolic.reduce((acc, it) => {
        const subT = Number(it.subtotal_tabela || 0);
        const subS = Number(it.subtotal_solicitado ?? subT);
        return acc + Math.max(0, subT - subS);
      }, 0);
      valTotSolic = Math.max(0, Number((subtotalTab - economiaItens).toFixed(2)));
    }

    const solicitaFreteFob = Boolean(payload.solicita_frete_fob);
    const freteFobAlvoJson = solicitaFreteFob && payload.frete_fob_alvo && typeof payload.frete_fob_alvo === 'object'
      ? JSON.stringify(payload.frete_fob_alvo)
      : '{}';

    const textoCom = String(payload.comentario || '').trim();

    let existente = await dbGet(
      'SELECT * FROM comercial_aprovacoes_valores WHERE proposta_id = ? ORDER BY id DESC LIMIT 1',
      [pid]
    );

    if (!existente) {
      const novoNum = await gerarNumeroAprovacaoValores();
      const histIni = [{
        data_hora: agora,
        usuario: ctx.nome_colaborador || atendInfo.nome,
        de_coluna: '—',
        para_coluna: 'Solicitação',
        acao: (solicitaCond || solicitaDesc || solicitaFreteFob) ? 'Solicitação de Aprovação de Valores / Condição / Frete FOB' : 'Comentário na Proposta',
        detalhe: textoCom || 'Solicitação aberta pelo Comercial'
      }];

      const ins = await dbRun(
        `INSERT INTO comercial_aprovacoes_valores (
          numero_aprovacao, proposta_id, proposta_codigo, origem_tela, tipo_proposta,
          cliente_nome, cliente_cpf_cnpj, cliente_grupo, contato_nome,
          coluna, status_interno, aprovado_com_ajuste, motivo_reprovacao_origem, atendente_visualizou_resposta,
          solicita_condicao_pagamento, condicao_atual, condicao_solicitada, condicao_aprovada,
          solicita_desconto, escopo_desconto, itens_solicitados_json,
          subtotal_tabela_proposta, desconto_total_tipo, desconto_total_solicitado_pct, desconto_total_solicitado_rs, valor_total_solicitado,
          solicita_frete_fob, frete_fob_aprovado, frete_fob_alvo_json,
          ultimo_comentario, criado_por, criado_por_usuario_id, criado_por_colaborador_id, criado_por_foto_url,
          historico_json, sla_inicio_em, sla_inicio_ms, criado_em, atualizado_em
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Solicitação', 'aguardando_gestor', 0, '', 0, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          novoNum, pid, codProp, origemTela, String(propRow.tipo || '').trim().toUpperCase(),
          cliInfo.nome, cliInfo.cpf_cnpj, cliInfo.grupo, String(propRow.contato_nome || '').trim().toUpperCase(),
          solicitaCond ? 1 : 0, condAtual, condSolic,
          solicitaDesc ? 1 : 0, escopoDesc, JSON.stringify(itensSolic),
          subtotalTab, descTotTipo, descTotPct, descTotRs, valTotSolic,
          solicitaFreteFob ? 1 : 0, freteFobAlvoJson,
          textoCom, atendInfo.nome, atendInfo.usuario_id, atendInfo.colaborador_id, atendInfo.foto_url,
          JSON.stringify(histIni), agora, agoraMs, agora, agora
        ]
      );

      await dbRun(
        'UPDATE propostas SET aprovacao_valores_id = ?, numero_aprovacao_valores = ? WHERE id = ?',
        [ins.lastID, novoNum, pid]
      ).catch(() => {});

      return await dbGet('SELECT * FROM comercial_aprovacoes_valores WHERE id = ?', [ins.lastID]);
    }

    // Atualizar card existente: volta para Solicitação e reinicia SLA para o Gestor Comercial analisar
    const histArr = parseJsonSafe(existente.historico_json, []);
    const colAnt = String(existente.coluna || 'Solicitação');
    histArr.push({
      data_hora: agora,
      usuario: ctx.nome_colaborador || atendInfo.nome,
      de_coluna: colAnt,
      para_coluna: 'Solicitação',
      acao: (solicitaCond || solicitaDesc || solicitaFreteFob) ? 'Nova Solicitação / Atualização Comercial' : 'Novo Comentário do Comercial',
      detalhe: textoCom || 'Solicitação reenviada ao Gestor Comercial'
    });

    const manterSolicCond = solicitaCond ? 1 : Number(existente.solicita_condicao_pagamento || 0);
    const condSolicUpd = solicitaCond ? condSolic : String(existente.condicao_solicitada || '');
    const manterSolicDesc = solicitaDesc ? 1 : Number(existente.solicita_desconto || 0);
    const escopoDescUpd = solicitaDesc ? escopoDesc : String(existente.escopo_desconto || '');
    const itensJsonUpd = solicitaDesc ? JSON.stringify(itensSolic) : (existente.itens_solicitados_json || '[]');
    const subTabUpd = solicitaDesc ? subtotalTab : (Number(existente.subtotal_tabela_proposta) || subtotalTab);
    const descTipoUpd = solicitaDesc ? descTotTipo : (existente.desconto_total_tipo || 'valor');
    const descPctUpd = solicitaDesc ? descTotPct : (Number(existente.desconto_total_solicitado_pct) || 0);
    const descRsUpd = solicitaDesc ? descTotRs : (Number(existente.desconto_total_solicitado_rs) || 0);
    const valSolicUpd = solicitaDesc ? valTotSolic : (Number(existente.valor_total_solicitado) || subtotalTab);
    const manterSolicFob = solicitaFreteFob ? 1 : Number(existente.solicita_frete_fob || 0);
    const alvoFobUpd = solicitaFreteFob ? freteFobAlvoJson : (existente.frete_fob_alvo_json || '{}');

    await dbRun(
      `UPDATE comercial_aprovacoes_valores SET
        proposta_codigo = ?, origem_tela = ?, tipo_proposta = ?,
        cliente_nome = ?, cliente_cpf_cnpj = ?, cliente_grupo = ?, contato_nome = ?,
        coluna = 'Solicitação',
        status_interno = 'aguardando_gestor',
        motivo_reprovacao_origem = '',
        atendente_visualizou_resposta = 0,
        solicita_condicao_pagamento = ?,
        condicao_atual = ?,
        condicao_solicitada = ?,
        solicita_desconto = ?,
        escopo_desconto = ?,
        itens_solicitados_json = ?,
        subtotal_tabela_proposta = ?,
        desconto_total_tipo = ?,
        desconto_total_solicitado_pct = ?,
        desconto_total_solicitado_rs = ?,
        valor_total_solicitado = ?,
        solicita_frete_fob = ?,
        frete_fob_alvo_json = ?,
        ultimo_comentario = ?,
        criado_por = ?,
        criado_por_usuario_id = ?,
        criado_por_colaborador_id = ?,
        criado_por_foto_url = ?,
        historico_json = ?,
        sla_inicio_em = ?,
        sla_inicio_ms = ?,
        atualizado_em = ?
       WHERE id = ?`,
      [
        codProp, origemTela, String(propRow.tipo || '').trim().toUpperCase(),
        cliInfo.nome, cliInfo.cpf_cnpj, cliInfo.grupo, String(propRow.contato_nome || '').trim().toUpperCase(),
        manterSolicCond,
        condAtual,
        condSolicUpd,
        manterSolicDesc,
        escopoDescUpd,
        itensJsonUpd,
        subTabUpd,
        descTipoUpd,
        descPctUpd,
        descRsUpd,
        valSolicUpd,
        manterSolicFob,
        alvoFobUpd,
        textoCom || existente.ultimo_comentario || '',
        atendInfo.nome,
        atendInfo.usuario_id,
        atendInfo.colaborador_id,
        atendInfo.foto_url,
        JSON.stringify(histArr),
        agora,
        agoraMs,
        agora,
        existente.id
      ]
    );

    return await dbGet('SELECT * FROM comercial_aprovacoes_valores WHERE id = ?', [existente.id]);
  };

  // ── 5. Hook global: Quando Comercial envia a proposta editada ao cliente → move Aguardando Comercial (Com Ajuste) para Aprovado ──
  global.notificarEnvioPropostaAprovacaoValores = async function notificarEnvioPropostaAprovacaoValores(propostaId, autorNome = 'Comercial', motivo = 'Proposta enviada ao cliente') {
    const pid = Number(propostaId);
    if (!pid) return null;
    const aprv = await dbGet(
      'SELECT * FROM comercial_aprovacoes_valores WHERE proposta_id = ? ORDER BY id DESC LIMIT 1',
      [pid]
    ).catch(() => null);
    if (!aprv) return null;

    const agora = agoraBrStr();
    const st = String(aprv.status_interno || '').trim().toLowerCase();
    const col = String(aprv.coluna || '').trim();

    if (st === 'aguardando_comercial_ajuste' || (col === 'Aguardando Comercial' && Number(aprv.aprovado_com_ajuste) === 1)) {
      const histArr = parseJsonSafe(aprv.historico_json, []);
      histArr.push({
        data_hora: agora,
        usuario: autorNome || 'Comercial',
        de_coluna: col,
        para_coluna: 'Aprovado',
        acao: 'Proposta Editada Enviada ao Cliente',
        detalhe: `${motivo} — card movido automaticamente para Aprovado (mantendo badge Aprovado com ajuste).`
      });
      await dbRun(
        `UPDATE comercial_aprovacoes_valores
         SET coluna = 'Aprovado',
             status_interno = 'aprovado',
             aprovado_com_ajuste = 1,
             atendente_visualizou_resposta = 1,
             historico_json = ?,
             atualizado_em = ?
         WHERE id = ?`,
        [JSON.stringify(histArr), agora, aprv.id]
      );
      return true;
    }

    if (col === 'Aprovado' && Number(aprv.atendente_visualizou_resposta) === 0) {
      await dbRun(
        'UPDATE comercial_aprovacoes_valores SET atendente_visualizou_resposta = 1, atualizado_em = ? WHERE id = ?',
        [agora, aprv.id]
      );
      return true;
    }
    return false;
  };

  // ── 6. Hook global: Quando Proposta muda para Recusada / Reprovada / Sem Resposta pelo cliente → move para Reprovado ──
  global.notificarRecusaClienteAprovacaoValores = async function notificarRecusaClienteAprovacaoValores(propostaId, autorNome = 'Comercial', faseTexto = 'Recusada') {
    const pid = Number(propostaId);
    if (!pid) return null;
    const aprv = await dbGet(
      'SELECT * FROM comercial_aprovacoes_valores WHERE proposta_id = ? ORDER BY id DESC LIMIT 1',
      [pid]
    ).catch(() => null);
    if (!aprv) return null;
    if (String(aprv.coluna || '') === 'Reprovado' && String(aprv.motivo_reprovacao_origem || '') === 'cliente') return false;

    const agora = agoraBrStr();
    const histArr = parseJsonSafe(aprv.historico_json, []);
    histArr.push({
      data_hora: agora,
      usuario: autorNome || 'Comercial',
      de_coluna: aprv.coluna || 'Solicitação',
      para_coluna: 'Reprovado',
      acao: 'Proposta Recusada / Sem Resposta',
      detalhe: `Proposta alterada para "${faseTexto}" — movida automaticamente para Reprovado (Recusado Cliente).`
    });
    await dbRun(
      `UPDATE comercial_aprovacoes_valores
       SET coluna = 'Reprovado',
           status_interno = 'recusado_cliente',
           motivo_reprovacao_origem = 'cliente',
           atendente_visualizou_resposta = 1,
           historico_json = ?,
           atualizado_em = ?
       WHERE id = ?`,
      [JSON.stringify(histArr), agora, aprv.id]
    );
    return true;
  };

  // ── 7. Hook global: Pendências na Barra Superior (Gestor Comercial e Atendente) ──
  global.coletarPendenciasAprovacaoValoresBarraSuperior = async function coletarPendenciasAprovacaoValoresBarraSuperior(ctxBarra) {
    const {
      pushItem,
      ehGestorComercial,
      colabGestorComercial,
      fotoDeColab,
      resolverRespComercial,
      resolverGrupoCli,
      meusNomesNorm,
      normTxt,
      normExato,
      myUserId
    } = ctxBarra;

    const rows = await dbAll(
      `SELECT av.*, p.fase_negociacao, p.atendente AS prop_atendente, p.criado_por AS prop_criado_por
       FROM comercial_aprovacoes_valores av
       LEFT JOIN propostas p ON p.id = av.proposta_id
       WHERE av.coluna IN ('Solicitação', 'Aguardando Comercial')
          OR (av.coluna IN ('Aprovado', 'Reprovado') AND COALESCE(av.atendente_visualizou_resposta, 0) = 0)
       ORDER BY av.id DESC`
    ).catch(() => []);

    for (const av of rows) {
      const faseNorm = normUp(av.fase_negociacao || '');
      if (faseNorm.includes('REPROVAD') || faseNorm.includes('RECUSAD') || faseNorm.includes('CANCELAD') || faseNorm.includes('SEM RESPOSTA')) {
        continue;
      }

      const numAprvFmt = String(av.numero_aprovacao || av.id).padStart(2, '0');
      const codPropFmt = String(av.proposta_codigo || av.proposta_id).padStart(2, '0');
      const ehPlural = String(av.origem_tela || '').toLowerCase() === 'propostas';
      const labelProp = ehPlural ? `Propostas Nº ${codPropFmt}` : `Proposta Nº ${codPropFmt}`;
      const respAtend = resolverRespComercial(av.prop_atendente || av.criado_por || av.prop_criado_por);

      // 7.1) Pendência para o GESTOR DO COMERCIAL (ou usuário com permissão Aprovação de Valores - Gestor) quando o card está na coluna "Solicitação"
      let temPermGestorValBarra = Boolean(ehGestorComercial);
      if (!temPermGestorValBarra && myUserId && !(ctxBarra && ctxBarra.simulandoNormal)) {
        const permG = await dbGet(
          `SELECT 1 AS ok FROM usuarios u
           JOIN permissoes_grupo pg ON pg.grupo_id = u.grupo_permissao_id
           WHERE u.id = ? AND pg.pagina_id = 'comercial-aprovacao-valores-gestor' AND pg.visualizar = 1
           LIMIT 1`,
          [Number(myUserId)]
        ).catch(() => null);
        if (permG) temPermGestorValBarra = true;
      }
      if (String(av.coluna) === 'Solicitação') {
        const respGestorNome = (colabGestorComercial && colabGestorComercial.nome_completo) || 'Gestor Comercial';
        const respGestorFoto = fotoDeColab(colabGestorComercial) || '';
        const partesResumo = [];
        if (Number(av.solicita_condicao_pagamento) === 1 && av.condicao_solicitada) {
          partesResumo.push(`Condição: ${av.condicao_atual || '—'} → ${av.condicao_solicitada}`);
        }
        if (Number(av.solicita_desconto) === 1) {
          partesResumo.push(
            av.escopo_desconto === 'total'
              ? `Desconto Total: R$ ${Number(av.desconto_total_solicitado_rs || 0).toFixed(2)}`
              : 'Desconto por Produto/Serviço'
          );
        }
        if (av.ultimo_comentario) {
          partesResumo.push(`Comentário: "${String(av.ultimo_comentario).slice(0, 85)}"`);
        }

        pushItem({
          id_unico: `com_aprov_val_gestor_${av.id}`,
          setor: 'comercial',
          setor_label: 'Comercial',
          subtipo: 'aprovacao_valores_gestor',
          tela_origem: 'Comercial → Aprovação Valores',
          responsavel_nome: respGestorNome,
          responsavel_foto_url: respGestorFoto,
          cliente_nome: av.cliente_nome || '',
          cliente_grupo: av.cliente_grupo || resolverGrupoCli(av.cliente_nome),
          titulo: `Aprov. Val. Nº ${numAprvFmt} · ${labelProp}${av.tipo_proposta ? ' - ' + av.tipo_proposta : ''}`,
          urgencia_badge: (Number(av.solicita_condicao_pagamento) === 1 || Number(av.solicita_desconto) === 1)
            ? '💰 SOLICITAÇÃO DE APROVAÇÃO DE VALORES / CONDIÇÃO'
            : '💬 NOVO COMENTÁRIO EM PROPOSTA — APROVAÇÃO VALORES',
          urgencia_cor: 'vermelho',
          subtitulo: `Solicitado por: ${respAtend.nome}${partesResumo.length ? ' · ' + partesResumo.join(' · ') : ''}`,
          detalhe_direita: '⏳ Aguardando análise do Gestor Comercial',
          justificada_ativa: false,
          acao_label: 'Abrir Aprovação Valores',
          acao_tipo: 'abrir_aprovacao_valores',
          acao_payload: { id: Number(av.id), proposta_id: Number(av.proposta_id) }
        }, temPermGestorValBarra, true);
        continue;
      }

      // 7.2) Pendência para o ATENDENTE (Aguardando Comercial — pergunta ou aprovado com ajuste, ou retorno de Aprovado/Reprovado não visto)
      const souAtendenteDono = Boolean(
        (myUserId && Number(av.criado_por_usuario_id || 0) === Number(myUserId)) ||
        (av.criado_por && (meusNomesNorm.has(normTxt(av.criado_por)) || meusNomesNorm.has(normExato(av.criado_por)))) ||
        (av.prop_atendente && (meusNomesNorm.has(normTxt(av.prop_atendente)) || meusNomesNorm.has(normExato(av.prop_atendente))))
      );

      const stInt = String(av.status_interno || '').toLowerCase();
      let badgeAtend = '💬 RETORNO DO GESTOR — APROVAÇÃO VALORES';
      let detalheDir = 'Verifique a resposta do Gestor na proposta';
      if (stInt === 'aguardando_comercial_ajuste') {
        badgeAtend = '✏️ APROVADO COM AJUSTE DO GESTOR — ENVIAR PROPOSTA AO CLIENTE';
        detalheDir = 'Valores/condição ajustados já aplicados — reenvie a proposta ao cliente';
      } else if (stInt === 'aguardando_comercial_pergunta') {
        badgeAtend = '❓ GESTOR SOLICITOU ESCLARECIMENTO NOS COMENTÁRIOS';
        detalheDir = 'Responda na aba Comentários da proposta';
      } else if (String(av.coluna) === 'Aprovado') {
        badgeAtend = '✅ VALORES / CONDIÇÃO APROVADOS PELO GESTOR';
        detalheDir = 'Já aplicado na proposta — clique para abrir e enviar ao cliente';
      } else if (String(av.coluna) === 'Reprovado') {
        badgeAtend = '❌ SOLICITAÇÃO DE VALORES / CONDIÇÃO REPROVADA';
        detalheDir = 'Clique para abrir a proposta e verificar o motivo';
      }

      pushItem({
        id_unico: `com_aprov_val_atend_${av.id}`,
        setor: 'comercial',
        setor_label: 'Comercial',
        subtipo: 'aprovacao_valores_retorno',
        tela_origem: 'Comercial → Aprovação Valores',
        responsavel_nome: respAtend.nome,
        responsavel_foto_url: respAtend.foto_url,
        cliente_nome: av.cliente_nome || '',
        cliente_grupo: av.cliente_grupo || resolverGrupoCli(av.cliente_nome),
        titulo: `Aprov. Val. Nº ${numAprvFmt} · ${labelProp}${av.tipo_proposta ? ' - ' + av.tipo_proposta : ''}`,
        urgencia_badge: badgeAtend,
        urgencia_cor: 'vermelho',
        subtitulo: `Respondido por: ${av.respondido_por || 'Gestor Comercial'}${av.resposta_gestor ? ' · "' + String(av.resposta_gestor).slice(0, 95) + '"' : ''}`,
        detalhe_direita: detalheDir,
        justificada_ativa: false,
        acao_label: `Abrir ${labelProp}`,
        acao_tipo: 'abrir_proposta_aprovacao_valores',
        acao_payload: { id: Number(av.id), proposta_id: Number(av.proposta_id), origem_tela: av.origem_tela || 'proposta' }
      }, souAtendenteDono, true);
    }
  };

  // ══════════════════════════════════════════════════════════════════════════
  // ROTAS HTTP DE APROVAÇÃO VALORES
  // ══════════════════════════════════════════════════════════════════════════

  // GET /api/comercial/aprovacoes-valores — Lista cards enriquecidos com Score CreditHub atual, foto do solicitante e contexto do usuário
  app.get('/api/comercial/aprovacoes-valores', authenticateToken, async (req, res) => {
    try {
      const ctxReq = resolverContextoUsuarioComercial
        ? await resolverContextoUsuarioComercial(req.user).catch(() => ({}))
        : {};
      const [podeAprovarValores, podeAprovarLogistica] = await Promise.all([
        usuarioTemPermissaoGestorAprovacaoValores(req.user, ctxReq),
        usuarioTemPermissaoAprovacaoLogistica(req.user, ctxReq)
      ]);

      const rows = await dbAll(
        `SELECT av.*,
                p.fase_negociacao AS prop_fase_negociacao,
                p.condicao_pagamento AS prop_condicao_pagamento,
                p.valor_total AS prop_valor_total,
                p.itens AS prop_itens,
                p.itens_servicos AS prop_itens_servicos,
                p.periodo_inicio AS prop_periodo_inicio,
                p.periodo_fim AS prop_periodo_fim,
                p.atendente AS prop_atendente_real,
                p.criado_por AS prop_criado_por_real
         FROM comercial_aprovacoes_valores av
         LEFT JOIN propostas p ON p.id = av.proposta_id
         ORDER BY av.id DESC`
      );

      // Enriquecer com status atual de Score CreditHub (sem custo, via cache 90 dias)
      const credRows = await dbAll(
        `SELECT documento, nota_score, pontos_score, dados_json, consultado_em
         FROM credithub_consultas
         WHERE datetime(consultado_em) >= datetime('now', '-90 days')
         ORDER BY consultado_em ASC`
      ).catch(() => []);
      const mapScore = new Map();
      credRows.forEach(cr => {
        const d = String(cr.documento || '').replace(/\D/g, '');
        if (!d) return;
        let notaFinal = String(cr.nota_score || '').trim().toUpperCase();
        if (cr.dados_json) {
          try {
            const parsedDados = JSON.parse(cr.dados_json);
            if (!parsedDados || (parsedDados.parserVersion && parsedDados.parserVersion < 4)) return;
            if (!notaFinal && parsedDados.score && parsedDados.score.nota) {
              notaFinal = String(parsedDados.score.nota).toUpperCase();
            }
          } catch (_) {}
        }
        if (!notaFinal) return;
        const dtCons = cr.consultado_em ? new Date(cr.consultado_em.includes('T') ? cr.consultado_em : cr.consultado_em.replace(' ', 'T') + 'Z') : new Date();
        const dtExp = new Date(dtCons.getTime() + 90 * 24 * 60 * 60 * 1000);
        const diasRest = Math.max(0, Math.ceil((dtExp.getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
        mapScore.set(d, {
          cached: true,
          documento: d,
          notaScore: notaFinal,
          pontosScore: cr.pontos_score,
          consultadoEm: cr.consultado_em,
          expiraEm: dtExp.toISOString(),
          diasRestantes: diasRest
        });
      });

      const [clientesDb, listaColabs, listaUsuarios] = await Promise.all([
        dbAll('SELECT nome_razao_social, nome_fantasia, cpf_cnpj, grupo_clientes FROM clientes').catch(() => []),
        dbAll('/* INCLUIR_SERVICO */ SELECT id, nome_completo, email, email_corporativo, foto_base64, foto_path FROM colaboradores').catch(() => []),
        dbAll('SELECT id, username, nome, email, colaborador_id FROM usuarios').catch(() => [])
      ]);

      const enriquecidos = rows.map(r => {
        let docDigits = String(r.cliente_cpf_cnpj || '').replace(/\D/g, '');
        let grupoCli = String(r.cliente_grupo || '').trim();
        if (!docDigits || !grupoCli) {
          const alvo = normUp(limparIconeCli(r.cliente_nome || ''));
          const cliMatch = clientesDb.find(c => normUp(c.nome_razao_social) === alvo || normUp(c.nome_fantasia) === alvo);
          if (cliMatch) {
            if (!docDigits && cliMatch.cpf_cnpj) docDigits = String(cliMatch.cpf_cnpj).replace(/\D/g, '');
            if (!grupoCli && cliMatch.grupo_clientes) grupoCli = String(cliMatch.grupo_clientes).trim();
          }
        }
        const docFmt = (typeof global.formatarCpfCnpjPadraoServer === 'function' && docDigits)
          ? global.formatarCpfCnpjPadraoServer(docDigits)
          : (r.cliente_cpf_cnpj || '');
        const scoreInfo = docDigits ? (mapScore.get(docDigits) || { cached: false, documento: docDigits }) : { cached: false, documento: '' };

        const autorResolved = resolverColabEUsuarioDeListas(
          [r.criado_por, r.prop_atendente_real, r.prop_criado_por_real],
          listaColabs,
          listaUsuarios,
          r.criado_por_colaborador_id,
          r.criado_por_usuario_id
        );

        return {
          ...r,
          criado_por: autorResolved.nome || r.criado_por || 'Comercial',
          criado_por_usuario_id: autorResolved.usuario_id || r.criado_por_usuario_id || null,
          criado_por_colaborador_id: autorResolved.colaborador_id || r.criado_por_colaborador_id || null,
          criado_por_foto_url: autorResolved.foto_url || r.criado_por_foto_url || '',
          cliente_cpf_cnpj: docFmt,
          cliente_cpf_cnpj_digits: docDigits,
          cliente_grupo: grupoCli,
          credithub_score: scoreInfo
        };
      });

      res.json({
        success: true,
        aprovacoes: enriquecidos,
        contexto_usuario: {
          usuario_id: ctxReq.usuario_id || null,
          username: ctxReq.username || '',
          nome_colaborador: ctxReq.nome_colaborador || '',
          colaborador_id: ctxReq.colaborador_id || null,
          foto_url: ctxReq.foto_url || '',
          eh_gestor_qualquer_area: Boolean(ctxReq.is_gestor_qualquer_departamento || ctxReq.is_thais),
          pode_aprovar_valores: Boolean(podeAprovarValores),
          pode_aprovar_logistica: Boolean(podeAprovarLogistica),
          entrar_sem_filtro_usuario: Boolean(
            ctxReq.is_gestor_qualquer_departamento ||
            ctxReq.is_thais ||
            podeAprovarValores ||
            podeAprovarLogistica
          )
        }
      });
    } catch (err) {
      console.error('[APROVACAO_VALORES] Erro em GET /api/comercial/aprovacoes-valores:', err);
      res.status(500).json({ error: err.message });
    }
  });

  // GET /api/comercial/aprovacoes-valores/:id — Detalhe completo do card + comentários + anexos da proposta
  app.get('/api/comercial/aprovacoes-valores/:id', authenticateToken, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const row = await dbGet(
        `SELECT av.*,
                p.fase_negociacao AS prop_fase_negociacao,
                p.condicao_pagamento AS prop_condicao_pagamento,
                p.valor_total AS prop_valor_total,
                p.itens AS prop_itens,
                p.itens_servicos AS prop_itens_servicos,
                p.periodo_inicio AS prop_periodo_inicio,
                p.periodo_fim AS prop_periodo_fim,
                p.observacoes AS prop_observacoes,
                p.endereco_instalacao AS prop_endereco_instalacao
         FROM comercial_aprovacoes_valores av
         LEFT JOIN propostas p ON p.id = av.proposta_id
         WHERE av.id = ?`,
        [id]
      );
      if (!row) return res.status(404).json({ error: 'Solicitação de aprovação de valores não encontrada.' });

      const cliInfo = await resolverDadosClienteDaProposta({ cliente_nome: row.cliente_nome });
      const docDigits = cliInfo.cpf_cnpj_digits || String(row.cliente_cpf_cnpj || '').replace(/\D/g, '');
      let scoreInfo = { cached: false, documento: docDigits };
      if (docDigits.length === 11 || docDigits.length === 14) {
        const cached = await credithubUtil.obterConsultaCache90Dias(db, docDigits).catch(() => null);
        if (cached) {
          scoreInfo = {
            cached: true,
            documento: docDigits,
            notaScore: String(cached.notaScore || '').toUpperCase(),
            pontosScore: cached.pontosScore,
            consultadoEm: cached.consultadoEm,
            expiraEm: cached.expiraEm,
            diasRestantes: cached.diasRestantes
          };
        }
      }

      const [comentarios, listaColabsDet, listaUsuariosDet] = await Promise.all([
        dbAll('SELECT * FROM comercial_contratos_comentarios WHERE proposta_id = ? ORDER BY id ASC', [Number(row.proposta_id)]).catch(() => []),
        dbAll('/* INCLUIR_SERVICO */ SELECT id, nome_completo, email, email_corporativo, foto_base64, foto_path FROM colaboradores').catch(() => []),
        dbAll('SELECT id, username, nome, email, colaborador_id FROM usuarios').catch(() => [])
      ]);
      const propDet = await dbGet('SELECT atendente, criado_por FROM propostas WHERE id = ?', [Number(row.proposta_id)]).catch(() => null);
      const autorDet = resolverColabEUsuarioDeListas(
        [row.criado_por, propDet?.atendente, propDet?.criado_por],
        listaColabsDet,
        listaUsuariosDet,
        row.criado_por_colaborador_id,
        row.criado_por_usuario_id
      );

      res.json({
        success: true,
        aprovacao: {
          ...row,
          criado_por: autorDet.nome || row.criado_por || 'Comercial',
          criado_por_usuario_id: autorDet.usuario_id || row.criado_por_usuario_id || null,
          criado_por_colaborador_id: autorDet.colaborador_id || row.criado_por_colaborador_id || null,
          criado_por_foto_url: autorDet.foto_url || row.criado_por_foto_url || '',
          cliente_cpf_cnpj: cliInfo.cpf_cnpj || row.cliente_cpf_cnpj || '',
          cliente_cpf_cnpj_digits: docDigits,
          cliente_grupo: cliInfo.grupo || row.cliente_grupo || '',
          credithub_score: scoreInfo
        },
        comentarios
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // POST /api/comercial/aprovacoes-valores/solicitar — Envio estruturado pela aba inferior Comentários da Proposta
  app.post('/api/comercial/aprovacoes-valores/solicitar', authenticateToken, async (req, res) => {
    try {
      const b = req.body || {};
      const propId = Number(b.proposta_id);
      if (!propId) return res.status(400).json({ error: 'Salve a proposta antes de enviar uma solicitação de aprovação.' });

      const propRow = await dbGet('SELECT * FROM propostas WHERE id = ?', [propId]);
      if (!propRow) return res.status(404).json({ error: 'Proposta não encontrada.' });

      const ctx = resolverContextoUsuarioComercial
        ? await resolverContextoUsuarioComercial(req.user)
        : { usuario_id: req.user?.id || null, username: req.user?.username || '', nome_colaborador: req.user?.nome || req.user?.username || 'Comercial', departamento: 'Comercial' };

      const textoLivre = String(b.comentario || '').trim();
      const solicitaCond = Boolean(b.solicita_condicao_pagamento && String(b.condicao_solicitada || '').trim());
      const solicitaDesc = Boolean(b.solicita_desconto && (b.escopo_desconto === 'itens' || b.escopo_desconto === 'total'));
      const solicitaFreteFob = Boolean(b.solicita_frete_fob);

      if (!textoLivre && !solicitaCond && !solicitaDesc && !solicitaFreteFob && !(Array.isArray(b.anexos_json) && b.anexos_json.length > 0)) {
        return res.status(400).json({ error: 'Informe a solicitação ou digite um comentário antes de enviar.' });
      }

      // Monta resumo estruturado no histórico de Comentários da Proposta para rastreabilidade completa
      const linhasResumo = [];
      if (solicitaFreteFob) {
        const descAlvoFob = b.frete_fob_alvo && b.frete_fob_alvo.resumo
          ? ` (${String(b.frete_fob_alvo.resumo).trim()})`
          : '';
        linhasResumo.push(`🚚 Liberação de Frete FOB solicitada${descAlvoFob}`);
      }
      if (solicitaCond) {
        linhasResumo.push(`💳 Condição de Pagamento solicitada: ${propRow.condicao_pagamento || '—'} → ${String(b.condicao_solicitada).trim()}`);
      }
      if (solicitaDesc) {
        if (b.escopo_desconto === 'total') {
          const subT = Number(b.subtotal_tabela_proposta || calcularSubtotalTabelaPropostaServer(propRow));
          const descRs = Number(b.desconto_total_solicitado_rs || 0);
          const descPct = Number(b.desconto_total_solicitado_pct || 0);
          const novoTot = Math.max(0, subT - descRs);
          linhasResumo.push(`💰 Desconto no Total da Proposta: R$ ${subT.toFixed(2)} → -R$ ${descRs.toFixed(2)} (${descPct.toFixed(2)}%) = Novo Total R$ ${novoTot.toFixed(2)}`);
        } else if (Array.isArray(b.itens_solicitados) && b.itens_solicitados.length > 0) {
          linhasResumo.push('💰 Desconto por Produto/Serviço solicitado:');
          b.itens_solicitados.forEach(it => {
            linhasResumo.push(`  • ${it.quantidade || 1}x ${it.nome}: Tabela R$ ${Number(it.valor_tabela_unit || 0).toFixed(2)} → Solicitado R$ ${Number(it.valor_solicitado_unit || 0).toFixed(2)}`);
          });
        }
      }
      if (textoLivre) {
        linhasResumo.push(linhasResumo.length > 0 ? `📝 Justificativa: ${textoLivre}` : textoLivre);
      }
      const textoComentarioCompleto = linhasResumo.join('\n');
      const anexosJsonStr = JSON.stringify(Array.isArray(b.anexos_json) ? b.anexos_json : []);
      const agora = agoraBrStr();

      await dbRun(
        `INSERT INTO comercial_contratos_comentarios (
          proposta_id, parent_id, usuario_id, usuario_username, colaborador_id,
          autor_nome, autor_departamento, autor_foto_url, comentario, anexos_json, criado_em
        ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          propId,
          ctx.usuario_id || null,
          ctx.username || '',
          ctx.colaborador_id || null,
          ctx.nome_colaborador || 'Comercial',
          ctx.departamento || 'Comercial',
          ctx.foto_url || '',
          textoComentarioCompleto,
          anexosJsonStr,
          agora
        ]
      );

      const card = await global.registrarOuAtualizarAprovacaoValoresPorComentario(propId, req.user, {
        ...b,
        comentario: textoLivre || linhasResumo[0] || 'Solicitação registrada'
      });

      res.json({ success: true, aprovacao: card });
    } catch (err) {
      console.error('[APROVACAO_VALORES] Erro em POST /solicitar:', err);
      res.status(500).json({ error: err.message });
    }
  });

  // POST /api/comercial/aprovacoes-valores/:id/responder — Gestor responde: aprovar | aprovar_com_ajuste | perguntar | reprovar
  app.post('/api/comercial/aprovacoes-valores/:id/responder', authenticateToken, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const b = req.body || {};
      const acao = String(b.acao || '').trim().toLowerCase(); // 'aprovar' | 'aprovar_com_ajuste' | 'perguntar' | 'reprovar'

      const ctx = resolverContextoUsuarioComercial
        ? await resolverContextoUsuarioComercial(req.user)
        : { is_gestor_comercial: false, is_thais: false, nome_colaborador: req.user?.nome || 'Usuário' };

      // Verifica se é Gestor Comercial / Thais (Admin) ou possui permissão explícita "Aprovação de Valores (Gestor)"
      const temPermGestorValores = await usuarioTemPermissaoGestorAprovacaoValores(req.user, ctx);
      if (!temPermGestorValores) {
        return res.status(403).json({ error: 'Apenas o Gestor Comercial ou usuários com a permissão "Aprovação de Valores (Gestor)" podem aprovar ou reprovar solicitações.' });
      }

      const aprv = await dbGet('SELECT * FROM comercial_aprovacoes_valores WHERE id = ?', [id]);
      if (!aprv) return res.status(404).json({ error: 'Solicitação não encontrada.' });

      const propRow = await dbGet('SELECT * FROM propostas WHERE id = ?', [Number(aprv.proposta_id)]);
      if (!propRow) return res.status(404).json({ error: 'Proposta vinculada não encontrada.' });

      const agora = agoraBrStr();
      const autorNome = ctx.nome_colaborador || 'Gestor Comercial';
      const observacaoGestor = String(b.observacao || '').trim();
      const histArr = parseJsonSafe(aprv.historico_json, []);
      const colAnt = String(aprv.coluna || 'Solicitação');

      // A) PERGUNTAR AO COMERCIAL → Move para "Aguardando Comercial"
      if (acao === 'perguntar') {
        if (!observacaoGestor) {
          return res.status(400).json({ error: 'Digite a pergunta ou observação para o atendente.' });
        }
        await inserirComentarioSincronizadoProposta(propRow.id, ctx, `💬 Pergunta do Gestor (Aprov. Val. Nº ${aprv.numero_aprovacao}): ${observacaoGestor}`);
        histArr.push({
          data_hora: agora,
          usuario: autorNome,
          de_coluna: colAnt,
          para_coluna: 'Aguardando Comercial',
          acao: 'Pergunta enviada ao Comercial',
          detalhe: observacaoGestor
        });
        await dbRun(
          `UPDATE comercial_aprovacoes_valores SET
            coluna = 'Aguardando Comercial',
            status_interno = 'aguardando_comercial_pergunta',
            resposta_gestor = ?,
            respondido_por = ?,
            respondido_em = ?,
            atendente_visualizou_resposta = 0,
            historico_json = ?,
            atualizado_em = ?
           WHERE id = ?`,
          [observacaoGestor, autorNome, agora, JSON.stringify(histArr), agora, id]
        );
        const atualizado = await dbGet('SELECT * FROM comercial_aprovacoes_valores WHERE id = ?', [id]);
        return res.json({ success: true, aprovacao: atualizado });
      }

      // B) REPROVAR → Move para "Reprovado"
      if (acao === 'reprovar') {
        if (!observacaoGestor) {
          return res.status(400).json({ error: 'Informe o motivo da reprovação para orientar o atendente.' });
        }
        await inserirComentarioSincronizadoProposta(propRow.id, ctx, `❌ Solicitação Reprovada pelo Gestor (Aprov. Val. Nº ${aprv.numero_aprovacao}): ${observacaoGestor}`);
        histArr.push({
          data_hora: agora,
          usuario: autorNome,
          de_coluna: colAnt,
          para_coluna: 'Reprovado',
          acao: 'Reprovado pelo Gestor',
          detalhe: observacaoGestor
        });
        await dbRun(
          `UPDATE comercial_aprovacoes_valores SET
            coluna = 'Reprovado',
            status_interno = 'reprovado_gestor',
            motivo_reprovacao_origem = 'gestor',
            resposta_gestor = ?,
            respondido_por = ?,
            respondido_em = ?,
            atendente_visualizou_resposta = 0,
            historico_json = ?,
            atualizado_em = ?
           WHERE id = ?`,
          [observacaoGestor, autorNome, agora, JSON.stringify(histArr), agora, id]
        );
        const atualizado = await dbGet('SELECT * FROM comercial_aprovacoes_valores WHERE id = ?', [id]);
        return res.json({ success: true, aprovacao: atualizado });
      }

      // C) APROVAR COMO SOLICITADO ou APROVAR COM AJUSTE DO GESTOR
      if (acao !== 'aprovar' && acao !== 'aprovar_com_ajuste') {
        return res.status(400).json({ error: 'Ação inválida.' });
      }

      const comAjuste = acao === 'aprovar_com_ajuste';
      const temTrocaCondicao = Boolean(Number(aprv.solicita_condicao_pagamento) === 1 || (comAjuste && b.condicao_aprovada));
      const condicaoFinal = temTrocaCondicao
        ? String((comAjuste && b.condicao_aprovada ? b.condicao_aprovada : aprv.condicao_solicitada) || '').trim()
        : '';
      const temSolicFreteFob = Number(aprv.solicita_frete_fob) === 1;
      const freteFobFinalAprovado = comAjuste && b.frete_fob_aprovado !== undefined
        ? Boolean(b.frete_fob_aprovado)
        : temSolicFreteFob;

      // ── VALIDAÇÃO OBRIGATÓRIA DE CONSULTA DE SCORE CREDITHUB (CPF / CNPJ) ──
      const exigeValidacaoCondFaturada = Boolean(condicaoFinal && condicaoExigeScoreABServer(condicaoFinal));
      if (exigeValidacaoCondFaturada || freteFobFinalAprovado) {
        const cliInfo = await resolverDadosClienteDaProposta(propRow);
        const docDigits = cliInfo.cpf_cnpj_digits || String(aprv.cliente_cpf_cnpj || '').replace(/\D/g, '');
        if (docDigits.length !== 11 && docDigits.length !== 14) {
          return res.status(400).json({
            error: 'O cliente desta proposta não possui CPF ou CNPJ válido cadastrado para consultar o Score CreditHub.',
            codigo: 'CLIENTE_SEM_DOCUMENTO'
          });
        }
        const scoreCache = await credithubUtil.obterConsultaCache90Dias(db, docDigits).catch(() => null);
        if (!scoreCache) {
          return res.status(400).json({
            error: exigeValidacaoCondFaturada
              ? `Para aprovar a condição faturada "${condicaoFinal}", é obrigatório realizar primeiro a busca de Score CreditHub do cliente (clique no botão Consultar Score acima).`
              : 'Para aprovar a liberação de Frete FOB, é obrigatório realizar primeiro a consulta de Score do CPF/CNPJ do cliente (clique no botão Consultar Score acima).',
            codigo: 'SCORE_NAO_CONSULTADO',
            documento: docDigits
          });
        }
        if (exigeValidacaoCondFaturada) {
          const notaUp = String(scoreCache.notaScore || '').trim().toUpperCase();
          if (notaUp !== 'A' && notaUp !== 'B') {
            return res.status(400).json({
              error: `Não é permitido aprovar a condição faturada "${condicaoFinal}" porque o Score CreditHub deste cliente é Nota ${notaUp || '—'} (exigido Score A ou B). Para Score C ou inferior, utilize apenas PIX ou Boleto Antecipado.`,
              codigo: 'SCORE_INSUFICIENTE',
              notaScore: notaUp
            });
          }
        }
      }

      // Resolver valores/descontos finais (solicitados ou ajustados pelo Gestor)
      const temDesc = Boolean(Number(aprv.solicita_desconto) === 1 || (comAjuste && (b.escopo_desconto === 'itens' || b.escopo_desconto === 'total')));
      const escopoDescFinal = temDesc
        ? String((comAjuste && b.escopo_desconto ? b.escopo_desconto : aprv.escopo_desconto) || '').trim()
        : '';

      let itensAprovadosFinal = parseJsonSafe(aprv.itens_solicitados_json, []);
      if (escopoDescFinal === 'itens') {
        if (comAjuste && Array.isArray(b.itens_aprovados) && b.itens_aprovados.length > 0) {
          itensAprovadosFinal = b.itens_aprovados;
        } else {
          itensAprovadosFinal = (Array.isArray(itensAprovadosFinal) ? itensAprovadosFinal : []).map(it => ({
            ...it,
            valor_aprovado_unit: Number(it.valor_solicitado_unit ?? it.valor_tabela_unit ?? 0),
            subtotal_aprovado: Number(it.subtotal_solicitado ?? it.subtotal_tabela ?? 0)
          }));
        }
      }

      const descTipoFinal = comAjuste && b.desconto_total_tipo ? (b.desconto_total_tipo === 'pct' ? 'pct' : 'valor') : (aprv.desconto_total_tipo || 'valor');
      const descPctFinal = comAjuste && b.desconto_total_aprovado_pct !== undefined
        ? Number(b.desconto_total_aprovado_pct || 0)
        : Number(aprv.desconto_total_solicitado_pct || 0);
      const descRsFinal = comAjuste && b.desconto_total_aprovado_rs !== undefined
        ? Number(b.desconto_total_aprovado_rs || 0)
        : Number(aprv.desconto_total_solicitado_rs || 0);

      // Aplica automaticamente na proposta + volta para Em Elaboração (se estava Proposta Enviada, preservando Aprovação Logística)
      const resultadoProp = await aplicarValoresECondicaoNaProposta({
        propRow,
        aprvRow: aprv,
        condicaoFinalAprovada: condicaoFinal,
        escopoDesconto: escopoDescFinal,
        itensAprovados: itensAprovadosFinal,
        descontoTotalTipo: descTipoFinal,
        descontoTotalPct: descPctFinal,
        descontoTotalRs: descRsFinal,
        aprovarFreteFob: freteFobFinalAprovado,
        freteFobAlvo: parseJsonSafe(aprv.frete_fob_alvo_json, {}),
        comAjuste,
        autorNome
      });

      // Regra confirmada:
      // - Aprovar como solicitado → vai direto para "Aprovado"
      // - Aprovar com ajuste → vai para "Aguardando Comercial" com badge "Aprovado com ajuste";
      //   quando o comercial enviar a proposta editada para o cliente, muda automaticamente para "Aprovado" mantendo a badge!
      const colunaDestino = comAjuste ? 'Aguardando Comercial' : 'Aprovado';
      const statusDestino = comAjuste ? 'aguardando_comercial_ajuste' : 'aprovado';

      const resumoMsgPartes = [];
      if (condicaoFinal) resumoMsgPartes.push(`Condição aprovada: ${condicaoFinal}`);
      if (temSolicFreteFob) resumoMsgPartes.push(freteFobFinalAprovado ? 'Frete FOB: Liberado' : 'Frete FOB: Não liberado no ajuste');
      if (temDesc) resumoMsgPartes.push(`Novo Total da Proposta: R$ ${Number(resultadoProp.valor_total || 0).toFixed(2)}`);
      if (resultadoProp.voltou_em_elaboracao) resumoMsgPartes.push('Proposta retornada para Em Elaboração para reenvio ao cliente');
      if (observacaoGestor) resumoMsgPartes.push(`Obs: ${observacaoGestor}`);
      const resumoFinalTxt = resumoMsgPartes.join(' · ') || 'Solicitação aprovada pelo Gestor Comercial';

      await inserirComentarioSincronizadoProposta(
        propRow.id,
        ctx,
        `${comAjuste ? '✏️ Aprovado com Ajuste pelo Gestor' : '✅ Aprovado pelo Gestor'} (Aprov. Val. Nº ${aprv.numero_aprovacao}): ${resumoFinalTxt}`
      );

      histArr.push({
        data_hora: agora,
        usuario: autorNome,
        de_coluna: colAnt,
        para_coluna: colunaDestino,
        acao: comAjuste ? 'Aprovado com Ajuste do Gestor' : 'Aprovado como Solicitado',
        detalhe: resumoFinalTxt
      });

      await dbRun(
        `UPDATE comercial_aprovacoes_valores SET
          coluna = ?,
          status_interno = ?,
          aprovado_com_ajuste = ?,
          condicao_aprovada = ?,
          escopo_desconto = ?,
          itens_solicitados_json = ?,
          desconto_total_tipo = ?,
          desconto_total_aprovado_pct = ?,
          desconto_total_aprovado_rs = ?,
          valor_total_aprovado = ?,
          frete_fob_aprovado = ?,
          resposta_gestor = ?,
          respondido_por = ?,
          respondido_em = ?,
          atendente_visualizou_resposta = 0,
          historico_json = ?,
          atualizado_em = ?
         WHERE id = ?`,
        [
          colunaDestino,
          statusDestino,
          comAjuste ? 1 : 0,
          condicaoFinal,
          escopoDescFinal,
          JSON.stringify(itensAprovadosFinal),
          descTipoFinal,
          descPctFinal,
          descRsFinal,
          resultadoProp.valor_total,
          freteFobFinalAprovado ? 1 : 0,
          observacaoGestor || resumoFinalTxt,
          autorNome,
          agora,
          JSON.stringify(histArr),
          agora,
          id
        ]
      );

      const atualizado = await dbGet('SELECT * FROM comercial_aprovacoes_valores WHERE id = ?', [id]);
      res.json({ success: true, aprovacao: atualizado, proposta_atualizada: resultadoProp });
    } catch (err) {
      console.error('[APROVACAO_VALORES] Erro em POST /:id/responder:', err);
      res.status(500).json({ error: err.message });
    }
  });

  // POST /api/comercial/aprovacoes-valores/:id/ciente-atendente — Atendente marca ciência quando já visualizou resposta final
  app.post('/api/comercial/aprovacoes-valores/:id/ciente-atendente', authenticateToken, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const aprv = await dbGet('SELECT * FROM comercial_aprovacoes_valores WHERE id = ?', [id]);
      if (!aprv) return res.status(404).json({ error: 'Registro não encontrado.' });
      // Só encerra alerta se estiver em Aprovado ou Reprovado (em Aguardando Comercial exige responder ou enviar proposta ao cliente)
      if (aprv.coluna === 'Aprovado' || aprv.coluna === 'Reprovado') {
        await dbRun(
          'UPDATE comercial_aprovacoes_valores SET atendente_visualizou_resposta = 1, atualizado_em = ? WHERE id = ?',
          [agoraBrStr(), id]
        );
      }
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // PATCH /api/comercial/aprovacoes-valores/:id/coluna — Arraste manual exclusivo para modo Administrador (thais.ricci não simulando usuário normal)
  app.patch('/api/comercial/aprovacoes-valores/:id/coluna', authenticateToken, async (req, res) => {
    try {
      const ctx = resolverContextoUsuarioComercial
        ? await resolverContextoUsuarioComercial(req.user)
        : { is_thais: false };
      if (!ctx.is_thais) {
        return res.status(403).json({ error: 'A movimentação de cartões neste Kanban é automática conforme as respostas.' });
      }
      const id = Number(req.params.id);
      const novaCol = String((req.body && req.body.coluna) || '').trim();
      const permitidas = ['Solicitação', 'Aguardando Comercial', 'Aprovado', 'Reprovado'];
      if (!permitidas.includes(novaCol)) {
        return res.status(400).json({ error: 'Coluna inválida.' });
      }
      const aprv = await dbGet('SELECT * FROM comercial_aprovacoes_valores WHERE id = ?', [id]);
      if (!aprv) return res.status(404).json({ error: 'Registro não encontrado.' });

      const agora = agoraBrStr();
      const histArr = parseJsonSafe(aprv.historico_json, []);
      histArr.push({
        data_hora: agora,
        usuario: ctx.nome_colaborador || 'Administrador',
        de_coluna: aprv.coluna,
        para_coluna: novaCol,
        acao: 'Movimentação manual (Administrador)',
        detalhe: `Movido manualmente para "${novaCol}"`
      });

      const novoStatus = novaCol === 'Solicitação'
        ? 'aguardando_gestor'
        : (novaCol === 'Aguardando Comercial'
          ? (Number(aprv.aprovado_com_ajuste) === 1 ? 'aguardando_comercial_ajuste' : 'aguardando_comercial_pergunta')
          : (novaCol === 'Aprovado' ? 'aprovado' : 'reprovado_gestor'));

      await dbRun(
        `UPDATE comercial_aprovacoes_valores
         SET coluna = ?, status_interno = ?, historico_json = ?, atualizado_em = ?
         WHERE id = ?`,
        [novaCol, novoStatus, JSON.stringify(histArr), agora, id]
      );
      const atualizado = await dbGet('SELECT * FROM comercial_aprovacoes_valores WHERE id = ?', [id]);
      res.json({ success: true, aprovacao: atualizado });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // DELETE /api/comercial/aprovacoes-valores/:id — Exclusão exclusiva thais.ricci (modo Administrador)
  app.delete('/api/comercial/aprovacoes-valores/:id', authenticateToken, async (req, res) => {
    try {
      const ctx = resolverContextoUsuarioComercial
        ? await resolverContextoUsuarioComercial(req.user)
        : { is_thais: false };
      if (!ctx.is_thais) {
        return res.status(403).json({ error: 'Apenas o administrador possui permissão para excluir registros de aprovação.' });
      }
      const id = Number(req.params.id);
      await dbRun('DELETE FROM comercial_aprovacoes_valores WHERE id = ?', [id]);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
};
