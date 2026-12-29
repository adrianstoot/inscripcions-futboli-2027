// Apps Script V8. PRIMARY and COPY are private script properties.
// Only the project owner configures recipients. No public read operation.
function reply_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function clean_(raw, size) {
  if (typeof raw !== 'string' || raw.length > size || /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff@<>]|https?:|www\./i.test(raw)) return '';
  const value = raw.normalize('NFC').replace(/\s+/g,' ').trim();
  return /[\p{L}\p{N}]/u.test(value) ? value : '';
}

function key_(team, a, b) {
  const members = [a.toLowerCase(), b.toLowerCase()].sort();
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
      JSON.stringify([team.toLowerCase(), members]), Utilities.Charset.UTF_8);
  return 'F27_' + Utilities.base64EncodeWebSafe(bytes).slice(0,32);
}

function notify_(db, key, row) {
  if (row.sent) return;
  const to = db.getProperty('PRIMARY');
  const copy = row.dual ? db.getProperty('COPY') : '';
  if (!to || (row.dual && !copy)) return;
  try {
    if (MailApp.getRemainingDailyQuota() < (copy ? 2 : 1)) return;
    const message = {
      to: to,
      name: 'Futbolí 2027 · Inscripcions',
      subject: (row.test ? '[PROVA · NO INSCRIURE] ' : '') +
        'Futbolí 2027 · ' + row.team + ' · ' + row.ref,
      body: [
        row.test ? 'PROVA TÈCNICA · NO INSCRIURE' : 'NOVA INSCRIPCIÓ · FUTBOLÍ 2027',
        '', 'Parella: ' + row.team, 'Jugador/a 1: ' + row.a, 'Jugador/a 2: ' + row.b,
        '', 'Quota: 10 € per parella. Pagament al casal.',
        'Data: ' + Utilities.formatDate(new Date(row.at),'Europe/Madrid','dd/MM/yyyy HH:mm'),
        'Referència: ' + row.ref
      ].join('\n')
    };
    if (copy) message.bcc = copy;
    MailApp.sendEmail(message);
    row.sent = true;
    db.setProperty(key, JSON.stringify(row));
  } catch (error) {
    console.warn('Avís pendent ' + row.ref);
  }
}

function doPost(e) {
  if (!e || !e.postData || e.postData.length > 4096) return reply_({error:'invalid'});
  const data = e.parameter || {};
  const team = clean_(data.team, 60), a = clean_(data.a, 80), b = clean_(data.b, 80);
  if (!team || !a || !b || data.website || data.event !== 'futboli-2027') return reply_({error:'invalid'});
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(9000)) return reply_({error:'busy'});
  try {
    const db = PropertiesService.getScriptProperties();
    if (!db.getProperty('PRIMARY')) return reply_({error:'setup'});
    const key = key_(team, a, b);
    const previous = db.getProperty(key);
    let row;
    if (previous) {
      row = JSON.parse(previous);
    } else {
      const now = Date.now();
      const recent = JSON.parse(db.getProperty('RECENT') || '[]').filter(t => now - t < 60000);
      if (recent.length >= 15) return reply_({error:'busy'});
      db.setProperty('RECENT', JSON.stringify(recent.concat(now)));
      const test = /^PROVA-GC-/i.test(team) && a === 'Prova Tècnica' && b === 'No Inscriure';
      const ref = 'F27-' + Utilities.getUuid().slice(0,8).toUpperCase();
      row = {team, a, b, test, at:now, ref, sent:false, dual:!test && !!db.getProperty('COPY')};
      db.setProperty(key, JSON.stringify(row));
    }
    notify_(db, key, row);
    return reply_({ok:true, ref:row.ref, notified:row.sent});
  } catch (error) {
    return reply_({error:'busy'});
  } finally {
    lock.releaseLock();
  }
}

// Private time trigger. Retry unsent notifications without resending older tests.
function reintentarPendientes() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return;
  try {
    const db = PropertiesService.getScriptProperties();
    const props = db.getProperties();
    let attempts = 0;
    for (const key of Object.keys(props)) {
      if (!key.startsWith('F27_')) continue;
      const row = JSON.parse(props[key]);
      if (!row.sent) {
        notify_(db, key, row);
        if (++attempts >= 5) break;
      }
    }
  } finally {
    lock.releaseLock();
  }
}
