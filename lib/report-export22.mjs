// Minimal native XLSX (OOXML/ZIP) and PDF 1.4 generators, without network libraries.
// Text-only XLSX cells are inline strings, never executable formulas.
import {deflateRawSync} from 'node:zlib';
const xml=v=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
const table=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc(b){let n=0xffffffff;for(const x of b)n=table[(n^x)&255]^(n>>>8);return (n^0xffffffff)>>>0;}
export function zip22(files){
 const local=[],central=[];let offset=0,centralSize=0;
 for(const [name,content] of Object.entries(files)){
  const fn=Buffer.from(name),raw=Buffer.from(content),data=deflateRawSync(raw),cs=crc(raw);
  const h=Buffer.alloc(30);h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(20,4);h.writeUInt16LE(0x800,6);h.writeUInt16LE(8,8);h.writeUInt16LE(0x21,12);h.writeUInt32LE(cs,14);h.writeUInt32LE(data.length,18);h.writeUInt32LE(raw.length,22);h.writeUInt16LE(fn.length,26);
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt16LE(8,10);c.writeUInt16LE(0x21,14);c.writeUInt32LE(cs,16);c.writeUInt32LE(data.length,20);c.writeUInt32LE(raw.length,24);c.writeUInt16LE(fn.length,28);c.writeUInt32LE(offset,42);
  local.push(h,fn,data);central.push(c,fn);offset+=h.length+fn.length+data.length;centralSize+=c.length+fn.length;
 }
 const end=Buffer.alloc(22),count=Object.keys(files).length;end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(count,8);end.writeUInt16LE(count,10);end.writeUInt32LE(centralSize,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...local,...central,end]);
}
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function cell(v,c,r,type,style){
 const addr=String.fromCharCode(65+c)+r;
 if(v==null)return '<c r="'+addr+'"/>';
 if((type==='number'||type==='money')&&typeof v==='number'&&Number.isFinite(v))return '<c r="'+addr+'" s="'+(type==='money'?2:0)+'"><v>'+String(type==='money'?v/100:v)+'</v></c>';
 return '<c r="'+addr+'" s="'+(style||0)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
}
function sheet(columns,rows){
 const cols='<cols>'+columns.map((c,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+(c.type==='text'?44:24)+'" customWidth="1"/>').join('')+'</cols>';
 const data=[columns.map(x=>x.label),...rows].map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>cell(v,j,i+1,i?columns[j].type:'text',i?0:1)).join('')+'</row>').join('');
 return header+'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+cols+'<sheetData>'+data+'</sheetData></worksheet>';
}
const withKpis=report=>report.kpis?.length?{...report,sections:[{title:'Indicadores clave',columns:[{label:'Indicador',type:'text'},{label:'Valor PEN',type:'money'},{label:'Cantidad o %',type:'number'},{label:'Anterior PEN',type:'money'},{label:'Anterior cantidad o %',type:'number'}],rows:report.kpis.map(k=>[k.label,k.type==='money'?k.value:null,k.type!=='money'?k.value:null,k.type==='money'?(k.previous??null):null,k.type!=='money'?(k.previous??null):null])},...report.sections]}:report;
export function xlsx22(report){
 report=withKpis(report);
 const sheets=[{title:'Información',columns:[{label:'Campo',type:'text'},{label:'Valor',type:'text'}],rows:[['Reporte',report.title],['Empresa',report.company],['Alcance',report.scope],['Desde',report.from],['Hasta',report.to],['Generado',report.generated],...report.notes.map(n=>['Nota',n])]},...report.sections];
 const files={};
 files['[Content_Types].xml']=header+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>';
 files['_rels/.rels']=header+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>';
 files['xl/workbook.xml']=header+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+xml((i?'0'+i+' ':'')+s.title.slice(0,27))+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>';
 files['xl/_rels/workbook.xml.rels']=header+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rIdStyles" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>';
 files['xl/styles.xml']=header+'<styleSheet xmlns="'+ns+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;S/ &quot;#,##0.00;[Red]-&quot;S/ &quot;#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF14635E"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 sheets.forEach((s,i)=>files['xl/worksheets/sheet'+(i+1)+'.xml']=sheet(s.columns,s.rows));
 return zip22(files);
}
// PDF uses landscape A4, common Latin-1 Spanish glyphs and WinAnsi fonts.
const clean=v=>String(v??'—').replace(/[–—]/g,'-').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/[^\x20-\x7e\xa0-\xff]/g,'?');
const esc=v=>clean(v).replace(/[\\()]/g,'\\$&');
const fmt=(v,type)=>v==null?'—':type==='money'?(v/100).toFixed(2):String(v);
function wrap(text,max){const out=[];let s=clean(text);while(s.length>max){let n=s.lastIndexOf(' ',max);if(n<max/2)n=max;out.push(s.slice(0,n));s=s.slice(n).trimStart();}out.push(s);return out;}
export function pdf22(report){
 report=withKpis(report);
 const W=842,H=595,left=32,right=810,usable=right-left;
 let pages=[],commands=[],y=0;
 const text=(x,z,v,size=10,font='F1',color='0.12 0.18 0.22')=>commands.push(color+' rg BT /'+font+' '+size+' Tf 1 0 0 1 '+x+' '+z+' Tm ('+esc(v)+') Tj ET');
 const rect=(x,z,w,h,color)=>commands.push(color+' rg '+x+' '+z+' '+w+' '+h+' re f');
 const page=()=>{if(commands.length){text(left,20,'Óptica Mena · '+(report.version||'F2-17')+' · Página '+(pages.length+1),9);pages.push(commands.join('\n'));}commands=[];rect(left,H-65,usable,35,'0.08 0.35 0.33');text(left+12,H-51,report.title,17,'F2','1 1 1');let z=H-81;for(const line of wrap(report.company+' | '+report.scope,105)){text(left,z,line,10,'F2');z-=13;}text(left,z-1,report.from+' a '+report.to+' | Generado '+report.generated+' | PEN',10);y=z-20;};
 page();
 for(const n of report.notes){for(const line of wrap(n,115)){if(y<50)page();text(left,y,line,9);y-=12;}y-=4;}
 for(const s of report.sections){
  const widths=s.columns.map(c=>c.type==='text'?1.65:1),sum=widths.reduce((a,b)=>a+b,0),ws=widths.map(w=>usable*w/sum);
  const head=()=>{if(y<95)page();text(left,y,s.title,12,'F2');y-=12;const lines=s.columns.map((c,i)=>wrap(c.label,Math.max(8,Math.floor((ws[i]-10)/5))));const h=Math.max(...lines.map(l=>l.length))*11+8;rect(left,y-h,usable,h,'0.88 0.94 0.93');let x=left;lines.forEach((l,i)=>{l.forEach((v,j)=>text(x+5,y-13-j*11,v,9,'F2'));x+=ws[i];});y-=h;};
  head();
  if(!s.rows.length){text(left+5,y-14,'Sin registros',10);y-=24;}
  s.rows.forEach((row,idx)=>{
   const lines=row.map((v,i)=>wrap(fmt(v,s.columns[i].type),Math.max(8,Math.floor((ws[i]-10)/5))));
   const h=Math.max(...lines.map(l=>l.length))*11+8;
   if(y-h<38){page();head();}
   if(idx%2===0)rect(left,y-h,usable,h,'0.96 0.97 0.97');
   let x=left;lines.forEach((l,i)=>{l.forEach((v,j)=>text(x+5,y-13-j*11,v,9));x+=ws[i];});y-=h;
  });y-=20;
 }
 if(commands.length){text(left,20,'Óptica Mena · '+(report.version||'F2-17')+' · Página '+(pages.length+1),9);pages.push(commands.join('\n'));}
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 const refs=[];
 for(const p of pages){const id=objs.length+1;refs.push(id+' 0 R');objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(id+1)+' 0 R >>');objs.push('<< /Length '+Buffer.byteLength(p,'latin1')+' >>\nstream\n'+p+'\nendstream');}
 objs[1]='<< /Type /Pages /Kids ['+refs.join(' ')+'] /Count '+refs.length+' >>';
 let chunks=[Buffer.from('%PDF-1.4\n%âãÏÓ\n','latin1')],pos=chunks[0].length;const offsets=[0];
 objs.forEach((o,i)=>{offsets.push(pos);const b=Buffer.from((i+1)+' 0 obj\n'+o+'\nendobj\n','latin1');chunks.push(b);pos+=b.length;});
 chunks.push(Buffer.from('xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+pos+'\n%%EOF\n','latin1'));
 return Buffer.concat(chunks);
}
export function export22(report,format){
 const content=format==='xlsx'?xlsx22(report):pdf22(report);
 return {name:'Mena-'+report.kind+'-'+report.from+'-'+report.to+'.'+format,mime:format==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'application/pdf',content:content.toString('base64')};
}
