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
  const unpack=([id,date,rm,nr,title,kind,status,signers,parts,hits,excerpt])=>
    ({id,date,rm,nr,title,kind,status,signers,parts,hits,excerpt});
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
        if(res.ok){const a=await res.json();if(a.version===7&&a.docs?.length)return a;}
      }catch{ /* Try the published snapshot. */ }
    }
    throw Error('Motionerna kunde inte hämtas.');
  }
  const stat=(label,value)=>h('div',h('small',label),h('strong',value));
  const result=r=>fmtNum(r.hits)+' av '+fmtNum(r.total)+' ('+percent(r.hits,r.total)+')';
  function method(r){
    return h('details.ai-method',h('summary','Så räknar vi · testresultat och källor'),
      h('p','V7 granskar stycken med minst 30 ord. Vi försöker ta bort tabeller, rubriker, underskrifter och standardiserade yrkanden. V7 behåller V6:s träffar och väger dessutom samman de två starkaste skilda signalerna i en modell tränad med bland annat Llama och Qwen. En stilflagga gäller hela motionen. Långa motioner har fler chanser att få träff. Även citat och återanvända texter kan ge utslag.'),
      h('p','Modellen hittade '+result(r.ai)+' genererade teststycken. Den flaggade också '+result(r.human)+' människoskrivna teststycken och '+result(r.clean[2021])+' hela motioner från 2021. I det separata provet från 2019 flaggades '+result(r.clean[2019])+' motioner. Det finns inget facit för hur många moderna motioner som fått AI-stöd.'),
      h('p','När ett genererat stycke lades till en äldre motion fick '+result(r.mixed)+' motioner en flagga. I ett separat test med korta utkast på 20 titlar per modell flaggades '+result(r.drafts.llama8.v7)+' bedömbara utkast från Llama 8B, '+result(r.drafts.qwen7.v7)+' från Qwen 7B och '+result(r.drafts.llama3.v7)+' från Llama 3B. Tre utkast var för korta för att bedömas.'),
      h('p','Varje bedömbar motion räknas en gång per undertecknare och en gång per företrätt parti. Partiet hämtas från motionen. Samma motion kan ingå i flera partiers statistik. Välj första namnet för att bara räkna den först registrerade undertecknaren.'),
      h('p','Platser delas vid lika resultat. Utan bedömbara motioner får man ingen placering. Små underlag ger osäkra andelar. Ledamöter och ersättare med kammaruppdrag sedan 2022 visas även utan egna motioner.'),
      h('p','Bygger på ',link('https://doi.org/10.5281/zenodo.20611280','Suvanto m.fl. (2026), Chalmers och Edinburgh Napier University'),', CC BY 4.0, och ',link('https://data.riksdagen.se/dataset/katalog/dataset-dokument.html','riksdagens öppna data'),'. Riksförande har tränat en egen modell. ',link('https://github.com/Attomannen/riksforande/tree/main/scripts/v7','Metod och begränsningar ↗')));
  }
  RF.views.motions=async ctx=>{
    mount(ctx.el,RF.aiNav('motions'),ui.loading('Hämtar motioner och undertecknare…'));
    let data;
    try{data=await load();}catch(e){if(ctx.alive())mount(ctx.el,RF.aiNav('motions'),ui.errorBox(e,ctx.reload));return;}
    if(!ctx.alive())return;
    const docs=data.docs.map(unpack),people=data.people,q=ctx.query;
    const choose=(key,title,options)=>h('select',{'aria-label':title},options.map(([value,name])=>h('option',{value,selected:value===q.get(key)},name)));
    const year=choose('ar','Inlämningsår',[['','Alla år'],...[...new Set(docs.map(x=>x.date.slice(0,4)))].sort().reverse().map(x=>[x,x])]);
    const role=choose('roll','Undertecknare',[['','Alla undertecknare'],['forsta','Bara första namnet']]);
    const sort=choose('sort','Rangordning',[['','Flest flaggade'],['andel','Högst andel']]);
    const mode=choose('visa','Visa resultat',[['','Alla resultat'],['flaggor','Stilflaggor'],['utan','Utan flagga'],['kort','Ej bedömbara']]);
    const input=(key,label)=>h('input',{type:'search',placeholder:label,'aria-label':label,value:q.get(key)||''});
    const mpSearch=input('namn','Sök ledamot'),search=input('q','Sök titel eller motionsnummer');
    const focused=h('div'),stats=h('div.ai-stats'),coverage=h('p.muted'),board=h('div'),members=h('div'),selection=h('div.row'),list=h('div'),count=h('small.muted',{'aria-live':'polite'});
    let group=PARTY_ORDER.includes(q.get('parti'))?q.get('parti'):'';
    let member=Object.hasOwn(people,q.get('iid'))?q.get('iid'):'';
    if(member)group='';
    let period,ranking;
    function sync(){
      const params=new URLSearchParams();
      for(const [key,val] of Object.entries({ar:year.value,roll:role.value,sort:sort.value,namn:mpSearch.value,parti:group,iid:member,visa:mode.value,q:search.value}))if(val)params.set(key,val);
      ctx.setQuery(params);
    }
    const signer=([id,p])=>h('span',link('#/member/'+id,people[id][0]),' ',ui.partyBadge(p));
    function card(d){
      return h('article.card.ai-result',
        h('div.row',h(d.hits?'span.tag.ai-flag':'span.tag',!d.parts?'Ej bedömbar':d.hits?'Stilflagga':'Ingen stilflagga'),
          h('small.muted',d.rm+':'+d.nr+' · '+fmtDate(d.date)+' · '+(d.kind||d.status))),
        h('h3',link('https://data.riksdagen.se/dokument/'+d.id+'.html',d.title||'Motion '+d.nr)),
        d.signers.length?h('div.row','Första namn',signer(d.signers[0])):null,
        d.signers.length>1?h('details.ai-method',h('summary','Övriga undertecknare ('+(d.signers.length-1)+')'),h('div.row',d.signers.slice(1).map(signer))):null,
        d.hits?h('details.ai-method',h('summary','Granska träff · '+d.parts+' analyserade stycken'),h('blockquote.ai-text',d.excerpt),h('small.muted','Utdrag ur det stycke som bidrog mest till flaggan. Kontrollera sammanhanget i originalet.')):null,
        h('div.ai-links',link('https://data.riksdagen.se/dokumentstatus/'+d.id+'.json','Dokumentuppgifter ↗')));
    }
    function drawList(){
      const text=norm(search.value);
      const subset=period.filter(d=>{
        const sig=signed(d,!!role.value);
        if(member&&!sig.some(([id])=>id===member))return false;
        if(group&&!sig.some(([,p])=>p===group))return false;
        if(mode.value&&mode.value!==(!d.parts?'kort':d.hits?'flaggor':'utan'))return false;
        return !text||norm(d.rm+':'+d.nr+' '+d.title).includes(text);
      });
      const who=member?people[member][0]:group?partyInfo(group).name:'';
      const chosen=member?ranking.members.find(r=>r.id===member):ranking.parties.find(r=>r.id===group);
      mount(focused,chosen?h('div.row.motion-focus',h('strong',who),
        chosen.total?fmtNum(chosen.hits)+' av '+fmtNum(chosen.total)+' flaggade · '+percent(chosen.hits,chosen.total):'Saknar underlag',
        h('button.btn.small',{onclick:()=>selection.scrollIntoView({block:'center'})},'Visa motioner ↓'),
        h('button.btn.small',{onclick:()=>{group=member='';drawList();}},'Rensa urval')):null);
      mount(selection,who?h('strong',who):null,member?link('#/member/'+member,'Ledamotens profil →'):null,
        who?h('button.btn.small',{onclick:()=>pick('','')},'Rensa urval'):null);
      mount(count,fmtNum(subset.length)+' motioner');
      if(subset.length)ui.pagedList(list,subset,card,20);
      else mount(list,h('p.card','Inga motioner matchar urvalet.'));
      sync();
    }
    function pick(p,id){
      group=p;member=id;search.value='';mode.value='';
      drawList();
      selection.scrollIntoView({block:'center'});
    }
    function row(r,isParty){
      return h('button.ai-line.motion-row',{type:'button',onclick:()=>pick(isParty?r.id:'',isParty?'':r.id)},
        h('span.muted',r.rank||'–'),
        h('span.row',isParty?ui.partyBadge(r.id):[...r.parties].map(k=>ui.partyBadge(k)),r.name),
        h('span',r.total?[h('strong',fmtNum(r.hits)),' / '+fmtNum(r.total)]:'Saknar underlag'),h('span',percent(r.hits,r.total)));
    }
    function drawMembers(){
      const text=norm(mpSearch.value);
      const filtered=ranking.members.filter(r=>!text||norm(r.name).includes(text));
      if(filtered.length)ui.pagedList(members,filtered,r=>row(r,false),15);
      else mount(members,h('p.muted','Ingen ledamot matchar sökningen.'));
      sync();
    }
    function draw(){
      period=docs.filter(d=>d.date.startsWith(year.value));
      ranking=rank(period,people,!!role.value,!!sort.value);
      const n=period.filter(d=>d.parts).length,hits=period.filter(d=>d.hits).length;
      mount(stats,stat('Bedömbara',fmtNum(n)),stat('Stilflaggor',fmtNum(hits)),stat('Andel flaggade',percent(hits,n)));
      mount(coverage,fmtNum(period.length)+' poster · '+fmtNum(period.length-n)+' utan bedömbar text. '+fmtNum(ranking.members.filter(r=>r.total).length)+' personer har bedömbara motioner i urvalet.');
      mount(board,ranking.parties.map(r=>row(r,true)));
      drawMembers();drawList();
    }
    const header=title=>h('div.ai-line.ai-head',h('span','Plats'),h('span',title),h('span','Flaggor / totalt'),h('span','Andel'));
    for(const el of [year,role,sort])el.addEventListener('change',draw);
    mpSearch.addEventListener('input',drawMembers);
    search.addEventListener('input',RF.debounce(drawList,140));
    mode.addEventListener('change',drawList);
    const memberSection=h('section.card.ai-board',h('div.row',h('h2','Ledamöter'),h('span.spacer'),mpSearch),
      h('p.muted','Även medundertecknare ingår om du väljer alla namn. Vid få motioner kan en enda träff ge hög andel.'),header('Ledamot'),members);
    mount(ctx.el,RF.aiNav('motions'),h('div.page-head',h('div',h('h1','AI-analys av motioner'),
      h('p','Från januari 2022 till '+fmtDate(docs[0].date)+' · experimentell modell V7'))),
      h('div.filters',year,role,sort,
        h('button.btn.small',{onclick:()=>mpSearch.scrollIntoView({block:'center'})},'Ledamöter ↓'),
        h('button.btn.small',{onclick:()=>selection.scrollIntoView({block:'center'})},'Motioner ↓')),focused,
      h('section.card.ai-summary',stats,coverage,
        h('p','En stilflagga visar likhet med genererade exempel. Underskrifter visar vilka som står bakom förslaget. De avslöjar inte vem som skrev texten eller om AI användes.'),
        h('p.muted','Test · '+result(data.report.ai)+' genererade stycken från Chalmers upptäcktes. Av 57 bedömbara Llama- och Qwen-utkast flaggades 14. '+result(data.report.clean[2021])+' äldre motioner fick en falsk flagga.'),method(data.report)),
      h('section.card.ai-board',h('h2','Partier'),h('p.muted','Välj en rad för att granska motionerna. En gemensam motion räknas en gång per parti.'),header('Parti'),board),
      memberSection,
      h('section.section',h('h2','Motioner',count),selection,h('div.filters.motion-filters',search,mode),list));
    draw();
  };
})(window.RF);
