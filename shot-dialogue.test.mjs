import test from 'node:test';
import assert from 'node:assert/strict';
import {separateShotDialogue,dialogueVoiceAssets} from './lib/erp/shot-dialogue.mjs';

test('separates imported dialogue without modifying visual prompt or dialogue text',()=>{
  const dialogue='PIP [GT-CHAR-002] “Dua lampu itu dari tadi ikut kita.”';
  const row={id:'shot-2',prompt:'Dari balik gelas akuarium, dua titik mengikuti Pip.\n'+dialogue,dialogue,clip:{key:'keep'}};
  const split=separateShotDialogue(row);
  assert.equal(split.prompt,'Dari balik gelas akuarium, dua titik mengikuti Pip.');
  assert.equal(split.dialogue,dialogue);assert.equal(split.clip.key,'keep');
  assert.deepEqual(separateShotDialogue(split),split);
});
test('preserves distinct prompt text and shots without dialogue',()=>{
  assert.equal(separateShotDialogue({prompt:'Silent wide shot',dialogue:''}).prompt,'Silent wide shot');
  assert.equal(separateShotDialogue({prompt:'Different visual direction',dialogue:'PIP [GT-CHAR-002] “Hello.”'}).prompt,'Different visual direction');
});
test('matches legacy whitespace only when the entire dialogue suffix matches',()=>{
  const result=separateShotDialogue({prompt:'Hold the camera.\nBUDI [GT-CHAR-001] “Pulang\nsekarang.”',dialogue:'BUDI [GT-CHAR-001] “Pulang sekarang.”'});
  assert.equal(result.prompt,'Hold the camera.');
});
const character={id:'pip',Kode:'GT-CHAR-002',Subkategori:'Character Sheet','Nama aset':'Pip','Voice Over':['legacy']};
const audio=(id,characterId)=>({id,Kategori:'Aset Audio',Subkategori:'Voice Over & Dialogue','Nama Character':characterId,'Nama aset':id});
test('Voice Over uses explicit character UUID or linked asset IDs, not other characters or SFX',()=>{
  const list=[character,audio('voice-pip','pip'),audio('legacy',''),audio('budi','budi'),{...audio('sfx','pip'),Subkategori:'Sound Effects (SFX)'}];
  const speakers=dialogueVoiceAssets('PIP [GT-CHAR-002] “Hello.”',list);
  assert.equal(speakers[0].name,'Pip');
  assert.deepEqual(speakers[0].voices.map(row=>row.id),['voice-pip','legacy']);
});
test('multiple speakers resolve separately, missing codes remain explicit and no files are invented',()=>{
  const result=dialogueVoiceAssets('PIP [GT-CHAR-002] “Hi.”\nVERA [GT-CHAR-013] “Hello.”',[character]);
  assert.equal(result.length,2);assert.equal(result[1].name,'VERA');
  assert.equal(result[1].characterId,null);assert.equal(result[1].voices.length,0);
  assert.deepEqual(dialogueVoiceAssets('No dialogue',[]),[]);
});
