// Contrôle du rendu de metadir.ch dans un vrai navigateur (lot UI/UX du 5.12.2026).
// Complète outils/controle.py, qui ne lit que le code : échoue (code 1) au moindre défaut.
//
// Usage : node ui-test.mjs <adresse du site | dossier du dépôt>
//   - adresse : un aperçu Vercel ou la production ;
//   - dossier : le test sert lui-même les fichiers du dépôt le temps de tourner ;
//   - à lancer depuis un dossier où les modules playwright et axe-core sont installés
//     (le dépôt du site n'a pas de package.json) : copier le fichier dans ce dossier.
// Les envois vers Formspree sont interceptés : aucun e-mail n'est envoyé au client.
//
// Vérifie, sur ordinateur (1440 px) et sur mobile (390 px) :
//   - aucun élément ne déborde de l'écran sur le côté ;
//   - zones à toucher d'au moins 44 px sur mobile (24 px pour les points des carrousels),
//     liens dans le texte exceptés ; aucun texte de moins de 12 px ;
//   - aucun défaut d'accessibilité « grave » ou « critique » (axe, WCAG 2.1 A et AA) ;
//   - les boutons du bandeau du haut sont visibles moins d'une seconde après l'ouverture ;
//   - le menu mobile s'ouvre, annonce son état et se ferme avec Échap ;
//   - les formulaires (contact, devis anglais, candidature) : choix au clavier qui passent
//     seuls à l'étape suivante, budget facultatif, adresse e-mail refusée si invalide,
//     envoi accepté une fois corrigée, fenêtre « Quitter la page ? » fermée par Échap.
import { chromium } from "playwright";
import { createRequire } from "node:module";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const CIBLE = process.argv[2] || ".";
let serveur = null;
let BASE = CIBLE.replace(/\/$/, "");
if (!/^https?:/.test(CIBLE)) {
  // dossier du dépôt : petit serveur de fichiers, fermé à la fin du test
  const racine = path.resolve(CIBLE);
  const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml",
    ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".json": "application/json", ".xml": "application/xml" };
  serveur = http.createServer((req, res) => {
    let u = decodeURIComponent(req.url.split("?")[0]);
    // comme cleanUrls de vercel.json : /a-propos et /a-propos/ servent a-propos.html
    if (u.endsWith("/")) u = fs.existsSync(path.join(racine, u, "index.html")) || u === "/" ? u + "index.html" : u.slice(0, -1) + ".html";
    else if (!path.extname(u)) u += ".html";
    const f = path.join(racine, u);
    if (!f.startsWith(racine)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, (e, b) => {
      if (e) { res.writeHead(404); return res.end("404"); }
      res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
      res.end(b);
    });
  });
  await new Promise((ok) => serveur.listen(0, "127.0.0.1", ok));
  BASE = `http://127.0.0.1:${serveur.address().port}`;
}
const PAGES = ["/", "/services", "/services/garde-corps", "/services/facades-metalliques", "/services/structures-metalliques",
  "/a-propos", "/contact", "/devis", "/jobs", "/fermer-terrasse-balcon-geneve",
  "/jobs/metallier-serrurier", "/mentions-legales", "/confidentialite", "/404",
  "/en/", "/en/services", "/en/services/railings", "/en/services/metal-facades", "/en/services/steel-structures",
  "/en/about", "/en/contact", "/en/quote", "/en/enclose-terrace-balcony-geneva",
  "/en/legal-notice", "/en/privacy",
  // adresses à barre finale : servies aussi par cleanUrls, la mise en forme doit suivre
  "/a-propos/", "/services/garde-corps/", "/jobs/soudeur/"];
const VUES = {
  ordi: { viewport: { width: 1440, height: 900 } },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const defauts = [];
const defaut = (vue, page, message) => defauts.push(`${vue} ${page} : ${message}`);
const navigateur = await chromium.launch({ channel: "chrome" });

// Interception posée (await) AVANT toute navigation : sur le site en ligne, aucun
// envoi de test ne doit partir chez le client.
async function interceptionFormspree(page) {
  const envois = [];
  await page.route("**/formspree.io/**", (route) => {
    envois.push(route.request().url());
    route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true,"next":"/thanks"}' });
  });
  return envois;
}

// ---------- 1. Chaque page, sur chaque écran ----------
for (const [vue, options] of Object.entries(VUES)) {
  const contexte = await navigateur.newContext({ ...options, locale: "fr-CH" });
  for (const chemin of PAGES) {
    const page = await contexte.newPage();
    await interceptionFormspree(page);
    const erreursJs = [];
    page.on("pageerror", (e) => erreursJs.push(e.message));
    const introuvables = [];
    page.on("response", (r) => {
      const u = new URL(r.url());
      if (u.origin === new URL(BASE).origin && r.status() >= 400 && r.request().resourceType() !== "document") introuvables.push(`${u.pathname} (${r.status()})`);
    });
    await page.goto(BASE + chemin, { waitUntil: "load" });
    await page.waitForTimeout(1000);
    const m = await page.evaluate((vue) => {
      const vw = document.documentElement.clientWidth;
      const visible = (el) => {
        const s = getComputedStyle(el); const b = el.getBoundingClientRect();
        return s.display !== "none" && s.visibility !== "hidden" && +s.opacity > 0.05 && b.width > 0 && b.height > 0;
      };
      const opaciteReelle = (el) => { let o = 1; for (let p = el; p; p = p.parentElement) o *= +getComputedStyle(p).opacity; return o; };
      const nom = (el) => el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : "")
        + ` « ${(el.innerText || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 28)} »`;
      const debordants = [];
      document.querySelectorAll("body *").forEach((el) => {
        const b = el.getBoundingClientRect();
        if (!b.width || (b.right <= vw + 2 && b.left >= -2) || !visible(el)) return;
        for (let p = el.parentElement; p; p = p.parentElement) if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(p).overflowX)) return;
        debordants.push(`${nom(el)} [${Math.round(b.left)} → ${Math.round(b.right)}]`);
      });
      const petitesCibles = [];
      if (vue === "mobile") {
        document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea").forEach((el) => {
          if (!visible(el) || el.closest(".lien-evitement")) return;
          const b = el.getBoundingClientRect();
          if (b.right <= 0 || b.left >= vw) return; // menu fermé, carte hors écran
          if (el.matches("a") && el.closest("p, li, td, label, .breadcrumb") && !el.matches(".btn")) return; // lien dans le texte
          const point = !!el.closest("[class*='dots']");
          const mini = point ? 24 : 44;
          if (b.height < mini - 0.5 || b.width < (point ? 24 : 24) - 0.5) petitesCibles.push(`${nom(el)} ${Math.round(b.width)}×${Math.round(b.height)} (${mini} px attendus)`);
        });
      }
      const petitsTextes = new Set();
      document.querySelectorAll("p, li, a, span, label, small, td, th, button, h4").forEach((el) => {
        if (!visible(el) || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return;
        if (el.closest(".lien-evitement, [aria-hidden=true]")) return;
        const taille = parseFloat(getComputedStyle(el).fontSize);
        if (taille < 11.9) petitsTextes.add(`${nom(el)} ${taille} px`);
      });
      const boutonsBandeau = [...document.querySelectorAll(".hero .btn, .hero-parallax .btn")].filter((b) => getComputedStyle(b).display !== "none" && b.getBoundingClientRect().width > 0);
      const bandeauCache = boutonsBandeau.filter((b) => opaciteReelle(b) < 0.9).map(nom);
      return { debordants: debordants.slice(0, 6), petitesCibles: petitesCibles.slice(0, 10), petitsTextes: [...petitsTextes].slice(0, 6), bandeauCache };
    }, vue);
    if (m.debordants.length) defaut(vue, chemin, "débordement : " + m.debordants.join(" ; "));
    if (m.petitesCibles.length) defaut(vue, chemin, "zones à toucher trop petites : " + m.petitesCibles.join(" ; "));
    if (m.petitsTextes.length) defaut(vue, chemin, "texte de moins de 12 px : " + m.petitsTextes.join(" ; "));
    if (m.bandeauCache.length) defaut(vue, chemin, "boutons du bandeau encore cachés après 1 s : " + m.bandeauCache.join(" ; "));
    if (erreursJs.length) defaut(vue, chemin, "erreur JavaScript : " + erreursJs.join(" ; "));
    if (introuvables.length) defaut(vue, chemin, "ressource introuvable : " + [...new Set(introuvables)].slice(0, 6).join(" ; "));
    await page.addScriptTag({ content: AXE });
    const graves = await page.evaluate(async () => {
      const r = await axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"], resultTypes: ["violations"] });
      return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id} ×${v.nodes.length} (${v.nodes[0].target.join(" ")})`);
    });
    if (graves.length) defaut(vue, chemin, "accessibilité : " + graves.join(" ; "));
    await page.close();
  }
  await contexte.close();
}

// ---------- 2. Menu mobile ----------
{
  const contexte = await navigateur.newContext({ ...VUES.mobile, locale: "fr-CH" });
  const page = await contexte.newPage();
  await page.goto(BASE + "/", { waitUntil: "load" });
  const burger = page.locator(".header__burger");
  await burger.click();
  await page.waitForTimeout(400);
  const ouvert = await page.evaluate(() => ({
    nav: document.querySelector(".header__nav").classList.contains("open"),
    aria: document.querySelector(".header__burger").getAttribute("aria-expanded"),
    devis: !!document.querySelector(".header__nav.open .header__nav-actions .btn--primary"),
  }));
  if (!ouvert.nav || ouvert.aria !== "true" || !ouvert.devis) defaut("mobile", "/", `menu : ouverture incomplète ${JSON.stringify(ouvert)}`);
  const petitsLiensMenu = await page.evaluate(() => [...document.querySelectorAll(".header__nav a")]
    .filter((a) => a.getBoundingClientRect().height > 0)
    .filter((a) => a.getBoundingClientRect().height < 43.5)
    .map((a) => `« ${a.textContent.trim()} » ${Math.round(a.getBoundingClientRect().height)} px`));
  if (petitsLiensMenu.length) defaut("mobile", "/", "menu ouvert : liens de moins de 44 px : " + petitsLiensMenu.join(" ; "));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const ferme = await page.evaluate(() => ({
    nav: document.querySelector(".header__nav").classList.contains("open"),
    aria: document.querySelector(".header__burger").getAttribute("aria-expanded"),
    focus: document.activeElement === document.querySelector(".header__burger"),
  }));
  if (ferme.nav || ferme.aria !== "false" || !ferme.focus) defaut("mobile", "/", `menu : Échap ne le ferme pas proprement ${JSON.stringify(ferme)}`);
  await contexte.close();
}

// ---------- 3. Formulaires de bout en bout ----------
async function parcours(chemin, conteneur, envoi, fin, quitter) {
  const contexte = await navigateur.newContext({ ...VUES.ordi, locale: "fr-CH" });
  const page = await contexte.newPage();
  const envois = await interceptionFormspree(page);
  await page.goto(BASE + chemin, { waitUntil: "load" });
  await page.waitForTimeout(500);
  const actif = () => page.evaluate((c) => document.querySelector(`${c} .wizard__step.active`)?.dataset.step, conteneur);
  let clics = 0;
  let fenetreTestee = false;
  for (let tour = 0; tour < 15; tour++) {
    const etape = await actif();
    const sel = `${conteneur} .wizard__step.active`;
    if (await page.locator(`${sel} input[type=email]`).count()) break;
    const multi = await page.locator(`${sel} .wizard__option.job-multi`).count();
    const facultatif = await page.locator(`${sel} .wizard__facultatif`).count();
    if (facultatif) {
      await page.locator(`${sel} .btn-arrow`).last().click(); // budget laissé vide
      clics++;
    } else if (multi) {
      await page.locator(`${sel} .wizard__option`).first().click();
      await page.locator(`${sel} .btn-arrow`).last().click();
      clics += 2;
    } else {
      const option = await page.locator(`${sel} .wizard__option:not([data-sans-suite])`).first().elementHandle();
      if ((await option.evaluate((o) => o.tagName)) !== "BUTTON") defaut("ordi", chemin, "choix qui n'est pas un bouton");
      await option.focus();
      await page.keyboard.press("Enter"); // au clavier
      clics++;
      await page.waitForTimeout(600);
      if ((await actif()) === etape) defaut("ordi", chemin, `étape ${etape} : le choix ne fait pas passer à la suite`);
      if ((await option.getAttribute("aria-pressed")) !== "true") defaut("ordi", chemin, `étape ${etape} : choix non annoncé (aria-pressed)`);
    }
    await page.waitForTimeout(450);
    if ((await actif()) === etape) { defaut("ordi", chemin, `bloqué à l'étape ${etape}`); break; }
    if (!fenetreTestee && quitter) {
      fenetreTestee = true;
      await page.locator(quitter).first().click();
      await page.waitForTimeout(300);
      const fenetre = await page.evaluate(() => ({ ouverte: document.getElementById("exitModal")?.classList.contains("open"), focus: document.activeElement?.className || "" }));
      if (!fenetre.ouverte) defaut("ordi", chemin, "fenêtre « Quitter la page ? » absente après un choix");
      else if (!/exit-modal__cancel/.test(fenetre.focus)) defaut("ordi", chemin, "fenêtre « Quitter la page ? » : le focus n'y est pas");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
      if (await page.evaluate(() => document.getElementById("exitModal")?.classList.contains("open"))) defaut("ordi", chemin, "fenêtre « Quitter la page ? » : Échap ne la ferme pas");
    }
  }
  const sel = `${conteneur} .wizard__step.active`;
  for (const champ of await page.locator(`${sel} input:visible`).all()) {
    const type = await champ.getAttribute("type");
    if (type === "text") await champ.fill("Test");
    if (type === "tel") await champ.fill("+41 79 000 00 00");
  }
  const email = page.locator(`${sel} input[type=email]`);
  await email.fill("nom@domaine");
  await page.locator(`${sel} ${envoi}`).click();
  await page.waitForTimeout(400);
  const refus = await page.evaluate((s) => {
    const e = document.querySelector(`${s} input[type=email]`);
    const msg = document.getElementById(e.id + "Erreur");
    return { invalide: e.getAttribute("aria-invalid"), message: msg ? msg.textContent : "" };
  }, sel);
  if (refus.invalide !== "true" || !refus.message) defaut("ordi", chemin, "adresse e-mail invalide acceptée");
  if (envois.length) defaut("ordi", chemin, "envoi parti malgré l'adresse invalide");
  await email.fill("nom@domaine.ch");
  await page.waitForTimeout(150);
  if (await page.locator(`${sel} .champ-erreur`).count()) defaut("ordi", chemin, "message d'erreur resté après correction");
  await page.locator(`${sel} ${envoi}`).click();
  await page.waitForTimeout(1200);
  if (envois.length !== 1) defaut("ordi", chemin, `${envois.length} envoi(s) au lieu de 1`);
  if ((await actif()) !== fin) defaut("ordi", chemin, "écran de confirmation absent après l'envoi");
  console.log(`  ${chemin} : ${clics} actions avant les coordonnées`);
  await contexte.close();
}
await parcours("/contact", "#contactWizard", ".cw-submit", "10", ".header__nav a[href*='propos']");
await parcours("/en/quote", "#wizard", ".wizard-submit", "10", ".header__nav a[href*='about']");
await parcours("/jobs", "#jobWizard", ".job-submit", "6", null);

await navigateur.close();
if (serveur) serveur.close();
if (defauts.length) {
  console.log(`${defauts.length} défaut(s) :`);
  for (const d of defauts) console.log(" -", d);
  process.exit(1);
}
console.log(`Rendu contrôlé : ${PAGES.length} pages × ${Object.keys(VUES).length} écrans, menu mobile et 3 formulaires.`);
