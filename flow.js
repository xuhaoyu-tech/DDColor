/* DDColor visual trace — deterministic, seekable and driven by first-frame captures. */
(()=>{
  const box=$('network'), host=$('schema'), seek=$('netSeek'), small=matchMedia('(max-width: 760px)');
  const trace=window.DDC_TRACE, duration=30, stops=[0,3.4,9.4,24.7,30], layerTime=1.7;
  const focusAt=[2.92,7.73,14.04,30];
  const hues={blue:'#3277dc',cyan:'#1999af',purple:'#8453d9',pink:'#dc528c',ink:'#77849e',amber:'#dc7435'};
  const {blue,cyan,purple,pink,ink,amber}=hues;
  const mix=(a,b,u)=>a+(b-a)*u, sat=x=>Math.max(0,Math.min(1,x)), part=(x,a,b)=>sat((x-a)/(b-a));
  let sample=labScene, tracked=query, time=motion.matches?15.8:0, speedFactor=1, playing=!motion.matches;
  let visible=false, raf=0, last=0, m=false, latestPhase='', latestCaption='', prevRow='', prevSlot='', lastPct=-1;
  let links={}, elems={}, svg, gridCache={};
  const configs=()=>[
    t('图像编码','Encode'), t('像素解码','Pixels'), t('颜色查询','Queries'), t('融合上色','Fusion')
  ];
  function txt(x,y,text,size=16,style='',anchor='middle'){
    return `<text x="${x}" y="${y}" class="${style}" text-anchor="${anchor}" font-size="${size}">${text}</text>`;
  }
  function wire(id,path,color='blue',dotted=false,tip=true){
    return `<g id="wire-${id}" class="net-wire${dotted?' dotted':''}" style="color:${hues[color]}">
      <path class="base" d="${path}" ${tip?'marker-end="url(#n-arrow-'+color+')"':''}/>
      <path class="traveller" d="${path}" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1"/>
      <g class="net-packet" opacity="0"><circle r="9" opacity=".18"/><circle r="4.4" stroke="#fff" stroke-width="1.4"/></g></g>`;
  }
  function hot(id,aria,content){
    return `<g tabindex="0" class="net-hot" data-hop="${id}" role="button" aria-label="${aria}"><title>${aria}</title>${content}</g>`
  }
  function rect(x,y,w,h,r,fill,stroke='none',cls=''){
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" class="${cls}"/>`;
  }
  function pic(file,x,y,w,h,r,clip,extra=''){
    return `<clipPath id="clip-${clip}">${rect(x,y,w,h,r,'white')}</clipPath><image id="pic-${clip}" href="${framePath(sample,file)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" clip-path="url(#clip-${clip})" ${extra}/>`
  }
  function picture(id,x,y,w,h,isOutput){
    const a=x-w/2,b=y-h/2;
    let over=isOutput?`<clipPath id="netWipe"><rect id="netWipeRect" x="${a}" y="${b}" width="0" height="${h}"/></clipPath>
    <g clip-path="url(#netWipe)">${pic('model',a,b,w,h,10,'result')}</g>
    <path id="netWipeLine" d="M0 ${b+2}v${h-4}" stroke="white" stroke-width="2"/>`:'';
    const label=isOutput?t('上色结果','Colorized'):t('灰度输入','Grayscale');
    return hot(isOutput?'end':0,label,`<g id="net-${id}">${rect(a-4,b-4,w+8,h+8,14,'#fff',isOutput?'#f1accb':'#cdd7e5','tile-outline')}
    ${pic('gray',a,b,w,h,10,id)}${over}
    ${txt(x,y+h/2+(m?22:28),label,m?14.3:17,'title-txt')}</g>`);
  }
  function matrix(id,x,y,n,size,tone,caption,capY,layered=false){
    const h=size/2, s=size/n, gap= n>=10?.82:1.05, c=hues[tone], soft=tone==='purple'?'#e1d4ff':tone==='cyan'?'#bce5ea':'#c4ddfa';
    let cells='';
    for(let i=0;i<n*n;++i){
      const x0=-h+(i%n)*s+gap/2, y0=-h+Math.floor(i/n)*s+gap/2;
      cells+=rect(x0.toFixed(2),y0.toFixed(2),(s-gap).toFixed(2),(s-gap).toFixed(2),Math.max(.5,s*.13).toFixed(2),c,'none','heat-cell')
    }
    let stack=layered?rect(-h+4,-h-10,size+6,size+6,6,soft)+rect(-h+.5,-h-6.5,size+6,size+6,6,soft,'white'):'';
    return `<g id="net-${id}" class="matrix ${tone}" transform="translate(${x},${y})" data-width="${size}">${stack}
     ${rect(-h-3,-h-3,size+6,size+6,6,'white',soft,'tile-outline')}
     <g class="matrix-body">${cells}</g>
     <rect class="matrix-shade" x="${-h}" y="${-h}" width="0" height="${size}" fill="white" opacity=".70"/>
     <line class="matrix-scan" y1="${-h}" y2="${h}" stroke="${c}" stroke-width="2" opacity="0"/>
     ${txt(0,capY-y,caption,m?12.6:14.5,'net-count')}</g>`
  }
  function tokens(id,x,y,w,start){
    const cols=start?10:8,rows=start?10:5, d=w/cols, h=d*rows;
    let cells='';
    for(let i=0;i<rows*cols;i++){
      let a=x-w/2+(i%cols)*d+.65,b=y-h/2+Math.floor(i/cols)*d+.65;
      const c=start?'#9275d5':['#7c69e4','#9c69e9','#c069df','#e96dab','#fc9478'][Math.floor(i/cols)];
      cells+=rect(a.toFixed(2),b.toFixed(2),(d-(m && start ? .85 : 1.3)).toFixed(2),(d-(m && start ? .85 : 1.3)).toFixed(2),1.1,c,'none',start?'net-qcell':'net-embed');
    }
    return `<g id="net-${id}">${rect(x-w/2-3.5,y-h/2-3.5,w+7,h+7,7,'white','#dcd0fb','tile-outline')}${cells}</g>`
  }
  function band(x,y,w,h,name,hue,fill,stroke,tx,ty){
    return rect(x,y,w,h,17,fill,stroke)+`<circle cx="${tx}" cy="${ty-5}" r="4.8" fill="${hue}"/>`+txt(tx+12,ty,name,m?14:16,'title-txt','start');
  }
  function decoderBlockKey(x,y){
    let labels=[t('交叉注意力','Cross-attn'),t('自注意力','Self-attn'),'FFN'];
    return labels.map((a,j)=>`<g id="net-op${j}">${txt(x+j*(m?78:101),y,a,m?11.9:13.5,'net-op')}</g>`+
      (j<2?txt(x+(j+.55)*(m?78:101),y,'→',m?12:15,'net-op-arrow'):'')).join('');
  }
  function maps(x,y,w,h){
    return `<g id="net-maps">${rect(x-w/2+6,y-h/2-8,w,h,6,'#efb5d7','#e990c7')}
      ${rect(x-w/2+3,y-h/2-4,w,h,6,'#b8a4ed','white')}
      ${rect(x-w/2-2,y-h/2-2,w+4,h+4,7,'white','#e6a7d1','tile-outline')}
      ${pic('q'+tracked,x-w/2,y-h/2,w,h,5,'heat')}
      ${txt(x,y+h/2+(m?20:25),t('响应图','Responses'),m?13.2:15,'title-txt')}</g>`;
  }
  function merge(x,y,r){
    return `<g id="net-product"><circle cx="${x}" cy="${y}" r="${r}" class="tile-outline" fill="#fff1f6" stroke="#f4a6c6"/>
      <circle cx="${x}" cy="${y}" r="4.8" fill="${pink}"/>${m?'':rect(x-19,y+r+6,38,22,5,'white')}${txt(x,y+r+(m?19:23),t('点积','Dot'),m?13.5:15,'title-txt')}</g>`;
  }
  function conv(x,y){
    return `<g id="net-conv">${rect(x-21,y-16,42,32,8,'#fff5ed','#fac29e','tile-outline')}
    ${txt(x,y+5,'1×1',15,'title-txt')}${txt(x,y+(m?36:43),'a* b*',m?14:16,'net-count')}</g>`;
  }
  function sceneGraphic(){
    const def=Object.entries(hues).map(([k,c])=>`<marker id="n-arrow-${k}" viewBox="0 0 8 8" refX="7.5" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4 0 8 1.5 4Z" fill="${c}"/></marker>`).join('');
    const header=`<defs>${def}</defs>`;
    const upper=t('像素解码器','Pixel decoder'),lower=t('颜色解码器','Color decoder'), qtext=t('颜色查询','Color queries');
    const xs=m?[92,167,242,319]:[326,433,540,659], yy=m?174:124, cy=m?282:279;
    const sizes=m?[33,39,43,49]:[39,47,56,64], n=[6,8,10,12], caps=['16×16','32×32','64×64','256×256'];
    let topLayer=m?band(20,109,356,116,upper,blue,'#f1f7ff','#d9e9ff',143,131):band(265,44,467,153,upper,blue,'#f1f7ff','#d9e9ff',286,69);
    topLayer+=txt(m?360:710,m?131:69,'PixelShuffle ↑',m?12:14,'net-blue','end');
    const lowerBand=m?band(20,237,356,137,lower,purple,'#f7f4ff','#e7dcfe',37,360):band(265,226,467,157,lower,purple,'#f7f4ff','#e7dcfe',286,367);
    let wires='',cards='',sum='';
    for(let j=0;j<4;j++){
      const x=xs[j];
      cards+=hot('p'+j,t('像素特征 ','Pixel features ')+caps[j],matrix('p'+j,x,yy,n[j],sizes[j],j===3?'cyan':'blue',caps[j],m?215:179,true));
      if(j<3){
        const d=m?39:49;
        const toTop=xs[j+1]-sizes[j+1]/2-7;
        const toLower=xs[j+1]-(j===2?(m?30:39):d/2+8);
        wires+=wire('p'+(j+1),`M${x+sizes[j]/2+11} ${yy}H${toTop}`);
        wires+=wire('v'+j,`M${x} ${m?221:192}V${cy-d/2-7}`,'cyan',true);
        wires+=wire('c'+(j+1),`M${x+d/2+7} ${cy}H${toLower}`,'purple');
        cards+=hot('c'+j,t('查看颜色解码层 ','Inspect the color block at ')+caps[j],matrix('c'+j,x,cy,8,d,'purple',t('第 ','Layer ')+(j+1)+t(' 层',''),m?320:323));
      }
    }
    cards+=hot('q',qtext,tokens('queries',m?41:205,cy,m?24:54,true)+txt(m?41:205,m?314:329,m?'Q':qtext,m?13:15.5,'title-txt')+
      txt(m?41:205,m?329:349,m?'×100':'100 × 256',m?11.8:13.5,'net-count'));
    cards+=hot('ec',t('颜色嵌入','Color embeddings'),tokens('embed',xs[3],cy,m?47:61,false)+
      txt(xs[3],m?316:318,t('颜色嵌入','Embeddings'),m?13.2:14.5,'title-txt')+txt(xs[3],m?332:337,'100 × 256',m?12:13,'net-count'));
    if(!m){
      wires+=wire('l','M78 139V37Q78 18 97 18H1021Q1040 18 1040 37V139','ink',true)+
       wire('in','M147 194H153Q163 194 163 184V138Q163 124 173 124','ink')+
       wire('p0','M240 124H300')+
       wire('c0','M239 279H294','purple')+
       wire('loop','M573 279H589Q600 279 600 290V324Q600 340 584 340H307Q287 340 287 321V293Q287 279 295 279','purple',true)+
       wire('pixel','M703 124H755Q773 124 773 142V171','cyan')+
       wire('color','M699 279H755Q773 279 773 261V216','purple')+
       wire('dot','M793 194H810','pink')+wire('response','M875 194H901','pink')+wire('ab','M950 194H970','amber');
      cards+=picture('input',78,194,124,94,false)+hot(0,t('提取特征','Extract features'),matrix('enc',205,124,8,48,'blue','8×8',193,true)+txt(205,173,'ConvNeXt',15.5,'title-txt'));
      cards+=rect(476,4,168,29,12,'white')+txt(560,23,t('保留明度 L*','Retain lightness L*'),14.5,'net-light');
      sum+=hot('merge',t('逐像素点积','Per-pixel dot product'),merge(773,194,18)+maps(840,194,49,49))+hot('conv',t('预测色度','Predict chroma'),conv(927,194))+picture('output',1040,194,124,94,true);
    } else {
      wires+=wire('l','M25 46H17Q7 46 7 56V425Q7 437 18 437H27','ink',true)+
       wire('in','M135 46H213','ink')+wire('p0','M266 46H313Q325 46 325 58V91Q325 103 313 103H110Q92 103 92 121V147')+
       wire('c0','M58 282H69','purple')+
       wire('loop','M268 282Q279 282 279 294V325Q279 337 266 337H81Q68 337 68 325V295Q68 282 69 282','purple',true)+
       wire('pixel','M354 174H381Q392 174 392 186V417Q392 437 372 437H357','cyan')+
       wire('color','M347 282H354Q364 282 364 293V375Q364 390 348 390H347Q338 390 338 399V417','purple')+
       wire('dot','M320 437H287','pink')+wire('response','M224 437H202','pink')+wire('ab','M152 437H132','amber');
      cards+=picture('input',78,46,98,62,false)+hot(0,t('提取特征','Extract features'),matrix('enc',239,46,8,38,'blue','',92,true)+txt(239,88,'ConvNeXt · 8×8',13,'title-txt'));
      cards+=rect(4,166,10,101,4,'white')+`<g transform="translate(12 216) rotate(-90)">${txt(0,0,t('保留 L*','Keep L*'),12,'net-light')}</g>`;
      sum+=hot('merge',t('逐像素点积','Per-pixel dot product'),merge(338,437,16)+maps(252,437,47,44))+hot('conv',t('预测色度','Predict chroma'),conv(177,437))+picture('output',78,437,96,61,true);
    }
    return `<svg class="net-vector" viewBox="0 0 ${m?'400 499':'1120 398'}" role="group" aria-label="${t('DDColor 双解码器计算流程','DDColor dual decoder data flow')}">${header}${topLayer}${lowerBand}${wires}${cards}${sum}${decoderBlockKey(m?184:459,m?360:367)}<text id="netLap" x="${m?319:659}" y="${m?254:247}" text-anchor="middle" font-size="${m?12.6:14}" class="net-violet"></text></svg>`;
  }

  const set=(el,key,v)=>el.setAttribute(key,String(v));
  function makeDiagram(){
    m=small.matches;host.innerHTML=sceneGraphic();
    svg=host.firstElementChild;
    elems={};links={};gridCache={};
    for(const g of svg.querySelectorAll('[id^="net-"]'))elems[g.id.slice(4)]=g;
    for(const g of svg.querySelectorAll('g.net-wire')){
      const line=g.querySelector('.traveller');
      links[g.id.slice(5)]={g,line,dot:g.querySelector('.net-packet'),length:line.getTotalLength(),last:null};
    }
    for(const g of svg.querySelectorAll('.matrix')){
      const id=g.id.slice(4);
      gridCache[id]={g,width:Number(g.dataset.width),cells:[...g.querySelectorAll('.heat-cell')],shade:g.querySelector('.matrix-shade'),line:g.querySelector('.matrix-scan'),text:g.querySelector('text')};
    }
    const d=trace[clips[sample][0]];
    ['enc','p0','p1','p2','p3'].forEach((key,i)=>setMap(key,d.features[i]));
    svg.querySelectorAll('.net-qcell').forEach((c,i)=>{
      set(c,'opacity',i===d.q[tracked]?1:.43);
      if(i===d.q[tracked]){set(c,'fill','#491abd');set(c,'stroke','#5829dc');set(c,'stroke-width',1.2)}
    });
    const chroma=$('pic-heat');
    set(chroma,'href',framePath(sample,'q'+tracked));
    latestPhase=latestCaption=prevRow=prevSlot='';lastPct=-1;
    update();
  }
  function setMap(id,hex){
    const ref=gridCache[id];
    if(ref.current===hex)return;
    ref.current=hex;
    ref.cells.forEach((cell,i)=>{
      const v=parseInt(hex.slice(i*2,i*2+2),16)/255;
      set(cell,'fill-opacity',(.065+.925*v).toFixed(3))
    });
  }
  function motionAlong(key,p){
    const v=links[key], r=sat(p);
    if(v.last===r)return;
    v.last=r;
    const go=r>0&&r<1;
    v.g.classList.toggle('lit',go);
    v.g.classList.toggle('ran',p>=1);
    set(v.line,'stroke-dashoffset',(1-r).toFixed(4));
    set(v.dot,'opacity',go?1:0);
    if(!go)return;
    const point=v.line.getPointAtLength(v.length*r);
    set(v.dot,'transform',`translate(${point.x.toFixed(2)},${point.y.toFixed(2)})`);
  }
  function stripe(id,v,focus=false){
    const item=gridCache[id],p=sat(v),live=p>0&&p<1;
    if(item.progress===p&&item.focus===focus)return;
    item.progress=p;item.focus=focus;
    const x=item.width*(p-.5);
    set(item.shade,'x',x);set(item.shade,'width',item.width*(1-p));
    set(item.line,'x1',x);set(item.line,'x2',x);set(item.line,'opacity',live?1:0);
    item.g.classList.toggle('lit',live||focus);
  }
  function light(id,state){elems[id].classList.toggle('lit',!!state)}
  function writeStatus(phase,index,scale,round){
    const qid=trace[clips[sample][0]].q[tracked], qtext='Q'+qid;
    const cap=phase+'-'+index+'-'+sample+'-'+tracked+'-'+english;
    if(latestCaption===cap)return;
    latestCaption=cap;
    const scaleTxt=['16 × 16','32 × 32','64 × 64','256 × 256'];
    let tag,detail;
    if(phase===0){
      tag=t('提取特征','Encoding');
      detail=t('保留输入明度 L*。ConvNeXt 提取四级特征，最深一层的空间尺寸为 8 × 8。','Keep the lightness L*. ConvNeXt extracts four feature scales, ending at 8 × 8.');
    }else if(phase===1){
      tag=scaleTxt[index];
      detail=index===3?t('最后一次上采样恢复到输入分辨率，每个位置得到一个 256 维的特征向量。','The last upsampling restores a 256-dimensional feature at each input position.'):
        t('PixelShuffle 放大特征图，结合编码器的同尺度细节。这一级特征还会送入下方的颜色解码器。','PixelShuffle upsamples the features and a skip connection adds detail. This scale also feeds the color decoder.');
    }else if(phase===2){
      tag=t('第 '+(index+1)+' / 9 层','Layer '+(index+1)+' / 9');
      detail=t(`${qtext} 正在读取 ${scaleTxt[scale]} 特征。紫色越深，查询在这个位置分配的注意力越多。`,`${qtext} reads ${scaleTxt[scale]} features. Darker purple cells have more attention within this map.`)
    }else if(index===0){
      tag=t('点积','Dot product');
      detail=t('100 个颜色嵌入分别与各像素的特征做点积，得到 100 张响应图。叠图显示了 '+qtext+' 的响应。','Each color embedding is dotted with every pixel feature, producing 100 maps. The stack shows '+qtext+'.');
    }else if(index===1){
      tag=t('色度预测','Predict chroma');
      detail=t('把响应图和归一化的灰度输入拼接，再用 1 × 1 卷积预测 a* 与 b* 两个色度通道。','A 1 × 1 convolution combines the response maps and the normalized grayscale input to predict a* and b*.');
    }else{
      tag=t('合成输出','Recombine');
      detail=t('将预测的 a*、b* 调整回原始尺寸，再与保留的明度 L* 合成彩色画面。','Resize the predicted chroma channels and combine them with original lightness to form the color image.');
    }
    $('netTag').textContent=tag;$('netNote').textContent=detail;
    $('netLayers').querySelectorAll('button').forEach((b,i)=>{
      pressed(b,phase===2&&index===i);
      b.classList.toggle('seen',phase>2||(phase===2&&index>i));
    });
    labelPress('stepsFlow',phase);
    set(seek,'aria-valuetext',configs()[phase]+' · '+tag);
  }
  function update(){
    if(!svg)return;
    const p=time/duration, phase=time<stops[1]?0:time<stops[2]?1:time<stops[3]?2:3;
    const pix=(time-stops[1])/1.5, pixStage=Math.max(0,Math.min(3,Math.floor(pix)));
    const cdb=(time-stops[2])/layerTime, layer=Math.max(0,Math.min(8,Math.floor(cdb+1e-8)));
    const lap=Math.floor(layer/3),position=layer%3,within=sat(cdb-layer);
    const state=phase===3?(time<26.1?0:time<27.55?1:2):phase===2?layer:phase===1?pixStage:0;
    if(latestPhase!==phase){
      latestPhase=phase;box.dataset.phase=phase;
      svg.querySelectorAll('.net-hot').forEach(el=>el.classList.remove('chosen'));
    }
    writeStatus(phase,state,position,lap);
    if(prevRow!==lap){
      prevRow=lap;
      const d=trace[clips[sample][0]];
      [0,1,2].forEach(i=>{
        const idx=lap*3+i;
        setMap('c'+i,d.cross[idx][tracked]);
        const lab=t('第 '+(idx+1)+' 层','Layer '+(idx+1));
        gridCache['c'+i].text.textContent=lab;
        set(gridCache['c'+i].g.parentNode,'aria-label',lab);
        gridCache['c'+i].g.parentNode.querySelector('title').textContent=lab;
      });
      $('netLap').textContent=t('第 '+(lap+1)+' / 3 轮','Pass '+(lap+1)+' / 3');
    }
    light('input',phase===0);light('queries',phase===2);light('embed',phase===2&&layer===8&&within>.7||phase===3&&state===0);
    light('product',phase===3&&state===0);light('maps',phase===3&&state<=1);light('conv',phase===3&&state===1);light('output',phase===3&&state===2);
    const segment=phase===2?(within<.58?0:within<.8?1:2):-1;
    if(prevSlot!==segment){prevSlot=segment;[0,1,2].forEach(i=>light('op'+i,i===segment))}
    const go=(name,a,b)=>motionAlong(name,part(time,a,b));
    go('in',.45,1.62);
    stripe('enc',part(time,1.48,3.15),phase===0&&time>1.4);
    go('l',26.8,28.35);
    for(let i=0;i<4;i++){
      const off=pix-i;
      motionAlong('p'+i,part(off,0,.37));
      stripe('p'+i,part(off,.32,.98),(phase===1&&pixStage===i)||(phase===2&&position===i));
    }
    go('c0',9.22,9.95);
    for(let n=0;n<3;n++){
      const off=(cdb-lap*3)-n;
      motionAlong('v'+n,part(off,0,.49));
      stripe('c'+n,part(off,.26,.77),phase===2&&position===n);
      motionAlong('c'+(n+1),n===2&&lap<2?0:part(off,.7,1.04));
    }
    const recentLoop=cdb>5?cdb-6:cdb-3;
    motionAlong('loop',recentLoop>0.23?0:part(recentLoop,-.32,.20));
    go('pixel',24.42,25.46);go('color',24.76,25.46);go('dot',25.46,26.19);
    go('response',26.22,27);go('ab',27.01,28.31);
    const wipe=phase<3?1:part(time,27.6,29.05),cut=m?96:124;
    set($('netWipeRect'),'width',cut*wipe);set($('netWipeLine'),'transform','translate('+((m?30:978)+cut*wipe)+' 0)');
    set($('netWipeLine'),'opacity',wipe>0&&wipe<1?1:0);
    elems.output.style.opacity=phase===3?1:.87;
    elems.maps.style.opacity=phase===3?1:.64;
    const pct=Math.round(p*100);
    if(lastPct!==pct){$('netPercent').textContent=pct+'%';lastPct=pct}
    seek.value=Math.round(time*100);
    seek.style.setProperty('--filled',(p*100).toFixed(3)+'%');
  }

  function tick(now){
    if(!playing||!visible||document.hidden){last=0;return}
    const delta=last?Math.min(.15,(now-last)/1000):0;
    last=now;
    time+=delta*speedFactor;
    if(time>duration)time%=duration;
    update();raf=requestAnimationFrame(tick);
  }
  function scheduler(){
    cancelAnimationFrame(raf);last=0;
    if(playing&&visible&&!document.hidden)raf=requestAnimationFrame(tick);
    icon($('netPlay'),playing?'pause':'play');
    if(playing)title($('netPlay'),'暂停计算流程','Pause animation');
    else title($('netPlay'),'播放计算流程','Play animation');
  }
  function moveTo(x,run=false){
    playing=run;time=Math.max(0,Math.min(duration,x));update();scheduler()
  }
  function showLayer(i){moveTo(stops[2]+(i+.88)*layerTime)}
  function setQuery(i){
    tracked=i;labelPress('netQueries',tracked);
    makeDiagram();
  }
  function setScene(i){
    sample=i;
    $('netScene').value=sample;
    const q=trace[clips[sample][0]].q;
    $('netQueries').innerHTML=q.map((v,i)=>`<button data-trace="${i}" aria-pressed="${i===tracked}">Q${v}</button>`).join('');
    makeDiagram();
  }
  function refreshLanguage(){
    title($('netReplay'),'从头播放','Replay from start');
    title($('netRate'),'切换动画速度','Change animation speed');
    set($('stepsFlow'),'aria-label',t('计算步骤','Computational stages'));
    set($('netLayers'),'aria-label',t('选择颜色解码层','Color decoder layer'));
    set($('netQueries'),'aria-label',t('跟踪颜色查询','Track a color query'));
    $('netScene').innerHTML=clips.map((_,i)=>`<option value="${i}">${sceneName(i)}</option>`).join('');
    $('stepsFlow').innerHTML=configs().map((name,i)=>`<button data-phase="${i}"><b>0${i+1}</b>${name}</button>`).join('');
    $('netLayers').innerHTML=Array.from({length:9},(_,j)=>{
      const name=t('颜色解码器第 '+(j+1)+' 层','Color decoder layer '+(j+1));
      return `<button data-layer="${j}" aria-label="${name}" title="${name}">${j+1}</button>`
    }).join('');
    setScene(sample);scheduler();
  }
  $('netPlay').onclick=()=>{if(!playing&&time===duration)time=0;playing=!playing;scheduler()};
  $('netReplay').onclick=()=>moveTo(0,true);
  $('netRate').onclick=()=>{
    speedFactor=speedFactor===1?2:speedFactor===2 ? .5 : 1;
    $('netRate').textContent=speedFactor+'×';
  };
  seek.addEventListener('pointerdown',()=>{playing=false;scheduler()});
  seek.oninput=()=>moveTo(+seek.value/100);
  seek.addEventListener('keydown',e=>{
    if(e.key===' '){e.preventDefault();$('netPlay').click()}
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();moveTo(time+(['ArrowUp','ArrowRight'].includes(e.key)?1:-1)*(e.shiftKey?1.7:.3));
    }
  });
  $('stepsFlow').onclick=e=>{const b=e.target.closest('button');if(b)moveTo(focusAt[+b.dataset.phase])};
  $('netLayers').onclick=e=>{const b=e.target.closest('button');if(b)showLayer(+b.dataset.layer)};
  $('netScene').onchange=e=>{choose(+e.target.value);if(!playing)update()};
  $('netQueries').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    query=+b.dataset.trace;setQuery(query);
    if(labScene===sample&&step===2)renderMethod(false);
    if(time<stops[2]||time>=stops[3])showLayer(0);
    else if(!playing)update();
  };
  function onNode(e){
    const node=e.target.closest('[data-hop]');if(!node)return;
    const id=node.dataset.hop;
    if(id.startsWith('p'))moveTo(stops[1]+1.5*(Number(id.slice(1))+.99));
    else if(/^c\d$/.test(id))showLayer(prevRow*3+Number(id.slice(1)));
    else moveTo(({'0':3.19,q:10.89,ec:24.52,merge:25.91,conv:27.21,end:30})[id]);
  }
  host.onclick=onNode;
  host.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onNode(e)}});
  small.addEventListener('change',makeDiagram);
  motion.addEventListener('change',e=>{if(e.matches)moveTo(time)});
  document.addEventListener('visibilitychange',scheduler);
  window.ddFlow={setScene,setQuery,refreshLanguage};
  refreshLanguage();
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;scheduler();
  },{threshold:.05}).observe(box);
})();
