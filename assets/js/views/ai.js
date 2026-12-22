/* AI-analys. En proposition räknas högst en gång per jämförelse. */
(function (RF) {
  'use strict';
  const {h, mount, ui, fmtNum, fmtDate, partyInfo, PARTY_ORDER, norm} = RF;
  const docs = 'https://github.com/Attomannen/riksforande/tree/main/scripts/v5';
  const percent = (n, d) => d ? (100*n/d).toLocaleString('sv-SE', {maximumFractionDigits:2})+' %' : '–';
  const eligible = b => typeof b.flagged === 'boolean';
  const flagged = b => b.flagged === true;
  const label = b => !eligible(b) ? 'Otillräcklig text' : flagged(b) ? 'Stilflagga' : 'Ingen stilflagga';
  const badge = b => h(flagged(b) ? 'span.tag.ai-flag' : 'span.tag', label(b));
  const testNote = r => h('p.ai-test','I testet hittades '+r.positive.hits+' av '+r.positive.total+' infogade AI-texter. Även '+r.negative.hits+' av '+r.negative.total+' äldre propositioner flaggades ('+percent(r.negative.hits,r.negative.total)+').');
  const selectRole = (b, role) => {
    const matches = (b.signers || []).filter(p=>p.role===role);
    return matches.length===1 ? matches[0] : null;
  };
  function party(b) {
    const signer = selectRole(b,'Statsråd2');
    if (signer?.unverified) return '?';
    const code = RF.normParty(signer?.party);
    return PARTY_ORDER.includes(code) ? code : '?';
  }
  function ranking(bills) {
    const groups = PARTY_ORDER.map(code=>{
      const rows = bills.filter(b=>eligible(b) && party(b)===code);
      return {code,total:rows.length,hits:rows.filter(flagged).length};
    });
    groups.sort((a,b)=>b.hits-a.hits || b.total-a.total);
    for(const g of groups) g.rank = g.total ? 1+groups.filter(x=>x.hits>g.hits).length : null;
    return groups;
  }
  RF.aiRanking = ranking;
  function person(p) {
    if (!p?.name) return 'Uppgift saknas';
    const code = RF.normParty(p.party);
    return [p.iid && /^\d+$/.test(p.iid) ? h('a',{href:'#/member/'+p.iid},p.name) : p.name,
      PARTY_ORDER.includes(code) ? [' ',ui.partyBadge(code)] : null,
      p.unverified ? ' (ej bekräftad mot originalet)' : null,
      p.registered ? h('small.muted',' · enligt originalet. Registret anger '+p.registered+'.') : null];
  }
  const sources = id => h('div.row.ai-links',
    h('a',{href:'https://data.riksdagen.se/dokument/'+id+'.html'},'Originaltext ↗'),
    h('a',{href:'https://data.riksdagen.se/dokumentstatus/'+id+'.json'},'Riksdagens uppgifter ↗'));
  const limit = 'En stilflagga visar att språket liknar modellens AI-exempel. Den visar varken att AI användes eller vem som skrev texten.';
  function method(r) {
    return h('details.ai-method', h('summary','Så fungerar analysen och partijämförelsen'),
      h('p','Modellen jämför tre intilliggande avsnitt om 60 ord. Den väger in det svagaste avsnittet en extra gång. Det högsta värdet i varje proposition jämförs med en gräns från äldre propositioner. En enstaka avsnittsträff räcker inte. Även bilagor och citerad text kan ge utslag.'),
      h('p','I ett separat test fick '+r.negative.hits+' av '+r.negative.total+' äldre propositioner en stilflagga ('+percent(r.negative.hits,r.negative.total)+'). När genererad text lades in mitt i äldre propositioner hittade modellen rätt avsnitt i '+r.positive.hits+' av '+r.positive.total+' fall ('+percent(r.positive.hits,r.positive.total)+'). Testet gäller simulerade tillägg. Det saknas bekräftat AI-skrivna propositioner i provet.'),
      h('p','Regeringen lämnar propositioner. Vi använder partiet för den som anges som Statsråd2 i riksdagens dokumentuppgifter. Statsråd1 visas som medundertecknare. Namnen anger politiska roller. Texten kan ha skrivits av flera tjänstemän.'),
      h('p','Rangordningen gäller antal flaggade propositioner per parti. Lika antal ger delad plats. Partier i regeringen har fler tillfällen att få träff. Längd, ämne och bilagor påverkar också jämförelsen. Andelen avser bedömbara propositioner med samma partitillhörighet.'),
      h('a',{href:docs},'Modell, data och testresultat ↗'));
  }
  RF.aiPanel = (id,b,r)=>h('div',h('div.row',h('h2','AI-analys · försök'),badge(b)),
    h('p',limit),testNote(r),h('p','Föredragande statsråd · ',person(selectRole(b,'Statsråd2')),h('br'),
      'Första undertecknare · ',person(selectRole(b,'Statsråd1'))),
    h('p.muted',fmtNum(b.covered)+' av '+fmtNum(b.words)+' ord analyserades. '+fmtNum(b.hits)+' av '+fmtNum(b.parts)+' avsnitt över avsnittsgränsen. Dokumentet bedöms separat.'),
    b.examples.map(ex=>h('details.ai-method',h('summary',(flagged(b)?'Visa flaggat textparti':'Visa avsnittsträff')+' från ord '+fmtNum(ex.start+1)),
      h('blockquote.ai-text',ex.text))),
    method(r),sources(id),h('a',{href:'#/ai'},'Jämför alla partier →'));

  RF.views.ai = async ctx=>{
    mount(ctx.el,ui.loading('Hämtar AI-analys…'));
    const data=await RF.loadScores();
    if(!ctx.alive())return;
    if(data?.report?.version!==5){
      mount(ctx.el,RF.aiNav('props'),h('section.card',h('h1','AI-analys'),h('p','Dokumentanalysen kunde inte hämtas.'),h('button.btn',{onclick:ctx.reload},'Försök igen')));
      return;
    }
    const bills=Object.entries(data.bills).map(([id,b])=>({...b,id})).filter(b=>b.submitted>='2023-01-01')
      .sort((a,b)=>b.submitted.localeCompare(a.submitted)||a.id.localeCompare(b.id));
    const q=ctx.query;
    const select=(key,title,options)=>h('select',{'aria-label':title},options.map(([value,text])=>h('option',{value,selected:q.get(key)===value},text)));
    const year=select('rm','Riksmöte',[['','Alla riksmöten'],...Array.from(new Set(bills.map(b=>b.rm)),x=>[x,x])]);
    const filter=select('parti','Parti',[['','Alla partier'],...PARTY_ORDER.map(x=>[x,partyInfo(x).name]),['?','Parti saknas']]);
    const status=select('visa','Dokumentstatus',[['','Alla resultat'],['ja','Stilflagga'],['nej','Ingen stilflagga'],['kort','Otillräcklig text']]);
    const search=h('input',{type:'search',placeholder:'Sök titel, nummer eller statsråd','aria-label':'Sök propositioner och statsråd',value:q.get('q')||''});
    const board=h('section.card.ai-board'), stats=h('div.ai-stats'), results=h('div'), count=h('small.muted',{'aria-live':'polite'});
    const legend=h('p.muted.ai-note');
    const card=b=>h('article.card.ai-result',
      h('div.row',badge(b),h('small.muted','Prop. '+b.rm+':'+b.nr+' · '+fmtDate(b.submitted))),
      h('h3',h('a',{href:'#/prop/'+b.id},b.title)),
      h('div','Föredragande · ',person(selectRole(b,'Statsråd2'))),
      h('div.muted','Första undertecknare · ',person(selectRole(b,'Statsråd1'))),
      flagged(b)&&b.examples.length ? h('details.ai-method',h('summary','Granska textpartiet'),h('blockquote.ai-text',b.examples[0].text)) : null,
      sources(b.id));
    function drawList(){
      const text=norm(search.value);
      const subset=bills.filter(b=>(!year.value||year.value===b.rm)&&(!filter.value||party(b)===filter.value)&&
        (!status.value||status.value===(!eligible(b)?'kort':flagged(b)?'ja':'nej'))&&
        (!text||norm([b.title,b.rm+':'+b.nr,...(b.signers||[]).map(p=>p.name)].join(' ')).includes(text)));
      mount(count,fmtNum(subset.length)+' propositioner');
      if(subset.length)ui.pagedList(results,subset,card,20);
      else mount(results,h('p.card','Inga propositioner matchar urvalet.'));
      const params=new URLSearchParams();
      for(const [k,v] of [['rm',year],['parti',filter],['visa',status],['q',search]])if(v.value)params.set(k,v.value);
      ctx.setQuery(params);
    }
    function draw(){
      const all=bills.filter(b=>!year.value||b.rm===year.value), rows=all.filter(eligible), hits=rows.filter(flagged).length;
      const groups=ranking(rows),max=Math.max(1,...groups.map(g=>g.hits));
      mount(stats,[['Bedömbara',fmtNum(rows.length)],['Stilflaggor',fmtNum(hits)],['Andel flaggade',percent(hits,rows.length)]]
        .map(([k,v])=>h('div',h('small',k),h('strong',v))));
      mount(board,h('h2','Stilflaggor per parti'),h('p.muted','Grupperat efter föredragande statsråd. Antalet påverkas av hur många propositioner partiet företräder. Skillnaderna kan bero på falska träffar. Välj ett parti för att se underlaget.'),
        h('div.ai-line.ai-head',h('span','Plats'),h('span','Parti'),h('span','Flaggor / totalt'),h('span','Andel')),
        groups.map(({rank,code,hits,total})=>h('button.ai-line',{type:'button','aria-pressed':String(filter.value===code),onclick(){
          filter.value=filter.value===code?'':code;
          status.value='';search.value='';draw();
          search.focus({preventScroll:true});
          search.scrollIntoView({block:'center'});
        }},h('span.muted',rank||'–'),h('span.ai-party',ui.partyBadge(code),h('span',partyInfo(code).name),
          h('span.ai-meter',h('i',{style:{background:partyInfo(code).color,width:(100*hits/max)+'%'}}))),
          h('span',total?[h('strong',fmtNum(hits)),' / '+fmtNum(total)]:'Saknar underlag'),h('span',percent(hits,total)))));
      mount(legend,'Av '+fmtNum(all.length)+' analyserade propositioner saknar '+fmtNum(all.length-rows.length)+' tillräcklig text. '
        +fmtNum(rows.filter(b=>party(b)==='?').length)+' bedömbara propositioner saknar entydig partiuppgift och ingår bara i totalsiffrorna.');
      drawList();
    }
    year.addEventListener('change',draw);
    filter.addEventListener('change',draw);
    status.addEventListener('change',drawList);
    search.addEventListener('input',drawList);
    mount(ctx.el,RF.aiNav('props'),h('div.page-head',h('div',h('h1','AI-analys'),h('p',bills.length ? 'Analyserade propositioner · '+fmtDate(bills.at(-1).submitted)+' – '+fmtDate(bills[0].submitted) : 'Ingen analys tillgänglig')),year),
      h('section.card.ai-summary',stats,h('p',limit),testNote(data.report),method(data.report)),board,legend,
      h('section.section',h('h2','Propositioner',count),h('div.filters',search,filter,status),results));
    draw();
  };
})(window.RF);
