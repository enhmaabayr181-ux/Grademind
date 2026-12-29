const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function section(start, end) {
  const a = src.indexOf(start);
  const b = src.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, 'Missing regression test source markers: ' + start);
  return src.slice(a, b);
}
const code = [
  section('function gmTrainingHours(rows) {', 'function gmHourCell'),
  section('  async function examResults(exams) {', '  const metricCards'),
  section('  function examAnalysis() {', '  function drawAnalysis()'),
  section('  async function termScores(subject, term, w) {', '  async function computeTerm'),
  section('const headers=', 'function lib()').replace(/^ /gm, ''),
  section('function parseRows(text){', 'function show(result){')
].join('\n');
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(code + '\nthis.api={gmTrainingHours,stats,validate,parseRows,examAnalysis,termScores,examResults};', sandbox);
const {gmTrainingHours,stats,validate,parseRows,examAnalysis,termScores,examResults}=sandbox.api;
const plain = obj => JSON.parse(JSON.stringify(obj));
const csv = 'Код,Авсан оноо,Нийт оноо\n001,8,10\n002,6,10\n003,5,10\n004,9,10';

test('CSV headers and leading zeros preserved',()=> {
  const data=validate(parseRows(csv));
  assert.equal(data.bad.length,0);
  assert.deepEqual(plain(data.good.map(r=>r[0])),['001','002','003','004']);
  assert.equal(validate(parseRows(csv.split('\n').slice(1).join('\n'))).good.length,4);
});
test('Bad or duplicate scores rejected',()=> {
  const data=validate(parseRows('001,8,10\n001,5,10\n002,11,10\n003,1,0'));
  assert.equal(data.bad.length,3);
});
test('Grade calculation matches reference',()=> {
  const vals=validate(parseRows(csv)).good.map(([id,v,m])=>v/m*100);
  const s=stats(vals,60,80);
  assert.deepEqual([s.mean,s.pass,s.quality],[70,75,50]);
});
test('Unknown training hours distinguished from zero',()=> {
  const r=gmTrainingHours([{hours:2},{hours:2.5},{hours:null}]);
  assert.equal(r.known,4.5); assert.equal(r.unknown,1);
  assert.equal(gmTrainingHours([{hours:0}]).known,0);
});
test('Incomplete exams excluded; real zero still counted; same names stay separated',async()=> {
  const students=[{id:'a',code:'001',first_name:'Тест'},{id:'b',code:'002',first_name:'Тест'},{id:'c',code:'003',first_name:'Other'},{id:'d',code:'004',first_name:'Missing'}];
  const exams=[{id:'E',class_id:'A',subject:'Математик',term:2,kind:'Явцын',pass_pct:60,quality_pct:80}];
  const items=[{id:'I1',exam_id:'E',max_points:5},{id:'I2',exam_id:'E',max_points:5}];
  const scores=[{exam_id:'E',student_id:'a',item_id:'I1',points:5},{exam_id:'E',student_id:'b',item_id:'I1',points:4},{exam_id:'E',student_id:'b',item_id:'I2',points:4},{exam_id:'E',student_id:'c',item_id:'I1',points:0},{exam_id:'E',student_id:'c',item_id:'I2',points:0}];
  Object.assign(sandbox,{M:{classId:'A',students,exams,exam:exams[0],items,scores},classStudents:()=>students,avg:a=>a.reduce((s,x)=>s+x,0)/a.length,db:()=>({from:table=>({select:()=>({in:()=>({table})})})}),all:async build=>build().table==='gm_exam_items'?items:scores});
  const A=examAnalysis();
  const T=await termScores('Математик',2,{weights:{'Явцын':100}});
  const E=await examResults(exams);
  assert.deepEqual(plain(A.rows.map(x=>x.pct)),[null,80,0,null]);
  assert.deepEqual(plain(T.map(x=>x.score)),[null,80,0,null]);
  assert.equal(E.res.E.a.complete,false);
  assert.equal(E.res.E.b.complete,true);
  assert.equal(E.res.E.c.complete,true);
  assert.equal(T[0].status,'Үнэлэгдээгүй');
  assert.equal(T[1].status,'Бүрэн');
});
