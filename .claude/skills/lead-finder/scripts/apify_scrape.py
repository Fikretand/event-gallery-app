#!/usr/bin/env python3
"""Hiljade objava preko Apifyja, snimljene kao nalazi (JSONL). Python 3, bez dodatnih paketa.

  export APIFY_TOKEN=...      (apify.com -> Settings -> Integrations)
  python3 apify_scrape.py --plan references/plan-pretrage.json --out lead-podaci/nalazi.jsonl --limit 300 --max-usd 0.5

U cloud sesiji token ubacuje proxy: pokreni s APIFY_TOKEN=proxy-injected.

plan: instagram_hashtagovi, tiktok_pretraga, x_pretraga, linkedin_pretraga, reddit_pretraga (liste)
i filter (korijeni riječi; snima se samo nalaz čiji tekst sadrži bar jedan).

ID-jevi actora ispod su uobičajeni scraperi iz Apify Storea. Ako je neki preimenovan, nađi ga u
Storeu i zamijeni ovdje. Ulaze koje actor ne poznaje on ignoriše.
Segment ovdje ostaje prazan: Claude ga određuje kad pročita nalaz (fotograf, lokacija, planer, par).
"""
import argparse
import json
import os
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ACTORI = {
    "instagram": ("apify/instagram-hashtag-scraper", lambda q, n: {"hashtags": q, "resultsLimit": n}),
    "tiktok": ("clockworks/tiktok-scraper", lambda q, n: {"searchQueries": q, "resultsPerPage": n}),
    "x": ("apidojo/tweet-scraper", lambda q, n: {"searchTerms": q, "maxItems": n}),
    "linkedin": ("harvestapi/linkedin-post-search", lambda q, n: {"searchQueries": q, "maxPosts": n}),
    "reddit": ("trudax/reddit-scraper-lite", lambda q, n: {"searches": q, "maxItems": n}),
}
KLJUCEVI_PLANA = {"instagram": "instagram_hashtagovi", "tiktok": "tiktok_pretraga", "x": "x_pretraga",
                  "linkedin": "linkedin_pretraga", "reddit": "reddit_pretraga"}


def pokreni(actor, ulaz, token, max_usd=None):
    upit = {"timeout": 280}
    if max_usd:
        upit["maxTotalChargeUsd"] = max_usd  # Apify prekida run kad dostigne ovaj trošak
    url = (f"https://api.apify.com/v2/acts/{actor.replace('/', '~')}/run-sync-get-dataset-items?"
           + urllib.parse.urlencode(upit))
    req = urllib.request.Request(url, data=json.dumps(ulaz).encode(),
                                 headers={"Content-Type": "application/json",
                                          "Authorization": f"Bearer {token}"})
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


def normalizuj(platforma, it):
    tekst = prvo(it, "caption", "text", "full_text", "fullText", "content", "body", "title", "description")
    handle = prvo(it, "ownerUsername", "authorMeta.name", "author.userName", "author.username",
                  "author.publicIdentifier", "username", "user.screen_name")
    ime = prvo(it, "ownerFullName", "authorMeta.nickName", "author.name", "author.fullName", "user.name")
    datum = str(prvo(it, "timestamp", "createTimeISO", "createdAt", "postedAt.date", "postedAt", "created_utc"))[:10]
    return {
        "platforma": platforma,
        "handle": str(handle).lstrip("@"),
        "ime": ime,
        "profil_url": prvo(it, "ownerProfileUrl", "authorMeta.profileUrl", "author.url", "author.linkedinUrl", "authorUrl"),
        "objava_url": prvo(it, "url", "webVideoUrl", "postUrl", "twitterUrl", "linkedinUrl", "link"),
        "datum": datum,
        "citat": str(tekst).strip()[:600],
        "pratioci": prvo(it, "ownerFollowersCount", "authorMeta.fans", "author.followers", "author.followersCount"),
    }


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--plan", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--limit", type=int, default=300, help="rezultata po platformi")
    p.add_argument("--max-usd", type=float, default=0.5, help="najveći trošak po platformi u USD (Apify traži najmanje 0.5)")
    p.add_argument("--platforme", help="samo ove, zarezom odvojene (npr. tiktok,instagram)")
    a = p.parse_args()
    token = os.environ.get("APIFY_TOKEN")
    if not token:
        sys.exit("Nema APIFY_TOKEN. Bez tokena scraper radi preko web pretrage (modes/scraper.md, put A).")
    plan = json.load(open(a.plan, encoding="utf-8"))
    filt = [f.lower() for f in plan.get("filter", [])]
    poslovi = {pl: plan[k] for pl, k in KLJUCEVI_PLANA.items() if plan.get(k)}
    if a.platforme:
        izbor = {x.strip() for x in a.platforme.split(",")}
        poslovi = {pl: q for pl, q in poslovi.items() if pl in izbor}

    def posao(pl):
        actor, ulaz = ACTORI[pl]
        try:
            return pl, pokreni(actor, ulaz(poslovi[pl], a.limit), token, a.max_usd), None
        except Exception as e:  # noqa: BLE001
            return pl, [], str(e)

    ukupno = zadrzano = 0
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with open(a.out, "a", encoding="utf-8") as out, ThreadPoolExecutor(max_workers=5) as ex:
        for pl, stavke, greska in ex.map(posao, poslovi):
            if greska:
                print(f"{pl}: greška ({greska})", flush=True)
                continue
            n = 0
            for it in stavke if isinstance(stavke, list) else []:
                nalaz = normalizuj(pl, it)
                if not nalaz["citat"]:
                    continue
                if filt and not any(w in nalaz["citat"].lower() for w in filt):
                    continue
                out.write(json.dumps(nalaz, ensure_ascii=False) + "\n")
                n += 1
            ukupno += len(stavke) if isinstance(stavke, list) else 0
            zadrzano += n
            print(f"{pl}: {len(stavke)} preuzeto, {n} prolazi filter", flush=True)
    print(f"Ukupno: {ukupno} objava preuzeto, {zadrzano} nalaza u {a.out}")


if __name__ == "__main__":
    sys.exit(main())
