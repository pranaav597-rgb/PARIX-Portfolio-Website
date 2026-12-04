export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function safeFilename(name) {
  return String(name || 'design').trim().replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'design';
}

export function exportImage(editor, format = 'png', scale = 1) {
  const page=editor.page;
  const safeScale=Math.min(scale,8192/Math.max(page.width,page.height),Math.sqrt(16000000/(page.width*page.height)));
  const canvas = editor.exportCanvas(Math.max(.1,safeScale));
  const mime = format === 'jpg' || format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
  canvas.toBlob(blob => {
    if (!blob) return alert('The browser could not export this image. Try a smaller canvas.');
    downloadBlob(blob, `${safeFilename(editor.project.name)}.${format === 'jpeg' ? 'jpg' : format}`);
  }, mime, format === 'png' ? undefined : .94);
}

function escapeXml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
}

export function exportSvg(page, filename) {
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${page.width}" height="${page.height}" viewBox="0 0 ${page.width} ${page.height}">`, `<rect width="100%" height="100%" fill="${escapeXml(page.background || '#fff')}"/>`];
  for (const o of page.objects) {
    if (o.hidden) continue;
    const common = `opacity="${o.opacity ?? 1}" transform="translate(${o.x + o.w/2} ${o.y + o.h/2}) rotate(${o.rotation || 0})"`;
    const x=-o.w/2,y=-o.h/2,fill=escapeXml(o.fill || '#6c55df'),stroke=escapeXml(o.stroke || 'none'),sw=o.strokeWidth || 0;
    if (o.type === 'rect') parts.push(`<rect ${common} x="${x}" y="${y}" width="${o.w}" height="${o.h}" rx="${o.radius || 0}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`);
    else if (o.type === 'ellipse') parts.push(`<ellipse ${common} cx="0" cy="0" rx="${o.w/2}" ry="${o.h/2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`);
    else if (o.type === 'triangle') parts.push(`<polygon ${common} points="0,${y} ${o.w/2},${o.h/2} ${x},${o.h/2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`);
    else if (o.type === 'image') parts.push(`<image ${common} x="${x}" y="${y}" width="${o.w}" height="${o.h}" xlink:href="${escapeXml(o.src)}" preserveAspectRatio="xMidYMid meet"/>`);
    else if (o.type === 'text') { const lines=String(o.text||'').split('\n'),fs=o.fontSize||28,anchor=o.align==='center'?'middle':o.align==='right'?'end':'start',tx=o.align==='center'?0:o.align==='right'?o.w/2:x; parts.push(`<text ${common} x="${tx}" y="${y+fs}" fill="${fill}" font-family="${escapeXml(o.fontFamily||'Arial')}" font-size="${fs}" font-weight="${o.bold?'700':'400'}" font-style="${o.italic?'italic':'normal'}" text-anchor="${anchor}">${lines.map((line,i)=>`<tspan x="${tx}" dy="${i===0?0:fs*1.2}">${escapeXml(line)}</tspan>`).join('')}</text>`); }
    else if (o.type === 'path') { const d=(o.points||[]).map((p,i)=>`${i?'L':'M'} ${p.x} ${p.y}`).join(' '); parts.push(`<path ${common} d="${d}" fill="none" stroke="${escapeXml(o.stroke||'#222')}" stroke-width="${o.strokeWidth||4}" stroke-linecap="round" stroke-linejoin="round"/>`); }
    else if (o.type === 'line') parts.push(`<line ${common} x1="${x}" y1="${y}" x2="${-x}" y2="${-y}" stroke="${escapeXml(o.stroke||o.fill||'#222')}" stroke-width="${o.strokeWidth||4}"/>`);
    else if (o.type === 'star') { let points=[];const outer=Math.min(o.w,o.h)/2,inner=outer*.44;for(let i=0;i<10;i++){const r=i%2?inner:outer,a=-Math.PI/2+i*Math.PI/5;points.push(`${Math.cos(a)*r},${Math.sin(a)*r}`)}parts.push(`<polygon ${common} points="${points.join(' ')}" fill="${fill}"/>`); }
  }
  parts.push('</svg>');
  downloadBlob(new Blob(parts, {type:'image/svg+xml;charset=utf-8'}), `${safeFilename(filename)}.svg`);
}

export function exportProjectJson(project) {
  const data = JSON.stringify({...project, format:'canvasly-project', version:1}, null, 2);
  downloadBlob(new Blob([data], {type:'application/json'}), `${safeFilename(project.name)}.canvasly.json`);
}

export function printProject(editor) {
  const project=editor.project; const oldIndex=editor.pageIndex; const pages=[];
  for(let i=0;i<project.pages.length;i++){editor.pageIndex=i;const c=editor.exportCanvas(1);pages.push(c.toDataURL('image/png'));}
  editor.pageIndex=oldIndex;editor.render();
  const win=window.open('', '_blank');
  if(!win){alert('Your browser blocked the print window. Allow pop-ups for this page and try again.');return;}
  win.document.write(`<!doctype html><html><head><title>${escapeXml(project.name)}</title><style>@page{margin:0}*{box-sizing:border-box}body{margin:0;background:#ddd}.page{width:100vw;height:100vh;display:flex;align-items:center;justify-content:center;page-break-after:always;background:white}.page img{max-width:100%;max-height:100%;object-fit:contain} @media print{body{background:white}.page{width:100vw;height:100vh}}</style></head><body>${pages.map(src=>`<section class="page"><img src="${src}"></section>`).join('')}<script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);
  win.document.close();
}

// Minimal ZIP writer using the uncompressed ZIP "store" method. No server or library required.
const crcTable = (() => { const table = new Uint32Array(256); for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);table[n]=c>>>0;}return table; })();
function crc32(bytes){let crc=0xffffffff;for(const b of bytes)crc=crcTable[(crc^b)&0xff]^(crc>>>8);return (crc^0xffffffff)>>>0;}
function u16(n){return [n&255,(n>>>8)&255];} function u32(n){return [n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255];}
export function exportProjectZip(project) {
  const enc=new TextEncoder();
  const files=[
    {name:'project.canvasly.json',data:enc.encode(JSON.stringify({...project,format:'canvasly-project',version:1},null,2))},
    {name:'README.txt',data:enc.encode(`CANVASLY PROJECT BACKUP\n\nProject: ${project.name}\n\nThis ZIP contains your editable project data and any embedded image assets.\nTo continue editing, open Canvasly in your browser and choose Import project.\n\nProjects are stored locally in the browser and are not uploaded to a server.\n`)}
  ];
  const local=[],central=[];let offset=0;
  for(const file of files){const name=enc.encode(file.name),data=file.data,crc=crc32(data);const header=new Uint8Array([...u32(0x04034b50),...u16(20),...u16(0),...u16(0),...u16(0),...u16(0),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0)]);local.push(header,name,data);const cdir=new Uint8Array([...u32(0x02014b50),...u16(20),...u16(20),...u16(0),...u16(0),...u16(0),...u16(0),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(offset)]);central.push(cdir,name);offset+=header.length+name.length+data.length;}
  const centralSize=central.reduce((n,a)=>n+a.length,0);const end=new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(centralSize),...u32(offset),...u16(0)]);
  downloadBlob(new Blob([...local,...central,end],{type:'application/zip'}),`${safeFilename(project.name)}-project.zip`);
}
