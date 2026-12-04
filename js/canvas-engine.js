const MIN_SIZE = 12;
const clone = value => JSON.parse(JSON.stringify(value));

export class CanvasEditor {
  constructor(canvas, onChange = () => {}, onSelection = () => {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onChange = onChange;
    this.onSelection = onSelection;
    this.project = null;
    this.pageIndex = 0;
    this.zoom = 0.65;
    this.selectedId = null;
    this.mode = null;
    this.dragStart = null;
    this.history = [];
    this.future = [];
    this.historyLimit = 24;
    this.showGrid = false;
    this.imageCache = new Map();
    this._bindEvents();
  }

  get page() { return this.project?.pages?.[this.pageIndex]; }
  get selected() { return this.page?.objects?.find(o => o.id === this.selectedId) || null; }

  setProject(project) {
    this.project = project;
    this.pageIndex = Math.min(project.activePage || 0, project.pages.length - 1);
    this.selectedId = null;
    this.history = [];
    this.future = [];
    this._pushHistory();
    this.fitToWorkspace();
    this.render();
    this.onSelection(null);
  }

  setPage(index) {
    if (!this.project || index < 0 || index >= this.project.pages.length) return;
    this.pageIndex = index;
    this.project.activePage = index;
    this.selectedId = null;
    this.history = [];
    this.future = [];
    this._pushHistory();
    this.render();
    this.onSelection(null);
    this.onChange();
  }

  setZoom(zoom) {
    this.zoom = Math.max(0.15, Math.min(1.6, zoom));
    this.render();
  }

  fitToWorkspace() {
    if (!this.page) return;
    const host = this.canvas.parentElement?.parentElement;
    const maxW = Math.max(240, (host?.clientWidth || 900) - 88);
    const maxH = Math.max(220, (host?.clientHeight || 620) - 90);
    this.zoom = Math.min(0.92, maxW / this.page.width, maxH / this.page.height);
    this.zoom = Math.max(0.12, this.zoom);
    this.render();
  }

  render(includeSelection = true) {
    if (!this.page) return;
    const { width, height } = this.page;
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    this.canvas.width = Math.round(width * this.zoom * dpr);
    this.canvas.height = Math.round(height * this.zoom * dpr);
    this.canvas.style.width = `${Math.round(width * this.zoom)}px`;
    this.canvas.style.height = `${Math.round(height * this.zoom)}px`;
    this.ctx.setTransform(this.zoom * dpr, 0, 0, this.zoom * dpr, 0, 0);
    this.ctx.clearRect(0, 0, width, height);
    this.ctx.fillStyle = this.page.background || '#ffffff';
    this.ctx.fillRect(0, 0, width, height);
    if (this.showGrid) {
      this.ctx.save(); this.ctx.strokeStyle = 'rgba(108,85,223,.13)'; this.ctx.lineWidth = 1 / this.zoom;
      for (let x = 50; x < width; x += 50) { this.ctx.beginPath(); this.ctx.moveTo(x, 0); this.ctx.lineTo(x, height); this.ctx.stroke(); }
      for (let y = 50; y < height; y += 50) { this.ctx.beginPath(); this.ctx.moveTo(0, y); this.ctx.lineTo(width, y); this.ctx.stroke(); }
      this.ctx.restore();
    }
    for (const object of this.page.objects) if (!object.hidden) this._drawObject(this.ctx, object);
    if (includeSelection && this.selected) this._drawSelection(this.ctx, this.selected);
  }

  _drawObject(ctx, o) {
    ctx.save();
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
    ctx.translate(cx, cy);
    ctx.rotate((o.rotation || 0) * Math.PI / 180);
    ctx.globalAlpha = o.opacity ?? 1;
    if (o.type === 'image') {
      ctx.scale(o.flipX ? -1 : 1, o.flipY ? -1 : 1);
      if (o.brightness !== undefined || o.contrast !== undefined || o.saturation !== undefined) {
        ctx.filter = `brightness(${o.brightness ?? 100}%) contrast(${o.contrast ?? 100}%) saturate(${o.saturation ?? 100}%)`;
      }
    }
    ctx.lineWidth = o.strokeWidth || 0;
    ctx.strokeStyle = o.stroke || 'transparent';
    ctx.fillStyle = o.fill || '#6c55df';
    if (o.shadow) { ctx.shadowColor = 'rgba(0,0,0,.22)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5; }
    const x = -o.w / 2, y = -o.h / 2;
    switch (o.type) {
      case 'rect':
        if (o.radius && ctx.roundRect) ctx.beginPath(), ctx.roundRect(x, y, o.w, o.h, o.radius);
        else ctx.beginPath(), ctx.rect(x, y, o.w, o.h);
        if (o.fill !== 'transparent') ctx.fill(); if (o.strokeWidth) ctx.stroke(); break;
      case 'ellipse':
        ctx.beginPath(); ctx.ellipse(0, 0, Math.max(1, o.w / 2), Math.max(1, o.h / 2), 0, 0, Math.PI * 2);
        if (o.fill !== 'transparent') ctx.fill(); if (o.strokeWidth) ctx.stroke(); break;
      case 'triangle':
        ctx.beginPath(); ctx.moveTo(0, -o.h / 2); ctx.lineTo(o.w / 2, o.h / 2); ctx.lineTo(-o.w / 2, o.h / 2); ctx.closePath();
        if (o.fill !== 'transparent') ctx.fill(); if (o.strokeWidth) ctx.stroke(); break;
      case 'star': {
        ctx.beginPath(); const spikes = 5, outer = Math.min(o.w, o.h) / 2, inner = outer * .44;
        for (let i = 0; i < spikes * 2; i++) { const r = i % 2 ? inner : outer; const a = -Math.PI / 2 + i * Math.PI / spikes; const px = Math.cos(a) * r, py = Math.sin(a) * r; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
        ctx.closePath(); if (o.fill !== 'transparent') ctx.fill(); if (o.strokeWidth) ctx.stroke(); break;
      }
      case 'line':
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(-x, -y); ctx.strokeStyle = o.stroke || o.fill || '#222'; ctx.lineWidth = o.strokeWidth || 4; ctx.stroke(); break;
      case 'text': {
        const size = o.fontSize || Math.max(16, Math.round(o.h * .55));
        const weight = o.bold ? '700' : '400'; const italic = o.italic ? 'italic ' : '';
        ctx.font = `${italic}${weight} ${size}px ${o.fontFamily || 'DM Sans, Arial, sans-serif'}`;
        ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'top';
        ctx.fillStyle = o.fill || '#202033';
        if (o.textBackground && o.textBackground !== 'transparent') { ctx.fillStyle = o.textBackground; ctx.fillRect(x, y, o.w, o.h); ctx.fillStyle = o.fill || '#202033'; }
        const lines = String(o.text || '').split('\n'); const lineHeight = size * (o.lineHeight || 1.2);
        const startX = o.align === 'center' ? 0 : o.align === 'right' ? o.w / 2 : x;
        lines.forEach((line, i) => {
          const yy = y + i * lineHeight;
          if (o.shadow) { ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2; }
          ctx.fillText(line, startX, yy, Math.max(20, o.w));
          if (o.underline) { const metrics = ctx.measureText(line); const tx = o.align === 'center' ? -metrics.width / 2 : o.align === 'right' ? o.w / 2 - metrics.width : x; ctx.beginPath(); ctx.moveTo(tx, yy + size + 2); ctx.lineTo(tx + metrics.width, yy + size + 2); ctx.strokeStyle = o.fill; ctx.lineWidth = Math.max(1, size / 18); ctx.stroke(); }
        });
        break;
      }
      case 'image': {
        let image = this.imageCache.get(o.src);
        if (!image) { image = new Image(); this.imageCache.set(o.src, image); image.onload = () => this.render(); image.src = o.src; }
        if (image.complete && image.naturalWidth) {
          if (o.fit === 'cover') {
            const scale = Math.max(o.w / image.width, o.h / image.height); const sw = o.w / scale, sh = o.h / scale; ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, o.w, o.h);
          } else ctx.drawImage(image, x, y, o.w, o.h);
          if (o.strokeWidth) { ctx.strokeStyle = o.stroke; ctx.strokeRect(x, y, o.w, o.h); }
        } else { ctx.fillStyle = '#eceaf3'; ctx.fillRect(x, y, o.w, o.h); ctx.fillStyle = '#777'; ctx.font = '12px sans-serif'; ctx.fillText('Loading image…', x + 8, y + 8); }
        break;
      }
      default: ctx.fillRect(x, y, o.w, o.h);
    }
    ctx.restore();
  }

  _drawSelection(ctx, o) {
    ctx.save(); ctx.translate(o.x + o.w / 2, o.y + o.h / 2); ctx.rotate((o.rotation || 0) * Math.PI / 180);
    ctx.strokeStyle = '#735be6'; ctx.lineWidth = 1.5 / this.zoom; ctx.setLineDash([5 / this.zoom, 3 / this.zoom]); ctx.strokeRect(-o.w / 2, -o.h / 2, o.w, o.h); ctx.setLineDash([]);
    const handles = this._handlePoints(o.w, o.h); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#735be6'; ctx.lineWidth = 1.5 / this.zoom;
    for (const p of handles) { ctx.beginPath(); ctx.rect(p.x - 5 / this.zoom, p.y - 5 / this.zoom, 10 / this.zoom, 10 / this.zoom); ctx.fill(); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, -o.h / 2); ctx.lineTo(0, -o.h / 2 - 28 / this.zoom); ctx.stroke(); ctx.beginPath(); ctx.arc(0, -o.h / 2 - 28 / this.zoom, 5 / this.zoom, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  _handlePoints(w, h) { return [{x:-w/2,y:-h/2,id:'nw'},{x:0,y:-h/2,id:'n'},{x:w/2,y:-h/2,id:'ne'},{x:w/2,y:0,id:'e'},{x:w/2,y:h/2,id:'se'},{x:0,y:h/2,id:'s'},{x:-w/2,y:h/2,id:'sw'},{x:-w/2,y:0,id:'w'}]; }
  _screenToWorld(e) { const r = this.canvas.getBoundingClientRect(); return {x:(e.clientX-r.left)*(this.page.width/r.width),y:(e.clientY-r.top)*(this.page.height/r.height)}; }
  _worldToLocal(point, o) { const cx=o.x+o.w/2,cy=o.y+o.h/2,angle=-(o.rotation||0)*Math.PI/180,dx=point.x-cx,dy=point.y-cy; return {x:dx*Math.cos(angle)-dy*Math.sin(angle),y:dx*Math.sin(angle)+dy*Math.cos(angle)}; }
  _hitTest(point) {
    for (let i=this.page.objects.length-1;i>=0;i--) {
      const o=this.page.objects[i]; if(o.hidden||o.locked) continue;
      if(o.type==='path' && Array.isArray(o.points) && o.points.length){
        const tolerance=Math.max(8, (o.strokeWidth||4)+5);
        for(let j=1;j<o.points.length;j++){const a={x:o.x+o.points[j-1].x,y:o.y+o.points[j-1].y},b={x:o.x+o.points[j].x,y:o.y+o.points[j].y};const dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;const t=len2?Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/len2)):0;const qx=a.x+t*dx,qy=a.y+t*dy;if(Math.hypot(point.x-qx,point.y-qy)<tolerance)return o;}
        continue;
      }
      const p=this._worldToLocal(point,o); if(p.x>=-o.w/2&&p.x<=o.w/2&&p.y>=-o.h/2&&p.y<=o.h/2) return o;
    }
    return null;
  }
  _handleHit(point,o) {
    const local=this._worldToLocal(point,o); const tolerance=10/this.zoom;
    if(Math.hypot(local.x,local.y+o.h/2+28/this.zoom)<tolerance) return 'rotate';
    for(const h of this._handlePoints(o.w,o.h)) if(Math.hypot(local.x-h.x,local.y-h.y)<tolerance) return h.id;
    return null;
  }

  _bindEvents() {
    this.canvas.addEventListener('pointerdown', e => {
      if (!this.page) return;
      const p=this._screenToWorld(e); const selected=this.selected; const handle=selected?this._handleHit(p,selected):null;
      if(handle){ this.mode=handle==='rotate'?'rotate':'resize'; this.dragStart={point:p,object:clone(selected),handle}; this.canvas.setPointerCapture(e.pointerId); return; }
      const target=this._hitTest(p);
      if(target){ if(this.selectedId!==target.id){this.selectedId=target.id;this.onSelection(target);this.render();} this.mode='move';this.dragStart={point:p,object:clone(target)};this.canvas.setPointerCapture(e.pointerId); }
      else { this.selectedId=null;this.onSelection(null);this.render();this.mode=null; }
    });
    this.canvas.addEventListener('pointermove', e => {
      if(!this.mode||!this.dragStart||!this.selected) return;
      const p=this._screenToWorld(e),start=this.dragStart,obj=this.selected,base=start.object;
      if(this.mode==='move'){obj.x=base.x+p.x-start.point.x;obj.y=base.y+p.y-start.point.y;}
      else if(this.mode==='rotate'){const cx=base.x+base.w/2,cy=base.y+base.h/2;const a0=Math.atan2(start.point.y-cy,start.point.x-cx),a1=Math.atan2(p.y-cy,p.x-cx);obj.rotation=(base.rotation||0)+(a1-a0)*180/Math.PI;}
      else if(this.mode==='resize'){
        const current=this._worldToLocal(p,{...base});const original=this._worldToLocal(start.point,{...base});const dx=current.x-original.x,dy=current.y-original.y;const h=start.handle;let nw=base.w,nh=base.h;
        if(h.includes('e')) nw=Math.max(MIN_SIZE,base.w+dx); if(h.includes('w')) nw=Math.max(MIN_SIZE,base.w-dx);
        if(h.includes('s')) nh=Math.max(MIN_SIZE,base.h+dy); if(h.includes('n')) nh=Math.max(MIN_SIZE,base.h-dy);
        const shiftX=h.includes('e')||h.includes('w')?dx/2:0,shiftY=h.includes('n')||h.includes('s')?dy/2:0;
        const angle=(base.rotation||0)*Math.PI/180;const worldShiftX=shiftX*Math.cos(angle)-shiftY*Math.sin(angle),worldShiftY=shiftX*Math.sin(angle)+shiftY*Math.cos(angle);
        const ncx=base.x+base.w/2+worldShiftX,ncy=base.y+base.h/2+worldShiftY;obj.w=nw;obj.h=nh;obj.x=ncx-nw/2;obj.y=ncy-nh/2;
      }
      this.render();this.onSelection(obj);
    });
    const finish=()=>{if(this.mode&&this.dragStart){this._pushHistory();this.onChange();}this.mode=null;this.dragStart=null;};
    this.canvas.addEventListener('pointerup',finish);this.canvas.addEventListener('pointercancel',finish);this.canvas.addEventListener('dblclick',e=>{const p=this._screenToWorld(e),o=this._hitTest(p);if(o?.type==='text')this.onTextEdit(o);});
  }

  onTextEdit(callback){this.textEditCallback=callback;}
  addObject(object){const o={id:crypto.randomUUID(),x:80,y:80,w:240,h:140,rotation:0,opacity:1,fill:'#765de5',stroke:'',strokeWidth:0,hidden:false,locked:false,...object};this.page.objects.push(o);this.selectedId=o.id;this._pushHistory();this.render();this.onSelection(o);this.onChange();return o;}
  updateSelected(patch){if(!this.selected)return;Object.assign(this.selected,patch);this._pushHistory();this.render();this.onSelection(this.selected);this.onChange();}
  deleteSelected(){if(!this.selected)return;this.page.objects=this.page.objects.filter(o=>o.id!==this.selectedId);this.selectedId=null;this._pushHistory();this.render();this.onSelection(null);this.onChange();}
  duplicateSelected(){if(!this.selected)return;const o=clone(this.selected);o.id=crypto.randomUUID();o.x+=24;o.y+=24;this.page.objects.push(o);this.selectedId=o.id;this._pushHistory();this.render();this.onSelection(o);this.onChange();}
  _pushHistory(){if(!this.page)return;const state=JSON.stringify({objects:this.page.objects,background:this.page.background,width:this.page.width,height:this.page.height});if(this.history[this.history.length-1]!==state)this.history.push(state);if(this.history.length>this.historyLimit)this.history.shift();this.future=[];}
  undo(){if(this.history.length<2)return;const current=this.history.pop();this.future.push(current);this._restoreState(this.history[this.history.length-1]);}
  redo(){if(!this.future.length)return;const next=this.future.pop();this.history.push(next);this._restoreState(next);}
  _restoreState(state){const parsed=JSON.parse(state);this.page.objects=parsed.objects;this.page.background=parsed.background;this.page.width=parsed.width;this.page.height=parsed.height;if(!this.page.objects.some(o=>o.id===this.selectedId))this.selectedId=null;this.render();this.onSelection(this.selected);this.onChange();}
  moveLayer(id,direction){const list=this.page.objects,index=list.findIndex(o=>o.id===id),next=index+direction;if(index<0||next<0||next>=list.length)return;[list[index],list[next]]=[list[next],list[index]];this._pushHistory();this.render();this.onChange();}
  select(id){this.selectedId=id;this.render();this.onSelection(this.selected);}
  exportCanvas(scale=1){const page=this.page;const out=document.createElement('canvas');out.width=Math.round(page.width*scale);out.height=Math.round(page.height*scale);const ctx=out.getContext('2d');ctx.scale(scale,scale);ctx.fillStyle=page.background||'#fff';ctx.fillRect(0,0,page.width,page.height);for(const o of page.objects)if(!o.hidden)this._drawObject(ctx,o);return out;}
  addPage(page){this.project.pages.push(page);this.setPage(this.project.pages.length-1);}
}
