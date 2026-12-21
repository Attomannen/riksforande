# Riksförande

Följ hur varje riksdagsledamot röstar, partiernas linjer, avvikare och propositioner som väntar på beslut.

**Öppna appen:** https://antonbroman.com/riksforande/

Data från [Riksdagens öppna data](https://data.riksdagen.se/). Tjänsten är inte kopplad till Sveriges riksdag.

## Språkanalys

Riksförande jämför korta avsnitt med historiska propositioner och ett litet
antal AI-skrivna exempel. **En träff säger inget säkert om vem som har skrivit
texten.** Även propositioner från tiden före ChatGPT får ofta träffar.
Antalet träffar ökar med textens längd. Använd inte modellen för att bedöma
enskilda personer eller rangordna departement.

### Testresultat

| Underlag | Resultat |
| --- | --- |
| Träning 2000–2015 | 252 propositioner, tio avsnitt per proposition, 16 AI-exempel |
| Gränsvärde 2016–2018 | 47 propositioner, 99:e percentilen av avsnittens poäng |
| Separat test 2019–2021 | 145 träffar av 23 571 avsnitt (0,62 %) |
| Propositioner med minst en träff i testet | 29 av 48 |
| Separat test med AI-skrivna avsnitt | 2 träffar av 10 |

Modellen missade åtta av tio AI-exempel. Historiska texter är en
jämförelsegrupp med antaget mänskligt ursprung. De är inte individuellt
verifierade. Avsnitt från samma dokument är heller inte oberoende.
Alla syntetiska exempel skrevs av samma AI-assistent under utvecklingen.
Testexemplen utgår från ämnen i testperioden. Resultaten säger mycket lite
om andra modeller, blandat författarskap eller redigerade texter.
De syntetiska exemplen är fiktiva och beskriver inte gällande rätt.

### Metod

Ur [riksdagens öppna data](https://data.riksdagen.se/) väljs 16
huvudpropositioner per kalenderår jämnt fördelade i en lista sorterad på
dokument-id. Skrivelser och separat numrerade budgetdelar ingår inte.
Dokument som saknar användbar HTML eller tio bedömbara avsnitt utgår.
De 347 använda dokumenten finns i [urvalslistan](scripts/history.json).
Årsgrupperna är åtskilda och varje dokument-id används en gång. Liknande
formuleringar kan återkomma i flera lagförslag.

Efter rensning av HTML delas hela texten i följd i block om 60 ord räknade
efter blanksteg. Ett block måste ha minst 45 ord med bokstäver, minst 85 %
sådana ord och minst ett ord som slutar med punkt, frågetecken eller
utropstecken. Tabeller kan passera filtret och löptext kan falla bort.
Bilder, separata bilagor och text som saknas i HTML omfattas inte.
Exempel återges i rensad form och kan börja eller sluta mitt i en mening.
Högst två träffar visas per proposition.

En logistisk regression med klassbalansering och L2-regularisering använder
17 stildrag, bland annat småord, ordlängd, ändelser, upprepning och
skiljetecken. För varje AI-exempel används de första 60 orden. Modellen
tränas från grunden utan externa detektorer. Den visar antalet avsnitt
över det historiska gränsvärdet, aldrig en sannolikhet för AI-författarskap.

### Kör lokalt

Node.js 24 räcker. Kör kommandona från projektets rot.

- `node scripts/test-views.mjs` testar gränssnitt, textindelning, urval och AI-kontroller.
- `node scripts/train.mjs` hämtar historik, tränar om och skriver testresultat och modell.
- `node scripts/scan.mjs` läser modellen och analyserar upp till 80 nya propositioner, nyast först från innevarande år bakåt till 2000.

RF_CACHE styr katalogen för hämtade dokument. Standard är ../rf-cache.
Använd en ny cache vid uppdatering av källdata. LIMIT styr antal nya
analyser och SINCE det första kalenderåret. Källmaterialet kan uppdateras
av riksdagen. Vid ändring av modell eller textbehandling skapas ett nytt
resultatunderlag. Ta annars bort en enskild post för att analysera om den.

Den dagliga körningen använder en vanlig Linux-körmiljö i GitHub Actions
och är avstängd för privata arkiv. Den behöver inga betalda API:er,
nycklar eller externa AI-tjänster. Endast riksdagens offentliga handlingar
hämtas. Webbplatsen läser resultatfilen från main med en publicerad
reservkopia. Bevara ändringarna vid nästa publicering från källprojektet.
