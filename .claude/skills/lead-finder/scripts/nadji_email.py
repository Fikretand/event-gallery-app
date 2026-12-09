#!/usr/bin/env python3
"""Kontakt adrese sa weba firme: početna, kontakt, o nama, impresum. Python 3, bez dodatnih paketa.

  python3 nadji_email.py --domena studiofoto.ba --ime "Amra Hodžić"
  python3 nadji_email.py --csv lead-podaci/leads.csv   # svi redovi sa webom i bez e-maila

Uz --csv upisuje email, email_izvor i email_status. Redove sa segmentom "par" preskače:
privatnim osobama ne tražimo adrese.
"""
import argparse
import csv
import html
import json
import os
import re
import shutil
import subprocess
import sys
import unicodedata
import urllib.request
from urllib.parse import urljoin, urlparse

PUTEVI = ["", "/kontakt", "/contact", "/o-nama", "/o-meni", "/about", "/impresum", "/impressum",
          "/imprint", "/tim", "/team", "/kontakt.html", "/contact.html", "/kontakt/", "/contact/"]
ZAJEDNICKE = {"info", "kontakt", "contact", "office", "mail", "hello", "hi", "studio", "booking",
              "rezervacije", "rezervacija", "upit", "upiti", "support", "podrska", "team", "tim",
              "prodaja", "sales", "events", "event", "dogadjaji"}
SMECE = ("example.", "sentry", "wixpress", "@2x", ".png", ".jpg", ".svg", ".webp", "domain.",
         "email.com", "vasemail", "yourmail", "godaddy")
MAIL_RE = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}")
UA = "Mozilla/5.0 (compatible; ConfettiContactFinder/1.0)"


def preuzmi(url):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "bs,hr,sr,en"})
        with urllib.request.urlopen(req, timeout=12) as r:
            return r.read(800_000).decode(r.headers.get_content_charset() or "utf-8", "ignore")
    except Exception:
        return ""


def otkrij(t):
    t = html.unescape(t)
    t = re.sub(r"\s*[\[\(\{]\s*(at|et|@)\s*[\]\)\}]\s*", "@", t, flags=re.I)
    t = re.sub(r"\s+(at)\s+", "@", t)
    t = re.sub(r"\s*[\[\(\{]\s*(dot|tacka|tačka|\.)\s*[\]\)\}]\s*", ".", t, flags=re.I)
    return t


def adrese(tekst):
    out = []
    for m in MAIL_RE.findall(otkrij(tekst)):
        m = m.strip(".").lower()
        if any(s in m for s in SMECE):
            continue
        if m not in out:
            out.append(m)
    return out


def ima_mx(domena):
    alat = shutil.which("dig") or shutil.which("nslookup")
    if not alat:
        return None
    try:
        args = [alat, "+short", "MX", domena] if alat.endswith("dig") else [alat, "-type=mx", domena]
        out = subprocess.run(args, capture_output=True, text=True, timeout=8).stdout.lower()
        return bool(out.strip()) if alat.endswith("dig") else ("mail exchanger" in out)
    except Exception:
        return None


def ascii_ime(s):
    s = s.lower().replace("đ", "dj").replace("dž", "dz")
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z\-]", "", s)


def obrasci(ime, domena):
    dijelovi = [ascii_ime(t) for t in (ime or "").split() if ascii_ime(t)]
    if not dijelovi:
        return []
    v, p = dijelovi[0], dijelovi[-1] if len(dijelovi) > 1 else ""
    out = [f"{v}@{domena}"]
    if p:
        out += [f"{v}.{p}@{domena}", f"{v[0]}.{p}@{domena}", f"{v}{p}@{domena}"]
    return out


def trazi(domena_ili_url, ime=""):
    url = domena_ili_url if "://" in domena_ili_url else "https://" + domena_ili_url
    host = urlparse(url).netloc.lower()
    domena = host[4:] if host.startswith("www.") else host
    baza = f"{urlparse(url).scheme}://{host}"
    nadjeno = {}
    for put in PUTEVI:
        stranica = urljoin(baza, put) if put else url
        for a in adrese(preuzmi(stranica)):
            izvor = ("impresum" if any(x in put for x in ("impres", "imprint")) else
                     "kontakt" if any(x in put for x in ("kontakt", "contact")) else "web")
            nadjeno.setdefault(a, izvor)
        if len(nadjeno) >= 6:
            break
    svoje = {a: q for a, q in nadjeno.items() if a.split("@")[1].endswith(domena)} or nadjeno
    ime_malo = ascii_ime((ime or " ").split()[0]) if ime else ""

    def rang(a):
        lokalno = a.split("@")[0]
        if ime_malo and ime_malo in lokalno:
            return 0
        return 2 if lokalno in ZAJEDNICKE else 1

    poredano = sorted(svoje, key=rang)
    mx = ima_mx(domena)
    rez = {"domena": domena, "mx": mx, "sve": poredano}
    # Zajednička adresa firme (info@, kontakt@) je za B2B sasvim u redu: to je adresa koju je firma
    # sama objavila za upite. Pogađanje lične adrese je zadnja opcija i nikad se ne šalje bez --i-pogodjene.
    if poredano:
        rez.update(email=poredano[0], email_izvor=svoje[poredano[0]], email_status="pronadjen")
    elif ime and mx and obrasci(ime, domena):
        o = obrasci(ime, domena)
        rez.update(email=o[1] if len(o) > 1 else o[0], email_izvor="obrazac", email_status="pogodjen")
    else:
        rez.update(email="", email_izvor="", email_status="nema")
    return rez


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--domena")
    p.add_argument("--ime", default="")
    p.add_argument("--csv")
    a = p.parse_args()
    if a.domena:
        print(json.dumps(trazi(a.domena, a.ime), ensure_ascii=False, indent=2))
        return
    if not a.csv:
        p.error("navedi --domena ili --csv")
    with open(a.csv, newline="", encoding="utf-8") as f:
        redovi = list(csv.DictReader(f))
        polja = list(redovi[0].keys()) if redovi else []
    brojac = {"pronadjen": 0, "pogodjen": 0, "nema": 0}
    for r in redovi:
        if r.get("email") or not r.get("web") or r.get("segment") == "par":
            continue
        e = trazi(r["web"], r.get("ime", ""))
        r["email"], r["email_izvor"], r["email_status"] = e["email"], e["email_izvor"], e["email_status"]
        if e["email_status"] == "nema" and not r.get("kanal"):
            r["kanal"] = "dm"
        brojac[e["email_status"]] += 1
        print(f"{r.get('ime') or r.get('handle')}: {e['email'] or '-'} ({e['email_status']})", flush=True)
    tmp = a.csv + ".tmp"
    with open(tmp, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=polja)
        w.writeheader()
        w.writerows(redovi)
    os.replace(tmp, a.csv)
    print(f"E-mail pronađen: {brojac['pronadjen']}, pogođen: {brojac['pogodjen']}, nema: {brojac['nema']}")


if __name__ == "__main__":
    sys.exit(main())
