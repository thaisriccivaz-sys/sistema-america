// ── EQUIPES MODULE ────────────────────────────────────────────────────────────
(function () {
'use strict';

const COLUNAS_DEFAULT = [
  { id: 1, nome: 'Equipe 07h', horario: 'Entra às 07h', cor: '#2563eb', icone: 'ph-sun', membros: [] },
  { id: 2, nome: 'Equipe 09h', horario: 'Entra às 09h', cor: '#7c3aed', icone: 'ph-sun-horizon', membros: [] },
  { id: 3, nome: 'Noturno',    horario: '20h às 05h',   cor: '#0f172a', icone: 'ph-moon',        membros: [] },
  { id: 4, nome: 'Reserva',    horario: 'Conforme escala', cor: '#db2777', icone: 'ph-archive',  membros: [] },
  { id: 5, nome: 'Intermitentes', horario: 'Variável',  cor: '#ea580c', icone: 'ph-shuffle',    membros: [] },
  { id: 6, nome: 'Líderes',    horario: 'Variável',     cor: '#b45309', icone: 'ph-star',        membros: [] },
];

let _equipes = [];
let _semEquipe = [];   // colaboradores fora de qualquer equipe
let _busca = '';

// ── Drag state ───────────────────────────────────────────────────────────────
// equipeId = 0 significa coluna "Fora de Equipe"
let _drag = { membroId: null, origemEquipeId: null };

// ── API helpers ───────────────────────────────────────────────────────────────
const _eq_apiBase = () => (window.API_URL || '/api');
const _eq_headers = () => ({ 'Content-Type': 'application/json', 'Authorization': `Bearer ${window.currentToken}` });
async function _eq_get(path) {
  const r = await fetch(_eq_apiBase() + path, { headers: _eq_headers() });
  return r.json();
}
async function _eq_post(path, body) {
  const r = await fetch(_eq_apiBase() + path, { method: 'POST', headers: _eq_headers(), body: JSON.stringify(body) });
  return r.json();
}
  async function _eq_patch(path, body) {
    const r = await fetch(_eq_apiBase() + path, { method: 'PATCH', headers: _eq_headers(), body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Erro no PATCH');
    return j;
  }
  async function _eq_del(path) {
    const r = await fetch(_eq_apiBase() + path, { method: 'DELETE', headers: _eq_headers() });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Erro no DELETE');
    return j;
  }
  async function _eq_post(path, body) {
    const r = await fetch(_eq_apiBase() + path, { method: 'POST', headers: _eq_headers(), body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Erro no POST');
    return j;
  }
function _eq_fotoSrc(m) {
  if (m.colaborador_id || m.id) return _eq_apiBase() + `/colaboradores/foto/${m.colaborador_id || m.id}`;
  return null;
}

window.initEquipes = async function (showSkeleton = true) {
  const el = document.getElementById('equipes-container');
  if (!el) return;
  if (showSkeleton || !document.getElementById('equipes-wrapper')) {
    _renderAll(el);
    if (showSkeleton) _mostrarSkeleton();
  }
  try {
    // Dispara verificacao de ferias para mover colaboradores automaticamente antes de carregar
    if (showSkeleton) {
      await fetch(_eq_apiBase() + '/equipes/verificar-ferias', { method: 'POST', headers: _eq_headers() }).catch(()=>{});
      if (typeof window.atualizarBarraPendenciasUnificada === 'function') {
        window.atualizarBarraPendenciasUnificada(true);
      }
    }
    [_equipes, _semEquipe] = await Promise.all([
      _eq_get('/equipes'),
      _eq_get('/equipes/colaboradores-sem-equipe')
    ]);

    const orderMap = {
      'Equipe Padrão': 1,
      'Equipe folga 2d semana': 2,
      'Ajudante pátio': 3,
      'Líderes': 4,
      'Equipe Noturna': 5,
      'Ajudantes noturnos 12x36': 6,
      'Equipe Intermitente': 7,
      'Equipe Reserva': 8,
      'Equipe Técnica': 9,
      'Férias': 10
    };
    if (_equipes.length > 0 && !_equipes.some(eq => eq.nome === 'Equipe Técnica')) {
      try {
        const eqTec = await _eq_post('/equipes', { nome: 'Equipe Técnica', descricao: '', cor: '#0284c7', ordem: 9 });
        if (eqTec && eqTec.id) _equipes.push({ nome: 'Equipe Técnica', descricao: '', cor: '#0284c7', ordem: 9, ...eqTec, membros: [] });
      } catch (e) { console.error('[EQUIPES] Erro ao criar Equipe Técnica:', e); }
    }
    if (_equipes.length > 0 && !_equipes.some(eq => ['férias', 'ferias'].includes(String(eq.nome || '').trim().toLowerCase()))) {
      try {
        const eqFer = await _eq_post('/equipes', { nome: 'Férias', descricao: '', cor: '#8b5cf6', ordem: 10 });
        if (eqFer && eqFer.id) _equipes.push({ nome: 'Férias', descricao: '', cor: '#8b5cf6', ordem: 10, ...eqFer, membros: [] });
      } catch (e) { console.error('[EQUIPES] Erro ao criar quadro Férias:', e); }
    }
    _equipes.forEach(eq => {
      if (orderMap[eq.nome]) {
        eq.ordem = orderMap[eq.nome];
      }
    });
    _equipes.sort((a, b) => a.ordem - b.ordem);
    // Ocultar colaboradores do departamento Limpeza da tela de Equipes
    const _isLimpeza = m => {
      const dept = (m.departamento || '').toLowerCase();
      const cargo = (m.cargo || '').toLowerCase();
      return dept.includes('limpeza') || cargo.includes('limpeza');
    };
    _semEquipe = _semEquipe.filter(m => !_isLimpeza(m));
    _equipes.forEach(eq => {
      if (eq.membros) eq.membros = eq.membros.filter(m => !_isLimpeza(m));
    });
    if (_equipes.length === 0) {
      const defaults = [
        { nome: 'Equipe Padrão', descricao: '', cor: '#2563eb', ordem: 1 },
        { nome: 'Equipe folga 2d semana', descricao: '', cor: '#0ea5e9', ordem: 2 },
        { nome: 'Ajudante pátio', descricao: '', cor: '#10b981', ordem: 3 },
        { nome: 'Líderes', descricao: '', cor: '#64748b', ordem: 4 },
        { nome: 'Equipe Noturna', descricao: '', cor: '#4f46e5', ordem: 5 },
        { nome: 'Ajudantes noturnos 12x36', descricao: '', cor: '#14b8a6', ordem: 6 },
        { nome: 'Equipe Intermitente', descricao: '', cor: '#f59e0b', ordem: 7 },
        { nome: 'Equipe Reserva', descricao: '', cor: '#db2777', ordem: 8 },
        { nome: 'Equipe Técnica', descricao: '', cor: '#0284c7', ordem: 9 },
        { nome: 'Férias', descricao: '', cor: '#8b5cf6', ordem: 10 }
      ];
      for (const d of defaults) {
        const eq = await _eq_post('/equipes', d);
        if (eq.id) _equipes.push({ ...d, ...eq, membros: [] });
      }
    }
  } catch(e) {
    console.error('[EQUIPES]', e);
    _equipes = JSON.parse(JSON.stringify(COLUNAS_DEFAULT));
    _semEquipe = [];
  }
  
  const sidebar = document.getElementById('equipes-sidebar');
  const board = document.getElementById('equipes-board');
  const sidebarScroll = sidebar ? sidebar.scrollTop : 0;
  const boardScroll = board ? board.scrollTop : 0;

  _renderFora(); // popula sidebar

  const newSidebar = document.getElementById('equipes-sidebar');
  if (newSidebar) newSidebar.scrollTop = sidebarScroll;

  if (board) {
    board.innerHTML = _renderBoard();
    board.scrollTop = boardScroll;
  }
};

function _renderAll(el) {
  el.innerHTML = `
  <style>
    #equipes-wrapper { display:flex; flex-direction:column; height:100%; font-family:'Inter',sans-serif; }
    #equipes-header { display:flex; align-items:center; gap:.75rem; flex-wrap:wrap; padding:.25rem 0 .25rem; flex-shrink:0; }
    #equipes-header h2 { margin:0; font-size:1.4rem; font-weight:800; color:#0f172a; display:flex; align-items:center; gap:8px; }
    #equipes-search { flex:1; min-width:200px; max-width:300px; height:38px; border:1.5px solid #e2e8f0; border-radius:8px; padding:0 .75rem 0 2.2rem; font-size:.88rem; background:#f8fafc url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='%2394a3b8' viewBox='0 0 256 256'%3E%3Cpath d='M229.66,218.34l-50.07-50.07a88.19,88.19,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.31ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z'/%3E%3C/svg%3E") .6rem center no-repeat; }
    #equipes-search:focus { outline:none; border-color:#6366f1; }
    .eq-btn-primary { height:38px; padding:0 1.1rem; background:#0f172a; color:#fff; border:none; border-radius:8px; font-weight:700; font-size:.85rem; cursor:pointer; display:flex; align-items:center; gap:6px; transition:background .15s; }
    .eq-btn-primary:hover { background:#1e293b; }
    .eq-btn-sec { height:38px; padding:0 1.1rem; background:#fff; color:#334155; border:1.5px solid #e2e8f0; border-radius:8px; font-weight:600; font-size:.85rem; cursor:pointer; display:flex; align-items:center; gap:6px; transition:border-color .15s; }
    .eq-btn-sec:hover { border-color:#94a3b8; }
    #equipes-board { display:flex; gap:.5rem; overflow-y:auto; overflow-x:hidden; flex-wrap:wrap; padding-bottom:1rem; flex:1; min-height:0; align-items:flex-start; align-content:flex-start; }
    #equipes-main { display:flex; flex:1; gap:.5rem; min-height:0; overflow:hidden; }
    #equipes-sidebar { display:flex; flex-direction:column; gap:.5rem; flex-shrink:0; overflow-y:auto; }
    #equipes-cols { display:flex; gap:.5rem; overflow-y:auto; overflow-x:hidden; flex-wrap:wrap; flex:1; min-height:0; align-items:flex-start; align-content:flex-start; }
    #equipes-board::-webkit-scrollbar { width:6px; }
    #equipes-board::-webkit-scrollbar-thumb { background:#cbd5e1; border-radius:3px; }
    .eq-col { width:200px; min-width:200px; background:#f8fafc; border-radius:14px; border:1.5px solid #e2e8f0; display:flex; flex-direction:column; flex-shrink:0; max-height:calc(100vh - 180px); }
    .eq-col-header { padding:.6rem .8rem; border-radius:12px 12px 0 0; }
    .eq-col-title { font-size:.85rem; font-weight:800; color:#fff; margin:0; display:flex; align-items:center; justify-content:space-between; gap:6px; }
    .eq-col-sub { display:none; }
    .eq-badge { background:rgba(255,255,255,.25); border-radius:10px; padding:1px 8px; font-weight:700; font-size:.72rem; }
    .eq-col-body { padding:.4rem; overflow-y:auto; flex:1; display:flex; flex-direction:column; gap:4px; min-height:80px; }
    .eq-col-body::-webkit-scrollbar { width:4px; }
    .eq-col-body::-webkit-scrollbar-thumb { background:#e2e8f0; border-radius:2px; }
    .eq-col-body.drag-over { background:#eff6ff; border:2px dashed #6366f1; border-radius:8px; }
    .eq-card { background:#fff; border-radius:10px; border:1.5px solid #f1f5f9; padding:.25rem .4rem; box-shadow:0 1px 3px rgba(0,0,0,.06); display:flex; align-items:center; gap:.4rem; cursor:grab; transition:box-shadow .15s, transform .15s, opacity .15s; user-select:none; }
    .eq-card:hover { box-shadow:0 4px 12px rgba(0,0,0,.1); transform:translateY(-1px); }
    .eq-card.dragging { opacity:.4; transform:scale(.97); box-shadow:none; cursor:grabbing; }
    .eq-avatar { width:28px; height:28px; border-radius:50%; object-fit:cover; flex-shrink:0; border:2px solid #e2e8f0; }
    .eq-avatar-placeholder { width:28px; height:28px; border-radius:50%; flex-shrink:0; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:.65rem; color:#fff; }
    .eq-card-info { flex:1; min-width:0; }
    .eq-card-name { font-size:.65rem; font-weight:700; color:#0f172a; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .eq-card-func { font-size:.50rem; font-weight:700; padding:1px 5px; border-radius:8px; display:inline-block; margin-top:0px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100%; }
    .eq-card-escala { font-size:.60rem; color:#94a3b8; margin-top:1px; }
    .eq-status-dot { width:8px; height:8px; border-radius:50%; flex-shrink:0; }
    .eq-empty { text-align:center; padding:1.5rem .5rem; color:#cbd5e1; font-size:.7rem; }
    .eq-col-footer { padding:.5rem; border-top:1px solid #f1f5f9; }
    .eq-add-btn { width:100%; background:transparent; border:1.5px dashed #cbd5e1; border-radius:8px; color:#94a3b8; font-size:.8rem; padding:.5rem; cursor:pointer; transition:all .15s; display:flex; align-items:center; justify-content:center; gap:5px; }
    .eq-add-btn:hover { border-color:#2d9e5f; color:#2d9e5f; background:#f0fdf4; }
    .eq-col-footer.drag-over-zone .eq-add-btn, .eq-col-footer.drag-over-zone { border-color:#2d9e5f!important; background:#f0fdf4!important; color:#2d9e5f!important; }
    .eq-indicator { width:10px; height:10px; border-radius:50%; display:inline-block; margin-right:4px; }
    .eq-card.drag-swap-over { box-shadow:0 0 0 2px #6366f1; }
    .eq-card.drag-add-over  { box-shadow:0 0 0 2px #22c55e; }
    .eq-drag-icon { position:absolute; right:-8px; top:-8px; width:20px; height:20px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:.75rem; pointer-events:none; z-index:10; }
    .eq-drag-icon-swap { background:#6366f1; color:#fff; }
    .eq-drag-icon-add  { background:#22c55e; color:#fff; }
    #eq-tooltip { position:fixed; z-index:99999; background:#1e293b; color:#f8fafc; border-radius:10px; padding:8px 12px; font-size:.75rem; line-height:1.7; pointer-events:none; box-shadow:0 4px 20px rgba(0,0,0,.25); max-width:220px; display:none; }
    #eq-tooltip .eq-tt-row { display:flex; align-items:center; gap:6px; }
    #eq-tooltip .eq-tt-icon { font-size:.9rem; flex-shrink:0; }
  </style>
  <div id="equipes-wrapper">
    <div id="equipes-header">
      <div style="display:flex;flex-direction:column;gap:2px;">
        <h2><i class="ph ph-users-three" style="color:#2d9e5f;font-size:1.6rem;"></i> Equipes</h2>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex:1;min-width:220px;">
        <input id="equipes-data-ref" type="date" value="${(window._dataRefEquipes || new Date()).toISOString().split('T')[0]}" onchange="window._equipesChangeData(this.value)" style="border:1.5px solid #e2e8f0; border-radius:8px; padding:0 .5rem; height:38px; font-size:.85rem; color:#475569; background:#fff;">
        <input id="equipes-search" type="text" placeholder="Buscar colaborador..." oninput="window._equipesSearch(this.value)" style="flex:1;">

      </div>
      <div style="margin-left:auto;display:flex;gap:.5rem;flex-wrap:wrap;display:none;">
        <button class="eq-btn-sec" onclick="window._equipesNovaEquipe()"><i class="ph ph-plus"></i> Criar equipe</button>
        <button class="eq-btn-primary" onclick="window._equipesSalvar()"><i class="ph ph-floppy-disk"></i> Salvar alterações</button>
      </div>
    </div>
    <div id="equipes-main">
      <div id="equipes-sidebar"></div>
      <div id="equipes-board">${_renderBoard()}</div>
    </div>
    <div id="equipes-summary"></div>
  </div>

  <!-- Modal nova equipe -->
  <!-- Modal de Habilidades -->
  <div id="eq-habilidades-modal" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:99999;align-items:center;justify-content:center;">
    <div style="background:#fff;border-radius:12px;padding:1.5rem;width:400px;max-width:90vw;box-shadow:0 10px 25px rgba(0,0,0,.15);display:flex;flex-direction:column;gap:1rem;">
      <h3 style="margin:0;font-size:1.15rem;color:#0f172a;">Habilidades do Colaborador</h3>
      <div id="eq-hab-colab-name" style="font-weight:600;color:#334155;font-size:1.05rem;"></div>
      
      <div id="eq-hab-checkboxes" style="display:flex;flex-direction:column;gap:8px;margin:0.5rem 0;">
        <!-- Preenchido via JS -->
      </div>

      <!-- Div para Thais.Ricci -->
      <div id="eq-hab-thais-area" style="display:none;margin-top:0.5rem;padding-top:1rem;border-top:1px solid #e2e8f0;">
        <label style="display:flex;align-items:center;gap:8px;font-weight:600;color:#ef4444;cursor:pointer;">
          <input type="checkbox" id="eq-hab-destaque-check">
          Destacar com borda vermelha
        </label>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:1rem;">
        <button class="eq-btn-sec" onclick="document.getElementById('eq-habilidades-modal').style.display='none'">Cancelar</button>
        <button class="eq-btn-primary" onclick="window._eqSalvarHabilidades()"><i class="ph ph-floppy-disk"></i> Salvar</button>
      </div>
    </div>
  </div>

  <div id="eq-modal" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:99999;align-items:center;justify-content:center;">
    <div style="background:#fff;border-radius:16px;padding:2rem;width:400px;max-width:95vw;">
      <h3 style="margin:0 0 1.25rem;font-size:1.1rem;font-weight:800;">Nova Equipe</h3>
      <label style="font-size:.8rem;font-weight:600;color:#475569;display:block;margin-bottom:4px;">Nome</label>
      <input id="eq-modal-nome" style="width:100%;border:1.5px solid #e2e8f0;border-radius:8px;padding:.5rem .75rem;font-size:.9rem;box-sizing:border-box;" placeholder="Ex: Equipe 07h">
      <label style="font-size:.8rem;font-weight:600;color:#475569;display:block;margin:1rem 0 4px;">Horário</label>
      <input id="eq-modal-horario" style="width:100%;border:1.5px solid #e2e8f0;border-radius:8px;padding:.5rem .75rem;font-size:.9rem;box-sizing:border-box;" placeholder="Ex: Entra às 07h">
      <label style="font-size:.8rem;font-weight:600;color:#475569;display:block;margin:1rem 0 4px;">Cor</label>
      <input id="eq-modal-cor" type="color" value="#2563eb" style="height:38px;width:80px;border:1.5px solid #e2e8f0;border-radius:8px;cursor:pointer;">
      <div style="display:flex;gap:.75rem;justify-content:flex-end;margin-top:1.5rem;">
        <button class="eq-btn-sec" onclick="document.getElementById('eq-modal').style.display='none'">Cancelar</button>
        <button class="eq-btn-primary" onclick="window._equipesConfirmarNova()"><i class="ph ph-check"></i> Criar</button>
      </div>
    </div>
  </div>
  `;
  // Cria o tooltip global se nao existir
  if (!document.getElementById('eq-tooltip')) {
    const tt = document.createElement('div');
    tt.id = 'eq-tooltip';
    document.body.appendChild(tt);
  }
}

// Store de dados dos membros por id
let _eqCardData = {};

function _isHojeFolga(m) {
  const escalaTipo = (m.escala_tipo || '').trim();
  const hoje = new Date(window._dataRefEquipes || new Date());
  hoje.setHours(0,0,0,0);
  const ds = hoje.getDay(); // 0=Dom, 6=Sab

  // Se nao tiver escala, assumimos o padrao seg-sex
  if (!escalaTipo || escalaTipo === 'null') {
      return ds === 0 || ds === 6;
  }

  if (escalaTipo === 'padrao_seis_dias' || escalaTipo === 'padrao_sab_4h') {
      return ds === 0; // Folga no domingo
  }

  if (escalaTipo === 'padrao_sab_alternado') {
      if (ds === 0) return true; // Domingo sempre folga
      if (ds === 6) {
          if (!m.escala_ciclo_inicio) return false;
          const MS_SEMANA = 7 * 24 * 60 * 60 * 1000;
          const refSab = new Date(m.escala_ciclo_inicio + 'T00:00:00');
          while (refSab.getDay() !== 6) refSab.setDate(refSab.getDate() + 1);
          const semanas = Math.round((hoje - refSab) / MS_SEMANA);
          const trabalhado = ((semanas % 2) + 2) % 2 === 0;
          return !trabalhado; // se trabalhado=false, é folga
      }
      return false; // Seg-Sex trabalha
  }

  if (escalaTipo === 'escala_duas_folgas') {
      let folgas = [];
      try { folgas = JSON.parse(m.escala_folgas || '[]'); } catch(e) {}
      const DIAS_NOME = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
      
      let diasFolgaFixos = folgas.map(f => DIAS_NOME.indexOf(f)).filter(n => n > 0);
      let temDomingoNasFolgas = folgas.some(f => f.toLowerCase() === 'dom');
      
      if (diasFolgaFixos.includes(ds)) return true;
      
      if (ds === 0) {
          if (!temDomingoNasFolgas) return false;
          if (!m.escala_ciclo_inicio) return false;
          const MS_SEMANA = 7 * 24 * 60 * 60 * 1000;
          const refDom = new Date(m.escala_ciclo_inicio + 'T00:00:00');
          while (refDom.getDay() !== 0) refDom.setDate(refDom.getDate() + 1);
          const semanas = Math.round((hoje - refDom) / MS_SEMANA);
          const pos = ((semanas % 3) + 3) % 3; // 0=folga, 1=trab, 2=trab
          return pos === 0;
      }
      return false;
  }

  if (escalaTipo === 'escala_12x36') {
      if (!m.escala_ciclo_inicio) return false;
      const MS_DIA = 24 * 60 * 60 * 1000;
      const ref = new Date(m.escala_ciclo_inicio + 'T00:00:00');
      const diasDif = Math.round((hoje - ref) / MS_DIA);
      return Math.abs(diasDif) % 2 !== 0; // se ímpar, é folga
  }

  return ds === 0 || ds === 6;
}

window._eqShowTooltip = function(ev, membId) {
  const m = _eqCardData[membId];
  const tt = document.getElementById('eq-tooltip');
  if (!tt || !m) return;
  const escala = (m.escala_tipo || '').trim();
  const folgas = (m.escala_folgas || '').trim();
  const horario = m.horario_entrada && m.horario_saida
    ? `${m.horario_entrada} – ${m.horario_saida}`
    : m.horario_entrada ? m.horario_entrada : '';
    
  let habs = [];
  try {
      if (m.habilidades_equipe) habs = typeof m.habilidades_equipe === 'string' ? JSON.parse(m.habilidades_equipe) : m.habilidades_equipe;
  } catch(e) {}
  if (!Array.isArray(habs)) habs = [];

  const fmtDtBrTt = (d) => {
    const s = String(d || '').trim().split('T')[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.split('-').reverse().join('/');
    return s;
  };
  let feriasTxt = '';
  if (m.ferias_programadas_inicio && m.ferias_programadas_fim) {
    feriasTxt = `${fmtDtBrTt(m.ferias_programadas_inicio)} a ${fmtDtBrTt(m.ferias_programadas_fim)}`;
  } else if (m.ferias_fracionadas === 'Sim' && m.ferias_fracionadas_tipo === 'Tirada' && m.ferias_fracionadas_inicio2 && m.ferias_fracionadas_fim2) {
    feriasTxt = `${fmtDtBrTt(m.ferias_fracionadas_inicio2)} a ${fmtDtBrTt(m.ferias_fracionadas_fim2)}`;
  }

  if (!escala && !horario && !folgas && !habs.length && !feriasTxt) return;
  
  let html = '';
  if (feriasTxt) html += `<div class="eq-tt-row"><i class="ph ph-sun-horizon eq-tt-icon" style="color:#d8b4fe;"></i><span>Férias: ${feriasTxt}</span></div>`;
  if (escala) html += `<div class="eq-tt-row"><i class="ph ph-calendar-check eq-tt-icon" style="color:#7dd3fc;"></i><span>${escala}</span></div>`;
  if (folgas) html += `<div class="eq-tt-row"><i class="ph ph-moon eq-tt-icon" style="color:#c4b5fd;"></i><span>Folga: ${folgas}</span></div>`;
  if (horario) html += `<div class="eq-tt-row"><i class="ph ph-clock eq-tt-icon" style="color:#86efac;"></i><span>${horario}</span></div>`;
  if (habs.length) html += `<div class="eq-tt-row"><i class="ph ph-shield-check eq-tt-icon" style="color:#fde047;"></i><span>Habs: ${habs.join(', ')}</span></div>`;
  
  tt.innerHTML = html;
  tt.style.display = 'block';
  const x = Math.min(ev.clientX + 12, window.innerWidth - 240);
  const y = Math.min(ev.clientY + 12, window.innerHeight - 80);
  tt.style.left = x + 'px';
  tt.style.top = y + 'px';
};
window._eqHideTooltip = function() {
  const tt = document.getElementById('eq-tooltip');
  if (tt) tt.style.display = 'none';
};

function _eqAlertas(membros) {
  // Usuário solicitou remoção de alertas de "Sem motorista" / "Excesso"
  return [];
}

window._eqToggleDestaque = async function(e, colabId) {
  // Ignora se estiver arrastando (evita disparar no final do drag) ou clicou no botão excluir
  if (e.target.closest('button') || e.target.closest('.ph-x')) return;
  
  try {
      const res = await _eq_patch(`/colaboradores/${colabId}/destaque`, {});
      if (res.sucesso) {
          // Atualiza localmente nos dados para refletir instantaneamente
          let changed = false;
          _equipes.forEach(eq => {
              const m = eq.membros.find(x => (x.colaborador_id||x.id) === colabId);
              if (m) { m.destaque_equipe = m.destaque_equipe === 1 ? 0 : 1; changed = true; }
          });
          if (!changed) {
              const sem = _semEquipe.find(x => (x.colaborador_id||x.id) === colabId);
              if (sem) sem.destaque_equipe = sem.destaque_equipe === 1 ? 0 : 1;
          }
          const board = document.getElementById('equipes-board');
          if (board) board.innerHTML = _renderBoard(_busca);
          _reRenderFora();
          const { vEq } = _getVirtualData();
          const reservaEq = vEq.find(eq => eq.nome === 'Equipe Reserva');
          const tecnicaEq = vEq.find(eq => eq.nome === 'Equipe Técnica');
          const feriasEq = vEq.find(eq => _ehQuadroFerias(eq));
          const intermitenteEq = vEq.find(eq => eq.nome === 'Equipe Intermitente');
          if (reservaEq) _reRenderColuna(reservaEq.id);
          if (tecnicaEq) _reRenderColuna(tecnicaEq.id);
          if (feriasEq) _reRenderColuna(feriasEq.id);
          if (intermitenteEq) _reRenderColuna(intermitenteEq.id);
      }
  } catch (err) {
      console.error('Erro ao alternar destaque:', err);
  }
};

window._eqHabColabId = null;
window._eqAbrirHabilidades = function(e, colabId) {
    if (e.target.closest('button') || e.target.closest('.ph-x')) return;
    window._eqHabColabId = colabId;
    
    // Buscar o colaborador
    let colab = null;
    _equipes.forEach(eq => {
        const m = eq.membros.find(x => (x.colaborador_id||x.id) === colabId);
        if (m) colab = m;
    });
    if (!colab) colab = _semEquipe.find(x => (x.colaborador_id||x.id) === colabId);
    if (!colab) return;

    document.getElementById('eq-hab-colab-name').textContent = colab.nome_completo || colab.nome || '';
    
    // Regras de Habilidades
    const cargo = (colab.cargo || colab.funcao || '').toLowerCase();
    const cnh = (colab.cnh_categoria || '').toUpperCase();
    
    const isLider = cargo.includes('líder') || cargo.includes('lider');
    const isMotorista = cargo.includes('motorista');
    const cnhCaminhao = ['C', 'D', 'E', 'AC', 'AD', 'AE'].includes(cnh);
    
    let skillsDisponiveis = [];
    if (isLider) {
        skillsDisponiveis = ['Caminhão Carroceria', 'Caminhão Tanque', 'Carretinha Caminhonete', 'Carretinha Utilitário', 'VAC', 'Reparos', 'Montagem', 'Desmontagem', 'Visita técnica'];
    } else if (isMotorista) {
        skillsDisponiveis = ['Carretinha Caminhonete', 'Carretinha Utilitário', 'VAC', 'Reparos', 'Montagem', 'Desmontagem', 'Visita técnica'];
        if (cnhCaminhao) {
            skillsDisponiveis.unshift('Caminhão Tanque');
            skillsDisponiveis.unshift('Caminhão Carroceria');
        }
    } else {
        // Ajudantes
        skillsDisponiveis = ['VAC', 'Reparos', 'Montagem', 'Desmontagem', 'Visita técnica'];
    }

    // Parse habilidades atuais
    let habsAtuais = [];
    try {
        if (colab.habilidades_equipe) habsAtuais = JSON.parse(colab.habilidades_equipe);
    } catch(err) {}
    
    // Migração para manter checkado se já tinha "Carretinha" salvo
    habsAtuais = habsAtuais.map(sk => sk === 'Carretinha' ? 'Carretinha Caminhonete' : sk);

    // Renderizar checkboxes
    const container = document.getElementById('eq-hab-checkboxes');
    container.innerHTML = skillsDisponiveis.map(sk => {
        const checked = habsAtuais.includes(sk) ? 'checked' : '';
        return `
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                <input type="checkbox" class="eq-hab-chk" value="${sk}" ${checked}>
                ${sk}
            </label>
        `;
    }).join('');

    // Checkbox da Thais
    const erpUser = JSON.parse(localStorage.getItem('erp_user') || '{}');
    const isThais = !(typeof window.estaSimulandoUsuarioNormalThais === 'function' && window.estaSimulandoUsuarioNormalThais())
        && (erpUser.username === 'Thais.Ricci' || erpUser.nome === 'Thais.Ricci');
    
    const thaisArea = document.getElementById('eq-hab-thais-area');
    const thaisCheck = document.getElementById('eq-hab-destaque-check');
    if (isThais) {
        thaisArea.style.display = 'block';
        thaisCheck.checked = (colab.destaque_equipe === 1);
    } else {
        thaisArea.style.display = 'none';
        thaisCheck.checked = false;
    }

    document.getElementById('eq-habilidades-modal').style.display = 'flex';
};

window._eqSalvarHabilidades = async function() {
    const colabId = window._eqHabColabId;
    if (!colabId) return;

    const inputs = document.querySelectorAll('.eq-hab-chk');
    const selecionadas = Array.from(inputs).filter(i => i.checked).map(i => i.value);

    const erpUser = JSON.parse(localStorage.getItem('erp_user') || '{}');
    const isThais = !(typeof window.estaSimulandoUsuarioNormalThais === 'function' && window.estaSimulandoUsuarioNormalThais())
        && (erpUser.username === 'Thais.Ricci' || erpUser.nome === 'Thais.Ricci');
    const querDestaque = isThais ? document.getElementById('eq-hab-destaque-check').checked : null;

    try {
        // Salvar habilidades
        const resHab = await _eq_patch(`/colaboradores/${colabId}/habilidades_equipe`, { habilidades: JSON.stringify(selecionadas) });
        
        // Atualizar nos dados locais
        if (resHab.sucesso) {
            let colab = null;
            _equipes.forEach(eq => {
                const m = eq.membros.find(x => (x.colaborador_id||x.id) === colabId);
                if (m) { m.habilidades_equipe = JSON.stringify(selecionadas); colab = m; }
            });
            if (!colab) {
                const sem = _semEquipe.find(x => (x.colaborador_id||x.id) === colabId);
                if (sem) { sem.habilidades_equipe = JSON.stringify(selecionadas); colab = sem; }
            }

            // Se for a Thais e ela mudou o destaque, disparar a requisição de destaque
            if (isThais && colab) {
                const destaqueAtual = (colab.destaque_equipe === 1);
                if (destaqueAtual !== querDestaque) {
                    await _eq_patch(`/colaboradores/${colabId}/destaque`, {});
                    colab.destaque_equipe = querDestaque ? 1 : 0;
                }
            }

            document.getElementById('eq-habilidades-modal').style.display = 'none';
            const board = document.getElementById('equipes-board');
            if (board) board.innerHTML = _renderBoard(_busca);
            _reRenderFora();
            const { vEq } = _getVirtualData();
            const reservaEq = vEq.find(eq => eq.nome === 'Equipe Reserva');
            const tecnicaEq = vEq.find(eq => eq.nome === 'Equipe Técnica');
            const intermitenteEq = vEq.find(eq => eq.nome === 'Equipe Intermitente');
            if (reservaEq) _reRenderColuna(reservaEq.id);
            if (tecnicaEq) _reRenderColuna(tecnicaEq.id);
            if (intermitenteEq) _reRenderColuna(intermitenteEq.id);
        }
    } catch (err) {
        console.error('Erro ao salvar habilidades:', err);
        alert('Erro ao salvar.');
    }
};

function _eqStatus(membros) {
  if (membros.length === 0) return { cor: '#ef4444', label: 'Incompleta' };
  const temMotorista = membros.some(m => m.funcao === 'motorista');
  const temAjudante  = membros.some(m => ['ajudante','reserva'].includes(m.funcao));
  if (temMotorista && temAjudante) return { cor: '#22c55e', label: 'Completa' };
  if (temMotorista || temAjudante) return { cor: '#f59e0b', label: 'Atenção' };
  return { cor: '#ef4444', label: 'Incompleta' };
}

window._equipesChangeData = function(val) {
  window._dataRefEquipes = val ? new Date(val + 'T12:00:00') : new Date();
  const b = document.getElementById('equipes-board');
  if(b) b.innerHTML = _renderBoard();
  _renderFora();
};

function _ehQuadroFerias(eq) {
  const n = String((eq && eq.nome) || '').trim().toLowerCase();
  return n === 'férias' || n === 'ferias';
}

function _parseDataFeriasFront(d) {
  if (!d) return null;
  const s = String(d).trim().split('T')[0].split(' ')[0];
  if (!s) return null;
  if (s.includes('/')) {
    const p = s.split('/');
    if (p.length !== 3) return null;
    const dt = new Date(`${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}T00:00:00`);
    return isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(`${s}T00:00:00`);
  return isNaN(dt.getTime()) ? null : dt;
}

function _estaDeFeriasNaData(m, dRef) {
  const ini1 = _parseDataFeriasFront(m.ferias_programadas_inicio);
  const fim1 = _parseDataFeriasFront(m.ferias_programadas_fim);
  if (ini1 && fim1 && dRef >= ini1 && dRef <= fim1) return true;

  const usaFrac2 = m.ferias_fracionadas === 'Sim' && m.ferias_fracionadas_tipo === 'Tirada';
  const ini2 = usaFrac2 ? _parseDataFeriasFront(m.ferias_fracionadas_inicio2) : null;
  const fim2 = usaFrac2 ? _parseDataFeriasFront(m.ferias_fracionadas_fim2) : null;
  if (ini2 && fim2 && dRef >= ini2 && dRef <= fim2) return true;

  const st = String(m.colab_status || m.status || '').trim().toLowerCase();
  if (st === 'férias' || st === 'ferias') {
    const datasFim = [fim1, fim2].filter(Boolean);
    if (datasFim.length > 0) {
      const ultimoFim = datasFim.sort((a, b) => a - b)[datasFim.length - 1];
      if (dRef > ultimoFim) return false;
    }
    const datasIni = [ini1, ini2].filter(Boolean);
    if (datasIni.length > 0) {
      const menorIni = datasIni.sort((a, b) => a - b)[0];
      if (dRef < menorIni) return false;
    }
    return datasFim.length > 0;
  }
  return false;
}

function _getVirtualData() {
  const dRef = new Date(window._dataRefEquipes || new Date());
  dRef.setHours(0,0,0,0);
  const vEq = JSON.parse(JSON.stringify(_equipes));
  const vSem = JSON.parse(JSON.stringify(_semEquipe));
  const feriasEq = vEq.find(eq => _ehQuadroFerias(eq)) || null;
  const idsEmFerias = new Set();

  if (feriasEq) {
      const permanecemEmFerias = [];
      (feriasEq.membros || []).forEach(m => {
          const cid = Number(m.colaborador_id || m.id);
          if (_estaDeFeriasNaData(m, dRef)) {
              idsEmFerias.add(cid);
              permanecemEmFerias.push({ ...m, equipe_id: feriasEq.id });
          } else {
              vSem.push({ ...m, id: cid, equipe_id: 0 });
          }
      });
      feriasEq.membros = permanecemEmFerias;
  }

  vEq.forEach(eq => {
      if (_ehQuadroFerias(eq)) return;
      const remaining = [];
      (eq.membros || []).forEach(m => {
          const cid = Number(m.colaborador_id || m.id);
          if (_estaDeFeriasNaData(m, dRef)) {
              if (feriasEq) {
                  if (!idsEmFerias.has(cid)) {
                      idsEmFerias.add(cid);
                      feriasEq.membros.push({ ...m, colaborador_id: cid, equipe_id: feriasEq.id });
                  }
              } else {
                  vSem.push(m);
              }
          } else {
              remaining.push(m);
          }
      });
      eq.membros = remaining;
  });

  if (feriasEq) {
      const restamFora = [];
      vSem.forEach(m => {
          const cid = Number(m.colaborador_id || m.id);
          if (_estaDeFeriasNaData(m, dRef)) {
              if (!idsEmFerias.has(cid)) {
                  idsEmFerias.add(cid);
                  feriasEq.membros.push({ ...m, colaborador_id: cid, equipe_id: feriasEq.id });
              }
          } else {
              restamFora.push(m);
          }
      });
      return { vEq, vSem: restamFora };
  }

  return { vEq, vSem };
}

function _renderFora() {
  const { vSem } = _getVirtualData();
  const b = _busca.toLowerCase();
  const lista = b ? vSem.filter(m => (m.nome_completo||'').toLowerCase().includes(b)) : vSem;
  const cards = lista.map(m => _renderCard({ ...m, equipe_id: 0 })).join('');
  const foraHtml = `<div class="eq-col" data-equipe-id="0" style="border:2px dashed #cbd5e1;background:#f8fafc;">
    <div class="eq-col-header" style="background:#64748b;">
      <div class="eq-col-title">
        <div style="display:flex; align-items:center; gap:6px;">
          <span class="eq-indicator" style="background:#94a3b8;border:2px solid rgba(255,255,255,.4);"></span> Fora de Equipe
        </div>
        <span class="eq-badge">${lista.length}</span>
      </div>
    </div>
    <div class="eq-col-body" id="eq-body-0"
      ondragover="event.preventDefault();window._eqDragOver(event,0)"
      ondragleave="window._eqDragLeave(event)"
      ondrop="window._eqDrop(event,0)">
      ${cards || '<div class="eq-empty"><i class="ph ph-check-circle" style="font-size:1.5rem;display:block;margin-bottom:4px;color:#22c55e;"></i>Todos em equipes!</div>'}
    </div>
    <div class="eq-col-footer"
      ondragover="event.preventDefault(); this.classList.add('drag-over-zone');"
      ondragleave="this.classList.remove('drag-over-zone');"
      ondrop="this.classList.remove('drag-over-zone'); window._eqDrop(event,0)"><div style="text-align:center;font-size:.72rem;color:#94a3b8;padding:.25rem;">Arraste para uma equipe</div></div>
  </div>`;
  // Renderiza na sidebar: Fora de Equipe + Equipe Reserva + Equipe Técnica + Férias empilhados
  const sidebar = document.getElementById('equipes-sidebar');
  if (sidebar) {
    const { vEq } = _getVirtualData();
    const reservaEq = vEq.find(e => e.nome === 'Equipe Reserva');
    const tecnicaEq = vEq.find(e => e.nome === 'Equipe Técnica');
    const feriasEq = vEq.find(e => _ehQuadroFerias(e));
    
    let sidebarHtml = foraHtml;
    
    [reservaEq, tecnicaEq, feriasEq].forEach(eq => {
      if (eq) {
        const ehFer = _ehQuadroFerias(eq);
        const membrosEq = _busca ? eq.membros.filter(m => (m.nome_completo||m.nome||'').toLowerCase().includes(_busca.toLowerCase())) : eq.membros;
        const indEq = ehFer ? '#e9d5ff' : _eqStatus(membrosEq).cor;
        const corHeaderEq = ehFer ? '#8b5cf6' : eq.cor;
        const cardsEq = membrosEq.map(m => _renderCard(m)).join('');
        const emptyHtml = ehFer
          ? '<div class="eq-empty"><i class="ph ph-sun-horizon" style="font-size:1.5rem;display:block;margin-bottom:4px;color:#c4b5fd;"></i>Nenhum em férias</div>'
          : '<div class="eq-empty"><i class="ph ph-users" style="font-size:1.5rem;display:block;margin-bottom:4px;"></i>Sem membros</div>';
        const footerHtml = ehFer
          ? `<div class="eq-col-footer"><div style="text-align:center;font-size:.70rem;color:#94a3b8;padding:.25rem;">Movimentação automática</div></div>`
          : `<div class="eq-col-footer"
              ondragover="event.preventDefault(); this.classList.add('drag-over-zone');"
              ondragleave="this.classList.remove('drag-over-zone');"
              ondrop="this.classList.remove('drag-over-zone'); window._eqDrop(event,${eq.id})">
              <button class="eq-add-btn" onclick="window._equipesAdicionarMembro(${eq.id})"><i class="ph ph-plus"></i> Adicionar</button>
            </div>`;
        sidebarHtml += `<div class="eq-col" data-equipe-id="${eq.id}" style="${ehFer ? 'border-color:#ddd6fe;background:#faf5ff;' : ''}">
          <div class="eq-col-header" style="background:${corHeaderEq};">
            <div class="eq-col-title">
              <div style="display:flex; align-items:center; gap:6px;">
                <span class="eq-indicator" style="background:${indEq};border:2px solid rgba(255,255,255,.5);"></span> ${eq.nome}
              </div>
              <span class="eq-badge">${membrosEq.length}</span>
            </div>
          </div>
          <div class="eq-col-body" id="eq-body-${eq.id}"
            ondragover="event.preventDefault();window._eqDragOver(event,${eq.id})"
            ondragleave="window._eqDragLeave(event)"
            ondrop="window._eqDrop(event,${eq.id})">
            ${cardsEq || emptyHtml}
          </div>
          ${footerHtml}
        </div>`;
      }
    });

    sidebar.innerHTML = sidebarHtml;
  }
}

function _renderBoard(busca) {
  const { vEq } = _getVirtualData();
  const b = (busca || _busca || '').toLowerCase();
  // Summary bar
  const totalEquipes = vEq.length;
  const incompletas = vEq.filter(e => _eqStatus(e.membros).label !== 'Completa').length;
  const totalMembros = vEq.reduce((acc, e) => acc + e.membros.length, 0);

  const summaryEl = document.getElementById('equipes-summary');
  if (summaryEl) {
    summaryEl.style.cssText = 'display:none;';
    summaryEl.innerHTML = '';
  }

  const renderSingleCol = (eq) => {
    const membros = b ? eq.membros.filter(m => (m.nome_completo||m.nome||'').toLowerCase().includes(b)) : eq.membros;
    const { cor: indicadorCor } = _eqStatus(membros);
    const alertas = _eqAlertas(membros);
    const alertasHtml = alertas.map(a =>
      `<div style="padding:3px 8px;font-size:.68rem;font-weight:700;background:${a.tipo==='erro'?'#fee2e2':'#fef3c7'};color:${a.tipo==='erro'?'#991b1b':'#92400e'};display:flex;align-items:center;gap:4px;">
        <i class="ph ph-${a.tipo==='erro'?'x-circle':'warning'}"></i>${a.msg}
      </div>`
    ).join('');

    const emPares = ['Equipe Padrão', 'Equipe folga 2d semana', 'Equipe Noturna'].includes(eq.nome);
    const isEquipePadrao = eq.nome === 'Equipe Padrão';
    const colWidth = isEquipePadrao ? 'width: 680px; min-width: 680px;' : (emPares ? 'width: 340px; min-width: 340px;' : '');

    return `<div class="eq-col" data-equipe-id="${eq.id}" style="${colWidth}">
      <div class="eq-col-header" style="background:${eq.cor};">
        <div class="eq-col-title">
          <div style="display:flex; align-items:center; gap:6px;">
            <span class="eq-indicator" style="background:${indicadorCor};border:2px solid rgba(255,255,255,.5);"></span> ${eq.nome}
          </div>
          <span class="eq-badge">${membros.length}</span>
        </div>
      </div>
      ${alertasHtml}
      <div class="eq-col-body" id="eq-body-${eq.id}"
        ondragover="event.preventDefault();window._eqDragOver(event,${eq.id})"
        ondragleave="window._eqDragLeave(event)"
        ondrop="window._eqDrop(event,${eq.id})"
        style="${isEquipePadrao ? `flex-direction:row; flex-wrap:wrap; align-content:flex-start; column-gap:8px; background: linear-gradient(to right, transparent calc(50% - 1px), ${eq.cor} calc(50% - 1px), ${eq.cor} calc(50% + 1px), transparent calc(50% + 1px));` : ''}">
        ${emPares ? _renderParesHtml(membros, b, isEquipePadrao) : (membros.length ? membros.map(m => _renderCard(m)).join('') : '<div class="eq-empty"><i class="ph ph-users" style="font-size:1.5rem;display:block;margin-bottom:4px;"></i>Sem membros</div>')}
      </div>
      <div class="eq-col-footer"
        ondragover="event.preventDefault(); this.classList.add('drag-over-zone');"
        ondragleave="this.classList.remove('drag-over-zone');"
        ondrop="this.classList.remove('drag-over-zone'); window._eqDrop(event,${eq.id})">
        <button class="eq-add-btn" onclick="window._equipesAdicionarMembro(${eq.id})">
          <i class="ph ph-plus"></i> Adicionar
        </button>
      </div>
    </div>`;
  };

  const intermitenteEq = vEq.find(e => e.nome === 'Equipe Intermitente');

  return vEq.filter(eq => eq.nome !== 'Equipe Reserva' && eq.nome !== 'Equipe Técnica' && !_ehQuadroFerias(eq) && eq.nome !== 'Equipe Intermitente').map(eq => {
    if (eq.nome === 'Ajudantes noturnos 12x36' && intermitenteEq) {
      return `<div style="display:flex;flex-direction:column;gap:.5rem;flex-shrink:0;">
        ${renderSingleCol(eq)}
        ${renderSingleCol(intermitenteEq)}
      </div>`;
    }
    return renderSingleCol(eq);
  }).join('');
}

const FUNC_STYLE = {
  motorista:    { bg: '#dbeafe', color: '#1d4ed8', label: 'Motorista' },
  ajudante:     { bg: '#f1f5f9', color: '#475569', label: 'Ajudante' },
  reserva:      { bg: '#fce7f3', color: '#be185d', label: 'Reserva' },
  intermitente: { bg: '#ffedd5', color: '#c2410c', label: 'Intermitente' },
  lider:        { bg: '#fef3c7', color: '#92400e', label: 'Líder' },
};

const STATUS_COR = { ativo: '#22c55e', folga: '#94a3b8', ferias: '#8b5cf6', afastado: '#f59e0b', experiencia: '#22c55e' };

function _renderCard(m) {
  const fs = FUNC_STYLE[m.funcao] || FUNC_STYLE.ajudante;
  let st = (m.colab_status || m.status || '').toLowerCase();
  if (st === 'férias') st = 'ferias';

  const parseData = (d) => {
    if (!d) return null;
    const s = String(d).split('T')[0];
    if (s.includes('/')) {
      const p = s.split('/');
      return new Date(`${p[2]}-${p[1]}-${p[0]}T00:00:00`);
    }
    return new Date(`${s}T00:00:00`);
  };
  const hoje = new Date(window._dataRefEquipes || new Date());
  hoje.setHours(0,0,0,0);

  const ini1 = parseData(m.ferias_programadas_inicio);
  const fim1 = parseData(m.ferias_programadas_fim);
  const emFerias1 = !!(ini1 && fim1 && hoje >= ini1 && hoje <= fim1);

  const usaFrac2 = m.ferias_fracionadas === 'Sim' && m.ferias_fracionadas_tipo === 'Tirada';
  const ini2 = usaFrac2 ? parseData(m.ferias_fracionadas_inicio2) : null;
  const fim2 = usaFrac2 ? parseData(m.ferias_fracionadas_fim2) : null;
  const emFerias2 = !!(ini2 && fim2 && hoje >= ini2 && hoje <= fim2);

  if (emFerias1 || emFerias2) {
    st = 'ferias';
  } else if (st === 'ferias') {
    // Se não está dentro de nenhum período de férias ativo na data de referência, volta para ativo
    st = 'ativo';
  }
  const isAfastado = st === 'afastado';
  const isFerias = st === 'ferias' || st === 'férias';
  const isLaranja = isAfastado || isFerias; // Mantemos o nome para a lógica de experiencia abaixo
  const nomeRaw = m.nome_completo || m.nome || '?';
  // Experiencia: admitido ha menos de 90 dias OU tipo_contrato contem "experi"
  const isContratoExp = (m.tipo_contrato || '').toLowerCase().includes('experi');
  let isAdmissaoExp = false;
  if (m.data_admissao) {
    const admDate = new Date(m.data_admissao + 'T00:00:00');
    const diffDias = (new Date() - admDate) / (1000 * 60 * 60 * 24);
    if (diffDias >= 0 && diffDias <= 90) isAdmissaoExp = true;
  }
  const emExp = st === 'experiencia' || isContratoExp || isAdmissaoExp;
  if (emExp && !isLaranja) st = 'experiencia';
  const sc = STATUS_COR[st] || '#22c55e';
  const nome = nomeRaw.replace(/\s*\(Experi[^)]*\)/i,'').replace(/\s*\(E\)/i,'').trim();
  const iniciais = nome.split(' ').slice(0,2).map(p => p[0]).join('').toUpperCase();
  const avatarBg = ['#6366f1','#8b5cf6','#ec4899','#14b8a6','#f97316','#84cc16'][(m.colaborador_id||m.id) % 6];
  
  const eqDoCard = _equipes.find(e => Number(e.id) === Number(m.equipe_id)) || null;
  const noQuadroFerias = _ehQuadroFerias(eqDoCard);
  const isHojeFolga = !isFerias && !noQuadroFerias && _isHojeFolga(m);
  let borderStyle = '';
  let avatarBorder = '';
  if (isFerias || noQuadroFerias) {
      borderStyle = 'border-color:#a855f7;background:#faf5ff;';
      avatarBorder = 'border-color:#9333ea;border-width:2px;';
  } else if (isAfastado) {
      borderStyle = 'border-color:#f59e0b;background:#fffbeb;';
      avatarBorder = 'border-color:#d97706;border-width:2px;';
  } else if (isHojeFolga) {
      borderStyle = 'border-color:#cbd5e1;background:#f3f4f6;border-style:dashed;opacity:0.8;';
      avatarBorder = 'border-color:#94a3b8;border-width:2px;filter:grayscale(100%);';
  } else if (emExp) {
      borderStyle = '';
      avatarBorder = '';
  }
  
  const erpUserEq = JSON.parse(localStorage.getItem('erp_user') || '{}');
  const isThaisEq = !(typeof window.estaSimulandoUsuarioNormalThais === 'function' && window.estaSimulandoUsuarioNormalThais())
      && (erpUserEq.username === 'Thais.Ricci' || erpUserEq.nome === 'Thais.Ricci');
  if (m.destaque_equipe === 1 && isThaisEq) {
      borderStyle += 'border-color:#ef4444;border-width:2px;border-style:solid;';
  }
  
  const isMotorista = (m.cargo || '').toLowerCase().includes('motorista');
  let baseCargo = m.cargo || (m.funcao === 'motorista' ? 'Motorista' : 'Ajudante');
  baseCargo = baseCargo.replace(/Motorista/i, 'Mot.').replace(/Ajudante/i, 'Aj.');
  const labelText = `${baseCargo}${isMotorista && m.cnh_categoria && !baseCargo.includes('(') ? ` (${m.cnh_categoria})` : ''}`;
  const badgeBg = isMotorista ? '#dbeafe' : '#f1f5f9';
  const badgeColor = isMotorista ? '#1d4ed8' : '#475569';
  const expTag = emExp ? `<span class="eq-card-func" style="background:#ffedd5;color:#c2410c;flex-shrink:1;min-width:0;">EXPERIÊNCIA</span>` : '';

  const avatarHtml = _eq_fotoSrc(m)
    ? `<img class="eq-avatar" src="${_eq_fotoSrc(m)}" alt="${nome}" style="${avatarBorder}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
       <div class="eq-avatar-placeholder" style="background:${avatarBg};display:none;">${iniciais}</div>`
    : `<div class="eq-avatar-placeholder" style="background:${avatarBg};${avatarBorder}">${iniciais}</div>`;
  // Guarda dados para tooltip
  _eqCardData[m.colaborador_id||m.id] = m;
  return `
  <div class="eq-card" data-membro-id="${m.colaborador_id||m.id}" data-equipe-id="${m.equipe_id}"
    draggable="true"
    ondragstart="window._eqDragStart(event,${m.colaborador_id||m.id},${m.equipe_id})"
    ondragend="window._eqDragEnd(event)"
    ondrop="window._eqCardDrop(event,${m.colaborador_id||m.id},${m.equipe_id})"
    ondragover="window._eqCardDragOver(event,this,true)"
    ondragleave="window._eqCardDragLeave(event,this)"
    onmouseenter="window._eqShowTooltip(event,${m.colaborador_id||m.id})"
    onmouseleave="window._eqHideTooltip()"
    onclick="window._eqAbrirHabilidades(event, ${m.colaborador_id||m.id})"
    style="position:relative;${borderStyle}">
    ${avatarHtml}
    <div class="eq-card-info">
      <div class="eq-card-name" style="${isHojeFolga ? 'color:#64748b;' : ''}">${nome}</div>
      <div style="display:flex;align-items:center;flex-wrap:nowrap;gap:4px;width:100%;overflow:hidden;">
        <span class="eq-card-func" style="background:${isHojeFolga ? '#e2e8f0' : badgeBg};color:${isHojeFolga ? '#64748b' : badgeColor};flex-shrink:0;max-width:75%;min-width:0;">${labelText}</span>
        ${expTag}
      </div>
      ${m.escala ? `<div class="eq-card-escala" style="${isHojeFolga ? 'color:#94a3b8;' : ''}">${isHojeFolga ? '<i class="ph ph-moon"></i> Em Folga' : m.escala}</div>` : ''}
    </div>
    <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
      <div class="eq-status-dot" title="${st||'ativo'}" style="background:${sc};"></div>
      ${(Number(m.equipe_id) > 0 && !noQuadroFerias) ? `<button onclick="event.stopPropagation();window._eqRemoverMembro(${m.colaborador_id||m.id},${m.equipe_id})" style="background:none;border:none;cursor:pointer;color:#cbd5e1;font-size:.75rem;padding:0;" title="Remover">×</button>` : ''}
    </div>
  </div>`;
}


// ── Handlers ──────────────────────────────────────────────────────────────────
window._equipesSearch = function(val) {
  _busca = val;
  const board = document.getElementById('equipes-board');
  if (board) board.innerHTML = _renderBoard(val);
  
  _reRenderFora();
  const { vEq } = _getVirtualData();
  const reservaEq = vEq.find(e => e.nome === 'Equipe Reserva');
  const tecnicaEq = vEq.find(e => e.nome === 'Equipe Técnica');
  const feriasEq = vEq.find(e => _ehQuadroFerias(e));
  const intermitenteEq = vEq.find(e => e.nome === 'Equipe Intermitente');
  if (reservaEq) _reRenderColuna(reservaEq.id);
  if (tecnicaEq) _reRenderColuna(tecnicaEq.id);
  if (feriasEq) _reRenderColuna(feriasEq.id);
  if (intermitenteEq) _reRenderColuna(intermitenteEq.id);
};

window._equipesNovaEquipe = function() {
  const m = document.getElementById('eq-modal');
  if (m) m.style.display = 'flex';
};

window._equipesConfirmarNova = async function() {
  const nome = document.getElementById('eq-modal-nome').value.trim();
  const horario = document.getElementById('eq-modal-horario').value.trim();
  const cor = document.getElementById('eq-modal-cor').value;
  if (!nome) { alert('Informe o nome da equipe'); return; }
  try {
    const eq = await _eq_post('/equipes', { nome, horario: horario || 'Variável', cor, ordem: _equipes.length + 1 });
    _equipes.push({ ...eq, membros: [] });
    document.getElementById('eq-modal').style.display = 'none';
    const board = document.getElementById('equipes-board');
    if (board) board.innerHTML = _renderBoard();
  } catch(e) { alert('Erro ao criar equipe: ' + e.message); }
};

window._equipesSalvar = function() {
  if (typeof window.showToast === 'function') window.showToast('Alterações salvas!', 'success');
  else alert('Alterações salvas!');
};

// ── Drag & Drop handlers ──────────────────────────────────────────────────────
window._eqDragStart = function(ev, membroId, equipeId) {
  _drag.membroId = membroId;
  _drag.origemEquipeId = equipeId;
  ev.dataTransfer.effectAllowed = 'move';
  ev.dataTransfer.setData('text/plain', membroId);
  // Marca o card como sendo arrastado (via timeout p/ browser renderizar antes)
  setTimeout(() => {
    const el = document.querySelector(`[data-membro-id="${membroId}"]`);
    if (el) el.classList.add('dragging');
  }, 0);
};

window._eqDragEnd = function(ev) {
  document.querySelectorAll('.eq-card.dragging').forEach(el => el.classList.remove('dragging'));
  document.querySelectorAll('.eq-col-body.drag-over').forEach(el => el.classList.remove('drag-over'));
  document.querySelectorAll('.eq-card.drag-swap-over').forEach(el => el.classList.remove('drag-swap-over'));
  document.querySelectorAll('.eq-card.drag-add-over').forEach(el => el.classList.remove('drag-add-over'));
  document.querySelectorAll('.eq-drag-icon').forEach(el => el.remove());
};

window._eqCardDragOver = function(ev, el, isOccupied) {
  ev.preventDefault();
  ev.stopPropagation();
  if (!_drag.membroId || el.dataset.membroId == _drag.membroId) return;
  document.querySelectorAll('.eq-card.drag-swap-over,.eq-card.drag-add-over').forEach(x => { x.classList.remove('drag-swap-over','drag-add-over'); });
  document.querySelectorAll('.eq-drag-icon').forEach(x => x.remove());
  if (isOccupied) {
    el.classList.add('drag-swap-over');
    const icon = document.createElement('div');
    icon.className = 'eq-drag-icon eq-drag-icon-swap';
    icon.textContent = '\u21c4';
    el.appendChild(icon);
  } else {
    el.classList.add('drag-add-over');
    const icon = document.createElement('div');
    icon.className = 'eq-drag-icon eq-drag-icon-add';
    icon.textContent = '+';
    el.appendChild(icon);
  }
};

window._eqCardDragLeave = function(ev, el) {
  if (el && !el.contains(ev.relatedTarget)) {
    el.classList.remove('drag-swap-over','drag-add-over');
    el.querySelectorAll('.eq-drag-icon').forEach(x => x.remove());
  }
};

window._eqDragOver = function(ev, equipeId) {
  ev.preventDefault();
  ev.dataTransfer.dropEffect = 'move';
  const body = document.getElementById(`eq-body-${equipeId}`);
  if (body && !body.classList.contains('drag-over')) {
    document.querySelectorAll('.eq-col-body.drag-over').forEach(el => el.classList.remove('drag-over'));
    body.classList.add('drag-over');
  }
};

window._eqDragLeave = function(ev) {
  // Só remove se o mouse saiu para fora da coluna (não para um filho)
  if (ev.currentTarget && !ev.currentTarget.contains(ev.relatedTarget)) {
    ev.currentTarget.classList.remove('drag-over');
  }
};
window._eqCardDrop = async function(event, alvoId, alvoEquipeId) {
  event.stopPropagation();
  event.preventDefault();
  const { membroId, origemEquipeId } = _drag;
  if (!membroId || membroId === alvoId) return;

  try {
    if (origemEquipeId === alvoEquipeId && origemEquipeId !== 0) {
      const eq = _equipes.find(e => e.id === alvoEquipeId);
      const m1 = eq.membros.find(m => (m.colaborador_id||m.id) === membroId);
      const m2 = eq.membros.find(m => (m.colaborador_id||m.id) === alvoId);
      
      const isMot1 = m1.funcao === 'motorista' || (m1.cargo||'').toLowerCase().includes('motorista');
      const isMot2 = m2.funcao === 'motorista' || (m2.cargo||'').toLowerCase().includes('motorista');
      
      const o1 = m1._renderedOrdem !== undefined ? m1._renderedOrdem : (m1.ordem || 0);
      const o2 = m2._renderedOrdem !== undefined ? m2._renderedOrdem : (m2.ordem || 0);

      if (typeof window.showToast === 'function') window.showToast('Trocando posições...', 'info');

      if ((isMot1 && isMot2) || (!isMot1 && !isMot2)) {
         if (o1 === o2) {
             const idx1 = eq.membros.indexOf(m1);
             const idx2 = eq.membros.indexOf(m2);
             eq.membros[idx1] = m2;
             eq.membros[idx2] = m1;
             eq.membros.forEach((m, i) => { m.ordem = i; });
         } else {
             m1.ordem = o2;
             m2.ordem = o1;
             eq.membros.forEach(m => {
                 if (m !== m1 && m !== m2) m.ordem = m._renderedOrdem !== undefined ? m._renderedOrdem : (m.ordem || 0);
             });
         }
      } else {
         const tempF = m1.funcao; m1.funcao = m2.funcao; m2.funcao = tempF;
         m1.ordem = o2; m2.ordem = o1;
         eq.membros.forEach(m => {
             if (m !== m1 && m !== m2) m.ordem = m._renderedOrdem !== undefined ? m._renderedOrdem : (m.ordem || 0);
         });
      }
      const payload = eq.membros.map(x => ({ colaborador_id: x.colaborador_id||x.id, funcao: x.funcao, ordem: x.ordem }));
      await _eq_patch('/equipes/reordenar', { equipe_id: alvoEquipeId, membros_ids: payload });
      await window.initEquipes(false);
    } else {
      if (typeof window.showToast === 'function') window.showToast('Trocando posições...', 'info');
      await _eq_patch('/equipes/trocar', { membro_id: membroId, alvo_id: alvoId });
      await window.initEquipes(false);
    }
  } catch(e) {
    alert('Erro ao trocar: ' + e.message);
  }
};

window._eqEmptySlotDrop = async function(event, equipeId, funcao, ordem) {
  event.stopPropagation();
  event.preventDefault();
  const { membroId, origemEquipeId } = _drag;
  if (!membroId) return;

  try {
    if (origemEquipeId === equipeId && origemEquipeId !== 0) {
      const eq = _equipes.find(e => e.id === equipeId);
      const m = eq.membros.find(x => (x.colaborador_id||x.id) === membroId);
      if (m) {
        m.ordem = ordem;
        m.funcao = funcao;
        const payload = eq.membros.map(x => ({ 
            colaborador_id: x.colaborador_id||x.id, 
            funcao: x.funcao, 
            ordem: x === m ? ordem : (x._renderedOrdem !== undefined ? x._renderedOrdem : (x.ordem||0)) 
        }));
        if (typeof window.showToast === 'function') window.showToast('Reposicionando...', 'info');
        await _eq_patch('/equipes/reordenar', { equipe_id: equipeId, membros_ids: payload });
        await window.initEquipes(false);
      }
    } else {
      if (typeof window.showToast === 'function') window.showToast('Adicionando na posição...', 'info');
      await _eq_patch('/equipes/mover', { colaborador_id: membroId, equipe_origem_id: origemEquipeId, equipe_destino_id: equipeId, funcao, ordem });
      await window.initEquipes(false);
    }
  } catch(e) {
    alert('Erro: ' + e.message);
  }
};

window._eqDrop = async function(ev, equipeDestinoId) {
  ev.preventDefault();
  const body = document.getElementById(`eq-body-${equipeDestinoId}`);
  if (body) body.classList.remove('drag-over');

  const { membroId, origemEquipeId } = _drag;
  if (!membroId) return;
  if (equipeDestinoId === origemEquipeId) return;

  // Função helper para congelar os espaços atuais
  const getLockedPayload = (equipe, ignoreId = null) => {
      return equipe.membros
          .filter(x => (x.colaborador_id||x.id) !== ignoreId)
          .map(x => ({
              colaborador_id: x.colaborador_id||x.id,
              funcao: x.funcao,
              ordem: x._renderedOrdem !== undefined ? x._renderedOrdem : (x.ordem||0)
          }));
  };

  // ── Soltar em "Fora de Equipe" (id=0) → remover da equipe ──
  if (equipeDestinoId === 0) {
    const origem = _equipes.find(e => e.id === origemEquipeId);
    if (!origem) return;
    const idx = origem.membros.findIndex(m => (m.colaborador_id||m.id) === membroId);
    if (idx === -1) return;
    
    const payload = getLockedPayload(origem, membroId);
    if (payload.length > 0) await _eq_patch('/equipes/reordenar', { equipe_id: origemEquipeId, membros_ids: payload });

    const [membro] = origem.membros.splice(idx, 1);
    _semEquipe.push({ ...membro, id: membro.colaborador_id||membro.id });
    _reRenderFora();
    _reRenderColuna(origemEquipeId);
    try {
      await _eq_del(`/equipes/${origemEquipeId}/membros/${membro.colaborador_id||membro.id}`);
      if (typeof window.showToast === 'function') window.showToast(`${membro.nome_completo||membro.nome} movido para Fora de Equipe`, 'success');
      if (typeof window.atualizarBarraPendenciasUnificada === 'function') window.atualizarBarraPendenciasUnificada(true);
    } catch(e) { console.error('[EQUIPES] Erro ao remover:', e); }
    _drag = { membroId: null, origemEquipeId: null };
    return;
  }

  // ── Soltar em equipe vindo de "Fora de Equipe" (id=0) → adicionar à equipe ──
  if (origemEquipeId === 0) {
    const destino = _equipes.find(e => e.id === equipeDestinoId);
    if (!destino) return;
    const idx = _semEquipe.findIndex(m => m.id === membroId);
    if (idx === -1) return;
    const [colab] = _semEquipe.splice(idx, 1);
    
    let maxO = -1;
    destino.membros.forEach(m => {
        const mPos = m._renderedOrdem !== undefined ? m._renderedOrdem : (m.ordem||0);
        if(mPos > maxO) maxO = mPos;
    });
    const novoMembro = { ...colab, colaborador_id: colab.id, funcao: 'ajudante', escala: '', equipe_id: equipeDestinoId, ordem: maxO + 1 };
    
    destino.membros.push(novoMembro);
    _reRenderFora();
    _reRenderColuna(equipeDestinoId);
    try {
      await _eq_patch('/equipes/mover', { colaborador_id: colab.id, equipe_origem_id: origemEquipeId, equipe_destino_id: equipeDestinoId, funcao: 'ajudante', ordem: maxO + 1 });
      if (typeof window.showToast === 'function') window.showToast(`${colab.nome_completo} adicionado a ${destino.nome}`, 'success');
      await window.initEquipes(false);
      if (typeof window.atualizarBarraPendenciasUnificada === 'function') window.atualizarBarraPendenciasUnificada(true);
    } catch(e) { console.error('[EQUIPES] Erro ao adicionar:', e); }
    _drag = { membroId: null, origemEquipeId: null };
    return;
  }

  // ── Mover entre equipes ──
  const origem = _equipes.find(e => e.id === origemEquipeId);
  const destino = _equipes.find(e => e.id === equipeDestinoId);
  if (!origem || !destino) return;
  const idx = origem.membros.findIndex(m => (m.colaborador_id||m.id) === membroId);
  if (idx === -1) return;

  const payloadOrigem = getLockedPayload(origem, membroId);
  if (payloadOrigem.length > 0) await _eq_patch('/equipes/reordenar', { equipe_id: origemEquipeId, membros_ids: payloadOrigem });

  const [membro] = origem.membros.splice(idx, 1);
  membro.equipe_id = equipeDestinoId;
  
  let maxO = -1;
  destino.membros.forEach(m => {
      const mPos = m._renderedOrdem !== undefined ? m._renderedOrdem : (m.ordem||0);
      if(mPos > maxO) maxO = mPos;
  });
  membro.ordem = maxO + 1;
  
  destino.membros.push(membro);
  _reRenderColuna(origemEquipeId);
  _reRenderColuna(equipeDestinoId);
  try {
    await _eq_patch('/equipes/mover', { colaborador_id: membro.colaborador_id||membro.id, equipe_origem_id: origemEquipeId, equipe_destino_id: equipeDestinoId, funcao: membro.funcao, ordem: maxO + 1 });
    if (typeof window.showToast === 'function') window.showToast(`${membro.nome_completo||membro.nome} movido para ${destino.nome}`, 'success');
    await window.initEquipes(false);
  } catch(e) {
    destino.membros.splice(destino.membros.findIndex(m => (m.colaborador_id||m.id) === membroId), 1);
    membro.equipe_id = origemEquipeId;
    origem.membros.push(membro);
    _reRenderColuna(origemEquipeId);
    _reRenderColuna(equipeDestinoId);
  }
  _drag = { membroId: null, origemEquipeId: null };
};

function _reRenderColuna(equipeId) {
  if (equipeId === 0) { _reRenderFora(); return; }
  const { vEq } = _getVirtualData();
  const eq = vEq.find(e => e.id === equipeId);
  if (!eq) return;
  const ehFerCol = _ehQuadroFerias(eq);
  const { cor: indicadorCor } = ehFerCol ? { cor: '#e9d5ff' } : _eqStatus(eq.membros);
  const b = _busca.toLowerCase();
  const membros = b ? eq.membros.filter(m => (m.nome_completo||m.nome||'').toLowerCase().includes(b)) : eq.membros;
  const badge = document.querySelector(`[data-equipe-id="${equipeId}"] .eq-badge`);
  if (badge) badge.textContent = membros.length;
  const indicator = document.querySelector(`[data-equipe-id="${equipeId}"] .eq-indicator`);
  if (indicator) indicator.style.background = indicadorCor;
  const body = document.getElementById(`eq-body-${equipeId}`);
  if (!body) return;
  const emPares = ['Equipe Padrão', 'Equipe folga 2d semana', 'Equipe Noturna'].includes(eq.nome);
  const isEquipePadrao = eq.nome === 'Equipe Padrão';
  const emptyColHtml = ehFerCol
    ? '<div class="eq-empty"><i class="ph ph-sun-horizon" style="font-size:1.5rem;display:block;margin-bottom:4px;color:#c4b5fd;"></i>Nenhum em férias</div>'
    : '<div class="eq-empty"><i class="ph ph-users" style="font-size:1.5rem;display:block;margin-bottom:4px;"></i>Sem membros</div>';

  body.innerHTML = emPares 
    ? _renderParesHtml(membros, b, isEquipePadrao)
    : (membros.length
        ? membros.map(m => _renderCard(m)).join('')
        : emptyColHtml);
}

function _renderParesHtml(membros, b, isEquipePadrao = false) {
  if (!membros.length) return '<div class="eq-empty"><i class="ph ph-users" style="font-size:1.5rem;display:block;margin-bottom:4px;"></i>Sem membros</div>';
  if (b) return membros.map(m => _renderCard(m)).join('');

  const motoristasMap = {};
  const ajudantesMap = {};
  let maxOrdem = -1;

  membros.forEach(m => {
    const isMot = (m.cargo||'').toLowerCase().includes('motorista') || m.funcao === 'motorista';
    const o = m.ordem || 0;
    if (o > maxOrdem) maxOrdem = o;
    if (isMot) {
      let pos = o;
      while(motoristasMap[pos]) pos++;
      motoristasMap[pos] = m;
      m._renderedOrdem = pos;
      if (pos > maxOrdem) maxOrdem = pos;
    } else {
      let pos = o;
      while(ajudantesMap[pos]) pos++;
      ajudantesMap[pos] = m;
      m._renderedOrdem = pos;
      if (pos > maxOrdem) maxOrdem = pos;
    }
  });

  const eqId = membros[0].equipe_id;
  const rows = Math.max(maxOrdem + 1, 1) + 1;
  let html = '';
  for (let i = 0; i < rows; i++) {
    html += `<div style="display:flex; gap:4px; margin-bottom:2px;${isEquipePadrao ? ' width: calc(50% - 4px);' : ''}">`;
    
    html += `<div style="flex:1; min-width:0;" ondragover="window._eqCardDragOver(event,this.querySelector('.eq-empty'),false)" ondragleave="window._eqCardDragLeave(event,this.querySelector('.eq-empty'))" ondrop="window._eqEmptySlotDrop(event, ${eqId}, 'motorista', ${i})">`;
    html += motoristasMap[i] ? _renderCard(motoristasMap[i]) : `<div class="eq-empty" style="position:relative;height:46px;box-sizing:border-box;background:#f1f5f9;border-radius:10px;border:1.5px dashed #cbd5e1;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:.65rem;font-weight:700;">S/ Motorista</div>`;
    html += '</div>';

    html += `<div style="flex:1; min-width:0;" ondragover="window._eqCardDragOver(event,this.querySelector('.eq-empty'),false)" ondragleave="window._eqCardDragLeave(event,this.querySelector('.eq-empty'))" ondrop="window._eqEmptySlotDrop(event, ${eqId}, 'ajudante', ${i})">`;
    html += ajudantesMap[i] ? _renderCard(ajudantesMap[i]) : `<div class="eq-empty" style="position:relative;height:46px;box-sizing:border-box;background:#f1f5f9;border-radius:10px;border:1.5px dashed #cbd5e1;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:.65rem;font-weight:700;">S/ Ajudante</div>`;
    html += '</div>';

    html += '</div>';
  }
  return html;
}

function _reRenderFora() {
  const foraCol = document.querySelector('.eq-col[data-equipe-id="0"]');
  if (!foraCol) return;
  const { vSem } = _getVirtualData();
  const b = _busca.toLowerCase();
  const lista = b ? vSem.filter(m => (m.nome_completo||'').toLowerCase().includes(b)) : vSem;
  const badge = foraCol.querySelector('.eq-badge');
  if (badge) badge.textContent = lista.length;
  const body = document.getElementById('eq-body-0');
  if (!body) return;
  body.innerHTML = lista.map(m => _renderCard({ ...m, equipe_id: 0 })).join('') || '<div class="eq-empty"><i class="ph ph-check-circle" style="font-size:1.5rem;display:block;margin-bottom:4px;color:#22c55e;"></i>Todos em equipes!</div>';
}

window._equipesAdicionarMembro = async function(equipeId) {
  // Buscar colaboradores sem equipe
  let semEquipe = [];
  try { semEquipe = await _eq_get('/equipes/colaboradores-sem-equipe'); } catch(e) {}

  const modal = document.createElement('div');
  modal.id = 'eq-add-modal';
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:99999;display:flex;align-items:center;justify-content:center;';
  const nomesOptions = semEquipe.map(c =>
    `<option value="${c.id}">${c.nome_completo} — ${c.cargo||''}</option>`
  ).join('');
  modal.innerHTML = `
  <div style="background:#fff;border-radius:16px;padding:1.5rem;width:420px;max-width:95vw;">
    <h3 style="margin:0 0 1rem;font-size:1rem;font-weight:800;">Adicionar colaborador</h3>
    ${semEquipe.length === 0 ? '<p style="color:#94a3b8;font-size:.85rem;">Todos os colaboradores já estão em uma equipe.</p>' : `
    <label style="font-size:.8rem;font-weight:600;color:#475569;display:block;margin-bottom:4px;">Colaborador</label>
    <select id="eq-add-colab" style="width:100%;height:38px;border:1.5px solid #e2e8f0;border-radius:8px;padding:0 .6rem;font-size:.85rem;">
      <option value="">Selecione...</option>${nomesOptions}
    </select>
    <label style="font-size:.8rem;font-weight:600;color:#475569;display:block;margin:1rem 0 4px;">Função</label>
    <select id="eq-add-funcao" style="width:100%;height:38px;border:1.5px solid #e2e8f0;border-radius:8px;padding:0 .6rem;font-size:.85rem;">
      <option value="motorista">Motorista</option>
      <option value="ajudante">Ajudante</option>
      <option value="reserva">Reserva</option>
      <option value="intermitente">Intermitente</option>
      <option value="lider">Líder</option>
    </select>
    <label style="font-size:.8rem;font-weight:600;color:#475569;display:block;margin:1rem 0 4px;">Escala</label>
    <input id="eq-add-escala" placeholder="Ex: Seg a Sex" style="width:100%;border:1.5px solid #e2e8f0;border-radius:8px;padding:.5rem .6rem;font-size:.85rem;box-sizing:border-box;">`}
    <div style="display:flex;gap:.75rem;justify-content:flex-end;margin-top:1.25rem;">
      <button onclick="this.closest('#eq-add-modal').remove()" style="height:36px;padding:0 1rem;background:#f1f5f9;color:#475569;border:none;border-radius:8px;font-size:.85rem;cursor:pointer;">Cancelar</button>
      ${semEquipe.length > 0 ? `<button onclick="window._eqConfirmarAdicionar(${equipeId})" style="height:36px;padding:0 1rem;background:#0f172a;color:#fff;border:none;border-radius:8px;font-weight:700;font-size:.85rem;cursor:pointer;">Adicionar</button>` : ''}
    </div>
  </div>`;
  document.body.appendChild(modal);
};

window._eqConfirmarAdicionar = async function(equipeId) {
  const colabId = parseInt(document.getElementById('eq-add-colab')?.value);
  const funcao  = document.getElementById('eq-add-funcao')?.value || 'ajudante';
  const escala  = document.getElementById('eq-add-escala')?.value || '';
  if (!colabId) { alert('Selecione um colaborador'); return; }
  try {
    await _eq_post(`/equipes/${equipeId}/membros`, { colaborador_id: colabId, funcao, escala });
    document.getElementById('eq-add-modal')?.remove();
    // Recarregar equipes
    _equipes = await _eq_get('/equipes');
    const board = document.getElementById('equipes-board');
    if (board) board.innerHTML = _renderBoard();
  } catch(e) { alert('Erro ao adicionar: ' + e.message); }
};

window._eqRemoverMembro = async function(colaboradorId, equipeId) {
  if (!confirm('Mover colaborador para Fora de Equipe?')) return;
  try {
    await _eq_del(`/equipes/${equipeId}/membros/${colaboradorId}`);
    const eq = _equipes.find(e => e.id === equipeId);
    if (eq) {
      const idx = eq.membros.findIndex(m => (m.colaborador_id||m.id) === colaboradorId);
      if (idx !== -1) {
        const [m] = eq.membros.splice(idx, 1);
        _semEquipe.push({ id: colaboradorId, nome_completo: m.nome_completo||m.nome, cargo: m.cargo||'', foto_base64: m.foto_base64||null });
      }
    }
    _reRenderFora();
    _reRenderColuna(equipeId);
    if (typeof window.showToast === 'function') window.showToast('Colaborador movido para Fora de Equipe', 'success');
  } catch(e) { alert('Erro: ' + e.message); }
};

function _mostrarSkeleton() {
  const board = document.getElementById('equipes-board');
  if (!board) return;
  board.innerHTML = Array(6).fill(0).map(() => `
  <div style="width:240px;min-width:240px;background:#e2e8f0;border-radius:14px;height:320px;animation:eq-pulse 1.5s ease-in-out infinite;">
    <div style="height:70px;background:#cbd5e1;border-radius:12px 12px 0 0;"></div>
    <div style="padding:.75rem;display:flex;flex-direction:column;gap:.5rem;">
      ${Array(3).fill('<div style="height:56px;background:#e2e8f0;border-radius:8px;"></div>').join('')}
    </div>
  </div>`).join('');
  const style = document.createElement('style');
  style.textContent = '@keyframes eq-pulse{0%,100%{opacity:1}50%{opacity:.5}}';
  document.head.appendChild(style);
}

})();
