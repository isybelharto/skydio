import test from 'node:test';
import assert from 'node:assert/strict';
import {formatScriptLines} from './lib/erp/script-lines.mjs';

test('removes blank spacing and places each sentence on a new line',()=>{
  assert.equal(formatScriptLines('VAREK [GT-CHAR-017]\n\nDuduk, Doktor. Kita mulai.\n\n\nData dampaknya dikunci. Siapa yang mengubah akses saya?'),
    'VAREK [GT-CHAR-017]\nDuduk, Doktor.\nKita mulai.\nData dampaknya dikunci.\nSiapa yang mengubah akses saya?');
});
test('scene headings and character names with Dr. and V.O. remain complete',()=>{
  const labels='SC002 INT. RUANG PERTEMUAN — WAKTU LOKAL\nDR. ELIAN VOSS [GT-CHAR-014] (V.O.)';
  assert.equal(formatScriptLines(labels),labels);
  assert.equal(formatScriptLines('Dr. Elian menoleh. Budi menunggu.'),'Dr. Elian menoleh.\nBudi menunggu.');
});
test('quotes and punctuation stay attached to their sentences',()=>{
  const value='“Jangan pergi!” Budi menahan pintu. “Kau dengar?”';
  assert.equal(formatScriptLines(value).replace(/\s+/g,' '),value);
  assert.ok(formatScriptLines(value).includes('\n'));
});
test('empty input, Windows line breaks and indentation are normalized',()=>{
  assert.equal(formatScriptLines(null),'');
  assert.equal(formatScriptLines('  Budi\r\n\r\n\tTetap di sini.  '),'Budi\nTetap di sini.');
});
