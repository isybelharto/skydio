import test from 'node:test';
import assert from 'node:assert/strict';
import {brickGroups,brickTotals,brickFiltered,brickUploaded,nextBrick} from './lib/erp/project-brick.mjs';
test('green represents explicit uploaded file, not approval or a profile cover',()=>{
 assert.equal(brickUploaded({uploaded:true,approval:'Menunggu persetujuan'}),true);
 assert.equal(brickUploaded({uploaded:false,approval:'Approved',cover:true}),false);
 assert.equal(brickUploaded({uploaded:'true'}),false);
});
test('shots stay distinct across scenes and sort within their episodes',()=>{
 const data=brickGroups({episodes:[{id:'ep',number:'1',title:'First'}],shots:[{id:'b',code:'SH001',sceneCode:'SC002',episodeId:'ep',uploaded:false},{id:'a',code:'SH006',sceneCode:'SC001',episodeId:'ep',uploaded:true}],assets:[]});
 assert.deepEqual(data.shots[0].items.map(x=>x.id),['a','b']);assert.deepEqual(brickTotals(data.shots),{total:2,uploaded:1});assert.equal(data.shots[0].items[1].displayCode,'SC002 / SH001');
});
test('all asset types are included while Dialog contains only VO/dialogue audio',()=>{
 const assets=[{id:'char',code:'GT-CHAR-001',name:'Budi',category:'Aset Visual Utama',type:'Character Sheet',uploaded:true},{id:'v',code:'VO-DLG-EP01-GT-CHAR-001',name:'Budi audio',category:'Aset Audio',type:'Voice Over & Dialogue',uploaded:false},{id:'sfx',code:'SFX-001',name:'Sound',category:'Aset Audio',type:'Sound Effects (SFX)',uploaded:true}];
 const data=brickGroups({assets});assert.deepEqual(brickTotals(data.assets),{total:3,uploaded:2});assert.deepEqual(brickTotals(data.dialogs),{total:1,uploaded:0});assert.equal(data.dialogs[0].id,'EP01');
 assert.equal(brickFiltered(data.assets,'Budi','uploaded').flatMap(g=>g.items).length,1);assert.equal(brickFiltered(data.dialogs,'EP01','missing')[0].items[0].id,'v');
});
test('row-first keyboard movement follows responsive columns and stays inside the grid',()=>{
 assert.equal(nextBrick(0,'ArrowUp',10),0);assert.equal(nextBrick(0,'ArrowRight',10,4),1);assert.equal(nextBrick(8,'ArrowRight',10,4),9);assert.equal(nextBrick(8,'ArrowLeft',10,4),7);assert.equal(nextBrick(8,'Home',10),0);assert.equal(nextBrick(0,'End',10),9);assert.equal(nextBrick(1,'ArrowDown',10,4),5);assert.equal(nextBrick(8,'ArrowUp',10,4),4);
});
