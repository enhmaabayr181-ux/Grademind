/* GradeMind anonymous assessment reports and read-only version archive. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id), C=()=>window.GMCore;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dt=v=>v?new Intl.DateTimeFormat('mn-MN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Ulaanbaatar'}).format(new Date(v)):'';
  const table=(head,rows)=>'<table><thead><tr>'+head.map(v=>'<th>'+esc(v)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  const round=v=>Math.round(v*100)/100;
  const title='Ангийн дүн шинжилгээ';
  function report(payload,stamp){
    const p=payload||{},rs=(Array.isArray(p.records)?p.records:[]).filter(r=>r&&Number.isFinite(Number(r.v))&&Number.isFinite(Number(r.max))&&Number(r.max)>0&&Number(r.v)>=0&&Number(r.v)<=Number(r.max));
    if(!rs.length)throw Error('Тайлан гаргах дүн алга.');
    const passed=Number.isFinite(Number(p.pass))&&p.pass!=null?Number(p.pass):60, quality=Number.isFinite(Number(p.quality))&&p.quality!=null?Number(p.quality):80;
    const vals=rs.map(r=>Number(r.v)/Number(r.max)*100);
    const meta=[String(p.className||'Анги заагаагүй'),String(p.subject||'Хичээл заагаагүй'),String(p.assessment||'Үнэлгээ'),stamp||'Одоогийн дүн'].join(' · ');
    const stats=[['Нийт сурагч',rs.length],['Дундаж %',round(vals.reduce((a,b)=>a+b,0)/rs.length)],['Амжилт %',round(vals.filter(x=>x>=passed).length/rs.length*100)],['Чанар %',round(vals.filter(x=>x>=quality).length/rs.length*100)],['Амжилтын босго %',passed],['Чанарын босго %',quality]];
    const grades=rs.map((r,i)=>[String(r.id),Number(r.v),Number(r.max),round(vals[i])]);
    const sm=new Map();
    for(const it of Array.isArray(p.items)?p.items:[]){
      if(!it||!Number.isFinite(Number(it.v))||!Number.isFinite(Number(it.max))||Number(it.max)<=0||Number(it.v)<0||Number(it.v)>Number(it.max))continue;
      const key=String(it.name||'Чадвар'),x=sm.get(key)||{v:0,max:0,n:0};
      x.v+=Number(it.v);x.max+=Number(it.max);x.n++;sm.set(key,x);
    }
    const skills=[...sm].map(([k,x])=>[k,x.n,round(x.v/x.max*100)]);
    const h=['Код','Авсан оноо','Нийт оноо','Гүйцэтгэл %'],sh=['Чадвар','Үнэлсэн мөр','Гүйцэтгэл %'];
    const html='<h1>'+title+'</h1><p>'+esc(meta)+'</p>'+table(['Үзүүлэлт','Дүн'],stats)+'<h2>Сурагчдын дүн</h2>'+table(h,grades)+(skills.length?'<h2>Чадварын эзэмшилт</h2>'+table(sh,skills):'');
    return {html,sheets:[['Нэгтгэл',[['Үзүүлэлт','Дүн'],['Мэдээлэл',meta],...stats]],['Сурагчдын дүн',[h,...grades]],...(skills.length?[['Чадвар',[sh,...skills]]]:[])],stats,grades,meta};
  }
  function current(){return {records,items,pass,quality,className:$('className').value,subject:$('subject').value,assessment:$('assessment').value};}
  function reportFile(kind,p,stamp,msg){
    try{
      const x=report(p,stamp), name='Дүн-шинжилгээ-'+(p.className||'анги')+'-'+(p.subject||'хичээл');
      if(kind==='docx')window.GMExport.wordHtml(name,title,x.html,msg);
      if(kind==='xlsx')window.GMExport.excel(name,x.sheets,msg);
      if(kind==='pdf')window.GMExport.pdfHtml(name,title,x.html,msg);
    }catch(e){msg(e.message||'Тайлан үүсгэхэд алдаа гарлаа.');}
  }
  ['docx','xlsx','pdf'].forEach(kind=>$('gmCurrent_'+kind).onclick=()=>reportFile(kind,current(),isDemo?'Жишээ өгөгдөл':'Одоогийн дүн',m=>$('gmCurrentReportMsg').textContent=m));
  let seq=0,detailSeq=0,uid=null,loaded=0,chosen=null,more=false,busy=false;
  const PAGE=25,root=$('gmArchiveRoot'),itemsEl=$('gmArchiveList'),detail=$('gmArchiveDetail'),msg=$('gmArchiveMsg'),next=$('gmArchiveMore');
  function clear(){seq++;detailSeq++;uid=null;loaded=0;chosen=null;more=false;busy=false;itemsEl.replaceChildren();detail.replaceChildren();next.hidden=true;root.hidden=true;msg.textContent='';$('gmCurrentReportMsg').textContent='';}
  function currentUser(){return C()?.session()?.user?.id||null;}
  async function load(reset=true){
    const user=currentUser();if(!user){clear();return;}
    if(busy&&!reset)return;
    if(reset||uid!==user){uid=user;loaded=0;chosen=null;detailSeq++;detail.replaceChildren();itemsEl.replaceChildren();more=false;}
    const n=++seq;busy=true;root.hidden=false;next.disabled=true;msg.textContent='Архив ачаалж байна…';
    try{
      const {data,error}=await C().sb.from('gm_assessment_archive').select('id,saved_at,class_name,subject,assessment,student_count').eq('user_id',user).order('saved_at',{ascending:false}).order('id',{ascending:true}).range(loaded,loaded+PAGE);
      if(n!==seq||currentUser()!==user)return;
      if(error)throw error;
      const rows=data||[];more=rows.length>PAGE;
      for(const r of rows.slice(0,PAGE)){
        const div=document.createElement('div');div.className='row';div.style.padding='10px 0';div.style.borderBottom='1px solid var(--line)';
        const info=document.createElement('div'),name=document.createElement('strong'),desc=document.createElement('small');
        name.textContent=[r.class_name||'Анги',r.subject||'Хичээл',r.assessment||'Үнэлгээ'].join(' · ');
        desc.textContent=dt(r.saved_at)+' · '+r.student_count+' сурагч';desc.style.display='block';info.append(name,desc);
        const b=document.createElement('button');b.type='button';b.textContent='Харах';b.onclick=()=>open(r.id);div.append(info,b);itemsEl.append(div);
      }
      loaded+=Math.min(rows.length,PAGE);msg.textContent=loaded?loaded+' хадгалсан хувилбар харагдаж байна.':'Хадгалсан дүн шинжилгээ хараахан байхгүй.';
      next.hidden=!more;
    }catch(e){if(n===seq&&currentUser()===user)msg.textContent='Архив ачаалагдсангүй. Дахин сэргээнэ үү.';}
    finally{if(n===seq){busy=false;next.disabled=false;}}
  }
  function label(str){const p=document.createElement('p');p.textContent=str;return p;}
  async function open(id){
    const user=currentUser(),n=++detailSeq;if(!user)return;chosen=null;detail.replaceChildren(label('Дүн ачаалж байна…'));
    try{
      const {data,error}=await C().sb.from('gm_assessment_archive').select('id,saved_at,payload').eq('id',id).eq('user_id',user).single();
      if(n!==detailSeq||currentUser()!==user)return;if(error)throw error;
      const stamp=dt(data.saved_at),x=report(data.payload,stamp);chosen={data,user};
      const h=document.createElement('h3');h.textContent='Хадгалсан дүн · '+stamp;
      const stats=document.createElement('p');stats.textContent=x.stats.slice(0,4).map(([k,v])=>k+': '+v).join(' · ');
      const actions=document.createElement('div');actions.className='actions';
      const note=label('Энэ нь зөвхөн унших архив. Одоогийн дүн өөрчлөгдөхгүй.');
      for(const [kind,text] of [['docx','Word татах'],['xlsx','Excel татах'],['pdf','PDF татах']]){
        const b=document.createElement('button');b.textContent=text;b.type='button';b.onclick=()=>{if(chosen?.data.id===id&&currentUser()===user)reportFile(kind,data.payload,stamp,m=>note.textContent=m);};actions.append(b);
      }
      const sc=document.createElement('div');sc.className='scroll';const t=document.createElement('table'),thead=document.createElement('thead'),tbody=document.createElement('tbody'),tr=document.createElement('tr');
      for(const v of ['Код','Авсан оноо','Нийт оноо','Гүйцэтгэл %']){const th=document.createElement('th');th.textContent=v;tr.append(th);}thead.append(tr);
      x.grades.slice(0,100).forEach(row=>{const tr=document.createElement('tr');for(const v of row){const td=document.createElement('td');td.textContent=v;tr.append(td);}tbody.append(tr);});t.append(thead,tbody);sc.append(t);
      detail.replaceChildren(h,label(x.meta),stats,note,actions,sc);
      if(x.grades.length>100)detail.append(label('Эхний 100 мөр. Татсан тайланд бүх '+x.grades.length+' мөр орно.'));
    }catch(e){if(n===detailSeq&&currentUser()===user)detail.replaceChildren(label('Архивын дүн ачаалагдсангүй.'));}
  }
  $('gmArchiveRefresh').onclick=()=>load(true);next.onclick=()=>load(false);
  $('gmArchiveJump').onclick=()=>{root.scrollIntoView({block:'start'});load(true);};
  window.addEventListener('gm:signout',clear);
  window.addEventListener('gm:account',()=>{const u=currentUser();if(!u){clear();return;}if(uid!==u)load(true);});
  window.addEventListener('gm:assessment-saved',()=>load(true));
  if(currentUser())load(true);
})();
