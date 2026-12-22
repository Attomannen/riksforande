# V6 · Språkanalys av motioner

[Öppna jämförelsen](https://antonbroman.com/riksforande/#/ai/motioner) · [Testresultat](evaluation.json)

En flagga betyder att minst ett stycke liknar genererade exempel. Även citat, kopierade stycken och vanligt politiskt språk kan ge utslag. En underskrift säger vem som står bakom en motion. Den visar varken vem som skrev varje stycke eller om någon använde AI. Modellen får bara själva texten som indata. Partier och ledamöter grupperas efter analysen.

## Datakällor

* Minerva Suvanto, Andrea McGlinchey, Mattias Wahde och Peter J. Barclay (2026), [LLM-generated parliamentary text detection](https://doi.org/10.5281/zenodo.20611280), Zenodo, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Vi använder den svenska delen SWE/Base, normaliserar ord, tar bort dubbletter och kompletterar med äldre riksdagsmaterial. AI-exemplen är genererade med GPT-5 mini och Gemini 3.1 Flash-Lite. [Forskarnas artikel](https://arxiv.org/abs/2606.14209) beskriver deras egen modell. V6 är Riksförandes fristående klassificerare.
* [Riksdagens dokumentarkiv](https://data.riksdagen.se/dataset/katalog/dataset-dokument.html) och [ledamotsregister](https://data.riksdagen.se/personlista/?utformat=json&rdlstatus=samtliga). Undertecknare hämtas ur respektive motions dokintressent. Alla registrerade kammaruppdrag som överlappar tiden sedan den 1 januari 2022 tas med, även ersättare. En person kan representera flera partier över tid. Uppdrag utan bedömbara motioner ger ingen plats. Vi använder motionens datum och partibeteckning vid inlämning. Samma motion kan räknas för flera ledamöter och partier men bara en gång per person och en gång per parti. Första namn avser riksdagens ordning i registret. Alla detaljer länkar till riksdagens egna källor.

Vid publiceringen fanns 16 428 poster från januari 2022 till 16 december 2026. Totalt 266 hade status Utgången. Ytterligare 34 saknade stycken som klarade urvalet. Alla visas, men endast 16 128 bedömbara motioner ingår i nämnarna. HTML-stycken behöver minst 30 ord. Vi försöker ta bort tabeller, rubriker, namnunderskrifter och standardiserade yrkanden. Externa bilagor och bilder ingår inte. Olika dokumentformat kan ge olika täckning. För flaggade motioner visas början av stycket med högst värde.

## Utvärdering

Vi använder en linjär SVM med TF-IDF för ord och ordpar. Efter normalisering och borttagning av identiska texter över delmängder återstod 11 208 träningsexempel, 1 374 valideringsexempel och 1 356 testexempel från Chalmersmaterialet. Till träningen lades 14 396 stycken från 2018 och en del av 2020. Resterande 2 039 bedömbara motioner från 2020 användes för kalibrering. Gränsen var det högsta av percentil 99,2 för maximalt värde per kalibreringsmotion och percentil 99,6 för människoskrivna valideringsstycken. Modellvalet baserades på träffar på genererade valideringsstycken. Tidigare försök har också utvärderats på testmaterialet. Resultaten bör därför bekräftas på nya oberoende data.

| Prov | Träffar | Andel |
|---|---:|---:|
| Genererade teststycken | 603/657 | 91,78 % |
| Människoskrivna teststycken | 1/699 | 0,14 % |
| Historiska motioner 2019 | 30/3 555 | 0,84 % |
| Historiska motioner 2021 | 34/4 623 | 0,74 % |
| 2019 efter överlappskontroll | 11/1 463 | 0,75 % |
| 2021 efter överlappskontroll | 13/2 412 | 0,54 % |

Överlappskontrollen tar bort hela motionen om minst ett normaliserat stycke förekommer i tränings-, validerings- eller kalibreringsmaterialet. Likartade formuleringar kan ändå återkomma. Äldre motioner antas vara människoskrivna. Testet av genererade stycken mäter inte hur många verkliga AI-assisterade motioner vi hittar. En lång motion har fler chanser att flaggas. Små underlag och gemensamma motioner gör att rangordningen måste tolkas försiktigt.

## Kör lokalt

Från projektroten med Python 3.12, curl och Node 24. De två första stegen använder en sparad modell och Pythons standardbibliotek. Veckokörningen i GitHub Actions är aktiverad endast för offentliga arkiv. Inga betalda modeller eller API-nycklar behövs.

```sh
python scripts/v6/data.py --current
python scripts/v6/scan.py
node scripts/v6/test.mjs
```

För omträning i en separat Pythonmiljö används kommandona nedan. De skriver över modell och analys. I lab återanvänds hämtade zip-filer och personregistret. Använd en ren arbetskopia för färska källor.

```sh
python -m pip install numpy==2.5.5 scipy==1.18.1 scikit-learn==1.10.0
python scripts/v6/data.py
python scripts/v6/train.py --locked
python scripts/v6/scan.py
node scripts/v6/test.mjs
```

Utelämna --locked för att upprepa modellvalet. Den publicerade filen model.json.gz innehåller ordvikter och tröskelvärde. Endast resultatfilen används i webbläsaren.
