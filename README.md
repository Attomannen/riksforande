# Riksförande

Följ hur varje riksdagsledamot röstar, partiernas linjer, avvikare och propositioner som väntar på beslut.

**Öppna appen:** https://attomannen.github.io/riksforande/

Data från [Riksdagens öppna data](https://data.riksdagen.se/). Tjänsten är inte kopplad till Sveriges riksdag.

## Fulltextanalys på svenska

Kostnadsfri kontroll med Node 24. Kör `node scripts/test-views.mjs` och
`node scripts/scan.mjs HE0334 HE0321 HE031`. Det andra kommandot hämtar
offentliga dokument från riksdagen och uppskattar kostnaden utan att
skicka text till Copyleaks.

### Betald körning (avstängd från början)

I GitHub under Settings → Secrets and variables → Actions lägger du till
COPYLEAKS_EMAIL och COPYLEAKS_KEY som secrets. Ange COPYLEAKS_MAX_REQUESTS
som ett positivt heltal bland variablerna. Sätt COPYLEAKS_ENABLED till true
för att aktivera dagliga och manuella körningar på main. Ta bort variabeln
för att stoppa nya körningar. Gränsen gäller antal anrop per körning, inte
kostnad. Varje påbörjat block om 250 ord i varje textdel kostar en kredit.
Se [Copyleaks](https://docs.copyleaks.com/concepts/products/ai-detector-api).
Avbrutna körningar utan sparad commit kan orsaka ny debitering.

Skriptet söker årsvis bakåt till 1867, hoppar över skrivelser och separata
budgetkapitel och läser huvudhandlingens HTML. Bilder, externa bilagor och
PDF-filer ingår inte. Ofullständig HTML eller OCR kan påverka resultatet.
Dokument utan läsbar propositionstext loggas och prövas igen. Texten delas
utan överlapp. Resultaten viktas efter antal ord och visas först när alla
delar är klara. Procenttalet är ingen sannolikhet för AI-författarskap.

Delresultat i scripts/progress.json återanvänds om texten är oförändrad.
Färdiga analyser i assets/copyleaks.json sparas per dokument-id. Radera
posten för att analysera en ändrad handling igen. Webbplatsen läser från
main och använder den publicerade kopian som reserv. Bevara ändringarna
vid ny publicering från källprojektet.
