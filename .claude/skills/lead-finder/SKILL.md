---
name: lead-finder
description: "Nalazi kupce za Confetti na društvenim mrežama i piše im. Četiri dijela: Scraper (Instagram, TikTok, Facebook grupe, LinkedIn, Reddit, forumi: ljudi i firme koji javno pišu o problemu koji Confetti rješava), Profil (problem, želja i prigovor svakog leada njegovim riječima), E-mail (kontakt sa weba i profila firme) i Slanje (jedna lična poruka po leadu, polazeći od onoga što je osoba sama napisala; slanje tek uz odobrenje). Koristi ga kad neko napiše /lead-finder ili traži leadove, listu kupaca, nove klijente, fotografe za Confetti, outreach, akviziciju, hladne mailove, partnere (sale, planere), i na engleskom: find leads, lead list, prospects, outreach."
---

# Lead-finder za Confetti

Prilagođeno iz „lead-finder“ skilla Christophera Thanischa (MIT, vidi `LICENSE`). Ponuda,
segmenti, plan pretrage i šabloni poruka su već napisani za Confetti u
`references/confetti.md`, pa korak „razumjeti ponudu sa weba“ otpada: čitaj tu datoteku.

`/lead-finder` → lista ljudi i firmi koji upravo javno pišu o problemu koji Confetti rješava, uz
svaki lead: problem, želja i prigovor njihovim riječima, kontakt i gotova poruka.

## Četiri dijela

| Dio | Šta radi | Uputstvo |
|---|---|---|
| **Scraper** | Traži objave, komentare i profile u kojima se problem stvarno pojavljuje | `modes/scraper.md` |
| **Profil** | Od svakog nalaza pravi profil: problem, želja, prigovor, doslovno, sa izvorom i scoreom | `modes/profil.md` |
| **E-mail** | Kontakt adresa firme sa weba, stranice za kontakt i profila | `modes/email.md` |
| **Slanje** | Poruka po leadu s njegovim citatom; šalje se tek kad vlasnik odobri | `modes/slanje.md` |

Bez dodatnog uputstva idu sva četiri redom, a Slanje staje na nacrtima dok vlasnik ne odobri.
Ako vlasnik traži samo jedan dio („nađi samo mailove za ovu listu“), radi samo taj.

## Pokretanje: koji segment

`/lead-finder` bez ičega = segment **fotograf** (najveća vrijednost: Solo/Pro pretplata, B2B,
i oni donose parove). Ostali: `/lead-finder lokacija`, `/lead-finder planer`, `/lead-finder par`.
Šta je koji segment i šta se kome smije poslati: `references/confetti.md`.

## Radna datoteka

Sve ide u **`lead-podaci/leads.csv`** u korijenu repoa. Folder `lead-podaci/` je u `.gitignore`:
u njemu su lični podaci, **nikad ga ne commitaj** i ne kopiraj ga van tog foldera. Kolone su u
`references/shema.md`. Skripte su u `.claude/skills/lead-finder/scripts/` (dalje: `$S`).

```bash
S=.claude/skills/lead-finder/scripts
python3 $S/leads.py init lead-podaci/leads.csv
python3 $S/leads.py add lead-podaci/leads.csv lead-podaci/nalazi.jsonl   # novi nalazi, bez duplikata
python3 $S/leads.py score lead-podaci/leads.csv
python3 $S/leads.py stats lead-podaci/leads.csv
python3 $S/leads.py export lead-podaci/leads.csv --min-score 60 --out lead-podaci/top.csv
python3 $S/leads.py ocisti lead-podaci/leads.csv --dana 90               # stari bez odgovora van
```

## Gdje radi

| Okruženje | Scraper | E-mail | Slanje |
|---|---|---|---|
| **Claude aplikacija** | Web pretraga + otvaranje stranica, desetine do par stotina leadova | Otvaranje weba i kontakt stranice | Gmail konektor (nacrt) |
| **Claude Code** | Isto, plus `$S/apify_scrape.py` za hiljade objava (treba `APIFY_TOKEN`) | `$S/nadji_email.py` za cijelu listu | `$S/posalji.py` preko SMTP-a |

Na početku tiho provjeri šta postoji (web pretraga, otvaranje stranica, mreža za skripte, mail
konektor, `APIFY_TOKEN`, SMTP varijable) i uzmi najjači put. Ako nešto fali za traženi obim,
reci u jednoj rečenici šta bi to otključalo i radi dalje s onim što ima. U cloud sesiji mreža
može blokirati Apify ili tuđe webove: to je postavka okruženja, ne greška skripte.

## Pravila za sve dijelove

- **Doslovne riječi.** Citati se prenose tačno, s linkom i datumom. Nikad prepričano, nikad
  izmišljeno. Bez citata nema leada.
- **Samo pravi pogoci.** Lead treba objavu, komentar ili profil u kojem se problem ili signal
  kupovine stvarno pojavljuje.
- **Novo prije starog.** Prvo objave iz zadnjih 90 dana; starije samo ako novih nema dovoljno, i
  tada nižim scoreom.
- **Pogođena adresa nije pronađena.** Adresa izvedena iz obrasca ima `email_status = pogodjen`
  i `posalji.py` je bez `--i-pogodjene` preskače.
- **Privatne osobe se ne zatrpavaju mailovima.** Segment `par` nikad ne dobija e-mail ni
  neželjeni DM; samo javni odgovor tamo gdje su sami pitali za preporuku, potpisan kao Confetti
  (detalji u `references/confetti.md`).
- **Nikad se ne predstavljamo kao neko drugi.** Svaka poruka i svaki javni odgovor jasno kaže da
  dolazi od Confettija. Nema lažnih „zadovoljnih gostiju“ ni izmišljenih preporuka.
- **Ništa ne ide van bez odobrenja vlasnika**, za svaku seriju posebno.
- **Računanje i sortiranje kodom**, ne napamet (score, duplikati, brojanje).
- **Cijene i probni period** čitaj iz `src/lib/pricing.ts` i `src/lib/constants.ts` u trenutku
  pisanja poruke, nikad iz sjećanja ili iz ove datoteke.
- **Napredak vidljiv:** poslije svakog dijela jedan red, npr. „Scraper: 212 nalaza na 4
  platforme, 148 nakon duplikata“.
- Jezik poruka: bosanski, ijekavica, spaced en dash „ – “, nikad „—“ (pravilo iz CLAUDE.md).

## Predaja

1. `lead-podaci/leads.csv` (ili `top.csv`) ostaje u folderu; vlasniku daj putanju.
2. U chatu: top 5 kao kartice (ime, platforma, score, citat problema, kontakt) i jedan red
   brojki (nalazi, leadovi, s e-mailom, poruke spremne).
3. Jedna rečenica za sljedeći korak, npr. „Pošalji 25 poruka fotografima sa scoreom iznad 70.“
