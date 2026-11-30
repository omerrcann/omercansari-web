(function(){
var root=document.documentElement;
var reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Tema */
var tbtn=document.getElementById('theme');
if(tbtn)tbtn.addEventListener('click',function(){
  var n=root.getAttribute('data-theme')==='light'?'dark':'light';
  root.setAttribute('data-theme',n);
  try{localStorage.setItem('ocs-theme',n)}catch(e){}
  drawPixels();
});

/* Menü */
var mbtn=document.getElementById('menuBtn'),menu=document.getElementById('menu');
function setMenu(open){
  mbtn.setAttribute('aria-expanded',open);menu.classList.toggle('open',open);
  [].forEach.call(menu.querySelectorAll('a'),function(a){a.tabIndex=open?0:-1});
}
if(mbtn&&menu){
  setMenu(false);
  mbtn.addEventListener('click',function(){setMenu(mbtn.getAttribute('aria-expanded')!=='true')});
  menu.addEventListener('click',function(e){if(e.target.closest('a'))setMenu(false)});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&mbtn.getAttribute('aria-expanded')==='true'){setMenu(false);mbtn.focus()}});
  document.addEventListener('click',function(e){if(!menu.contains(e.target)&&!mbtn.contains(e.target))setMenu(false)});
}

/* Alt bilgideki piksel doku */
var pix=document.getElementById('pixbg');
function drawPixels(){
  if(!pix)return;
  var w=pix.clientWidth,h=pix.clientHeight,c=22,s=13,out='';
  if(!w||!h)return;
  pix.setAttribute('viewBox','0 0 '+w+' '+h);
  function r(){s=(s*9301+49297)%233280;return s/233280}
  for(var y=0;y<h;y+=c)for(var x=0;x<w;x+=c){
    var d=Math.pow(y/h,1.6)*.55+.04;
    if(r()<d)out+='<rect x="'+x+'" y="'+y+'" width="'+(c-2)+'" height="'+(c-2)+'" opacity="'+(.03+Math.floor(r()*4)*.025).toFixed(3)+'"/>';
  }
  pix.innerHTML='<g fill="'+getComputedStyle(root).getPropertyValue('--ink').trim()+'">'+out+'</g>';
}
drawPixels();
var rt;window.addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(drawPixels,150)});

/* Açılış: isim harf harf yerine oturur; tıklama/tuş ile atlanır */
if(root.classList.contains('intro')){
  var h1=document.querySelector('.hero h1'),done=false,timer;
  var finish=function(){
    if(done)return;done=true;clearInterval(timer);
    if(h1)h1.textContent=h1.getAttribute('data-text');
    root.classList.add('intro-skip');
    window.dispatchEvent(new Event('ocs:intro-skip'));
    ['pointerdown','keydown','wheel','touchstart'].forEach(function(t){window.removeEventListener(t,finish)});
  };
  if(h1){
    var text=h1.textContent,gl='█▓▒░#%01',t0=performance.now(),dur=650;
    h1.setAttribute('data-text',text);h1.setAttribute('aria-label',text);
    timer=setInterval(function(){
      var k=(performance.now()-t0)/dur,out='';
      for(var j=0;j<text.length;j++){var c=text[j];out+=(c===' '||j<text.length*k)?c:gl[Math.floor(Math.random()*gl.length)]}
      h1.textContent=out;
      if(k>=1){clearInterval(timer);h1.textContent=text}
    },40);
  }
  ['pointerdown','keydown','wheel','touchstart'].forEach(function(t){window.addEventListener(t,finish,{passive:true})});
  setTimeout(function(){['pointerdown','keydown','wheel','touchstart'].forEach(function(t){window.removeEventListener(t,finish)})},2200);
}

/* Dönen vurgu kelimesi */
var word=document.getElementById('word'),said=document.getElementById('wordSr');
if(word){
  var list=word.getAttribute('data-words').split(','),i=0,glyph='█▓▒░#%01';
  setInterval(function(){
    i=(i+1)%list.length;var target=list[i];
    if(said)said.textContent=target.toLocaleLowerCase('tr');
    if(reduce){word.textContent=target;return}
    var step=0,steps=10;
    var t=setInterval(function(){
      step++;var out='';
      for(var k=0;k<target.length;k++)out+=k<target.length*step/steps?target[k]:glyph[Math.floor(Math.random()*glyph.length)];
      word.textContent=out;
      if(step>=steps)clearInterval(t);
    },45);
  },2600);
}
})();
