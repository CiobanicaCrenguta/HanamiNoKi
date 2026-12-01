// Ported from design/splash.html.
{
// Live numbers from the app server in the Reddit build; sample numbers in the design preview.
// On Reddit, a server that hasn't answered yet gives null: the splash shows what it knows for sure
// (today's shape, the countdown), never sample numbers, and fills the rest in when the answer comes.
const S0=globalThis.__hanamiSplash,PREVIEW=S0===undefined;
const WEEK=['grand','diamond','crown','crown','canopy','canopy','grand'];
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
function paintStreak(S){const e=document.getElementById('streak'),now=new Date(),dow=(now.getUTCDay()+6)%7,streak=S?S.me.streak:93;
  e.style.visibility=S||PREVIEW?'':'hidden';if(!S&&!PREVIEW)return;
  const played=S?new Set(S.week):null,key=i=>{const d=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-(dow-i)));return d.toISOString().slice(0,10)};
  const wk=played?[...Array(dow+1)].map((_,i)=>played.has(key(i))?3:0):sampleDays(1,dow,streak,7);
  const label=streak?`${streak} ${streak===1?'day':'days'} in a row`:'Start a streak today';
  e.innerHTML=flowerRow([...wk,...Array(6-dow).fill(-1)],15,3)+`<span>${label}</span>`;e.setAttribute('aria-label',label)}
{const tick=()=>{const n=new Date(),t=Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate()+1)-n;document.getElementById('next').textContent=`New tree in ${Math.floor(t/36e5)} h ${Math.floor(t%36e5/6e4)} min`};
  tick();setInterval(tick,30000)}
function paintToday(S){const day=PREVIEW&&!S?0:new Date().getUTCDay(),shape=S?S.today.tree.shape:PREVIEW?'grand':WEEK[day];
  document.getElementById('what').textContent=`${DAYS[day]}'s tree: ${BRANCHES[shape]||17} branches`;
  if(S&&S.today.result){const r=S.today.result;document.getElementById('play').textContent='See your tree';document.getElementById('what').textContent=`Solved in ${r.moves} moves, par ${r.par}`}}
let R;const seedR=()=>{R=(a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296})(29)};seedR();
const f=n=>n.toFixed(1);
// the post's picture: the sakura in full bloom in the garden, the sun rising behind its crown, a few
// trees further off on the hills. The view always keeps its whole 300-unit height and widens with
// the post, so the tree and the sun are never cropped on a wide or a narrow screen.
const scene=document.getElementById('scene');
// a smooth line through the points; closed down to the bottom of the view unless `open`
const smooth=(p,open)=>{let d=`M${f(p[0][0])} ${f(p[0][1])}`;
  for(let i=0;i<p.length-1;i++){const a=p[i-1]||p[i],b=p[i],c=p[i+1],e=p[i+2]||c;
    d+=`C${f(b[0]+(c[0]-a[0])/6)} ${f(b[1]+(c[1]-a[1])/6)} ${f(c[0]-(e[0]-b[0])/6)} ${f(c[1]-(e[1]-b[1])/6)} ${f(c[0])} ${f(c[1])}`}
  return open?d:d+`V300H${f(p[0][0])}Z`};
// a land line from heights placed around the middle ([dx from the centre, y]), running edge to edge on any width
const band=(c,W,rel,open)=>{const p=rel.map(([dx,y])=>[c+dx,y]).filter(([x])=>x>-40&&x<W+40);
  return smooth([[-40,p[0][1]],...p,[W+40,p[p.length-1][1]]],open)};
const peaks=(hs,step)=>hs.map((y,i)=>[(i-(hs.length>>1))*step,y]);
const FAR=peaks([192,170,183,158,178,166,186,172,181,162,184,154,176,165,186,170,190],56),
  NEAR=peaks([214,204,210,198,212,203,215,206,210,199,213,201,209,205,214,203,216],52),
  HILL=[[-420,229],[-260,226],[-150,231],[-60,227],[40,232],[150,224],[260,231],[420,227]],
  LAWN=[[-420,241],[-240,240],[-130,244],[-30,241],[80,245],[190,239],[290,244],[420,241]],
  EARTH=[[-420,270],[-250,262],[-120,255],[0,251],[120,255],[250,261],[420,268]];
// tree.webp is 260x310: the trunk stands at 47.7% of its width, its foot at 95.8% of its height
const tree=(x,foot,h,o)=>`<image href="art/tree.webp" x="${f(x-h*.4)}" y="${f(foot-h*.958)}" width="${f(h*.8387)}" height="${f(h)}"${o?` opacity="${o}"`:''}/>`;
const cloud=(k,x,y,w,h,o)=>`<image href="art/cloud${k}_dusk.webp" x="${f(x)}" y="${f(y)}" width="${w}" height="${h}" opacity="${o}"/>`;
let sceneW=0;
// paints once per width: the picture doesn't change with the day's numbers, only with the post's size
function drawScene(){const r=scene.getBoundingClientRect(),W=Math.max(240,Math.round(300*(r.width||400)/(r.height||300)));
  if(W===sceneW)return;sceneW=W;
  const c=W/2,G=252,TH=206,sy=G-TH*.958+TH*.358; // G: garden ground at the trunk, TH: the tree's height, sy: the sun behind the crown
  scene.setAttribute('viewBox',`0 0 ${W} 300`);
  scene.innerHTML=`<defs>
  <radialGradient id="sun" cx=".46" cy=".4" r=".62"><stop offset="0" stop-color="#EC6079"/><stop offset=".7" stop-color="#D93E59"/><stop offset="1" stop-color="#CC3350"/></radialGradient>
  <radialGradient id="glow"><stop offset=".55" stop-color="#FFE9E2" stop-opacity=".75"/><stop offset=".75" stop-color="#FFD9D4" stop-opacity=".3"/><stop offset="1" stop-color="#FFD9D4" stop-opacity="0"/></radialGradient>
  <linearGradient id="far" x1="0" y1="150" x2="0" y2="232" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#A08DB4"/><stop offset=".55" stop-color="#D3B6CA"/><stop offset="1" stop-color="#F7DEDC"/></linearGradient>
  <linearGradient id="near" x1="0" y1="196" x2="0" y2="240" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#C397B1"/><stop offset="1" stop-color="#F2CDD1"/></linearGradient>
  <linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBEDE9" stop-opacity="0"/><stop offset=".55" stop-color="#FBEDE9" stop-opacity=".7"/><stop offset="1" stop-color="#FBEDE9" stop-opacity="0"/></linearGradient>
  <linearGradient id="earth" x1="0" y1="246" x2="0" y2="300" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6B3D5C"/><stop offset=".45" stop-color="#53304B"/><stop offset="1" stop-color="#3A2535"/></linearGradient>
  <radialGradient id="shade"><stop offset="0" stop-color="#2A1A26" stop-opacity=".5"/><stop offset="1" stop-color="#2A1A26" stop-opacity="0"/></radialGradient></defs>
  <circle cx="${f(c)}" cy="${f(sy)}" r="150" fill="url(#glow)"/>
  <circle cx="${f(c)}" cy="${f(sy)}" r="104" fill="url(#sun)"/>
  ${cloud(7,c-250,70,116,33,.92)}${cloud(8,c+136,92,90,32,.88)}${cloud(6,c+52,150,176,22,.8)}${cloud(6,c-236,128,150,19,.7)}
  <path d="${band(c,W,FAR)}" fill="url(#far)"/>
  <path d="${band(c,W,NEAR)}" fill="url(#near)"/>
  <rect x="0" y="196" width="${W}" height="44" fill="url(#mist)"/>
  <path d="${band(c,W,HILL)}" fill="#EFBCC4"/>
  ${tree(c-178,236,58,.82)}${tree(c-236,239,44,.7)}${tree(c+170,234,64,.85)}${tree(c+238,240,46,.7)}${tree(c-122,240,38,.75)}
  <path d="${band(c,W,LAWN)}" fill="#E5A3B1"/>
  ${tree(c+116,246,40,.9)}${tree(c-300,247,52,.85)}${tree(c+300,248,54,.85)}
  <path d="${band(c,W,EARTH)}" fill="url(#earth)"/><path d="${band(c,W,EARTH,1)}" fill="none" stroke="#9A5F80" stroke-width="1.3" opacity=".55"/>
  <ellipse cx="${f(c+4)}" cy="${G+3}" rx="86" ry="9" fill="url(#shade)"/>
  ${tree(c,G,TH)}
  <image href="art/ground.webp" x="${f(c-132)}" y="${G-11}" width="264" height="22"/>
  <image href="art/ground.webp" x="${f(c-330)}" y="263" width="300" height="20" opacity=".4"/><image href="art/ground.webp" x="${f(c+40)}" y="266" width="300" height="20" opacity=".35"/>`}
new ResizeObserver(()=>drawScene()).observe(scene);
// eight petals, each its own lane and pace
const sec=document.querySelector('.print');for(let i=0;i<8;i++){const p=document.createElement('i');p.className='petal';p.style.left=(10+i*12+R()*6)+'%';p.style.setProperty('--d',(6+R()*5).toFixed(1)+'s');p.style.setProperty('--dl',(-R()*8).toFixed(1)+'s');sec.appendChild(p)}
// everything that comes from the server, painted again when a late answer arrives
function paint(S){paintStreak(S);paintToday(S);const b=S?S.today.blossoms:PREVIEW?1284:0;drawScene();
  document.getElementById('count').classList.toggle('wait',!S&&!PREVIEW);document.getElementById('blossoms').textContent=b.toLocaleString('en-US');
  if(S&&S.levels&&S.levels.max)document.getElementById('zen').textContent=`Garden, level ${Math.min(150,S.levels.max+1)}`}
paint(S0||null);globalThis.__hanamiSplashLate=paint;
// in the app these call requestExpandedMode(event,'game') with the chosen mode
// the second door leads to the garden path, at the level you're on

for(const id of ['play','zen'])document.getElementById(id).addEventListener('click',()=>{document.getElementById(id).textContent=id==='play'?'Opening today’s tree':'Opening the garden'});
}
