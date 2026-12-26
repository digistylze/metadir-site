"""Contrôle SEO et poids du site metadir.ch : échoue (code 1) au moindre défaut.

Usage (depuis la racine du dépôt) : python outils/controle.py [dossier du site]
Lancé aussi par l'action GitHub « Contrôle du site » à chaque envoi.

Défauts surveillés (corrigés le 5.12.2026, ils ne doivent pas revenir) :
- image de plus de 300 Ko chargée par une page (l'accueil pesait 43 Mo) ;
- fond d'image écrit en style="background-image" hors bandeau du haut
  (il se charge d'office : utiliser data-bg, voir outils/images.py) ;
- <img> sans alt, ou hors en-tête et bandeau sans loading="lazy" ;
- titre ou description coupés par Google (mesure en pixels, outils/serp.py),
  doublons, H1 absent ou multiple ;
- canonique ou og:url différente de l'adresse de la page ;
- lien interne cassé ou vers index.html (l'accueil est « / ») ;
- page indexable absente du sitemap, ou sitemap qui cite une page absente ;
- données structurées illisibles ou manquantes (fil d'Ariane, entreprise, service) ;
- texte de remplissage visible (« Prénom Nom », « Client satisfait », « Lorem »…).

Version anglaise (/en/, ajoutée le 5.12.2026, produite par outils/anglais.py) :
- page anglaise absente, pas à jour ou traduction manquante (outils/anglais.py verifier) ;
- <html lang> faux, liens hreflang absents ou non réciproques entre FR et EN ;
- page anglaise qui renvoie vers une page française (hors offres d'emploi et bouton FR) ;
- texte français resté dans une page anglaise (texte visible, alt, title, aria-label, placeholder).

Lot UI/UX (5.12.2026) :
- lien « Aller au contenu » absent, <main id="contenu"> absent ou multiple ;
- menu mobile sans bouton devis ni téléphone (header__nav-actions) ;
- pied de page différent d'une page à l'autre (un seul pied par langue, sauf le
  formulaire de devis plein écran) ou sans liens Mentions légales / Confidentialité ;
- pages légales absentes (FR et EN), ou mentions légales sans numéro IDE ;
- choix de formulaire écrits en <div> (inutilisables au clavier : <button type="button">) ;
- champ e-mail sans contrôle (window.metadirEmailValide de js/site.js) ;
- formulaire sans ligne de confidentialité sous le bouton d'envoi ;
- points du carrousel masqués aux lecteurs d'écran (aria-hidden) ;
- légendes de réalisations répétées ou vagues (moins de 4 mots) ;
- titre de page indexable sans « Genève » (« Geneva » en anglais) ;
- lien interne en .html (adresses propres depuis le 5.12.2026 : cleanUrls de vercel.json),
  ancienne adresse sans redirection 308 (ANCIENNES_ADRESSES) ;
- chemin relatif (css/…, ../assets/…) : cleanUrls sert aussi /a-propos/ (barre finale),
  où un chemin relatif ne se charge plus et la page perd sa mise en forme ;
- menu, bouton flottant, fenêtre « Quitter la page ? » et bouton d'en-tête revenus
  à leur ancien comportement (voir controler_ui).

Contrôle complet du 26.12.2026 (voir controler_textes et controler_reglages) :
- année écrite en dur dans le pied de page, un titre de page ou un intertitre
  (« © 2026 » devient faux au 1er janvier) ;
- tiret long ou demi-cadratin dans un texte public, balises, données structurées
  et textes des scripts compris (l'objet des e-mails reçus par l'entreprise excepté) ;
- « flat » dans l'anglais du site (écrire « apartment » ; « flat roof » reste permis) ;
- délai de réponse contradictoire : la réponse est promise sous 24 h, le devis sous 48 h ;
- page indexable de moins de 150 mots (la page Services en avait 102) ;
- polices sans repli à la bonne largeur : les titres changeaient de nombre de lignes à
  l'arrivée des polices (CLS de 0,30 sur /services/facades-metalliques, 0,1 au plus) ;
- images de /assets/ servies sans durée de cache (vercel.json).

Le rendu (débordement, cibles tactiles, contrastes, boutons du bandeau visibles en
moins d'une seconde, formulaire de bout en bout) se teste dans un navigateur :
node outils/ui-test.mjs <adresse du site> (voir l'en-tête du fichier).

Pour une nouvelle image : python outils/images.py (WebP de 250 Ko au plus).
"""
from __future__ import annotations

import html
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import unquote, urljoin, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
from serp import problemes_description, problemes_titre  # noqa: E402

RACINE = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
SITE = "https://www.metadir.ch/"
POIDS_MAX = 300 * 1024
REMPLISSAGE = re.compile(r"Prénom Nom|Client satisfait|First name Last name|Satisfied client|Lorem ipsum|\bTODO\b|à compléter|XXX", re.I)
SERVICES = ("services/garde-corps.html", "services/facades-metalliques.html", "services/structures-metalliques.html",
            "en/services/railings.html", "en/services/metal-facades.html", "en/services/steel-structures.html")
# anciennes adresses (avant le 5.12.2026) : redirigées en 308, avec et sans .html
ANCIENNES_ADRESSES = {
    "/services/facades": "/services/facades-metalliques",
    "/services/structures": "/services/structures-metalliques",
    "/services/job-metallier": "/jobs/metallier-serrurier",
    "/services/job-poseur": "/jobs/poseur-monteur",
    "/services/job-soudeur": "/jobs/soudeur",
    "/en/services/facades": "/en/services/metal-facades",
}
ACCUEILS = ("index.html", "en/index.html")
OFFRES_EMPLOI = re.compile(r"^(jobs\.html|jobs/[\w-]+\.html)$")
FRANCAIS = re.compile(r"[éèêëàâçùûôîÉÈÀ]|\b(?:le|la|les|des|du|une|et|est|pour|avec|nous|vous|votre|vos|notre|nos|sur|dans|qui|que|devis|garde-corps)\b", re.I)
FRANCAIS_PERMIS = re.compile(r"Chemin des Clochettes|Office des autorisations de construire|Version française")
MOTS_MIN = 150
ANNEE = re.compile(r"\b20\d\d\b")
TIRET_LONG = re.compile("[\u2013\u2014]")  # demi-cadratin et cadratin
FLAT = re.compile(r"\bflats?\b(?! (?:roof|bar|steel|sheet|panel|surface)s?\b)", re.I)
DELAI_REPONSE = re.compile(r"\b(?:réponse|répond\w*|repl(?:y|ies)|respon[ds]e?s?) (?:sous|en|within|in) 48\b", re.I)

erreurs: list[str] = []


def erreur(page: str, message: str) -> None:
    erreurs.append(f"{page} : {message}")


def pages() -> list[Path]:
    return (sorted(RACINE.glob("*.html")) + sorted((RACINE / "services").glob("*.html")) + sorted((RACINE / "jobs").glob("*.html"))
            + sorted((RACINE / "en").glob("*.html")) + sorted((RACINE / "en" / "services").glob("*.html")))


def rel(p: Path) -> str:
    return p.relative_to(RACINE).as_posix()


def adresse(page: Path) -> str:
    r = rel(page)
    return SITE if r == "index.html" else SITE + "en/" if r == "en/index.html" else SITE + r.removesuffix(".html")


def restes_francais(texte: str) -> list[str]:
    """Mots ou lettres françaises d'un texte anglais (expressions permises retirées)."""
    return sorted(set(m.group(0) for m in FRANCAIS.finditer(FRANCAIS_PERMIS.sub(" ", texte))))


def controler_bilingue(pages_html: dict[str, str]) -> None:
    """Version anglaise : à jour, hreflang réciproques, langue, liens et restes de français."""
    import anglais  # noqa: PLC0415

    if RACINE == Path(__file__).resolve().parent.parent:
        for d in anglais.verifier():
            erreur("outils/anglais.py", d)
    par_adresse = {adresse(RACINE / n): n for n in pages_html}
    for nom, s in pages_html.items():
        anglaise = nom.startswith("en/")
        m = re.search(r'<html\b[^>]*\blang="([^"]*)"', s)
        attendu = "en" if anglaise else "fr"
        if not m or m.group(1) != attendu:
            erreur(nom, f'<html lang="{m.group(1) if m else ""}"> au lieu de "{attendu}"')
        alternes = dict(re.findall(r'<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"', s))
        if anglaise and not alternes:
            erreur(nom, "liens hreflang absents")
        if alternes:
            if set(alternes) != {"fr", "en", "x-default"} or alternes["x-default"] != alternes["fr"]:
                erreur(nom, f"hreflang incomplets : {alternes}")
            if adresse(RACINE / nom) not in alternes.values():
                erreur(nom, "hreflang sans l'adresse de la page elle-même")
            for url in set(alternes.values()):
                autre = par_adresse.get(url)
                if autre is None:
                    erreur(nom, f"hreflang vers une page absente : {url}")
                elif dict(re.findall(r'<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"', pages_html[autre])) != alternes:
                    erreur(nom, f"hreflang non réciproques avec {autre}")
        if not anglaise:
            continue
        page = RACINE / nom
        for balise in re.findall(r"<a\b[^>]*>", s):
            m = re.search(r'\bhref="([^"]*)"', balise)
            if not m or "header__lang" in balise:
                continue
            cible = resoudre(page, html.unescape(m.group(1)))
            if cible is None or cible.suffix != ".html" or not cible.is_relative_to(RACINE):
                continue
            visee = rel(cible)
            if not visee.startswith("en/") and not OFFRES_EMPLOI.match(visee):
                erreur(nom, f"lien vers une page française : {m.group(1)}")
        visible = html.unescape(re.sub(r"<[^>]+>", " ", sans_masque(s)))
        attributs = " ".join(html.unescape(v) for v in re.findall(r'\b(?:alt|title|aria-label|placeholder)="([^"]*)"', s))
        titre_meta = " ".join(html.unescape(v) for v in re.findall(r'<meta (?:name|property)="(?:description|og:title|og:description|keywords)" content="([^"]*)"', s))
        for mot in restes_francais(visible + " " + attributs + " " + titre_meta):
            erreur(nom, f"texte français dans la page anglaise : « {mot} »")


def resoudre(depuis: Path, lien: str) -> Path | None:
    """Fichier visé par un lien interne, ou None si le lien sort du site."""
    lien = lien.strip()
    if not lien or lien.startswith(("#", "mailto:", "tel:", "javascript:", "data:")):
        return None
    u = urlparse(lien)
    if u.scheme in ("http", "https"):
        if u.netloc not in ("www.metadir.ch", "metadir.ch"):
            return None
        chemin = unquote(u.path).lstrip("/")
        base = RACINE
    elif lien.startswith("/"):
        chemin, base = unquote(u.path).lstrip("/"), RACINE
    else:
        chemin, base = unquote(u.path), depuis.parent
    cible = (base / chemin).resolve()
    if chemin.endswith("/") or chemin in ("", "/"):
        cible = cible / "index.html"
    elif not cible.suffix and cible.with_name(cible.name + ".html").is_file():
        cible = cible.with_name(cible.name + ".html")  # adresse sans .html (cleanUrls)
    return cible


def sans_masque(texte: str) -> str:
    """Retire les sections masquées (attribut hidden), scripts et styles."""
    texte = re.sub(r"(?is)<(script|style)\b.*?</\1>", " ", texte)
    texte = re.sub(r"(?is)<!--.*?-->", " ", texte)
    texte = re.sub(r"(?is)<section\b[^>]*\bhidden\b[^>]*>.*?</section>", " ", texte)
    return texte


def types_ld(d) -> list[str]:
    out: list[str] = []
    if isinstance(d, dict):
        t = d.get("@type")
        if isinstance(t, str):
            out.append(t)
        elif isinstance(t, list):
            out += t
        for v in d.values():
            out += types_ld(v)
    elif isinstance(d, list):
        for v in d:
            out += types_ld(v)
    return out


def chaines_ld(d) -> list[str]:
    """Toutes les valeurs de texte des données structurées."""
    if isinstance(d, dict):
        return [t for v in d.values() for t in chaines_ld(v)]
    if isinstance(d, list):
        return [t for v in d for t in chaines_ld(v)]
    return [d] if isinstance(d, str) else []


def textes_script(code: str) -> list[str]:
    """Textes d'un script, commentaires ignorés, sauf l'objet des e-mails envoyés à l'entreprise."""
    import anglais  # noqa: PLC0415

    return [anglais.texte_js(contenu) for debut, _, _, contenu in anglais.chaines_js(code)
            if not re.search(r"""['"]_subject['"]\s*,\s*$""", code[max(0, debut - 30):debut])]


def textes_publics(s: str) -> list[str]:
    """Ce que lisent les visiteurs et Google : texte, attributs, titre, descriptions, données structurées, scripts."""
    visible = sans_masque(s)
    textes = [html.unescape(ligne) for ligne in re.sub(r"<[^>]+>", " ", visible).split("\n")]
    textes += [html.unescape(v) for v in re.findall(r'\b(?:alt|title|aria-label|placeholder|data-label)="([^"]*)"', visible)]
    textes += [html.unescape(v) for v in re.findall(r'<meta (?:name|property)="(?:description|keywords|og:[\w:]+|twitter:[\w:]+)" content="([^"]*)"', s)]
    for ouverture, code in re.findall(r"(?is)<script\b([^>]*)>(.*?)</script>", s):
        if "ld+json" in ouverture:
            try:
                textes += chaines_ld(json.loads(code))
            except json.JSONDecodeError:
                pass  # signalé avec les données structurées
        else:
            textes += textes_script(code)
    return [re.sub(r"\s+", " ", x).strip() for x in textes if x.strip()]


def controler_textes(pages_html: dict[str, str]) -> None:
    """Défauts de texte corrigés le 26.12.2026 : ils ne doivent pas revenir."""
    for nom, s in pages_html.items():
        textes = textes_publics(s)
        pied = re.search(r'(?s)<footer class="footer">.*?</footer>', s)
        titres = re.findall(r"(?s)<(?:title|h[1-6])\b[^>]*>(.*?)</(?:title|h[1-6])>", sans_masque(s))
        titres += re.findall(r'<meta property="og:title" content="([^"]*)"', s)
        for lieu, contenus in (("le pied de page", [pied.group(0)] if pied else []), ("un titre", titres)):
            for contenu in contenus:
                texte = html.unescape(re.sub(r"<[^>]+>", " ", contenu))
                for annee in sorted(set(ANNEE.findall(texte))):
                    erreur(nom, f"année {annee} écrite en dur dans {lieu} : elle sera fausse au 1er janvier (la retirer)")
        for texte in dict.fromkeys(x for x in textes if TIRET_LONG.search(x)):
            i = TIRET_LONG.search(texte).start()
            erreur(nom, f"tiret long dans un texte public (virgule, deux-points ou « à ») : « {texte[max(0, i - 40):i + 40].strip()} »")
        if nom.startswith("en/"):
            for texte in dict.fromkeys(x for x in textes if FLAT.search(x)):
                i = FLAT.search(texte).start()
                erreur(nom, f"« flat » dans l'anglais (écrire « apartment ») : « {texte[max(0, i - 40):i + 30].strip()} »")
        titre = re.search(r"<title>(.*?)</title>", s, re.S)
        for texte in [titre.group(1)] * bool(titre) + re.findall(r'<meta (?:name|property)="(?:description|og:title|og:description)" content="([^"]*)"', s):
            if DELAI_REPONSE.search(html.unescape(texte)):
                erreur(nom, f"délai contradictoire (réponse sous 24 h, devis chiffré sous 48 h) : « {html.unescape(texte)} »")
        corps = re.search(r'(?s)<main id="contenu">(.*?)</main>', s)
        if corps and not re.search(r'<meta name="robots" content="[^"]*noindex', s):
            mots = len(re.findall(r"[\w’'-]+", html.unescape(re.sub(r"<[^>]+>", " ", sans_masque(corps.group(1))))))
            if mots < MOTS_MIN:
                erreur(nom, f"page indexable de {mots} mots ({MOTS_MIN} au moins)")
    script = (RACINE / "js/site.js").read_text(encoding="utf-8")
    for texte in textes_script(script):
        if TIRET_LONG.search(texte):
            erreur("js/site.js", f"tiret long dans un texte public : « {texte.strip()[:80]} »")


def controler_reglages() -> None:
    """Polices de repli (décalage du titre à l'ouverture) et durée de cache des images."""
    style = (RACINE / "css/style.css").read_text(encoding="utf-8")
    for variable, police in (("--font-heading", "General Sans"), ("--font-body", "Inter")):
        m = re.search(re.escape(variable) + r":\s*([^;]+);", style)
        pile = [p.strip(" '\"") for p in m.group(1).split(",")] if m else []
        if pile[:2] != [police, police + " repli"]:
            erreur("css/style.css", f"{variable} sans « {police} repli » juste après « {police} » : le texte saute à l'arrivée de la police")
        if not re.search(r"@font-face\s*\{[^}]*font-family:\s*['\"]" + re.escape(police) + r" repli['\"][^}]*local\(", style):
            erreur("css/style.css", f"police « {police} repli » absente (@font-face avec local())")
    vercel = RACINE / "vercel.json"
    config = json.loads(vercel.read_text(encoding="utf-8")) if vercel.exists() else {}
    durees = [int(d) for r in config.get("headers", []) if r.get("source", "").startswith("/assets/")
              for h in r.get("headers", []) if h.get("key", "").lower() == "cache-control" for d in re.findall(r"max-age=(\d+)", h.get("value", ""))]
    if not durees or max(durees) < 86400:
        erreur("vercel.json", "images de /assets/ sans durée de cache : redemandées à chaque page (headers, Cache-Control, un jour au moins)")


def controler_image(page: str, fichier: Path | None, lien: str) -> None:
    if fichier is None:
        return
    if not fichier.exists():
        erreur(page, f"image introuvable : {lien}")
    elif fichier.stat().st_size > POIDS_MAX:
        erreur(page, f"image de {fichier.stat().st_size // 1024} Ko (300 au plus) : {lien} -> python outils/images.py")


LEGALES = {"fr": ("mentions-legales.html", "confidentialite.html"), "en": ("en/legal-notice.html", "en/privacy.html")}
SANS_PIED = ("devis.html", "en/quote.html")  # formulaire de devis plein écran


def pied_normalise(nom: str, s: str) -> str | None:
    """Pied de page avec ses liens en adresses complètes, sans le bouton de langue (propre à chaque page)."""
    m = re.search(r'(?s)<footer class="footer">.*?</footer>', s)
    if not m:
        return None
    pied = re.sub(r"\s+", " ", re.sub(r"(?s)<!-- langue -->.*?<!-- /langue -->", "", m.group(0)))
    base = adresse(RACINE / nom)
    return re.sub(r'href="([^"]*)"', lambda h: 'href="' + urljoin(base, h.group(1)) + '"', pied)


def controler_ui(pages_html: dict[str, str]) -> None:
    """Lot UI/UX du 5.12.2026 : ces défauts corrigés ne doivent pas revenir."""
    for langue in LEGALES.values():
        for nom in langue:
            if nom not in pages_html:
                erreur(nom, "page légale absente")
    for nom in ("mentions-legales.html", "en/legal-notice.html"):
        if nom in pages_html and not re.search(r"CHE-\d{3}\.\d{3}\.\d{3}", pages_html[nom]):
            erreur(nom, "numéro IDE (CHE-xxx.xxx.xxx) absent des mentions légales")
    reference: dict[str, tuple[str, str]] = {}
    for nom, s in pages_html.items():
        langue = "en" if nom.startswith("en/") else "fr"
        if not re.search(r'<body>\s*<a class="lien-evitement" href="#contenu">', s):
            erreur(nom, "lien « Aller au contenu » absent en tête de page")
        if s.count('<main id="contenu">') != 1 or s.count("</main>") != 1:
            erreur(nom, '<main id="contenu"> absent ou multiple')
        nav = re.search(r'(?s)<nav class="header__nav".*?</nav>', s)
        if not nav or "header__nav-actions" not in nav.group(0) or 'href="tel:' not in nav.group(0):
            erreur(nom, "menu sans bouton devis ni téléphone (header__nav-actions)")
        pied = pied_normalise(nom, s)
        if nom not in SANS_PIED:
            if pied is None:
                erreur(nom, "pied de page absent")
            else:
                for legale in LEGALES[langue]:
                    if 'href="' + adresse(RACINE / legale) + '"' not in pied:
                        erreur(nom, f"lien vers {legale} absent du pied de page")
                if langue not in reference:
                    reference[langue] = (nom, pied)
                elif pied != reference[langue][1]:
                    erreur(nom, f"pied de page différent de celui de {reference[langue][0]} (un seul pied pour tout le site)")
        if re.search(r'<div class="wizard__option[ "]', s):
            erreur(nom, 'choix de formulaire en <div> : écrire <button type="button" class="wizard__option">')
        if 'type="email"' in s and "metadirEmailValide(" not in s:
            erreur(nom, "champ e-mail sans contrôle (window.metadirEmailValide)")
        if re.search(r"\b(cw|wizard|job)-submit\b", s):
            mention = re.search(r'(?s)<p class="wizard__mentions">.*?</p>', s)
            cible = "/confidentialite" if langue == "fr" else "/en/privacy"
            if not mention or cible not in mention.group(0):
                erreur(nom, f"ligne de confidentialité absente sous le bouton d'envoi (lien vers {cible})")
        if re.search(r'class="realisations-dots"[^>]*aria-hidden', s):
            erreur(nom, "points du carrousel masqués aux lecteurs d'écran (aria-hidden)")
        # Réalisations : chaque photo a sa propre légende (plus de « Garde-corps sur mesure » ×3)
        for motif in (r'<img src="[^"]*assets/img/(?:portfolio|realisations)/[^"]+" alt="([^"]*)"',
                      r'<span class="realisation__caption">([^<]*)</span>'):
            textes = re.findall(motif, s)
            doublons = sorted({t for t in textes if textes.count(t) > 1})
            courts = sorted({t for t in textes if len(t.split()) < 4})
            if doublons:
                erreur(nom, f"légende de réalisation répétée : {doublons[0]!r} (une légende par photo)")
            if courts:
                erreur(nom, f"légende de réalisation trop vague : {courts[0]!r} (4 mots au moins)")
    script = (RACINE / "js/site.js").read_text(encoding="utf-8")
    for motif, message in (
        ("window.metadirEmailValide", "contrôle d'e-mail commun absent"),
        ("aria-expanded", "état du menu non annoncé (aria-expanded)"),
        ("(contact|devis|quote)", "bouton flottant pas masqué sur /en/quote.html"),
        ("brancherModale", "fenêtre « Quitter la page ? » sans focus ni touche Échap"),
    ):
        if motif not in script:
            erreur("js/site.js", message)
    style = (RACINE / "css/style.css").read_text(encoding="utf-8")
    if ".header__cta { gap: 0" not in style:
        erreur("css/style.css", "espace entre « un » et « devis » dans le bouton d'en-tête (.header__cta { gap: 0 })")


def main() -> int:
    titres: dict[str, str] = {}
    descriptions: dict[str, str] = {}
    indexables: set[str] = set()
    pages_html: dict[str, str] = {}

    for page in pages():
        nom = rel(page)
        s = page.read_text(encoding="utf-8")
        pages_html[nom] = s
        noindex = bool(re.search(r'<meta name="robots" content="[^"]*noindex', s))
        if not noindex:
            indexables.add(adresse(page))

        # --- titre, description, H1
        m = re.search(r"<title>(.*?)</title>", s, re.S)
        titre = html.unescape(m.group(1).strip()) if m else ""
        m = re.search(r'<meta name="description" content="([^"]*)"', s)
        description = html.unescape(m.group(1)) if m else ""
        if not noindex:
            for p in problemes_titre(titre) + problemes_description(description):
                erreur(nom, p)
            ville = "Geneva" if nom.startswith("en/") else "Genève"
            if ville not in titre:
                erreur(nom, f"titre sans « {ville} » (recherches locales : la ville se voit dans le résultat Google)")
            if titre in titres:
                erreur(nom, f"titre identique à {titres[titre]}")
            if description and description in descriptions:
                erreur(nom, f"description identique à {descriptions[description]}")
            titres.setdefault(titre, nom)
            descriptions.setdefault(description, nom)
        nb_h1 = len(re.findall(r"<h1\b", s))
        if nb_h1 != 1:
            erreur(nom, f"{nb_h1} H1 (1 attendu)")

        # --- canonique et og:url
        if not noindex:
            m = re.search(r'<link rel="canonical" href="([^"]*)"', s)
            if not m or m.group(1) != adresse(page):
                erreur(nom, f"canonique {m.group(1) if m else 'absente'} au lieu de {adresse(page)}")
            m = re.search(r'<meta property="og:url" content="([^"]*)"', s)
            if m and m.group(1) != adresse(page):
                erreur(nom, f"og:url {m.group(1)} au lieu de {adresse(page)}")

        # --- liens internes
        for lien in re.findall(r'<a\b[^>]*\bhref="([^"]*)"', s):
            if re.search(r"(^|/)index\.html", lien):
                erreur(nom, f"lien vers index.html ({lien}) : écrire « / »")
                continue
            cible = resoudre(page, lien)
            if cible is not None and not cible.exists():
                erreur(nom, f"lien cassé : {lien}")
            elif cible is not None and urlparse(lien).path.endswith(".html"):
                erreur(nom, f"lien en .html ({lien}) : écrire l'adresse sans .html")

        # --- chemins relatifs : cassés sur l'adresse à barre finale (/a-propos/) que sert cleanUrls
        # entre guillemets ou entre apostrophes (src='…' : 30 icônes y avaient échappé)
        chemins = [(a, v) for a, _, v in re.findall(r'''\b(href|src|action|poster|data-bg|data-src)=(["'])(.*?)\2''', s)]
        chemins += [("url()", u) for u in re.findall(r"url\(['\"]?([^'\")]+)", s)]
        chemins += [("srcset", p.split()[0]) for _, v in re.findall(r'''\bsrcset=(["'])(.*?)\1''', s) for p in v.split(",") if p.strip()]
        for attr, chemin in chemins:
            if chemin.strip() and not re.match(r"(/|#|\?|[a-z][a-z0-9+.-]*:)", chemin.strip(), re.I):
                erreur(nom, f"chemin relatif {attr} « {chemin} » : écrire un chemin absolu (/{chemin.lstrip('./')})")

        # --- images : poids, existence, chargement
        for lien in re.findall(r"""<img\b[^>]*\bsrc=["']([^"']*)["']""", s):
            controler_image(nom, resoudre(page, lien), lien)
        for lien in re.findall(r'data-bg="([^"]*)"', s):
            controler_image(nom, resoudre(page, lien), lien)
        for lien in re.findall(r'<link rel="preload" as="image" href="([^"]*)"', s):
            controler_image(nom, resoudre(page, lien), lien)
        for lien in re.findall(r"url\(['\"]?([^'\")]+)['\"]?\)", s):
            controler_image(nom, resoudre(page, lien), lien)
        for lien in re.findall(r'<meta property="og:image" content="([^"]*)"', s):
            controler_image(nom, resoudre(page, lien), lien)
        for balise in re.findall(r'<[a-z]+\b[^>]*style="[^"]*background-image[^"]*"[^>]*>', s, re.I):
            if not re.search(r'class="[^"]*hero', balise):
                erreur(nom, f"fond d'image chargé d'office hors bandeau (passer en data-bg) : {balise[:90]}")
        entete_fin = s.find("</header>")
        for m in re.finditer(r"<img\b[^>]*>", s):
            balise = m.group(0)
            if not re.search(r"\balt=", balise):
                erreur(nom, f"image sans attribut alt : {balise[:90]}")
            differable = m.start() > entete_fin and not re.search(r"hero|banner-calque|logos-", balise)
            if differable and 'loading="lazy"' not in balise:
                erreur(nom, f'image sans loading="lazy" : {balise[:90]}')

        # --- données structurées
        types: list[str] = []
        for bloc in re.findall(r'<script type="application/ld\+json">(.*?)</script>', s, re.S):
            try:
                types += types_ld(json.loads(bloc))
            except json.JSONDecodeError as e:
                erreur(nom, f"données structurées illisibles : {e}")
        if not noindex:
            if nom in ACCUEILS:
                if not {"LocalBusiness", "HomeAndConstructionBusiness"} & set(types):
                    erreur(nom, "données structurées de l'entreprise absentes")
            elif "BreadcrumbList" not in types:
                erreur(nom, "fil d'Ariane (BreadcrumbList) absent des données structurées")
            if nom in SERVICES and "Service" not in types:
                erreur(nom, "données structurées Service absentes")

        # --- textes de remplissage visibles
        visible = html.unescape(re.sub(r"<[^>]+>", " ", sans_masque(s)))
        for t in sorted(set(REMPLISSAGE.findall(visible))):
            erreur(nom, f"texte de remplissage visible : « {t} »")

    # --- version anglaise
    controler_bilingue(pages_html)

    # --- lot UI/UX : accès clavier, pied de page unique, formulaires
    controler_ui(pages_html)

    # --- contrôle complet du 26.12.2026 : textes datés, tirets longs, anglais, polices, cache
    controler_textes(pages_html)
    controler_reglages()

    # --- feuille de style et script
    for fichier in (RACINE / "css/style.css", RACINE / "js/site.js"):
        texte = fichier.read_text(encoding="utf-8")
        for lien in re.findall(r"url\(['\"]?([^'\")]+)['\"]?\)", texte):
            if lien.startswith(("http", "data:")) or "foo.svg" in lien:
                continue
            controler_image(rel(fichier), resoudre(fichier, lien), lien)

    # --- sitemap et robots
    plan = RACINE / "sitemap.xml"
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    locs = {e.text.strip() for e in ET.parse(plan).getroot().findall("s:url/s:loc", ns)}
    for u in sorted(indexables - locs):
        erreur("sitemap.xml", f"page indexable absente : {u}")
    for u in sorted(locs - indexables):
        erreur("sitemap.xml", f"adresse sans page indexable : {u}")
    if "Sitemap: https://www.metadir.ch/sitemap.xml" not in (RACINE / "robots.txt").read_text(encoding="utf-8"):
        erreur("robots.txt", "ligne Sitemap absente")

    # --- redirection de /index.html
    vercel = RACINE / "vercel.json"
    config = json.loads(vercel.read_text(encoding="utf-8")) if vercel.exists() else {}
    attendues = [("/index.html", "/"), ("/en/index.html", "/en/")]
    for ancienne, nouvelle in ANCIENNES_ADRESSES.items():
        attendues += [(ancienne, nouvelle), (ancienne + ".html", nouvelle)]
        if not resoudre(RACINE / "index.html", nouvelle).exists():
            erreur("vercel.json", f"redirection vers une page absente : {nouvelle}")
    for source, destination in attendues:
        if not any(r.get("source") == source and r.get("destination") == destination and r.get("permanent") for r in config.get("redirects", [])):
            erreur("vercel.json", f"redirection {source} -> {destination} absente")
    if config.get("cleanUrls") is not True:
        erreur("vercel.json", "cleanUrls absent : les adresses sans .html renverraient 404")

    if erreurs:
        print(f"{len(erreurs)} défaut(s) :")
        for e in erreurs:
            print(" -", e)
        return 1
    print(f"Contrôle réussi : {len(pages())} pages, {len(indexables)} indexables, aucune image de plus de 300 Ko.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
