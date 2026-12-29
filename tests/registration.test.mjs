import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../backend/Code.gs',import.meta.url), 'utf8');
const input = {event:'futboli-2027',team:'Parella d’or',a:'Àlex Prova',b:'Lluïsa Prova'};

function service() {
  const values = new Map([['PRIMARY','primary@example.invalid']]);
  const mail = [];
  const ctx = {
    console: {warn() {}},
    Utilities: {
      getUuid: randomUUID, formatDate: d => d.toISOString(),
      DigestAlgorithm:{}, Charset:{},
      computeDigest: (_,data) => createHash('sha256').update(data).digest(),
      base64EncodeWebSafe: bytes => bytes.toString('base64url')
    },
    ContentService:{createTextOutput:s=>({setMimeType:()=>JSON.parse(s)}),MimeType:{}},
    PropertiesService:{getScriptProperties:()=>({
      getProperty:k=>values.get(k), setProperty:(k,v)=>values.set(k,v),
      getProperties:()=>Object.fromEntries(values)
    })},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    MailApp:{getRemainingDailyQuota:()=>100, sendEmail:message=>mail.push(message)}
  };
  runInNewContext(source,ctx);
  const post = overrides => ctx.doPost({parameter:{...input,...overrides},postData:{length:120}});
  const rows = () => [...values].filter(([key])=>key.startsWith('F27_')).map(([,row])=>JSON.parse(row));
  return {ctx,values,mail,post,rows};
}

test('A repeated submission with spacing, case or order changes gets one receipt',()=>{
  const {post,mail,rows} = service();
  const first = post({});
  assert.equal(first.notified,true);
  assert.match(first.ref,/^F27-[A-F0-9]{8}$/);
  assert.equal(post({team:'  parella   D’OR ', b: input.a, a: input.b}).ref,first.ref);
  assert.equal(mail.length,1);
  assert.equal(rows().length,1);
  assert.equal(mail[0].to,'primary@example.invalid');
  assert.equal(mail[0].bcc,undefined);
  assert.match(mail[0].body,/Lluïsa Prova/);
  assert.equal(JSON.stringify(first).includes(input.b),false);
});

test('Persist before sending and resume only pending messages after an outage',()=>{
  const {post,ctx,rows,mail,values} = service();
  const sender = ctx.MailApp.sendEmail;
  ctx.MailApp.sendEmail=()=>{throw new Error('unavailable')};
  const principal=post({});
  assert.equal(principal.ok,true);
  assert.equal(principal.notified,false);
  assert.equal(rows()[0].ref,principal.ref);
  values.set('COPY','copy@example.invalid');
  ctx.MailApp.sendEmail=sender;
  ctx.reintentarPendientes();
  ctx.reintentarPendientes();
  assert.equal(mail.length,1);
  assert.equal(mail[0].bcc,undefined);
  assert.equal(rows()[0].sent,true);
});

test('Production uses two fixed addresses, including after a quota failure',()=>{
  const {ctx,post,values,mail}=service();
  values.set('COPY','copy@example.invalid');
  ctx.MailApp.getRemainingDailyQuota=()=>1;
  const r = post({to:'untrusted@example.invalid',_cc:'fake@example.invalid'});
  assert.equal(mail.length,0);
  assert.equal(r.notified,false);
  ctx.MailApp.getRemainingDailyQuota=()=>100;
  ctx.reintentarPendientes();
  assert.equal(mail.length,1);
  assert.equal(mail[0].to,'primary@example.invalid,copy@example.invalid');
  assert.equal(mail[0].bcc,undefined);
  assert.equal(mail[0].cc,undefined);
});

test('Diagnostic entries can never reach the second address',()=>{
  const {post,values,mail}=service();
  values.set('COPY','copy@example.invalid');
  post({team:'PROVA-GC-00',a:'Prova Tècnica',b:'No Inscriure'});
  assert.match(mail[0].subject,/NO INSCRIURE/);
  assert.equal(mail[0].to,'primary@example.invalid');
  assert.equal(mail[0].bcc,undefined);
});

test('Invalid, blank and bot entries never send or store a registration',()=>{
  const {post,mail,rows}=service();
  for(const entry of [{a:' '},{b:''},{team:'\nBcc: spam'},{a:'a'.repeat(81)},{team:'https://test'},{website:'bot'},{event:'other'}]){
    assert.equal(post(entry).error,'invalid');
  }
  assert.equal(mail.length,0);
  assert.equal(rows().length,0);
});

test('No receipt on failure to save, missing configuration or busy service',()=>{
  const {post,ctx,mail,values}=service();
  values.delete('PRIMARY');
  assert.equal(post().error,'setup');
  values.set('PRIMARY','primary@example.invalid');
  ctx.PropertiesService.getScriptProperties=()=>{throw new Error('no storage')};
  assert.equal(post().error,'busy');
  ctx.LockService.getScriptLock=()=>({tryLock:()=>false});
  assert.equal(post().error,'busy');
  assert.equal(mail.length,0);
});
