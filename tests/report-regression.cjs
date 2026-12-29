const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname,'..','gm-report-export.js'),'utf8');
const archive = fs.readFileSync(path.join(__dirname,'..','gm-grade-archive.js'),'utf8');
let Canvas;
try { Canvas=require('@napi-rs/canvas'); } catch {}
const downloads=[];
const urls=new Map();
function cell(tag,value){return {tagName:tag,nodeType:1,nodeName:tag,colSpan:1,childNodes:[{nodeType:3,nodeValue:value}],textContent:value,classList:{contains:()=>false},getAttribute:()=>''};}
function heading(text){return cell('H1',text);}
function table(rows){return {nodeType:1,tagName:'TABLE',classList:{contains:()=>false},rows:rows.map((r,i)=>({cells:r.map(v=>cell(i===0?'TH':'TD',v))}))};}
const sandbox={TextEncoder,Blob,Uint8Array,DataView,atob,URL:{createObjectURL(blob){const id='blob:'+urls.size;urls.set(id,blob);return id;},revokeObjectURL(){}},setTimeout(){},alert(msg){throw Error(msg);},document:{body:{append(){}},createElement(tag){if(tag==='canvas'){assert.ok(Canvas);return Canvas.createCanvas(4,4);}return {click(){downloads.push({filename:this.download,blob:urls.get(this.href)});},remove(){}};}},DOMParser:class {parseFromString(){return {body:{childNodes:[heading('Жишээ тайлан'),table([['Код','Дүн'],['001','80'],['002','60']])]}};}},window:{}};
vm.createContext(sandbox);vm.runInContext(source,sandbox);
const E=sandbox.window.GMExport;
async function last(){const x=downloads.at(-1);return {name:x.filename,bytes:Buffer.from(await x.blob.arrayBuffer())};}
function unzipStored(bytes){
  const files={};let i=0;
  while(bytes.readUInt32LE(i)===0x04034b50){
    assert.equal(bytes.readUInt16LE(i+8),0);const size=bytes.readUInt32LE(i+18),nl=bytes.readUInt16LE(i+26),xl=bytes.readUInt16LE(i+28),name=bytes.subarray(i+30,i+30+nl).toString('utf8'),off=i+30+nl+xl;files[name]=bytes.subarray(off,off+size).toString('utf8');i=off+size;
  }
  return files;
}
function save(name,bytes){if(process.env.GM_QA_OUTPUT){fs.mkdirSync(process.env.GM_QA_OUTPUT,{recursive:true});fs.writeFileSync(path.join(process.env.GM_QA_OUTPUT,name),bytes);}}
test('DOCX is an OpenXML ZIP with Mongolian text and actual editable table',async()=>{
  E.wordHtml('qa','Жишээ тайлан','fixture');const x=await last(),files=unzipStored(x.bytes);
  assert.equal(x.name,'qa.docx');assert.ok(files['[Content_Types].xml']);assert.ok(files['_rels/.rels']);
  const doc=files['word/document.xml'];assert.match(doc,/Жишээ тайлан/);assert.match(doc,/<w:tbl>/);assert.match(doc,/>001</);assert.match(doc,/>80</);
  save('report.docx',x.bytes);
});
test('XLSX preserves leading zeros, numeric cells and formula-like strings as text',async()=>{
  E.excel('qa',[['Дүн',[['Код','Дүн'],['001',80],['002','=1+1']]],['Дүн',[['Тайлбар','Утга'],['Чанар',50]]]]);
  const x=await last(),files=unzipStored(x.bytes);assert.equal(x.name,'qa.xlsx');
  const sheet=files['xl/worksheets/sheet1.xml'];assert.match(sheet,/r="A2" t="inlineStr"[\s\S]*?>001</);assert.match(sheet,/r="B2"><v>80<\/v>/);assert.match(sheet,/>=1\+1<\/t>/);assert.doesNotMatch(sheet,/<f>/);
  assert.match(files['xl/workbook.xml'],/name="Дүн 2"/);save('report.xlsx',x.bytes);
});
test('PDF has valid file magic, one page for short table, multiple pages for long report',{skip:!Canvas},async()=>{
  E.pdfHtml('qa','Жишээ тайлан','fixture');const x=await last();assert.equal(x.name,'qa.pdf');
  assert.match(x.bytes.subarray(0,8).toString(),/%PDF-1.4/);assert.match(x.bytes.toString('latin1'),/\/Count 1 /);save('report.pdf',x.bytes);
  E.pdf('Олон хуудас',Array.from({length:180},(_,i)=>'Мөр '+i+' — Монгол хэл, дүн шинжилгээ'));
  const y=await last();const m=y.bytes.toString('latin1').match(/\/Count (\d+) /);assert.ok(Number(m[1])>=4);save('long.pdf',y.bytes);
});
test('archive and current reports calculate expected percentages without dropping zero codes',()=>{
  const cut=archive.indexOf('  function current()');assert.ok(cut>0);
  const ctx={Intl};vm.createContext(ctx);
  vm.runInContext(archive.slice(0,cut)+'\nthis.report=report;})();',ctx);
  const r=ctx.report({records:[{id:'001',v:8,max:10},{id:'002',v:6,max:10},{id:'003',v:5,max:10},{id:'004',v:9,max:10}],pass:60,quality:80},'QA');
  assert.deepEqual(JSON.parse(JSON.stringify(r.stats.slice(0,4))),[['Нийт сурагч',4],['Дундаж %',70],['Амжилт %',75],['Чанар %',50]]);
  assert.equal(r.grades[0][0],'001');
});
