// ============================================================
// MÓDULO: USUÁRIOS E PERMISSÕES
// ============================================================

const TELAS_SISTEMA = [
    // Módulo RH (Ordem exata do menu lateral)
    { modulo: 'RH', pagina_id: 'dashboard',             pagina_nome: 'Dashboard', icone: 'ph-squares-four' },
    { modulo: 'RH', pagina_id: 'colaboradores-total',     pagina_nome: 'Colaboradores (Total — Editar/Criar)', icone: 'ph-address-book' },
    { modulo: 'RH', pagina_id: 'colaboradores-parcial',    pagina_nome: 'Colaboradores (Parcial — Só Prontuário)', icone: 'ph-folder-open' },
    { modulo: 'RH', pagina_id: 'satisfacao-rh',          pagina_nome: 'Satisfação', icone: 'ph-smiley' },
    { modulo: 'RH', pagina_id: 'desempenho-rh',          pagina_nome: 'Desempenho', icone: 'ph-trend-up' },
    { modulo: 'RH', pagina_id: 'assinaturas-digitais',   pagina_nome: 'Assinaturas Digitais', icone: 'ph-signature' },
    { modulo: 'RH', pagina_id: 'ferias',                 pagina_nome: 'Férias', icone: 'ph-airplane-tilt' },
    { modulo: 'RH', pagina_id: 'experiencia',            pagina_nome: 'Experiência do Colaborador', icone: 'ph-user-check' },
    { modulo: 'RH', pagina_id: 'admissao',               pagina_nome: 'Admissão', icone: 'ph-list-checks' },
    { modulo: 'RH', pagina_id: 'integracao',             pagina_nome: 'Integração', icone: 'ph-users-three' },
    { modulo: 'RH', pagina_id: 'faculdade',              pagina_nome: 'Faculdade', icone: 'ph-graduation-cap' },
    { modulo: 'Diretoria', pagina_id: 'dissidio',               pagina_nome: 'Dissídio', icone: 'ph-trend-up' },
    { modulo: 'RH', pagina_id: 'rh-agenda',              pagina_nome: 'Agenda RH', icone: 'ph-calendar-check' },
    { modulo: 'RH', pagina_id: 'rh-agenda-gestor-escala', pagina_nome: 'Agenda RH - Gestor de escala', icone: 'ph-calendar-check' },
    { modulo: 'RH', pagina_id: 'recibos',                pagina_nome: 'Recibos', icone: 'ph-receipt' },
    { modulo: 'RH', pagina_id: 'pagamentos-massa',       pagina_nome: 'Docs. em Massa', icone: 'ph-files' },
    { modulo: 'RH', pagina_id: 'rh-academia',          pagina_nome: 'Academia', icone: 'ph-barbell' },
    { modulo: 'RH', pagina_id: 'rh-padaria',          pagina_nome: 'Padaria', icone: 'ph-cookie' },
    { modulo: 'RH', pagina_id: 'rh-faculdade-pagamentos',          pagina_nome: 'Faculdade (Pagamentos)', icone: 'ph-graduation-cap' },
    { modulo: 'RH', pagina_id: 'rh-logistica-sinistros', pagina_nome: 'Sinistros (RH)', icone: 'ph-warning-circle' },
    { modulo: 'RH', pagina_id: 'rh-logistica-multas',    pagina_nome: 'Multas (RH)', icone: 'ph-receipt' },
    { modulo: 'RH', pagina_id: 'fechamento',              pagina_nome: 'Fechamento', icone: 'ph-calculator' },
    { modulo: 'RH', pagina_id: 'testes-candidatos',        pagina_nome: 'Candidatos (RH)', icone: 'ph-clipboard-text' },
    { modulo: 'APP', pagina_id: 'app-lideranca-candidatos', pagina_nome: 'Lideran\u00e7a \u203a Candidatos', icone: 'ph-user-list' },
    { modulo: 'APP', pagina_id: 'app-lideranca-retiradas', pagina_nome: 'Lideran\u00e7a \u203a Retiradas', icone: 'ph-arrow-u-down-left' },
    { modulo: 'APP', pagina_id: 'app-lideranca-entregas',  pagina_nome: 'Lideran\u00e7a \u203a Entregas',  icone: 'ph-truck' },
    { modulo: 'APP', pagina_id: 'app-lideranca-resumo-rota', pagina_nome: 'Lideran\u00e7a \u203a Resumo da Rota', icone: 'ph-map-trifold' },
    { modulo: 'APP', pagina_id: 'app-lideranca-lavagem', pagina_nome: 'Lideran\u00e7a \u203a Lavagem de Ve\u00edculos', icone: 'ph-drop' },
    { modulo: 'APP', pagina_id: 'app-lideranca-separacao', pagina_nome: 'Lideran\u00e7a \u203a Separa\u00e7\u00e3o', icone: 'ph-package' },
    { modulo: 'APP', pagina_id: 'app-lideranca-insumos', pagina_nome: 'Lideran\u00e7a \u203a Insumos', icone: 'ph-flask' },
    { modulo: 'RH', pagina_id: 'rota-sucesso-ajudantes',   pagina_nome: 'Ajudantes',  icone: 'ph-rocket' },
    { modulo: 'RH', pagina_id: 'rota-sucesso-motoristas',  pagina_nome: 'Motoristas', icone: 'ph-rocket' },
    // Prontuário Digital Abas
    { modulo: 'RH', pagina_id: 'prontuario-checklist', pagina_nome: '00. CheckList', icone: 'ph-list-checks' },
    { modulo: 'RH', pagina_id: 'prontuario-ficha', pagina_nome: 'Ficha Cadastral', icone: 'ph-file-text' },
    { modulo: 'RH', pagina_id: 'prontuario-pagamentos', pagina_nome: 'Pagamentos', icone: 'ph-currency-dollar' },
    { modulo: 'RH', pagina_id: 'prontuario-aso', pagina_nome: 'ASO', icone: 'ph-stethoscope' },
    { modulo: 'RH', pagina_id: 'prontuario-epi', pagina_nome: 'Ficha de EPI', icone: 'ph-shield-check' },
    { modulo: 'RH', pagina_id: 'prontuario-atestados', pagina_nome: 'Faltas e Atestados', icone: 'ph-calendar-x' },
    { modulo: 'RH', pagina_id: 'prontuario-contratos', pagina_nome: 'Contratos', icone: 'ph-handshake' },
    { modulo: 'RH', pagina_id: 'prontuario-avaliacao', pagina_nome: 'Avaliação', icone: 'ph-clipboard-text' },
    { modulo: 'RH', pagina_id: 'prontuario-ocorrencias', pagina_nome: 'Ocorrências', icone: 'ph-warning-circle' },
    { modulo: 'RH', pagina_id: 'prontuario-faculdade', pagina_nome: 'Faculdade', icone: 'ph-graduation-cap' },
    { modulo: 'RH', pagina_id: 'prontuario-certificados', pagina_nome: 'Certificados', icone: 'ph-certificate' },
    { modulo: 'RH', pagina_id: 'prontuario-dependentes', pagina_nome: 'Dependentes', icone: 'ph-users' },
    { modulo: 'RH', pagina_id: 'prontuario-multas', pagina_nome: 'Multas', icone: 'ph-receipt' },
    { modulo: 'RH', pagina_id: 'prontuario-sinistros', pagina_nome: 'Sinistros', icone: 'ph-warning' },
    { modulo: 'RH', pagina_id: 'prontuario-rescisao', pagina_nome: 'Rescisão', icone: 'ph-file-x' },
    // Módulo Logística
    { modulo: 'Logística', pagina_id: 'logistica-dashboard',    pagina_nome: 'Dashboard Logística', icone: 'ph-chart-bar' },
    { modulo: 'Logística', pagina_id: 'logistica-pipeline',     pagina_nome: 'Pipeline OS',   icone: 'ph-kanban' },
    { modulo: 'Logística', pagina_id: 'logistica-rota-redonda', pagina_nome: 'OS', icone: 'ph-clipboard-text' },
    { modulo: 'Logística', pagina_id: 'logistica-videos-os',  pagina_nome: 'Observações OS', icone: 'ph-video-camera' },
    { modulo: 'Logística', pagina_id: 'logistica-resumo-rota',  pagina_nome: 'Resumo de Rota', icone: 'ph-list-numbers' },
    { modulo: 'Logística', pagina_id: 'logistica-frota',        pagina_nome: 'Frota (Gestão)',         icone: 'ph-truck' },
    { modulo: 'Logística', pagina_id: 'logistica-frota-manutencao', pagina_nome: 'Frota (Manutenção)', icone: 'ph-wrench' },
    { modulo: 'Logística', pagina_id: 'logistica-multas',       pagina_nome: 'Multas',         icone: 'ph-receipt' },
    { modulo: 'Logística', pagina_id: 'logistica-credenciamento', pagina_nome: 'Credenciamento', icone: 'ph-identification-card' },
    { modulo: 'Logística', pagina_id: 'logistica-senhas',         pagina_nome: 'Cofre de Senhas', icone: 'ph-lock-key' },

    { modulo: 'Logística', pagina_id: 'logistica-sinistros',       pagina_nome: 'Sinistros Logística',  icone: 'ph-warning' },
    { modulo: 'Logística', pagina_id: 'logistica-agenda',         pagina_nome: 'Agenda Logística', icone: 'ph-calendar' },
    { modulo: 'Logística', pagina_id: 'logistica-epi',            pagina_nome: 'Entrega de EPI',   icone: 'ph-shield-check' },
    { modulo: 'Logística', pagina_id: 'logistica-equipes',        pagina_nome: 'Equipes',       icone: 'ph-users-three' },
    { modulo: 'Logística', pagina_id: 'logistica-estoque',        pagina_nome: 'Estoque',       icone: 'ph-package' },
    // Módulo Financeiro
    { modulo: 'Financeiro', pagina_id: 'compras-gestao-frota', pagina_nome: 'Gestão de Frota', icone: 'ph-truck' },
    { modulo: 'Financeiro', pagina_id: 'compras-corretivas', pagina_nome: 'Corretiva', icone: 'ph-wrench' },
    { modulo: 'Financeiro', pagina_id: 'compras-revisao', pagina_nome: 'Revisão', icone: 'ph-seal-check' },
    { modulo: 'Financeiro', pagina_id: 'compras-estoque', pagina_nome: 'Estoque', icone: 'ph-package' },
    // Módulo Comercial
    { modulo: 'Comercial', pagina_id: 'comercial-dashboard', pagina_nome: 'Relatórios → Dashboard', icone: 'ph-chart-line-up' },
    { modulo: 'Comercial', pagina_id: 'comercial-rel-clientes', pagina_nome: 'Relatórios → Relação de Clientes', icone: 'ph-users' },
    { modulo: 'Comercial', pagina_id: 'comercial-rel-enderecos', pagina_nome: 'Relatórios → Relação de Endereços', icone: 'ph-map-pin' },
    { modulo: 'Comercial', pagina_id: 'comercial-rel-propostas', pagina_nome: 'Relatórios → Relação de Propostas', icone: 'ph-file-text' },
    { modulo: 'Comercial', pagina_id: 'comercial-rel-contratos', pagina_nome: 'Relatórios → Relação de Contratos', icone: 'ph-files' },
    { modulo: 'Comercial', pagina_id: 'comercial-rel-os', pagina_nome: 'Relatórios → Relação de OS', icone: 'ph-clipboard-text' },
    { modulo: 'Comercial', pagina_id: 'comercial-modelos-propostas', pagina_nome: 'Modelo Proposta', icone: 'ph-files' },
    { modulo: 'Comercial', pagina_id: 'comercial-tabela-precos', pagina_nome: 'Tabela Preços', icone: 'ph-table' },
    { modulo: 'Comercial', pagina_id: 'estoque-equipamentos', pagina_nome: 'Equipamentos', icone: 'ph-cube' },
    { modulo: 'Comercial', pagina_id: 'comercial-valores-avarias', pagina_nome: 'Valores de Avarias', icone: 'ph-warning-octagon' },
    { modulo: 'Comercial', pagina_id: 'comercial-modelos-contrato', pagina_nome: 'Modelos Contratos', icone: 'ph-file-doc' },
    { modulo: 'Comercial', pagina_id: 'comercial-credenciamento', pagina_nome: 'Solicitar Credencial', icone: 'ph-identification-card' },
    { modulo: 'Comercial', pagina_id: 'comercial-prospeccao', pagina_nome: 'Prospecção', icone: 'ph-binoculars' },
    { modulo: 'Comercial', pagina_id: 'comercial-proposta', pagina_nome: 'Proposta', icone: 'ph-file-text' },
    { modulo: 'Comercial', pagina_id: 'comercial-propostas-nova', pagina_nome: 'Propostas', icone: 'ph-file-text' },
    { modulo: 'Comercial', pagina_id: 'comercial-contratos', pagina_nome: 'Contratos', icone: 'ph-files' }, { modulo: 'Comercial', pagina_id: 'comercial-os', pagina_nome: 'OS', icone: 'ph-clipboard-text' },
    { modulo: 'Comercial', pagina_id: 'comercial-assinaturas', pagina_nome: 'Assinaturas', icone: 'ph-signature' },
    { modulo: 'Comercial', pagina_id: 'comercial-clientes', pagina_nome: 'Cadastro de Cliente', icone: 'ph-user-plus' },
    { modulo: 'Comercial', pagina_id: 'comercial-eventos', pagina_nome: 'Cadastro de Evento', icone: 'ph-calendar-star' },
    { modulo: 'Comercial', pagina_id: 'comercial-padrao-edicao', pagina_nome: 'Padrão (edição)', icone: 'ph-pencil-simple' },
    { modulo: 'Comercial', pagina_id: 'comercial-padrao-visualizacao', pagina_nome: 'Padrão (visualização)', icone: 'ph-eye' },
    { modulo: 'Comercial', pagina_id: 'comercial-comissao', pagina_nome: 'Comissão', icone: 'ph-currency-circle-dollar' },
    { modulo: 'Comercial', pagina_id: 'comercial-aprovacao-logistica-solicitacao', pagina_nome: 'Aprovação Logística (Solicitação)', icone: 'ph-truck' },
    { modulo: 'Comercial', pagina_id: 'comercial-aprovacao-logistica-aprovacao', pagina_nome: 'Aprovação Logística (Aprovação)', icone: 'ph-seal-check' },
    { modulo: 'Comercial', pagina_id: 'comercial-aprovacao-valores-usuario', pagina_nome: 'Aprovação de Valores (Usuário)', icone: 'ph-currency-circle-dollar' },
    { modulo: 'Comercial', pagina_id: 'comercial-aprovacao-valores-gestor', pagina_nome: 'Aprovação de Valores (Gestor)', icone: 'ph-seal-check' },
    // Módulo Administrativo
    { modulo: 'Administrativo', pagina_id: 'licencas-america-rental', pagina_nome: 'Licenças — América Rental', icone: 'ph-building-office' },
    { modulo: 'Administrativo', pagina_id: 'licencas-attend-ambiental', pagina_nome: 'Licenças — Attend Ambiental', icone: 'ph-leaf' },
    { modulo: 'Administrativo', pagina_id: 'licencas-brk', pagina_nome: 'Licenças — BRK', icone: 'ph-factory' },
    { modulo: 'Administrativo', pagina_id: 'licencas-outras-licencas', pagina_nome: 'Licenças — Outras Licenças', icone: 'ph-folders' },
    { modulo: 'Administrativo', pagina_id: 'estoque', pagina_nome: 'Estoque (Itens de Estoque)', icone: 'ph-package' },

    { modulo: 'Administrativo', pagina_id: 'celulares-corporativos', pagina_nome: 'Celulares Corporativos', icone: 'ph-device-mobile' },
    { modulo: 'Administrativo', pagina_id: 'computadores-corporativos', pagina_nome: 'Computadores', icone: 'ph-desktop' },
    { modulo: 'Administrativo', pagina_id: 'emails-corporativos', pagina_nome: 'E-mails Corporativos', icone: 'ph-envelope-simple' },
    { modulo: 'Administrativo', pagina_id: 'administrativo-senhas', pagina_nome: 'Cofre de Senhas', icone: 'ph-lock-key' },
    { modulo: 'Administrativo', pagina_id: 'assinaturas-adm', pagina_nome: 'Assinaturas', icone: 'ph-signature' },
    { modulo: 'Administrativo', pagina_id: 'administrativo-protocolos', pagina_nome: 'Protocolos', icone: 'ph-file-text' },
    // Módulo Treinamentos
    { modulo: 'Treinamentos', pagina_id: 'treinamento-materiais', pagina_nome: 'Materiais Trein.', icone: 'ph-books' },
    { modulo: 'Treinamentos', pagina_id: 'treinamento-presenca', pagina_nome: 'Presença Trein.', icone: 'ph-check-square' },
    { modulo: 'Treinamentos', pagina_id: 'treinamento-materiais-terapia', pagina_nome: 'Materiais Pales.', icone: 'ph-books' },
    { modulo: 'Treinamentos', pagina_id: 'treinamento-presenca-terapia', pagina_nome: 'Presença Pales.', icone: 'ph-list-numbers' },
    { modulo: 'Treinamentos', pagina_id: 'uniamerica-gestao-admin', pagina_nome: 'UniAmérica — Gestor de Cursos (admin)', icone: 'ph-graduation-cap' },
    { modulo: 'Treinamentos', pagina_id: 'uniamerica-gestao-usuario', pagina_nome: 'UniAmérica — Gestor de Cursos (usuário)', icone: 'ph-play-circle' },
    { modulo: 'Treinamentos', pagina_id: 'uniamerica-missoes', pagina_nome: 'UniAmérica — Missões (Usuário Comum)', icone: 'ph-rocket-launch' },
    // Módulo Processos
    { modulo: 'Processos', pagina_id: 'sac', pagina_nome: 'SAC (Ver Todos)', icone: 'ph-headset' },
    { modulo: 'Processos', pagina_id: 'sac-atribuidos', pagina_nome: 'SAC (Atribuídos)', icone: 'ph-user-focus' },
    { modulo: 'Processos', pagina_id: 'sac-gestao', pagina_nome: 'SAC (gestão)', icone: 'ph-seal-check' },
    // Módulo Diretoria / Sistema
    { modulo: 'Diretoria', pagina_id: 'usuarios-permissoes',   pagina_nome: 'Usuários e Permissões', icone: 'ph-users-three' },
    { modulo: 'Diretoria', pagina_id: 'diretoria-senhas-exclusao', pagina_nome: 'Senhas de Exclusão', icone: 'ph-lock-key' },
    { modulo: 'Diretoria', pagina_id: 'cargos',                pagina_nome: 'Cargos', icone: 'ph-briefcase' },
    { modulo: 'Diretoria', pagina_id: 'chaves',                pagina_nome: 'Chaves', icone: 'ph-key' },
    { modulo: 'Diretoria', pagina_id: 'certificado-digital',   pagina_nome: 'Certificado Digital', icone: 'ph-certificate' },
    { modulo: 'Diretoria', pagina_id: 'homologacao',           pagina_nome: 'Homologação', icone: 'ph-database' },
    { modulo: 'Diretoria', pagina_id: 'departamentos',         pagina_nome: 'Departamentos', icone: 'ph-buildings' },
    { modulo: 'Diretoria', pagina_id: 'geradores',             pagina_nome: 'Geradores de Documentos', icone: 'ph-file-text' },
    { modulo: 'Diretoria', pagina_id: 'ficha-epi',             pagina_nome: 'Ficha EPI', icone: 'ph-shield-check' },
    { modulo: 'Diretoria', pagina_id: 'gerenciar-avaliacoes',  pagina_nome: 'Avaliações', icone: 'ph-clipboard-text' },
    { modulo: 'Diretoria', pagina_id: 'comercial-servicos-precificacao', pagina_nome: 'Precificação de Serviços', icone: 'ph-calculator' },
    { modulo: 'Diretoria', pagina_id: 'diretoria-integracao', pagina_nome: 'Integração', icone: 'ph-plugs-connected' },
    { modulo: 'Diretoria', pagina_id: 'gestao-sorteio', pagina_nome: 'Sorteio (Exclusivo thais.ricci)', icone: 'ph-trophy' },
];

const DEPARTAMENTOS = ['RH', 'Financeiro', 'Comercial', 'Logística', 'Administrativo', 'Diretoria', 'Todas'];

// Estado do módulo
let _permGrupos = [];
let _permUsuarios = [];
let _grupoSelecionadoId = null;
let _permissoesAtivas = {}; // { pagina_id: { visualizar, alterar, incluir, excluir } }
let _resumoUsuariosAtivos = [];
let _resumoPermsPorGrupo = {};

async function carregarResumoUsuariosTelas() {
    try {
        const res = await fetch(`${API_URL}/permissoes/resumo-usuarios-telas`, {
            headers: { Authorization: `Bearer ${currentToken}` },
            cache: 'no-store'
        });
        if (!res.ok) return;
        const data = await res.json();
        _resumoUsuariosAtivos = Array.isArray(data.usuarios) ? data.usuarios : [];
        _resumoPermsPorGrupo = {};
        const licKeys = ['licencas-america-rental', 'licencas-attend-ambiental', 'licencas-brk', 'licencas-outras-licencas'];
        (data.permissoes || []).forEach(p => {
            const gid = p.grupo_id;
            if (!gid) return;
            if (!_resumoPermsPorGrupo[gid]) {
                _resumoPermsPorGrupo[gid] = { _temChaveNovaLic: false, _temChaveLogSplit: false };
            }
            if (licKeys.includes(p.pagina_id)) {
                _resumoPermsPorGrupo[gid]._temChaveNovaLic = true;
            }
            if (p.pagina_id === 'comercial-aprovacao-logistica-solicitacao' || p.pagina_id === 'comercial-aprovacao-logistica-aprovacao') {
                _resumoPermsPorGrupo[gid]._temChaveLogSplit = true;
            }
            const v = p.visualizar;
            if (v === 1 || v === '1' || v === true || v === 'true') {
                _resumoPermsPorGrupo[gid][p.pagina_id] = true;
            }
        });
    } catch (e) {
        console.warn('[PERMISSOES] Erro ao carregar resumo de usuarios por tela:', e);
    }
}

function obterUsuariosComPermissaoNaTela(telaId) {
    const licKeys = ['licencas-america-rental', 'licencas-attend-ambiental', 'licencas-brk', 'licencas-outras-licencas'];
    const resultado = [];
    (_resumoUsuariosAtivos || []).forEach(u => {
        const uname = String(u.username || '').trim().toLowerCase();
        if (telaId === 'gestao-sorteio') {
            if (uname === 'thais.ricci') {
                resultado.push({ id: u.id, nome: u.nome || u.username, username: u.username, departamento: u.departamento || '', viaDiretoria: false });
            }
            return;
        }
        const isTopAdminUser = u.role === 'Diretoria'
            || u.role === 'Administrador'
            || u.departamento === 'Diretoria'
            || String(u.grupo_nome || '').trim().toLowerCase() === 'diretoria';

        if (isTopAdminUser) {
            resultado.push({ id: u.id, nome: u.nome || u.username, username: u.username, departamento: u.departamento || 'Diretoria', viaDiretoria: true });
            return;
        }
        if (!u.grupo_permissao_id) return;
        const gMap = _resumoPermsPorGrupo[u.grupo_permissao_id];
        if (!gMap) return;

        let liberado = !!gMap[telaId];
        if (!liberado && telaId === 'certificado-digital' && gMap['usuarios-permissoes']) {
            liberado = true;
        }
        if (!liberado && licKeys.includes(telaId) && !gMap._temChaveNovaLic && gMap['licencas']) {
            liberado = true;
        }
        if (!liberado && telaId === 'comercial-padrao-edicao' && gMap['comercial-padrao']) {
            liberado = true;
        }
        if (!liberado && telaId === 'comercial-aprovacao-logistica-solicitacao' && !gMap._temChaveLogSplit && gMap['comercial-aprovacao-logistica']) {
            liberado = true;
        }
        if (liberado) {
            resultado.push({ id: u.id, nome: u.nome || u.username, username: u.username, departamento: u.departamento || '', viaDiretoria: false });
        }
    });
    return resultado;
}

window.toggleUsuariosTelaPerm = function(domKey, evt) {
    if (evt) evt.stopPropagation();
    const box = document.getElementById('perm-users-box-' + domKey);
    const btn = document.getElementById('perm-users-btn-' + domKey);
    if (!box) return;
    const isOpen = box.getAttribute('data-open') === '1';
    if (isOpen) {
        box.style.display = 'none';
        box.setAttribute('data-open', '0');
        if (btn) {
            const ic = btn.querySelector('.perm-tela-caret');
            if (ic) ic.style.transform = 'rotate(0deg)';
        }
    } else {
        box.style.display = '';
        box.setAttribute('data-open', '1');
        if (btn) {
            const ic = btn.querySelector('.perm-tela-caret');
            if (ic) ic.style.transform = 'rotate(180deg)';
        }
    }
};

// ── CARREGAMENTO INICIAL ──────────────────────────────────────

async function garantirEnderecosEstoquePermissoes() {
    try {
        const reqEnd = await fetch(API_URL + '/estoque-enderecos', {
            headers: { Authorization: `Bearer ${currentToken}` },
            cache: 'no-store'
        });
        if (reqEnd.ok) {
            const enderecos = await reqEnd.json();

            // Adicionar em TELAS_SISTEMA
            enderecos.forEach(end => {
                const idTela = 'estoque-endereco:' + end.id;
                if (!TELAS_SISTEMA.find(t => t.pagina_id === idTela)) {
                    TELAS_SISTEMA.push({ modulo: 'Administrativo', pagina_id: idTela, pagina_nome: end.nome || idTela, icone: 'ph-map-pin' });
                }
            });

            // Adicionar em MENU_HIERARQUIA
            const modAdmin = MENU_HIERARQUIA.find(m => m.modulo === 'Administrativo');
            if (modAdmin) {
                let grupoEnd = modAdmin.grupos.find(g => g.titulo === 'Controle de Estoque (Endereços)');
                if (!grupoEnd) {
                    grupoEnd = { titulo: 'Controle de Estoque (Endereços)', expandable: true, telas: [] };
                    modAdmin.grupos.push(grupoEnd);
                }
                grupoEnd.telas = enderecos.map(e => 'estoque-endereco:' + e.id);
            }
        }
    } catch(e) {
        console.warn('[PERMISSOES] Erro ao carregar enderecos do estoque:', e);
    }
}

window.initUsuariosPermissoes = async function() {
    await garantirEnderecosEstoquePermissoes();
    await Promise.all([carregarUsuariosLista(), carregarGruposLista(), carregarResumoUsuariosTelas()]);
};

async function carregarUsuariosLista() {
    const res = await fetch(`${API_URL}/usuarios`, {
        headers: { Authorization: `Bearer ${currentToken}` },
        cache: 'no-store'
    });
    _permUsuarios = await res.json();
    renderTabelaUsuarios();
    popularSelectCopiarUsuario();
}

async function carregarGruposLista() {
    const res = await fetch(`${API_URL}/grupos-permissao`, {
        headers: { Authorization: `Bearer ${currentToken}` },
        cache: 'no-store'
    });
    _permGrupos = await res.json();
    renderListaGrupos();
}

// ── ABAS ─────────────────────────────────────────────────────

window.switchPermTab = function(aba) {
    const tabs = ['usuarios', 'grupos'];
    tabs.forEach(t => {
        const panel = document.getElementById(`perm-tab-${t}`);
        const btn = document.getElementById(`tab-btn-${t}`);
        if (panel) panel.style.display = t === aba ? 'block' : 'none';
        if (btn) {
            if (t === aba) {
                btn.style.background = '#d9480f';
                btn.style.color = '#fff';
            } else {
                btn.style.background = '#f1f5f9';
                btn.style.color = '#64748b';
            }
        }
    });
};

// ── TABELA DE USUÁRIOS ────────────────────────────────────────

function renderTabelaUsuarios() {
    const tbody = document.getElementById('tbody-usuarios');
    if (!tbody) return;
    
    const filtro = document.getElementById('filtro-status-usuarios') ? document.getElementById('filtro-status-usuarios').value : 'todos';
    const filtroNome = document.getElementById('filtro-nome-usuarios') ? document.getElementById('filtro-nome-usuarios').value.toLowerCase().trim() : '';
    let docs = _permUsuarios;
    if (filtro === 'ativos') docs = docs.filter(u => u.ativo);
    if (filtro === 'inativos') docs = docs.filter(u => !u.ativo);
    if (filtroNome) docs = docs.filter(u => (u.nome && u.nome.toLowerCase().includes(filtroNome)) || (u.username && u.username.toLowerCase().includes(filtroNome)));

    if (!docs.length) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:2rem;">Nenhum usuário encontrado</td></tr>';
        return;
    }
    tbody.innerHTML = docs.map(u => {
        let exibirGrupo = u.grupo_nome ? u.grupo_nome : null;
        if (exibirGrupo && exibirGrupo.startsWith('Personalizado')) exibirGrupo = 'Personalizado';

        const fotoSrc = u.foto_colaborador || (u.colaborador_id ? `/api/colaboradores/foto/${u.colaborador_id}` : '');
        let fotoHtml = fotoSrc
            ? `<img src="${fotoSrc}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;border:2px solid #e2e8f0;flex-shrink:0;" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';"><div style="width:36px;height:36px;border-radius:50%;background:#f1f5f9;display:none;align-items:center;justify-content:center;color:#94a3b8;font-weight:bold;font-size:1rem;flex-shrink:0;border:2px solid #e2e8f0;"><i class="ph ph-user"></i></div>`
            : `<div style="width:36px;height:36px;border-radius:50%;background:#f1f5f9;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-weight:bold;font-size:1rem;flex-shrink:0;border:2px solid #e2e8f0;"><i class="ph ph-user"></i></div>`;

        return `<tr class="${u.ativo ? '' : 'usr-inativo'}">
            <td><div style="display:flex;align-items:center;gap:12px;">${fotoHtml} <strong>${u.nome || u.username}</strong></div></td>
            <td><code>${u.username}</code></td>
            <td>${u.departamento || '-'}</td>
            <td>
                ${exibirGrupo
                    ? `<span style="background:#fff3ed;color:#d9480f;padding:2px 8px;border-radius:10px;font-size:0.8rem;font-weight:600;">${exibirGrupo}</span>`
                    : '<span style="color:#94a3b8;font-size:0.8rem;">Sem grupo</span>'}
            </td>
            <td>
                <span style="background:${u.ativo ? '#d4edda' : '#f8d7da'};color:${u.ativo ? '#155724' : '#721c24'};padding:2px 8px;border-radius:10px;font-size:0.78rem;font-weight:600;">
                    ${u.ativo ? 'Ativo' : 'Inativo'}
                </span>
            </td>
            <td style="text-align:right;">
                <button class="btn btn-secondary btn-sm" onclick="editarUsuario(${u.id})" title="Editar">
                    <i class="ph ph-note-pencil"></i>
                </button>
                <button class="btn btn-sm" onclick="toggleAtivoUsuario(${u.id}, ${u.ativo})"
                    style="background:${u.ativo ? '#f8d7da' : '#d4edda'};color:${u.ativo ? '#721c24' : '#155724'};" title="${u.ativo ? 'Excluir / Inativar' : 'Reativar'}">
                    <i class="ph ph-${u.ativo ? 'trash' : 'play-circle'}"></i>
                </button>
            </td>
        </tr>`;
    }).join('');
}

// ── FORMULÁRIO DE USUÁRIO (TELA CHEIA) ─────────────────────────

window.abrirFormUsuario = async function(userId = null) {
    if (userId == null && !window._abrindoNovoUsuarioExplicito) {
        try {
            const salvoSessao = sessionStorage.getItem('erp_ultimo_editar_user_id');
            if (salvoSessao) userId = Number(salvoSessao) || null;
        } catch (e) {}
    }
    window._abrindoNovoUsuarioExplicito = false;

    await Promise.all([
        garantirEnderecosEstoquePermissoes(),
        carregarUsuariosLista(),
        carregarGruposLista(),
        carregarResumoUsuariosTelas()
    ]);
    const user = userId ? _permUsuarios.find(u => Number(u.id) === Number(userId)) : null;
    if (user) {
        try { sessionStorage.setItem('erp_ultimo_editar_user_id', String(user.id)); } catch (e) {}
    } else {
        userId = null;
        try { sessionStorage.removeItem('erp_ultimo_editar_user_id'); } catch (e) {}
    }
    
    // Configurar layout
    document.getElementById('fu-title').innerHTML = user ? `Editar Usuário: <span style="color:#1e293b;">${user.nome || user.username}</span>` : 'Novo Usuário do Sistema';
    document.getElementById('fu-id').value = userId || '';
    
    // Limpar / Preencher campos de credencial
    document.getElementById('fu-username').value = user ? user.username : '';
    document.getElementById('fu-password').value = '';
    document.getElementById('fu-senha-desc').style.display = user ? 'inline' : 'none';
    if(user) {
        document.getElementById('fu-senha-desc').textContent = '(Deixe em branco para não alterar)';
        document.getElementById('fu-username').readOnly = true;
        document.getElementById('fu-username').style.backgroundColor = '#f1f5f9';
    } else {
        document.getElementById('fu-senha-desc').textContent = '(Obrigatória para novos)';
        document.getElementById('fu-username').readOnly = false;
        document.getElementById('fu-username').style.backgroundColor = '#fff';
    }

    // Ocultar card de seleção de colaborador se for edição, pois o nome já foi definido
    document.getElementById('fu-card-colab').style.display = user ? 'none' : 'block';
    
    // Antigo input-search foi removido, então protegemos se não existir
    const searchInp = document.getElementById('fu-colab-search');
    if (searchInp) searchInp.value = '';
    
    const _ativoWrap = document.getElementById('fu-ativo-wrap');
    const _ativoChk = document.getElementById('fu-ativo');
    if (_ativoWrap && _ativoChk) {
        _ativoWrap.style.display = user ? 'block' : 'none';
        _ativoChk.checked = user ? !!user.ativo : true;
    }
    document.getElementById('fu-nome').value = user ? (user.nome || '') : '';
    document.getElementById('fu-email').value = user ? (user.email || '') : '';
    document.getElementById('fu-departamento').value = user ? (user.departamento || '') : '';

    // Buscar Colaboradores apenas se for Novo
    if (!userId) {
        try {
            const res = await fetch(`${API_URL}/colaboradores?incluir_servico=1`, { headers: { Authorization: `Bearer ${currentToken}` } });
            const all = await res.json();
            const ativos = all.filter(c => String(c.status || '').trim() !== 'Desligado');
            
            const colabOptions = ativos.map(c => {
                const isVinculado = _permUsuarios.some(u => u.nome === c.nome_completo && u.ativo === 1);
                const isServ = String(c.tipo_contrato || '').trim().toLowerCase() === 'serviço' || String(c.tipo_contrato || '').trim().toLowerCase() === 'servico';
                const cargoLabel = isServ ? 'Serviço' : (c.cargo || '');
                return `<option value="${isVinculado ? '' : c.id}" data-nome="${c.nome_completo}" data-email="${c.email || ''}" data-depto="${c.departamento || ''}" ${isVinculado ? 'disabled style="color:#94a3b8;"' : ''}>${c.nome_completo} — ${cargoLabel} / ${c.departamento || ''} ${isVinculado ? '(Já possui usuário)' : ''}</option>`;
            }).join('');
            document.getElementById('fu-colab-select').innerHTML = `<option value="">-- Selecione um colaborador --</option>${colabOptions}`;
        } catch(e) { document.getElementById('fu-colab-select').innerHTML = ''; }
    }

    // ── Configurar sub-selects do Modelo de Permissão ──
    const gruposOrdem = ['RH', 'Logística', 'Financeiro', 'Comercial', 'Administrativo', 'Diretoria', 'Todas'];
    const gruposFiltrados = _permGrupos.filter(g =>
        g.tipo !== 'personalizado' &&
        !g.nome.toLowerCase().includes('somente leitura')
    );
    const outrosDepts = [...new Set(gruposFiltrados.map(g => g.departamento))].filter(d => !gruposOrdem.includes(d));
    const allDepts = [...gruposOrdem, ...outrosDepts];

    // Popula sub-select de grupos
    const subGrupoSel = document.getElementById('fu-sub-grupo');
    if (subGrupoSel) {
        subGrupoSel.innerHTML = '<option value="">— Selecione o grupo —</option>';
        allDepts.forEach(d => {
            const firstGroup = gruposFiltrados.find(g => g.departamento === d);
            if (firstGroup) {
                subGrupoSel.appendChild(new Option(d, firstGroup.id));
            }
        });
    }

    // Popula sub-select de usuários
    const subUserSel = document.getElementById('fu-sub-usuario');
    if (subUserSel) {
        subUserSel.innerHTML = '<option value="">— Selecione o usuário base —</option>';
        _permUsuarios.filter(u => u.ativo && u.grupo_permissao_id && u.id !== userId).forEach(u => {
            subUserSel.appendChild(new Option(`${u.nome || u.username}`, u.id));
        });
    }

    // Resetar seletores de nível 1 e 2
    const tipoSel = document.getElementById('fu-tipo-modelo');
    if (tipoSel) tipoSel.value = '';
    if (subGrupoSel) { subGrupoSel.value = ''; subGrupoSel.style.display = 'none'; }
    if (subUserSel)  { subUserSel.value = '';  subUserSel.style.display = 'none'; }

    // Pré-selecionar o grupo atual (se existir) e carregar a árvore correspondente
    window._treeIsModified = false;

    if (user && user.grupo_permissao_id) {
        const userGrp = _permGrupos.find(g => g.id == user.grupo_permissao_id);
        if (userGrp && userGrp.tipo === 'personalizado') {
            // Grupo personalizado → mostra como personalizado
            if (tipoSel) tipoSel.value = 'personalizado';
            await carregarArvorePermissoesUsuario(user.grupo_permissao_id);
        } else {
            // Grupo padrão → mostra selecionado, mas carrega permissoes reais do DB
            if (tipoSel) tipoSel.value = 'grupo';
            if (subGrupoSel) { subGrupoSel.value = user.grupo_permissao_id; subGrupoSel.style.display = 'block'; }
            await carregarArvorePermissoesUsuario(user.grupo_permissao_id);
        }
        // Sempre salva como personalizado - _treeIsModified sempre true
        window._treeIsModified = true;
    } else {
        if (tipoSel) tipoSel.value = 'personalizado';
        _permissoesFormAtivas = {};
        renderArvorePermissoesForm();
        window._treeIsModified = true;
    }
};

// Handler para o select de nível 1
window.onTipoModeloChange = function(tipo) {
    const subGrupoSel = document.getElementById('fu-sub-grupo');
    const subUserSel  = document.getElementById('fu-sub-usuario');
    if (subGrupoSel) { subGrupoSel.style.display = 'none'; subGrupoSel.value = ''; }
    if (subUserSel)  { subUserSel.style.display  = 'none'; subUserSel.value  = ''; }

    if (tipo === 'grupo') {
        if (subGrupoSel) subGrupoSel.style.display = 'block';
        // Aguarda seleção do sub-grupo para aplicar
    } else if (tipo === 'usuario') {
        if (subUserSel) subUserSel.style.display = 'block';
        // Aguarda seleção do usuário para aplicar
    } else if (tipo === 'personalizado') {
        _permissoesFormAtivas = {};
        renderArvorePermissoesForm();
        window._treeIsModified = true;
    }
};

window.aplicarModeloPermissao = function(val) {
    if (!val) return;

    const [tipo, idStr] = val.split('|');
    const id = parseInt(idStr);

    if (tipo === 'grupo') {
        // Encontrar o grupo e seu departamento
        const grupo = _permGrupos.find(g => g.id == id);
        if (!grupo) return;

        // Resetar todas as permissões
        _permissoesFormAtivas = {};

        // Ativar SOMENTE as telas do departamento deste grupo
        const deptMod = MENU_HIERARQUIA.find(m => m.modulo === grupo.departamento);
        if (deptMod) {
            deptMod.grupos.forEach(grp => {
                grp.telas.forEach(telaId => {
                    _permissoesFormAtivas[telaId] = { visualizar: true, alterar: true, incluir: true, excluir: true };
                });
            });
        }

        renderArvorePermissoesForm();
        window._treeIsModified = true; // Grupo e apenas atalho, salva como personalizado
    } else if (tipo === 'user') {
        window.carregarPermissoesCopia(id);
        window._treeIsModified = true;
    }
};

window.carregarPermissoesCopia = async function(uid) {
    if (!uid) {
        _permissoesFormAtivas = {};
        renderArvorePermissoesForm();
        return;
    }
    const user = _permUsuarios.find(u => u.id == uid);
    if (!user || !user.grupo_permissao_id) {
        _permissoesFormAtivas = {};
        renderArvorePermissoesForm();
        return;
    }
    try {
        const res = await fetch(`${API_URL}/grupos-permissao/${user.grupo_permissao_id}/permissoes`, {
            headers: { Authorization: `Bearer ${currentToken}` },
            cache: 'no-store'
        });
        const permsExistentes = await res.json();
        _permissoesFormAtivas = {};
        permsExistentes.forEach(p => {
            _permissoesFormAtivas[p.pagina_id] = { visualizar: !!p.visualizar, alterar: !!p.alterar, incluir: !!p.incluir, excluir: !!p.excluir };
        });
        renderArvorePermissoesForm();
    } catch(e) { console.error('Erro ao copiar permissões', e); }
};

window.filtrarColabsForm = function(query) {
    const sel = document.getElementById('fu-colab-select');
    if (!sel) return;
    const q = query.toLowerCase();
    Array.from(sel.options).forEach(opt => {
        if (!opt.value) return;
        opt.style.display = opt.text.toLowerCase().includes(q) ? '' : 'none';
    });
};

window.preencherDadosColabForm = function(sel) {
    const opt = sel.options[sel.selectedIndex];
    if (!opt || !opt.value) return;
    document.getElementById('fu-nome').value = opt.dataset.nome || '';
    document.getElementById('fu-email').value = opt.dataset.email || '';
    document.getElementById('fu-departamento').value = opt.dataset.depto || '';
    
    // Sugerir username
    const usernameField = document.getElementById('fu-username');
    if (usernameField && !usernameField.value && opt.dataset.nome) {
        usernameField.value = opt.dataset.nome.toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .split(' ').filter(Boolean).slice(0, 2).join('.');
    }
};

window.novoUsuarioView = function() {
    window._editarUserId = null;
    window._abrindoNovoUsuarioExplicito = true;
    try { sessionStorage.removeItem('erp_ultimo_editar_user_id'); } catch (e) {}
    navigateTo('form-usuario');
};

window.voltarListaUsuariosView = function() {
    window._editarUserId = null;
    try { sessionStorage.removeItem('erp_ultimo_editar_user_id'); } catch (e) {}
    navigateTo('usuarios-permissoes');
};

window.editarUsuario = function(id) {
    window._editarUserId = id;
    window._abrindoNovoUsuarioExplicito = false;
    try { sessionStorage.setItem('erp_ultimo_editar_user_id', String(id)); } catch (e) {}
    navigateTo('form-usuario');
};

let _salvandoUsuarioEmAndamento = false;

window.salvarUsuarioView = async function(btnTrigger) {
    if (_salvandoUsuarioEmAndamento) return;
    const btn = btnTrigger
        || document.getElementById('btn-salvar-usuario-view')
        || document.querySelector('#view-form-usuario button[onclick*="salvarUsuarioView"]');

    const userId = document.getElementById('fu-id').value;
    const nome = document.getElementById('fu-nome').value.trim();
    const username = document.getElementById('fu-username').value.trim();
    const password = document.getElementById('fu-password').value;
    const email = document.getElementById('fu-email').value.trim();
    const departamento = document.getElementById('fu-departamento').value.trim();

    if (!userId) {
        const colabSel = document.getElementById('fu-colab-select');
        if (colabSel && !colabSel.value) return alert('Selecione um colaborador na lista');
    }
    if (!username) return alert('Username é obrigatório');
    if (!userId && !password) return alert('Senha é obrigatória para novo usuário');

    const executarSalvamento = async () => {
        _salvandoUsuarioEmAndamento = true;
        try {
            await garantirEnderecosEstoquePermissoes();

            // Sempre salva as permissoes individualmente (o grupo é apenas atalho para pre-marcar)
            // Isso garante que o que esta visivel na tela eh exatamente o que sera salvo
            const idsCatalogados = new Set();
            const permissoesPersonalizadas = TELAS_SISTEMA.map(t => {
                idsCatalogados.add(t.pagina_id);
                return {
                    pagina_id: t.pagina_id,
                    pagina_nome: t.pagina_nome || t.pagina_id,
                    modulo: t.modulo || 'Geral',
                    ...(_permissoesFormAtivas[t.pagina_id] || { visualizar: false, alterar: false, incluir: false, excluir: false })
                };
            });
            // Preserva eventuais chaves extras presentes em _permissoesFormAtivas
            Object.keys(_permissoesFormAtivas || {}).forEach(extraKey => {
                if (!idsCatalogados.has(extraKey) && extraKey !== 'licencas') {
                    const pExtra = _permissoesFormAtivas[extraKey] || {};
                    permissoesPersonalizadas.push({
                        pagina_id: extraKey,
                        pagina_nome: extraKey,
                        modulo: extraKey.startsWith('estoque-endereco:') ? 'Administrativo' : 'Geral',
                        visualizar: !!pExtra.visualizar,
                        alterar: !!pExtra.alterar,
                        incluir: !!pExtra.incluir,
                        excluir: !!pExtra.excluir
                    });
                }
            });

            const ativadas = permissoesPersonalizadas.filter(p => p.visualizar).length;
            console.log(`[SALVAR] Permissoes: ${permissoesPersonalizadas.length} telas, ${ativadas} ativas`);

            // Payload do usuario (grupo_permissao_id sera definido apos criar/encontrar grupo personalizado)
            const payload = { nome, username, email, departamento };
            if (password) payload.password = password;
            if (userId) {
                const _chkAtivo = document.getElementById('fu-ativo');
                if (_chkAtivo) payload.ativo = _chkAtivo.checked ? 1 : 0;
            }

            const userUrl = userId ? `${API_URL}/usuarios/${userId}` : `${API_URL}/usuarios`;
            const resUser = await fetch(userUrl, {
                method: userId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentToken}` },
                body: JSON.stringify(payload)
            });
            if (!resUser.ok) {
                const errText = await resUser.text();
                return alert(`Erro HTTP ${resUser.status} ao salvar usuário: ${errText}`);
            }
            const dataUser = await resUser.json();
            if (dataUser.error) return alert(dataUser.error);
            const targetUserId = userId || dataUser.id;
            console.log(`[SALVAR] Usuário salvo. targetUserId=${targetUserId}`);

            if (permissoesPersonalizadas) {
                // ── Encontrar ou criar o grupo personalizado para este usuário ──
                let gId = null;

                // 1. Verificar se o usuário já tem um grupo personalizado pelo grupo atual
                const usuarioAtual = _permUsuarios.find(u => Number(u.id) === Number(targetUserId));
                if (usuarioAtual?.grupo_permissao_id) {
                    const grpAtual = _permGrupos.find(g => Number(g.id) === Number(usuarioAtual.grupo_permissao_id) && g.tipo === 'personalizado');
                    if (grpAtual) { gId = grpAtual.id; console.log(`[SALVAR] Reusando grupo personalizado id=${gId}`); }
                }

                // 2. Buscar por nome (caso criado em tentativa anterior)
                if (!gId) {
                    const existente = _permGrupos.find(g => g.nome === `Personalizado (${username})` && g.tipo === 'personalizado');
                    if (existente) { gId = existente.id; console.log(`[SALVAR] Grupo personalizado encontrado por nome id=${gId}`); }
                }

                // 3. Criar novo grupo personalizado
                if (!gId) {
                    console.log(`[SALVAR] Criando grupo personalizado para ${username}...`);
                    const gRes = await fetch(`${API_URL}/grupos-permissao`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentToken}` },
                        body: JSON.stringify({ nome: `Personalizado (${username})`, tipo: 'personalizado', departamento: departamento || 'Todas' })
                    });
                    const gData = await gRes.json();
                    if (gData.id) {
                        gId = gData.id;
                        console.log(`[SALVAR] Grupo criado com id=${gId}`);
                    } else {
                        // Provavelmente já existe (UNIQUE constraint) — recarregar e buscar
                        console.warn('[SALVAR] Falha ao criar grupo, buscando pelo nome...');
                        await carregarGruposLista();
                        const recheck = _permGrupos.find(g => g.nome === `Personalizado (${username})`);
                        if (recheck) { gId = recheck.id; console.log(`[SALVAR] Grupo encontrado após reload id=${gId}`); }
                    }
                }

                if (!gId) {
                    return alert('Erro: não foi possível criar ou encontrar o grupo personalizado. Tente novamente.');
                }

                // 4. Vincular usuário ao grupo personalizado
                const resVinc = await fetch(`${API_URL}/usuarios/${targetUserId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentToken}` },
                    body: JSON.stringify({ grupo_permissao_id: gId })
                });
                if (!resVinc.ok) {
                    const errVinc = await resVinc.text();
                    return alert(`Erro ao vincular grupo de permissão: ${errVinc}`);
                }
                console.log(`[SALVAR] Usuário ${targetUserId} vinculado ao grupo ${gId}`);

                // 5. Salvar as permissões no grupo
                const permsRes = await fetch(`${API_URL}/grupos-permissao/${gId}/permissoes`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentToken}` },
                    body: JSON.stringify({ permissoes: permissoesPersonalizadas })
                });
                if (!permsRes.ok) {
                    const errText = await permsRes.text();
                    return alert(`Erro HTTP ${permsRes.status} ao salvar permissões: ${errText}`);
                }
                const permsData = await permsRes.json();
                console.log(`[SALVAR] Permissões salvas:`, permsData);
                if (permsData.error) return alert('Erro ao salvar permissões: ' + permsData.error);
            }

            // Se editou o próprio usuário logado, atualiza permissões locais imediatamente
            if (window.currentUser && Number(window.currentUser.id) === Number(targetUserId) && typeof window.carregarPermissoesOnline === 'function') {
                await window.carregarPermissoesOnline();
            }

            try { sessionStorage.removeItem('erp_ultimo_editar_user_id'); } catch (e) {}
            window._editarUserId = null;

            await Promise.all([carregarUsuariosLista(), carregarGruposLista(), carregarResumoUsuariosTelas()]);
            if (typeof showToast === 'function') {
                showToast('Usuário e permissões salvos com sucesso!', 'success');
            }
            navigateTo('usuarios-permissoes');
        } catch(e) {
            console.error('[SALVAR] Exceção:', e);
            alert('Erro ao salvar usuário: ' + e.message);
        } finally {
            _salvandoUsuarioEmAndamento = false;
        }
    };

    if (btn && typeof window.executarComLoadingBotao === 'function') {
        await window.executarComLoadingBotao(btn, 'Salvando...', executarSalvamento);
    } else {
        await executarSalvamento();
    }
};

window.toggleAtivoUsuario = async function(id, ativoAtual) {
    const acao = ativoAtual ? 'excluir' : 'reativar';
    if (!confirm(`Deseja ${acao} este usuário?`)) return;
    await fetch(`${API_URL}/usuarios/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentToken}` },
        body: JSON.stringify({ ativo: ativoAtual ? 0 : 1 })
    });
    await carregarUsuariosLista();
};

// ── ÁRVORE DE PERMISSÕES NO FORMULÁRIO ───────────────────────
let _permissoesFormAtivas = {}; 

const MENU_HIERARQUIA = [
    {
        modulo: 'RH', icone: 'ph-users', cor: '#d63384',
        grupos: [
            {
                titulo: 'Telas',
                telas: [
                    'dashboard', 'colaboradores-total', 'colaboradores-parcial', 'assinaturas-digitais', 'ferias', 'experiencia',
                    'admissao', 'integracao', 'faculdade', 'rh-agenda', 'rh-agenda-gestor-escala',
                    'testes-candidatos'
                ]
            },
            {
                titulo: 'Logística',
                telas: [
                    'rh-logistica-sinistros', 'rh-logistica-multas'
                ]
            },
            {
                titulo: 'Pagamentos',
                telas: [
                    'fechamento', 'recibos', 'pagamentos-massa', 'rh-academia', 'rh-padaria', 'rh-faculdade-pagamentos'
                ]
            },
            {
                titulo: 'Rota de Sucesso',
                telas: [
                    'rota-sucesso-motoristas', 'rota-sucesso-ajudantes'
                ]
            },
            {
                titulo: 'Avaliações',
                telas: [
                    'satisfacao-rh', 'desempenho-rh'
                ]
            },
            {
                titulo: 'Prontuário Digital (Abas)',
                expandable: true,
                telas: [
                    'prontuario-checklist', 'prontuario-ficha', 'prontuario-pagamentos', 'prontuario-aso',
                    'prontuario-epi', 'prontuario-atestados', 'prontuario-contratos', 'prontuario-avaliacao',
                    'prontuario-ocorrencias', 'prontuario-faculdade', 'prontuario-certificados', 'prontuario-dependentes',
                    'prontuario-multas', 'prontuario-sinistros', 'prontuario-rescisao'
                ]
            }
        ]
    },
    {
        modulo: 'Logística', icone: 'ph-truck', cor: '#2b8a3e',
        grupos: [{ titulo: 'Telas', telas: [
                    'logistica-dashboard', 'logistica-agenda', 'logistica-epi', 
                    'logistica-multas', 'logistica-equipes', 'logistica-frota', 'logistica-frota-manutencao', 
                    'logistica-credenciamento', 'logistica-senhas', 
                    'logistica-sinistros', 'logistica-estoque'
                ]
            },
            {
                titulo: 'Rota Redonda',
                telas: [
                    'logistica-pipeline', 'logistica-resumo-rota', 
                    'logistica-rota-redonda', 'logistica-videos-os'
                ]
            }
        ]
    },
    {
        modulo: 'Financeiro', icone: 'ph-currency-dollar', cor: '#1864ab',
        grupos: [{ titulo: 'Frota', telas: ['compras-gestao-frota', 'compras-corretivas', 'compras-revisao'] }, { titulo: 'Estoque', telas: ['compras-estoque'] }]
    },
    {
        modulo: 'Comercial', icone: 'ph-handshake', cor: '#5f3dc4',
        grupos: [
            { titulo: 'Relatórios', telas: ['comercial-dashboard', 'comercial-rel-clientes', 'comercial-rel-enderecos', 'comercial-rel-propostas', 'comercial-rel-contratos', 'comercial-rel-os'] },
            { titulo: 'Administração', telas: ['comercial-modelos-propostas', 'comercial-modelos-contrato', 'comercial-tabela-precos', 'estoque-equipamentos', 'comercial-valores-avarias'] },
            { titulo: 'Telas', telas: ['comercial-proposta', 'comercial-propostas-nova', 'comercial-contratos', 'comercial-os', 'comercial-assinaturas', 'comercial-padrao-edicao', 'comercial-padrao-visualizacao', 'comercial-comissao', 'comercial-credenciamento', 'comercial-aprovacao-logistica-solicitacao', 'comercial-aprovacao-logistica-aprovacao', 'comercial-aprovacao-valores-usuario', 'comercial-aprovacao-valores-gestor'] },
            { titulo: 'Cadastros', telas: ['comercial-prospeccao', 'comercial-clientes', 'comercial-eventos'] }
        ]
    },
    {
        modulo: 'Administrativo', icone: 'ph-gear', cor: '#e8590c',
        grupos: [
            {
                titulo: 'Licenças (Abas)',
                expandable: true,
                telas: ['licencas-america-rental', 'licencas-attend-ambiental', 'licencas-brk', 'licencas-outras-licencas']
            },
            { titulo: 'Telas', telas: ['estoque', 'celulares-corporativos', 'computadores-corporativos', 'emails-corporativos', 'administrativo-senhas', 'assinaturas-adm', 'administrativo-protocolos'] }
        ]
    },
    {
        modulo: 'Treinamentos', icone: 'ph-graduation-cap', cor: '#0e7490',
        grupos: [{ titulo: 'Telas', telas: ['treinamento-materiais', 'treinamento-presenca', 'treinamento-materiais-terapia', 'treinamento-presenca-terapia'] }, { titulo: 'UniAmérica', telas: ['uniamerica-gestao-admin', 'uniamerica-gestao-usuario', 'uniamerica-missoes'] }]
    },
    {
        modulo: 'Processos', icone: 'ph-headset', cor: '#ef4444',
        grupos: [{ titulo: 'Telas', telas: ['sac', 'sac-atribuidos', 'sac-gestao'] }]
    },
    {
        modulo: 'APP', icone: 'ph-device-mobile', cor: '#556b2f',
        grupos: [{ titulo: 'Lideran\u00e7a', telas: ['app-lideranca-candidatos', 'app-lideranca-retiradas', 'app-lideranca-entregas', 'app-lideranca-resumo-rota', 'app-lideranca-lavagem', 'app-lideranca-separacao', 'app-lideranca-insumos'] }]
    },
    {
        modulo: 'Diretoria', icone: 'ph-crown', cor: '#c92a2a',
        grupos: [
            {
                titulo: 'Telas',
                telas: [
                    'usuarios-permissoes', 'diretoria-senhas-exclusao', 'cargos', 'chaves', 'certificado-digital',
                    'homologacao', 'departamentos', 'geradores', 'ficha-epi', 'gerenciar-avaliacoes', 'dissidio', 'comercial-servicos-precificacao', 'diretoria-integracao', 'gestao-sorteio'
                ]
            }
        ]
    }
];

async function carregarArvorePermissoesUsuario(grupoId) {
    _permissoesFormAtivas = {};
    if (grupoId) {
        const res = await fetch(`${API_URL}/grupos-permissao/${grupoId}/permissoes`, {
            headers: { Authorization: `Bearer ${currentToken}` },
            cache: 'no-store'
        });
        const permsExistentes = await res.json();
        permsExistentes.forEach(p => {
            _permissoesFormAtivas[p.pagina_id] = { visualizar: !!p.visualizar, alterar: !!p.alterar, incluir: !!p.incluir, excluir: !!p.excluir };
        });
        // Retrocompatibilidade: se o usuário tinha a permissão legada 'licencas' e ainda não possui as 4 chaves por aba no banco, pré-marcar todas as 4
        const licKeys = ['licencas-america-rental', 'licencas-attend-ambiental', 'licencas-brk', 'licencas-outras-licencas'];
        const temChaveNovaLic = (permsExistentes || []).some(p => licKeys.includes(p.pagina_id));
        if (!temChaveNovaLic && _permissoesFormAtivas['licencas'] && _permissoesFormAtivas['licencas'].visualizar) {
            const leg = _permissoesFormAtivas['licencas'];
            licKeys.forEach(k => { _permissoesFormAtivas[k] = { ...leg }; });
        }
        const aprovKeys = ['comercial-aprovacao-logistica', 'comercial-aprovacao-logistica-solicitacao', 'comercial-aprovacao-logistica-aprovacao', 'comercial-aprovacao-valores-usuario', 'comercial-aprovacao-valores-gestor'];
        const temChaveNovaAprov = (permsExistentes || []).some(p => aprovKeys.includes(p.pagina_id));
        if (!temChaveNovaAprov && _permissoesFormAtivas['comercial-aprovacao'] && _permissoesFormAtivas['comercial-aprovacao'].visualizar) {
            _permissoesFormAtivas['comercial-aprovacao-logistica-solicitacao'] = { ..._permissoesFormAtivas['comercial-aprovacao'] };
        }
        const temChaveLogSplit = (permsExistentes || []).some(p => p.pagina_id === 'comercial-aprovacao-logistica-solicitacao' || p.pagina_id === 'comercial-aprovacao-logistica-aprovacao');
        if (!temChaveLogSplit && _permissoesFormAtivas['comercial-aprovacao-logistica'] && _permissoesFormAtivas['comercial-aprovacao-logistica'].visualizar) {
            _permissoesFormAtivas['comercial-aprovacao-logistica-solicitacao'] = { ..._permissoesFormAtivas['comercial-aprovacao-logistica'] };
        }
        const temChaveValSplit = (permsExistentes || []).some(p => p.pagina_id === 'comercial-aprovacao-valores-usuario' || p.pagina_id === 'comercial-aprovacao-valores-gestor');
        if (!temChaveValSplit && _permissoesFormAtivas['comercial-aprovacao-valores'] && _permissoesFormAtivas['comercial-aprovacao-valores'].visualizar) {
            _permissoesFormAtivas['comercial-aprovacao-valores-usuario'] = { ..._permissoesFormAtivas['comercial-aprovacao-valores'] };
        }
    }
    renderArvorePermissoesForm();
}

function renderArvorePermissoesForm() {
    const container = document.getElementById('fu-perm-tree');
    if (!container) return;
    
    let html = '';
    MENU_HIERARQUIA.forEach(mod => {
        html += `
        <div class="perm-mod" style="border-bottom:3px solid #e2e8f0;">
            <div style="background:#f8fafc;padding:0.6rem 1rem;cursor:pointer;display:flex;align-items:center;gap:0.5rem;" onclick="(function(el){ const p=el.nextElementSibling; const open=p.style.display!=='none'; p.style.display=open?'none':'block'; const ic=el.querySelector('.mod-caret'); if(ic) ic.style.transform=open?'rotate(-90deg)':'rotate(0deg)'; })(this)">
                <i class="ph ${mod.icone}" style="font-size:1.1rem;color:${mod.cor || '#64748b'};"></i>
                <h4 style="margin:0;font-size:1rem;color:${mod.cor || '#1e293b'};">Módulo: ${mod.modulo}</h4>
                <i class="ph ph-caret-down mod-caret" style="margin-left:auto;color:#94a3b8;transition:transform 0.2s;"></i>
            </div>
            <div style="display:none;padding:1rem;background:#fff;">`;
            
        mod.grupos.forEach(grp => {
            const isExpandable = !!grp.expandable;
            const groupIdSafe = (mod.modulo + '_' + (grp.titulo || 'telas')).replace(/\W/g, '');
            let tituloHTML = '';

            if (grp.titulo && grp.titulo !== 'Telas') {
                if (isExpandable) {
                    const anyActive = grp.telas.some(tid => _permissoesFormAtivas[tid] && _permissoesFormAtivas[tid].visualizar);
                    const allActive = grp.telas.length > 0 && grp.telas.every(tid => _permissoesFormAtivas[tid] && _permissoesFormAtivas[tid].visualizar);
                    tituloHTML = `
                    <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #f1f5f9;padding-bottom:0.4rem;margin:0 0 0.75rem 0;cursor:pointer;" onclick="(function(el){ const panel=el.nextElementSibling; const isOpen=panel.style.display!=='none'; panel.style.display=isOpen?'none':'grid'; const icon=el.querySelector('.perm-caret'); if(icon) icon.style.transform=isOpen?'rotate(-90deg)':'rotate(0deg)'; })(this)">
                        <h5 style="margin:0;font-size:0.8rem;color:${mod.cor};text-transform:uppercase;letter-spacing:0.05em;display:flex;align-items:center;gap:6px;">
                            <i class="ph ph-caret-down perm-caret" style="transition:transform 0.2s;transform:rotate(${anyActive ? '0' : '-90'}deg);font-size:0.9rem;"></i>
                            <i class="ph ph-file-text" style="color:${mod.cor};"></i> ${grp.titulo}
                        </h5>
                        <label style="font-size:0.75rem;color:#1971c2;font-weight:600;cursor:pointer;display:flex;align-items:center;gap:4px;" onclick="event.stopPropagation()">
                            <input type="checkbox" id="cb-todas-${groupIdSafe}" onchange="window.setTodasTelasGrupoForm(this, '${groupIdSafe}')" ${allActive ? 'checked' : ''} style="accent-color:#1971c2;vertical-align:middle;"> Selecionar Todas
                        </label>
                    </div>`;
                } else {
                    tituloHTML = `<h5 style="margin:0 0 0.75rem 0;font-size:0.8rem;color:${mod.cor};text-transform:uppercase;letter-spacing:0.05em;border-bottom:1px solid #f1f5f9;padding-bottom:0.25rem;">${grp.titulo}</h5>`;
                }
            }

            const anyActive = isExpandable && grp.telas.some(tid => _permissoesFormAtivas[tid] && _permissoesFormAtivas[tid].visualizar);
            html += `<div style="margin-bottom:1rem;">${tituloHTML}<div id="grp-${groupIdSafe}" data-group-id="${groupIdSafe}" style="display:${isExpandable && !anyActive ? 'none' : 'grid'};grid-template-columns:1fr;gap:0.5rem;">`;
                    
            grp.telas.forEach(telaId => {
                const telaInfo = TELAS_SISTEMA.find(t => t.pagina_id === telaId);
                const nomeTela = telaInfo ? telaInfo.pagina_nome : telaId;
                const p = _permissoesFormAtivas[telaId] || { visualizar:false, alterar:false, incluir:false, excluir:false };
                const usuariosComAcesso = obterUsuariosComPermissaoNaTela(telaId);
                const domKey = 'fu_' + String(telaId).replace(/[^a-zA-Z0-9_-]/g, '_');
                
                html += `
                        <div style="background:#f8fafc;border-radius:6px;border:1px solid #f1f5f9;overflow:hidden;">
                            <div style="display:flex;align-items:center;justify-content:space-between;padding:0.4rem 0.75rem;gap:0.75rem;flex-wrap:wrap;">
                                <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
                                    <span style="font-size:0.85rem;font-weight:600;color:#334155;display:flex;align-items:center;gap:6px;">
                                        <i class="ph ${telaInfo && telaInfo.icone ? telaInfo.icone : 'ph-app-window'}" style="font-size:1.1rem;color:${mod.cor};"></i> ${nomeTela}
                                    </span>
                                    <button type="button" id="perm-users-btn-${domKey}"
                                        onclick="window.toggleUsuariosTelaPerm('${domKey}', event)"
                                        title="Ver todos os usuários com permissão para ${nomeTela}"
                                        style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;border:1px solid #cbd5e1;background:#ffffff;color:#475569;font-size:0.72rem;font-weight:600;cursor:pointer;transition:all 0.15s;">
                                        <i class="ph ph-users" style="font-size:0.82rem;color:#64748b;"></i>
                                        <span>${usuariosComAcesso.length}</span>
                                        <i class="ph-bold ph-caret-down perm-tela-caret" style="font-size:0.72rem;transition:transform 0.2s;"></i>
                                    </button>
                                </div>
                                <div style="display:flex;gap:1.5rem;align-items:center;">
                                    <label style="display:flex;align-items:center;gap:4px;font-size:0.75rem;cursor:pointer;color:#1971c2;font-weight:600;">
                                        <input type="checkbox" data-tela-id="${telaId}" data-group="${groupIdSafe}" onchange="togglePermForm('${telaId}', this.checked); window.atualizarCheckboxTodasGrupo('${groupIdSafe}')" ${p.visualizar?'checked':''} style="accent-color:#1971c2;"> Acesso Liberado
                                    </label>
                                </div>
                            </div>
                            <div id="perm-users-box-${domKey}" class="perm-users-box" data-open="0"
                                 style="display:none;padding:0.55rem 0.75rem 0.65rem;background:#ffffff;border-top:1px dashed #e2e8f0;">
                                <div style="font-size:0.73rem;font-weight:700;color:#64748b;margin-bottom:6px;display:flex;align-items:center;gap:5px;">
                                    <i class="ph-bold ph-users-three" style="color:${mod.cor};"></i>
                                    Usuários com permissão nesta tela (${usuariosComAcesso.length}):
                                </div>
                                ${usuariosComAcesso.length ? `
                                    <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(220px, 1fr));gap:6px;">
                                        ${usuariosComAcesso.map(u => `
                                            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 8px;border-radius:6px;background:#f8fafc;border:1px solid #e2e8f0;font-size:0.76rem;color:#1e293b;">
                                                <span style="display:flex;align-items:center;gap:5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${(u.nome || u.username)}${u.departamento ? ' — ' + u.departamento : ''}">
                                                    <i class="ph ph-user-circle" style="color:${mod.cor};font-size:0.95rem;flex-shrink:0;"></i>
                                                    <strong style="font-weight:600;overflow:hidden;text-overflow:ellipsis;">${u.nome || u.username}</strong>
                                                </span>
                                                ${u.viaDiretoria
                                                    ? `<span style="font-size:0.64rem;font-weight:700;padding:1px 6px;border-radius:999px;background:#fee2e2;color:#c92a2a;flex-shrink:0;">Diretoria</span>`
                                                    : (u.departamento ? `<span style="font-size:0.66rem;color:#64748b;flex-shrink:0;">${u.departamento}</span>` : '')}
                                            </div>
                                        `).join('')}
                                    </div>
                                ` : `
                                    <div style="font-size:0.76rem;color:#94a3b8;padding:4px 0;">Nenhum usuário possui permissão ativa para esta tela.</div>
                                `}
                            </div>
                        </div>`;
            });
            html += '</div></div>';
        });
        html += `</div></div>`;
    });
    container.innerHTML = html;
}

window.togglePermForm = function(paginaId, val) {
    if (!_permissoesFormAtivas[paginaId]) _permissoesFormAtivas[paginaId] = { visualizar:false, alterar:false, incluir:false, excluir:false };
    _permissoesFormAtivas[paginaId] = { visualizar: val, alterar: val, incluir: val, excluir: val };
    window._treeIsModified = true; // ← CRÍTICO: marcar que a árvore foi editada manualmente
};

window.setTodasTelasGrupoForm = function(checkbox, groupIdSafe) {
    const container = document.getElementById('grp-' + groupIdSafe);
    if (!container) return;
    const inputs = container.querySelectorAll('input[type="checkbox"]');
    inputs.forEach(cb => {
        cb.checked = checkbox.checked;
        // Atualiza o estado interno sem disparar atualizarCheckboxTodasGrupo novamente
        const telaId = cb.getAttribute('data-tela-id');
        if (telaId) {
            if (!_permissoesFormAtivas[telaId]) _permissoesFormAtivas[telaId] = {};
            _permissoesFormAtivas[telaId] = { visualizar: checkbox.checked, alterar: checkbox.checked, incluir: checkbox.checked, excluir: checkbox.checked };
        }
    });
    window._treeIsModified = true;
};

// Atualiza o checkbox "Selecionar Todas" conforme as abas individuais são marcadas/desmarcadas
// Lê as telas do MENU_HIERARQUIA usando o groupIdSafe para evitar JSON inline no onchange
window.atualizarCheckboxTodasGrupo = function(groupIdSafe) {
    const cbTodas = document.getElementById('cb-todas-' + groupIdSafe);
    if (!cbTodas) return;
    // Busca as telas deste grupo no MENU_HIERARQUIA
    let telas = [];
    MENU_HIERARQUIA.forEach(mod => {
        mod.grupos.forEach(grp => {
            const gId = (mod.modulo + '_' + (grp.titulo || 'telas')).replace(/\W/g, '');
            if (gId === groupIdSafe) telas = grp.telas;
        });
    });
    const allActive = telas.length > 0 && telas.every(tid => _permissoesFormAtivas[tid] && _permissoesFormAtivas[tid].visualizar);
    cbTodas.checked = allActive;
};

window.setTodasTelasForm = function(marcar) {
    TELAS_SISTEMA.forEach(t => {
        _permissoesFormAtivas[t.pagina_id] = { visualizar: marcar, alterar: marcar, incluir: marcar, excluir: marcar };
    });
    document.querySelectorAll('#fu-perm-tree input[type="checkbox"]').forEach(cb => cb.checked = marcar);
};



// ── GRUPOS DE PERMISSÃO ───────────────────────────────────────

function renderListaGrupos() {
    const container = document.getElementById('lista-grupos-permissao');
    if (!container) return;
    if (!_permGrupos.length) {
        container.innerHTML = '<p style="color:#94a3b8;font-size:0.85rem;text-align:center;padding:1rem;">Nenhum grupo cadastrado</p>';
        return;
    }
    const tipoBadge = { departamento: '#dbeafe|#1d4ed8', personalizado: '#f3e8ff|#7c3aed', baseado_em: '#fef3c7|#92400e' };
    container.innerHTML = _permGrupos.map(g => {
        const [bg, clr] = (tipoBadge[g.tipo] || '#f1f5f9|#475569').split('|');
        const selected = g.id === _grupoSelecionadoId;
        return `
            <div onclick="selecionarGrupo(${g.id})" style="
                padding:0.75rem 1rem;border-radius:8px;cursor:pointer;border:2px solid ${selected ? '#d9480f' : 'transparent'};
                background:${selected ? '#fff3ed' : '#f8fafc'};transition:all 0.15s;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="font-size:0.9rem;color:#1e293b;">${g.nome}</strong>
                    <div style="display:flex;gap:4px;">
                        <button class="btn btn-sm" onclick="event.stopPropagation();abrirModalGrupo(${g.id})"
                            style="padding:2px 6px;background:transparent;color:#64748b;border:1px solid #e2e8f0;" title="Editar">
                            <i class="ph ph-pencil-simple"></i>
                        </button>
                        <button class="btn btn-sm" onclick="event.stopPropagation();excluirGrupo(${g.id})"
                            style="padding:2px 6px;background:transparent;color:#ef4444;border:1px solid #fee2e2;" title="Excluir">
                            <i class="ph ph-trash"></i>
                        </button>
                    </div>
                </div>
                <div style="margin-top:4px;display:flex;gap:6px;align-items:center;">
                    <span style="background:${bg};color:${clr};font-size:0.7rem;padding:1px 6px;border-radius:8px;font-weight:600;">${g.tipo}</span>
                    <span style="color:#94a3b8;font-size:0.75rem;">${g.departamento}</span>
                </div>
                ${g.descricao ? `<p style="margin:4px 0 0;font-size:0.75rem;color:#94a3b8;">${g.descricao}</p>` : ''}
            </div>`;
    }).join('');
}

window.selecionarGrupo = async function(id) {
    _grupoSelecionadoId = id;
    renderListaGrupos();

    const grupo = _permGrupos.find(g => g.id === id);
    document.getElementById('perm-editor-empty').style.display = 'none';
    document.getElementById('perm-editor-content').style.display = 'block';
    document.getElementById('perm-editor-title').textContent = grupo.nome;
    document.getElementById('perm-editor-subtitle').textContent = `${grupo.departamento} · ${grupo.tipo}`;

    // Buscar permissões do grupo
    const res = await fetch(`${API_URL}/grupos-permissao/${id}/permissoes`, {
        headers: { Authorization: `Bearer ${currentToken}` },
        cache: 'no-store'
    });
    const permsExistentes = await res.json();
    const licKeysGrupo = ['licencas-america-rental', 'licencas-attend-ambiental', 'licencas-brk', 'licencas-outras-licencas'];
    const temChaveNovaLicGrupo = (permsExistentes || []).some(p => licKeysGrupo.includes(p.pagina_id));
    const permLegadaLicGrupo = !temChaveNovaLicGrupo ? (permsExistentes || []).find(p => p.pagina_id === 'licencas') : null;

    // Montar estado interno mesclando TELAS_SISTEMA com o que está no banco
    _permissoesAtivas = {};
    TELAS_SISTEMA.forEach(t => {
        const found = permsExistentes.find(p => p.pagina_id === t.pagina_id)
            || (permLegadaLicGrupo && licKeysGrupo.includes(t.pagina_id) ? permLegadaLicGrupo : null);
        _permissoesAtivas[t.pagina_id] = {
            pagina_nome: t.pagina_nome,
            modulo: t.modulo,
            visualizar: found ? !!found.visualizar : false,
            alterar:    found ? !!found.alterar    : false,
            incluir:    found ? !!found.incluir    : false,
            excluir:    found ? !!found.excluir    : false,
        };
    });

    // Popular select de módulos
    const modulos = [...new Set(TELAS_SISTEMA.map(t => t.modulo))];
    const sel = document.getElementById('perm-filter-modulo');
    if (sel) {
        sel.innerHTML = '<option value="">Todos</option>' +
            modulos.map(m => `<option value="${m}">${m}</option>`).join('');
    }

    renderTabelaPermissoes();
    popularSelectCopiarUsuario();
};

window.renderTabelaPermissoes = function() {
    const tbody = document.getElementById('tbody-permissoes');
    const filtroModulo = document.getElementById('perm-filter-modulo')?.value || '';
    if (!tbody) return;

    const telas = TELAS_SISTEMA.filter(t => !filtroModulo || t.modulo === filtroModulo);

    tbody.innerHTML = telas.map(t => {
        const perm = _permissoesAtivas[t.pagina_id] || {};
        const usuariosComAcesso = obterUsuariosComPermissaoNaTela(t.pagina_id);
        const domKey = 'gp_' + String(t.pagina_id).replace(/[^a-zA-Z0-9_-]/g, '_');
        const chk = (tipo, cor) => `
            <td style="text-align:center;">
                <input type="checkbox" data-pagina="${t.pagina_id}" data-tipo="${tipo}"
                    ${perm[tipo] ? 'checked' : ''}
                    onchange="togglePermissao('${t.pagina_id}', '${tipo}', this.checked)"
                    style="width:18px;height:18px;accent-color:${cor};cursor:pointer;">
            </td>`;
        return `<tr>
            <td style="color:#64748b;font-size:0.8rem;">${t.modulo}</td>
            <td style="font-weight:500;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <span>${t.pagina_nome}</span>
                    <button type="button" id="perm-users-btn-${domKey}"
                        onclick="window.toggleUsuariosTelaPerm('${domKey}', event)"
                        title="Ver todos os usuários com permissão para ${t.pagina_nome}"
                        style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;border:1px solid #cbd5e1;background:#ffffff;color:#475569;font-size:0.72rem;font-weight:600;cursor:pointer;">
                        <i class="ph ph-users" style="font-size:0.82rem;color:#64748b;"></i>
                        <span>${usuariosComAcesso.length}</span>
                        <i class="ph-bold ph-caret-down perm-tela-caret" style="font-size:0.72rem;transition:transform 0.2s;"></i>
                    </button>
                </div>
            </td>
            ${chk('visualizar', '#1971c2')}
            ${chk('alterar',    '#2d9e5f')}
            ${chk('incluir',    '#e67700')}
            ${chk('excluir',    '#dc3545')}
        </tr>
        <tr id="perm-users-box-${domKey}" class="perm-users-box" data-open="0" style="display:none;background:#f8fafc;">
            <td colspan="6" style="padding:0.55rem 1rem 0.7rem;">
                <div style="font-size:0.73rem;font-weight:700;color:#64748b;margin-bottom:6px;">
                    Usuários com permissão nesta tela (${usuariosComAcesso.length}):
                </div>
                ${usuariosComAcesso.length ? `
                    <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(210px, 1fr));gap:6px;">
                        ${usuariosComAcesso.map(u => `
                            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 8px;border-radius:6px;background:#ffffff;border:1px solid #e2e8f0;font-size:0.76rem;color:#1e293b;">
                                <strong style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${u.nome || u.username}</strong>
                                ${u.viaDiretoria
                                    ? `<span style="font-size:0.64rem;font-weight:700;padding:1px 6px;border-radius:999px;background:#fee2e2;color:#c92a2a;flex-shrink:0;">Diretoria</span>`
                                    : (u.departamento ? `<span style="font-size:0.66rem;color:#64748b;flex-shrink:0;">${u.departamento}</span>` : '')}
                            </div>
                        `).join('')}
                    </div>
                ` : `<div style="font-size:0.76rem;color:#94a3b8;">Nenhum usuário possui permissão ativa para esta tela.</div>`}
            </td>
        </tr>`;
    }).join('');
};

window.togglePermissao = function(paginaId, tipo, val) {
    if (!_permissoesAtivas[paginaId]) _permissoesAtivas[paginaId] = {};
    _permissoesAtivas[paginaId][tipo] = val;
};

window.selecionarTodasPermissoes = function(marcar) {
    TELAS_SISTEMA.forEach(t => {
        _permissoesAtivas[t.pagina_id] = {
            pagina_nome: t.pagina_nome,
            modulo: t.modulo,
            visualizar: marcar,
            alterar: marcar,
            incluir: marcar,
            excluir: marcar,
        };
    });
    renderTabelaPermissoes();
};

window.salvarPermissoes = async function(btnTrigger) {
    if (!_grupoSelecionadoId) {
        alert('ERRO: Nenhum grupo selecionado (_grupoSelecionadoId é null). Selecione um grupo primeiro.');
        return;
    }
    const btn = btnTrigger || document.querySelector('[onclick*="salvarPermissoes"]');
    const executar = async () => {
        const permissoes = TELAS_SISTEMA.map(t => ({
            pagina_id: t.pagina_id,
            pagina_nome: t.pagina_nome || t.pagina_id,
            modulo: t.modulo || 'Geral',
            ...(_permissoesAtivas[t.pagina_id] || { visualizar: 0, alterar: 0, incluir: 0, excluir: 0 })
        }));
        const ativadas = permissoes.filter(p => p.visualizar).length;
        console.log(`[SALVAR PERMISSÕES] grupoId=${_grupoSelecionadoId}, total=${permissoes.length}, ativadas=${ativadas}`);
        try {
            const res = await fetch(`${API_URL}/grupos-permissao/${_grupoSelecionadoId}/permissoes`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentToken}` },
                body: JSON.stringify({ permissoes })
            });
            console.log(`[SALVAR PERMISSÕES] HTTP status: ${res.status}`);
            if (!res.ok) {
                const errText = await res.text();
                return alert(`ERRO HTTP ${res.status} ao salvar permissões:\n${errText}`);
            }
            const data = await res.json();
            console.log('[SALVAR PERMISSÕES] Resposta servidor:', data);
            if (data.error) return alert('Erro do servidor: ' + data.error);

            // Após salvar, recarregar do banco para confirmar visualmente
            const resVerify = await fetch(`${API_URL}/grupos-permissao/${_grupoSelecionadoId}/permissoes`, {
                headers: { Authorization: `Bearer ${currentToken}` },
                cache: 'no-store'
            });
            const salvoNoBanco = await resVerify.json();
            const ativadasNoBanco = (salvoNoBanco || []).filter(p => p.visualizar).length;
            console.log(`[VERIFICAR] Registros no banco: ${salvoNoBanco.length}, com visualizar=1: ${ativadasNoBanco}`);

            // Recarregar o editor para mostrar o que realmente está salvo
            await carregarResumoUsuariosTelas();
            await selecionarGrupo(_grupoSelecionadoId);

            if (typeof showToast === 'function') {
                showToast(`Permissões salvas! (${ativadasNoBanco} telas ativas)`, 'success');
            }
        } catch(e) {
            console.error('[SALVAR PERMISSÕES] Erro:', e);
            alert('Erro de conexão ao salvar permissões: ' + e.message);
        }
    };

    if (btn && typeof window.executarComLoadingBotao === 'function') {
        await window.executarComLoadingBotao(btn, 'Salvando...', executar);
    } else {
        await executar();
    }
};

// ── COPIAR DE USUÁRIO ─────────────────────────────────────────

function popularSelectCopiarUsuario() {
    const sel = document.getElementById('perm-copy-user-select');
    if (!sel) return;
    sel.innerHTML = '<option value="">Copiar permissões de usuário...</option>' +
        _permUsuarios.filter(u => u.ativo && u.grupo_permissao_id).map(u =>
            `<option value="${u.id}">${u.nome || u.username} (${u.grupo_nome || 'sem grupo'})</option>`
        ).join('');
}

window.copiarPermissoesDeUsuario = async function() {
    if (!_grupoSelecionadoId) return alert('Selecione um grupo primeiro');
    const uid = document.getElementById('perm-copy-user-select').value;
    if (!uid) return alert('Selecione um usuário para copiar');
    if (!confirm('Isso vai sobrescrever as permissões atuais do grupo com as do usuário selecionado. Continuar?')) return;
    try {
        const res = await fetch(`${API_URL}/grupos-permissao/${_grupoSelecionadoId}/copiar-usuario/${uid}`, {
            method: 'POST', headers: { Authorization: `Bearer ${currentToken}` }
        });
        const data = await res.json();
        if (data.error) return alert(data.error);
        await selecionarGrupo(_grupoSelecionadoId);
    } catch(e) { alert('Erro ao copiar permissões'); }
};

// ── MODAL DE GRUPO ────────────────────────────────────────────

window.abrirModalGrupo = function(grupoId = null) {
    const grupo = grupoId ? _permGrupos.find(g => g.id === grupoId) : null;
    const deptoOptions = DEPARTAMENTOS.map(d =>
        `<option value="${d}" ${grupo && grupo.departamento === d ? 'selected' : ''}>${d}</option>`
    ).join('');
    const tipoOptions = [
        { v: 'personalizado', l: 'Personalizado' },
        { v: 'departamento', l: 'Por Departamento' },
        { v: 'baseado_em', l: 'Baseado em Usuário' },
    ].map(t => `<option value="${t.v}" ${grupo && grupo.tipo === t.v ? 'selected' : ''}>${t.l}</option>`).join('');

    const modalHtml = `
        <div id="modal-grupo" style="
            position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,0.45);
            display:flex;align-items:center;justify-content:center;">
            <div style="background:#fff;border-radius:12px;padding:2rem;width:420px;max-width:95vw;box-shadow:0 20px 60px rgba(0,0,0,0.2);">
                <h3 style="margin:0 0 1.5rem;font-size:1.1rem;color:#d9480f;">
                    <i class="ph ph-shield-check"></i> ${grupo ? 'Editar Grupo' : 'Novo Grupo de Permissão'}
                </h3>
                <div style="display:flex;flex-direction:column;gap:1rem;">
                    <div class="input-group">
                        <label>Nome do Grupo *</label>
                        <input id="mg-nome" type="text" value="${grupo ? grupo.nome : ''}" placeholder="Ex: Financeiro - Leitura">
                    </div>
                    <div class="input-group">
                        <label>Descrição</label>
                        <input id="mg-descricao" type="text" value="${grupo ? (grupo.descricao || '') : ''}" placeholder="Descrição opcional">
                    </div>
                    <div class="input-group">
                        <label>Departamento</label>
                        <select id="mg-departamento">${deptoOptions}</select>
                    </div>
                    <div class="input-group">
                        <label>Tipo</label>
                        <select id="mg-tipo">${tipoOptions}</select>
                    </div>
                </div>
                <div style="display:flex;justify-content:flex-end;gap:0.75rem;margin-top:1.5rem;">
                    <button class="btn btn-secondary" onclick="document.getElementById('modal-grupo').remove()">Cancelar</button>
                    <button class="btn btn-primary" onclick="salvarGrupo(${grupoId || 'null'})" style="background:#d9480f;">
                        <i class="ph ph-check"></i> Salvar Grupo
                    </button>
                </div>
            </div>
        </div>`;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
};

window.salvarGrupo = async function(grupoId) {
    const nome = document.getElementById('mg-nome').value.trim();
    const descricao = document.getElementById('mg-descricao').value.trim();
    const departamento = document.getElementById('mg-departamento').value;
    const tipo = document.getElementById('mg-tipo').value;
    if (!nome) return alert('Nome é obrigatório');
    try {
        const url = grupoId ? `${API_URL}/grupos-permissao/${grupoId}` : `${API_URL}/grupos-permissao`;
        const method = grupoId ? 'PUT' : 'POST';
        const res = await fetch(url, {
            method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentToken}` },
            body: JSON.stringify({ nome, descricao, departamento, tipo })
        });
        const data = await res.json();
        if (data.error) return alert(data.error);
        document.getElementById('modal-grupo').remove();
        await carregarGruposLista();
        // Se criou novo, selecionar automaticamente
        if (!grupoId && data.id) selecionarGrupo(data.id);
    } catch(e) { alert('Erro ao salvar grupo'); }
};

window.excluirGrupo = async function(id) {
    if (!confirm('Excluir este grupo? Os usuários vinculados serão desassociados.')) return;
    const res = await fetch(`${API_URL}/grupos-permissao/${id}`, {
        method: 'DELETE', headers: { Authorization: `Bearer ${currentToken}` }
    });
    const data = await res.json();
    if (data.error) return alert(data.error);
    if (_grupoSelecionadoId === id) {
        _grupoSelecionadoId = null;
        document.getElementById('perm-editor-empty').style.display = 'block';
        document.getElementById('perm-editor-content').style.display = 'none';
    }
    await carregarGruposLista();
};
