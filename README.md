# Riksförande

Följ hur varje riksdagsledamot röstar, partiernas linjer, avvikare och propositioner som väntar på beslut.

**Öppna appen:** https://attomannen.github.io/riksforande/

Data från [Riksdagens öppna data](https://data.riksdagen.se/). Tjänsten är inte kopplad till Sveriges riksdag.
## Experimentell textanalys

SlopTotal saknar kalibrering för svenska. Råpoängen är varken en sannolikhet
eller bevis på AI-användning. Inga propositioner klassas som AI-skrivna.

GitHub Actions kör `node scripts/scan.mjs` dagligen (Node 24). Skriptet går
igenom samma tre riksmöten som webbplatsen, nyast först, högst 20 nya
propositioner per körning. Skrivelser och enskilda budgetkapitel utelämnas.
Saknad eller för kort HTML prövas igen vid nästa körning. Befintliga resultat
sparas per dokument-id. Ta bort posten för att göra om en analys.

Från riksdagens HTML tas taggar, skript och stilblad bort och blanktecken
slås ihop. Upp till 4 000 tecken från första träffen på ”Propositionens
huvudsakliga innehåll” eller annars från början skickas till
[SlopTotal](https://sloptotal.com/detect/ai-detector-api/) via /api/quick-score.
Utdraget kan innehålla lagtext och tabeller. Tjänsten kan lagra inskickad text.
Endast offentliga dokument används. Inga besökartexter skickas.
Ange SLOPTOTAL_URL för egen server och LIMIT för annan körstorlek.
Resultaten i assets/sloptotal.json hämtas från main med webbplatsens
medföljande kopia som reserv. Vid ny publicering från källprojektet måste
ändringarna i denna publiceringsgren bevaras.
