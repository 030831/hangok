import type { Track, Look } from './store';
import { byline, headline } from './player';

// A two-colour printed record label. Both the 3D disc and the discovery
// jacket use this artwork so the type, paper and cut line stay in register.
export function printLabel(canvas: HTMLCanvasElement, t: Track, look: Look) {
  const ctx = canvas.getContext('2d')!;
  const scale = canvas.width / 1024;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0,0,1024,1024);
  const ink = look === 'swiss' ? '#14161a' : look === 'cinema' ? '#140f33' : '#251511';
  const dye = look === 'swiss' ? '#ed3929' : look === 'cinema' ? '#6262cb' : '#cd361c';
  const paper = look === 'swiss' ? '#f3efe6' : look === 'cinema' ? '#e3e1ff' : '#ffe5ac';
  const disc = (x:number,y:number,r:number,color:string) => {
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  };
  const rule = (r:number,color:string,w:number) => {
    ctx.lineWidth=w;ctx.strokeStyle=color;
    ctx.beginPath();ctx.arc(512,512,r,0,Math.PI*2);ctx.stroke();
  };
  const type = (text:string,y:number,width:number,px:number,color:string, x=512, font='Arial, "Malgun Gothic", sans-serif') => {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle=color;ctx.font='bold '+px+'px '+font;
    while (text.length > 1 && ctx.measureText(text).width > width * 1.58) text=Array.from(text).slice(0,-2).join('')+'…';
    ctx.fillText(text,x,y,width);
  };
  ctx.save();
  ctx.beginPath();ctx.arc(512,512,511,0,Math.PI*2);ctx.clip();
  ctx.fillStyle=paper;ctx.fillRect(0,0,1024,1024);
  // The printing plates are offset from the spindle. A horizon and a sun
  // leave a clear silhouette even when the entire label is only 64px wide.
  disc(512,430,139,dye);
  ctx.fillStyle=dye;ctx.fillRect(0,481,1024,550);
  for(let k=0;k<10;k++){
    const y = 363 + k * 13;
    ctx.fillStyle=paper;ctx.fillRect(0,y,1024,1.8+k*.7);
  }
  ctx.fillStyle=ink;
  ctx.beginPath();ctx.moveTo(0,444);
  const ridge = [[114,426],[196,391],[266,419],[311,409],[432,471],[521,481],[605,452],[655,439],[757,399],[829,362],[888,393],[952,387],[1024,404]];
  for (const [x,y] of ridge) ctx.lineTo(x,y);
  ctx.lineTo(1024,486);ctx.lineTo(0,486);ctx.closePath();ctx.fill();
  ctx.fillStyle=paper;
  for (let i=0;i<7;i++)ctx.fillRect(360+i*18,497+i*13,304-36*i,i===0?6:3);
  type('HANGOK',215,672,149,ink,512,'Georgia, "Times New Roman", serif');
  type('S T E R E O',102,325,30,ink);
  type('33⅓',550,160,56,paper,160);
  type('A',551,120,86,paper,865,'Georgia, serif');
  type(headline(t),700,750,90,paper);
  type(byline(t),788,590,51,paper);
  type('한 곡     •     '+t.len,895,400,38,paper);
  ctx.fillStyle=paper;ctx.fillRect(361,841,302,3);
  rule(492,ink,4);rule(483,'#fff5d78c',2);
  rule(339,'#250e082b',7);rule(344,'#fffffe50',3);
  rule(62,'#22130f8c',6);rule(67,'#fff4ce8c',4);
  // Seeded grain keeps the paper steady across redraws.
  let seed=73931;
  const unit=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let i=0;i<(canvas.width<500 ? 1400 : 7400);i++){
    ctx.fillStyle=i%2?'#190e0719':'#ffffff1c';ctx.fillRect(unit()*1024,unit()*1024,2,2);
  }
  disc(512,512,35,'#160e09');
  ctx.restore();
}
