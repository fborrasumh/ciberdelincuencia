/* ══ Evaluación: examen con fichero nominal (alumnado) y panel con contraseña para corregir en lote (profesorado).
   Sin servidor: el alumno descarga un fichero con su nombre y se lo entrega al profesorado, que los carga todos a la vez.
   La contraseña cifra (AES-GCM, clave PBKDF2) todo lo del profesorado en este navegador. ══ */
const FORMATO_EVAL = 'ciberdelincuencia/evaluacion/1';
const IDLE_MS = 10 * 60 * 1000;   // el panel se bloquea solo tras 10 minutos sin actividad
const slugN = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'x';
const evaClave = a => norm((a.apellidos || '') + ' ' + (a.nombre || ''));
const sello4 = s => String(s || '').slice(0, 8).toUpperCase().replace(/(.{4})(.{4})/, '$1-$2');
const fmt2 = x => x == null || isNaN(x) ? '—' : x.toLocaleString(locale(), {minimumFractionDigits: 2, maximumFractionDigits: 2});
const fecha = ms => ms ? new Date(ms).toLocaleString(locale(), {dateStyle: 'short', timeStyle: 'short'}) : '—';
const copia = async txt => { try { await navigator.clipboard.writeText(txt); toast(t('Copiado')); } catch { toast(t('No se pudo copiar: selecciónalo y copia a mano')); } };
const EVA0 = () => ({stage: 'datos', cod: '', a: {apellidos: '', nombre: '', grupo: '', id: ''}, adj: false, ok: false, i: 0, resp: {}, ids: [], conv: null, ini: 0, file: null});
const evaE = () => S.eva || (S.eva = EVA0());

/* ═══════════ ALUMNADO ═══════════ */
let _tq = 0, _clk = null;
function evTick() { const E = S.eva; if (!E || E.stage !== 'examen' || !_tq) return; const id = E.ids[E.i], r = E.resp[id] || (E.resp[id] = {}); r.ms = (r.ms || 0) + Math.min(300000, Date.now() - _tq); _tq = Date.now(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { evTick(); guarda(); } else _tq = Date.now(); });
const evEstado = id => { const r = (evaE().resp || {})[id]; return r && r.o != null ? 'ans' : r && r.b ? 'blank' : 'todo'; };
const evCuenta = () => { const E = evaE(), c = {ans: 0, blank: 0, todo: 0, fl: 0, azar: 0}; E.ids.forEach(id => { c[evEstado(id)]++; const r = E.resp[id]; if (r && r.fl) c.fl++; if (r && r.o != null && r.cf === 'azar') c.azar++; }); return c; };

function pintaEval() {
  const E = evaE(), app = $('evalApp'); clearInterval(_clk);
  if (E.stage === 'examen') { _tq = Date.now(); return pintaExamen(); }
  if (E.stage === 'revisa') return pintaRevisa();
  if (E.stage === 'fin') return pintaFinEval();
  app.innerHTML = `<div class="card"><h3>${esc(t('Tu convocatoria'))}</h3>
    <div class="field"><label for="evCod">${esc(t('Código de la convocatoria'))}</label><input type="text" id="evCod" autocomplete="off" spellcheck="false" placeholder="18-4-1FF-1-K7Q2" value="${esc(E.cod)}"><p class="help">${esc(t('Te lo da el profesorado, o llega dentro del enlace que te ha enviado.'))}</p></div>
    <div id="evCodInfo" aria-live="polite"></div></div>
    <div class="card"><h3>${esc(t('Tus datos'))}</h3>
    <div class="grid2"><div class="field"><label for="evAp">${esc(t('Apellidos'))}</label><input type="text" id="evAp" autocomplete="family-name" value="${esc(E.a.apellidos)}"></div><div class="field"><label for="evNo">${esc(t('Nombre'))}</label><input type="text" id="evNo" autocomplete="given-name" value="${esc(E.a.nombre)}"></div>
    <div class="field"><label for="evGr">${esc(t('Grupo (opcional)'))}</label><input type="text" id="evGr" autocomplete="off" value="${esc(E.a.grupo)}"></div><div class="field"><label for="evId">${esc(t('Identificador de estudiante (opcional)'))}</label><input type="text" id="evId" autocomplete="off" value="${esc(E.a.id)}"></div></div>
    <p class="help">${esc(t('El orden de las preguntas depende de tu nombre: escríbelo igual que en la lista del profesorado.'))}</p>
    ${S.caso && S.caso.txt.trim() ? `<label class="fa-chk" style="margin:10px 0"><input type="checkbox" id="evAdj" ${E.adj ? 'checked' : ''}> <span>${esc(t('Adjuntar mi caso práctico ({0} palabras) al fichero para que el profesorado lo evalúe', nf(wc(S.caso.txt))))}</span></label>` : ''}
    <label class="fa-chk" style="margin:10px 0"><input type="checkbox" id="evOk" ${E.ok ? 'checked' : ''}> <span>${esc(t('Entiendo que el fichero contendrá mi nombre, mis respuestas y el tiempo dedicado a cada pregunta, y que se lo entregaré solo al profesorado.'))}</span></label>
    <div class="actions"><button class="btn btn-primary btn-big" id="evStart" type="button" disabled>${ico('play')}<span>${esc(t('Comenzar la evaluación'))}</span></button></div></div>`;
  evCheck();
}
function evCheck() {
  const E = evaE(), c = NU.parseConv(E.cod), info = $('evCodInfo'); if (!info) return;
  const total = c ? NU.examenIds(ITEMS, c, 'x').length : 0;
  info.innerHTML = !E.cod.trim() ? '' : c ? `<p class="okbox">${esc(t('Convocatoria válida: {0} preguntas de las unidades {1}, {2} opciones por pregunta.', total, c.units.join(', '), c.k))} ${esc(c.rev ? t('Al terminar verás tu corrección.') : t('Al terminar solo recibirás un comprobante: la nota la da el profesorado.'))}</p>` : `<p class="aviso">${esc(t('Ese código no es válido. Revisa que lo has copiado entero (tiene cinco partes separadas por guiones).'))}</p>`;
  $('evStart').disabled = !(c && E.a.apellidos.trim() && E.a.nombre.trim() && E.ok);
}
function evEmpieza() {
  const E = evaE(), c = NU.parseConv(E.cod); if (!c) return;
  E.conv = c; E.cod = c.codigo; E.ids = NU.examenIds(ITEMS, c, evaClave(E.a)); E.resp = {}; E.i = 0; E.ini = Date.now(); E.stage = 'examen'; E.file = null;
  guarda(); pintaEval();
}
function pintaExamen() {
  const E = evaE(); $('evalApp').innerHTML = `<div class="card fa-evbar"><div class="fa-evbar-in"><div id="evBar" aria-live="off"></div><div class="fa-clock"><span id="evClockBox"></span><button class="btn btn-ghost btn-sm" id="evClockTg" type="button">${esc(E.hideClock ? t('Mostrar el reloj') : t('Ocultar el reloj'))}</button></div></div>
    <nav class="fa-pal" id="evPal" aria-label="${esc(t('Preguntas'))}"></nav></div>
    <div class="card" id="evQ"></div>
    <details class="card fa-det" id="evEst"><summary>${esc(t('¿Contestar o dejar en blanco?'))}</summary><div id="evEstTxt"></div></details>
    <p class="help">${esc(t('Atajos: A–D eligen opción · 1, 2, 3 indican seguridad · F marca para revisar · 0 deja en blanco · N siguiente · P anterior.'))}</p>`;
  pintaPregEval(); evRefresca(); $('evQ').querySelector('legend').focus({preventScroll: true});
  const tic = () => { if (!$('evClockBox')) return; if (step !== 6) { _tq = Date.now(); return; } evTick(); const tot = Object.values(E.resp).reduce((s, r) => s + (r.ms || 0), 0) / 1000; $('evClockBox').textContent = E.hideClock ? '' : '⏱ ' + mmss(tot); }; tic(); _clk = setInterval(tic, 1000);
}
function evRefresca() {
  const E = evaE(), c = evCuenta(), N = E.ids.length, k = E.conv.k, um = Math.round(NU.umbralContestar(k) * 1000) / 10;
  $('evBar').innerHTML = `<b>${esc(t('{0} de {1} contestadas', c.ans, N))}</b> · ${esc(t('{0} en blanco', c.blank))} · ${esc(t('{0} sin tocar', c.todo))}${c.fl ? ` · ${esc(t('{0} marcadas', c.fl))}` : ''}<div class="fa-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${N}" aria-valuenow="${c.ans + c.blank}" aria-label="${esc(t('Avance'))}"><span style="width:${(c.ans + c.blank) / N * 100}%"></span></div>`;
  $('evPal').innerHTML = E.ids.map((id, j) => { const s = evEstado(id), r = E.resp[id] || {}, nm = {ans: t('contestada'), blank: t('en blanco'), todo: t('sin tocar')}[s]; return `<button type="button" class="${s}${r.fl ? ' fl' : ''}" data-q="${j}" ${j === E.i ? 'aria-current="true"' : ''} aria-label="${esc(t('Pregunta {0}: {1}', j + 1, nm + (r.fl ? ', ' + t('marcada') : '')))}">${j + 1}</button>`; }).join('');
  $('evEstTxt').innerHTML = `<p>${esc(t('Con {0} opciones, cada error resta 1/{0} de pregunta y las respuestas en blanco no restan: contestar compensa si crees tener más de un {1} % de probabilidad de acertar.', k, um))}</p>
    <p class="help">${c.azar ? esc(t('Has marcado «Lo adivino» en {0} preguntas contestadas. Con esta fórmula contestar al azar no resta de media, pero hace tu nota más variable: si puedes descartar una opción, compensa claramente.', c.azar)) : esc(t('Cuando marques «Lo adivino» en alguna pregunta, aquí verás cuántas llevas.'))}</p>`;
  $('evPal').querySelector('[aria-current]')?.scrollIntoView({block: 'nearest', inline: 'center'});
}
function pintaPregEval() {
  const E = evaE(), id = E.ids[E.i], it = itemPorId(id), x = txOf(it), r = E.resp[id] || {}, N = E.ids.length, ord = NU.baraja(4, `${E.conv.seed}|${evaClave(E.a)}|${id}`), ultima = E.i === N - 1;
  $('evQ').innerHTML = `<p class="fa-meta"><span class="fa-chip">${esc(t('Pregunta {0} de {1}', E.i + 1, N))}</span></p>
    <fieldset class="fa-fs"><legend class="fa-enun" tabindex="-1">${esc(x[0])}</legend>${ord.map((o, j) => `<label class="fa-opc"><input type="radio" name="op" value="${o}" ${r.o === o ? 'checked' : ''}><span class="fa-let">${LETRAS[j]}</span><span>${esc(x[1 + o])}</span></label>`).join('')}</fieldset>
    <fieldset class="fa-fs fa-conf"><legend>${esc(t('¿Qué seguridad tienes? (opcional)'))}</legend><div class="fa-segs">${CONF.map(([k, l]) => `<label class="fa-seg"><input type="radio" name="cf" value="${k}" ${r.cf === k ? 'checked' : ''}><span>${esc(t(l))}</span></label>`).join('')}</div></fieldset>
    <div class="actions"><button class="btn btn-ghost" id="evPrev" type="button" ${E.i ? '' : 'disabled'}>${ico('left')}<span>${esc(t('Anterior'))}</span></button><button class="btn btn-ghost" id="evFl" type="button" aria-pressed="${!!r.fl}">${ico('bookmark')}<span>${esc(t('Marcar para revisar'))}</span></button><button class="btn btn-ghost" id="evBl" type="button" aria-pressed="${!!r.b && r.o == null}">${esc(t('Dejar en blanco'))}</button><button class="btn btn-primary" id="evNext" type="button"><span>${esc(ultima ? t('Revisar y entregar') : t('Siguiente'))}</span>${ico('right')}</button></div>`;
}
function evVe(j) { const E = evaE(); evTick(); E.i = Math.max(0, Math.min(E.ids.length - 1, j)); _tq = Date.now(); guarda(); pintaPregEval(); evRefresca(); $('evQ').querySelector('legend').focus({preventScroll: true}); }
function evElige(o) {
  const E = evaE(), id = E.ids[E.i], r = E.resp[id] || (E.resp[id] = {}); r.o = o; r.b = false; guarda(); evRefresca();
  const rad = $('evQ').querySelector(`input[name=op][value="${o}"]`); if (rad) rad.checked = true;
}
function evConf(k) { const E = evaE(), r = E.resp[E.ids[E.i]] || (E.resp[E.ids[E.i]] = {}); r.cf = k; guarda(); evRefresca(); const rad = $('evQ').querySelector(`input[name=cf][value="${k}"]`); if (rad) rad.checked = true; }
function evFlag() { const E = evaE(), r = E.resp[E.ids[E.i]] || (E.resp[E.ids[E.i]] = {}); r.fl = !r.fl; guarda(); $('evFl').setAttribute('aria-pressed', !!r.fl); evRefresca(); }
function evBlanco() { const E = evaE(), r = E.resp[E.ids[E.i]] || (E.resp[E.ids[E.i]] = {}); r.o = null; r.b = true; r.cf = ''; guarda(); pintaPregEval(); evRefresca(); $('evBl').focus(); }
function pintaRevisa() {
  const E = evaE(), c = evCuenta(), N = E.ids.length, lista = (f, tit) => { const v = E.ids.map((id, j) => [id, j]).filter(([id]) => f(id)); return v.length ? `<p><b>${esc(tit)}</b></p><div class="fa-pal">${v.map(([, j]) => `<button type="button" data-q="${j}" class="${evEstado(E.ids[j])}${(E.resp[E.ids[j]] || {}).fl ? ' fl' : ''}">${j + 1}</button>`).join('')}</div>` : ''; };
  $('evalApp').innerHTML = `<div class="card"><h3>${esc(t('Revisa antes de entregar'))}</h3>
    <div class="fa-stats"><div><b>${c.ans}</b><span>${esc(t('contestadas'))}</span></div><div><b>${c.blank}</b><span>${esc(t('en blanco'))}</span></div><div><b>${c.todo}</b><span>${esc(t('sin tocar'))}</span></div><div><b>${c.fl}</b><span>${esc(t('marcadas'))}</span></div></div>
    ${lista(id => evEstado(id) === 'todo', t('Sin tocar (se entregarán en blanco). Pulsa una para volver a ella:'))}${lista(id => (E.resp[id] || {}).fl, t('Marcadas para revisar:'))}
    <p class="help">${esc(t('Al entregar se genera el fichero con tu nombre y no se puede cambiar. Las preguntas sin tocar cuentan como en blanco y no restan.'))}</p>
    <div class="actions"><button class="btn btn-ghost" id="evVuelve" type="button">${ico('left')}<span>${esc(t('Volver a las preguntas'))}</span></button><button class="btn btn-primary btn-big" id="evEntrega" type="button">${ico('check')}<span>${esc(t('Entregar y generar el fichero'))}</span></button></div></div>`;
}
async function evEntrega() {
  evTick(); const E = evaE(), c = E.conv;
  const resp = E.ids.map(id => { const r = E.resp[id] || {}; return {i: id, o: r.o == null ? null : r.o, cf: r.o == null ? '' : (r.cf || ''), ms: Math.round(r.ms || 0), fl: r.fl ? 1 : 0}; });
  const f = {formato: FORMATO_EVAL, app: APP_NAME, curso: CURSO.codigo, conv: {codigo: c.codigo}, alumno: {apellidos: E.a.apellidos.trim(), nombre: E.a.nombre.trim(), grupo: E.a.grupo.trim(), id: E.a.id.trim()}, ids: E.ids, resp, ini: E.ini, fin: Date.now(), ms: resp.reduce((s, r) => s + r.ms, 0), lang: LANG, caso: E.adj && S.caso.txt.trim() ? {tit: S.caso.tit, txt: S.caso.txt} : null};
  f.sello = await sha256(canon(f)); E.file = f; E.stage = 'fin'; await guardaYa(); evDescarga(); pintaEval();
}
const evNombreFichero = f => `evaluacion_${slugN(f.alumno.apellidos)}_${slugN(f.alumno.nombre)}_${f.conv.codigo.replace(/[^A-Z0-9]+/g, '')}.json`;
const evDescarga = () => { const f = evaE().file; if (f) dl(evNombreFichero(f), JSON.stringify(f), 'application/json'); };
function pintaFinEval() {
  const E = evaE(), f = E.file, c = NU.parseConv(f.conv.codigo) || E.conv;
  let res = '';
  if (c && c.rev) {
    const r = NU.corrigeEval(f, ITEMS, c.k);
    res = `<div class="card"><h3>${esc(t('Tu corrección'))}</h3><div class="fa-stats"><div><b>${r.c}</b><span>${esc(t('correctas'))}</span></div><div><b>${r.i}</b><span>${esc(t('incorrectas'))}</span></div><div><b>${r.b}</b><span>${esc(t('en blanco'))}</span></div><div class="fa-nota"><b>${fmt2(r.nota)}</b><span>${esc(t('nota sobre 10'))}</span></div></div>
      <p class="fa-formula"><code class="fa-code">((${r.c} − ${r.i} / ${c.k}) / ${r.n}) · 10 = ${fmt2(r.nota)}</code></p><p class="help">${esc(t('Es la nota del test con la fórmula de la guía. La nota definitiva la fija el profesorado.'))}</p>
      ${r.filas.map((q, j) => { const it = itemPorId(q.id), x = txOf(it), est = q.o == null ? 'blanco' : q.ok ? 'ok' : 'mal'; return `<details class="fa-exp fa-simq ${est}"><summary>${j + 1}. ${esc(x[0])} — ${esc(est === 'ok' ? t('Correcta') : est === 'mal' ? t('Incorrecta') : t('En blanco'))}</summary><p>${esc(t('Tu respuesta: {0}', q.o == null ? '—' : x[1 + q.o]))}</p><p>${esc(t('Respuesta correcta: {0}', x[1 + q.c]))}</p><p class="help">${esc(x[5])}</p></details>`; }).join('')}</div>`;
  }
  $('evalApp').innerHTML = `<div class="card"><div class="okbox" style="margin:0 0 12px"><b>${esc(t('Entrega generada'))}</b> — ${esc(t('Entrégale este fichero al profesorado tal cual (no lo abras ni lo edites):'))}</div>
    <p><code class="fa-code">${esc(evNombreFichero(f))}</code></p>
    <p>${esc(t('Sello de comprobación: {0}', sello4(f.sello)))} <span class="help">${esc(t('Si alguien cambia el fichero después, el panel del profesorado lo detecta.'))}</span></p>
    <div class="actions"><button class="btn btn-primary" id="evRedl" type="button">${ico('download')}<span>${esc(t('Descargar de nuevo el fichero'))}</span></button><button class="btn btn-ghost" id="evNueva" type="button">${ico('refresh')}<span>${esc(t('Empezar otra evaluación'))}</span></button></div>
    ${f.caso ? `<p class="help">${esc(t('El fichero incluye tu caso práctico.'))}</p>` : ''}</div>${res}`;
}
let _nuevaEv = 0;
const evDeCodigo = cod => { const E = evaE(); if (E.stage === 'datos' || E.stage === 'fin') { S.eva = {...EVA0(), cod: String(cod || '').toUpperCase()}; } };

$('evalApp').addEventListener('input', e => {
  const E = evaE(), id = e.target.id; if (E.stage !== 'datos') return;
  if (id === 'evCod') E.cod = e.target.value.trim().toUpperCase(); else if (id === 'evAp') E.a.apellidos = e.target.value; else if (id === 'evNo') E.a.nombre = e.target.value; else if (id === 'evGr') E.a.grupo = e.target.value; else if (id === 'evId') E.a.id = e.target.value; else return;
  guarda(); evCheck();
});
$('evalApp').addEventListener('change', e => {
  const E = evaE(), tg = e.target;
  if (E.stage === 'datos') { if (tg.id === 'evOk') E.ok = tg.checked; else if (tg.id === 'evAdj') E.adj = tg.checked; guarda(); evCheck(); return; }
  if (E.stage !== 'examen') return;
  if (tg.name === 'op') evElige(+tg.value); else if (tg.name === 'cf') evConf(tg.value);
});
$('evalApp').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const E = evaE();
  if (b.id === 'evStart') evEmpieza();
  else if (b.dataset.q != null) { E.stage = 'examen'; E.i = +b.dataset.q; guarda(); pintaEval(); }
  else if (b.id === 'evPrev') evVe(E.i - 1);
  else if (b.id === 'evNext') { if (E.i < E.ids.length - 1) evVe(E.i + 1); else { evTick(); E.stage = 'revisa'; guarda(); pintaEval(); window.scrollTo({top: 0}); } }
  else if (b.id === 'evFl') evFlag();
  else if (b.id === 'evBl') evBlanco();
  else if (b.id === 'evClockTg') { E.hideClock = !E.hideClock; b.textContent = E.hideClock ? t('Mostrar el reloj') : t('Ocultar el reloj'); guarda(); }
  else if (b.id === 'evVuelve') { E.stage = 'examen'; pintaEval(); }
  else if (b.id === 'evEntrega') { b.disabled = true; evEntrega(); }
  else if (b.id === 'evRedl') evDescarga();
  else if (b.id === 'evNueva') { if (Date.now() - _nuevaEv > 4000) { _nuevaEv = Date.now(); toast(t('Pulsa otra vez en 4 segundos para empezar de nuevo: el fichero ya entregado no se borra de tu carpeta de descargas')); return; } S.eva = EVA0(); guarda(); pintaEval(); }
});
document.addEventListener('keydown', e => {
  if (step !== 6 || !S.eva || S.eva.stage !== 'examen' || e.ctrlKey || e.metaKey || e.altKey) return;
  const tg = e.target, escribe = tg.tagName === 'TEXTAREA' || (tg.tagName === 'INPUT' && tg.type !== 'radio' && tg.type !== 'checkbox'); if (escribe) return;
  const E = S.eva, k = e.key.toLowerCase(), ord = NU.baraja(4, `${E.conv.seed}|${evaClave(E.a)}|${E.ids[E.i]}`);
  if ('abcd'.includes(k) && k.length === 1) { evElige(ord['abcd'.indexOf(k)]); e.preventDefault(); }
  else if (['1', '2', '3'].includes(k)) { evConf(CONF[+k - 1][0]); e.preventDefault(); }
  else if (k === 'f') { evFlag(); e.preventDefault(); } else if (k === '0') { evBlanco(); e.preventDefault(); }
  else if (k === 'n' || (k === 'arrowright' && tg.type !== 'radio')) { $('evNext').click(); e.preventDefault(); }
  else if (k === 'p' || (k === 'arrowleft' && tg.type !== 'radio')) { evVe(E.i - 1); e.preventDefault(); }
});
$('btnEval').onclick = () => go(6);

/* ═══════════ PROFESORADO: contraseña, cifrado y sesión ═══════════ */
let PROF = null, PKEY = null, PTAB = 'lote', ultimaAct = Date.now();
const PROF0 = () => ({evals: [], gr: {}, convs: [], pesos: {}, demo: false});
const CRY = !!(window.crypto && crypto.subtle);
const _te = new TextEncoder(), _td = new TextDecoder();
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function claveDe(pw, salt, iter) { const base = await crypto.subtle.importKey('raw', _te.encode(pw), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256'}, base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']); }
async function sellaCifra(key, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)); return {iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, _te.encode(JSON.stringify(obj)))))}; }
async function abreCifra(key, b) { return JSON.parse(_td.decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(b.iv)}, key, unb64(b.ct)))); }
let _gp; function guardaProf() { clearTimeout(_gp); _gp = setTimeout(guardaProfYa, 300); }
async function guardaProfYa() { clearTimeout(_gp); if (!PROF || !PKEY) return; S.profSeal = await sellaCifra(PKEY, PROF); await guardaYa(); }
const intentos = () => { try { return JSON.parse(localStorage.getItem(APP + '_pf') || '{}'); } catch { return {}; } };
const bloquea = () => { PROF = null; PKEY = null; $('mAlu').classList.remove('on'); if (step === 5) pintaProf(); };
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { ultimaAct = Date.now(); }, true));
setInterval(() => { if (PROF && Date.now() - ultimaAct > IDLE_MS) { bloquea(); toast(t('Panel bloqueado por inactividad')); } }, 5000);

function pintaLock() {
  const L = $('profLock');
  if (!CRY) { L.innerHTML = `<h3>${esc(t('Panel del profesorado'))}</h3><p class="aviso">${esc(t('Este navegador no permite cifrar (necesita una página segura https). Abre la app desde su dirección de Internet.'))}</p>`; return; }
  if (!S.profAuth) {
    L.innerHTML = `<h3>${esc(t('Crea la contraseña del panel'))}</h3><p>${esc(t('Protege el panel y cifra en este navegador los nombres, respuestas y notas de tu alumnado. No se envía a ningún sitio.'))}</p>
      <p class="aviso">${esc(t('Si la olvidas no se puede recuperar: tendrás que borrar los datos del panel y volver a cargar los ficheros. Guarda los CSV de notas fuera del navegador.'))}</p>
      <div class="grid2"><div class="field"><label for="pw1">${esc(t('Contraseña (mínimo 8 caracteres)'))}</label><input type="password" id="pw1" autocomplete="new-password"></div><div class="field"><label for="pw2">${esc(t('Repite la contraseña'))}</label><input type="password" id="pw2" autocomplete="new-password"></div></div>
      <div class="actions"><button class="btn btn-primary" id="btnPwCrea" type="button">${ico('key')}<span>${esc(t('Crear contraseña y entrar'))}</span></button></div><p class="help" id="pwEst" role="status"></p>`;
  } else {
    L.innerHTML = `<h3>${esc(t('Entrar al panel del profesorado'))}</h3>
      <div class="field" style="max-width:360px"><label for="pwIn">${esc(t('Contraseña'))}</label><input type="password" id="pwIn" autocomplete="current-password"></div>
      <div class="actions"><button class="btn btn-primary" id="btnPwEntra" type="button">${ico('key')}<span>${esc(t('Entrar'))}</span></button><button class="btn btn-ghost btn-sm" id="btnPwOlvido" type="button">${esc(t('He olvidado la contraseña'))}</button></div><p class="help" id="pwEst" role="status"></p>`;
  }
}
let _olv = 0;
$('profLock').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const est = $('pwEst');
  if (b.id === 'btnPwCrea') {
    const a = $('pw1').value, c = $('pw2').value; if (a.length < 8) { est.textContent = t('La contraseña necesita al menos 8 caracteres.'); return; } if (a !== c) { est.textContent = t('Las dos contraseñas no coinciden.'); return; }
    b.disabled = true; est.innerHTML = '<span class="spin"></span> ' + esc(t('Preparando el cifrado…'));
    const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 250000, key = await claveDe(a, salt, iter);
    S.profAuth = {salt: b64(salt), iter, check: await sellaCifra(key, {ok: 1})}; PKEY = key; PROF = PROF0(); ultimaAct = Date.now(); await guardaProfYa(); pintaProf();
  } else if (b.id === 'btnPwEntra') await entraProf();
  else if (b.id === 'btnPwOlvido') {
    if (Date.now() - _olv > 5000) { _olv = Date.now(); est.textContent = t('Pulsa otra vez en 5 segundos para borrar la contraseña y todos los datos del panel (esto no se puede deshacer).'); return; }
    delete S.profAuth; delete S.profSeal; PROF = null; PKEY = null; localStorage.removeItem(APP + '_pf'); await guardaYa(); pintaProf(); toast(t('Datos del panel borrados. Crea una contraseña nueva.'));
  }
});
$('profLock').addEventListener('keydown', e => { if (e.key === 'Enter') { if (e.target.id === 'pwIn') entraProf(); else if (e.target.id === 'pw2') $('btnPwCrea').click(); } });
async function entraProf() {
  const est = $('pwEst'), I = intentos(), esp = (I.hasta || 0) - Date.now(); if (esp > 0) { est.textContent = t('Demasiados intentos. Espera {0} s.', Math.ceil(esp / 1000)); return; }
  est.innerHTML = '<span class="spin"></span> ' + esc(t('Comprobando…'));
  try { const a = S.profAuth, key = await claveDe($('pwIn').value, unb64(a.salt), a.iter); await abreCifra(key, a.check); PKEY = key; PROF = {...PROF0(), ...(S.profSeal ? await abreCifra(key, S.profSeal) : {})}; localStorage.removeItem(APP + '_pf'); ultimaAct = Date.now(); pintaProf(); }
  catch { const n = (I.n || 0) + 1; localStorage.setItem(APP + '_pf', JSON.stringify({n, hasta: n >= 3 ? Date.now() + Math.min(60, 2 ** (n - 3)) * 1000 : 0})); est.textContent = n >= 3 ? t('Contraseña incorrecta. Espera unos segundos antes de volver a probar.') : t('Contraseña incorrecta.'); }
}
$('btnBloquear').onclick = () => { bloquea(); toast(t('Panel bloqueado')); };

const TABS = [['lote', 'Evaluación en lote'], ['conv', 'Convocatorias'], ['anal', 'Analítica de preguntas'], ['banco', 'Banco y guía']];
function pintaProf() {
  const bloq = !PROF; $('profLock').hidden = !bloq; $('profPanel').hidden = bloq; if (bloq) return pintaLock();
  $('profTabs').innerHTML = TABS.map(([k, l]) => `<button type="button" data-tab="${k}" aria-pressed="${PTAB === k}">${esc(t(l))}</button>`).join('');
  $$('#profPanel [data-pane]').forEach(p => { p.hidden = p.dataset.pane !== PTAB; });
  ({lote: pintaLote, conv: pintaConv, anal: pintaAnal, banco: pintaProfGuia})[PTAB]();
}
$('profTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; PTAB = b.dataset.tab; pintaProf(); });
const pintaProfGuia = () => { $('profGuia').innerHTML = `<h3>${esc(t('Qué propone revisar el análisis de la guía docente'))}</h3><ul class="fa-ul">${['g1', 'g2', 'g3', 'g4', 'g5', 'g6'].map(k => `<li>${esc(t('guia.' + k))}</li>`).join('')}</ul>`; };

/* ═══════════ PROFESORADO: convocatorias ═══════════ */
let CV = {units: [1, 2, 3, 4, 5, 6, 7, 8, 9], seed: uid().toUpperCase().slice(0, 4)};
const enlaceConv = cod => location.href.split(/[?#]/)[0] + '?conv=' + cod;
const convLeida = () => ({N: Math.max(1, Math.min(36, +$('convN').value || 18)), k: Math.max(2, Math.min(6, +$('convK').value || 4)), units: CV.units, rev: $('convRev').checked, seed: CV.seed});
function pintaConv() {
  $('convU').innerHTML = UNIDADES.map(x => `<button type="button" data-u="${x.u}" aria-pressed="${CV.units.includes(x.u)}" title="${esc(nombreU(x.u))}">U${x.u}</button>`).join('');
  pintaConvOut();
  const ent = c => PROF.evals.filter(e => e.conv.codigo === c).length;
  $('convLista').innerHTML = `<h3>${esc(t('Mis convocatorias'))}</h3>` + (PROF.convs.length ? `<div class="table-wrap"><table><thead><tr><th>${esc(t('Nombre'))}</th><th>${esc(t('Código'))}</th><th>${esc(t('Entregas'))}</th><th></th></tr></thead><tbody>${PROF.convs.map((c, i) => `<tr><td><b>${esc(c.tit || '—')}</b><br><small class="muted">${esc(fecha(c.creada))}</small></td><td><code class="fa-code">${esc(c.cod)}</code></td><td>${ent(c.cod)}</td><td><div class="actions" style="margin:0"><button class="btn btn-ghost btn-sm" type="button" data-cl="${i}">${esc(t('Copiar enlace'))}</button><button class="btn btn-ghost btn-sm" type="button" data-cv="${i}">${esc(t('Ver entregas'))}</button><button class="btn btn-ghost btn-sm" type="button" data-cq="${i}">${esc(t('Quitar'))}</button></div></td></tr>`).join('')}</tbody></table></div>` : `<p class="empty">${esc(t('Aún no has guardado ninguna convocatoria.'))}</p>`);
}
function pintaConvOut() {
  const c = convLeida(), cod = NU.codigoConv(c), ids = NU.examenIds(ITEMS, {...c, N: c.N}, 'x'), por = {}; ids.forEach(id => { const u = itemPorId(id).u; por[u] = (por[u] || 0) + 1; });
  if (!c.units.length) { $('convOut').innerHTML = `<p class="aviso">${esc(t('Elige al menos una unidad.'))}</p>`; return; }
  $('convOut').innerHTML = `<div class="fa-conv"><p>${esc(t('Se sortearán {0} preguntas', ids.length))}${ids.length < c.N ? ` <span class="fa-chip aviso">${esc(t('las unidades elegidas solo tienen {0}', ids.length))}</span>` : ''}: ${Object.keys(por).map(u => `<span class="fa-chip">U${u} × ${por[u]}</span>`).join(' ')}</p>
    <div class="field"><label for="convCod">${esc(t('Código para el alumnado'))}</label><div class="fa-copyrow"><input type="text" id="convCod" readonly value="${esc(cod)}"><button class="btn btn-ghost btn-sm" type="button" id="convCopCod">${ico('copy')}<span>${esc(t('Copiar'))}</span></button></div></div>
    <div class="field"><label for="convLink">${esc(t('Enlace directo (abre la app con el código ya puesto)'))}</label><div class="fa-copyrow"><input type="text" id="convLink" readonly value="${esc(enlaceConv(cod))}"><button class="btn btn-ghost btn-sm" type="button" id="convCopLink">${ico('copy')}<span>${esc(t('Copiar'))}</span></button></div></div>
    <div class="actions"><button class="btn btn-primary" type="button" id="convGuarda">${ico('save')}<span>${esc(t('Guardar en mi lista'))}</span></button><button class="btn btn-ghost" type="button" id="convSorteo">${ico('refresh')}<span>${esc(t('Cambiar el sorteo'))}</span></button><button class="btn btn-ghost" type="button" id="convPrueba">${ico('play')}<span>${esc(t('Probar como alumno'))}</span></button></div></div>`;
}
$('convU').addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (!b) return; const u = +b.dataset.u, s = new Set(CV.units); s.has(u) ? s.delete(u) : s.add(u); CV.units = [...s].sort((a, b) => a - b); pintaConv(); });
['convN', 'convK', 'convRev'].forEach(id => $(id).addEventListener('input', pintaConvOut));
$('convOut').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const c = convLeida(), cod = NU.codigoConv(c);
  if (b.id === 'convCopCod') copia(cod); else if (b.id === 'convCopLink') copia(enlaceConv(cod));
  else if (b.id === 'convSorteo') { CV.seed = uid().toUpperCase().slice(0, 4); pintaConvOut(); }
  else if (b.id === 'convGuarda') { if (PROF.convs.some(x => x.cod === cod)) return toast(t('Esa convocatoria ya está en tu lista')); PROF.convs.unshift({cod, tit: $('convTit').value.trim(), creada: Date.now()}); guardaProfYa(); pintaConv(); toast(t('Convocatoria guardada')); }
  else if (b.id === 'convPrueba') { if (S.eva && (S.eva.stage === 'examen' || S.eva.stage === 'revisa')) return toast(t('Ya tienes una evaluación en curso en este navegador')); evDeCodigo(cod); go(6); }
});
$('convLista').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cl != null) copia(enlaceConv(PROF.convs[+b.dataset.cl].cod));
  else if (b.dataset.cv != null) { PTAB = 'lote'; pintaProf(); $('evalC').value = PROF.convs[+b.dataset.cv].cod; pintaLote(); }
  else if (b.dataset.cq != null) { PROF.convs.splice(+b.dataset.cq, 1); guardaProfYa(); pintaConv(); }
});

/* ═══════════ PROFESORADO: evaluación en lote ═══════════ */
let ORD = {col: 'al', dir: 1}, LISTA = [], POS = 0, IA_PARAR = false;
const FILTROS = [['todas', 'Todas las entregas'], ['avisos', 'Con avisos'], ['pend', 'Caso pendiente de evaluar'], ['sincaso', 'Sin caso práctico'], ['bajo', 'Test por debajo de 5']];
const AV_TXT = {sello: 'fichero modificado después de generarse', rapido: 'respuestas muy rápidas (menos de 3 s por pregunta)', patron: 'siempre la misma opción', desconocidas: 'preguntas que no son de este banco', sim: 'errores muy coincidentes con otra entrega'};
function limpiaTxt(s, max) { return String(s ?? '').slice(0, max); }
/* valida y sanea un fichero de evaluación del alumnado; devuelve {e} o {error} */
async function validaEval(j, nombre) {
  if (!j || j.formato !== FORMATO_EVAL) return {error: 'no es un fichero de evaluación de esta app'};
  const c = NU.parseConv(j.conv && j.conv.codigo); if (!c) return {error: 'el código de convocatoria no es válido'};
  const a = j.alumno || {}, ap = limpiaTxt(a.apellidos, 80).trim(), no = limpiaTxt(a.nombre, 80).trim(); if (!ap || !no) return {error: 'faltan el nombre o los apellidos'};
  if (!Array.isArray(j.ids) || !Array.isArray(j.resp) || j.ids.length > 200 || j.resp.length > 200) return {error: 'las respuestas no tienen el formato esperado'};
  const {sello, ...resto} = j, selloOk = typeof sello === 'string' && sello === await sha256(canon(resto));
  const e = {key: evaClave({apellidos: ap, nombre: no}) + '|' + c.codigo, alumno: {apellidos: ap, nombre: no, grupo: limpiaTxt(a.grupo, 40), id: limpiaTxt(a.id, 40)}, conv: {codigo: c.codigo}, ids: j.ids.map(x => limpiaTxt(x, 20)),
    resp: j.resp.map(r => ({i: limpiaTxt(r.i, 20), o: r.o == null ? null : +r.o, cf: limpiaTxt(r.cf, 8), ms: Math.max(0, +r.ms || 0), fl: r.fl ? 1 : 0})), ini: +j.ini || 0, fin: +j.fin || 0, ms: Math.max(0, +j.ms || 0), lang: limpiaTxt(j.lang, 2),
    caso: j.caso && typeof j.caso.txt === 'string' ? {tit: limpiaTxt(j.caso.tit, 200), txt: limpiaTxt(j.caso.txt, 200000)} : null, sello: limpiaTxt(sello, 64), selloOk, fichero: limpiaTxt(nombre, 120)};
  return {e};
}
async function importaEval(files) {
  const log = $('evalLog'), add = (cls, m) => { const li = document.createElement('li'); li.className = cls; li.textContent = m; log.appendChild(li); };
  log.innerHTML = ''; let ok = 0;
  if (PROF.demo) { PROF.evals = []; PROF.gr = {}; PROF.demo = false; }
  for (const f of [...files].filter(f => /\.json$/i.test(f.name) || f.type === 'application/json')) {
    if (f.size > 8e6) { add('mal', `${f.name}: ${t('demasiado grande')}`); continue; }
    let j; try { j = JSON.parse(await f.text()); } catch { add('mal', `${f.name}: ${t('no es un JSON válido')}`); continue; }
    const r = await validaEval(j, f.name); if (r.error) { add('mal', `${f.name}: ${t(r.error)}`); continue; }
    const e = r.e, i = PROF.evals.findIndex(x => x.key === e.key);
    if (i >= 0) { const v = PROF.evals[i]; if (v.sello === e.sello) { add('aviso', `${f.name}: ${t('repetido, ya estaba cargado')}`); continue; } if (e.fin >= v.fin) { PROF.evals[i] = e; add('aviso', `${f.name}: ${t('sustituye a la entrega anterior de {0}', e.alumno.nombre + ' ' + e.alumno.apellidos)}`); ok++; } else add('aviso', `${f.name}: ${t('ya había una entrega posterior de {0}: se ignora', e.alumno.nombre + ' ' + e.alumno.apellidos)}`); continue; }
    PROF.evals.push(e); ok++; add(e.selloOk ? 'ok' : 'aviso', `${f.name}: ${e.selloOk ? '' : '⚠ ' + t(AV_TXT.sello) + ' · '}${e.alumno.apellidos}, ${e.alumno.nombre}`);
  }
  const l = document.createElement('li'); l.className = 'tot'; l.textContent = t('{0} entregas añadidas', ok); log.prepend(l);
  await guardaProfYa(); pintaLote();
}
const dz = $('dz');
dz.onclick = () => $('impEval').click(); dz.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('impEval').click(); } };
['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('on'); }));
['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('on'); }));
dz.addEventListener('drop', e => importaEval(e.dataTransfer.files));
$('impEval').onchange = e => { const f = [...e.target.files]; e.target.value = ''; importaEval(f); };
$('btnEvalDir').onclick = () => $('impEvalDir').click();
$('impEvalDir').onchange = e => { const f = [...e.target.files]; e.target.value = ''; importaEval(f); };

function filasEval() {
  const sel = $('evalC').value, q = norm($('evalQ').value), fl = $('evalF').value, sims = {};
  const grupos = {}; PROF.evals.forEach(e => { (grupos[e.conv.codigo] = grupos[e.conv.codigo] || []).push(e); });
  const pares = []; Object.values(grupos).forEach(g => { const al = g.map(e => ({key: e.key, ans: Object.fromEntries(NU.corrigeEval(e, ITEMS, 4).filas.map(f => [f.id, {o: f.o, ok: f.ok}]))})); NU.similitud(al).forEach(p => { pares.push(p); sims[p.a] = (sims[p.a] || 0) + 1; sims[p.b] = (sims[p.b] || 0) + 1; }); });
  let rows = PROF.evals.map(e => { const cf = NU.parseConv(e.conv.codigo) || {k: 4}, r = NU.corrigeEval(e, ITEMS, cf.k), g = PROF.gr[e.key] || {}, caso = g.ov != null && g.ov !== '' ? +g.ov : NU.notaCaso(g.rub, PROF.pesos), av = NU.avisosEval(r, e.ms); if (!e.selloOk) av.unshift('sello'); if (sims[e.key]) av.push('sim');
    return {e, r, g, caso, fin: NU.notaContinua(r.nota, caso, EVAL), av, nombre: `${e.alumno.apellidos}, ${e.alumno.nombre}`}; });
  const todas = rows; rows = rows.filter(x => (!sel || x.e.conv.codigo === sel) && (!q || norm(x.nombre).includes(q)) && (fl === 'todas' || (fl === 'avisos' ? x.av.length : fl === 'pend' ? x.e.caso && x.caso == null : fl === 'sincaso' ? !x.e.caso : x.r.nota < 5)));
  const cmp = {al: (a, b) => a.nombre.localeCompare(b.nombre, locale()), test: (a, b) => a.r.nota - b.r.nota, caso: (a, b) => (a.caso ?? -1) - (b.caso ?? -1), fin: (a, b) => (a.fin.nota ?? -1) - (b.fin.nota ?? -1), ms: (a, b) => a.e.ms - b.e.ms}[ORD.col];
  rows.sort((a, b) => cmp(a, b) * ORD.dir || a.nombre.localeCompare(b.nombre));
  return {rows, todas, pares};
}
function pintaLote() {
  const cods = [...new Set([...PROF.convs.map(c => c.cod), ...PROF.evals.map(e => e.conv.codigo)])], c0 = $('evalC').value, f0 = $('evalF').value;
  $('evalC').innerHTML = `<option value="">${esc(t('Todas'))}</option>` + cods.map(c => { const cv = PROF.convs.find(x => x.cod === c); return `<option value="${esc(c)}">${esc(cv && cv.tit ? cv.tit + ' · ' : '')}${esc(c)}</option>`; }).join(''); $('evalC').value = cods.includes(c0) ? c0 : '';
  $('evalF').innerHTML = FILTROS.map(([k, l]) => `<option value="${k}">${esc(t(l))}</option>`).join(''); $('evalF').value = f0 || 'todas';
  const {rows, pares} = filasEval(); LISTA = rows.map(x => x.e.key);
  const nota = x => x.r.nota, st = NU.estadistica(rows.map(nota)), stF = NU.estadistica(rows.map(x => x.fin.nota)), conCaso = rows.filter(x => x.e.caso).length, evaluados = rows.filter(x => x.caso != null).length, max = Math.max(1, ...st.hist);
  $('evalStats').innerHTML = !PROF.evals.length ? `<h3>${esc(t('Resumen'))}</h3><p class="empty">${esc(t('Aún no has cargado ninguna entrega.'))}</p>` : `<h3>${esc(t('Resumen'))} ${PROF.demo ? `<span class="fa-chip aviso">${esc(t('Clase SIMULADA: no son estudiantes reales'))}</span>` : ''}</h3>
    <div class="fa-stats"><div><b>${rows.length}</b><span>${esc(t('entregas'))}</span></div><div><b>${fmt2(st.media)}</b><span>${esc(t('media del test'))}</span></div><div><b>${fmt2(st.mediana)}</b><span>${esc(t('mediana'))}</span></div><div><b>${st.n ? Math.round(st.aprobados * 100) + ' %' : '—'}</b><span>${esc(t('con test ≥ 5'))}</span></div></div>
    <p class="help">${esc(t('{0} con caso práctico adjunto · {1} ya evaluados con rúbrica o nota manual · nota final media: {2}', conCaso, evaluados, fmt2(stF.media)))}</p>
    <div class="fa-hist" role="img" aria-label="${esc(t('Histograma de las notas del test: {0}', st.hist.map((v, i) => `${i}-${i + 1}: ${v}`).join(', ')))}">${st.hist.map((v, i) => `<span><i style="height:${Math.round(v / max * 100)}%"></i><small>${v || ''}</small><b>${i}–${i + 1}</b></span>`).join('')}</div>`;
  const th = (c, l) => `<th aria-sort="${ORD.col === c ? (ORD.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" class="fa-th" data-ord="${c}">${esc(t(l))}${ORD.col === c ? (ORD.dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`;
  $('evalTabla').innerHTML = rows.length ? `<div class="table-wrap fa-tw" tabindex="0" role="region" aria-label="${esc(t('Entregas'))}"><table><thead><tr>${th('al', 'Alumno')}${th('test', 'Test')}<th>${esc(t('C / I / B'))}</th>${th('caso', 'Caso')}${th('fin', 'Final')}${th('ms', 'Tiempo')}<th>${esc(t('Avisos'))}</th><th></th></tr></thead><tbody>
    ${rows.map(x => { const est = x.fin.estado; return `<tr class="${x.av.length ? 'fa-rev' : ''}"><td><b>${esc(x.nombre)}</b><br><small class="muted">${esc([x.e.alumno.grupo, x.e.alumno.id].filter(Boolean).join(' · ') || '—')}</small></td><td><b>${fmt2(x.r.nota)}</b></td><td>${x.r.c} / ${x.r.i} / ${x.r.b}</td>
      <td>${x.e.caso ? (x.caso == null ? `<span class="fa-chip aviso">${esc(t('pendiente'))}</span>` : fmt2(x.caso)) : '—'}</td><td>${est === 'ok' ? `<b>${fmt2(x.fin.nota)}</b>` : `<span class="muted">${esc(est === 'test_bajo' ? t('test < 5') : est === 'falta_caso' ? t('falta el caso') : '—')}</span>`}</td><td>${esc(mmss(x.e.ms / 1000))}</td>
      <td>${x.av.map(a => `<span class="fa-chip aviso" title="${esc(t(AV_TXT[a]))}">${esc(a === 'sello' ? t('modificado') : a === 'rapido' ? t('muy rápido') : a === 'patron' ? t('patrón') : a === 'sim' ? t('errores coincidentes') : t('banco ajeno'))}</span>`).join(' ') || '—'}</td>
      <td><button class="btn btn-ghost btn-sm" type="button" data-ev="${esc(x.e.key)}">${esc(t('Evaluar'))}</button></td></tr>`; }).join('')}</tbody></table></div>` : `<p class="empty">${esc(PROF.evals.length ? t('Ninguna entrega coincide con el filtro.') : t('Carga ficheros o prueba con una clase simulada.'))}</p>`;
  const nm = k => { const e = PROF.evals.find(x => x.key === k); return e ? `${e.alumno.apellidos}, ${e.alumno.nombre}` : k; };
  $('evalSim').innerHTML = `<h3>${esc(t('Coincidencia de errores entre entregas'))}</h3><p class="help">${esc(t('Mira solo las preguntas que dos personas fallaron a la vez y cuenta cuántas veces eligieron el mismo distractor. Es una señal estadística para revisar con calma, no una prueba de copia: también puede deberse a un distractor muy atractivo o a haber estudiado juntos.'))}</p>` + (pares.length ? `<ul class="fa-ul">${pares.map(p => `<li>${esc(nm(p.a))} ↔ ${esc(nm(p.b))}: ${esc(t('{0} de {1} errores compartidos con la misma opción (probabilidad por azar {2})', p.m, p.n, p.p < 1e-4 ? '< 0,0001' : p.p.toLocaleString(locale(), {maximumSignificantDigits: 2})))}</li>`).join('')}</ul>` : `<p class="empty">${esc(PROF.evals.length ? t('No hay parejas con coincidencias llamativas.') : '—')}</p>`);
}
$('evalQ').addEventListener('input', pintaLote); $('evalF').addEventListener('change', pintaLote); $('evalC').addEventListener('change', pintaLote);
$('evalTabla').addEventListener('click', e => {
  const o = e.target.closest('[data-ord]'); if (o) { ORD = ORD.col === o.dataset.ord ? {col: ORD.col, dir: -ORD.dir} : {col: o.dataset.ord, dir: 1}; pintaLote(); $('evalTabla').querySelector(`[data-ord="${ORD.col}"]`)?.focus(); return; }
  const b = e.target.closest('[data-ev]'); if (b) abreAlu(b.dataset.ev);
});
$('btnEvalLimpia').onclick = async () => { if (!PROF.evals.length) return; if (Date.now() - _olv > 4000) { _olv = Date.now(); $('evalEstado').textContent = t('Pulsa otra vez en 4 segundos para quitar todas las entregas y sus notas.'); return; } PROF.evals = []; PROF.gr = {}; PROF.demo = false; $('evalLog').innerHTML = ''; $('evalEstado').textContent = ''; await guardaProfYa(); pintaLote(); };

/* ── una entrega: respuestas, caso con rúbrica y nota final; navegar por la lista en curso ── */
const getE = k => PROF.evals.find(x => x.key === k);
function abreAlu(key) { POS = Math.max(0, LISTA.indexOf(key)); pintaAlu(); $('mAlu').classList.add('on'); $('aluCuerpo').querySelector('h3')?.focus(); }
function pintaAlu() {
  const key = LISTA[POS], e = getE(key); if (!e) { $('mAlu').classList.remove('on'); return; }
  const cf = NU.parseConv(e.conv.codigo) || {k: 4}, r = NU.corrigeEval(e, ITEMS, cf.k), g = PROF.gr[key] || {}, rub = g.rub || {}, av = NU.avisosEval(r, e.ms);
  $('aluPos').textContent = t('{0} de {1}', POS + 1, LISTA.length); $('aluPrev').disabled = POS === 0; $('aluNext').disabled = POS === LISTA.length - 1;
  const d = e.caso ? datosCodigo(e.caso.txt) : null;
  $('aluCuerpo').innerHTML = `<h3 tabindex="-1">${esc(e.alumno.apellidos)}, ${esc(e.alumno.nombre)} ${PROF.demo ? `<span class="fa-chip aviso">${esc(t('simulado'))}</span>` : ''}</h3>
    <p class="help">${esc([e.alumno.grupo, e.alumno.id].filter(Boolean).join(' · '))} · ${esc(t('entregado el {0}', fecha(e.fin)))} · <code class="fa-code">${esc(e.conv.codigo)}</code> · ${esc(t('sello {0}', sello4(e.sello)))} ${e.selloOk ? '✓' : `<span class="fa-chip error">${esc(t(AV_TXT.sello))}</span>`}</p>
    ${av.map(a => `<p class="aviso">${esc(t(AV_TXT[a]))}</p>`).join('')}
    <h4 class="fa-h3">${esc(t('Test'))}</h4><div class="fa-stats"><div><b>${r.c}</b><span>${esc(t('correctas'))}</span></div><div><b>${r.i}</b><span>${esc(t('incorrectas'))}</span></div><div><b>${r.b}</b><span>${esc(t('en blanco'))}</span></div><div class="fa-nota"><b>${fmt2(r.nota)}</b><span>${esc(t('nota sobre 10'))}</span></div></div>
    <p class="fa-formula"><code class="fa-code">((${r.c} − ${r.i} / ${cf.k}) / ${r.n}) · 10 = ${fmt2(r.nota)}</code></p>
    <details class="fa-exp"><summary>${esc(t('Ver las {0} respuestas', r.filas.length))}</summary><div class="table-wrap"><table><thead><tr><th>#</th><th>${esc(t('Pregunta'))}</th><th>${esc(t('Respondió'))}</th><th>${esc(t('Seguridad'))}</th><th>${esc(t('Tiempo'))}</th></tr></thead><tbody>
      ${r.filas.map((q, j) => { const x = txOf(itemPorId(q.id)); return `<tr class="${q.o != null && !q.ok ? 'fa-rev' : ''}"><td>${j + 1}${q.fl ? ' ⚑' : ''}</td><td><span class="fa-qs">${esc(x[0])}</span><br><small class="muted">${esc(t('Correcta: {0}', x[1 + q.c]))}</small></td><td>${q.o == null ? '—' : (q.ok ? '✓ ' : '✗ ') + esc(x[1 + q.o])}</td><td>${esc(q.cf ? t(({seguro: 'Seguro', dudo: 'Dudo', azar: 'Lo adivino'})[q.cf] || q.cf) : '—')}</td><td>${esc(mmss(q.ms / 1000))}</td></tr>`; }).join('')}</tbody></table></div></details>
    <h4 class="fa-h3" style="margin-top:18px">${esc(t('Caso práctico'))}</h4>
    ${e.caso ? `<p><b>${esc(e.caso.tit || t('Sin título'))}</b> · <span class="fa-chip">${esc(t('{0} palabras', nf(d.palabras)))}</span> <span class="fa-chip">${esc(t('{0} citas en el texto', d.citas))}</span> <span class="fa-chip">${esc(d.seccion ? t('{0} referencias en la bibliografía', d.refs) : t('Sin apartado de bibliografía'))}</span> <span class="fa-chip">${esc(t('{0} DOI', d.doi))}</span></p>
      <details class="fa-exp"><summary>${esc(t('Leer el texto del caso'))}</summary><pre class="fa-pre">${esc(e.caso.txt)}</pre></details>
      <p class="help">${esc(t('Rúbrica con los ocho criterios de la guía (0–10). La guía no da pesos: por defecto valen todos igual; puedes cambiarlos abajo.'))}</p>
      <div class="fa-rub">${EVAL.criterios.map(c => `<div class="fa-rub-r"><label for="rb_${c.id}"><b>${c.id}</b> ${esc(critNombre(c.id))}</label><input type="range" id="rb_${c.id}" min="0" max="10" step="0.5" value="${rub[c.id] ?? 0}" data-rub="${c.id}" ${rub[c.id] == null ? 'class="vacio"' : ''}><input type="number" min="0" max="10" step="0.5" value="${rub[c.id] ?? ''}" data-rubn="${c.id}" aria-label="${esc(t('Nota de {0}', c.id))}" placeholder="—"></div>`).join('')}</div>
      <details class="fa-exp"><summary>${esc(t('Pesos de los criterios'))}</summary><div class="fa-pesos">${EVAL.criterios.map(c => `<label>${c.id} <input type="number" min="0" max="10" step="0.5" value="${PROF.pesos[c.id] ?? 1}" data-peso="${c.id}"></label>`).join('')}</div></details>
      <div class="actions"><button class="btn btn-ghost btn-sm" id="aluIA" type="button">${ico('sparkles')}<span>${esc(g.fb ? t('Repetir el borrador con IA') : t('Borrador de comentarios con IA'))}</span></button></div><p class="help" id="aluIAest" role="status"></p><div id="aluFb">${fbHtml(g.fb, e)}</div>` : `<p class="empty">${esc(t('Esta entrega no incluye caso práctico.'))}</p>`}
    <div class="field"><label for="aluCom">${esc(t('Comentario para el alumno'))}</label><textarea id="aluCom" rows="4">${esc(g.com || '')}</textarea></div>
    <div class="grid2"><div class="field"><label for="aluOv">${esc(t('Nota del caso fijada a mano (opcional, 0-10)'))}</label><input type="number" id="aluOv" min="0" max="10" step="0.01" value="${g.ov ?? ''}"></div><div id="aluNota" aria-live="polite"></div></div>`;
  notaAlu();
}
function notaAlu() {
  const key = LISTA[POS], e = getE(key); if (!e || !$('aluNota')) return; const cf = NU.parseConv(e.conv.codigo) || {k: 4}, r = NU.corrigeEval(e, ITEMS, cf.k), g = PROF.gr[key] || {};
  const rubN = NU.notaCaso(g.rub, PROF.pesos), caso = g.ov != null && g.ov !== '' ? +g.ov : rubN, fin = NU.notaContinua(r.nota, caso, EVAL);
  $('aluNota').innerHTML = `<p style="margin-top:28px"><span class="fa-chip">${esc(t('Caso por rúbrica: {0}', fmt2(rubN)))}</span> <span class="fa-chip ${fin.estado === 'ok' ? 'ok' : 'aviso'}">${esc(fin.estado === 'ok' ? t('Nota final (70 % test + 30 % caso): {0}', fmt2(fin.nota)) : fin.estado === 'test_bajo' ? t('Test por debajo de 5: la guía no dice cómo queda') : t('Falta la nota del caso'))}</span></p>`;
}
const fbHtml = (fb, e) => !fb ? '' : `<div class="fa-val"><p><b>${esc(t('Borrador de la IA (revísalo: no es una nota)'))}</b></p><p>${esc(fb.resumen)}</p>${fb.crit.map(c => c.falta ? '' : `<p><b>${c.id}.</b> ${esc(c.fort)} ${esc(c.mej)} ${c.ev ? (c.evOk ? `<span class="help">✓ «${esc(c.ev)}»</span>` : `<span class="help">⚠ ${esc(t('cita no verificada en el texto'))}</span>`) : ''}</p>`).join('')}<div class="actions"><button class="btn btn-ghost btn-sm" id="aluCopFb" type="button">${esc(t('Copiar al comentario'))}</button></div></div>`;
const grDe = key => PROF.gr[key] || (PROF.gr[key] = {});
$('aluCuerpo').addEventListener('input', e => {
  const key = LISTA[POS], tg = e.target, g = grDe(key);
  if (tg.dataset.rub || tg.dataset.rubn) {
    const id = tg.dataset.rub || tg.dataset.rubn, v = tg.value === '' ? null : Math.min(10, Math.max(0, +tg.value)); g.rub = {...(g.rub || {}), [id]: v};
    const r = $('rb_' + id), n = $('aluCuerpo').querySelector(`[data-rubn="${id}"]`); if (tg.dataset.rub) { n.value = v; r.classList.remove('vacio'); } else { r.value = v ?? 0; r.classList.toggle('vacio', v == null); }
  } else if (tg.dataset.peso) PROF.pesos[tg.dataset.peso] = Math.max(0, +tg.value || 0);
  else if (tg.id === 'aluCom') g.com = tg.value; else if (tg.id === 'aluOv') g.ov = tg.value === '' ? null : Math.min(10, Math.max(0, +tg.value)); else return;
  guardaProf(); notaAlu();
});
$('aluCuerpo').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const key = LISTA[POS];
  if (b.id === 'aluCopFb') { const g = grDe(key); g.com = (g.com ? g.com + '\n\n' : '') + g.fb.resumen + '\n' + g.fb.crit.filter(c => !c.falta && (c.fort || c.mej)).map(c => `${c.id}. ${c.fort} ${c.mej}`).join('\n'); guardaProf(); $('aluCom').value = g.com; toast(t('Copiado al comentario')); }
  else if (b.id === 'aluIA') { const est = $('aluIAest'); b.disabled = true; try { await iaEntrega(key, est); pintaAlu(); } catch (er) { est.textContent = er.message; } b.disabled = false; }
});
$('aluPrev').onclick = () => { if (POS > 0) { POS--; pintaAlu(); $('aluCuerpo').scrollTop = 0; $('aluCuerpo').querySelector('h3')?.focus(); } };
$('aluNext').onclick = () => { if (POS < LISTA.length - 1) { POS++; pintaAlu(); $('aluCuerpo').querySelector('h3')?.focus(); } };
_cierres.mAlu = () => { guardaProfYa(); if (step === 5) pintaLote(); };

/* ── IA: borradores de comentarios del caso (la IA propone, el código comprueba las citas y quita las notas; el profesorado decide) ── */
async function fbIA(txtOriginal, nombre) {
  const {t: tx} = scrub(txtOriginal, nombre), d = datosCodigo(txtOriginal);
  let raw = await llamaIA(PROMPT_FB(tx, d), 4000);
  if (NU.tieneNota(JSON.stringify(raw))) raw = await llamaIA(PROMPT_FB(tx, d) + '\n\nIMPORTANTE: tu respuesta anterior incluía una nota o calificación. Repite el feedback SIN ninguna nota, puntuación ni porcentaje.', 4000);
  return procesaFb(raw, txtOriginal);
}
async function iaEntrega(key, est) {
  const e = getE(key); if (!e || !e.caso) return; if (wc(e.caso.txt) < 150) throw new Error(t('Este caso tiene menos de unas 150 palabras: no se comenta'));
  if (!pideClave()) throw new Error(t('Pega tu clave de IA para continuar')); const nm = `${e.alumno.nombre} ${e.alumno.apellidos}`, {t: tx, n} = scrub(e.caso.txt, nm); if (!(await pideEnvio(tx, n))) throw new Error('');
  est.innerHTML = '<span class="spin"></span> ' + esc(t('Leyendo el caso…')); grDe(key).fb = await fbIA(e.caso.txt, nm); await guardaProfYa(); est.textContent = '';
}
$('btnEvalIA').onclick = async () => {
  if (busy) return; const st = $('evalEstado');
  const pend = PROF.evals.filter(e => LISTA.includes(e.key) && e.caso && wc(e.caso.txt) >= 150 && !(PROF.gr[e.key] || {}).fb);
  if (!pend.length) return toast(t('No hay casos pendientes de borrador entre las entregas que ves'));
  if (!pideClave()) return; const todo = pend.map(e => scrub(e.caso.txt, `${e.alumno.nombre} ${e.alumno.apellidos}`)); if (!(await pideEnvio(todo.map(x => x.t).join('\n\n———\n\n'), todo.reduce((s, x) => s + x.n, 0)))) return;
  busy = true; IA_PARAR = false; $('btnEvalIA').disabled = true; let hechos = 0;
  try { for (const e of pend) { if (IA_PARAR) break; st.innerHTML = `<span class="spin"></span> ${esc(t('Comentando {0} de {1}…', hechos + 1, pend.length))} <button class="btn btn-ghost btn-sm" type="button" id="iaParar">${esc(t('Parar'))}</button>`; $('iaParar').onclick = () => { IA_PARAR = true; };
      grDe(e.key).fb = await fbIA(e.caso.txt, `${e.alumno.nombre} ${e.alumno.apellidos}`); hechos++; await guardaProfYa(); }
    st.textContent = t('{0} borradores listos: ábrelos desde «Evaluar». Son borradores, no notas.', hechos); }
  catch (er) { st.textContent = `${er.message} (${t('{0} borradores guardados', hechos)})`; toast(er.message, 8000); }
  finally { busy = false; $('btnEvalIA').disabled = false; pintaLote(); }
};

/* ── exportaciones: notas en CSV e informes individuales en ZIP de Word ── */
$('btnEvalCsv').onclick = () => {
  const {rows} = filasEval(); if (!rows.length) return toast(t('No hay entregas que exportar'));
  const n = x => x == null ? '' : fmt2(x);
  dl(`notas_${CURSO.codigo}.csv`, csvDe([t('apellidos'), t('nombre'), t('grupo'), t('identificador'), t('convocatoria'), t('correctas'), t('incorrectas'), t('en blanco'), t('nota test'), t('nota caso'), t('nota final'), t('estado'), t('avisos'), t('entregado')],
    rows.map(x => [x.e.alumno.apellidos, x.e.alumno.nombre, x.e.alumno.grupo, x.e.alumno.id, x.e.conv.codigo, x.r.c, x.r.i, x.r.b, n(x.r.nota), n(x.caso), n(x.fin.nota), x.fin.estado, x.av.map(a => t(AV_TXT[a])).join(' | '), fecha(x.e.fin)])), 'text/csv;charset=utf-8');
};
function informeMd(x) {
  const e = x.e, cf = NU.parseConv(e.conv.codigo) || {k: 4}, c1 = s => String(s).replace(/\|/g, '/').replace(/\n/g, ' ');
  let m = `## ${t('Test')}\n- ${t('Correctas: {0} · incorrectas: {1} · en blanco: {2}', x.r.c, x.r.i, x.r.b)}\n- ${t('Fórmula de la guía: ((correctas − incorrectas / {0}) / preguntas) · 10 = {1}', cf.k, fmt2(x.r.nota))}\n\n| # | ${t('Pregunta')} | ${t('Tu respuesta')} | ${t('Correcta')} | |\n|---|---|---|---|---|\n`;
  x.r.filas.forEach((q, j) => { const tx = txOf(itemPorId(q.id)); m += `| ${j + 1} | ${c1(tx[0]).slice(0, 110)} | ${q.o == null ? '—' : c1(tx[1 + q.o]).slice(0, 70)} | ${c1(tx[1 + q.c]).slice(0, 70)} | ${q.o == null ? '—' : q.ok ? '✓' : '✗'} |\n`; });
  if (e.caso) { const rb = (x.g.rub || {}); m += `\n## ${t('Caso práctico')}\n` + EVAL.criterios.map(c => `- ${c.id}. ${critNombre(c.id)}: ${rb[c.id] == null ? '—' : fmt2(rb[c.id])}`).join('\n') + `\n- ${t('Nota del caso')}: ${fmt2(x.caso)}\n`; }
  if (x.g.com) m += `\n## ${t('Comentario del profesorado')}\n${x.g.com}\n`;
  if (x.fin.estado === 'ok') m += `\n## ${t('Nota final')}\n**${fmt2(x.fin.nota)}** (${t('70 % test + 30 % caso')})\n`;
  return m;
}
$('btnEvalZip').onclick = async () => {
  const {rows} = filasEval(); if (!rows.length) return toast(t('No hay entregas que exportar')); const st = $('evalEstado'), fich = {};
  try { let i = 0; for (const x of rows) { st.innerHTML = '<span class="spin"></span> ' + esc(t('Escribiendo informes ({0} de {1})…', ++i, rows.length));
      fich[`informe_${slugN(x.e.alumno.apellidos)}_${slugN(x.e.alumno.nombre)}.docx`] = await wordDeMarkdown(informeMd(x), {titulo: `${x.e.alumno.nombre} ${x.e.alumno.apellidos}`, subtitulo: `${CURSO.codigo} ${CURSO.nombre[LANG] || CURSO.nombre.es} · ${x.e.conv.codigo}`, pie: t('Informe orientativo generado con {0}: la calificación definitiva la fija el profesorado.', APP_NAME)}); }
    dl(`informes_${CURSO.codigo}.zip`, await zipDe(fich), 'application/zip'); st.textContent = t('{0} informes en el ZIP', rows.length); }
  catch (er) { st.textContent = er.message; }
};

/* ── clase simulada para probar el panel sin datos reales ── */
$('btnEvalEj').onclick = async () => {
  const R = NU.mulberry32(8059), gauss = () => Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(2 * Math.PI * R()), conf = NU.parseConv(NU.codigoConv({N: 18, k: 4, units: [1, 2, 3, 4, 5, 6, 7, 8, 9], rev: true, seed: 'DEMO'}));
  const ej = EJ_CASO[LANG] || EJ_CASO.es, evals = []; let base = Date.now() - 3600e3;
  for (let s = 0; s < 24; s++) {
    const al = {apellidos: 'Simulado', nombre: 'Alumno ' + String(s + 1).padStart(2, '0'), grupo: s % 2 ? 'B' : 'A', id: 'SIM' + String(s + 1).padStart(3, '0')}, ids = NU.examenIds(ITEMS, conf, evaClave(al)), th = gauss() * 1.1 + 0.4;
    let resp = ids.map(id => { const it = itemPorId(id), ok = R() < NU.sigm(th - NU.dif(it) * 1.2), mal = [0, 1, 2, 3].filter(j => j !== it.c), o = R() < 0.07 ? null : ok ? it.c : mal[Math.floor(R() * 3)]; return {i: id, o, cf: o == null ? '' : ok ? 'seguro' : 'dudo', ms: Math.round(25000 + R() * 60000), fl: 0}; });
    if (s === 6) { const prev = Object.fromEntries(evals[5].resp.map(r => [r.i, r])); resp = ids.map(id => ({...prev[id], ms: Math.round(30000 + R() * 30000)})); }   // copia de la entrega anterior
    if (s === 8) resp = resp.map(r => ({...r, ms: 1200})); if (s === 9) resp = resp.map(r => ({...r, o: 0, cf: 'azar'}));
    const f = {formato: FORMATO_EVAL, app: APP_NAME, curso: CURSO.codigo, conv: {codigo: conf.codigo}, alumno: al, ids, resp, ini: base, fin: base + 25 * 60000, ms: resp.reduce((a, r) => a + r.ms, 0), lang: LANG, caso: s < 6 ? {tit: ej.tit + ' (' + (s + 1) + ')', txt: ej.txt} : null}; base += 90000;
    f.sello = await sha256(canon(f)); const v = await validaEval(JSON.parse(JSON.stringify(f)), `evaluacion_simulado_alumno_${s + 1}.json`); evals.push(v.e);
  }
  PROF.evals = evals; PROF.gr = {}; PROF.demo = true; await guardaProfYa(); $('evalLog').innerHTML = ''; pintaLote(); toast(t('Clase simulada cargada: no son estudiantes reales'));
};
document.addEventListener('keydown', e => { if (PROF && step === 5 && $('mAlu').classList.contains('on') && e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { (e.key === 'ArrowRight' ? $('aluNext') : $('aluPrev')).click(); e.preventDefault(); } });

/* analítica de las preguntas: las entregas de evaluación también cuentan (primera respuesta de cada persona a cada pregunta) */
const evalComoEventos = () => (PROF ? PROF.evals : []).map(e => ({seud: e.key, ev: e.resp.map(r => { const it = itemPorId(r.i); return it ? {i: r.i, u: it.u, o: r.o, c: r.o != null && r.o === it.c ? 1 : 0, cf: r.cf, d: 0} : null; }).filter(Boolean)}));
