# Confetti: ponuda, segmenti, plan pretrage, šabloni

Ovo zamjenjuje „Korak 0“ originalnog skilla. Izvori: CLAUDE.md, `src/lib/i18n/bs.ts`
(`forPhotographers`, `forCouples`), `src/lib/pricing.ts`, `src/lib/constants.ts`.
Brojke (cijene, probni period, limiti) se **uvijek čitaju iz koda** kad se piše poruka.

## Ponuda u pet redova

1. **Šta:** gosti skeniraju QR na događaju i pošalju slike i video sa svog telefona, bez
   aplikacije i naloga; sve završi u jednoj privatnoj galeriji (link + opcionalni PIN).
2. **Za koga:** fotografi vjenčanja i događaja (Solo/Pro pretplata), parovi i organizatori
   jednog događaja (One Event, jednokratno). Tržište: BiH prvo, zatim region (HR, SRB, CG).
3. **Problem, riječima kupca:** „slike od gostiju su razbacane po WhatsApp grupama“, „niko nam
   nije poslao slike sa svadbe“, „WeTransfer link je istekao“, „Drive je pun“, „klijenti stalno
   pitaju kad će slike“.
4. **Rezultat:** sve slike gostiju na jednom mjestu, uredno, privatno; fotograf predaje jednu
   galeriju koja izgleda premium; QR kartica (i štampana na stalku iz radnje).
5. **Signali kupovine:** „ima li neka aplikacija da gosti ubace slike“, „kako skupiti slike od
   gostiju“, „preporuka za online galeriju“, „tražim alternativu za Pixieset / Pic-Time /
   WeTransfer“, „QR kod za slike na vjenčanju“, „otvaram studio“, „sezona vjenčanja 2027“.

## Segmenti

| Segment | Ko | Plan | Kanal | Cilj poruke |
|---|---|---|---|---|
| `fotograf` | Fotografi i snimatelji vjenčanja/događaja, studiji | Solo / Pro | **e-mail** na adresu firme, ili DM | Proba bez kartice, ili primjer galerije |
| `lokacija` | Sale za vjenčanja, restorani, hoteli s banket salom | partnerstvo | e-mail firme | Razgovor o partnerstvu (vidi napomenu) |
| `planer` | Wedding planeri, dekoracija, DJ/bend, foto-booth | partnerstvo / preporuka | e-mail firme, ili DM | Razgovor o preporuci parovima |
| `par` | Mladenci, slavljenici, organizatori jednog događaja | One Event | **samo javni odgovor** gdje su pitali | Link na vodič ili početnu |

**Napomena za `lokacija` i `planer`:** uslovi partnerstva (provizija? partnerska ponuda u
`/admin/partners`? popust za njihove parove? stalci sa QR karticom iz radnje?) još nisu
definisani. Prije prvog slanja ovim segmentima pitaj vlasnika šta se nudi, i ništa ne obećavaj
što nije dogovoreno.

## Šta se kome smije poslati (pravila, ne preporuke)

- **Fotografi, lokacije, planeri (B2B):** e-mail samo na adresu koju je firma **sama javno
  objavila** za upite (web, kontakt stranica, profil). Jedna poruka plus najviše dva kratka
  podsjetnika. Svaka poruka kaže ko piše i kako se odjaviti (`posalji.py` to dodaje sam).
  Odjava se poštuje odmah i zauvijek (`lead-podaci/odjave.txt`).
- **Parovi (privatne osobe): bez e-maila i bez neželjenih DM-ova.** Ni lista s njihovim
  podacima se ne gradi. Dozvoljeno: javni odgovor ispod objave u kojoj su **sami pitali** za
  rješenje (npr. u Facebook grupi za vjenčanja), poslan rukom od strane vlasnika, sa jasnim
  „ja sam iz Confettija“. U CSV ide samo link objave, citat i datum; bez imena, bez profila.
- **Hrvatska i ostatak EU:** strožija pravila za e-mail marketing (posebno kad je fotograf
  obrt, tj. fizička osoba). Dok vlasnik ne provjeri s pravnikom, za HR/EU koristi samo DM ili
  kontakt obrazac firme, ne e-mail.
- **BiH:** novi Zakon o zaštiti ličnih podataka (usklađen s GDPR-om) traži zakonit osnov,
  obavještenje i pravo prigovora. Osnov za B2B je legitimni interes; Politika privatnosti
  (`src/lib/legal.ts`) za sada ne spominje ovu obradu. Vlasnik to treba dodati i dati pravniku
  na pregled prije većeg slanja (vidi i CLAUDE.md §5.4).
- **Čuvanje:** lead bez odgovora se briše nakon 90 dana (`leads.py ocisti`); `odjave.txt`
  ostaje (samo adresa), da se nikome ne piše ponovo.

## Plan pretrage

### Fraze problema (BHS, kako ljudi stvarno pišu)

Fotografi:
- „gosti mi šalju slike preko WhatsAppa“, „slike gostiju razbacane“
- „kako poslati galeriju klijentu“, „kako isporučiti slike mladencima“
- „WeTransfer link istekao“, „istekao link za slike“
- „Google Drive pun“, „nemam više mjesta na Drivu“
- „klijenti stalno pitaju kad će slike“
- „tražim platformu za online galerije“, „online galerija za klijente“
- „Pixieset alternativa“, „Pic-Time skup“, „ShootProof“
- „QR kod za slike gostiju“, „guest upload“
- „slike sa svadbe od gostiju“

Parovi (samo za javni odgovor):
- „kako skupiti sve slike od gostiju sa vjenčanja“ / „sa svadbe“
- „ima li neka aplikacija da gosti ubace slike“
- „QR kod na stolovima za slike“
- „gosti nisu poslali slike“, „nemamo slike od gostiju“
- „preporuka aplikacija slike svadba“, „album od slika gostiju“
- ekavica za Srbiju: „venčanje“, „kako sakupiti slike od gostiju sa venčanja“

Lokacije i planeri:
- „sezona vjenčanja“, „slobodni termini 2027“, „nova sala“, „otvaramo“
- „ideje za vjenčanje“, „dekoracija stolova“, „foto kutak“, „photo booth“

### Signali kupovine (5–10)

„može li neko preporučiti“, „ima li neko iskustva sa“, „koju aplikaciju koristite za“,
„tražim alternativu“, „otvorio/la sam studio“, „primamo rezervacije za 2027“,
„hitno trebam“, „koliko košta“.

### Hashtagovi (Instagram, TikTok)

`vjencanje`, `vjenčanje`, `svadba`, `svadbe`, `mladenci`, `vjencanjesarajevo`,
`svadbasarajevo`, `fotografsarajevo`, `vjencanjemostar`, `vjencanjetuzla`,
`vjencanjebanjaluka`, `fotografzavjencanje`, `weddingbosnia`, `bosniawedding`,
`weddingphotographerbosnia`, `balkanwedding`, `svadbabih`, `vjencanjebih`,
`weddingsarajevo`, `weddingmostar`. Prvo provjeri da hashtag stvarno ima objave.

### Platforme po prioritetu

| Segment | Redoslijed |
|---|---|
| fotograf | Instagram (profil + web u bio), Facebook stranice, Google Maps/web studija, LinkedIn |
| lokacija | Google Maps, Facebook stranice, Instagram |
| planer | Instagram, Facebook stranice, TikTok |
| par | Facebook grupe za vjenčanja (javne), Reddit (r/bih, r/croatia, r/serbia), forumi |

### Konkurencija (najbolji izvor prigovora)

Komentari ispod objava i žalbe o: Guestpix, WedShoots, POV, Kululu, Pixieset, Pic-Time,
WeTransfer, Google Drive / Google Photos dijeljeni album, WhatsApp grupa „Slike sa svadbe“.
Fotograf koji se žali na WeTransfer ili Drive je odličan lead; fotograf koji već prodaje vlastitu
platformu za galerije nije (osim kao partner).

**Regionalni konkurenti** (pretraga 2026-12-17; cijene i uslovi su sa njihovih stranica, nisu
provjereni): BiH: SvadbaQR (svadbaqr.ba), vjencanje.ba. HR: Moj dan (mojdan.com.hr), QR Memories
(qrmemories.photo, od 50 do 300 €), xtwo.events (besplatno 7 dana, 200 MB), Reci Da
(digitalnepozivnice.hr, u paketu od 149 €). SRB: DajFotke, Moj trenutak (7 dana besplatno),
WeddList (besplatno), Snapeen, DodajUspomenu (osnovni plan: 7 slika po gostu, 30 dana), QRfoto
(od 35 €, 3 mjeseca), Foto Trezor, Naši momenti. BiH fotografi s vlastitom QR galerijom: Storyline studio (Bijeljina, „StoryLine QR Photo“), pa takve
ne gađaj kao kupce. Gotovo svi kažu „bez aplikacije i registracije“,
pa to nije razlika. Razlike koje Confetti stvarno ima: fotograf i parovi u istoj galeriji,
odobravanje prije prikaza, prikaz uživo na ekranu, video poruke, PIN, štampana kartica na
stalku, i čuvanje (provjeri `constants.ts`). Ne tvrdi da je neko od njih gori bez dokaza.

### Primjeri upita (put A, web pretraga)

```
site:instagram.com "fotograf" "vjenčanja" Sarajevo kontakt
site:facebook.com "kako skupiti slike od gostiju"
site:facebook.com/groups vjenčanje "aplikacija" "slike od gostiju"
site:reddit.com bih vjenčanje slike gostiju
"fotograf vjenčanja" Mostar OR Tuzla OR Zenica OR "Banja Luka" kontakt e-mail
"WeTransfer" "istekao" fotograf slike
"Pixieset" alternativa fotograf Bosna
"sala za vjenčanja" Sarajevo kontakt
```

Za Apify (put B) gotov plan je u `references/plan-pretrage.json`.

## Šabloni poruka

Pravila: 50–90 riječi, počinje njihovim citatom, jedna rečenica šta Confetti radi protiv baš
tog problema, jedno malo pitanje. Bez cijena u prvoj poruci. „Vi“ veliko u e-mailu; u DM-u
„ti“ samo ako je osoba sama pisala neformalno. Link uvijek s UTM-om, npr.
`https://www.confetti.ba/bs/for-photographers?utm_source=outreach&utm_medium=email&utm_campaign=fotografi-2026-12`.
Potpis i odjavu dodaje `posalji.py`; u `poruka` ih ne piši.

### Fotograf, e-mail

> Naslov: Slike gostiju sa Vaših vjenčanja
>
> Pozdrav {ime},
>
> napisali ste: „{problem}“.
>
> Pravimo Confetti: gosti na vjenčanju skeniraju QR i pošalju slike sa svojih telefona, bez
> aplikacije i naloga, a sve stiže u privatnu galeriju u kojoj klijentu predajete i svoje
> fotografije. Bez WeTransfer linkova koji isteknu.
>
> Probni period je besplatan i ne traži karticu. Da Vam pošaljem primjer galerije kako je
> gosti i mladenci vide?

Ako postoji `prigovor`, jedna rečenica koja ga direktno preuzme (npr. „Gosti ne moraju ništa
instalirati, otvaraju link iz kamere.“). Trajanje probnog perioda, ako ga spominješ, uzmi iz
`TRIAL_DURATION_DAYS` i `TRIAL_PHOTO_LIMIT` (period traje dok ne prođe jedno od to dvoje).

### Fotograf, DM (najviše 300 znakova)

> Pozdrav! Vidjeli smo da ste pisali „{problem kratko}“. Confetti rješava baš to: gosti
> skeniraju QR i pošalju slike bez aplikacije, sve u jednoj privatnoj galeriji za klijenta.
> Mogu poslati primjer? confetti.ba

### Lokacija / planer, e-mail

Tek kad vlasnik definiše šta se nudi. Kostur:

> Naslov: QR za slike gostiju u {firma}
>
> Pozdrav,
>
> vidjeli smo „{citat}“. Na vjenčanjima kod Vas gosti snime stotine slika koje mladenci
> rijetko dobiju. Confetti to skuplja preko QR kartice na stolu, bez aplikacije.
> {ponuda koju je vlasnik odobrio}
>
> Imate li 15 minuta ove ili sljedeće sedmice?

### Par, javni odgovor (vlasnik objavljuje sam)

> Mi smo napravili baš to, pa da budem fer, pišem kao Confetti: gosti skeniraju QR na stolu i
> pošalju slike bez aplikacije, sve stiže u vašu privatnu galeriju. Imamo i besplatan vodič za
> vjenčanje: https://www.confetti.ba/bs/vodic/vjencanje

Ne dodaje se ništa u CSV osim linka objave, citata i datuma.

## Podsjetnici

Najviše dva, nakon 4 i 10 dana, samo onima sa `status = poslano` bez odgovora. Svaki donosi
nešto novo (primjer galerije, kratki video kako gost šalje, QR kartica na stalku), nikad
„samo provjeravam“.
