// Interfaz drop. — JavaScript sin frameworks. HTML y CSS en archivos separados.
const firebaseConfig = {
  "apiKey": "AIzaSyDt6YaPvqiY6kf_h9WllijiSG-PpB0vlkU",
  "authDomain": "drop-4f309.firebaseapp.com",
  "databaseURL": "https://drop-4f309-default-rtdb.firebaseio.com",
  "projectId": "drop-4f309",
  "storageBucket": "drop-4f309.firebasestorage.app",
  "messagingSenderId": "946395308192",
  "appId": "1:946395308192:web:d19102a61fea3ed3afe9c5",
  "measurementId": "G-HQQ57QMDHM"
};
const autoCredentials = {
  email: 'usuario@drop.com',
  password: '123456'
};
const PAGE_SIZE = 10;
const THEME_KEY = 'drop.theme';
const EVENT_LABELS = {
  'bloqueo manual': 'Buzón bloqueado',
  'desbloqueo manual': 'Buzón desbloqueado'
};
const SUN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
const MOON_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
const $ = id => document.getElementById(id);
function applyTheme(theme) {
  const mode = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = mode === 'dark' ? '#0c0c0c' : '#f2f2f2';
  const btn = $('themeToggle');
  if (btn) {
    const toLight = mode === 'dark';
    btn.innerHTML = toLight ? SUN_ICON : MOON_ICON;
    btn.setAttribute('aria-label', toLight ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    btn.title = toLight ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  }
}
function initTheme() {
  let saved = 'dark';
  try { saved = localStorage.getItem(THEME_KEY) || 'dark'; } catch { }
  applyTheme(saved);
  $('themeToggle').onclick = () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, next); } catch { }
    applyTheme(next);
  };
}
let state = {}, logs = [], pending = null, cloud = null, unsubs = [], connecting = false, page = 1, dateFilter = 'all', categoryFilter = 'all';
let clockOffset = 0;
const serverNow = () => Date.now() + clockOffset;
const ONLINE_WINDOW_MS = 30000;
function online() {
  return Boolean(cloud?.connected && typeof state.seenAt === 'number' && Math.abs(serverNow() - state.seenAt) < ONLINE_WINDOW_MS);
}
function filterCutoff(filter) {
  const now = new Date(serverNow());
  if (filter === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (filter === 'week') {
    const daysSinceMonday = (now.getDay() + 6) % 7;
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysSinceMonday).getTime();
  }
  if (filter === 'month') return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return 0;
}
function eventCategory(event) {
  const text = typeof event === 'string' ? event.trim().toLowerCase() : '';
  if (text.includes('desbloque')) return 'unlock';
  if (text.includes('bloque')) return 'lock';
  if (text.includes('entrega') || text.includes('confirm')) return 'delivery';
  if (text.includes('solicitud') || text.includes('acceso') || text.includes('esperando')) return 'request';
  return 'other';
}
function filteredLogs() {
  const cutoff = dateFilter === 'all' ? 0 : filterCutoff(dateFilter);
  return logs.filter(item => {
    if (cutoff && (typeof item.at !== 'number' || item.at < cutoff)) return false;
    if (categoryFilter !== 'all' && eventCategory(item.event) !== categoryFilter) return false;
    return true;
  });
}
function reset() {
  state = {}; logs = []; pending = null; page = 1;
  $('message').textContent = ''; render();
}
function render() {
  const connected = online();
  if (!pending && $('message').textContent === 'Esperando datos del buzón…' && connected) $('message').textContent = '';
  const known = connected && typeof state.locked === 'boolean';
  const locked = known && state.locked;
  const requested = known && locked && state.accessRequested === true;
  const confirmed = known && !locked && state.deliveryConfirmed === true;
  $('accessRequest').hidden = !requested;
  $('delivery').hidden = !confirmed;
  $('connection').textContent = connecting ? 'Conectando…' : !cloud ? 'Sin conexión' : connected ? 'En línea' : 'Sin conexión reciente';
  $('status').textContent = !known ? 'Estado desconocido' : locked ? 'Buzón bloqueado' : 'Buzón desbloqueado';
  $('hint').textContent = connecting ? 'Conectando al buzón…' : !cloud ? 'No se pudo conectar al buzón.' : !connected ? 'Esperando datos recientes del buzón.' : !known ? 'Elegí una acción para establecer el estado del pestillo.' : locked ? (requested ? 'Hay alguien esperando en el buzón.' : 'La orden de bloqueo fue procesada.') : confirmed ? 'El repartidor confirmó manualmente la entrega.' : 'Esperando confirmación del repartidor.';
  $('unlock').disabled = !connected || !!pending || (known && !locked);
  $('lock').disabled = !connected || !!pending || (known && locked);
  const visibleLogs = filteredLogs();
  const totalPages = Math.max(1, Math.ceil(visibleLogs.length / PAGE_SIZE));
  if (page > totalPages) page = totalPages;
  if (page < 1) page = 1;
  const start = (page - 1) * PAGE_SIZE;
  $('history').replaceChildren();
  if (!visibleLogs.length) {
    const li = document.createElement('li');
    li.textContent = logs.length ? 'No hay registros para los filtros seleccionados.' : 'Todavía no hay registros.';
    $('history').append(li);
  }
  for (const item of visibleLogs.slice(start, start + PAGE_SIZE)) {
    const li = document.createElement('li'), span = document.createElement('span'), time = document.createElement('time');
    span.textContent = typeof item.event === 'string' ? (EVENT_LABELS[item.event.trim().toLowerCase()] || item.event) : 'Evento';
    time.textContent = typeof item.at === 'number' ? new Date(item.at).toLocaleString('es-UY', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Sin fecha';
    li.append(span, time); $('history').append(li);
  }
  $('historyPager').hidden = totalPages <= 1;
  $('prevPage').disabled = page <= 1;
  $('nextPage').disabled = page >= totalPages;
  $('pageInfo').textContent = `Página ${page} de ${totalPages}`;
}
function confirmLock() {
  const modal = $('confirmModal');
  if (!modal?.showModal) return Promise.resolve(window.confirm('¿Confirmás que la puerta está cerrada? El buzón no tiene forma de comprobarlo.'));
  return new Promise(resolve => {
    const done = value => {
      modal.oncancel = null;
      modal.onclick = null;
      $('confirmCancel').onclick = null;
      $('confirmOk').onclick = null;
      if (modal.open) modal.close();
      resolve(value);
    };
    $('confirmCancel').onclick = () => done(false);
    $('confirmOk').onclick = () => done(true);
    modal.oncancel = e => { e.preventDefault(); done(false); };
    modal.onclick = e => { if (e.target === modal) done(false); };
    modal.showModal();
  });
}
async function change(action) {
  if (!online() || pending) return;
  if (action === 'lock' && !(await confirmLock())) return;
  const id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  pending = { id, at: Date.now() };
  $('message').textContent = 'Enviando orden…'; render();
  try {
    await cloud.set(cloud.ref(cloud.db, 'buzon/command'), { id, action, at: cloud.serverTimestamp() });
  } catch (e) {
    if (pending?.id === id) { pending = null; $('message').textContent = 'No se pudo enviar la orden. Revisá la conexión y los permisos.'; render(); }
  }
}
$('unlock').onclick = () => change('unlock');
$('lock').onclick = () => change('lock');
$('prevPage').onclick = () => { if (page > 1) { page--; render(); } };
$('nextPage').onclick = () => { const totalPages = Math.max(1, Math.ceil(filteredLogs().length / PAGE_SIZE)); if (page < totalPages) { page++; render(); } };
$('dateFilter').onchange = e => {
  dateFilter = e.target.value;
  page = 1;
  render();
};
$('categoryFilter').onchange = e => {
  categoryFilter = e.target.value;
  page = 1;
  render();
};
async function connect() {
  if (cloud || connecting) return;
  connecting = true;
  $('message').textContent = 'Conectando…';
  render();
  let app, auth, sdk;
  try {
    const cfg = firebaseConfig;
    if (!cfg.apiKey || !cfg.databaseURL || !cfg.projectId) throw new Error('Faltan apiKey, projectId o databaseURL. Copiá la URL desde Realtime Database si no aparece en la configuración.');
    const [a, b, d] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/12.11.0/firebase-database.js')
    ]);
    sdk = { ...a, ...b, ...d };
    app = a.initializeApp(cfg, 'drop-' + Date.now()); auth = b.getAuth(app);
    await b.setPersistence(auth, b.inMemoryPersistence);
    await b.signInWithEmailAndPassword(auth, autoCredentials.email, autoCredentials.password);
    const db = d.getDatabase(app);
    cloud = { ...d, db, auth, app, deleteApp: a.deleteApp, signOut: b.signOut, connected: false };
    connecting = false;
    state = {}; logs = []; clockOffset = 0;
    $('message').textContent = 'Esperando datos del buzón…';
    unsubs.push(d.onValue(d.ref(db, '.info/connected'), s => { if (cloud) cloud.connected = s.val() === true; render(); }));
    unsubs.push(d.onValue(d.ref(db, '.info/serverTimeOffset'), s => { clockOffset = Number(s.val()) || 0; }));
    unsubs.push(d.onValue(d.ref(db, 'buzon/status'), s => {
      state = s.val() || {};
      if (pending && state.ack === pending.id) { pending = null; $('message').textContent = state.result === 'ok' ? 'Orden procesada.' : 'Orden rechazada.'; }
      render();
    }, () => { $('message').textContent = 'Sin permiso para leer el estado.'; state = {}; render(); }));
    unsubs.push(d.onValue(d.query(d.ref(db, 'buzon/logs'), d.orderByChild('at'), d.limitToLast(200)), s => {
      logs = Object.values(s.val() || {}).filter(x => x && typeof x === 'object').sort((a, b) => (b.at || 0) - (a.at || 0)); render();
    }, () => { $('message').textContent = 'Sin permiso para leer el historial.'; }));
    render();
  } catch (e) {
    unsubs.forEach(fn => fn()); unsubs = []; cloud = null; connecting = false; reset();
    if (app && sdk) { try { if (auth) await sdk.signOut(auth); await sdk.deleteApp(app); } catch { } }
    $('message').textContent = 'No se pudo conectar: ' + ({ 'auth/invalid-credential': 'Correo o contraseña incorrectos.', 'auth/operation-not-allowed': 'Activá Correo/contraseña en Firebase Authentication.', 'auth/network-request-failed': 'Revisá tu conexión a internet.', 'auth/unauthorized-domain': 'Autorizá el dominio en Firebase Authentication.' }[e.code] || e.message);
    const fatal = ['auth/invalid-credential', 'auth/operation-not-allowed', 'auth/unauthorized-domain'].includes(e.code);
    if (!fatal) setTimeout(connect, 5000);
  }
}
setInterval(() => {
  if (!cloud) return;
  if (pending && Date.now() - pending.at > 18000) { pending = null; $('message').textContent = 'No se confirmó la orden. Revisá el estado antes de repetirla.'; }
  render();
}, 1000);
initTheme();
reset();
connect();
