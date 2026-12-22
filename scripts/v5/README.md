# V5 – dokumentanalys av propositioner

## Tolkning

Modellen mäter språklig likhet. Det finns inga bekräftat AI-författade propositioner i provet. En proposition kan innehålla remissvar, lagtext, utredningar och andra citat. En träff kan komma från någon av dessa delar. Modellen kan inte fastställa författarskap, hur ett visst textparti kom till eller vilket parti som använder AI.

## Resultat

Båda målen missades för dokument. Testet innehåller få propositioner. En enda ytterligare falsk träff ändrar resultatet med ungefär 0,84 procentenheter. Testet kan inte användas för att uppskatta hur många av webbplatsens flaggor som motsvarar verklig AI-användning.

| Mått | Träffar | Andel |
|---|---:|---:|
| Lokaliserade AI-tillägg i hela propositioner | 22/36 | 61,11 % |
| Llama 8B | 12/20 | 60,00 % |
| Qwen 7B | 10/16 | 62,50 % |
| Tillägg med minst 180 ord, båda modellerna | 19/29 | 65,52 % |
| Falska dokumentflaggor | 2/119 | 1,68 % |
| Avsnitt från de nya testutkasten | 82/113 | 72,57 % |
| Tidigare AI-prov | 224/260 | 86,15 % |
| Separat språkprov från v4 | 1/12 | 8,33 % |
| Falska avsnittsträffar i nya historiska provet | 469/67 499 | 0,69 % |

I [samma prov med v4](comparison.json) hade en regel där en enda avsnittsträff räcker flaggat 88 av 119 äldre propositioner och hittat minst ett överlappande avsnitt i 32 av 36 ändrade propositioner. V4 var en avsnittsmodell. Jämförelsen gäller det hypotetiska beslutet att flagga hela propositionen vid en träff. V5 ger färre falska flaggor men missar fler tillägg. Både modell och beslutsregel har ändrats.

## Modell och urval

* [Generatorn](../generator/legislative.mjs) ber om fyra stycken med totalt 300 ord. Uppgifterna rör bland annat övergångsregler, rättsföljder och ekonomiska antaganden. Resultaten varierar i längd och språklig kvalitet. [Utkasten](drafts.jsonl) är syntetiska och kan innehålla faktafel.
* Träningen bygger vidare på [v4](../v4/README.md) med samma inställningar för stil, teckenföljder och ord. Nya exempel från Llama 3.2 3B (80 utkast) och Qwen 2.5 7B (32) utgår från propositioner från 2000–2015. Vi filtrerar bort korta, upprepade och ordagrant kopierade avsnitt i träningen. Llama 3.1 8B hålls utanför träningen. De 254 nya positiva avsnitten (174 från Llama 3B och 80 från Qwen 7B) ger totalt 1 875 positiva och 19 895 historiska avsnitt.
* 60 ord per avsnitt. Avsnittsgränsen är percentil 99,5 för bedömbara avsnitt 2016–2018. Dokumentmodellen går igenom alla följder av tre direkt intilliggande, fullständiga, bedömbara avsnitt. Den adderar deras tre modellvärden och det lägsta en extra gång, delar summan med fyra och sparar högsta resultatet i varje proposition. Dokumentgränsen är percentil 99,5 av dessa maxvärden i kalibreringsmaterialet (2016–2018 samt äldre prov från 2019–2022). Båda gränserna använder närmast högre observation och strikt större än. Dokument utan någon fullständig följd får ingen bedömning.
* I det nya provet valdes 24 andra propositioner per år 2017–2021 ur riksdagens lista. Efter ett bortfall (H6031) återstod [119 dokument](test-bills.json). Dokument-id är åtskilda från träning och kalibrering. Historiska texter antas vara mänskligt skrivna. Samma formuleringar kan återkomma i olika propositioner.
* I kopior av de första 36 dokumenten infogades en ny text per proposition, med samma ämne, mitt i den rensade ordsekvensen. Llama 8B står för 20 och Qwen 7B för 16. Hela texten analyserades på nytt. En träff räknas bara om det starkaste textpartiet överstiger gränsen och överlappar tillägget. Alla 36 försök räknas, även korta tillägg. Det här mäter förmågan att hitta ett simulerat tillägg på en viss plats. Litet stickprov och osäker språkkvalitet begränsar överförbarheten.
* [Resultatfilen](evaluation.json) särredovisar avsnitt, dokument, tidigare prov och generatormodell. Arkivets propositioner används inte för att välja gränser. Värdena är inga sannolikheter för AI.

## Partijämförelse

[AI-analys](https://antonbroman.com/riksforande/#/ai) visar analyserade propositioner med datum från 2023. Uppgifterna kommer från riksdagens dokumentstatus och kontrolleras mot namnen på första sidan. Se t.ex. [dokumentuppgifter](https://data.riksdagen.se/dokumentstatus/HE0334.json), [original](https://data.riksdagen.se/dokument/HE0334.html) och [Regeringskansliets beskrivning av rollerna på s. 16](https://www.regeringen.se/contentassets/7332c211974841b5a22d914e72015f28/information-for-politiker-i-regeringskansliet.pdf#page=16).

Rangordningen baseras på antal flaggade propositioner per parti för det föredragande statsrådet (Statsråd2), en gång per dokument. Första undertecknaren visas separat. Vid avvikelse för första namnet visas både originalets och registrets uppgift. Om Statsråd2 inte kan matchas mot originalets andra namn, eller partitillhörigheten saknas, utelämnas dokumentet från partiregistreringen. Inget underlag ger ingen placering. Valet av riksmöte påverkar sammanställningen. Övriga filter gäller bara listan under den.

## Reproduktion utan betalda tjänster

För granskning av sparad modell och partiurval räcker Node 24. För att upprepa träningen, följ v4-anvisningarna till och med dataset.mjs expansion. Kör sedan från projektroten i samma miljö.

```sh
node scripts/v5/prepare.mjs
python -B scripts/v5/fit.py
node scripts/v5/evaluate.mjs
node scripts/v5/compare.mjs
node scripts/v5/test.mjs
node scripts/v5/test-ranking.mjs
node scripts/scan.mjs
```

Träning och utvärdering skriver över modell och resultat. Webbplatsens dagliga körning använder den sparade modellen i JavaScript på CPU. Den behöver varken Python, GPU eller generativa modeller.

För att generera nya utkast behövs node-llama-cpp 3.22.4 i scripts/generator och en GPU med Vulkan. Följ modelllicenserna. Modellfilerna är GGUF Q4_K_M från Hugging Face och verifieras med SHA-256 i generatorn.

| Fil under lab | Modell |
|---|---|
| llama3.gguf | [Llama 3.2 3B Instruct](https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF) |
| big1.gguf | [Qwen 2.5 7B Instruct](https://huggingface.co/bartowski/Qwen2.5-7B-Instruct-GGUF) |
| big0.gguf | [Llama 3.1 8B Instruct](https://huggingface.co/bartowski/Meta-Llama-3.1-8B-Instruct-GGUF) |

Kör `node scripts/generator/legislative.mjs llama3` och upprepa med qwen7 och llama8. Kör sedan `node scripts/v5/prepare.mjs --generate` i stället för det första kommandot. Generatorn återupptar påbörjade körningar i lab. Nya körningar kan ge andra resultat.
