// Petites fonctions du navigateur appelées depuis C# (JS interop).
window.appli = {
  lire: k => localStorage.getItem(k),
  ecrire: (k, v) => localStorage.setItem(k, v),
  plateforme: () => {
    const ua = navigator.userAgent;
    return /iPhone|iPad|iPod/.test(ua) ? "iphone" : /Android/.test(ua) ? "android" : /Windows/.test(ua) ? "windows" : "autre";
  },
  vibrer: ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } },
  telecharger: (nom, texte) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([texte], { type: "application/json" }));
    a.download = nom; a.click();
  },
  // Photo d'un plat : image choisie ou prise, réduite à 480 px (JPEG ~40 Ko) pour tenir dans les données du foyer.
  // taille/qualite : vignettes plus légères pour les aliments et contenants (240 px, ~10 Ko).
  photo: (id, taille = 480, qualite = 0.72) => new Promise(ok => {
    const f = document.getElementById(id)?.files?.[0];
    if (!f) return ok(null);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, taille / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      document.getElementById(id).value = "";
      ok(c.toDataURL("image/jpeg", qualite));
    };
    img.onerror = () => ok(null);
    img.src = URL.createObjectURL(f);
  }),
  lireFichier: id => new Promise(ok => {
    const f = document.getElementById(id).files[0];
    if (!f) return ok(null);
    f.text().then(ok);
  }),
  haut: () => window.scrollTo(0, 0),
  // 25/12/2026 Yoann (2.65) : dit à l'appli si le haut de l'écran est clair, pour choisir la couleur de l'heure et de la batterie.
  // JavaScript obligatoire ici : seul le navigateur connaît l'habillage (suite.js) et le thème du téléphone.
  suivreLeFond: ecran => {
    const sombre = matchMedia("(prefers-color-scheme: dark)");                      // thème sombre du téléphone
    const prevenir = () => {
      const entreprise = document.documentElement.dataset.gabarit === "pro";        // en Entreprise, la barre du haut est bleu nuit
      const verrou = !!document.querySelector(".chargement");                       // écran de la clé du foyer : fond noir
      ecran.invokeMethodAsync("FondDuHaut", !sombre.matches && !entreprise && !verrou);
    };
    sombre.addEventListener("change", prevenir);                                    // le téléphone passe en sombre ou en clair
    document.addEventListener("suite-gabarit", prevenir);                           // toucher sur le rond « Y&S »
    document.addEventListener("visibilitychange", prevenir);                        // retour dans l'appli
    document.getElementById("app") && new MutationObserver(prevenir).observe(document.getElementById("app"), { childList: true });   // la clé vient d'être acceptée
    prevenir();                                                                     // et une première fois tout de suite
  },
  // Conversation : garder la dernière bulle visible (après le rendu de Blazor).
  basDuFil: (id) => requestAnimationFrame(() => { const f = document.getElementById(id); if (f) f.scrollTop = f.scrollHeight; }),
  focus: (id) => setTimeout(() => document.getElementById(id)?.focus(), 50),
  // Fait défiler jusqu'à une partie de l'écran (ex. « Mes repas types » dans Profil), 05/12/2026.
  allerA: (id) => setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 80),

  // iPhone : l'icône de l'écran d'accueil a sa propre mémoire, séparée de Safari.
  // On demande aussi au navigateur de ne pas effacer nos données quand il manque de place.
  etatStockage: async () => {
    let protege = false;
    try { if (navigator.storage && navigator.storage.persist) protege = await navigator.storage.persist(); } catch (e) { }
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const icone = window.navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
    let prive = false;
    try { localStorage.setItem("__t", "1"); localStorage.removeItem("__t"); } catch (e) { prive = true; }
    return { ios, icone, protege, prive };
  },

  // ---- Voix ----
  dire: texte => new Promise(ok => {
    if (!("speechSynthesis" in window)) return ok();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texte);
    u.lang = "fr-FR"; u.rate = 1.02;
    const v = speechSynthesis.getVoices().find(v => v.lang.startsWith("fr"));
    if (v) u.voice = v;
    // Sécurité : certains navigateurs (iPhone notamment) ne signalent pas toujours la fin.
    const secours = setTimeout(ok, 1500 + texte.length * 75);
    u.onend = u.onerror = () => { clearTimeout(secours); ok(); };
    speechSynthesis.speak(u);
  }),
  taire: () => { if ("speechSynthesis" in window) speechSynthesis.cancel(); },
  peutEcouter: () => !!(window.SpeechRecognition || window.webkitSpeechRecognition),
  ecouter: () => new Promise(ok => {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) return ok(null);
    const r = new R();
    r.lang = "fr-FR"; r.interimResults = false; r.maxAlternatives = 1;
    let fait = false;
    r.onresult = e => { fait = true; ok(e.results[0][0].transcript); };
    r.onerror = () => { if (!fait) { fait = true; ok(null); } };
    r.onend = () => { if (!fait) ok(null); };
    r.start();
  }),

  // ---- Animation d'un exercice : silhouette qui va et vient entre ses positions ----
  animer: (id, anim) => {
    const svg = document.getElementById(id);
    if (!svg) return;
    if (svg._stop) svg._stop();
    const NS = "http://www.w3.org/2000/svg";
    const el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); svg.appendChild(e); return e; };
    svg.innerHTML = "";
    // Décor
    if (true)   // le sol, toujours
      el("line", { x1: 2, y1: 100.5, x2: 118, y2: 100.5, class: "anim-sol" });
    if (anim.decor === "tapis") el("rect", { x: 6, y: 99, width: 108, height: 2.5, rx: 1, class: "anim-tapis" });
    if (anim.decor === "banc") el("rect", { x: 74, y: 76, width: 26, height: 5, rx: 1.5, class: "anim-decor" });
    if (anim.decor === "mur") el("rect", { x: 2, y: 40, width: 4, height: 60, class: "anim-decor" });
    if (anim.decor === "marche") el("rect", { x: 30, y: 98, width: 26, height: 3, class: "anim-decor" });
    if (anim.decor === "accroche") el("circle", { cx: 100, cy: 35, r: 2, class: "anim-decor" });
    // Chaise vue de profil (dips) : l'assise et deux pieds.
    if (anim.decor === "chaise") { el("rect", { x: 22, y: 75, width: 24, height: 3, rx: 1, class: "anim-decor" }); el("rect", { x: 23, y: 78, width: 2, height: 22, class: "anim-decor" }); el("rect", { x: 43, y: 78, width: 2, height: 22, class: "anim-decor" }); }
    const elastique = anim.objet === "elastique" ? el("line", { class: "anim-elastique" }) : null;
    // Sangle (ou élastique) tenue à la main et passée sous le pied : étirement des ischios.
    const sangle = anim.objet === "sangle" ? el("line", { class: "anim-elastique" }) : null;
    // Élastique tenu entre les deux mains, sans accroche (écartés, W derrière la tête : 04/12/2026).
    const elastiqueMains = anim.objet === "elastique-mains" ? el("line", { class: "anim-elastique" }) : null;
    // Membres de l'autre côté (plus pâles), puis le corps et le côté visible
    const l2a = el("polyline", { class: "anim-loin" }), l2b = el("polyline", { class: "anim-loin" });
    const tronc = el("path", { class: "anim-corps" });
    const jambe = el("polyline", { class: "anim-corps" }), bras = el("polyline", { class: "anim-corps" });
    const tete = el("circle", { r: 6.5, class: "anim-tete" });
    let objet = null;
    if (anim.objet === "kettlebell") { objet = el("g", {}); objet.innerHTML = '<circle r="5.5" class="anim-objet"/><path d="M-3.5 -4 Q0 -10 3.5 -4" class="anim-anse"/>'; }
    if (anim.objet === "halteres") { objet = el("g", {}); objet.innerHTML = '<rect x="-6" y="-1.2" width="12" height="2.4" rx="1" class="anim-objet"/><rect x="-7" y="-3.5" width="3" height="7" rx="1" class="anim-objet"/><rect x="4" y="-3.5" width="3" height="7" rx="1" class="anim-objet"/>'; }
    if (anim.objet === "roulette") { objet = el("g", {}); objet.innerHTML = '<circle r="5" class="anim-objet"/><line x1="-7" y1="0" x2="7" y2="0" class="anim-anse"/>'; }
    if (anim.objet === "lest" || anim.objet === "lest-main") { objet = el("rect", { width: 5, height: 4, rx: 1.5, class: "anim-objet" }); }

    const poses = anim.poses, n = poses.length;
    const lisse = t => (1 - Math.cos(Math.PI * t)) / 2;
    const pt = (a, b, k, t) => {
      const pa = a[k] || b[k], pb = b[k] || a[k];
      return pa ? [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t] : null;
    };
    const s = p => p.map(v => v.toFixed(1)).join(",");
    let debut = null, stop = false;
    const image = ts => {
      if (stop || !svg.isConnected) return;
      debut ??= ts;
      const cycle = (ts - debut) / 1000 / anim.secondes; // aller (0→1) puis retour
      const segment = Math.floor(cycle) % (2 * (n - 1));
      const t = lisse(cycle % 1);
      const i = segment < n - 1 ? segment : 2 * (n - 1) - segment;
      const sens = segment < n - 1 ? 1 : -1;
      const a = poses[i], b = poses[Math.min(n - 1, Math.max(0, i + sens))];
      const P = k => pt(a, b, k, t);
      const [te, ep, co, ma, ha, ge, pi, dos] = ["tete", "epaule", "coude", "main", "hanche", "genou", "pied", "dos"].map(P);
      tete.setAttribute("cx", te[0]); tete.setAttribute("cy", te[1]);
      tronc.setAttribute("d", dos ? `M${s(ep)} Q${s(dos)} ${s(ha)}` : `M${s(ep)} L${s(ha)}`);
      bras.setAttribute("points", [ep, co, ma].map(s).join(" "));
      jambe.setAttribute("points", [ha, ge, pi].map(s).join(" "));
      const c2 = P("coude2"), m2 = P("main2"), g2 = P("genou2"), p2 = P("pied2");
      l2a.setAttribute("points", m2 ? [ep, c2 || co, m2].map(s).join(" ") : "");
      l2b.setAttribute("points", p2 ? [ha, g2 || ge, p2].map(s).join(" ") : "");
      if (objet) {
        const o = anim.objet === "lest" ? [pi[0] - 2.5, pi[1] - 5] : anim.objet === "lest-main" ? [ma[0] - 2.5, ma[1] - 2] : anim.objet === "kettlebell" ? [ma[0], ma[1] + 6] : anim.objet === "roulette" ? [ma[0], ma[1] + 3] : ma;
        objet.setAttribute("transform", anim.objet === "lest" ? `translate(${s(o)})` : `translate(${s(o)})`);
      }
      if (sangle) { sangle.setAttribute("x1", ma[0]); sangle.setAttribute("y1", ma[1]); sangle.setAttribute("x2", pi[0]); sangle.setAttribute("y2", pi[1]); }
      // L'élastique relie la main visible à la main de l'autre côté (« main2 »).
      if (elastiqueMains && m2) { elastiqueMains.setAttribute("x1", ma[0]); elastiqueMains.setAttribute("y1", ma[1]); elastiqueMains.setAttribute("x2", m2[0]); elastiqueMains.setAttribute("y2", m2[1]); }
      if (elastique) { elastique.setAttribute("x1", 100); elastique.setAttribute("y1", 35); elastique.setAttribute("x2", ma[0]); elastique.setAttribute("y2", ma[1]); }
      requestAnimationFrame(image);
    };
    svg._stop = () => { stop = true; };
    requestAnimationFrame(image);
  },

  // ---- « Bip » de caisse quand un code est lu (Yoann, 29/11/2026) ----
  // Un son court et aigu fabriqué sur place (pas de fichier) : un oscillateur à 1 800 Hz pendant 0,12 seconde.
  // ---- Lecture d'une recette en photo (OCR) ----
  // Tesseract.js (libre, Apache 2.0) lit le texte de la photo DANS le téléphone, sans serveur ni IA payante.
  // Les fichiers (8 Mo) sont dans lib/ocr et ne se chargent qu'au premier usage.
  _ocr: null,
  chargerOcr() {
    return this._ocr ??= new Promise((ok, ko) => {
      if (window.Tesseract) return ok(window.Tesseract);
      const s = document.createElement("script");
      s.src = "_content/Nutrition.UI/lib/ocr/tesseract.min.js";
      s.onload = () => ok(window.Tesseract); s.onerror = () => { this._ocr = null; ko(new Error("lecteur de texte introuvable")); };
      document.head.appendChild(s);
    });
  },
  /** Lit le texte de la photo choisie dans l'input [id] ; null si rien de lisible. */
  lireTexte: id => new Promise(async ok => {
    // On garde le champ et la photo tout de suite : pendant la lecture, l'écran cache le bouton (il disparaît du document).
    const champ = document.getElementById(id);
    const fichier = champ?.files?.[0];
    if (!fichier) return ok(null);
    try {
      const Tesseract = await window.appli.chargerOcr();
      // La photo est ramenée à 2 000 px au plus et en niveaux de gris : la lecture est plus rapide et plus sûre.
      const image = new Image();
      await new Promise((a, b) => { image.onload = a; image.onerror = b; image.src = URL.createObjectURL(fichier); });
      const echelle = Math.min(1, 2000 / Math.max(image.width, image.height));
      const toile = document.createElement("canvas");
      toile.width = Math.round(image.width * echelle); toile.height = Math.round(image.height * echelle);
      const dessin = toile.getContext("2d");
      dessin.filter = "grayscale(1) contrast(1.3)";
      dessin.drawImage(image, 0, 0, toile.width, toile.height);
      URL.revokeObjectURL(image.src);
      champ.value = "";   // la même photo pourra être reprise
      const dossier = new URL("_content/Nutrition.UI/lib/ocr/", document.baseURI).href;
      // Langue française, moteur LSTM (1) ; fichiers pris dans l'appli (pas sur internet).
      const lecteur = await Tesseract.createWorker("fra", 1, { workerPath: dossier + "worker.min.js", corePath: dossier, langPath: dossier, gzip: true, workerBlobURL: false });
      const resultat = await lecteur.recognize(toile);
      await lecteur.terminate();
      ok(resultat?.data?.text ?? null);
    } catch (erreur) { console.log("lecture de recette : " + erreur); ok(null); }
  }),

  /** Fait défiler l'écran jusqu'à l'élément [id] (ex. le formulaire de correction du garde-manger). */
  montrer(id) { document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }); },

  // frequence : 1 800 Hz = bip aigu « produit lu » ; 500 Hz = bip grave « code lu, mais pas celui d'un produit ».
  bip(frequence = 1800) {
    try {
      const contexte = window.appli._audio ??= new (window.AudioContext || window.webkitAudioContext)();
      const oscillateur = contexte.createOscillator(), volume = contexte.createGain();
      oscillateur.type = "square"; oscillateur.frequency.value = frequence;
      volume.gain.setValueAtTime(0.15, contexte.currentTime);
      volume.gain.exponentialRampToValueAtTime(0.001, contexte.currentTime + 0.12);
      oscillateur.connect(volume).connect(contexte.destination);
      oscillateur.start(); oscillateur.stop(contexte.currentTime + 0.12);
    } catch { /* pas de son possible : tant pis, la vibration suffit */ }
  },

  // ---- Code-barres (Android / Chrome) ----
  peutScanner: () => "BarcodeDetector" in window,
  // qrDejaSignales : les QR codes « pas un produit » déjà annoncés, qu'on ne relit plus (sinon on tournerait en rond).
  scanner: (idVideo, qrDejaSignales) => new Promise(async ok => {
    try {
      const flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      const v = document.getElementById(idVideo);
      v.srcObject = flux; await v.play();
      // QR code en plus : certains produits (yaourts Maminova…) portent un QR « GS1 » qui contient le numéro du produit.
      const det = new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "qr_code"] });
      window.appli._stopScan = () => { flux.getTracks().forEach(t => t.stop()); ok(null); };
      const ignores = new Set(qrDejaSignales ?? []);
      let premierQrAutre = null;   // moment où l'on a vu pour la première fois un QR code qui n'est pas un produit
      const terminer = (texte, frequence) => {
        window.appli.bip(frequence);
        window.appli._photoScan = window.appli.imageDeLaVideo(v);   // photo prise au vol : sert si le produit est inconnu
        flux.getTracks().forEach(t => t.stop()); v.srcObject = null; ok(texte);
      };
      const boucle = async () => {
        if (!v.srcObject) return;
        const c = await det.detect(v).catch(() => []);
        // Code-barres et QR code sont cherchés en même temps. Un QR code est retenu tout de suite s'il contient le
        // numéro du produit (GS1 : « /01/ » + 14 chiffres).
        const utile = c.find(x => x.format !== "qr_code") ?? c.find(x => /\/01\/\d{14}|^(\]Q3)?01\d{14}/.test(x.rawValue));
        if (utile) return terminer(utile.rawValue, 1800);
        // Un autre QR code (numéro de lot du yaourt Maminova « 171946 », lien publicitaire…) : on laisse 1,5 s au
        // code-barres pour apparaître ; sinon on rend ce QR pour que l'appli dise qu'il ne donne pas le produit.
        const autre = c.find(x => x.format === "qr_code" && !ignores.has(x.rawValue));
        if (autre) {
          premierQrAutre ??= Date.now();
          if (Date.now() - premierQrAutre > 1500) return terminer(autre.rawValue, 500);
        }
        requestAnimationFrame(boucle);
      };
      boucle();
    } catch (e) { ok(""); }   // "" = caméra refusée ou absente (null = annulé par l'utilisateur)
  }),
  arreterScan: () => window.appli._stopScan && window.appli._stopScan(),

  /** Image actuelle de la caméra, en petite photo JPEG (240 px, qualité 0,6, environ 10 Ko) ; null si impossible. */
  imageDeLaVideo(video) {
    try {
      const echelle = Math.min(1, 240 / Math.max(video.videoWidth, video.videoHeight));
      const toile = document.createElement("canvas");
      toile.width = Math.round(video.videoWidth * echelle); toile.height = Math.round(video.videoHeight * echelle);
      if (!toile.width) return null;
      toile.getContext("2d").drawImage(video, 0, 0, toile.width, toile.height);
      return toile.toDataURL("image/jpeg", 0.6);
    } catch { return null; }
  },
  /** La photo prise au vol par le dernier scan (une seule fois). */
  photoDuScan() { const photo = window.appli._photoScan ?? null; window.appli._photoScan = null; return photo; },

  // ---- Code-barres par photo (marche partout : iPhone, Android, PC) ----
  // On prend en photo le code-barres ; ZXing (bibliothèque libre, copiée dans l'appli) le lit, sans internet.
  _zxing: null,
  chargerZxing() {
    return this._zxing ??= new Promise((ok, ko) => {
      if (window.ZXing) return ok(window.ZXing);
      const s = document.createElement("script");
      s.src = "_content/Nutrition.UI/lib/zxing.min.js";
      s.onload = () => ok(window.ZXing); s.onerror = () => { this._zxing = null; ko(new Error("lecteur introuvable")); };
      document.head.appendChild(s);
    });
  },
  /** Lit le code-barres de la photo choisie dans l'input [id] ; null si aucun code lisible. */
  codeDePhoto: id => new Promise(async ok => {
    const f = document.getElementById(id)?.files?.[0];
    if (!f) return ok(null);
    try {
      const ZX = await window.appli.chargerZxing();
      const img = new Image();
      await new Promise((a, b) => { img.onload = a; img.onerror = b; img.src = URL.createObjectURL(f); });
      document.getElementById(id).value = "";
      const indices = new Map([[ZX.DecodeHintType.TRY_HARDER, true],
        [ZX.DecodeHintType.POSSIBLE_FORMATS, [ZX.BarcodeFormat.EAN_13, ZX.BarcodeFormat.EAN_8, ZX.BarcodeFormat.UPC_A, ZX.BarcodeFormat.UPC_E, ZX.BarcodeFormat.QR_CODE]]]);
      const lecteur = new ZX.MultiFormatReader(); lecteur.setHints(indices);
      // Plusieurs tailles (les photos de téléphone sont grandes ; un code petit dans l'image se lit mieux en grand).
      for (const max of [1600, 1000, 2400]) {
        for (const rot of [0, 90]) {
          const k = Math.min(1, max / Math.max(img.width, img.height));
          const w = Math.round(img.width * k), h = Math.round(img.height * k);
          const c = document.createElement("canvas");
          c.width = rot ? h : w; c.height = rot ? w : h;
          const g = c.getContext("2d");
          if (rot) { g.translate(h, 0); g.rotate(Math.PI / 2); }
          g.drawImage(img, 0, 0, w, h);
          try {
            const src = new ZX.HTMLCanvasElementLuminanceSource(c);
            const r = lecteur.decode(new ZX.BinaryBitmap(new ZX.HybridBinarizer(src)));
            URL.revokeObjectURL(img.src);
            window.appli.bip();   // code lu sur la photo : bip de caisse
            return ok(r.getText());
          } catch { /* pas trouvé à cette taille : on essaie la suivante */ }
        }
      }
      URL.revokeObjectURL(img.src);
      ok(null);
    } catch (e) { console.log("code-barres : " + e); ok(null); }
  })
};
