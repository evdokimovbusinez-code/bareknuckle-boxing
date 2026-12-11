/* A small-batch kit collection. Every swatch is drawn into the existing garment
   texture once when equipped: no overlay geometry, textures or per-frame passes. */
WCOL.push({id:'ice',c:'#81c6dd',label:'лёд'}, {id:'pine',c:'#124940',label:'хвоя'},
  {id:'plum',c:'#472d65',label:'слива'},{id:'brass',c:'#bc9150',label:'латунь'});
WSORT.push({id:'bell',label:'II гонг'});
const BELL_INKS = { relay:'эстафета', echo:'волны', lattice:'решётка', neon:'импульс', shard:'грани', topo:'рельеф' };
for (const [id,label] of Object.entries(BELL_INKS)) WPAT.push({id,label});
Object.assign(TOP_CUTS,{
  bellBox:{...TOP_CUTS.jersey,hem:96,sl:24,neck:[8.4,6.4,-1.0,1.8],ease:[2.3,2.6],deco:null},
  bellClub:{...TOP_CUTS.bomber,hem:97,cl:2.4,band:5,sl:54,cuff:5,fab:'tricot'},
  bellCrop:{...TOP_CUTS.meshTee,hem:97,sl:13,ease:[1.6,2.0],rib:2.3,fab:'nylon'},
  bellTeam:{...TOP_CUTS.trackJ,hem:90,neck:[8.3,4.2,-1.3,2],sl:34,cuff:3,ease:[1.4,1.3]},
  bellQuilt:{...TOP_CUTS.puffer,hem:94,quilt:5,cl:3.2},
});
Object.assign(PANT_CUTS,{
  bellTrunks:{...PANT_CUTS.trico,hem:54,skin:59,prof:[[50,11.4],[68,12],[86,11.7]]},
  bellJog:{...PANT_CUTS.trackP,hem:19,skin:25,prof:[[12,8.9],[34,9.2],[50,10.4],[68,10.5],[84,11.3]]},
  bellWork:{...PANT_CUTS.bermuda,hem:38,skin:46,prof:[[35,11.9],[65,12.1],[84,11.8]]}
});
Object.assign(HATS,{
  bellWide:{...HATS.panama,brim:7.4,gap:1.15},
  bellNarrow:{...HATS.panama,brim:3.1,gap:0.7},
  bellStrip:{...HATS.headband,vmax:0.24,th:()=>0.42},
  bellTie:{...HATS.bandB,vmax:0.12,th:()=>0.32}
});
{
  const add=(id,cat,label,price,colors,model)=>{ ITEMS['bell'+id]={id:'bell'+id,cat,label,price,colors:colors.split(' '),model,v:4,tags:['street','ring']}; };
  const top=(id,name,price,cut,pat,c2,mark,col)=>add(id,'top',name,price,col,{cut,pat,c2,mark});
  top('Rail','Куртка «Депо»',880,'bellClub','relay','#fa803c','DEPOT','navy black grey');
  top('Volt','Джерси «Ток»',450,'bellBox','neon','#171e30','VOLT','orange ice yellow');
  top('Night','Худи «Ночная смена»',820,'hoodPO','topo','#78dfd1','00:16','black navy plum');
  top('Court','Форма «Двор»',390,'bellCrop','lattice','#ffda91','03','wine navy pine');
  top('Pulse','Рашгард «Пульс»',700,'raglan','echo','#e5f6ff','PULSE','blue plum red');
  top('Glass','Майка «Стекло»',480,'tank','shard','#77f3d6','FRAME','black navy pine');
  top('Atlas','Жилет «Штурвал»',1050,'bellQuilt','topo','#ffbf63','N / S','olive black wine');
  top('Metro','Олимпийка «Экспресс»',790,'bellTeam','relay','#f9b63f','M–6','pine black grey');
  top('Wire','Ветровка «Радио»',980,'wind','neon','#fa4865','FM 03','black ice navy');
  top('Home','Домашняя джерси',410,'bellBox','echo','#efe5c4','82','pine blue wine');
  top('Grain','Поло «Шахта»',520,'polo','lattice','#141824','SHIFT','grey sand ice');
  top('Dust','Свитшот «Бетон»',650,'sweatshirt','shard','#fca35b','BLOCK','navy black grey');
  const pant=(id,name,price,cut,pat,c2,col,belt=0)=>add(id,'bottom',name,price,col,{cut,pat,c2,belt});
  pant('Sash','Трусы «Финал»',870,'bellTrunks','relay','#edc06d','black white wine');
  pant('Rush','Джоггеры «Спринт»',660,'bellJog','neon','#51d7cc','black plum navy');
  pant('Dash','Брюки «Вираж»',750,'trackP','echo','#f3f4ff','navy black red');
  pant('Dock','Бермуды «Порт»',540,'bellWork','topo','#ffca73','pine black olive',1);
  pant('Fence','Велосипедки «Сетка»',350,'bike','lattice','#ffbb51','black navy grey');
  pant('Corner','Трико «Номер 2»',530,'trico','shard','#daefee','red blue plum');
  pant('Stone','Карго «Гранит»',620,'cargoL','shard','#86a8b9','grey black navy',1);
  const shoe=(id,name,price,base,height,pat,c2,col,sole,lace)=>add(id,'shoes',name,price,col,{...ITEMS[base].model,top:height,pat,c2,sole,lace,boot:c2});
  shoe('King','Боксёрки «Корона»',1400,'bootsHi',28,'lattice','#efbb62','black white wine','#282126','#f3d394');
  shoe('Sprint','Боксёрки «Старт»',810,'bootsHi',21,'relay','#fa5040','white pine black','#f0e4da','#f4f6ff');
  shoe('Dawn','Хайтопы «Рассвет»',700,'hiTop',17,'echo','#fb9461','navy plum blue','#f4ebdb','#fed0a2');
  shoe('Pit','Кеды «Бокс»',410,'kedsLo',8,'shard','#305975','ice white sand','#edd9bc','#34374e');
  shoe('Line','Боты «Путеец»',940,'combat',20,'topo','#dca459','brown olive black','#191617','#b39a61');
  const hat=(id,name,price,hat,pat,c2,col)=>add(id,'head',name,price,col,{hat,pat,c2,off:[0.75,0.6]});
  hat('Tape','Повязка «Счёт»',210,'bellStrip','relay','#f4c078','black navy red');
  hat('Ribbon','Лента «Узел»',180,'bellTie','neon','#171721','ice yellow pink');
  hat('Sun','Панама «Полдень»',440,'bellWide','topo','#faf0ce','pine navy wine');
  hat('Ferry','Панама «Паром»',390,'bellNarrow','shard','#343747','sand grey ice');
  hat('Signal','Кепка «Сигнал»',330,'capF','echo','#fff7cb','red blue pine');
  hat('Mist','Бини «Иней»',260,'beanie','lattice','#c5f4ff','navy grey plum');
  add('Lens','eyes','Круглые «Кобальт»',600,'ice white grey',{glass:'bellRound',lensShape:[2.44,2.4,2],tint:[0.12,0.42,0.92,0.72]});
  add('Aero','eyes','Очки «Трасса»',740,'white grey yellow',{glass:'bellSlim',lensShape:[3.03,1.48,4.8],tint:[0.91,0.28,0.07,0.8]});
  add('Dark','eyes','Очки «Ночь»',570,'grey ice brass',{glass:'bellBlock',lensShape:[2.98,2.29,5.4],tint:[0.05,0.07,0.12,0.93]});
}
// Six different repeat units. Draw once per canvas. c2 is the trim thread;
// switch it on near-identical swatches to keep tonal kits from disappearing.
function bellPattern(v,g,w,h,s) {
  if (!Object.prototype.hasOwnProperty.call(BELL_INKS,v.pat)) return false;
  const unit=Math.max(1,Math.round(w/(116*s))), a=w/unit, b=a*0.74;
  const accent=Math.abs(wLum(v.c)-wLum(v.c2))<0.035 ? wInk(v.c) : v.c2;
  g.save();g.strokeStyle=g.fillStyle=accent;g.lineJoin='round';
  for(let y=-b,j=0;y<h+b;y+=b,j++) for(let x=-a;x<w+a;x+=a){
    g.save(); g.translate(x,y);g.scale(a,b);
    const line=(p,d,alpha)=>{g.lineWidth=d;g.globalAlpha=alpha;g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();};
    if(v.pat==='relay'){
      if(j%3===0){line([[0,.15],[.5,.5],[1,.15]],.18,.85);line([[0,.43],[.5,.78],[1,.43]],.035,.9);}
    }else if(v.pat==='lattice'){
      line([[0,.5],[.5,0],[1,.5],[.5,1],[0,.5]],.022,.55);
      line([[.41,.5],[.5,.35],[.59,.5],[.5,.65],[.41,.5]],.036,.84);
    }else if(v.pat==='echo'){
      if(j%2)g.translate(.5,0);for(let k=0;k<4;k++){g.globalAlpha=.35+.14*k;g.lineWidth=.025;g.beginPath();g.arc(.5,.99,.46-.10*k,Math.PI,2*Math.PI);g.stroke();}
    }else if(v.pat==='neon'){
      line([[0,.6],[.22,.6],[.35,.3],[.43,.74],[.54,.02],[.63,.6],[1,.6]],.058,j%3===0?.84:.17);
    }else if(v.pat==='shard'){
      g.globalAlpha=(j%2?.18:.5);g.beginPath();g.moveTo(.03,.92);g.lineTo(.85,.12);g.lineTo(.4,.87);g.fill();
      line([[.43,.9],[.87,.12],[.95,.45]],.04,.6);
    }else{
      for(let k=0;k<5;k++){const u=k*.2+j;g.globalAlpha=k===2?.74:.33;g.lineWidth=k===2?.022:.013;g.beginPath();g.moveTo(0,k*.2);g.bezierCurveTo(.29,Math.sin(u)*.5+.1,.54,k*.22+.35,1,k*.2);g.stroke();}
    }
    g.restore();
  }
  g.restore();return true;
}
// A sewn chest patch and a large stamped back, mapped in centimetres.
function bellBadge(g,v,D,X,Z) {
  for(const back of [false,true]){
    const t=back?1:.40;g.save();g.translate(X(back?.75:.32),Z(back?131:134));g.scale(t*1024/D.circ,t*1024/D.circ);
    g.fillStyle='#10131d';g.fillRect(-12,-6,24,12);g.strokeStyle=v.c2;g.lineWidth=.34;g.strokeRect(-11.6,-5.6,23.2,11.2);
    g.fillStyle='#fff6e4';g.font='900 italic 6px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(v.mark,0,-.65,20);
    g.fillStyle=v.c2;g.fillRect(-8,3,16,.6);g.restore();
  }
}
