# Radna datoteka lead-podaci/leads.csv

Jedan red po leadu. Zarez, UTF-8, prvi red su nazivi kolona. `scripts/leads.py init` pravi
datoteku s ovim kolonama. Folder `lead-podaci/` je u `.gitignore` i nikad se ne commita.

| Kolona | Dio | Sadržaj |
|---|---|---|
| `id` | Scraper | Redni broj, dodjeljuje `leads.py` |
| `segment` | Scraper / Profil | fotograf, lokacija, planer, par |
| `platforma` | Scraper | instagram, tiktok, facebook, linkedin, x, reddit, forum, web, maps |
| `handle` | Scraper | Korisničko ime bez @ (prazno za `par`) |
| `ime` | Scraper / Profil | Ime osobe ili naziv profila (prazno za `par`) |
| `firma` | Profil | Studio, sala, agencija |
| `uloga` | Profil | vlasnik, fotograf, menadžer sale… |
| `grad` | Profil | Sarajevo, Mostar… |
| `profil_url` | Scraper | Link profila (prazno za `par`) |
| `web` | Profil | Web firme iz bio ili profila |
| `objava_url` | Scraper | Link objave ili komentara sa citatom |
| `datum` | Scraper | Datum objave, GGGG-MM-DD |
| `citat` | Scraper | Rečenica o kojoj se radi, doslovno |
| `problem` | Profil | Problem njihovim riječima |
| `zelja` | Profil | Želja ili cilj njihovim riječima |
| `prigovor` | Profil | Prigovor, loše iskustvo ili sumnja, doslovno |
| `signal` | Profil | da / ne, uz rečenicu („može li neko preporučiti…“) |
| `pratioci` | Scraper | Broj, ako je poznat |
| `score` | `leads.py score` | 0–100 |
| `email` | E-mail | Adresa (nikad za `par`) |
| `email_izvor` | E-mail | impresum, kontakt, profil, web, obrazac |
| `email_status` | E-mail | pronadjen, pogodjen, nema |
| `naslov` | Slanje | Naslov poruke |
| `poruka` | Slanje | Tekst poruke, bez potpisa (potpis dodaje `posalji.py`) |
| `kanal` | Slanje | email, dm, javni-odgovor |
| `status` | Slanje | novo, nacrt, poslano, greska, odgovor, odjava |
| `poslano` | Slanje | Vrijeme slanja |
| `dodano` | `leads.py add` | Datum dodavanja (za brisanje nakon 90 dana) |

## Score (računa `leads.py score`)

| Dio | Bodova |
|---|---|
| Citat problema postoji | 30 |
| Signal kupovine | 20 |
| Želja ili prigovor postoji | 10 |
| Objava mlađa od 30 / 90 dana / starija | 20 / 10 / 0 |
| Kontakt: e-mail pronađen / pogođen / nema | 20 / 8 / 0 |

## Format nalaza za `leads.py add`

Jedan JSON po redu (JSONL). Obavezni su samo `platforma` i `citat`; sve ostale kolone smiju doći.

```json
{"segment": "fotograf", "platforma": "instagram", "handle": "studio.primjer", "ime": "Studio Primjer", "profil_url": "https://instagram.com/studio.primjer", "objava_url": "https://instagram.com/p/xyz", "datum": "2026-11-28", "citat": "Opet mi je klijent pisao da je WeTransfer link istekao"}
```

Za `par` samo ovo: `{"segment": "par", "platforma": "facebook", "objava_url": "...", "datum": "...", "citat": "..."}`.

Duplikate `leads.py` prepoznaje po platformi + handleu, inače po linku objave. Kod duplikata
dopunjava prazna polja, postojeća ne mijenja.
