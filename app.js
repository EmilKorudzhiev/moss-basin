(function () {
  "use strict";
  const { World, W, H, TYPES, WEATHER, ACTIONS, DAY, SEASONS, SEASON_DAYS, MAIN_PREY, makeMap } = Eco;
  const { View, portrait, preview } = EcoRender;
  const element = id => document.getElementById(id);
  const world = new World();
  const canvas = element("world");
  const view = new View(canvas, world);
  const tool = {kind:-1};
  const PHASES = {dawn:"Изгрев",day:"Ден",dusk:"Здрач",night:"Нощ"};
  const palette = [];
  const species = [];
  const speedButtons = [...document.querySelectorAll("[data-speed]")];
  const valueFormatter = new Intl.NumberFormat("bg-BG",{maximumFractionDigits:1});
  const clockFormatter = new Intl.NumberFormat("bg-BG",{minimumIntegerDigits:2});
  const pause = element("pause");
  const step = element("step");
  const restartDialog=element("restart-dialog");
  let selected=null, dossierKind=1, selectedGeneration=null, hovered=null, browserKeyboard=false;
  const generationRows=new Map();
  let renderedGenerationKind=null;
  let drag=null, ignoreClick=false, focusChart=false, previewTimer;
  let portraitKind=null, speed=1, paused=false, progress=0, prev=performance.now(), uiAt=0, noticeTimer;
  let seenEvents=null;

  function create(tag, className, text) {
    const node=document.createElement(tag);
    if(className) node.className=className;
    if(text!==undefined) node.textContent=text;
    return node;
  }
  function createPortrait(width,height,kind,scale=1) {
    const art=create("canvas");
    art.width=width;art.height=height;
    art.setAttribute("aria-hidden","true");
    portrait(art,kind,scale);
    return art;
  }
  function clock(hour) {
    const mins=Math.floor(hour*60);
    return clockFormatter.format(Math.floor(mins/60))+":"+clockFormatter.format(mins%60);
  }
  function useTool(kind) {
    tool.kind=kind;
    palette.forEach(btn=>btn.setAttribute("aria-pressed",String(Number(btn.dataset.kind)===kind)));
    element("shelter-tool").setAttribute("aria-pressed",String(kind===-2));
    canvas.style.cursor=kind===-1?"default":"crosshair";
    element("tool-hint").textContent=kind===-1?"Избери организъм на картата, за да го наблюдаваш.":
      kind===-2?"Избери свободна суха клетка за ново укритие.":"Кликни върху сушата, за да поставиш "+TYPES[kind].name.toLowerCase()+".";
    syncMapButtons();
    if(kind>=0){ dossierKind=kind; selected=null; selectedGeneration=null; updateDossier(); }
  }
  function bindPalette() {
    for(let kind=-1;kind<TYPES.length;kind++){
      const label=kind===-1?"Наблюдавай":TYPES[kind].name;
      const button=create("button","tile-button");
      button.type="button";button.dataset.kind=kind;
      button.append(createPortrait(32,28,kind),create("span","",label));
      if(kind>=0) button.setAttribute("aria-keyshortcuts",String(kind+1));
      button.addEventListener("click",()=>useTool(kind));
      element("palette").append(button);
      palette.push(button);
    }
    element("shelter-tool").addEventListener("click",()=>useTool(-2));
  }
  function bindSpecies() {
    TYPES.forEach((spec,kind)=>{
      const button=create("button","species");
      button.type="button";
      const count=create("strong","number","0");
      count.style.color=spec.color;
      button.append(createPortrait(31,26,kind),create("span","",spec.name),count);
      button.addEventListener("click",()=>{
        dossierKind=kind;selected=null;selectedGeneration=null;useTool(-1);updateDossier();
      });
      element("species-list").append(button);
      species.push({button,count});
    });
  }
  function notify(message) {
    const toast=element("toast");
    clearTimeout(noticeTimer);
    toast.textContent=message;
    toast.hidden=false;
    noticeTimer=setTimeout(()=>{toast.hidden=true;},1800);
  }
  function useCell(cell) {
    if(tool.kind===-2) {
      if(world.shelter(cell.x,cell.y)){
        view.rebuild();
        notify("Укритието е поставено.");
      } else notify("Избери свободна суха клетка.");
    } else if(tool.kind>=0) {
      const a=world.spawn(tool.kind,cell.x,cell.y,{manual:true});
      if(a) {
        selected=a.id;
        selectedGeneration=a.generation;
        world.record();
      } else if(world.counts[tool.kind]>=TYPES[tool.kind].cap) notify("Местообитанието е запълнено за този вид.");
      else notify("Избери подходяща свободна клетка.");
    } else {
      const next=world.life.map(a=>({a,d:Math.hypot(a.x-cell.x,a.y-cell.y)}))
        .filter(item=>item.d<=1.5)
        .sort((a,b)=>a.d-b.d || Number(a.a.kind===0)-Number(b.a.kind===0));
      if(next.length) {
        const index=next.findIndex(item=>item.a.id===selected);
        const a=next[(index+1)%next.length].a;
        selected=a.id;dossierKind=a.kind;selectedGeneration=a.generation;
      } else selected=null;
    }
    update();
  }
  function normalizedPoint(e) {
    const box=canvas.getBoundingClientRect();
    return {x:(e.clientX-box.left)/box.width,y:(e.clientY-box.top)/box.height};
  }
  function mapCell(x,y) {
    const point=view.worldPoint(x,y);
    return {x:Math.min(W-1,Math.max(0,Math.floor(point.x*W/canvas.width))),
      y:Math.min(H-1,Math.max(0,Math.floor(point.y*H/canvas.height)))};
  }
  function syncMapButtons() {
    const zoom=view.camera.zoom;
    element("zoom-out").disabled=zoom<=1;
    element("zoom-in").disabled=zoom>=4;
    element("map-reset").textContent=zoom===1?W+"×"+H:valueFormatter.format(zoom)+"×";
    canvas.classList.toggle("is-zoomed",zoom>1);
    canvas.style.cursor=drag?.moved?"grabbing":tool.kind!==-1?"crosshair":zoom>1?"grab":"default";
  }
  function changeZoom(zoom,point={x:.5,y:.5}) {
    view.zoom(zoom,point.x,point.y);
    hovered=null;
    syncMapButtons();
  }
  element("zoom-in").addEventListener("click",()=>changeZoom(view.camera.zoom*1.6));
  element("zoom-out").addEventListener("click",()=>changeZoom(view.camera.zoom/1.6));
  element("map-reset").addEventListener("click",()=>changeZoom(1));
  canvas.addEventListener("wheel",e=>{
    e.preventDefault();
    changeZoom(view.camera.zoom*(e.deltaY<0?1.18:1/1.18),normalizedPoint(e));
  },{passive:false});
  canvas.addEventListener("pointerdown",e=>{
    if(e.button!==0) return;
    ignoreClick=false;
    if(view.camera.zoom===1) return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  });
  canvas.addEventListener("pointermove",e=>{
    browserKeyboard=false;
    const point=normalizedPoint(e);
    hovered=mapCell(point.x,point.y);
    if(drag?.id!==e.pointerId) return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved && Math.hypot(dx,dy)<5) return;
    if(!drag.moved) canvas.setPointerCapture(e.pointerId);
    drag.moved=true;
    const box=canvas.getBoundingClientRect();
    view.pan(-dx*canvas.width/box.width/view.camera.zoom,-dy*canvas.height/box.height/view.camera.zoom);
    drag.x=e.clientX;drag.y=e.clientY;
    hovered=null;
    syncMapButtons();
  });
  function endDrag(e) {
    if(drag?.id!==e.pointerId) return;
    ignoreClick=drag.moved;
    drag=null;
    syncMapButtons();
  }
  canvas.addEventListener("pointerup",endDrag);
  canvas.addEventListener("pointercancel",endDrag);
  canvas.addEventListener("pointerleave",()=>{
    if(!browserKeyboard) hovered=null;
    if(drag&&!drag.moved) drag=null;
  });
  canvas.addEventListener("click",e=>{
    if(ignoreClick){ignoreClick=false;return;}
    const point=normalizedPoint(e);
    useCell(mapCell(point.x,point.y));
  });
  canvas.addEventListener("blur",()=>{if(browserKeyboard) hovered=null;});
  canvas.addEventListener("keydown",e=>{
    if(e.key==="Enter") {
      e.preventDefault();
      useCell(hovered||mapCell(.5,.5));
      return;
    }
    const offset={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!offset) return;
    e.preventDefault();
    browserKeyboard=true;
    const c=hovered||mapCell(.5,.5);
    hovered={x:Math.max(0,Math.min(W-1,c.x+offset[0])),y:Math.max(0,Math.min(H-1,c.y+offset[1]))};
    view.center(hovered);
  });

  function togglePause(value=!paused) {
    paused=value;
    pause.setAttribute("aria-label",paused?"Продължи":"Пауза");
    pause.title=paused?"Продължи (интервал)":"Пауза (интервал)";
    pause.textContent=paused?"▶":"Ⅱ";
    pause.setAttribute("aria-pressed",String(paused));
    if(paused) progress=0;
  }
  pause.addEventListener("click",()=>togglePause());
  step.addEventListener("click",()=>{
    togglePause(true);
    world.advance();
    update();
  });
  speedButtons.forEach(btn=>btn.addEventListener("click",()=>{
    speed=Number(btn.dataset.speed);
    speedButtons.forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));
  }));
  document.addEventListener("keydown",e=>{
    if(restartDialog.open || e.altKey || e.ctrlKey || e.metaKey || e.repeat ||
      e.target.closest("button, input, select, summary")) return;
    if(e.code==="Space"){e.preventDefault();togglePause();}
    if(/^[1-6]$/.test(e.key)) useTool(Number(e.key)-1);
    if(e.key==="Escape") useTool(-1);
  });
  const migrationToggle=element("migration");
  const mapSeedInput=element("map-seed");
  const populationSeedInput=element("population-seed");
  const mapPreview=element("map-preview");
  function paintMapPreview(){
    mapPreview.hidden=!mapSeedInput.validity.valid;
    if(!mapPreview.hidden) preview(mapPreview,makeMap(mapSeedInput.valueAsNumber));
  }
  mapSeedInput.addEventListener("input",()=>{
    clearTimeout(previewTimer);
    previewTimer=setTimeout(paintMapPreview,120);
  });
  document.querySelectorAll("[data-random-seed]").forEach(button=>{
    button.addEventListener("click",()=>{
      const input=element(button.dataset.randomSeed);
      const old=input.valueAsNumber;
      const seed=crypto.getRandomValues(new Uint32Array(1))[0];
      input.value=seed===old?(seed+1)>>>0:seed;
      if(input===mapSeedInput){
        clearTimeout(previewTimer);
        paintMapPreview();
      }
    });
  });
  migrationToggle.addEventListener("change",e=>{world.setMigration(e.target.checked);update();});
  element("weather").addEventListener("change",e=>{world.setWeather(e.target.value);update();});
  element("learning").addEventListener("change",e=>{world.setLearning(e.target.checked);update();});
  element("restart").addEventListener("click",()=>{
    mapSeedInput.value=world.mapSeed;
    populationSeedInput.value=world.populationSeed;
    paintMapPreview();
    restartDialog.showModal();
  });
  element("cancel-restart").addEventListener("click",()=>restartDialog.close());
  element("reset-form").addEventListener("submit",()=>{
    clearTimeout(previewTimer);
    const populate=element("populate").checked;
    world.reset({populationSeed:populationSeedInput.valueAsNumber,mapSeed:mapSeedInput.valueAsNumber,
      populate,migration:populate&&world.migration});
    selected=null;dossierKind=1;selectedGeneration=null;renderedGenerationKind=null;hovered=null;progress=0;
    element("weather").value="auto";
    element("learning").checked=true;
    view.rebuild();
    changeZoom(1);
    useTool(-1);
    update();
  });

  element("chart-focus").addEventListener("click",e=>{
    focusChart=!focusChart;
    e.target.setAttribute("aria-pressed",String(focusChart));
    drawChart();
  });
  function drawChart() {
    const chart=element("population-chart"), ctx=chart.getContext("2d");
    const {width:w,height:h}=chart;
    ctx.clearRect(0,0,w,h);
    const history=world.history;
    const kinds=focusChart?[dossierKind]:TYPES.map((_,kind)=>kind);
    const max=Math.max(6,...history.map(s=>Math.max(...kinds.map(k=>s.counts[k]))));
    const end=history.at(-1).tick;
    const span=Math.max(DAY*2,end-history[0].tick);
    const xAt=tick=>2+(w-4)*(tick-end+span)/span;
    const yAt=qty=>h-9-qty*(h-17)/max;
    history.forEach((sample,i)=>{
      const next=history[i+1];
      if(!next) return;
      ctx.fillStyle=SEASONS[sample.season].tint;
      ctx.fillRect(xAt(sample.tick),7,xAt(next.tick)-xAt(sample.tick)+.15,h-15);
    });
    for(let j=0;j<4;j++){
      const y=8+j*(h-17)/3+.5;
      ctx.strokeStyle="#2a3d43";
      ctx.beginPath();ctx.moveTo(1,y);ctx.lineTo(w-1,y);ctx.stroke();
    }
    for(const kind of kinds){
      ctx.strokeStyle=TYPES[kind].color;ctx.lineWidth=focusChart?2.2:1.55;
      ctx.beginPath();
      history.forEach((sample,i)=>{
        const x=xAt(sample.tick),y=yAt(sample.counts[kind]);
        if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
      });
      ctx.stroke();
      ctx.fillStyle=TYPES[kind].color;
      ctx.fillRect(w-4,yAt(history.at(-1).counts[kind])-1,3,3);
    }
    if(focusChart){
      ctx.font="11px system-ui";
      ctx.fillStyle="#a5b9b9";
      ctx.fillText(String(max),3,13);
    }
  }
  function formatMistake(mistake) {
    return mistake.reason+" · "+ACTIONS[mistake.action]+" · Q "+
      valueFormatter.format(mistake.before)+" → "+valueFormatter.format(mistake.after);
  }
  function updateGenerations(kind) {
    const groups=[...world.generations[kind].values()].reverse();
    const list=element("generations");
    if(renderedGenerationKind!==kind){
      list.replaceChildren();
      generationRows.clear();
      renderedGenerationKind=kind;
    }
    const group=world.generations[kind].get(selectedGeneration)||groups[0];
    element("generation-species").textContent=TYPES[kind].short;
    element("generation-scroll").hidden=!groups.length;
    for(const entry of groups.slice().reverse()){
      const number=entry.generation;
      if(!generationRows.has(number)){
        const row=create("tr");
        const label=create("td");
        const button=create("button","number",String(number));
        button.type="button";
        button.setAttribute("aria-label","Поколение "+number);
        button.addEventListener("click",()=>{
          selectedGeneration=number;
          const representative=world.life.find(a=>a.kind===kind && a.generation===number && a.id===entry.lastMistake?.id)||
            world.life.filter(a=>a.kind===kind && a.generation===number).reduce((best,a)=>!best||a.episodes>best.episodes?a:best,null);
          selected=representative?.id??null;
          updateDossier();
        });
        label.append(button);
        const metrics=Array.from({length:3},()=>create("td","number"));
        row.append(label,...metrics);
        list.prepend(row);
        generationRows.set(number,{button,metrics});
      }
      const {button,metrics}=generationRows.get(number);
      button.setAttribute("aria-pressed",String(group===entry));
      [entry.alive, entry.episodes, entry.mistakes].forEach((value,i)=>{metrics[i].textContent=value;});
    }
    const note=element("generation-note"), mistake=element("generation-mistake");
    if(!group) note.textContent="Постави организъм от този вид, за да започнеш поколение.";
    else if(kind===0) note.textContent="Родени "+group.born+" · колониите се сменят чрез естествено разпространение и пренос на спори.";
    else note.textContent="Родени "+group.born+(group.episodes?" · средна възвръщаемост "+valueFormatter.format(group.meanReturn):" · очаква се първи епизод");
    mistake.hidden=!group?.lastMistake;
    if(group?.lastMistake) mistake.textContent="#"+group.lastMistake.id+" · "+formatMistake(group.lastMistake);
  }
  function updateDossier() {
    const a=world.life.find(item=>item.id===selected);
    const kind=a?.kind??dossierKind, type=TYPES[kind];
    if(portraitKind!==kind){
      portrait(element("portrait"),kind,2);
      portraitKind=kind;
    }
    species.forEach(({button},index)=>button.setAttribute("aria-pressed",String(index===kind)));
    element("dossier-name").textContent=type.name;
    element("dossier-role").textContent=type.role;
    element("dossier-id").textContent=a?"#"+String(a.id).padStart(3,"0"):"Вид "+(kind+1)+" / "+TYPES.length;
    element("dossier-detail").textContent=type.detail;
    element("individual").hidden=!a;
    element("individual-learning").hidden=!a || a.kind===0;
    if(a){
      const energy=Math.max(0,Math.min(100,Math.round(a.energy)));
      element("energy").style.width=energy+"%";
      element("energy").style.background=type.color;
      element("energy-text").textContent=energy+"%";
      const habitat=world.tile(a.x,a.y);
      const nutrition=MAIN_PREY[a.kind]===undefined?"":world.breedingDietMet(a)
        ?" · скорошен лов на основната плячка"
        :" · търси "+TYPES[MAIN_PREY[a.kind]].short.toLowerCase()+" за размножаване";
      element("individual-details").textContent=a.kind===0?"Възраст "+Math.floor(a.age/Eco.DAY)+" дни"+
        (world.enriched(habitat)?" · обогатена почва":" · расте и образува спори"):
        ACTIONS[a.action]+" · хранения "+a.meals+" · потомство "+a.offspring+(a.spores?" · носи спори":"")+nutrition;
      if(a.kind!==0){
        element("lineage").textContent="Поколение "+a.generation+(a.parentId?" · родител #"+a.parentId:" · основател");
        element("personal-experience").textContent=a.episodes
          ?"Собствени епизоди "+a.episodes+" · родителски оценки "+a.inherited
          :"Първо проучване · решения "+Math.min(a.decisions,8)+"/8";
        element("personal-mistake").textContent=a.lastMistake?formatMistake(a.lastMistake):"Отчетени грешки "+a.mistakes;
      }
    }
    updateGenerations(kind);
  }
  function updateJournal() {
    element("journal-summary").textContent=world.births+" нови · "+world.losses+" загуби";
    if(seenEvents===world.events[0]) return;
    seenEvents=world.events[0];
    const list=element("journal");
    list.replaceChildren();
    for(const event of world.events.slice(0,6)){
      const item=create("li");
      if(event.kind>=0) item.style.setProperty("--event-color",TYPES[event.kind].color);
      item.append(create("time","","Ден "+event.day+" · "+clock(event.hour)),create("span","",event.message));
      list.append(item);
    }
    if(!world.events.length) list.append(create("li","","Първи наблюдения"));
  }
  function update() {
    element("clock").textContent="Ден "+world.day+" · "+clock(world.hour);
    element("phase").textContent=PHASES[world.period];
    element("weather-now").textContent=WEATHER[world.weather];
    migrationToggle.checked=world.migration;
    element("migration-state").textContent=world.migration?"Вкл.":"Изкл.";
    element("arrivals").textContent=world.stats.immigrants.reduce((total,n)=>total+n,0);
    element("season").textContent=world.season.name+" · "+world.seasonDay+"/"+SEASON_DAYS;
    element("year").textContent="Година "+world.year;
    element("spore-count").textContent=world.stats.transportedSpores;
    element("bank-count").textContent=world.stats.dormantSpores;
    element("lichen-losses").textContent=world.stats.decay;
    element("recycled").textContent=world.stats.recycled;
    element("enriched-colonies").textContent=world.stats.enrichedColonies;
    element("sun-track").style.transform="translateX("+Math.round(element("sun-track").parentElement.clientWidth*world.phase-2)+"px)";
    const counts=world.counts;
    species.forEach(({count},i)=>{count.textContent=counts[i];});
    element("total").textContent=counts.reduce((sum,c)=>sum+c,0)+" общо";
    element("episodes").textContent=world.episodes;
    updateDossier();
    updateJournal();
    drawChart();
  }
  function heartbeat(now) {
    const elapsed=Math.min(120,now-prev);
    prev=now;
    if(!paused && !restartDialog.open) {
      progress+=elapsed*speed/125;
      while(progress>=1) {
        world.advance();
        progress--;
      }
    }
    if(now-uiAt>150){update();uiAt=now;}
    view.draw(now,paused?1:progress,selected,hovered,tool);
    requestAnimationFrame(heartbeat);
  }
  portrait(element("brand-sprite"),0,2);
  bindPalette();
  bindSpecies();
  useTool(-1);
  togglePause(false);
  seenEvents=Symbol("initial");
  update();
  requestAnimationFrame(heartbeat);
})();
