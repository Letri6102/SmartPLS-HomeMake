/*
 * data/csv-parser.js — Đọc file CSV (tự nhận dấu phân cách , ; tab |, hỗ trợ ngoặc kép)
 */
(function (P) {
  'use strict';
  P.parseCSV = function (text) {
    text = text.replace(/^﻿/, '');
    // Dò dấu phân cách ở dòng tiêu đề, bỏ qua ký tự trong ô có ngoặc kép.
    const counts = { ',': 0, ';': 0, '\t': 0, '|': 0 };
    let quoted = false;
    for (const c of text) {
      if (c === '"') quoted = !quoted;
      if (quoted) continue;
      if (c === '\r' || c === '\n') break;
      if (c in counts) counts[c]++;
    }
    const delim = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    const rows = []; let row = [], field = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === delim) { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = ''; rows.push(row); row = [];
      } else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(r => r.some(v => String(v).trim() !== ''));
  };
})(window.PTSL);
