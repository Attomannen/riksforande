/* AI-analys av motioner. En rad per dokument, med partibeteckningar vid inlämning. */
(function(RF) {
  'use strict';
  const {h,mount,ui,fmtNum,fmtDate,norm,PARTY_ORDER,partyInfo}=RF;
  const route='#/ai/motioner';
  const percent=(n,d)=>d?(100*n/d).toLocaleString('sv-SE',{maximumFractionDigits:2})+' %':'–';
  const link=(href,name)=>h('a',{href},name);
  RF.aiNav=active=>h('nav.row.motion-nav',{'aria-label':'Typ av AI-analys'},
    [['props','#/ai','Propositioner'],['motions',route,'Motioner · partier och ledamöter']].map(([key,href,text])=>
      h('a.btn',{href,class:key===active?'primary':'','aria-current':key===active?'page':null},text)));
  const unpack=([id,date,rm,nr,title,kind,status,signers,parts,hits,excerpt,signal])=>
    ({id,date,rm,nr,title,kind,status,signers,parts,hits,excerpt,signal});
  const signed=(d,first)=>first?d.signers.slice(0,1):d.signers;
  function rank(docs,people,first,byRate=false) {
    const row=(id,name)=>({id,name,total:0,hits:0,parties:new Set()});
    const parties=new Map(PARTY_ORDER.map(k=>[k,row(k,partyInfo(k).name)]));
    const members=new Map(Object.entries(people).map(([id,[name]])=>[id,row(id,name)]));
    const add=(r,d)=>{if(d.parts){r.total++;if(d.hits)r.hits++;}};
    for(const d of docs){
      const ids=new Set(),codes=new Set();
      for(const [iid,code] of signed(d,first)){
        if(ids.has(iid))continue;
        ids.add(iid);
        const m=members.get(iid);
        if(m){add(m,d);m.parties.add(code);}
        codes.add(code);
      }
      for(const code of codes)if(parties.has(code))add(parties.get(code),d);
    }
    const value=r=>!r.total?-1:byRate?r.hits/r.total:r.hits;
    function sort(map){
      const a=[...map.values()].sort((x,y)=>value(y)-value(x)||y.total-x.total||x.name.localeCompare(y.name,'sv'));
      a.forEach((r,i)=>r.rank=!r.total?null:i && value(r)===value(a[i-1])?a[i-1].rank:i+1);
      return a;
    }
    return {parties:sort(parties),members:sort(members)};
  }
  RF.motionRanking=rank;
  async function load(){
    const urls=['assets/motions.json'];
    if(['antonbroman.com','www.antonbroman.com','attomannen.github.io'].includes(location.hostname))
      urls.unshift('https://raw.githubusercontent.com/Attomannen/riksforande/main/assets/motions.json');
    for(const url of urls){
      try{
        const res=await fetch(url,{signal:AbortSignal.timeout(15000)});
        if(res.ok){const a=await res.json();if(a.version===8&&a.docs?.length)return a;}
      }catch{ /* Try the published snapshot. */ }
    }
    throw Error('Motionerna kunde inte hämtas.');
  }
  const stat=(label,value)=>h('div',h('small',label),h('strong',value));
  const result=r=>fmtNum(r.hits)+' av '+fmtNum(r.total)+' ('+percent(r.hits,r.total)+')';
  function method(r){
    return h('details.ai-method',h('summary','Så räknar vi · testresultat och källor'),
      h('p','V8 granskar textstycken med minst 30 ord. Vi försöker ta bort rubriker, tabeller, underskrifter och standardiserade yrkanden. Vi granskar varje stycke för sig och alla bedömbara stycken tillsammans. En träff i något av testen ger en stilflagga. Citat och politiska standardfraser kan också ge utslag.'),
      h('p','Träffar i separata test med korta, syntetiska motiveringar. Vi testade också att lägga in det första bedömbara stycket i äldre motioner som både V7 och V8 först lämnade utan flagga. Korta och upprepade texter kan falla bort.'),
      h('ul',Object.entries({llama8:'Llama 3.1 8B',qwen7:'Qwen 2.5 7B',llama3:'Llama 3.2 3B',nemo12:'Mistral NeMo 12B'}).map(([id,name])=>{
        const row=r.drafts[id];
        return h('li',name+' · '+result(row)+' som fristående text. Med ett infogat stycke fick '+row.mixed+' av '+row.total+' motioner en flagga. '+(row.held-row.total)+' av '+row.held+' reserverade utkast utgick.');
      })),
      h('p','Modellen flaggade '+result(r.ai)+' genererade teststycken från Chalmers och '+result(r.mixed)+' äldre motioner där vi lade till ett sådant stycke. Vi vet inte hur ofta den upptäcker mänskligt redigerade AI-texter.'),
      h('p','Falska stilflaggor i äldre motioner utan identiska stycken i träning eller kalibrering.'),
      h('ul',Object.entries(r.clean).map(([year,row])=>h('li',year+' · '+result(row)))),
      h('p','Varje bedömbar motion räknas en gång per undertecknare och en gång per företrätt parti. Partiet hämtas från motionen. Samma motion kan ingå i flera partiers statistik. Välj första namnet för att bara räkna den först registrerade undertecknaren.'),
      h('p','Platser delas vid lika resultat. Utan bedömbara motioner får man ingen placering. Små underlag ger osäkra andelar. Ledamöter och ersättare med kammaruppdrag sedan 2022 visas även utan egna motioner.'),
      h('p','Bygger på ',link('https://doi.org/10.5281/zenodo.20611280','Suvanto m.fl. (2026), Chalmers och Edinburgh Napier University'),', CC BY 4.0, och ',link('https://data.riksdagen.se/dataset/katalog/dataset-dokument.html','riksdagens öppna data'),'. Riksförande har tränat en egen modell. ',link('https://github.com/Attomannen/riksforande/tree/main/scripts/v8','Metod och begränsningar ↗')));
  }
  RF.views.motions=async ctx=>{
    mount(ctx.el,RF.aiNav('motions'),ui.loading('Hämtar motioner och undertecknare…'));
    let data;
    try{data=await load();}catch(e){if(ctx.alive())mount(ctx.el,RF.aiNav('motions'),ui.errorBox(e,ctx.reload));return;}
    if(!ctx.alive())return;
    const docs=data.docs.map(unpack),people=data.people,q=ctx.query;
    const choose=(key,title,options)=>h('select',{'aria-label':title},options.map(([value,name])=>h('option',{value,selected:value===q.get(key)},name)));
    const year=choose('ar','Inlämningsår',[['','Alla år'],...[...new Set(docs.map(x=>x.date.slice(0,4)))].sort().reverse().map(x=>[x,x])]);
    const role=choose('roll','Undertecknare',[['','Alla namn'],['forsta','Första namn']]);
    const sort=choose('sort','Rangordning',[['','Flest flaggor'],['andel','Högst andel']]);
    const mode=choose('visa','Visa resultat',[['','Alla resultat'],['flaggor','Stilflaggor'],['utan','Utan flagga'],['kort','Ej bedömbara']]);
    const input=(key,label)=>h('input',{type:'search',placeholder:label,'aria-label':label,value:q.get(key)||''});
    const mpSearch=input('namn','Sök ledamot'),search=input('q','Sök titel eller motionsnummer');
    const sessions=[...new Set(docs.map(d=>d.rm))].sort().reverse();
    const session=choose('rm','Riksmöte för motioner',[['','Alla riksmöten'],...sessions.map(s=>[s,s])]);
    const kind=choose('typ','Motionstyp',[['','Alla typer'],...[...new Set(docs.map(d=>d.kind).filter(Boolean))].sort().map(k=>[k,k])]);
    const signal=choose('signal','Var finns signalen?',[['','Alla signaler'],['document','Enbart helhet'],['passage','Enbart stycke'],['both','Stycke och helhet']]);
    const party=choose('filter','Filtrera ledamöter på parti',[['','Alla partier'],...PARTY_ORDER.map(k=>[k,partyInfo(k).name])]);
    const stats=h('div.ai-stats'),coverage=h('small.muted'),board=h('div'),selection=h('div'),list=h('div');
    const count=h('small.muted',{'aria-live':'polite'}),tabs=h('div.row'),filters=h('div.mx-tools');
    const details=h('section.mx-details',{'aria-label':'Motionslista',tabindex:'-1'},selection,
      h('div.mx-tools',search,mode,signal),count,list);
    let group=PARTY_ORDER.includes(q.get('parti'))?q.get('parti'):'';
    let member=Object.hasOwn(people,q.get('iid'))?q.get('iid'):'';
    if(member)group='';
    let parties=!!group||(!member&&q.get('vy')==='partier'),period,ranking;
    if(!q.has('visa'))mode.value='flaggor';
    function sync(){
      const params=new URLSearchParams();
      for(const [key,val] of Object.entries({ar:year.value,rm:session.value,typ:kind.value,roll:role.value,sort:sort.value,namn:mpSearch.value,filter:party.value,parti:group,iid:member,vy:parties?'partier':'',signal:signal.value,visa:mode.value||'alla',q:search.value}))if(val)params.set(key,val);
      ctx.setQuery(params);
    }
    const button=(title,fn,active=false)=>h('button.btn.small',{type:'button',class:active?'primary':'',onclick:fn},title);
    const portrait=id=>ui.avatar({name:people[id][0],iid:id});
    function signer([id,p],first=false){
      return h('div.mx-person',first?portrait(id):null,
        h('div',first?h('small.muted','Första namn'):null,
          h('div.row',link('#/member/'+id,people[id][0]),ui.partyBadge(p))),
        button('Visa motioner',()=>{role.value='';party.value='';mpSearch.value='';parties=false;member=id;group='';draw();jump();}));
    }
    function card(d){
      const index=d.signers.findIndex(([id])=>id===member);
      return h('article.card.ai-result',{class:d.hits?'mx-flag':''},
        h('div.row',h(d.hits?'span.tag.ai-flag':'span.tag',!d.parts?'Ej bedömbar':d.hits?({both:'Stilflagga · stycke och helhet',passage:'Stilflagga · stycke',document:'Stilflagga · helhet'})[d.signal]:'Ingen stilflagga'),
          h('small.muted',d.rm+':'+d.nr+' · '+fmtDate(d.date))),
        h('h3',link('https://data.riksdagen.se/dokument/'+d.id+'.html',d.title||'Motion '+d.nr)),
        d.signers.length?signer(d.signers[0],true):h('small.muted','Undertecknare saknas'),
        index>0?h('p.mx-role',people[member][0]+' är medundertecknare.'):null,
        d.signers.length>1?h('details.ai-method',h('summary','Övriga undertecknare ('+(d.signers.length-1)+')'),d.signers.slice(1).map(s=>signer(s))):null,
        d.hits?h('details.ai-method',h('summary','Granska textutdrag'),h('blockquote.ai-text',d.excerpt),h('small.muted',d.signal==='document'?'Flaggan gäller helheten. Utdraget är ett läsexempel och gav ingen egen träff.':'Början av stycket med starkast signal. Läs hela motionen för sammanhang.')):null,
        h('div.ai-links',link('https://data.riksdagen.se/dokument/'+d.id+'.html','Läs motionen ↗'),
          link('https://data.riksdagen.se/dokumentstatus/'+d.id+'.json','Dokumentuppgifter ↗')));
    }
    function drawList(){
      const text=norm(search.value);
      const base=period.filter(d=>!member&&!group||signed(d,!!role.value).some(([id,p])=>member?id===member:p===group));
      const subset=base.filter(d=>{
        if(signal.value&&d.signal!==signal.value)return false;
        if(mode.value&&mode.value!==(!d.parts?'kort':d.hits?'flaggor':'utan'))return false;
        return !text||norm(d.rm+':'+d.nr+' '+d.title).includes(text);
      });
      const chosen=member?ranking.members.find(r=>r.id===member):ranking.parties.find(r=>r.id===group);
      const flagged=base.filter(d=>d.hits);
      const first=flagged.filter(d=>member?d.signers[0][0]===member:d.signers[0][1]===group).length;
      mount(selection,chosen?h('div.card.mx-choice',
        h('div.row',member?portrait(member):ui.partyBadge(group),h('h2',chosen.name),
          h('span.spacer'),button('Rensa urval',()=>pick('','',false))),
        h('p',chosen.total?result(chosen)+' flaggade':'Inga bedömbara motioner'),
        chosen.hits?h('div.mx-split',h('span',{style:{width:(100*first/chosen.hits)+'%'}})):null,
        chosen.hits?h('small',first+' med '+(member?'ledamoten':'partiet')+' som första namn · '+(chosen.hits-first)+' enbart som medundertecknare'):null,
        member?h('div.ai-links',link('#/member/'+member,'Ledamotens profil →')):null):h('h2','Motioner'));
      mount(count,fmtNum(subset.length)+' motioner i listan');
      if(subset.length)ui.pagedList(list,subset,card,10);
      else mount(list,h('div.card',h('p','Inga motioner matchar filtren.'),button('Visa alla i urvalet',()=>{mode.value=signal.value=search.value='';drawList();})));
      sync();
    }
    function jump(){
      details.focus({preventScroll:true});
      details.scrollIntoView({block:'start'});
    }
    function pick(p,id,scroll=true){
      group=p;member=id;search.value='';
      board.querySelectorAll('.mx-row').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.id===(group||member))));
      drawList();
      if(scroll)jump();
    }
    function row(r){
      const selected=r.id===(parties?group:member);
      return h('button.mx-row',{type:'button',dataset:{id:r.id},'aria-pressed':String(selected),onclick:()=>pick(parties?r.id:'',parties?'':r.id)},
        h('span.muted',r.rank||'–'),parties?ui.partyBadge(r.id):portrait(r.id),
        h('span.mx-name',r.name,!parties?h('small.muted',[...r.parties].join(' · ')||'Saknar underlag'):null),
        h('span.mx-value',r.total?[h('strong',fmtNum(r.hits)),' / '+fmtNum(r.total),
          h('small.muted',percent(r.hits,r.total))]:'–'));
    }
    function drawRows(){
      const text=norm(mpSearch.value);
      const rows=parties?ranking.parties:ranking.members.filter(r=>(!party.value||r.parties.has(party.value))&&(!text||norm(r.name).includes(text)));
      if(rows.length)ui.pagedList(board,rows,row,15);
      else mount(board,h('p.muted','Ingen ledamot matchar sökningen.'));
      sync();
    }
    function draw(){
      period=docs.filter(d=>d.date.startsWith(year.value)&&(!session.value||d.rm===session.value)&&(!kind.value||d.kind===kind.value));
      ranking=rank(period,people,!!role.value,!!sort.value);
      const n=period.filter(d=>d.parts).length,hits=period.filter(d=>d.hits).length;
      mount(stats,stat('Bedömbara',fmtNum(n)),stat('Stilflaggor',fmtNum(hits)),stat('Andel flaggade',percent(hits,n)));
      mount(coverage,fmtNum(period.length-n)+' poster utan bedömbar text. Varje motion räknas en gång här.');
      const toggle=showParties=>{parties=showParties;member=group='';draw();};
      mount(tabs,button('Ledamöter',()=>toggle(false),!parties),button('Partier',()=>toggle(true),parties));
      mount(filters,parties?null:[mpSearch,party],sort);
      drawRows();drawList();
    }
    for(const el of [year,session,role,kind,sort])el.addEventListener('change',()=>{
      if(el===year)session.value='';
      if(el===session)year.value='';
      draw();
    });
    mpSearch.addEventListener('input',drawRows);
    party.addEventListener('change',drawRows);
    search.addEventListener('input',RF.debounce(drawList,140));
    mode.addEventListener('change',()=>{signal.value='';drawList();});
    signal.addEventListener('change',()=>{if(signal.value)mode.value='flaggor';drawList();});
    const reset=()=>{
      for(const el of [year,session,role,kind,sort,party,mpSearch,search,signal])el.value='';
      member=group='';mode.value='flaggor';parties=false;draw();
    };
    mount(ctx.el,RF.aiNav('motions'),h('div.page-head',h('div',h('h1','Vem står bakom motionen?'),
      h('p','Från januari 2022 till '+fmtDate(docs[0].date)+' · experimentell modell V8'))),
      h('section.card.ai-summary',stats,coverage,
        h('p','En stilflagga betyder att språket liknar AI-genererade exempel. Första namnet och övriga undertecknare står bakom förslaget. Det går inte att avgöra vem som skrev texten eller om AI användes.'),method(data.report)),
      h('div.filters.motion-filters',session,year,kind,role,button('Nollställ',reset),button('Till motionerna ↓',jump)),
      h('div.mx-grid',h('section.card.mx-ranking',tabs,filters,
        h('small.muted','Plats i hela urvalet · flaggade / bedömbara. Små underlag ger osäkra andelar. Välj en rad för att granska motionerna.'),board),details));
    draw();
  };
})(window.RF);
