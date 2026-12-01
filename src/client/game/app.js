// Ported verbatim from design/index.html; split into modules step by step.
// focus rings for keyboard players only: the game moves focus (into a level, a card, the sheet), and after a tap
// that ring reads as a red highlight on a tile
{const h=document.documentElement;h.dataset.input='pointer';addEventListener('keydown',e=>{if(!e.metaKey&&!e.ctrlKey)h.dataset.input='key'},true);addEventListener('pointerdown',()=>{h.dataset.input='pointer'},true)}
// the app server: present in the Reddit build, absent in the design preview (sample data)
const API=globalThis.__hanamiApi;
const live={me:null,today:null,zen:null,zenNext:null};
{
const NS = 'http://www.w3.org/2000/svg';
const $ = id => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- seeded randomness ---------- */
function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* ---------- the paper grain, drawn once ---------- */
{ const g=$('grain'), s=180; g.width=s; g.height=s; const c=g.getContext('2d'), d=c.createImageData(s,s), R=rng(7);
  for(let i=0;i<d.data.length;i+=4){const v=R(); const dark=v<.5; d.data[i]=d.data[i+1]=d.data[i+2]=dark?60:255; d.data[i+3]=(Math.abs(v-.5)*2)**3*34;}
  c.putImageData(d,0,0); g.style.background=`url(${g.toDataURL()})`; g.width=1; g.height=1; }

/* ---------- washi fibres for the tiles, drawn once ---------- */
{ const c=document.createElement('canvas'),n=220;c.width=c.height=n;const g=c.getContext('2d'),R=rng(41);
  for(let i=0;i<70;i++){const x=R()*n,y=R()*n,a=R()*6.28,l=8+R()*26;g.strokeStyle=R()<.6?`rgba(255,255,255,${(.35+R()*.4).toFixed(2)})`:`rgba(150,105,120,${(.05+R()*.07).toFixed(2)})`;g.lineWidth=.5+R()*.9;
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+Math.cos(a+.6)*l*.5,y+Math.sin(a+.6)*l*.5,x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke()}
  for(let i=0;i<260;i++){g.fillStyle=`rgba(120,80,95,${(R()*.06).toFixed(3)})`;g.fillRect(R()*n,R()*n,1,1)}
  document.documentElement.style.setProperty('--fiber',`url(${c.toDataURL()})`); }

/* ---------- landscape strips (one period = 1600 units wide, 1000 tall) ---------- */
const P=1600;
const blossomTree=(x,y,s)=>`<image href="art/tree.webp" x="${(+x-34*s).toFixed(1)}" y="${(+y-81*s).toFixed(1)}" width="${(68*s).toFixed(1)}" height="${(81*s).toFixed(1)}"/>`;
function ridge(R,y0,amp,step){let d=`M-20 1000V${y0}`;for(let x=0;x<=P+20;x+=step){const y=y0-amp*(.5+.5*Math.sin(x*.004+R()*.6))*(.4+R()*.6);d+=`L${x} ${y.toFixed(0)}`}return d+'V1000Z'}
function smooth(pts){let d=`M${pts[0][0]} ${pts[0][1]}`;for(let i=1;i<pts.length;i++){const [x0,y0]=pts[i-1],[x1,y1]=pts[i],mx=(x0+x1)/2;d+=`C${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`}return d}
const H1=[640,18,8,null,.4];
function mist(R,y,n){let d='';for(let i=0;i<n;i++){const x=R()*P,w=380+R()*420,h=10+R()*8,yy=y+(R()-.5)*16;d+=`M${(x+h).toFixed(0)} ${yy.toFixed(0)}h${(w-2*h).toFixed(0)}a${h} ${h} 0 0 1 0 ${2*h}h${(-(w-2*h)).toFixed(0)}a${h} ${h} 0 0 1 0 ${-2*h}Z`;if(x+w>P)d+=`M${(x-P+h).toFixed(0)} ${yy.toFixed(0)}h${(w-2*h).toFixed(0)}a${h} ${h} 0 0 1 0 ${2*h}h${(-(w-2*h)).toFixed(0)}a${h} ${h} 0 0 1 0 ${-2*h}Z`}return `<path d="${d}" fill="url(#mistg)"/>`}
function hillY([base,amp,n,,phase],x){const f=i=>base-amp*Math.sin(i/n*Math.PI*4+phase)-amp*.4*Math.sin(i/n*Math.PI*6+phase*2);const u=((x%P)+P)%P/P*n,i=Math.floor(u),t=u-i,e=t*t*(3-2*t);return f(i)+(f(i+1)-f(i))*e}
function hill(base,amp,n,R,phase){const pts=[];for(let i=0;i<=n;i++){const x=i*P/n;const y=base-amp*Math.sin(i/n*Math.PI*2*2+phase)-amp*.4*Math.sin(i/n*Math.PI*2*3+phase*2);pts.push([x,y])}pts[n][1]=pts[0][1];return smooth(pts)+`V1000H0Z`}
const layers={
  L0:()=>{ // far mountains: the four ranges of the user's landscape, mirrored into a seamless loop, recoloured per season
    const M=["M 5995.5 1168.5 L 5995.5 3980.8 L -4.4 3980.8 L -4.4 1513.3 C -1.0 1512.9 2.2 1512.6 5.5 1512.3 C 43.9 1509.5 85.5 1511.8 117.1 1490.4 C 149.5 1468.5 164.1 1426.0 199.7 1409.6 C 215.2 1402.4 232.8 1401.2 249.7 1398.4 C 323.8 1386.1 387.7 1342.3 448.7 1299.7 C 576.7 1210.3 704.6 1120.8 844.6 1049.1 C 886.1 1046.9 923.1 1072.5 956.3 1096.9 C 1052.3 1167.3 1148.3 1237.7 1244.3 1308.1 C 1265.6 1323.8 1288.5 1340.0 1323.7 1358.2 C 1376.8 1322.3 1430.0 1286.4 1483.1 1250.5 C 1502.2 1237.6 1521.6 1224.6 1553.3 1227.2 C 1607.4 1235.1 1655.6 1263.4 1705.4 1285.2 C 1738.3 1299.5 1772.4 1311.2 1809.1 1316.3 C 1927.6 1242.4 2046.0 1168.6 2164.5 1094.7 C 2194.3 1076.1 2225.7 1057.0 2261.1 1054.3 C 2289.6 1052.1 2317.6 1061.0 2344.8 1069.7 C 2501.3 1120.0 2657.8 1170.3 2803.9 1212.2 C 2815.6 1215.6 2827.3 1218.9 2839.0 1222.2 C 2958.4 1267.3 3091.4 1226.7 3216.6 1200.3 C 3601.3 1118.9 4001.1 1176.7 4371.9 1236.2 C 4446.2 1216.2 4519.2 1192 4590.6 1163.7 C 4790.6 1084.5 4927.0 865.3 5141.0 837.0 C 5279.9 818.7 5383.9 975.3 5482.1 1072.5 C 5505.0 1095.2 5527.4 1119.2 5555.8 1135.1 C 5595.1 1157.0 5642.2 1161.4 5683.5 1179.7 C 5723.4 1197.4 5757.4 1227.9 5800.0 1238.5 C 5868.1 1255.4 5933.8 1217.7 5995.5 1168.5", "M 5995.5 1378.4 L 5995.5 3962.2 C 5995.5 3972.5 5986.9 3980.8 5976.3 3980.8 L 14.7 3980.8 C 4.1 3980.8 -4.4 3972.5 -4.4 3962.2 L -4.4 2436.0 C -4.4 2428.8 -0.1 2422.2 6.6 2419.2 C 600.4 2148.9 1193.2 1881.7 1783.4 1622.5 C 1806.8 1612.2 1830.3 1601.9 1853.7 1591.6 C 1855.3 1590.9 1856.9 1589.9 1858.2 1588.8 C 1923.7 1535.2 2019.8 1519.3 2099.8 1549.3 C 2123.8 1558.2 2146.2 1570.9 2170.3 1579.4 C 2222.4 1597.6 2279.1 1595.4 2333.3 1605.6 C 2339.0 1606.7 2345.0 1605.2 2349.5 1601.5 C 2480.2 1492.9 2610.9 1384.3 2741.7 1275.8 C 2764.6 1256.7 2788.1 1237 2803.9 1212.2 C 2806.2 1208.6 2808.3 1204.9 2810.2 1201.1 C 2822.1 1177.7 2826.6 1150.3 2844.3 1130.7 C 2875.2 1096.2 2933.7 1098.8 2968.1 1067.6 C 2993.3 1044.6 2999.9 1008.9 3015.9 979.2 C 3029.7 953.5 3060.1 930.6 3081.1 947.3 C 3088.1 952.8 3098.2 952.4 3104.6 946.2 C 3328.3 729.0 3337.8 722.5 3365.4 686.2 C 3387.1 657.8 3435.3 601.7 3483.3 600.0 C 3546.3 597.7 3837.6 957.6 4050.7 1093.4 C 4067.2 1103.8 4084.1 1114.3 4103.1 1119.1 C 4135.2 1127.3 4169.4 1118.6 4202.3 1122.8 C 4236.2 1127.1 4267.9 1145.6 4287.6 1172.7 C 4296.6 1185.1 4310.3 1200.5 4321.8 1207.7 C 4327.9 1211.5 4335.6 1211.7 4341.8 1208.2 C 4382.9 1185.1 4424 1161.9 4465.0 1138.8 C 4472.2 1134.8 4479.7 1130.6 4487.9 1129.3 C 4501.3 1127.2 4514.5 1132.8 4526.9 1138.2 C 4547.9 1147.2 4569.1 1155.7 4590.6 1163.7 C 4695.7 1202.8 4805.9 1229.3 4917.7 1242.3 C 4952.3 1246.3 4987.1 1249.1 5021.3 1255.4 C 5101.3 1270.1 5177.3 1304.7 5248.5 1369.5 C 5254.1 1374.6 5262.3 1376.0 5269.3 1372.9 C 5286.7 1365.4 5305.3 1361.9 5324.3 1361.1 C 5364.7 1359.5 5407.7 1369.6 5448.0 1377.8 C 5576.1 1403.7 5709.2 1405.8 5838.1 1384.0 C 5847.6 1382.4 5857.1 1380.7 5866.6 1378.8 C 5902.7 1371.7 5938.6 1362.7 5975.3 1360.2 C 5986.3 1359.4 5995.5 1367.8 5995.5 1378.4", "M 5995.5 1512.9 L 5995.5 3980.8 L -4.4 3980.8 L -4.4 2000.4 C 31.0 1983.4 70.7 1971.8 108.4 1960.6 C 186.7 1937.3 263.7 1910.4 340.6 1883.5 C 383.7 1868.5 426.9 1853.4 470.0 1838.4 C 584.9 1798.2 699.8 1758.1 814.8 1717.9 C 871.1 1698.3 927.4 1678.6 982.3 1655.6 C 1040.1 1631.5 1096.1 1603.7 1152.0 1576.0 C 1261.4 1521.8 1357.9 1407.3 1481.7 1413.8 C 1526.9 1416.2 1557.9 1461.5 1596.0 1485.3 C 1628.5 1505.6 1661.1 1526.0 1696.6 1540.6 C 1719.7 1550.1 1775.6 1601.9 1783.4 1622.5 C 1790.9 1642.4 1802.3 1660.0 1820.5 1671.6 C 1831.2 1678.5 1843.7 1682.7 1853.8 1690.4 C 1888.1 1716.8 1881.9 1770.9 1909.8 1803.7 C 1931.1 1828.9 1967.1 1835.7 1997.8 1849.1 C 2079.5 1884.7 2138.6 1975.0 2205.9 1986.2 C 2261.7 1979.1 2317.5 1971.9 2373.2 1964.7 C 2389.3 1962.7 2406.1 1960.4 2419.7 1951.8 C 2433.2 1943.2 2442.1 1929.3 2454.6 1919.4 C 2471.0 1906.5 2492.5 1901.4 2513.4 1898.4 C 2577.4 1889.4 2644.0 1897.7 2700.9 1936.2 C 2823.3 1863.6 2949.8 1797.3 3081.1 1741.5 C 3131.2 1720.2 3182.9 1700.2 3237.3 1695.4 C 3312.4 1688.7 3390.0 1712.7 3428.8 1785.6 C 3565.1 1772.1 3688.8 1904.9 3813.8 1887.2 C 3860.4 1869.3 3898.6 1835.9 3938.8 1806.8 C 3979.1 1777.6 4025.2 1751.3 4075.4 1751.6 C 4095.7 1751.8 4115.6 1756.3 4135.3 1760.8 C 4196.4 1774.6 4257.4 1788.5 4325.7 1813.9 C 4431.7 1824.6 4535.5 1784.2 4632.6 1741.5 C 4889.6 1628.3 5136.2 1493.1 5324.3 1361.1 C 5356.2 1338.8 5386.3 1316.6 5414.6 1294.6 C 5531.8 1191.0 5713.2 1284.8 5838.1 1384.0 C 5842.3 1387.3 5846.3 1390.5 5850.3 1393.8 C 5898.7 1433.5 5947.1 1473.2 5995.5 1512.9", "M 5995.5 1941.1 L 5995.5 3980.8 L -4.4 3980.8 L -4.4 2800.2 C 285.4 2731.8 571.0 2646.3 850.2 2544.3 C 862.0 2540.0 873.8 2535.6 885.6 2531.3 C 1067.1 2464.0 1245.9 2389.7 1421.4 2308.7 C 1486.1 2344.6 1550.8 2380.6 1619.5 2432.7 C 1968.9 2294.0 2303.3 2119.3 2615.7 1927.3 C 2776.5 1942.0 2924.9 2014.5 3068.8 2085.7 C 3175.6 2138.5 3282.4 2191.3 3365.5 2255.2 C 3430.2 2200.8 3511.0 2164.6 3595.6 2152.1 C 3656.8 2182.8 3718.0 2213.4 3766.0 2234.4 C 4154.5 2068.5 4530.1 1874.1 4887.0 1660.1 C 4895.9 1662.5 4904.9 1664.9 4910.8 1670.5 C 4919.3 1663.9 4986.8 1675.4 4993.4 1680 C 4999.9 1684.5 5542.5 1924.6 5735.3 2005.9 C 5773.3 2022.0 5811.2 2038.0 5836.5 2043.6 C 5885.3 2004.9 5937.3 1969.8 5995.5 1941.1"], s=804/6000, half=M.map((d,i)=>`<path class="sf" d="${d}" style="fill:var(--m${i+1})"/>`);
    const one=k=>`<g transform="translate(-3 300) scale(${s})">${half.slice(0,k).join('')}</g><g transform="translate(1603 300) scale(${-s} ${s})">${half.slice(0,k).join('')}</g>`;
    const rest=k=>`<g transform="translate(-3 300) scale(${s})">${half.slice(k).join('')}</g><g transform="translate(1603 300) scale(${-s} ${s})">${half.slice(k).join('')}</g>`;
    return `<defs><linearGradient id="mistg" x1="0" y1="0" x2="0" y2="1"><stop class="sf" offset="0" style="stop-color:var(--cloud)" stop-opacity="0"/><stop class="sf" offset=".5" style="stop-color:var(--cloud)" stop-opacity=".6"/><stop class="sf" offset="1" style="stop-color:var(--cloud)" stop-opacity="0"/></linearGradient><linearGradient id="ai" x1="0" y1="0" x2="0" y2="1"><stop class="sf" offset="0" style="stop-color:var(--far1)"/><stop class="sf" offset=".55" style="stop-color:var(--far2)" stop-opacity=".75"/><stop class="sf" offset="1" style="stop-color:var(--s3)" stop-opacity="0"/></linearGradient></defs>${one(2)}
      ${rest(2)}`;},
  L1:()=>{ // pink far hills with tiny blossom trees (a band of mist rests at their foot)
    const R=rng(11); let t='',back='';
    for(let i=0;i<16;i++){const x=(i+.2+R()*.6)*P/16;back+=blossomTree(x.toFixed(0),(hillY(H1,x)+5+R()*4).toFixed(0),(.3+R()*.14).toFixed(2))}
    for(let i=0;i<12;i++){const x=(i+R()*.8)*P/12,s=.42+R()*.3;t+=blossomTree(x.toFixed(0),(hillY(H1,x)+4).toFixed(0),s.toFixed(2));if(R()<.45){const x2=x+(R()<.5?-1:1)*(18+R()*14);t+=blossomTree(x2.toFixed(0),(hillY(H1,x2)+5).toFixed(0),(s*.75).toFixed(2))}}
    return `<g opacity=".82">${back}</g><path class="sf" d="${hill(...H1)}" style="fill:var(--l1)"/>${t}<g id="orchardTrees"></g>`;},
  L2:()=>{ // mid hill crossed by a petal-strewn path
    const R=rng(17),N=64,top=[],bot=[];for(let i=0;i<=N;i++){const x=i*P/N,u=x/P*Math.PI*2;top.push([x,758+9*Math.sin(u*2)+5*Math.sin(u*3+1)]);bot.push([x,776+8*Math.sin(u*2+.4)+4*Math.sin(u*4)])}
    const band='M'+top.map(([x,y])=>x.toFixed(0)+' '+y.toFixed(1)).join('L')+'L'+[...bot].reverse().map(([x,y])=>x.toFixed(0)+' '+y.toFixed(1)).join('L')+'Z';
    const edge='M'+bot.map(([x,y])=>x.toFixed(0)+' '+(y+1).toFixed(1)).join('L');
    let pet='';for(let i=0;i<70;i++){const x=R()*P,u=x/P*Math.PI*2,y=767+8.5*Math.sin(u*2+.2)+(R()-.5)*12;pet+=`<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(1)}" rx="${(1.4+R()*1.4).toFixed(1)}" ry="${(.8+R()*.5).toFixed(1)}" transform="rotate(${((R()-.5)*60).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(1)})"/>`}
    return `<path class="sf" d="${hill(700,20,6,rng(5),1.7)}" style="fill:var(--l2)"/><path class="sf" d="${band}" style="fill:var(--river)"/><path class="sf" d="${edge}" fill="none" style="stroke:var(--l3a)" stroke-width="2.2" opacity=".18"/><g fill="#F4A8BC" opacity=".9">${pet}</g>`;},
  L3:()=>{ // near ground: two hills with a few fallen blossoms
    const R=rng(9),A1=[812,16,5,null,3.1],A2=[872,12,4,null,.9],f=n=>n.toFixed(1);
    const flowers=(A,n,dy)=>{let g='';for(let i=0;i<n;i++){const x=R()*P;g+=`<use href="#af" transform="translate(${f(x)} ${f(hillY(A,x)+dy+R()*10)}) rotate(${(R()*360).toFixed(0)}) scale(${(.1+R()*.07).toFixed(3)})"/>`}return `<g opacity=".95">${g}</g>`};
    return `<path class="sf" d="${hill(812,16,5,R,3.1)}" style="fill:var(--l3a)"/>${flowers(A1,34,6)}<path class="sf" d="${hill(872,12,4,R,.9)}" style="fill:var(--l3b)"/>${flowers(A2,16,8)}`;}
};
const strips=[...document.querySelectorAll('.strip')];
for(const s of strips){const inner=layers[s.id]();s.innerHTML=[0,1,2].map(i=>`<svg viewBox="0 0 ${P} 1000" preserveAspectRatio="none" style="left:${i*100/3}%;width:${100/3+.05}%">${i===0?inner:`<use href="#${s.id}g"/>`}</svg>`).join('');
  const first=s.querySelector('svg'); const g=document.createElementNS(NS,'g'); g.id=s.id+'g'; while(first.firstChild) g.appendChild(first.firstChild); first.appendChild(g);
  // defs must stay outside the group for <use> copies to keep gradients; gradients are id-global so this is fine
}

// art cut from the user's purchased sakura tree (vector): blossom clumps, a single flower, a bud
const CK=[[62.0, 47.2, 32.2, 26.6, 650, 202.3], [51.0, 49.6, 24.6, 22.1, 350, 201.7], [70.4, 47.0, 37.2, 21.7, 1750, 205.2], [67.9, 67.2, 35.0, 33.5, 1850, 207.2], [66.4, 77.4, 30.4, 41.3, 750, 203.6], [57.6, 50.3, 24.7, 24.5, 2350, 199.4], [63.9, 63.0, 32.0, 32.4, 1350, 194.8], [67.8, 66.5, 31.1, 34.9, 1350, 198.3], [60.4, 59.4, 30.4, 32.2, 1050, 203.0], [69.4, 48.7, 33.2, 25.0, 450, 201.4], [79.8, 56.3, 37.1, 28.3, 1850, 206.5], [49.0, 45.5, 24.9, 20.1, 1550, 202.1], [54.2, 55.2, 28.4, 26.6, 1450, 193.7], [83.5, 57.8, 38.3, 28.0, 1150, 200.7], [66.5, 46.9, 37.8, 24.5, 1950, 209.3], [54.3, 48.3, 27.3, 17.9, 250, 207.4], [73.8, 54.4, 39.4, 27.1, 1650, 201.7], [58.0, 59.1, 31.5, 31.1, 1650, 208.2]];const ART_='art/';
document.getElementById('artDefs').insertAdjacentHTML('beforeend',
  CK.map(([w,h,ox,oy],i)=>`<image id="ck${i}" href="${ART_}ck${i}.webp" x="${-ox}" y="${-oy}" width="${w}" height="${h}"/>`).join('')+
  `<image id="af" href="${ART_}fall4.webp" x="-30" y="-30" width="60" height="60"/><image id="ab" href="${ART_}bud.webp" x="-22" y="-22" width="44" height="44"/>`);
// clumps from the top of the crown are lit, those from low down sit in shade: order them so
const CKORDER=CK.map((c,i)=>[c[4],i]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
/* framing branch, top right */
{ const R=rng(21);let fl='';const pts=[[400,0],[330,40],[250,62],[170,70],[100,96],[60,140]];
  const pos=[[300,52],[220,70],[150,80],[95,110],[70,140],[260,30],[190,52],[120,100],[340,20],[60,120],[232,126],[236,100],[122,36],[140,44],[352,94],[346,72],[58,148]];
  for(const [x,y] of pos){const k=.55+R()*.25;fl+=`<use href="#ck${CKORDER[(R()*8)|0]}" transform="translate(${x} ${y+4}) scale(${k.toFixed(2)})"/>`}
  $('frame').innerHTML=`<g fill="none" stroke="#3A2535" stroke-linecap="round"><path d="M410 -4C340 30 260 58 170 70S90 110 58 150" stroke-width="11"/><path d="M250 62C240 90 236 110 230 130M170 70C150 50 140 40 120 34M330 38C340 60 350 76 352 96" stroke-width="5"/></g>${fl}<g class="hang"><path d="M196 66V90" stroke="#3A2535" stroke-width="1.3"/><image class="lant" href="art/lantern_spring.webp" x="186.5" y="88" width="19" height="53"/></g>`;}
function flower(x,y,s){return `<use href="#${Math.random()<.35?'fl2':'fl'}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(Math.random()*360)|0}) scale(${(s*.34).toFixed(2)})"/>`}

/* ---------- layout ---------- */
let VW,VH,cell,boardPx,boardX,boardY;
function layout(){VW=innerWidth;VH=innerHeight;
  for(const s of strips){const per=P/1000*VH;s._copies=per>=VW+40?2:3;s.style.width=(per*s._copies)+'px';[...s.children].forEach((v,i)=>{v.style.left=(i*100/s._copies)+'%';v.style.width=(100/s._copies+.05)+'%'});s.lastElementChild.style.display=s._copies===3?'':'none'}
  const sun=$('sun'),r=Math.min(VH*.2,VW*.36);Object.assign(sun.style,{width:2*r+'px',height:2*r+'px',left:(VW*.5-r)+'px',top:(VH*.4-r)+'px'});
  boardPx=Math.min(VW*.9,VH*.47,470); boardX=(VW-boardPx)/2; boardY=VH*.64-boardPx;
  for(const t of document.querySelectorAll('.tree'))t._p&&placeTree(t._p,0);
}

/* ---------- puzzle generator: weighted Prim spanning tree inside a crown-shaped mask ---------- */
const SHAPES={
  sprout:["XXX","XXX",".X."],
  diamond:["..X..",".XXX.","XXXXX",".XXX.","..X.."],
  crown:[".XXX.","XXXXX","XXXXX",".XXX.","..X.."],
  canopy:["..XXX..",".XXXXX.","XXXXXXX",".XXXXX.","..XXX..","...X..."],
  grand:["..XXX..",".XXXXX.","XXXXXXX","XXXXXXX",".XXXXX.","..XXX..","...X..."]};
const WEEK=["grand","diamond","crown","crown","canopy","canopy","grand"]; // Sunday first, like Date.getUTCDay()
const BIT=[1,2,4,8], DR=[-1,0,1,0], DC=[0,1,0,-1];
const rot=m=>((m<<1)|(m>>3))&15;
function generate(shape,seed){
  const R=rng(seed),rows=shape.length,n=shape[0].length,N=rows*n,has=new Uint8Array(N);
  for(let r=0;r<rows;r++)for(let q=0;q<n;q++)if(shape[r][q]==='X')has[r*n+q]=1;
  const total=has.reduce((a,b)=>a+b,0),mask=new Uint8Array(N),par=new Int16Array(N).fill(-1),order=[],inT=new Uint8Array(N);
  const root=(rows-1)*n+(n>>1); inT[root]=1; order.push(root);
  const W=[1,.8,.25,.8], front=[];
  const nb=(c,d)=>{const r=(c/n|0)+DR[d],q=c%n+DC[d];return r<0||q<0||r>=rows||q>=n||!has[r*n+q]?-1:r*n+q};
  const push=c=>{for(let d=0;d<4;d++){const t=nb(c,d);if(t>=0&&!inT[t])front.push([c,t,d])}};
  push(root);
  while(order.length<total){
    let tot=0;for(const f of front)tot+=W[f[2]];let x=R()*tot,i=0;for(;i<front.length-1;i++){x-=W[front[i][2]];if(x<=0)break}
    const [a,b,d]=front.splice(i,1)[0]; if(inT[b])continue;
    if(((mask[a]|BIT[d])&15)===15&&front.some(f=>f[1]===b&&f[0]!==a)) continue;
    inT[b]=1;mask[a]|=BIT[d];mask[b]|=BIT[(d+2)%4];par[b]=a;order.push(b);push(b);
  }
  mask[root]|=4;
  const size=new Uint16Array(N).fill(1);for(let i=order.length-1;i>0;i--)size[par[order[i]]]+=size[order[i]];
  const wid=k=>4.5+3.6*Math.sqrt(k);
  const arms=[...Array(N)].map(()=>[]);
  for(const c of order){for(let d=0;d<4;d++){if(!(mask[c]&BIT[d]))continue;
    let w; if(c===root&&d===2) w=wid(total); else {const t=nb(c,d); w=wid(par[t]===c?size[t]:size[c]);} arms[c].push([d,w]);}}
  const depth=new Uint8Array(N);for(const c of order)if(par[c]>=0)depth[c]=depth[par[c]]+1;
  return {rows,n,N,has,cells:order,mask,arms,root,size,depth,par,nb,trunkW:wid(total),wid,R};
}

/* ---------- tiles ---------- */
const END=[[0,-50],[50,0],[0,50],[-50,0]];
const PET='M0 -2C-10 -8 -12 -21 -4.5 -27.5Q-1.5 -27 0 -22Q1.5 -27 4.5 -27.5C12 -21 10 -8 0 -2Z';
const bloom=(grad,eye,n=5)=>`<g fill="url(#${grad})" stroke="rgba(214,120,148,.55)" stroke-width="1">${[...Array(n)].map((_,i)=>`<path d="${PET}" transform="rotate(${i*360/n})"/>`).join('')}</g><circle r="6.5" fill="url(#${eye})"/><g stroke="#C9466A" stroke-width=".9" stroke-linecap="round">${[...Array(9)].map((_,i)=>{const a=i*.698+.3,r=8.5+(i%3)*1.6;return `<path d="M0 0L${(Math.cos(a)*r).toFixed(1)} ${(Math.sin(a)*r).toFixed(1)}"/>`}).join('')}</g><g fill="#F4CF6E">${[...Array(9)].map((_,i)=>{const a=i*.698+.3,r=8.5+(i%3)*1.6;return `<circle r="1.35" cx="${(Math.cos(a)*r).toFixed(1)}" cy="${(Math.sin(a)*r).toFixed(1)}"/>`}).join('')}</g>`;
const FLOWER='<use href="#af" transform="scale(.95)"/>';
document.getElementById('flowerDefs').innerHTML=`<radialGradient id="pg" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="28"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#FDE7EC"/><stop offset="1" stop-color="#F3A6B9"/></radialGradient>
  <radialGradient id="pg2" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="28"><stop offset="0" stop-color="#FFF3F6"/><stop offset=".5" stop-color="#F9CCD7"/><stop offset="1" stop-color="#E77F9B"/></radialGradient>
  <radialGradient id="eye" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="7"><stop offset="0" stop-color="#C92E4E"/><stop offset="1" stop-color="#F391A8"/></radialGradient>
  ${['#F2A7B5','#F9C9D1','#F7B8C4','#FBD9DF'].map((c,i)=>`<radialGradient id="pf${i}" cx=".45" cy=".42" r=".72"><stop offset="0" stop-color="#FBE1E7"/><stop offset=".7" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".7"/></radialGradient>`).join('')}
  <radialGradient id="pg3" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="28"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#FCEEF1"/><stop offset="1" stop-color="#F5C3CF"/></radialGradient>
  <radialGradient id="eye3" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="7"><stop offset="0" stop-color="#E5718C"/><stop offset="1" stop-color="#F8B9C8"/></radialGradient>
  <g id="fl">${FLOWER}</g><g id="fl2" transform="rotate(20)">${bloom('pg2','eye')}</g><g id="fl3" transform="rotate(36)">${bloom('pg3','eye3')}</g>
  <g id="flb"><path d="M0 2C-7 -4 -7 -15 0 -22C7 -15 7 -4 0 2Z" fill="url(#pg2)" stroke="rgba(214,120,148,.6)"/><path d="M0 2L-5 -5M0 2L5 -5M0 2V-4" stroke="#6B3A57" stroke-width="2.2" stroke-linecap="round"/></g>`;
/* ---------- blossoms rasterised once: <use> of a bitmap is far cheaper to paint than ~40 vector shapes ---------- */
const FLR={};
{ const defs=document.getElementById('flowerDefs'),grads=[...defs.querySelectorAll('radialGradient')].map(g=>g.outerHTML).join('');
  for(const id of ['fl','fl2','fl3','flb']){const sym=document.getElementById(id),svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-32 -32 64 64" width="128" height="128"><defs>${grads}</defs><g transform="${sym.getAttribute('transform')||''}">${sym.innerHTML}</g></svg>`;
    const img=new Image();img.onload=()=>{const c=document.createElement('canvas');c.width=c.height=128;c.getContext('2d').drawImage(img,0,0);
      const im=document.createElementNS(NS,'image');im.id=id+'r';im.setAttribute('href',c.toDataURL());im.setAttribute('x',-32);im.setAttribute('y',-32);im.setAttribute('width',64);im.setAttribute('height',64);defs.appendChild(im);FLR[id]=id+'r'};
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)} }

function tileSVG(p,c){
  const R=p.R; let s='', maxw=0;
  for(const [d,w] of p.arms[c]){maxw=Math.max(maxw,w);const [ex,ey]=END[d],k=(R()-.5)*10,cx=ex/2+(d%2?0:k),cy=ey/2+(d%2?k:0);
    const q=t=>[(1-t)*(1-t)*0+2*(1-t)*t*cx+t*t*ex,(1-t)*(1-t)*0+2*(1-t)*t*cy+t*t*ey],L=[],Rr=[],N=7;
    for(let i=0;i<=N;i++){const t=i/N,[x,y]=q(t),[x2,y2]=q(Math.min(1,t+.02)),[x1,y1]=q(Math.max(0,t-.02)),dx=x2-x1,dy=y2-y1,l=Math.hypot(dx,dy)||1,
      hw=w/2*(i===N?1:1+(R()-.5)*.16),nx=-dy/l,ny=dx/l;L.push(`${(x+nx*hw).toFixed(1)} ${(y+ny*hw).toFixed(1)}`);Rr.unshift(`${(x-nx*hw).toFixed(1)} ${(y-ny*hw).toFixed(1)}`)}
    s+=`<path class="arm" d="M${L.join('L')}L${Rr.join('L')}Z"/>`;
    if(w>7) s+=`<path class="bristle" d="M${(cx*.2).toFixed(1)} ${(cy*.2).toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${(ex*.92).toFixed(1)} ${(ey*.92).toFixed(1)}" transform="translate(${(d%2?0:w*.18).toFixed(1)} ${(d%2?w*.18:0).toFixed(1)})"/>`}
  s+=`<circle class="joint" r="${(maxw/2+.6).toFixed(1)}"/>`;
  const leaf=p.arms[c].length===1&&c!==p.root;
  if(leaf){const d=p.arms[c][0][0],a=(d*90+180)%360;
    s+=`<g transform="rotate(${a})"><g class="bud"><use href="#ab" transform="translate(0 -18) rotate(45)"/></g></g><g class="flower">${FLOWER}</g>`}
  return {html:`<svg viewBox="-50 -50 100 100" aria-hidden="true">${s}</svg>`,leaf};
}

let cur=null, moves=0, orchard=0, firstTap=true, busy=false;
function buildTree(shape,seed,mode='zen'){
  const p=generate(shape,seed), el=document.createElement('div'); el.className='tree';
  const board=document.createElement('div'); board.className='board'; board.style.gridTemplateColumns=`repeat(${p.n},1fr)`;
  p.log=[]; p.rot=new Uint8Array(p.N); p.turns=new Int16Array(p.N); p.cur=new Uint8Array(p.N); p.tiles=[]; p.leaf=[];
  for(let c=0;c<p.N;c++){
    if(!p.has[c]){const e=document.createElement('span');board.appendChild(e);p.tiles.push(null);continue}
    const b=document.createElement('button'); b.className='tile'; b.setAttribute('aria-label',`Branch piece, row ${(c/p.n|0)+1}, column ${c%p.n+1}`);
    const t=tileSVG(p,c); b.innerHTML=t.html; p.tiles.push(b); p.leaf[c]=t.leaf;
    let r; if(mode==='daily'){const x=p.R();r=x<.55?3:x<.78?2:x<.92?1:0}else r=(p.R()*4)|0; if(p.mask[c]===5||p.mask[c]===10) r=r%2?r:r+1;
    p.rot[c]=r%4; p.turns[c]=r; b.firstChild.style.transform=`rotate(${r*90}deg)`;
    b.addEventListener('pointerdown',e=>{e.preventDefault();turn(p,c,b)});
    b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();turn(p,c,b)}});
    board.appendChild(b);
  }
  const trunk=document.createElementNS(NS,'svg'); trunk.setAttribute('class','trunk'); p.trunkEl=trunk;
  const paint=document.createElementNS(NS,'svg'); paint.setAttribute('class','paint'); p.paint=paint;
  el.append(trunk,board,paint); p.el=el; el._p=p; p.board=board; $('stage').appendChild(el);
  if(update(p,true)){const c=p.cells.find(i=>p.mask[i]!==15&&i!==p.root)??p.root;p.rot[c]=(p.rot[c]+1)%4;p.turns[c]++;p.tiles[c].firstChild.style.transform=`rotate(${p.turns[c]*90}deg)`;update(p,true)}
  p.need=new Uint8Array(p.N); p.taps=new Uint8Array(p.N); p.goal=0;
  for(const c of p.cells){let m=p.mask[c],k=0;for(let i=0;i<p.rot[c];i++)m=rot(m);while(m!==p.mask[c]&&k<4){m=rot(m);k++}p.need[c]=k;p.goal+=k}
  armNudge(p);
  return p;
}
function placeTree(p,dx){
  // one tile size for every shape, so a sprout is smaller than a crown
  const unit=Math.min(VW*.9/Math.max(5,p.n),VH*.47/Math.max(5,p.rows),92), g=unit*.06, el=p.el, w=p.n*unit+(p.n-1)*g, h=p.rows*unit+(p.rows-1)*g;
  el.style.width=w+'px'; el.style.height=h+'px'; el.style.left=((VW-w)/2)+'px'; el.style.top=(VH*.64-h)+'px';
  p.board.style.width=w+'px'; p.board.style.height=h+'px'; p.board.style.gap=g+'px'; p.top=VH*.64-h;
  const rt=p.tiles[p.root], tileW=rt.offsetWidth||w/p.n, sc=tileW/100;
  const rx=rt.offsetLeft+tileW/2, top=rt.offsetTop+tileW, bot=VH*.705-p.top, tw=p.trunkW*sc;
  const T=p.trunkEl; T.setAttribute('width',w); T.setAttribute('height',bot+30);
  T.innerHTML=`<ellipse class="sf" cx="${rx}" cy="${bot+6}" rx="${tw*4.2}" ry="${tw*.9}" style="fill:var(--l3a)"/><image class="carpet" href="art/ground.webp" x="${rx-w*.62}" y="${bot-w*.04}" width="${w*1.24}" height="${w*1.24*311/3790}"/><path class="tpath" d="M${rx-tw/2} ${top-2}C${rx-tw/2} ${top+(bot-top)*.5} ${rx-tw*.7} ${bot-tw} ${rx-tw*1.9} ${bot+4}H${rx+tw*1.9}C${rx+tw*.7} ${bot-tw} ${rx+tw/2} ${top+(bot-top)*.5} ${rx+tw/2} ${top-2}Z" fill="${p.trunkOn?'#3C2A1F':'#9A8A97'}" style="transition:fill .35s"/>`;
  p.geo={tileW,sc,w,h};
  el.style.transform=`translateX(${dx}px)`;
}

/* ---------- play ---------- */
function update(p,silent){
  for(const c of p.cells){let m=p.mask[c];for(let k=0;k<p.rot[c];k++)m=rot(m);p.cur[c]=m}
  const on=new Uint8Array(p.N),q=[];
  if(p.cur[p.root]&4){on[p.root]=1;q.push(p.root)}
  while(q.length){const c=q.shift();for(let d=0;d<4;d++){if(!(p.cur[c]&BIT[d]))continue;const t=p.nb(c,d);if(t<0||on[t]||!(p.cur[t]&BIT[(d+2)%4]))continue;on[t]=1;q.push(t)}}
  let newly=0,all=true;
  for(const c of p.cells){const b=p.tiles[c];if(!silent&&on[c]&&!b.classList.contains('on')){b.classList.remove('breath');void b.offsetWidth;b.classList.add('breath')}b.classList.toggle('on',!!on[c]);
    if(p.leaf[c]){const open=!!on[c]&&ends(p,c);if(open&&!b.classList.contains('open'))newly++;b.classList.toggle('open',open)}
    if(!on[c])all=false}
  const solved=all&&p.cells.every(c=>ends(p,c));
  p.trunkOn=!!on[p.root]; const tp=p.trunkEl.querySelector('path'); if(tp) tp.setAttribute('fill',p.trunkOn?'#3C2A1F':'#9A8A97');
  if(!silent&&newly) note(p.cells.filter(c=>p.tiles[c].classList.contains('open')).length-1);
  return solved;
}
function ends(p,c){for(let d=0;d<4;d++){if(!(p.cur[c]&BIT[d]))continue;if(c===p.root&&d===2)continue;const t=p.nb(c,d);if(t<0||!(p.cur[t]&BIT[(d+2)%4]))return false}return true}
function turn(p,c,b){
  if(busy||p.done)return; audioInit();
  if(firstTap){firstTap=false;$('hint').style.opacity=0}
  p.rot[c]=(p.rot[c]+1)%4; p.turns[c]++; b.firstChild.style.transform=`rotate(${p.turns[c]*90}deg)`;
  b.classList.add('press'); setTimeout(()=>b.classList.remove('press'),120); b.classList.remove('nudge'); armNudge(p);
  const rp=document.createElement('span');rp.className='ripple';b.appendChild(rp);setTimeout(()=>rp.remove(),600);
  moves++; p.taps[c]++; p.log.push(c); const mv=$('moves'); mv.textContent=moves; $('movesL').textContent=moves===1?'move':'moves'; mv.classList.remove('hop'); void mv.offsetWidth; mv.classList.add('hop'); tick();
  if(update(p,false)){p.done=true;setTimeout(()=>finish(p),380)}
}

/* ---------- finish: the grid dissolves into a painted tree, then it blossoms ---------- */
function finish(p){
  busy=true;
  const {tileW,w,h}=p.geo, R=rng(p.N*97+orchard*13+1), C={}, sc=tileW/100;
  // jitter every joint off the grid so the painting reads as a tree, not a lattice; branches climb a little with depth
  for(const c of p.cells){const t=p.tiles[c],j=c===p.root?0:.5;C[c]=[t.offsetLeft+tileW/2+(R()-.5)*j*tileW,t.offsetTop+tileW/2+(R()-.5)*j*tileW-p.depth[c]*tileW*.05]}
  // a tapered ribbon along a bowed quadratic; branches lift a little as they reach out
  const seg=(a,b,wa,wb,bow=.7,lift=.1,kf)=>{const [x0,y0]=a,[x1,y1]=b,dx=x1-x0,dy=y1-y0,L=Math.hypot(dx,dy)||1,k=kf!==undefined?kf*L:(R()-.5)*bow*L*.5;
    const mx=(x0+x1)/2-dy/L*k,my=(y0+y1)/2+dx/L*k-L*lift,nx=-dy/L,ny=dx/L,h0=wa/2,h1=wb/2,hm=(h0+h1)/2,f=n=>n.toFixed(1);
    return `M${f(x0+nx*h0)} ${f(y0+ny*h0)}Q${f(mx+nx*hm)} ${f(my+ny*hm)} ${f(x1+nx*h1)} ${f(y1+ny*h1)}L${f(x1-nx*h1)} ${f(y1-ny*h1)}Q${f(mx-nx*hm)} ${f(my-ny*hm)} ${f(x0-nx*h0)} ${f(y0-ny*h0)}Z`};
  const dot=([x,y],r)=>`M${(x+r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(-2*r).toFixed(1)} 0a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(2*r).toFixed(1)} 0Z`;
  let br='', hi='', tips=[], rootW=0;
  for(const c of p.cells){if(c===p.root)continue;
    const a=C[p.par[c]],b=C[c],wa=Math.min(p.wid(p.size[c]+1)*sc*1.15,p.par[c]===p.root?p.trunkW*sc*1.2:1e9),wb=Math.max(2.4,p.wid(p.size[c])*sc*.7);
    if(p.par[c]===p.root)rootW=Math.max(rootW,wa);
    const kk=(R()-.5)*.35;
    br+=seg(a,b,wa,wb,0,.1,kk)+dot(b,wb/2);
    if(p.size[c]>=3) hi+=seg([a[0]-wa*.12,a[1]-wa*.12],[b[0]-wb*.12,b[1]-wb*.12],wa*.26,wb*.2,0,.1,kk);
    // twigs: one or two short strokes reaching away from the parent, each tipped with blossom
    const leaf=p.arms[c].length===1, n=leaf?2:(R()<.45?1:0), base=Math.atan2(b[1]-a[1],b[0]-a[0]);
    for(let i=0;i<n;i++){const ang=base+(i?-1:1)*(.45+R()*.5)-.25,len=tileW*(.3+R()*.16),tip=[b[0]+Math.cos(ang)*len,b[1]+Math.sin(ang)*len];
      br+=seg(b,tip,wb*.75,1.4,.9,.05); tips.push([tip,p.depth[c]+1])}
    tips.push([b,p.depth[c]]);
  }
  const r=C[p.root],tw=p.trunkW*sc,gy=VH*.705-p.top+3,lean=(R()<.5?-1:1)*tw*(.12+R()*.2),f=n=>n.toFixed(1);
  const TX=t=>r[0]+lean*Math.sin(Math.PI*t)*.9,TY=t=>gy+(r[1]-gy)*t,top=Math.max(rootW,tw*.8),TW=t=>top+(tw*2-top)*(1-t)**1.4+(t<.2?tw*2.8*(1-t/.2)**2.4:0);
  let L='',Rt='';for(let i=0;i<=24;i++){const t=i/24,x=TX(t),y=TY(t),hw=TW(t)/2;L+=`${i?'L':'M'}${f(x-hw)} ${f(y)}`;Rt=`L${f(x+hw)} ${f(y)}`+Rt}
  const trunk=L+Rt+'Z'+`M${f(r[0]+top*.58)} ${f(r[1])}a${f(top*.58)} ${f(top*.66)} 0 1 1 ${f(-top*1.16)} 0a${f(top*.58)} ${f(top*.66)} 0 1 1 ${f(top*1.16)} 0Z`;
  let bark='',groove='';
  for(let k=0;k<6;k++){const o=(R()-.5)*.8,t0=.04+R()*.3,t1=t0+.25+R()*.45,seg2=[];for(let i=0;i<=8;i++){const t=t0+(Math.min(.97,t1)-t0)*i/8;seg2.push(`${i?'L':'M'}${f(TX(t)+TW(t)*o*.5)} ${f(TY(t))}`)}
    if(k%2)groove+=seg2.join('');else bark+=seg2.join('')}
  const tg='tg'+((Math.random()*1e9)|0);
  // blossom: soft puffs for mass, then individual flowers on top, timed outward from the trunk
  const puffs=['#F2A7B5','#F9C9D1','#F7B8C4','#FBD9DF'];
  const cluster=(x,y,k,delay,spread)=>{let g='';
    const put=(id,a,d,s,tilt,op)=>`<use href="#${FLR[id]||id}" transform="translate(${(x+Math.cos(a)*d).toFixed(1)} ${(y+Math.sin(a)*d-tileW*.07).toFixed(1)}) rotate(${(R()*360)|0}) scale(${(s*3.3).toFixed(3)} ${(s*3.3*tilt).toFixed(3)})"${op<1?` opacity="${op}"`:''}/>`;
    for(let i=0;i<k+1;i++) g+=put('fl3',R()*6.28,R()*tileW*spread*1.25,(.14+R()*.1)*sc,1,.85);
    for(let i=0;i<k+1;i++){const id=R()<.12?'flb':R()<.4?'fl2':'fl',tilt=R()<.35?.55+R()*.3:1;g+=put(id,R()*6.28,R()*tileW*spread,(.18+R()*.14)*sc,tilt,1)}
    return `<g class="bloom" style="transition-delay:${delay.toFixed(2)}s">${g}</g>`};
  tips.sort((a,b)=>a[1]-b[1]);
  const spots=tips.map(([[x,y],d])=>[x,y-tileW*.1,d]);
  for(const c of p.cells){if(c===p.root||p.size[c]>4||R()>.4)continue;const a=C[p.par[c]],b=C[c];spots.push([(a[0]+b[0])/2,(a[1]+b[1])/2-tileW*.15,p.depth[c]-.5])}
  // keep the crown inside the screen: pull spots near the sides inward
  {const side=(VW-w)/2,lo=-side+tileW*.7,hi=w+side-tileW*.7;for(const q of spots)q[0]=Math.max(lo,Math.min(hi,q[0]))}
  const ys=spots.map(q=>q[1]),y0=Math.min(...ys),y1=Math.max(...ys);
  spots.sort((a,b)=>b[1]-a[1]);
  const K=tileW*.021;let bl='';
  for(const [x,y,d] of spots){const t=(y-y0)/Math.max(1,y1-y0),pick=CKORDER[Math.min(CK.length-1,Math.max(0,Math.round(t*(CK.length-1)+(R()-.5)*6)))],k=K*(.85+R()*.3)*(t>.75?.85:1),fl=R()<.5?-1:1;
    bl+=`<g class="bloom" style="transition-delay:${(.5+d*.1).toFixed(2)}s"><use href="#ck${pick}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(k*fl).toFixed(3)} ${k.toFixed(3)})"/></g>`}
  p.paint.setAttribute('viewBox',`0 0 ${w} ${h}`);
  p.paint.innerHTML=`<defs><linearGradient id="${tg}" gradientUnits="userSpaceOnUse" x1="${f(r[0]-tw*1.4)}" x2="${f(r[0]+tw*1.4)}" y1="0" y2="0"><stop offset="0" stop-color="#1E120C"/><stop offset=".32" stop-color="#5A4030"/><stop offset=".62" stop-color="#3C2A1F"/><stop offset="1" stop-color="#1E120C"/></linearGradient></defs><path class="ink" d="${br}" fill="#3C2A1F"/><path d="${trunk}" fill="url(#${tg})"/><path d="${bark}" fill="none" stroke="#7A5A44" stroke-width="${f(Math.max(1,tw*.07))}" stroke-linecap="round" opacity=".55"/><path d="${groove}" fill="none" stroke="#140B07" stroke-width="${f(Math.max(1,tw*.06))}" stroke-linecap="round" opacity=".45"/><path d="${hi}" fill="#7A5A44" opacity=".45"/>${bl}`;
  p.el.classList.add('solved'); $('scene').classList.add('warm');
  requestAnimationFrame(()=>requestAnimationFrame(()=>p.el.classList.add('blooming')));
  const maxD=Math.max(...p.cells.map(c=>p.depth[c])); if(!p.quiet) for(let i=0;i<Math.min(9,maxD+4);i++) setTimeout(()=>note(i+2,.6),520+i*115);
  setTimeout(()=>burst(VW/2,p.top+h*.45,46),900);
  if(!p.quiet){orchard++;const o=$('orchard');if(o){o.textContent=orchard;$('orchardL').textContent=orchardL()}}
  const local=p.quiet?0:treePoints(p,moves,p.mode==='daily'?2:1);
  if(p.mode==='daily'){
    if(!p.quiet){daily={moves,par:p.goal,date:p.date,gain:local};
      if(API)p.sent=send('solveDaily',{day:p.day,taps:p.log},r=>{daily={...daily,moves:r.result.moves,par:r.result.par,gain:r.result.points,result:r.result};live.me=r.me;points=r.me.points;STREAK=r.me.streak;hist().add(p.day);if($('card').classList.contains('show'))showCard()})
      else points+=local}
    setTimeout(()=>{if(cur===p&&!mapOn)showCard()},p.quiet?200:1700);return}
  if(p.mode==='level'){if(!p.quiet)levelSolved(p);return}
  const mv=moves;
  if(!p.quiet&&API&&p.zn){if(live.zen&&live.zen.n===p.zn)live.zen=null;p.sent=send('solveZen',{n:p.zn,taps:p.log},r=>{live.me=r.me;points=r.me.points;live.zenNext=r.next;live.zen=r.next;if(r.gained)showGain(r.gained,p,mv,r.next&&p.spec?p.spec.tier:null)})}
  else if(local){points+=local;showGain(local,p,mv)}
  p.skipAt=performance.now()+1300; p.timer=setTimeout(()=>next(p),3400);
  setTimeout(async()=>{if(p.sent)await Promise.race([p.sent,new Promise(r=>setTimeout(r,1800))]);if(!p.leaving&&!p.prepared){const t=makeZen();t.el.style.visibility='hidden';placeTree(t,VW*1.15);p.prepared=t}},1250);
}
// once the bloom has landed, a tap anywhere moves on to the next sapling
addEventListener('pointerdown',()=>{const p=cur;if(!mapOn&&p&&p.done&&!p.leaving&&p.skipAt&&performance.now()>p.skipAt){clearTimeout(p.timer);next(p)}});

/* ---------- solves that could not be sent (no network, a timeout) wait here and go out again:
   on the next start, and when the connection comes back; the server drops what is stale (409) ---------- */
const OUTBOX='hanami.outbox';
const outbox=()=>{try{const a=JSON.parse(localStorage.getItem(OUTBOX)||'[]');return Array.isArray(a)?a:[]}catch(e){return []}};
const saveOut=a=>{try{if(a.length)localStorage.setItem(OUTBOX,JSON.stringify(a.slice(-20)));else localStorage.removeItem(OUTBOX)}catch(e){}};
function send(ep,body,ok){if(!API)return Promise.resolve();
  return API[ep](body).then(r=>{if(r){ok&&ok(r);return r}saveOut([...outbox(),{ep,body,t:Date.now(),n:0}])})}
let flushing=false;
async function flushOut(){const q=outbox();if(!API||flushing||!q.length)return;flushing=true;const keep=[];let level=false;
  for(const it of q){const r=await API[it.ep](it.body).catch(()=>undefined);
    if(r){if(r.me){live.me=r.me;points=r.me.points;STREAK=r.me.streak}if(it.ep==='solveLevel')level=true}else if(++it.n<4&&Date.now()-it.t<2*864e5)keep.push(it)}
  saveOut(keep);flushing=false;if(level){const v=await API.levels();if(v)setLV(v)}}
addEventListener('online',()=>flushOut());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)flushOut()});

/* ---------- the app server (absent in the design preview, which runs on sample data) ---------- */
function acceptInit(r){live.me=r.me;live.today=r.today;if(r.me.name){live.zen=r.zen;if(r.levels)setLV(r.levels)}points=r.me.points;STREAK=r.me.streak;
  if(r.today.result)daily={moves:r.today.result.moves,par:r.today.result.par,date:new Date(),gain:r.today.result.points,result:r.today.result}}
function dailyTree(){const T=live.today;
  if(T){const d=new Date(T.day+'T12:00:00Z'),t=buildTree(SHAPES[T.tree.shape],T.tree.seed,'daily');t.mode='daily';t.date=d;t.day=T.day;t.goal=T.tree.par;return t}
  const d=new Date(),key=d.getUTCFullYear()*10000+(d.getUTCMonth()+1)*100+d.getUTCDate();
  const t=buildTree(SHAPES[WEEK[d.getUTCDay()]],key,'daily');t.mode='daily';t.date=d;t.day=dayKey(d);return t}
function zenFromSpec(z){const t=buildTree(SHAPES[z.tree.shape],z.tree.seed,'zen');t.mode='zen';t.zn=z.n;t.goal=z.tree.par;t.spec=z.tree;return t}

/* ---------- points: bigger, harder trees are worth more; at or under par earns half again ---------- */
let points=12480; // sample all-time total in this preview; the app server keeps the real one
const tierOf=p=>p.spec?p.spec.tier:p.cells.length<=8?'Sprout':p.cells.length<=14?'Sapling':'Grand tree';
function treePoints(p,mv,mult){const base=p.cells.length*8+p.goal*4,eff=mv<=p.goal?1.5:mv<=p.goal*1.5?1.2:1;return Math.round(base*eff*mult/5)*5}
function showGain(g,p,mv,tier){const el=$('gain');$('gainN').textContent=`+${g}`;$('gainT').textContent=`${tier||tierOf(p)}${mv<=p.goal?', at par':''}`;el.classList.remove('show');void el.offsetWidth;el.classList.add('show')}

/* ---------- camera pan to the next sapling ---------- */
let offset=0;
let sliding=false;
function next(old,mode='zen',L=0){
  if(old.leaving)return; old.leaving=true; clearTimeout(old.timer); hideCard(); sliding=true;
  const span=VW*1.15, from=offset, to=offset+span, t0=performance.now(), dur=reduce?1:1600;
  let fresh=old.prepared&&mode==='zen'?old.prepared:null; if(old.prepared&&!fresh) old.prepared.el.remove();
  if(fresh){fresh.el.style.visibility=''}
  else if(mode==='daily')fresh=dailyTree();
  else if(mode==='level')fresh=levelTree(L);
  else fresh=makeZen();
  if(mode==='level')setTimeout(()=>levelBanner(L),reduce?0:900)
  placeTree(fresh,span); cur=fresh; setMode(mode);
  moves=0; $('moves').textContent=0; $('movesL').textContent='moves';
  if(mode==='daily'&&daily){setTimeout(()=>{if(cur===fresh){window.__hanami.solve(true)}},dur+50)}
  setTimeout(()=>$('scene').classList.remove('warm'),700);
  const ease=t=>t<.5?4*t*t*t:1-(-2*t+2)**3/2;
  (function step(now){const k=Math.min(1,(now-t0)/dur),e=ease(k);offset=from+(to-from)*e;
    old.el.style.transform=`translateX(${-span*e}px)`; fresh.el.style.transform=`translateX(${span*(1-e)}px)`;
    if(k<1)requestAnimationFrame(step);else{old.el.remove();busy=false;sliding=false;
      if(old.done) addOrchardTree(old);
      const si=mode==='level'?epOf(L)%3:Math.floor(orchard/SEASON_EVERY)%SEASONS.length; if(si!==seasonIx) setTimeout(()=>setSeason(si,mode!=='level'),150)}})(t0);
}
// the finished tree joins the mid hill as a miniature of itself, at the spot it grew
// the zen tree the server issued (and still expects) comes back whenever you return to Zen
function makeZen(){const z=live.zenNext||live.zen;if(z){live.zenNext=null;return zenFromSpec(z)}
  const t=buildTree([SHAPES.diamond,SHAPES.sprout,SHAPES.crown,SHAPES.diamond,SHAPES.crown][orchard%5],API?crypto.getRandomValues(new Uint32Array(1))[0]:(Date.now()&0xffff)+orchard*7919);t.mode='zen';return t}
function addOrchardTree(p){
  const unit=1000/VH, land=VW*(.18+Math.random()*.14), xs=land-($('L1')._x||0), x=((xs*unit)%P+P)%P;
  const g=$('orchardTrees'); g.insertAdjacentHTML('beforeend',`<g class="grow">${blossomTree(x.toFixed(0),(hillY(H1,x)+5).toFixed(0),(.62+Math.random()*.16).toFixed(2))}</g>`);
  while(g.children.length>10) g.firstElementChild.remove();
}

/* ---------- today's tree: mode switch, share grid and the result card ---------- */
let daily=null;
function setTab(m){for(const b of document.querySelectorAll('.tabbar button'))b.toggleAttribute('aria-current',false),b.dataset.m===m&&b.setAttribute('aria-current','page')}
function setMode(m){if(!mapOn)setTab(m);
  $('right').innerHTML=m==='daily'||m==='level'?`<b>${cur.goal}</b>par`:`<b id="orchard">${orchard}</b><span id="orchardL">${orchardL()}</span>`}
function orchardL(){return `${orchard===1?'tree':'trees'} in your orchard`}
// Today, Garden and Zen are always one tap away; a tree that is mid-slide finishes its slide first
$('tabbar').addEventListener('pointerdown',e=>e.stopPropagation());
for(const b of document.querySelectorAll('.tabbar button'))b.addEventListener('click',e=>{e.stopPropagation();audioInit();const m=b.dataset.m;
  if(m==='level'){openMap();return}
  closeMap();if(sliding||!cur||cur.mode===m){setTab(cur?cur.mode==='level'?'level':cur.mode:m);if(cur&&cur.mode===m)hideCardOf(m);return}
  next(cur,m)});
function hideCardOf(m){if(m==='daily'&&cur.done&&daily)showCard();else if(m!=='daily')hideCard()}
const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
function untilNext(){const n=new Date(),t=Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate()+1)-n,h=Math.floor(t/36e5),m=Math.floor(t%36e5/6e4);return `${h} h ${m} min`}
function showCard(){const d=daily,day=DAYS[d.date.getUTCDay()];
  $('cTitle').textContent=`${day}'s tree`; $('cMoves').textContent=d.moves; $('cParN').textContent=d.par; $('cPar').textContent=d.moves<=d.par?'par, perfect':'par';
  $('cNext').textContent=`New tree in ${untilNext()}`;
  hist().add(dayKey(todayUTC()));$('cCal')._view=0;$('cDays').textContent=STREAK.toLocaleString('en-US');$('cDaysL').textContent=STREAK===1?'day in a row':'days in a row';drawMonth($('cCal'));
  if(API){$('cNote').hidden=true;if(!HIST_LIVE)API.profile().then(r=>{if(r){HIST=new Set(r.days);HIST.add(dayKey(todayUTC()));HIST_LIVE=true;drawMonth($('cCal'))}})}
  $('cGain').textContent=d.gain?`+${d.gain.toLocaleString('en-US')} points`:'';
  const r=API?d.result:{players:2,betterThan:72},bar=$('cBar');
  if(API)$('cRankT').textContent=!r?'Saving your tree…':r.players<=1?'You are the first gardener today.':`Better than ${r.betterThan}% of today's ${r.players.toLocaleString('en-US')} gardeners.`;
  bar.hidden=!r||r.players<=1;const fill=bar.firstChild;fill.style.width=$('card').classList.contains('show')&&r?`${r.betterThan}%`:'0';
  $('card').classList.add('show'); $('card').setAttribute('aria-hidden','false');if(r)requestAnimationFrame(()=>requestAnimationFrame(()=>{fill.style.width=`${r.betterThan}%`}))}
function hideCard(){for(const id of ['card','lCard']){$(id).classList.remove('show');$(id).setAttribute('aria-hidden','true')}}
// copy: the old selection route first, synchronously inside the tap (Reddit's
// app webviews often refuse the async clipboard), then the clipboard API
function copySync(t){const a=document.createElement('textarea'),f=document.activeElement;a.value=t;a.setAttribute('readonly','');a.style.cssText='position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';document.body.append(a);a.select();a.setSelectionRange(0,t.length);let ok=false;try{ok=document.execCommand('copy')}catch{}a.remove();f&&f.focus&&f.focus({preventScroll:true});return ok}
// sharing lives on the profile: your streak and points, and today's tree once it is grown
$('pShare').addEventListener('click',async()=>{const b=$('pShare'),d=daily,r=d&&d.result,n=STREAK;
  const t=`Hanami 花見: ${n} ${n===1?'day':'days'} in a row, ${points.toLocaleString('en-US')} points`+(d?`\n${DAYS[d.date.getUTCDay()]}'s tree in ${d.moves} moves, par ${d.par}${r&&r.players>1?`, better than ${r.betterThan}% of ${r.players.toLocaleString('en-US')} gardeners`:''}`:'');
  let ok=copySync(t);if(!ok&&navigator.clipboard)ok=await navigator.clipboard.writeText(t).then(()=>true,()=>false);
  b.textContent=ok?'Copied':'Copy blocked here';clearTimeout(b._t);b._t=setTimeout(()=>b.textContent='Share your streak',1800)});
$('cClose').addEventListener('click',e=>{e.stopPropagation();hideCard();document.querySelector('.tabbar button[data-m="daily"]').focus({preventScroll:true})});
$('cGarden').addEventListener('click',e=>{e.stopPropagation();openMap()});
$('cZen').addEventListener('click',e=>{e.stopPropagation();next(cur,'zen')});
$('card').addEventListener('pointerdown',e=>e.stopPropagation());

/* ---------- an ink flock crosses the sky now and then ---------- */
{ const b=$('birds');b.innerHTML=[[10,22],[30,14],[48,24],[66,10],[86,20]].map(([x,y],i)=>`<path d="M${x-7} ${y-3}Q${x-3} ${y-6} ${x} ${y}Q${x+3} ${y-6} ${x+7} ${y-3}" style="animation-delay:${-i*.13}s"/>`).join('');
  const go=()=>{if(!reduce){b.classList.remove('fly');void b.getBoundingClientRect();b.style.top=(10+Math.random()*12)+'%';b.classList.add('fly')}setTimeout(go,24000+Math.random()*26000)};setTimeout(go,6000); }

/* ---------- seasons: the print is re-inked every few trees ---------- */
const SEASONS=[
  {k:'昼',n:'Day',v:{s1:'#6EAEDD',s2:'#9ACAEC',s3:'#CFE6F4',s4:'#F7EEF0',sunO:0,moonO:0,rayC:'255,255,255',sunP:'#F6D4D6',sunW:'#D33A55',far1:'#4A5888',far2:'#7C86AE',pag:'#3D4977',l1:'#F1C6C8',l2:'#E9A9B1',l3a:'#5E3550',l3b:'#3A2535',grass:'#7A4A66',grassHi:'#B57E98',cloud:'#FBEDE9',cloudInk:'#2A2233',mark:'#2A2233',river:'#F3D5D0',ripple:'#FFFFFF',glow:.18,rays:0,m1:'#EAC9D4',m2:'#D2AECB',m3:'#B497C0',m4:'#8F80B2',pill:'rgba(251,237,233,.72)',tile:'rgba(251,237,233,.94)',tileOn:'rgba(253,232,236,.97)'}},
  {k:'夕',n:'Dusk',v:{sunO:1,moonO:0,rayC:'255,226,180',s1:'#3E3566',s2:'#9B5277',s3:'#E8876A',s4:'#F5C690',sunP:'#F8D9A9',sunW:'#E5502F',far1:'#3A3460',far2:'#6B5A88',pag:'#2C2850',l1:'#C77E86',l2:'#A65C74',l3a:'#4A2A45',l3b:'#2A1A2E',grass:'#6E3D5C',grassHi:'#A86A82',cloud:'#F6D2B4',cloudInk:'#3E3566',mark:'#FBEDE9',river:'#E9B09C',ripple:'#FFE9D2',glow:.32,rays:.5,m1:'#E9AFA4',m2:'#C98E9E',m3:'#A07394',m4:'#755A86',pill:'rgba(62,53,102,.45)',tile:'rgba(248,230,214,.92)',tileOn:'rgba(252,226,206,.96)'}},
  {k:'夜',n:'Night',v:{sunO:0,moonO:1,rayC:'255,255,255',s1:'#0F1431',s2:'#1D2853',s3:'#33457C',s4:'#5B6EA3',sunP:'#E6E2D3',sunW:'#FFF4D6',far1:'#0E1430',far2:'#27325C',pag:'#0B1028',l1:'#3A406E',l2:'#2D3159',l3a:'#1F1E3C',l3b:'#14122A',grass:'#3C3C6E',grassHi:'#5E62A0',cloud:'#2C3563',cloudInk:'#9AA4D2',mark:'#FBEDE9',river:'#3E4880',ripple:'#D9E0FF',glow:.6,rays:0,m1:'#34437A',m2:'#2C3868',m3:'#242E58',m4:'#1C2548',pill:'rgba(15,20,49,.5)',tile:'rgba(222,226,243,.95)',tileOn:'rgba(238,232,244,.97)'}},
];
const SEASON_EVERY=6; let seasonIx=0;
// The time of day changes as one crossfade the GPU can do alone: each landscape strip keeps the old light while a
// copy of it, drawn once in the new light, fades in over it (opacity only, no repaint per frame); a veil keeps the
// old sky over the new one and fades away; sun, moon, stars and rays fade their own opacity; clouds and the lantern
// crossfade their pictures after decoding them. Everything runs on the same clock.
// colours used outside the scene live on the few elements that read them, never on :root (a change there restyles
// the whole page, the garden map included: a 90 ms frame at 4x CPU)
const DAYT=2600,SCENE=$('scene'),ROOT_ONLY=new Set(['pill','tile','tileOn']),HOMES={tile:['stage'],tileOn:['stage'],pill:['season','gain'],mark:['season','gain']};
const SCENE_VARS=Object.keys(SEASONS[0].v).filter(k=>!ROOT_ONLY.has(k));
const setVars=(el,v)=>{for(const k of SCENE_VARS)el.style.setProperty('--'+k,String(v[k]))},clearVars=el=>{for(const k of SCENE_VARS)el.style.removeProperty('--'+k)};
setVars(SCENE,SEASONS[0].v);
if(!SEASONS[0].v.rays)$('rays').classList.add('rest');
const fade=el=>{el.style.transition=`opacity ${DAYT}ms ease-in-out`},settle=el=>{getComputedStyle(el).opacity};
function crossfade(old,n,done){const go=()=>requestAnimationFrame(()=>{fade(old);fade(n);n.style.opacity='1';old.style.opacity='0';
    setTimeout(()=>{old.remove();n.style.transition='';done&&done()},DAYT+80)});
  n.style.opacity='0';old.after(n);settle(n);const d=n.decode?n.decode():Promise.resolve();d.then(go,go)}
// a strip's copy gets its own names for what it refers to (gradients, its <use> group), so it never borrows the
// original's gradients; the names flip back and forth between transitions
const REF_ATTRS=['fill','stroke','style','href','mask','clip-path','filter'],flip=id=>id.endsWith('__2')?id.slice(0,-3):id+'__2';
function twinOf(s,v){const t=s.cloneNode(true),els=[...t.querySelectorAll('*')],refs=new Set(),map=new Map();
  for(const e of els)for(const a of REF_ATTRS){const x=e.getAttribute(a);if(x&&x.includes('#'))for(const m of x.matchAll(/#([\w-]+)/g))refs.add(m[1])}
  for(const e of els)if(e.id&&refs.has(e.id)){const n=flip(e.id);map.set(e.id,n);e.id=n}
  if(map.size)for(const e of els)for(const a of REF_ATTRS){const x=e.getAttribute(a);if(x&&x.includes('#'))e.setAttribute(a,x.replace(/#([\w-]+)/g,(m,id)=>map.has(id)?'#'+map.get(id):m))}
  for(const g of t.querySelectorAll('.grow'))g.classList.remove('grow');
  setVars(t,v);t.style.opacity='0';t.style.transform=s.style.transform;return t}
function finishTwin(s){const t=s._twin;if(!t)return;clearTimeout(s._tt);const k=strips.indexOf(s);s._twin=null;
  if(k<0){t.remove();return} // never leave a copy behind
  strips[k]=t;t._x=s._x;s.remove();clearVars(t);t.style.transition='';t.style.opacity=''}
// a newer change of light stops an older one where it is: its copies finish at once, its remaining steps never run
let seasonGen=0;
function setSeason(i,announce,instant){const was=SEASONS[seasonIx].v;seasonIx=i;const S=SEASONS[i];
  for(const [k,ids] of Object.entries(HOMES))for(const id of ids)$(id).style.setProperty('--'+k,String(S.v[k]));document.querySelector('.hud.top').style.setProperty('--mark',S.v.mark);
  const gen=++seasonGen;for(const s of [...strips])finishTwin(s);
  const soft=!instant&&!reduce&&!document.hidden;
  if(soft){
    // the old sky stays on top of the new one and fades away
    const veil=document.createElement('div');veil.className='skyold';veil.style.background=`linear-gradient(${was.s1} 0%,${was.s2} 16%,${was.s3} 34%,${was.s4} 56%)`;SCENE.prepend(veil);settle(veil);
    requestAnimationFrame(()=>{fade(veil);veil.style.opacity='0';setTimeout(()=>veil.remove(),DAYT+80)});
    for(const s of strips)setVars(s,was);
    // one copy per frame, so no single frame draws all four strips
    let k=0;const step=()=>{if(gen!==seasonGen)return;const s=strips[k];if(s&&!s._twin){const t=twinOf(s,S.v);s.after(t);settle(t);s._twin=t;
        requestAnimationFrame(()=>{fade(t);t.style.opacity='1'});s._tt=setTimeout(()=>finishTwin(s),DAYT+60)}
      if(++k<strips.length)requestAnimationFrame(step)};
    requestAnimationFrame(step)}
  setVars(SCENE,S.v);if(!soft)for(const s of strips)clearVars(s);
  // the rays only turn while they can be seen
  const rays=$('rays');clearTimeout(rays._t);if(S.v.rays>0)rays.classList.remove('rest');else rays._t=setTimeout(()=>rays.classList.add('rest'),soft?DAYT+100:0);
  for(const c of CLOUDS){const src=cloudSrc(c);if(c.el.getAttribute('src')===src)continue;
    // a cloud out of sight just takes the new picture
    if(!soft||c.x>innerWidth||c.x+c.w<0){if(c.old){c.old.remove();c.old=null}c.el.style.opacity='';c.el.src=src;continue}
    if(c.old){c.old.remove();c.old=null}
    const n=c.el.cloneNode();n.src=src;const old=c.el;c.old=old;c.el=n;crossfade(old,n,()=>{if(c.old===old)c.old=null})}
  // the lantern: an unfinished crossfade keeps only its newest picture, then fades to this one
  const lants=[...document.querySelectorAll('image.lant')],im=lants.pop();for(const x of lants)x.remove();
  if(im){im.style.transition='';im.style.opacity='';const href=`art/lantern_${CL_SEASON[i]}.webp`;
    if(im.getAttribute('href')!==href){if(!soft)im.setAttribute('href',href);
      else{const n=im.cloneNode();n.setAttribute('href',href);const pre=new Image();pre.src=href;
        (pre.decode?pre.decode():Promise.resolve()).catch(()=>{}).then(()=>{if(gen===seasonGen&&im.isConnected)crossfade(im,n)})}}}
  if(announce){chime();$('seasonK').textContent=S.k;$('seasonN').textContent=S.n;const e=$('season');e.classList.add('show');setTimeout(()=>e.classList.remove('show'),2600)}}

/* ---------- a gentle nudge when nothing has been tapped for a while ---------- */
let idleT=0;
function armNudge(p){clearTimeout(idleT);idleT=setTimeout(()=>{if(cur!==p||p.done)return;
  const on=c=>p.tiles[c].classList.contains('on');
  const wrong=p.cells.filter(c=>p.cur[c]!==p.mask[c]);
  const pick=wrong.find(c=>!on(c)&&[0,1,2,3].some(d=>{const t=p.nb(c,d);return t>=0&&on(t)}))??(on(p.root)?wrong[0]:p.root);
  if(pick==null)return;const t=p.tiles[pick];t.classList.remove('nudge');void t.offsetWidth;t.classList.add('nudge');armNudge(p)},orchard===0&&moves===0?2500:9000)}

/* ---------- sound: soft koto-like plucks on a pentatonic scale ---------- */
let ac=null, out=null, muted=false, volume=.6;
try{const v=JSON.parse(localStorage.getItem('hanami.sound')||'null');if(v){volume=v.volume;muted=v.muted}}catch(e){}
const SCALE=[0,2,4,7,9]; const freq=i=>293.66*2**((SCALE[i%5]+12*Math.floor(i/5))/12);
function audioInit(){if(ac)return;try{ac=new (window.AudioContext||window.webkitAudioContext)();out=ac.createGain();out.gain.value=volume*.85;
  const dl=ac.createDelay(),fb=ac.createGain(),lp=ac.createBiquadFilter();dl.delayTime.value=.23;fb.gain.value=.28;lp.type='lowpass';lp.frequency.value=2200;
  out.connect(ac.destination);out.connect(dl);dl.connect(lp);lp.connect(fb);fb.connect(dl);lp.connect(ac.destination)}catch(e){ac=null}}
let noiseBuf=null;function noise(){if(noiseBuf)return noiseBuf;noiseBuf=ac.createBuffer(1,ac.sampleRate*.2,ac.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return noiseBuf}
function pluck(f,vol,len){if(!ac||muted)return;const t=ac.currentTime,o=ac.createOscillator(),o2=ac.createOscillator(),o3=ac.createOscillator(),g=ac.createGain(),g2=ac.createGain(),lp=ac.createBiquadFilter();
  // body: triangle plus two soft partials; the pitch settles from a hair above, like a plucked string
  o.type='triangle';o.frequency.setValueAtTime(f*1.012,t);o.frequency.exponentialRampToValueAtTime(f,t+.05);o2.type='sine';o2.frequency.value=f*2.002;o3.type='sine';o3.frequency.value=f*3.01;
  lp.type='lowpass';lp.frequency.setValueAtTime(5200,t);lp.frequency.exponentialRampToValueAtTime(1400,t+len*.6);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.004);g.gain.exponentialRampToValueAtTime(.0008,t+len);
  g2.gain.setValueAtTime(vol*.5,t);g2.gain.exponentialRampToValueAtTime(.0005,t+len*.35);
  o.connect(g);o2.connect(g2);o3.connect(g2);g.connect(lp);g2.connect(lp);lp.connect(out);
  // a breath of noise on the attack, like a nail on silk
  const n=ac.createBufferSource(),nb=ac.createBiquadFilter(),ng=ac.createGain();n.buffer=noise();nb.type='bandpass';nb.frequency.value=f*4;nb.Q.value=2;ng.gain.setValueAtTime(vol*.35,t);ng.gain.exponentialRampToValueAtTime(.0005,t+.03);n.connect(nb);nb.connect(ng);ng.connect(out);
  for(const x of [o,o2,o3]){x.start(t);x.stop(t+len)}n.start(t);n.stop(t+.04)}
function paper(){if(!ac||muted)return;const t=ac.currentTime,n=ac.createBufferSource(),b=ac.createBiquadFilter(),g=ac.createGain();n.buffer=noise();b.type='bandpass';b.frequency.value=2600+Math.random()*600;b.Q.value=1.4;
  g.gain.setValueAtTime(.09,t);g.gain.exponentialRampToValueAtTime(.0005,t+.045);n.connect(b);b.connect(g);g.connect(out);n.start(t,Math.random()*.1);n.stop(t+.05)}
function chime(){[9,11,14].forEach((i,k)=>setTimeout(()=>pluck(freq(i),.12,3),k*180))}
const note=(i,v=.5)=>pluck(freq(Math.min(i,14)),.22*v+.08,1.6);
const tick=()=>paper();
function soundUI(){const off=muted||volume===0;$('snd').classList.toggle('off',off);$('snd').classList.toggle('low',!off&&volume<.45);
  $('snd').setAttribute('aria-label',off?'Sound off':`Sound ${Math.round(volume*100)}%`);$('volR').value=Math.round(volume*100);$('volN').textContent=Math.round(volume*100);
  $('volMute').setAttribute('aria-pressed',String(muted));$('volMute').textContent=muted?'Unmute':'Mute';$('sSound').setAttribute('aria-checked',String(!off));
  if(out)out.gain.setTargetAtTime(off?0:volume*.85,ac.currentTime,.05);try{localStorage.setItem('hanami.sound',JSON.stringify({volume,muted}))}catch(e){}}
function volOpen(open){$('vol').hidden=!open;$('snd').setAttribute('aria-expanded',String(open))}
for(const id of ['snd','vol'])$(id).addEventListener('pointerdown',e=>e.stopPropagation());
$('snd').addEventListener('click',e=>{e.stopPropagation();audioInit();volOpen($('vol').hidden)});
$('volR').addEventListener('input',()=>{audioInit();volume=$('volR').value/100;if(volume>0)muted=false;soundUI();pluck(freq(4),.35,.6)});
$('volMute').addEventListener('click',()=>{audioInit();muted=!muted;if(!muted&&volume===0)volume=.6;soundUI()});
addEventListener('pointerdown',()=>{if(!$('vol').hidden)volOpen(false)});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('vol').hidden){volOpen(false);$('snd').focus()}});
$('sSound').addEventListener('click',e=>{e.stopPropagation();audioInit();muted=!(muted||volume===0);if(!muted&&volume===0)volume=.6;soundUI()});
soundUI();

/* ---------- petals: hand-drawn sprite atlas, a fixed pool, depth of field ---------- */
const cv=$('petals'),ctx=cv.getContext('2d');let W,H,dpr;
function size(){dpr=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;cv.width=W*dpr;cv.height=H*dpr}
const S=96;
function petalPath(g){g.beginPath();g.moveTo(48,93);g.bezierCurveTo(31,87,17,65,19,40);g.bezierCurveTo(20,22,30,9,40,11);g.quadraticCurveTo(45,12,48,27);
  g.quadraticCurveTo(51,12,56,11);g.bezierCurveTo(66,9,76,22,77,40);g.bezierCurveTo(79,65,65,87,48,93);g.closePath()}
function paintPetal(g,[base,mid,tip],{curl=0,back=false}={}){
  // body: white at the stalk, blushing toward the notched tip
  const gr=g.createLinearGradient(48,90,48,12);gr.addColorStop(0,base);gr.addColorStop(.5,mid);gr.addColorStop(1,tip);
  petalPath(g);g.fillStyle=gr;g.fill();
  g.save();petalPath(g);g.clip();
  if(!back){ // soft sheen on the left lobe
    const sh=g.createRadialGradient(34,40,2,34,40,30);sh.addColorStop(0,'rgba(255,255,255,.55)');sh.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=sh;g.fillRect(0,0,S,S)}
  if(curl){ // one edge folds toward the eye: a shaded band along it
    const cg=g.createLinearGradient(62,0,84,0);cg.addColorStop(0,'rgba(190,70,105,0)');cg.addColorStop(1,`rgba(190,70,105,${.32*curl})`);g.fillStyle=cg;g.fillRect(0,0,S,S)}
  // veins fanning from the stalk
  g.strokeStyle=back?'rgba(200,110,135,.09)':'rgba(205,95,128,.15)';g.lineWidth=.9;g.lineCap='round';
  for(const [dx,top] of [[-15,30],[-7,24],[0,34],[7,24],[15,30]]){g.beginPath();g.moveTo(48,84);g.quadraticCurveTo(48+dx*.4,60,48+dx,top)
    ;g.stroke()}
  g.restore();
  // translucent rim
  petalPath(g);g.strokeStyle=back?'rgba(255,255,255,.35)':'rgba(255,255,255,.7)';g.lineWidth=1.6;g.stroke();
}
function flowerSprite(g){ // the rare whole blossom that drifts down
  g.save();g.translate(48,48);
  for(let i=0;i<5;i++){g.save();g.rotate(i*Math.PI*2/5);g.scale(.52,.52);g.translate(-48,-92);paintPetal(g,['#FFF8FA','#FCDDE5','#F09DB2']);g.restore()}
  const c=g.createRadialGradient(0,0,0,0,0,10);c.addColorStop(0,'#D33A55');c.addColorStop(1,'rgba(211,58,85,0)');g.fillStyle=c;g.beginPath();g.arc(0,0,10,0,7);g.fill();
  g.strokeStyle='rgba(180,40,70,.6)';g.lineWidth=1;g.fillStyle='#F4CF6E';
  for(let i=0;i<9;i++){const a=i*.698+.2,r=9+(i%3)*2;g.beginPath();g.moveTo(0,0);g.lineTo(Math.cos(a)*r,Math.sin(a)*r);g.stroke();g.beginPath();g.arc(Math.cos(a)*r,Math.sin(a)*r,1.5,0,7);g.fill()}
  g.restore()}
function canvasOf(n,draw){const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');g.scale(n/S,n/S);draw(g);return c}
const ART='art/';const TONES={classic:['#FFF7F9','#FCDCE4','#F2A0B4'],pale:['#FFFFFF','#FFF0F3','#F8C8D4'],deep:['#FDE6EC','#F6B0C1','#E2698A']},BACK=['#FBEAEF','#F6D3DC','#EDB0C0'];
// each kind: a sharp front, a sharp back, and a tiny copy that blurs when scaled up (far petals and bokeh)
const KINDS=[['classic',0,45],['pale',0,20],['deep',0,10],['classic',1.6,22],['flower',0,3]].map(([t,curl,w])=>{
  const front=g=>t==='flower'?flowerSprite(g):paintPetal(g,TONES[t],{curl}),back=g=>t==='flower'?flowerSprite(g):paintPetal(g,BACK,{curl,back:true});
  return {w,front:canvasOf(S,front),back:canvasOf(S,back),soft:canvasOf(16,front),flower:t==='flower'}});
// swap the drawn petals for the purchased tree's falling flowers as soon as they load
for(let i=5;i<10;i++)KINDS[i]={w:i>=8?3:12,front:KINDS[0].front,back:KINDS[0].back,soft:KINDS[0].soft,pending:true};
for(let i=0;i<10;i++){const im=new Image();im.onload=()=>{const k=KINDS[i],mk=(n,dark)=>{const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');g.drawImage(im,0,0,n,n);if(dark){g.globalCompositeOperation='source-atop';g.fillStyle='rgba(150,60,90,.18)';g.fillRect(0,0,n,n)}return c};
  k.front=mk(S);k.back=mk(S,true);k.soft=mk(16);k.pending=false};im.src=ART+'fall'+i+'.webp'}
const pickKind=()=>{let x=Math.random()*KINDS.reduce((t,k)=>t+k.w,0);for(const k of KINDS){x-=k.w;if(x<=0)return k}return KINDS[0]};
const COARSE=matchMedia('(pointer: coarse)').matches,POOL=COARSE?56:100,BOKEH=COARSE?2:3,PT=[];
function spawn(p,top){p.k=pickKind();p.z=.45+Math.random()*.85;p.s=(11+Math.random()*10)*p.z*(p.k.flower?1.5:1);p.x=top?Math.random()*W*1.3:W+30;p.y=top?-30-Math.random()*H*.3:Math.random()*H*.7;
  p.vx=-.5;p.vy=1;p.r=Math.random()*6.3;p.vr=(Math.random()-.5)*.04;p.f=Math.random()*6.3;p.vf=.02+Math.random()*.045;p.ph=Math.random()*6.3;p.bokeh=false;return p}
function spawnBokeh(p,top){spawn(p,top);p.k=KINDS[Math.random()<.5?0:3];p.bokeh=true;p.z=1.6;p.s=70+Math.random()*50;p.vf*=.5;return p}
function burst(x,y,k){let made=0;for(const p of PT){if(made>=k)break;if(!p.bokeh&&(p.y<0||p.y>H*.9)){spawn(p,true);p.x=x+(Math.random()-.5)*boardPx*.6;p.y=y+(Math.random()-.5)*boardPx*.4;const a=Math.random()*6.3;p.vx=Math.cos(a)*3.2;p.vy=Math.sin(a)*3-1.5;made++}}}
const FF=(()=>{const c=document.createElement('canvas'),n=32;c.width=c.height=n;const g=c.getContext('2d'),r=g.createRadialGradient(16,16,0,16,16,16);r.addColorStop(0,'rgba(255,248,200,1)');r.addColorStop(.25,'rgba(246,230,150,.6)');r.addColorStop(1,'rgba(246,230,150,0)');g.fillStyle=r;g.fillRect(0,0,n,n);return c})();
const FLIES=[...Array(14)].map(()=>({x:Math.random(),y:.62+Math.random()*.3,ph:Math.random()*6.3,sp:.3+Math.random()*.5}));
let flyAlpha=0;
function drawFlies(now){flyAlpha+=((seasonIx===2?1:0)-flyAlpha)*.02;if(flyAlpha<.01)return;
  for(const f of FLIES){const x=(f.x+Math.sin(now*.0002*f.sp+f.ph)*.04)*W,y=(f.y+Math.cos(now*.00031*f.sp+f.ph)*.02)*H,a=flyAlpha*(.35+.65*Math.max(0,Math.sin(now*.0016*f.sp+f.ph*3)));
    ctx.globalAlpha=a;const sz=14*dpr;ctx.setTransform(1,0,0,1,x*dpr,y*dpr);ctx.drawImage(FF,-sz/2,-sz/2,sz,sz)}}
function drawPetal(p){
  const fl=Math.cos(p.f),face=fl>=0,k=.32*Math.sin(p.f*1.3+p.ph),sx=p.s/S*Math.max(.12,Math.abs(fl))*dpr,sy=p.s/S*dpr,c=Math.cos(p.r),s=Math.sin(p.r);
  const img=p.bokeh||p.z<.68?p.k.soft:face?p.k.front:p.k.back, n=img.width, u=S/n;
  ctx.globalAlpha=p.bokeh?.26:(p.z<.68?.42+p.z*.25:.7+p.z*.25)*(.78+.22*Math.abs(fl));
  ctx.setTransform(c*sx*u,s*sx*u,(c*k-s)*sy*u,(s*k+c)*sy*u,p.x*dpr,p.y*dpr);ctx.drawImage(img,-n/2,-n/2);
}

/* ---------- one loop for petals and parallax; sleeps when hidden ---------- */
/* ---------- clouds from the user's Vecteezy pack, recoloured per season; each drifts at its own size, height and pace ---------- */
const CLS=[[2017, 610], [856, 411], [931, 240], [840, 222], [619, 163], [573, 170], [724, 90], [340, 96], [267, 94]],CL_SEASON=['spring','dusk','night'],CLOUDS=[];
function cloudSrc(c){return `art/cloud${c.k}_${CL_SEASON[seasonIx]||'spring'}.webp`}
function newCloud(c,first){
  // big clouds sit low and drift slowly (far away); small ones float higher and a little faster
  const k=Math.random()<.18?0:1+((Math.random()*(CLS.length-1))|0),big=k<2,base=Math.min(innerWidth,innerHeight*.62);
  c.k=k;c.w=base*(big?.95+Math.random()*.4:(.28+Math.random()*.32)*CLS[k][0]/700);c.w=Math.min(c.w,base*1.4);
  c.y=innerHeight*(big?.2+Math.random()*.13:.02+Math.random()*.3);c.v=(big?.05:.09+Math.random()*.1)*(innerWidth/390);
  c.x=first?Math.random()*(innerWidth+c.w)-c.w:innerWidth+Math.random()*innerWidth*.4;
  c.el.style.width=c.w+'px';c.el.src=cloudSrc(c);c.el.style.zIndex=big?0:1}
for(let i=0;i<6;i++){const el=document.createElement('img');el.className='cl';el.alt='';$('clouds').appendChild(el);const c={el};newCloud(c,true);CLOUDS.push(c)}
for(const n of CL_SEASON)for(let k=0;k<CLS.length;k++){const im=new Image();im.src=`art/cloud${k}_${n}.webp`}
function stepClouds(dt){for(const c of CLOUDS){c.x-=c.v*dt*(1+gust*.6);if(c.x<-c.w-20){if(c.old){c.old.remove();c.old=null}c.el.style.opacity='';newCloud(c,false)}
  const t=`translate3d(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px,0)`;c.el.style.transform=t;if(c.old)c.old.style.transform=t}}
let gust=0,gustT=0,nextGust=4000,prev=performance.now(),px=0,ppx=0,running=true;
// frame governor: if frames run long (slow phone, busy tab), draw fewer petals; restore when smooth again
const gov={ema:16.7,limit:0,min:24,calm:0,next:performance.now()+2500};
function govern(now,ms){if(ms<100)gov.ema+=(ms-gov.ema)*.06;if(now<gov.next)return;gov.next=now+1000;
  if(!gov.limit)gov.limit=PT.length;
  if(gov.ema>21){gov.limit=Math.max(gov.min,Math.floor(gov.limit*.75));gov.calm=0}
  else if(gov.ema<17.5&&++gov.calm>=4&&gov.limit<PT.length){gov.limit=Math.min(PT.length,gov.limit+6);gov.calm=0}}
addEventListener('pointermove',e=>{px=(e.clientX/innerWidth-.5)*-24});
function loop(now){const ms=now-prev,dt=Math.min(3,ms/16.7);prev=now;govern(now,ms);
  ppx+=(px-ppx)*.05; const drift=reduce?0:now*.004;
  if(!reduce)stepClouds(dt);
  for(const s of strips){const d=+s.dataset.depth,per=P/1000*VH,x=-(((offset+drift)*d)%per+per)%per-16+ppx*d;s._x=x;s.style.transform=`translate3d(${x.toFixed(1)}px,0,0)`;if(s._twin)s._twin.style.transform=s.style.transform}
  if(!reduce){
    if(now>nextGust){gustT=now;nextGust=now+7000+Math.random()*8000}
    const ge=(now-gustT)/1000;gust=ge<1.2?ge/1.2:ge<2.4?1:Math.max(0,1-(ge-2.4)/2.2);
    const wind=-.45+.3*Math.sin(now*.0007)+.2*Math.sin(now*.0017+1.3)-gust*3;
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);
    const lim=gov.limit||PT.length;
    // over the governor's limit a petal is never cut mid-air (that read as the scene blinking): it falls out
    // of view and only then rests; below the limit again, a resting one comes back in from the top
    for(let i=0;i<PT.length;i++){const p=PT[i];
      if(p.off){if(i>=lim)continue;p.off=false;spawn(p,true)}
      const sway=Math.sin(now*.0015+p.ph)*.9;
      p.vx+=(wind*p.z+sway-p.vx)*.025*dt;p.vy+=((.9+.5*p.z)*(1-gust*.5)+Math.cos(now*.002+p.ph)*.3-p.vy)*.03*dt;
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.r+=(p.vr+p.vx*.004)*dt;p.f+=p.vf*dt;
      if(p.y>H+p.s+40||p.x<-p.s-60||p.x>W*1.4+60){if(i>=lim&&!p.bokeh){p.off=true;continue}(p.bokeh?spawnBokeh:spawn)(p,Math.random()<.7)}
      drawPetal(p)}
    drawFlies(now)}
  if(running&&!mapOn)requestAnimationFrame(loop);else looping=false}
let looping=true;
function kick(){if(!looping&&running&&!mapOn){looping=true;prev=performance.now();requestAnimationFrame(loop)}}
document.addEventListener('visibilitychange',()=>{running=!document.hidden;kick()});

/* ---------- the garden path: levels on a hillside map, the same for everyone ---------- */
// each level brings its own crown silhouette (rows joined by '/')
const LEVELS=(globalThis.__hanamiLevels||[]).map(([mask,seed,par,d])=>({mask:mask.split('/'),seed,par,d}));
const EP=15,LN=LEVELS.length,KIND=[{k:'昼',n:'Day'},{k:'夕',n:'Dusk'},{k:'夜',n:'Night'}];
const epOf=L=>Math.floor((L-1)/EP);
const starsOf=(mv,par)=>mv<=par?3:mv<=par*1.3?2:1;
const lvPoints=(d,mv,par)=>Math.round(10*d*(mv<=par?1.5:mv<=par*1.3?1.2:1)/5)*5;
let LV={best:[],max:0};
try{const v=JSON.parse(localStorage.getItem('hanami.levels')||'null');if(v&&Array.isArray(v.best))LV=v}catch(e){}
const saveLV=()=>{try{localStorage.setItem('hanami.levels',JSON.stringify(LV))}catch(e){}};
// the server's progress wins; if it differs from what the map shows, the map is redrawn next time it opens
function setLV(v){if(JSON.stringify(v)!==JSON.stringify(LV)){LV={best:v.best.map(x=>x||0),max:v.max};saveLV();M.dirty=true;$('tallyN').textContent=petalsTotal();if(mapOn)refreshMap([])}}
const nextLevel=()=>Math.min(LN,LV.max+1);
const petalsTotal=()=>LV.best.reduce((t,mv,i)=>t+(mv&&LEVELS[i]?starsOf(mv,LEVELS[i].par):0),0);
let mapOn=false;
const M={N:0,W:0,H:0,nodes:[],segs:[],sky:[],cur:0};
const GAP=200,FOOT=340,HEAD=230,SIGN=150,BASE=14,LANE=64;
const mYOf=i=>M.H-FOOT-(i-1)*GAP-SIGN*Math.floor((i-1)/EP),mXOf=i=>50+30*Math.sin(i*.82+.4);
const mYB=e=>(mYOf((e+1)*EP)+mYOf((e+1)*EP+1))/2-30; // between episode e and e+1 (0-based)
const f1=v=>v.toFixed(1),hexc=c=>[1,3,5].map(k=>parseInt(c.slice(k,k+2),16)),mixc=(a,b,t)=>a.map((v,k)=>Math.round(v+(b[k]-v)*t));
function skyAt(y){const S=M.sky;for(let k=1;k<S.length;k++)if(y>=S[k][0]){const [y0,c0]=S[k-1],[y1,c1]=S[k];return mixc(hexc(c0),hexc(c1),(y0-y)/(y0-y1||1))}return hexc(S[S.length-1][1])}
const lum=c=>(.2126*c[0]+.7152*c[1]+.0722*c[2])/255;
const darkAt=y=>Math.min(1,Math.max(0,(.6-lum(skyAt(y)))/.42));
// twigs for levels not grown yet: tapered branches, a bud on every tip turned the way the branch grows
function limb(p0,p1,p2,w0,w1){const A=[],B=[];for(let k=0;k<=8;k++){const t=k/8,m=1-t,x=m*m*p0[0]+2*m*t*p1[0]+t*t*p2[0],y=m*m*p0[1]+2*m*t*p1[1]+t*t*p2[1],
  dx=2*m*(p1[0]-p0[0])+2*t*(p2[0]-p1[0]),dy=2*m*(p1[1]-p0[1])+2*t*(p2[1]-p1[1]),l=Math.hypot(dx,dy),w=(w0+(w1-w0)*t)/2;
  A.push(`${f1(x-dy/l*w)} ${f1(y+dx/l*w)}`);B.unshift(`${f1(x+dy/l*w)} ${f1(y-dx/l*w)}`)}
  return {d:`M${A.join('L')}L${B.join('L')}Z`,tip:p2,ang:Math.atan2(p2[1]-p1[1],p2[0]-p1[0])*180/Math.PI}}
const TWIGS=[[[[30,66],[29,44],[31,18],5,1.8,15],[[30,46],[22,40],[13,26],3,1.2,13],[[30,36],[38,30],[46,19],2.8,1.1,13],[[29,56],[23,54],[18,51],1.6,.9,9]],
  [[[29,66],[33,42],[26,17],5,1.8,15],[[31,48],[40,42],[47,30],3,1.2,13],[[30,38],[22,32],[15,22],2.8,1.1,12],[[32,57],[37,56],[41,52],1.6,.9,9]],
  [[[31,66],[27,46],[33,20],5,1.8,14],[[29,44],[20,40],[12,32],3,1.2,13],[[31,40],[39,34],[44,22],2.8,1.1,13],[[33,30],[29,24],[24,20],1.4,.9,9]]];
document.body.insertAdjacentHTML('beforeend',`<svg width="0" height="0" class="defs" aria-hidden="true"><defs><image id="mbud" href="art/bud.webp" width="96" height="96"/>${
  TWIGS.map((t,k)=>{const ls=t.map(([a,b,c,w0,w1])=>limb(a,b,c,w0,w1));
    return `<symbol id="tw${k}" viewBox="0 0 60 70"><path d="${ls.map(l=>l.d).join('')}" fill="currentColor"/>${ls.map((l,j)=>`<use href="#mbud" transform="translate(${f1(l.tip[0])} ${f1(l.tip[1])}) rotate(${f1(l.ang+143.5)}) scale(${(t[j][5]/96).toFixed(3)}) translate(-84 -76)"/>`).join('')}</symbol>`}).join('')}</defs></svg>`);

function nodeHTML(i){const y=mYOf(i),x=mXOf(i),best=LV.best[i-1]||0,cur=i===nextLevel()&&!best,done=!!best,lock=!done&&!cur,s=done?starsOf(best,LEVELS[i-1].par):0;
  const bark=`rgb(${mixc(hexc('#4A3427'),hexc('#9A8496'),darkAt(y))})`;
  const label=done?`Level ${i}, ${s} of 3 petals, play again`:cur?`Level ${i}, play`:`Level ${i}, locked`;
  return `<button class="lv ${done?'done':cur?'cur':'locked'}" data-l="${i}" style="left:${x}%;top:${y}px" aria-label="${label}"${lock?' disabled':''}>`+
    (cur?`<span class="lglow"></span><span class="lhang"><i></i><img src="art/lantern_spring.webp" alt=""></span>`:'')+
    (done?`<img class="ltree" src="art/tree.webp" alt="">`:`<svg class="twig" viewBox="0 0 60 70" aria-hidden="true" style="color:${bark}"><use href="#tw${i%3}"/></svg>`)+
    `<span class="plaque">${i}</span>`+(done?`<span class="lpet" aria-hidden="true">${[1,2,3].map(k=>`<img src="art/fall1.webp" alt=""${k>s?' class="off"':''}>`).join('')}</span>`:'')+(cur?'<span class="lplay">Play</span>':'')+`</button>`}

function buildMap(){
  const N=Math.min(LN,(epOf(nextLevel())+2)*EP),E=Math.ceil(N/EP),world=$('world');
  M.N=N;M.H=FOOT+(N-1)*GAP+SIGN*(E-1)+HEAD+200;const H=M.H;world.style.height=H+'px';
  // the sky, one gradient from noon at the foot of the hill through dusk and night, then dawn again; blended in OKLab
  const S=[[H,'#F7EEF0'],[H-480,'#CFE6F4']],BODY=[[[.3,'#A6D1F0'],[.8,'#AFCDEF']],[[.25,'#EC9378'],[.45,'#D2727F'],[.65,'#A95E86'],[.85,'#7A4F84']],[[.35,'#1F2858'],[.7,'#141B40'],[.95,'#0F1431']]];
  const TR=[b=>[[b+170,'#D2D3EE'],[b+60,'#F0D6DE'],[b-50,'#F9D7B8'],[b-190,'#F5B98A']],b=>[[b+40,'#56457C'],[b-130,'#363B6F']],b=>[[b+120,'#1C2250'],[b,'#4A3F78'],[b-110,'#B0688E'],[b-210,'#EFA79B'],[b-320,'#F8D6C2'],[b-460,'#C9DDF2']]];
  for(let e=0;e<E;e++){const kd=e%3,b0=e?mYB(e-1):H-480,b1=e<E-1?mYB(e):0,h=b0-b1;
    for(const [u,c] of BODY[kd])S.push([b0-u*h,c]);if(e<E-1)S.push(...TR[kd](b1))}
  S.push([0,S[S.length-1][1]]);S.sort((a,b)=>b[0]-a[0]);M.sky=S;
  const pc=y=>(100*y/H).toFixed(3)+'%',stops=S.slice().reverse().map(([y,c])=>`${c} ${pc(y)}`).join(',');
  let html=`<div class="layer" id="msky"></div>`;
  // stars come out through the dusk and fade again at dawn; the moon hangs at the top of every night
  const R=rng(42),starLayer=(top,bot,fadeTop,fadeBot,n,big,size)=>{const h=bot-top;if(h<=0)return '';
    const g=[...Array(n)].map(()=>`radial-gradient(${(1.2+R()*big).toFixed(1)}px ${(1.2+R()*big).toFixed(1)}px at ${(R()*size)|0}px ${(R()*size)|0}px,#FFF8E8 45%,transparent 100%)`).join(',');
    const m=`linear-gradient(${fadeTop?`transparent,#000 ${(100*fadeTop/h).toFixed(1)}%,`:''}#000 ${(100*(h-fadeBot)/h).toFixed(1)}%,transparent)`;
    return `<div class="mstars" style="top:${top}px;height:${h}px;background-size:${size}px ${size}px;background-image:${g};-webkit-mask-image:${m};mask-image:${m}"></div>`};
  let deco='';
  for(let e=0;e<E;e++){const kd=e%3,b0=e?mYB(e-1):H-480,b1=e<E-1?mYB(e):0,h=b0-b1;
    if(kd===2){const t=e<E-1?b1:0;html+=starLayer(t,b0+700,t?420:0,900,8,1.6,330)+starLayer(t+150,b0+80,t?420:0,600,12,2.2,250);
      deco+=`<img src="art/moon.webp" alt="" style="position:absolute;width:74px;left:14%;top:${(t?t+300:HEAD-60)|0}px;filter:drop-shadow(0 0 14px rgba(242,240,234,.45))">`}
    if(kd===0&&e<E-1){const sy=b1-120;deco+=`<div style="position:absolute;left:-40%;width:180%;top:${sy-260}px;height:520px;background:radial-gradient(closest-side,rgba(255,226,170,.55),rgba(255,214,160,.18) 55%,rgba(255,214,160,0))"></div><div style="position:absolute;left:6%;top:${sy-34}px;width:68px;height:68px;border-radius:50%;background:radial-gradient(#FFF6DF 52%,rgba(255,236,196,0) 72%);box-shadow:0 0 40px 18px rgba(255,222,170,.45)"></div><img src="art/cloud0_dusk.webp" alt="" style="position:absolute;width:190px;left:-6%;top:${sy-10}px;opacity:.9">`}
    const art=['spring','dusk','night'][kd];
    for(const [u,x,k,w,o] of [[.22,60,0,190,.85],[.55,2,2,150,.8],[.8,64,5,120,.75]])deco+=`<img src="art/cloud${k}_${art}.webp" alt="" loading="lazy" style="position:absolute;width:${w}px;left:${x}%;top:${(b0-u*h)|0}px;opacity:${kd===2?o*.6:o}">`}
  deco+=`<svg style="position:absolute;left:0;bottom:0;width:100%;height:300px" viewBox="0 0 400 300" preserveAspectRatio="none"><path d="M0 120Q90 60 200 110T400 90V300H0Z" fill="#F1C6C8"/><path d="M0 190Q120 140 230 185T400 170V300H0Z" fill="#E9A9B1"/></svg>`;
  html+=`<div class="layer">${deco}</div><div class="col" id="mcol"></div>`;
  world.innerHTML=html;
  const sky=$('msky');sky.style.background=`linear-gradient(${stops})`;sky.style.background=`linear-gradient(in oklab,${stops})`;
  const col=$('mcol'),W=col.clientWidth||Math.min(innerWidth,460),X=v=>v/100*W;M.W=W;
  // the path runs under each level, climbs beside the tree it just left and walks in under the next one from the side,
  // so it can never cross a tree, a twig or the lantern; everything on it keeps out of these boxes, known without measuring
  const boxes=[];for(let i=1;i<=N;i++){const x=X(mXOf(i)),y=mYOf(i);boxes.push([x-44,y-194,x+44,y+4])}
  const signY=e=>e===0?H-250:(mYOf(e*EP)+mYOf(e*EP+1)-125)/2;
  for(let e=0;e<E;e++){const y=signY(e);boxes.push([W/2-113,y-34,W/2+113,y+34])}
  const endY=mYOf(N)-262;boxes.push([W/2-113,endY-34,W/2+113,endY+34]);
  boxes.push([0,H-96-92,W,H-96+6]);
  const free=(x,y)=>!boxes.some(([l,t,r,b])=>x>l&&x<r&&y>t&&y<b);
  const base=[[X(50),H-120],...[...Array(N)].map((_,i)=>[X(mXOf(i+1)),mYOf(i+1)+BASE])];
  const cubic=(p0,p1,p2,p3,out)=>{for(let k=1;k<=24;k++){const t=k/24,m=1-t,a=m*m*m,b=3*m*m*t,c=3*m*t*t,d=t*t*t;out.push([a*p0[0]+b*p1[0]+c*p2[0]+d*p3[0],a*p0[1]+b*p1[1]+c*p2[1]+d*p3[1]])}};
  const PET=['petalA','petalB','petalC'],stoneDay=hexc('#F6E7E1'),stoneNight=hexc('#C9C6DC');
  let svg=`<svg class="mpath" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>${PET.map((f,k)=>`<image id="mp${k}" href="art/${f}.webp" x="-36" y="-36" width="72" height="72"/>`).join('')}</defs>`;
  const PR=rng(7);M.segs=[];
  for(let i=1;i<base.length;i++){const [ax,ay]=base[i-1],[bx,by]=base[i],sg=bx-ax<0?-1:1,lane=Math.abs(bx-ax)>=2*LANE?(ax+bx)/2:ax+sg*LANE,my=(ay+by)/2;
    const pts=[[ax,ay]];cubic([ax,ay],[lane,ay],[lane,ay-(ay-my)*.35],[lane,my],pts);cubic([lane,my],[lane,by+(my-by)*.35],[lane,by],[bx,by],pts);
    const acc=[0];for(let k=1;k<pts.length;k++)acc.push(acc[k-1]+Math.hypot(pts[k][0]-pts[k-1][0],pts[k][1]-pts[k-1][1]));const L=acc[acc.length-1];
    let k=1;const at=s=>{while(k<acc.length-1&&acc[k]<s)k++;const t=(s-acc[k-1])/((acc[k]-acc[k-1])||1),[x0,y0]=pts[k-1],[x1,y1]=pts[k],dx=x1-x0,dy=y1-y0,l=Math.hypot(dx,dy)||1;return [x0+dx*t,y0+dy*t,dx/l,dy/l]};
    let stones='',pet='';
    for(let s=9;s<L;s+=19){const [x,y]=at(s);if(!free(x,y))continue;const n=darkAt(y),c=mixc(stoneDay,stoneNight,n);
      stones+=`<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(5.5+PR()*2)}" ry="${f1(3.4+PR()*1.2)}" transform="rotate(${(PR()*40-20)|0} ${f1(x)} ${f1(y)})" fill="rgb(${c})" opacity="${(.9-.35*n).toFixed(2)}"/>`}
    k=1;for(let s=2+PR()*4;s<L;s+=4+PR()*7){const [x0,y0,tx,ty]=at(s),off=(PR()+PR()-1)*7,x=x0-ty*off,y=y0+tx*off;if(!free(x,y))continue;
      const n=darkAt(y),sc=.15+PR()*.09;
      pet+=`<use href="#mp${(PR()*3)|0}" transform="translate(${f1(x)} ${f1(y)}) rotate(${(PR()*360)|0}) scale(${(PR()<.5?-sc:sc).toFixed(3)} ${sc.toFixed(3)})" opacity="${(1-.3*n).toFixed(2)}"/>`}
    svg+=`<g class="seg" data-i="${i}">${stones}${pet}</g>`}
  svg+='</svg>';
  let nodes='';for(let i=1;i<=N;i++)nodes+=nodeHTML(i);
  let signs='';for(let e=0;e<E;e++){const K=KIND[e%3];signs+=`<div class="msign" style="top:${signY(e)}px"><b aria-hidden="true">${K.k}</b><div><span>${K.n} garden</span><small>Levels ${e*EP+1}-${Math.min(LN,(e+1)*EP)}</small></div></div>`}
  signs+=N<LN?`<div class="msign" style="top:${endY}px"><b aria-hidden="true">道</b><div><span>The path climbs on</span><small>More opens at level ${N-EP+1}</small></div></div>`
    :`<div class="msign" style="top:${endY}px"><b aria-hidden="true">頂</b><div><span>The hilltop</span><small>More levels are on the way</small></div></div>`;
  col.innerHTML=svg+nodes+signs+`<button class="mzen" id="mzen"><img src="art/tree.webp" alt=""><div><b>Zen garden</b><small>Endless trees at your pace</small></div><span class="go" aria-hidden="true">Open</span></button>`;
  M.segs=[...col.querySelectorAll('.seg')];M.nodes=[null,...col.querySelectorAll('.lv')];M.cur=nextLevel();markAhead();
}
// the stretch already walked is thick with petals; the way ahead is fainter
function markAhead(){const c=nextLevel();for(const g of M.segs)g.classList.toggle('ahead',+g.dataset.i>c)}
// after a solve only the changed levels are redrawn; a new garden coming into view rebuilds the whole print
// levels solved while the map was closed; all of them, and the stretch the lantern moved over, are redrawn
const lvChanged=new Set();
function refreshMap(changed){
  const need=Math.min(LN,(epOf(nextLevel())+2)*EP),W=$('mcol')?$('mcol').clientWidth:0;
  if(!M.N||M.dirty||need!==M.N||(W&&Math.abs(W-M.W)>1)){M.dirty=false;lvChanged.clear();buildMap();return}
  const redo=new Set([...changed,...lvChanged]);for(let i=Math.min(M.cur,nextLevel());i<=Math.max(M.cur,nextLevel());i++)redo.add(i);lvChanged.clear();
  for(const i of redo){const old=M.nodes[i];if(!old)continue;old.insertAdjacentHTML('afterend',nodeHTML(i));const nu=old.nextElementSibling;old.remove();M.nodes[i]=nu}
  M.cur=nextLevel();markAhead()}
$('world').addEventListener('click',e=>{const b=e.target.closest('.lv');if(b&&!b.disabled){startLevel(+b.dataset.l);return}if(e.target.closest('#mzen')){closeMap();if(!sliding&&cur.mode!=='zen')next(cur,'zen');else setTab('zen')}});
$('map').addEventListener('pointerdown',e=>e.stopPropagation());
// the header takes the colour of the sky behind it, so the gardens run into each other without a seam
let tintQ=0;
// only the header's own style changes (a variable on <body> would restyle the whole map on every scroll frame)
const HUDT=document.querySelector('.hud.top');let tintC='';
function tint(){tintQ=0;if(!mapOn||!M.sky.length)return;const c=`${skyAt($('map').scrollTop+40)}`;if(c===tintC)return;tintC=c;HUDT.style.setProperty('--hudc',c);HUDT.classList.toggle('lightsky',lum(c.split(',').map(Number))>.62)}
$('map').addEventListener('scroll',()=>{if(!tintQ){tintQ=1;requestAnimationFrame(tint)}},{passive:true});
function openMap(fresh){
  if(mapOn){$('map').scrollTo({top:mYOf(nextLevel())-innerHeight*.58,behavior:reduce?'auto':'smooth'});return}
  hideCard();if(cur)clearTimeout(cur.timer);
  mapOn=true;refreshMap(fresh?[fresh]:[]);document.body.classList.add('onMap');$('map').setAttribute('aria-hidden','false');setTab('level');
  const m=$('map'),to=mYOf(nextLevel())-innerHeight*.58;
  if(fresh&&!reduce){const n=M.nodes[fresh];if(n)n.classList.add('fresh');m.scrollTop=mYOf(fresh)-innerHeight*.5;setTimeout(()=>m.scrollTo({top:to,behavior:'smooth'}),900)}else m.scrollTop=to;
  tint();const c=M.nodes[nextLevel()];if(c)setTimeout(()=>c.focus({preventScroll:true}),fresh&&!reduce?1400:60)}
function closeMap(){if(!mapOn)return;mapOn=false;document.body.classList.remove('onMap');$('map').setAttribute('aria-hidden','true');kick()}
function startLevel(L){if(!LEVELS[L-1]||L>LV.max+1||sliding)return;audioInit();closeMap();
  // the level you left halfway is still there, as you left it
  if(cur&&cur.mode==='level'&&cur.L===L&&!cur.done){setTab('level');return}
  hideCard();next(cur,'level',L);focusTree()}
// keyboard players land on the new tree once it has slid in
function focusTree(){setTimeout(()=>{const a=document.activeElement;if(cur&&cur.tiles&&(!a||a===document.body||a.closest('#map,#lCard,#card')))(cur.tiles[cur.root]||cur.tiles.find(Boolean)).focus({preventScroll:true})},reduce?50:1300)}
function levelTree(L){const l=LEVELS[L-1],t=buildTree(l.mask,l.seed,'zen');t.mode='level';t.L=L;t.goal=l.par;t.d=l.d;return t}
function levelBanner(L){const K=KIND[epOf(L)%3];$('seasonK').textContent=L;$('seasonN').textContent=`${K.n} garden`;const e=$('season');e.classList.add('show');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('show'),2400)}
// a solved level: saved here at once (guests and the preview keep it in this browser), then the server's word replaces it
let lvl=null;
function levelSolved(p){const L=p.L,mv=moves,l=LEVELS[L-1],prev=LV.best[L-1]||0,improved=!prev||mv<prev;
  const gained=improved?lvPoints(l.d,mv,l.par)-(prev?lvPoints(l.d,prev,l.par):0):0;
  lvChanged.add(L);
  if(improved){LV.best[L-1]=mv;for(let i=0;i<L;i++)LV.best[i]=LV.best[i]||0;LV.max=Math.max(LV.max,L);saveLV()}
  lvl={L,moves:mv,par:l.par,stars:starsOf(mv,l.par),gain:gained,improved,first:!prev,best:LV.best[L-1]};
  // the points it earned rise as a toast once the tree has bloomed, the server's word when it has one
  const at=performance.now()+1700,toast=g=>{if(g>0)setTimeout(()=>{if(cur===p)showGain(g,p,p.mv,`Level ${L}`)},Math.max(0,at-performance.now()))};p.mv=mv;
  if(API)p.sent=send('solveLevel',{level:L,taps:p.log},r=>{if(r.saved){setLV(r.levels);live.me=r.me;points=r.me.points}
    lvl={...lvl,moves:r.moves,par:r.par,stars:r.stars,gain:r.gained,improved:r.improved,best:LV.best[L-1]||r.moves};toast(r.gained);if($('lCard').classList.contains('show'))showLevelCard(true)});
  else{points+=gained;toast(gained)}
  setTimeout(()=>{if(cur===p&&!mapOn)showLevelCard()},1700)}
function showLevelCard(again){const d=lvl;if(!d)return;
  $('lStars').setAttribute('aria-label',`Level ${d.L}: ${d.stars} of 3 petals`);
  if(!again)$('lStars').innerHTML=[1,2,3].map(k=>`<img src="art/fall1.webp" alt=""${k>d.stars?' class="off"':` class="pop" style="animation-delay:${(.15+k*.22).toFixed(2)}s"`}>`).join('');
  else [...$('lStars').children].forEach((im,k)=>im.classList.toggle('off',k+1>d.stars));
  $('lNext').textContent=d.L<LN?'Next level':'Garden';$('lNext').dataset.to=d.L<LN?d.L+1:0;
  $('tallyN').textContent=petalsTotal();
  if(!again){$('lCard').classList.add('show');$('lCard').setAttribute('aria-hidden','false');setTimeout(()=>$('lNext').focus({preventScroll:true}),700)}}
$('lCard').addEventListener('pointerdown',e=>e.stopPropagation());
$('lNext').addEventListener('click',e=>{e.stopPropagation();const to=+$('lNext').dataset.to;if(to)startLevel(to);else openMap()});
$('tallyN').textContent=petalsTotal();
// draw the map while the player is busy with a tree, so the Garden tab opens at once
const idle=globalThis.requestIdleCallback||(f=>setTimeout(f,1));
setTimeout(()=>idle(()=>{if(!M.N)buildMap()},{timeout:4000}),2500);
/* ---------- start ---------- */
size();addEventListener('resize',()=>{size();layout();if(mapOn)refreshMap([]);else if(M.N)M.dirty=true});
for(let i=0;i<POOL;i++){const p=spawn({},true);p.y=Math.random()*H;PT.push(p)}
PT.sort((a,b)=>a.z-b.z);for(let i=0;i<BOKEH;i++){const p=spawnBokeh({},true);p.y=Math.random()*H;PT.push(p)}
function firstTree(){
  if(document.body.dataset.mode==='daily'){const t=dailyTree();cur=t;layout();setMode('daily');if(daily)setTimeout(()=>window.__hanami.solve(true),400)}
  else{cur=live.zen?zenFromSpec(live.zen):buildTree(SHAPES.crown,20261129);cur.mode='zen';layout();setMode('zen');if(document.body.dataset.mode==='garden')openMap()}}
if(API){let started=false;const go=()=>{if(!started){started=true;firstTree()}};
  API.init().then(r=>{if(r)acceptInit(r);go();if(r)flushOut()});setTimeout(go,2500)}
else firstTree();

requestAnimationFrame(loop);
// streak calendar by month, like Duolingo's: played days carry a sakura, consecutive days are joined by a band
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const dayKey=d=>d.toISOString().slice(0,10);
// sample history (the app server sends the real one): the last `streak` days played, a patchier stretch before
function sampleHistory(today,streak,days,seed){let a=seed|0;const r=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  const set=new Set();for(let i=0;i<days;i++){const d=new Date(today);d.setUTCDate(d.getUTCDate()-i);if(i<streak||r()<.6)set.add(dayKey(d))}return set}
const MCAL_HTML=`<div class="mHead"><button class="mNav mPrev" aria-label="Previous month">‹</button><b class="mTitle" aria-live="polite"></b><span class="mCount"></span><button class="mNav mNext" aria-label="Next month">›</button></div><div class="mDow" aria-hidden="true">${[...'MTWTFSS'].map(c=>`<span>${c}</span>`).join('')}</div><div class="mGrid"></div>`;
const todayUTC=()=>{const n=new Date();return new Date(Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate()))};
let STREAK=93;let HIST=null,HIST_LIVE=false;const hist=()=>HIST||(HIST=API?new Set():sampleHistory(todayUTC(),STREAK,190,7));
function mountCal(root){root.innerHTML=MCAL_HTML;root._view=0;for(const [c,dv] of [['.mPrev',-1],['.mNext',1]])root.querySelector(c).addEventListener('click',e=>{e.stopPropagation();root._view=Math.max(-5,Math.min(0,root._view+dv));drawMonth(root)})}
function drawMonth(root){const played=hist(),today=todayUTC(),q=x=>root.querySelector(x),y=today.getUTCFullYear(),m=today.getUTCMonth()+root._view,first=new Date(Date.UTC(y,m,1)),Y=first.getUTCFullYear(),M=first.getUTCMonth(),
    n=new Date(Date.UTC(Y,M+1,0)).getUTCDate(),lead=(first.getUTCDay()+6)%7,tk=dayKey(today),has=k=>played.has(k);let g='',count=0;
  for(let i=0;i<lead;i++)g+='<span></span>';
  for(let d=1;d<=n;d++){const dt=new Date(Date.UTC(Y,M,d)),k=dayKey(dt),dow=(lead+d-1)%7,fut=k>tk,p=has(k)&&!fut;if(p)count++;
    const prev=new Date(dt);prev.setUTCDate(d-1);const nxt=new Date(dt);nxt.setUTCDate(d+1);
    const l=p&&dow>0&&d>1&&has(dayKey(prev)),r=p&&dow<6&&d<n&&has(dayKey(nxt))&&dayKey(nxt)<=tk;
    g+=`<span class="d${p?' p':''}${l?' l':''}${r?' r':''}${k===tk?' t':''}${fut?' f':''}" aria-label="${MONTHS[M]} ${d}${p?', played':''}"><i>${d}</i></span>`}
  q('.mGrid').innerHTML=g;q('.mTitle').textContent=`${MONTHS[M]} ${Y}`;q('.mCount').textContent=count?`${count} ${count===1?'day':'days'}`:'';
  q('.mNext').disabled=root._view>=0;q('.mPrev').disabled=root._view<=-5}
mountCal($('cCal'));mountCal($('pCal'));

/* ---------- profile & leaderboard ---------- */
const PAL=['#F3BFC4','#E58C9E','#C9A6D6','#B5B9E3','#EAC9D4','#F6C98A','#B8D8C2'];
const LB=(()=>{const A=['quiet','petal','moss','lantern','river','paper','plum','misty','spring','kite','ember','dew','hazel','tidal','amber','willow','cedar','sunny','velvet','lunar'],B=['fox','crane','koi','walker','bloom','grove','moth','owl','pine','sparrow','fern','tea','wren','brook','finch','maple'],R=rng(404);
  const mk=(n,top,dec)=>[...Array(n)].map((_,i)=>{const nm=A[Math.floor(R()*A.length)]+'_'+B[Math.floor(R()*B.length)]+(R()<.4?Math.floor(R()*99):'');return {name:'u/'+nm,pts:Math.round(top*Math.pow(dec,i)/5)*5,trees:Math.round(top*Math.pow(dec,i)/31),col:PAL[i%PAL.length]}});
  return {week:mk(50,6200,.958),all:mk(50,48200,.972)}})();
const ME={week:{rank:37,pts:1940,trees:61},all:{rank:128,pts:12480,trees:412}};
let period='week';
const boardCache={};
function drawLive(r){const row=(o,isMe)=>`<span class="rk${o.rank<=3?' top':''}">${o.rank}</span><span class="ava" data-a="${o.avatar||''}" style="background:${isMe?'var(--beni)':PAL[o.rank%PAL.length]};${isMe?'color:var(--washi)':''}" aria-hidden="true"></span><span class="nm">${esc(o.name)}${isMe?' (you)':''}<small>${o.trees.toLocaleString('en-US')} ${o.trees===1?'tree':'trees'}</small></span><b class="pt">${o.points.toLocaleString('en-US')}</b>`;
  const mine=r.me?r.me.rank:-1;
  $('lbList').innerHTML=r.top.length?r.top.map(o=>`<li${o.rank===mine?' class="me"':''}>${row(o,o.rank===mine)}</li>`).join(''):`<li class="lbEmpty">No gardeners yet ${period==='week'?'this week':''}. Grow a tree and be the first.</li>`;
  const inList=r.me&&r.top.some(o=>o.rank===mine);$('meRow').innerHTML=r.me&&!inList?row(r.me,true):'';$('meRow').hidden=!r.me||inList;
  for(const a of document.querySelectorAll('#pBoard .ava')){const n=a.parentElement.querySelector('.nm').textContent.replace(/^u\//,'');avatar(a,n,a.dataset.a)}
  $('sNote').hidden=true}
const esc=t=>t.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
function drawBoard(){if(API){const c=boardCache[period];if(c&&performance.now()-c.at<30000){drawLive(c.r);return}
    $('lbList').innerHTML='<li class="lbEmpty">Loading the garden…</li>';$('meRow').hidden=true;const want=period;
    API.leaderboard(want).then(r=>{if(!r){$('lbList').innerHTML='<li class="lbEmpty">The leaderboard needs a connection. Your trees are safe.</li>';return}boardCache[want]={r,at:performance.now()};if(period===want)drawLive(r)});return}
  const L=LB[period],me=ME[period],meP=me.pts+(points-12480);
  const row=(r,o,isMe)=>`<span class="rk${r<=3?' top':''}">${r}</span><span class="ava" style="background:${isMe?'var(--beni)':o.col};${isMe?'color:var(--washi)':''}" aria-hidden="true">${o.name[2].toUpperCase()}</span><span class="nm">${o.name}<small>${o.trees} trees</small></span><b class="pt">${o.pts.toLocaleString('en-US')}</b>`;
  $('lbList').innerHTML=L.map((o,i)=>i+1===me.rank?`<li class="me">${row(me.rank,{name:'u/crenguta',trees:me.trees,pts:meP},true)}</li>`:`<li>${row(i+1,o)}</li>`).join('');
  $('meRow').innerHTML=row(me.rank,{name:'u/crenguta (you)',trees:me.trees,pts:meP},true)}
function tab(which){const you=which==='you';$('tYou').setAttribute('aria-selected',String(you));$('tBoard').setAttribute('aria-selected',String(!you));$('pYou').hidden=!you;$('pBoard').hidden=you;if(!you)drawBoard()}
let sheetFrom=null;
let RANK; // the last world rank the server gave, shown until a fresh one arrives
function fillMe(me){$('sStreak').textContent=me.streak.toLocaleString('en-US');$('sTrees').textContent=me.trees.toLocaleString('en-US');$('sPoints').textContent=me.points.toLocaleString('en-US');
  $('sRank').querySelector('b').textContent=RANK?`#${RANK.toLocaleString('en-US')}`:'–';
  $('pName').textContent=me.name?`u/${me.name}`:'Not logged in';
  $('pSince').textContent=me.since?`Gardener since ${MONTHS[+me.since.slice(5,7)-1]} ${me.since.slice(0,4)}`:me.name?'Your first tree is waiting':'Log in to Reddit to keep your streak';
  avatar($('pAva'),me.name,me.avatar)}
function fillProfile(r){const me=r.me;STREAK=me.streak;points=me.points;HIST=new Set(r.days);HIST_LIVE=true;RANK=r.rankAll;fillMe(me);$('pCal')._view=0;drawMonth($('pCal'))}
function avatar(el,name,url){el.textContent=(name||'?')[0].toUpperCase();if(url){const i=new Image();i.alt='';i.onload=()=>{el.textContent='';el.appendChild(i)};i.src=url}}
function openSheet(which='you'){sheetFrom=document.activeElement;
  // on Reddit: what the server last said, at once (never the mock-up's numbers), then the fresh profile
  if(API){fillMe(live.me?{...live.me,streak:STREAK,points}:{streak:STREAK,trees:0,points,name:'…'});API.profile().then(r=>{if(r)fillProfile(r)})}
  else{$('sStreak').textContent=STREAK.toLocaleString('en-US');$('sTrees').textContent=(412+orchard).toLocaleString('en-US');$('sPoints').textContent=points.toLocaleString('en-US')}
  $('pCal')._view=0;drawMonth($('pCal'));tab(which);$('sheet').classList.add('show');$('sheet').setAttribute('aria-hidden','false');setTimeout(()=>$('sClose').focus(),50)}
function closeSheet(){$('sheet').classList.remove('show');$('sheet').setAttribute('aria-hidden','true');sheetFrom&&sheetFrom.focus&&sheetFrom.focus()}
$('me').addEventListener('pointerdown',e=>e.stopPropagation());
$('me').addEventListener('click',e=>{e.stopPropagation();openSheet('you')});
$('sheet').addEventListener('pointerdown',e=>{e.stopPropagation();if(e.target===$('sheet'))closeSheet()});
$('sClose').addEventListener('click',closeSheet);
$('tYou').addEventListener('click',()=>tab('you'));$('tBoard').addEventListener('click',()=>tab('board'));
$('sRank').addEventListener('click',()=>tab('board'));
for(const b of document.querySelectorAll('.period button'))b.addEventListener('click',()=>{period=b.dataset.p;for(const x of document.querySelectorAll('.period button'))x.setAttribute('aria-pressed',String(x===b));drawBoard()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&$('sheet').classList.contains('show'))closeSheet()});
window.__hanami={build:(mask,seed)=>{const t=buildTree(mask,seed,'zen');t.el.remove();return t},kinds:()=>KINDS,gov:()=>({...gov,total:PT.length,active:PT.filter(p=>!p.off).length}),open:w=>openSheet(w),get points(){return points},season:i=>setSeason(i,true),mode:m=>next(cur,m),get cur(){return cur},solve(q){const p=cur;p.quiet=!!q;for(const c of p.cells){p.rot[c]=0;p.turns[c]=Math.ceil(p.turns[c]/4)*4;p.tiles[c].firstChild.style.transform=`rotate(${p.turns[c]*90}deg)`}if(update(p,true)){p.done=true;setTimeout(()=>finish(p),360)}}};
}
