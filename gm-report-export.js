/* GradeMind: client-side report files. No student data leaves the browser. */
(() => {
  'use strict';
  const enc = new TextEncoder();
  const xml = v => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const CRC = Array.from({length:256}, (_, i) => { let c=i; for(let k=0;k<8;k++) c=(c>>>1)^((c&1)?0xedb88320:0); return c>>>0; });
  function crc32(b) {let c=0xffffffff; for(const v of b) c=(c>>>8)^CRC[(c^v)&255]; return (c^0xffffffff)>>>0;}
  function packageZip(files, type) {
    const parts=[], central=[]; let offset=0, centralSize=0;
    for(const [name,value] of Object.entries(files)){
      const n=enc.encode(name), b=enc.encode(value), crc=crc32(b);
      const h=new Uint8Array(30+n.length), v=new DataView(h.buffer);
      v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,b.length,true);v.setUint32(22,b.length,true);v.setUint16(26,n.length,true);h.set(n,30);parts.push(h,b);
      const z=new Uint8Array(46+n.length),w=new DataView(z.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint16(14,33,true);w.setUint32(16,crc,true);w.setUint32(20,b.length,true);w.setUint32(24,b.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);z.set(n,46);central.push(z);offset+=h.length+b.length;centralSize+=z.length;
    }
    const e=new Uint8Array(22),d=new DataView(e.buffer);d.setUint32(0,0x06054b50,true);d.setUint16(8,central.length,true);d.setUint16(10,central.length,true);d.setUint32(12,centralSize,true);d.setUint32(16,offset,true);
    return new Blob([...parts,...central,e],{type});
  }
  const ct = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>';
  const rel = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
  const officeRel='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const slug = v => String(v||'Багшийн-тайлан').trim().replace(/[\\/:*?"<>|\u0000-\u001f]+/g,'-').slice(0,100)||'Багшийн-тайлан';
  const filename=(v,ext)=>slug(v).replace(new RegExp('\\.'+ext+'$','i'),'')+'.'+ext;
  function download(blob,name){
    const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);
  }
  function lineBlocks(title,lines) {
    return [{kind:'heading',level:1,text:String(title)},...lines.flatMap(x=>String(x??'').split(/\r?\n/)).map(text=>({kind:'text',text}))];
  }
  function htmlBlocks(title,html){
    // DOMParser is inert: only text and table cells are copied, never active HTML.
    const root=new DOMParser().parseFromString(String(html),'text/html').body;
    const blocks=[]; let pending='';
    const flush=()=>{if(pending.trim())blocks.push({kind:'text',text:pending.trim()});pending='';};
    function cellText(el) {return Array.from(el.childNodes).map(n=>n.nodeType===3?n.nodeValue:n.nodeName==='BR'?'\n':n.nodeType===1?cellText(n):'').join('').trim();}
    function visit(node){
      if(node.nodeType===3){pending+=node.nodeValue;return;}
      if(node.nodeType!==1)return;
      const tag=node.tagName;
      if(['SCRIPT','STYLE','LINK','META','IFRAME','OBJECT','IMG','SVG','FORM'].includes(tag))return;
      if(tag==='BR'){pending+='\n';return;}
      if(node.classList.contains('line')){pending+=' __________________ ';return;}
      if(tag==='TABLE'){
        flush();const rows=Array.from(node.rows).map(r=>({header:Array.from(r.cells).some(c=>c.tagName==='TH'),cells:Array.from(r.cells).flatMap(c=>[cellText(c),...Array(Math.max(0,Math.min(30,c.colSpan)-1)).fill('')])}));
        if(rows.length)blocks.push({kind:'table',rows});return;
      }
      if(/^H[1-6]$/.test(tag)){flush();blocks.push({kind:'heading',level:Number(tag[1]),text:cellText(node)});return;}
      if(['P','DIV','ARTICLE','SECTION','LI','UL','OL','PRE','BLOCKQUOTE'].includes(tag)){
        flush();if(tag==='LI')pending+='• ';
        if(tag==='DIV'&&!node.textContent.trim()&&/height\s*:/.test(node.getAttribute('style')||'')){blocks.push({kind:'space',height:64});return;}
        for(const child of node.childNodes)visit(child);flush();return;
      }
      for(const child of node.childNodes)visit(child);
    }
    for(const n of root.childNodes)visit(n);flush();
    if(!blocks.length||blocks[0].kind!=='heading'||blocks[0].text!==String(title))blocks.unshift({kind:'heading',level:1,text:String(title)});
    return blocks;
  }
  function wordBlob(title,blocks){
    const p=(t,style={})=>{
      const size=style.heading===1?32:style.heading?27:style.cell?19:22;
      const pieces=String(t??'').split(/\r?\n/).map(x=>'<w:t xml:space="preserve">'+xml(x)+'</w:t>').join('<w:br/>');
      return '<w:p><w:pPr><w:spacing w:after="'+(style.cell?35:style.heading?160:85)+'"/>'+(style.heading?'<w:keepNext/>':'')+'</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="'+size+'"/><w:szCs w:val="'+size+'"/>'+(style.heading||style.bold?'<w:b/>':'')+'</w:rPr>'+pieces+'</w:r></w:p>';
    };
    const cols=Math.max(0,...blocks.filter(b=>b.kind==='table').map(b=>Math.max(...b.rows.map(r=>r.cells.length))));
    const landscape=cols>7, width=landscape?16838:11906, height=landscape?11906:16838, usable=width-2268;
    const body=blocks.map(b=>{
      if(b.kind==='heading')return p(b.text,{heading:b.level});
      if(b.kind==='text')return p(b.text);
      if(b.kind==='space')return '<w:p><w:pPr><w:spacing w:after="900"/></w:pPr></w:p>';
      if(b.kind!=='table')return '';
      const n=Math.max(...b.rows.map(r=>r.cells.length)),cw=Math.floor(usable/n);
      const border=['top','left','bottom','right','insideH','insideV'].map(x=>'<w:'+x+' w:val="single" w:sz="4" w:color="B5B5BF"/>').join('');
      return '<w:tbl><w:tblPr><w:tblW w:w="'+usable+'" w:type="dxa"/><w:tblBorders>'+border+'</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+Array(n).fill('<w:gridCol w:w="'+cw+'"/>').join('')+'</w:tblGrid>'+b.rows.map(r=>'<w:tr>'+ (r.header?'<w:trPr><w:tblHeader/></w:trPr>':'')+Array.from({length:n},(_,i)=>'<w:tc><w:tcPr><w:tcW w:w="'+cw+'" w:type="dxa"/>'+(r.header?'<w:shd w:fill="EDE8F4"/>':'')+'</w:tcPr>'+p(r.cells[i]??'',{cell:true,bold:r.header})+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>'+p('');
    }).join('');
    return packageZip({
      '[Content_Types].xml':decl+ct+'<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      '_rels/.rels':decl+rel+'<Relationship Id="rId1" Type="'+officeRel+'officeDocument" Target="word/document.xml"/></Relationships>',
      'word/document.xml':decl+'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="'+width+'" w:h="'+height+'"'+(landscape?' w:orient="landscape"':'')+'/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>'
    },'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  }
  function colName(n){let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
  function excelBlob(sheets){
    if(!sheets.length)throw Error('Excel тайланд өгөгдөл алга.');
    const names=new Set(), files={}, titles=[];
    for(let i=0;i<sheets.length;i++){
      let [name,rows]=sheets[i],base=String(name||'Тайлан').replace(/[\\/\[\]?*:]/g,' ').trim().slice(0,31).replace(/^'+|'+$/g,'')||'Тайлан',n=base,k=2;
      while(names.has(n.toLowerCase())){const suf=' '+k++;n=base.slice(0,31-suf.length)+suf;}
      names.add(n.toLowerCase());titles.push(n);
      if(rows.length>1048576)throw Error('Excel мөрийн хязгаараас хэтэрсэн.');
      const widths=[];const content=rows.map((row,ri)=>{
        if(row.length>16384)throw Error('Excel баганын хязгаараас хэтэрсэн.');
        return '<row r="'+(ri+1)+'">'+row.map((value,ci)=>{
          const ref=colName(ci)+(ri+1),st=ri===0?' s="1"':'';
          widths[ci]=Math.max(widths[ci]||10,Math.min(48,String(value??'').length+2));
          if(typeof value==='number'&&Number.isFinite(value))return '<c r="'+ref+'"'+st+'><v>'+value+'</v></c>';
          if(typeof value==='boolean')return '<c r="'+ref+'" t="b"'+st+'><v>'+(value?1:0)+'</v></c>';
          return '<c r="'+ref+'" t="inlineStr"'+st+'><is><t xml:space="preserve">'+xml(String(value??'').slice(0,32767))+'</t></is></c>';
        }).join('')+'</row>';
      }).join('');
      files['xl/worksheets/sheet'+(i+1)+'.xml']=decl+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+widths.map((w,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+content+'</sheetData></worksheet>';
    }
    const type='application/vnd.openxmlformats-officedocument.spreadsheetml.';
    files['[Content_Types].xml']=decl+ct+'<Override PartName="/xl/workbook.xml" ContentType="'+type+'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="'+type+'styles+xml"/>'+titles.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="'+type+'worksheet+xml"/>').join('')+'</Types>';
    files['_rels/.rels']=decl+rel+'<Relationship Id="rId1" Type="'+officeRel+'officeDocument" Target="xl/workbook.xml"/></Relationships>';
    files['xl/workbook.xml']=decl+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="'+officeRel.slice(0,-1)+'"><sheets>'+titles.map((name,i)=>'<sheet name="'+xml(name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>';
    files['xl/_rels/workbook.xml.rels']=decl+rel+titles.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+officeRel+'worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId'+(titles.length+1)+'" Type="'+officeRel+'styles" Target="styles.xml"/></Relationships>';
    files['xl/styles.xml']=decl+'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDE8F4"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    return packageZip(files,type+'sheet');
  }
  function wrap(ctx,text,width){
    const out=[];
    for(const raw of String(text??'').split(/\r?\n/)){
      let line='';
      for(const word of raw.split(/\s+/)){
        const next=line?line+' '+word:word;
        if(ctx.measureText(next).width<=width){line=next;continue;}
        if(line){out.push(line);line='';}
        for(const ch of word){if(line&&ctx.measureText(line+ch).width>width){out.push(line);line='';}line+=ch;}
      }
      out.push(line);
    }
    return out;
  }
  // PDF pages are rasterized locally to preserve Mongolian Cyrillic on every device.
  // No external font, PDF service, or popup is required.
  function pdfBlob(title,blocks){
    const maxCols=Math.max(0,...blocks.filter(b=>b.kind==='table').map(b=>Math.max(...b.rows.map(r=>r.cells.length))));
    const wide=maxCols>7,pw=wide?841.89:595.28,ph=wide?595.28:841.89,scale=2,W=Math.round(pw*scale),H=Math.round(ph*scale);
    const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
    const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('PDF үүсгэх боломжгүй байна.');
    const margin=36,inner=pw-margin*2,limit=ph-margin-20,pages=[];let y=margin;
    ctx.scale(scale,scale);
    function begin(){ctx.fillStyle='#fff';ctx.fillRect(0,0,pw,ph);ctx.textBaseline='top';ctx.fillStyle='#17171b';y=margin;}
    function finish(){
      ctx.font='9px Arial, sans-serif';ctx.fillStyle='#696970';ctx.fillText('Багшийн ухаалаг туслах  •  '+(pages.length+1),margin,ph-margin+5);
      const b64=canvas.toDataURL('image/jpeg',0.88).split(',')[1];if(!b64)throw Error('PDF хуудас үүссэнгүй.');
      pages.push(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)));
      if(pages.length>250)throw Error('PDF хэт олон хуудастай. Тайлангаа хугацаа эсвэл ангиар хувааж татна уу.');
    }
    const newPage=()=>{finish();begin();};
    const ensure=h=>{if(y+h>limit&&y>margin)newPage();};
    begin();
    for(const b of blocks){
      if(b.kind==='space'){ensure(b.height);y+=b.height;continue;}
      if(b.kind==='text'||b.kind==='heading'){
        const size=b.kind==='heading'?(b.level===1?20:15):11,lh=size*1.4;
        const font=(b.kind==='heading'?'bold ':'')+size+'px Arial, sans-serif';
        ctx.font=font;const lines=wrap(ctx,b.text,inner);
        if(b.kind==='heading')ensure(lh*2);for(const line of lines){ensure(lh);ctx.font=font;ctx.fillStyle='#17171b';ctx.fillText(line,margin,y);y+=lh;}y+=b.kind==='heading'?8:5;continue;
      }
      if(b.kind!=='table')continue;
      const n=Math.max(...b.rows.map(r=>r.cells.length)),cw=inner/n,fs=n>10?8:n>7?9:10,lh=fs*1.32,pad=4;
      const header=b.rows[0]?.header?b.rows[0]:null;
      const measure=r=>{
        const font=(r.header?'bold ':'')+fs+'px Arial, sans-serif';ctx.font=font;
        const cells=Array.from({length:n},(_,i)=>wrap(ctx,r.cells[i]??'',cw-pad*2));
        return {font,cells,count:Math.max(...cells.map(a=>a.length))};
      };
      function drawPart(r,m,from,to){
        const h=(to-from)*lh+pad*2;
        for(let j=0;j<n;j++){const x=margin+j*cw;
          ctx.fillStyle=r.header?'#eee9f4':'#ffffff';ctx.fillRect(x,y,cw,h);ctx.strokeStyle='#a4a4b0';ctx.lineWidth=.45;ctx.strokeRect(x,y,cw,h);ctx.fillStyle='#17171b';ctx.font=m.font;
          m.cells[j].slice(from,to).forEach((v,k)=>ctx.fillText(v,x+pad,y+pad+k*lh));
        }y+=h;
      }
      function repeatHeader(){
        if(!header)return;const m=measure(header);const h=m.count*lh+pad*2;
        if(h<Math.min(150,limit-margin-lh*3))drawPart(header,m,0,m.count);
      }
      for(let ri=0;ri<b.rows.length;ri++){
        const r=b.rows[ri],m=measure(r);let at=0;
        const full=m.count*lh+pad*2;
        if(full<=limit-margin&&y+full>limit&&y>margin){newPage();if(ri>0)repeatHeader();}
        while(at<m.count){
          let capacity=Math.floor((limit-y-pad*2)/lh);
          if(capacity<1){newPage();if(ri>0)repeatHeader();capacity=Math.max(1,Math.floor((limit-y-pad*2)/lh));}
          const end=Math.min(m.count,at+capacity);drawPart(r,m,at,end);at=end;
          if(at<m.count){newPage();if(ri>0)repeatHeader();}
        }
      }y+=10;
    }
    finish();canvas.width=1;canvas.height=1;
    const out=[],offsets=[0];let pos=0;
    function add(v){const b=typeof v==='string'?enc.encode(v):v;out.push(b);pos+=b.length;}
    function obj(id,content){offsets[id]=pos;add(id+' 0 obj\n');for(const p of content)add(p);add('\nendobj\n');}
    add('%PDF-1.4\n%');add(new Uint8Array([0xe2,0xe3,0xcf,0xd3,10]));
    obj(1,['<< /Type /Catalog /Pages 2 0 R >>']);
    obj(2,['<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>']);
    for(let i=0;i<pages.length;i++){
      const p=3+i*3,im=p+1,cmd=p+2,image=pages[i],draw='q '+pw+' 0 0 '+ph+' 0 0 cm /PageImage Do Q\n';
      obj(p,['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+pw+' '+ph+'] /Resources << /XObject << /PageImage '+im+' 0 R >> >> /Contents '+cmd+' 0 R >>']);
      obj(im,['<< /Type /XObject /Subtype /Image /Width '+W+' /Height '+H+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.length+' >>\nstream\n',image,'\nendstream']);
      obj(cmd,['<< /Length '+enc.encode(draw).length+' >>\nstream\n',draw,'endstream']);
    }
    const start=pos;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
    for(let i=1;i<offsets.length;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
    add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
    return new Blob(out,{type:'application/pdf'});
  }
  function deliver(create,name,ext,msg){
    try{download(create(),filename(name,ext));if(msg)msg(ext.toUpperCase()+' файл бэлэн.');return true;}
    catch(e){if(msg)msg(e.message||'Тайлан үүсгэж чадсангүй.');else alert(e.message||'Тайлан үүсгэж чадсангүй.');return false;}
  }
  window.GMExport={
    word:(title,lines,msg)=>deliver(()=>wordBlob(title,lineBlocks(title,lines)),title,'docx',msg),
    wordHtml:(name,title,html,msg)=>deliver(()=>wordBlob(title,htmlBlocks(title,html)),name,'docx',msg),
    excel:(name,sheets,msg)=>deliver(()=>excelBlob(sheets),name,'xlsx',msg),
    pdf:(title,lines,msg)=>deliver(()=>pdfBlob(title,lineBlocks(title,lines)),title,'pdf',msg),
    pdfHtml:(name,title,html,msg)=>deliver(()=>pdfBlob(title,htmlBlocks(title,html)),name,'pdf',msg),
    // Existing report callers use this name; the button now downloads a PDF.
    print:(title,lines,msg)=>deliver(()=>pdfBlob(title,lineBlocks(title,lines)),title,'pdf',msg)
  };
})();
