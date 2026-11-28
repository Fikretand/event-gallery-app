import { formatBam, ONE_EVENT_BAM } from "@/lib/pricing";

/**
 * "Vodič za vjenčanje bez stresa": the web version of the PDF in
 * /public/vodic, in Bosnian only (the guide is about weddings in BiH). The
 * page /bs/vodic/vjencanje renders these blocks; the PDF was laid out from the
 * same text. Change both together.
 *
 * Confetti is mentioned in three tips and the closing block, nowhere else:
 * the guide has to be useful on its own or nobody shares it.
 *
 * Half of it is open: budget, calendar, the day after and locations (what
 * people search for). The question lists, the day plan, the SOS bag and the
 * printables are in the PDF only; the page shows a teaser and a "locked"
 * block that sends people to the form. The PDF still has everything.
 */

export type GuideBlock =
  | { kind: "p"; text: string }
  | { kind: "lead"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "checklist"; items: string[] }
  | { kind: "table"; caption: string; head: string[]; rows: string[][]; total?: string[]; note?: string }
  | { kind: "tip"; text: string }
  | { kind: "questions"; groups: { title: string; items: string[] }[]; /** A teaser: the last item fades out. */ fade?: boolean }
  /** What only the PDF has, with the form to get it. */
  | { kind: "locked"; title: string; items: string[] }
  | { kind: "timeline"; steps: { when: string; items: string[] }[] }
  | { kind: "cols"; items: { title: string; text: string }[] }
  | { kind: "h3"; text: string }
  | { kind: "photo"; src: string; alt: string; ratio?: "wide" | "tall" | "square" }
  | { kind: "locations"; items: { src: string; name: string }[] };

export type GuideChapter = { id: string; number: string; title: string; summary: string; photo?: { src: string; alt: string }; blocks: GuideBlock[] };

const price = formatBam(ONE_EVENT_BAM);

export const GUIDE = {
  title: "Vodič za vjenčanje bez stresa",
  subtitle: "Realne cijene u BiH, pitanja za salu, plan dana i lokacije za slikanje",
  seoTitle: "Vodič za vjenčanje u BiH: cijene, plan dana i lokacije",
  seoDescription:
    "Besplatan vodič za buduće mladence u BiH: koliko stvarno košta svadba, šta pitati salu i fotografa, plan dana s rezervama i najljepše lokacije za slikanje. Preuzmite PDF.",
  intro:
    "Ovo nije katalog i nije lista savjeta prepisanih s američkih blogova. Ovo je ono što biste voljeli da vam neko kaže prije nego što potpišete ugovor sa salom: koliko stvari stvarno koštaju kod nas, šta pitati, šta se uvijek zaboravi i kako sam dan proživjeti umjesto da ga protrčite.",
  heroPhoto: { src: "/vodic/planina.webp", alt: "Mladenci plešu na drvenom mostu pored rijeke, s planinom u pozadini" },
  pdfPath: "/vodic/confetti-vodic-za-vjencanje.pdf",
  pdfPages: 22,
};

export const CHAPTERS: GuideChapter[] = [
  {
    id: "budzet",
    number: "01",
    title: "Budžet",
    summary: "Gdje stvarno ide novac",
    photo: { src: "/vodic/nebo.webp", alt: "Mladenci se drže za ruke ispod plavog neba, snimljeno odozdo" },
    blocks: [
      { kind: "lead", text: "Svaki budžet za svadbu ima dva dijela, i bitno ih je razlikovati od prvog dana." },
      {
        kind: "cols",
        items: [
          { title: "Troškovi po osobi", text: "Rastu sa svakim gostom: meni, piće, torta, zahvalnice, mjesto za sjedenje." },
          { title: "Fiksni troškovi", text: "Isti za 80 ili 300 gostiju: muzika, fotograf i video, vjenčanica i odijelo, dekoracija, šminka i frizura." },
        ],
      },
      { kind: "p", text: "Broj gostiju je najjača poluga u budžetu. Svakih 20 gostiju manje ili više pomjeri račun za nekoliko hiljada maraka, ne za nekoliko stotina. Zato prvo odlučite broj gostiju, pa tek onda salu." },
      {
        kind: "table",
        caption: "Okvirne cijene u BiH",
        head: ["Stavka", "Okvirni raspon"],
        rows: [
          ["Sala i meni po osobi, Sarajevo", "od 70 KM"],
          ["Sala i meni po osobi, Mostar", "55–80 KM"],
          ["Sala i meni po osobi, Banja Luka", "40–100 KM"],
          ["Piće, ako nije uključeno", "15–20 KM po osobi ili po potrošnji"],
          ["Muzika, bend ili DJ", "1.500–6.000 KM, najčešće 2.000–3.000"],
          ["Fotograf i video", "700–1.500 KM, napredni paketi 2.000+"],
          ["Najam vjenčanice", "500–1.000 KM"],
          ["Torta za 150–200 gostiju", "800–1.000 KM"],
        ],
        note: "Rasponi iz javnih pregleda (bonjour.ba, radiosarajevo.ba, recida.ba), za orijentaciju.",
      },
      {
        kind: "table",
        caption: "Primjer: 200 gostiju u Sarajevu, u KM",
        head: ["", "Skromnije", "Srednje"],
        rows: [
          ["Sala i meni (70 / 90 KM po osobi)", "14.000", "18.000"],
          ["Piće (15 / 20 KM po osobi)", "3.000", "4.000"],
          ["Muzika", "2.000", "3.000"],
          ["Fotograf i video", "900", "1.500"],
          ["Vjenčanica (najam) i odijelo", "900", "1.500"],
          ["Torta", "800", "1.000"],
          ["Šminka, frizura, cvijeće, dekor", "800", "1.500"],
          ["Pozivnice, zahvalnice, sitnice", "400", "700"],
        ],
        total: ["Ukupno", "22.800", "31.200"],
        note: "Uz to rezerva od 10%: 2.280 odnosno 3.120 KM.",
      },
      { kind: "h3", text: "Pravilo rezerve" },
      { kind: "p", text: "Ostavite 10% budžeta po strani i ne dirajte ih do svadbe. Uvijek iskrsne nešto: dodatni sto, sat produženja muzike, gorivo za svatove, popravka haljine dan prije." },
      { kind: "h3", text: "Sitnice koje se zaborave" },
      { kind: "p", text: "Pozivnice, zahvalnice, kartice za stolove, plan sjedenja, buket za bacanje, prevoz za starije goste, napojnice. Pojedinačno su male, ali zajedno lako pređu 500 KM. Upišite ih u budžet na početku, ne sedmicu prije." },
      { kind: "tip", text: `Želite li skupiti slike koje gosti snime mobitelima, kartica s QR kodom na stolu je sitnica koja se planira zajedno s pozivnicama. Confetti za jedan događaj košta ${price} jednokratno, a karticu za štampu napravite u editoru za par minuta.` },
    ],
  },
  {
    id: "kalendar",
    number: "02",
    title: "Kalendar",
    summary: "Šta i kada, od 12 mjeseci do dana prije",
    blocks: [
      { kind: "lead", text: "Većina parova počne planirati šest do dvanaest mjeseci unaprijed. Imate li manje vremena, ne paničite: skratite listu, a ne san." },
      {
        kind: "timeline",
        steps: [
          { when: "12–9 mjeseci prije", items: ["Okvirni budžet i broj gostiju", "Datum i dva rezervna datuma", "Obilazak i rezervacija sale; subotnji termini od maja do septembra prvi nestaju", "Muzika i fotograf: dobri su zauzeti godinu unaprijed"] },
          { when: "9–6 mjeseci prije", items: ["Vjenčanica: kupovina ili najam, prva proba", "Šminka i frizura, najkasnije šest mjeseci prije", "Kumovi i podjela uloga", "Prva lista gostiju"] },
          { when: "6–3 mjeseca prije", items: ["Pozivnice, 10–15 komada više od procjene", "Torta i dekoracija", "Dokumenti za matičara ili vjerski obred", "Probna šminka i frizura"] },
          { when: "3–1 mjesec prije", items: ["Slanje pozivnica, šest do osam sedmica prije", "Druga i treća proba haljine, prepravke", "Plan dana: ko je gdje i kada", "QR kartice, zahvalnice i plan sjedenja u štampu"] },
          { when: "2 sedmice prije", items: ["Konačan broj gostiju sali", "Uplate unaprijed; neki saradnici traže 50% najkasnije dvije sedmice prije", "Plan dana fotografu, muzici, kumovima i sali"] },
        ],
      },
    ],
  },
  {
    id: "sala",
    number: "03",
    title: "Sala",
    summary: "Pitanja koja štede hiljade",
    photo: { src: "/vodic/sala.webp", alt: "Mladenci u sali sa zlatnim zidnim tapetama, mlada drži buket crvenih ruža" },
    blocks: [
      { kind: "lead", text: "Cijena po osobi je samo početak. Prije potpisa pitajte salu sve što piše u vodiču, po mogućnosti pismeno: usmeni odgovori najlakše se zaborave, i to obično kad dođe račun." },
      {
        kind: "questions",
        fade: true,
        groups: [
          {
            title: "Novac",
            items: [
              "Šta ulazi u cijenu po osobi: predjelo, glavno jelo, desert, voće, kafa?",
              "Piće po potrošnji ili fiksno po osobi? Šta je u fiksnom?",
              "Postoji li minimalna potrošnja ili minimalan broj gostiju?",
            ],
          },
        ],
      },
      {
        kind: "locked",
        title: "Još 10 pitanja za salu su u vodiču",
        items: ["Novac: kapara, pomjeranje datuma, torta koju donesete, muzičari kao gosti", "Vrijeme: od kada se ulazi, produženje po satu, dekor dan prije", "Prostor: podij, parking i pristup, plan B za kišu, TV ili projektor"],
      },
      { kind: "tip", text: "Ima li sala TV ili projektor, gosti mogu gledati slike koje šalju uživo, tokom večeri. To je najbrži način da ljudi skeniraju QR kod: vide da slike stvarno stižu. Vi galeriju vidite prvi i sakrijete šta ne želite." },
    ],
  },
  {
    id: "fotograf-i-muzika",
    number: "04",
    title: "Fotograf, video i muzika",
    summary: "Koga i kako birati",
    photo: { src: "/vodic/polaroidi.webp", alt: "Polaroid fotografije gostiju rasute po drvenom stolu" },
    blocks: [
      { kind: "lead", text: "Gledajte cijele galerije, ne samo najbolje slike s Instagrama. Tako vidite kako fotograf snima kad je mrak, gužva i kasno." },
      { kind: "p", text: "Jedan fotograf ne može biti na svakom stolu. Dok on snima ples, za stolom vašeg djeda neko se smije do suza. Te trenutke uhvate gosti. Profesionalne slike i slike gostiju se ne takmiče, nego dopunjuju." },
      {
        kind: "questions",
        fade: true,
        groups: [{ title: "Pitanja za fotografa", items: ["Koliko sati ste s nama i šta ako svadba kasni?", "Jeste li već snimali u našoj sali, crkvi, džamiji ili općini?"] }],
      },
      {
        kind: "locked",
        title: "U vodiču",
        items: ["Svih šest pitanja za fotografa, uključujući rokove i ugovor", "Bend, DJ ili kombinacija: šta kada izabrati", "Koje pjesme dogovoriti i zašto vam treba lista onih koje ne želite"],
      },
    ],
  },
  {
    id: "dan-svadbe",
    number: "05",
    title: "Dan svadbe",
    summary: "Plan, uloge i SOS torba",
    photo: { src: "/vodic/vrata.webp", alt: "Mladenci stoje ispred starih drvenih vrata u kamenom zidu" },
    blocks: [
      { kind: "lead", text: "Najvažniji savjet stane u jednu rečenicu: ne planirajte u minutu. Kašnjenje od pola sata i više je normalno na svadbama kod nas. Plan koji računa na to opušta sve." },
      { kind: "p", text: "Dan prije potvrdite vrijeme dolaska svima, od fotografa do vozača, i predajte telefon kumi ili kumu za sutra. Vi se nikome ne javljate. Ostatak plana je u vodiču, spreman da ga proslijedite." },
      {
        kind: "locked",
        title: "Plan dana je u vodiču",
        items: [
          "Checklista za dan prije",
          "Tri mjesta gdje pola sata rezerve spašava cijeli dan",
          "Ko šta radi: kumovi, jenđe, tradicionalne uloge i operativna osoba",
          "Običaji: šta dogovoriti unaprijed i javiti fotografu",
          "SOS torba za kumu, stavku po stavku",
        ],
      },
    ],
  },
  {
    id: "dan-poslije",
    number: "06",
    title: "Dan poslije",
    summary: "Slike, umor i zahvale",
    photo: { src: "/vodic/gosti.webp", alt: "Gosti mobitelima slikaju nasmijane mladence" },
    blocks: [
      { kind: "lead", text: "Svadba prođe za tren. A onda dođe nedjelja ujutro, i vi ste željni slika. Profesionalne slike stižu za nekoliko sedmica, a slike gostiju su razbacane po desetinama telefona." },
      { kind: "p", text: "Obično se dešava ovo: neko napravi Viber ili WhatsApp grupu, polovina ljudi pošalje nešto, slike stignu smanjene i mutne, a video se ne može ni otvoriti. Nakon sedmice niko više ne šalje ništa. Najbolji trenuci ostanu zauvijek u nečijem telefonu." },
      { kind: "tip", text: "S Confettijem gosti skeniraju QR kod sa stola i šalju slike i video u originalnom kvalitetu, bez aplikacije i bez naloga. Slike stižu još tokom večeri, a gosti mogu slati i 30 dana poslije. Galerija je privatna, zaštićena PIN-om i ne pojavljuje se na Googleu. Vi birate šta gosti vide, a na kraju sve preuzmete kao ZIP. Galerija ostaje 90 dana, a proba je besplatna, bez kartice." },
      { kind: "photo", src: "/vodic/kartica.webp", alt: "Confetti kartica s QR kodom i natpisom Podijeli svoje slike na zlatnom stalku", ratio: "square" },
      { kind: "h3", text: "Slikanje dan prije ili poslije" },
      { kind: "p", text: "Ne želite li provesti dva sata daleko od gostiju, dogovorite zasebno slikanje dan prije, dan poslije ili sedmicu kasnije. Bez žurbe, bez šminke koja se topi i na lokacijama koje su predaleko za svadbeni dan." },
      { kind: "h3", text: "Zahvale" },
      { kind: "p", text: "Pošaljite ih u prve dvije sedmice. Uz poruku zahvale možete poslati i link na galeriju gostiju, pa svi vide svadbu i iz tuđih uglova." },
    ],
  },
  {
    id: "lokacije",
    number: "07",
    title: "Gdje se slikati",
    summary: "Sarajevo i BiH",
    blocks: [
      {
        kind: "locations",
        items: [
          { src: "/vodic/vijecnica.webp", name: "Vijećnica" },
          { src: "/vodic/bascarsija.webp", name: "Baščaršija" },
          { src: "/vodic/trebevic.webp", name: "Trebević" },
        ],
      },
      { kind: "h3", text: "Sarajevo" },
      {
        kind: "cols",
        items: [
          { title: "Historija i arhitektura", text: "Vijećnica, Baščaršija i Sebilj, Latinska ćuprija, Inat kuća, Svrzina kuća, dvorište Begove džamije. Baščaršiju planirajte rano ujutro, prije gužve." },
          { title: "Panorame i zlatni sat", text: "Žuta, Bijela i Crvena tabija, Trebević i žičara, golf tereni. Žuta tabija pred zalazak daje najmekše svjetlo u gradu." },
          { title: "Priroda", text: "Vrelo Bosne, Vilsonovo šetalište, Botanički vrt Zemaljskog muzeja, most Festina Lente, stara bob staza na Trebeviću." },
        ],
      },
      {
        kind: "locations",
        items: [
          { src: "/vodic/mostar.webp", name: "Stari most, Mostar" },
          { src: "/vodic/kravice.webp", name: "Kravice" },
        ],
      },
      { kind: "h3", text: "Širom Bosne i Hercegovine" },
      {
        kind: "cols",
        items: [
          { title: "Historija", text: "Stari most u Mostaru, Počitelj, Tekija u Blagaju, Kastel u Banjoj Luci, stari grad u Trebinju." },
          { title: "Planine", text: "Jahorina, Vlašić, selo Lukomir, Hajdučka vrata na Čvrsnici." },
          { title: "Voda", text: "Kravice, Jajce i Plivska jezera, Štrbački buk na Uni, Prokoško jezero." },
        ],
      },
      { kind: "p", text: "Udaljene lokacije ostavite za posebno slikanje izvan svadbenog dana. Prije slikanja na nekom objektu provjerite treba li dozvola ili najava." },
    ],
  },
  {
    id: "prilozi",
    number: "08",
    title: "Prilozi za štampu",
    summary: "Checklista i plan dana",
    blocks: [
      {
        kind: "locked",
        title: "Spremno za štampu, samo u vodiču",
        items: ["Checklista po mjesecima, s kućicama", "Plan dana s rezervama, za kumu, fotografa i operativnu osobu", "Plan sjedenja i prostor za važne telefone"],
      },
    ],
  },
];

export const GUIDE_CLOSING = {
  title: "Za kraj",
  text: "Vjenčanje neće biti savršeno. Nešto će kasniti, nešto će se zaboraviti i nekome neće odgovarati meni. Niko se toga neće sjećati. Pamte se ljudi, smijeh i ples. Zato zaduženja podijelite unaprijed, ostavite rezervu u vremenu i novcu, a na sam dan budite prisutni, umjesto da sve kontrolišete.",
  photo: { src: "/vodic/zalazak.webp", alt: "Mladenci u zagrljaju na obali, u zlatnom svjetlu zalaska sunca" },
};
