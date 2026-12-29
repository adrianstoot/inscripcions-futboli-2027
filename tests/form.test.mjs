import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const js = readFileSync(new URL('../docs/app.js',import.meta.url),'utf8');

function page(fetch) {
  const events = {}, fields = ['Els del gol','Prova Primera','Prova Segona'].map(value => ({value}));
  const status = {classList:{toggle(){}},scrollIntoView(){}};
  const form = {
    elements:{_honey:{value:''}},dataset:{},addEventListener:(name,fn)=>{events[name]=fn},
    querySelectorAll:()=>fields, reportValidity:()=>true, reset:()=>fields.forEach(f=>{f.value=''})
  };
  const button = {setAttribute(){}, classList:{toggle(){}},querySelector:()=>({})};
  const nodes={'registration-form':form, 'form-status':status, 'submit-button':button};
  runInNewContext(js, {
    document:{getElementById:name=>nodes[name]},navigator:{onLine:true}, fetch,
    URLSearchParams,AbortController,setTimeout,clearTimeout
  });
  return {form,button,status,fields,send:()=>events.submit({preventDefault(){}})};
}

test('Two clicks in flight result in one request. Success requires a receipt',async()=>{
  let qty=0;
  const ui=page(async(url,request)=>{
    qty++;
    assert.equal(request.credentials,'omit');
    assert.equal(request.method,'POST');
    assert.equal(request.body.get('team'),'Els del gol');
    return {ok:true,json:async()=>({ok:true,ref:'F27-ABCD1234'})};
  });
  const a=ui.send();
  assert.ok(ui.button.disabled);
  await Promise.all([a,ui.send()]);
  assert.equal(qty,1);
  assert.match(ui.status.textContent,/F27-ABCD1234/);
  assert.equal(ui.fields[0].value,'');
});

test('Failed confirmation, an HTML page or an opaque response preserves input',async()=>{
  for (const result of [{ok:true,json:async()=>({ok:true})},{ok:true,json:async()=>{throw Error('HTML')}},{ok:false,status:0}]) {
    const ui=page(async()=>result);
    await ui.send();
    assert.equal(ui.form.dataset.state,'error');
    assert.equal(ui.fields[0].value,'Els del gol');
    assert.equal(ui.button.disabled,false);
    assert.equal(ui.fields[0].readOnly,false);
  }
});

test('A lost response triggers just one retry with the same details',async()=>{
  const requests=[];
  const ui=page(async(url,request)=>{
    requests.push(request.body.toString());
    if(requests.length===1) throw Error('lost');
    return {ok:true,json:async()=>({ok:true,ref:'F27-ABCD1234'})};
  });
  await ui.send();
  assert.equal(requests.length,2);
  assert.equal(requests[0],requests[1]);
  assert.equal(ui.form.dataset.state,'success');
});
