import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,chmodSync,readFileSync,writeFileSync,statSync,symlinkSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {mailboxSettingsStatus,saveMailboxPassword,readMailboxSecret,parseMailboxPassword} from './lib/erp/mailbox-settings.mjs';
import {mailbox} from './lib/erp/mailbox.mjs';
import {createEmailHandler} from './lib/erp/mail-http.mjs';
const admin={user:{accountType:'super_admin'}},other={user:{accountType:'pm'}};
function fixture(){const dir=mkdtempSync(join(tmpdir(),'mailbox-credentials-test-'));chmodSync(dir,0o700);return {dir,env:{ERP_MAILBOX_SETTINGS_FILE:join(dir,'mailbox.json'),ERP_SESSION_KEY:randomBytes(32).toString('base64url'),ERP_MAILBOX_PASSWORD:'synthetic-previous'}};}
test('password encrypted at rest, safe metadata only, file mode 0600',()=>{
 const {env}=fixture(),password='synthetic-only-password-123';const result=saveMailboxPassword(admin,password,env);
 assert.equal(result.saved,true);assert.ok(!JSON.stringify(result).includes(password));assert.ok(!readFileSync(env.ERP_MAILBOX_SETTINGS_FILE,'utf8').includes(password));assert.equal(statSync(env.ERP_MAILBOX_SETTINGS_FILE).mode&0o777,0o600);assert.equal(readMailboxSecret(env).password,password);assert.equal(mailboxSettingsStatus(admin,env).source,'erp');assert.ok(!('password'in mailboxSettingsStatus(admin,env)));
});
test('server env fallback until first save; saved value takes precedence immediately',async()=>{
 const {env}=fixture();assert.equal(readMailboxSecret(env).password,'synthetic-previous');saveMailboxPassword(admin,'synthetic-new',env);assert.equal(readMailboxSecret(env).password,'synthetic-new');
 let password;await mailbox(admin,{env,createTransport:options=>{password=options.auth.pass;return {sendMail:async()=>({accepted:['qa@example.test']}),close(){}}},readImap:async()=>{throw Error('synthetic archive offline');}}).send({to:'qa@example.test',subject:'synthetic',text:'synthetic'});assert.equal(password,'synthetic-new');
});
test('new encryption nonce on each save and no plaintext in metadata',()=>{
 const {env}=fixture();saveMailboxPassword(admin,'same-synthetic',env);const first=readFileSync(env.ERP_MAILBOX_SETTINGS_FILE,'utf8');saveMailboxPassword(admin,'same-synthetic',env);assert.notEqual(readFileSync(env.ERP_MAILBOX_SETTINGS_FILE,'utf8'),first);
});
test('only superuser may inspect status or save',()=>{
 const {env}=fixture();assert.throws(()=>saveMailboxPassword(other,'secret',env),e=>e.status===403);assert.throws(()=>mailboxSettingsStatus(other,env),e=>e.status===403);
});
test('tampered ciphertext fails closed without env fallback',()=>{
 const {env}=fixture();saveMailboxPassword(admin,'synthetic-new',env);const data=JSON.parse(readFileSync(env.ERP_MAILBOX_SETTINGS_FILE));data.tag=randomBytes(16).toString('base64url');writeFileSync(env.ERP_MAILBOX_SETTINGS_FILE,JSON.stringify(data));assert.throws(()=>readMailboxSecret(env),e=>e.status===503&&!e.message.includes('synthetic'));
});
test('wrong key cannot decrypt',()=>{const {env}=fixture();saveMailboxPassword(admin,'synthetic-new',env);assert.throws(()=>readMailboxSecret({...env,ERP_SESSION_KEY:randomBytes(32).toString('base64url')}),e=>e.status===503);});
test('public file mode and symlink rejected',()=>{
 const {env,dir}=fixture();saveMailboxPassword(admin,'synthetic',env);chmodSync(env.ERP_MAILBOX_SETTINGS_FILE,0o644);assert.throws(()=>readMailboxSecret(env),e=>e.status===503);symlinkSync(env.ERP_MAILBOX_SETTINGS_FILE,join(dir,'link'));assert.throws(()=>saveMailboxPassword(admin,'new',{...env,ERP_MAILBOX_SETTINGS_FILE:join(dir,'link')}),e=>e.status===503);
});
test('unsafe storage parent and invalid key rejected',()=>{
 const {env,dir}=fixture();chmodSync(dir,0o755);assert.throws(()=>saveMailboxPassword(admin,'synthetic',env),e=>e.status===503);chmodSync(dir,0o700);assert.throws(()=>saveMailboxPassword(admin,'synthetic',{...env,ERP_SESSION_KEY:'bad'}),e=>e.status===503);
});
test('invalid password rejected before persistence',()=>{
 const {env}=fixture();for(const password of ['',null,'a\r\nb','a\0b','x'.repeat(513)])assert.throws(()=>saveMailboxPassword(admin,password,env),e=>e.status===400);
});
test('bounded JSON parser validates single password field',async()=>{
 const req=body=>new Request('http://local.test/api/erp-email?settings=1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal(await parseMailboxPassword(req({password:'synthetic'})),'synthetic');await assert.rejects(parseMailboxPassword(req({password:'synthetic',path:'/etc/env'})),e=>e.status===400);await assert.rejects(parseMailboxPassword(req({password:'x'.repeat(5000)})),e=>e.status===413);
});
test('settings HTTP preserves authentication and denies non-superuser before reading body',async()=>{
 let consumed=false;const request={method:'POST',url:'https://erp.skydio.id/api/erp-email?settings=1',headers:new Headers({'Content-Type':'application/json'}),get body(){consumed=true;throw Error('must not read');}};
 const runtime={origins:{assertMutationRequest(){}},cookies:{read(){}},auth:{authenticate:async()=>other}};
 const handler=createEmailHandler({getRuntime:()=>runtime,getCookies:async()=>({}),createMailbox(){throw Error('not called');}});assert.equal((await handler(request)).status,403);assert.equal(consumed,false);
});
