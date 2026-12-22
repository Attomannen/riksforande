# V3 – försök med flera språkmodeller

Webbplatsen använder v2. V3 klarade inte båda målen, över 90 % upptäckta AI-avsnitt och under 1 % falska positiva i varje historiskt prov. [Fullständigt resultat](evaluation.json) och [val av modell](selection.json).

| Mått | V2 | V3 |
|---|---:|---:|
| Upptäckta AI-avsnitt | 111/260 (42,69 %) | 200/260 (76,92 %) |
| Ursprungligt prov | 84/151 | 119/151 |
| Gemma | 18/60 | 60/60 |
| Llama, helt utanför träningen | 9/49 | 21/49 |
| Historiska avsnitt 2019–2021 | 188/23 571 (0,80 %) | 171/23 571 (0,73 %) |
| Historiska avsnitt januari–september 2022 | 693/52 813 (1,31 %) | 567/52 813 (1,07 %) |
| Propositioner med minst en träff i de två proven | 77/112 | 87/112 |

Ett avsnitt omfattar normalt 60 ord. Historiska texter antas vara mänskligt skrivna. Flera avsnitt kommer från samma dokument. En träff kan inte fastställa författarskap. Bland offentliga exempel i [källförteckningen](../TRAINING.md) upptäcktes 60/77, varav 41/41 från Kolada som även bidrog med andra kommuner till träningen. De övriga 19/36 inkluderar redigerade texter. Inga bekräftat AI-skrivna propositioner ingår som positiva exempel. De tio äldre syntetiska testavsnitten i ai-test.txt missades helt av v3.

## Metod

400 lokala utkast baserades på historiska propositioner. Texterna i additional.jsonl är syntetiska och kan innehålla fel. Efter språk-, kopierings- och strukturkontroller återstod 234 avsnitt från Gemma 3, 49 från Llama 3.2 och 149 från Liquid LFM2.5. Svenska formuleringar är ibland onaturliga. På grund av språkfel uteslöts Liquid före modellvalet och utvärderades separat (26/43 i v3).

Träning på 2000–2012 och val på 2013–2015 med lika vikt per positiv källa gav en linjär SVM med teckenföljder på tre och fyra tecken samt en logistisk stilmodell. Slutlig träning på 2000–2015 omfattade 9 896 historiska avsnitt och 663 positiva från Qwen, Gemma, Kolada och tidigare syntetiska exempel. Gränsen sattes vid percentil 99,3 på 2016–2018. Prov från 2019–2021 återanvänder v2:s jämförelsematerial. Ett extra prov togs jämnt ur 2022 års lista före oktober utan nummer 1. Vid fortsatt utveckling behövs nya oberoende prov.

## Upprepa från projektroten

Node 24 och curl behövs. Testa den sparade modellen lokalt med `node scripts/v3/test.mjs`. Ingen betald tjänst eller GPU behövs för klassificering. För träning i en separat Pythonmiljö med internetåtkomst till källdokumenten körs följande kommandon.

```sh
mkdir lab
python -m pip install numpy==2.5.5 scipy==1.18.1 scikit-learn==1.10.0 pypdf==6.21.4
python scripts/sources.py
node scripts/v3/dataset.mjs history
node scripts/v3/dataset.mjs fresh
node scripts/v3/dataset.mjs ai
python scripts/v3/fit.py --dev
python scripts/v3/fit.py --final
node scripts/v3/parity.mjs
node scripts/v3/test.mjs
```

För att skapa egna utkast kan du efter historiksteget installera beroendena i scripts/generator med npm och hämta GGUF-filerna enligt Hugging Face-namn och SHA-256 i [multi.mjs](../generator/multi.mjs). Följ respektive modelllicens. Lägg dem i lab som gemma.gguf, liquid.gguf och llama.gguf. Kör `node scripts/generator/multi.mjs gemma` och upprepa med liquid och llama på en Vulkan-kompatibel GPU. Kör sedan `node scripts/v3/prepare.mjs` före ai-steget. Detta skriver över additional.jsonl. Slumpmässig generering ger andra resultat.
