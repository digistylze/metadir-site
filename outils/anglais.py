"""Version anglaise de metadir.ch : les pages /en/ sont produites à partir des pages françaises.

Les pages anglaises ne s'écrivent jamais à la main : on modifie la page française, on ajoute
ou corrige la traduction dans outils/anglais/traductions.json, puis on reconstruit.

Usage (depuis la racine du dépôt) :
  python outils/anglais.py extraire    # ajoute au dictionnaire les textes français sans traduction (valeur "")
  python outils/anglais.py construire  # écrit les pages /en/, les liens de langue des pages FR et le sitemap
  python outils/anglais.py verifier    # échoue si une traduction manque ou si une page n'est pas à jour

Le dictionnaire associe un texte français (espaces resserrés, entités décodées) à son anglais
(anglais britannique). Un « bloc » est le texte d'un élément avec ses balises en ligne
(<a>, <strong>, <span>, <br>…) : la traduction garde les mêmes balises, dans l'ordre voulu.
Les liens internes sont recalculés : une page française qui a sa version anglaise est remplacée
par celle-ci ; les autres (offres d'emploi) restent en français.
"""
from __future__ import annotations

import html
import json
import posixpath
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

RACINE = Path(__file__).resolve().parent.parent
DICO = RACINE / "outils" / "anglais" / "traductions.json"
SITE = "https://www.metadir.ch"

# page française -> page anglaise
PAGES = {
    "index.html": "en/index.html",
    "services.html": "en/services.html",
    "services/garde-corps.html": "en/services/railings.html",
    "services/facades-metalliques.html": "en/services/metal-facades.html",
    "services/structures-metalliques.html": "en/services/steel-structures.html",
    "a-propos.html": "en/about.html",
    "contact.html": "en/contact.html",
    "devis.html": "en/quote.html",
    "fermer-terrasse-balcon-geneve.html": "en/enclose-terrace-balcony-geneva.html",
    "mentions-legales.html": "en/legal-notice.html",
    "confidentialite.html": "en/privacy.html",
}
# liens externes qui ont une version anglaise
LIENS_EXTERNES = {
    "https://renovaswiss.ch/renovation-complete/geneve": "https://renovaswiss.ch/en/complete-renovation/geneva",
    "https://renovaswiss.ch/realisations/fermeture-terrasse-facade-vitree-tannay": "https://renovaswiss.ch/en/projects/glazed-terrace-enclosure-tannay",
}

INLINE = {"a", "span", "strong", "em", "b", "i", "br", "small", "sup", "sub", "u", "abbr", "mark", "q", "cite", "time"}
ATTR_TEXTE = ("alt", "title", "aria-label", "placeholder", "data-label")  # data-label : légende des photos de matériaux
META_TEXTE = {"description", "keywords", "geo.placename", "og:title", "og:description", "og:site_name", "twitter:title", "twitter:description"}
ATTR_URL = ("href", "src", "data-bg", "action", "poster")
BALISE_MOTIF = r"""<[a-zA-Z/!](?:[^>"']|"[^"]*"|'[^']*')*>"""
BALISE = re.compile(BALISE_MOTIF)
JETON = re.compile(r"(?is)<!--.*?-->|<script\b[^>]*>.*?</script>|<style\b[^>]*>.*?</style>|" + BALISE_MOTIF + r"|[^<]+|<")
NEUTRE = re.compile(r"^[\s\d+()./:,;·•|–—\-&@%°'’]*$|^(?!votre@)[\w.+-]+@[\w.-]+$|^(METADIR SA|META|DIR|SA|WhatsApp|Email|E-mail|LinkedIn|Instagram|in|ig|Jobs|Contact|Services|Menu|Scroll|Corten|Inox|CDI|FR|EN)$")
JSONLD_FIXES = {"addressRegion", "addressCountry", "postalCode", "streetAddress", "priceRange", "telephone", "email", "foundingDate"}
MARQUE_TETE = ("<!-- langues -->", "<!-- /langues -->")
MARQUE_BOUTON = ("<!-- langue -->", "<!-- /langue -->")


def norm(texte: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(texte)).strip()


def a_des_lettres(bloc: str) -> bool:
    return bool(re.search(r"[A-Za-zÀ-ÿ]", html.unescape(BALISE.sub("", bloc))))


def adresse(page: str) -> str:
    return SITE + chemin_public(page)


def chemin_public(page: str) -> str:
    """Adresse publique d'un fichier de page : sans .html (cleanUrls de vercel.json)."""
    return "/" if page == "index.html" else "/en/" if page == "en/index.html" else "/" + page.removesuffix(".html")


# ---------------------------------------------------------------- dictionnaire

def charger() -> dict[str, str]:
    return json.loads(DICO.read_text(encoding="utf-8")) if DICO.exists() else {}


def enregistrer(dico: dict[str, str]) -> None:
    DICO.parent.mkdir(parents=True, exist_ok=True)
    DICO.write_text(json.dumps(dico, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


class Traducteur:
    """Remplace un texte français par son anglais ; note ce qui manque."""

    def __init__(self, dico: dict[str, str]):
        self.dico = dico
        self.manquants: list[str] = []

    def __call__(self, texte: str) -> str | None:
        cle = norm(texte)
        if not cle or NEUTRE.match(cle):
            return None
        if cle in self.dico and self.dico[cle]:
            return self.dico[cle]
        self.manquants.append(cle)
        return None


# ---------------------------------------------------------------- liens

def resoudre(url: str, page_fr: str) -> str:
    """Adresse d'une page anglaise : liens internes vers l'anglais quand il existe, chemins absolus."""
    url = url.strip()
    if url in LIENS_EXTERNES:
        return LIENS_EXTERNES[url]
    if not url or url.startswith(("#", "mailto:", "tel:", "javascript:", "data:", "//")):
        return url
    parts = urlsplit(url)
    absolu = parts.scheme in ("http", "https")
    if absolu and parts.netloc not in ("www.metadir.ch", "metadir.ch"):
        return url
    if absolu or url.startswith("/"):
        chemin = parts.path or "/"
    elif parts.path:
        chemin = posixpath.normpath(posixpath.join(posixpath.dirname("/" + page_fr), parts.path))
    else:
        chemin = "/" + page_fr
    cle = "index.html" if chemin in ("/", "/index.html") else chemin.lstrip("/")
    if cle.endswith("/"):
        cle += "index.html"
    if not cle.endswith(".html") and (RACINE / (cle + ".html")).is_file():
        cle += ".html"  # adresse sans .html : le fichier de la page
    if cle in PAGES:
        chemin = chemin_public(PAGES[cle])
    elif cle.endswith(".html") and (RACINE / cle).is_file():
        chemin = chemin_public(cle)  # page sans version anglaise (offres d'emploi)
    nouveau = urlunsplit(("", "", chemin, parts.query, parts.fragment))
    return SITE + nouveau if absolu else nouveau


def resoudre_srcset(valeur: str, page_fr: str) -> str:
    return ", ".join(" ".join([resoudre(p.split()[0], page_fr)] + p.split()[1:]) for p in valeur.split(",") if p.strip())


# ---------------------------------------------------------------- balises

ATTR = re.compile(r'([:\w-]+)(\s*=\s*)("([^"]*)"|\'([^\']*)\')')


def traiter_balise(balise: str, page_fr: str, trad: Traducteur | None) -> str:
    nom = (re.match(r"</?([a-zA-Z0-9-]+)", balise) or [None, ""])[1].lower()
    if nom == "html":
        return re.sub(r'\blang="[^"]*"', 'lang="en"', balise)
    meta = re.search(r'\b(?:name|property)="([^"]+)"', balise) if nom == "meta" else None
    meta_nom = meta.group(1) if meta else ""

    def remplacer(m: re.Match) -> str:
        attr, egal, valeur = m.group(1).lower(), m.group(2), m.group(4) if m.group(4) is not None else m.group(5)
        nouvelle = valeur
        if trad is not None and (attr in ATTR_TEXTE or (attr == "content" and meta_nom in META_TEXTE)):
            t = trad(valeur)
            if t is not None:
                nouvelle = html.escape(html.unescape(t), quote=True)
        if attr in ATTR_URL:
            nouvelle = resoudre(html.unescape(valeur), page_fr)
        elif attr == "srcset":
            nouvelle = resoudre_srcset(valeur, page_fr)
        elif attr == "content" and meta_nom in ("og:url", "og:image", "twitter:image"):
            nouvelle = resoudre(valeur, page_fr)
        elif attr == "content" and meta_nom == "og:locale":
            nouvelle = "en_GB"
        elif attr == "style" and "url(" in valeur:
            nouvelle = re.sub(r"url\((['\"]?)([^'\")]+)\1\)", lambda u: f"url({u.group(1)}{resoudre(u.group(2), page_fr)}{u.group(1)})", valeur)
        return f'{m.group(1)}{egal}"{nouvelle}"' if m.group(4) is not None else f"{m.group(1)}{egal}'{nouvelle}'"

    return ATTR.sub(remplacer, balise)


def echapper_bloc(texte: str) -> str:
    return re.sub(r"&(?!#?\w+;)", "&amp;", texte)


# ---------------------------------------------------------------- scripts

def chaines_js(code: str):
    """(début, fin, guillemet, contenu) de chaque chaîne d'un script, commentaires ignorés."""
    i, n = 0, len(code)
    while i < n:
        c = code[i]
        if code.startswith("//", i):
            i = code.find("\n", i)
            i = n if i < 0 else i
        elif code.startswith("/*", i):
            i = code.find("*/", i + 2)
            i = n if i < 0 else i + 2
        elif c in "'\"`":
            j = i + 1
            while j < n and code[j] != c:
                j += 2 if code[j] == "\\" else 1
            yield i, j + 1, c, code[i + 1:j]
            i = j + 1
        else:
            i += 1


def texte_js(contenu: str) -> str:
    return re.sub(r"\\(.)", r"\1", contenu)


def est_texte_js(contenu: str) -> bool:
    t = texte_js(contenu)
    return bool(re.search(r"[A-Za-zÀ-ÿ]{2,}[ \u00a0]+[A-Za-zÀ-ÿ]", t) or re.search(r"[éèêàçôûùÉÀ]", t)) and not re.search(r"^\s*[.#\[]|\[data-|=\s*\"|\bfunction\b|=>", t)


def traiter_script(bloc: str, page_fr: str, trad: Traducteur | None) -> str:
    m = re.match(r"(?is)(<script\b[^>]*>)(.*?)(</script>)", bloc)
    ouverture, code, fermeture = m.groups()
    ouverture = traiter_balise(ouverture, page_fr, None)
    if "ld+json" in ouverture:
        donnees = json.loads(code)

        def parcourir(x, cle=""):
            if isinstance(x, dict):
                return {k: parcourir(v, k) for k, v in x.items()}
            if isinstance(x, list):
                return [parcourir(v, cle) for v in x]
            if cle == "inLanguage":
                return "en-GB"
            if isinstance(x, str) and not x.startswith(("http://", "https://")) and (cle.startswith("@") or cle in JSONLD_FIXES):
                return x
            if isinstance(x, str):
                if x.endswith("#entreprise"):
                    return x  # une seule entreprise : même identifiant en français et en anglais
                if x.startswith(("http://", "https://")):
                    return resoudre(x, page_fr)
                if trad is not None:
                    t = trad(x)
                    if t is not None:
                        return html.unescape(BALISE.sub("", t))
            return x

        retrait = re.match(r"\s*", code).group(0)
        return ouverture + "\n" + json.dumps(parcourir(donnees), ensure_ascii=False, indent=2) + "\n  " + fermeture if retrait else ouverture + json.dumps(parcourir(donnees), ensure_ascii=False) + fermeture
    if trad is None or not code.strip():
        return ouverture + code + fermeture
    morceaux, fin = [], 0
    for debut, finc, q, contenu in chaines_js(code):
        if q == "`" or not est_texte_js(contenu):
            continue
        t = trad(texte_js(contenu))
        if t is None:
            continue
        morceaux += [code[fin:debut], q + t.replace("\\", "\\\\").replace(q, "\\" + q).replace("\n", "\\n") + q]
        fin = finc
    return ouverture + "".join(morceaux) + code[fin:] + fermeture


# ---------------------------------------------------------------- page

def blocs_et_balises(source: str):
    """Découpe une page en jetons ; regroupe texte et balises en ligne en blocs."""
    bloc: list[str] = []
    for m in JETON.finditer(source):
        j = m.group(0)
        if not j.startswith("<") or j == "<":
            bloc.append(j)
            continue
        if not j.startswith("<!--"):
            nom = (re.match(r"</?([a-zA-Z0-9-]+)", j) or [None, ""])[1].lower()
            if nom in INLINE:
                bloc.append(j)
                continue
        if bloc:
            yield "bloc", "".join(bloc)
            bloc = []
        yield "jeton", j
    if bloc:
        yield "bloc", "".join(bloc)


def traiter_bloc(bloc: str, page_fr: str, trad: Traducteur) -> str:
    if not a_des_lettres(bloc):
        return BALISE.sub(lambda b: traiter_balise(b.group(0), page_fr, trad), bloc)
    debut = re.match(r"\s*", bloc).group(0)
    fin = re.search(r"\s*$", bloc).group(0)
    coeur = bloc[len(debut):len(bloc) - len(fin)] if fin else bloc[len(debut):]
    t = trad(coeur)
    nouveau = echapper_bloc(t) if t is not None else coeur
    nouveau = BALISE.sub(lambda b: traiter_balise(b.group(0), page_fr, None), nouveau)
    return debut + nouveau + fin


def retirer_marques(source: str) -> str:
    for a, b in (MARQUE_TETE, MARQUE_BOUTON):
        source = re.sub(re.escape(a) + r".*?" + re.escape(b), a + b, source, flags=re.S)
    return source


def bloc_tete(page_fr: str) -> str:
    fr, en = adresse(page_fr), adresse(PAGES[page_fr])
    return (f'{MARQUE_TETE[0]}\n  <link rel="alternate" hreflang="fr" href="{fr}">\n'
            f'  <link rel="alternate" hreflang="en" href="{en}">\n'
            f'  <link rel="alternate" hreflang="x-default" href="{fr}">\n  {MARQUE_TETE[1]}')


def bloc_bouton(cible: str, langue: str) -> str:
    libelle = {"en": ("EN", "English version"), "fr": ("FR", "Version française")}[langue]
    return (f'{MARQUE_BOUTON[0]}<a href="{cible}" class="header__lang" hreflang="{langue}" lang="{langue}" '
            f'aria-label="{libelle[1]}">{libelle[0]}</a>{MARQUE_BOUTON[1]}')


def page_anglaise(page_fr: str, trad: Traducteur, source_fr: str) -> str:
    source = retirer_marques(source_fr)
    sortie = []
    for genre, j in blocs_et_balises(source):
        if genre == "bloc":
            sortie.append(traiter_bloc(j, page_fr, trad))
        elif j.startswith("<!--"):
            sortie.append(j)
        elif j.lower().startswith("<script"):
            sortie.append(traiter_script(j, page_fr, trad))
        else:
            sortie.append(traiter_balise(j, page_fr, trad))
    page = "".join(sortie)
    page = page.replace(MARQUE_TETE[0] + MARQUE_TETE[1], bloc_tete(page_fr))
    page = page.replace(MARQUE_BOUTON[0] + MARQUE_BOUTON[1], bloc_bouton(chemin_public(page_fr), "fr"))
    return page


def page_francaise(page_fr: str) -> str:
    """Page française avec ses liens de langue à jour (rien d'autre ne change)."""
    source = retirer_marques((RACINE / page_fr).read_text(encoding="utf-8"))
    if MARQUE_TETE[0] not in source:
        source = source.replace('  <link rel="canonical"', '  ' + MARQUE_TETE[0] + MARQUE_TETE[1] + '\n  <link rel="canonical"', 1)
    if MARQUE_BOUTON[0] not in source:
        source = re.sub(r'(\s*)(<a href="[^"]*devis(?:\.html)?" class="header__cta[ "])', r"\1" + MARQUE_BOUTON[0] + MARQUE_BOUTON[1] + r"\1\2", source, count=1)
    source = source.replace(MARQUE_TETE[0] + MARQUE_TETE[1], bloc_tete(page_fr))
    return source.replace(MARQUE_BOUTON[0] + MARQUE_BOUTON[1], bloc_bouton(chemin_public(PAGES[page_fr]), "en"))


def sitemap() -> str:
    ancien = (RACINE / "sitemap.xml").read_text(encoding="utf-8")
    entrees = re.findall(r"(?s)<url>.*?</url>", ancien)
    infos = []
    for e in entrees:
        loc = re.search(r"<loc>([^<]+)</loc>", e).group(1)
        if "/en/" in loc:
            continue
        lastmod = re.search(r"<lastmod>([^<]+)</lastmod>", e)
        prio = re.search(r"<priority>([^<]+)</priority>", e)
        freq = re.search(r"<changefreq>([^<]+)</changefreq>", e)
        infos.append((loc, lastmod and lastmod.group(1), freq and freq.group(1), prio and prio.group(1)))
    inverse = {adresse(fr): adresse(en) for fr, en in PAGES.items()}
    lignes = ['<?xml version="1.0" encoding="UTF-8"?>',
              '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']

    def url(loc, lastmod, freq, prio, fr, en):
        l = ["  <url>", f"    <loc>{loc}</loc>"]
        if fr and en:
            l += [f'    <xhtml:link rel="alternate" hreflang="fr" href="{fr}"/>',
                  f'    <xhtml:link rel="alternate" hreflang="en" href="{en}"/>',
                  f'    <xhtml:link rel="alternate" hreflang="x-default" href="{fr}"/>']
        l += [f"    <lastmod>{lastmod}</lastmod>"] * bool(lastmod) + [f"    <changefreq>{freq}</changefreq>"] * bool(freq) + [f"    <priority>{prio}</priority>"] * bool(prio)
        return l + ["  </url>"]

    for loc, lastmod, freq, prio in infos:
        en = inverse.get(loc)
        lignes += url(loc, lastmod, freq, prio, loc if en else None, en)
    for loc, lastmod, freq, prio in infos:
        if loc in inverse:
            lignes += url(inverse[loc], lastmod, freq, prio, loc, inverse[loc])
    return "\n".join(lignes + ["</urlset>", ""])


# ---------------------------------------------------------------- commandes

def tout_construire(dico: dict[str, str]) -> tuple[dict[str, str], list[str]]:
    """{fichier: contenu attendu} pour les pages FR, EN et le sitemap ; textes manquants."""
    trad = Traducteur(dico)
    fichiers = {}
    for fr, en in PAGES.items():
        fichiers[fr] = page_francaise(fr)
        fichiers[en] = page_anglaise(fr, trad, fichiers[fr])
    fichiers["sitemap.xml"] = sitemap()
    return fichiers, list(dict.fromkeys(trad.manquants))


def balises_differentes(fr: str, en: str) -> bool:
    """Vrai si la traduction n'a pas exactement les mêmes balises (liens, classes) que le français."""
    def jeu(t: str) -> list[str]:
        return sorted(re.sub(r"\s+", " ", b) for b in BALISE.findall(t))
    return jeu(fr) != jeu(en)


def verifier() -> list[str]:
    """Défauts de la version anglaise (vide si tout va bien). Utilisé par outils/controle.py."""
    dico = charger()
    fichiers, manquants = tout_construire(dico)
    defauts = [f"traduction manquante : « {m[:90]} » -> python outils/anglais.py extraire" for m in manquants]
    defauts += [f"traduction aux balises différentes du français : « {fr[:90]} »" for fr, en in dico.items() if en and balises_differentes(fr, en)]
    for f, contenu in fichiers.items():
        p = RACINE / f
        if not p.exists() or p.read_text(encoding="utf-8") != contenu:
            defauts.append(f"{f} n'est pas à jour -> python outils/anglais.py construire")
    return defauts


def main() -> int:
    commande = sys.argv[1] if len(sys.argv) > 1 else "verifier"
    dico = charger()
    if commande == "extraire":
        _, manquants = tout_construire(dico)
        for m in manquants:
            dico.setdefault(m, "")
        enregistrer(dico)
        vides = sum(1 for v in dico.values() if not v)
        print(f"{len(dico)} textes au dictionnaire, {vides} sans traduction.")
        return 0
    if commande == "construire":
        fichiers, manquants = tout_construire(dico)
        for f, contenu in fichiers.items():
            p = RACINE / f
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(contenu, encoding="utf-8", newline="\n")
        print(f"{len(fichiers)} fichiers écrits, {len(manquants)} textes sans traduction.")
        return 1 if manquants else 0
    defauts = verifier()
    for d in defauts:
        print(" -", d)
    print("Version anglaise à jour." if not defauts else f"{len(defauts)} défaut(s).")
    return 1 if defauts else 0


if __name__ == "__main__":
    sys.exit(main())
