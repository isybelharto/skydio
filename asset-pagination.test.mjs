import test from 'node:test';
import assert from 'node:assert/strict';
import {assetPage,assetPageSize} from './lib/erp/asset-pagination.mjs';

test('407 assets traverse all pages without loss or duplication',()=>{
  const rows=Array.from({length:407},(_,id)=>({id}));
  const pages=Array.from({length:28},(_,index)=>assetPage(rows,index+1));
  assert.equal(assetPageSize,15);
  assert.deepEqual(pages.flatMap(page=>page.rows),rows);
  assert.ok(pages.every(page=>page.rows.length<=15));
  assert.equal(pages[27].start,406);
  assert.equal(pages[27].end,407);
});
test('empty results and deleting the last page clamp safely',()=>{
  assert.deepEqual(assetPage([],10).rows,[]);
  assert.equal(assetPage([],10).start,0);
  assert.equal(assetPage([],10).page,1);
  const result=assetPage(Array(15).fill({}),2);
  assert.equal(result.page,1);
  assert.equal(result.rows.length,15);
});
test('pagination applies to the complete filtered result',()=>{
  const rows=Array.from({length:100},(_,id)=>({id,type:id%2?'audio':'visual'}));
  const filtered=rows.filter(row=>row.type==='audio');
  assert.equal(assetPage(filtered,4).total,50);
  assert.deepEqual(assetPage(filtered,4).rows.map(row=>row.id),[91,93,95,97,99]);
  assert.deepEqual(assetPage(filtered,4).numbers,[1,2,3,4]);
});
