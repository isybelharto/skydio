import test from 'node:test';
import assert from 'node:assert/strict';
import {figuranPlacement} from './lib/erp/figuran-placement.mjs';
test('cross-episode placement preserves casting code and scene destination',()=>{
 const row={Kode:'EP08-F13','Asset lock':'Menunggu persetujuan',Catatan:'Sumber EP08\n[PENEMPATAN FIGURAN ERP]\nStatus: Terhubung\nScene: GT-EP04-SC015\nShot: SH001\nAlasan: Lokasi Nirwana cocok.'};
 const result=figuranPlacement(row);
 assert.deepEqual(result.scenes,['GT-EP04-SC015']);assert.equal(result.shot,'SH001');assert.equal(result.linked,true);
 assert.equal(row['Asset lock'],'Menunggu persetujuan');assert.equal(row.Kode,'EP08-F13');
});
test('unmatched roles show a reason without claiming a scene or approval',()=>{
 const row={Kode:'EP03-F01',Catatan:'[PENEMPATAN FIGURAN ERP]\nStatus: Belum cocok\nScene: Belum ditempatkan\nShot: —\nAlasan: Zafrun belum ada.'};
 const result=figuranPlacement(row);assert.equal(result.linked,false);assert.deepEqual(result.scenes,[]);assert.equal(result.reason,'Zafrun belum ada.');
 assert.equal(figuranPlacement({Kode:'GT-CHAR-001',Catatan:row.Catatan}),null);
 assert.equal(figuranPlacement({Kode:'EP03-F01',Catatan:'Catatan lama'}),null);
});
