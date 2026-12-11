// frontend/notificacoes.js

// Organização dos quadros de notificações por Menu que dispara o alerta
const GRUPOS_NOTIFICACAO_POR_MENU = [
    {
        menuId: 'comercial',
        titulo: 'Notificações Comercial',
        subtitulo: 'Alertas disparados pelas telas do menu Comercial',
        icone: 'ph-handshake',
        cor: '#7048e8',
        bgHeader: '#f5f3ff',
        borda: '#ddd6fe',
        itens: [
            {
                id: 'informacoes_adicionais_os',
                nome: 'Comentários de OS Comercial',
                icone: 'ph-chats-circle',
                descricao: 'Recebe popup no sistema e e-mail sempre que um novo comentário for deixado na aba de Comentários da tela de OS do Comercial.'
            },
            {
                id: 'informacoes_adicionais_contrato',
                nome: 'Comentários de Contrato',
                icone: 'ph-chats-circle',
                descricao: 'Recebe popup no sistema e e-mail sempre que um novo comentário for deixado na aba de Comentários da tela de Contrato.'
            },
            {
                id: 'nova_prospeccao',
                nome: 'Nova Prospecção',
                icone: 'ph-binoculars',
                descricao: 'Recebe popup no sistema e e-mail sempre que um novo cliente for cadastrado na tela Comercial › Cadastros › Prospecção.'
            },
            {
                id: 'nova_solicitacao_credenciamento',
                nome: 'Nova Solicitação de Credenciamento',
                icone: 'ph-identification-card',
                descricao: 'Recebe alerta quando uma nova solicitação de credenciamento é aberta na tela Comercial › Solicitar Credencial.'
            },
            {
                id: 'aprovacao_tela_propostas',
                nome: 'Aprovação pela tela Propostas',
                icone: 'ph-truck',
                descricao: 'Recebe pendência na barra superior e notificação quando for solicitada aprovação de entrega na tela Comercial › Propostas.'
            }
        ]
    },
    {
        menuId: 'logistica',
        titulo: 'Notificações Logística',
        subtitulo: 'Alertas disparados pelas telas do menu Logística',
        icone: 'ph-truck',
        cor: '#2d9e5f',
        bgHeader: '#ecfdf5',
        borda: '#bbf7d0',
        itens: [
            { id: 'aviso_equipes', nome: 'Aviso de Equipe Desfalcada', icone: 'ph-users-three' },
            { id: 'novo_colaborador_equipe', nome: 'Equipe para distribuição', icone: 'ph-users-three' },
            { id: 'novo_sinistro', nome: 'Novo Sinistro Registrado', icone: 'ph-warning' },
            { id: 'nova_multa_monaco', nome: 'Nova Multa Integrada Mônaco', icone: 'ph-police-car' },
            {
                id: 'multa_rec_indeferida',
                nome: 'Multa Rec. Indeferida (vai ao prontuário)',
                icone: 'ph-traffic-cone',
                descricao: 'Popup enviado quando uma multa tem o recurso indeferido (Rec. Indeferida). A multa é automaticamente inserida no prontuário do colaborador. Não envia e-mail.'
            },
            {
                id: 'solicitacao_manutencao',
                nome: 'Solicitação de manutenção',
                icone: 'ph-wrench',
                descricao: 'Recebe popup e e-mail quando uma nova solicitação de manutenção for aberta pela tela de Sinistro ou pela tela de Frota, e também quando chegar a data ou a KM do marco de manutenção preventiva (revisão) de um veículo, para realizar o agendamento.'
            },
            {
                id: 'crlv_vencidos',
                nome: 'CRLV Vencidos',
                icone: 'ph-file-pdf',
                descricao: 'Recebe um único e-mail e um único popup todos os dias às 08h com todas as placas com CRLV vencido até que o documento atualizado seja anexado no sistema.'
            },
            {
                id: 'atualizacao_km',
                nome: 'Atualização de KM',
                icone: 'ph-gauge',
                descricao: 'Nenhum veículo pode ficar mais de 7 dias sem atualizar a KM. Quem estiver selecionado recebe um popup quando a KM de um veículo vencer e um e-mail todos os dias às 08h com a lista dos veículos com KM atrasada, até que todas sejam atualizadas. Carretinhas e veículos parados em manutenção não entram.'
            },
            {
                id: 'estoque_minimo',
                nome: 'Estoque mínimo para compra',
                icone: 'ph-shopping-cart-simple',
                descricao: 'Recebe popup no sistema quando um item de Compra (Matriz) atinge o estoque mínimo e um único e-mail consolidado às 08h com a lista de todos os produtos que precisam ser comprados.'
            },
            {
                id: 'estoque_reposicao',
                nome: 'Mínimo para reposição de estoque',
                icone: 'ph-arrows-left-right',
                descricao: 'Recebe popup no sistema quando um item de Reposição atinge o estoque mínimo e um único e-mail consolidado às 08h com a lista de todos os produtos que precisam de reposição.'
            }
        ]
    },
    {
        menuId: 'rh',
        titulo: 'Notificações RH',
        subtitulo: 'Alertas disparados pelas telas do menu RH',
        icone: 'ph-users',
        cor: '#d63384',
        bgHeader: '#fdf2f8',
        borda: '#fbcfe8',
        itens: [
            { id: 'aviso_faltas', nome: 'Aviso de Ocorrências', icone: 'ph-warning' },
            { id: 'formulario_experiencia', nome: 'Formulário de Experiência Preenchido', icone: 'ph-clipboard-text' },
            { id: 'formulario_desempenho', nome: 'Avaliação de Desempenho Preenchida', icone: 'ph-chart-line-up' },
            {
                id: 'pesquisa_satisfacao',
                nome: 'Pesquisa de Satisfação',
                icone: 'ph-star',
                descricao: 'E-mail e notificação com a lista de colaboradores que ainda não responderam à pesquisa. NENHUM e-mail é enviado aos colaboradores, apenas aos usuários de RH marcados aqui.'
            },
            { id: 'documentos_assinados', nome: 'Documentos Assinados', icone: 'ph-signature' },
            { id: 'nova_ocorrencia', nome: 'Nova Ocorrência no Prontuário', icone: 'ph-warning' },
            { id: 'nova_multa_prontuario', nome: 'Nova Multa no Prontuário', icone: 'ph-traffic-cone' },
            {
                id: 'testes_candidatos',
                nome: 'Candidatos (RH)',
                icone: 'ph-clipboard-text',
                descricao: 'Notificações e barra de pendências quando candidatos estiverem nas etapas Respondido (aguardando validação do RH) ou Teste Finalizado (aguardando decisão final).'
            },
            {
                id: 'candidatos_aguardando_data_teste',
                nome: 'Candidatos aguardando data de teste',
                icone: 'ph-calendar-plus',
                descricao: 'Notificações e barra de pendências quando houver candidatos na coluna Aguardando Data para definição dos dias de teste.'
            },
            {
                id: 'ferias_vencer_sem_agendamento',
                nome: 'Férias a vencer sem agendamento',
                icone: 'ph-island',
                descricao: 'Exibe barra de pendências quando houver colaborador ativo a 2 meses (60 dias) ou menos de vencer o prazo limite de concessão sem férias agendadas.'
            },
            {
                id: 'atualizacao_cadastral',
                nome: 'Atualização cadastral',
                icone: 'ph-file-signature',
                descricao: 'Exibe barra de pendências para os responsáveis selecionados com os documentos obrigatórios pendentes na aba Checklist do prontuário dos colaboradores ativos.'
            },
            {
                id: 'aso_a_vencer',
                nome: 'ASO a vencer',
                icone: 'ph-stethoscope',
                descricao: 'Exibe barra de pendências com os colaboradores que aparecem no quadro ASO a Vencer do Dashboard.'
            },
            {
                id: 'rota_sucesso_formulario',
                nome: 'Notificações Rota para o Sucesso',
                icone: 'ph-rocket',
                descricao: 'Popup recebido quando um colaborador preencher o formulário de inscrição no Programa Rota de Sucesso.'
            }
        ]
    },
    {
        menuId: 'financeiro',
        titulo: 'Notificações Financeiro',
        subtitulo: 'Alertas disparados pelas telas do menu Financeiro',
        icone: 'ph-currency-dollar',
        cor: '#1971c2',
        bgHeader: '#eff6ff',
        borda: '#bfdbfe',
        itens: [
            {
                id: 'custos_frota',
                nome: 'Custos de frota',
                icone: 'ph-currency-dollar',
                descricao: 'Recebe popup e e-mail quando um novo veículo aparecer nas telas Financeiro › Compras › Frota › Corretiva (manutenção corretiva concluída) ou Revisão (revisão realizada), para o registro de serviços, peças, notas fiscais e valores.'
            }
        ]
    },
    {
        menuId: 'administrativo',
        titulo: 'Notificações Administrativo',
        subtitulo: 'Alertas disparados pelas telas do menu Administrativo',
        icone: 'ph-gear',
        cor: '#e67700',
        bgHeader: '#fff7ed',
        borda: '#fed7aa',
        itens: [
            { id: 'celular_controle', nome: 'Controle de Celulares', icone: 'ph-device-mobile' },
            {
                id: 'computador_controle',
                nome: 'Controle de Computadores',
                icone: 'ph-monitor',
                descricao: 'Quem receberá e-mail (com foto, nome, CPF, matrícula, escala e horário de trabalho) na Data de Admissão de novos colaboradores, e-mail sempre que qualquer colaborador mudar para Desligado, e popup/e-mail para novos colaboradores administrativos.'
            },
            {
                id: 'atualizacao_cnds',
                nome: 'Atualização de CNDs',
                icone: 'ph-file-pdf',
                descricao: 'Notificado para fazer upload externo de novas CNDs vencidas.'
            }
        ]
    },
    {
        menuId: 'processos',
        titulo: 'Notificações Processos',
        subtitulo: 'Alertas disparados pelas telas do menu Processos',
        icone: 'ph-headset',
        cor: '#ef4444',
        bgHeader: '#fef2f2',
        borda: '#fecaca',
        itens: [
            {
                id: 'sac_sla_vencido',
                nome: 'Recebe notificações sobre SLA vencido (SAC)',
                icone: 'ph-timer',
                descricao: 'Recebe e-mail e popup quando um chamado SAC tiver o SLA estourado ou o prazo de acompanhamento vencido. O chamado também será marcado automaticamente como Urgente.'
            }
        ]
    },
    {
        menuId: 'treinamentos',
        titulo: 'Notificações Treinamentos',
        subtitulo: 'Alertas disparados pelas telas do menu Treinamentos',
        icone: 'ph-graduation-cap',
        cor: '#0e7490',
        bgHeader: '#ecfeff',
        borda: '#a5f3fc',
        itens: [
            { id: 'pesquisa_satisfacao_treinamento', nome: 'Pesquisa de Satisfação de Treinamentos', icone: 'ph-star' }
        ]
    },
    {
        menuId: 'app',
        titulo: 'Notificações APP',
        subtitulo: 'Alertas disparados pelas telas operacionais do menu APP',
        icone: 'ph-device-mobile',
        cor: '#556b2f',
        bgHeader: '#f7fee7',
        borda: '#d9f99d',
        itens: [
            {
                id: 'avaria_equipamento',
                nome: 'Avaria de equipamento (Retiradas e Entregas)',
                icone: 'ph-warning-octagon',
                descricao: 'Recebe popup no sistema e e-mail quando um líder registrar equipamento com avaria no checklist de Retirada ou Entrega (APP › Liderança). O e-mail traz cliente, nº da OS, motorista e veículo, data, equipamento e as avarias registradas.'
            }
        ]
    }
];

// Mantém arrays planos para retrocompatibilidade com salvarConfigNotificacoes e outras rotinas
const TIPOS_NOTIFICACAO_CELULARES = GRUPOS_NOTIFICACAO_POR_MENU
    .flatMap(g => g.itens)
    .filter(t => t.id === 'celular_controle');

const TIPOS_NOTIFICACAO_COMPUTADORES = GRUPOS_NOTIFICACAO_POR_MENU
    .flatMap(g => g.itens)
    .filter(t => t.id === 'computador_controle');

const TIPOS_NOTIFICACAO = GRUPOS_NOTIFICACAO_POR_MENU
    .flatMap(g => g.itens)
    .filter(t => t.id !== 'celular_controle' && t.id !== 'computador_controle');

const TODOS_TIPOS_NOTIFICACAO = GRUPOS_NOTIFICACAO_POR_MENU.flatMap(g => g.itens);

let globalUsuariosConfig = [];
let _emailOverrideMap = {};
let _notifFiltroMenuAtivo = 'todos';

function _normTextoNotif(str) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

function _escAttrNotif(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

async function initNotificacoesView() {
    try {
        const container = document.getElementById('notificacoes-container');
        if (!container) return;

        // Garante layout em coluna para empilhar os grupos por menu
        container.style.display = 'flex';
        container.style.flexDirection = 'column';
        container.style.gap = '1.25rem';

        container.innerHTML = '<div style="text-align:center; padding: 2rem; color: #94a3b8;">Carregando configurações...</div>';

        const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');
        if (!token) throw new Error('Usuário não autenticado');

        // 1. Fetch Users
        const resUsers = await fetch(`${API_URL}/usuarios`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!resUsers.ok) throw new Error('Erro ao carregar usuários');
        globalUsuariosConfig = await resUsers.json();

        // Filter only active users to select and sort alphabetically
        globalUsuariosConfig = (globalUsuariosConfig || [])
            .filter(u => u.ativo)
            .sort((a, b) => String(a.nome || a.username || '').localeCompare(String(b.nome || b.username || ''), 'pt-BR'));

        // 2. Fetch Configs
        const resConfig = await fetch(`${API_URL}/config-notificacoes`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!resConfig.ok) throw new Error('Erro ao carregar configurações');
        const configs = await resConfig.json();

        // Group configs by tipo — store both usuario_id and email_override
        const configByTipo = {};
        _emailOverrideMap = {};
        configs.forEach(c => {
            if (!configByTipo[c.tipo]) configByTipo[c.tipo] = [];
            configByTipo[c.tipo].push(c.usuario_id);
            if (!_emailOverrideMap[c.tipo]) _emailOverrideMap[c.tipo] = {};
            if (c.email_override) _emailOverrideMap[c.tipo][c.usuario_id] = c.email_override;
        });

        _notifFiltroMenuAtivo = 'todos';

        // Helper: renderiza um quadro de notificação colapsável
        function renderTipoCard(tipo, grupo) {
            const selectedUsers = configByTipo[tipo.id] || [];
            const nomesDestinatarios = globalUsuariosConfig
                .filter(u => selectedUsers.includes(u.id))
                .map(u => u.nome || u.username || '')
                .join(' ');
            const buscaIndex = _normTextoNotif(`${tipo.nome} ${tipo.descricao || ''} ${grupo.titulo} ${nomesDestinatarios}`);

            // Ordena marcados primeiro para facilitar conferência imediata
            const usuariosOrdenados = [...globalUsuariosConfig].sort((a, b) => {
                const aSel = selectedUsers.includes(a.id) ? 0 : 1;
                const bSel = selectedUsers.includes(b.id) ? 0 : 1;
                if (aSel !== bSel) return aSel - bSel;
                return String(a.nome || a.username || '').localeCompare(String(b.nome || b.username || ''), 'pt-BR');
            });

            return `
                <div class="config-notificacao-item"
                    data-tipo-id="${_escAttrNotif(tipo.id)}"
                    data-menu-id="${_escAttrNotif(grupo.menuId)}"
                    data-search-base="${_escAttrNotif(_normTextoNotif(`${tipo.nome} ${tipo.descricao || ''} ${grupo.titulo}`))}"
                    data-search-users="${_escAttrNotif(_normTextoNotif(nomesDestinatarios))}"
                    data-search-full="${_escAttrNotif(buscaIndex)}"
                    style="border: 1px solid ${selectedUsers.length > 0 ? grupo.borda : '#e2e8f0'}; border-radius: 10px; background: #fff; display: flex; flex-direction: column; box-shadow: 0 1px 2px rgba(15,23,42,0.04); transition: border-color 0.15s;">
                    <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem; padding: 0.95rem 1rem; cursor: pointer; user-select: none;"
                        onclick="window.toggleCardNotificacaoItem(this)">
                        <div style="display: flex; align-items: flex-start; gap: 0.75rem; min-width: 0; flex: 1;">
                            <div style="width: 34px; height: 34px; border-radius: 8px; background: ${grupo.bgHeader}; color: ${grupo.cor}; border: 1px solid ${grupo.borda}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; margin-top: 1px;">
                                <i class="ph ${tipo.icone}" style="font-size: 1.15rem;"></i>
                            </div>
                            <div style="min-width: 0; flex: 1;">
                                <h3 style="margin: 0; font-size: 0.96rem; font-weight: 700; color: #1e293b; line-height: 1.25;">${tipo.nome}</h3>
                                ${tipo.descricao ? `<p style="margin: 4px 0 6px; font-size: 0.76rem; color: #64748b; line-height: 1.35;">${tipo.descricao}</p>` : '<div style="height:4px;"></div>'}
                                ${selectedUsers.length > 0
                                    ? `<span class="notif-count-badge" data-count-tipo="${tipo.id}" style="display:inline-flex;align-items:center;gap:4px;font-size:0.74rem;color:#15803d;background:#dcfce7;padding:2px 8px;border-radius:999px;font-weight:600;">${selectedUsers.length} destinatário(s) configurado(s)</span>`
                                    : `<span class="notif-count-badge" data-count-tipo="${tipo.id}" style="display:inline-flex;align-items:center;gap:4px;font-size:0.74rem;color:#dc2626;background:#fef2f2;padding:2px 8px;border-radius:999px;font-weight:500;">Nenhum destinatário</span>`}
                            </div>
                        </div>
                        <i class="ph ph-caret-down arrow" style="color: #94a3b8; font-size: 1rem; margin-top: 4px; transition: transform 0.2s; flex-shrink: 0;"></i>
                    </div>
                    <div class="notif-users-list" style="display: none; border-top: 1px solid #e2e8f0; padding: 0.9rem 1rem; background: #f8fafc; border-radius: 0 0 10px 10px;">
                        <label style="font-size: 0.8rem; font-weight: 600; color: #475569; margin-bottom: 0.5rem; display: block;">Selecione os usuários que receberão esta notificação (popup e/ou e-mail do cadastro):</label>
                        <div style="position: relative; margin-bottom: 0.6rem;">
                            <i class="ph ph-magnifying-glass" style="position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: #94a3b8; font-size: 0.9rem; pointer-events: none;"></i>
                            <input type="text"
                                class="notif-user-search-input"
                                placeholder="Pesquisar usuário..."
                                oninput="window.filtrarUsuariosQuadroNotif(this)"
                                onclick="event.stopPropagation()"
                                style="width: 100%; padding: 0.42rem 0.65rem 0.42rem 2rem; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.82rem; background: #fff; color: #1e293b; box-sizing: border-box; text-transform: none;">
                        </div>
                        <div class="notif-users-rows-wrap" style="display: flex; flex-direction: column; gap: 0.4rem; max-height: 280px; overflow-y: auto; padding-right: 2px;">
                            ${usuariosOrdenados.map(u => {
                                const isChecked = selectedUsers.includes(u.id) ? 'checked' : '';
                                const nomeExib = u.nome || u.username || '';
                                return `<div class="notif-user-row" data-user-nome="${_escAttrNotif(_normTextoNotif(`${nomeExib} ${u.username || ''} ${u.email || ''}`))}" style="display: flex; align-items: center; gap: 0.55rem; background: #fff; padding: 0.45rem 0.7rem; border-radius: 6px; border: 1px solid ${isChecked ? grupo.borda : '#cbd5e1'}; cursor: pointer;" onclick="window.onClickUsuarioQuadroNotif(this, '${tipo.id}', '${grupo.borda}')">
                                    <input type="checkbox" class="config-notif-cb" data-tipo="${tipo.id}" data-uid="${u.id}" data-unome="${_escAttrNotif(nomeExib)}" ${isChecked} style="flex-shrink:0; pointer-events: none; accent-color: ${grupo.cor};">
                                    <span style="font-size: 0.86rem; color: #334155; font-weight: ${isChecked ? '600' : '400'}; overflow-wrap: break-word;">${nomeExib}</span>
                                </div>`;
                            }).join('')}
                        </div>
                        ${tipo.id === 'celular_controle' ? `
                        <div style="margin-top:0.9rem;padding-top:0.85rem;border-top:1px dashed #e2e8f0;">
                            <button type="button" onclick="window.testarNotifCelular()" style="background:#e67700;color:#fff;border:none;border-radius:6px;padding:0.4rem 0.9rem;font-size:0.82rem;cursor:pointer;display:inline-flex;align-items:center;gap:0.4rem;font-weight:600;">
                                <i class="ph ph-paper-plane-tilt"></i> Enviar notificação de TESTE agora
                            </button>
                            <p style="font-size:0.74rem;color:#94a3b8;margin:0.35rem 0 0;">Envia um e-mail e popup de teste para os destinatários configurados (sem precisar salvar um colaborador).</p>
                        </div>` : ''}
                    </div>
                </div>
            `;
        }

        const totalQuadros = TODOS_TIPOS_NOTIFICACAO.length;

        // Barra superior de pesquisa em tempo real + filtro rápido por menu + expandir/recolher
        let html = `
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 0.9rem 1rem; display: flex; flex-direction: column; gap: 0.75rem;">
                <div style="display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
                    <div style="position: relative; flex: 1 1 300px;">
                        <i class="ph ph-magnifying-glass" style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: #64748b; font-size: 1rem; pointer-events: none;"></i>
                        <input type="text"
                            id="notif-busca-geral"
                            placeholder="Pesquisar notificação, descrição, menu ou usuário marcado..."
                            oninput="window.filtrarTelaNotificacoes()"
                            style="width: 100%; padding: 0.55rem 2.2rem 0.55rem 2.3rem; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.88rem; background: #fff; color: #0f172a; box-sizing: border-box; text-transform: none;">
                        <button type="button"
                            id="notif-busca-limpar"
                            onclick="document.getElementById('notif-busca-geral').value=''; window.filtrarTelaNotificacoes();"
                            title="Limpar pesquisa"
                            style="display: none; position: absolute; right: 8px; top: 50%; transform: translateY(-50%); background: transparent; border: none; color: #94a3b8; cursor: pointer; padding: 4px; font-size: 0.95rem;">
                            <i class="ph ph-x-circle"></i>
                        </button>
                    </div>
                    <div style="display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap;">
                        <button type="button" onclick="window.expandirOuRecolherMenusNotif(true)" style="background: #fff; color: #334155; border: 1px solid #cbd5e1; border-radius: 7px; padding: 0.48rem 0.75rem; font-size: 0.8rem; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;">
                            <i class="ph ph-arrows-out-line-vertical"></i> Expandir menus
                        </button>
                        <button type="button" onclick="window.expandirOuRecolherMenusNotif(false)" style="background: #fff; color: #334155; border: 1px solid #cbd5e1; border-radius: 7px; padding: 0.48rem 0.75rem; font-size: 0.8rem; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;">
                            <i class="ph ph-arrows-in-line-vertical"></i> Recolher menus
                        </button>
                    </div>
                </div>
                <div id="notif-menu-chips" style="display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap;">
                    <button type="button"
                        class="notif-menu-chip"
                        data-chip-menu="todos"
                        onclick="window.selecionarFiltroMenuNotif('todos')"
                        style="background: #0f172a; color: #fff; border: 1px solid #0f172a; border-radius: 999px; padding: 0.3rem 0.75rem; font-size: 0.78rem; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;">
                        <i class="ph ph-squares-four"></i> Todos (${totalQuadros})
                    </button>
                    ${GRUPOS_NOTIFICACAO_POR_MENU.map(g => `
                        <button type="button"
                            class="notif-menu-chip"
                            data-chip-menu="${_escAttrNotif(g.menuId)}"
                            data-chip-cor="${_escAttrNotif(g.cor)}"
                            data-chip-bg="${_escAttrNotif(g.bgHeader)}"
                            data-chip-borda="${_escAttrNotif(g.borda)}"
                            onclick="window.selecionarFiltroMenuNotif('${g.menuId}')"
                            style="background: #fff; color: #334155; border: 1px solid #cbd5e1; border-radius: 999px; padding: 0.3rem 0.75rem; font-size: 0.78rem; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;">
                            <i class="ph ${g.icone}" style="color: ${g.cor};"></i> ${g.titulo.replace(/^Notificações\s+/i, '')} (${g.itens.length})
                        </button>
                    `).join('')}
                </div>
            </div>
            <div id="notif-sem-resultados" style="display: none; text-align: center; padding: 2rem 1rem; color: #64748b; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 10px; font-size: 0.9rem;">
                <i class="ph ph-magnifying-glass" style="font-size: 1.5rem; color: #94a3b8; display: block; margin-bottom: 0.4rem;"></i>
                Nenhuma notificação encontrada para o filtro informado.
            </div>
        `;

        // Renderiza cada seção separada por Menu
        GRUPOS_NOTIFICACAO_POR_MENU.forEach(grupo => {
            const qtdAtivosGrupo = grupo.itens.filter(it => (configByTipo[it.id] || []).length > 0).length;
            html += `
                <div class="notif-menu-section" data-section-menu="${_escAttrNotif(grupo.menuId)}" style="border: 1px solid ${grupo.borda}; border-radius: 12px; background: #fff; overflow: hidden; box-shadow: 0 1px 3px rgba(15,23,42,0.04);">
                    <div class="notif-menu-section-header"
                        onclick="window.toggleSecaoMenuNotif(this)"
                        style="background: ${grupo.bgHeader}; border-bottom: 1px solid ${grupo.borda}; padding: 0.85rem 1.15rem; display: flex; align-items: center; justify-content: space-between; gap: 1rem; cursor: pointer; user-select: none; flex-wrap: wrap;">
                        <div style="display: flex; align-items: center; gap: 0.75rem;">
                            <div style="width: 38px; height: 38px; border-radius: 9px; background: #fff; color: ${grupo.cor}; border: 1px solid ${grupo.borda}; display: flex; align-items: center; justify-content: center; font-size: 1.25rem; flex-shrink: 0;">
                                <i class="ph ${grupo.icone}"></i>
                            </div>
                            <div>
                                <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                                    <h3 style="margin: 0; font-size: 1.05rem; font-weight: 800; color: #0f172a;">${grupo.titulo}</h3>
                                    <span style="font-size: 0.74rem; font-weight: 700; color: ${grupo.cor}; background: #fff; border: 1px solid ${grupo.borda}; padding: 2px 9px; border-radius: 999px;">
                                        ${grupo.itens.length} ${grupo.itens.length === 1 ? 'quadro' : 'quadros'}
                                    </span>
                                    <span class="notif-menu-ativos-badge" data-menu-ativos="${_escAttrNotif(grupo.menuId)}" style="font-size: 0.74rem; font-weight: 600; color: ${qtdAtivosGrupo > 0 ? '#15803d' : '#64748b'}; background: ${qtdAtivosGrupo > 0 ? '#dcfce7' : '#f1f5f9'}; padding: 2px 9px; border-radius: 999px;">
                                        ${qtdAtivosGrupo} com destinatário(s)
                                    </span>
                                </div>
                                <p style="margin: 2px 0 0; font-size: 0.78rem; color: #64748b;">${grupo.subtitulo}</p>
                            </div>
                        </div>
                        <i class="ph ph-caret-down notif-section-caret" style="color: ${grupo.cor}; font-size: 1.1rem; transition: transform 0.2s;"></i>
                    </div>
                    <div class="notif-menu-section-body" style="padding: 1.1rem; display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 1rem; align-items: start; background: #fff;">
                        ${grupo.itens.map(tipo => renderTipoCard(tipo, grupo)).join('')}
                    </div>
                </div>
            `;
        });

        container.innerHTML = html;

    } catch (e) {
        console.error(e);
        const c = document.getElementById('notificacoes-container');
        if (c) c.innerHTML = `<div class="error-msg">Erro: ${e.message}</div>`;
    }
}

window.toggleCardNotificacaoItem = function(headerEl) {
    if (!headerEl) return;
    const panel = headerEl.nextElementSibling;
    if (!panel) return;
    const abrindo = panel.style.display === 'none' || !panel.style.display;
    panel.style.display = abrindo ? 'block' : 'none';
    const arrow = headerEl.querySelector('.arrow');
    if (arrow) arrow.style.transform = abrindo ? 'rotate(180deg)' : 'rotate(0deg)';
};

window.toggleSecaoMenuNotif = function(headerEl) {
    if (!headerEl) return;
    const body = headerEl.nextElementSibling;
    if (!body) return;
    const abrindo = body.style.display === 'none';
    body.style.display = abrindo ? 'grid' : 'none';
    const caret = headerEl.querySelector('.notif-section-caret');
    if (caret) caret.style.transform = abrindo ? 'rotate(0deg)' : 'rotate(-90deg)';
    headerEl.style.borderBottom = abrindo ? headerEl.getAttribute('data-orig-border') || headerEl.style.borderBottom : 'none';
};

window.expandirOuRecolherMenusNotif = function(expandir) {
    document.querySelectorAll('.notif-menu-section').forEach(sec => {
        const body = sec.querySelector('.notif-menu-section-body');
        const caret = sec.querySelector('.notif-section-caret');
        if (body) body.style.display = expandir ? 'grid' : 'none';
        if (caret) caret.style.transform = expandir ? 'rotate(0deg)' : 'rotate(-90deg)';
    });
};

window.selecionarFiltroMenuNotif = function(menuId) {
    _notifFiltroMenuAtivo = menuId || 'todos';
    document.querySelectorAll('.notif-menu-chip').forEach(btn => {
        const id = btn.getAttribute('data-chip-menu');
        const ativo = id === _notifFiltroMenuAtivo;
        if (id === 'todos') {
            btn.style.background = ativo ? '#0f172a' : '#fff';
            btn.style.color = ativo ? '#fff' : '#334155';
            btn.style.borderColor = ativo ? '#0f172a' : '#cbd5e1';
        } else {
            const cor = btn.getAttribute('data-chip-cor') || '#0f172a';
            const bg = btn.getAttribute('data-chip-bg') || '#f1f5f9';
            btn.style.background = ativo ? bg : '#fff';
            btn.style.color = ativo ? cor : '#334155';
            btn.style.borderColor = ativo ? cor : '#cbd5e1';
        }
    });
    window.filtrarTelaNotificacoes();
};

window.filtrarTelaNotificacoes = function() {
    const inp = document.getElementById('notif-busca-geral');
    const btnLimpar = document.getElementById('notif-busca-limpar');
    const termo = _normTextoNotif(inp ? inp.value : '');
    if (btnLimpar) btnLimpar.style.display = termo ? 'inline-flex' : 'none';

    let totalVisiveis = 0;

    document.querySelectorAll('.notif-menu-section').forEach(sec => {
        const secMenu = sec.getAttribute('data-section-menu');
        const menuPermitido = (_notifFiltroMenuAtivo === 'todos' || _notifFiltroMenuAtivo === secMenu);
        if (!menuPermitido) {
            sec.style.display = 'none';
            return;
        }

        let visiveisNaSecao = 0;
        sec.querySelectorAll('.config-notificacao-item').forEach(card => {
            const fullText = card.getAttribute('data-search-full') || '';
            const match = !termo || fullText.includes(termo);
            card.style.display = match ? 'flex' : 'none';
            if (match) visiveisNaSecao++;
        });

        if (visiveisNaSecao > 0) {
            sec.style.display = 'block';
            if (termo) {
                const body = sec.querySelector('.notif-menu-section-body');
                const caret = sec.querySelector('.notif-section-caret');
                if (body) body.style.display = 'grid';
                if (caret) caret.style.transform = 'rotate(0deg)';
            }
            totalVisiveis += visiveisNaSecao;
        } else {
            sec.style.display = 'none';
        }
    });

    const semRes = document.getElementById('notif-sem-resultados');
    if (semRes) semRes.style.display = totalVisiveis === 0 ? 'block' : 'none';
};

window.filtrarUsuariosQuadroNotif = function(inputEl) {
    if (!inputEl) return;
    const termo = _normTextoNotif(inputEl.value);
    const listWrap = inputEl.closest('.notif-users-list');
    if (!listWrap) return;
    listWrap.querySelectorAll('.notif-user-row').forEach(row => {
        const nomeNorm = row.getAttribute('data-user-nome') || '';
        row.style.display = (!termo || nomeNorm.includes(termo)) ? 'flex' : 'none';
    });
};

window.onClickUsuarioQuadroNotif = function(rowEl, tipoId, corBordaGrupo) {
    if (!rowEl) return;
    const cb = rowEl.querySelector('.config-notif-cb');
    if (!cb) return;
    cb.checked = !cb.checked;
    rowEl.style.borderColor = cb.checked ? (corBordaGrupo || '#94a3b8') : '#cbd5e1';
    const span = rowEl.querySelector('span');
    if (span) span.style.fontWeight = cb.checked ? '600' : '400';
    if (window._autoSalvarTipoNotif) window._autoSalvarTipoNotif(tipoId);
};

function _atualizarContadoresVisuaisMenuNotif(tipoId) {
    const card = document.querySelector(`.config-notificacao-item[data-tipo-id="${tipoId}"]`);
    if (!card) return;
    const menuId = card.getAttribute('data-menu-id');
    const grupo = GRUPOS_NOTIFICACAO_POR_MENU.find(g => g.menuId === menuId);
    const cbs = card.querySelectorAll(`.config-notif-cb[data-tipo="${tipoId}"]`);
    const nomesMarcados = [];
    let qtd = 0;
    cbs.forEach(cb => {
        if (cb.checked) {
            qtd++;
            nomesMarcados.push(cb.getAttribute('data-unome') || '');
        }
    });

    card.style.borderColor = (qtd > 0 && grupo) ? grupo.borda : '#e2e8f0';
    const baseSearch = card.getAttribute('data-search-base') || '';
    const usersSearch = _normTextoNotif(nomesMarcados.join(' '));
    card.setAttribute('data-search-users', usersSearch);
    card.setAttribute('data-search-full', `${baseSearch} ${usersSearch}`.trim());

    if (menuId) {
        const sec = document.querySelector(`.notif-menu-section[data-section-menu="${menuId}"]`);
        const badgeSec = document.querySelector(`.notif-menu-ativos-badge[data-menu-ativos="${menuId}"]`);
        if (sec && badgeSec) {
            let quadrosComDest = 0;
            sec.querySelectorAll('.config-notificacao-item').forEach(item => {
                const tId = item.getAttribute('data-tipo-id');
                const algumMarcado = Array.from(item.querySelectorAll(`.config-notif-cb[data-tipo="${tId}"]`)).some(c => c.checked);
                if (algumMarcado) quadrosComDest++;
            });
            badgeSec.textContent = `${quadrosComDest} com destinatário(s)`;
            badgeSec.style.color = quadrosComDest > 0 ? '#15803d' : '#64748b';
            badgeSec.style.background = quadrosComDest > 0 ? '#dcfce7' : '#f1f5f9';
        }
    }
}

window._autoSalvarTipoNotif = async function(tipoId) {
    try {
        const cbs = document.querySelectorAll(`.config-notif-cb[data-tipo="${tipoId}"]`);
        const usuarios = [];
        cbs.forEach(cb => {
            if (cb.checked) {
                usuarios.push({ usuario_id: parseInt(cb.getAttribute('data-uid'), 10), email_override: null });
            }
        });
        const badge = document.querySelector(`.notif-count-badge[data-count-tipo="${tipoId}"]`);
        if (badge) {
            if (usuarios.length > 0) {
                badge.textContent = `${usuarios.length} destinatário(s) configurado(s)`;
                badge.style.color = '#15803d';
                badge.style.background = '#dcfce7';
                badge.style.fontWeight = '600';
            } else {
                badge.textContent = 'Nenhum destinatário';
                badge.style.color = '#dc2626';
                badge.style.background = '#fef2f2';
                badge.style.fontWeight = '500';
            }
        }
        _atualizarContadoresVisuaisMenuNotif(tipoId);

        const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');
        await fetch(`${API_URL}/config-notificacoes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ tipo: tipoId, usuarios })
        });
    } catch (e) {
        console.error('[Notif AutoSave]', e);
    }
};

window.salvarConfigNotificacoes = async function(btnParam) {
    const btn = btnParam || document.querySelector('#view-notificacoes .btn-primary');
    const executarSalvar = async () => {
        const checkboxes = document.querySelectorAll('.config-notif-cb');
        const selectedByTipo = {};

        TODOS_TIPOS_NOTIFICACAO.forEach(t => { selectedByTipo[t.id] = []; });

        checkboxes.forEach(cb => {
            if (cb.checked) {
                const tipo = cb.getAttribute('data-tipo');
                const uid = parseInt(cb.getAttribute('data-uid'), 10);
                if (selectedByTipo[tipo]) {
                    selectedByTipo[tipo].push({ usuario_id: uid, email_override: null });
                }
            }
        });

        try {
            const token = window.currentToken || localStorage.getItem('erp_token') || localStorage.getItem('token');
            const configuracoes = Object.keys(selectedByTipo).map(tipo => ({
                tipo,
                usuarios: selectedByTipo[tipo]
            }));

            const resp = await fetch(`${API_URL}/config-notificacoes/batch`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ configuracoes })
            });

            if (!resp.ok) {
                const errData = await resp.json().catch(() => ({}));
                throw new Error(errData.error || `Erro ${resp.status} ao salvar configurações`);
            }

            Swal.fire({
                icon: 'success',
                title: 'Salvo!',
                text: 'As configurações de notificações foram atualizadas com sucesso.',
                timer: 2000,
                showConfirmButton: false
            });

            setTimeout(() => initNotificacoesView(), 2100);
        } catch (e) {
            console.error(e);
            Swal.fire('Erro', e.message, 'error');
        }
    };

    if (typeof window.executarComLoadingBotao === 'function' && btn) {
        return window.executarComLoadingBotao(btn, 'Salvando...', executarSalvar);
    }
    const btnOriginal = btn ? btn.innerHTML : '';
    if (btn) {
        btn.innerHTML = '<i class="ph ph-circle-notch ph-spin" style="display:inline-block;"></i> Salvando...';
        btn.disabled = true;
    }
    try {
        await executarSalvar();
    } finally {
        if (btn) {
            btn.innerHTML = btnOriginal || '<i class="ph ph-floppy-disk"></i> Salvar Configurações';
            btn.disabled = false;
        }
    }
};

window.testarNotifCelular = async function() {
    try {
        const resp = await fetch(`${API_URL}/internal/trigger-notif-test`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-internal-secret': 'america-test-2025'
            },
            body: JSON.stringify({ colaborador_nome: 'Colaborador Teste (Sistema)' })
        });
        const data = await resp.json();
        if (data.ok) {
            Swal.fire({
                icon: 'success',
                title: 'Teste enviado!',
                html: `Notificação e e-mail disparados para <strong>${data.destinatarios_encontrados}</strong> destinatário(s).<br><small>${(data.destinatarios||[]).map(d=>d.email_override||d.email_usuario||d.username).join(', ')}</small>`,
                confirmButtonText: 'OK'
            });
        } else {
            Swal.fire('Erro', data.error || 'Falha desconhecida', 'error');
        }
    } catch(e) {
        Swal.fire('Erro', e.message, 'error');
    }
};

// Intercept navigateTo in index/app to initialize view
const origNavigateToForNotif = window.navigateTo;
window.navigateTo = function(targetId) {
    if (origNavigateToForNotif) origNavigateToForNotif.apply(this, arguments);
    if (targetId === 'notificacoes') {
        initNotificacoesView();
    }
};
