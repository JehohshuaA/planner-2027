// Writes data/bible.json: every book with the word count of each chapter (KJV, public domain).
import fs from 'node:fs';
const N='Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|Psalms|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation'.split('|');
const C=[50,40,27,36,34,24,21,4,31,24,22,25,29,36,10,13,10,42,150,31,12,8,66,52,5,48,12,14,3,9,1,4,7,3,3,3,2,14,4,28,16,24,21,28,16,16,13,6,6,4,4,5,3,6,4,3,1,13,5,5,3,5,1,1,1,22];
const raw=JSON.parse(fs.readFileSync('tools/.cache/kjv.json','utf8').replace(/^\uFEFF/,''));
const books=raw.map((b,i)=>({name:N[i],words:b.chapters.map(c=>c.join(' ').split(/\s+/).length)}));
books.forEach((b,i)=>{if(b.words.length!==C[i])throw Error(`${b.name}: ${b.words.length} chapters, expected ${C[i]}`)});
// Second reading: meet Jesus in John, follow Israel's story with each prophet beside the kings
// he spoke to, then the other Gospels, Acts and the letters. Psalms are spread through the half-year.
const second='John|Genesis|Job|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|1 Chronicles|1 Kings|Proverbs|Ecclesiastes|Song of Solomon|2 Kings|Jonah|Amos|Hosea|Isaiah|Micah|2 Chronicles|Nahum|Zephaniah|Habakkuk|Jeremiah|Lamentations|Obadiah|Ezekiel|Daniel|Joel|Ezra|Haggai|Zechariah|Esther|Nehemiah|Malachi|Mark|Matthew|Luke|Acts|James|Galatians|1 Thessalonians|2 Thessalonians|1 Corinthians|2 Corinthians|Romans|Colossians|Philemon|Ephesians|Philippians|1 Timothy|Titus|2 Timothy|1 Peter|2 Peter|Jude|Hebrews|1 John|2 John|3 John|Revelation'.split('|').map(n=>N.indexOf(n));
if(new Set(second).size!==65||second.includes(-1)||second.includes(18))throw Error('second order is wrong');
fs.writeFileSync('data/bible.json',JSON.stringify({books,second,spread:18}));
console.log(books.length,'books',C.reduce((a,b)=>a+b),'chapters',books.flatMap(b=>b.words).reduce((a,b)=>a+b),'words');
