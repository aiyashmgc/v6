// ===== utils.js (shared) =====

// UUID v4 generator
function generateUUID(){
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c=>{
    const r = Math.random()*16|0, v = c==='x'? r : (r&0x3|0x8);
    return v.toString(16);
  });
}

// Debounce
function debounce(fn, wait){
  let t; return (...args)=>{ clearTimeout(t); t = setTimeout(()=>fn.apply(this,args), wait); };
}

// Date helpers (dd/mm/yyyy)
function parseDateDMY(str){
  if(!str) return null;
  const [dd,mm,yyyy] = str.split('/').map(n=>parseInt(n,10));
  if(!dd||!mm||!yyyy) return null;
  return new Date(yyyy, mm-1, dd);
}
function formatDateDMY(date){
  if(!(date instanceof Date)) return '';
  const dd = String(date.getDate()).padStart(2,'0');
  const mm = String(date.getMonth()+1).padStart(2,'0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}
function toISODate(dmy){
  const d = parseDateDMY(dmy);
  if(!d) return '';
  const iso = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  // Avoid timezone offset surprises
  return iso.toISOString().slice(0,10);
}
function fromISODate(iso){
  if(!iso) return '';
  const d = new Date(iso);
  return formatDateDMY(d);
}

// diff days (B - A)
function diffDays(a,b){
  const A = Date.UTC(a.getFullYear(),a.getMonth(),a.getDate());
  const B = Date.UTC(b.getFullYear(),b.getMonth(),b.getDate());
  return Math.floor((B-A)/(1000*60*60*24));
}

function addDays(d, n){
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate()+n);
  return x;
}

// Month header spans for window [minDate..maxDate], merged exactly 1st..last day
function monthSpans(minDate, maxDate){
  const spans = [];
  let cursor = new Date(minDate.getFullYear(), minDate.getMonth(), 1);
  if (cursor < minDate) cursor = new Date(minDate);
  while (cursor <= maxDate){
    const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth()+1, 0); // last day of month
    const start = cursor < monthStart ? monthStart : cursor;
    const end = monthEnd < maxDate ? monthEnd : maxDate;
    const length = diffDays(start, end) + 1;
    spans.push({
      label: monthStart.toLocaleString(undefined, { month:'long', year:'numeric' }),
      length
    });
    cursor = new Date(monthEnd.getFullYear(), monthEnd.getMonth(), monthEnd.getDate()+1);
  }
  return spans;
}

// Inclusive coverage of a specific day
function coversDay(taskStart, taskEnd, dayDate){
  return taskStart <= dayDate && dayDate <= taskEnd;
}

// Color helpers for overlap variance in planner (stable per string)
function hashCode(s){ let h=0; for(let i=0;i<s.length;i++){ h=((h<<5)-h)+s.charCodeAt(i); h|=0; } return Math.abs(h); }
function clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }
function mixHex(hex, amount){
  // amount: -1..+1  (toward black / white)
  hex = (hex||'#777').replace('#','');
  const r = parseInt(hex.slice(0,2),16),
        g = parseInt(hex.slice(2,4),16),
        b = parseInt(hex.slice(4,6),16);
  const towardsWhite = amount > 0;
  const t = towardsWhite ? 255 : 0;
  const a = Math.abs(amount);
  const nr = Math.round(r + (t - r)*a);
  const ng = Math.round(g + (t - g)*a);
  const nb = Math.round(b + (t - b)*a);
  return '#' + [nr,ng,nb].map(v=>clamp(v,0,255).toString(16).padStart(2,'0')).join('');
}
function variantFromString(baseHex, key){
  const idx = hashCode(key)%5; // 0..4
  const steps = [0, 0.14, 0.24, -0.14, -0.24];
  return mixHex(baseHex, steps[idx]);
}

// Download page as image
function downloadPageAsImage(filename='download.png'){
  html2canvas(document.body, { scrollY: -window.scrollY }).then(canvas=>{
    canvas.toBlob(blob=>{
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
    });
  });
}
