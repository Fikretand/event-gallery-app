# Dio 2: Profil

Cilj: od svakog nalaza profil uz koji se može napisati poruka koja zvuči kao da smo saslušali
osobu.

## Po leadu (segmenti fotograf, lokacija, planer)

1. **Otvori profil** (link, bio, link u bio, zadnje objave). Dopuni: ime, firma, uloga, grad,
   web, pratioci.
2. **Tri polja, svako doslovno iz objava, komentara ili bio:**
   - `problem`: šta smeta, košta, ne radi. Npr. „opet mi je klijent pisao da je link istekao“
   - `zelja`: cilj, šta žele postići. Npr. „ove sezone hoću da isporučim sve za dvije sedmice“
   - `prigovor`: loše iskustvo, sumnja, razlog zašto do sada nisu kupili. Npr. „gosti neće
     instalirati nikakvu aplikaciju“
   Ako nečega nema, polje ostaje prazno. Ne izvodi želju iz problema i ne predstavljaj je kao citat.
3. **Signal:** `da`, ako osoba aktivno traži rješenje, upravo otvara/širi posao ili poredi
   alate. Inače `ne`.
4. **Ko odlučuje?** U `uloga`. Kod stranica firmi potraži osobu iza (web, „o nama“, LinkedIn).

Ako lead ima više citata, najjači ide u `problem`, drugi u `zelja` ili `prigovor`.

## Segment par

Ništa se ne dopunjava. Ostaju samo `objava_url`, `datum`, `citat`, `kanal = javni-odgovor`.

## Mnogo leadova

Od 30 naviše radi u paketima po 20 i snimi datoteku poslije svakog paketa. U Claude Codeu
subagenti smiju paralelno raditi po paket samo ako ih vlasnik traži.

Zatim `leads.py score` i jedan red s raspodjelom (iznad 70, 40–70, ispod 40).

## Prikaz u chatu

Top 5 kao kartice:

```
Studio Primjer, Instagram, score 90
PROBLEM   „opet mi je klijent pisao da je WeTransfer link istekao“
ŽELJA     „ove sezone hoću da isporučim sve za dvije sedmice“
PRIGOVOR  „gosti neće instalirati nikakvu aplikaciju“
KONTAKT   info@studioprimjer.ba (kontakt stranica)
```
