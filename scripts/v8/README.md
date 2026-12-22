# V8 · Motioner och undertecknare

[Öppna sidan](https://antonbroman.com/riksforande/#/ai/motioner) · [Testresultat](evaluation.json) · [Jämförelse](comparison.json)

Riksförande visar första namn och medundertecknare enligt [Riksdagens öppna data](https://data.riksdagen.se/dataset/katalog/dataset-dokument.html). De står bakom förslaget. Varken underskrifterna eller den statistiska analysen avslöjar vem som formulerat texten. En flagga är ett skäl att läsa originalet. Standardfraser, citat och återanvända texter kan ge utslag.

## Vilka texter ingår?

Vi använder textutvinningen i [V6](../v6/README.md). Ett stycke måste innehålla minst 30 ord. Bland annat tabeller, rubriker, yrkanden och underskrifter filtreras så långt det går. Bilagor och bilder ingår inte. Helhet avser samtliga kvarvarande stycken. En motion utan sådana stycken visas som ej bedömbar.

Undertecknare och partier tillkommer efter poängsättningen. En motion räknas en gång per företrätt parti och person. I läget Första namn räknas bara första registrerade namnet. Partifiltret i ledamotslistan visar personer som har undertecknat med den beteckningen under perioden. Deras siffror omfattar hela periodens urval även om de bytt parti. Nummer i rangordningen avser hela urvalet. Vid få motioner påverkas andelen mycket av enstaka träffar.

## Träning

Vi använder Minerva Suvanto, Andrea McGlinchey, Mattias Wahde och Peter J. Barclay (2026), [LLM-generated parliamentary text detection](https://doi.org/10.5281/zenodo.20611280), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Vi normaliserar svensk text och filtrerar identiska exempel. SWE/Base innehåller bland annat syntetiska exempel från GPT-5 mini och Gemini 3.1 Flash-Lite.

Vi skapade även korta fiktiva motiveringar lokalt med Llama 3.1 8B, Qwen2.5 7B, Llama 3.2 3B och Mistral NeMo 12B. Vi utgick från motionstitlar från 2018 och 2020 och tolv skrivinstruktioner. Svaren är syntetiska och ska inte tillskrivas motionärerna. De motsvarar inte fullängdsmotioner med alla formella delar. Vi tar bort oavslutade slutmeningar och kräver minst 30 ord och något vanligt svenskt funktionsord i varje kvarvarande stycke. Det är ingen garanti för språkkvalitet eller saklighet.

Cirka en femtedel av titlarna reserveras för test med en deterministisk hash på normaliserad titel. Samma titel tilldelas samma grupp oavsett modell. Vi utesluter prov med identiska normaliserade stycken i träning, kalibrering eller tidigare testutkast. Liknande ämnen och skrivinstruktioner kan finnas i båda grupperna. Ett litet pilotprov från Llama 8B användes under utvecklingen. Tester på dessa titlar och tidigare använda Chalmersprov är därför inte helt oberoende.

## Hur flaggas en motion?

* Stycke. Den frysta modellen från V6 granskar enskilda stycken med en omkalibrerad gräns. I motioner med flera stycken används även den nya modellen på varje enskilt stycke med en egen gräns. Fler stycken ger fler möjligheter till ett utslag.
* Helhet. Två nya linjära SVM-modeller granskar alla bedömbara stycken tillsammans. Den ena använder ord och ordpar och den andra teckenföljder om fyra tecken. Vi tar medelvärdet av modellernas beslutsvärden. Beslutsvärdet är ingen sannolikhet. Träningen innehåller även korta mänskliga texter och utsnitt av äldre motioner för att motverka att modellen förlitar sig på längd.
* Båda. Även om båda testen ger utslag räknas motionen bara en gång. Vid enbart helhetsflagga visas ett läsexempel från stycket med högst styckepoäng. Stycket gav då ingen egen träff.

Gränserna beräknas på den reserverade halvan av 2020 års material, vid 99,3:e percentilen för V6:s styckemaximum och 99,85:e percentilen för både helheten och det nya styckemaximumet. Helhetsgränsen måste också minst motsvara 99,6:e percentilen på mänskliga valideringsstycken från Chalmers. Vi kalibrerar inte mot andelen flaggor i media.

## Tolkning av testresultaten

Historiska motioner före dagens språkmodeller används som negativa kontroller. Resultaten visas för hela år och för dokument utan identiska stycken i träning, validering eller kalibrering. Ett observerat utfall under en procent garanterar inte samma utfall på nutida material eller för en viss ledamot.

Det lokala blandtestet jämför V7 och V8. Vi lägger första bedömbara stycket från varje testutkast till en motion från 2021 med två till åtta stycken som båda modellerna först lämnat utan flagga. Vi lade till den nya styckegranskningen när ett första försök visade att helhetsmodellen ofta missade ett enstaka genererat stycke. Samma test återanvändes vid utvärderingen. Vi valde gräns för V6-delen med hjälp av Chalmers valideringsdata och kalibrering på 2020.

Det blandade Chalmersprovet lägger till ett genererat Chalmersstycke per äldre motion med minst två stycken. En träff kan bero på originaltexten. Det testet mäter inte detektion av mänskligt redigerade AI-texter. Jämförelsen gäller SWE/Forward per riksmöte enligt [tabell 4](https://arxiv.org/pdf/2606.14209#page=12) och enskilda motioner 2026/27 i ögonblicksbilden enligt [Expressens urval](https://www.expressen.se/nyheter/politik/politikerna-later-ai-skriva-sina-forslag/). Expressen använder en annan detektor och räknar minst 90 procent AI-genererad text. Publicerade procentsatser kan inte användas som facit.

## Resultat vid publiceringen

Av 2 520 genererade utkast hade 2 428 bedömbar text. Den nya helhetsmodellen tränades på 1 946 av dem och 13 207 mänskliga textexempel. Av 502 reserverade utkast kunde vi testa 482. Modellerna har mött samma typer av instruktioner under träningen. Resultatet visar därför hur väl de upptäcker just dessa utkast och kan inte användas som en uppskattning av andelen AI-skrivna motioner.

| Källa | V7 utkast | V8 utkast | V7 blandade | V8 blandade |
|---|---:|---:|---:|---:|
| Llama 3.1 8B | 24/155 | 148/155 | 18/155 | 123/155 |
| Qwen 2.5 7B | 9/118 | 110/118 | 8/118 | 93/118 |
| Llama 3.2 3B | 19/137 | 134/137 | 17/137 | 112/137 |
| Mistral NeMo 12B | 7/72 | 72/72 | 7/72 | 59/72 |
| Totalt | 59/482 | 464/482 | 50/482 | 387/482 |

Bland 22 086 motioner från 2014–2017, 2019 och 2021 fick 141 en flagga (0,64 %). Motsvarande resultat i delurvalet utan identiska stycken var 74 av 13 347 (0,55 %). År 2019 var andelen högst med 35 av 3 555 (0,98 %). De årliga stickproven ger ingen statistisk garanti för en felandel under en procent.

## Körning från projektroten

Använd Pythonmiljön från V6 vid omträning. Arkivet drafts.json.gz innehåller de bearbetade utkasten. För ny lokal generering används generate.mjs med node-llama-cpp 3.22.4 i lab och GGUF-filer enligt kontrollsummorna i skriptet. Ange en modell per körning med argumentet llama8, qwen7, llama3 eller nemo12. Kör i en separat kopia utan sparade utkast. GPU-resultat kan variera.

```sh
python scripts/v6/data.py
python scripts/v8/audit.py
python scripts/v8/retrain.py
python scripts/v8/test.py
python scripts/v8/classifier.py
node scripts/v6/test.mjs
```

Löpande analys använder bara Python med standardbibliotek och frysta vikter. Webbplatsen läser statisk JSON. Ingen betald detektortjänst, modellserver eller API-nyckel behövs. Lokal generering kräver hårdvara, tid och el.
