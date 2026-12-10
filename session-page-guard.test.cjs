const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const swc=require('next/dist/build/swc');
let compiled;
async function guard({authenticationError,authorizationError,query='',user={accountType:'super_admin'}}={}){
 if(!compiled){await swc.loadBindings();compiled=(await swc.transform(fs.readFileSync('lib/erp/auth/page-guard.js','utf8'),{filename:'page-guard.js',jsc:{parser:{syntax:'ecmascript'},target:'es2020'},module:{type:'commonjs'}})).code;}
 const runtime={cookies:{read(){}},auth:{authenticate:async()=>{if(authenticationError)throw authenticationError;return {user};},authorize:async()=>{if(authorizationError)throw authorizationError;},navigation:async()=>[]}};
 const dependencies={'react':{cache:fn=>fn},'next/headers':{cookies:async()=>({}),headers:async()=>new Map()},'next/navigation':{redirect:path=>{throw Object.assign(new Error('redirect'),{destination:path})},notFound:()=>{throw Object.assign(new Error('notFound'),{is404:true})}},'./runtime.mjs':{erpRuntime:()=>runtime},'../routes.mjs':{getModuleByPath:()=>({id:'operations'})},'../project-link.mjs':{PROJECT_LINK_HEADER:'test',projectLinkQuery:()=>query}};
 const module={exports:{}};vm.runInNewContext(compiled,{module,exports:module.exports,require:name=>{if(!dependencies[name])throw Error('unexpected import');return dependencies[name]},URLSearchParams});return module.exports;
}
for(const status of [401,403])test('invalid session '+status+' redirects to login instead of 404',async()=>{const g=await guard({authenticationError:{status}});await assert.rejects(g.requireSession(),error=>error.destination==='/login'&&!error.is404)});
test('session denial preserves project login destination',async()=>{const g=await guard({authenticationError:{status:403},query:'project=synthetic'});await assert.rejects(g.requireSession(),error=>error.destination==='/loginproject=synthetic')});
test('valid session remains accessible',async()=>{const g=await guard();assert.equal((await g.requireSession()).user.accountType,'super_admin');await g.requirePage('/operations/task')});
test('module authorization denial still produces 404',async()=>{const g=await guard({authorizationError:{status:403}});await assert.rejects(g.requirePage('/operations/task'),error=>error.is404===true)});
