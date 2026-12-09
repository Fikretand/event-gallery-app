#!/usr/bin/env python3
"""Slanje poruka iz leads.csv preko SMTP-a. Python 3, bez dodatnih paketa.

  python3 posalji.py lead-podaci/leads.csv                         # pregled, ništa se ne šalje
  python3 posalji.py lead-podaci/leads.csv --min-score 70 --posalji

Pristup iz varijabli okruženja (ili .env pored leads.csv / u radnom folderu):
  SMTP_HOST, SMTP_PORT (587 = STARTTLS, 465 = SSL), SMTP_USER, SMTP_PASS, FROM_EMAIL, FROM_NAME

Šalje samo redove sa kanal = email (ili prazno), e-mailom, naslovom, porukom i statusom
nacrt ili novo. Nikad: segment "par", adrese sa liste odjava, adrese kojima je već poslano,
pogođene adrese (osim uz --i-pogodjene). Svaka poruka dobija potpis s načinom odjave
i zaglavlje List-Unsubscribe. Nakon slanja status = poslano ili greska.
"""
import argparse
import csv
import os
import random
import smtplib
import ssl
import sys
import time
from datetime import datetime
from email.message import EmailMessage
from email.utils import formataddr, make_msgid

PODNOZJE = (
    "\n\n-- \n{ime}www.confetti.ba\n"
    "Pišem Vam jer ste javno objavili kontakt svoje firme. Ako ne želite više poruka od nas, "
    "odgovorite sa „odjava“ i nećemo Vam više pisati."
)


def ucitaj_env(*putevi):
    for put in putevi:
        if not os.path.exists(put):
            continue
        for linija in open(put, encoding="utf-8"):
            linija = linija.strip()
            if linija and not linija.startswith("#") and "=" in linija:
                k, v = linija.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def ucitaj_odjave(put):
    if not os.path.exists(put):
        return set()
    return {l.strip().lower() for l in open(put, encoding="utf-8") if "@" in l}


def snimi(put, redovi, polja):
    tmp = put + ".tmp"
    with open(tmp, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=polja)
        w.writeheader()
        w.writerows(redovi)
    os.replace(tmp, put)


def spoji():
    host = os.environ["SMTP_HOST"]
    port = int(os.environ.get("SMTP_PORT", "587"))
    ctx = ssl.create_default_context()
    s = smtplib.SMTP_SSL(host, port, context=ctx, timeout=30) if port == 465 else smtplib.SMTP(host, port, timeout=30)
    if port != 465:
        s.starttls(context=ctx)
    s.login(os.environ["SMTP_USER"], os.environ["SMTP_PASS"])
    return s


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("csv")
    p.add_argument("--posalji", action="store_true", help="stvarno pošalji (inače samo pregled)")
    p.add_argument("--min-score", type=int, default=0)
    p.add_argument("--dnevno", type=int, default=30, help="najviše ovoliko u ovom pokretanju")
    p.add_argument("--min-pauza", type=int, default=60, help="sekundi između dvije poruke, najmanje")
    p.add_argument("--max-pauza", type=int, default=180, help="sekundi između dvije poruke, najviše")
    p.add_argument("--i-pogodjene", action="store_true", help="šalji i na adrese pogođene po obrascu")
    p.add_argument("--odjave", help="datoteka s adresama koje su tražile odjavu (zadano: odjave.txt pored CSV-a)")
    a = p.parse_args()
    folder = os.path.dirname(os.path.abspath(a.csv))
    ucitaj_env(os.path.join(folder, ".env"), ".env")
    odjave = ucitaj_odjave(a.odjave or os.path.join(folder, "odjave.txt"))

    with open(a.csv, newline="", encoding="utf-8") as f:
        redovi = list(csv.DictReader(f))
    polja = list(redovi[0].keys()) if redovi else []
    for dodatno in ("status", "poslano"):
        if dodatno not in polja:
            polja.append(dodatno)

    vec_poslano = {(r.get("email") or "").lower() for r in redovi if r.get("status") in ("poslano", "odgovor", "odjava")}
    preskoceno = {"par": 0, "odjava": 0, "vec_poslano": 0, "pogodjen": 0}
    otvoreno, vidjene = [], set()
    for r in redovi:
        email = (r.get("email") or "").strip().lower()
        if not ((r.get("kanal") or "email") == "email" and email and r.get("naslov") and r.get("poruka")
                and (r.get("status") or "novo") in ("novo", "nacrt")
                and int(r.get("score") or 0) >= a.min_score):
            continue
        if r.get("segment") == "par":
            preskoceno["par"] += 1
            continue
        if email in odjave:
            preskoceno["odjava"] += 1
            r["status"] = "odjava"
            continue
        if email in vec_poslano or email in vidjene:
            preskoceno["vec_poslano"] += 1
            continue
        if r.get("email_status") == "pogodjen" and not a.i_pogodjene:
            preskoceno["pogodjen"] += 1
            continue
        vidjene.add(email)
        otvoreno.append(r)
    otvoreno = otvoreno[: a.dnevno]
    ime = os.environ.get("FROM_NAME", "Confetti")
    potpis = "Confetti\n" if ime == "Confetti" else f"{ime}\nConfetti\n"

    if not a.posalji:
        for r in otvoreno[:5]:
            print(f"Za: {r['email']}\nNaslov: {r['naslov']}\n\n{r['poruka']}{PODNOZJE.format(ime=potpis)}\n{'-' * 60}")
        print(f"Pregled: poslalo bi se {len(otvoreno)} poruka. Preskočeno: {preskoceno}. "
              f"Za slanje dodaj --posalji.")
        return

    fale = [k for k in ("SMTP_HOST", "SMTP_USER", "SMTP_PASS", "FROM_EMAIL") if not os.environ.get(k)]
    if fale:
        sys.exit("Nedostaju pristupni podaci: " + ", ".join(fale))

    posiljalac = formataddr((ime, os.environ["FROM_EMAIL"]))
    server = spoji()
    ok = greske = 0
    for i, r in enumerate(otvoreno):
        msg = EmailMessage()
        msg["From"] = posiljalac
        msg["To"] = r["email"]
        msg["Subject"] = r["naslov"]
        msg["Message-ID"] = make_msgid(domain=os.environ["FROM_EMAIL"].split("@")[1])
        msg["List-Unsubscribe"] = f"<mailto:{os.environ['FROM_EMAIL']}?subject=odjava>"
        msg.set_content(r["poruka"] + PODNOZJE.format(ime=potpis))
        try:
            server.send_message(msg)
            r["status"], r["poslano"] = "poslano", datetime.now().isoformat(timespec="seconds")
            ok += 1
            print(f"[{i + 1}/{len(otvoreno)}] poslano na {r['email']}", flush=True)
        except smtplib.SMTPServerDisconnected:
            server = spoji()
            r["status"] = "greska"
            greske += 1
        except Exception as e:  # noqa: BLE001
            r["status"] = "greska"
            greske += 1
            print(f"[{i + 1}/{len(otvoreno)}] greška za {r['email']}: {e}", flush=True)
        snimi(a.csv, redovi, polja)
        if i < len(otvoreno) - 1:
            time.sleep(random.randint(a.min_pauza, a.max_pauza))
    server.quit()
    snimi(a.csv, redovi, polja)
    print(f"Poslano: {ok}, greške: {greske}, preskočeno: {preskoceno}")


if __name__ == "__main__":
    sys.exit(main())
