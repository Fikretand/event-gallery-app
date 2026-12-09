# Dio 3: E-mail

Cilj: adresa na koju je **firma sama tražila upite**. Samo segmenti fotograf, lokacija, planer;
za `par` se adrese ne traže.

## Redoslijed izvora

1. **Profil i bio:** dugme za e-mail, adresa u bio, link-in-bio stranica.
2. **Web iz profila:** početna, `/kontakt`, `/contact`, `/o-nama`, `/about`, `/impresum`,
   `/tim`. Zajednička adresa firme (`info@`, `kontakt@`, `booking@`) je za B2B sasvim u redu.
3. **Obrazac:** samo ako nema nijedne objavljene adrese a ime je poznato (`ime@`,
   `ime.prezime@`); označi `pogodjen`. `posalji.py` takve preskače bez `--i-pogodjene`, i
   preporuka je da ih ne koristiš: odbijeni mailovi kvare reputaciju domene.
4. **Ništa:** `email_status = nema`, `kanal = dm`. Slanje tada piše DM umjesto maila.

## Sa skriptom

```bash
python3 .claude/skills/lead-finder/scripts/nadji_email.py --csv lead-podaci/leads.csv
python3 .claude/skills/lead-finder/scripts/nadji_email.py --domena studioprimjer.ba --ime "Amra Hodžić"
```

Skripta otvara stranice iznad, otkriva zapise tipa `ime [at] firma [dot] ba`, daje prednost
ličnoj pred zajedničkom adresom, provjerava MX zapis domene i upisuje `email`, `email_izvor`,
`email_status`.

## Bez skripte

Iste stranice otvori alatom za stranice i izvuci adresu. Do 10 otvaranja paralelno.

## Poslije

Jedan red: „E-mail pronađen: 46, pogođen: 3, nema: 21 (idu kao DM)“. Zatim ponovo
`leads.py score`, jer kontakt ulazi u score.
