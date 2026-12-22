# V7 · Stilanalys av riksdagsmotioner

En stilflagga är en signal för manuell granskning. Den kan bero på exempelvis ett citat eller en återanvänd formulering. Undertecknarna står bakom motionen. Analysen kan varken fastställa författarskap eller avgöra om någon använt AI.

## Underlag och modell

Vi använder [Riksdagens öppna data](https://data.riksdagen.se/dataset/katalog/dataset-dokument.html) och den svenska delen av Minerva Suvanto, Andrea McGlinchey, Mattias Wahde och Peter J. Barclay (2026), [LLM-generated parliamentary text detection](https://doi.org/10.5281/zenodo.20611280), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Vi normaliserar texten och tar bort identiska exempel enligt [V6](../v6/README.md). Chalmers exempel kommer från GPT-5 mini och Gemini 3.1 Flash-Lite.

Vi skapade även 180 fiktiva motiveringar lokalt med Llama 3.1 8B Instruct, Qwen2.5 7B Instruct och Llama 3.2 3B Instruct. Alla tre fick samma 60 motionstitlar från 2018 med en av fyra instruktioner per titel. Vi reserverade de sista 20 dokument-id:na i sorterad ordning för test och uteslöt motsvarande titlar ur de syntetiska träningsexemplen. Urvalet är litet och begränsat till en del av ett riksmöte. Syntetiska svar är inte originalmotioner och ska inte tillskrivas ledamöter.

Modellen är en linjär SVM med TF-IDF för ord och ordpar. Ledamöter och partier ingår inte som variabler. Vi behåller stycken med minst 30 ord enligt V6:s textutvinning. Vi adderar 45 procent av den näst högsta positiva marginalen till den högsta. Identiska marginaler räknas bara en gång. Poängen är varken en sannolikhet eller en andel av texten. Längre texter har fler chanser att få utslag.

Vi använder 2018 och en del av 2020 som extra negativa träningsexempel. Gränsen är det högre värdet av 99,9:e percentilen på resterande 2020-motioner och 99,6:e percentilen på mänskliga valideringsstycken. V7 behåller även V6:s utslag med den ursprungliga V6-gränsen. De två modellerna ger tillsammans högst en flagga per motion. Ingen anpassning görs till antalet flaggor i medierna.

## Utvärdering

[Resultat](evaluation.json) redovisar alla bedömbara äldre motioner och ett delurval utan identiska normaliserade stycken i träning, validering eller kalibrering. Vi provade först den nya modellen separat med 99,3:e percentilen (standalone.json). Den gav lägre träffandel på blandade dokument. Därför kombinerade vi den med V6 och stramade åt den nya gränsen. År 2016 tillkom som ett separat test efter metodvalet. Åren föregår dagens språkmodeller och används som negativa kontroller. Ett lågt observerat fel garanterar inte samma felandel i dag.

Testet med blandade dokument lägger till ett genererat teststycke per motion från 2021 med minst två bedömbara stycken. En träff gäller hela dokumentet och kan bero på originaltexten. Det är ett konstruerat test utan mänsklig efterredigering. Resultaten för genererade utkast räknar bara utkast med bedömbara stycken.

[Jämförelsen](comparison.json) använder SWE/Forward per riksmöte enligt [tabell 4](https://arxiv.org/pdf/2606.14209#page=12) samt enskilda motioner 2026/27 i analysens ögonblicksbild enligt [Expressens urval](https://www.expressen.se/nyheter/politik/politikerna-later-ai-skriva-sina-forslag/). Expressen använder Pangram 4.1 och rapporterar minst 90 procent AI-genererad text. Klassificeringsregler, texturval och möjligheten att avstå skiljer sig. Publicerade procentsatser är jämförelsemått och ger inget facit för enskilda motioner.

## Reproduktion från projektroten

Använd Pythonmiljön i V6 för omträning. synthetic.json.gz innehåller de lokala modellsvaren. För en ny generering används generate.mjs med node-llama-cpp 3.22.4 i lab och GGUF-filerna med angivna kontrollsummor. Kör en gång per modell med argumenten llama8, qwen7 och llama3 i en separat arbetskopia utan sparade modellsvar. GPU-körningar kan ge olika svar.

```sh
python scripts/v6/data.py
python scripts/v7/audit.py
python scripts/v7/retrain.py
python scripts/v7/test.py
```

Vid löpande analys räcker Pythons standardbibliotek och de sparade modellvikterna. Webbplatsen använder en statisk JSON-fil utan anrop till en betald tjänst.
