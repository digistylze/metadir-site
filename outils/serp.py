"""Mesure des titres et descriptions comme Google les affiche (en pixels).

Même table de largeurs et mêmes seuils que l'app SEO de l'agence
(src/lib/seo/serp-meta.ts) et que C:/dev/audits/outils/audit-titres.mts :
les garder alignés si l'un change.

Usage : python outils/serp.py "Titre à mesurer" ["Description à mesurer"]
"""
from __future__ import annotations

import sys

TITRE_PX = 590  # Arial 20 px
TITRE_CAR_MIN = 30
DESCRIPTION_PX = 920  # Arial 14 px
DESCRIPTION_CAR_MAX = 160
DESCRIPTION_CAR_MIN = 70

CARS = (
    " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~"
    "àâäçéèêëîïôöùûüÿœæÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŒÆ’‘“”«»–—…²³°€·"
)
LARGEURS = [
    5.6, 5.6, 7.1, 11.1, 11.1, 17.8, 13.3, 3.8, 6.7, 6.7, 7.8, 11.7, 5.6, 6.7, 5.6, 5.6, 11.1, 11.1, 11.1, 11.1, 11.1, 11.1,
    11.1, 11.1, 11.1, 11.1, 5.6, 5.6, 11.7, 11.7, 11.7, 11.1, 20.3, 13.3, 13.3, 14.4, 14.4, 13.3, 12.2, 15.6, 14.4, 5.6, 10, 13.3,
    11.1, 16.7, 14.4, 15.6, 13.3, 15.6, 14.4, 13.3, 12.2, 14.4, 13.3, 18.9, 13.3, 13.3, 12.2, 5.6, 5.6, 5.6, 9.4, 11.1, 6.7, 11.1,
    11.1, 10, 11.1, 11.1, 5.6, 11.1, 11.1, 4.4, 4.4, 10, 4.4, 16.7, 11.1, 11.1, 11.1, 11.1, 6.7, 10, 5.6, 11.1, 10, 14.4,
    10, 10, 10, 6.7, 5.2, 6.7, 11.7, 11.1, 11.1, 11.1, 10, 11.1, 11.1, 11.1, 11.1, 5.6, 5.6, 11.1, 11.1, 11.1, 11.1, 11.1,
    10, 18.9, 17.8, 13.3, 13.3, 13.3, 14.4, 13.3, 13.3, 13.3, 13.3, 5.6, 5.6, 15.6, 15.6, 14.4, 14.4, 14.4, 20, 20, 4.4, 4.4,
    6.7, 6.7, 11.1, 11.1, 11.1, 20, 20, 6.7, 6.7, 8, 11.1, 6.7,
]
assert len(CARS) == len(LARGEURS)
LARGEUR = dict(zip(CARS, LARGEURS))


def largeur_px(texte: str, taille: int = 20) -> int:
    texte = texte.replace("\u00a0", " ").replace("\u202f", " ")
    return round(sum(LARGEUR.get(c, 11.1) for c in texte) * taille / 20)


def problemes_titre(titre: str) -> list[str]:
    if not titre:
        return ["titre absent"]
    p = []
    px = largeur_px(titre)
    if px > TITRE_PX:
        p.append(f"titre coupé par Google ({px} px, {TITRE_PX} au plus)")
    elif len(titre) < TITRE_CAR_MIN:
        p.append(f"titre trop court ({len(titre)} caractères, {TITRE_CAR_MIN} au moins)")
    if "…" in titre or titre.rstrip().endswith("..."):
        p.append("titre avec « … »")
    return p


def problemes_description(description: str) -> list[str]:
    if not description:
        return ["description absente"]
    p = []
    px = largeur_px(description, 14)
    if len(description) > DESCRIPTION_CAR_MAX or px > DESCRIPTION_PX:
        p.append(f"description coupée par Google ({len(description)} caractères, {px} px ; {DESCRIPTION_CAR_MAX} et {DESCRIPTION_PX} au plus)")
    elif len(description) < DESCRIPTION_CAR_MIN:
        p.append(f"description trop courte ({len(description)} caractères)")
    if "…" in description or description.rstrip().endswith("..."):
        p.append("description avec « … »")
    return p


if __name__ == "__main__":
    for i, t in enumerate(sys.argv[1:]):
        if i == 0:
            print(f"titre {len(t)} car., {largeur_px(t)} px : {problemes_titre(t) or 'ok'}")
        else:
            print(f"description {len(t)} car., {largeur_px(t, 14)} px : {problemes_description(t) or 'ok'}")
