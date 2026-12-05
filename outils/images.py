"""Allège les images du site : WebP redimensionné pour chaque PNG/JPEG cité par les pages.

Usage (depuis la racine du dépôt) : python outils/images.py

- Chaque image PNG/JPEG citée dans une page, la feuille de style ou le script
  reçoit une copie WebP (même nom, extension .webp) de 250 Ko au plus, et la
  référence est remplacée. Les originaux restent dans le dépôt (adresses déjà
  connues de Google Images), mais plus aucune page ne les charge.
- L'image de partage (og:image) devient un JPEG de 1200 px dans assets/img/og/,
  car tous les réseaux ne lisent pas le WebP.
- Les fonds d'image des sections (style="background-image:...") hors bandeau
  du haut passent en data-bg : js/site.js les charge à l'approche de l'écran.
- Les balises <img> hors en-tête et hors bandeau reçoivent loading="lazy".
- Le bandeau du haut de chaque page est préchargé (link rel=preload).

Rejouable : une image déjà convertie n'est pas refaite. Contrôle : outils/controle.py.
"""
from __future__ import annotations

import io
import os
import re
import sys
from pathlib import Path

from PIL import Image

RACINE = Path(__file__).resolve().parent.parent
BUDGET = 250 * 1024  # octets par image
COTE_MAX = 1920  # plus grand côté, en pixels
COTE_PAR_FICHIER = {  # images affichées petites
    "assets/img/metadir-mockup.png": 800,
    "assets/logo.png": 480,
}
GARDER = {"assets/favicon.png", "assets/apple-touch-icon.png"}  # formats imposés
SITE = "https://www.metadir.ch/"

REF = re.compile(r"""(?P<q>['"(])(?P<p>(?:\.\./)*assets/[^'"()]+?\.(?:png|jpe?g))(?P<e>['")])""", re.I)
OG = re.compile(r'(<meta property="og:image" content=")' + re.escape(SITE) + r'(assets/[^"]+?\.(?:png|jpe?g|webp))(")', re.I)


def pages() -> list[Path]:
    return sorted(RACINE.glob("*.html")) + sorted((RACINE / "services").glob("*.html"))


def relatif(chemin: Path) -> str:
    return chemin.relative_to(RACINE).as_posix()


def encoder(im: Image.Image, cote: int, qualite: int) -> bytes:
    copie = im.copy()
    copie.thumbnail((cote, cote), Image.LANCZOS)
    tampon = io.BytesIO()
    copie.save(tampon, "WEBP", quality=qualite, method=6)
    return tampon.getvalue()


def vers_webp(source: Path) -> Path:
    cible = source.with_suffix(".webp")
    if cible.exists():
        return cible
    im = Image.open(source)
    transparent = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
    im = im.convert("RGBA" if transparent else "RGB")
    if transparent and im.getchannel("A").getextrema() == (255, 255):
        im = im.convert("RGB")  # canal alpha inutile : WebP plus léger
    cote = min(max(im.size), COTE_PAR_FICHIER.get(relatif(source), COTE_MAX))
    while True:
        for qualite in (80, 74, 68, 62, 56):
            donnees = encoder(im, cote, qualite)
            if len(donnees) <= BUDGET:
                cible.write_bytes(donnees)
                print(f"  {relatif(source)} -> {cible.name} ({cote}px, q{qualite}, {len(donnees) // 1024} Ko)")
                return cible
        cote = int(cote * 0.85)


def vers_og(source: Path) -> Path:
    cible = RACINE / "assets/img/og" / (source.stem + ".jpg")
    if cible.exists():
        return cible
    cible.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(source).convert("RGB")
    im.thumbnail((1200, 1200), Image.LANCZOS)
    im.save(cible, "JPEG", quality=82, optimize=True, progressive=True)
    print(f"  og : {relatif(source)} -> {relatif(cible)} ({cible.stat().st_size // 1024} Ko)")
    return cible


def remplacer_refs(texte: str, dossier: Path) -> str:
    def rempl(m: re.Match) -> str:
        chemin = (dossier / m.group("p")).resolve()
        rel = relatif(chemin)
        if rel in GARDER or not chemin.exists():
            return m.group(0)
        vers_webp(chemin)
        return m.group("q") + re.sub(r"\.(png|jpe?g)$", ".webp", m.group("p"), flags=re.I) + m.group("e")

    return REF.sub(rempl, texte)


def remplacer_og(texte: str) -> str:
    def rempl(m: re.Match) -> str:
        source = RACINE / m.group(2)
        if source.suffix.lower() == ".webp":
            source = next((source.with_suffix(e) for e in (".png", ".jpg", ".jpeg") if source.with_suffix(e).exists()), source)
        if "/og/" in m.group(2):
            return m.group(0)
        return m.group(1) + SITE + relatif(vers_og(source)) + m.group(3)

    return OG.sub(rempl, texte)


FOND = re.compile(r"""(<(?P<tag>div|section|figure|span|a)\b[^>]*?)\sstyle="(?P<st>[^"]*?)background-image:\s*url\((?P<q>['"]?)(?P<u>[^'")]+)(?P=q)\);?(?P<fin>[^"]*)"([^>]*>)""", re.I)


def differer_fonds(texte: str) -> str:
    """Fonds de section hors bandeau du haut : style -> data-bg (chargé par js/site.js)."""

    def rempl(m: re.Match) -> str:
        balise = m.group(0)
        if re.search(r'class="[^"]*hero', balise) or "data-bg=" in balise:
            return balise
        reste = (m.group("st") + m.group("fin")).strip().strip(";").strip()
        style = f' style="{reste}"' if reste else ""
        return f'{m.group(1)}{style} data-bg="{m.group("u")}"{m.group(7)}'

    return FOND.sub(rempl, texte)


IMG = re.compile(r"<img\b[^>]*>", re.I)


def differer_img(texte: str) -> str:
    """loading=lazy sur les <img> hors en-tête et hors bandeau du haut."""
    entete_fin = texte.find("</header>")

    def rempl(m: re.Match) -> str:
        balise = m.group(0)
        # logos clients : petits, dans un défilement horizontal où le chargement différé laisserait des trous
        if "loading=" in balise or m.start() < entete_fin or "hero" in balise or "banner-calque" in balise or "logos-" in balise:
            return balise
        return balise[:-1].rstrip("/").rstrip() + ' loading="lazy" decoding="async">'

    return IMG.sub(rempl, texte)


def precharger_bandeau(texte: str) -> str:
    """Précharge l'image du bandeau du haut (élément le plus grand à l'écran)."""
    if 'rel="preload" as="image"' in texte:
        return texte
    m = re.search(r'class="hero__bg"[^>]*background-image:url\(\'([^\']+)\'\)', texte) or re.search(
        r'<img src="([^"]*banner-calque2[^"]*)"', texte
    )
    if not m:
        return texte
    lien = f'  <link rel="preload" as="image" href="{m.group(1)}" fetchpriority="high">\n'
    return texte.replace('  <link rel="stylesheet"', lien + '  <link rel="stylesheet"', 1)


def main() -> int:
    for page in pages():
        texte = page.read_text(encoding="utf-8")
        neuf = remplacer_og(texte)
        neuf = remplacer_refs(neuf, page.parent)
        neuf = differer_fonds(neuf)
        neuf = differer_img(neuf)
        neuf = precharger_bandeau(neuf)
        if neuf != texte:
            page.write_text(neuf, encoding="utf-8", newline="")
            print(f"page : {relatif(page)}")
    for fichier, dossier in ((RACINE / "css/style.css", RACINE / "css"), (RACINE / "js/site.js", RACINE / "js")):
        texte = fichier.read_text(encoding="utf-8")
        neuf = remplacer_refs(texte, dossier)
        if neuf != texte:
            fichier.write_text(neuf, encoding="utf-8", newline="")
            print(f"fichier : {relatif(fichier)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
