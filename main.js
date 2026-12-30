'use strict';
const $ = id=>document.getElementById(id);
const qs = sel=>Array.from(document.querySelectorAll(sel));
let english = false;
const t=(zh,en)=>english?en:zh;
const motion=matchMedia('(prefers-reduced-motion: reduce)');
function title(el,zh,en) {
  el.title=t(zh,en);
  el.setAttribute('aria-label',el.title);
}
function icon(el,name) {el.querySelector('use').setAttribute('href','#i-'+name)}
function pressed(el,on) {el.setAttribute('aria-pressed', String(on))}
function labelPress(id,value){[...$(id).children].forEach((button,i)=>pressed(button,i===value))}
const clips=[
  ['parrots','林间鹦鹉','Macaws','原片里的鹦鹉以绿色为主，模型却给羽毛配上了红色和蓝色。','The real birds are mostly green. The model colors their feathers red and blue.'],
  ['bloom','风中花瓣','Blossom','叶片的绿色接近原片，粉色花瓣却被染成了橙红和亮黄。','The leaves stay green, but pink petals turn orange and yellow.'],
  ['city','城市列车','City','注意铁轨两侧的屋顶，模型让原本低调的灰褐色变得鲜艳。','Watch the rooftops along the railway. Muted browns become vivid patches of color.'],
  ['balloon','热气球','Balloon','模型猜中了气球的橙色，背光处的颜色却淡了不少。','The balloon is correctly orange, though the backlit side loses much of its color.'],
  ['lake','山间湖泊','Lake','水面和天空都被涂成蓝色，远山与树影则比原片偏冷。','The sky and water turn blue. The distant hills and trees are cooler than in the original.'],
  ['venice','威尼斯之夜','Venice','模型把建筑上的暖光延伸到水面，连月亮也被染成了金色。','Warm light extends from the buildings to the water. Even the moon turns gold.']
];
const sceneName=i=>clips[i][english?2:1];
const framePath=(idx,kind)=>`img/${clips[idx][0]}-${kind}.webp`;
const mediaPath=idx=>`media/${clips[idx][0]}.mp4`;
const silk=$('silk');
const waves=[['#449cfd','#a571f2'],['#ff6296','#ffac52']];
silk.innerHTML='<defs>'+waves.map((w,i)=>`<linearGradient id="wash${i}"><stop stop-color="${w[0]}" stop-opacity=".52"/><stop offset=".45" stop-color="${w[1]}" stop-opacity=".42"/><stop offset="1" stop-color="${w[1]}" stop-opacity="0"/></linearGradient>`).join('')+'</defs>'+
  waves.map((_,i)=>`<g transform="${i?'translate(1440 -5) scale(-1 1)':''}" fill="none" stroke="url(#wash${i})" stroke-width="0.85">`+
  Array.from({length:12},(_,j)=>`<path d="M -50 ${50+13*j+38*i} C 110 ${125+14*j-50*i}, 110 ${340-j*13+12*i}, 455 ${195+j*8}"/>`).join('')+'</g>').join('');
const video=$('source'), canvas=$('canvas'), ctx=canvas.getContext('2d');
const stage=$('stage'), screenArea=$('screen'), slider=$('slider'), seek=$('seek');
let scene=0, mode=0, speed=1, split=40, wanted=!motion.matches, onScreen=true, pendingSeek=false, ready=false;
let filmOpen=false, initial=true, animationId, frameId, sweeping=false;
const film=$('film'),reel=$('reel');
const labelLeft=$('labelLeft'),labelRight=$('labelRight');
function setSplit(val){
  split=Math.max(0,Math.min(100,Number(val)));
  slider.value=String(split);
  stage.style.setProperty('--split',split+'%');
  labelLeft.style.opacity=Number(screenArea.clientWidth*split/100>labelLeft.offsetWidth+20);
  labelRight.style.opacity=Number(screenArea.clientWidth*(100-split)/100>labelRight.offsetWidth+20);
  paint();
}
function paint(){
  if(!ready||video.readyState<2||!video.videoWidth)return;
  const w=canvas.width,h=canvas.height,sw=video.videoWidth,sh=video.videoHeight/3;
  const cut=Math.round(w*split/100);
  // Both sides are cut from the same decoded video frame, so even a seek cannot introduce drift.
  ctx.drawImage(video,0,sh,sw,sh,0,0,w,h);
  if(cut>0) ctx.drawImage(video,0,sh*mode,cut*sw/w,sh,0,0,cut,h);
  canvas.hidden=false;
}
function updateTime(){
  const current=video.currentTime||0;
  if(!pendingSeek)seek.value=current;
  seek.style.setProperty('--time',Math.min(100,100*current/5)+'%');
  $('timer').textContent='0:0'+Math.min(5,Math.floor(current))+' / 0:05';
}
function cancelFrame(){
  if(frameId!==undefined){
    if(video.cancelVideoFrameCallback)video.cancelVideoFrameCallback(frameId);
    else cancelAnimationFrame(frameId);
    frameId=undefined;
  }
}
function nextFrame(){
  cancelFrame();
  paint();updateTime();
  if(!video.paused) frameId=video.requestVideoFrameCallback?video.requestVideoFrameCallback(nextFrame):requestAnimationFrame(nextFrame);
}
function playUI(){
  icon($('play'),video.paused?'play':'pause');
  if(video.paused)title($('play'),'播放','Play');else title($('play'),'暂停','Pause');
}
function ensurePlayback(){
  if(filmOpen||!wanted||!onScreen||pendingSeek||document.hidden){video.pause();return}
  video.muted=true;
  video.play().catch(()=>playUI());
}
function togglePlayback(){
  wanted=video.paused;
  if(wanted)onScreen=true;
  ensurePlayback();
}
function sweep(first=true){
  if(motion.matches) return;
  const begin=performance.now(),from=split;
  cancelAnimationFrame(animationId);sweeping=true;
  const run=now=>{
    const p=Math.min(1,(now-begin)/(first?2200:1250));
    const x=p<.38?from+(first?23:15)*Math.sin(Math.PI/2*p/.38):
      40+(from+(first?23:15)-40)*(.5+.5*Math.cos(Math.PI*(p-.38)/.62));
    setSplit(x);
    if(p<1)animationId=requestAnimationFrame(run);else sweeping=false;
  };
  animationId=requestAnimationFrame(run);
}
function stopSweep(){initial=false;sweeping=false;cancelAnimationFrame(animationId)}
function pairUI(){
  const label=mode===0?t('灰度输入','Grayscale'):t('实拍原色','Original');
  $('posterL').src=framePath(scene,mode===0?'gray':'ref');
  $('posterR').src=framePath(scene,'model');
  $('posterL').alt=label;$('posterR').alt=t('DDColor 模型上色','DDColor prediction');
  labelLeft.textContent=label;
  $('observation').textContent=clips[scene][english?4:3];
  labelPress('pair',mode?1:0);
  labelPress('scenes',scene);
  setSplit(split);
}
function choose(idx,atStart=false){
  stopSweep();
  scene=idx;
  ready=false;canvas.hidden=true;
  $('loadmsg').hidden=true;
  video.pause();cancelFrame();
  video.src=mediaPath(idx);
  video.defaultPlaybackRate=speed;
  video.load();
  video.playbackRate=speed;
  setSplit(mode?49:40);
  pairUI();
  initial=!motion.matches;
  if(!atStart){
    wanted=!motion.matches;
    labScene=idx;$('labscene').value=idx;
    window.ddFlow?.setScene(idx);
    renderMethod(false);
  }
  ensurePlayback();
}
function choosePair(m){
  stopSweep();mode=m;pairUI();
  setSplit(mode?50:40);
}
video.addEventListener('loadeddata',()=>{
  ready=true;paint();updateTime();
  if(initial&&onScreen&&wanted){initial=false;sweep(scene===0)}
});
video.addEventListener('error',()=>{
  $('loadmsg').hidden=false;
  $('loadmsg').textContent=t('视频暂时无法载入。仍可拖动比较首帧，或切换其他场景。','Video unavailable. Drag across the poster frame or choose another scene.');
});
video.addEventListener('play',playUI);
video.addEventListener('playing',()=>{playUI();nextFrame()});
video.addEventListener('pause',()=>{cancelFrame();playUI();paint();updateTime()});
for(const ev of ['timeupdate','seeked','canplay'])video.addEventListener(ev,()=>{updateTime();paint()});
$('play').onclick=togglePlayback;
$('pair').onclick=e=>{const b=e.target.closest('button');if(b)choosePair(+b.dataset.mode)};
$('scenes').onclick=e=>{const b=e.target.closest('button');if(b)choose(+b.dataset.idx)};
let activePointer=null;
function pointerSplit(e){
  const r=slider.getBoundingClientRect();
  setSplit((e.clientX-r.left)/r.width*100);
}
slider.addEventListener('input',()=>{stopSweep();setSplit(slider.value)});
slider.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  stopSweep();e.preventDefault();
  activePointer=e.pointerId;slider.setPointerCapture(e.pointerId);
  screenArea.classList.add('seeking');pointerSplit(e);
});
slider.addEventListener('pointermove',e=>{if(e.pointerId===activePointer)pointerSplit(e)});
slider.addEventListener('lostpointercapture',()=>{activePointer=null;screenArea.classList.remove('seeking')});
slider.addEventListener('keydown',e=>{
  if(e.key===' '){e.preventDefault();togglePlayback()}
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();stopSweep();setSplit(split+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?10:2))}
});
seek.onpointerdown=e=>{pendingSeek=true;seek.setPointerCapture(e.pointerId);video.pause();stopSweep()};
seek.oninput=()=>{if(ready){video.currentTime=Math.min(4.999,Number(seek.value));updateTime()}};
seek.onlostpointercapture=()=>{pendingSeek=false;ensurePlayback()};
$('speed').onclick=()=>{
  speed=({1:.5,.5:.25,.25:1})[speed];
  video.defaultPlaybackRate=speed;video.playbackRate=speed;$('speed').textContent=speed+'×';
};
function fullscreenUI(){
  const on=!!document.fullscreenElement||stage.classList.contains('enlarged');
  icon($('expand'),on?'restore':'expand');
  if(on)title($('expand'),'退出全屏','Exit fullscreen');else title($('expand'),'全屏','Fullscreen');
  setSplit(split);
}
$('expand').onclick=async()=>{
  if(document.fullscreenElement)await document.exitFullscreen();
  else if(stage.classList.contains('enlarged'))stage.classList.remove('enlarged');
  else {try{await stage.requestFullscreen()}catch{stage.classList.add('enlarged')}}
  fullscreenUI();
};
document.addEventListener('fullscreenchange',fullscreenUI);
window.addEventListener('resize',()=>setSplit(split),{passive:true});
document.addEventListener('visibilitychange',ensurePlayback);
new IntersectionObserver(([entry])=>{onScreen=entry.isIntersecting;ensurePlayback()},{rootMargin:'90px'}).observe(stage);
$('showFilm').onclick=()=>{
  filmOpen=true;ensurePlayback();film.showModal();
  reel.currentTime=0;reel.play().catch(()=>{});
};
film.onclose=()=>{filmOpen=false;reel.pause();ensurePlayback()};
$('close').onclick=()=>film.close();
film.onclick=e=>{if(e.target===film)film.close()};

let labScene=0, step=0, query=1, cycling=false, labVisible=false, nextStep, userStopped=motion.matches, started=false;
const lab=$('method'),projection=$('projected').parentElement;
const stageLabels=[['保留明暗','Lightness'],['像素解码','Pixels'],['颜色查询','Queries'],['融合上色','Fusion']];
function renderMethod(animate=true){
  const stages=[
    [t('先把颜色拿走','Keep the lightness'),
     t('把实拍帧转换到 CIELAB 空间，只留下明度 L*，把 a* 和 b* 都置零。ConvNeXt 从这张灰度图提取轮廓、纹理和更大范围的场景信息。','Convert the source frame to CIELAB and set a* and b* to zero. ConvNeXt extracts edges, textures and larger scene features from this lightness-only input.'),
     'RGB → (L*, 0, 0) → ConvNeXt', 'gray', t('灰度输入','Grayscale input'),t('红绿与黄蓝两个方向的颜色信息已移除','Both chromatic axes have been set to zero.')],
    [t('找回每个像素的位置细节','Recover spatial detail'),
     t('像素解码器用 PixelShuffle 逐级放大特征，再通过跳跃连接补回浅层细节。这里显示的是末层特征强度。观察物体轮廓如何与背景分开。','The pixel decoder upsamples with PixelShuffle and recovers details via skip connections. This map shows the magnitude of the final features. Notice where outlines separate from the background.'),
     '8² → 16² → 32² → 64² → 256²', 'pixel', t('像素特征强度','Pixel feature strength'),t('亮处代表通道整体响应较强','Brighter regions have larger feature magnitudes.')],
    [t('让颜色查询读取画面','Let queries read the scene'),
     t('100 个可学习的查询轮流读取三个尺度的特征。每一层先用交叉注意力读取图像，再让查询通过自注意力交换信息。点选下方编号，看看哪些位置响应更强。','A set of 100 learned queries reads features at three scales. Each block uses cross-attention to read the image, then self-attention to share information. Select a query to see its response.'),
     '(1/16 → 1/8 → 1/4) × 3', 'q'+query, 'Query '+MEASURED[clips[labScene][0]].queries[query],t('低响应','Low')+' <i></i> '+t('高响应','High')],
    [t('把颜色放回原来的光影里','Recombine color and light'),
     t('每个颜色嵌入与逐像素特征点积，得到 100 张响应图。把它们和灰度输入拼接，用 1 × 1 卷积预测 a*、b*，再配回原图明度。颜色是模型的推测，明暗细节来自输入。','Each color embedding is multiplied with the pixel features to form 100 response maps. A 1 × 1 convolution on these maps and the input predicts a* and b*. Original lightness supplies the fine detail.'),
     '(L*, â*, b̂*) → RGB', 'model', 'DDColor-Tiny',t('同一帧的模型输出','Model prediction for this frame')]];
  const [name,body,formula,kind,label,legend]=stages[step];
  $('stepTitle').textContent=name;$('stepText').textContent=body;$('formula').textContent=formula;
  $('maplabel').textContent=label;
  $('optical').innerHTML=legend;
  $('baseFrame').src=framePath(labScene,step===0?'ref':'gray');
  $('projected').src=framePath(labScene,kind);$('projected').alt=label;
  projection.classList.remove('anime');
  if(animate){void projection.offsetWidth;projection.classList.add('anime')}
  labelPress('steps',step);
  $('queries').innerHTML=step===2?MEASURED[clips[labScene][0]].queries.map((q,i)=>`<button data-q="${i}" aria-pressed="${i===query}">Q${q}</button>`).join(''):'';
  const marks=[...$('miniPipeline').children];
  marks.forEach((b,i)=>{b.className=i===step?'now':i<step?'used':''});
  $('labscene').value=labScene;
}
function cycleUI(){
  lab.classList.toggle('auto',cycling);
  icon($('cycle'),cycling?'pause':'play');
  if(cycling)title($('cycle'),'暂停动画','Pause animation');else title($('cycle'),'播放方法动画','Play animation');
}
function runCycle(state){
  clearTimeout(nextStep);
  cycling=state;cycleUI();
  if(!state)return;
  nextStep=setTimeout(()=>{
    step=(step+1)%4;
    renderMethod();
    if(step===0){userStopped=true;runCycle(false)}else runCycle(true);
  },5800);
}
function stopCycle(){userStopped=true;runCycle(false)}
$('cycle').onclick=()=>{
  if(cycling){stopCycle();return}
  if(step===3)step=0;
  userStopped=false;renderMethod();runCycle(true);
};
$('steps').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  stopCycle();step=+b.dataset.step;renderMethod();
};
$('queries').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  stopCycle();query=+b.dataset.q;renderMethod();
  window.ddFlow?.setQuery(query);
  $('queries').children[query].focus({preventScroll:true});
};
$('labscene').onchange=e=>{labScene=+e.target.value;renderMethod();window.ddFlow?.setScene(labScene)};
new IntersectionObserver(([entry])=>{
  labVisible=entry.isIntersecting;
  if(labVisible&&!userStopped){
    if(!started){started=true;renderMethod()}
    runCycle(true);
  }else if(!labVisible)runCycle(false);
},{threshold:.28}).observe(document.querySelector('.laboratory'));

let metric=0;
function updateChart(){
  labelPress('metrics',metric);
  $('barA').textContent=metric?t('实拍原片','Original'):t('灰度输入','Grayscale');
  $('finding').textContent=metric?
    t('六段视频上色后，帧间颜色变化都比原片更大。以鹦鹉为例，均值从 1.64 升到 6.60。把播放速度调到 0.25×，能看到相邻帧的羽毛在红蓝之间跳变。','Frame-to-frame changes grew in all six clips. For the birds, the mean rose from 1.64 to 6.60. At 0.25× speed, the plumage visibly shifts between red and blue.'):
    t('六段里，热气球和花朵的平均色差下降了。气球从 18.92 降到 6.43，城市航拍却从 10.07 升到 17.95。色差只回答离原片有多远，一种合理的配色也可能得分较差。','Color error fell for the balloon and the flower. The balloon dropped from 18.92 to 6.43, while the city rose from 10.07 to 17.95. A plausible palette may still differ from the original.');
  $('calc').textContent=metric?
    t('对每组相邻帧，计算同一像素位置在 a*b* 平面上的欧氏距离，再取空间与时间均值。每段 74 对。运动和镜头位移也会改变数值，无法单独归因于闪烁。点击任意行回看该片段。','Mean Euclidean distance in a*b* at the same pixel across 74 consecutive frame pairs per clip. Camera and object motion also affect this metric, so it cannot isolate flicker. Select any row to replay its clip.'):
    t('比较对象为同帧的实拍原片。每个像素取 CIELAB 三通道的欧氏距离 ΔE76，再对全图和 75 帧求平均，数值越小越接近原片。六段样例均为人工挑选，不能代表通用表现。点击任意行回看该片段。','Mean per-pixel CIE76 distance to the original, averaged over 75 frames per clip. Lower means closer. The six clips were hand-picked and do not measure general performance. Select a row to replay the clip.');
  const rows=Array.from($('chart').children);
  clips.forEach(([id],i)=>{
    const m=MEASURED[id], a=metric?m.refStep:m.gray, b=metric?m.modelStep:m.model;
    const row=rows[i];
    row.querySelector('span').textContent=sceneName(i);
    row.setAttribute('aria-label',sceneName(i)+' • '+$('barA').textContent+' '+a.toFixed(2)+' • DDColor '+b.toFixed(2)+' • '+t('回看视频','Replay clip'));
    row.querySelectorAll('i').forEach((bar,j)=>{
      const v=j?b:a;
      bar.style.width=v/(metric?8:28)*100+'%';
      bar.firstElementChild.textContent=v.toFixed(2);
    });
  });
}
$('chart').innerHTML=clips.map(([id],i)=>`<button data-row="${i}" class="chartrow"><img loading="lazy" alt="" src="${framePath(i,'thumb')}"><span></span><div class="bars"><i><small></small></i><i><small></small></i></div></button>`).join('');
$('metrics').onclick=e=>{const b=e.target.closest('button');if(b){metric=+b.dataset.metric;updateChart()}};
$('chart').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  choosePair(2);choose(+b.dataset.row);
  stage.scrollIntoView({block:'center'});slider.focus({preventScroll:true});
};
function ablate(){
  const id=Number($('dec').checked)*2+Number($('loss').checked);
  const [fid,dcf,cn,en]=[
    ['6.04','5.14','关闭两项时，作为比较基准。','Both features off gives the baseline.'],
    ['5.93','2.07','只加入丰富度损失，ΔCF 从 5.14 降至 2.07。','Colorfulness loss alone lowers ΔCF from 5.14 to 2.07.'],
    ['4.01','2.52','只加入颜色解码器，FID 从 6.04 降至 4.01。','The color decoder alone lowers FID from 6.04 to 4.01.'],
    ['3.92','0.05','两项同时启用时，两项指标都达到这四组中的最低值。','With both enabled, FID and ΔCF are the lowest of the four variants.']
  ][id];
  $('fid').textContent=fid;$('dcf').textContent=dcf;$('abNote').textContent=t(cn,en);
}
$('dec').onchange=$('loss').onchange=ablate;

const languageNodes=qs('[data-en]').map(el=>[el,el.textContent]);
function language(){
  document.documentElement.lang=english?'en':'zh-CN';
  document.title=t('DDColor · 双解码器图像上色 | ICCV 2023','DDColor · Image Colorization via Dual Decoders | ICCV 2023');
  $('language').lastElementChild.textContent=t('EN','中文');
  title($('language'),'Switch to English','切换到中文');
  title($('menu'),'导航','Navigation');title($('close'),'关闭','Close');
  title($('slider'),'左右拖动对比画面','Drag to compare');
  title($('speed'),'播放速度','Playback speed');
  title($('seek'),'视频进度','Seek');
  title($('labscene'),'选择方法演示的场景','Select scene');
  $('scenes').setAttribute('aria-label',t('切换场景','Select video'));
  languageNodes.forEach(([el,zh])=>{el.textContent=t(zh,el.dataset.en)});
  $('scenes').innerHTML=clips.map(([id],i)=>`<button data-idx="${i}"><img src="${framePath(i,'thumb')}" width="352" height="198" alt=""><span>${sceneName(i)}</span></button>`).join('');
  $('steps').innerHTML=stageLabels.map((pair,i)=>`<button data-step="${i}"><b>0${i+1}</b>${t(...pair)}</button>`).join('');
  $('labscene').innerHTML=clips.map((_,i)=>`<option value="${i}">${sceneName(i)}</option>`).join('');
  pairUI();playUI();fullscreenUI();cycleUI();renderMethod(false);updateChart();ablate();
  window.ddFlow?.refreshLanguage();
}
$('language').onclick=()=>{english=!english;language()};
function menuToggle(show){
  $('menu').setAttribute('aria-expanded',String(show));
  $('nav').classList.toggle('open',show);icon($('menu'),show?'close':'menu');
}
$('menu').onclick=()=>menuToggle(!$('nav').classList.contains('open'));
document.addEventListener('click',e=>{if(!e.target.closest('#menu'))menuToggle(false)});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){menuToggle(false);stage.classList.remove('enlarged');fullscreenUI()}
});
const anchors=qs('#nav a');
function markSection(){
  let id='#demo';
  for(const a of anchors){
    const node=$(a.hash.slice(1));
    if(node.getBoundingClientRect().top<window.innerHeight*.32)id=a.hash;
  }
  if(scrollY+innerHeight>=document.documentElement.scrollHeight-12)id='#cite';
  for(const a of anchors){
    a.classList.toggle('active',a.hash===id);
    if(a.hash===id)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
  }
}
window.addEventListener('scroll',markSection,{passive:true});
$('copy').onclick=async()=>{
  let done=false;
  try{await navigator.clipboard.writeText($('bib').textContent);done=true}
  catch{
    const sel=window.getSelection(),range=document.createRange();
    range.selectNodeContents($('bib'));sel.removeAllRanges();sel.addRange(range);
    try{done=document.execCommand('copy')}catch{}
    if(done)sel.removeAllRanges();
  }
  const el=$('copy').lastElementChild;
  el.textContent=done?t('已复制','Copied'):t('请手动复制','Copy selected text');
  setTimeout(()=>{el.textContent=t('复制 BibTeX','Copy BibTeX')},1900);
};
language();choose(0,true);markSection();
