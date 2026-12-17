#!/usr/bin/env python3
"""Komentari ispod TikTok ili Instagram objava preko Apifyja, kao nalazi (JSONL). Bez dodatnih paketa.

Parovi rijetko objavljuju vlastite videe o problemu; pitaju u komentarima ispod tuđih
(„koja je ovo aplikacija?“, „koliko košta?“). Ova skripta te komentare skuplja.

  APIFY_TOKEN=... python3 apify_komentari.py --urls lead-podaci/videi.txt --out lead-podaci/komentari.jsonl \
      --po-objavi 40 --max-usd 1

videi.txt: jedan link objave po redu (TikTok i/ili Instagram). U cloud sesiji token ubacuje
proxy: APIFY_TOKEN=proxy-injected. Apify traži --max-usd od najmanje 0.5.
Svaki nalaz dobija segment "par" i objava_url = link komentara ili videa; ime i handle se ne
čuvaju (leads.py ih ionako briše za par), ali `handle_za_odgovor` ostaje u izlazu da vlasnik
zna kome odgovara; ne upisuje se u leads.csv.
"""
import argparse
import json
import os
import sys
import urllib.parse
import urllib.request

ACTORI = {
    "tiktok": ("clockworks/tiktok-comments-scraper", lambda urls, n: {"postURLs": urls, "commentsPerPost": n}),
    "instagram": ("apify/instagram-comment-scraper", lambda urls, n: {"directUrls": urls, "resultsLimit": n}),
}


def pokreni(actor, ulaz, token, max_usd):
    upit = urllib.parse.urlencode({"timeout": 280, "maxTotalChargeUsd": max_usd})
    url = f"https://api.apify.com/v2/acts/{actor.replace('/', '~')}/run-sync-get-dataset-items?{upit}"
    req = urllib.request.Request(url, data=json.dumps(ulaz).encode(),
                                 headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req, timeout=300) as r:
        return json.loads(r.read().decode())


def prvo(d, *putevi):
    for put in putevi:
        v = d
        for dio in put.split("."):
            v = v.get(dio) if isinstance(v, dict) else None
        if v not in (None, "", []):
            return v
    return ""


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--urls", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--po-objavi", type=int, default=40)
    p.add_argument("--max-usd", type=float, default=0.5)
    a = p.parse_args()
    token = os.environ.get("APIFY_TOKEN")
    if not token:
        sys.exit("Nema APIFY_TOKEN.")
    linkovi = [l.strip() for l in open(a.urls, encoding="utf-8") if l.strip().startswith("http")]
    po_platformi = {"tiktok": [u for u in linkovi if "tiktok.com" in u],
                    "instagram": [u for u in linkovi if "instagram.com" in u]}
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    ukupno = 0
    with open(a.out, "a", encoding="utf-8") as out:
        for pl, urls in po_platformi.items():
            if not urls:
                continue
            actor, ulaz = ACTORI[pl]
            try:
                stavke = pokreni(actor, ulaz(urls, a.po_objavi), token, a.max_usd)
            except Exception as e:  # noqa: BLE001
                print(f"{pl}: greška ({e})", flush=True)
                continue
            n = 0
            for it in stavke if isinstance(stavke, list) else []:
                tekst = str(prvo(it, "text", "comment")).strip()
                if not tekst:
                    continue
                video = prvo(it, "videoWebUrl", "postUrl", "submittedVideoUrl", "inputUrl", "url")
                cid = prvo(it, "cid", "id")
                out.write(json.dumps({
                    "segment": "par",
                    "platforma": pl,
                    "objava_url": video,
                    "komentar_id": str(cid),
                    "datum": str(prvo(it, "createTimeISO", "timestamp", "createTime"))[:10],
                    "citat": tekst[:600],
                    "odgovora": prvo(it, "replyCommentTotal", "repliesCount"),
                    "handle_za_odgovor": prvo(it, "uniqueId", "user.uniqueId", "ownerUsername", "owner.username"),
                }, ensure_ascii=False) + "\n")
                n += 1
            ukupno += n
            print(f"{pl}: {n} komentara sa {len(urls)} objava", flush=True)
    print(f"Ukupno: {ukupno} komentara u {a.out}")


if __name__ == "__main__":
    sys.exit(main())
