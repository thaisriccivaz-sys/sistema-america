const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const fs = require('fs');

// Usar v2 do banco para lidar com o novo schema expandido sem conflito
// Caminho do banco local no repositório (fallback/origem)
const localDbPath = path.join(__dirname, 'data', 'hr_system_v2.sqlite');

// Caminho absoluto configurável via variável de ambiente (Render Disk)
const dbPath = process.env.DATABASE_PATH || localDbPath;

// Garantir que a pasta do banco existe
const dataDir = path.dirname(dbPath);
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

// Limpeza preventiva de arquivos temporários de backup (.backup_tmp) que possam ter enchido o disco persistente
[
    dbPath + '.backup_tmp',
    dbPath + '.backup_tmp-journal',
    dbPath + '.backup_tmp-wal',
    dbPath + '.backup_tmp-shm',
    path.join(dataDir, 'senhas.sqlite.backup_tmp'),
    path.join(dataDir, 'senhas.sqlite.backup_tmp-journal')
].forEach((staleTmp) => {
    try {
        if (fs.existsSync(staleTmp)) {
            const sz = fs.statSync(staleTmp).size;
            fs.unlinkSync(staleTmp);
            console.log(`[DB CLEANUP] Removido arquivo temporário órfão: ${staleTmp} (${(sz / 1024 / 1024).toFixed(2)} MB liberados)`);
        }
    } catch (eClean) {
        console.warn(`[DB CLEANUP] Falha ao remover ${staleTmp}:`, eClean.message);
    }
});

// Auto-migration para o Persistent Disk
if (dbPath !== localDbPath) {
    if (!fs.existsSync(dbPath)) {
        console.log(`[MIGRAÇÃO DISCO] Banco não encontrado no disco persistente: ${dbPath}`);
        if (fs.existsSync(localDbPath)) {
            console.log(`[MIGRAÇÃO DISCO] Copiando banco local (${localDbPath}) para o disco persistente...`);
            fs.copyFileSync(localDbPath, dbPath);
            console.log(`[MIGRAÇÃO DISCO] Cópia concluída com sucesso! O sistema usará o banco do disco de agora em diante.`);
        } else {
            console.warn(`[MIGRAÇÃO DISCO] Banco local também não existe. Será criado um banco vazio no disco.`);
        }
    } else {
        console.log(`[DISCO PERSISTENTE] Usando banco já existente no disco: ${dbPath}`);
    }
} else {
    // Verificação de Segurança (rodando sem Persistent Disk)
    if (!fs.existsSync(dbPath)) {
        console.warn('--- AVISO DE SEGURANÇA ---');
        console.warn(`Banco não encontrado em: ${dbPath}`);
        console.warn('Um novo banco vazio será criado se você continuar.');
    }
}

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Erro fatal ao conectar ao banco de dados SQLite:', err.message);
        process.exit(1);
    } else {
        console.log('--------------------------------------------------');
        console.log('Banco SQLite carregado: backend/data/hr_system_v2.sqlite');
        console.log(`Caminho Real: ${dbPath}`);
        console.log('--------------------------------------------------');
        
        // ─── OTIMIZAÇÕES DE PERFORMANCE SQLite ─────────────────────────────
        // WAL mode: permite leituras simultâneas sem bloquear escritas (melhora drasticamente a velocidade)
        db.run('PRAGMA journal_mode = WAL;');
        // Cache de 8MB em memória para reduzir leituras de disco sem estourar memória do Render
        db.run('PRAGMA cache_size = -8000;');
        // FULL garante que cada escrita seja confirmada no disco antes de retornar "sucesso".
        // Isso evita perda de dados quando o servidor reinicia por OOM (Out of Memory) no Render.
        db.run('PRAGMA synchronous = FULL;');
        // Armazena tabelas temporárias em memória
        db.run('PRAGMA temp_store = MEMORY;');
        // Desabilitado mmap (0) para garantir que não vai estourar o limite de 512MB do Render
        db.run('PRAGMA mmap_size = 0;');
        db.run('PRAGMA wal_checkpoint(TRUNCATE);', (errCk) => {
            if (errCk) console.warn('[DB] Aviso no wal_checkpoint inicial:', errCk.message);
            else console.log('[DB] WAL checkpoint (TRUNCATE) concluído com sucesso.');
        });
        console.log('[DB] PRAGMAs aplicados: WAL + synchronous=FULL (durabilidade garantida).');
        // ────────────────────────────────────────────────────────────────────
        
        db.serialize(() => {
            // [MIGRAÇÃO] Excluir departamento 1378 (Recursos Humanos) permanentemente a pedido do usuário
            db.run(`DELETE FROM departamentos WHERE id = 1378`);
            
            // [MIGRAÇÃO] Excluir departamento comercial criado com código errado
            db.run(`DELETE FROM departamentos WHERE id = 45701`);

            // Tabela de Usuários (Acesso)
            db.run(`
                CREATE TABLE IF NOT EXISTS usuarios (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL UNIQUE,
                    password_hash TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'Operacional',
                    page_bookmarks TEXT DEFAULT '[]'
                )
            `);
            
            // Adiciona a coluna page_bookmarks se a tabela já existir e a coluna não existir
            db.run(`ALTER TABLE usuarios ADD COLUMN page_bookmarks TEXT DEFAULT '[]'`, (err) => {
                // Erro esperado se a coluna já existir
            });
            
            // Cria um usuário admin padrão se a tabela estiver vazia
            db.get("SELECT COUNT(*) as count FROM usuarios", (err, row) => {
                if (!err && row.count === 0) {
                    const bcrypt = require('bcryptjs');
                    const hash = bcrypt.hashSync('admin123', 10);
                    db.run("INSERT INTO usuarios (username, password_hash, role) VALUES ('admin', ?, 'Administrador')", [hash]);
                    console.log("[DB] Usuário admin padrão criado. Login: admin / admin123");
                }
            });

            // Tabela de Configurações (Cargos)
            db.run(`
                CREATE TABLE IF NOT EXISTS cargos (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome TEXT NOT NULL UNIQUE
                )
            `);

            // Tabela de Configurações (Departamentos)
            db.run(`
                CREATE TABLE IF NOT EXISTS departamentos (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome TEXT NOT NULL UNIQUE
                )
            `);

            // Tabela de Colaboradores (Expandida com Emergência)
            db.run(`
                CREATE TABLE IF NOT EXISTS colaboradores (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome_completo TEXT NOT NULL,
                    cpf TEXT NOT NULL UNIQUE,
                    rg TEXT,
                    data_nascimento TEXT,
                    estado_civil TEXT,
                    nacionalidade TEXT,
                    nome_mae TEXT,
                    nome_pai TEXT,
                    telefone TEXT,
                    email TEXT,
                    endereco TEXT,
                    cargo TEXT,
                    departamento TEXT,
                    data_admissao TEXT,
                    tipo_contrato TEXT,
                    salario REAL,
                    status TEXT DEFAULT 'Ativo',
                    foto_path TEXT,
                    contato_emergencia_nome TEXT,
                    contato_emergencia_telefone TEXT,
                    contato_emergencia2_nome TEXT,
                    contato_emergencia2_telefone TEXT,
                    cnh_numero TEXT,
                    cnh_vencimento TEXT,
                    cnh_categoria TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            // Tabela de Dependentes (Expandida)
            db.run(`
                CREATE TABLE IF NOT EXISTS dependentes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    colaborador_id INTEGER NOT NULL,
                    nome TEXT NOT NULL,
                    cpf TEXT,
                    data_nascimento TEXT,
                    grau_parentesco TEXT,
                    FOREIGN KEY (colaborador_id) REFERENCES colaboradores (id) ON DELETE CASCADE
                )
            `);

            // Tabela de Documentos / Prontuário Digital
            db.run(`
                CREATE TABLE IF NOT EXISTS documentos (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    colaborador_id INTEGER NOT NULL,
                    tab_name TEXT NOT NULL, -- Ex: '01. Ficha Cadastral', '02. Contratos', etc.
                    document_type TEXT NOT NULL, -- Ex: 'RG/CPF', 'Contrato de Trabalho'
                    file_name TEXT NOT NULL,
                    file_path TEXT NOT NULL,
                    year TEXT,
                    month TEXT,
                    upload_date DATETIME DEFAULT CURRENT_TIMESTAMP,
                    vencimento TEXT,
                    assinafy_id TEXT, -- ID no sistema Assinafy
                    assinafy_status TEXT DEFAULT 'Nenhum', -- Pendente, Assinado, etc.
                    FOREIGN KEY (colaborador_id) REFERENCES colaboradores (id) ON DELETE CASCADE
                )
            `);

            db.run(`
                CREATE TABLE IF NOT EXISTS treinamentos (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome TEXT NOT NULL,
                    tipo TEXT DEFAULT 'treinamento',
                    departamentos TEXT,
                    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            db.run(`
                CREATE TABLE IF NOT EXISTS treinamento_colaboradores (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    colaborador_id INTEGER NOT NULL,
                    treinamento_id INTEGER NOT NULL,
                    concluido INTEGER DEFAULT 0,
                    data_conclusao DATETIME,
                    assinatura_path TEXT,
                    selfie_path TEXT,
                    instrutor_nome TEXT,
                    UNIQUE(colaborador_id, treinamento_id),
                    FOREIGN KEY (colaborador_id) REFERENCES colaboradores (id) ON DELETE CASCADE,
                    FOREIGN KEY (treinamento_id) REFERENCES treinamentos (id) ON DELETE CASCADE
                )
            `);

            // Tabela de Auditoria de Assinaturas (GPS, IP, Hash)
            db.run(`
                CREATE TABLE IF NOT EXISTS assinaturas_auditoria (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    documento_id INTEGER NOT NULL,
                    document_type TEXT NOT NULL,
                    colaborador_id INTEGER NOT NULL,
                    colaborador_nome TEXT,
                    gps_lat TEXT,
                    gps_lon TEXT,
                    dispositivo TEXT,
                    ip_address TEXT,
                    hash_assinatura TEXT,
                    pesquisa_token TEXT,
                    pesquisa_respondida_em DATETIME,
                    data_assinatura DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            // Tabela de Histórico de Alterações (Automações / Logs)
            db.run(`
                CREATE TABLE IF NOT EXISTS historico_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER,
                    action TEXT NOT NULL,
                    entity_type TEXT NOT NULL, -- Ex: 'colaborador', 'documento'
                    entity_id INTEGER,
                    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES usuarios (id)
                )
            `);
            
            // Tabela de Estoque
            db.run(`
                CREATE TABLE IF NOT EXISTS estoque (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome TEXT NOT NULL,
                    departamento TEXT NOT NULL,
                    categoria TEXT NOT NULL,
                    quantidade_atual INTEGER DEFAULT 0,
                    quantidade_minima INTEGER DEFAULT 0,
                    quantidade_maxima INTEGER DEFAULT 0,
                    foto_base64 TEXT,
                    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
                    atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `, () => {
                // Tabela de Histórico de Movimentações
                db.run(`
                    CREATE TABLE IF NOT EXISTS estoque_historico (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        estoque_id INTEGER NOT NULL,
                        quantidade INTEGER NOT NULL,
                        tipo TEXT NOT NULL, 
                        usuario TEXT NOT NULL,
                        motivo TEXT NOT NULL,
                        data_hora DATETIME DEFAULT CURRENT_TIMESTAMP,
                        FOREIGN KEY(estoque_id) REFERENCES estoque(id)
                    )
                `);

                // Migration: add foto_base64 if it doesn't exist
                db.run('ALTER TABLE estoque ADD COLUMN foto_base64 TEXT', (err) => { /* ignore if already exists */ });
                
                // Seed de Estoque
                db.get('SELECT count(*) as count FROM estoque', [], (err, row) => {
                    if (!err && row.count === 0) {
                        const itensIniciais = [
                            { n: 'Capacete', c: 'EPI' },
                            { n: 'Protetor auditivo', c: 'EPI' },
                            { n: 'Óculos de proteção', c: 'EPI' },
                            { n: 'Máscara PFF2', c: 'EPI' },
                            { n: 'Respirador purificador de ar', c: 'EPI' },
                            { n: 'Refil do respirador purificador', c: 'EPI' },
                            { n: 'Capa de chuva', c: 'EPI' },
                            { n: 'Luva de neolatex EXG', c: 'EPI' },
                            { n: 'Luva nitrílica', c: 'EPI' },
                            { n: 'Luva de helanca', c: 'EPI' },
                            { n: 'Bota de PVC', c: 'EPI' },
                            { n: 'Bota bico de aço', c: 'EPI' },
                            { n: 'Protetor solar FPS30', c: 'EPI' },
                            { n: 'Colete refletivo', c: 'EPI' },
                            { n: 'Boné', c: 'Uniforme' },
                            { n: 'Camiseta manga curta', c: 'Uniforme' },
                            { n: 'Camiseta manga longa', c: 'Uniforme' },
                            { n: 'Calça', c: 'Uniforme' },
                            { n: 'Luva de neolatex', c: 'EPI' },
                            { n: 'Avental impermeável', c: 'EPI' },
                            { n: 'Sapato antiderrapante', c: 'EPI' },
                            { n: 'Máscara de solda', c: 'EPI' },
                            { n: 'Avental de raspa', c: 'EPI' },
                            { n: 'Luva de raspa', c: 'EPI' },
                            { n: 'Máscara respirador facial com filtro', c: 'EPI' },
                            { n: 'Camiseta branca', c: 'Uniforme' },
                            { n: 'Camiseta polo preta', c: 'Uniforme' },
                            { n: 'Camiseta polo preta manga longa', c: 'Uniforme' },
                            { n: 'Camiseta polo roxa', c: 'Uniforme' },
                            { n: 'Porta canetas', c: 'Itens de Escritório' },
                            { n: 'Porta arquivos de mesa', c: 'Itens de Escritório' },
                            { n: 'Mouse pad ergonômico', c: 'Itens de Escritório' },
                            { n: 'Apoio ergonômico de teclado', c: 'Itens de Escritório' },
                            { n: 'Suporte ergonômico de pés', c: 'Itens de Escritório' },
                            { n: 'Apoio notebook', c: 'Itens de Escritório' },
                            { n: 'Fone de ouvido', c: 'Itens de Escritório' }
                        ];

                        const stmt = db.prepare('INSERT INTO estoque (nome, departamento, categoria) VALUES (?, ?, ?)');
                        itensIniciais.forEach(item => {
                            stmt.run([item.n, 'RH', item.c]);
                        });
                        stmt.finalize();
                        console.log('Seed de estoque concluído com sucesso!');
                    }
                });
            });            // Auto-Migration Silenciosa para Bancos Existentes
            db.run("ALTER TABLE colaboradores ADD COLUMN contato_emergencia_nome TEXT", (err) => { /* Ignora se já existir */ });
            db.run("ALTER TABLE colaboradores ADD COLUMN contato_emergencia_telefone TEXT", (err) => { /* Ignora se já existir */ });
            db.run("ALTER TABLE colaboradores ADD COLUMN contato_emergencia2_nome TEXT", (err) => { /* Ignora se já existir */ });
            db.run("ALTER TABLE colaboradores ADD COLUMN contato_emergencia2_telefone TEXT", (err) => { /* Ignora se já existir */ });
            db.run("ALTER TABLE colaboradores ADD COLUMN cnh_numero TEXT", (err) => { /* Ignora se já existir */ });
            db.run("ALTER TABLE colaboradores ADD COLUMN cnh_vencimento TEXT", (err) => { /* Ignora se já existir */ });
            db.run("ALTER TABLE colaboradores ADD COLUMN cnh_categoria TEXT", (err) => { /* Ignora se já existir */ });
            
            // Novos campos da ficha de registro adicionais
            const novosCampos = [
                'matricula_esocial', 'numero_registro', 'local_nascimento', 'rg_orgao', 'rg_data_emissao', 'rg_tipo',
                'titulo_eleitoral', 'titulo_zona', 'titulo_secao',
                'ctps_numero', 'ctps_serie', 'ctps_uf', 'ctps_data_expedicao',
                'pis', 'cor_raca', 'sexo', 'grau_instrucao', 'cbo',
                'certificado_militar', 'militar_categoria', 'deficiencia',
                'fgts_opcao', 'banco_nome', 'banco_agencia', 'banco_conta',
                'escala_tipo', 'escala_folgas',
                'horario_entrada', 'horario_saida', 'intervalo_entrada', 'intervalo_saida',
                'sabado_entrada', 'sabado_saida',
                'meio_transporte', 'valor_transporte', 'transporte_placa',
                'faculdade_participa', 'faculdade_curso_id', 'faculdade_data_inicio', 'faculdade_data_termino',
                'academia_participa', 'academia_data_inicio',
                'terapia_participa', 'terapia_data_inicio',
                'celular_participa', 'celular_data',
                'chaves_participa', 'chaves_data',
                'ferias_programadas_inicio', 'ferias_programadas_fim',
                'alergias'
            ];
            novosCampos.forEach(campo => {
                db.run(`ALTER TABLE colaboradores ADD COLUMN ${campo} TEXT`, (err) => {});
            });

            // Adicionar coluna documentos_obrigatorios à tabela cargos (legado, mantida por compatibilidade)
            db.run(`ALTER TABLE cargos ADD COLUMN documentos_obrigatorios TEXT`, (err) => {});
            db.run(`ALTER TABLE cargos ADD COLUMN departamento TEXT`, (err) => {});
            db.run(`ALTER TABLE documentos ADD COLUMN vencimento TEXT`, (err) => {});
            // Adicionar coluna 'tipo' à tabela departamentos (Administrativo | Operacional)
            db.run(`ALTER TABLE departamentos ADD COLUMN tipo TEXT DEFAULT 'Operacional'`, (err) => {});
            db.run(`ALTER TABLE departamentos ADD COLUMN responsavel_nome TEXT`, (err) => {});
            db.run(`ALTER TABLE departamentos ADD COLUMN responsavel_id INTEGER`, (err) => {});

            // Tabela de documentos por cargo (nova arquitetura - join table)
            db.run(`
                CREATE TABLE IF NOT EXISTS cargo_documentos (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    cargo_id INTEGER NOT NULL,
                    documento TEXT NOT NULL,
                    UNIQUE(cargo_id, documento),
                    FOREIGN KEY(cargo_id) REFERENCES cargos(id) ON DELETE CASCADE
                )
            `, (err) => {
                if (err) { console.error('Erro ao criar cargo_documentos:', err.message); }
                else { console.log('Tabela cargo_documentos OK.'); }
            });

            // Tabela de Escalas de Trabalho
            db.run(`
                CREATE TABLE IF NOT EXISTS escalas (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome TEXT NOT NULL,
                    tipo TEXT NOT NULL,
                    dias_folga TEXT,
                    carga_horaria TEXT DEFAULT '44',
                    observacoes TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);
            
            db.get("SELECT COUNT(*) as count FROM escalas", [], (err, row) => {
                if (err) return;
                if (row && row.count === 0) {
                    db.run(`INSERT INTO escalas (nome, tipo, dias_folga, observacoes) VALUES
                        ('Seg à Sábado trabalhando horas iguais', 'padrao_seis_dias', '["Dom"]', 'Trabalha 6 dias, horas divididas igualmente. Folga aos Domingos.'),
                        ('Seg à Sexta horas iguais e sábado trabalhando 4 horas', 'padrao_sab_4h', '["Dom"]', 'Seg-Sex normal. Sábado 4 horas. Folga Domingos.'),
                        ('Seg a Sexta horas iguais e sábados alternados (compensados)', 'padrao_sab_alternado', '["Dom"]', 'Trabalha Seg-Sex. Sábados alternados (quando não trabalhado, é compensado na semana). Folga Domingos.'),
                        ('Folga 2 dias na semana (Revezamento)', 'escala_duas_folgas', '["Ter", "Qua"]', 'Ex: folga Ter/Qua. Trabalha de Qui a Seg. Limitado a 2 domingos trabalhados, o 3º folga (anulando a folga de terça naquele cenário, validando apenas a de quarta).')
                    `);
                }
            });

            // Adicionar escala Seg à Sexta caso não exista (Migration)
            db.get("SELECT COUNT(*) as count FROM escalas WHERE tipo = 'padrao_seg_sexta'", [], (err, row) => {
                if (err) return;
                if (row && row.count === 0) {
                    db.run(`INSERT INTO escalas (nome, tipo, dias_folga, observacoes) VALUES
                        ('Seg à Sexta', 'padrao_seg_sexta', '["Sáb","Dom"]', 'Trabalha 5 dias na semana. Folga aos Sábados e Domingos.')
                    `);
                }
            });


            // Tabela de Cursos de Faculdade
            db.run(`
                CREATE TABLE IF NOT EXISTS cursos_faculdade (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome_curso TEXT NOT NULL,
                    instituicao TEXT NOT NULL,
                    tempo_curso TEXT,
                    valor_mensalidade REAL,
                    data_inicio TEXT,
                    data_termino_prevista TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            db.run(`
                CREATE TABLE IF NOT EXISTS chaves (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome_chave TEXT NOT NULL
                )
            `);

            db.run(`
                CREATE TABLE IF NOT EXISTS colaborador_chaves (
                    colaborador_id INTEGER,
                    chave_id INTEGER,
                    data_entrega TEXT,
                    FOREIGN KEY(colaborador_id) REFERENCES colaboradores(id),
                    FOREIGN KEY(chave_id) REFERENCES chaves(id)
                )
            `);

            // Tabela de Geradores de Documentos (Contratos Padrão)
            db.run(`
                CREATE TABLE IF NOT EXISTS geradores (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome TEXT NOT NULL UNIQUE,
                    conteudo TEXT,
                    variaveis TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if(err) return;
                const autorizacaoHTML = `
<p style="text-align: justify; font-size: 14px; line-height: 1.5;">Pelo presente instrumento, autorizo a empresa AMERICA RENTAL EQUIPAMENTOS LTDA, situada na Rua Saldo da Divisa, nº 97, CEP 07242-300, Parque Alvorada - Guarulhos SP, Inscrita no CNPJ sob o nº 03.434.448/0001-01, autorizo o desconto descrito abaixo:</p>
<br/>
<p style="font-size: 14px; line-height: 1.6;"><strong>Descrição:</strong> {MODAL_DESCRICAO}</p>
<p style="font-size: 14px; line-height: 1.6;"><strong>Valor:</strong> R$ {MODAL_VALOR}</p>
<p style="font-size: 14px; line-height: 1.6;"><strong>Parcelamento:</strong> ( {PARCELA_1} ) 1x &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ( {PARCELA_2} ) 2x &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ( {PARCELA_3} ) 3x &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; <b>- Valor Parcela: R$ {MODAL_VALOR_PARCELA}</b></p>
<br/><br/><br/><br/>
<div style="text-align: center; margin-top: 50px;">
    ___________________________________________________<br/>
    <b>{NOME_COMPLETO}</b><br/>
    CPF: {CPF}
</div>
`;
                const osHTML = `
<h2 style="text-align: center; margin-bottom: 15px; font-size: 16px;">CONTRATO DE AUXÍLIO FACULDADE</h2>
<div style="background-color: #d1d5db; padding: 10px 20px; font-weight: bold; margin-bottom: 25px; display: flex; justify-content: space-between; font-size: 14px;">
  <span>AMÉRICA RENTAL EQUIPAMENTOS LTDA</span>
  <span>ORDEM DE SERVIÇO</span>
  <span>NR01</span>
</div>

<p style="margin-bottom: 5px; font-size: 14px;"><strong>COLABORADOR:</strong> <span style="font-size: 16px; font-weight: bold; border-bottom: 1px solid #000; padding-bottom: 2px;">{NOME_COMPLETO}</span></p>
<p style="margin-bottom: 25px; margin-left: 50px; font-size: 14px;">Cargo: <strong>{CARGO}</strong></p>

<!-- BLOCO 1 -->
<div style="border: 2px solid #000; margin-bottom: 20px;">
   <div style="background-color: #e5e7eb; padding: 8px 10px; font-weight: bold; font-size: 12px; border-bottom: 2px solid #000;">DESCRIÇÃO DA ATIVIDADE:</div>
   <div style="padding: 15px 10px; text-align: justify; font-size: 12px; line-height: 1.5; color: #1f2937;">
      Fazer sucção com equipamento apropriado dos dejetos dos banheiros; repor os desodorantes; efetuar lavagem e secagem dos mesmos e efetuar a carga e descarga dos banheiros químicos nos caminhões e nos locais definidos em eventos e espaços, executar atividades conforme orientações e prioridades dos serviços definidos pelo seu superior imediato, normas e procedimentos internos, desenvolver demais atividades relacionadas ao setor, prezar pela organização do setor de trabalho. Atividades desenvolvidas em ambiente externo.
   </div>
</div>

<!-- BLOCO 2 -->
<div style="border: 2px solid #000; margin-bottom: 20px;">
   <div style="background-color: #e5e7eb; padding: 8px 10px; font-weight: bold; font-size: 12px; border-bottom: 2px solid #000;">DESCRIÇÃO DOS RISCOS AMBIENTAIS:</div>
   <div style="padding: 15px 10px; font-size: 12px; line-height: 1.8; color: #1f2937;">
      <b>Físico:</b> Ruído | Umidade<br/>
      <b>Químico:</b> Produtos Domissaneantes<br/>
      <b>Biológicos:</b> Microorganismos Infecciosos<br/>
      <b>Ergonômicos:</b> Posturas Inadequadas / Posições Incômodas | Esforço Físico<br/>
      <b>Acidentes:</b> Queda de objetos sobre a cabeça | Acidente de trânsito | Quedas de nível diferente (menor que 2m) | Escorregar em pisos umedecidos ou molhados | Respingos de resíduos e produtos saneantes
   </div>
</div>

<!-- BLOCO 3 -->
<div style="border: 2px solid #000; margin-bottom: 30px;">
   <div style="background-color: #e5e7eb; padding: 8px 10px; font-weight: bold; font-size: 12px; border-bottom: 2px solid #000;">MEDIDAS PREVENTIVAS EPIS:</div>
   <div style="padding: 15px 10px; font-size: 12px; line-height: 1.5; color: #1f2937;">
      Máscara descartável | Luvas de látex ou nitrílicas | Óculos de proteção contra respingos | Calçados de segurança | Camiseta | Calça | Capacete | Protetor auditivo | Protetor solar | Luva de helanca
   </div>
</div>
`;
                // Antes de inserir os geradores padrão, garante que a tabela de geradores excluídos existe
                db.run(`CREATE TABLE IF NOT EXISTS geradores_excluidos (nome TEXT PRIMARY KEY)`, () => {
                    db.get("SELECT id FROM geradores WHERE nome = 'Autorização de Desconto em Folha'", [], (e, row) => {
                        if (!row) {
                            db.get("SELECT nome FROM geradores_excluidos WHERE nome = 'Autorização de Desconto em Folha'", [], (e2, deleted) => {
                                if (!deleted) db.run("INSERT INTO geradores (nome, conteudo, variaveis) VALUES ('Autorização de Desconto em Folha', ?, '[]')", autorizacaoHTML);
                            });
                        }
                    });
                });
            });

            // Tabela de Faltas (ausências sem justificativa)
            db.run(`
                CREATE TABLE IF NOT EXISTS faltas (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    colaborador_id INTEGER NOT NULL,
                    data_falta TEXT NOT NULL,
                    turno TEXT NOT NULL DEFAULT 'Dia todo',
                    observacao TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (colaborador_id) REFERENCES colaboradores (id) ON DELETE CASCADE
                )
            `);

            // Tabela Multas Logística
            db.run(`
                CREATE TABLE IF NOT EXISTS multas_logistica (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    motorista_id INTEGER,
                    motorista_nome TEXT,
                    data_infracao TEXT,
                    hora_infracao TEXT,
                    numero_ait TEXT,
                    motivo TEXT,
                    valor_multa TEXT,
                    pontuacao INTEGER DEFAULT 0,
                    status TEXT DEFAULT 'Em conferência',
                    observacao TEXT,
                    link_formulario TEXT,
                    documento_path TEXT,
                    documento_nome TEXT,
                    parcelas INTEGER DEFAULT 1,
                    placa TEXT,
                    local_infracao TEXT,
                    monaco_uuid TEXT,
                    status_monaco TEXT,
                    termo_desconto_base64 TEXT,
                    termo_desconto_nome TEXT,
                    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
                    atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            // Tabela de Avaliações
            db.run(`
                CREATE TABLE IF NOT EXISTS avaliacoes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    colaborador_id INTEGER NOT NULL,
                    tipo TEXT NOT NULL DEFAULT 'desempenho',
                    ano INTEGER NOT NULL,
                    trimestre INTEGER NOT NULL,
                    respostas_json TEXT NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(colaborador_id, ano, trimestre, tipo),
                    FOREIGN KEY (colaborador_id) REFERENCES colaboradores (id) ON DELETE CASCADE
                )
            `);

            // Tabela de Configurações de Notificações
            db.run(`
                CREATE TABLE IF NOT EXISTS config_notificacoes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    tipo TEXT NOT NULL,
                    usuario_id INTEGER NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(tipo, usuario_id),
                    FOREIGN KEY(usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
                )
            `);
            
            // Tabela para Notificações Pessoais de Usuários
            db.run(`
                CREATE TABLE IF NOT EXISTS notificacoes_usuarios (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    usuario_id INTEGER NOT NULL,
                    tipo TEXT,
                    mensagem TEXT,
                    dados TEXT,
                    lida INTEGER DEFAULT 0,
                    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY(usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
                )
            `);
            // Tabela de Tokens para Upload Externo de CND
            db.run(`
                CREATE TABLE IF NOT EXISTS cnd_upload_tokens (
                    token TEXT PRIMARY KEY,
                    cnd_nome TEXT NOT NULL,
                    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            // Tabelas de Notificações de Diretoria e Logística
            db.run(`
                CREATE TABLE IF NOT EXISTS diretoria_notificacoes_pendentes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    tipo TEXT,
                    mensagem TEXT,
                    link TEXT,
                    lido INTEGER DEFAULT 0,
                    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);
            db.run(`
                CREATE TABLE IF NOT EXISTS logistica_notificacoes_pendentes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    tipo TEXT,
                    mensagem TEXT,
                    link TEXT,
                    lido INTEGER DEFAULT 0,
                    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            // Tabela de Histórico de Recibos Gerados
            db.run(`
                CREATE TABLE IF NOT EXISTS recibos_historico (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    mes TEXT NOT NULL,
                    ano TEXT NOT NULL,
                    colaborador_id INTEGER NOT NULL,
                    dias_trabalhados INTEGER,
                    dias_vr INTEGER,
                    faltas INTEGER,
                    dias_extra INTEGER,
                    valor_vr TEXT,
                    apuracao_diaria TEXT,
                    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(colaborador_id, mes, ano),
                    FOREIGN KEY (colaborador_id) REFERENCES colaboradores (id) ON DELETE CASCADE
                )
            `);

            // Inserir Cargo "Motorista" fixo se não existir e não tiver sido excluído
            db.run("CREATE TABLE IF NOT EXISTS cargos_excluidos (nome TEXT PRIMARY KEY)", () => {
                db.run("INSERT INTO cargos (nome) SELECT 'Motorista' WHERE NOT EXISTS (SELECT 1 FROM cargos WHERE nome='Motorista') AND NOT EXISTS (SELECT 1 FROM cargos_excluidos WHERE nome='Motorista')");
            });
            
            db.run("CREATE TABLE IF NOT EXISTS departamentos_excluidos (nome TEXT PRIMARY KEY)", () => {
                db.run("INSERT OR IGNORE INTO departamentos_excluidos (nome) VALUES ('Ajudante')");
                // Inserir departamentos padrões respeitando a blacklist
                const depts = ['Motorista', 'Ajudante Pátio', 'Manutenção', 'Financeiro', 'Comercial', 'Administrativo', 'Logística', 'Recursos Humanos', 'Liderança', 'Limpeza'];
                depts.forEach(d => {
                    db.run("INSERT INTO departamentos (nome) SELECT ? WHERE NOT EXISTS (SELECT 1 FROM departamentos WHERE nome=?) AND NOT EXISTS (SELECT 1 FROM departamentos_excluidos WHERE nome=?)", [d, d, d]);
                });
                // Migration: remover definitivamente o departamento 'Ajudante' se ainda existir
                db.run("DELETE FROM departamentos WHERE nome = 'Ajudante'");
            });
            db.run("DELETE FROM cargos WHERE LOWER(TRIM(nome)) = 'teste 3'");
            db.run("DELETE FROM departamentos WHERE LOWER(TRIM(nome)) = 'teste'");
            // Migration: excluir permanentemente o colaborador de teste (CPF 555.555.555-55)
            db.run("DELETE FROM colaboradores WHERE cpf = '555.555.555-55'", (err) => {
                if (!err) console.log('[MIGRAÇÃO] Colaborador de teste (CPF 555.555.555-55) excluído permanentemente.');
            });

            // Migrações para adicionar colunas se não existirem
            db.serialize(() => {
                // Colaborador_chaves
                db.all("PRAGMA table_info(colaborador_chaves)", (err, rows) => {
                    if (err || !rows) return;
                    const cols = rows.map(r => r.name);
                    if (!cols.includes('data_entrega')) db.run("ALTER TABLE colaborador_chaves ADD COLUMN data_entrega TEXT", (err) => {});
                });

                // Colaboradores
                db.all("PRAGMA table_info(colaboradores)", (err, rows) => {
                    if (err || !rows) return;
                    const cols = rows.map(r => r.name);
                    db.serialize(() => {
                        if (!cols.includes('rg_tipo')) db.run("ALTER TABLE colaboradores ADD COLUMN rg_tipo TEXT DEFAULT 'RG'", (err) => {});
                        if (!cols.includes('aso_email_enviado')) db.run("ALTER TABLE colaboradores ADD COLUMN aso_email_enviado TEXT", (err) => {});
                        if (!cols.includes('aso_exame_data')) db.run("ALTER TABLE colaboradores ADD COLUMN aso_exame_data TEXT", (err) => {});
                        if (!cols.includes('aso_assinafy_link')) db.run("ALTER TABLE colaboradores ADD COLUMN aso_assinafy_link TEXT", (err) => {});
                        if (!cols.includes('aso_exames_assinafy_link')) db.run("ALTER TABLE colaboradores ADD COLUMN aso_exames_assinafy_link TEXT", (err) => {});
                        if (!cols.includes('foto_base64')) db.run("ALTER TABLE colaboradores ADD COLUMN foto_base64 TEXT", (err) => {});
                        if (!cols.includes('admissao_contabil_enviada_em')) db.run("ALTER TABLE colaboradores ADD COLUMN admissao_contabil_enviada_em DATETIME", (err) => {});
                        if (!cols.includes('admissao_contabil_anexos')) db.run("ALTER TABLE colaboradores ADD COLUMN admissao_contabil_anexos TEXT", (err) => {});
                        if (!cols.includes('brigadista_participa')) db.run("ALTER TABLE colaboradores ADD COLUMN brigadista_participa TEXT DEFAULT 'Não'", (err) => {});
                        if (!cols.includes('brigadista_validade')) db.run("ALTER TABLE colaboradores ADD COLUMN brigadista_validade TEXT", (err) => {});
                        if (!cols.includes('habilitacao_b')) db.run("ALTER TABLE colaboradores ADD COLUMN habilitacao_b TEXT", (err) => {});
                        if (!cols.includes('habilitacao_b_data')) db.run("ALTER TABLE colaboradores ADD COLUMN habilitacao_b_data TEXT", (err) => {});
                        if (!cols.includes('habilitacao_d')) db.run("ALTER TABLE colaboradores ADD COLUMN habilitacao_d TEXT", (err) => {});
                        if (!cols.includes('habilitacao_d_data')) db.run("ALTER TABLE colaboradores ADD COLUMN habilitacao_d_data TEXT", (err) => {});
                        if (!cols.includes('email_corporativo')) db.run("ALTER TABLE colaboradores ADD COLUMN email_corporativo TEXT", (err) => {});
                        if (!cols.includes('escala_ciclo_inicio')) db.run("ALTER TABLE colaboradores ADD COLUMN escala_ciclo_inicio TEXT", (err) => {}); // Data de referência para ciclo Domingo de Lei
                        if (!cols.includes('faz_apontamento')) db.run("ALTER TABLE colaboradores ADD COLUMN faz_apontamento INTEGER DEFAULT 0", (err) => {}); // Supervisão que faz apontamento de ponto
                        if (!cols.includes('destaque_equipe')) db.run("ALTER TABLE colaboradores ADD COLUMN destaque_equipe INTEGER DEFAULT 0", (err) => {});
                        if (!cols.includes('motorista_avaliador')) db.run("ALTER TABLE colaboradores ADD COLUMN motorista_avaliador TEXT DEFAULT 'Não'", (err) => {});
                    });
                });

                // Multas Logística
                db.all("PRAGMA table_info(multas_logistica)", (err, rows) => {
                    if (err || !rows) return;
                    const cols = rows.map(r => r.name);
                    if (!cols.includes('parcelas')) db.run("ALTER TABLE multas_logistica ADD COLUMN parcelas INTEGER DEFAULT 1", (err) => {});
                    if (!cols.includes('placa')) db.run("ALTER TABLE multas_logistica ADD COLUMN placa TEXT", (err) => {});
                    if (!cols.includes('local_infracao')) db.run("ALTER TABLE multas_logistica ADD COLUMN local_infracao TEXT", (err) => {});
                    if (!cols.includes('created_by_id')) db.run("ALTER TABLE multas_logistica ADD COLUMN created_by_id INTEGER", (err) => {});
                    if (!cols.includes('created_by_nome')) db.run("ALTER TABLE multas_logistica ADD COLUMN created_by_nome TEXT", (err) => {});
                    if (!cols.includes('monaco_uuid')) db.run("ALTER TABLE multas_logistica ADD COLUMN monaco_uuid TEXT", (err) => {});
                    if (!cols.includes('status_monaco')) db.run("ALTER TABLE multas_logistica ADD COLUMN status_monaco TEXT", (err) => {});
                    if (!cols.includes('termo_desconto_base64')) db.run("ALTER TABLE multas_logistica ADD COLUMN termo_desconto_base64 TEXT", (err) => {});
                    if (!cols.includes('termo_desconto_nome')) db.run("ALTER TABLE multas_logistica ADD COLUMN termo_desconto_nome TEXT", (err) => {});
                    if (!cols.includes('termo_desconto_url')) db.run("ALTER TABLE multas_logistica ADD COLUMN termo_desconto_url TEXT", (err) => {});
                    if (!cols.includes('status_rh')) db.run("ALTER TABLE multas_logistica ADD COLUMN status_rh TEXT DEFAULT NULL", (err) => {});
                });

                // Recibos Histórico (Garante a criação da coluna de forma síncrona na fila do serialize)
                db.run("ALTER TABLE recibos_historico ADD COLUMN apuracao_diaria TEXT", (err) => { /* Ignora se já existir */ });

                // Avaliacoes (Migracao estrutural para Drop and Recreate caso a tabela antiga nao tenha 'tipo')
                db.all("PRAGMA table_info(avaliacoes)", (err, rows) => {
                    if (err || !rows) return;
                    const cols = rows.map(r => r.name);
                    if (rows.length > 0 && !cols.includes('tipo')) {
                        db.run("DROP TABLE IF EXISTS avaliacoes", () => {
                            db.run(`
                                CREATE TABLE IF NOT EXISTS avaliacoes (
                                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                                    colaborador_id INTEGER NOT NULL,
                                    tipo TEXT NOT NULL DEFAULT 'desempenho',
                                    ano INTEGER NOT NULL,
                                    trimestre INTEGER NOT NULL,
                                    respostas_json TEXT NOT NULL,
                                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                                    UNIQUE(colaborador_id, ano, trimestre, tipo),
                                    FOREIGN KEY (colaborador_id) REFERENCES colaboradores (id) ON DELETE CASCADE
                                )
                            `, () => {
                                db.run("ALTER TABLE avaliacoes ADD COLUMN situacao TEXT DEFAULT 'finalizado'", () => {});
                                db.run("ALTER TABLE avaliacoes ADD COLUMN responsavel_nome TEXT", () => {});
                            });
                        });
                    } else {
                        // Table already exists, just try to alter
                        db.run("ALTER TABLE avaliacoes ADD COLUMN situacao TEXT DEFAULT 'finalizado'", () => {});
                        db.run("ALTER TABLE avaliacoes ADD COLUMN responsavel_nome TEXT", () => {});
                    }
                });

                // Templates de Avaliação (dinâmicos por departamento)
                db.run(`
                    CREATE TABLE IF NOT EXISTS avaliacao_templates (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        nome TEXT NOT NULL,
                        tipo TEXT NOT NULL DEFAULT 'desempenho',
                        grupo_key TEXT NOT NULL UNIQUE,
                        categorias_json TEXT NOT NULL,
                        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                    )
                `);

                // Documentos
                db.all("PRAGMA table_info(documentos)", (err, rows) => {
                    if (err || !rows) return;
                    const cols = rows.map(r => r.name);
                    if (!cols.includes('assinafy_id')) db.run("ALTER TABLE documentos ADD COLUMN assinafy_id TEXT", (err) => {});
                    if (!cols.includes('assinafy_status')) db.run("ALTER TABLE documentos ADD COLUMN assinafy_status TEXT DEFAULT 'Nenhum'", (err) => {});
                    if (!cols.includes('assinafy_url')) db.run("ALTER TABLE documentos ADD COLUMN assinafy_url TEXT", (err) => {});
                    if (!cols.includes('assinafy_sent_at')) db.run("ALTER TABLE documentos ADD COLUMN assinafy_sent_at DATETIME", (err) => {});
                    if (!cols.includes('signed_file_path')) db.run("ALTER TABLE documentos ADD COLUMN signed_file_path TEXT", (err) => {});
                    if (!cols.includes('assinafy_signed_at')) db.run("ALTER TABLE documentos ADD COLUMN assinafy_signed_at DATETIME", (err) => {});
                    // Campos de periodo do atestado
                    if (!cols.includes('atestado_tipo'))  db.run("ALTER TABLE documentos ADD COLUMN atestado_tipo TEXT", (err) => {});
                    if (!cols.includes('atestado_inicio')) db.run("ALTER TABLE documentos ADD COLUMN atestado_inicio TEXT", (err) => {});
                    if (!cols.includes('atestado_fim'))    db.run("ALTER TABLE documentos ADD COLUMN atestado_fim TEXT", (err) => {});
                    // Indicadores se holerite adiantamento/pagamento/emprestimo foram anexados
                    if (!cols.includes('tem_adiantamento'))    db.run("ALTER TABLE documentos ADD COLUMN tem_adiantamento INTEGER DEFAULT 0", (err) => {});
                    if (!cols.includes('tem_pagamento'))       db.run("ALTER TABLE documentos ADD COLUMN tem_pagamento INTEGER DEFAULT 0", (err) => {});
                    if (!cols.includes('tem_decimo_terceiro')) db.run("ALTER TABLE documentos ADD COLUMN tem_decimo_terceiro INTEGER DEFAULT 0", (err) => {});
                    if (!cols.includes('tem_emprestimo'))   db.run("ALTER TABLE documentos ADD COLUMN tem_emprestimo INTEGER DEFAULT 0", (err) => {});
                    if (!cols.includes('tem_comunicacao'))  db.run("ALTER TABLE documentos ADD COLUMN tem_comunicacao INTEGER DEFAULT 0", (err) => {});
                    // Relatório de Comissão anexado antes do comunicado: guarda a QUANTIDADE de páginas (0 = não anexado)
                    if (!cols.includes('tem_comissao'))     db.run("ALTER TABLE documentos ADD COLUMN tem_comissao INTEGER DEFAULT 0", (err) => {});
                    if (!cols.includes('boleto_financeiro_enviado_em')) db.run("ALTER TABLE documentos ADD COLUMN boleto_financeiro_enviado_em TEXT", (err) => {});
                });
                
                // Geradores
                db.all("PRAGMA table_info(geradores)", (err, rows) => {
                    if (err || !rows) return;
                    const cols = rows.map(r => r.name);
                    if (!cols.includes('tipo')) db.run("ALTER TABLE geradores ADD COLUMN tipo TEXT DEFAULT 'html'", (err) => {});
                    if (!cols.includes('is_sinistro_only')) db.run("ALTER TABLE geradores ADD COLUMN is_sinistro_only INTEGER DEFAULT 0", (err) => {});
                    if (!cols.includes('visibilidade_regra')) db.run("ALTER TABLE geradores ADD COLUMN visibilidade_regra TEXT", (err) => {});
                });
                
                // Frota Manutencoes
                db.all("PRAGMA table_info(frota_manutencoes)", (err, rows) => {
                    if (err || !rows) return;
                    const cols = rows.map(r => r.name);
                    if (!cols.includes('tipo_conclusao')) db.run("ALTER TABLE frota_manutencoes ADD COLUMN tipo_conclusao TEXT DEFAULT 'realizada'", (err) => {});
                    if (!cols.includes('data_inicio')) db.run("ALTER TABLE frota_manutencoes ADD COLUMN data_inicio TEXT", (err) => {});
                });

                // Base64 to R2 URL Migration Columns
                db.all("PRAGMA table_info(treinamento_presenca)", (err, rows) => {
                    if (err || !rows) return;
                    const cols = rows.map(r => r.name);
                    if (!cols.includes('assinatura_url')) db.run("ALTER TABLE treinamento_presenca ADD COLUMN assinatura_url TEXT", (err) => {});
                    if (!cols.includes('selfie_url')) db.run("ALTER TABLE treinamento_presenca ADD COLUMN selfie_url TEXT", (err) => {});
                });
                db.all("PRAGMA table_info(epi_entregas)", (err, rows) => {
                    if (err || !rows) return;
                    const cols = rows.map(r => r.name);
                    if (!cols.includes('assinatura_url')) db.run("ALTER TABLE epi_entregas ADD COLUMN assinatura_url TEXT", (err) => {});
                });
                db.all("PRAGMA table_info(frota_veiculos)", (err, rows) => {
                    if (err || !rows) return;
                    const cols = rows.map(r => r.name);
                    if (!cols.includes('crlv_url')) db.run("ALTER TABLE frota_veiculos ADD COLUMN crlv_url TEXT", (err) => {});
                    if (!cols.includes('foto_url')) db.run("ALTER TABLE frota_veiculos ADD COLUMN foto_url TEXT", (err) => {});
                });
            });

            // Migration: Remover nome do cliente (tudo antes de ':') das observações de logística
            db.run(`UPDATE os_logistica SET observacoes = trim(substr(observacoes, instr(observacoes, ':') + 1)) WHERE observacoes LIKE '%:%'`, (err) => {
                if (err && !err.message.includes('no such table')) console.error('[MIGRAÇÃO] Erro obs:', err.message);
            });
            db.run(`UPDATE os_logistica SET observacoes_internas = trim(substr(observacoes_internas, instr(observacoes_internas, ':') + 1)) WHERE observacoes_internas LIKE '%:%'`, (err) => {
                if (err && !err.message.includes('no such table')) console.error('[MIGRAÇÃO] Erro obs_internas:', err.message);
            });

            // Migration: Atualizar nomes de produtos SLX e EXL para ELX
            db.run(`UPDATE os_logistica SET produtos = REPLACE(produtos, '"SLX ', '"ELX ') WHERE produtos LIKE '%"SLX %'`, (err) => {});
            db.run(`UPDATE os_logistica SET produtos = REPLACE(produtos, '"EXL ', '"ELX ') WHERE produtos LIKE '%"EXL %'`, (err) => {});
            db.run(`UPDATE os_logistica SET produtos = REPLACE(produtos, '"SLX"', '"ELX"') WHERE produtos LIKE '%"SLX"%'`, (err) => {});
            db.run(`UPDATE os_logistica SET produtos = REPLACE(produtos, '"EXL"', '"ELX"') WHERE produtos LIKE '%"EXL"%'`, (err) => {});

            // Migration: Atualizar contratos das OS a partir da planilha
            try {
                const fs = require('fs');
                const path = require('path');
                const migPath = path.join(__dirname, 'contratos_migracao.json');
                if (fs.existsSync(migPath)) {
                    const contratos = JSON.parse(fs.readFileSync(migPath, 'utf8'));
                    db.get("SELECT name FROM sqlite_master WHERE type='table' AND name='migracao_contratos_feita'", (err, row) => {
                        if (!row) {
                            db.run("CREATE TABLE migracao_contratos_feita (id INTEGER PRIMARY KEY)", () => {
                                let count = 0;
                                contratos.forEach(c => {
                                    db.run("UPDATE os_logistica SET contrato = ? WHERE numero_os = ?", [c.contrato, c.os], (errUpdate) => {
                                        if (errUpdate && !errUpdate.message.includes('no such table')) {
                                            console.error('[MIGRAÇÃO] Erro ao atualizar contrato OS:', c.os, errUpdate.message);
                                        }
                                    });
                                });
                                console.log(`[MIGRAÇÃO] Rotina de vinculação iniciada para ${contratos.length} OSs com contratos.`);
                            });
                        }
                    });
                }
            } catch (e) {
                console.error('[MIGRAÇÃO] Erro ao processar contratos_migracao.json', e.message);
            }

            // Migration: adicionar coluna 'categoria' à tabela epi_templates
            db.run(`ALTER TABLE epi_templates ADD COLUMN categoria TEXT DEFAULT 'Outros'`, (err) => {});
            // Migration: atualizar categoria dos templates existentes pelo nome
            db.run(`UPDATE epi_templates SET categoria='Operacional' WHERE grupo IN ('Manutenção','Limpeza','Motorista','Ajudante','Ajudante Pátio','Ajudante Pátio e Liderança','Ajudante Pátio, Liderança')`);
            db.run(`UPDATE epi_templates SET categoria='Administrativo' WHERE grupo IN ('Escritório')`);
            // Migration: remover ficha duplicada 'Ajudante Pátio, Liderança' (manter só 'Ajudante Pátio e Liderança')
            db.run(`DELETE FROM epi_templates WHERE grupo = 'Ajudante Pátio, Liderança'`, (err) => {
                if (!err) console.log('[EPI migration] Removida ficha duplicada Ajudante Pátio, Liderança (se existia).');
            });
            // Migration: remover formulários de experiência duplicados por colaborador (manter apenas o mais recente)
            db.run(`
                DELETE FROM experiencia_formularios
                WHERE id NOT IN (
                    SELECT MAX(id) FROM experiencia_formularios GROUP BY colaborador_id
                )
            `, function(err) {
                if (!err && this.changes > 0) {
                    console.log(`[MIGRAÇÃO] Removidos ${this.changes} formulários de experiência duplicados.`);
                }
            });
            // Migration: adicionar item faltante à ficha de Manutenção (será aplicado dentro do callback do seed)
            // Migration: adicionar coluna registrado_por à tabela epi_entregas
            db.run(`ALTER TABLE epi_entregas ADD COLUMN registrado_por TEXT`, (err) => {});


            // Tabela de Templates de EPI por departamento
            db.run(`
                CREATE TABLE IF NOT EXISTS epi_templates (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    grupo TEXT NOT NULL UNIQUE,
                    departamentos_json TEXT NOT NULL,
                    epis_json TEXT NOT NULL,
                    termo_texto TEXT,
                    rodape_texto TEXT,
                    categoria TEXT DEFAULT 'Outros',
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) return;
                // Remove ficha duplicada se existir
                db.run(`DELETE FROM epi_templates WHERE grupo = 'Ajudante Pátio, Liderança'`);

                const TERMO_PADRAO = '•Confirmo perante minha assinatura que recebi o Equipamento de Proteção Individual - EPI, da Empresa: AMERICA RENTAL EQUIPAMENTOS LTDA. Vinculada ao CNPJ: 03.434.448/0001-01 de Inscrição estadual IE: 336.715.410.116 conforme descrito abaixo, para uso exclusivo no local de trabalho, conforme regulamentação da Norma Regulamentadora Nº 6, do Ministério do Trabalho e Emprego.\\n•Declaro que estou ciente da obrigatoriedade do uso do EPI e da responsabilidade de usá-lo e conservá-lo. Minha recusa injustificada na utilização deste equipamento ou seu mau uso, constitui ato faltoso, conforme disposto no artigo 158 da CLT.\\n•Declaro estar ciente da obrigatoriedade da devolução do Equipamento atual, quando da troca ou substituição dos mesmos.';
                const RODAPE_PADRAO = 'LIBERAÇÃO DO EQUIPAMENTO DE SEGURANÇA SOMENTE APÓS ASSINATURA DESTE TERMO.';
                const EPI_A1 = JSON.stringify(['BOTA DE PVC CA 42.291','BOTA BICO DE AÇO CA 43.339','CAPACETE CA 31.469','CAPA DE CHUVA CA 31.413','ÓCULOS DE PROTEÇÃO CA 19.176','LUVA DE PVC VERDE CA34570','LUVA DE NEOLATEX CURTA EXG CA 5.774','RESPIRADOR PURIFICADOR DE AR CA 14.781','RESPIRADOR PURIFICADOR DE AR AZUL CA 39.238','REFIL DO RESPIRADOR','PROTETOR SOLAR FPS30','PROTETOR AUDITIVO CA 36.817','COLETE REFLETIVO','CALÇA','CAMISETA MANGA CURTA','CAMISETA MANGA LONGA','LUVA DE HELANCA CA 37.931','LUVA NITRILICA CA 38.975']);
                const EPI_A2 = JSON.stringify(['BOTA BICO DE AÇO CA 43.339','CAPACETE CA 31.469','CAPA DE CHUVA CA 31.413','ÓCULOS DE PROTEÇÃO CA 19.176','LUVA DE PVC VERDE CA34570','LUVA DE NEOLATEX CURTA EXG CA 5.774','RESPIRADOR PURIFICADOR DE AR CA 14.781','RESPIRADOR PURIFICADOR DE AR AZUL CA 39.238','REFIL DO RESPIRADOR','PROTETOR SOLAR FPS30','PROTETOR AUDITIVO CA 36.817','COLETE REFLETIVO','CALÇA','CAMISETA MANGA CURTA','CAMISETA MANGA LONGA','LUVA DE HELANCA CA 37.931','LUVA NITRILICA CA 38.975']);
                const EPI_A3 = JSON.stringify(['AVENTAL DE RASPA','BOTA BICO DE AÇO CA 43.339','BONÉ','LUVA DE RASPA CA 34.106','PROTETOR AUDITIVO CA 36.817','CALÇA','CAMISETA MANGA CURTA','CAMISETA MANGA LONGA','PROTETOR SOLAR FPS30','RESPIRADOR PURIFICADOR DE AR AZUL CA 39.238','ÓCULOS CA 19.176','MÁSCARA DE SOLDA CA 45.596','LUVA NITRILICA CA 38.975','MASCARA RESPIRADOR FACIAL COM FILTRO CA 14.781']);
                const EPI_A4 = JSON.stringify(['AVENTAL DE PLÁSTICO','LUVA DE NEOLATEX M','CALÇA','AVENTAL','SAPATO ANTIDERRAPANTE']);
                const newSeeds = [
                    { grupo: 'Escritório', categoria: 'Administrativo', departamentos_json: JSON.stringify(['Administrativo','Comercial','Financeiro','Logística','RH','Supervisão']), epis_json: JSON.stringify(['BONÉ','CAMISETA POLO PRETA','CAMISETA POLO PRETA MANGA LONGA','CAMISETA POLO ROXA','PORTA CANETAS','PORTA ARQUIVOS DE MESA','MOUSE PAD ERGONÔMICO','APOIO ERGONÔMICO DE TECLADO','SUPORTE ERGONÔMICO DE PÉS','APOIO NOTEBOOK']), termo_texto: TERMO_PADRAO, rodape_texto: RODAPE_PADRAO },
                    { grupo: 'Ajudante, Liderança e Motorista', categoria: 'Operacional', departamentos_json: JSON.stringify(['Ajudante Geral','Ajudante Pátio','Motorista','Liderança']), epis_json: EPI_A1, termo_texto: TERMO_PADRAO, rodape_texto: RODAPE_PADRAO },
                    { grupo: 'Manutenção', categoria: 'Operacional', departamentos_json: JSON.stringify(['Manutenção']), epis_json: EPI_A3, termo_texto: TERMO_PADRAO, rodape_texto: RODAPE_PADRAO },
                    { grupo: 'Limpeza', categoria: 'Operacional', departamentos_json: JSON.stringify(['Limpeza']), epis_json: EPI_A4, termo_texto: TERMO_PADRAO, rodape_texto: RODAPE_PADRAO }
                ];
                
                // Cria tabela de templates excluídos para não recriar templates que foram apagados
                db.run('CREATE TABLE IF NOT EXISTS epi_templates_excluidos (grupo TEXT PRIMARY KEY)', () => {
                    // INSERT OR IGNORE: só insere templates que não existem ainda (nunca destrói existentes e ignora excluídos)
                    newSeeds.forEach(s => {
                        db.get('SELECT 1 FROM epi_templates_excluidos WHERE grupo = ?', [s.grupo], (errExc, rowExc) => {
                            if (!rowExc) {
                                db.run('INSERT OR IGNORE INTO epi_templates (grupo, categoria, departamentos_json, epis_json, termo_texto, rodape_texto) VALUES (?,?,?,?,?,?)',
                                    [s.grupo, s.categoria, s.departamentos_json, s.epis_json, s.termo_texto, s.rodape_texto],
                                    (e) => { if (e) console.error('[EPI seed] Erro:', s.grupo, e.message); });
                            }
                        });
                    });
                });

                // Após o seed, garantir que Manutenção tem o 14º item e tem a categoria correta
                db.get(`SELECT id, epis_json, categoria FROM epi_templates WHERE grupo = 'Manutenção'`, [], (e2, row) => {
                    if (e2 || !row) return;
                    try {
                        const epis = JSON.parse(row.epis_json || '[]');
                        const novoItem = 'MASCARA RESPIRADOR FACIAL COM FILTRO CA 14.781';
                        const updates = [];
                        const params = [];
                        if (!epis.includes(novoItem)) {
                            epis.push(novoItem);
                            updates.push('epis_json = ?');
                            params.push(JSON.stringify(epis));
                        }
                        if (row.categoria !== 'Operacional') {
                            updates.push("categoria = 'Operacional'");
                        }
                        if (updates.length) {
                            params.push(row.id);
                            db.run(`UPDATE epi_templates SET ${updates.join(', ')} WHERE id = ?`, params, (e3) => {
                                if (!e3) console.log('[EPI migration] Manutenção atualizada: ' + updates.join(', '));
                            });
                        }
                    } catch(e3) { console.error('[EPI migration] Erro Manutenção:', e3.message); }
                });
                // Garantir categoria do Motorista
                db.run(`UPDATE epi_templates SET categoria = 'Operacional' WHERE grupo = 'Motorista' AND (categoria IS NULL OR categoria = 'Outros')`);
            });

            // Tabela de fichas de EPI por colaborador (histórico/versionamento)
            db.run(`
                CREATE TABLE IF NOT EXISTS colaborador_epi_fichas (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    colaborador_id INTEGER NOT NULL,
                    template_id INTEGER NOT NULL,
                    grupo TEXT NOT NULL,
                    snapshot_epis TEXT NOT NULL,
                    snapshot_termo TEXT,
                    snapshot_rodape TEXT,
                    linhas_usadas INTEGER DEFAULT 0,
                    status TEXT DEFAULT 'ativa',
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    fechada_em DATETIME,
                    motivo_fechamento TEXT,
                    FOREIGN KEY (colaborador_id) REFERENCES colaboradores(id) ON DELETE CASCADE
                )
            `, (err) => { if (err) console.error('Erro ao criar colaborador_epi_fichas:', err); });

            // Tabela de entregas assinadas de EPI por ficha
            db.run(`
                CREATE TABLE IF NOT EXISTS epi_entregas (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    ficha_id INTEGER NOT NULL,
                    colaborador_id INTEGER NOT NULL,
                    epis_entregues TEXT NOT NULL,
                    assinatura_base64 TEXT NOT NULL,
                    data_entrega DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (ficha_id) REFERENCES colaborador_epi_fichas(id) ON DELETE CASCADE
                )
            `, (err) => { if (err) console.error('Erro ao criar epi_entregas:', err); });


            // ============================================================
            // SISTEMA DE USUÁRIOS E PERMISSÕES
            // ============================================================

            // Migrar tabela usuarios com novos campos
            db.all("PRAGMA table_info(usuarios)", (err, rows) => {
                if (err || !rows) return;
                const cols = rows.map(r => r.name);
                if (!cols.includes('nome'))               db.run("ALTER TABLE usuarios ADD COLUMN nome TEXT", (err) => {});
                if (!cols.includes('email'))              db.run("ALTER TABLE usuarios ADD COLUMN email TEXT", (err) => {});
                if (!cols.includes('departamento'))       db.run("ALTER TABLE usuarios ADD COLUMN departamento TEXT DEFAULT 'RH'", (err) => {});
                if (!cols.includes('grupo_permissao_id')) db.run("ALTER TABLE usuarios ADD COLUMN grupo_permissao_id INTEGER", (err) => {});
                if (!cols.includes('ativo'))              db.run("ALTER TABLE usuarios ADD COLUMN ativo INTEGER DEFAULT 1", (err) => {});
                if (!cols.includes('estoque_enderecos_permitidos')) db.run("ALTER TABLE usuarios ADD COLUMN estoque_enderecos_permitidos TEXT", (err) => {});
            });

            // Tabela de Grupos de Permissão
            db.run(`
                CREATE TABLE IF NOT EXISTS grupos_permissao (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome TEXT NOT NULL UNIQUE,
                    descricao TEXT,
                    departamento TEXT DEFAULT 'Todas',
                    tipo TEXT DEFAULT 'personalizado',
                    base_usuario_id INTEGER,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) return;

                // Tabela de Permissões por Grupo
                db.run(`
                    CREATE TABLE IF NOT EXISTS permissoes_grupo (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        grupo_id INTEGER NOT NULL,
                        modulo TEXT NOT NULL,
                        pagina_id TEXT NOT NULL,
                        pagina_nome TEXT NOT NULL,
                        visualizar INTEGER DEFAULT 0,
                        alterar INTEGER DEFAULT 0,
                        incluir INTEGER DEFAULT 0,
                        excluir INTEGER DEFAULT 0,
                        UNIQUE(grupo_id, pagina_id),
                        FOREIGN KEY(grupo_id) REFERENCES grupos_permissao(id) ON DELETE CASCADE
                    )
                `, (err2) => {
                    if (err2) return;

                    // Seed grupos padrão
                    const gruposPadrao = [
                        { nome: 'RH - Completo', descricao: 'Acesso completo ao módulo RH', departamento: 'RH', tipo: 'departamento' },
                        { nome: 'RH - Somente Leitura', descricao: 'Apenas visualização das telas de RH', departamento: 'RH', tipo: 'departamento' },
                        
                        { nome: 'Logística - Total', descricao: 'Acesso total', departamento: 'Logística', tipo: 'departamento' },
                        { nome: 'Logística - Somente Leitura', descricao: 'Apenas leitura', departamento: 'Logística', tipo: 'departamento' },
                        
                        { nome: 'Financeiro - Total', descricao: 'Acesso total', departamento: 'Financeiro', tipo: 'departamento' },
                        { nome: 'Financeiro - Somente Leitura', descricao: 'Apenas leitura', departamento: 'Financeiro', tipo: 'departamento' },
                        
                        { nome: 'Comercial - Total', descricao: 'Acesso total', departamento: 'Comercial', tipo: 'departamento' },
                        { nome: 'Comercial - Somente Leitura', descricao: 'Apenas leitura', departamento: 'Comercial', tipo: 'departamento' },
                        
                        { nome: 'Administrativo - Total', descricao: 'Acesso total', departamento: 'Administrativo', tipo: 'departamento' },
                        { nome: 'Administrativo - Somente Leitura', descricao: 'Apenas leitura', departamento: 'Administrativo', tipo: 'departamento' },
                        
                        { nome: 'Diretoria', descricao: 'Acesso completo incluindo configurações', departamento: 'Diretoria', tipo: 'departamento' },
                    ];

                    const TELAS_SISTEMA = [
                        { modulo: 'RH', pagina_id: 'dashboard',             pagina_nome: 'Dashboard' },
                        { modulo: 'RH', pagina_id: 'colaboradores',          pagina_nome: 'Colaboradores' },
                        { modulo: 'RH', pagina_id: 'admissao',               pagina_nome: 'Admissão' },
                        { modulo: 'RH', pagina_id: 'cargos',                 pagina_nome: 'Cargos' },
                        { modulo: 'RH', pagina_id: 'departamentos',           pagina_nome: 'Departamentos' },
                        { modulo: 'RH', pagina_id: 'faculdade',              pagina_nome: 'Faculdade' },
                        { modulo: 'RH', pagina_id: 'chaves',                 pagina_nome: 'Chaves' },
                        { modulo: 'RH', pagina_id: 'geradores',              pagina_nome: 'Geradores de Documentos' },
                        { modulo: 'RH', pagina_id: 'ficha-epi',              pagina_nome: 'Ficha EPI' },
                        { modulo: 'RH', pagina_id: 'gerenciar-avaliacoes',   pagina_nome: 'Avaliações' },
                        { modulo: 'Sistema', pagina_id: 'usuarios-permissoes', pagina_nome: 'Usuários e Permissões' },
                    ];

                    gruposPadrao.forEach(g => {
                        db.get('SELECT id FROM grupos_permissao WHERE nome = ?', [g.nome], (e, row) => {
                            if (row) return; // já existe
                            db.run(
                                'INSERT INTO grupos_permissao (nome, descricao, departamento, tipo) VALUES (?,?,?,?)',
                                [g.nome, g.descricao, g.departamento, g.tipo],
                                function(err3) {
                                    if (err3 || !this.lastID) return;
                                    const gid = this.lastID;
                                    const isAdmin = g.nome === 'Administrador' || g.nome === 'Diretoria';
                                    const hasTotal = g.nome.includes('Completo') || g.nome.includes('Total') || g.nome === 'Administrador' || g.nome === 'Diretoria';
                                    
                                    TELAS_SISTEMA.forEach(t => {
                                        const v = 1;
                                        const a = hasTotal ? 1 : 0;
                                        const i = hasTotal ? 1 : 0;
                                        const ex = hasTotal ? 1 : 0;
                                        db.run(
                                            'INSERT OR IGNORE INTO permissoes_grupo (grupo_id,modulo,pagina_id,pagina_nome,visualizar,alterar,incluir,excluir) VALUES (?,?,?,?,?,?,?,?)',
                                            [gid, t.modulo, t.pagina_id, t.pagina_nome, v, a, i, ex]
                                        );
                                    });
                                }
                            );
                        });
                    });
                });
            });

            // Remover grupo Administrador legados
            db.run("DELETE FROM grupos_permissao WHERE nome='Administrador'", (err) => {});

            // Migração: criação de usuário padrão removida por segurança.
            // Crie usuários manualmente via painel de administração.


            // ── MIGRAÇÃO: Garantir acesso total ao usuário teste.2 ───────
            setTimeout(() => {
                const TODAS_TELAS = [
                    { modulo: 'RH',       pagina_id: 'dashboard',             pagina_nome: 'Dashboard' },
                    { modulo: 'RH',       pagina_id: 'colaboradores',          pagina_nome: 'Colaboradores' },
                    { modulo: 'RH',       pagina_id: 'admissao',               pagina_nome: 'Admissão' },
                    { modulo: 'RH',       pagina_id: 'cargos',                 pagina_nome: 'Cargos' },
                    { modulo: 'RH',       pagina_id: 'departamentos',          pagina_nome: 'Departamentos' },
                    { modulo: 'RH',       pagina_id: 'faculdade',              pagina_nome: 'Faculdade' },
                    { modulo: 'RH',       pagina_id: 'chaves',                 pagina_nome: 'Chaves' },
                    { modulo: 'RH',       pagina_id: 'geradores',              pagina_nome: 'Geradores de Documentos' },
                    { modulo: 'RH',       pagina_id: 'ficha-epi',              pagina_nome: 'Ficha EPI' },
                    { modulo: 'RH',       pagina_id: 'gerenciar-avaliacoes',   pagina_nome: 'Avaliações' },
                    { modulo: 'RH',       pagina_id: 'prontuario-checklist',   pagina_nome: 'Prontuário - CheckList' },
                    { modulo: 'RH',       pagina_id: 'prontuario-ficha',       pagina_nome: 'Prontuário - Ficha Cadastral' },
                    { modulo: 'RH',       pagina_id: 'prontuario-pagamentos',  pagina_nome: 'Prontuário - Pagamentos' },
                    { modulo: 'RH',       pagina_id: 'prontuario-aso',         pagina_nome: 'Prontuário - ASO' },
                    { modulo: 'RH',       pagina_id: 'avaliacoes',             pagina_nome: 'Responder Avaliação (Colab)' },
                    { modulo: 'Logística',     pagina_id: 'logistica-em-breve',   pagina_nome: 'Módulo Logística' },
                    { modulo: 'Financeiro',    pagina_id: 'financeiro-em-breve',  pagina_nome: 'Módulo Financeiro' },
                    { modulo: 'Comercial',     pagina_id: 'comercial-em-breve',   pagina_nome: 'Módulo Comercial' },
                    { modulo: 'Administrativo',pagina_id: 'admin-em-breve',       pagina_nome: 'Módulo Administrativo' },
                    { modulo: 'Sistema',       pagina_id: 'usuarios-permissoes',  pagina_nome: 'Usuários e Permissões' },
                ];

                db.get("SELECT id, grupo_permissao_id FROM usuarios WHERE username = 'diretoria.1'", [], (err, userRow) => {
                    if (err || !userRow) return; // usuário não existe, nada a fazer

                    const aplicarPermissoes = (grupoId) => {
                        TODAS_TELAS.forEach(t => {
                            db.run(
                                `INSERT OR REPLACE INTO permissoes_grupo (grupo_id, modulo, pagina_id, pagina_nome, visualizar, alterar, incluir, excluir)
                                 VALUES (?, ?, ?, ?, 1, 1, 1, 1)`,
                                [grupoId, t.modulo, t.pagina_id, t.pagina_nome]
                            );
                        });
                        console.log(`[MIGRAÇÃO] Permissões completas aplicadas ao grupo ${grupoId} (usuário teste.2)`);
                    };

                    if (userRow.grupo_permissao_id) {
                        // Já tem grupo — apenas garante que todas as permissões estão ativas
                        aplicarPermissoes(userRow.grupo_permissao_id);
                    } else {
                        // Sem grupo — cria um grupo "Diretoria (teste.2)" e vincula
                        db.run(
                            `INSERT OR IGNORE INTO grupos_permissao (nome, descricao, departamento, tipo) VALUES (?, ?, ?, ?)`,
                            ['Diretoria (teste.2)', 'Acesso total gerado automaticamente', 'Diretoria', 'departamento'],
                            function(err2) {
                                if (err2) return;
                                const novoGrupoId = this.lastID;
                                if (!novoGrupoId) {
                                    // já existia com esse nome — buscar o id
                                    db.get("SELECT id FROM grupos_permissao WHERE nome = 'Diretoria (teste.2)'", [], (e, g) => {
                                        if (g) {
                                            db.run("UPDATE usuarios SET grupo_permissao_id = ? WHERE username = 'diretoria.1'", [g.id]);
                                            aplicarPermissoes(g.id);
                                        }
                                    });
                                } else {
                                    db.run("UPDATE usuarios SET grupo_permissao_id = ? WHERE username = 'diretoria.1'", [novoGrupoId]);
                                    aplicarPermissoes(novoGrupoId);
                                }
                            }
                        );
                    }
                });
            }, 2000); // aguarda 2s para o banco estar pronto
            
            // NOTA: A migration que zeraba permissoes por departamento foi REMOVIDA.
            // Ela rodava em todo restart do servidor (Render dorme e reinicia), apagando permissoes salvas.
            // As permissões são definidas pelo admin via interface e persistidas no banco.
            
            // ── Tabela de Frota de Veículos ───────────────────────────
            db.run(`
                CREATE TABLE IF NOT EXISTS frota_veiculos (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    placa TEXT NOT NULL UNIQUE,
                    marca_modelo_versao TEXT,
                    cor_predominante TEXT,
                    ano_fabricacao TEXT,
                    ano_modelo TEXT,
                    exercicio TEXT,
                    renavam TEXT,
                    motor TEXT,
                    chassi TEXT,
                    tipo_veiculo TEXT DEFAULT 'caminhão',
                    capacidade_tanque TEXT,
                    capacidade_carga TEXT,
                    altura_com_banheiro TEXT,
                    altura_sem_banheiro TEXT,
                    largura_com_banheiro TEXT,
                    largura_sem_banheiro TEXT,
                    profundidade_com_banheiro TEXT,
                    profundidade_sem_banheiro TEXT,
                    crlv_base64 TEXT,
                    crlv_filename TEXT,
                    crlv_alerta_enviado INTEGER DEFAULT 0,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            // ── Tabela de Credenciamentos (Logística) ───────────────────────────
            db.run(`
                CREATE TABLE IF NOT EXISTS credenciamentos (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    cliente_nome TEXT NOT NULL,
                    cliente_email TEXT NOT NULL,
                    token TEXT NOT NULL UNIQUE,
                    os TEXT DEFAULT '',
                    observacoes TEXT DEFAULT '',
                    colaboradores_ids TEXT,
                    veiculos_ids TEXT,
                    docs_exigidos TEXT,
                    valid_until DATETIME,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            db.all("PRAGMA table_info(credenciamentos)", (err, rows) => {
                if (err || !rows) return;
                const cols = rows.map(r => r.name);
                if (!cols.includes('licencas_ids')) db.run("ALTER TABLE credenciamentos ADD COLUMN licencas_ids TEXT", (err) => {});
                if (!cols.includes('cliente_whatsapp')) db.run("ALTER TABLE credenciamentos ADD COLUMN cliente_whatsapp TEXT", (err) => {});
                if (!cols.includes('apenas_dados')) db.run("ALTER TABLE credenciamentos ADD COLUMN apenas_dados INTEGER DEFAULT 0", (err) => {});
                if (!cols.includes('tipo_envio')) db.run("ALTER TABLE credenciamentos ADD COLUMN tipo_envio TEXT DEFAULT 'email'", (err) => {});
                if (!cols.includes('acessado_em')) db.run("ALTER TABLE credenciamentos ADD COLUMN acessado_em TEXT", (err) => {});
                if (!cols.includes('endereco_instalacao')) db.run("ALTER TABLE credenciamentos ADD COLUMN endereco_instalacao TEXT", (err) => {});
                if (!cols.includes('solicitado_por_id')) db.run("ALTER TABLE credenciamentos ADD COLUMN solicitado_por_id INTEGER", (err) => {});
                if (!cols.includes('enviado_por_id')) db.run("ALTER TABLE credenciamentos ADD COLUMN enviado_por_id INTEGER", (err) => {});
                if (!cols.includes('enviado_em')) db.run("ALTER TABLE credenciamentos ADD COLUMN enviado_em DATETIME", (err) => {});
            });


            // Tabela de Auditoria do Resumo de Rota
            db.run(`
                CREATE TABLE IF NOT EXISTS resumo_rota_auditoria (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    data_rota TEXT NOT NULL,
                    nome_resumo TEXT NOT NULL,
                    veiculo TEXT,
                    campo TEXT NOT NULL,
                    valor_anterior TEXT,
                    valor_atual TEXT,
                    usuario_nome TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            console.log('Tabelas do sistema RH verificadas/criadas com sucesso.');

        });
    }
});

// Habilitar chaves estrangeiras no SQLite
db.run("PRAGMA foreign_keys = ON;");


            // ============================================================
            // MANUTENÇÕES DE FROTA
            // ============================================================

            // Tabela de registros de quilometragem dos veículos
            db.run(`
                CREATE TABLE IF NOT EXISTS frota_quilometragem (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    veiculo_id INTEGER NOT NULL,
                    km_atual INTEGER NOT NULL,
                    data_registro TEXT NOT NULL DEFAULT (date('now')),
                    observacao TEXT,
                    usuario_nome TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (veiculo_id) REFERENCES frota_veiculos(id) ON DELETE CASCADE
                )
            `);

            // Tabela de manutenções registradas
            db.run(`
                CREATE TABLE IF NOT EXISTS frota_manutencoes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    veiculo_id INTEGER NOT NULL,
                    tipo TEXT NOT NULL DEFAULT 'preventiva',
                    descricao TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'agendada',
                    km_na_manutencao INTEGER,
                    km_proxima_manutencao INTEGER,
                    data_agendamento TEXT,
                    data_conclusao TEXT,
                    custo REAL,
                    fornecedor TEXT,
                    observacoes TEXT,
                    usuario_nome TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (veiculo_id) REFERENCES frota_veiculos(id) ON DELETE CASCADE
                )
            `);

            // Tabela de categorias do catalogo
            db.run(`
                CREATE TABLE IF NOT EXISTS frota_categorias_manutencao (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome TEXT NOT NULL UNIQUE,
                    icone TEXT DEFAULT 'wrench',
                    ordem INTEGER DEFAULT 99,
                    ativo INTEGER DEFAULT 1
                )
            `);

            // Tabela do catalogo de servicos
            db.run(`
                CREATE TABLE IF NOT EXISTS frota_servicos_catalogo (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    categoria_id INTEGER,
                    nome TEXT NOT NULL,
                    tipo_controle TEXT DEFAULT 'KM',
                    periodicidade_padrao INTEGER DEFAULT 10000,
                    unidade TEXT DEFAULT 'km',
                    criticidade TEXT DEFAULT 'Media',
                    tempo_medio_horas REAL,
                    exige_parada INTEGER DEFAULT 1,
                    obrigatorio INTEGER DEFAULT 0,
                    impede_operacao INTEGER DEFAULT 0,
                    padrao INTEGER DEFAULT 1,
                    ativo INTEGER DEFAULT 1,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY(categoria_id) REFERENCES frota_categorias_manutencao(id)
                )
                )
            `, (err) => {
                if(err) return;
                // Seed das categorias e serviços (garantindo que será preenchido)
                db.get('SELECT COUNT(*) as n FROM frota_categorias_manutencao', [], (err, row) => {
                    if (err || (row && row.n > 0)) return;
                const cats = [
                    [1,'Motor','engine',1],[2,'Freios','disc',2],[3,'Pneus e Rodagem','tire',3],
                    [4,'Suspensão e Direção','car',4],[5,'Transmissão','gear-six',5],
                    [6,'Sistema Elétrico','lightning',6],[7,'Ar Condicionado','thermometer',7],
                    [8,'Hidráulica / Operacional','drop',8],[9,'Sistema de Sucção','funnel',9],
                    [10,'Estrutura / Carroceria','truck',10],[11,'Segurança e Legalização','shield-check',11]
                ];
                cats.forEach(c => db.run('INSERT OR IGNORE INTO frota_categorias_manutencao(id,nome,icone,ordem) VALUES(?,?,?,?)', c));

                const servicos = [
                    [1,'Troca de óleo do motor','KM/Tempo',10000,'km','Alta',1,1,1,0,1],
                    [1,'Troca do filtro de óleo','KM',10000,'km','Alta',0.5,1,1,0,1],
                    [1,'Troca do filtro de ar','KM',20000,'km','Media',0.5,0,0,0,1],
                    [1,'Troca do filtro de combustível','KM',20000,'km','Media',0.5,0,0,0,1],
                    [1,'Troca do filtro cabine/ar-cond.','KM/Tempo',15000,'km','Baixa',0.5,0,0,0,1],
                    [1,'Troca de correia dentada','KM/Tempo',60000,'km','Critica',3,1,1,1,1],
                    [1,'Troca da correia auxiliar','KM',40000,'km','Alta',1,1,1,0,1],
                    [1,'Verificação de vazamentos','Inspecao',5000,'km','Alta',0.5,0,0,0,1],
                    [1,'Limpeza de bicos injetores','KM',40000,'km','Media',2,1,0,0,1],
                    [1,'Regulagem de válvulas','KM',40000,'km','Alta',3,1,1,0,1],
                    [1,'Troca do líquido de arrefecimento','Tempo',24,'meses','Alta',1,1,1,0,1],
                    [2,'Troca de pastilhas de freio','KM',20000,'km','Alta',1.5,1,1,1,1],
                    [2,'Troca de lonas','KM',30000,'km','Alta',2,1,1,1,1],
                    [2,'Troca de disco de freio','KM',40000,'km','Alta',2,1,1,1,1],
                    [2,'Sangria do sistema de freio','Tempo',12,'meses','Alta',1,1,1,0,1],
                    [2,'Troca de fluido de freio','Tempo',12,'meses','Alta',1,1,1,0,1],
                    [2,'Regulagem de freio','Inspecao',10000,'km','Alta',0.5,0,0,0,1],
                    [2,'Verificação de mangueiras','Inspecao',5000,'km','Alta',0.5,0,0,0,1],
                    [3,'Rodízio de pneus','KM',10000,'km','Media',1,0,0,0,1],
                    [3,'Alinhamento','KM',10000,'km','Media',1,0,0,0,1],
                    [3,'Balanceamento','KM',10000,'km','Media',1,0,0,0,1],
                    [3,'Calibragem','Inspecao',1000,'km','Baixa',0.25,0,0,0,1],
                    [3,'Troca de pneus','KM',60000,'km','Alta',2,1,1,1,1],
                    [4,'Troca de amortecedores','KM',80000,'km','Alta',3,1,1,0,1],
                    [4,'Troca de pivôs','KM',60000,'km','Alta',2,1,1,0,1],
                    [4,'Troca de buchas','KM',40000,'km','Media',2,1,0,0,1],
                    [4,'Lubrificação de suspensão','Tempo',6,'meses','Baixa',0.5,0,0,0,1],
                    [5,'Troca de óleo do câmbio','KM',40000,'km','Alta',1.5,1,1,0,1],
                    [5,'Troca de filtro do câmbio','KM',40000,'km','Alta',1.5,1,1,0,1],
                    [5,'Troca de kit embreagem','KM',80000,'km','Alta',4,1,1,1,1],
                    [5,'Troca de óleo diferencial','KM',40000,'km','Alta',1.5,1,1,0,1],
                    [6,'Teste de bateria','Tempo',6,'meses','Media',0.5,0,0,0,1],
                    [6,'Troca de bateria','Tempo',24,'meses','Alta',0.5,0,0,0,1],
                    [6,'Verificação elétrica geral','Inspecao',10000,'km','Media',1,0,0,0,1],
                    [7,'Higienização do ar-cond.','Tempo',6,'meses','Baixa',1,0,0,0,1],
                    [7,'Recarga de gás','Tempo',12,'meses','Media',1,0,0,0,1],
                    [7,'Troca de filtro cabine','KM/Tempo',15000,'km','Baixa',0.5,0,0,0,1],
                    [8,'Troca de óleo hidráulico','Horimetro',250,'horas','Alta',2,1,1,1,1],
                    [8,'Troca de filtro hidráulico','Horimetro',250,'horas','Alta',1,1,1,0,1],
                    [8,'Lubrificação de bomba','Horimetro',100,'horas','Alta',0.5,0,0,0,1],
                    [8,'Revisão de bomba de sucção','Horimetro',500,'horas','Critica',4,1,1,1,1],
                    [8,'Verificação de mangotes','Inspecao',100,'horas','Alta',0.5,0,0,0,1],
                    [8,'Limpeza de tanque','Tempo',3,'meses','Alta',3,1,1,0,1],
                    [9,'Revisão do motor de sucção','Horimetro',500,'horas','Critica',4,1,1,1,1],
                    [9,'Troca de óleo do motor de sucção','Horimetro',250,'horas','Alta',1,1,1,0,1],
                    [9,'Troca de filtro do motor de sucção','Horimetro',100,'horas','Alta',0.5,1,1,0,1],
                    [9,'Revisão da bomba de vácuo','Horimetro',500,'horas','Critica',4,1,1,1,1],
                    [9,'Higienização do tanque','Tempo',1,'meses','Alta',3,1,1,0,1],
                    [9,'Inspeção estrutural do tanque','Tempo',3,'meses','Alta',1,0,0,0,1],
                    [9,'Verificação de válvulas','Inspecao',100,'horas','Alta',0.5,0,0,0,1],
                    [9,'Verificação do sistema hidráulico do tanque','Inspecao',100,'horas','Alta',1,0,0,0,1],
                    [10,'Inspeção estrutural','Tempo',6,'meses','Alta',2,0,0,0,1],
                    [10,'Pintura preventiva','Tempo',24,'meses','Baixa',8,0,0,0,1],
                    [10,'Verificação de ferrugem','Inspecao',3,'meses','Media',0.5,0,0,0,1],
                    [11,'Extintor','Validade',12,'meses','Critica',0.25,0,1,1,1],
                    [11,'Tacógrafo','Tempo',12,'meses','Critica',1,0,1,0,1],
                    [11,'Licenciamento','Anual',12,'meses','Critica',0.5,0,1,0,1],
                    [11,'Inspeção ambiental','Tempo',12,'meses','Alta',1,0,1,0,1]
                ];
                servicos.forEach(s => db.run(
                    'INSERT OR IGNORE INTO frota_servicos_catalogo(categoria_id,nome,tipo_controle,periodicidade_padrao,unidade,criticidade,tempo_medio_horas,exige_parada,obrigatorio,impede_operacao,padrao) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
                    s
                ));
                // Remove duplicatas caso tenham ocorrido
                db.run(`DELETE FROM frota_servicos_catalogo WHERE id NOT IN (SELECT MIN(id) FROM frota_servicos_catalogo GROUP BY categoria_id, nome)`);
                });
            });

            // Tabela de plano de manutenção preventiva por km
            db.run(`
                CREATE TABLE IF NOT EXISTS frota_plano_preventivo (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome TEXT NOT NULL,
                    descricao TEXT,
                    intervalo_km INTEGER NOT NULL,
                    ativo INTEGER DEFAULT 1,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) return;
                
                // Novas tabelas de plano customizado
                db.run(`CREATE TABLE IF NOT EXISTS frota_planos_manutencao (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome TEXT NOT NULL,
                    descricao TEXT,
                    tipo_veiculo TEXT,
                    ativo INTEGER DEFAULT 1,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )`);

                db.run(`CREATE TABLE IF NOT EXISTS frota_plano_itens (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    plano_id INTEGER NOT NULL,
                    servico_id INTEGER,
                    nome_custom TEXT,
                    tipo_controle TEXT DEFAULT 'KM',
                    periodicidade INTEGER NOT NULL,
                    unidade TEXT DEFAULT 'km',
                    alerta_antecedencia INTEGER DEFAULT 1000,
                    FOREIGN KEY(plano_id) REFERENCES frota_planos_manutencao(id) ON DELETE CASCADE,
                    FOREIGN KEY(servico_id) REFERENCES frota_servicos_catalogo(id)
                )`);

                db.run(`CREATE TABLE IF NOT EXISTS frota_veiculo_plano (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    veiculo_id INTEGER NOT NULL,
                    plano_id INTEGER NOT NULL,
                    data_associacao TEXT DEFAULT CURRENT_DATE,
                    UNIQUE(veiculo_id, plano_id),
                    FOREIGN KEY(veiculo_id) REFERENCES frota_veiculos(id) ON DELETE CASCADE,
                    FOREIGN KEY(plano_id) REFERENCES frota_planos_manutencao(id) ON DELETE CASCADE
                )`);

                // Seed dos itens preventivos padrão
                const itens = [
                    ['Troca de óleo do motor', 'Trocar óleo e filtro de óleo', 10000],
                    ['Filtro de ar', 'Substituição do filtro de ar do motor', 20000],
                    ['Filtro de combustível', 'Substituição do filtro de combustível', 20000],
                    ['Filtro de cabine (ar condicionado)', 'Substituição do filtro de cabine', 20000],
                    ['Fluido de freio', 'Verificação e troca do fluido de freio', 40000],
                    ['Correia dentada / Correia acessórios', 'Inspeção e troca conforme necessário', 60000],
                    ['Velas de ignição', 'Troca das velas de ignição (motor a gasolina)', 30000],
                    ['Alinhamento e balanceamento', 'Verificação de alinhamento e balanceamento dos pneus', 10000],
                    ['Revisão dos freios (pastilhas/lonas)', 'Inspeção e substituição de pastilhas ou lonas', 40000],
                    ['Verificação do sistema de arrefecimento', 'Inspecionar e trocar fluido do radiador', 40000],
                    ['Fluido de direção hidráulica', 'Verificação e troca do fluido', 40000],
                    ['Revisão elétrica geral', 'Revisão de bateria, alternador e sistema elétrico', 60000],
                    ['Lubrificação de engaxetamentos', 'Lubrificação de juntas, rolamentos e componentes', 20000],
                    ['Calibragem de pneus', 'Verificação da calibragem e estado dos pneus', 5000],
                    ['Limpeza do sistema de injeção', 'Limpeza dos bicos injetores', 40000],
                ];
                itens.forEach(([nome, descricao, km]) => {
                    db.run('INSERT OR IGNORE INTO frota_plano_preventivo (nome, descricao, intervalo_km) VALUES (?,?,?)', [nome, descricao, km]);
                });
            });

            // Migration: adicionar coluna km_atual e em_manutencao nos veículos
            db.all("PRAGMA table_info(frota_veiculos)", (err, rows) => {
                if (err || !rows) return;
                const cols = rows.map(r => r.name);
                if (!cols.includes('km_atual')) db.run("ALTER TABLE frota_veiculos ADD COLUMN km_atual INTEGER DEFAULT 0", (err) => {});
                if (!cols.includes('em_manutencao')) db.run("ALTER TABLE frota_veiculos ADD COLUMN em_manutencao INTEGER DEFAULT 0", (err) => {});
            });

            // Tabela de histórico diário de KM por veículo
            db.run(`
                CREATE TABLE IF NOT EXISTS frota_km_historico (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    veiculo_id INTEGER NOT NULL,
                    km INTEGER NOT NULL,
                    data TEXT NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (!err) {
                    console.log('[FROTA] Tabela frota_km_historico OK.');
                    // Criar índice único separado para compatibilidade máxima
                    db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_km_hist_veiculo_data ON frota_km_historico(veiculo_id, data)', () => {});
                }
            });

            // Tabela de SAC Tickets
            db.run(`
                CREATE TABLE IF NOT EXISTS sac_tickets (
                    id TEXT PRIMARY KEY,
                    protocol TEXT NOT NULL,
                    os_number TEXT,
                    client_name TEXT NOT NULL,
                    cnpj_cpf TEXT,
                    equipment TEXT NOT NULL,
                    address TEXT,
                    contact_name TEXT,
                    contact_phone TEXT,
                    contact_email TEXT,
                    channel TEXT,
                    type_key TEXT,
                    is_urgent INTEGER DEFAULT 0,
                    occurrences TEXT,
                    description TEXT,
                    stage TEXT,
                    next_steps TEXT,
                    timeline TEXT,
                    cost_centers TEXT,
                    attachments TEXT,
                    checklist TEXT,
                    logistics_task TEXT,
                    commercial_task TEXT,
                    financial_task TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    comments TEXT
                )
            `, (err) => {
                if (!err) console.log('[SAC] Tabela sac_tickets OK.');
            });
            // Migration: garantir coluna is_urgent caso tabela já existia sem ela
            db.run(`ALTER TABLE sac_tickets ADD COLUMN is_urgent INTEGER DEFAULT 0`, () => {});
            db.run(`ALTER TABLE sac_tickets ADD COLUMN comments TEXT`, () => {});

            // ── Testes de Candidatos ─────────────────────────────────────────────────
            db.run(`
                CREATE TABLE IF NOT EXISTS candidatos_teste (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome TEXT NOT NULL,
                    tipo TEXT NOT NULL DEFAULT 'Ajudante',
                    status TEXT NOT NULL DEFAULT 'Entrevistas',
                    foto_base64 TEXT,
                    doc_url TEXT,
                    doc_r2_key TEXT,
                    doc_filename TEXT,
                    doc_tipo TEXT,
                    data_teste TEXT,
                    data_teste_1 TEXT,
                    data_teste_2 TEXT,
                    data_teste_extra TEXT,
                    criado_por_id INTEGER REFERENCES usuarios(id),
                    criado_por_nome TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    aguardando_data_em DATETIME,
                    sla_notificado INTEGER DEFAULT 0
                )
            `, (err) => { 
                if (!err) {
                    console.log('[DB] Tabela candidatos_teste OK.');
                    db.run('ALTER TABLE candidatos_teste ADD COLUMN aguardando_data_em DATETIME', (e)=>{});
                    db.run('ALTER TABLE candidatos_teste ADD COLUMN sla_notificado INTEGER DEFAULT 0', (e)=>{});
                }
            });

            db.run(`
                CREATE TABLE IF NOT EXISTS candidatos_teste_comentarios (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    candidato_id INTEGER NOT NULL,
                    tipo TEXT DEFAULT 'comentario',
                    texto TEXT NOT NULL,
                    usuario_id INTEGER,
                    usuario_nome TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY(candidato_id) REFERENCES candidatos_teste(id) ON DELETE CASCADE,
                    FOREIGN KEY(usuario_id) REFERENCES usuarios(id)
                )
            `, (err) => { if (!err) console.log('[DB] Tabela candidatos_teste_comentarios OK.'); });

            db.run(`
                CREATE TABLE IF NOT EXISTS candidatos_teste_rota (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    candidato_id INTEGER NOT NULL,
                    data_rota TEXT NOT NULL,
                    motorista_nome TEXT,
                    ajudante_nome TEXT,
                    placa TEXT,
                    veiculo_texto TEXT,
                    etapa_teste TEXT,
                    atribuido_por_id INTEGER,
                    atribuido_por_nome TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY(candidato_id) REFERENCES candidatos_teste(id) ON DELETE CASCADE
                )
            `, (err) => { if (!err) console.log('[DB] Tabela candidatos_teste_rota OK.'); });
            // ─────────────────────────────────────────────────────────────────────────




            // ── Auto-fix: corrigir cargos com nomes corrompidos (encoding Latin1→UTF8) ──────────────────────────────
            // Cargos criados via import com encoding errado ficam com "????" no lugar de caracteres especiais.
            // Esta rotina detecta e remove cargos duplicados corrompidos, mantendo apenas os corretos.
            const correcoesNomesCargos = [
                { corrompido: /Manuten..o/,   correto: 'Manutenção' },
                { corrompido: /Manuten....o/,  correto: 'Manutenção' },
                { corrompido: /Manuten.....o/, correto: 'Manutenção' },
            ];

            // Busca cargos cujo nome contém caracteres de substituição (? ou caracteres não-ASCII inválidos)
            db.all("SELECT id, nome, departamento FROM cargos", [], (errCargos, todosCargos) => {
                if (errCargos || !todosCargos) return;

                const cargosParaExcluir = [];
                todosCargos.forEach(c => {
                    // Detecta nomes corrompidos: contêm sequências de ? ou bytes não-UTF8 visíveis como ?
                    const temCorrupcao = /\?\?+|[\uFFFD]/.test(c.nome) || /\?{2,}/.test(c.nome);
                    if (temCorrupcao) {
                        // Verifica se existe um cargo equivalente correto (mesmo departamento, nome similar sem corrupção)
                        const nomeBase = c.nome.replace(/\?+/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
                        const temEquivalente = todosCargos.some(outro =>
                            outro.id !== c.id &&
                            outro.departamento === c.departamento &&
                            !/\?\?+/.test(outro.nome) &&
                            outro.nome.toLowerCase().replace(/\s+/g, ' ').trim().length > 3
                        );
                        if (temEquivalente) {
                            cargosParaExcluir.push(c.id);
                        }
                    }
                });

                if (cargosParaExcluir.length > 0) {
                    const placeholders = cargosParaExcluir.map(() => '?').join(',');
                    db.run(`DELETE FROM cargos WHERE id IN (${placeholders})`, cargosParaExcluir, (errDel) => {
                        if (!errDel) console.log(`[AUTO-FIX] Removidos ${cargosParaExcluir.length} cargos com nomes corrompidos:`, cargosParaExcluir);
                        else console.error('[AUTO-FIX] Erro ao remover cargos corrompidos:', errDel.message);
                    });
                }
            });


            // ── Tabelas do Módulo Comercial (Propostas, Clientes, Contatos, Endereços, Precificação) ──
            // Tabela de Clientes (América Rental)
            db.run(`
                CREATE TABLE IF NOT EXISTS clientes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    codigo INTEGER UNIQUE,
                    data_cadastro TEXT,
                    inativo INTEGER DEFAULT 0,
                    cpf_cnpj TEXT,
                    inscricao_estadual TEXT,
                    inscricao_municipal TEXT,
                    rg TEXT,
                    data_nascimento TEXT,
                    grupo_clientes TEXT,
                    cliente_centralizador TEXT,
                    nome_razao_social TEXT,
                    nome_fantasia TEXT,
                    cep TEXT,
                    endereco TEXT,
                    numero TEXT,
                    complemento TEXT,
                    bairro TEXT,
                    uf TEXT,
                    municipio TEXT,
                    pais TEXT,
                    telefone TEXT,
                    ramal TEXT,
                    telefone_2 TEXT,
                    ramal_2 TEXT,
                    fax TEXT,
                    website TEXT,
                    celular_ddi TEXT,
                    celular TEXT,
                    parametros TEXT,
                    fiscal TEXT,
                    contatos TEXT,
                    validacao_dados TEXT,
                    anexo_arquivos TEXT,
                    observacoes TEXT,
                    criado_por TEXT,
                    criado_em TEXT DEFAULT (datetime('now', '-3 hours')),
                    atualizado_em TEXT DEFAULT (datetime('now', '-3 hours'))
                )
            `);
            db.run("ALTER TABLE clientes ADD COLUMN observacoes TEXT", () => {});

            // Tabela de Contatos (América Rental)
            db.run(`
                CREATE TABLE IF NOT EXISTS contatos (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    codigo INTEGER UNIQUE,
                    nome TEXT,
                    tipo TEXT,
                    representante TEXT,
                    departamento TEXT,
                    cargo TEXT,
                    origem TEXT,
                    influenciador TEXT,
                    classificacao TEXT,
                    data_nascimento TEXT,
                    ramo_atividade TEXT,
                    regiao TEXT,
                    sexo TEXT,
                    celular TEXT,
                    telefone TEXT,
                    ramal TEXT,
                    nextel TEXT,
                    email TEXT,
                    outra_comunicacao TEXT,
                    inativo INTEGER DEFAULT 0,
                    email_cobranca INTEGER DEFAULT 0,
                    email_nfe INTEGER DEFAULT 0,
                    email_os INTEGER DEFAULT 0,
                    email_contrato INTEGER DEFAULT 0,
                    cliente_id INTEGER,
                    criado_por TEXT,
                    criado_em TEXT DEFAULT (datetime('now', '-3 hours')),
                    atualizado_em TEXT DEFAULT (datetime('now', '-3 hours')),
                    FOREIGN KEY (cliente_id) REFERENCES clientes(id)
                )
            `);

            // Tabela de Endereços de Entrega/Instalação de Clientes (América Rental)
            db.run(`
                CREATE TABLE IF NOT EXISTS clientes_enderecos_entrega (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    cliente_id INTEGER DEFAULT 0,
                    sequencia INTEGER NOT NULL,
                    nome_local TEXT,
                    cpf_cnpj TEXT,
                    inscricao_estadual TEXT,
                    cep TEXT,
                    endereco TEXT,
                    numero TEXT,
                    complemento TEXT,
                    bairro TEXT,
                    uf TEXT,
                    municipio TEXT,
                    contato TEXT,
                    telefone TEXT,
                    ramal TEXT,
                    coordenadas TEXT,
                    razao_social TEXT,
                    nome_fantasia TEXT,
                    data_cadastro TEXT,
                    UNIQUE(cliente_id, sequencia)
                )
            `);
            db.run(`ALTER TABLE clientes_enderecos_entrega ADD COLUMN razao_social TEXT`, () => {});
            db.run(`ALTER TABLE clientes_enderecos_entrega ADD COLUMN nome_fantasia TEXT`, () => {});
            db.run(`ALTER TABLE clientes_enderecos_entrega ADD COLUMN data_cadastro TEXT`, () => {});

            // Tabela de DRE (Demonstrativo do Resultado do Exercício) (América Rental)
            db.run(`
                CREATE TABLE IF NOT EXISTS financeiro_dre (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    periodo TEXT UNIQUE NOT NULL,
                    receita_bruta REAL DEFAULT 0,
                    deducoes REAL DEFAULT 0,
                    cmv_cpv REAL DEFAULT 0,
                    despesas_operacionais REAL DEFAULT 0,
                    despesas_administrativas REAL DEFAULT 0,
                    despesas_financeiras REAL DEFAULT 0,
                    criado_em TEXT DEFAULT (datetime('now', '-3 hours')),
                    atualizado_em TEXT DEFAULT (datetime('now', '-3 hours'))
                )
            `);

            // Tabela de Propostas Comerciais (América Rental)
            db.run(`
                CREATE TABLE IF NOT EXISTS propostas (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    codigo TEXT UNIQUE,
                    local TEXT,
                    tipo TEXT,
                    atendente TEXT,
                    data_cadastro TEXT,
                    previsao_fechamento TEXT,
                    fase_negociacao TEXT,
                    modelo_impressao TEXT,
                    cliente_nome TEXT,
                    contato_nome TEXT,
                    periodo_inicio TEXT,
                    periodo_fim TEXT,
                    hora_inicio TEXT DEFAULT '00:00',
                    hora_fim TEXT DEFAULT '00:00',
                    dias_contrato INTEGER DEFAULT 0,
                    tabela_precos TEXT,
                    endereco_instalacao TEXT,
                    desconto_percent REAL DEFAULT 0,
                    desconto_reais REAL DEFAULT 0,
                    condicao_pagamento TEXT,
                    representante TEXT,
                    transportadora TEXT,
                    tipo_frete TEXT,
                    valor_frete_ida REAL DEFAULT 0,
                    valor_frete_volta REAL DEFAULT 0,
                    observacoes TEXT,
                    valor_total REAL DEFAULT 0,
                    status TEXT DEFAULT 'Ativa',
                    motivo_reprovacao TEXT,
                    contrato TEXT,
                    criado_por TEXT,
                    itens TEXT,
                    servico_precificacao_id INTEGER,
                    regiao TEXT,
                    percentual_zona REAL DEFAULT 0,
                    valor_km REAL DEFAULT 0,
                    distancia_km REAL DEFAULT 0,
                    valor_zona_calculado REAL DEFAULT 0,
                    valor_distancia_calculado REAL DEFAULT 0,
                    criado_em TEXT DEFAULT (datetime('now', '-3 hours')),
                    atualizado_em TEXT DEFAULT (datetime('now', '-3 hours'))
                )
            `);
            db.run(`ALTER TABLE propostas ADD COLUMN itens TEXT`, (err) => {
                // Ignore error if already exists
            });
            db.run(`ALTER TABLE propostas ADD COLUMN regiao TEXT`, (err) => {
                // Ignore error if already exists
            });
            db.run(`ALTER TABLE propostas ADD COLUMN servico_precificacao_id INTEGER`, (err) => {
                // Ignore error if already exists
            });
            db.run(`ALTER TABLE propostas ADD COLUMN percentual_zona REAL DEFAULT 0`, (err) => {
                // Ignore error if already exists
            });
            db.run(`ALTER TABLE propostas ADD COLUMN valor_km REAL DEFAULT 0`, (err) => {
                // Ignore error if already exists
            });
            db.run(`ALTER TABLE propostas ADD COLUMN distancia_km REAL DEFAULT 0`, (err) => {
                // Ignore error if already exists
            });
            db.run(`ALTER TABLE propostas ADD COLUMN valor_zona_calculado REAL DEFAULT 0`, (err) => {
                // Ignore error if already exists
            });
            db.run(`ALTER TABLE propostas ADD COLUMN valor_distancia_calculado REAL DEFAULT 0`, (err) => {
                // Ignore error if already exists
            });


            db.run(`ALTER TABLE propostas ADD COLUMN motivo_reprovacao TEXT`, () => {});
            db.run(`ALTER TABLE propostas ADD COLUMN contrato TEXT`, () => {});
            db.run(`ALTER TABLE propostas ADD COLUMN dias_evento TEXT`, () => {});
            db.run(`ALTER TABLE clientes_enderecos_entrega ADD COLUMN coordenadas TEXT`, () => {});

            // Tabela de precificação de serviços
            db.run(`
                CREATE TABLE IF NOT EXISTS servicos_precificacao (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome TEXT NOT NULL,
                    tabela_precos TEXT NOT NULL,
                    estrutura_produto TEXT,  -- JSON string de insumos
                    custo_insumos REAL DEFAULT 0,
                    custos_fixos TEXT,  -- JSON string de mão-de-obra/fixos
                    custo_mao_obra REAL DEFAULT 0,
                    markup_prc REAL DEFAULT 0,
                    markup_valores TEXT,     -- JSON contendo adm, impostos, lucro, outros
                    markup_tipo TEXT DEFAULT 'divisor', -- 'divisor' ou 'multiplicador'
                    preco_venda REAL DEFAULT 0,
                    observacoes TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (!err) {
                    console.log('[COMERCIAL] Tabela servicos_precificacao OK.');
                } else {
                    console.error('[COMERCIAL] Erro ao criar tabela servicos_precificacao:', err);
                }
            });

            // 1. Tabela de Itens de Custo
            db.run(`
                CREATE TABLE IF NOT EXISTS comercial_itens_custo (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    codigo TEXT UNIQUE NOT NULL,
                    descricao TEXT NOT NULL,
                    tipo_dado_financeiro TEXT NOT NULL,
                    natureza TEXT NOT NULL,
                    categoria TEXT NOT NULL,
                    unidade_medida TEXT,
                    custo_unitario REAL DEFAULT 0,
                    centro_custo TEXT,
                    vigencia TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            // 2. Tabela de Ficha Técnica (Estrutura do Serviço)
            db.run(`
                CREATE TABLE IF NOT EXISTS comercial_servicos_ficha (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    servico_codigo TEXT UNIQUE NOT NULL,
                    servico_nome TEXT NOT NULL,
                    tempo_execucao REAL DEFAULT 0,
                    custo_direto_total REAL DEFAULT 0,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);

            // 3. Tabela de Itens da Ficha Técnica
            db.run(`
                CREATE TABLE IF NOT EXISTS comercial_servicos_ficha_itens (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    ficha_id INTEGER NOT NULL,
                    item_custo_id INTEGER NOT NULL,
                    qtd_padrao REAL DEFAULT 0,
                    FOREIGN KEY(ficha_id) REFERENCES comercial_servicos_ficha(id) ON DELETE CASCADE,
                    FOREIGN KEY(item_custo_id) REFERENCES comercial_itens_custo(id)
                )
            `);

            // 4. Tabela de Precificação e Ponto de Equilíbrio
            db.run(`
                CREATE TABLE IF NOT EXISTS comercial_precificacao_viabilidade (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    servico_codigo TEXT UNIQUE NOT NULL,
                    rateio_despesas_fixas REAL DEFAULT 0,
                    margem_lucro REAL DEFAULT 0,
                    preco_sugerido_dia REAL DEFAULT 0,
                    preco_sugerido_semana REAL DEFAULT 0,
                    preco_sugerido_mes REAL DEFAULT 0,
                    despesas_fixas_mensais REAL DEFAULT 0,
                    modelo_calculo TEXT DEFAULT 'por_fora',
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY(servico_codigo) REFERENCES comercial_servicos_ficha(servico_codigo) ON DELETE CASCADE
                )
            `, (err) => {
                if (!err) {
                    db.run("ALTER TABLE comercial_precificacao_viabilidade ADD COLUMN modelo_calculo TEXT DEFAULT 'por_fora'", () => {});
                }
            });

            // 5. Tabela de Rateio de Custos
            db.run(`
                CREATE TABLE IF NOT EXISTS comercial_rateio_custo (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    periodo TEXT NOT NULL,
                    centro_custo TEXT NOT NULL,
                    tipo TEXT NOT NULL, -- 'Fixo' ou 'Variável'
                    horas_periodo REAL DEFAULT 0,
                    valor_total REAL DEFAULT 0,
                    valor_hora REAL DEFAULT 0,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(periodo, centro_custo, tipo)
                )
            `, (err) => {
                if (!err) {
                    criarTabelasContratos();
                }
            });

            function criarTabelasContratos() {
                // Tabela de Textos Legais
                db.run(`
                    CREATE TABLE IF NOT EXISTS comercial_textos_legais (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        codigo INTEGER UNIQUE,
                        descricao TEXT NOT NULL,
                        texto_legal TEXT NOT NULL,
                        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                    )
                `, (errTextos) => {
                    if (!errTextos) {
                        // Semeamento de Textos Legais
                        db.get("SELECT COUNT(*) as count FROM comercial_textos_legais", [], (errCount, row) => {
                            if (!errCount && row.count === 0) {
                                const textosSeed = [
                                    { codigo: 1, descricao: "Proposta Evento", texto: "Cláusula Legal Padrão para Eventos: O locatário declara estar ciente de que a instalação dos equipamentos ocorrerá em conformidade com as normas técnicas de segurança vigente, responsabilizando-se civil e criminalmente por qualquer alteração estrutural não autorizada." },
                                    { codigo: 2, descricao: "Proposta Obra Mensal", texto: "Cláusula Legal Padrão para Obras Mensais: Fica acordado que a manutenção preventiva dos equipamentos será realizada mensalmente pela locadora. O locatário deverá garantir livre acesso e condições seguras de trabalho para os técnicos no local." },
                                    { codigo: 3, descricao: "Proposta Limpa Fossa", texto: "Cláusula Legal Padrão para Limpa Fossa: Os serviços de esgotamento e transporte de efluentes serão realizados conforme regulamentação dos órgãos ambientais competentes. O contratante garante a procedência não-industrial dos resíduos." },
                                    { codigo: 4, descricao: "Proposta VAC", texto: "Cláusula Legal Padrão para VAC: Os termos de limpeza e higienização seguem rigorosamente os parâmetros de vazão e sucção projetados. Eventuais custos de descarte de efluentes em estações homologadas correm por conta do contratante." },
                                    { codigo: 5, descricao: "ADITIVO", texto: "Cláusula de Aditivo Contratual: Este termo adita o contrato original para prorrogar o prazo de vigência ou alterar a quantidade de equipamentos, mantendo-se inalteradas as demais cláusulas não conflitantes." },
                                    { codigo: 6, descricao: "TERCEIROS", texto: "Cláusula de Serviços de Terceiros: A contratação de terceiros para a execução de serviços complementares exige prévia anuência por escrito da contratada, respondendo a contratante pelos atos desses terceiros." },
                                    { codigo: 7, descricao: "Proposta de Venda", texto: "Cláusula Legal para Proposta de Venda: A propriedade dos bens objeto da presente venda só se transferirá em definitivo ao comprador após a quitação integral das parcelas pactuadas nesta proposta." },
                                    { codigo: 8, descricao: "Proposta Locação Container", texto: "Cláusula Legal para Locação de Container: O container locado destina-se exclusivamente a depósito de materiais de construção, sendo vedada a estocagem de inflamáveis, explosivos, resíduos biológicos ou uso como habitação." },
                                    { codigo: 9, descricao: "Proposta Obra Quinzenal", texto: "Cláusula Legal para Obras Quinzenais: O ciclo de manutenção e vistorias ocorrerá a cada 15 dias corridos. Falhas na disponibilização do equipamento para equipe técnica sujeitam o locatário a multa contratual." },
                                    { codigo: 10, descricao: "Proposta Obra Semanal", texto: "Cláusula Legal para Obras Semanais: As vistorias técnicas serão realizadas uma vez por semana. O cronograma de visitas será ajustado previamente para minimizar interferências na atividade produtiva do canteiro." },
                                    { codigo: 11, descricao: "Proposta Limpa Fossa Mensal", texto: "Cláusula Legal para Limpa Fossa Mensal: O contrato engloba serviços programados mensais de esgotamento de fossas sépticas, limitados ao volume máximo contratado por intervenção." }
                                ];
                                const stmt = db.prepare("INSERT INTO comercial_textos_legais (codigo, descricao, texto_legal) VALUES (?, ?, ?)");
                                textosSeed.forEach(item => {
                                    stmt.run(item.codigo, item.descricao, item.texto);
                                });
                                stmt.finalize();
                                console.log("[DATABASE] Semeado comercial_textos_legais com sucesso.");
                            }
                        });
                    }
                });

                // Tabela de Modelos de Contrato
                db.run(`
                    CREATE TABLE IF NOT EXISTS comercial_modelos_contrato (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        nome TEXT UNIQUE NOT NULL,
                        caputs TEXT NOT NULL, -- JSON string contendo o array estruturado de caputs
                        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                    )
                `, (errModelos) => {
                    if (!errModelos) {
                        // Semeamento de Modelos de Contrato
                        db.get("SELECT COUNT(*) as count FROM comercial_modelos_contrato", [], (errCount, row) => {
                            if (!errCount && row.count === 0) {
                                const caputsPadrao = JSON.stringify([
                                    {
                                        id: "cpt_contratante",
                                        tipo: "CONTRATANTE",
                                        titulo: "CONTRATANTE (DADOS DO CLIENTE)",
                                        conteudo: "CONTRATANTE: {{CLIENTE_RAZAO}}, inscrito(a) no CNPJ/CPF sob nº {{CLIENTE_CNPJ}}, com sede/endereço de instalação em {{CLIENTE_ENDERECO}}."
                                    },
                                    {
                                        id: "cpt_contratado",
                                        tipo: "CONTRATADO",
                                        titulo: "CONTRATADO (DADOS DO LOCADOR)",
                                        conteudo: "CONTRATADO: AMERICA RENTAL EQUIPAMENTOS LTDA, inscrita no CNPJ sob nº 02.089.969/0001-06, com sede na Rua Bom Jardim, 201 - Residencial Parque Cumbica, Guarulhos - SP."
                                    },
                                    {
                                        id: "cpt_valores",
                                        tipo: "VALORES",
                                        titulo: "DO VALOR E FATURAMENTO",
                                        conteudo: "Os valores locatícios dos equipamentos e serviços estão detalhados na proposta comercial. O montante estimado é de {{VALOR_TOTAL}} ({{VALOR_EXTENSO}}), faturado de acordo com a tabela de preços {{TABELA_PRECO}} e condições de pagamento pactuadas em {{CONDICAO_PAGAMENTO}}."
                                    },
                                    {
                                        id: "cpt_legal",
                                        tipo: "TEXTO_LEGAL",
                                        titulo: "DISPOSIÇÕES LEGAIS E CONTRATUAIS",
                                        textoLegalId: 2
                                    }
                                ]);

                                const modelosSeed = [
                                    { nome: "Locação Obra", caputs: caputsPadrao },
                                    { nome: "Locação Evento", caputs: JSON.stringify([
                                        {
                                            id: "cpt_contratante",
                                            tipo: "CONTRATANTE",
                                            titulo: "CONTRATANTE",
                                            conteudo: "CONTRATANTE: {{CLIENTE_RAZAO}}, inscrito(a) no CNPJ/CPF sob nº {{CLIENTE_CNPJ}}."
                                        },
                                        {
                                            id: "cpt_contratado",
                                            tipo: "CONTRATADO",
                                            titulo: "CONTRATADA",
                                            conteudo: "CONTRATADA: AMERICA RENTAL EQUIPAMENTOS LTDA, inscrita no CNPJ sob nº 02.089.969/0001-06."
                                        },
                                        {
                                            id: "cpt_valores",
                                            tipo: "VALORES",
                                            titulo: "VALORES DO EVENTO",
                                            conteudo: "Para a realização do evento temporário, o valor total pactuado é de {{VALOR_TOTAL}} ({{VALOR_EXTENSO}}), compreendendo o período de início em {{PERIODO_INICIO}} até {{PERIODO_FIM}}."
                                        },
                                        {
                                            id: "cpt_legal",
                                            tipo: "TEXTO_LEGAL",
                                            titulo: "NORMAS PARA EVENTOS",
                                            textoLegalId: 1
                                        }
                                    ]) },
                                    { nome: "Proposta Simplificada", caputs: JSON.stringify([
                                        {
                                            id: "cpt_contratante",
                                            tipo: "CONTRATANTE",
                                            titulo: "CONTRATANTE",
                                            conteudo: "CONTRATANTE: {{CLIENTE_RAZAO}} (CNPJ/CPF: {{CLIENTE_CNPJ}})."
                                        },
                                        {
                                            id: "cpt_valores",
                                            tipo: "VALORES",
                                            titulo: "VALORES E CONDIÇÕES",
                                            conteudo: "Valor Total Estimado: {{VALOR_TOTAL}} com faturamento via {{CONDICAO_PAGAMENTO}}."
                                        }
                                    ]) },
                                    { nome: "Proposta Completa", caputs: caputsPadrao }
                                ];

                                const stmt = db.prepare("INSERT INTO comercial_modelos_contrato (nome, caputs) VALUES (?, ?)");
                                modelosSeed.forEach(item => {
                                    stmt.run(item.nome, item.caputs);
                                });
                                stmt.finalize();
                                console.log("[DATABASE] Semeado comercial_modelos_contrato com sucesso.");
                            }
                        });
                    }
                });
            }


            // ── Tabela de Equipamentos (Controle de Estoque Administrativo) ──────────
            db.run(`
                CREATE TABLE IF NOT EXISTS estoque_equipamentos (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    codigo TEXT UNIQUE NOT NULL,
                    nome TEXT NOT NULL,
                    unidade_medida TEXT NOT NULL DEFAULT 'UNIDADE [UN]',
                    fonte_fornecimento TEXT NOT NULL DEFAULT 'OUTROS',
                    grupo_produto TEXT NOT NULL DEFAULT 'STANDARD',
                    especificacao_tecnica TEXT DEFAULT '',
                    produto_venda INTEGER DEFAULT 0,
                    tipo_item TEXT NOT NULL DEFAULT 'matriz',
                    criado_por TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (!err) {
                    console.log('[ESTOQUE] Tabela estoque_equipamentos OK.');
                    db.run("ALTER TABLE estoque_equipamentos ADD COLUMN tipo_item TEXT NOT NULL DEFAULT 'matriz'", () => {});
                    db.run("UPDATE estoque_equipamentos SET codigo = PRINTF('%05d', CAST(REPLACE(REPLACE(UPPER(codigo), 'EQ-', ''), 'EQ', '') AS INTEGER)) WHERE codigo LIKE 'EQ%'", () => {});
                    db.run("UPDATE estoque_equipamentos SET fonte_fornecimento = UPPER(fonte_fornecimento), grupo_produto = UPPER(grupo_produto)", () => {
                        db.run("UPDATE estoque_equipamentos SET fonte_fornecimento = 'QUÍMICOS OBRA' WHERE fonte_fornecimento = 'BANHEIROS QUÍMICOS OBRA'", () => {});
                        db.run("UPDATE estoque_equipamentos SET fonte_fornecimento = 'QUÍMICOS EVENTO' WHERE fonte_fornecimento = 'BANHEIROS QUÍMICOS EVENTO'", () => {});
                        db.run("UPDATE estoque_equipamentos SET fonte_fornecimento = 'HIDRÁULICOS' WHERE fonte_fornecimento = 'BANHEIROS HIDRÁULICOS'", () => {});
                        const codigosVac = [
                            '00048','00049','00050','00051','00052','00053','00054','00055','00056','00057','00058',
                            '00059','00060','00061','00062','00063','00064','00065','00066','00067','00068','00069',
                            '00117','00118','00119','00120','00121','00122','00123','00124','00125','00126','00127',
                            '00128','00129','00130','00131','00132','00133','00134','00135','00136','00137',
                            '00138','00139','00140','00141','00142','00143','00144','00145','00146','00147','00148',
                            '00149','00150','00151','00152','00153','00154','00155','00156','00157','00158',
                            '00159','00160',
                            '00191','00192','00193','00194','00195','00196','00197','00198','00199','00200','00201',
                            '00202','00203','00204','00205','00206','00207','00208','00209','00210','00211','00212'
                        ];
                        const nomesVac = [
                            'BANHEIRO QUÍMICO STANDARD VAC O01XZC','BANHEIRO QUÍMICO STANDARD VAC O01XZA','BANHEIRO QUÍMICO STANDARD VAC O01XZV',
                            'BANHEIRO QUÍMICO STANDARD VAC O02XZC','BANHEIRO QUÍMICO STANDARD VAC O02XZA','BANHEIRO QUÍMICO STANDARD VAC O02XZV',
                            'BANHEIRO QUÍMICO STANDARD VAC O03XZC','BANHEIRO QUÍMICO STANDARD VAC O03XZA','BANHEIRO QUÍMICO STANDARD VAC O03XZV',
                            'BANHEIRO QUÍMICO STANDARD VAC O04XZC','BANHEIRO QUÍMICO STANDARD VAC O04XZA','BANHEIRO QUÍMICO STANDARD VAC O04XZV',
                            'BANHEIRO QUÍMICO STANDARD VAC O05XZC','BANHEIRO QUÍMICO STANDARD VAC O05XZA','BANHEIRO QUÍMICO STANDARD VAC O05XZV',
                            'BANHEIRO QUÍMICO STANDARD VAC O06XZC','BANHEIRO QUÍMICO STANDARD VAC O06XZA','BANHEIRO QUÍMICO STANDARD VAC O06XZV',
                            'BANHEIRO QUÍMICO STANDARD VAC O07XZC','BANHEIRO QUÍMICO STANDARD VAC O07XZA','BANHEIRO QUÍMICO STANDARD VAC O07XZV',
                            'BANHEIRO QUÍMICO STANDARD VAC',
                            'BANHEIRO QUÍMICO LUXO VAC O01XZC','BANHEIRO QUÍMICO LUXO VAC O01XZA','BANHEIRO QUÍMICO LUXO VAC O01XZV',
                            'BANHEIRO QUÍMICO LUXO VAC O02XZC','BANHEIRO QUÍMICO LUXO VAC O02XZA','BANHEIRO QUÍMICO LUXO VAC O02XZV',
                            'BANHEIRO QUÍMICO LUXO VAC O03XZC','BANHEIRO QUÍMICO LUXO VAC O03XZA','BANHEIRO QUÍMICO LUXO VAC O03XZV',
                            'BANHEIRO QUÍMICO LUXO VAC O04XZC','BANHEIRO QUÍMICO LUXO VAC O04XZA','BANHEIRO QUÍMICO LUXO VAC O04XZV',
                            'BANHEIRO QUÍMICO LUXO VAC O05XZC','BANHEIRO QUÍMICO LUXO VAC O05XZA','BANHEIRO QUÍMICO LUXO VAC O05XZV',
                            'BANHEIRO QUÍMICO LUXO VAC O06XZC','BANHEIRO QUÍMICO LUXO VAC O06XZA','BANHEIRO QUÍMICO LUXO VAC O06XZV',
                            'BANHEIRO QUÍMICO LUXO VAC O07XZC','BANHEIRO QUÍMICO LUXO VAC O07XZA','BANHEIRO QUÍMICO LUXO VAC O07XZV',
                            'BANHEIRO QUÍMICO EXTRA LUXO VAC O01XZC','BANHEIRO QUÍMICO EXTRA LUXO VAC O01XZA','BANHEIRO QUÍMICO EXTRA LUXO VAC O01XZV',
                            'BANHEIRO QUÍMICO EXTRA LUXO VAC O02XZC','BANHEIRO QUÍMICO EXTRA LUXO VAC O02XZA','BANHEIRO QUÍMICO EXTRA LUXO VAC O02XZV',
                            'BANHEIRO QUÍMICO EXTRA LUXO VAC O03XZC','BANHEIRO QUÍMICO EXTRA LUXO VAC O03XZA','BANHEIRO QUÍMICO EXTRA LUXO VAC O03XZV',
                            'BANHEIRO QUÍMICO EXTRA LUXO VAC O04XZC','BANHEIRO QUÍMICO EXTRA LUXO VAC O04XZA','BANHEIRO QUÍMICO EXTRA LUXO VAC O04XZV',
                            'BANHEIRO QUÍMICO EXTRA LUXO VAC O05XZC','BANHEIRO QUÍMICO EXTRA LUXO VAC O05XZA','BANHEIRO QUÍMICO EXTRA LUXO VAC O05XZV',
                            'BANHEIRO QUÍMICO EXTRA LUXO VAC O06XZC','BANHEIRO QUÍMICO EXTRA LUXO VAC O06XZA','BANHEIRO QUÍMICO EXTRA LUXO VAC O06XZV',
                            'BANHEIRO QUÍMICO EXTRA LUXO VAC O07XZC','BANHEIRO QUÍMICO EXTRA LUXO VAC O07XZA','BANHEIRO QUÍMICO EXTRA LUXO VAC O07XZV',
                            'BANHEIRO QUÍMICO LUXO VAC','BANHEIRO QUÍMICO EXTRA LUXO VAC',
                            'BANHEIRO QUÍMICO PCD VAC O01XZC','BANHEIRO QUÍMICO PCD VAC O01XZA','BANHEIRO QUÍMICO PCD VAC O01XZV',
                            'BANHEIRO QUÍMICO PCD VAC O02XZC','BANHEIRO QUÍMICO PCD VAC O02XZA','BANHEIRO QUÍMICO PCD VAC O02XZV',
                            'BANHEIRO QUÍMICO PCD VAC O03XZC','BANHEIRO QUÍMICO PCD VAC O03XZA','BANHEIRO QUÍMICO PCD VAC O03XZV',
                            'BANHEIRO QUÍMICO PCD VAC O04XZC','BANHEIRO QUÍMICO PCD VAC O04XZA','BANHEIRO QUÍMICO PCD VAC O04XZV',
                            'BANHEIRO QUÍMICO PCD VAC O05XZC','BANHEIRO QUÍMICO PCD VAC O05XZA','BANHEIRO QUÍMICO PCD VAC O05XZV',
                            'BANHEIRO QUÍMICO PCD VAC O06XZC','BANHEIRO QUÍMICO PCD VAC O06XZA','BANHEIRO QUÍMICO PCD VAC O06XZV',
                            'BANHEIRO QUÍMICO PCD VAC O07XZC','BANHEIRO QUÍMICO PCD VAC O07XZA','BANHEIRO QUÍMICO PCD VAC O07XZV',
                            'BANHEIRO QUÍMICO PCD VAC'
                        ];
                        const phCod = codigosVac.map(() => '?').join(',');
                        const phNom = nomesVac.map(() => '?').join(',');
                        db.run(
                            `UPDATE estoque_equipamentos SET grupo_produto = 'VAC' WHERE (TRIM(codigo) IN (${phCod}) OR UPPER(TRIM(nome)) IN (${phNom})) AND grupo_produto != 'VAC'`,
                            [...codigosVac, ...nomesVac],
                            (errVac) => {
                                if (errVac) console.warn('[ESTOQUE] Aviso ao atualizar grupo VAC:', errVac.message);
                            }
                        );
                    });
                }
            });

// Migração automática: colaboradores com tipo_contrato = 'Serviço' (que não estejam Desligados) ficam com status = 'Serviço' e sem cargo
db.run("UPDATE colaboradores SET status = 'Serviço', cargo = '' WHERE COALESCE(TRIM(tipo_contrato), '') IN ('Serviço', 'SERVIÇO', 'serviço', 'Servico', 'SERVICO', 'servico') AND COALESCE(TRIM(status), '') != 'Desligado'", () => {});

// Regra global: Colaboradores com tipo_contrato = 'Serviço' (ou status = 'Serviço') NÃO aparecem em avaliações,
// cursos, treinamentos, palestras, recibos, rota redonda, equipes, benefícios ou qualquer outra tela,
// aparecendo APENAS no Cadastro de Colaboradores e no Controle de Usuários (que passam /* INCLUIR_SERVICO */ na query).
const _SUB_NO_SERVICO = "(SELECT * FROM colaboradores WHERE COALESCE(TRIM(tipo_contrato), '') NOT IN ('Serviço', 'SERVIÇO', 'serviço', 'Servico', 'SERVICO', 'servico') AND COALESCE(TRIM(status), '') NOT IN ('Serviço', 'SERVIÇO', 'serviço', 'Servico', 'SERVICO', 'servico'))";
const _SQL_RESERVED_KW = /^(WHERE|ORDER|GROUP|LIMIT|LEFT|INNER|RIGHT|CROSS|JOIN|ON|UNION|HAVING|SET|VALUES|NATURAL|OUTER|AS)$/i;

const _origDbAll = db.all.bind(db);
db.all = function (sql, ...rest) {
    if (typeof sql === 'string' && !sql.includes('/* INCLUIR_SERVICO */') && /\bcolaboradores\b/i.test(sql) && /^\s*(?:\/\*[\s\S]*?\*\/\s*)*(SELECT|WITH)\b/i.test(sql)) {
        sql = sql.replace(/\b(FROM|JOIN)\s+colaboradores(?:\s+(?:AS\s+)?([a-zA-Z_]\w*))?/gi, (match, kw, alias) => {
            if (alias && !_SQL_RESERVED_KW.test(alias)) {
                return kw + ' ' + _SUB_NO_SERVICO + ' ' + alias;
            }
            if (alias && _SQL_RESERVED_KW.test(alias)) {
                return kw + ' ' + _SUB_NO_SERVICO + ' colaboradores ' + alias;
            }
            return kw + ' ' + _SUB_NO_SERVICO + ' colaboradores';
        });

        const cbIdx = rest.findIndex(arg => typeof arg === 'function');
        if (cbIdx !== -1) {
            const origCb = rest[cbIdx];
            rest[cbIdx] = function (err, rows) {
                if (!err && Array.isArray(rows)) {
                    rows = rows.filter(r => {
                        if (!r || typeof r !== 'object') return true;
                        const tc = String(r.tipo_contrato || '').trim().toLowerCase();
                        const st = String(r.status || r.colab_status || '').trim().toLowerCase();
                        return tc !== 'serviço' && tc !== 'servico' && st !== 'serviço' && st !== 'servico';
                    });
                }
                return origCb.call(this, err, rows);
            };
        }
    }
    return _origDbAll(sql, ...rest);
};

module.exports = db;
