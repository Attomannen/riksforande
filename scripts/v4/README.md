# V4 – fler svenska texter från Llama och Gemma

## Resultat

V4 klarade målet för falska positiva i samtliga tre historiska prov. Upptäcktsgraden låg kvar under 90 %. Webbplatsen använder fortfarande v2.

| Prov | V3 | V4 |
|---|---:|---:|
| Tidigare AI-prov | 200/260 (76,92 %) | 221/260 (85,00 %) |
| Därav Llama 1B | 21/49 | 39/49 |
| Därav offentliga exempel | 60/77 | 63/77 |
| Nytt prov med Llama 3B | 34/47 | 36/47 (76,60 %) |
| Separat språkprov | 1/12 | 1/12 |
| Historiska avsnitt 2019–2021 | 171/23 571 | 122/23 571 (0,52 %) |
| Historiska avsnitt 2022 | 567/52 813 | 355/52 813 (0,67 %) |
| Nya historiska avsnitt 2019–2021 | 208/21 628 | 109/21 628 (0,50 %) |
| Propositioner med minst en träff | 125/160 | 111/160 |

Av de offentliga exemplen kommer 41 från Kolada. Alla 41 upptäcktes, men andra kommuner från samma källa ingick i träningen. Övriga offentliga exempel gav 22 träffar på 36 avsnitt. Tio tidigare syntetiska exempel missades helt. Liquid redovisas fortfarande som separat språkprov i resultatfilen.

Efter filtrering tillförde Llama 1B 696 avsnitt och Gemma 262. Totalt tränades modellen på 1 621 positiva och 19 895 historiska avsnitt. Llama 3B gav 47 testavsnitt från 45 av 48 utkast. En skillnad i avrundning för ett avsnitt vid kalibreringsgränsen hanteras genom att beräkna samma percentil i respektive körmiljö. verify.mjs kontrollerar alla testgrupper och dokumentantal mot Python innan gränsen sparas för JavaScript.

## Försöksupplägg

Målen gäller avsnitt om normalt 60 ord. Vi eftersträvar över 90 % upptäckta AI-avsnitt och under 1 % falska positiva i varje historiskt prov. En enstaka träff säger mycket lite om en hel proposition. Texterna från tiden före ChatGPT antas vara mänskligt skrivna. Enskilda avsnitt i samma handling är beroende av varandra och standardformuleringar återkommer mellan handlingar.

* [Generatorn](../generator/expand.mjs) använde 252 propositioner från 2000–2015. Llama 3.2 1B skrev tre utkast per ämne och Gemma 3 1B ett. Uppdragen omfattar 13 typer av saktext, bl.a. remissvar, budgetkonsekvenser och författningskommentarer. Promptarna varierar i temperatur och tillgång till bakgrundstext.
* [Filtreringen](prepare.mjs) utgår från samma villkor som i v3 för längd, variation och svensk vokabulär. Den tar bort dubletter och ordagranna följder av 20 ord ur underlaget. Den kan släppa igenom språkfel. Texterna i expanded.jsonl och fluent.txt är påhittade och får inte behandlas som myndighetsuppgifter.
* Till [tidigare data](../v3/README.md) tillkom 9 999 avsnitt från 253 ytterligare propositioner under 2000–2015. Tre av 256 utvalda dokument saknade läsbar text. Dokumentlistorna är låsta i projektet.
* Träning på 2000–2012 följs av modellval på 2013–2015. De nya historiska texterna från 2013–2015 används först vid slutlig träning. Bland 100 kombinationer av reguljärisering, teckenföljder, ord och stil väljs högst genomsnittlig andel upptäckta avsnitt med lika vikt per positiv källa. Slutmodellen tränas på 2000–2015. Gränsen sätts vid percentil 99,5 i kalibreringsmaterialet 2016–2018 för att ge viss marginal för variation mellan år.
* [Utvärderingen](evaluation.json) särredovisar v3:s återanvända prov och ett nytt prov med 48 andra propositioner från 2019–2021. Endast i det nya provet används Llama 3.2 3B med en annan instruktion och samma ämnen som de 48 propositionerna. Den modellen är större men tillhör samma familj som en träningsmodell.
* [Ett extra språkprov](challenge.json) består av de första 60 orden i vart och ett av 12 stycken som Codex skrev för att efterlikna svensk författningstext före slutträningen. Detta är ett litet riktat prov. Varken det eller de lokala utkasten belägger AI-användning i verkliga propositioner.

## Köra lokalt

Från projektroten med Node 24 kan man kontrollera de sparade resultaten utan nätverk, modellnedladdningar eller API-nycklar.

```sh
node scripts/v4/test.mjs
node scripts/v4/challenge.mjs
```

Vid omträning följer man först [v3-instruktionerna](../v3/README.md) till och med kommandot för dataset.mjs ai. Använd därefter följande kommandon. De läser offentliga handlingar från Riksdagen och lagrar mellanresultat lokalt. Kommandona för träning skriver över sparade modeller och resultat.

```sh
node scripts/v4/history.mjs
node scripts/v4/dataset.mjs blind
node scripts/v4/dataset.mjs expansion
python -B scripts/v4/train.py dev
python -B scripts/v4/train.py final
node scripts/v4/verify.mjs
node scripts/v4/parity.mjs
node scripts/v4/challenge.mjs --save
node scripts/v4/test.mjs
```

Enbart om nya utkast önskas behövs en Vulkan-kompatibel GPU och node-llama-cpp i scripts/generator. Följ respektive modelllicens. Hämta filerna från Hugging Face enligt namn och SHA-256 i expand.mjs och lägg dem i lab som llama.gguf, gemma.gguf och llama3.gguf. Kör följande före steget för expansion. Kör i en ren arbetskopia eftersom generatorn återupptar påbörjade körningar och prepare.mjs skriver över expanded.jsonl. Slumpmässig generering kan ge andra resultat.

```sh
node scripts/generator/expand.mjs llama
node scripts/generator/expand.mjs gemma
node scripts/generator/expand.mjs llama3
node scripts/v4/prepare.mjs
```
