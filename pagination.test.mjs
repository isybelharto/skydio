import test from 'node:test';
import assert from 'node:assert/strict';
import {paginationRange} from './lib/erp/pagination.mjs';
test('five page window follows selection without leaving the page range',()=>{
 for(let pages=1;pages<=30;pages++)for(let page=1;page<=pages;page++){
  const result=paginationRange(page,pages);
  assert.equal(result.numbers.length,Math.min(5,pages));
  assert.ok(result.numbers.includes(page));
  assert.ok(result.numbers.every(n=>n>=1&&n<=pages));
  assert.equal(result.atStart,page===1);assert.equal(result.atEnd,page===pages);
 }
 assert.deepEqual(paginationRange(3,10).numbers,[1,2,3,4,5]);
 assert.deepEqual(paginationRange(10,10).numbers,[6,7,8,9,10]);
});
test('shrinking and empty results clamp navigation to an existing page',()=>{
 assert.equal(paginationRange(20,3).page,3);
 assert.equal(paginationRange(-1,3).page,1);
 assert.deepEqual(paginationRange(1,0),{page:1,pages:1,numbers:[1],atStart:true,atEnd:true});
});
