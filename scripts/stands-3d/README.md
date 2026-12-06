# 3D modeli stalaka

`stalci.py` pravi 3D model svakog stalka iz prodavnice, sa karticom "Vaš dizajn ovdje",
u Blenderu (5.3) bez otvaranja prozora:

```
blender.exe --background --python stalci.py -- <proizvod> [preview|final|glb]
```

`proizvod`: `akrilni-crna-baza`, `zlatni-akrilni`, `drveni-polukruzni`, `drvena-stipaljka`, `mali-zlatni-prsten`.

Rezultat ide u `<proizvod>/` pored skripte: `stalak.glb` (za web), `poster.webp`, `render-*.png`, `stalak.blend`.
Za web: `stalak.glb` → `public/models/stalci/<proizvod>.glb`, `poster.webp` → `public/models/stalci/<proizvod>-poster.webp`,
pa id proizvoda u `src/lib/shop-models.ts`.

Fontovi: skripta čita `fonts/playfair-italic-500.ttf` i `fonts/playfair-bolditalic.ttf` pored sebe, napravljene iz
Playfair Display variable fonta:

```
python -m fontTools.varLib.instancer PlayfairDisplay-Italic-VariableFont_wght.ttf wght=500 -o playfair-italic-500.ttf
python -m fontTools.varLib.instancer PlayfairDisplay-Italic-VariableFont_wght.ttf wght=700 -o playfair-bolditalic.ttf
```

Grafička kartica RX 580 nije podržana u Cycles (HIP traži RX 5000+), pa se renderuje na procesoru.
