'use strict';
const $ = id => document.getElementById(id);
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const CACHE = 'manuxarife_dados';
const norm = v => String(v ?? '').trim().toUpperCase();
const fold = v => norm(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let refs = {}, parents = [], links = [], me = null, offline = false;

const desc = c => refs[c] || 'Sem descrição';
const kids = p => links.filter(l => l.pai === p).sort((a, b) => a.filho.localeCompare(b.filho));
const ok = r => { if (r.error) throw r.error; return r.data; };
const status = t => $('status').textContent = t;

function toast(msg, undo) {
  const t = $('toast');
  t.textContent = msg;
  if (undo) {
    const b = document.createElement('button');
    b.className = 'btn'; b.textContent = 'Desfazer';
    b.onclick = () => { t.hidden = true; write(undo, 'Desfeito.'); };
    t.appendChild(b);
  }
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.hidden = true, undo ? 9000 : 3500);
}

async function all(table, ...order) {
  let out = [], from = 0, page;
  do {
    let q = sb.from(table).select('*');
    order.forEach(k => q = q.order(k));
    page = ok(await q.range(from, from + 999));
    out = out.concat(page); from += 1000;
  } while (page.length === 1000);
  return out;
}

async function load() {
  status('Sincronizando…');
  try {
    const [r, e, l] = await Promise.all([all('referencias', 'codigo'), all('equipamentos', 'codigo'), all('componentes', 'pai', 'filho')]);
    refs = Object.fromEntries(r.map(x => [x.codigo, x.descricao]));
    parents = e.map(x => x.codigo);
    links = l.map(({pai, filho, qtd}) => ({pai, filho, qtd}));
    offline = false;
    try { localStorage.setItem(CACHE, JSON.stringify({refs, parents, links, me})); } catch {}
    status('Sincronizado');
  } catch (err) {
    offline = true;
    status('Sem conexão: somente consulta');
  }
  render();
}

// Toda alteração passa por aqui: grava no banco e relê, para a tela mostrar o que ficou salvo.
async function write(fn, msg, undo) {
  if (offline) return toast('Sem conexão. Toque em Atualizar quando a internet voltar.'), false;
  status('Salvando…');
  try { await fn(); }
  catch (err) { toast('Não foi salvo: ' + err.message); await load(); return false; }
  await load();
  if (msg) toast(msg, undo);
  return true;
}
const upsert = async (table, rows) => { for (let i = 0; i < rows.length; i += 500) ok(await sb.from(table).upsert(rows.slice(i, i + 500))); };

function render() {
  document.body.classList.toggle('viewer', offline);
  $('codes').innerHTML = Object.keys(refs).slice(0, 1000).map(c => `<option value="${esc(c)}">${esc(refs[c])}</option>`).join('');
  renderSearch(); renderEditor(); renderRefs();
}

function renderSearch() {
  const term = fold($('search').value);
  const hit = c => fold(c).includes(term) || fold(refs[c]).includes(term);
  const list = parents.filter(p => !term || hit(p) || kids(p).some(k => hit(k.filho))).slice(0, 60);
  const loose = term ? Object.keys(refs).filter(c => hit(c) && !parents.includes(c)).slice(0, 30) : [];
  $('results').innerHTML = list.map(p => {
    const k = kids(p);
    return `<details class="card" ${term && list.length < 4 ? 'open' : ''}><summary><span class="code">${esc(p)}</span> <span class="desc">${esc(desc(p))} (${k.length} ${k.length === 1 ? 'peça' : 'peças'})</span></summary><div>${
      k.map(x => `<div class="row"><div><div class="code">${esc(x.filho)}</div><div class="desc">${esc(desc(x.filho))}</div></div><b>${x.qtd} un.</b></div>`).join('')
    }<button class="btn edit" data-edit="${esc(p)}">Editar estrutura</button></div></details>`;
  }).join('') + loose.map(c => {
    const used = links.filter(l => l.filho === c).map(l => l.pai);
    return `<div class="box" style="margin:12px 0 0"><div><div class="code">${esc(c)}</div><div class="desc">${esc(refs[c])}</div><div class="desc">${used.length ? 'Usada em: ' + esc(used.join(', ')) : 'Não vinculada a equipamentos'}</div></div></div>`;
  }).join('') || `<p class="empty">${term ? 'Nada encontrado para essa busca.' : 'Nenhum equipamento ainda. Cadastre o primeiro em Montar.'}</p>`;
}

function renderEditor() {
  const p = norm($('pCode').value);
  if (!parents.includes(p)) return $('editor').innerHTML = '';
  $('editor').innerHTML = `<div class="box"><h2>Peças de ${esc(p)}</h2><div>${
    kids(p).map(x => `<div class="row"><div><div class="code">${esc(x.filho)}</div><div class="desc">${esc(desc(x.filho))}</div></div><input type="number" min="1" value="${x.qtd}" data-qty="${esc(x.filho)}" aria-label="Quantidade de ${esc(x.filho)}"><button class="btn danger" data-del="${esc(x.filho)}">Remover</button></div>`).join('') || '<p class="hint">Nenhuma peça vinculada.</p>'
  }</div><button class="btn danger" data-delparent="${esc(p)}">Excluir estrutura</button></div>`;
}

function renderRefs() {
  const term = fold($('rFilter').value);
  const list = Object.keys(refs).filter(c => !term || fold(c).includes(term) || fold(refs[c]).includes(term)).sort();
  const missing = new Set([...parents, ...links.map(l => l.filho)].filter(c => !refs[c])).size;
  $('stats').textContent = `${Object.keys(refs).length} referências, ${parents.length} equipamentos, ${links.length} vínculos, ${missing} sem descrição.`;
  $('refs').innerHTML = list.slice(0, 100).map(c => `<div class="row"><div><div class="code">${esc(c)}</div><div class="desc">${esc(refs[c])}</div></div><button class="btn edit" data-ref="${esc(c)}">Editar</button><button class="btn danger edit" data-delref="${esc(c)}">Excluir</button></div>`).join('')
    + (list.length > 100 ? '<p class="hint">Mostrando 100. Use o filtro para achar as demais.</p>' : '') || '<p class="empty">Nenhuma referência.</p>';
}

function page(name) {
  document.querySelectorAll('main>section').forEach(s => s.hidden = s.id !== name);
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.page === name));
  if (name === 'equipe') renderUsers();
  scrollTo(0, 0);
}

async function renderUsers() {
  try {
    const users = ok(await sb.rpc('listar_equipe'));
    $('users').innerHTML = users.map(u => `<div class="row"><div><div class="code">${esc(u.nome || 'Sem nome')}</div><div class="desc">${u.email ? esc(u.email) + ' · ' : ''}${u.superadmin ? 'superadmin' : u.admin ? 'administrador' : u.aprovado ? 'liberado' : 'aguardando aprovação'}</div></div>${
      u.superadmin && u.id !== me.id ? '' : `<div class="acts"><button class="btn" data-rename="${u.id}" data-name="${esc(u.nome || '')}">Mudar nome</button>${u.id === me.id ? '' : `<button class="btn ${u.aprovado ? '' : 'main'}" data-user="${u.id}" data-ok="${!u.aprovado}">${u.aprovado ? 'Bloquear' : 'Aprovar'}</button><button class="btn" data-adm="${u.id}" data-ok="${!u.admin}" data-name="${esc(u.nome || 'Sem nome')}">${u.admin ? 'Remover administrador' : 'Tornar administrador'}</button><button class="btn danger" data-kill="${u.id}" data-name="${esc(u.nome || 'Sem nome')}">Excluir conta</button>`}</div>`}</div>`).join('');
  } catch { $('users').innerHTML = '<p class="empty">Não foi possível carregar a equipe.</p>'; }
}

async function rename(id, current) {
  const nome = prompt('Novo nome:', current)?.trim();
  if (!nome || nome === current) return;
  const {error} = await sb.rpc('definir_nome', {alvo: id, novo: nome});
  if (error) return toast('Não foi possível mudar o nome: ' + error.message);
  if (id === me.id) me.nome = nome;
  toast('Nome alterado.');
  if (!$('equipe').hidden) renderUsers();
}
$('myName').onclick = () => me && rename(me.id, me.nome || '');

document.querySelector('nav').onclick = e => e.target.dataset.page && page(e.target.dataset.page);
$('search').oninput = renderSearch;
$('rFilter').oninput = renderRefs;
$('reload').onclick = async () => { if (await profile()) load(); };

document.querySelector('main').addEventListener('click', e => {
  const d = e.target.dataset;
  if (d.edit) { $('pCode').value = d.edit; $('pDesc').value = refs[d.edit] || ''; renderEditor(); page('montar'); }
  if (d.del) {
    const row = links.find(l => l.pai === norm($('pCode').value) && l.filho === d.del);
    write(async () => ok(await sb.from('componentes').delete().match({pai: row.pai, filho: row.filho})), 'Peça removida.', () => upsert('componentes', [row]));
  }
  if (d.delparent) {
    const p = d.delparent, old = kids(p);
    write(async () => ok(await sb.from('equipamentos').delete().eq('codigo', p)), 'Estrutura excluída.',
      async () => { await upsert('equipamentos', [{codigo: p}]); await upsert('componentes', old); });
  }
  if (d.ref) { $('rCode').value = d.ref; $('rDesc').value = refs[d.ref]; $('rDesc').focus(); }
  if (d.delref) {
    const row = {codigo: d.delref, descricao: refs[d.delref]};
    write(async () => ok(await sb.from('referencias').delete().eq('codigo', row.codigo)), 'Descrição excluída.', () => upsert('referencias', [row]));
  }
  const team = (request, msg) => request.then(r => { toast(r.error ? 'Não foi possível alterar: ' + r.error.message : msg); renderUsers(); });
  if (d.rename) rename(d.rename, d.name);
  if (d.user) team(sb.from('perfis').update({aprovado: d.ok === 'true'}).eq('id', d.user), 'Acesso atualizado.');
  if (d.adm) {
    const on = d.ok === 'true';
    if (confirm(on ? `Tornar ${d.name} administrador? Essa pessoa poderá aprovar, bloquear e excluir contas, inclusive a sua.` : `Remover ${d.name} dos administradores?`))
      team(sb.from('perfis').update(on ? {admin: true, aprovado: true} : {admin: false}).eq('id', d.adm), on ? 'Agora é administrador.' : 'Administrador removido.');
  }
  if (d.kill && confirm(`Excluir a conta de ${d.name}? Não dá para desfazer. As peças e estruturas cadastradas continuam.`))
    team(sb.rpc('excluir_conta', {alvo: d.kill}), 'Conta excluída.');
});

$('editor').onchange = e => {
  const filho = e.target.dataset.qty;
  if (!filho) return;
  const qtd = Math.max(1, parseInt(e.target.value, 10) || 1);
  write(() => upsert('componentes', [{pai: norm($('pCode').value), filho, qtd}]), 'Quantidade atualizada.');
};

$('pCode').oninput = () => { $('pDesc').value = refs[norm($('pCode').value)] || ''; renderEditor(); };
$('cCode').oninput = () => $('cDesc').value = refs[norm($('cCode').value)] || '';

$('fLink').onsubmit = async e => {
  e.preventDefault();
  const pai = norm($('pCode').value), filho = norm($('cCode').value);
  if (!pai) return toast('Informe o código do equipamento.');
  if (pai === filho) return toast('A peça não pode ter o mesmo código do equipamento.');
  const descs = [[pai, $('pDesc').value.trim()], [filho, $('cDesc').value.trim()]]
    .filter(([c, d]) => c && d && refs[c] !== d).map(([codigo, descricao]) => ({codigo, descricao}));
  const saved = await write(async () => {
    await upsert('referencias', descs);
    await upsert('equipamentos', [{codigo: pai}]);
    if (filho) await upsert('componentes', [{pai, filho, qtd: Math.max(1, parseInt($('cQty').value, 10) || 1)}]);
  }, filho ? 'Peça vinculada.' : 'Equipamento salvo.');
  if (saved) { $('cCode').value = $('cDesc').value = ''; $('cQty').value = 1; $('cCode').focus(); }
};

$('fRef').onsubmit = async e => {
  e.preventDefault();
  const codigo = norm($('rCode').value), descricao = $('rDesc').value.trim();
  if (codigo && descricao && await write(() => upsert('referencias', [{codigo, descricao}]), 'Referência salva.')) e.target.reset();
};

function parseLines(text) {
  const rows = new Map();
  for (const line of text.split(/\r?\n/)) {
    const i = line.search(/[;\t,]/);
    if (i < 1) continue;
    const clean = s => s.trim().replace(/^"|"$/g, '').replace(/""/g, '"');
    const codigo = norm(clean(line.slice(0, i))), descricao = clean(line.slice(i + 1));
    if (codigo && descricao && !['CODIGO', 'CÓDIGO'].includes(codigo)) rows.set(codigo, {codigo, descricao});
  }
  return [...rows.values()];
}

// Aceita o backup do app antigo (baseRef, estrutura, qtd). Soma ao que já existe, sem apagar.
async function importBackup(d) {
  if (!d || typeof d.baseRef !== 'object' || typeof d.estrutura !== 'object') throw Error('arquivo de backup não reconhecido');
  const r = new Map(), eq = new Map(), c = new Map();
  for (const [code, text] of Object.entries(d.baseRef)) r.set(norm(code), {codigo: norm(code), descricao: String(text)});
  for (const [p, list] of Object.entries(d.estrutura)) {
    const pai = norm(p);
    eq.set(pai, {codigo: pai});
    for (const f of list) {
      const filho = norm(f);
      if (filho && filho !== pai) c.set(pai + '|' + filho, {pai, filho, qtd: Math.max(1, parseInt(d.qtd?.[p + '|' + f], 10) || 1)});
    }
  }
  await upsert('referencias', [...r.values()]);
  await upsert('equipamentos', [...eq.values()]);
  await upsert('componentes', [...c.values()]);
}

function importRefs(text) {
  const rows = parseLines(text);
  if (!rows.length) return toast('Nenhuma linha no formato CODIGO;DESCRICAO.');
  return write(() => upsert('referencias', rows), `${rows.length} referências importadas.`);
}
$('bImport').onclick = async () => { if (await importRefs($('bulk').value)) $('bulk').value = ''; };
$('file').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  const text = await f.text();
  e.target.value = '';
  if (!f.name.toLowerCase().endsWith('.json')) return importRefs(text);
  if (confirm('Importar o backup? Itens com o mesmo código serão atualizados.')) write(() => importBackup(JSON.parse(text)), 'Backup importado.');
};

function download(name, data, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], {type}));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// O apóstrofo impede que o Excel execute um texto como fórmula.
const csv = rows => '\ufeff' + rows.map(r => r.map(v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`).join(';')).join('\r\n');
$('xRefs').onclick = () => download('referencias.csv', csv([['CODIGO', 'DESCRICAO'], ...Object.entries(refs).sort()]), 'text/csv');
$('xBom').onclick = () => download('estruturas.csv', csv([['PAI', 'DESCRICAO_PAI', 'FILHO', 'DESCRICAO_FILHO', 'QUANTIDADE'], ...links.map(l => [l.pai, desc(l.pai), l.filho, desc(l.filho), l.qtd])]), 'text/csv');
$('xJson').onclick = () => download('backup-manuxarife.json', JSON.stringify({
  versao: 2, baseRef: refs,
  estrutura: Object.fromEntries(parents.map(p => [p, kids(p).map(k => k.filho)])),
  qtd: Object.fromEntries(links.map(l => [l.pai + '|' + l.filho, l.qtd]))
}, null, 2), 'application/json');

// Acesso
let signing = false, userId = null;
const say = t => $('aMsg').textContent = t;
$('aMode').onclick = () => {
  signing = !signing;
  $('lName').hidden = !signing;
  $('aName').required = signing;
  $('aGo').textContent = signing ? 'Criar conta' : 'Entrar';
  $('aMode').textContent = signing ? 'Já tenho conta' : 'Criar conta';
  say('');
};
$('af').onsubmit = async e => {
  e.preventDefault();
  say('Aguarde…');
  const email = $('aMail').value.trim(), password = $('aPass').value;
  const {data, error} = signing
    ? await sb.auth.signUp({email, password, options: {data: {nome: $('aName').value.trim()}, emailRedirectTo: location.origin + location.pathname}})
    : await sb.auth.signInWithPassword({email, password});
  if (error) return say(signing ? 'Cadastro não realizado: ' + error.message : 'Não foi possível entrar. Confira e-mail e senha.');
  if (!data.session) return say('Enviamos um link para o seu e-mail. Confirme e depois entre.');
  enter();
};
$('out').onclick = async () => { await sb.auth.signOut({scope: 'local'}); localStorage.removeItem(CACHE); location.reload(); };

async function profile() {
  try {
    const p = ok(await sb.from('perfis').select('id,nome,aprovado,admin,superadmin').eq('id', userId).single());
    if (!p.aprovado) {
      localStorage.removeItem(CACHE);
      $('auth').hidden = false;
      say('Seu acesso está aguardando aprovação do administrador. Depois de aprovado, toque em Entrar.');
      return false;
    }
    me = p;
  } catch (err) {
    if (err.code === 'PGRST116') { // conta excluída
      localStorage.removeItem(CACHE);
      await sb.auth.signOut({scope: 'local'});
      $('auth').hidden = false;
      say('Essa conta não existe mais.');
      return false;
    }
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(CACHE)); } catch {}
    if (saved?.me?.id !== userId) { say('Não foi possível carregar seu acesso. Verifique a internet.'); return false; }
    ({refs, parents, links, me} = saved);
  }
  $('navTeam').hidden = !me.admin;
  return true;
}

async function enter() {
  const {data: {session}} = await sb.auth.getSession();
  if (!session) return;
  userId = session.user.id;
  if (!await profile()) return;
  $('auth').hidden = true;
  render();
  load();
}

addEventListener('online', () => me && load());
document.addEventListener('visibilitychange', () => !document.hidden && me && load());
enter();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
