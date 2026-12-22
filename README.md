# Riksförande

Följ hur varje riksdagsledamot röstar, partiernas linjer, avvikare och propositioner som väntar på beslut.

**Öppna appen:** https://antonbroman.com/riksforande/

Data från [Riksdagens öppna data](https://data.riksdagen.se/). Tjänsten är inte kopplad till Sveriges riksdag.

## Språkanalys

[Motioner · partier och ledamöter](https://antonbroman.com/riksforande/#/ai/motioner) visar motioner från 1 januari 2022. Jämför antalet eller andelen stilflaggor, filtrera på år och växla mellan första namn och samtliga undertecknare. En träff fastställer inte författarskap eller AI-användning. [Metod och test för V6](scripts/v6/README.md) beskriver hur Riksförande använder material från Chalmers och Edinburgh Napier University. Den separata veckokörningen kräver inga betalda tjänster.

### Propositioner

På fliken [AI-analys](https://antonbroman.com/riksforande/#/ai) visas analyserade propositioner från 2023 och framåt. Uppgifter för tidigare år finns på respektive ärendesida när analysen är klar. Fliken använder ett separat urval av riksmöten och visar vilket datumintervall som finns i arkivet.

V5 jämför tre intilliggande textavsnitt om 60 ord. En stilflagga betyder att minst ett sådant textparti passerar dokumentgränsen. Även bilagor och citerade texter kan ge utslag. [Metod, begränsningar och testresultat för v5](scripts/v5/README.md).

Varje bedömbar proposition räknas en gång under partiet för Statsråd2 i riksdagens dokumentstatus. Statsråd1 visas också. Se [Regeringskansliets beskrivning av underskrifter](https://www.regeringen.se/contentassets/7332c211974841b5a22d914e72015f28/information-for-politiker-i-regeringskansliet.pdf#page=16). **Varken namnen eller analysen fastställer vem som författat texten eller om AI använts.** Rangordningen visar antal dokument med stilflaggor. Partier har olika många propositioner och partier utan underlag får ingen placering.

### Tidigare testresultat för version 2

Båda modellerna prövades på samma 151 avsnitt med känt AI-ursprung
och 23 571 avsnitt från 48 propositioner från 2019–2021. Historiska texter
antas vara människoskrivna. Träffarna är inte en uppskattning av hur stor
andel av dagens propositioner som skrivits med AI.

| Testmaterial | Tidigare modell | Ny modell |
| --- | ---: | ---: |
| Alla AI-exempel, inklusive redigerad text | 3 av 151 (2,0 %) | 84 av 151 (55,6 %) |
| Historiska avsnitt med träff | 145 (0,62 %) | 188 (0,80 %) |
| Historiska propositioner med minst en träff | 29 av 48 | 29 av 48 |
| Ursprungliga AI-kontroller | 2 av 10 | 5 av 10 |
| Qwen på nya ämnen | 1 av 64 | 43 av 64 |
| Kolada, tio andra kommuner | 0 av 41 | 28 av 41 |
| ChatGPT-svar i en rapport från Digg | 0 av 20 | 4 av 20 |
| ChatGPT-sammanfattningar i SOU 2025:12 | 0 av 12 | 3 av 12 |
| Särskilt yttrande i Nynäshamn | 0 av 1 | 0 av 1 |
| Redigerad sammanfattning från Region Örebro län | 0 av 3 | 1 av 3 |

Vid en separat jämförelse med lika många historiska träffar (145) hittade
den nya modellen 77 AI-avsnitt. Den gränsen användes bara för jämförelsen.

**Modellen missar många AI-texter.** Qwen och Kolada står för 105 av 151
testavsnitt och finns även i träningen med andra texter. På de återstående
46 avsnitten blev det 13 träffar. Det finns inga bekräftat AI-skrivna
propositioner i testet. Ett dokument kan få många träffar enbart på grund
av språk, längd eller typ av text.

### Tidigare metod för version 2

Ur [riksdagens öppna data](https://data.riksdagen.se/) valdes 16
huvudpropositioner per kalenderår 2000–2021, jämnt fördelade efter
dokument-id. Efter bortfall återstod [347 dokument](scripts/history.json).
252 användes vid träning, 47 vid kalibrering och 48 i sluttestet.

Modellen tränades i fyra omgångar med successivt svårare historiska
motexempel. Träningen använde 489 AI-avsnitt, varav 374 från lokal
generering med Qwen, 32 från en AI-assistent och 83 från tydligt märkta
sammanfattningar i Kolada. Inga omärkta moderna propositioner användes
som facit. De syntetiska texterna är fiktiva och kan innehålla fel.

Hela huvudhandlingens HTML delas in i avsnitt om 60 ord. Modellen kräver
minst 45 ord med bokstäver, minst 85 % sådana ord och minst ett ord med
avslutande punkt, frågetecken eller utropstecken. Tabeller kan passera
filtret och löptext kan falla bort. Bilder och externa bilagor ingår inte.
Högst två träffar visas i rensad form. Ett avsnitt kan börja och sluta
mitt i en mening.

Se [träningsmetod och ursprungskällor](scripts/TRAINING.md),
[alla modellförsök](scripts/evaluation.json) och
[källförteckning med härledda mått](scripts/public-features.jsonl).

### Kör lokalt

Node.js 24 räcker. Kör kommandona från projektets rot.

- `node scripts/test-views.mjs` testar gränssnitt, textindelning, urval och AI-kontroller.
- `node scripts/v5/test.mjs` och `node scripts/v5/test-ranking.mjs` kontrollerar dokumentmodellen och partirankningen.
- `node scripts/scan.mjs` läser modellen och analyserar upp till 80 nya propositioner, nyast först från innevarande år bakåt till 2000.

RF_CACHE styr katalogen för hämtade dokument. Standard är ../rf-cache.
Använd en ny cache vid uppdatering av källdata. LIMIT styr antal nya
analyser och SINCE det första kalenderåret. Källmaterialet kan uppdateras
av riksdagen. Vid ändring av modell eller textbehandling skapas ett nytt
resultatunderlag. Ta annars bort en enskild post för att analysera om den.

Den dagliga körningen använder en vanlig Linux-körmiljö i GitHub Actions
och är avstängd för privata arkiv. Den behöver inga betalda API:er,
nycklar eller externa AI-tjänster. Endast riksdagens offentliga handlingar och dokumentuppgifter
hämtas. Webbplatsen läser resultatfilen från main med en publicerad
reservkopia. Bevara ändringarna vid nästa publicering från källprojektet.
