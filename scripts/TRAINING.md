# Träning och källor

Försöken med [flera språkmodeller (v3)](v3/README.md) och [utökad träning på Llama och Gemma (v4)](v4/README.md) redovisas separat. [Version 5](v5/README.md) bedömer hela dokument och används på webbplatsen.

## Upprepa försöket

Kör från projektets rot med Node.js 24. Träningsmaterial, vektorer för
de offentliga exemplen, urval och referensmodell ingår i projektet.
Ingen extern AI-tjänst behövs. Första körningen hämtar historisk HTML från
riksdagen till RF_CACHE (standard ../rf-cache). Dokumenten kan ändras över tid.

1. Kör `node scripts/train.mjs --dev` för att jämföra kandidater utan att utvärdera sluttestet.
2. Kör `node scripts/train.mjs` för träning, kalibrering och jämförelse med v1.
3. Kör `node scripts/test-views.mjs` för kontroller av data och gränssnitt.
4. Kör skannern med miljövariablerna SINCE=2024 och LIMIT=1000 för att räkna om de senaste årens resultat. Den dagliga publiceringen använder bara den färdiga modellen.

## Urval och träning

Årtalen avser inlämningsår. Dokument-id i history.json fördelas på:

- 2000–2012 för träning vid modellvalet
- 2013–2015 för validering
- 2016–2018 för att sätta gränsvärdet med historisk text
- 2019–2021 för sluttest med historisk text och nya AI-exempel på samma ämnen

Alla avsnitt från samma dokument hålls ihop. Vid valideringen används också
åtta av utvecklarens nya AI-exempel och fem kommunrapporter. Slutmodellen
tränas om med utvecklingsmaterialet från både träning och validering.
Genererade texter från kalibreringsåren ingår inte i träning eller test.

Vi börjar med upp till 20 jämnt fördelade avsnitt per historiskt dokument.
Efter varje omgång läggs det tidigare oanvända avsnitt som modellen gett
högst poäng i varje träningsdokument till som ett svårt motexempel. Modellen
tränas sedan om från grunden. Den tränar aldrig på sina egna gissningar om
nutida propositioner.

Träningen använder 140 mått på ordval, ordlängd, ändelser, upprepning,
skiljetecken och meningslängd. Historiska texter får halva vikten, Qwen en
fjärdedel, assistentens exempel 17,5 % och Kolada 7,5 %. Vi jämför fyra
omgångar för vart och ett av tre värden på L2-straffet i en logistisk
regression. Måttet vid modellvalet är medelvärdet av andelen upptäckta
avsnitt per AI-källa vid två historiska gränser i valideringsmaterialet.
99:e percentilen väger 80 % och 97,5:e percentilen 20 %. Vid publicering
används enbart den nya 99:e percentilen från kalibreringsmängden.

evaluation.json innehåller de tolv försöken. Fältet recalls anger i ordning
Qwen, assistentens kontrolltexter och Kolada. matchedBudget är en separat
diagnos av rangordningen vid samma antal historiska träffar som v1. Den
används inte för att välja modell eller gräns. v1.json är den ursprungliga
modellen. Båda modellerna jämförs på exakt samma textavsnitt. De tio äldre
AI-kontrollerna och de historiska testtexterna har utvärderats tidigare.

## Märkning och begränsningar

- ai-train.txt och ai-extra.txt innehåller vardera 16 fiktiva svenska
  texter som skrevs av en AI-assistent. ai-test.txt är tio äldre separata
  testexempel. Endast de första 60 orden används.
- generated.jsonl innehåller fiktiva avsnitt från Qwen3 1.7B. Id:t avser
  ämnesunderlaget, inte författaren till en verklig proposition. Uppgifterna
  kan vara felaktiga. Svenska språkfel, upprepade inledningar och en snäv
  textgenre kan göra exemplen lättare att känna igen än verklig AI-text.
- public-features.jsonl innehåller härledda mått, URL, sida eller avsnitt och
  kontrollsumma för respektive dokument. Källtexterna återpubliceras inte.
  Skriptet sources.py väljer bara avgränsade texter som källan märkt.
- [Koladas metod](https://www.kolada.se/wp-content/uploads/2025/12/Laget_i_kommunen_metod.pdf)
  och den uttryckliga märkningen på sida 2 i 30 rapporter ligger till grund
  för urvalet. 15 kommuner används för träning, fem för validering och tio
  för test. Alla rapporter följer samma mall. RKA är en förening med staten
  och SKR som medlemmar.
- [AI-kommissionens Färdplan för Sverige, SOU 2025:12](https://www.riksdagen.se/sv/dokument-och-lagar/dokument/statens-offentliga-utredningar/ai-kommissionens-fardplan-for-sverige_hdb312/html/)
  innehåller tolv texter märkta ”ChatGPT sammanfattar”. För ett fristående
  test läser prepare.mjs de första 60 orden ur respektive märkt ruta.
  Brödtexten i övrigt är inte märkt och ingår inte i testet.
- [Digg, Reflekterar 2](https://www.digg.se/download/18.129a4fef1939e2e1c1f1993f/1678968405998/DIGG-reflekterar%20utg%C3%A5va%202.pdf#page=11)
  återger ChatGPT:s svar i en intervju. För testet används de första 60
  orden av 20 daterade svar på sidorna 11–24 som ryms på respektive sida.
- [Nynäshamns kommunstyrelse](https://nynashamn.se/download/18.107a2cc8196fc566a8a37f41/1748335725566/2025-05-22-Protokoll-Kommunstyrelsen.pdf#page=31)
  har en bilaga med ett särskilt yttrande från Sorundanet. Endast
  sammanfattningen är märkt som genererad av ChatGPT.
- [Region Örebro län](https://utveckling.regionorebrolan.se/globalassets/media/dokument/regional-utveckling/rapporter/2025-rapporter-ru/slutrapport--ny-overenskommelse-for-halso--och-sjukvard-i-hemmet.pdf#page=4)
  anger att sammanfattningen har skapats med AI och därefter redigerats
  och granskats. Den redovisas separat och ingår i totalsiffran.

Ingen av dessa märkningar gäller en regeringsproposition. En träff kan bero
på genre, årtal, gemensamma formuleringar eller fel i textutvinningen.
Flera avsnitt per dokument innebär att observationerna inte är oberoende.
Det är inte möjligt att beräkna andelen verkligt AI-skrivna propositioner
utifrån testet. Kör `node scripts/disclosures.mjs` för att söka efter
uttryckliga upplysningar i HTML-underlaget. Sökningen är inte uttömmande.

## Valfri ny datagenerering

Detta behövs bara för att bygga ett nytt underlag, inte för omträning
med det befintliga materialet. Använd en separat arbetskopia.

- Kör `python scripts/sources.py` med pypdf 6.21.4 och curl för att
  kontrollera PDF-filerna mot märkningarna. Jämför dokumentens SHA-256
  med de publicerade värdena vid förändringar.
- Installera node-llama-cpp 3.22.4 i scripts/generator. Hämta
  [Qwen3-1.7B-Q8_0.gguf](https://huggingface.co/Qwen/Qwen3-1.7B-GGUF)
  till lab/qwen.gguf. Skriptet verifierar kontrollsumman innan modellen
  laddas. Kör `node scripts/generator/generate.mjs` på en dator med Vulkan.
- Varje ämne ger en text med högst 300 token. Fyra instruktioner växlar
  mellan motivering, konsekvensanalys, remissvar och sammanfattning. Två
  av dem får också ett utdrag ur källan. Slumptalet härleds ur id:t.
  Resultatet kan variera mellan körningar och grafikkort.
- Kör `node scripts/prepare.mjs` för att skapa avsnitt om 60 ord. Filtren
  tar bland annat bort avsnitt med låg ordvariation och direkta kopior av
  minst 20 ord i följd från källan. De garanterar inte korrekt svenska.
  Kontrollera de nya filerna innan du tränar om.
