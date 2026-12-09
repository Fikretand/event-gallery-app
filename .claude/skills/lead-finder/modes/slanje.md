# Dio 4: Slanje

Cilj: svaka poruka počinje onim što je osoba sama rekla, pa se čita kao odgovor, ne kao reklama.
Šabloni po segmentu su u `references/confetti.md`.

## Pošiljalac (jednom)

Ako već nije poznato, u jednoj poruci pitaj vlasnika:
1. Ime koje potpisuje (ide u `FROM_NAME`) i adresa s koje se šalje (`FROM_EMAIL`).
2. Šta osoba treba uraditi (primjer galerije, probni period, kratki poziv) i link.
3. Za `lokacija` / `planer`: šta se tačno nudi (vidi napomenu u `references/confetti.md`).
4. Pravi rezultat ili referenca, ako postoji (inače bez; nikad izmišljeno).

**Adresa za slanje:** ne šalji hladne mailove s adrese ni domene preko koje idu transakcijski
mailovi (Resend: kodovi za popust, vodič) i podrška: ako primaoci prijave spam, pati i ta pošta.
Preporuka: posebna adresa, idealno na poddomeni (npr. `ime@hello.confetti.ba`) s vlastitim
SPF/DKIM/DMARC. Odluka i podešavanje su na vlasniku; dok toga nema, rade se samo nacrti.

## Poruka po leadu

50–90 riječi:
1. **Pozdrav** s imenom, ako je poznato.
2. **Njihov citat:** „napisali ste: „{problem}““ (skraćuj samo na rubovima).
3. **Most:** jedna rečenica šta Confetti radi baš protiv toga. Ako postoji prigovor, preuzmi ga
   direktno.
4. **Malo pitanje:** „Da Vam pošaljem primjer galerije?“
5. Potpis i odjavu **ne piši**: `posalji.py` ih dodaje.

**Naslov:** najviše šest riječi, iz njihove teme. **DM:** ista poruka, najviše 300 znakova,
bez naslova. **Par:** samo javni odgovor iz šablona, objavljuje ga vlasnik sam.

## Odobrenje i slanje

1. Sve poruke upiši u CSV (`naslov`, `poruka`, `kanal`, `status = nacrt`) i prvih pet pokaži u chatu.
2. Vlasnik odobrava, npr. „Pošalji sve fotografe iznad 70“. **Bez toga se ništa ne šalje**, i
   odobrenje važi samo za tu seriju.
3. Slanje najjačim dostupnim putem:
   - **Gmail konektor:** samo nacrti u sandučetu, pa vlasnik šalje sam. Ne šalji s ličnog
     Gmaila vlasnika bez izričitog traženja.
   - **Claude Code, SMTP:** prvo pregled, pa slanje:
     ```bash
     python3 .claude/skills/lead-finder/scripts/posalji.py lead-podaci/leads.csv --min-score 70
     python3 .claude/skills/lead-finder/scripts/posalji.py lead-podaci/leads.csv --min-score 70 --posalji
     ```
     Pristup iz varijabli `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `FROM_NAME`,
     `FROM_EMAIL` ili iz `lead-podaci/.env` (ignorisan u gitu). Lozinku vlasnik upisuje sam,
     nikad kroz chat.
   - **DM:** Claude ne može slati DM na Instagramu, TikToku ni Facebooku. Daj listu DM tekstova
     s linkom profila, za kopiranje.
4. Poslije slanja `status = poslano` i `poslano`; greške `status = greska`.

## Odjave i odgovori

Ko odgovori „odjava“ (ili išta slično): adresa u `lead-podaci/odjave.txt`, red na
`status = odjava`. Ko odgovori bilo šta drugo: `status = odgovor`, i taj se više ne dira
automatski; odgovara vlasnik.

## Tempo

`posalji.py` šalje najviše 30 dnevno s pauzom 60–180 sekundi (`--dnevno`, `--min-pauza`,
`--max-pauza`). Nova adresa: prve dvije sedmice 10–15 dnevno.

## Podsjetnici

Na zahtjev, nakon 4 i 10 dana po jedan kratak, samo za `status = poslano` bez odgovora, svaki s
nečim novim (vidi `references/confetti.md`). Nikad više od dva.
