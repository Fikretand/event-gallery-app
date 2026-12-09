#!/usr/bin/env python3
"""Radna datoteka leads.csv: pravljenje, spajanje nalaza, score, izvoz. Python 3, bez dodatnih paketa.

  python3 leads.py init lead-podaci/leads.csv
  python3 leads.py add lead-podaci/leads.csv nalazi.jsonl
  python3 leads.py score lead-podaci/leads.csv
  python3 leads.py stats lead-podaci/leads.csv
  python3 leads.py export lead-podaci/leads.csv --min-score 60 --out lead-podaci/top.csv
  python3 leads.py ocisti lead-podaci/leads.csv --dana 90   # briše stare leadove bez odgovora
"""
import argparse
import csv
import json
import os
import sys
from datetime import date, datetime

KOLONE = [
    "id", "segment", "platforma", "handle", "ime", "firma", "uloga", "grad", "profil_url", "web",
    "objava_url", "datum", "citat", "problem", "zelja", "prigovor", "signal", "pratioci", "score",
    "email", "email_izvor", "email_status", "naslov", "poruka", "kanal", "status", "poslano", "dodano",
]
SEGMENTI = {"fotograf", "lokacija", "planer", "par"}
LICNO_ZA_PAR = ("handle", "ime", "firma", "uloga", "grad", "profil_url", "web", "pratioci",
                "email", "email_izvor", "email_status", "naslov", "poruka")


def citaj(put):
    if not os.path.exists(put):
        return []
    with open(put, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def pisi(put, redovi):
    os.makedirs(os.path.dirname(os.path.abspath(put)), exist_ok=True)
    tmp = put + ".tmp"
    with open(tmp, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=KOLONE, extrasaction="ignore")
        w.writeheader()
        for r in redovi:
            w.writerow({k: r.get(k, "") for k in KOLONE})
    os.replace(tmp, put)


def kljuc(r):
    platforma = (r.get("platforma") or "").strip().lower()
    handle = (r.get("handle") or "").strip().lower().lstrip("@")
    if platforma and handle:
        return ("h", platforma, handle)
    url = (r.get("objava_url") or r.get("profil_url") or "").strip().lower().rstrip("/")
    return ("u", url) if url else ("z", (r.get("citat") or "").strip().lower()[:120])


def cmd_init(a):
    if os.path.exists(a.csv) and citaj(a.csv):
        print(f"{a.csv} već postoji, ništa nije promijenjeno.")
        return
    pisi(a.csv, [])
    print(f"{a.csv} napravljen.")


def cmd_add(a):
    redovi = citaj(a.csv)
    indeks = {kljuc(r): r for r in redovi}
    sljedeci = max([int(r["id"]) for r in redovi if (r.get("id") or "").isdigit()] or [0]) + 1
    novi = duplikati = bez_citata = los_segment = 0
    with open(a.jsonl, encoding="utf-8") as f:
        for linija in f:
            linija = linija.strip()
            if not linija:
                continue
            nalaz = json.loads(linija)
            if not (nalaz.get("citat") or "").strip():
                bez_citata += 1
                continue
            nalaz = {k: str(v) if v is not None else "" for k, v in nalaz.items()}
            seg = (nalaz.get("segment") or "").strip().lower()
            if seg and seg not in SEGMENTI:
                los_segment += 1
                continue
            if nalaz.get("handle"):
                nalaz["handle"] = nalaz["handle"].lstrip("@")
            k = kljuc(nalaz)
            if k in indeks:
                postojeci = indeks[k]
                for kol in KOLONE:
                    if not postojeci.get(kol) and nalaz.get(kol):
                        postojeci[kol] = nalaz[kol]
                duplikati += 1
                continue
            nalaz["id"] = str(sljedeci)
            nalaz.setdefault("status", "novo")
            nalaz.setdefault("dodano", date.today().isoformat())
            if seg == "par":
                # Parovi su privatne osobe: ne čuvamo ko su, nikad e-mail, samo javni odgovor tamo
                # gdje su sami pitali.
                for kol in LICNO_ZA_PAR:
                    nalaz.pop(kol, None)
                nalaz["kanal"] = "javni-odgovor"
            sljedeci += 1
            redovi.append(nalaz)
            indeks[k] = nalaz
            novi += 1
    pisi(a.csv, redovi)
    print(f"Novih: {novi}, spojenih duplikata: {duplikati}, bez citata odbačeno: {bez_citata}, "
          f"nepoznat segment odbačen: {los_segment}, ukupno: {len(redovi)}")


def starost_dana(d):
    try:
        return (date.today() - datetime.strptime(d[:10], "%Y-%m-%d").date()).days
    except (ValueError, TypeError):
        return None


def score(r):
    s = 0
    if (r.get("problem") or r.get("citat") or "").strip():
        s += 30
    if (r.get("signal") or "").strip().lower().startswith("da"):
        s += 20
    if (r.get("zelja") or "").strip() or (r.get("prigovor") or "").strip():
        s += 10
    t = starost_dana(r.get("datum") or "")
    if t is not None:
        s += 20 if t <= 30 else 10 if t <= 90 else 0
    st = (r.get("email_status") or "").strip().lower()
    s += 20 if st == "pronadjen" else 8 if st == "pogodjen" else 0
    return s


def cmd_score(a):
    redovi = citaj(a.csv)
    for r in redovi:
        r["score"] = str(score(r))
    redovi.sort(key=lambda r: -int(r["score"]))
    pisi(a.csv, redovi)
    visoko = sum(1 for r in redovi if int(r["score"]) > 70)
    srednje = sum(1 for r in redovi if 40 <= int(r["score"]) <= 70)
    print(f"Score postavljen za {len(redovi)} leadova: iznad 70: {visoko}, 40–70: {srednje}, "
          f"ispod 40: {len(redovi) - visoko - srednje}")


def cmd_stats(a):
    redovi = citaj(a.csv)

    def broj(polje):
        out = {}
        for r in redovi:
            v = (r.get(polje) or "-").strip() or "-"
            out[v] = out.get(v, 0) + 1
        return ", ".join(f"{k}: {v}" for k, v in sorted(out.items(), key=lambda x: -x[1]))

    print(f"Leadova: {len(redovi)}")
    print(f"Segmenti: {broj('segment')}")
    print(f"Platforme: {broj('platforma')}")
    print(f"E-mail: {broj('email_status')}")
    print(f"Status: {broj('status')}")


def cmd_export(a):
    redovi = [r for r in citaj(a.csv) if int(r.get("score") or 0) >= a.min_score]
    if a.status:
        redovi = [r for r in redovi if (r.get("status") or "") == a.status]
    if a.segment:
        redovi = [r for r in redovi if (r.get("segment") or "") == a.segment]
    pisi(a.out, redovi)
    print(f"{len(redovi)} leadova izvezeno u {a.out}.")


def cmd_ocisti(a):
    """Lični podaci se ne čuvaju vječno: lead bez odgovora stariji od N dana se briše."""
    redovi = citaj(a.csv)
    ostaju = []
    for r in redovi:
        t = starost_dana(r.get("dodano") or r.get("poslano") or "")
        if r.get("status") != "odgovor" and t is not None and t > a.dana:
            continue
        ostaju.append(r)
    pisi(a.csv, ostaju)
    print(f"Obrisano: {len(redovi) - len(ostaju)}, ostalo: {len(ostaju)}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("init"); s.add_argument("csv"); s.set_defaults(f=cmd_init)
    s = sub.add_parser("add"); s.add_argument("csv"); s.add_argument("jsonl"); s.set_defaults(f=cmd_add)
    s = sub.add_parser("score"); s.add_argument("csv"); s.set_defaults(f=cmd_score)
    s = sub.add_parser("stats"); s.add_argument("csv"); s.set_defaults(f=cmd_stats)
    s = sub.add_parser("export"); s.add_argument("csv"); s.add_argument("--min-score", type=int, default=0)
    s.add_argument("--status"); s.add_argument("--segment"); s.add_argument("--out", required=True)
    s.set_defaults(f=cmd_export)
    s = sub.add_parser("ocisti"); s.add_argument("csv"); s.add_argument("--dana", type=int, default=90)
    s.set_defaults(f=cmd_ocisti)
    a = p.parse_args()
    a.f(a)


if __name__ == "__main__":
    sys.exit(main())
