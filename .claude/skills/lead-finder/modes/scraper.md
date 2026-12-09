# Dio 1: Scraper

Cilj: što više pravih nalaza u kojima ljudi svojim riječima opisuju problem iz
`references/confetti.md` ili traže ono što Confetti nudi.

## 1. Plan pretrage

Gotov je u `references/confetti.md` (fraze, signali, hashtagovi, platforme, konkurencija,
primjeri upita). Prije pokretanja uzmi samo dio za traženi segment, prikaži ga u kratkoj
tabeli i kreni. Dopuni ga ako vlasnik da nove fraze ili gradove.

## 2. Pretraga

### Put A: web pretraga (dostupna svuda)

Upiti po platformi sa `site:`, svaki s jednom frazom problema ili signalom (primjeri u
`references/confetti.md`). Za svaki pogodak otvori stranicu, izvuci citat doslovno, zabilježi
handle, link profila, link objave i datum. Stranice koje se ne otvaraju bez prijave uzmi s
tekstom iz rezultata pretrage i ostavi `datum` prazan.

Za segment `fotograf` i `lokacija` dobro radi i obrnuto: nađi studio/salu (Google Maps,
Instagram, web), pa u njihovim objavama i komentarima traži citat. Studio koji nema nijedan
citat o problemu nije lead, nego samo adresa; takve ne dodaji.

Cilj po pokretanju u aplikaciji: dok ne bude 50 upotrebljivih nalaza ili dok se upiti ne
potroše. Upite šalji paralelno gdje može.

### Put B: Apify (Claude Code, hiljade objava)

Ako postoje `APIFY_TOKEN` i mreža prema `api.apify.com`:

```bash
python3 .claude/skills/lead-finder/scripts/apify_scrape.py \
  --plan .claude/skills/lead-finder/references/plan-pretrage.json \
  --out lead-podaci/nalazi.jsonl --limit 300
```

`filter` su korijeni riječi: ostaju samo nalazi čiji tekst sadrži bar jedan. Zatim Claude čita
filtrirane nalaze, svakom dodaje `segment` i zadržava samo one gdje je problem stvarno prisutan.

Bez tokena: put A, i jednom reci da Apify token (apify.com, besplatna kvota) diže obim na
hiljade profila. Token ide u okruženje kao tajna, nikad u chat ni u repo.

## 3. Unos

Nalaze snimi kao JSONL (format u `references/shema.md`) u `lead-podaci/` i pokreni
`leads.py add`. Zatim jedan red: nalazi, platforme, leadovi nakon duplikata.

## Kvalitet

- Nalaz bez doslovnog citata se ne uzima.
- Izbaci one koji sami prodaju isto (aplikacije za slike gostiju, platforme za galerije), osim
  ako vlasnik traži partnere.
- Izbaci botove, nagradne igre i komentare od samih emojija.
- Za `par`: samo objave u kojima su sami pitali za rješenje; bez imena i profila.
