// Ported from design/splash.html.
{
// Sample numbers for this preview; the real splash reads them from the app server.
// live numbers from the app server in the Reddit build; sample numbers in the design preview
const S=globalThis.__hanamiSplash;
const blossoms=S?S.today.blossoms:1284, milestones=[5,25,100,500];
const streak=S?S.me.streak:93;
const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],BRANCHES={sprout:7,diamond:13,crown:17,canopy:24,grand:31};
const SKP='M0 -2C-10 -8 -12 -21 -4.5 -27.5Q-1.5 -27 0 -22Q1.5 -27 4.5 -27.5C12 -21 10 -8 0 -2Z';
// streak calendar like GitHub's, but each day is a small sakura: rows Mon..Sun, columns are weeks, newest week on the right
const flowerCal=(lv,weeks,cell,gap,cols)=>{const st=cell+gap,w=weeks*st-gap,h=7*st-gap;let g='';
  lv.forEach((v,i)=>{g+=`<use href="#skf" x="${Math.floor(i/7)*st}" y="${(i%7)*st}" width="${cell}" height="${cell}" fill="${cols[v]}"/>`});
  return `<svg class="cal" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs><symbol id="skf" viewBox="-30 -30 60 60">${[0,1,2,3,4].map(k=>`<path d="${SKP}" transform="rotate(${k*72})"/>`).join('')}</symbol></defs>${g}</svg>`};
// this week, Monday first: played days bloom, missed days are pale, days to come are faint
const flowerRow=(lv,cell,gap)=>{const st=cell+gap,w=7*st-gap,look=v=>v<0?'opacity:.35;filter:grayscale(1) brightness(1.6)':v===0?'opacity:.45;filter:grayscale(.7)':'';
  return `<svg class="cal" width="${w}" height="${cell}" viewBox="0 0 ${w} ${cell}" aria-hidden="true">${lv.map((v,i)=>`<image href="art/flower.webp" x="${i*st}" width="${cell}" height="${cell}" style="${look(v)}"/>`).join('')}</svg>`};
// sample history (the app server sends the real one): the last `streak` days played, a patchier stretch before
const sampleDays=(weeks,dow,streak,seed)=>{let a=seed|0;const r=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  const n=(weeks-1)*7+dow+1;return [...Array(n)].map((_,i)=>i>=n-streak||r()<.55?1+Math.floor(r()*3):0)};
{const e=document.getElementById('streak'),now=new Date(),dow=(now.getUTCDay()+6)%7;
  const played=S?new Set(S.week):null,key=i=>{const d=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-(dow-i)));return d.toISOString().slice(0,10)};
  const wk=played?[...Array(dow+1)].map((_,i)=>played.has(key(i))?3:0):sampleDays(1,dow,streak,7);
  const label=streak?`${streak} ${streak===1?'day':'days'} in a row`:'Start a streak today';
  e.innerHTML=flowerRow([...wk,...Array(6-dow).fill(-1)],15,3)+`<span>${label}</span>`;e.setAttribute('aria-label',label)}
{const d=new Date(),shape=S?S.today.tree.shape:'grand';document.getElementById('what').textContent=`${DAYS[S?d.getUTCDay():0]}'s tree: ${BRANCHES[shape]||17} branches`;
  const tick=()=>{const n=new Date(),t=Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate()+1)-n;document.getElementById('next').textContent=`New tree in ${Math.floor(t/36e5)} h ${Math.floor(t%36e5/6e4)} min`};
  if(S){tick();setInterval(tick,30000)}
  if(S&&S.today.result){const r=S.today.result;document.getElementById('play').textContent='See your tree';document.getElementById('what').textContent=`Solved in ${r.moves} moves, par ${r.par}`}}
const R=(a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296})(29);
const f=n=>n.toFixed(1);
// the community tree: a fixed painted tree whose crown fills in as the day's blossoms pass each milestone
const branches=[[200,262,200,170,16,9],[200,190,150,140,9,5],[200,182,256,132,9,5],[150,140,118,104,5,3],[150,140,172,96,5,3],[256,132,292,102,5,3],[256,132,236,88,5,3],[200,170,204,104,7,4],[118,104,96,92,3,2],[292,102,318,94,3,2]];
const rib=([x0,y0,x1,y1,w0,w1])=>{const dx=x1-x0,dy=y1-y0,L=Math.hypot(dx,dy),nx=-dy/L,ny=dx/L,k=(R()-.5)*.3*L,mx=(x0+x1)/2+nx*k,my=(y0+y1)/2+ny*k-L*.08,a=w0/2,b=w1/2,m=(a+b)/2;
  return `M${f(x0+nx*a)} ${f(y0+ny*a)}Q${f(mx+nx*m)} ${f(my+ny*m)} ${f(x1+nx*b)} ${f(y1+ny*b)}L${f(x1-nx*b)} ${f(y1-ny*b)}Q${f(mx-nx*m)} ${f(my-ny*m)} ${f(x0-nx*a)} ${f(y0-ny*a)}Z`};
const tips=[[96,92],[118,104],[150,140],[172,96],[204,104],[236,88],[256,132],[292,102],[318,94],[200,170],[134,122],[270,116],[220,120],[184,128]];
const level=milestones.filter(m=>blossoms>=m).length; // 0..4
// the community tree's crown: blossom clumps from the purchased tree, fuller with each milestone of the day
const CK=[[62.0, 47.2, 32.2, 26.6, 650, 202.3], [51.0, 49.6, 24.6, 22.1, 350, 201.7], [70.4, 47.0, 37.2, 21.7, 1750, 205.2], [67.9, 67.2, 35.0, 33.5, 1850, 207.2], [66.4, 77.4, 30.4, 41.3, 750, 203.6], [57.6, 50.3, 24.7, 24.5, 2350, 199.4], [63.9, 63.0, 32.0, 32.4, 1350, 194.8], [67.8, 66.5, 31.1, 34.9, 1350, 198.3], [60.4, 59.4, 30.4, 32.2, 1050, 203.0], [69.4, 48.7, 33.2, 25.0, 450, 201.4], [79.8, 56.3, 37.1, 28.3, 1850, 206.5], [49.0, 45.5, 24.9, 20.1, 1550, 202.1], [54.2, 55.2, 28.4, 26.6, 1450, 193.7], [83.5, 57.8, 38.3, 28.0, 1150, 200.7], [66.5, 46.9, 37.8, 24.5, 1950, 209.3], [54.3, 48.3, 27.3, 17.9, 250, 207.4], [73.8, 54.4, 39.4, 27.1, 1650, 201.7], [58.0, 59.1, 31.5, 31.1, 1650, 208.2]],CKO=CK.map((c,i)=>[c[4],i]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
let puffs='',fl='';
if(!level){for(const [x,y] of tips)fl+=`<use href="#bud0" transform="translate(${x} ${y-4}) rotate(${(R()*60-30)|0}) scale(.35)"/>`}
else{const spots=[...tips,[110,96],[300,98],[150,118],[250,110],[205,118],[130,84],[275,84],[190,92],[225,96]].sort((a,b)=>b[1]-a[1]),ys=spots.map(q=>q[1]),y0=Math.min(...ys),y1=Math.max(...ys),k0=.78+level*.09;
  for(const [x,y] of spots){const t=(y-y0)/Math.max(1,y1-y0),i=CKO[Math.min(CK.length-1,Math.max(0,Math.round(t*(CK.length-1)+(R()-.5)*6)))],k=k0*(.85+R()*.3),fx=R()<.5?-1:1;
    puffs+=`<use href="#c${i}" transform="translate(${f(x)} ${f(y-6)}) scale(${(k*fx).toFixed(2)} ${k.toFixed(2)})"/>`}}
const ckDefs=CK.map(([w,h,ox,oy],i)=>`<image id="c${i}" href="art/ck${i}.webp" x="${-ox}" y="${-oy}" width="${w}" height="${h}"/>`).join('')+`<image id="bud0" href="art/bud.webp" x="-22" y="-22" width="44" height="44"/>`;
const hill=(y,a,c)=>`<path d="M0 ${y}C80 ${y-a} 140 ${y-a} 200 ${y}S320 ${y+a} 400 ${y-a*.5}V300H0Z" fill="${c}"/>`;
const PET='M0 -2C-10 -8 -12 -21 -4.5 -27.5Q-1.5 -27 0 -22Q1.5 -27 4.5 -27.5C12 -21 10 -8 0 -2Z';
const bloom=(grad)=>`<g fill="url(#${grad})" stroke="rgba(214,120,148,.55)" stroke-width="1">${[0,1,2,3,4].map(i=>`<path d="${PET}" transform="rotate(${i*72})"/>`).join('')}</g><circle r="6.5" fill="url(#eye)"/><g stroke="#C9466A" stroke-width=".9">${[...Array(9)].map((_,i)=>{const a=i*.698+.3,r=8.5+(i%3)*1.6;return `<path d="M0 0L${(Math.cos(a)*r).toFixed(1)} ${(Math.sin(a)*r).toFixed(1)}"/>`}).join('')}</g><g fill="#F4CF6E">${[...Array(9)].map((_,i)=>{const a=i*.698+.3,r=8.5+(i%3)*1.6;return `<circle r="1.35" cx="${(Math.cos(a)*r).toFixed(1)}" cy="${(Math.sin(a)*r).toFixed(1)}"/>`}).join('')}</g>`;
document.getElementById('scene').innerHTML=`<defs>${ckDefs}<radialGradient id="pg" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="28"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#FDE7EC"/><stop offset="1" stop-color="#F3A6B9"/></radialGradient><radialGradient id="pg2" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="28"><stop offset="0" stop-color="#FFF3F6"/><stop offset=".5" stop-color="#F9CCD7"/><stop offset="1" stop-color="#E77F9B"/></radialGradient><radialGradient id="eye" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="7"><stop offset="0" stop-color="#C92E4E"/><stop offset="1" stop-color="#F391A8"/></radialGradient>
  ${['#F2A7B5','#F9C9D1','#F7B8C4','#FBD9DF'].map((c,i)=>`<radialGradient id="pf${i}" cx=".45" cy=".42" r=".72"><stop offset="0" stop-color="#FBE1E7"/><stop offset=".7" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".7"/></radialGradient>`).join('')}<radialGradient id="pg3" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="28"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#FCEEF1"/><stop offset="1" stop-color="#F5C3CF"/></radialGradient><g id="fl3">${bloom('pg3')}</g><g id="fl">${bloom('pg')}</g><g id="fl2">${bloom('pg2')}</g>
  <linearGradient id="ai" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A5888"/><stop offset="1" stop-color="#F7D6D6" stop-opacity="0"/></linearGradient></defs>
  <circle cx="200" cy="140" r="96" fill="#D33A55" opacity=".06"/><circle cx="200" cy="140" r="86" fill="#D33A55" opacity=".1"/><circle cx="200" cy="140" r="78" fill="#D33A55"/>
  <path d="M0 190C40 150 70 170 100 150S160 120 190 160 260 130 300 150 360 140 400 170V260H0Z" fill="url(#ai)"/>
  ${hill(222,10,'#F1C6C8')}${hill(246,12,'#E9A9B1')}
  <ellipse cx="200" cy="262" rx="58" ry="10" fill="#5E3550"/>
  <path d="${branches.map(rib).join('')}" fill="#3C2A1F"/>${puffs}${fl}<image href="art/ground.webp" x="120" y="256" width="160" height="13"/>
  ${hill(264,10,'#5E3550')}`;
// eight petals, each its own lane and pace
const sec=document.querySelector('.print');for(let i=0;i<8;i++){const p=document.createElement('i');p.className='petal';p.style.left=(10+i*12+R()*6)+'%';p.style.setProperty('--d',(6+R()*5).toFixed(1)+'s');p.style.setProperty('--dl',(-R()*8).toFixed(1)+'s');sec.appendChild(p)}
document.getElementById('blossoms').textContent=blossoms.toLocaleString('en-US');
// in the app these call requestExpandedMode(event,'game') with the chosen mode
// the second door leads to the garden path, at the level you're on
if(S&&S.levels&&S.levels.max)document.getElementById('zen').textContent=`Garden, level ${Math.min(150,S.levels.max+1)}`;
for(const id of ['play','zen'])document.getElementById(id).addEventListener('click',()=>{document.getElementById(id).textContent=id==='play'?'Opening today’s tree':'Opening the garden'});
}
