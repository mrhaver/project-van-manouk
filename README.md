# Zolderkast

Een kleine web-app om bij te houden welke (kinder)kleding er op zolder ligt.

- **Foto** maken of uploaden per kledingstuk (wordt automatisch verkleind)
- **Soort** (trui, broek, romper, jas, …), **maat** (44 t/m 152, of zelf iets invullen), **seizoen** (zomer / winter / hele jaar) en **aantal**
- **Kasten**: maak er zoveel als je wilt, bv. per kind of per doos
- **Labels** en een notitie voor de rest (#feestje, "vlekje op mouw", …)
- **Overzicht per maat**: "Maat 86: 4 × broek, 2 × trui". Tik op een maat om alleen die te zien
- Filteren op kast, maat, seizoen en soort, en zoeken op label of notitie. Items voor *hele jaar* tellen mee bij zomer én winter
- **Opslaan + volgende** onthoudt maat, seizoen en kast, zodat je snel een hele doos kunt invoeren
- **Backup** downloaden en terugzetten (ook om alles naar een ander apparaat te zetten)

Alles wordt alleen op het apparaat zelf bewaard (IndexedDB in de browser); er is geen server of account.
De app werkt ook offline en kan op het beginscherm van een telefoon gezet worden.

## Lokaal draaien

Het zijn gewone statische bestanden, zonder build-stap:

```bash
python3 -m http.server 8000
```

Open daarna http://localhost:8000.
