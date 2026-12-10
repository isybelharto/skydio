import test from "node:test";
import assert from "node:assert/strict";
import {sceneTableRows,scenePage} from "./lib/erp/scene-table.mjs";
const data={
 Episode:[{id:"episode-uuid",Episode:"1",Judul:"PENUMPANG TERAKHIR"}],
 Storyline:[{id:"plot-uuid","Kode plot":"GT-EP01-ACT1",Act:"ACT 1"}],
 Scene:Array.from({length:60},(_,i)=>({id:"scene-"+(i+1),Episode:"episode-uuid",Plot:"plot-uuid",
 "Kode scene":"GT-EP01-SC"+String(i+1).padStart(3,"0"),"Judul scene":"Judul "+(i+1),Scenario:"Uraian Scene",Timecode:"00:00–00:30"}))
};
test("60 Scene dibagi 20 baris pada tiga halaman tanpa duplikasi",()=>{
 const rows=sceneTableRows(data);
 const pages=[1,2,3].map(page=>scenePage(rows,page));
 assert.deepEqual(pages.map(page=>[page.start,page.end,page.pages]),[[1,20,3],[21,40,3],[41,60,3]]);
 assert.equal(new Set(pages.flatMap(page=>page.rows.map(row=>row.id))).size,60);
 assert.equal(pages[2].rows[19]["Kode scene"],"GT-EP01-SC060");
});
test("relasi menggunakan nama Episode dan kode Plot dengan UUID asli tetap utuh",()=>{
 const [row]=sceneTableRows(data);
 assert.equal(row.episodeLabel,"Episode 1 · PENUMPANG TERAKHIR");
 assert.equal(row.plotLabel,"GT-EP01-ACT1 · ACT 1");
 assert.equal(row.Episode,"episode-uuid");assert.equal(row.Plot,"plot-uuid");
 assert.equal(sceneTableRows({...data,Episode:[],Storyline:[]})[0].episodeLabel,"Episode tidak ditemukan");
});
test("pencarian berdasarkan relasi dan filter Episode bekerja sebelum pagination",()=>{
 assert.equal(sceneTableRows(data,{query:"PENUMPANG TERAKHIR"}).length,60);
 assert.equal(sceneTableRows(data,{query:"GT-EP01-ACT1"}).length,60);
 assert.equal(sceneTableRows(data,{query:"SC060"})[0].id,"scene-60");
 assert.equal(sceneTableRows(data,{episode:"other"}).length,0);
});
test("halaman kosong dan di luar rentang tetap valid",()=>{
 assert.equal(scenePage([],20).page,1);
 assert.equal(scenePage([],1).start,0);
 assert.equal(scenePage(sceneTableRows(data),99).page,3);
});
