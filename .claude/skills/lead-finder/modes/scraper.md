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

**Ograničenje za segment `par` (provjereno 2026-12-17):** web pretraga ne vidi Facebook grupe,
komentare na Instagramu ni TikToku, a baš tu parovi pitaju. Na forum.hr i Redditu nema svježih
pitanja, a upiti vraćaju samo stranice konkurencije. Za parove zato radi ovo:
1. Vlasnik u Facebook grupama za vjenčanja (prijavljen, svojim nalogom) traži unutar grupe
   fraze iz `references/confetti.md` i šalje Claudeu tekst objave + link (ili screenshot).
2. Claude za svaku provjeri da je pitanje stvarno, upiše je u CSV (`segment = par`, samo link,
   citat, datum) i napiše odgovor po šablonu.
3. Ili Apify (put B): `apify_scrape.py --platforme tiktok` nađe videe, pa
   `apify_komentari.py` povuče komentare ispod njih. **Probano 2026-12-17:** 60 TikTok videa za
   4 upita (skoro svi od firmi, ~15 regionalnih konkurenata), pa komentari sa 14 regionalnih:
   ukupno samo 10 komentara i nijedan par koji traži aplikaciju. Trošak 0,24 $. Regionalni
   parovi ovo javno skoro ne pitaju; ponovi kad konkurencija i Confetti imaju više pregleda,
   ili radi s objavama koje vlasnik nađe u grupama.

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

### Fotografi: ciljna lista umjesto citata (provjereno 2026-12-17)

Instagram hashtagovi (`plan-pretrage.json`, 300 objava, ~0,80 $) pa profili
(`apify/instagram-profile-scraper`, 0,0026 $ po profilu) daju fotografe iz BiH s biom, webom
i ponekad e-mailom, ali **nijedan ne piše o problemu** u objavama. Zato ih ne stavljaj u
`leads.csv` kao da imaju citat: idu u `lead-podaci/ciljne-firme-bih.csv` (segment, handle,
grad, web, e-mail iz bia, bio), a poruka im počinje od njihovog rada, ne od „napisali ste“.
E-mail iz bia je rijedak (2 od 26); web stranice traže mrežni pristup tim domenama.

## 3. Unos

Nalaze snimi kao JSONL (format u `references/shema.md`) u `lead-podaci/` i pokreni
`leads.py add`. Zatim jedan red: nalazi, platforme, leadovi nakon duplikata.

## Kvalitet

- Nalaz bez doslovnog citata se ne uzima.
- Izbaci one koji sami prodaju isto (aplikacije za slike gostiju, platforme za galerije), osim
  ako vlasnik traži partnere.
- Izbaci botove, nagradne igre i komentare od samih emojija.
- Za `par`: samo objave u kojima su sami pitali za rješenje; bez imena i profila.
