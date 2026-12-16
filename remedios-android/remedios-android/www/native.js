/* Capa nativa para Android: programa alarmas del sistema para cada remedio.
   Solo se activa dentro de la app; en un navegador no hace nada.
   Usa dos canales: "alarma" (suena y vibra) y "silencio" (aviso sin sonido). */
(function () {
'use strict';
var cap = window.Capacitor;
if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) return;
var LN;
try { LN = cap.registerPlugin('LocalNotifications'); } catch (e) { return; }

var CH_ALARM = 'alarma', CH_QUIET = 'silencio';
var MIN = 60000, FOLLOW = [0, 5, 10, 20];   /* aviso a la hora y repeticiones a los 5, 10 y 20 min */
var cur = { meds: null, settings: null };
var lastSig = '', busy = false, again = false, initP = null;
var okNotif = false, okExact = true, bar = null, barMsg = null;

/* Android ya hace sonar la alarma: se ocultan los controles de sonido de la versión web. */
try {
  var css = document.createElement('style');
  css.textContent = '#soundBtn,#alertBtn,#hint{display:none!important}';
  document.head.appendChild(css);
} catch (e) {}

function pad(n) { return String(n).padStart(2, '0'); }
function hm(ts) { var d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function toMin(s) { var p = String(s).split(':'); return Number(p[0]) * 60 + Number(p[1]); }
function inQuiet(ts, st) {
  if (!st || !st.quietOn) return false;
  var d = new Date(ts), m = d.getHours() * 60 + d.getMinutes();
  var a = toMin(st.quietFrom), b = toMin(st.quietTo);
  if (a === b) return false;
  return a < b ? (m >= a && m < b) : (m >= a || m < b);
}
function nextQuietEnd(ts, st) {
  var p = String(st.quietTo).split(':'), d = new Date(ts);
  d.setHours(Number(p[0]), Number(p[1]), 0, 0);
  if (d.getTime() <= ts) d.setDate(d.getDate() + 1);
  return d.getTime();
}
function hash(s) {
  var h = 7;
  for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 100000;
}

function note(id, t, channel, title, body) {
  return {
    id: id, title: title, body: body, channelId: channel,
    schedule: { at: new Date(t), allowWhileIdle: true },
    isExactNotification: okExact, autoCancel: true
  };
}

function buildList(now) {
  var out = [], st = cur.settings;
  (cur.meds || []).forEach(function (m) {
    var base = hash(m.id) * 10, k = 0, endDone = false;
    var body = (m.dose ? m.dose + ' · ' : '') + 'Programado a las ' + hm(m.nextDue);
    FOLLOW.forEach(function (o) {
      var t = m.nextDue + o * MIN;
      if (t <= now + 2000) return;
      var q = inQuiet(t, st);
      out.push(note(
        base + k++, t, q ? CH_QUIET : CH_ALARM,
        o === 0 ? 'Toca tomar ' + m.name : 'Sigue pendiente: ' + m.name,
        q ? body + '. Horario de silencio: sin sonido.' : body
      ));
      if (q && !endDone) {
        endDone = true;
        var e = nextQuietEnd(t, st);
        if (e > now + 2000) {
          out.push(note(base + k++, e, CH_ALARM, 'Sigue pendiente: ' + m.name, 'Terminó tu horario de silencio. ' + body));
        }
      }
    });
    /* Si ya estaba atrasado cuando empezó el silencio, avisa cuando termine. */
    if (!endDone && m.nextDue <= now && inQuiet(now, st)) {
      var e2 = nextQuietEnd(now, st);
      if (e2 > now + 2000) {
        out.push(note(base + k++, e2, CH_ALARM, 'Sigue pendiente: ' + m.name, 'Terminó tu horario de silencio. ' + body));
      }
    }
  });
  return out;
}

function paintBar() {
  var list = document.getElementById('list');
  if (!list) return;
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'hint';
    barMsg = document.createElement('span');
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn primary'; btn.textContent = 'Activar alarmas';
    btn.addEventListener('click', askPerms);
    bar.appendChild(barMsg); bar.appendChild(btn);
    list.parentNode.insertBefore(bar, list);
  }
  var need = !okNotif || !okExact;
  bar.hidden = !need;
  if (need) {
    barMsg.textContent = !okNotif
      ? 'Para que las alarmas suenen con la app cerrada, permite las notificaciones.'
      : 'Falta permitir "Alarmas y recordatorios" para que suenen a la hora exacta.';
  }
}

async function refreshPerms() {
  try { var p = await LN.checkPermissions(); okNotif = p.display === 'granted'; } catch (e) { okNotif = false; }
  try { var x = await LN.checkExactNotificationSetting(); okExact = x.exact_alarm === 'granted'; } catch (e) { okExact = true; }
  paintBar();
}

async function askPerms() {
  try {
    if (!okNotif) { var r = await LN.requestPermissions(); okNotif = r.display === 'granted'; }
    if (okNotif && !okExact) { await LN.changeExactNotificationSetting(); }
  } catch (e) {}
  await refreshPerms();
  lastSig = '';
  sync();
}

async function setupChannels() {
  await LN.createChannel({
    id: CH_ALARM, name: 'Alarma de remedios', description: 'Suena cuando toca un remedio.',
    importance: 5, visibility: 1, vibration: true
  });
  await LN.createChannel({
    id: CH_QUIET, name: 'Avisos en silencio', description: 'Aviso sin sonido durante el horario de silencio.',
    importance: 2, visibility: 1, vibration: false
  });
}

function init() {
  if (initP) return initP;
  initP = (async function () {
    try { await setupChannels(); } catch (e) {}
    await refreshPerms();
  })();
  return initP;
}

async function sync() {
  if (!cur.meds) return;
  var sig = JSON.stringify([
    cur.settings,
    cur.meds.map(function (m) { return [m.id, m.name, m.dose, m.nextDue]; }),
    okNotif, okExact
  ]);
  if (sig === lastSig) return;
  if (busy) { again = true; return; }
  busy = true; lastSig = sig;
  try {
    if (okNotif) {
      var pend = await LN.getPending();
      if (pend.notifications && pend.notifications.length) {
        await LN.cancel({ notifications: pend.notifications.map(function (n) { return { id: n.id }; }) });
      }
      var list = buildList(Date.now());
      if (list.length) await LN.schedule({ notifications: list });
    }
  } catch (e) { lastSig = ''; }
  busy = false;
  if (again) { again = false; sync(); }
}

/* La app llama a este gancho cada vez que cambian los remedios o el horario de silencio. */
window.onMedsRendered = function (meds, settings) {
  if (meds === null) return;   /* todavía cargando: no tocar las alarmas */
  cur.meds = meds; cur.settings = settings;
  init().then(sync);
};

document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'visible' && initP) {
    refreshPerms().then(function () { lastSig = ''; sync(); });
  }
});
})();
