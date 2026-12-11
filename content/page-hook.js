(() => {
  // Two PokéBonk bot extensions enabled in one browser fight over this page: the last one to
  // load shuts the other down. Same build re-injected (extension reload) is fine; anything
  // else is flagged on <html data-pb-dup> so each extension's bridge can warn in its panel.
  const BUILD_TAG = "pokebonk-free";
  const prevBuild = window.__pbMainBuild;
  if (typeof window.__pbMainCleanup === "function") {
    try {
      window.__pbMainCleanup();
    } catch {}
  }
  try {
    if (window.__pbMainHookInstalled && prevBuild !== BUILD_TAG) document.documentElement.setAttribute("data-pb-dup", "1");
    else if (prevBuild === BUILD_TAG) document.documentElement.removeAttribute("data-pb-dup");
  } catch {}
  window.__pbMainBuild = BUILD_TAG;
  let hookDisposed = false;
  window.__pbMainHookInstalled = true;

  const CHANNEL_FROM_MAIN = "POKEBONK_COMPANION_FROM_MAIN:" + BUILD_TAG;
  const CHANNEL_TO_MAIN = "POKEBONK_COMPANION_TO_MAIN:" + BUILD_TAG;

  // Idioma das mensagens do motor: config.lang (switch EN / 中文 do painel). Dicionário em
  // i18n-core.js + i18n-zh.js (carregados antes deste arquivo, ver manifest.json).
  const I18N = window.__pbI18n;
  I18N.lang = I18N.resolve(null);
  // Fill {0} {1} here too: another extension's older translator may not.
  const _fill = (s, a) => (a.length && typeof s === "string" ? s.replace(/\{(\d+)\}/g, (m, i) => (Number(i) < a.length ? String(a[i]) : m)) : s);
  const _t = (s, ...a) => _fill(I18N.t(I18N.lang, s, a), a);
  const _tp = (s) => I18N.tp(I18N.lang, s);

  // Text the game writes itself (task and event descriptions, League names, move and item names)
  // arrives in the GAME's language. Translate it into the panel language with the game's own
  // official catalogs: the same files the game loads for its language picker. Keys are the
  // game's Spanish source strings; templates use {name} placeholders like the game's own t().
  const gameText = (() => {
    const LANGS = ["es", "en", "pt", "fr", "ja", "zh", "zht", "ko", "ru", "de", "it"];
    const cats = new Map(); // game lang -> catalog object (null for "es": keys are the source)
    const pairs = new Map(); // "src>dst" -> { exact: Map, tpls: [], memo: Map }
    let urls = null;
    let urlsLoading = null;
    const loading = new Set();
    const gameLang = () => {
      try {
        const v = localStorage.getItem("pokebonk.lang");
        if (LANGS.includes(v)) return v;
      } catch {}
      for (const raw of navigator.languages?.length ? navigator.languages : [navigator.language]) {
        const l = String(raw || "").toLowerCase();
        const b = l.split("-")[0];
        if (b === "zh" && /-(tw|hk|mo|hant)\b/.test(l)) return "zht";
        if (LANGS.includes(b)) return b;
      }
      return "en";
    };
    const panelLang = () => (I18N.lang === "zh-CN" ? "zh" : "en");
    async function findUrls() {
      const srcs = [...document.querySelectorAll('script[type="module"][src], link[rel="modulepreload"][href]')]
        .map((e) => e.src || e.href)
        .filter((u) => /\/assets\/main-[^/]*\.js(\?|$)/.test(u));
      for (const src of srcs) {
        try {
          const text = await (await fetch(src)).text();
          const out = {};
          // Last map wins: it is the one the game's catalog loader reads.
          for (const m of text.matchAll(/"\.\/(\w+)\.json":\(\)=>\w+\(\(\)=>import\(`\.\/([\w.-]+\.js)`\)/g)) out[m[1]] = new URL(m[2], src).href;
          if (Object.keys(out).length) return out;
        } catch {}
      }
      return {};
    }
    function load(lang) {
      if (lang === "es") return cats.set("es", null);
      if (cats.has(lang) || loading.has(lang)) return;
      loading.add(lang);
      (async () => {
        try {
          if (!urls) urls = await (urlsLoading ||= findUrls());
          if (!urls[lang]) throw new Error("no catalog for " + lang);
          const mod = await import(urls[lang]);
          const json = await (await fetch(new URL(mod.default, urls[lang]).href)).json();
          if (json && typeof json === "object") cats.set(lang, json);
        } catch (err) {
          console.warn("[PokéBonk] Game text catalog unavailable:", lang, err?.message || err);
          cats.set(lang, undefined);
        } finally {
          loading.delete(lang);
        }
      })();
    }
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    function pair(src, dst) {
      const key = src + ">" + dst;
      if (pairs.has(key)) return pairs.get(key);
      const S = cats.get(src);
      const D = cats.get(dst);
      if (S === undefined || D === undefined) return null;
      const keys = Object.keys(S || D || {});
      const exact = new Map();
      const tpls = [];
      for (const es of keys) {
        const from = S ? S[es] : es;
        const to = D ? D[es] : es;
        if (typeof from !== "string" || typeof to !== "string" || !from) continue;
        if (/\{\w+\}/.test(from)) {
          const vars = [];
          const re = new RegExp("^" + from.split(/\{(\w+)\}/).map((p, i) => (i % 2 ? (vars.push(p), "(.+?)") : esc(p))).join("") + "$", "s");
          // Templates need real fixed text: "{a} {b}"-style ones would reorder ordinary words.
          const fixed = from.replace(/\{\w+\}/g, "").replace(/[\s\p{P}]/gu, "").length;
          if (fixed >= 3) tpls.push({ re, vars, to, fixed });
        } else if (!exact.has(from)) exact.set(from, to);
      }
      tpls.sort((a, b) => b.fixed - a.fixed);
      // The game sometimes shows its raw Spanish source text (event names): look those up too.
      if (D) for (const es of keys) if (!exact.has(es) && typeof D[es] === "string" && !/\{\w+\}/.test(es)) exact.set(es, D[es]);
      const p = { exact, tpls, memo: new Map() };
      pairs.set(key, p);
      return p;
    }
    function tr(p, s, depth) {
      if (p.exact.has(s)) return p.exact.get(s);
      if (depth > 2) return s;
      if (p.memo.has(s)) return p.memo.get(s);
      let out = s;
      for (const t of p.tpls) {
        const m = t.re.exec(s);
        if (!m) continue;
        out = t.to.replace(/\{(\w+)\}/g, (all, name) => {
          const i = t.vars.indexOf(name);
          return i < 0 ? all : String(m[i + 1] ?? "").split(" · ").map((x) => tr(p, x, depth + 1)).join(" · ");
        });
        break;
      }
      if (p.memo.size > 3000) p.memo.clear();
      p.memo.set(s, out);
      return out;
    }
    // exactOnly: names (moves, items...) are never run through templates.
    return (s, exactOnly = false) => {
      if (typeof s !== "string" || !s) return s;
      const src = gameLang();
      const dst = panelLang();
      if (src === dst && src !== "es") {
        // Same language as the game, but the text may still be a raw Spanish source key.
        load(dst);
        const D = cats.get(dst);
        return D && typeof D[s] === "string" && !/\{\w+\}/.test(s) ? D[s] : s;
      }
      load(src);
      load(dst);
      const p = pair(src, dst);
      if (!p) return s;
      return exactOnly ? (p.exact.has(s) ? p.exact.get(s) : s) : tr(p, s, 0);
    };
  })();
  I18N.game = gameText;

  // Perfis embutidos espelhados para execução autônoma no MAIN world
  const BUILTIN_PROFILES = {
    "totodile-158": {
      profileId: "totodile-158",
      rootSpeciesId: 158,
      familyIds: [158, 159, 160],
      pokemonName: "Totodile",
      passiveKey: "brute-jaws",
      forbiddenVitamins: ["calcium", "x-attack"],
      forbiddenStats: ["special", "statusChance"],
      slotStrategies: {
        3: {
          reserveEmptySlotsUntilLv: 7,
          priorityMoves: [423, 518, 746, 276, 857],
          fallbackMoves: [812, 401, 242, 44],
          fusions: [
            { id: "fu-158", a: 518, b: 746, mode: "fuse", priority: 1 },
            { id: "fu-r-shatter", a: 423, b: 276, mode: "fuse", priority: 2 }
          ],
          links: []
        },
        4: {
          reserveEmptySlotsUntilLv: 6,
          priorityMoves: [423, 518, 746, 276, 857, 44, 242, 812],
          fallbackMoves: [401],
          fusions: [
            { id: "fu-158", a: 518, b: 746, mode: "fuse", priority: 1 },
            { id: "fu-r-shatter", a: 423, b: 276, mode: "fuse", priority: 2 },
            { id: "fu-t-dark", a: 44, b: 242, mode: "fuse", priority: 3 }
          ],
          links: [{ a: 857, b: 812, mode: "link", priority: 4 }]
        }
      },
      vitaminsSustain: ["protein", "ether", "stardust", "pp-up", "max-potion"],
      vitaminsCrit: ["protein", "ether", "stardust", "pp-up", "dire-hit"],
      fallbackVitamins: ["carbos", "hp-up"],
      nativeBuildPlan: {
        moves: [423, 518, 746, 276, 857, 44, 242, 812],
        favs: [276, 857],
        vits: ["protein", "ether", "stardust", "pp-up", "max-potion"],
        fus: ["fu-158", "fu-r-shatter", "fu-t-dark"],
        items: ["muscle-band", "choice-band", "shell-bell", "scope-lens", "leftovers"]
      },
      statWeights: {
        physical: 100,
        damage: 95,
        attackSpeed: 88,
        projectiles: 85,
        area: 80,
        lifesteal: 76,
        critChance: 68,
        critDamage: 64,
        maxHp: 55,
        armor: 50,
        moveSpeed: 48,
        xpGain: 52,
        luck: 45,
        pickupRange: 30,
        gold: 20,
        regen: 32,
        special: -120,
        statusChance: -150
      },
      preferredItems: [
        "choice-band",
        "muscle-band",
        "shell-bell",
        "scope-lens",
        "razor-claw",
        "mystic-water",
        "black-glasses",
        "never-melt-ice",
        "black-belt",
        "expert-belt",
        "leftovers",
        "lucky-egg",
        "focus-band",
        "max-revive",
        "quick-claw",
        "big-nugget",
        "amulet-coin"
      ],
      avoidItems: ["wise-glasses", "twisted-spoon", "poison-barb", "charcoal"]
    },

    "articuno-144": {
      profileId: "articuno-144",
      rootSpeciesId: 144,
      familyIds: [144],
      pokemonName: "Articuno",
      passiveKey: "ice-pressure",
      forbiddenVitamins: ["protein"],
      forbiddenStats: ["physical"],
      slotStrategies: {
        3: {
          reserveEmptySlotsUntilLv: 6,
          priorityMoves: [573, 846, 549, 542, 314],
          fallbackMoves: [54, 403, 739, 329, 58, 177, 59, 16],
          fusions: [
            { id: "fu-144", a: 846, b: 549, mode: "fuse", priority: 1 },
            { id: "fu-t-flying", a: 542, b: 314, mode: "fuse", priority: 2 }
          ],
          links: []
        },
        4: {
          reserveEmptySlotsUntilLv: 5,
          priorityMoves: [573, 54, 846, 549, 542, 314, 329, 739],
          fallbackMoves: [403, 58, 177, 59, 16],
          fusions: [
            { id: "fu-144", a: 846, b: 549, mode: "fuse", priority: 1 },
            { id: "fu-t-flying", a: 542, b: 314, mode: "fuse", priority: 2 },
            { id: "fu-t-ice", a: 573, b: 54, mode: "fuse", priority: 3 }
          ],
          links: [{ a: 329, b: 739, mode: "link", priority: 4 }]
        }
      },
      vitaminsSustain: ["calcium", "stardust", "ether", "pp-up", "max-potion"],
      vitaminsCrit: ["calcium", "stardust", "ether", "pp-up", "dire-hit"],
      fallbackVitamins: ["x-attack", "hp-up", "carbos"],
      nativeBuildPlan: {
        moves: [573, 54, 846, 549, 542, 314, 329, 739],
        favs: [542, 314],
        vits: ["calcium", "stardust", "ether", "pp-up", "max-potion"],
        fus: ["fu-144", "fu-t-flying", "fu-t-ice"],
        items: ["ice-heal", "ice-stone", "never-melt-ice", "choice-specs", "wise-glasses"]
      },
      statWeights: {
        special: 100,
        damage: 95,
        area: 90,
        attackSpeed: 86,
        projectiles: 84,
        statusChance: 78,
        lifesteal: 74,
        critChance: 66,
        critDamage: 62,
        maxHp: 56,
        armor: 52,
        moveSpeed: 50,
        xpGain: 52,
        luck: 45,
        regen: 34,
        pickupRange: 30,
        gold: 20,
        physical: -120
      },
      preferredItems: [
        "ice-heal",
        "ice-stone",
        "never-melt-ice",
        "sharp-beak",
        "binding-band",
        "choice-specs",
        "wise-glasses",
        "soul-dew",
        "shell-bell",
        "silver-wing",
        "poke-flute",
        "scope-lens",
        "leftovers",
        "lucky-egg",
        "focus-band",
        "max-revive"
      ],
      avoidItems: ["choice-band", "muscle-band", "thick-club", "charcoal", "black-belt"]
    },

    "zapdos-145": {
      profileId: "zapdos-145",
      rootSpeciesId: 145,
      familyIds: [145],
      pokemonName: "Zapdos",
      passiveKey: "volt-pressure",
      forbiddenVitamins: ["protein"],
      forbiddenStats: ["physical"],
      slotStrategies: {
        3: {
          reserveEmptySlotsUntilLv: 6,
          priorityMoves: [754, 847, 905, 909, 85],
          fallbackMoves: [87, 435, 734, 86, 542, 314, 192, 403],
          fusions: [
            { id: "fu-145", a: 847, b: 905, mode: "fuse", priority: 1 },
            { id: "fu-t-electric", a: 754, b: 85, mode: "fuse", priority: 2 }
          ],
          links: []
        },
        4: {
          reserveEmptySlotsUntilLv: 5,
          priorityMoves: [754, 847, 909, 905, 85, 542, 314, 87],
          fallbackMoves: [435, 734, 86, 192, 403, 177],
          fusions: [
            { id: "fu-145", a: 847, b: 905, mode: "fuse", priority: 1 },
            { id: "fu-t-flying", a: 542, b: 314, mode: "fuse", priority: 2 },
            { id: "fu-t-electric", a: 754, b: 85, mode: "fuse", priority: 3 }
          ],
          links: [{ a: 909, b: 87, mode: "link", priority: 4 }]
        }
      },
      vitaminsSustain: ["calcium", "ether", "pp-up", "stardust", "max-potion"],
      vitaminsCrit: ["calcium", "ether", "pp-up", "stardust", "dire-hit"],
      fallbackVitamins: ["x-attack", "carbos", "hp-up"],
      nativeBuildPlan: {
        moves: [754, 847, 909, 905, 85, 542, 314, 87],
        favs: [85, 87],
        vits: ["calcium", "ether", "pp-up", "stardust", "max-potion"],
        fus: ["fu-145", "fu-t-flying", "fu-t-electric"],
        items: ["magnet", "electirizer", "thunder-stone", "choice-specs", "wise-glasses"]
      },
      statWeights: {
        special: 100,
        damage: 95,
        attackSpeed: 90,
        projectiles: 88,
        area: 82,
        lifesteal: 74,
        critChance: 72,
        critDamage: 66,
        statusChance: 68,
        maxHp: 54,
        moveSpeed: 52,
        armor: 48,
        xpGain: 52,
        luck: 45,
        regen: 32,
        pickupRange: 30,
        gold: 20,
        physical: -120
      },
      preferredItems: [
        "magnet",
        "electirizer",
        "thunder-stone",
        "sharp-beak",
        "choice-specs",
        "wise-glasses",
        "soul-dew",
        "binding-band",
        "shell-bell",
        "scope-lens",
        "razor-claw",
        "poke-flute",
        "quick-claw",
        "leftovers",
        "lucky-egg",
        "focus-band",
        "max-revive"
      ],
      avoidItems: ["choice-band", "muscle-band", "thick-club", "soft-sand"]
    },

    "moltres-146": {
      profileId: "moltres-146",
      rootSpeciesId: 146,
      familyIds: [146],
      pokemonName: "Moltres",
      passiveKey: "flame-pressure",
      forbiddenVitamins: ["protein"],
      forbiddenStats: ["physical"],
      slotStrategies: {
        3: {
          reserveEmptySlotsUntilLv: 7,
          priorityMoves: [510, 19, 545, 315, 284],
          fallbackMoves: [436, 552, 261, 307, 542, 314, 558, 463],
          fusions: [
            { id: "fu-146", a: 545, b: 315, mode: "fuse", priority: 1 },
            { id: "fu-r-wildfire", a: 510, b: 19, mode: "fuse", priority: 2 }
          ],
          links: []
        },
        4: {
          reserveEmptySlotsUntilLv: 5,
          priorityMoves: [510, 19, 545, 315, 284, 436, 542, 552],
          fallbackMoves: [261, 307, 314, 558, 463, 403],
          fusions: [
            { id: "fu-146", a: 545, b: 315, mode: "fuse", priority: 1 },
            { id: "fu-r-wildfire", a: 510, b: 19, mode: "fuse", priority: 2 },
            { id: "fu-t-fire", a: 284, b: 436, mode: "fuse", priority: 3 }
          ],
          links: [{ a: 542, b: 552, mode: "link", priority: 4 }]
        }
      },
      vitaminsSustain: ["calcium", "ether", "stardust", "pp-up", "max-potion"],
      vitaminsCrit: ["calcium", "ether", "stardust", "pp-up", "dire-hit"],
      fallbackVitamins: ["x-attack", "hp-up", "carbos"],
      nativeBuildPlan: {
        moves: [510, 19, 545, 315, 284, 436, 542, 552],
        favs: [284, 436],
        vits: ["calcium", "ether", "stardust", "pp-up", "max-potion"],
        fus: ["fu-146", "fu-r-wildfire", "fu-t-fire"],
        items: ["fire-stone", "charcoal", "burn-heal", "choice-specs", "soul-dew"]
      },
      statWeights: {
        special: 100,
        damage: 95,
        area: 88,
        attackSpeed: 88,
        projectiles: 84,
        statusChance: 76,
        lifesteal: 72,
        critChance: 68,
        critDamage: 64,
        maxHp: 56,
        armor: 50,
        moveSpeed: 50,
        xpGain: 52,
        luck: 45,
        regen: 36,
        pickupRange: 30,
        gold: 20,
        physical: -120
      },
      preferredItems: [
        "fire-stone",
        "charcoal",
        "burn-heal",
        "rainbow-wing",
        "sun-stone",
        "sharp-beak",
        "choice-specs",
        "wise-glasses",
        "soul-dew",
        "poke-flute",
        "shell-bell",
        "scope-lens",
        "leftovers",
        "lucky-egg",
        "focus-band",
        "max-revive"
      ],
      avoidItems: ["choice-band", "muscle-band", "thick-club", "never-melt-ice"]
    },

    "mewtwo-150": {
      profileId: "mewtwo-150",
      rootSpeciesId: 150,
      familyIds: [150],
      pokemonName: "Mewtwo",
      passiveKey: "genome",
      forbiddenVitamins: ["protein"],
      forbiddenStats: ["physical"],
      slotStrategies: {
        3: {
          // Slot 3 fica livre até o Nv. 8 para o Psycho Boost (Nv. 7) da fusão de assinatura
          reserveEmptySlotsUntilLv: 8,
          priorityMoves: [427, 540, 354],
          fallbackMoves: [711, 826, 94, 485, 248, 840],
          fusions: [
            { id: "fu-150", a: 540, b: 354, mode: "fuse", priority: 1 },
            { id: "fu-t-psychic", a: 711, b: 826, mode: "fuse", priority: 2 },
            { id: "fu-t-psychic", a: 711, b: 94, mode: "fuse", priority: 2 },
            { id: "fu-t-psychic", a: 711, b: 427, mode: "fuse", priority: 2 },
            { id: "fu-t-psychic", a: 427, b: 826, mode: "fuse", priority: 3 },
            { id: "fu-t-psychic", a: 427, b: 94, mode: "fuse", priority: 3 },
            { id: "fu-t-psychic", a: 826, b: 94, mode: "fuse", priority: 3 },
            { id: "fu-t-psychic", a: 711, b: 485, mode: "fuse", priority: 3 },
            { id: "fu-t-psychic", a: 427, b: 485, mode: "fuse", priority: 3 },
            { id: "fu-t-psychic", a: 826, b: 485, mode: "fuse", priority: 3 }
          ],
          links: []
        },
        4: {
          reserveEmptySlotsUntilLv: 8,
          priorityMoves: [427, 540, 711, 354],
          fallbackMoves: [826, 94, 485, 248, 840, 138],
          fusions: [
            { id: "fu-150", a: 540, b: 354, mode: "fuse", priority: 1 },
            { id: "fu-t-psychic", a: 711, b: 826, mode: "fuse", priority: 2 },
            { id: "fu-t-psychic", a: 711, b: 94, mode: "fuse", priority: 2 },
            { id: "fu-t-psychic", a: 711, b: 427, mode: "fuse", priority: 2 },
            { id: "fu-t-psychic", a: 427, b: 826, mode: "fuse", priority: 3 },
            { id: "fu-t-psychic", a: 427, b: 94, mode: "fuse", priority: 3 },
            { id: "fu-t-psychic", a: 826, b: 94, mode: "fuse", priority: 3 },
            { id: "fu-t-psychic", a: 711, b: 485, mode: "fuse", priority: 3 },
            { id: "fu-t-psychic", a: 427, b: 485, mode: "fuse", priority: 3 },
            { id: "fu-t-psychic", a: 826, b: 485, mode: "fuse", priority: 3 }
          ],
          links: []
        }
      },
      vitaminsSustain: ["calcium", "pp-up", "ether", "stardust", "max-potion"],
      vitaminsCrit: ["calcium", "pp-up", "dire-hit", "ether", "stardust"],
      fallbackVitamins: ["zinc", "hp-up", "carbos"],
      nativeBuildPlan: {
        moves: [427, 540, 711, 354, 826, 94, 485, 248],
        favs: [826, 94, 485, 248],
        vits: ["calcium", "pp-up", "ether", "stardust", "max-potion"],
        fus: ["fu-150", "fu-t-psychic"],
        items: ["moon-stone", "tm-case", "dawn-stone", "soul-dew", "lustrous-orb"]
      },
      statWeights: {
        special: 100,
        damage: 98,
        projectiles: 96,
        attackSpeed: 90,
        critChance: 84,
        area: 82,
        critDamage: 76,
        lifesteal: 68,
        maxHp: 60,
        xpGain: 56,
        armor: 52,
        moveSpeed: 50,
        duration: 42,
        statusChance: 40,
        luck: 40,
        regen: 34,
        pickupRange: 28,
        gold: 15,
        physical: -120
      },
      preferredItems: [
        "moon-stone",
        "tm-case",
        "dawn-stone",
        "soul-dew",
        "max-revive",
        "lustrous-orb",
        "pp-max",
        "master-ball",
        "choice-specs",
        "shiny-stone",
        "max-ether",
        "dusk-stone",
        "max-elixir",
        "silph-scope",
        "life-orb",
        "focus-sash",
        "wise-glasses",
        "thunder-stone",
        "adamant-orb",
        "revive",
        "poke-flute",
        "reaper-cloth",
        "expert-belt",
        "cleanse-tag",
        "razor-claw",
        "scope-lens",
        "quick-claw",
        "shell-bell",
        "big-root",
        "leftovers"
      ],
      avoidItems: ["choice-band", "muscle-band", "thick-club", "macho-brace", "rage-candy-bar"]
    },

    "mew-151": {
      profileId: "mew-151",
      rootSpeciesId: 151,
      familyIds: [151],
      pokemonName: "Mew",
      passiveKey: "mew",
      forbiddenVitamins: ["protein"],
      forbiddenStats: ["physical"],
      slotStrategies: {
        3: {
          reserveEmptySlotsUntilLv: 6,
          priorityMoves: [94, 585, 826, 825, 396],
          fallbackMoves: [506, 247, 399, 540, 354, 138, 246, 248],
          fusions: [
            { id: "fu-151", a: 94, b: 585, mode: "fuse", priority: 1 },
            { id: "fu-r-nightmare", a: 826, b: 825, mode: "fuse", priority: 2 }
          ],
          links: []
        },
        4: {
          reserveEmptySlotsUntilLv: 5,
          priorityMoves: [94, 585, 826, 825, 540, 354, 396, 138],
          fallbackMoves: [506, 247, 399, 248, 246, 888],
          fusions: [
            { id: "fu-151", a: 94, b: 585, mode: "fuse", priority: 1 },
            { id: "fu-r-nightmare", a: 826, b: 825, mode: "fuse", priority: 2 },
            { id: "fu-t-psychic", a: 540, b: 354, mode: "fuse", priority: 3 }
          ],
          links: [{ a: 396, b: 138, mode: "link", priority: 4 }]
        }
      },
      vitaminsSustain: ["calcium", "ether", "pp-up", "stardust", "max-potion"],
      vitaminsCrit: ["calcium", "ether", "pp-up", "stardust", "dire-hit"],
      fallbackVitamins: ["carbos", "hp-up", "x-attack"],
      nativeBuildPlan: {
        moves: [94, 585, 826, 825, 540, 354, 396, 138],
        favs: [825, 826],
        vits: ["calcium", "ether", "pp-up", "stardust", "max-potion"],
        fus: ["fu-151", "fu-r-nightmare", "fu-t-psychic"],
        items: ["soul-dew", "choice-specs", "wise-glasses", "poke-flute", "twisted-spoon"]
      },
      statWeights: {
        special: 100,
        damage: 96,
        attackSpeed: 88,
        projectiles: 86,
        area: 86,
        lifesteal: 74,
        critChance: 70,
        critDamage: 66,
        statusChance: 60,
        maxHp: 56,
        moveSpeed: 50,
        armor: 50,
        xpGain: 54,
        luck: 52,
        regen: 34,
        pickupRange: 30,
        gold: 20,
        physical: -120
      },
      preferredItems: [
        "soul-dew",
        "poke-flute",
        "choice-specs",
        "wise-glasses",
        "twisted-spoon",
        "fairy-feather",
        "spell-tag",
        "shell-bell",
        "moon-stone",
        "lustrous-orb",
        "scope-lens",
        "razor-claw",
        "leftovers",
        "lucky-egg",
        "focus-band",
        "max-revive"
      ],
      avoidItems: ["choice-band", "muscle-band", "thick-club"]
    }
  };

  const state = {
    app: null,
    run: null,
    customProfiles: {},
    config: {
      autoPlayEnabled: false,
      activeProfileId: "totodile-158",
      autoDetectPokemon: true,
      slotOverride: "auto",
      vitaminFiveMode: "sustain",
      classicStrategy: {
        minLevelZone1: 16,
        minLevelZone2: 28,
        minLevelZone3: 40,
        maxZoneSeconds: 480,
        minHpPctForBoss: 75,
        healHpPct: 65,
        bossOrbitRadius: 6.2,
        requireAltarsCleared: true,
        requireUltForBoss: true,
        captureAlphas: true,
        buyChests: true,
        useHypnoLesson: true,
        forgetOffPlanAtHypno: true,
        autoUltimate: true,
        autoMaxForm: true, // Temporada 4: Altares de Poder + Forma Máxima (F)
        avoidCursedInteractables: true,
        useRerollsAndBanish: true,
        useChallengeAltars: true,
        rhydonRoars: 1,
        acceptGengarGreed: false,
        freeCages: true,
        cageTiming: "late"
      },
      humanize: { enabled: true, minMs: 2000, maxMs: 3000 },
      league: {
        autoRun: false, // encadeia partidas sozinho seguindo o plano da Liga
        targetId: null, // null = automático (ordem dos pendentes)
        farmMode: "standard", // standard | endless | mutation (p/ requisitos genéricos)
        farmTier: 0, // 0 Normal · 1 Difícil · 2 Pesadelo (p/ requisitos genéricos)
        autoBag: false, // leva itens da Mochila em toda partida (Clássico/Sobrevivência)
        bagItems: ["clover-sweet", "lucky-egg", "rare-candy"], // ordem de prioridade
        autoBuy: false, // compra na Loja o item que faltar
        buyReserve: 2000, // nunca deixa o Pó Estelar abaixo disto
        buyPerDay: 1, // compras por item/dia (1 = só no preço base)
        species: null, // Pokémon preferido (null = último usado)
        goals: { tasks: true, mutation: true, event: true, league: true },
        autoClaim: true,
        autoReroll: true,
        eventFarm: false,
        expMinWindow: 2,
        expMaxWindow: 4,
        expGoalRarity: 4,
        expGoalValue: 0,
        expUseRope: true,
        expHuntBosses: true,
        expPocketEquipped: true,
        expLeaveNoRevive: "used",
        expOverlay: true,
        riftPolicy: "smart",
        buyShinyStone: false,
        expAutoGear: true,
        expInsure: true,
        expSellOverflow: false,
        // Partida manual: modo e metas escolhidos pelo usuário (ver readManualRun)
        manual: {
          enabled: false,
          when: "idle", // idle = quando acabarem os objetivos | now = antes de tudo
          mode: "standard",
          biome: null,
          tier: 0,
          species: null,
          goals: { kills: 0, level: 0, alphas: 0, evolutions: 0, gold: 0, minutes: 0, stage: 0, win: false },
          repeat: 1, // 0 = sem parar
          played: 0,
          onDone: "continue", // continue | abandon
          ignoreSwarm: false // true = segura o Guardião até a cota da zona mesmo no Enxame Final
        }
      }
    },
    dex: null,
    dangerZones: [],
    dangerLines: [],
    leagueRunner: {
      busy: false,
      overSince: 0,
      menuSince: 0,
      failUntil: 0,
      status: _t("Off"),
      lastPlan: null,
      lastPlanAt: 0,
      lastEmitAt: 0,
      runsStarted: 0,
      events: [],
      activeAction: null,
      lastClaimAt: 0
    },
    objective: _t("Waiting for a run..."),
    lastDecision: "—",
    steeringActive: false,
    pendingKeyReleases: [],
    lastInteractAt: 0,
    lastJumpAt: 0,
    lastDashAt: 0,
    lastUltAt: 0,
    lastPos: { x: 0, z: 0, t: 0 },
    areaAnchor: { x: 0, z: 0, since: 0 },
    stuckStage: 0,
    wallFollowDir: 1,
    quarantinedTargets: new Map(),
    detourWaypoint: null,
    orbitDir: 1,
    orbitSwitchAt: 0,
    lastRimDodgeAt: 0,
    hypnoVisitedStage: -1,
    hypnoLessonUsedStage: -1,
    hypnoCooldownUntil: 0,
    pendingModal: null,
    modalBusy: false,
    lastStageSeen: -1,
    // Rastreamento de drops (Bonkoin / saque pós-Guardião)
    lastBossPos: null,
    stageClearedAt: 0,
    bossWasAlive: false,
    lootSweepUntil: 0,
    lootCenter: null,
    bonkFirstSeen: new WeakMap(),
    allyDecision: null,
    allyTrack: null
  };

  // ============================================================================
  // RITMO HUMANO: toda interação com menus/escolhas espera um tempo aleatório
  // (padrão 2–3 s). Nada bloqueia: são só marcas de tempo checadas a cada quadro e
  // setTimeout/await em fluxos assíncronos — a tela e o jogo seguem rodando.
  // ============================================================================
  function humanDelayMs() {
    const h = state.config.humanize || {};
    if (h.enabled === false) return 350;
    const min = Math.max(0, Number(h.minMs ?? 2000));
    const max = Math.max(min, Number(h.maxMs ?? 3000));
    return min + Math.random() * (max - min);
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const humanPause = () => sleep(humanDelayMs());
  // Portão global: depois de cada clique/escolha, a próxima só acontece após novo atraso
  function uiReady(now) {
    return now >= (state.uiNextAt || 0);
  }
  function uiDone(now = performance.now()) {
    state.uiNextAt = now + humanDelayMs();
  }
  function uiWaitLeft(now) {
    return Math.max(0, Math.ceil(((state.uiNextAt || 0) - now) / 1000));
  }

  function emit(event, payload) {
    window.postMessage({ source: CHANNEL_FROM_MAIN, event, payload }, "*");
  }

  // ============================================================================
  // 1. CAPTURA TRANSPARENTE DE APP E RUN ($c `in` trap + Object.defineProperty)
  // ============================================================================
  // No bundle do PokéBonk, o helper $c(obj, prop, val) só chama Object.defineProperty
  // se `(prop in obj)` for verdadeiro! Definimos duas propriedades sentinela não-enumeráveis
  // exclusivas das classes App (`pendingRoom`) e Run (`stageCleared`) em Object.prototype
  // para forçar $c a passar pelo nosso hook sem nenhum efeito colateral.
  const origDefineProperty = window.__pbOrigDefineProperty || Object.defineProperty;
  window.__pbOrigDefineProperty = origDefineProperty;

  // `movesByKey` é exclusivo do Pokédex do jogo (nomes, tipos) usado pelo planejador da Liga
  for (const sentinel of ["pendingRoom", "stageCleared", "movesByKey"]) {
    if (!Object.prototype.hasOwnProperty(sentinel)) {
      origDefineProperty.call(Object, Object.prototype, sentinel, {
        configurable: true,
        enumerable: false,
        writable: true,
        value: undefined
      });
    }
  }

  Object.defineProperty = function (target, prop, descriptor) {
    const res = origDefineProperty.call(this, target, prop, descriptor);
    try {
      if (target && typeof target === "object" && target !== Object.prototype) {
        if (prop === "pendingRoom" || (prop === "run" && ("meta" in target || "r" in target))) {
          state.app = target;
          window.__pbApp = target;
          if (target.ui) wrapUi(target.ui);
        } else if (prop === "movesByKey") {
          state.dex = target;
          window.__pbDex = target;
        } else if (prop === "stageCleared") {
          state.run = target;
          window.__pbRun = target;
          wrapRun(target);
          if (target.ui) wrapUi(target.ui);
        }
      }
    } catch {
      // Nunca interrompe inicialização interna do jogo
    }
    return res;
  };

  function getActiveRun() {
    if (state.app && "run" in state.app) {
      state.run = state.app.run || null;
    }
    const r = state.run;
    if (!r || r.disposed || r.state === "over" || !r.player) return null;
    wrapRun(r);
    if (r.ui) wrapUi(r.ui);
    return r;
  }

  // ============================================================================
  // 2. RESOLUÇÃO DE PERFIL E ESTRATÉGIA POR SLOTS
  // ============================================================================
  function getAllProfiles() {
    return { ...BUILTIN_PROFILES, ...(state.customProfiles || {}) };
  }

  function getActiveProfile(run) {
    const all = getAllProfiles();
    if (state.config.autoDetectPokemon && run?.player) {
      const sp = run.player.speciesId || run.startSpecies;
      for (const prof of Object.values(all)) {
        if (prof.rootSpeciesId === sp || (Array.isArray(prof.familyIds) && prof.familyIds.includes(sp))) {
          return prof;
        }
      }
      // Sem perfil cadastrado p/ esta espécie: gera um perfil automático por tipo/classe
      // (em vez de cair no perfil do Totodile e recusar todos os ataques oferecidos).
      if (sp != null) return buildAutoProfile(run, sp);
    }
    return all[state.config.activeProfileId] || BUILTIN_PROFILES["totodile-158"];
  }

  // ============================================================================
  // 2.1 PERFIL AUTOMÁTICO POR TIPO / CLASSE (Pokémon sem perfil cadastrado)
  // ----------------------------------------------------------------------------
  // Usa os dados do próprio jogo (Pokédex capturada via `movesByKey`):
  //  • espécie: types[], stats {atk, spa, ...}  → classe de dano física ou especial
  //  • ataque:  type, power, cls (physical|special|status), ailment (freeze, burn,
  //             paralysis, sleep, poison, confusion...), drain, healing, crit
  // e o FOCO da tarefa atual da Auto-Liga (ex.: "Congele 2.500" → gelo / freeze / Ataque X).
  // ============================================================================
  const FOCUS_RULES = {
    frozen: { ailment: "freeze", type: "ice" },
    burned: { ailment: "burn", type: "fire" },
    paralyzed: { ailment: "paralysis", type: "electric" },
    electro: { ailment: "paralysis", type: "electric" },
    slept: { ailment: "sleep", alt: ["yawn"], type: "psychic" },
    poisoned: { ailment: "poison", type: "poison" },
    confused: { ailment: "confusion", type: "psychic" },
    soaked: { type: "water" },
    rainKills: { type: "water" },
    healed: { heal: true },
    berries: { heal: true },
    crits: { crit: true },
    reactions: { reaction: true }
  };
  const STATUS_FOCUS = new Set(["frozen", "burned", "paralyzed", "electro", "slept", "poisoned", "confused"]);
  const TYPE_ITEMS = {
    fire: "charcoal",
    water: "mystic-water",
    grass: "miracle-seed",
    ice: "never-melt-ice",
    fighting: "black-belt",
    poison: "poison-barb",
    ground: "soft-sand",
    flying: "sharp-beak",
    psychic: "twisted-spoon",
    bug: "silver-powder",
    rock: "hard-stone",
    ghost: "spell-tag",
    dragon: "dragon-fang",
    dark: "black-glasses",
    steel: "metal-coat",
    normal: "silk-scarf",
    fairy: "fairy-feather"
  };
  const autoProfileCache = new Map();

  function getLeagueFocus() {
    const a = getRunAction();
    const focus = a?.focus || null;
    return focus && FOCUS_RULES[focus] ? focus : null;
  }

  function buildAutoProfile(run, speciesId) {
    const focus = getLeagueFocus();
    const key = `${speciesId}|${focus || ""}`;
    const cached = autoProfileCache.get(key);
    if (cached) return cached;

    let species = null;
    try {
      species = state.dex?.get?.(speciesId) || null;
    } catch {}
    const types = Array.isArray(species?.types) ? species.types : (run?.player?.types || []);
    const st = species?.stats || {};
    const cls = (st.spa || 0) > (st.atk || 0) ? "special" : "physical";
    const rule = focus ? FOCUS_RULES[focus] : null;
    const dmgVit = cls === "special" ? "calcium" : "protein";
    const offVit = cls === "special" ? "protein" : "calcium";

    // Vitaminas: dano da classe → velocidade → projéteis/área → sustain; foco de status = Ataque X
    const vits = [dmgVit, "ether", "pp-up", "stardust", "max-potion"];
    if (focus && STATUS_FOCUS.has(focus)) vits.splice(1, 0, "x-attack");
    if (rule?.crit) vits.splice(1, 0, "dire-hit");
    const vitaminsSustain = [...new Set(vits)].slice(0, 5);

    const typeItems = types.map((t) => TYPE_ITEMS[t]).filter(Boolean);
    if (rule?.type && TYPE_ITEMS[rule.type]) typeItems.unshift(TYPE_ITEMS[rule.type]);
    const wantTypes = new Set([...types, rule?.type].filter(Boolean));
    const avoidItems = Object.entries(TYPE_ITEMS)
      .filter(([t]) => !wantTypes.has(t))
      .map(([, item]) => item);
    avoidItems.push(cls === "special" ? "muscle-band" : "wise-glasses");

    const name = species?.name || `#${speciesId}`;
    const profile = {
      profileId: `auto-${speciesId}`,
      auto: true,
      name: _t("{0} (auto profile)", name),
      pokemonName: `${name} · ${_t("auto")} ${cls === "special" ? _t("Special") : _t("Physical")}${focus ? ` · ${_t("focus {0}", _t(focus))}` : ""}`,
      rootSpeciesId: speciesId,
      familyIds: [speciesId],
      types,
      dmgClass: cls,
      focus,
      focusRule: rule,
      slotStrategies: {
        3: { priorityMoves: [], fallbackMoves: [], fusions: [], reserveEmptySlotsUntilLv: 0 },
        4: { priorityMoves: [], fallbackMoves: [], fusions: [], reserveEmptySlotsUntilLv: 0 }
      },
      vitaminsSustain,
      vitaminsCrit: vitaminsSustain,
      fallbackVitamins: ["hp-up", "carbos", "dire-hit"],
      forbiddenVitamins: [offVit],
      preferredItems: [...new Set([...typeItems, cls === "special" ? "wise-glasses" : "muscle-band"])],
      avoidItems: [...new Set(avoidItems)],
      statWeights: {
        [cls]: 100,
        [cls === "special" ? "physical" : "special"]: 5,
        damage: 95,
        attackSpeed: 88,
        projectiles: 85,
        area: 80,
        statusChance: focus && STATUS_FOCUS.has(focus) ? 92 : 40,
        statusDamage: focus && STATUS_FOCUS.has(focus) ? 70 : 30,
        lifesteal: 76,
        critChance: rule?.crit ? 90 : 68,
        critDamage: 64,
        healing: rule?.heal ? 85 : 40,
        maxHp: 55,
        armor: 50,
        moveSpeed: 48,
        xpGain: 52,
        luck: 45,
        regen: 32,
        pickupRange: 30,
        gold: 20
      }
    };
    autoProfileCache.set(key, profile);
    return profile;
  }

  function getMoveDef(id) {
    try {
      return state.dex?.moves?.get?.(id) || null;
    } catch {
      return null;
    }
  }

  // Nota de 0 a ~700 de um ataque para um perfil automático
  function scoreMoveForAuto(profile, def) {
    if (!def) return 120;
    const rule = profile.focusRule;
    const types = profile.types || [];
    const power = Math.min(150, Number(def.power) || 0);
    let sc = 120 + power * 1.3;
    if (types.includes(def.type)) sc += 110; // STAB
    if (def.cls === profile.dmgClass) sc += 70;
    else if (def.cls === "status") sc -= 120;
    else sc -= 25;
    if (def.ailment && def.ailment !== "none") sc += 25;
    if ((def.drain || 0) > 0 || (def.healing || 0) > 0) sc += rule?.heal ? 140 : 35;
    if ((def.crit || 0) > 0) sc += rule?.crit ? 120 : 15;
    if (rule?.ailment && (def.ailment === rule.ailment || rule.alt?.includes(def.key))) sc += 420;
    if (rule?.type && def.type === rule.type) sc += 160;
    return sc;
  }

  // "Passa na regra": ataque que causa dano, ou ataque de status que serve ao foco da Liga.
  // Ataques puramente de status sem relação com a tarefa não ocupam slot.
  function moveAutoPasses(profile, def) {
    if (!def) return true; // sem dados: melhor aprender do que deixar o slot vazio
    if (def.cls !== "status") return true;
    const rule = profile.focusRule;
    if (rule?.ailment && (def.ailment === rule.ailment || rule.alt?.includes(def.key))) return true;
    if (rule?.heal && ((def.healing || 0) > 0 || (def.drain || 0) > 0)) return true;
    return false;
  }

  function getAutoEmptySlots(run) {
    const moveSlots = getEffectiveMoveSlots(run);
    return Math.max(0, moveSlots - (run.player?.moves || []).filter(Boolean).length);
  }

  // ============================================================================
  // VITAMINAS × ATAQUES (regras do jogo usadas aqui):
  //  • Vitamina vale para TODOS os ataques (ex.: Cálcio +10% dano especial por nível).
  //  • Espaços de vitamina são poucos (3 base); vitamina nova só é oferecida com espaço livre.
  //  • O jogo gera 2 ofertas de melhoria por ataque e 1 por vitamina → sem prioridade
  //    explícita as vitaminas quase nunca ganham.
  //  • Raridade 0–4 (Comum→Lendária) aumenta muito o efeito; Épico/Lendário são raros.
  // ============================================================================
  const VIT_UTILITY = {
    ether: 0.9, "pp-up": 0.9, stardust: 0.85, "dire-hit": 0.7, "max-potion": 0.7, elixir: 0.5,
    "hp-up": 0.55, iron: 0.5, zinc: 0.5, carbos: 0.45, "x-defense": 0.45, "super-potion": 0.45,
    "x-attack": 0.35, "x-speed": 0.35, "enigma-berry": 0.3, "sticky-barb": 0.3, "exp-candy": 0.8,
    "escape-rope": 0.25, "star-piece-v": 0.2, nugget: 0.15, "loaded-dice": 0.1, "poke-radar": 0.1,
    cursed: -1, "super-lure": -1
  };

  // Caramelo Exp. (+10% XP por nível da vitamina, escalado pela raridade): na Sobrevivência o XP
  // compõe com as gaiolas (≈0,5×xpGain níveis cada) e com o Treino pós-build. Depois de garantir
  // as vitaminas do perfil, vira a vitamina extra prioritária — e as melhorias dela (Épica/Lendária
  // principalmente) passam na frente de melhoria comum de ataque.
  function xpVitaminScore(run, profile, offer) {
    if (offer.vit !== "exp-candy" || !run?.endless) return null;
    if ((profile.forbiddenVitamins || []).includes("exp-candy")) return null;
    const r = offer.rarity || 0;
    if (offer.kind === "upVit") return 560 + r * 55;
    const vc = vitContext(run, profile);
    if (vc.freeVit > vc.missingProfile) return 700 + r * 45;
    return null;
  }

  function vitContext(run, profile) {
    const p = run.player || {};
    const owned = p.vitamins instanceof Map ? new Set(p.vitamins.keys()) : new Set();
    const vitSlots = p.vitaminSlots || 3;
    const freeVit = Math.max(0, vitSlots - owned.size);
    const target = getTargetVitamins(profile, run);
    const missingProfile = target.filter((k) => !owned.has(k)).length;
    const moveSlots = getEffectiveMoveSlots(run);
    const equipped = (p.moves || []).filter(Boolean).length;
    return { owned, freeVit, target, missingProfile, emptyMoves: Math.max(0, moveSlots - equipped), equipped };
  }

  // Ajuste de prioridade das vitaminas do PERFIL (vale p/ perfil cadastrado e automático)
  function profileVitaminBoost(run, profile, offer, base) {
    if (offer.kind !== "newVit") return base;
    const vc = vitContext(run, profile);
    const rank = vc.target.indexOf(offer.vit);
    if (rank === -1) return base;
    const rarity = offer.rarity || 0;
    let sc = base;
    // Épica/Lendária do perfil: passa na frente de tudo (com ≥2 ataques para ela agir)
    if (rarity >= 3 && vc.equipped >= 2) sc = Math.max(sc, 1100 + rarity * 30 - rank * 10);
    // Ataques completos e vitamina do perfil ainda não obtida: na frente de melhoria comum.
    // Escala por tipo de perfil: no cadastrado, melhoria de ingrediente de fusão chega a ~960,
    // então a 1ª vitamina comum (990) vence; melhoria Épica de fusão (~1040) ainda vence a vitamina.
    if (vc.emptyMoves === 0) sc = Math.max(sc, (profile.auto ? 840 : 990) - rank * 40 + rarity * 45);
    return sc;
  }

  function scoreOfferAuto(run, profile, offer) {
    const moveSlots = getEffectiveMoveSlots(run);
    const moves = run.player?.moves || [];
    const equipped = moves.filter(Boolean).length;
    const emptySlots = Math.max(0, moveSlots - equipped);

    if (offer.kind === "newMove") {
      const def = getMoveDef(offer.id);
      const sc = scoreMoveForAuto(profile, def);
      // Com slot livre, ataque NOVO que passa na regra vence QUALQUER upgrade (upgrades ficam
      // abaixo de ~760): mais ataques = mais dano e mais pares p/ fusão na Máquina de Bill.
      if (emptySlots > 0) {
        return moveAutoPasses(profile, def)
          ? 1000 + sc * 0.3 + (offer.fav ? 40 : 0)
          : 300 + sc * 0.3;
      }
      return 150 + sc * 0.6 + (offer.fav ? 40 : 0);
    }
    if (offer.kind === "upMove") {
      const m = moves[offer.slot];
      if (!m) return -100;
      const rarity = offer.rarity || 0;
      if (m.def?.fusion || m.link) return 650 + rarity * 55;
      const sc = scoreMoveForAuto(profile, m.def);
      // Leva ataques ao Nv. 8 (fusão/união na Máquina de Bill); raridade pesa bastante
      return 380 + sc * 0.4 + (m.level || 1) * 18 + rarity * 55;
    }
    if (offer.kind === "newVit" || offer.kind === "upVit") {
      if ((profile.forbiddenVitamins || []).includes(offer.vit)) return -1000;
      const rarity = offer.rarity || 0;
      const vc = vitContext(run, profile);
      const idx = vc.target.indexOf(offer.vit);
      if (idx !== -1) {
        const base = offer.kind === "newVit" ? 760 - idx * 35 + rarity * 45 : 620 - idx * 30 + rarity * 45;
        return profileVitaminBoost(run, profile, offer, base);
      }
      const xpSc = xpVitaminScore(run, profile, offer);
      if (xpSc != null) return xpSc;
      // Fora do perfil: nota por utilidade; nunca ocupa espaço reservado às do perfil
      const util = VIT_UTILITY[offer.vit] ?? 0.3;
      if (util < 0) return -900;
      if (offer.kind === "upVit") return 300 + util * 200 + rarity * 30;
      let sc = 120 + util * 420 + rarity * 35;
      if (vc.missingProfile >= vc.freeVit) sc *= 0.5; // deixa espaço p/ as vitaminas do perfil
      return sc;
    }
    return 0;
  }

  function getEffectiveMoveSlots(run) {
    if (state.config.slotOverride === 3 || state.config.slotOverride === "3") return 3;
    if (state.config.slotOverride === 4 || state.config.slotOverride === "4") return 4;
    return run?.player?.moveSlots || 3;
  }

  function getSlotStrategy(profile, moveSlots) {
    const key = moveSlots >= 4 ? 4 : 3;
    return profile.slotStrategies?.[key] || profile.slotStrategies?.[3];
  }

  function getTargetVitamins(profile, run) {
    const vitSlots = run?.player?.vitaminSlots || 3;
    const base = state.config.vitaminFiveMode === "crit"
      ? (profile.vitaminsCrit || profile.vitaminsSustain || [])
      : (profile.vitaminsSustain || []);
    return base.slice(0, vitSlots);
  }

  function getKnownMoveIds(run) {
    const ids = new Set();
    if (!run?.player?.moves) return ids;
    for (const m of run.player.moves) {
      if (!m) continue;
      if (m.def?.id != null) ids.add(m.def.id);
      if (Array.isArray(m.parents)) {
        for (const p of m.parents) ids.add(p);
      }
      if (m.link?.def?.id != null) ids.add(m.link.def.id);
    }
    return ids;
  }

  function getEquippedPlanStatus(run, profile) {
    const moveSlots = getEffectiveMoveSlots(run);
    const strat = getSlotStrategy(profile, moveSlots);
    const prioritySet = new Set(strat.priorityMoves || []);
    const fallbackSet = new Set(strat.fallbackMoves || []);

    const moves = (run?.player?.moves || []).filter(Boolean);
    const emptySlots = Math.max(0, moveSlots - moves.length);
    const offPlanIndices = [];

    (run?.player?.moves || []).forEach((m, idx) => {
      if (!m) return;
      const isFusedOrLinked = Boolean(m.def?.fusion || m.link);
      if (!isFusedOrLinked && !prioritySet.has(m.def?.id) && !fallbackSet.has(m.def?.id)) {
        offPlanIndices.push(idx);
      }
    });

    // Verifica se há 2 ataques Nv.8 prontos para Máquina de Bill
    let billReadyPair = null;
    for (const f of strat.fusions || []) {
      const ma = moves.find((m) => m.def?.id === f.a && m.level >= 8 && !m.link && !m.def?.fusion);
      const mb = moves.find((m) => m.def?.id === f.b && m.level >= 8 && !m.link && !m.def?.fusion);
      if (ma && mb) {
        billReadyPair = { ...f, mode: "fuse" };
        break;
      }
    }
    if (!billReadyPair) {
      for (const l of strat.links || []) {
        const ma = moves.find((m) => m.def?.id === l.a && m.level >= 8 && !m.link && !m.def?.fusion);
        const mb = moves.find((m) => m.def?.id === l.b && m.level >= 8 && !m.link && !m.def?.fusion);
        if (ma && mb) {
          billReadyPair = { ...l, mode: "link" };
          break;
        }
      }
    }

    // Perfil automático: não há "fora do plano" (o Hypno nunca esquece ataques) e qualquer
    // par de ataques no Nv. 8 vale uma ida à Máquina de Bill (ela escolhe a melhor fusão/união).
    if (profile?.auto) {
      offPlanIndices.length = 0;
      if (!billReadyPair) {
        // Mesma regra do jogo: só entram ataques no Nv. 8 que não sejam de clima/autoaumento
        // (status), nem fusões já feitas, nem ataques já unidos ou usados numa fusão.
        const linkedIds = new Set(moves.map((m) => m.link?.def?.id).filter((x) => x != null));
        const maxed = moves.filter(
          (m) =>
            (m.level || 0) >= 8 &&
            !m.link &&
            !m.def?.fusion &&
            !(Array.isArray(m.parents) && m.parents.length) &&
            !linkedIds.has(m.def?.id) &&
            m.def?.cls !== "status"
        );
        if (maxed.length >= 2) {
          billReadyPair = { id: "auto", a: maxed[0].def?.id, b: maxed[1].def?.id, mode: "fuse" };
        }
      }
    }

    const known = getKnownMoveIds(run);
    // Perfil automático: slot livre já justifica a Lição do Hypno (ensina um ataque novo)
    const missingPriorityMoves = profile?.auto
      ? emptySlots > 0 ? ["auto-fill"] : []
      : (strat.priorityMoves || []).filter((id) => !known.has(id));

    return {
      moveSlots,
      strat,
      emptySlots,
      offPlanIndices,
      billReadyPair,
      missingPriorityMoves
    };
  }

  // ============================================================================
  // 3. SOLUCIONADOR INTELIGENTE DE MODAIS (LevelUp, Bill, Hypno, Altar, Baú)
  // ============================================================================
  function wrapUi(ui) {
    if (!ui || ui.__pbWrapped) return;
    ui.__pbWrapped = true;

    // 3.1 Level Up Modal
    if (typeof ui.showLevelUp === "function") {
      const orig = ui.showLevelUp.bind(ui);
      ui.showLevelUp = function (run, offers, cb) {
        state.pendingModal = {
          kind: "levelup",
          run,
          offers,
          cb,
          at: performance.now()
        };
        return orig(run, offers, (...args) => {
          if (state.pendingModal?.kind === "levelup") state.pendingModal = null;
          return cb(...args);
        });
      };
    }

    // 3.2 Blessing Modal (Unown Altar / Snorlax)
    if (typeof ui.showBlessing === "function") {
      const orig = ui.showBlessing.bind(ui);
      ui.showBlessing = function (run, title, offers, cb, sub) {
        state.pendingModal = {
          kind: "blessing",
          run,
          title,
          offers,
          cb,
          at: performance.now()
        };
        return orig(run, title, offers, (...args) => {
          if (state.pendingModal?.kind === "blessing") state.pendingModal = null;
          return cb(...args);
        }, sub);
      };
    }

    // 3.3 Baú de Item Único
    if (typeof ui.showItem === "function") {
      const orig = ui.showItem.bind(ui);
      ui.showItem = function (run, itemKey, cb) {
        state.pendingModal = {
          kind: "item",
          run,
          itemKey,
          cb,
          at: performance.now()
        };
        return orig(run, itemKey, (...args) => {
          if (state.pendingModal?.kind === "item") state.pendingModal = null;
          return cb(...args);
        });
      };
    }

    // 3.4 Baú de Escolha de Item
    if (typeof ui.showItemChoice === "function") {
      const orig = ui.showItemChoice.bind(ui);
      ui.showItemChoice = function (run, itemKeys, cb) {
        state.pendingModal = {
          kind: "itemChoice",
          run,
          itemKeys,
          cb,
          at: performance.now()
        };
        return orig(run, itemKeys, (...args) => {
          if (state.pendingModal?.kind === "itemChoice") state.pendingModal = null;
          return cb(...args);
        });
      };
    }

    // 3.5 Evolução Ramificada / Everstone
    if (typeof ui.showBranch === "function") {
      const orig = ui.showBranch.bind(ui);
      ui.showBranch = function (run, targets, cb, opts) {
        state.pendingModal = {
          kind: "branch",
          run,
          targets,
          cb,
          opts,
          at: performance.now()
        };
        return orig(run, targets, (...args) => {
          if (state.pendingModal?.kind === "branch") state.pendingModal = null;
          return cb(...args);
        }, opts);
      };
    }

    // 3.6 Hypno (showForget)
    if (typeof ui.showForget === "function") {
      const orig = ui.showForget.bind(ui);
      ui.showForget = function (run, onClose) {
        state.pendingModal = {
          kind: "hypno",
          run,
          onClose,
          at: performance.now()
        };
        return orig(run, (...args) => {
          if (state.pendingModal?.kind === "hypno") state.pendingModal = null;
          return onClose(...args);
        });
      };
    }

    // 3.6b Equipe cheia ao capturar Alfa de apoio: showParty(run, novoAliado, cb(idx | -1))
    if (typeof ui.showParty === "function") {
      const orig = ui.showParty.bind(ui);
      ui.showParty = function (run, newAlly, cb) {
        state.pendingModal = { kind: "party", run, newAlly, cb, at: performance.now() };
        return orig(run, newAlly, (...args) => {
          if (state.pendingModal?.kind === "party") state.pendingModal = null;
          return cb(...args);
        });
      };
    }

    // 3.6d Pacto (Sobrevivência / Torre): showPact(run, ofertas, cb(pacto|null)).
    // Pactos trocam um bônus por uma penalidade permanente: o bot recusa por segurança.
    if (typeof ui.showPact === "function" && !ui.__pbPact) {
      ui.__pbPact = true;
      const orig = ui.showPact.bind(ui);
      ui.showPact = function (run, offers, cb) {
        state.pendingModal = { kind: "pact", run, offers, cb, at: performance.now() };
        return orig(run, offers, (...args) => {
          if (state.pendingModal?.kind === "pact") state.pendingModal = null;
          return cb(...args);
        });
      };
    }

    // 3.6e Dojo Karate: showDojo(run, provas, statAtual, cb({trial, stat}) | null)
    if (typeof ui.showDojo === "function" && !ui.__pbDojo) {
      ui.__pbDojo = true;
      const orig = ui.showDojo.bind(ui);
      ui.showDojo = function (run, trials, stat, cb) {
        state.pendingModal = { kind: "dojo", run, trials, stat, cb, at: performance.now() };
        return orig(run, trials, stat, (...args) => {
          if (state.pendingModal?.kind === "dojo") state.pendingModal = null;
          return cb(...args);
        });
      };
    }

    // 3.6f Troca (Fóssil / Porygon / Gengar) e Loja (Meowth): o bot não usa → fecha
    for (const name of ["showTrade", "showShop", "showSlots", "showDitto"]) {
      if (typeof ui[name] !== "function" || ui[`__pb_${name}`]) continue;
      ui[`__pb_${name}`] = true;
      const orig = ui[name].bind(ui);
      ui[name] = function (...args) {
        const cbIdx = args.findIndex((a, i) => i > 0 && typeof a === "function");
        const cb = cbIdx >= 0 ? args[cbIdx] : null;
        state.pendingModal = { kind: "decline", name, cb, at: performance.now() };
        if (cbIdx >= 0) {
          args[cbIdx] = (...r) => {
            if (state.pendingModal?.kind === "decline") state.pendingModal = null;
            return cb(...r);
          };
        }
        return orig(...args);
      };
    }

    // 3.6h Temporada 4 — Selos do Desafio (ao despertar Guardião/Lendário), caminho do
    // Santuário, saída do Santuário e Ofrenda da Prorrogação. Sem tratar, o modal de Selos
    // prendia o bot (o fallback clicava no 1º selo, que só liga/desliga).
    const S4 = {
      showSeals: (args) => ({ kind: "seals", info: args[1], cbIdx: 2 }),
      showSanctuaryPath: () => ({ kind: "sanctPath", cbIdx: 2 }),
      showLeaveSanctuary: () => ({ kind: "leaveSanct", cbIdx: 1 }),
      showOvertime: () => ({ kind: "overtime", cbIdx: 1 }),
      showOtOffer: (args) => ({ kind: "otOffer", offers: args[1], cbIdx: 2 })
    };
    for (const [name, make] of Object.entries(S4)) {
      if (typeof ui[name] !== "function" || ui[`__pb_${name}`]) continue;
      ui[`__pb_${name}`] = true;
      const orig = ui[name].bind(ui);
      ui[name] = function (...args) {
        const m = make(args);
        const cb = args[m.cbIdx];
        if (typeof cb !== "function") return orig(...args);
        state.pendingModal = { ...m, run: args[0], cb, at: performance.now() };
        args[m.cbIdx] = (...r) => {
          if (state.pendingModal?.kind === m.kind) state.pendingModal = null;
          return cb(...r);
        };
        return orig(...args);
      };
    }

    // 3.6g Relíquias da Grieta: relicChoice(run, ofertas, cb(chave|null, índiceSubstituído|null)).
    // Com 3 espaços cheios a tela tem 2 etapas (escolher a nova → escolher qual sai).
    if (typeof ui.relicChoice === "function" && !ui.__pbRelic) {
      ui.__pbRelic = true;
      const orig = ui.relicChoice.bind(ui);
      ui.relicChoice = function (run, offers, cb) {
        state.pendingModal = { kind: "relic", run, offers, cb, at: performance.now() };
        return orig(run, offers, (...args) => {
          if (state.pendingModal?.kind === "relic") state.pendingModal = null;
          return cb(...args);
        });
      };
    }

    // 3.6i Rift card (game update): walking into a rift entrance pauses the run and shows
    // "Not now (Esc)" / "Open the rift (E)". ui.riftCard(run, info, cb): cb(null) = not now,
    // cb(n) = open option n (only mythic rifts offer more than one option).
    if (typeof ui.riftCard === "function" && !ui.__pbRiftCard) {
      ui.__pbRiftCard = true;
      const orig = ui.riftCard.bind(ui);
      ui.riftCard = function (run, info, cb) {
        if (typeof cb !== "function") return orig(run, info, cb);
        state.pendingModal = { kind: "riftCard", run, info, cb, at: performance.now() };
        return orig(run, info, (...r) => {
          if (state.pendingModal?.kind === "riftCard") state.pendingModal = null;
          return cb(...r);
        });
      };
    }

    // 3.6c Troca de Variocolor acompanhante: showShinySwap(run, antigo, novo, dust, cb(keepNew))
    if (typeof ui.showShinySwap === "function") {
      const orig = ui.showShinySwap.bind(ui);
      ui.showShinySwap = function (run, oldShiny, newShiny, dust, cb) {
        state.pendingModal = { kind: "shinySwap", run, oldShiny, newShiny, cb, at: performance.now() };
        return orig(run, oldShiny, newShiny, dust, (...args) => {
          if (state.pendingModal?.kind === "shinySwap") state.pendingModal = null;
          return cb(...args);
        });
      };
    }

    // 3.7 Máquina de Bill (detecta dinamicamente o método minificado ex: $18f098s)
    for (const key of Object.getOwnPropertyNames(Object.getPrototypeOf(ui))) {
      if (key === "constructor" || key.startsWith("show") || typeof ui[key] !== "function") continue;
      const fnStr = Function.prototype.toString.call(ui[key]);
      if (fnStr.includes("bm-win")) {
        const origBill = ui[key].bind(ui);
        ui[key] = function (run, pairs, cb) {
          state.pendingModal = {
            kind: "bill",
            run,
            pairs,
            cb,
            at: performance.now()
          };
          return origBill(run, pairs, (...args) => {
            if (state.pendingModal?.kind === "bill") state.pendingModal = null;
            return cb(...args);
          });
        };
        break;
      }
    }
  }

  function scoreOffer(run, profile, offer) {
    if (profile?.auto) return scoreOfferAuto(run, profile, offer);
    const moveSlots = getEffectiveMoveSlots(run);
    const strat = getSlotStrategy(profile, moveSlots);
    const priorityMoves = strat.priorityMoves || [];
    const fallbackMoves = strat.fallbackMoves || [];
    const targetVits = getTargetVitamins(profile, run);
    const fallbackVits = profile.fallbackVitamins || [];
    const forbiddenVits = new Set(profile.forbiddenVitamins || []);

    const equippedVits = run.player?.vitamins instanceof Map
      ? new Set(run.player.vitamins.keys())
      : new Set();
    const vitSlots = run.player?.vitaminSlots || 3;
    const vitSlotsFull = equippedVits.size >= vitSlots;

    const lv = run.player?.level || 1;
    const reserveEarly = lv < (strat.reserveEmptySlotsUntilLv || 7);

    // Verifica se um movimento faz parte de uma fusão planejada cujos pares estamos montando
    const fusionPartnerIds = new Set();
    for (const f of strat.fusions || []) {
      fusionPartnerIds.add(f.a);
      fusionPartnerIds.add(f.b);
    }

    if (offer.kind === "newMove") {
      const pIdx = priorityMoves.indexOf(offer.id);
      if (pIdx !== -1) {
        // Ataque prioritário do plano! Pontuação altíssima respeitando a ordem 1º -> 8º
        return 1000 - pIdx * 55 + (fusionPartnerIds.has(offer.id) ? 45 : 0);
      }
      const fIdx = fallbackMoves.indexOf(offer.id);
      if (fIdx !== -1) {
        // Durante a reserva inicial (Nv 2-6), seguramos os slots vazios para Water Pledge (Nv4) e Jaw Lock (Nv7)!
        if (reserveEarly) return -180 - fIdx * 15;
        return 260 - fIdx * 25;
      }
      // Ataque fora do plano: penaliza fortemente para não entupir os 3 slots!
      return reserveEarly ? -600 : -380;
    }

    if (offer.kind === "upMove") {
      const m = run.player?.moves?.[offer.slot];
      if (!m) return -100;
      const moveId = m.def?.id;
      const isFused = Boolean(m.def?.fusion);
      const pIdx = priorityMoves.indexOf(moveId);
      let base = isFused ? 820 : pIdx !== -1 ? 780 - pIdx * 25 : 310;

      // Prioridade máxima para fechar Nv. 8 em ingredientes de fusão!
      if (!isFused && fusionPartnerIds.has(moveId)) {
        base += 95 + (m.level || 1) * 14;
      }
      base += (offer.rarity || 0) * 28;
      return base;
    }

    if (offer.kind === "newVit") {
      if (forbiddenVits.has(offer.vit)) return -1200;
      const vIdx = targetVits.indexOf(offer.vit);
      if (vIdx !== -1) {
        return profileVitaminBoost(run, profile, offer, 740 - vIdx * 45 + (offer.rarity || 0) * 20);
      }
      const xpNew = xpVitaminScore(run, profile, offer);
      if (xpNew != null) return xpNew;
      const fbIdx = fallbackVits.indexOf(offer.vit);
      if (fbIdx !== -1 && !vitSlotsFull) {
        return reserveEarly ? -90 : 180 - fbIdx * 20;
      }
      // Fora do plano: só se sobrar espaço depois de reservar as vitaminas do perfil
      const vc = vitContext(run, profile);
      const util = VIT_UTILITY[offer.vit] ?? 0.3;
      if (util > 0 && !reserveEarly && vc.freeVit > vc.missingProfile) return 120 + util * 380 + (offer.rarity || 0) * 35;
      return -420;
    }

    if (offer.kind === "upVit") {
      if (forbiddenVits.has(offer.vit)) return -1000;
      const vIdx = targetVits.indexOf(offer.vit);
      if (vIdx !== -1) {
        return 660 - vIdx * 35 + (offer.rarity || 0) * 25;
      }
      const xpUp = xpVitaminScore(run, profile, offer);
      if (xpUp != null) return xpUp;
      return 190 + (offer.rarity || 0) * 15;
    }

    return 0;
  }

  function solvePendingModal(now) {
    if (!state.config.autoPlayEnabled || state.modalBusy) return;
    const run = getActiveRun();
    if (!run) return;

    const profile = getActiveProfile(run);

    // Fallback DOM caso o modal já estivesse aberto antes de ligar o Auto-Play
    if (!state.pendingModal && run.state === "modal") {
      if (!state.domModalReadyAt) state.domModalReadyAt = now + humanDelayMs();
      if (now < state.domModalReadyAt || !uiReady(now)) return;
      solveDomFallbackModal(run, profile);
      uiDone(now);
      return;
    }
    state.domModalReadyAt = 0;

    const modal = state.pendingModal;
    if (!modal) return;
    // "Lendo" a janela antes de decidir (cada janela nova sorteia seu próprio tempo)
    if (!modal.readyAt) modal.readyAt = modal.at + humanDelayMs();
    if (now < modal.readyAt || !uiReady(now)) return;

    state.modalBusy = true;
    try {
      if (modal.kind === "levelup") {
        const { offers, cb } = modal;
        if (!offers || !offers.length) {
          state.pendingModal = null;
          return;
        }
        const scored = offers
          .map((offer, idx) => ({ offer, idx, score: scoreOffer(run, profile, offer) }))
          .sort((a, b) => b.score - a.score);

        const best = scored[0];
        const useMetaTools = state.config.classicStrategy.useRerollsAndBanish !== false;

        // Perfil automático com slot livre e nenhum ataque novo aproveitável na mesa:
        // gasta um Reroll (guardando 1 de reserva) para tentar puxar um ataque novo.
        if (
          profile?.auto &&
          useMetaTools &&
          getAutoEmptySlots(run) > 0 &&
          (run.rerolls || 0) >= 2 &&
          !offers.some((o) => o.kind === "newMove" && moveAutoPasses(profile, getMoveDef(o.id)))&&
          // não descarta uma vitamina Épica/Lendária do perfil
          !offers.some((o) => o.kind === "newVit" && profileVitaminBoost(run, profile, o, 0) >= 1000)
        ) {
          state.lastDecision = _t("Rerolling for a new move for the free slot ({0} left)", run.rerolls);
          state.pendingModal = null;
          cb(null, "reroll");
          return;
        }

        // Se todas as opções forem ruins/fora do plano, usa Banish ou Reroll ou Skip!
        if (best.score < 0 && useMetaTools) {
          const worst = scored[scored.length - 1];
          if (run.banishes > 0 && worst && worst.score <= -400) {
            state.lastDecision = _t("Banishing off-plan offer ({0})", worst.offer.key);
            state.pendingModal = null;
            cb(worst.offer, "banish");
            return;
          }
          if (run.rerolls > 0) {
            state.lastDecision = _t("Rerolling bad offers ({0} left)", run.rerolls);
            state.pendingModal = null;
            cb(null, "reroll");
            return;
          }
          if (run.skips > 0 && best.score <= -350) {
            state.lastDecision = _t("Skipping off-plan offer (saving the slot)");
            state.pendingModal = null;
            cb(null, "skip");
            return;
          }
        }

        const label = best.offer.kind === "newMove"
          ? _tp(gameText(getMoveDef(best.offer.id)?.name, true)) || _t("New Move #{0}", best.offer.id)
          : best.offer.kind === "upMove"
            ? _t("Upgrade {0}", run.player?.moves?.[best.offer.slot]?.def?.name || _t("Move"))
            : _t("Vitamin {0}", gameText(state.dex?.items?.[best.offer.vit]?.name, true) || best.offer.vit);
        state.lastDecision = _t("Level-Up: {0}", label);
        state.pendingModal = null;
        cb(best.offer);
        return;
      }

      if (modal.kind === "blessing") {
        const { offers, cb } = modal;
        const wantsShiny = (getRunAction()?.wants || []).includes("shiny");
        const weights = wantsShiny ? { ...(profile.statWeights || {}), luck: 140 } : profile.statWeights || {};
        let bestOffer = offers[0];
        let bestScore = -Infinity;
        for (const off of offers) {
          let sc = (off.rarity || 0) * 18;
          for (const mod of off.mods || []) {
            const w = weights[mod.stat] ?? 25;
            const mag = mod.mul != null ? Math.abs(mod.mul - 1) * 10 : Math.abs(mod.add || 1);
            sc += w * Math.max(0.6, mag);
          }
          if (sc > bestScore) {
            bestScore = sc;
            bestOffer = off;
          }
        }
        state.lastDecision = _t("Blessing: {0}", bestOffer?.label || "Chosen");
        state.pendingModal = null;
        cb(bestOffer);
        return;
      }

      if (modal.kind === "item") {
        const { itemKey, cb } = modal;
        // Sobrevivência: Macho Brace (+50% XP, −10% velocidade) compensa — XP rende gaiolas/Treino
        const avoid = (profile.avoidItems || []).includes(itemKey) && !(run.endless && itemKey === "macho-brace");
        state.lastDecision = avoid ? _t("Chest: Selling {0}", gameText(state.dex?.items?.[itemKey]?.name, true) || itemKey) : _t("Chest: Equipping {0}", gameText(state.dex?.items?.[itemKey]?.name, true) || itemKey);
        state.pendingModal = null;
        cb(!avoid);
        return;
      }

      if (modal.kind === "itemChoice") {
        const { itemKeys, cb } = modal;
        const pref = profile.preferredItems || [];
        const avoid = new Set(profile.avoidItems || []);
        if (run.endless) avoid.delete("macho-brace");
        let bestKey = itemKeys[0];
        let bestScore = -Infinity;
        // Sobrevivência: itens de XP multiplicam o rendimento das gaiolas e do Treino
        // (Macho Brace +50% e acumula 3×, Exp Share +25%, Lucky Egg +15%).
        const XP_ITEM_BONUS = run.endless ? { "macho-brace": 260, "exp-share": 200, "lucky-egg": 150 } : {};
        for (const k of itemKeys) {
          let sc = avoid.has(k) ? -500 : 100;
          const idx = pref.indexOf(k);
          if (idx !== -1) sc += 300 - idx * 12;
          if (!avoid.has(k)) sc += XP_ITEM_BONUS[k] || 0;
          if (sc > bestScore) {
            bestScore = sc;
            bestKey = k;
          }
        }
        state.lastDecision = _t("Rare Chest: {0}", bestKey);
        state.pendingModal = null;
        cb(bestKey);
        return;
      }

      if (modal.kind === "bill") {
        const { pairs, cb } = modal;
        const moveSlots = getEffectiveMoveSlots(run);
        const strat = getSlotStrategy(profile, moveSlots);
        const plannedFusionIds = (strat.fusions || []).map((f) => f.id);

        let chosenIdx = null;
        let chosenMode = "fuse";

        // Ids dos ataques de cada par (p.a / p.b são índices dos slots; -1 = ainda não aprendido)
        const slotMoves = run.player?.moves || [];
        const idsOf = (p) => [slotMoves[p.a]?.def?.id, slotMoves[p.b]?.def?.id];
        const samePair = (p, a, b) => {
          const [x, y] = idsOf(p);
          return (x === a && y === b) || (x === b && y === a);
        };
        // Ingredientes de fusões de ASSINATURA planejadas e ainda não feitas ficam reservados:
        // nenhuma outra fusão/união pode consumi-los (ex.: Psystrike do Mewtwo não vira Distorção Mental).
        const madeFusions = new Set(Array.isArray(run.fusions) ? run.fusions : []);
        const reserved = new Set();
        for (const f of strat.fusions || []) {
          const isSignature = !/^fu-(t|r)-/.test(f.id || "");
          if (isSignature && !madeFusions.has(f.id)) {
            reserved.add(f.a);
            reserved.add(f.b);
          }
        }
        const touchesReserved = (p, keepId) => {
          if (keepId && plannedFusionIds.includes(keepId) && !/^fu-(t|r)-/.test(keepId)) return false;
          return idsOf(p).some((id) => reserved.has(id));
        };

        // 1º: Par planejado exato, na ordem de prioridade do perfil
        for (const f of strat.fusions || []) {
          const i = pairs.findIndex((p) => p?.ready && samePair(p, f.a, f.b));
          if (i !== -1) {
            chosenIdx = i;
            chosenMode = "fuse";
            break;
          }
        }

        // 1b: Receita planejada pronta com outro par (ex.: fusão de tipo com ataques diferentes),
        // desde que não gaste ingrediente reservado
        if (chosenIdx == null) {
          for (let i = 0; i < pairs.length; i++) {
            const p = pairs[i];
            if (!p?.ready) continue;
            const key = p.r?.key || p.r?.id;
            if (plannedFusionIds.includes(key) && !touchesReserved(p, key)) {
              chosenIdx = i;
              chosenMode = "fuse";
              break;
            }
          }
        }

        // 2º: Qualquer fusão válida não-glitch pronta (respeitando a classe de dano do perfil!)
        if (chosenIdx == null) {
          const forbidPhys = (profile.forbiddenStats || []).includes("physical");
          const forbidSpec = (profile.forbiddenStats || []).includes("special");
          for (let i = 0; i < pairs.length; i++) {
            const p = pairs[i];
            if (p?.ready && p.r && p.r.kind !== "glitch") {
              if (forbidPhys && p.cls === "physical") continue;
              if (forbidSpec && p.cls === "special") continue;
              if (touchesReserved(p)) continue;
              chosenIdx = i;
              chosenMode = "fuse";
              break;
            }
          }
        }

        // 3º: Link planejado (Unir dois ataques Nv.8 sem receita de fusão)
        if (chosenIdx == null) {
          for (const l of strat.links || []) {
            const i = pairs.findIndex((p) => p?.ready && p.boon && samePair(p, l.a, l.b));
            if (i !== -1) {
              chosenIdx = i;
              chosenMode = "link";
              break;
            }
          }
        }
        if (chosenIdx == null) {
          for (let i = 0; i < pairs.length; i++) {
            const p = pairs[i];
            if (p?.ready && p.boon && !touchesReserved(p)) {
              chosenIdx = i;
              chosenMode = "link";
              break;
            }
          }
        }

        state.pendingModal = null;
        if (chosenIdx != null) {
          state.lastDecision = _t("Bill's Machine: {0} ({1})", chosenMode === "fuse" ? "Fusion" : "Link", pairs[chosenIdx]?.r?.name || "Pair");
          cb(chosenIdx, chosenMode);
        } else {
          // Nenhum par pronto: sai ("Agora não") e não volta à Máquina por um tempo
          markBillUnavailable(run);
          state.lastDecision = _t("Bill's Machine: no pair ready (leaving)");
          cb(null);
        }
        return;
      }

      if (modal.kind === "branch") {
        const { targets, cb } = modal;
        // Prefere a forma que pertence à linha evolutiva do perfil ativo (ex.: Totodile → Croconaw)
        const family = Array.isArray(profile.familyIds) ? profile.familyIds : [];
        const list = Array.isArray(targets) ? targets : [];
        const targetSpecies = list.find((t) => family.includes(t)) ?? (list.length ? list[0] : -1);
        state.lastDecision = _t("Evolution: #{0}", targetSpecies);
        state.pendingModal = null;
        cb(targetSpecies);
        return;
      }

      if (modal.kind === "hypno") {
        solveHypnoModal(run, profile, modal.onClose);
        return;
      }

      if (modal.kind === "party") {
        state.pendingModal = null;
        solvePartyModal(run, profile, modal.newAlly, modal.cb);
        return;
      }

      if (modal.kind === "pact") {
        state.pendingModal = null;
        state.lastDecision = _t("Pact declined (bonus with a permanent penalty)");
        modal.cb(null);
        return;
      }

      if (modal.kind === "riftCard") {
        const pick = riftCardChoice(run, modal.info);
        state.pendingModal = null;
        if (pick === null) {
          state.lastDecision = _t("Rift card: not now");
        } else {
          const opt = modal.info?.options?.[pick];
          state.lastDecision = (modal.info?.options?.length || 0) > 1
            ? _t("Rift card: opening ({0})", opt?.name || pick + 1)
            : _t("Rift card: opening the rift");
        }
        modal.cb(pick);
        return;
      }

      if (modal.kind === "decline") {
        state.pendingModal = null;
        state.lastDecision = _t("{0} window closed (not used by the bot)", modal.name.replace("show", ""));
        const ghost = document.querySelector("#ui .modal .actions .btn.ghost, .shop-exit, .modal .btn.ghost");
        if (ghost) ghost.click();
        else if (typeof modal.cb === "function") modal.cb(null);
        return;
      }

      if (modal.kind === "dojo") {
        solveDojoModal(run, modal);
        return;
      }

      // Selos do Desafio: desperta SEM selos (cada selo deixa o chefe mais difícil e só
      // compensa para quem joga a Prorrogação). Clica no botão vermelho como uma pessoa.
      if (modal.kind === "seals") {
        state.pendingModal = null;
        state.lastDecision = _t("Challenge Seals: waking the boss with no seals");
        const btn = document.querySelector("#ui .seal-modal .actions .btn.red");
        if (btn && !btn.disabled) btn.click();
        else modal.cb([]);
        return;
      }

      // Portal do Santuário: caminho clássico (luta contra o Lendário, conta para metas).
      if (modal.kind === "sanctPath") {
        state.pendingModal = null;
        state.lastDecision = _t("Sanctuary portal: classic path (Legendary)");
        modal.cb("sanct");
        return;
      }

      // Sair do Santuário sem a Prorrogação: termina a partida com a vitória.
      if (modal.kind === "leaveSanct") {
        state.pendingModal = null;
        state.lastDecision = _t("Sanctuary: finishing the run (no Overtime)");
        modal.cb("leave");
        return;
      }

      if (modal.kind === "overtime") {
        state.pendingModal = null;
        state.lastDecision = _t("Overtime declined");
        modal.cb(null);
        return;
      }

      // Ofrenda da Maré (só aparece se uma Prorrogação estiver rolando): prefere "Aguentar".
      if (modal.kind === "otOffer") {
        state.pendingModal = null;
        const cards = [...document.querySelectorAll("#ui .oto-cards .card")];
        const pick = cards.find((c) => c.classList.contains("hold")) || cards[0];
        state.lastDecision = _t("Overtime: offering picked");
        if (pick) pick.click();
        else modal.cb(Array.isArray(modal.offers) ? modal.offers[0] : null);
        return;
      }

      if (modal.kind === "relic") {
        solveRelicModal(run, profile, modal);
        return;
      }

      if (modal.kind === "shinySwap") {
        const { oldShiny, newShiny, cb } = modal;
        state.pendingModal = null;
        const keepNew = scoreAlly(newShiny, profile) > scoreAlly(oldShiny, profile) * 1.08;
        state.lastDecision = keepNew
          ? _t("Shiny: swapped {0} for {1}", oldShiny?.name, newShiny?.name)
          : _t("Shiny: kept {0}", oldShiny?.name);
        cb(keepNew);
        return;
      }
    } catch (err) {
      console.warn("[PokéBonk Auto-Play] Error resolving a dialog:", err);
      state.pendingModal = null;
    } finally {
      uiDone(); // próxima interação (ex.: 2º passo do Hypno) só depois de novo atraso
      setTimeout(() => {
        state.modalBusy = false;
      }, 220);
    }
  }

  function solveHypnoModal(run, profile, onClose) {
    const modalEl = document.querySelector(".hy-modal") || document.querySelector("#ui .modal");
    if (!modalEl) {
      state.pendingModal = null;
      return;
    }

    const planStatus = getEquippedPlanStatus(run, profile);

    // Se já estiver na tela de cartas da Lição do Hypno, escolhe a melhor carta!
    const lessonCards = modalEl.querySelectorAll(".cards .card.offer, .cards button.card");
    if (lessonCards.length > 0) {
      let bestBtn = lessonCards[0];
      let bestRank = 999;
      const priorityNames = ["superpower", "fuerza bruta", "superpoder", "jet punch", "puño jet", "soco jato", "jaw lock", "water pledge", "flip turn", "aqua tail", "crunch", "bite"];

      lessonCards.forEach((btn) => {
        const txt = (btn.textContent || "").toLowerCase();
        const idx = priorityNames.findIndex((name) => txt.includes(name));
        if (idx !== -1 && idx < bestRank) {
          bestRank = idx;
          bestBtn = btn;
        }
      });

      state.hypnoLessonUsedStage = run.stage;
      state.hypnoVisitedStage = run.stage;
      state.hypnoCooldownUntil = (run.stageTime || 0) + 60;
      state.lastDecision = _t("Hypno's Lesson done!");
      state.pendingModal = null;
      bestBtn.click();
      return;
    }

    // 1. Se tiver ataque fora do plano ocupando slot e mais de 1 ataque equipado, esquece-o!
    if (
      getEffectiveCs(run).forgetOffPlanAtHypno &&
      planStatus.offPlanIndices.length > 0 &&
      (run.player?.moves || []).filter(Boolean).length > 1
    ) {
      const rows = modalEl.querySelectorAll(".hy-list .hy-row");
      const targetMove = run.player.moves[planStatus.offPlanIndices[0]];
      if (targetMove && rows.length > 0) {
        for (const row of rows) {
          const title = row.querySelector("h4")?.textContent || "";
          if (title.includes(targetMove.def?.name)) {
            const forgetBtn = row.querySelector("button.btn.red");
            if (forgetBtn && !forgetBtn.disabled) {
              state.lastDecision = _t("Hypno: Forgetting off-plan move ({0})", targetMove.def.name);
              forgetBtn.click();
              return;
            }
          }
        }
      }
    }

    // 2. Se houver botão de Lição da Zona habilitado e slot livre, clica para aprender!
    const lessonBtn = modalEl.querySelector(".hy-lesson button:not([disabled])");
    if (
      state.config.classicStrategy.useHypnoLesson &&
      lessonBtn &&
      planStatus.emptySlots > 0
    ) {
      state.lastDecision = _t("Hypno: Opening the Zone Lesson!");
      lessonBtn.click();
      return;
    }

    // 3. Nada mais a fazer no Hypno: fecha o modal e registra cooldown
    state.hypnoVisitedStage = run.stage;
    state.hypnoCooldownUntil = (run.stageTime || 0) + 50;
    state.pendingModal = null;
    if (typeof onClose === "function") {
      onClose();
    } else {
      const exitBtn = modalEl.querySelector(".shop-exit") || modalEl.querySelector(".actions button");
      exitBtn?.click();
    }
  }

  function pressEscape() {
    for (const type of ["keydown", "keyup"]) {
      window.dispatchEvent(new KeyboardEvent(type, { key: "Escape", code: "Escape", bubbles: true }));
    }
  }

  // Rift card: open it unless rifts are switched off, HP is low or the run is too dangerous.
  // Returns the option index to open, or null for "Not now". info may be null (DOM fallback).
  function riftCardChoice(run, info) {
    const wants = getRunAction()?.wants || [];
    const wanted = wants.includes("rifts");
    const policy = state.config.league?.riftPolicy || "smart";
    if (policy === "off" && !wanted) return null;
    const hpPct = (run?.player?.hp / Math.max(1, run?.player?.maxHp || 1)) * 100;
    if (Number.isFinite(hpPct) && hpPct < 50 && !wanted) return null;
    let danger = 0;
    try {
      danger = getModeContext(run).danger || 0;
    } catch {}
    if (danger >= 1.6 && !wanted) return null;
    const opts = Array.isArray(info?.options) ? info.options : [];
    if (opts.length <= 1) return 0;
    // Mythic rift: pick the easiest version (fewest stars); more Super Balls breaks a tie
    let best = 0;
    for (let i = 1; i < opts.length; i++) {
      const a = opts[i];
      const b = opts[best];
      if ((a.stars ?? 9) < (b.stars ?? 9) || ((a.stars ?? 9) === (b.stars ?? 9) && (a.chests || 0) > (b.chests || 0))) best = i;
    }
    return best;
  }

  // FAIL-SAFE: a window the bot can't solve must never hold the run forever. After the normal
  // "reading" time plus a margin, close it: secondary button → Esc → answer "no" to the game.
  function modalFailSafe(run, now) {
    if (!state.config.autoPlayEnabled || run.state !== "modal") {
      state.modalStuck = null;
      return;
    }
    const h = state.config.humanize || {};
    const patience = Math.max(20000, (h.enabled === false ? 0 : Number(h.maxMs ?? 3000)) + 12000);
    const st = state.modalStuck || (state.modalStuck = { since: now, step: 0, lastAt: 0 });
    if (now - st.since < patience || now - st.lastAt < 3000) return;
    st.lastAt = now;
    st.step += 1;
    const modalEl = document.querySelector("#ui .modal, .modal");
    const pending = state.pendingModal;
    console.warn("[PokéBonk] fail-safe: window stuck", { step: st.step, kind: pending?.kind || null, cls: modalEl?.className || null });
    state.lastDecision = _t("Window not recognised: closing it (fail-safe)");
    if (st.step === 1) {
      const btn = modalEl?.querySelector(
        ".rc-foot .btn.ghost:not([disabled]), .actions .btn.ghost:not([disabled]), footer .btn.ghost:not([disabled]), .btn.ghost:not([disabled]), .shop-exit"
      );
      if (btn) {
        btn.click();
        return;
      }
    }
    if (st.step <= 2) {
      pressEscape();
      return;
    }
    // Last resort: answer the game's own callback with "no", then start over
    state.pendingModal = null;
    state.modalBusy = false;
    if (typeof pending?.cb === "function") {
      try {
        pending.cb(null);
      } catch (err) {
        console.warn("[PokéBonk] fail-safe callback:", err);
      }
    } else {
      pressEscape();
    }
    st.since = now;
    st.step = 0;
  }

  function solveDomFallbackModal(run, profile) {
    const modalEl = document.querySelector("#ui .modal");
    if (!modalEl) return;

    if (modalEl.classList.contains("hy-modal")) {
      solveHypnoModal(run, profile, null);
      return;
    }

    // Máquina de Bill (fallback por DOM): tenta cada par da lista até achar um pronto;
    // se nenhum estiver pronto, clica em "Agora não" (.bm-actions .btn.ghost).
    const billWin = modalEl.querySelector(".bm-win");
    if (billWin) {
      let billGo = billWin.querySelector(".bm-go:not([disabled])");
      if (!billGo) {
        for (const row of billWin.querySelectorAll(".bm-row")) {
          row.click();
          billGo = billWin.querySelector(".bm-go:not([disabled])");
          if (billGo) break;
        }
      }
      if (billGo) {
        state.lastDecision = _t("Bill's Machine: pair chosen, confirming…");
        const go = billGo;
        setTimeout(() => go.isConnected && !go.disabled && go.click(), humanDelayMs());
        return;
      }
      const notNow = billWin.querySelector(".bm-actions .btn.ghost, .actions .btn.ghost");
      markBillUnavailable(run);
      state.lastDecision = _t("Bill's Machine: no pair ready (leaving)");
      if (notNow) notNow.click();
      else window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
      return;
    }

    // Rift card (fallback): "Open the rift" (.rc-go) or "Not now" (ghost button in .rc-foot)
    if (modalEl.classList.contains("rc-modal") || modalEl.querySelector(".rc-card")) {
      const open = riftCardChoice(run, null) !== null;
      const btn = open
        ? modalEl.querySelector(".rc-go:not([disabled])")
        : modalEl.querySelector(".rc-foot .btn.ghost:not([disabled])");
      state.lastDecision = open ? _t("Rift card: opening the rift") : _t("Rift card: not now");
      if (btn) btn.click();
      else pressEscape();
      return;
    }

    // Selos do Desafio (fallback): "Despertar sem selos" — nunca clicar nos cartões de selo,
    // que só ligam/desligam e prendiam o bot.
    if (modalEl.classList.contains("seal-modal")) {
      const wake = modalEl.querySelector(".actions .btn.red");
      state.lastDecision = _t("Challenge Seals: waking with no seals");
      if (wake) wake.click();
      return;
    }

    const cards = modalEl.querySelectorAll(".cards button.card:not([disabled])");
    if (cards.length > 0) {
      cards[0].click();
      return;
    }

    const primaryBtn = modalEl.querySelector(".actions button.btn:not(.ghost):not(.red):not([disabled])")
      || modalEl.querySelector(".shop-exit");
    if (primaryBtn) {
      primaryBtn.click();
      return;
    }
    // Último recurso p/ nunca travar: botão secundário ("Agora não" / "Voltar"), em qualquer rodapé
    const ghost = modalEl.querySelector(".actions button.btn.ghost:not([disabled])")
      || modalEl.querySelector("footer button.btn.ghost:not([disabled]), button.btn.ghost:not([disabled])");
    if (ghost) ghost.click();
    else pressEscape();
  }

  // ============================================================================
  // DOJO KARATE: escolhe a prova que o bot sabe cumprir (círculo, rajada, ondas, élites,
  // postura, corrente). "Corrida", "Sem um arranhão" e "Mestre" são evitadas.
  // Encargo de faixa preta → maior faixa possível; senão a mais fácil.
  // ============================================================================
  // Ordem de preferência (as primeiras são as mais seguras para o bot)
  const DOJO_OK = ["circle", "rush", "wave", "elites", "statue", "chain", "race", "master", "untouched"];

  function solveDojoModal(run, modal) {
    const trials = Array.isArray(modal.trials) ? modal.trials : [];
    const wantBlack = (getRunAction()?.wants || []).includes("dojoBlack");
    let bestIdx = -1;
    let bestScore = -Infinity;
    trials.forEach((t, i) => {
      const ok = DOJO_OK.indexOf(t.key);
      if (ok < 0) return;
      const belt = Number(t.belt) || 0;
      const sc = (wantBlack ? belt * 100 : -belt * 100) - ok * 10;
      if (sc > bestScore) {
        bestScore = sc;
        bestIdx = i;
      }
    });
    const root = document.querySelector(".dj-modal, .dj");
    if (bestIdx < 0 || !root) {
      state.pendingModal = null;
      state.lastDecision = _t("Dojo: no trial the bot knows how to clear (declined)");
      const ghost = root?.querySelector(".dj-acts .btn.ghost");
      if (ghost) ghost.click();
      else modal.cb(null);
      markDojoDeclined(run);
      return;
    }
    const btns = root.querySelectorAll(".dj-trial");
    btns[bestIdx]?.click();
    state.pendingModal = null;
    state.lastDecision = _t("Dojo: picked \"{0}\" (belt {1}), confirming…", trials[bestIdx].key, trials[bestIdx].belt);
    setTimeout(() => {
      const go = root.querySelector(".dj-go");
      if (go && go.isConnected) go.click();
      else modal.cb({ trial: trials[bestIdx], stat: modal.stat || "damage" });
    }, humanDelayMs());
  }

  // ============================================================================
  // RELÍQUIAS DA GRIETA — relíquia: { key, rarity 0–4, name, mods:[{stat, mul|add}], passive }
  // Nota = raridade + atributos ponderados pelo perfil. Espaços cheios → troca a mais fraca
  // só se a nova for claramente melhor; senão "Não levar nenhuma". A tela é conduzida pelos
  // mesmos cliques de uma pessoa (etapa 1 → redesenho → etapa 2), com pausa humana.
  // ============================================================================
  function relicScore(profile, r) {
    if (!r) return -Infinity;
    const w = profile?.statWeights || {};
    let sc = (Number(r.rarity) || 0) * 120;
    for (const m of r.mods || []) {
      const weight = w[m.stat] ?? 30;
      const mag = m.mul != null ? Math.abs(m.mul - 1) * 10 : Math.abs(m.add || 0) / 10;
      sc += weight * Math.max(0.5, Math.min(3, mag));
    }
    return sc + 25; // passiva sempre ajuda um pouco
  }

  function solveRelicModal(run, profile, modal) {
    const offers = Array.isArray(modal.offers) ? modal.offers : [];
    const mine = (() => {
      try {
        return run.relics?.list?.() || [];
      } catch {
        return [];
      }
    })();
    let bi = -1;
    let bs = -Infinity;
    offers.forEach((o, i) => {
      const sc = relicScore(profile, o);
      if (sc > bs) {
        bs = sc;
        bi = i;
      }
    });
    const full = (run.relicKeys?.length || mine.length) >= 3;
    let replaceIdx = null;
    if (full) {
      let wi = -1;
      let ws = Infinity;
      mine.forEach((r, i) => {
        const sc = relicScore(profile, r);
        if (sc < ws) {
          ws = sc;
          wi = i;
        }
      });
      replaceIdx = bs > ws * 1.1 ? wi : null;
    }
    const take = bi >= 0 && (!full || replaceIdx != null);
    state.pendingModal = null;
    state.lastDecision = take
      ? _t("Relic: {0}{1}", offers[bi].name, full ? ` (replaces ${mine[replaceIdx]?.name})` : "")
      : _t("Relic: none better than the current ones (keeping yours)");

    const root = () => document.querySelector(".rl-modal");
    const cards = () => [...(root()?.querySelectorAll(".rl-cards .rl-card") || [])];
    const fallback = () => {
      try {
        modal.cb(take ? offers[bi].key : null, take ? replaceIdx : null);
      } catch {}
    };
    if (!root()) return fallback();
    if (!take) {
      const none = [...root().querySelectorAll(".actions .btn")].find((b) => b.offsetParent !== null && !/Elegir|Choose|Escolher/i.test(b.textContent));
      if (none) none.click();
      else fallback();
      return;
    }
    // Etapa 1: escolhe a nova
    const c1 = cards()[bi];
    if (!c1) return fallback();
    c1.click();
    if (!full) return;
    // Etapa 2 (após o redesenho): escolhe qual sai
    setTimeout(() => {
      const c2 = cards()[replaceIdx];
      if (root() && c2 && c2.classList.contains("rl-swap")) c2.click();
      else if (root()) fallback();
    }, humanDelayMs());
  }

  function markDojoDeclined(run) {
    state.dojoDeclined = { stage: run?.stage, until: (run?.stageTime || 0) + 9999 };
  }

  // Comportamento durante a prova do Dojo (run.dojo = { key, p, ax, az, wave, done })
  function dojoObjective(run, px, pz) {
    const d = run.dojo;
    if (!d || d.done) return null;
    const key = d.key;
    if (key === "circle" && d.p?.r && d.it) {
      return {
        mode: "charge_altar",
        item: d.it,
        x: d.it.x,
        z: d.it.z,
        zoneRadius: d.p.r,
        rimRadius: Math.max(2.0, d.p.r - 0.75),
        label: _t("Dojo: Circle Kata (staying inside the ring)")
      };
    }
    if (key === "race" && Array.isArray(d.marks)) {
      // Corrida: tocar as colunas de luz em ordem (e ficar parado nelas se a prova pedir)
      const mk = d.marks[d.n ?? 0];
      if (mk) {
        const hold = d.p?.hold || 0;
        return {
          mode: "goto",
          x: mk.x,
          z: mk.z,
          stopDist: 0.6,
          label: _t("Dojo: Race — column {0}/{1}{2}", (d.n ?? 0) + 1, d.marks.length, hold ? ` (holding ${hold}s)` : "")
        };
      }
    }
    if (key === "untouched") {
      // Sem um arranhão: foge dos lutadores somando vetores de repulsão (e sem sair do mapa)
      const en = run.enemies;
      let rx = 0;
      let rz = 0;
      let close = 0;
      const n = Math.min(en?.n || 0, en?.alive?.length || 0);
      for (let i = 0; i < n; i++) {
        if (!en.alive[i]) continue;
        const ex = en.x[i] - px;
        const ez = en.z[i] - pz;
        const dd = Math.hypot(ex, ez);
        if (dd > 14 || dd < 0.01) continue;
        const w = 1 / (dd * dd);
        rx -= (ex / dd) * w;
        rz -= (ez / dd) * w;
        close++;
      }
      // puxa de leve de volta ao ponto inicial para não fugir para a borda
      rx += ((d.ax ?? px) - px) * 0.004;
      rz += ((d.az ?? pz) - pz) * 0.004;
      const rl = Math.hypot(rx, rz) || 1;
      return {
        mode: "goto",
        x: px + (rx / rl) * 9,
        z: pz + (rz / rl) * 9,
        stopDist: 0.3,
        label: _t("Dojo: Not a Scratch — fleeing {0} fighter(s)", close)
      };
    }
    if (key === "master" && d.master) {
      // Duelo com o mestre: Hitmonlee/Hitmonchan (espécie em d.master)
      const en = run.enemies;
      const n = Math.min(en?.n || 0, en?.alive?.length || 0);
      for (let i = 0; i < n; i++) {
        if (en.alive[i] && en.species?.[i] === d.master) {
          return {
            mode: "orbit",
            x: en.x[i],
            z: en.z[i],
            orbitR: 4.5,
            label: _t("Dojo: Duel with the master ({0}%)", Math.round((en.hp[i] / Math.max(1, en.maxHp[i])) * 100))
          };
        }
      }
    }
    if (key === "statue") {
      return {
        mode: "goto",
        x: d.ax,
        z: d.az,
        stopDist: Math.max(0.4, (d.p?.m || 3) * 0.3),
        label: _t("Dojo: Tree Stance (standing at the start point)")
      };
    }
    // Provas de abate: persegue o lutador do dojo mais próximo (ou qualquer inimigo na Rajada)
    const en = run.enemies;
    let best = -1;
    let bestD = Infinity;
    const pool = key === "rush" ? null : Array.isArray(d.wave) ? d.wave : null;
    const consider = (i) => {
      if (i < 0 || !en?.alive?.[i]) return;
      const dd = Math.hypot(en.x[i] - px, en.z[i] - pz);
      if (dd < bestD) {
        bestD = dd;
        best = i;
      }
    };
    if (pool && pool.length) {
      for (const w of pool) {
        const i = Array.isArray(w) ? w[0] : typeof w === "number" ? w : w?.i ?? -1;
        const gen = Array.isArray(w) ? w[1] : null;
        if (gen != null && en?.gen?.[i] !== gen) continue;
        consider(i);
      }
    } else if (en?.alive) {
      const n = Math.min(en.n || en.alive.length, en.alive.length);
      for (let i = 0; i < n; i++) if (Math.hypot(en.x[i] - px, en.z[i] - pz) < 30) consider(i);
    }
    if (best >= 0) {
      return {
        mode: "orbit",
        x: en.x[best],
        z: en.z[best],
        orbitR: 3.2,
        label: _t("Dojo: {0} — attacking fighter ({1}m)", key, Math.round(bestD))
      };
    }
    return null;
  }

  // ============================================================================
  // EXPEDIÇÃO (evento "La Gran Expedición") — run.expedition
  // ----------------------------------------------------------------------------
  // Regras do jogo usadas aqui (lidas do bundle, valores dinâmicos sempre que possível):
  //  • Voos do Pidgeot: exp.nextWindow() → { at, exit, last }; exp.win = índice do voo.
  //    Janela aberta: exp.openExit/openLeft; extração = ficar exp.channelNeed s no anel.
  //  • Corda de Escape (item "escape-rope"): extrai em qualquer lugar (anel exp.rope).
  //  • Mochila: exp.bag (12), exp.drop({bag}), exp.pickUp(chão), exp.equip(bag),
  //    exp.pocketSwap(bag). O BOLSO SEGURO (exp.pocket) sempre volta, mesmo se cair.
  //  • exp.upgradeOver(item) diz se o item é melhor que o equipado (regra do jogo).
  //  • exp.carriedValue() soma o valor do botim pela fórmula do jogo → usamos para avaliar
  //    cada item (sem tabela fixa). Botim melhora com o tempo e com o perigo da zona.
  //  • Noite Vermelha e colapso: perigo cresce; depois do colapso não há saída.
  // ============================================================================
  const EXP_WINDOWS_FALLBACK = [180, 420, 660, 900, 1140, 1320]; // só se o jogo não informar
  const EXP_RING = 6;
  const EXP_KEEP = new Set(["potion", "super-potion", "max-potion", "revive", "escape-rope"]);

  // Horários dos voos: aprende do próprio jogo (nextWindow) e só estima o que ainda não viu
  function expWindowAt(exp, idx) {
    const seen = (state.expWindows ||= {});
    try {
      const nw = exp.nextWindow?.();
      if (nw && Number.isFinite(nw.at)) {
        seen[exp.win ?? 0] = nw.at;
        if (nw.last) seen.lastIdx = exp.win ?? 0;
      }
    } catch {}
    if (Number.isFinite(seen[idx])) return seen[idx];
    const known = Object.keys(seen).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
    if (known.length >= 2) {
      const a = known[known.length - 2];
      const b = known[known.length - 1];
      const gap = (seen[b] - seen[a]) / (b - a);
      return seen[b] + gap * (idx - b);
    }
    return EXP_WINDOWS_FALLBACK[idx] ?? Infinity;
  }

  function expLastIdx() {
    return Number.isFinite(state.expWindows?.lastIdx) ? state.expWindows.lastIdx : EXP_WINDOWS_FALLBACK.length - 1;
  }

  // Valor de um item pela fórmula do jogo: coloca o item no bolso por um instante (mesmo
  // tick, sem renderizar), lê carriedValue() e restaura. Cache por referência do item.
  function expValueOf(exp, inv) {
    if (!inv?.it || typeof exp.carriedValue !== "function") return 0;
    const cache = (state.expValCache ||= new Map());
    const key = inv.ref ? `${inv.ref}|${inv.it.d ?? 100}` : null;
    if (key && cache.has(key)) return cache.get(key);
    const saved = exp.pocket;
    let v = 0;
    try {
      exp.pocket = null;
      const base = exp.carriedValue();
      exp.pocket = { it: inv.it, ref: "l~probe" };
      v = Math.max(0, exp.carriedValue() - base);
    } catch {
      v = 0;
    } finally {
      exp.pocket = saved;
    }
    if (key) cache.set(key, v);
    if (cache.size > 400) cache.clear();
    return v;
  }

  function expIsGear(exp, it) {
    try {
      return Boolean(it && exp.upgradeOver && (exp.upgradeOver(it) || it.r != null));
    } catch {
      return it?.r != null;
    }
  }

  function expCfg() {
    const lg = state.config.league || {};
    const min = Math.max(1, Math.min(6, Number(lg.expMinWindow) || 2));
    const max = Math.max(min, Math.min(6, Number(lg.expMaxWindow) || Number(lg.expExtractWindow) || 4));
    return {
      minIdx: min - 1,
      maxIdx: max - 1,
      goalRarity: Number.isFinite(Number(lg.expGoalRarity)) ? Number(lg.expGoalRarity) : 4, // 4 Lendário, 3 Épico, -1 sem meta
      goalValue: Math.max(0, Number(lg.expGoalValue) || 0),
      useRope: lg.expUseRope !== false,
      hunt: lg.expHuntBosses !== false
    };
  }

  // Situação do botim desta expedição (só itens saqueados agora: ref "l…")
  function expLootStatus(exp) {
    const carried = typeof exp.carried === "function" ? exp.carried() : [];
    let bestR = -1;
    let shiny = false;
    for (const c of carried) {
      if (!c?.ref || c.ref[0] !== "l") continue;
      if (c.it?.r != null) bestR = Math.max(bestR, c.it.r);
      if (c.it?.sh) shiny = true;
    }
    let value = 0;
    try {
      value = exp.carriedValue();
    } catch {}
    return { bestR, shiny, value };
  }

  const EXP_RARITY_NAMES_EN = ["Common", "Uncommon", "Rare", "Epic", "Legendary"];

  function getExpTargetWindow(run, hpPct) {
    const exp = run.expedition;
    const flags = getRunAction()?.exp || {};
    const cfg = expCfg();
    const win = exp.win ?? 0;
    const last = expLastIdx();
    const ls = expLootStatus(exp);
    const hasPotion = (exp.bag || []).some((b) => b?.it && ["potion", "super-potion", "max-potion"].includes(b.it.b));
    const goalRarityOk = cfg.goalRarity < 0 ? null : ls.bestR >= cfg.goalRarity || ls.shiny;
    const goalValueOk = cfg.goalValue > 0 ? ls.value >= cfg.goalValue : null;
    const goalsMet = (goalRarityOk === true) || (goalValueOk === true) || (goalRarityOk === null && goalValueOk === null);

    // 1) Emergência: vida baixa sem poção → próximo voo
    if (hpPct < 35 && !hasPotion) return { target: win, reason: _t("low health and no potion: leave on the next flight"), goalsMet, ls, emergency: true };
    // 1b) Sem como reviver (1 Reviver por expedição): sair na próxima oportunidade (Corda ou voo)
    const reviveMode = state.config.league?.expLeaveNoRevive ?? "used"; // off | used | none
    if (reviveMode !== "off") {
      const hasRevive = [...(exp.bag || []), exp.pocket].some((b) => b?.it?.b === "revive");
      const trigger = reviveMode === "none" ? exp.reviveUsed || !hasRevive : Boolean(exp.reviveUsed);
      if (trigger) {
        return {
          target: Math.min(win, expLastIdx()),
          reason: exp.reviveUsed ? _t("Revive already used: leave at the next chance") : _t("no Revive: leave at the next chance"),
          goalsMet,
          ls,
          emergency: true
        };
      }
    }
    // 2) Objetivo da Noite Vermelha → último voo
    if (flags.night && hpPct >= 50) return { target: last, reason: _t("goal: extract on the Red Night"), goalsMet, ls };
    // 3) Antes do voo mínimo nunca sai
    if (win < cfg.minIdx) return { target: cfg.minIdx, reason: _t("minimum flight #{0}", cfg.minIdx + 1), goalsMet, ls };
    // 4) Metas cumpridas → sai no próximo voo
    if (goalsMet) {
      const why = goalRarityOk ? _t("already has {0}", ls.shiny ? _t("a shiny") : _t(EXP_RARITY_NAMES_EN[ls.bestR] || "a rare item")) : goalValueOk ? _t("loot {0} ≥ goal", Math.round(ls.value)) : _t("no goals");
      return { target: Math.min(win, last), reason: _t("goal met ({0})", why), goalsMet, ls };
    }
    // 5) Senão, fica até o voo máximo (mais tempo = botim melhor)
    const need = cfg.goalRarity >= 0 ? _t("looking for {0}", _t(EXP_RARITY_NAMES_EN[cfg.goalRarity] || "rarity")) : _t("loot {0}/{1}", Math.round(ls.value), cfg.goalValue);
    return { target: Math.min(cfg.maxIdx, last), reason: _t("{0} until flight #{1}", need, Math.min(cfg.maxIdx, last) + 1), goalsMet, ls };
  }

  // Gestão da mochila/bolso/equipamento (cada mexida com ritmo humano)
  function expManageInventory(exp, now) {
    if (!uiReady(now)) return null;
    const bag = exp.bag || [];
    // a) Equipa melhorias que já estão na mochila
    for (let i = 0; i < bag.length; i++) {
      const b = bag[i];
      if (!b?.it) continue;
      let up = false;
      try {
        up = exp.upgradeOver(b.it);
      } catch {}
      if (up && exp.equip(i)) {
        uiDone(now);
        return _t("Expedition: equipped an upgrade ({0})", b.it.b);
      }
    }
    // b) Bolso seguro com o item mais valioso (da mochila OU equipado)
    const prot = expProtectBest(exp);
    if (prot) {
      uiDone(now);
      return prot;
    }
    return null;
  }

  // Itens trazidos do PC que já têm seguro não precisam do bolso
  function expIsInsured(inv) {
    if (!inv?.ref || inv.ref[0] !== "e") return false;
    const ins = state.app?.meta?.profile?.exp?.ins || [];
    return ins.includes(inv.it?.id);
  }

  // Melhor item desprotegido carregado: { inv, value, where: "bag"|"gear", idx|slot, rarity }
  function expBestUnprotected(exp) {
    let best = null;
    (exp.bag || []).forEach((b, i) => {
      if (!b?.it || EXP_KEEP.has(b.it.b) || expIsInsured(b)) return;
      const v = expValueOf(exp, b);
      if (!best || v > best.value) best = { inv: b, value: v, where: "bag", idx: i, rarity: b.it.r ?? -1 };
    });
    for (const [slot, g] of Object.entries(exp.gear || {})) {
      if (!g?.it || expIsInsured(g)) continue;
      const v = expValueOf(exp, g);
      if (!best || v > best.value) best = { inv: g, value: v, where: "gear", slot, rarity: g.it.r ?? -1 };
    }
    return best;
  }

  // Coloca o melhor item no bolso seguro, verificando o resultado de cada passo.
  //  • mochila → pocketSwap(i)
  //  • equipado com espaço na mochila → unequip(slot) + pocketSwap (mesmo caminho do jogo)
  //  • equipado com mochila CHEIA (o botão do jogo falha: unequip exige espaço) →
  //    largar no chão e swapGround(item, "pocket"); o antigo do bolso cai no chão e a
  //    rotina de botim decide se vale pegar de volta. Se falhar, reequipa para não perder.
  function expProtectBest(exp) {
    const lg = state.config.league || {};
    const best = expBestUnprotected(exp);
    if (!best) return null;
    const pocketV = exp.pocket ? expValueOf(exp, exp.pocket) : -1;
    if (best.value <= pocketV * 1.05) return null;
    const target = best.inv;
    const ok = () => exp.pocket === target || exp.pocket?.ref === target.ref;

    if (best.where === "bag") {
      try {
        exp.pocketSwap(best.idx);
      } catch {}
      return ok() ? _t("Expedition: {0} (value {1}) in the safe pocket", target.it.b, Math.round(best.value)) : null;
    }

    // Equipado: só tira o bônus do equipamento se valer a pena proteger
    if (lg.expPocketEquipped === false) return null;
    const precious = best.rarity >= 3 || target.it.sh || best.value >= Math.max(1, pocketV) * 1.5;
    if (!precious) return null;

    // Caminho 1: igual ao do jogo (precisa de 1 espaço na mochila)
    if (exp.bagFree?.() > 0) {
      try {
        if (exp.unequip(best.slot)) {
          const i = exp.bag.indexOf(target);
          if (i >= 0) exp.pocketSwap(i);
        }
      } catch {}
      if (ok()) return _t("Expedition: equipped {0} → safe pocket (value {1})", target.it.b, Math.round(best.value));
    }

    // Caminho 2 (fallback da mochila cheia): chão → bolso
    let g = null;
    try {
      if (exp.gear?.[best.slot] === target) exp.drop({ slot: best.slot });
      g = (exp.ground || []).find((x) => x.inv === target) || null;
      if (g) exp.swapGround(g, "pocket");
    } catch {}
    if (ok()) {
      // o antigo do bolso foi para o chão: deixa a rotina de botim reavaliar (não marcar descarte)
      return _t("Expedition: {0} protected in the pocket (swapped via the floor: bag full)", target.it.b);
    }

    // Falhou: recupera o item para não perdê-lo (reequipa; senão abre espaço e recolhe)
    const where = () =>
      Object.values(exp.gear || {}).includes(target) ? _t("equipped") : (exp.bag || []).includes(target) ? _t("in the bag") : exp.pocket === target ? _t("in the pocket") : null;
    try {
      g = g || (exp.ground || []).find((x) => x.inv === target) || null;
      if (g && !where()) exp.swapGround(g, best.slot);
      if (g && !where()) {
        if (!(exp.bagFree?.() > 0)) {
          const w = expWorstBagItem(exp);
          if (w.idx >= 0) {
            const old = exp.bag[w.idx];
            if (old?.ref) (state.expDiscarded ||= new Set()).add(old.ref);
            exp.drop({ bag: w.idx });
          }
        }
        exp.pickUp(g);
      }
      const i = exp.bag.indexOf(target);
      if (i >= 0 && !Object.values(exp.gear || {}).includes(target)) exp.equip(i);
    } catch {}
    const now2 = where();
    state.leagueRunner.events.push({
      at: Date.now(),
      text: now2
        ? _t("⚠ The game refused to put {0} in the safe pocket; the item stayed {1}", target.it.b, now2)
        : _t("⚠ The game refused to put {0} in the safe pocket and it ended up on the floor — the bot will try to pick it up", target.it.b)
    });
    return null;
  }

  // Pior item da mochila que pode ser descartado (nunca poções/corda/reviver)
  function expWorstBagItem(exp) {
    let worst = -1;
    let worstV = Infinity;
    (exp.bag || []).forEach((b, i) => {
      if (!b?.it || EXP_KEEP.has(b.it.b)) return;
      const v = expValueOf(exp, b);
      if (v < worstV) {
        worstV = v;
        worst = i;
      }
    });
    return { idx: worst, value: worstV };
  }

  // Melhor botim no chão que vale a pena (com troca se a mochila estiver cheia)
  function expBestGroundLoot(exp, px, pz) {
    const free = typeof exp.bagFree === "function" ? exp.bagFree() : 0;
    const worst = free > 0 ? null : expWorstBagItem(exp);
    const discarded = (state.expDiscarded ||= new Set());
    let best = null;
    for (const g of exp.ground || []) {
      if (!g?.landed || !g.inv?.it) continue;
      if (g.inv.ref && discarded.has(g.inv.ref)) continue;
      const d = Math.hypot(g.x - px, g.z - pz);
      if (d > 34) continue;
      const v = expValueOf(exp, g.inv);
      let up = false;
      try {
        up = exp.upgradeOver(g.inv.it);
      } catch {}
      const keepish = EXP_KEEP.has(g.inv.it.b);
      let worth = false;
      if (free > 0) worth = v > 0 || up || keepish;
      else if (worst && worst.idx >= 0) worth = up || v > worst.value * 1.15 + 1;
      if (!worth) continue;
      const score = (up ? 400 : 0) + v / (1 + d / 14);
      if (!best || score > best.score) best = { g, d, v, up, score, swapIdx: free > 0 ? -1 : worst?.idx ?? -1 };
    }
    return best;
  }

  function expeditionObjective(run, profile, px, pz, hpPct, now, urgentOnly = false) {
    const exp = run.expedition;
    if (!exp || exp.out || exp.lifting > 0) return null;
    if (state.expRef !== exp) {
      // nova expedição: esquece horários aprendidos, cache de valores e descartes
      state.expRef = exp;
      state.expWindows = {};
      state.expValCache = new Map();
      state.expDiscarded = new Set();
    }
    const t = run.time || 0;
    const flags = getRunAction()?.exp || {};
    const cfg = expCfg();
    const tw = getExpTargetWindow(run, hpPct);
    const { target, reason } = tw;
    const win = exp.win ?? 0;

    // Poção quando a vida cai (usa a regra do próprio jogo para escolher qual)
    const potionAt = getModeContext(run).danger >= 1.4 ? 55 : 45;
    if (hpPct < potionAt && now - (state.expPotionAt || 0) > 1500 && typeof exp.quickUse === "function") {
      const hasPotion = (exp.bag || []).some((b) => b?.it && ["potion", "super-potion", "max-potion"].includes(b.it.b));
      if (hasPotion) {
        state.expPotionAt = now;
        try {
          exp.quickUse(1);
          state.lastDecision = _t("Expedition: used a potion");
        } catch {}
      }
    }

    // 0) Corda de Escape ativa: ficar no anel dela até extrair
    if (exp.rope) {
      const d = Math.hypot(exp.rope.x - px, exp.rope.z - pz);
      return {
        mode: "goto",
        x: exp.rope.x,
        z: exp.rope.z,
        stopDist: 1.2,
        ringHold: { x: exp.rope.x, z: exp.rope.z, r: 5 },
        label: _t("Expedition: extracting via Escape Rope ({0}/{1}s{2})", Math.floor(exp.channel || 0), Math.ceil(exp.channelNeed || 12), d > 4 ? ` · ${Math.round(d)}m` : "")
      };
    }
    // Usa a Corda quando: emergência, ou meta cumprida e o próximo voo ainda está longe
    const ropeIdx = (exp.bag || []).findIndex((b) => b?.it?.b === "escape-rope");
    const nextAt = expWindowAt(exp, win);
    if (cfg.useRope && ropeIdx >= 0 && !exp.openExit && !exp.channeling && t < 1490 && !flags.night) {
      const emergency = tw.emergency;
      const goalEarly = tw.goalsMet && win >= cfg.minIdx && nextAt - t > 90;
      if ((emergency || goalEarly) && now - (state.expRopeAt || 0) > 4000) {
        state.expRopeAt = now;
        try {
          if (exp.use({ bag: ropeIdx })) {
            state.lastDecision = emergency ? _t("Expedition: Escape Rope (emergency)") : _t("Expedition: Escape Rope (goal met)");
            return { mode: "goto", x: px, z: pz, stopDist: 2, label: _t("Expedition: Escape Rope used") };
          }
        } catch {}
      }
    }

    // 1) Janela aberta e é a hora de sair → ir/ficar no anel até completar a canalização
    if (exp.openExit && win >= target) {
      const ex = exp.openExit;
      const d = Math.hypot(ex.x - px, ex.z - pz);
      const need = Number(exp.channelNeed) || 15;
      return {
        mode: "goto",
        x: ex.x,
        z: ex.z,
        stopDist: d < EXP_RING - 1 ? EXP_RING - 2.2 : 1.2,
        ringHold: { x: ex.x, z: ex.z, r: EXP_RING },
        label: d < EXP_RING
          ? _t("Expedition: holding Pidgeot's ring ({0}/{1}s · {2})", Math.floor(exp.channel || 0), need, reason)
          : _t("Expedition: running to extraction ({0}m · closes in {1}s · {2})", Math.round(d), Math.ceil(exp.openLeft || 0), reason)
      };
    }

    if (urgentOnly) {
      // Voo escolhido muito perto também é urgente
      let nw = null;
      try {
        nw = exp.nextWindow?.() || null;
      } catch {}
      if (!(nw?.exit && win >= target && nw.at - t <= Math.hypot(nw.exit.x - px, nw.exit.z - pz) / 6 + 12)) return null;
    }

    // 2) Próximo voo é o escolhido e está chegando → posicionar-se perto da saída
    let next = null;
    try {
      next = exp.nextWindow?.() || null;
    } catch {}
    if (next?.exit && win >= target) {
      const d = Math.hypot(next.exit.x - px, next.exit.z - pz);
      const travel = d / 6 + 12; // ~6 m/s + folga
      if (next.at - t <= travel) {
        return {
          mode: "goto",
          x: next.exit.x,
          z: next.exit.z,
          stopDist: EXP_RING + 2,
          label: _t("Expedition: going to wait for Pidgeot ({0}m · flight in {1}s · {2})", Math.round(d), Math.max(0, Math.ceil(next.at - t)), reason)
        };
      }
    }

    // 3) Mochila: equipar melhorias e manter o mais valioso no bolso seguro
    const inv = expManageInventory(exp, now);
    if (inv) state.lastDecision = inv;

    // 4) Botim no chão (com troca do pior item quando a mochila está cheia)
    const loot = expBestGroundLoot(exp, px, pz);
    if (loot) {
      if (loot.d < 1.8 && now - (state.expPickAt || 0) > 350) {
        state.expPickAt = now;
        try {
          if (loot.swapIdx >= 0) {
            const old = exp.bag[loot.swapIdx];
            if (old?.ref) (state.expDiscarded ||= new Set()).add(old.ref);
            exp.drop({ bag: loot.swapIdx });
          }
          if (exp.pickUp(loot.g)) {
            state.lastDecision = loot.swapIdx >= 0
              ? _t("Expedition: swapped a weak item for {0} (value {1})", loot.g.inv.it.b, Math.round(loot.v))
              : _t("Expedition: picked up {0} (value {1})", loot.g.inv.it.b, Math.round(loot.v));
          }
        } catch {}
      }
      return {
        mode: "goto",
        x: loot.g.x,
        z: loot.g.z,
        stopDist: 0.9,
        label: _t("Expedition: {0} ({1}m · value {2})", loot.up ? "gear upgrade" : loot.swapIdx >= 0 ? "swapping for better loot" : "collecting loot", Math.round(loot.d), Math.round(loot.v))
      };
    }

    // Não arrisca começar loot longe quando a janela escolhida está perto
    const timeToTarget = expWindowAt(exp, target) - t;
    const strong = hpPct >= 70;

    // 5) Câmara Antiga: guardião (Dominante) → derrotar → abrir
    if (strong && timeToTarget > 60) {
      for (const v of exp.vaults || []) {
        if (v.used) continue;
        const d = Math.hypot(v.x - px, v.z - pz);
        if (d > (flags.vault ? 140 : 80)) continue;
        if (v.data?.guard === 1) {
          return { mode: "orbit", x: v.x + 6, z: v.z + 6, orbitR: 5, label: _t("Expedition: defeating the Chamber guardian ({0}m)", Math.round(d)) };
        }
        return {
          mode: "interact",
          item: v,
          x: v.x,
          z: v.z,
          stopDist: 1.4,
          label: v.data?.opening
            ? _t("Expedition: opening the Ancient Chamber…")
            : _t("Expedition: {0} Ancient Chamber ({1}m)", v.data?.guard === 0 ? "waking the guardian of the" : "opening the", Math.round(d))
        };
      }
    }

    // 6) Dominantes/Invocadores soltam vários itens: caça os próximos quando forte
    if (cfg.hunt && strong && timeToTarget > 45 && run.minibosses?.list?.length) {
      const en = run.enemies;
      let bi = -1;
      let bd = 55;
      for (const m of run.minibosses.list) {
        const i = m?.i;
        if (!Number.isInteger(i) || !en?.alive?.[i]) continue;
        const d = Math.hypot(en.x[i] - px, en.z[i] - pz);
        if (d < bd) {
          bd = d;
          bi = i;
        }
      }
      if (bi >= 0) {
        return { mode: "orbit", x: en.x[bi], z: en.z[bi], orbitR: 5.5, label: _t("Expedition: hunting a Dominant/Summoner ({0}m · drops several items)", Math.round(bd)) };
      }
    }

    // 7) Caixas Rocket: perigo maior = botim melhor (quando forte); fraco fica no perigo baixo
    if (timeToTarget > 25) {
      let best = null;
      let bestScore = -Infinity;
      for (const c of exp.crates || []) {
        if (c.used) continue;
        const d = Math.hypot(c.x - px, c.z - pz);
        if (d > 95) continue;
        const tier = Number(c.data?.tier) || 1;
        const wantDeep = flags.deep || flags.value || !tw.goalsMet;
        const tierW = strong ? tier * (wantDeep ? 32 : 14) : -tier * 15;
        const sc = 200 + tierW - d * 1.6;
        if (sc > bestScore) {
          bestScore = sc;
          best = c;
        }
      }
      if (best) {
        const d = Math.hypot(best.x - px, best.z - pz);
        return {
          mode: "interact",
          item: best,
          x: best.x,
          z: best.z,
          stopDist: 1.1,
          label: best.data?.opening
            ? _t("Expedition: opening a Rocket crate (danger {0})…", best.data?.tier || 1)
            : _t("Expedition: Rocket crate danger {0} ({1}m · {2})", best.data?.tier || 1, Math.round(d), reason)
        };
      }
    }
    return null;
  }


  // ============================================================================
  // GRIETAS (run.rifts) — Clássico e Mutação, fora de coop
  // ----------------------------------------------------------------------------
  // Bundle: rifts.use() gasta 1 Incenso e abre uma fenda à frente (fecha em ~30 s);
  // rifts.enter() perto dela leva a uma arena: N ondas (callWaveNow() chama a próxima),
  // depois o Alfa (inside.alpha.i) com "ondas da grieta" que se esquivam pulando.
  // Vencer: Super Balls + Relíquia; portal {rift} leva de volta. O relógio da zona para lá dentro.
  // ============================================================================
  function shouldOpenRift(run, hpPct, cs) {
    const rf = run.rifts;
    if (!rf || !rf.enabled || rf.inside || rf.entrance || rf.busy) return false;
    if ((run.incense || 0) <= 0) return false;
    let block = "x";
    try {
      block = rf.useBlock();
    } catch {}
    if (block !== null) return false;
    const wants = getRunAction()?.wants || [];
    const wanted = wants.includes("rifts");
    const policy = state.config.league?.riftPolicy || "smart"; // off | smart | always
    if (policy === "off" && !wanted) return false;
    const mc = getModeContext(run);
    if (mc.danger >= 1.6 && !wanted) return false;
    if (hpPct < 70) return false;
    if (run.stageCleared) return false;
    // "smart": usa quando um encargo pede, ou quando o Incenso está no máximo (3) para não desperdiçar
    return wanted || policy === "always" || (run.incense || 0) >= 3;
  }

  function riftObjective(run, px, pz, hpPct, now) {
    const rf = run.rifts;
    if (!rf) return null;
    const inside = rf.inside;
    const cs = getEffectiveCs(run);

    if (!inside) {
      // Fenda aberta: ir até ela e entrar
      const m = rf.entrance ? (rf.marker || { x: rf.entrance.x, z: rf.entrance.z }) : null;
      if (m) {
        const d = Math.hypot(m.x - px, m.z - pz);
        let near = false;
        try {
          near = rf.nearEntrance();
        } catch {}
        if (near && now - (state.riftEnterAt || 0) > 800) {
          state.riftEnterAt = now;
          try {
            rf.enter();
            state.lastDecision = _t("Rift: entering");
          } catch {}
        }
        return { mode: "goto", x: m.x, z: m.z, stopDist: 0.8, label: _t("Rift open: entering ({0}m)", Math.round(d)) };
      }
      if (shouldOpenRift(run, hpPct, cs) && now - (state.riftUseAt || 0) > 3000) {
        state.riftUseAt = now;
        try {
          rf.use();
          state.lastDecision = _t("Rift opened with Incense ({0} left)", run.incense);
        } catch {}
      }
      return null;
    }

    // Dentro da Grieta
    const en = run.enemies;
    if (Array.isArray(inside.pulses) && inside.pulses.length && now - state.lastJumpAt > 650) {
      state.lastJumpAt = now;
      tapKey(run, "Space", 110);
    }
    if (inside.phase === "waves") {
      let canCall = false;
      try {
        canCall = rf.canCallWave();
      } catch {}
      if (canCall && hpPct > 65 && (inside.alive ?? 99) <= 3 && now - (state.riftCallAt || 0) > 1500) {
        state.riftCallAt = now;
        try {
          rf.callWaveNow();
          state.lastDecision = _t("Rift: calling wave {0}/{1}", (inside.wave || 0) + 1, inside.waves);
        } catch {}
      }
      return null; // luta normal (inimigos vêm até o jogador)
    }
    if (inside.phase === "alpha-in" && inside.at) {
      return { mode: "orbit", x: inside.at.x, z: inside.at.z, orbitR: 8, label: _t("Rift: the Alpha is coming") };
    }
    if (inside.phase === "alpha") {
      const i = inside.alpha?.i;
      if (Number.isInteger(i) && en?.alive?.[i]) {
        const pct = Math.round((en.hp[i] / Math.max(1, en.maxHp[i])) * 100);
        return {
          mode: "orbit",
          x: en.x[i],
          z: en.z[i],
          orbitR: hpPct < 50 ? 7.5 : 5.5,
          label: _t("Rift: fighting the Alpha ({0}% · {1}s)", pct, Math.ceil(inside.alphaLeft || 0))
        };
      }
      return null;
    }
    if (inside.phase === "won") {
      const list = run.interactables?.list || [];
      const ball = list.find((it) => !it.used && (it.kind === "freechest" || (it.kind === "chest" && it.data?.gift)));
      if (ball) {
        return {
          mode: "interact",
          item: ball,
          x: ball.x,
          z: ball.z,
          stopDist: Math.max(1.2, (ball.r || 2.2) * 0.7),
          label: _t("Rift cleared: opening the Super Ball")
        };
      }
      const portal = list.find((it) => it.kind === "portal" && !it.used && it.data?.rift != null);
      if (portal) {
        return {
          mode: "interact",
          item: portal,
          x: portal.x,
          z: portal.z,
          stopDist: Math.max(1.4, (portal.r || 3.4) * 0.6),
          label: _t("Rift cleared: going back through the portal")
        };
      }
    }
    return null;
  }

  // ============================================================================
  // EXPEDIÇÃO — PC DE BILL (antes de sair): equipa o melhor item de cada espaço, faz seguro
  // do equipamento e leva poções. Itens: { id, b (base), lv, r (raridade 0–4), sh, d (durab.) }.
  // Bundle: valor ≈ [5,13,34,95,340][r] × (0.7 + lv/30) × (shiny ? 3 : 1) × durabilidade;
  // seguro = max(4, 30% do valor). Ações via meta.expAct({ a: "equip" | "insure" | "pack" ... }).
  // ============================================================================
  const EXP_GEAR = {"choice-band":["held","physical"],"choice-specs":["held","special"],"quick-claw":["held","attackSpeed"],"scope-lens":["held","critChance"],"wide-lens":["held","area"],"life-orb":["held","damage"],"muscle-band":["held","damage"],"razor-claw":["held","critDamage"],"zoom-lens":["held","eliteDamage"],"expert-belt":["held","superEffective"],"kings-rock":["held","statusChance"],"metronome":["held","duration"],"loaded-dice":["held","critChance"],"razor-fang":["held","physical"],"focus-band":["band","maxHp"],"assault-vest":["band","armor"],"rocky-helmet":["band","thorns"],"leftovers":["band","regen"],"shell-bell":["band","lifesteal"],"bright-powder":["band","evasion"],"metal-powder":["band","shieldMax"],"eviolite":["band","armor"],"protector":["band","armor"],"big-root":["band","healing"],"light-clay":["band","shieldMax"],"amulet-coin":["charm","gold"],"lucky-egg":["charm","xpGain"],"soothe-bell":["charm","healing"],"smoke-ball":["charm","moveSpeed"],"dowsing-machine":["charm","find"],"exp-share":["charm","pickupRange"],"silph-scope":["charm","scav"],"choice-scarf":["charm","moveSpeed"],"poke-radar":["charm","find"],"coin-case":["charm","gold"],"leg-moltres":["held","special"],"leg-zapdos":["charm","attackSpeed"],"leg-articuno":["band","armor"],"leg-mew":["charm","luck"],"leg-gyarados":["held","damage"],"leg-lapras":["band","maxHp"],"leg-kabutops":["held","critDamage"],"leg-chansey":["charm","healing"],"leg-rhydon":["band","armor"],"leg-snorlax":["band","maxHp"],"leg-alakazam":["held","special"],"leg-ditto":["gem","damage"],"leg-arcanine":["charm","moveSpeed"],"leg-cloyster":["band","armor"],"leg-aerodactyl":["held","eliteDamage"],"leg-gengar":["held","statusDamage"]};
  const EXP_SLOTS = ["held", "band", "charm", "gem"];
  const EXP_RARITY_VALUE = [5, 13, 34, 95, 340];
  const EXP_POTIONS = ["potion", "super-potion", "max-potion"];

  function expItemValue(it, full = false) {
    if (!it) return 0;
    const base = EXP_RARITY_VALUE[it.r] ?? 5;
    const dur = full ? 1 : 0.5 + 0.5 * ((it.d ?? 100) / 100);
    return base * (0.7 + (it.lv || 1) / 30) * (it.sh ? 3 : 1) * dur;
  }

  function expGearScore(it, dmgClass) {
    const g = EXP_GEAR[it?.b];
    if (!g) return -1;
    let sc = expItemValue(it);
    const stat = g[1];
    if ((stat === "physical" && dmgClass === "special") || (stat === "special" && dmgClass === "physical")) sc *= 0.35;
    if (["damage", "attackSpeed", "critChance", "maxHp", "armor", "lifesteal", "regen"].includes(stat)) sc *= 1.15;
    if (["gold", "xpGain", "find", "scav", "pickupRange"].includes(stat)) sc *= 0.8;
    return sc;
  }

  async function prepareExpedition(app, action) {
    const lg = state.config.league || {};
    const meta = app.meta;
    if (lg.expAutoGear === false || typeof meta?.expAct !== "function") return null;
    const exp0 = meta.profile?.exp;
    if (!exp0) return null;
    const log = (t) => state.leagueRunner.events.push({ at: Date.now(), text: t });
    const act = async (payload) => {
      try {
        await humanPause();
        await meta.expAct(payload);
        return true;
      } catch {
        return false;
      }
    };
    let sp = null;
    try {
      sp = state.dex?.get?.(action.species);
    } catch {}
    const dmgClass = (sp?.stats?.spa || 0) > (sp?.stats?.atk || 0) ? "special" : "physical";

    // 1) PC desbordado: guarda no depósito o que couber (vender só se o usuário permitir)
    for (const it of [...(meta.profile.exp.over || [])]) {
      if (!(await act({ a: "store", id: it.id })) && lg.expSellOverflow === true) {
        if (await act({ a: "sell", ids: [it.id] })) log(_t("💰 Sold PC overflow: {0}", it.b));
      }
    }

    // 2) Melhor equipamento por espaço (depósito + mochila + equipado)
    for (const slot of EXP_SLOTS) {
      const e = meta.profile.exp;
      const cur = e.gear?.[slot] || null;
      const pool = [...(e.stash || []), ...(e.bag || [])].filter((it) => it && EXP_GEAR[it.b]?.[0] === slot && (it.d ?? 100) > 0);
      let best = cur;
      let bestSc = cur ? expGearScore(cur, dmgClass) : -1;
      for (const it of pool) {
        const sc = expGearScore(it, dmgClass);
        if (sc > bestSc * 1.05) {
          best = it;
          bestSc = sc;
        }
      }
      if (best && best !== cur && (await act({ a: "equip", id: best.id }))) log(_t("🎒 Equipped {0} ({1})", best.b, slot));
    }

    // 3) Seguro do equipamento (do mais valioso ao menos), guardando 25% das fichas.
    //    O custo NÃO é calculado aqui: o servidor cobra o valor atual e o gasto real é medido
    //    pela variação de fichas; para quando o saldo chega na reserva.
    if (lg.expInsure !== false) {
      const e0 = meta.profile.exp;
      const equipped = EXP_SLOTS.map((sl) => e0.gear?.[sl]).filter(Boolean).sort((a, b) => expItemValue(b) - expItemValue(a));
      const reserve = Math.floor((Number(e0.coins) || 0) * 0.25);
      for (const it of equipped) {
        const e = meta.profile.exp;
        if ((e.ins || []).includes(it.id)) continue;
        const before = Number(e.coins) || 0;
        if (before <= reserve) break;
        if (await act({ a: "insure", id: it.id })) {
          const after = Number(meta.profile.exp?.coins) || 0;
          const paid = before - after;
          log(_t("🛡 Insured {0}{1}", it.b, paid > 0 ? ` (${paid} tokens)` : ""));
          if (after < reserve) break; // passou da reserva com este: não segura mais nada
        }
      }
    }

    // 4) Poções: leva até 2 na mochila (deixa o resto do espaço para o botim)
    {
      const e = meta.profile.exp;
      let have = (e.bag || []).filter((it) => it && EXP_POTIONS.includes(it.b)).length;
      for (const it of (e.stash || []).filter((x) => x && EXP_POTIONS.includes(x.b))) {
        if (have >= 2) break;
        if (await act({ a: "pack", id: it.id })) have++;
      }
    }

    // 5) Sem equipamento e sem fichas: pede a ajuda grátis do dia
    {
      const e = meta.profile.exp;
      const hasGear = EXP_SLOTS.some((sl) => e.gear?.[sl]);
      if (!hasGear && (Number(e.coins) || 0) < 60 && !e.raid) {
        if (await act({ a: "aid" })) log(_t("🤝 Claimed the free Expedition aid"));
      }
    }
    return (meta.profile.exp.over || []).length ? _t("Bill's PC overflowing: free up space before leaving.") : null;
  }

  // Depois de abrir a Máquina sem par pronto, não volta nela por 120s de zona
  function markBillUnavailable(run) {
    state.billCooldown = { stage: run?.stage, until: (run?.stageTime || 0) + 120 };
  }

  function isBillOnCooldown(run) {
    const c = state.billCooldown;
    return Boolean(c && c.stage === run?.stage && (run?.stageTime || 0) < c.until);
  }

  // ============================================================================
  // 4. SIMULAÇÃO NATIVA DE INPUTS E NAVEGAÇÃO 3D (MODO CLÁSSICO)
  // ============================================================================
  function tapKey(run, code, holdMs = 95) {
    if (!run?.input) return;
    try {
      // Ul.touchKey é o método nativo usado pelos controles virtuais/gamepad do PokéBonk
      if (typeof run.input.touchKey === "function") {
        run.input.touchKey(code, true);
      } else {
        run.input.pressed?.add?.(code);
        run.input.keys?.add?.(code);
      }
      state.pendingKeyReleases.push({
        code,
        releaseAt: performance.now() + holdMs
      });
    } catch {}
  }

  function flushKeyReleases(run, now) {
    if (!state.pendingKeyReleases.length) return;
    const remaining = [];
    for (const item of state.pendingKeyReleases) {
      if (now >= item.releaseAt) {
        try {
          if (typeof run?.input?.touchKey === "function") {
            run.input.touchKey(item.code, false);
          } else {
            run?.input?.keys?.delete?.(item.code);
          }
        } catch {}
      } else {
        remaining.push(item);
      }
    }
    state.pendingKeyReleases = remaining;
  }

  function isUserPressingMovementKeys(run) {
    const raw = run?.input?.raw;
    if (!raw || typeof raw.has !== "function") return false;
    // Checa `input.raw` (apenas teclado físico real do usuário, sem confundir com touchKey!)
    return (
      raw.has("KeyW") ||
      raw.has("KeyA") ||
      raw.has("KeyS") ||
      raw.has("KeyD") ||
      raw.has("ArrowUp") ||
      raw.has("ArrowLeft") ||
      raw.has("ArrowDown") ||
      raw.has("ArrowRight")
    );
  }

  function resetStick(run) {
    if (run?.input && state.steeringActive) {
      run.input.stickX = 0;
      run.input.stickY = 0;
      state.steeringActive = false;
    }
  }

  function setWorldMoveDirection(run, wx, wz, magnitude = 1) {
    if (!run?.input) return;
    const len = Math.hypot(wx, wz);
    if (len < 1e-4 || magnitude <= 0) {
      run.input.stickX = 0;
      run.input.stickY = 0;
      return;
    }
    const nx = wx / len;
    const nz = wz / len;
    const u = run.camYaw || 0;
    const mag = Math.max(0, Math.min(1, magnitude));

    // Inversa exata de Player.update:
    // worldX = -sin(u)*stickY + cos(u)*stickX
    // worldZ = -cos(u)*stickY - sin(u)*stickX
    const stickY = (-nx * Math.sin(u) - nz * Math.cos(u)) * mag;
    const stickX = (nx * Math.cos(u) - nz * Math.sin(u)) * mag;

    run.input.stickX = Math.max(-1, Math.min(1, stickX));
    run.input.stickY = Math.max(-1, Math.min(1, stickY));
    state.steeringActive = true;
  }

  // ============================================================================
  // CONTEXTO DE MODO: Mutação do dia / Sobrevivência / Expedição
  // ----------------------------------------------------------------------------
  // Mutações (bundle): daynight (noite: inimigos +40% dano, +20% vel.), pokerus (abates
  // contagiam e fortalecem), metronome (ataques trocam a cada 30s), dynamax (gigantes),
  // candy (XP/₽ ×2, escala ×1.6), glass (dano ×2, PS ×0.25).
  // Sobrevivência: noite, apocalipse, cerco; Expedição: noite vermelha e colapso.
  // ============================================================================
  function getModeContext(run) {
    const mut = run?.mutation?.def || null;
    const endless = run?.endless || null;
    const exp = run?.expedition || null;
    let danger = 1;
    const notes = [];
    if (mut) {
      if ((mut.hp ?? 1) < 1) {
        danger += 0.9;
        notes.push(_t("Crystal: only 25% HP"));
      }
      if (mut.night && run.mutation.night) {
        danger += 0.5;
        notes.push(_t("Night: enemies +40% damage"));
      }
      if ((mut.enemy?.dmg ?? 1) > 1) danger += 0.2;
      if (mut.virus) notes.push(_t("Pokérus: kills strengthen neighbors"));
      if (mut.swap) notes.push(_t("Metronome: moves swap every 30s"));
      if ((mut.scaling ?? 1) > 1) notes.push(_t("Enemies scale faster"));
    }
    if (endless) {
      if (endless.night) {
        danger += 0.4;
        notes.push(_t("Night in Survival"));
      }
      if (endless.apocalypse) {
        danger += 0.9;
        notes.push(_t("Apocalypse"));
      }
    }
    if (exp) {
      if (exp.night) {
        danger += 0.5;
        notes.push(_t("Red Night"));
      }
      if (exp.apocalypse) {
        danger += 1;
        notes.push(_t("Valley collapsing"));
      }
    }
    const ri = run?.rifts?.inside;
    if (ri) {
      const ph = ({ waves: _t("wave {0}/{1}", ri.wave || 0, ri.waves || "?"), "alpha-in": _t("Alpha coming"), alpha: _t("Alpha"), won: _t("cleared"), failed: _t("failed") })[ri.phase] || ri.phase;
      notes.push(_t("Inside the Rift: {0}", ph));
    } else if ((run?.incense || 0) > 0 && run?.rifts?.enabled) {
      notes.push(_t("Incense: {0}/3", run.incense));
    }
    const heldCages = run ? countHeldCages(run) : 0;
    if (heldCages > 0 && !cageReleaseOpen(run, state.config.classicStrategy || {})) {
      notes.push(_t("Saved cages: {0} (opened at map end)", heldCages));
    }
    let zoneMul = 1;
    if ((mut?.scaling ?? 1) > 1) zoneMul *= 1 / Math.sqrt(mut.scaling);
    if (mut?.virus) zoneMul *= 0.85;
    return {
      mode: exp ? "expedition" : endless ? "endless" : mut ? "mutation" : "standard",
      mutationId: mut?.id || null,
      mutationName: mut?.name || null,
      night: Boolean((mut?.night && run.mutation.night) || endless?.night || exp?.night),
      metronome: Boolean(mut?.swap),
      danger,
      cautious: danger >= 1.4,
      zoneMul,
      notes
    };
  }

  // Estratégia efetiva = configuração do usuário ajustada ao modo/perigo atual
  function getEffectiveCs(run) {
    const base = state.config.classicStrategy;
    const mc = getModeContext(run);
    if (mc.mode === "standard" && !mc.cautious) return base;
    const cs = { ...base };
    if (mc.cautious) {
      cs.healHpPct = Math.min(85, (base.healHpPct ?? 65) + 15);
      cs.minHpPctForBoss = Math.min(95, (base.minHpPctForBoss ?? 75) + 10);
      cs.bossOrbitRadius = (base.bossOrbitRadius ?? 6.2) + 1.5;
      cs.useChallengeAltars = false;
      cs.rhydonRoars = 0;
      cs.acceptGengarGreed = false;
    }
    if (mc.zoneMul < 1) cs.maxZoneSeconds = Math.round((base.maxZoneSeconds ?? 480) * mc.zoneMul);
    if (mc.metronome) cs.forgetOffPlanAtHypno = false; // os ataques mudam sozinhos
    // Encargos/objetivos da partida podem pedir eventos específicos
    const wants = getRunAction()?.wants || [];
    if (wants.includes("challenge") && mc.danger < 1.8) cs.useChallengeAltars = true;
    return cs;
  }

  function getMinLevelForStage(stage) {
    const cs = state.config.classicStrategy;
    if (stage <= 1) return cs.minLevelZone1 ?? 16;
    if (stage === 2) return cs.minLevelZone2 ?? 28;
    return cs.minLevelZone3 ?? 40;
  }

  // Altar selado: o jogo marca `data.sealed = true` e o tempo de despertar NÃO fica no item —
  // vem da tabela de níveis do altar (bundle: tier 3 / Altar Dourado = 90s de zona, demais 0).
  // O próprio jogo limpa `data.sealed` quando ele desperta.
  const ALTAR_SEAL_BY_TIER = { 0: 0, 1: 0, 2: 0, 3: 90, 4: 0 };
  function getAltarSealTime(it) {
    const t = it?.data?.tier ?? 0;
    return ALTAR_SEAL_BY_TIER[t] ?? 90;
  }
  function isAltarSealed(it) {
    return Boolean(it?.data?.sealed);
  }

  // Resumo do poder de fogo atual (mesma régua usada na prontidão p/ o Guardião)
  function getBuildPower(run) {
    const moves = (run.player?.moves || []).filter(Boolean);
    const isFused = (m) => Boolean(m.def?.fusion || m.link);
    return {
      fusedCount: moves.filter(isFused).length,
      maxMoveLv: moves.reduce((mx, m) => Math.max(mx, isFused(m) ? 8 : (m.level || 1)), 0),
      powerSum: moves.reduce((s, m) => s + (isFused(m) ? 8 + (m.level || 1) : (m.level || 1)), 0)
    };
  }

  // Eventos opcionais de risco/recompensa só quando a build está claramente à frente da zona.
  //  • Altar de Desafio: invoca 8+3×Zona inimigos (alguns élites) a 8–11m; vencer = Super Ball + Incenso
  //  • Grito de Rhydon: cada grito dá +30% PS e escolta ao Guardião, e +1 Super Ball na morte dele (máx. 3)
  //  • Altar de Gengar: +20% dificuldade e +25% XP/₽ pelo RESTO da run (acumula)
  function getRiskWindow(run, hpPct, now) {
    const cs = getEffectiveCs(run);
    const stage = run.stage || 1;
    const stageTime = run.stageTime || 0;
    const maxSec = cs.maxZoneSeconds ?? 480;
    const lv = run.player?.level || 1;
    const minLv = getMinLevelForStage(stage);
    const pw = getBuildPower(run);
    const calm =
      !run.sanctuary &&
      stage <= 3 &&
      !run.coop &&
      !(run.boss?.alive) &&
      !run.director?.finalSwarm &&
      !run.events?.active &&
      !run.mewtwo?.active;
    const movesOk = pw.fusedCount >= 1 || pw.maxMoveLv >= (stage <= 1 ? 5 : 7);
    return {
      stage,
      stageTime,
      maxSec,
      lv,
      minLv,
      pw,
      calm,
      movesOk,
      challengeOk:
        calm && movesOk && hpPct >= 75 && stageTime < maxSec - 60 && lv >= minLv - 6,
      greedOk:
        calm &&
        hpPct >= 80 &&
        (run.greed || 0) === 0 &&
        stageTime < maxSec - 120 &&
        lv >= minLv - 4 &&
        (pw.fusedCount >= 1 || pw.maxMoveLv >= 6)
    };
  }

  function evaluateBossReadiness(run, planStatus, list, chestCost, hpPct, now) {
    const cs = getEffectiveCs(run);
    const player = run.player;
    const stage = run.stage || 1;
    const stageTime = run.stageTime || 0;
    const minLv = getMinLevelForStage(stage);
    // Metas da partida manual: +45 s de prazo enquanto a cota da zona não foi batida.
    // Com "Ignorar Enxame Final", não há prazo: fica na zona até bater a cota.
    const manualPending = manualZonePending(run);
    // Temporada 4: o Colapso (dano contínuo) começa no minuto 8 do Enxame (zonas 1–2) / 10
    // (zona 3). Quando ele começa, não dá mais para segurar: vai ao Guardião.
    let collapsing = false;
    try { collapsing = typeof run.collapseHp === "function" && run.collapseHp() > 0; } catch {}
    const ignoreSwarm = manualPending.length > 0 && activeManualAction()?.ignoreSwarm === true && !collapsing;
    const maxSec = ignoreSwarm ? Infinity : (cs.maxZoneSeconds ?? 480) + (manualPending.length ? 45 : 0);

    // 1. Prazo de Segurança da Zona (padrão 480s = 08:00 de 10:00, 2 min antes do Enxame Final!)
    const deadlineReached = stageTime >= maxSec;
    const urgentDeadline = stageTime >= Math.max(maxSec + 45, 535);

    const hasAvailableBerry = list.some(
      (it) => !it.used && it.kind === "berry" && !isTargetQuarantined(getTargetKeyForItem(it), now)
    );

    if (urgentDeadline) {
      const criticalHp = hpPct < 40 && hasAvailableBerry;
      return {
        ready: !criticalHp,
        reason: _t("Zone deadline is critical!"),
        pendingSummary: criticalHp ? _t("Healing for the Guardian (HP {0}%)", Math.round(hpPct)) : ""
      };
    }

    if (deadlineReached) {
      const deadlineHpOk = hpPct >= 55 || !hasAvailableBerry;
      return {
        ready: deadlineHpOk,
        reason: _t("Safe time limit reached"),
        pendingSummary: deadlineHpOk ? "" : _t("Healing before the Guardian (HP {0}%)", Math.round(hpPct))
      };
    }

    // 2. Antes dos 8 min: EXIGE PRONTIDÃO COMPLETA (TODOS os critérios em conjunto via AND!)
    const pending = [];

    // Critério A: Nível mínimo da Zona (Z1: Nv.16 | Z2: Nv.28 Croconaw | Z3: Nv.40 Feraligatr)
    const lvReady = player.level >= minLv;
    if (!lvReady) {
      pending.push(_t("Lv.{0}/{1}", player.level, minLv));
    }

    // Critério B: Todos os Altares Unown da Zona conquistados (incluindo Altar Dourado que abre em 1:30)
    let altarsPending = 0;
    if (cs.requireAltarsCleared !== false) {
      for (const it of list) {
        if (it.used || it.kind !== "altar") continue;
        if (isTargetQuarantined(getTargetKeyForItem(it), now)) continue;
        const isSealed = isAltarSealed(it, stageTime);
        const unsealsSoon = isSealed && getAltarSealTime(it) <= Math.max(stageTime + 75, 95);
        if (!isSealed || unsealsSoon) {
          altarsPending++;
        }
      }
      if (altarsPending > 0) {
        pending.push(altarsPending > 1 ? _t("{0} Altars", altarsPending) : _t("1 Altar"));
      }
    }

    // Critério C: Poder de fogo dos ataques equipados (evita puxar chefe com skills Nv.1–3!)
    const moves = (player.moves || []).filter(Boolean);
    const fusedCount = moves.filter((m) => Boolean(m.def?.fusion || m.link)).length;
    const maxMoveLv = moves.reduce(
      (mx, m) => Math.max(mx, m.def?.fusion || m.link ? 8 : (m.level || 1)),
      0
    );
    const powerSum = moves.reduce(
      (sum, m) => sum + (m.def?.fusion || m.link ? 8 + (m.level || 1) : (m.level || 1)),
      0
    );
    const slotsFilled = planStatus.emptySlots === 0 || fusedCount >= 1;

    let movesReady = false;
    const targetPowerSum = stage <= 1 ? 11 : stage === 2 ? 16 : 20;
    if (stage <= 1) {
      movesReady = slotsFilled && (fusedCount >= 1 || (maxMoveLv >= 5 && powerSum >= targetPowerSum));
    } else if (stage === 2) {
      movesReady = fusedCount >= 1 || (slotsFilled && maxMoveLv >= 7 && powerSum >= targetPowerSum);
    } else {
      movesReady = (fusedCount >= 1 && powerSum >= targetPowerSum) || (maxMoveLv >= 8 && powerSum >= 21);
    }
    if (!movesReady) {
      pending.push(_t("Move levels {0}/{1}", powerSum, targetPowerSum));
    }

    // Critério D: Recursos gratuitos (Super Balls, Snorlax, Ninhos) e Ouro p/ Baús gastos antes da luta
    let freeBonusLeft = 0;
    let paidChestsLeft = 0;
    for (const it of list) {
      if (it.used) continue;
      if (isTargetQuarantined(getTargetKeyForItem(it), now)) continue;
      if (
        it.kind === "freechest" ||
        (it.kind === "chest" && it.data?.gift) ||
        it.kind === "snorlax" ||
        it.kind === "nest"
      ) {
        freeBonusLeft++;
      } else if (it.kind === "chest" && !it.data?.gift) {
        paidChestsLeft++;
      }
    }
    const canBuyChestNow = cs.buyChests !== false && paidChestsLeft > 0 && run.gold >= chestCost;
    if (freeBonusLeft > 0) {
      pending.push(_t("{0} Bonus", freeBonusLeft));
    } else if (canBuyChestNow) {
      pending.push(_t("Buy Chest"));
    }

    // Critério E: Ultimate (R) carregada para abrir a luta com explosão + invulnerabilidade
    const ultCharge = run.ult?.ready ? 1 : (run.ult?.charge || 0);
    const ultReady = cs.requireUltForBoss === false || Boolean(run.ult?.ready || ultCharge >= 0.92);
    if (!ultReady) {
      pending.push(_t("Ultimate {0}%", Math.round(ultCharge * 100)));
    }

    // Critério F: Vida cheia/segura para iniciar o Guardião
    const minBossHp = cs.minHpPctForBoss ?? 75;
    const hpSafe = hpPct >= minBossHp || !hasAvailableBerry;
    if (!hpSafe) {
      pending.push(`HP ${Math.round(hpPct)}%/${minBossHp}%`);
    }

    // Critério G (Mutação Dia e Noite): não desperta o Guardião de noite (+40% dano inimigo)
    const mc = getModeContext(run);
    if (mc.mode === "mutation" && run.mutation?.def?.night && run.mutation.night) {
      const left = Math.ceil(run.mutation.swapLeft ?? 0);
      pending.push(_t("Waiting for dawn ({0}s)", left));
    }

    // Critério H: metas da partida manual (cota da zona)
    pending.unshift(...manualPending);

    return {
      ready: pending.length === 0,
      full: pending.length === 0,
      reason: _t("Build ready for the Guardian!"),
      pendingSummary: pending.slice(0, 3).join(" · ")
    };
  }

  // ============================================================================
  // ALFAS DE APOIO (run.allies) — mecânica real do PokéBonk:
  //  • Alfa chega a 0 HP → allies.intercept(i): state="down", down=i, downT=8s
  //  • allies.canThrow(): state==="down" && distância < 9m → allies.throwBall()
  //    chance = 0.45 + captureRate/255*0.35 + 0.2*tentativas (+0.15 se paralisado/dormindo/congelado)
  //  • Falhou → breakFree(): volta com 30% HP, precisa debilitar de novo (próxima é mais fácil)
  //  • Não capturou em 8s (ou G = allies.dismiss()) → faint(): solta prêmio (Baú grátis + Doce Raro)
  //  • Capturou → join() se team.length < cap; senão ui.showParty(run, novo, cb(idx | -1))
  //  • Apoio pelo 1º tipo (ex.: Normal +10% ₽, Dragão +5% dano); Vínculo sobe com abates
  //    (25/75/150/300/500) = +10% dano/apoio cada, e evolui nos Vínculos 2 e 4.
  // ============================================================================
  const DEFAULT_ALLY_SUPPORT_WEIGHTS = {
    dragon: 10, // +5% dano
    electric: 9, // +5% vel. ataque
    dark: 8.5, // +4% crítico
    fighting: 7.5, // +10% dano a élites/guardiões
    water: 7, // +15% cura (sinergia c/ Max Potion)
    psychic: 6.5, // +8% XP
    grass: 6, // +0.5 regen
    ground: 5.5, // +4 armadura
    rock: 5, // +15 PS
    steel: 5, // +8% área
    normal: 4.5, // +10% ₽
    flying: 4.5, // +5% velocidade
    ice: 4, // +10% duração
    ghost: 3.5, // +3% evasão
    fairy: 3, // +8 sorte
    bug: 2.5, // +1 coleta
    fire: 2, // +15% dano de estados
    poison: 1.5 // +12% chance de estados
  };

  function scoreAlly(ally, profile) {
    if (!ally) return -Infinity;
    const weights = { ...DEFAULT_ALLY_SUPPORT_WEIGHTS, ...(profile?.allySupportWeights || {}) };
    const bond = ally.bond || 0;
    const bondMul = 1 + 0.1 * bond;
    const combat = (0.75 + (ally.bst || 300) / 800) * bondMul * 10;
    const support = (weights[ally.types?.[0]] ?? 3) * bondMul;
    // Progresso até o próximo Vínculo (investimento já feito no aliado atual)
    const nextBond = [25, 75, 150, 300, 500][bond];
    const bondProgress = nextBond ? Math.min(1, (ally.kills || 0) / nextBond) * 1.5 : 0;
    return combat + support + bondProgress;
  }

  function buildAllyCandidate(run, enemyIdx) {
    const species = run.enemies?.species?.[enemyIdx];
    if (!species) return null;
    try {
      if (typeof run.allies?.make === "function") {
        const a = run.allies.make(species, 0, 0, 0);
        return { species, name: a.name, types: a.types || [], bst: a.bst || 300, bond: 0, kills: 0 };
      }
    } catch {
      // ignora
    }
    return { species, name: `#${species}`, types: [], bst: 300, bond: 0, kills: 0 };
  }

  function getAllyTeamInfo(run) {
    const allies = run.allies;
    const list = Array.isArray(allies?.list) ? allies.list : [];
    const team = [];
    list.forEach((a, idx) => {
      if (a && !a.shiny) team.push({ a, idx });
    });
    let cap = 3;
    try {
      cap = Number(allies.cap) || team.length;
    } catch {
      cap = team.length;
    }
    return { list, team, cap };
  }

  function decideAlphaCapture(run, profile, enemyIdx) {
    const cs = state.config.classicStrategy;
    if (cs.captureAlphas === false) return { capture: false, reason: _t("Alpha capture off") };
    const candidate = buildAllyCandidate(run, enemyIdx);
    const { team, cap } = getAllyTeamInfo(run);
    if (team.length < cap) {
      return { capture: true, candidate, reason: _t("Team {0}/{1}: free spot", team.length, cap) };
    }
    let worst = null;
    for (const t of team) {
      const s = scoreAlly(t.a, profile);
      if (!worst || s < worst.score) worst = { ...t, score: s };
    }
    const newScore = scoreAlly(candidate, profile);
    if (worst && newScore > worst.score * 1.12) {
      return {
        capture: true,
        candidate,
        reason: _t("Team full: {0} ({1}) > {2} ({3})", candidate?.name, newScore.toFixed(1), worst.a.name, worst.score.toFixed(1))
      };
    }
    return {
      capture: false,
      candidate,
      reason: _t("Team full: {0} doesn't beat {1} → taking the reward", candidate?.name, worst?.a?.name || "allies")
    };
  }

  function selectAlphaAllyObjective(run, profile, px, pz, now) {
    const allies = run.allies;
    const enemies = run.enemies;
    if (!allies || !enemies) return null;

    // Alfa debilitado aguardando Amigo Ball (8s)
    if (allies.state === "down" && allies.down >= 0 && enemies.alive?.[allies.down]) {
      const idx = allies.down;
      const gen = allies.gen;
      if (!state.allyDecision || state.allyDecision.gen !== gen || state.allyDecision.idx !== idx) {
        const dec = decideAlphaCapture(run, profile, idx);
        state.allyDecision = { gen, idx, ...dec };
        state.lastDecision = _t("Alpha: {0}", dec.reason);
      }
      state.allyTrack = { idx, gen, until: now + 20000, capture: state.allyDecision.capture };

      if (!state.allyDecision.capture) {
        // Libera imediatamente (equivalente a G) para soltar Baú grátis + Doce Raro
        if (typeof allies.dismiss === "function" && now - state.lastInteractAt > 300) {
          state.lastInteractAt = now;
          allies.dismiss();
        }
        return null;
      }

      const ax = enemies.x[idx];
      const az = enemies.z[idx];
      const d = Math.hypot(ax - px, az - pz);
      return {
        mode: "ally_capture",
        x: ax,
        z: az,
        dist: d,
        stopDist: 3.0,
        label: _t("Friend Ball on Alpha {0} ({1}m · {2}s)", state.allyDecision.candidate?.name || "", Math.round(d), Math.ceil(allies.downT || 0))
      };
    }

    // Bola em voo: fica perto aguardando o resultado
    if (allies.state === "throwing" && allies.down >= 0 && enemies.alive?.[allies.down]) {
      const ax = enemies.x[allies.down];
      const az = enemies.z[allies.down];
      return { mode: "orbit", x: ax, z: az, orbitR: 3.5, label: _t("Friend Ball thrown... waiting!") };
    }

    // Escapou (breakFree): mesmo índice/gen vivo com 30% HP → debilitar de novo (próxima é mais fácil)
    const tr = state.allyTrack;
    if (tr && allies.state === "idle") {
      if (tr.capture && now < tr.until && enemies.alive?.[tr.idx] && enemies.gen?.[tr.idx] === tr.gen) {
        const ax = enemies.x[tr.idx];
        const az = enemies.z[tr.idx];
        const d = Math.hypot(ax - px, az - pz);
        return {
          mode: "orbit",
          x: ax,
          z: az,
          orbitR: 4.5,
          label: _t("Alpha broke free from the Friend Ball! Weakening it again ({0}m)", Math.round(d))
        };
      }
      state.allyTrack = null;
    }
    return null;
  }

  function solvePartyModal(run, profile, newAlly, cb) {
    const { list, team } = getAllyTeamInfo(run);
    const newScore = scoreAlly(newAlly, profile);
    let worst = null;
    for (const t of team) {
      const s = scoreAlly(t.a, profile);
      if (!worst || s < worst.score) worst = { ...t, score: s };
    }
    if (worst && list[worst.idx] && newScore > worst.score * 1.12) {
      state.lastDecision = _t("Team: released {0} ({1}) for {2} ({3})", worst.a.name, worst.score.toFixed(1), newAlly?.name, newScore.toFixed(1));
      cb(worst.idx);
    } else {
      state.lastDecision = _t("Team: kept allies, released {0}", newAlly?.name || "the new one");
      cb(-1);
    }
  }

  function getTargetKeyForItem(it) {
    if (!it) return null;
    return `${it.kind}:${Math.round(it.x)}:${Math.round(it.z)}`;
  }

  function isTargetQuarantined(key, now) {
    if (!key) return false;
    const until = state.quarantinedTargets.get(key);
    if (!until) return false;
    if (now >= until) {
      state.quarantinedTargets.delete(key);
      return false;
    }
    return true;
  }

  // Pickup kinds (bundle: Fd=[xp, coin, heal, magnet, bomb, repel, candy, chestkey, tm-swords,
  // tm-agility, tm-iron, tm-thunder, tm-payday]). Moedas podem acumular valor (o jogo funde
  // moedas próximas quando há muitas no chão), então o valor pesa no score.
  function scorePickupKind(pk, i, kind) {
    const value = pk.value?.[i] || 1;
    if (kind === 6) return { baseVal: 280, label: _t("Rare Candy") };
    if (kind === 7) return { baseVal: 240, label: _t("Chest Key") };
    if (kind >= 8) return { baseVal: 175, label: _t("Temporary TM") };
    if (kind === 3 && (pk.count || 0) >= 20) return { baseVal: 210, label: _t("XP Magnet") };
    if (kind === 4) return { baseVal: 150, label: _t("Voltorb (Bomb)") };
    if (kind === 5) return { baseVal: 120, label: _t("Repel") };
    if (kind === 1) return { baseVal: Math.min(130, 12 + value * 1.4), label: _t("Pokédollars") };
    if (kind === 0) return { baseVal: Math.min(90, 14 + value * 2.5), label: _t("XP Orbs") };
    return { baseVal: 0, label: "" };
  }

  // Varre o saque deixado por um Guardião/Dominante/Meowth (moedas, doce, chave, TMs, XP)
  // ao redor de um centro. Ignora itens já atraídos pelo raio de coleta.
  function findLootSweepTarget(run, px, pz, cx, cz, radius) {
    const pk = run.pickups;
    if (!pk || !pk.alive) return null;
    const maxN = Math.min(pk.n || pk.alive.length, pk.alive.length);
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < maxN; i++) {
      if (!pk.alive[i] || pk.attract?.[i]) continue;
      const kind = pk.kind[i];
      if (kind === 2) continue; // cura só quando precisa
      const x = pk.x[i];
      const z = pk.z[i];
      if (Math.hypot(x - cx, z - cz) > radius) continue;
      const { baseVal, label } = scorePickupKind(pk, i, kind);
      if (baseVal <= 0) continue;
      const dist = Math.hypot(x - px, z - pz);
      const sc = baseVal - dist * 1.2;
      if (sc > bestScore) {
        bestScore = sc;
        best = { x, z, dist, label, targetKey: `loot:${Math.round(x / 4)}:${Math.round(z / 4)}` };
      }
    }
    return best;
  }

  // Bonkoin: interagível `bonk` (r=1.2). É coletada por proximidade (< 1.5m) só após ~1.6s
  // da queda; a até 7m ela é puxada até o jogador. Nunca deve ser deixada para trás.
  function findPendingBonkoin(run, px, pz, now) {
    const list = run.interactables?.list || [];
    let best = null;
    let bestD = Infinity;
    for (const it of list) {
      if (it.used || it.kind !== "bonk") continue;
      let first = state.bonkFirstSeen.get(it);
      if (!first) {
        first = now;
        state.bonkFirstSeen.set(it, now);
      }
      // Desiste só após 3 min tentando (ex.: caiu num lugar realmente inacessível)
      if (now - first > 180000) continue;
      const d = Math.hypot(it.x - px, it.z - pz);
      if (d < bestD) {
        bestD = d;
        best = it;
      }
    }
    return best ? { it: best, dist: bestD } : null;
  }

  function findBestPickupCluster(run, px, pz, wantHeal, now = performance.now()) {
    const pk = run.pickups;
    if (!pk || !pk.alive) return null;
    const maxN = Math.min(pk.n || pk.alive.length, pk.alive.length);

    // Pickup kinds: 0=xp, 1=coin, 2=heal, 3=magnet, 4=bomb, 5=repel, 6=candy, 7=chestkey, 8..12=TMs
    let best = null;
    let bestScore = -Infinity;

    for (let i = 0; i < maxN; i++) {
      if (!pk.alive[i]) continue;
      const kind = pk.kind[i];
      const x = pk.x[i];
      const z = pk.z[i];
      const dist = Math.hypot(x - px, z - pz);
      if (dist > 85) continue;

      const cellKey = `pk:${Math.round(x / 6)}:${Math.round(z / 6)}`;
      if (isTargetQuarantined(cellKey, now)) continue;

      if (wantHeal && kind === 2) {
        const sc = 5000 - dist * 18;
        if (sc > bestScore) {
          bestScore = sc;
          best = { x, z, dist, targetKey: cellKey, label: _t("Healing Berry on the floor") };
        }
        continue;
      }

      // Já está sendo puxado pelo raio de coleta do jogador: não precisa ir até ele
      if (pk.attract?.[i]) continue;

      const { baseVal, label } = scorePickupKind(pk, i, kind);

      if (baseVal <= 0) continue;
      const sc = baseVal - dist * 1.65;
      if (sc > bestScore) {
        bestScore = sc;
        best = { x, z, dist, targetKey: cellKey, label };
      }
    }
    return best;
  }

  // ----------------------------------------------------------------------------
  // GAIOLAS — XP escalonado pelo nível (estratégia de leveling do late game)
  // ----------------------------------------------------------------------------
  // Bundle: libertar custa 20 + 10×Zona ₽ e chama player.addXp(xpNext × 0,5); addXp multiplica
  // por stats.xpGain × diff.xpMult. Como xpNext = 8 + 5,5·Nv + Nv^1,8 (×fator na Sobrevivência),
  // cada gaiola rende ≈ 0,5 × xpGain NÍVEIS — e rende mais quanto MAIOR o nível e o multiplicador
  // de XP no momento em que é aberta (Exp Candy, Macho Brace, Exp Share, Lucky Egg…). Já o XP dos
  // inimigos não acompanha o nível, então no late game as gaiolas viram a principal fonte de níveis
  // (e cada nível depois de aprender tudo é "Treino": bônus permanente de dano/HP/etc.).
  // Por isso as gaiolas são GUARDADAS e abertas no último momento de cada mapa:
  //  • Clássico/Mutação: depois do Guardião (stageCleared), antes de entrar no Portal.
  //  • Sobrevivência: quando abre o portal de migração (a cada 660 s; fica aberto 90 s).
  //  • Expedição, Torre e cooperativo: na hora (não há "fim de mapa" previsível).
  // classicStrategy.cageTiming = "asap" volta ao comportamento antigo (abrir assim que der).
  function cageReleaseOpen(run, cs) {
    if (cs.cageTiming === "asap") return true;
    if (run.expedition || run.tower || run.coop) return true;
    if (run.endless) return Boolean(run.endless.portal);
    return Boolean(run.stageCleared || run.sanctuary || (run.stage || 1) >= 4);
  }

  function getCageCost(run) {
    try {
      if (typeof run.interactables?.cageCost === "function") return run.interactables.cageCost();
    } catch {}
    return 20 + (run.stage || 1) * 10;
  }

  function countHeldCages(run) {
    const list = run.interactables?.list || [];
    let n = 0;
    for (const it of list) if (it.kind === "cage" && !it.used) n++;
    return n;
  }

  // Gaiola mais próxima que dá para pagar e alcançar (ou null)
  function pickCageTarget(run, list, px, pz, now, cs) {
    if (cs.freeCages === false) return null;
    const cost = getCageCost(run);
    if ((run.gold || 0) < cost) return null;
    let best = null;
    let bestD = Infinity;
    for (const it of list) {
      if (it.used || it.kind !== "cage") continue;
      const tKey = getTargetKeyForItem(it);
      if (isTargetQuarantined(tKey, now)) continue;
      const d = Math.hypot(it.x - px, it.z - pz);
      if (d < bestD) {
        bestD = d;
        best = { it, tKey };
      }
    }
    if (!best) return null;
    const left = countHeldCages(run);
    const xpMul = Number(run.player?.stats?.xpGain) || 1;
    return {
      mode: "interact",
      item: best.it,
      targetKey: best.tKey,
      x: best.it.x,
      z: best.it.z,
      dist: bestD,
      stopDist: Math.max(1.3, (best.it.r || 2.6) * 0.65),
      label: _t("End of map: freeing a saved cage ({0} left · XP ×{1} · {2} ₽ · {3}m)", left, xpMul.toFixed(2), cost, Math.round(bestD))
    };
  }

  // ----------------------------------------------------------------------------
  // DESAFIO DE JEFES (evento "El Contraataque de Mewtwo", run.mode "bossrush")
  // ----------------------------------------------------------------------------
  // Bundle: run.rush = { zone 1..10, phase "prep"|"wait"|"fight"|"clear"|"won", isPrep, zoneT }.
  // Zonas ímpares são salas de preparação (baús, altar, lojas e uma horda que dá XP); as pares
  // têm o clone, que sobe sozinho 2,6 s depois de entrar. Para avançar: interagir com a
  // compuerta (interactable kind "rush", data.sub "gate") — na sala do chefe ela só aparece
  // depois que o clone cai. O relógio nunca para, então cada sala de preparação tem um prazo.
  const RUSH_PREP_BUDGET = { 1: 120, 3: 90, 5: 75, 7: 60, 9: 60 };
  const RUSH_PREP_FAST = { 1: 50, 3: 42, 5: 40, 7: 40, 9: 40 }; // < 4 min no total ("Sin entretenerse")
  function rushPrepBudget(run) {
    const fast = Boolean(getRunAction()?.rush?.fast);
    const z = run.rush?.zone || 1;
    return { fast, budget: (fast ? RUSH_PREP_FAST : RUSH_PREP_BUDGET)[z] ?? 60 };
  }

  function rushGateObjective(run, list, px, pz, now, nothingLeft) {
    const rush = run.rush;
    if (!rush || rush.phase === "won") return null;
    const gate = list.find((it) => it.kind === "rush" && it.data?.sub === "gate" && !it.used);
    if (!gate) return null;
    const zoneT = Number(rush.zoneT) || 0;
    let why = null;
    if (rush.isPrep) {
      const { fast, budget } = rushPrepBudget(run);
      if (zoneT >= budget) why = _t("room time limit ({0}s)", budget);
      else if (nothingLeft && zoneT >= (fast ? 15 : budget * 0.6)) why = _t("room done");
    } else if (rush.phase === "clear") {
      if (!state.rushClearAt) state.rushClearAt = now;
      // Poucos segundos para catar doces/moedas/Poké Balls do clone; depois segue
      if (now - state.rushClearAt >= 9000) why = _t("clone defeated");
    }
    if (!why) return null;
    const next = rush.isPrep ? rush.nextBoss : null;
    const gd = Math.hypot(gate.x - px, gate.z - pz);
    return {
      mode: "interact",
      item: gate,
      x: gate.x,
      z: gate.z,
      stopDist: Math.max(1.4, (gate.r || 3.6) * 0.6),
      label: next
        ? _t("Boss Rush: crossing the gate to Zone {0} ({1} · {2}m)", rush.zone + 1, why, Math.round(gd))
        : _t("Boss Rush: next room ({0} · {1}m)", why, Math.round(gd))
    };
  }

  function selectTacticalObjective(run, profile, now) {
    const player = run.player;
    const px = player.pos.x;
    const pz = player.pos.z;
    const hpPct = (player.hp / Math.max(1, player.maxHp)) * 100;
    const cs = getEffectiveCs(run);
    const list = run.interactables?.list || [];
    const stageTime = run.stageTime || 0;

    // Reseta flags ao trocar de zona (no Desafio de Jefes cada sala é uma "zona")
    const stageKey = run.rush ? `rush${run.rush.zone}` : run.stage;
    if (state.lastStageSeen !== stageKey) {
      state.lastStageSeen = stageKey;
      state.rushClearAt = 0;
      state.hypnoCooldownUntil = 0;
      state.quarantinedTargets.clear();
      state.detourWaypoint = null;
      state.areaAnchor = { x: px, z: pz, since: now };
      state.stuckStage = 0;
      state.lastBossPos = null;
      state.stageClearedAt = 0;
      state.bossWasAlive = false;
      state.lootSweepUntil = 0;
      state.lootCenter = null;
    }

    // Memoriza onde o Guardião/Mewtwo está: é ali que caem as moedas/doce/Bonkoin quando ele cai.
    // Na transição vivo → caído abre uma janela de varredura de saque (vale também p/ Mewtwo,
    // que não marca stageCleared mas solta Super Ball + 16 moedas + Rare Candy).
    const bossAliveIdx = run.boss?.alive ? run.boss.bossIndex : -1;
    const bossAliveNow = bossAliveIdx >= 0 && Boolean(run.enemies?.alive?.[bossAliveIdx]);
    if (bossAliveNow) {
      state.lastBossPos = { x: run.enemies.x[bossAliveIdx], z: run.enemies.z[bossAliveIdx] };
    } else if (state.bossWasAlive && state.lastBossPos) {
      state.lootSweepUntil = now + 25000;
      state.lootCenter = { ...state.lastBossPos };
    }
    state.bossWasAlive = bossAliveNow;
    if (run.stageCleared && !state.stageClearedAt) state.stageClearedAt = now;
    if (!run.stageCleared) state.stageClearedAt = 0;

    // -2. EXPEDIÇÃO EM MODO FUGA: só a saída importa (esquiva rumo a ela / dentro do anel)
    if (run.expedition) {
      const flee = expEscapeObjective(run, profile, px, pz, hpPct, now);
      if (flee) return flee;
    }

    // -1. CÍRCULOS DE PERIGO (chuva de pedras, ataques telegrafados, ondas da Grieta)
    const escape = dangerEscapeObjective(run, px, pz, now);
    if (escape) return escape;

    // 0. ROTA DE DESVIO ATIVA (quando acabou de escapar de uma montanha/obstáculo fechado)
    if (state.detourWaypoint) {
      const dw = state.detourWaypoint;
      const dDist = Math.hypot(dw.x - px, dw.z - pz);
      if (now < dw.until && dDist > 2.2) {
        return {
          mode: "goto",
          x: dw.x,
          z: dw.z,
          stopDist: 1.5,
          isDetour: true,
          label: _t("Going around a ledge/obstacle ({0}m)", Math.round(dDist))
        };
      }
      state.detourWaypoint = null;
    }

    // 0.5. PROVA DO DOJO EM ANDAMENTO (círculo, postura, abates...)
    const dojoObj = dojoObjective(run, px, pz);
    if (dojoObj) return dojoObj;

    // 0.55 SOBREVIVÊNCIA — CERCO: ficar acampado no mesmo raio faz os inimigos resistirem
    // aos golpes. Ao detectar o cerco, sai do círculo na direção oposta ao centro dele.
    const en = run.endless;
    if (en?.siegeOn && !(run.boss?.alive)) {
      let dx = px - (en.ax ?? px);
      let dz = pz - (en.az ?? pz);
      let dl = Math.hypot(dx, dz);
      if (dl < 0.5) {
        const ang = Math.random() * Math.PI * 2;
        dx = Math.cos(ang);
        dz = Math.sin(ang);
        dl = 1;
      }
      return {
        mode: "goto",
        x: (en.ax ?? px) + (dx / dl) * 18,
        z: (en.az ?? pz) + (dz / dl) * 18,
        stopDist: 1.5,
        label: _t("Survival: breaking the Siege (leaving the circle)")
      };
    }

    // 0.58 GRIETA: abrir com Incenso quando vale a pena, entrar, ondas, Alfa e volta
    if (run.rifts && !(run.boss?.alive && !run.rifts.inside)) {
      const rObj = riftObjective(run, px, pz, hpPct, now);
      if (rObj) return rObj;
    }

    // 0.6. EXPEDIÇÃO — só o URGENTE (Corda/anel de extração) passa na frente de captura/aliados
    if (run.expedition) {
      const expUrgent = expeditionObjective(run, profile, px, pz, hpPct, now, true);
      if (expUrgent) return expUrgent;
    }

    // 1. EMERGÊNCIA DE VIDA: buscar Baya Aranja (berry) ou heal no chão
    if (hpPct <= (cs.healHpPct ?? 60)) {
      let nearestBerry = null;
      let minD = Infinity;
      for (const it of list) {
        if (it.used || it.kind !== "berry") continue;
        if (isTargetQuarantined(getTargetKeyForItem(it), now)) continue;
        const d = Math.hypot(it.x - px, it.z - pz);
        if (d < minD) {
          minD = d;
          nearestBerry = it;
        }
      }
      if (nearestBerry) {
        return {
          mode: "interact",
          item: nearestBerry,
          targetKey: getTargetKeyForItem(nearestBerry),
          x: nearestBerry.x,
          z: nearestBerry.z,
          stopDist: Math.max(1.2, (nearestBerry.r || 2.6) * 0.7),
          label: _t("Fetching a Healing Berry ({0}m · HP {1}%)", Math.round(minD), Math.round(hpPct))
        };
      }
      const floorHeal = findBestPickupCluster(run, px, pz, true, now);
      if (floorHeal) {
        return {
          mode: "goto",
          targetKey: floorHeal.targetKey,
          x: floorHeal.x,
          z: floorHeal.z,
          stopDist: 0.5,
          label: _t("Collecting {0} ({1}m)", floorHeal.label, Math.round(floorHeal.dist))
        };
      }
    }

    // 1.5 BONKOIN NO CHÃO (drop de Guardião/Lendário/marco): prioridade máxima de saque.
    // Sem targetKey de propósito: nunca entra em quarentena; o desvio de obstáculo continua ativo.
    const bonk = findPendingBonkoin(run, px, pz, now);
    const bossFighting = run.boss?.alive && run.boss.bossIndex >= 0;
    const shinyLoose =
      Boolean(run.capture?.shiny) && (run.capture.state === "roaming" || run.capture.state === "weakened");
    if (bonk && !shinyLoose && (!bossFighting || bonk.dist < 15)) {
      return {
        mode: "goto",
        x: bonk.it.x,
        z: bonk.it.z,
        stopDist: 0.4,
        label: _t("Collecting BONKOIN! ({0}m)", Math.round(bonk.dist))
      };
    }

    // 2. CAPTURA DE POKÉMON ENFRAQUECIDO / SHINY OU ALIADO ALFA
    if (run.capture && (run.capture.state === "weakened" || run.capture.state === "roaming")) {
      const cIdx = run.capture.index;
      if (cIdx >= 0 && run.enemies?.alive?.[cIdx]) {
        const cx = run.enemies.x[cIdx];
        const cz = run.enemies.z[cIdx];
        const cd = Math.hypot(cx - px, cz - pz);
        if (run.capture.state === "weakened") {
          return {
            mode: "capture",
            x: cx,
            z: cz,
            dist: cd,
            stopDist: 3.5,
            label: _t("Catching a weakened Pokémon! ({0}m)", Math.round(cd))
          };
        }
        // Se estiver roaming (ex: Shiny!), persegue em distância de combate para enfraquecer!
        return {
          mode: "orbit",
          x: cx,
          z: cz,
          orbitR: 4.0,
          label: _t("Weakening a rare Pokémon to catch it ({0}m)", Math.round(cd))
        };
      }
    }

    // 2.5 ALFA DEBILITADO: Amigo Ball (aliado da partida) OU liberar (G) para ganhar o prêmio
    const allyObjective = selectAlphaAllyObjective(run, profile, px, pz, now);
    if (allyObjective) return allyObjective;

    // 2.6 EXPEDIÇÃO — resto da lógica (botim, câmaras, caixas…) depois de captura e aliados
    if (run.expedition) {
      const expObj = expeditionObjective(run, profile, px, pz, hpPct, now, false);
      if (expObj) return expObj;
    }

    // 2.8 EVENTO "DÍA DE PAGO": Meowth Dourado (flag Treasure) solta moedas a cada golpe e
    // 30 moedas ao desmaiar. Ele foge rápido e o evento expira, então persegue colado nele.
    const meowth = run.events?.kind === "meowth" ? run.events.marker : null;
    if (meowth && !bossFighting && hpPct > (cs.healHpPct ?? 60)) {
      const md = Math.hypot(meowth.x - px, meowth.z - pz);
      if (md < 70) {
        return {
          mode: "orbit",
          x: meowth.x,
          z: meowth.z,
          orbitR: 2.6,
          label: _t("Chasing Golden Meowth (Pay Day) ({0}m)", Math.round(md))
        };
      }
    }

    // 2.85 DESAFIO EM ANDAMENTO: a onda nasce a 8–11m do altar e persegue o jogador.
    // Gira em volta do altar até zerar a contagem (a Super Ball nasce ao lado dele).
    const activeChallenge = list.find(
      (it) => it.kind === "challenge" && it.used && it.data?.wave && ((it.data.left ?? 0) > 0 || (it.data.pending ?? 0) > 0)
    );
    if (activeChallenge && !bossFighting) {
      return {
        mode: "orbit",
        x: activeChallenge.x,
        z: activeChallenge.z,
        orbitR: 5.5,
        label: _t("Altar Challenge: {0} enemies left", activeChallenge.data.left ?? "?")
      };
    }

    // 2.8 DESAFIO DE JEFES (evento): compuerta da sala de preparação / após o clone cair
    if (run.rush && !bossFighting) {
      const ro = rushGateObjective(run, list, px, pz, now, false);
      if (ro) return ro;
    }

    // 2.9 SAQUE DE CHEFE QUE NÃO ENCERRA A ZONA (ex.: Mewtwo nas Zonas 2/3)
    if (!run.stageCleared && !bossFighting && now < state.lootSweepUntil && state.lootCenter) {
      const loot = findLootSweepTarget(run, px, pz, state.lootCenter.x, state.lootCenter.z, 28);
      if (loot && !isTargetQuarantined(loot.targetKey, now)) {
        const pickR = run.player.stats?.pickupRange || 2;
        return {
          mode: "goto",
          targetKey: loot.targetKey,
          x: loot.x,
          z: loot.z,
          stopDist: Math.max(0.5, Math.min(pickR * 0.6, 2.5)),
          label: _t("Looting boss drop: {0} ({1}m)", loot.label, Math.round(loot.dist))
        };
      }
    }

    // 3. PÓS-GUARDIÃO (run.stageCleared): saquear recompensas grátis e entrar no Portal!
    // Drop do Guardião (bundle): 1 Super Ball grátis + 1 extra por rugido, 20 moedas, 1 Rare
    // Candy e (com chance) 1 Bonkoin — tudo na posição em que ele caiu.
    if (run.stageCleared) {
      let freeReward = null;
      let freeDist = Infinity;
      for (const it of list) {
        if (it.used) continue;
        const isFreeChest = it.kind === "freechest" || (it.kind === "chest" && it.data?.gift);
        if (isFreeChest) {
          const d = Math.hypot(it.x - px, it.z - pz);
          if (d < freeDist) {
            freeDist = d;
            freeReward = it;
          }
        }
      }
      if (freeReward) {
        return {
          mode: "interact",
          item: freeReward,
          x: freeReward.x,
          z: freeReward.z,
          stopDist: Math.max(1.2, (freeReward.r || 2.2) * 0.7),
          label: _t("Opening the Guardian Chest ({0}m)", Math.round(freeDist))
        };
      }

      // Varre o saque do Guardião (moedas, Rare Candy, chave, TMs) antes do Portal.
      // Limite de 30s para nunca travar a run caso algo tenha caído fora de alcance.
      const sweepElapsed = now - (state.stageClearedAt || now);
      if (sweepElapsed < 30000) {
        const center = state.lastBossPos || { x: px, z: pz };
        const loot =
          findLootSweepTarget(run, px, pz, center.x, center.z, 28) ||
          findLootSweepTarget(run, px, pz, px, pz, 22);
        if (loot && !isTargetQuarantined(loot.targetKey, now)) {
          const pickR = run.player.stats?.pickupRange || 2;
          return {
            mode: "goto",
            targetKey: loot.targetKey,
            x: loot.x,
            z: loot.z,
            stopDist: Math.max(0.5, Math.min(pickR * 0.6, 2.5)),
            label: _t("Looting Guardian drop: {0} ({1}m)", loot.label, Math.round(loot.dist))
          };
        }
      }

      // Gaiolas guardadas: agora (Guardião derrotado, nível e XP no máximo do mapa) é a hora
      // de libertar todas — o próximo mapa traz gaiolas novas e estas se perdem.
      const savedCage = cageReleaseOpen(run, cs) ? pickCageTarget(run, list, px, pz, now, cs) : null;
      if (savedCage) return savedCage;

      const portal = list.find((it) => it.kind === "portal" && !it.used);
      if (portal) {
        const pd = Math.hypot(portal.x - px, portal.z - pz);
        const nextLabel = run.sanctuary
          ? _t("Finishing the Sanctuary!")
          : run.stage === 3
            ? _t("Entering the Portal to the Sanctuary!")
            : _t("Taking the Portal to Zone {0}", run.stage + 1);
        return {
          mode: "interact",
          item: portal,
          x: portal.x,
          z: portal.z,
          stopDist: Math.max(1.4, (portal.r || 3.4) * 0.6),
          label: `${nextLabel} (${Math.round(pd)}m)`
        };
      }
    }

    // 4. LUTA ATIVA CONTRA O GUARDIÃO DA ZONA OU LENDÁRIO DO SANTUÁRIO
    if (run.boss?.alive && run.boss.bossIndex >= 0 && run.enemies?.alive?.[run.boss.bossIndex]) {
      const bIdx = run.boss.bossIndex;
      const bx = run.enemies.x[bIdx];
      const bz = run.enemies.z[bIdx];
      const bHp = run.enemies.hp[bIdx];
      const bMax = Math.max(1, run.enemies.maxHp[bIdx]);
      const bd = Math.hypot(bx - px, bz - pz);
      const bossPct = Math.round((bHp / bMax) * 100);

      // Dispara Ultimate (KeyR) quando carregada e perto do Guardião!
      if (
        cs.autoUltimate !== false &&
        run.ult?.ready &&
        (run.ult.active ?? 0) <= 0 &&
        bd <= 15 &&
        now - state.lastUltAt > 1200
      ) {
        state.lastUltAt = now;
        if (typeof run.ult.fire === "function") {
          run.ult.fire();
        } else {
          tapKey(run, "KeyR", 90);
        }
      }

      // Raio de Kite dinâmico: amplia distância se HP estiver baixo ou durante investida do Guardião!
      const baseOrbitR = cs.bossOrbitRadius ?? 6.2;
      const bossCharging = (run.boss.chargeT || 0) > 0;
      const dynamicOrbitR =
        (hpPct < 55 ? Math.max(baseOrbitR + 1.8, 8.0) : baseOrbitR) + (bossCharging ? 1.1 : 0);

      return {
        mode: "orbit",
        x: bx,
        z: bz,
        orbitR: dynamicOrbitR,
        label: _t("{0} (HP {1}%{2})", run.sanctuary ? "Fighting the Legendary" : `Fighting Guardian Z${run.stage}`, bossPct, bossCharging ? " · Dodging!" : "")
      };
    }

    const planStatus = getEquippedPlanStatus(run, profile);

    // 5. MÁQUINA DE BILL PRONTA (2 ataques Nv.8 prontos para Fusão / União!)
    if (planStatus.billReadyPair && !isBillOnCooldown(run)) {
      const bill = list.find((it) => it.kind === "bill" && !it.used);
      if (bill) {
        const bd = Math.hypot(bill.x - px, bill.z - pz);
        return {
          mode: "interact",
          item: bill,
          x: bill.x,
          z: bill.z,
          stopDist: Math.max(1.4, (bill.r || 3.4) * 0.65),
          label: _t("Going to Bill's Machine to fuse {0}! ({1}m)", planStatus.billReadyPair.id || "moves", Math.round(bd))
        };
      }
    }

    // 6. LIÇÃO DO HYPNO / LIMPEZA DE SLOT FORA DO PLANO
    const canVisitHypno = stageTime >= state.hypnoCooldownUntil;
    if (canVisitHypno) {
      const wantLesson =
        cs.useHypnoLesson !== false &&
        state.hypnoLessonUsedStage !== run.stage &&
        player.level >= 14 &&
        planStatus.emptySlots > 0 &&
        planStatus.missingPriorityMoves.length > 0;

      const wantCleanup =
        cs.forgetOffPlanAtHypno !== false &&
        planStatus.emptySlots === 0 &&
        planStatus.offPlanIndices.length > 0 &&
        (player.moves || []).filter(Boolean).length > 1;

      if (wantLesson || wantCleanup) {
        const hypno = list.find((it) => it.kind === "hypno");
        if (hypno) {
          const hd = Math.hypot(hypno.x - px, hypno.z - pz);
          return {
            mode: "interact",
            item: hypno,
            x: hypno.x,
            z: hypno.z,
            stopDist: Math.max(1.4, (hypno.r || 2.6) * 0.65),
            label: wantLesson
              ? _t("Going to Hypno for the Zone Lesson ({0}m)", Math.round(hd))
              : _t("Going to Hypno to clear an off-plan move ({0}m)", Math.round(hd))
          };
        }
      }
    }

    // 7. SANTUÁRIO (ZONA 4): Despertar o Altar do Lendário imediatamente!
    if (!run.rush && !run.bossSpawned && (run.sanctuary || run.stage >= 4)) {
      const shrine = list.find((it) => it.kind === "shrine" && !it.used);
      if (shrine) {
        const sd = Math.hypot(shrine.x - px, shrine.z - pz);
        return {
          mode: "interact",
          item: shrine,
          x: shrine.x,
          z: shrine.z,
          stopDist: Math.max(1.8, (shrine.r || 5) * 0.65),
          label: _t("Awakening the Legendary Sanctuary! ({0}m)", Math.round(sd))
        };
      }
    }

    // Inventário de altares e baús úteis restantes na Zona (1 a 3)
    const chestCost = typeof run.interactables?.chestCost === "function"
      ? run.interactables.chestCost()
      : 999999;

    // Jaula: custa só 20 + 10×Zona ₽ e dá xpNext×0,5×xpGain de XP (ver cageReleaseOpen).
    // Fica GUARDADA até o fim do mapa; quando a janela abre, passa na frente dos baús.
    const cageCost = getCageCost(run);
    const cageWindow = cageReleaseOpen(run, cs);
    const paidChestOpen = list.some((c) => !c.used && c.kind === "chest" && !c.data?.gift);
    const canAffordCage =
      run.gold >= cageCost &&
      (cageWindow || cs.buyChests === false || !paidChestOpen || run.gold >= chestCost + cageCost);

    const risk = getRiskWindow(run, hpPct, now);
    const runWants = getRunAction()?.wants || [];

    const usefulInteractables = [];
    for (const it of list) {
      if (it.used) continue;
      const tKey = getTargetKeyForItem(it);
      if (isTargetQuarantined(tKey, now)) continue;
      const d = Math.hypot(it.x - px, it.z - pz);

      if (it.kind === "altar") {
        const isSealed = isAltarSealed(it, stageTime);
        if (!isSealed) {
          // Fragmento de Cometa (altar tier 4 com data.comet) some em ~60s: prioridade extra
          const isComet = Boolean(it.data?.comet);
          usefulInteractables.push({
            it,
            tKey,
            d,
            score: 440 + (isComet ? 150 : 0) + (it.charge || 0) * 180 - d * 1.4,
            mode: "charge_altar",
            label: isComet
              ? _t("Charging the Comet Shard before it fades ({0}%)", Math.round((it.charge || 0) * 100))
              : _t("Capturing Altar from the edge ({0}%)", Math.round((it.charge || 0) * 100))
          });
        }
      } else if (it.kind === "power" && wantsPowerCharge(run, cs) && (hpPct >= 55 || (it.charge || 0) > 0.5)) {
        // Altar de Poder (Temporada 4): ficar dentro dá 1 carga de Forma Máxima (máx. 3).
        // Atrai ondas com Elites enquanto carrega; 12 s no 1º, 18 s no 2º, 26 s no 3º…
        usefulInteractables.push({
          it,
          tKey,
          d,
          score: 470 + (it.charge || 0) * 200 - d * 1.4,
          mode: "charge_altar",
          label: _t("Charging the Power Altar (Max Form) {0}%", Math.round((it.charge || 0) * 100))
        });
      } else if (it.kind === "cage" && cageWindow && canAffordCage && cs.freeCages !== false) {
        usefulInteractables.push({
          it,
          tKey,
          d,
          score: 520 - d * 1.2,
          mode: "interact",
          label: _t("Freeing a caged Pokémon ({0} ₽ · +XP · {1}m)", cageCost, Math.round(d))
        });
      } else if (it.kind === "bonk") {
        usefulInteractables.push({
          it,
          tKey,
          d,
          score: 455 - d * 1.4,
          mode: "goto",
          label: _t("Collecting a Bonk Coin on the map ({0}m)", Math.round(d))
        });
      } else if (it.kind === "freechest" || (it.kind === "chest" && it.data?.gift)) {
        usefulInteractables.push({
          it,
          tKey,
          d,
          score: 470 - d * 1.5,
          mode: "interact",
          label: _t("Opening a free Super Ball ({0}m)", Math.round(d))
        });
      } else if (it.kind === "chest" && cs.buyChests !== false && run.gold >= chestCost) {
        usefulInteractables.push({
          it,
          tKey,
          d,
          score: 360 - d * 1.4,
          mode: "interact",
          label: _t("Buying a Poké Ball Chest ({0} ₽ · {1}m)", chestCost, Math.round(d))
        });
      } else if (it.kind === "snorlax") {
        usefulInteractables.push({
          it,
          tKey,
          d,
          score: 390 - d * 1.4,
          mode: "interact",
          label: _t("Waking Snorlax for a Blessing ({0}m)", Math.round(d))
        });
      } else if (it.kind === "nest") {
        usefulInteractables.push({
          it,
          tKey,
          d,
          score: 350 - d * 1.3,
          mode: "interact",
          label: _t("Hatching an Ally Nest ({0}m)", Math.round(d))
        });
      } else if (it.kind === "magnet" && (run.pickups?.count || 0) >= 22) {
        usefulInteractables.push({
          it,
          tKey,
          d,
          score: 410 - d * 1.3,
          mode: "interact",
          label: _t("Activating Magnemite to pull in all XP! ({0}m)", Math.round(d))
        });
      } else if (it.kind === "rock") {
        usefulInteractables.push({
          it,
          tKey,
          d,
          score: (runWants.includes("rocks") ? 430 : 260) - d * 1.5,
          mode: "interact",
          label: _t("Breaking a Golden Rock ({0}m)", Math.round(d))
        });
      } else if (it.kind === "challenge" && cs.useChallengeAltars !== false && risk.challengeOk && !activeChallenge) {
        usefulInteractables.push({
          it,
          tKey,
          d,
          score: 300 - d * 1.4,
          mode: "interact",
          label: _t("Accepting a Challenge Altar (Super Ball) ({0}m)", Math.round(d))
        });
      } else if (
        it.kind === "dojo" &&
        !it.used &&
        !it.data?.active &&
        !run.dojo &&
        (runWants.includes("dojo") || runWants.includes("dojoBlack")) &&
        !(state.dojoDeclined && state.dojoDeclined.stage === run.stage) &&
        hpPct >= 70 &&
        !bossFighting
      ) {
        usefulInteractables.push({
          it,
          tKey,
          d,
          score: 420 - d * 1.3,
          mode: "interact",
          label: _t("Going to the Karate Dojo (task) ({0}m)", Math.round(d))
        });
      } else if (it.kind === "greed" && cs.acceptGengarGreed === true && risk.greedOk) {
        usefulInteractables.push({
          it,
          tKey,
          d,
          score: 285 - d * 1.4,
          mode: "interact",
          label: _t("Accepting the Gengar Altar (+25% XP/₽) ({0}m)", Math.round(d))
        });
      } else if (!cs.avoidCursedInteractables && it.kind === "cursedchest") {
        usefulInteractables.push({
          it,
          tKey,
          d,
          score: 240 - d * 1.4,
          mode: "interact",
          label: _t("Optional Event: {0} ({1}m)", it.kind, Math.round(d))
        });
      }
    }

    usefulInteractables.sort((a, b) => b.score - a.score);

    // 8. VERIFICA SE ESTÁ PRONTO PARA INVOCAR O GUARDIÃO DA ZONA (1, 2, 3)
    let bossPendingNote = "";
    if (!run.bossSpawned) {
      const readiness = evaluateBossReadiness(run, planStatus, list, chestCost, hpPct, now);
      bossPendingNote = readiness.pendingSummary;

      const bossAltar = list.find((it) => it.kind === "boss" && !it.used);
      const bossKey = getTargetKeyForItem(bossAltar);
      if (bossAltar && !isTargetQuarantined(bossKey, now)) {
        // Se houver um Altar já quase concluído bem do lado (<18m), termina ele antes!
        const chargingNearby = usefulInteractables.find(
          (u) => (u.it.kind === "altar" || u.it.kind === "power") && (u.it.charge || 0) > 0.35 && u.d < 18
        );

        if (!chargingNearby && readiness.ready) {
          // GRITO DE RHYDON: só com a build plenamente pronta (não por prazo) e com folga de nível.
          // Cada grito exige +2 níveis acima do mínimo da zona e HP ≥ 85%.
          const roars = run.roars || 0;
          const maxRoars = Math.max(0, Math.min(3, Number(cs.rhydonRoars ?? 1)));
          const rhydon = list.find((it) => it.kind === "rhydon" && !it.used);
          const rhydonKey = getTargetKeyForItem(rhydon);
          if (
            rhydon &&
            readiness.full &&
            roars < maxRoars &&
            risk.calm &&
            hpPct >= 85 &&
            risk.lv >= risk.minLv + 2 + roars * 2 &&
            (risk.pw.fusedCount >= 1 || (risk.stage <= 1 && risk.pw.maxMoveLv >= 8)) &&
            !isTargetQuarantined(rhydonKey, now)
          ) {
            const rd = Math.hypot(rhydon.x - px, rhydon.z - pz);
            return {
              mode: "interact",
              item: rhydon,
              targetKey: rhydonKey,
              x: rhydon.x,
              z: rhydon.z,
              stopDist: Math.max(1.4, (rhydon.r || 2.6) * 0.65),
              label: _t("Rhydon roar {0}/{1} (+1 Super Ball at the Guardian · {2}m)", roars + 1, maxRoars, Math.round(rd))
            };
          }

          const bd = Math.hypot(bossAltar.x - px, bossAltar.z - pz);
          return {
            mode: "interact",
            item: bossAltar,
            targetKey: bossKey,
            x: bossAltar.x,
            z: bossAltar.z,
            stopDist: Math.max(1.5, (bossAltar.r || 4) * 0.65),
            label: _t("Going to wake Guardian Z{0}! ({1} · {2}m)", run.stage, readiness.reason, Math.round(bd))
          };
        }
      }
    }

    // 8.5 SOBREVIVÊNCIA: portal de migração (tierras nuevas) fica aberto por pouco tempo.
    // Migra quando o mapa atual já não tem nada útil, ou quando o portal está fechando.
    const endless = run.endless;
    if (endless?.portal && !bossFighting) {
      const pit = endless.portal;
      const pd = Math.hypot((pit.x ?? 0) - px, (pit.z ?? 0) - pz);
      const left = Number(endless.portalLeft) || 0;
      // Gaiolas guardadas primeiro (é por isso que esperamos o portal): vai se der tempo de
      // chegar à gaiola, voltar ao portal e ainda sobrar folga.
      const cageGo = pickCageTarget(run, list, px, pz, now, cs);
      if (cageGo) {
        const cageToPortal = Math.hypot((pit.x ?? 0) - cageGo.x, (pit.z ?? 0) - cageGo.z);
        const needSec = (cageGo.dist + cageToPortal) / 6 + 10;
        if (left <= 0 || left > needSec) return cageGo;
      }
      const usefulLeft = usefulInteractables.filter((u) => u.score > 250 && u.it.kind !== "cage").length;
      if (usefulLeft === 0 || (left > 0 && left < 25)) {
        return {
          mode: "interact",
          item: pit,
          x: pit.x,
          z: pit.z,
          stopDist: Math.max(1.4, (pit.r || 3.4) * 0.6),
          label: _t("Survival: moving to new lands ({0}m · closes in {1}s)", Math.round(pd), Math.ceil(left))
        };
      }
    }

    // Desafio de Jefes: sala de preparação sem mais nada útil → não gasta relógio à toa
    if (run.rush?.isPrep && !bossFighting && !usefulInteractables.some((u) => u.score > 250)) {
      const ro = rushGateObjective(run, list, px, pz, now, true);
      if (ro) return ro;
    }

    // 9. EXECUTA O MELHOR INTERAGÍVEL DA ZONA (Altar Unown, Baú, Snorlax, Ninho...)
    if (usefulInteractables.length > 0) {
      const top = usefulInteractables[0];
      const suffix = bossPendingNote ? ` [${bossPendingNote}]` : "";
      // Se o alvo estiver muito mais alto num platô (> 2.4m), procura cogumelo trampolim (shroom) próximo
      const dy = (top.it.y ?? player.pos.y) - player.pos.y;
      if (dy > 2.4 && top.d < 36) {
        const shroom = list.find(
          (s) =>
            s.kind === "shroom" &&
            (s.data?.cd ?? 0) <= 0.2 &&
            Math.hypot(s.x - px, s.z - pz) < 26 &&
            Math.hypot((s.data?.tx ?? s.x) - top.it.x, (s.data?.tz ?? s.z) - top.it.z) < top.d
        );
        if (shroom) {
          return {
            mode: "goto",
            targetKey: top.tKey,
            x: shroom.x,
            z: shroom.z,
            stopDist: 0.5,
            label: _t("Using a Mushroom to climb to the {0}{1}", top.it.kind, suffix)
          };
        }
      }

      if (top.mode === "charge_altar") {
        const zoneR = top.it.r || 5.5;
        return {
          mode: "charge_altar",
          item: top.it,
          targetKey: top.tKey,
          x: top.it.x,
          z: top.it.z,
          zoneRadius: zoneR,
          // Mantém o Pokémon girando próximo ao LIMITE INTERNO da área (ex: 5.35m num altar de 6.0m)!
          rimRadius: Math.max(2.0, zoneR - 0.65),
          label: `${top.label}${suffix}`
        };
      }
      if (top.mode === "goto") {
        return {
          mode: "goto",
          targetKey: top.tKey,
          x: top.it.x,
          z: top.it.z,
          stopDist: 0.7,
          label: `${top.label}${suffix}`
        };
      }
      return {
        mode: "interact",
        item: top.it,
        targetKey: top.tKey,
        x: top.it.x,
        z: top.it.z,
        stopDist: Math.max(1.3, (top.it.r || 2.6) * 0.65),
        label: `${top.label}${suffix}`
      };
    }

    // 10. FARM DE CLUSTERS DE XP / DOCES / MOEDAS E KITE DE HORDAS
    const bestPickup = findBestPickupCluster(run, px, pz, false, now);
    if (bestPickup) {
      return {
        mode: "goto",
        targetKey: bestPickup.targetKey,
        x: bestPickup.x,
        z: bestPickup.z,
        stopDist: 0.6,
        label: _t("Collecting {0} ({1}m){2}", bestPickup.label, Math.round(bestPickup.dist), bossPendingNote ? ` [${bossPendingNote}]` : "")
      };
    }

    return {
      mode: "roam",
      x: 0,
      z: 0,
      stopDist: 4.0,
      label: bossPendingNote
        ? _t("Powering up for Guardian Z{0}: {1}", run.stage, bossPendingNote)
        : _t("Farming XP in Zone {0} (Lv. {1}/{2})", run.stage, player.level, getMinLevelForStage(run.stage || 1))
    };
  }

  function pickOpenDetourWaypoint(run, px, pz, py, blockedDx, blockedDz, maxJumpRise, now) {
    const terrain = run.terrain;
    let bestAng = Math.atan2(-blockedDz, -blockedDx);
    let bestScore = -Infinity;
    const RAYS = 16;

    for (let i = 0; i < RAYS; i++) {
      const ang = (i / RAYS) * Math.PI * 2;
      const cx = Math.cos(ang);
      const cz = Math.sin(ang);

      // Evita escolher a mesma direção bloqueada da montanha; prefere ~75° a 135° de abertura
      const dotBlocked = cx * blockedDx + cz * blockedDz;
      let sc = -dotBlocked * 65 + (1 - Math.abs(dotBlocked)) * 55;

      if (terrain) {
        for (const d of [3, 6.5, 11]) {
          const tx = px + cx * d;
          const tz = pz + cz * d;
          if (typeof terrain.inBounds === "function" && !terrain.inBounds(tx, tz, 3)) sc -= 350;
          if (typeof terrain.inSolid === "function" && terrain.inSolid(tx, tz)) sc -= 300;
          if (typeof terrain.height === "function") {
            const dh = terrain.height(tx, tz) - py;
            if (dh > maxJumpRise) sc -= 280;
            else if (dh > 0.6) sc -= 35 * dh;
          }
        }
        if (typeof terrain.walkClear === "function" && terrain.walkClear(px, pz, cx, cz, 9.5, 0.75)) {
          sc += 120;
        }
      }

      if (sc > bestScore) {
        bestScore = sc;
        bestAng = ang;
      }
    }

    return {
      x: px + Math.cos(bestAng) * 12,
      z: pz + Math.sin(bestAng) * 12,
      until: now + 3200
    };
  }

  function computeSafeSteeringVector(run, objective, now) {
    const player = run.player;
    const px = player.pos.x;
    const py = player.pos.y;
    const pz = player.pos.z;
    const terrain = run.terrain;
    const enemies = run.enemies;

    // Capacidade vertical real de salto do Pokémon (1 pulo ~2.35m, escalando c/ jumpHeight e extraJumps)
    const jumpStat = player.stats?.jumpHeight || 1;
    const extraJumps = Math.floor(player.stats?.extraJumps || 0);
    const singleJumpRise = 2.35 * Math.sqrt(jumpStat);
    const maxJumpRise = singleJumpRise * (1 + 0.65 * extraJumps);

    const dxObj = objective.x - px;
    const dzObj = objective.z - pz;
    const distObj = Math.hypot(dxObj, dzObj);

    // =========================================================================
    // 1. DETECTOR DE "PRESO NUMA PEQUENA ÁREA" (Janela espacial de 3.0m)
    // =========================================================================
    const isStationaryMode =
      objective.mode === "orbit" ||
      (objective.mode === "charge_altar" && distObj <= (objective.zoneRadius || 6.0) + 0.5);

    if (!state.areaAnchor.since || isStationaryMode) {
      state.areaAnchor = { x: px, z: pz, since: now };
      state.stuckStage = 0;
    } else {
      const distFromAnchor = Math.hypot(px - state.areaAnchor.x, pz - state.areaAnchor.z);
      if (distFromAnchor > 3.0) {
        // Saiu da área de 3.0m: está progredindo normalmente!
        state.areaAnchor = { x: px, z: pz, since: now };
        state.stuckStage = 0;
      } else {
        const stuckMs = now - state.areaAnchor.since;
        if (stuckMs > 4200) {
          // Estágio 4 (>4.2s confinado na pequena área): coloca alvo em quarentena e cria rota alternativa!
          if (objective.targetKey) {
            state.quarantinedTargets.set(objective.targetKey, now + 18000);
          }
          const bnx = distObj > 0.01 ? dxObj / distObj : 1;
          const bnz = distObj > 0.01 ? dzObj / distObj : 0;
          state.detourWaypoint = pickOpenDetourWaypoint(run, px, pz, py, bnx, bnz, maxJumpRise, now);
          state.areaAnchor = { x: px, z: pz, since: now };
          state.stuckStage = 0;
          state.wallFollowDir *= -1;
          state.lastDecision = _t("Route blocked by a mountain/obstacle → changing route!");
          if (now - state.lastJumpAt > 420) {
            state.lastJumpAt = now;
            tapKey(run, "Space", 95);
          }
        } else if (stuckMs > 3000 && state.stuckStage < 3) {
          // Estágio 3 (>3.0s): inverte o lado do contorno e salta
          state.stuckStage = 3;
          state.wallFollowDir *= -1;
          if (now - state.lastJumpAt > 420) {
            state.lastJumpAt = now;
            tapKey(run, "Space", 95);
          }
        } else if (stuckMs > 1850 && state.stuckStage < 2) {
          // Estágio 2 (>1.85s): contorno forte de 90° + salto
          state.stuckStage = 2;
          if (now - state.lastJumpAt > 420) {
            state.lastJumpAt = now;
            tapKey(run, "Space", 95);
          }
        } else if (stuckMs > 850 && state.stuckStage < 1) {
          // Estágio 1 (>0.85s): primeiro salto + início de contorno
          state.stuckStage = 1;
          if (now - state.lastJumpAt > 420) {
            state.lastJumpAt = now;
            tapKey(run, "Space", 95);
          }
        }
      }
    }

    if (now > state.orbitSwitchAt && objective.mode !== "charge_altar") {
      state.orbitSwitchAt = now + 5500 + Math.random() * 3500;
      if (Math.random() < 0.3) state.orbitDir *= -1;
    }

    // =========================================================================
    // 2. VETOR DESEJADO (Incluindo Órbita na BORDA para áreas de conquista!)
    // =========================================================================
    let desX = 0;
    let desZ = 0;

    if (objective.mode === "orbit") {
      const r = objective.orbitR || 5.0;
      const nx = distObj > 0.01 ? dxObj / distObj : 1;
      const nz = distObj > 0.01 ? dzObj / distObj : 0;
      const radialErr = (distObj - r) / Math.max(1, r);
      const tangX = -nz * state.orbitDir;
      const tangZ = nx * state.orbitDir;
      desX = nx * Math.max(-1.1, Math.min(1.1, radialErr * 1.5)) + tangX * 0.95;
      desZ = nz * Math.max(-1.1, Math.min(1.1, radialErr * 1.5)) + tangZ * 0.95;
    } else if (objective.mode === "charge_altar") {
      const zoneR = objective.zoneRadius || objective.item?.r || 5.5;
      // Borda interna segura (~86-89% do limite): longe do centro, colado na beirada sem sair da área!
      const rimR = objective.rimRadius || Math.max(2.0, zoneR - 0.65);

      if (distObj > zoneR + 0.4) {
        // Ainda fora da área: corre direto para interceptar a borda
        desX = dxObj / distObj;
        desZ = dzObj / distObj;
      } else {
        // Dentro da área: nx aponta p/ o centro; se distObj < rimR, radialErr fica NEGATIVO
        // e EMPURRA o Pokémon do centro para a BORDA (rimR) enquanto corre tangencialmente!
        const nx = distObj > 0.05 ? dxObj / distObj : 1;
        const nz = distObj > 0.05 ? dzObj / distObj : 0;
        const radialErr = distObj - rimR;
        const radialPush = Math.max(-1.25, Math.min(1.35, radialErr * 1.65));
        const tangX = -nz * state.orbitDir;
        const tangZ = nx * state.orbitDir;
        desX = nx * radialPush + tangX * 1.15;
        desZ = nz * radialPush + tangZ * 1.15;
      }
    } else if (distObj > (objective.stopDist || 0.8)) {
      desX = dxObj / distObj;
      desZ = dzObj / distObj;
    }

    // =========================================================================
    // 3. REPULSÃO DE INIMIGOS + DRIBLE NA BORDA + DASH DEFENSIVO
    // =========================================================================
    let repX = 0;
    let repZ = 0;
    let closeDanger = 0;
    let rimBlockedAhead = false;
    const hpRatio = player.hp / Math.max(1, player.maxHp);
    // Mais cautela quando o modo está perigoso (Expedição à noite, Cristal, apocalipse…)
    const modeDanger = getModeContext(run).danger;
    const cautionMul = (hpRatio < 0.5 ? 1.85 : 1.0) * (1 + Math.max(0, modeDanger - 1) * 0.6) * (run.expedition ? 1.25 : 1);

    const rimTangX = distObj > 0.05 ? -(dzObj / distObj) * state.orbitDir : 0;
    const rimTangZ = distObj > 0.05 ? (dxObj / distObj) * state.orbitDir : 0;

    if (enemies?.alive) {
      const maxE = Math.min(enemies.n || enemies.alive.length, enemies.alive.length);
      for (let i = 0; i < maxE; i++) {
        if (!enemies.alive[i]) continue;
        if (run.capture?.state === "weakened" && i === run.capture.index) continue;

        const ex = px - enemies.x[i];
        const ez = pz - enemies.z[i];
        const dSq = ex * ex + ez * ez;
        if (dSq > 121 || dSq < 1e-4) continue;

        const d = Math.sqrt(dSq);
        const isBoss = i === run.boss?.bossIndex;
        const weight = (isBoss ? 2.4 : 0.85) * cautionMul;
        const keepR = (isBoss ? 4.4 : 3.2) + (run.expedition || modeDanger >= 1.4 ? 0.8 : 0);

        if (d < 2.5) closeDanger += isBoss ? 2.5 : 0.9;
        if (d < keepR) {
          const push = (weight * (keepR + 1.4 - d)) / (d * (keepR + 1.4));
          repX += (ex / d) * push;
          repZ += (ez / d) * push;
        }

        // Se estivermos correndo na borda do Altar e um inimigo fechar a nossa frente (< 3.4m), inverte o giro!
        if (objective.mode === "charge_altar" && d < 3.4) {
          const toEnemyX = -ex / d;
          const toEnemyZ = -ez / d;
          if (toEnemyX * rimTangX + toEnemyZ * rimTangZ > 0.65) {
            rimBlockedAhead = true;
          }
        }
      }
    }

    if (rimBlockedAhead && now - state.lastRimDodgeAt > 1150) {
      state.lastRimDodgeAt = now;
      state.orbitDir *= -1;
    }

    // Esquiva perpendicular contra investida (chargeT > 0) do Guardião / Lendário!
    if (
      run.boss?.alive &&
      run.boss.bossIndex >= 0 &&
      (run.boss.chargeT || 0) > 0 &&
      Number.isFinite(run.boss.cdx) &&
      Number.isFinite(run.boss.cdz)
    ) {
      const bIdx = run.boss.bossIndex;
      const bx = enemies?.x?.[bIdx];
      const bz = enemies?.z?.[bIdx];
      if (Number.isFinite(bx) && Number.isFinite(bz)) {
        const relX = px - bx;
        const relZ = pz - bz;
        const cdx = run.boss.cdx;
        const cdz = run.boss.cdz;
        const along = relX * cdx + relZ * cdz;
        const lateral = relX * -cdz + relZ * cdx;
        if (along > -1.5 && along < 18 && Math.abs(lateral) < 4.5) {
          const sign = lateral >= 0 ? 1 : -1;
          const perpX = -cdz * sign;
          const perpZ = cdx * sign;
          repX += perpX * 3.2;
          repZ += perpZ * 3.2;
          if (Math.abs(lateral) < 3.1 && along > -0.5 && along < 13) {
            closeDanger += 2.6;
          }
        }
      }
    }

    // Mapa de ameaças do quadro (projéteis, linhas, círculos, poças, anéis)
    const threats = gatherThreats(run, px, pz, now);
    const hereThreat = threatCostAt(threats, px, pz, 0.15);
    dodgeBossWaves(run, threats, px, pz, now);

    if (closeDanger >= 2.2 && hereThreat === 0 && now - state.lastDashAt > 1400) {
      state.lastDashAt = now;
      tapKey(run, "ShiftLeft", 80);
    }

    // =========================================================================
    // 4. ESCANEAMENTO TOPOGRÁFICO EM 24 RAIOS (Elevações, Rampas e Limites)
    // =========================================================================
    const isWaterMon = Array.isArray(player.types) && player.types.includes("water");
    const sanctMaxR = Math.min(
      Number.isFinite(terrain?.arenaR) ? terrain.arenaR - 2.4 : Infinity,
      Number.isFinite(run.sanctuary?.ringR) && run.sanctuary.ringR > 4 ? run.sanctuary.ringR - 2.2 : Infinity
    );

    const repScale = objective.mode === "charge_altar" ? 0.55 : 1.0;
    const goalX = desX * 1.45 + repX * repScale;
    const goalZ = desZ * 1.45 + repZ * repScale;
    const goalLen = Math.hypot(goalX, goalZ);

    if (goalLen < 0.05) {
      return { wx: 0, wz: 0, mag: 0 };
    }

    const gnx = goalX / goalLen;
    const gnz = goalZ / goalLen;
    const groundY = typeof terrain?.height === "function"
      ? Math.max(py, terrain.height(px, pz))
      : py;

    let bestDirX = gnx;
    let bestDirZ = gnz;
    let bestNeedsJump = false;
    let bestScore = -Infinity;
    const RAYS = 24;

    for (let r = 0; r < RAYS; r++) {
      const ang = (r / RAYS) * Math.PI * 2;
      const cx = Math.cos(ang);
      const cz = Math.sin(ang);

      let score = (cx * gnx + cz * gnz) * (hereThreat > 0 ? 60 : 100);
      let rayNeedsJump = false;

      // Custo de ameaça ao longo do raio (tempo ≈ distância / ~6 m/s)
      const tc =
        threatCostAt(threats, px + cx * 1.25, pz + cz * 1.25, 0.2) * 430 +
        threatCostAt(threats, px + cx * 2.7, pz + cz * 2.7, 0.45) * 280 +
        threatCostAt(threats, px + cx * 5.2, pz + cz * 5.2, 0.85) * 130;
      score -= tc * cautionMul;

      // Quando preso (stuckStage >= 1), aplica contorno lateral forte para rodear montanhas/quinas!
      if (state.stuckStage > 0) {
        const perp = (-gnz * cx + gnx * cz) * state.wallFollowDir;
        score += perp * (state.stuckStage >= 2 ? 95 : 55);
      }

      const nearX = px + cx * 1.25;
      const nearZ = pz + cz * 1.25;
      const midX = px + cx * 2.7;
      const midZ = pz + cz * 2.7;
      const farX = px + cx * 5.2;
      const farZ = pz + cz * 5.2;

      if (terrain) {
        if (typeof terrain.inBounds === "function" && !terrain.inBounds(farX, farZ, 2.5)) {
          score -= 550;
        }
        if (typeof terrain.inSolid === "function" && (terrain.inSolid(nearX, nearZ) || terrain.inSolid(midX, midZ))) {
          score -= 480;
        }

        // Análise real de ELEVAÇÃO (terrain.height):
        // No PokéBonk, subidas > 0.60m travam a caminhada normal e exigem Salto (até maxJumpRise) ou Rampa!
        if (typeof terrain.height === "function") {
          const dhNear = terrain.height(nearX, nearZ) - groundY;
          const dhMid = terrain.height(midX, midZ) - groundY;
          const dhFar = terrain.height(farX, farZ) - groundY;

          if (dhNear > maxJumpRise || dhMid > maxJumpRise + 0.85) {
            // Paredão de montanha alto demais mesmo pulando -> contornar!
            score -= 540 + Math.min(200, (dhMid - maxJumpRise) * 35);
          } else if (dhNear > 0.52 || dhMid > 1.15) {
            // Terraço / elevação que EXIGE salto para subir!
            // Penalidade moderada (prefere rampa suave se houver logo ao lado, mas sobe pulando se for o caminho!)
            score -= 26 + Math.max(0, dhNear) * 14;
            rayNeedsJump = true;
          } else if (dhFar > maxJumpRise + 1.4 && state.stuckStage > 0) {
            score -= 160;
          }
        }

        if (typeof terrain.walkClear === "function" && !rayNeedsJump) {
          if (!terrain.walkClear(px, pz, cx, cz, 2.5, 0.68)) score -= 240;
          else if (!terrain.walkClear(px, pz, cx, cz, 5.0, 0.68)) score -= 90;
        }

        if (typeof terrain.waterAt === "function") {
          const w = terrain.waterAt(midX, midZ);
          if (w > 0.5) {
            score += isWaterMon ? 14 : -45;
          }
        }
      }

      if (Number.isFinite(sanctMaxR)) {
        const distCenter = Math.hypot(farX, farZ);
        if (distCenter > sanctMaxR) {
          score -= 450 + (distCenter - sanctMaxR) * 60;
        }
      }


      // Segurando extração (anel do Pidgeot / Corda): não deixa a repulsão tirar do anel
      if (objective.ringHold && Math.hypot(px - objective.ringHold.x, pz - objective.ringHold.z) < objective.ringHold.r) {
        const sx = px + cx * 1.6;
        const sz = pz + cz * 1.6;
        if (Math.hypot(sx - objective.ringHold.x, sz - objective.ringHold.z) > objective.ringHold.r - 0.7) score -= 700;
      }

      // Em áreas de conquista (Altar Unown / Anel do Dojo):
      // 1) Proíbe sair do limite externo (zoneR)
      // 2) Penaliza entrar no miolo central (< 55% do zoneR), obrigando a circular na BORDA!
      if (objective.mode === "charge_altar") {
        const zoneR = objective.zoneRadius || objective.item?.r || 5.5;
        const stepX = px + cx * 2.0;
        const stepZ = pz + cz * 2.0;
        const nextDistZone = Math.hypot(stepX - objective.x, stepZ - objective.z);
        if (distObj <= zoneR) {
          if (nextDistZone > zoneR - 0.22) {
            score -= 380;
          } else if (nextDistZone < zoneR * 0.56) {
            score -= 165;
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestDirX = cx;
        bestDirZ = cz;
        bestNeedsJump = rayNeedsJump;
        state.bestRayThreat = tc;
      }
    }

    // Golpe iminente no lugar atual e a direção escolhida está livre → dash para sair
    if (hereThreat >= 1 && (state.bestRayThreat || 0) < 200 && now - state.lastDashAt > 900) {
      state.lastDashAt = now;
      tapKey(run, "ShiftLeft", 80);
    }

    // =========================================================================
    // 5. EXECUÇÃO PROATIVA DE SALTOS PARA SUBIR ELEVAÇÕES (Simples + Pulo Duplo)
    // =========================================================================
    if (typeof terrain?.height === "function") {
      const ahead1 = terrain.height(px + bestDirX * 0.95, pz + bestDirZ * 0.95) - py;
      const ahead2 = terrain.height(px + bestDirX * 1.85, pz + bestDirZ * 1.85) - py;
      const climbNeeded = Math.max(ahead1, ahead2 * 0.85);

      if ((bestNeedsJump || climbNeeded > 0.46) && climbNeeded <= maxJumpRise + 0.6) {
        if (player.grounded && now - state.lastJumpAt > 360) {
          // Salta antes de colidir na parede da elevação!
          state.lastJumpAt = now;
          tapKey(run, "Space", 95);
        } else if (
          !player.grounded &&
          (player.jumpsLeft || 0) > 0 &&
          (player.vel?.y ?? 0) < 2.2 &&
          ahead1 > 0.35 &&
          now - state.lastJumpAt > 280
        ) {
          // Pulo duplo no ápice para vencer elevações mais altas!
          state.lastJumpAt = now;
          tapKey(run, "Space", 95);
        }
      }
    }

    return { wx: bestDirX, wz: bestDirZ, mag: 1 };
  }

  // Lançar Poké Ball / Amigo Ball. O jogo passou a minificar o nome do método (throwBall →
  // "$17x3u4z" na v0.10.2x), então procura no protótipo o método sem argumentos que começa
  // checando canThrow(). Se nada servir, aperta E (o próprio jogo lança se canThrow()).
  const throwFnCache = new WeakMap();
  function findThrowFn(obj) {
    if (!obj) return null;
    if (typeof obj.throwBall === "function") return obj.throwBall;
    const proto = Object.getPrototypeOf(obj);
    if (!proto) return null;
    if (throwFnCache.has(proto)) return throwFnCache.get(proto);
    let fn = null;
    for (const name of Object.getOwnPropertyNames(proto)) {
      if (name === "constructor" || name === "canThrow") continue;
      const d = Object.getOwnPropertyDescriptor(proto, name);
      if (!d || typeof d.value !== "function" || d.value.length !== 0) continue;
      let src = "";
      try { src = Function.prototype.toString.call(d.value); } catch {}
      if (/^\S+\(\)\{if\(!this\.canThrow\(\)\)return/.test(src.replace(/\s+/g, ""))) { fn = d.value; break; }
    }
    throwFnCache.set(proto, fn);
    return fn;
  }
  function throwAt(run, obj) {
    const fn = findThrowFn(obj);
    if (fn) {
      try { fn.call(obj); return true; } catch {}
    }
    tapKey(run, "KeyE", 95);
    return false;
  }

  function tryObjectiveInteraction(run, objective, now) {
    if (now - state.lastInteractAt < 380) return;
    const px = run.player.pos.x;
    const pz = run.player.pos.z;

    if (objective.mode === "ally_capture") {
      if (typeof run.allies?.canThrow === "function" && run.allies.canThrow()) {
        state.lastInteractAt = now;
        throwAt(run, run.allies);
        state.lastDecision = _t("Threw a Friend Ball at {0}!", state.allyDecision?.candidate?.name || "the Alpha");
      }
      return;
    }

    if (objective.mode === "capture") {
      if ((objective.dist ?? Math.hypot(objective.x - px, objective.z - pz)) <= 7.2) {
        state.lastInteractAt = now;
        if (typeof run.capture?.canThrow === "function" && run.capture.canThrow()) {
          throwAt(run, run.capture);
        } else if (typeof run.allies?.canThrow === "function" && run.allies.canThrow()) {
          throwAt(run, run.allies);
        } else {
          tapKey(run, "KeyE", 95);
        }
      }
      return;
    }

    if (objective.mode === "interact" && objective.item) {
      const it = objective.item;
      const dist = Math.hypot(it.x - px, it.z - pz);
      const triggerR = (it.r || 2.6) + 1.35;
      if (dist <= triggerR || run.interactables?.nearest === it) {
        state.lastInteractAt = now;
        if (typeof run.interactables?.interact === "function") {
          run.interactables.interact(it);
        } else {
          tapKey(run, "KeyE", 95);
        }
      }
    }
  }

  // ============================================================================
  // 5. SINCRONIZAÇÃO DIRETA COM O PLANO DE BUILD NATIVO DO JOGO
  // ============================================================================
  function discoverAccountIds() {
    const ids = new Set();
    const appAccId = state.app?.meta?.account?.id ?? state.run?.meta?.account?.id;
    if (appAccId) ids.add(String(appAccId));

    // Lê pb.session e pb.guest diretamente do localStorage (funciona mesmo sem F5!)
    for (const sessionKey of ["pb.session", "pb.guest"]) {
      try {
        const raw = localStorage.getItem(sessionKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.id) ids.add(String(parsed.id));
        }
      } catch {}
    }

    // Vasculha chaves existentes do PokéBonk no localStorage para não perder nenhuma conta
    const prefixes = [
      "pokebonk.buildPlan.",
      "pokebonk.archivePresets.",
      "pb.liveBeat.",
      "pb.runsave.",
      "pb.runauto.",
      "pb.researchSeen."
    ];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.endsWith(".at") || k.endsWith(".active")) continue;
        for (const pref of prefixes) {
          if (k.startsWith(pref)) {
            const sub = k.slice(pref.length);
            if (sub) ids.add(sub);
          }
        }
      }
    } catch {}

    ids.add("local");
    return [...ids];
  }

  function refreshOpenBuildPlanModalIfVisible() {
    const bpBody = document.querySelector(".bp-body");
    if (!bpBody) return false;

    const reopenBtn = document.querySelector("button.bp-open");
    // Fecha eventual sub-painel de detalhe + fecha o modal de plano via Escape
    for (let i = 0; i < 2; i++) {
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          code: "Escape",
          bubbles: true,
          cancelable: true
        })
      );
    }

    if (reopenBtn) {
      setTimeout(() => {
        reopenBtn.click();
      }, 60);
      return true;
    }
    return false;
  }

  async function syncNativeBuildPlan(profileId) {
    const all = getAllProfiles();
    const prof = all[profileId || state.config.activeProfileId] || BUILTIN_PROFILES["totodile-158"];
    if (!prof?.nativeBuildPlan) {
      return { ok: false, reason: _t("The selected profile has no nativeBuildPlan.") };
    }

    const accountIds = discoverAccountIds();
    const nowTs = Date.now();

    const vits = state.config.vitaminFiveMode === "crit"
      ? (prof.vitaminsCrit || prof.nativeBuildPlan.vits)
      : (prof.vitaminsSustain || prof.nativeBuildPlan.vits);

    const planEntry = {
      moves: [...prof.nativeBuildPlan.moves],
      favs: [...prof.nativeBuildPlan.favs],
      vits: [...vits],
      fus: [...prof.nativeBuildPlan.fus],
      items: [...(prof.nativeBuildPlan.items || [])]
    };

    const writtenKeys = [];
    let primaryPlansObj = null;

    for (const accId of accountIds) {
      const storageKey = `pokebonk.buildPlan.${accId}`;
      const atKey = `${storageKey}.at`;

      let current = {};
      try {
        current = JSON.parse(localStorage.getItem(storageKey) || "{}") || {};
      } catch {
        current = {};
      }

      current[String(prof.rootSpeciesId)] = planEntry;

      try {
        localStorage.setItem(storageKey, JSON.stringify(current));
        // Atualiza o timestamp .at para impedir que o cloud sync (eK) sobrescreva com plano vazio no F5!
        localStorage.setItem(atKey, String(nowTs));
        writtenKeys.push(storageKey);
        if (!primaryPlansObj) primaryPlansObj = current;
      } catch (e) {
        return { ok: false, reason: String(e) };
      }
    }

    // Sincroniza também na nuvem da conta via backend nativo (e no próximo reload o .at garante upload automático via eK)
    try {
      const meta = state.app?.meta ?? state.run?.meta;
      if (meta?.account?.id && typeof meta.backend?.stashPut === "function") {
        const accKey = `pokebonk.buildPlan.${meta.account.id}`;
        const accData = JSON.parse(localStorage.getItem(accKey) || "{}");
        meta.backend.stashPut(meta.account, "plans", accData, nowTs).catch(() => {});
      }
    } catch {}

    const run = getActiveRun();
    if (run && typeof run.setFavourites === "function") {
      try {
        run.setFavourites();
      } catch {}
    }

    // Se a janela "Plano de build" já estiver aberta na tela, fecha e reabre em 60ms para exibir tudo na hora!
    const refreshedUi = refreshOpenBuildPlanModalIfVisible();

    try {
      (state.app?.ui ?? state.run?.ui)?.toast?.(_t("{0} plan synced!", prof.pokemonName), null);
    } catch {}

    state.lastDecision = _t("{0} plan saved ({1} Atk, {2} Vit, {3} Fus)", prof.pokemonName, planEntry.moves.length, planEntry.vits.length, planEntry.fus.length);
    return {
      ok: true,
      pokemonName: prof.pokemonName,
      refreshedUi,
      writtenKeys,
      counts: {
        moves: planEntry.moves.length,
        favs: planEntry.favs.length,
        vits: planEntry.vits.length,
        fus: planEntry.fus.length,
        items: planEntry.items.length
      }
    };
  }

  // ============================================================================
  // 6. LOOP PRINCIPAL (60 Hz Steering + 4 Hz Telemetria p/ Side Panel)
  // ============================================================================
  let lastTelemetryAt = 0;

  function buildTelemetrySnapshot(now) {
    const run = getActiveRun();
    const domReady = Boolean(state.app || document.getElementById("ui") || document.querySelector("canvas"));
    if (!run || !run.player) {
      return {
        connected: domReady,
        inRun: false,
        autoPlayEnabled: state.config.autoPlayEnabled,
        objective: domReady
          ? _t("In Main Menu (Start a Classic Mode run)")
          : _t("Waiting for the game to load..."),
        lastDecision: state.lastDecision,
        ts: now
      };
    }

    const p = run.player;
    const profile = getActiveProfile(run);
    const moveSlots = getEffectiveMoveSlots(run);
    const vitSlots = p.vitaminSlots || 3;

    const equippedMoves = (p.moves || []).map((m, i) =>
      m
        ? {
            slot: i + 1,
            id: m.def?.id,
            key: m.def?.key,
            name: m.def?.name || _t("Move #{0}", m.def?.id),
            level: m.level,
            fused: Boolean(m.def?.fusion),
            linkedWith: m.link?.def?.name || null
          }
        : { slot: i + 1, empty: true }
    );

    const equippedVits = [];
    if (p.vitamins instanceof Map) {
      for (const [k, v] of p.vitamins.entries()) {
        equippedVits.push({ key: k, level: v?.level || 1 });
      }
    }

    // Resumo de objetos do mapa atual
    const mapCounts = { altarsLeft: 0, chestsLeft: 0, bossReady: false, portalOpen: false, billLeft: 0 };
    for (const it of run.interactables?.list || []) {
      if (it.used) continue;
      if (it.kind === "altar") mapCounts.altarsLeft++;
      else if (it.kind === "chest" || it.kind === "freechest") mapCounts.chestsLeft++;
      else if (it.kind === "boss" || it.kind === "shrine") mapCounts.bossReady = true;
      else if (it.kind === "portal") mapCounts.portalOpen = true;
      else if (it.kind === "bill") mapCounts.billLeft++;
    }

    let bossInfo = null;
    const allyInfo = getAllyTeamInfo(run);
    const alliesTelemetry = allyInfo.list.filter(Boolean).map((a) => ({
      name: a.name,
      type: a.types?.[0] || "normal",
      bond: a.bond || 0,
      kills: a.kills || 0,
      shiny: Boolean(a.shiny),
      score: Math.round(scoreAlly(a, profile) * 10) / 10
    }));
    if (run.boss?.alive && run.boss.bossIndex >= 0 && run.enemies?.alive?.[run.boss.bossIndex]) {
      const bi = run.boss.bossIndex;
      bossInfo = {
        speciesId: run.enemies.species?.[bi] || 0,
        hp: Math.round(run.enemies.hp[bi] || 0),
        maxHp: Math.round(run.enemies.maxHp[bi] || 1)
      };
    }

    return {
      connected: true,
      inRun: true,
      autoPlayEnabled: state.config.autoPlayEnabled,
      runState: run.state,
      mode: run.endless ? "endless" : run.tower ? "tower" : run.rush ? "bossrush" : "standard",
      stage: run.stage || 1,
      sanctuary: Boolean(run.sanctuary),
      stageCleared: Boolean(run.stageCleared),
      bossSpawned: Boolean(run.bossSpawned),
      bossInfo,
      stageTime: Math.round(run.stageTime || 0),
      gold: Math.round(run.gold || 0),
      chestCost: typeof run.interactables?.chestCost === "function" ? run.interactables.chestCost() : 0,
      speciesId: p.speciesId,
      activeProfileId: profile.profileId,
      activeProfileName: profile.pokemonName,
      level: p.level || 1,
      hp: Math.round(p.hp || 0),
      maxHp: Math.round(p.maxHp || 1),
      pos: { x: Math.round(p.pos.x), z: Math.round(p.pos.z) },
      detectedMoveSlots: p.moveSlots || 3,
      effectiveMoveSlots: moveSlots,
      detectedVitSlots: vitSlots,
      ultReady: Boolean(run.ult?.ready),
      ultCharge: Math.round((run.ult?.charge || 0) * 100),
      rerolls: run.rerolls || 0,
      banishes: run.banishes || 0,
      skips: run.skips || 0,
      equippedMoves,
      equippedVits,
      mapCounts,
      allies: alliesTelemetry,
      allyCap: allyInfo.cap,
      modeCtx: (() => {
        const mc = getModeContext(run);
        return { mode: mc.mode, mutation: mc.mutationName, night: mc.night, danger: Math.round(mc.danger * 10) / 10, notes: mc.notes };
      })(),
      exp: run.expedition
        ? (() => {
            const ex = run.expedition;
            let next = null;
            try {
              next = ex.nextWindow?.() || null;
            } catch {}
            const tw = getExpTargetWindow(run, (p.hp / Math.max(1, p.maxHp)) * 100);
            return {
              time: Math.round(run.time || 0),
              win: ex.win ?? 0,
              target: tw.target,
              targetReason: tw.reason,
              goalsMet: Boolean(tw.goalsMet),
              bestRarity: tw.ls?.bestR ?? -1,
              carriedValue: Math.round(tw.ls?.value || 0),
              pocket: Boolean(ex.pocket),
              protection: (() => {
                const bu = expBestUnprotected(ex);
                const pv = ex.pocket ? expValueOf(ex, ex.pocket) : -1;
                const rn = EXP_RARITY_NAMES_EN.map((x) => _t(x));
                const pocketName = ex.pocket?.it ? `${ex.pocket.it.b}${ex.pocket.it.r != null ? ` (${rn[ex.pocket.it.r]})` : ""}` : null;
                if (!bu || bu.value <= pv * 1.05) return { ok: true, pocket: pocketName };
                return {
                  ok: false,
                  pocket: pocketName,
                  best: `${bu.inv.it.b}${bu.rarity >= 0 ? ` (${rn[bu.rarity]})` : ""}`,
                  where: bu.where === "gear" ? _t("equipped") : _t("in the bag")
                };
              })(),
              nextAt: next?.at ?? null,
              open: Boolean(ex.openExit),
              openLeft: Math.ceil(ex.openLeft || 0),
              channel: Math.floor(ex.channel || 0),
              bagFree: typeof ex.bagFree === "function" ? ex.bagFree() : null,
              crates: ex.cratesOpened || 0,
              vaultsLeft: ex.vaultsLeft ?? null,
              night: Boolean(ex.night)
            };
          })()
        : null,
      runAction: getRunAction(),
      objective: state.objective,
      lastDecision: state.lastDecision,
      ts: now
    };
  }

  // ============================================================================
  // ULTIMATE (R) — todos os modos
  // ----------------------------------------------------------------------------
  // Regra do jogo: ao lançar, o jogador fica INVENCÍVEL pela duração da Ultimate + 0,6 s e
  // a carga volta com abates. Então ela serve para dano em alvo forte E para salvar a vida.
  // Dispara quando estiver pronta e:
  //  • chefe (Guardião/Lendário/Mewtwo) a ≤ 15 m;
  //  • Dominante/Invocador/Alfa/guardião de Câmara/Alfa de Grieta a ≤ 12 m;
  //  • emergência: vida < 35% com inimigo colado ou golpe chegando (invencibilidade);
  //  • multidão: muitos inimigos perto (limite menor nos modos perigosos);
  //  • Expedição: segurando o anel de extração com inimigos perto (protege a canalização).
  // ============================================================================
  function maybeFireUltimate(run, now) {
    const cs = getEffectiveCs(run);
    const u = run.ult;
    if (cs.autoUltimate === false || !u?.ready || (u.active ?? 0) > 0 || u.castPending) return;
    if (now - state.lastUltAt < 1200 || run.state !== "play" || run.player?.dead) return;
    const p = run.player.pos;
    const en = run.enemies;
    const hpPct = (run.player.hp / Math.max(1, run.player.maxHp)) * 100;
    let reason = null;

    const bi = run.boss?.alive ? run.boss.bossIndex : -1;
    if (bi >= 0 && en?.alive?.[bi] && Math.hypot(en.x[bi] - p.x, en.z[bi] - p.z) <= 15) reason = _t("boss");

    if (!reason && run.minibosses?.list?.length) {
      for (const m of run.minibosses.list) {
        const i = m?.i;
        if (Number.isInteger(i) && en?.alive?.[i] && Math.hypot(en.x[i] - p.x, en.z[i] - p.z) <= 12) {
          reason = _t("Dominant/Alpha");
          break;
        }
      }
    }

    let near4 = 0;
    let near9 = 0;
    if (en?.alive) {
      const n = Math.min(en.n || en.alive.length, en.alive.length);
      for (let i = 0; i < n; i++) {
        if (!en.alive[i] || (en.dying && en.dying[i] > 0)) continue;
        const d = Math.hypot(en.x[i] - p.x, en.z[i] - p.z);
        if (d < 4) near4++;
        if (d < 9) near9++;
      }
    }
    if (!reason && hpPct < 35) {
      const th = gatherThreats(run, p.x, p.z, now);
      if (near4 > 0 || threatCostAt(th, p.x, p.z, 0.3) > 0) reason = _t("low health (invincibility)");
    }
    const danger = getModeContext(run).danger;
    if (!reason && near9 >= (danger >= 1.3 || run.expedition ? 12 : 20)) reason = _t("crowd ({0})", near9);
    if (!reason && run.expedition?.channeling && near4 >= 3) reason = _t("protecting the extraction");
    if (!reason) return;

    state.lastUltAt = now;
    try {
      if (typeof u.fire === "function") u.fire();
      else tapKey(run, "KeyR", 90);
      state.lastDecision = _t("Ultimate (R): {0}", reason);
    } catch {}
  }

  // ============================================================================
  // FORMA MÁXIMA (F) — Temporada 4: Mega Evolução / Gigantamax / Dynamax
  // ----------------------------------------------------------------------------
  // run.forms: charges (0–3, ganhas nos Altares de Poder), ready, locked (Amizade < Nv. 5),
  // on/active (25 s). Ao transformar: +30% dano, +15% vel. de ataque, +50% PS (Dynamax/
  // Gigantamax) ou +20% dano crítico (Mega), pulsos de ataque e 1,65 s de invencibilidade.
  // Usa: no chefe; no Enxame Final; com vida baixa e inimigo perto; em multidão grande; e
  // com 3 cargas (cheio = cargas novas se perdem) quando houver inimigos perto.
  // ============================================================================
  function wantsPowerCharge(run, cs) {
    const f = run.forms;
    if (cs.autoMaxForm === false || !f || f.locked || f.megaSpent) return false;
    // Temporada 5: o limite de cargas vem de forms.cap (era sempre 3)
    return (f.charges ?? 0) < formCap(f);
  }

  function formCap(f) {
    const c = Number(f?.cap);
    return Number.isFinite(c) && c > 0 ? c : 3;
  }

  // Megaevolução/Reversão Primal (Temporada 5): depois de usada, a Mega não volta a carregar
  // na partida (megaSpent). Por isso ela fica guardada para chefe, Enxame Final ou emergência.
  function formIsMega(f) {
    try {
      return f.choice?.()?.kind === "mega";
    } catch {
      return false;
    }
  }

  function maybeFireMaxForm(run, now) {
    const cs = getEffectiveCs(run);
    const f = run.forms;
    if (cs.autoMaxForm === false || !f || f.locked || (f.charges ?? 0) <= 0 || f.on) return;
    if (f.ready === false) return;
    if (now - (state.lastFormAt || 0) < 1500 || run.state !== "play" || run.player?.dead) return;
    const p = run.player.pos;
    const en = run.enemies;
    const hpPct = (run.player.hp / Math.max(1, run.player.maxHp)) * 100;
    let reason = null;

    const bi = run.boss?.alive ? run.boss.bossIndex : -1;
    if (bi >= 0 && en?.alive?.[bi] && Math.hypot(en.x[bi] - p.x, en.z[bi] - p.z) <= 16) reason = _t("boss");
    if (!reason && run.mewtwo?.active) reason = "Mewtwo";

    let near5 = 0;
    let near10 = 0;
    if (en?.alive) {
      const n = Math.min(en.n || en.alive.length, en.alive.length);
      for (let i = 0; i < n; i++) {
        if (!en.alive[i] || (en.dying && en.dying[i] > 0)) continue;
        const d = Math.hypot(en.x[i] - p.x, en.z[i] - p.z);
        if (d < 5) near5++;
        if (d < 10) near10++;
      }
    }
    if (!reason && run.director?.finalSwarm && near10 >= 6) reason = _t("Final Swarm");
    if (!reason && hpPct < 35 && near5 > 0) reason = _t("low health (+HP and invincibility)");
    const danger = getModeContext(run).danger;
    const mega = formIsMega(f);
    if (!reason && !mega && near10 >= (danger >= 1.3 ? 18 : 28)) reason = _t("crowd ({0})", near10);
    // Cargas cheias: o Altar de Poder não carrega mais — gasta uma para não desperdiçar.
    const cap = formCap(f);
    if (!reason && !mega && f.charges >= cap && near10 >= 8) reason = _t("{0} charges (making room)", cap);
    if (!reason) return;

    state.lastFormAt = now;
    try {
      if (typeof f.fire === "function") f.fire();
      else tapKey(run, "KeyF", 90);
      state.lastDecision = _t("Max Form (F): {0}", reason);
    } catch {}
  }

  function stepAutoPlayForRun(run, now) {
    flushKeyReleases(run, now);
    if (!run || !run.player) return;

    if (!state.config.autoPlayEnabled) {
      resetStick(run);
      state.objective = _t("Auto-Play paused (Press Alt+A or turn it on in the panel)");
      return;
    }

    if (run.state !== "modal") state.modalStuck = null;
    if (run.state === "modal") {
      resetStick(run);
      solvePendingModal(now);
      modalFailSafe(run, now);
      const m = state.pendingModal;
      const left = Math.max(uiWaitLeft(now), m?.readyAt ? Math.max(0, Math.ceil((m.readyAt - now) / 1000)) : 0);
      state.objective = left > 0 ? _t("Reviewing the choice window… ({0}s)", left) : _t("Choosing an option in the upgrade/event window...");
    } else if (run.state === "play" && !run.player.dead) {
      if (isUserPressingMovementKeys(run)) {
        resetStick(run);
        state.objective = _t("Temporary manual control (release WASD to resume)");
      } else {
        const profile = getActiveProfile(run);
        maybeFireUltimate(run, now);
        maybeFireMaxForm(run, now);
        const objective = selectTacticalObjective(run, profile, now);
        // Lembra o destino "real" para a esquiva preferir essa direção
        if (!objective.isEscape && Number.isFinite(objective.x)) state.lastGoal = { x: objective.x, z: objective.z };
        state.objective = objective.label;

        const steer = computeSafeSteeringVector(run, objective, now);
        setWorldMoveDirection(run, steer.wx, steer.wz, steer.mag);
        tryObjectiveInteraction(run, objective, now);
      }
    } else {
      resetStick(run);
      state.objective = _t("Waiting for animation ({0})...", run.state);
    }
  }

  // Envolve run.update diretamente para aplicar stickX/stickY APÓS pad.update e blur/focus!
  // Círculos de perigo: o jogo telegrafa chuva de pedras, ataques de chefe, ondas da Grieta e
  // pousos de Alfa com run.vfx.telegraph(x, y, z, raio, cor, duração). Registramos cada um
  // para o bot sair da área antes do impacto.
  function wrapTelegraph(run) {
    const vfx = run?.vfx;
    if (!vfx || typeof vfx.telegraph !== "function" || vfx.__pbTele) return;
    vfx.__pbTele = true;
    const orig = vfx.telegraph.bind(vfx);
    vfx.telegraph = function (x, y, z, r, color, dur, ...rest) {
      try {
        const rad = Number(r);
        const life = Number(dur);
        if (Number.isFinite(x) && Number.isFinite(z) && rad > 0 && rad < 14) {
          const now = performance.now();
          state.dangerZones.push({ x, z, r: rad, until: now + (Number.isFinite(life) ? life : 1.2) * 1000 + 250 });
          if (state.dangerZones.length > 80) state.dangerZones.splice(0, state.dangerZones.length - 80);
        }
      } catch {}
      return orig(x, y, z, r, color, dur, ...rest);
    };
  }

  // Zonas a evitar agora: telegrafias ativas + perigos fixos da Sobrevivência (areia, lama...)
  function getActiveDangerZones(run, now) {
    state.dangerZones = state.dangerZones.filter((z) => z.until > now);
    const zones = state.dangerZones.slice();
    const hz = run?.endless?.hazards?.list;
    if (Array.isArray(hz)) {
      for (const h of hz) {
        const active = (h.age ?? 0) >= 1.2 && (h.age ?? 0) < 2 + (h.life ?? 0);
        if (active && Number.isFinite(h.x) && h.r > 0) zones.push({ x: h.x, z: h.z, r: h.r, hazard: true });
      }
    }
    return zones;
  }

  // ============================================================================
  // MAPA DE AMEAÇAS (todos os modos)
  // ----------------------------------------------------------------------------
  // Fontes lidas do jogo:
  //  • Círculos avisados: run.vfx.telegraph (chuva de pedras, slams, meteoros, saltos…)
  //  • Linhas do chefe: run.boss.lineStrike(x1,z1,x2,z2,largura,atraso…) (ex.: Ho-Oh) e a
  //    investida run.boss.charge (feixe de 22 m antes de avançar) — interceptadas aqui.
  //  • Poças do chefe (run.boss.pools) e perigos fixos da Sobrevivência.
  //  • Anéis do chefe (run.boss.waves): crescem 13 m/s; só acerta quem está no chão
  //    (altura < 1,3) → pular no instante em que a frente passa.
  //  • Projéteis hostis: run.projectiles (flags & 1) com posição/velocidade/raio → posição
  //    prevista no tempo em que o bot chegaria a cada ponto avaliado.
  // ============================================================================
  function wrapBossAttacks(run) {
    const boss = run?.boss;
    if (!boss || boss.__pbWrapped) return;
    boss.__pbWrapped = true;
    if (typeof boss.lineStrike === "function") {
      const orig = boss.lineStrike.bind(boss);
      boss.lineStrike = function (x1, z1, x2, z2, width, delay, ...rest) {
        try {
          if ([x1, z1, x2, z2].every(Number.isFinite)) {
            state.dangerLines.push({
              x1, z1, x2, z2,
              w: Math.max(0.6, Number(width) || 1.2),
              until: performance.now() + (Number(delay) || 0.8) * 1000 + 450
            });
          }
        } catch {}
        return orig(x1, z1, x2, z2, width, delay, ...rest);
      };
    }
    if (typeof boss.charge === "function") {
      const orig = boss.charge.bind(boss);
      boss.charge = function (idx, ...rest) {
        try {
          const en = run.enemies;
          const p = run.player.pos;
          const bx = en.x[idx];
          const bz = en.z[idx];
          const dx = p.x - bx;
          const dz = p.z - bz;
          const dl = Math.hypot(dx, dz) || 1;
          const tk = Number(boss.tk) || 1;
          state.dangerLines.push({
            x1: bx, z1: bz, x2: bx + (dx / dl) * 24, z2: bz + (dz / dl) * 24,
            w: 2.4,
            until: performance.now() + (0.75 * tk + 0.85) * 1000
          });
        } catch {}
        return orig(idx, ...rest);
      };
    }
  }

  function segDist(px, pz, l) {
    const vx = l.x2 - l.x1;
    const vz = l.z2 - l.z1;
    const len2 = vx * vx + vz * vz || 1;
    let t = ((px - l.x1) * vx + (pz - l.z1) * vz) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (l.x1 + vx * t), pz - (l.z1 + vz * t));
  }

  // Coleta ameaças relevantes perto do jogador (uma vez por quadro)
  function gatherThreats(run, px, pz, now) {
    wrapBossAttacks(run);
    const circles = getActiveDangerZones(run, now);
    for (const pool of run.boss?.pools || []) {
      if (Number.isFinite(pool.x)) circles.push({ x: pool.x, z: pool.z, r: (pool.r || 2.5) + 0.2, pool: true });
    }
    state.dangerLines = state.dangerLines.filter((l) => l.until > now);
    const lines = state.dangerLines.filter((l) => segDist(px, pz, l) < 16);
    const projs = [];
    const P = run.projectiles;
    if (P?.alive && P.flags) {
      const n = Math.min(P.n || 0, P.alive.length);
      for (let i = 0; i < n; i++) {
        if (!P.alive[i] || !(P.flags[i] & 1)) continue;
        const rx = px - P.x[i];
        const rz = pz - P.z[i];
        const d = Math.hypot(rx, rz);
        if (d > 16) continue;
        const vx = P.vx[i];
        const vz = P.vz[i];
        // ignora o que está se afastando
        if (d > 2 && rx * vx + rz * vz <= 0) continue;
        projs.push({ x: P.x[i], z: P.z[i], vx, vz, r: (P.rad[i] || 0.6) + 0.55 });
      }
    }
    return { circles, lines, projs, waves: run.boss?.waves || [] };
  }

  // Custo de estar no ponto (x,z) daqui a t segundos
  function threatCostAt(th, x, z, t) {
    let c = 0;
    for (const k of th.circles) if (Math.hypot(x - k.x, z - k.z) < k.r + 0.7) c += k.pool ? 0.8 : 1;
    for (const l of th.lines) if (segDist(x, z, l) < l.w + 0.4) c += 1.1;
    for (const p of th.projs) {
      // varre o caminho do projétil até t (pega quem cruza a trajetória)
      for (const s of [t * 0.5, t, t + 0.15]) {
        if (Math.hypot(x - (p.x + p.vx * s), z - (p.z + p.vz * s)) < p.r) {
          c += 0.9;
          break;
        }
      }
    }
    return c;
  }

  // Pula quando a frente de um anel do chefe está chegando (o anel só acerta no chão)
  function dodgeBossWaves(run, th, px, pz, now) {
    const player = run.player;
    for (const w of th.waves) {
      const d = Math.hypot(px - w.x, pz - w.z);
      const gap = d - w.r; // anel cresce ~13 m/s
      if (gap > 0 && gap < 2.4 && player.grounded && now - state.lastJumpAt > 300) {
        state.lastJumpAt = now;
        tapKey(run, "Space", 140);
        return true;
      }
    }
    return false;
  }

  // Fuga de áreas de perigo (círculos avisados, linhas do chefe, perigos fixos).
  // Escolhe, entre pontos seguros ao redor, o que fica MAIS PERTO DO OBJETIVO (ex.: a saída
  // na Expedição). Com keepIn (anel de extração / Corda), só aceita pontos dentro do anel.
  function dangerEscapeObjective(run, px, pz, now, opts = {}) {
    // Provas que falham se o jogador se mover / sair do lugar: não desvia
    const dk = run.dojo && !run.dojo.done ? run.dojo.key : null;
    if (dk === "statue" || dk === "circle" || (dk === "race" && run.dojo.holdT > 0)) return null;
    const zones = getActiveDangerZones(run, now);
    state.dangerLines = (state.dangerLines || []).filter((l) => l.until > now);
    const lines = state.dangerLines;
    const inDanger =
      zones.some((z) => Math.hypot(px - z.x, pz - z.z) < z.r + 0.9) ||
      lines.some((l) => segDist(px, pz, l) < l.w + 0.45);
    if (!inDanger) return null;
    const isLine = lines.some((l) => segDist(px, pz, l) < l.w + 0.45);

    const clearance = (x, z) => {
      let c = Infinity;
      for (const ln of lines) c = Math.min(c, segDist(x, z, ln) - ln.w);
      for (const Z of zones) c = Math.min(c, Math.hypot(x - Z.x, z - Z.z) - Z.r);
      return c;
    };
    const goal = opts.goal || state.lastGoal || null;
    const keepIn = opts.keepIn || null;
    let best = null;
    let fallback = null;
    for (let a = 0; a < 24; a++) {
      const ang = (a / 24) * Math.PI * 2;
      const cx = Math.cos(ang);
      const cz = Math.sin(ang);
      for (const r of [1.2, 2, 3, 4.2, 5.6, 7.2, 9]) {
        const tx = px + cx * r;
        const tz = pz + cz * r;
        if (keepIn && Math.hypot(tx - keepIn.x, tz - keepIn.z) > keepIn.r - 0.6) continue;
        const cl = clearance(tx, tz);
        if (!fallback || cl > fallback.cl) fallback = { x: tx, z: tz, cl };
        if (cl < 0.45) continue;
        // custo = caminho a andar + distância ao objetivo − um pouco de folga extra
        const cost = r + (goal ? Math.hypot(tx - goal.x, tz - goal.z) * 0.55 : 0) - Math.min(cl, 3) * 0.4;
        if (!best || cost < best.cost) best = { x: tx, z: tz, cost };
      }
    }
    const pick = best || fallback;
    if (!pick) return null;
    return {
      mode: "goto",
      x: pick.x,
      z: pick.z,
      stopDist: 0.3,
      isEscape: true,
      label: isLine
        ? _t("Dodging the boss's attack line{0}!", goal ? " (toward the objective)" : "")
        : _t("Dodging a marked impact area{0}!", goal ? " (toward the objective)" : "")
    };
  }

  // ============================================================================
  // EXPEDIÇÃO — MODO FUGA: no último voo, com o anel do voo escolhido aberto, com a Corda
  // ativa ou com o voo escolhido chegando, TUDO é ignorado (botim, caixas, câmaras, curas,
  // capturas): o único objetivo é a saída. A esquiva continua, mas rumo à saída e, dentro do
  // anel, sem sair dele.
  // ============================================================================
  function expEscapeState(run, px, pz, hpPct) {
    const exp = run.expedition;
    if (!exp || exp.out || exp.lifting > 0) return null;
    const t = run.time || 0;
    const win = exp.win ?? 0;
    const tw = getExpTargetWindow(run, hpPct);
    if (exp.rope) return { goal: { x: exp.rope.x, z: exp.rope.z }, ring: { x: exp.rope.x, z: exp.rope.z, r: 5 }, why: _t("Escape Rope") };
    if (exp.openExit && win >= tw.target) {
      return { goal: { x: exp.openExit.x, z: exp.openExit.z }, ring: { x: exp.openExit.x, z: exp.openExit.z, r: EXP_RING }, why: tw.reason };
    }
    let nw = null;
    try {
      nw = exp.nextWindow?.() || null;
    } catch {}
    if (!nw?.exit) return null;
    const d = Math.hypot(nw.exit.x - px, nw.exit.z - pz);
    const last = win >= expLastIdx() || nw.last;
    const soon = win >= tw.target && nw.at - t <= d / 6 + 25;
    if (last || soon) {
      return { goal: { x: nw.exit.x, z: nw.exit.z }, ring: null, why: last ? _t("last flight: just escape") : tw.reason, nextAt: nw.at, last };
    }
    return null;
  }

  function expEscapeObjective(run, profile, px, pz, hpPct, now) {
    const es = expEscapeState(run, px, pz, hpPct);
    if (!es) return null;
    const inRing = es.ring && Math.hypot(px - es.ring.x, pz - es.ring.z) < es.ring.r;
    const dodge = dangerEscapeObjective(run, px, pz, now, { goal: es.goal, keepIn: inRing ? es.ring : null });
    if (dodge) return { ...dodge, ringHold: inRing ? es.ring : null, label: _t("{0} · escape: {1}", dodge.label, es.why) };
    const exp = run.expedition;
    const urgent = expeditionObjective(run, profile, px, pz, hpPct, now, true);
    if (urgent) return urgent;
    const d = Math.hypot(es.goal.x - px, es.goal.z - pz);
    const left = es.nextAt != null ? Math.max(0, Math.ceil(es.nextAt - (run.time || 0))) : null;
    return {
      mode: "goto",
      x: es.goal.x,
      z: es.goal.z,
      stopDist: es.ring ? EXP_RING - 2.2 : EXP_RING + 1,
      label: _t("Expedition — ESCAPE: heading to the exit ({0}m{1} · {2})", Math.round(d), left != null ? ` · flight in ${left}s` : "", es.why)
    };
  }

  function wrapRun(run) {
    if (!run || typeof run.update !== "function") return;
    wrapTelegraph(run);
    if (run.__pbRunStepRef) {
      run.__pbRunStepRef = stepAutoPlayForRun;
      return;
    }
    run.__pbRunStepRef = stepAutoPlayForRun;
    const origUpdate = run.update.bind(run);
    run.update = function (dt) {
      try {
        if (typeof run.__pbRunStepRef === "function") {
          run.__pbRunStepRef(this, performance.now());
        }
      } catch (err) {
        console.warn("[PokéBonk Auto-Play] Step error:", err);
      }
      return origUpdate(dt);
    };
  }

  // ============================================================================
  // 6. AUTO-LIGA: encadeia partidas para liberar/capturar membros da Liga
  // ============================================================================
  function getLeaguePrefs() {
    const lg = state.config.league || {};
    return {
      targetId: Number.isInteger(lg.targetId) ? lg.targetId : null,
      farmMode: ["standard", "endless", "mutation"].includes(lg.farmMode) ? lg.farmMode : "standard",
      farmTier: [0, 1, 2].includes(Number(lg.farmTier)) ? Number(lg.farmTier) : 0,
      species: Number.isInteger(lg.species) ? lg.species : null,
      goals: {
        tasks: lg.goals?.tasks !== false,
        mutation: lg.goals?.mutation !== false,
        event: lg.goals?.event !== false,
        league: lg.goals?.league !== false
      },
      goalOrder: Array.isArray(lg.goalOrder) ? lg.goalOrder : null,
      eventFarm: Boolean(lg.eventFarm),
      mutation: readDailyMutation(),
      manual: readManualRun(),
      buyShinyStone: lg.buyShinyStone === true,
      eventInfo: readActiveEvent(),
      // Espécies com perfil cadastrado (o bot joga melhor com elas)
      profileSpecies: Object.values(getAllProfiles()).flatMap((pr) =>
        [pr.rootSpeciesId, ...(Array.isArray(pr.familyIds) ? pr.familyIds : [])].filter(Number.isInteger)
      )
    };
  }

  // ----------------------------------------------------------------------------
  // PARTIDA MANUAL: o usuário escolhe modo/bioma/dificuldade/Pokémon e metas da partida.
  // Metas seguram o Guardião de cada zona até a cota da zona (KOs e ouro repartidos
  // pelas 3 zonas; nível, alfas e evoluções contam no Guardião da Zona 3). O prazo
  // seguro da zona ganha +45 s enquanto falta meta; depois disso segue e avisa.
  // ----------------------------------------------------------------------------
  const MANUAL_MODES = ["standard", "endless", "mutation", "expedition"];
  function manualCfg() {
    const m = state.config.league?.manual || {};
    const g = m.goals || {};
    const num = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
    return {
      enabled: m.enabled === true,
      when: m.when === "now" ? "now" : "idle",
      mode: MANUAL_MODES.includes(m.mode) ? m.mode : "standard",
      biome: typeof m.biome === "string" && m.biome ? m.biome : null,
      tier: num(m.tier, 2),
      species: Number.isInteger(m.species) && m.species > 0 ? m.species : null,
      goals: {
        kills: num(g.kills, 1e7),
        level: num(g.level, 100),
        alphas: num(g.alphas, 100),
        evolutions: num(g.evolutions, 10),
        gold: num(g.gold, 1e7),
        minutes: num(g.minutes, 600),
        stage: num(g.stage, 4),
        win: g.win === true
      },
      repeat: num(m.repeat ?? 1, 999),
      played: num(m.played, 1e6),
      onDone: m.onDone === "abandon" ? "abandon" : "continue",
      ignoreSwarm: m.ignoreSwarm === true
    };
  }

  function hasManualGoals(goals) {
    return Boolean(goals && (goals.kills || goals.level || goals.alphas || goals.evolutions || goals.gold || goals.minutes || goals.stage || goals.win));
  }

  function fmtInt(n) {
    return Math.round(n).toLocaleString(I18N.lang);
  }

  function manualGoalsText(goals) {
    const parts = [];
    if (goals.kills) parts.push(`${fmtInt(goals.kills)} KOs`);
    if (goals.level) parts.push(_t("Lv {0}", goals.level));
    if (goals.alphas) parts.push(_t("{0} alphas", goals.alphas));
    if (goals.evolutions) parts.push(_t("{0} evolutions", goals.evolutions));
    if (goals.gold) parts.push(_t("{0} gold", fmtInt(goals.gold)));
    if (goals.minutes) parts.push(`${goals.minutes} min`);
    if (goals.stage) parts.push(goals.stage >= 4 ? _t("reach the Shrine") : _t("reach Zone {0}", goals.stage));
    if (goals.win) parts.push(_t("win"));
    return parts.join(" · ");
  }

  function readManualRun() {
    const m = manualCfg();
    if (!m.enabled) return null;
    const left = m.repeat === 0 ? Infinity : m.repeat - m.played;
    const goalsTxt = hasManualGoals(m.goals) ? manualGoalsText(m.goals) : _t("no goals");
    const count = m.repeat === 0
      ? _t("run {0}, nonstop", m.played + 1)
      : _t("{0} of {1}", Math.min(m.played + 1, m.repeat), m.repeat);
    return { ...m, active: left > 0, why: `${_t("Manual run")} (${count}): ${goalsTxt}` };
  }

  // Valores atuais das metas na partida
  function manualGoalRows(run, goals) {
    const st = run?.stats || {};
    const stage = run?.sanctuary ? 4 : Number(run?.stage) || 1;
    const rows = [];
    const add = (key, label, cur, goal, txt) => rows.push({ key, label, cur, goal, ok: cur >= goal, txt });
    const pair = (c, g) => `${c}/${g}`;
    const pairN = (c, g) => `${fmtInt(c)}/${fmtInt(g)}`;
    if (goals.kills) add("kills", "KOs", Number(st.kills) || 0, goals.kills, pairN);
    if (goals.level) add("level", _t("Lv"), Number(run?.player?.level) || 1, goals.level, pair);
    if (goals.alphas) add("alphas", _t("Alphas"), Number(st.alphas) || 0, goals.alphas, pair);
    if (goals.evolutions) add("evolutions", _t("Evol."), Number(st.evolutions) || 0, goals.evolutions, pair);
    if (goals.gold) add("gold", _t("Gold"), Number(st.gold) || 0, goals.gold, pairN);
    if (goals.minutes) {
      const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
      add("minutes", _t("Time"), Number(run?.time) || 0, goals.minutes * 60, (c, g) => `${mmss(c)}/${mmss(g)}`);
    }
    if (goals.stage) {
      const z = (n) => (n >= 4 ? "★" : `Z${n}`);
      add("stage", _t("Zone"), stage, goals.stage, (c, g) => `${z(c)}/${z(g)}`);
    }
    return rows;
  }

  function manualGoalsSummary(run, goals) {
    const rows = manualGoalRows(run, goals);
    let text = rows.map((r) => `${r.ok ? "✓ " : ""}${r.label} ${r.txt(r.cur, r.goal)}`).join(" · ");
    if (goals.win) text = `${text}${text ? " · " : ""}${_t("win")}`;
    return { rows, text, allOk: rows.every((r) => r.ok) };
  }

  // Ação manual da partida atual (ou null)
  function activeManualAction() {
    const a = state.leagueRunner.activeAction;
    return a?.source === "manual" && hasManualGoals(a.goals) ? a : null;
  }

  // Cota das metas na zona atual (só modos com Guardião por zona: Clássico e Mutação)
  function manualZonePending(run) {
    const a = activeManualAction();
    if (!a || run.endless || run.expedition || run.sanctuary) return [];
    const stage = Math.min(3, Math.max(1, Number(run.stage) || 1));
    const frac = stage / 3;
    const pending = [];
    for (const r of manualGoalRows(run, a.goals)) {
      if (r.key === "stage" || r.key === "minutes") continue;
      const need = r.key === "kills" || r.key === "gold" ? Math.ceil(r.goal * frac) : stage === 3 ? r.goal : 0;
      if (need > 0 && r.cur < need) pending.push(`${_t("Goal")} ${r.label} ${r.txt(r.cur, need)}`);
    }
    return pending;
  }

  // Selo no topo do jogo com o progresso das metas da partida manual
  function updateManualPill(run) {
    const a = run && run.state !== "over" ? activeManualAction() : null;
    let el = document.getElementById("pb-goal-pill");
    if (!a) {
      if (el) el.style.display = "none";
      return null;
    }
    const sum = manualGoalsSummary(run, a.goals);
    if (!el) {
      if (!document.getElementById("pb-goal-pill-css")) {
        const st = document.createElement("style");
        st.id = "pb-goal-pill-css";
        st.textContent = `#pb-goal-pill{position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:2147483000;pointer-events:none;
          max-width:min(92vw,720px);padding:5px 12px;border-radius:999px;background:rgba(14,20,34,.88);border:1px solid rgba(255,212,59,.45);
          color:#f1f2fb;font:700 12px/1.3 "Segoe UI",system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 6px 18px rgba(0,0,0,.35)}
          #pb-goal-pill b{color:#ffd43b;margin-right:6px}
          #pb-goal-pill.pb-ok{border-color:rgba(61,220,132,.6)}`;
        document.head.append(st);
      }
      el = document.createElement("div");
      el.id = "pb-goal-pill";
      document.body.append(el);
    }
    el.style.display = "";
    el.classList.toggle("pb-ok", sum.allOk && !a.goals.win);
    el.replaceChildren();
    const b = document.createElement("b");
    b.textContent = _t("🎯 Goals");
    el.append(b, document.createTextNode(sum.text));
    return sum;
  }

  // Ao cumprir as metas com "abandonar": sai pelo mesmo fim de partida do botão Abandonar
  // do jogo (run.finish(false)), que conta como derrota.
  function manualAbandonCheck(run, now, sum) {
    const lr = state.leagueRunner;
    const a = activeManualAction();
    if (!a || !sum || a.onDone !== "abandon" || a.goals.win || !sum.allOk || run.state === "over") {
      lr.abandonAt = 0;
      return false;
    }
    if (!lr.abandonAt) lr.abandonAt = now + 1500 + humanDelayMs();
    if (now < lr.abandonAt) {
      lr.status = _t("Goals met: abandoning the run…");
      return true;
    }
    lr.abandonAt = 0;
    try {
      if (typeof run.finish === "function") {
        run.finish(false);
        lr.events.push({ at: Date.now(), text: _t("⏹ Goals met: run abandoned") });
      }
    } catch (err) {
      console.warn("[PokéBonk League] Error abandoning the run:", err);
    }
    return true;
  }

  // Mutação do dia: o jogo numera os dias a partir de 12/10/2026 UTC (dia 1) e guarda em
  // profile.mutation = { day, paid } até onde o jogador chegou hoje (5 = vencida).
  // Se 3 partidas seguidas no dia não avançam, desiste até amanhã para não travar os outros objetivos.
  function readDailyMutation() {
    const meta = state.app?.meta;
    if (!meta?.profile || meta.account?.guest) return null;
    let now = Date.now();
    try {
      if (typeof meta.now === "function") now = meta.now();
    } catch {}
    const day = Math.floor((now - Date.UTC(2026, 9, 12)) / 864e5) + 1;
    const m = meta.profile.mutation;
    const paid = m?.day === day ? Number(m.paid) || 0 : 0;
    const tr = state.mutationTrack;
    if (!tr || tr.day !== day) state.mutationTrack = { day, tries: 0, paidAtLaunch: paid };
    else if (paid > tr.paidAtLaunch) {
      tr.tries = 0;
      tr.paidAtLaunch = paid;
    }
    const t = state.mutationTrack;
    return { day, paid, won: paid >= 5, gaveUp: t.tries >= 3 };
  }

  // Evento ativo: lista vem do servidor (app.backend.events()); progresso do Livro em
  // profile.events[id] = { pts, got, quests, c:{contador:valor} }; contratos em profile.exp.con.list.
  function readActiveEvent() {
    const app = state.app;
    let list = [];
    try {
      list = app?.backend?.events?.() || [];
    } catch {}
    if (!Array.isArray(list) || !list.length) return null;
    const now = Date.now();
    const toMs = (v) => (typeof v === "number" ? v : Date.parse(v));
    const live = list
      .map((e) => ({ ...e, _start: toMs(e.start), _end: toMs(e.end) }))
      .filter((e) => e.live || (Number.isFinite(e._start) && Number.isFinite(e._end) && now >= e._start && now < e._end))
      .sort((a, b) => (a._end || 0) - (b._end || 0));
    const ev = live[0] || null;
    if (!ev) return null;
    const prof = app?.meta?.profile || {};
    const st = prof.events?.[ev.id] || {};
    const exp = prof.exp || null;
    const name = typeof ev.name === "string" ? ev.name : String(ev.id);
    return {
      id: ev.id,
      name,
      mode: ev.mode || null,
      live: true,
      end: Number.isFinite(ev._end) ? ev._end : null,
      quests: Array.isArray(ev.quests)
        ? ev.quests.map((q) => ({ id: q.id, desc: typeof q.desc === "string" ? q.desc : q.id, counter: q.counter, goal: q.goal }))
        : null,
      counters: st.c || {},
      pts: st.pts ?? null,
      contracts: exp?.con?.list || [],
      overflow: Array.isArray(exp?.over) ? exp.over.length : 0
    };
  }

  // Resgata recompensas prontas (encargos, bônus e contratos da Expedição) e troca
  // (reroll) encargos que o bot não sabe cumprir. Só roda no menu.
  function claimAndRerollTasks(app, plan, now) {
    const lr = state.leagueRunner;
    const lg = state.config.league || {};
    // Uma ação por vez, cada uma depois de um atraso humano. Devolve true se agiu/esperando.
    if (!uiReady(now)) return true;
    const meta = app.meta;
    const trim = () => lr.events.length > 30 && lr.events.splice(0, lr.events.length - 30);
    for (const t of plan.tasks || []) {
      if (lg.autoClaim !== false && t.done && !t.claimed) {
        try {
          if (meta.claimTask(t.period, t.slot)) {
            state.lastDecision = _t("Claimed task: {0}", t.desc || t.name);
            lr.events.push({ at: Date.now(), text: _t("🎁 Claimed: {0}", t.desc || t.name) });
            lr.menuDirty = true;
            uiDone(now);
            trim();
            return true;
          }
        } catch {}
      }
      if (lg.autoReroll !== false && !t.bonus && !t.done && !t.supported && t.canReroll) {
        try {
          if (meta.rerollTask(t.period, t.slot)) {
            lr.events.push({ at: Date.now(), text: _t("🔄 Rerolled impossible task: {0}", t.desc) });
            lr.menuDirty = true;
            uiDone(now);
            trim();
            return true;
          }
        } catch {}
      }
    }
    // Temporada 5: recompensa diária de login, Passe da Temporada e Laços de Amizade.
    // claimPass(0)/claimBond(0) cobram tudo o que estiver pronto (como o botão "Cobrar (n)");
    // os três validam antes e não fazem nada quando não há o que cobrar.
    if (lg.autoClaim !== false && now - (state.extraClaimAt || 0) > 60000) {
      state.extraClaimAt = now;
      const tries = [
        ["claimLogin", [], _t("🎁 Daily reward collected")],
        ["claimPass", [0], _t("🎁 Pass rewards collected")],
        ["claimBond", [0], _t("🎁 Friendship Bond prizes collected")]
      ];
      for (const [fn, args, text] of tries) {
        if (typeof meta[fn] !== "function") continue;
        let got = null;
        try {
          got = meta[fn](...args);
        } catch {}
        if (got && (!Array.isArray(got) || got.length)) {
          state.lastDecision = text;
          lr.events.push({ at: Date.now(), text });
          lr.menuDirty = true;
          uiDone(now);
          trim();
          state.extraClaimAt = now - 50000; // pode haver mais: tenta de novo em ~10 s
          return true;
        }
      }
    }
    for (const c of plan.event?.contracts || []) {
      if (lg.autoClaim !== false && c.done && !c.paid && typeof meta.expAct === "function") {
        meta.expAct({ a: "claim", k: c.i }).then(
          () => {
            lr.events.push({ at: Date.now(), text: _t("🎁 Contract collected: {0}", c.desc) });
            lr.menuDirty = true;
          },
          () => {}
        );
        uiDone(now);
        return true; // um por vez (a lista é reindexada pelo servidor)
      }
    }
    return false;
  }

  function computeLeaguePlan(now, force = false) {
    const lr = state.leagueRunner;
    const meta = state.app?.meta;
    if (!meta?.profile || !window.__pbLeague) return null;
    if (!force && lr.lastPlan && now - lr.lastPlanAt < 1500) return lr.lastPlan;
    try {
      lr.lastPlan = window.__pbLeague.plan(meta, state.dex, getLeaguePrefs());
      lr.lastPlanAt = now;
    } catch (err) {
      console.warn("[PokéBonk League] Planner error:", err);
      lr.lastPlan = null;
    }
    return lr.lastPlan;
  }

  function waitFor(fn, timeoutMs, stepMs = 120) {
    return new Promise((resolve) => {
      const t0 = performance.now();
      const loop = () => {
        let v = null;
        try {
          v = fn();
        } catch {}
        if (v) return resolve(v);
        if (performance.now() - t0 > timeoutMs) return resolve(null);
        setTimeout(loop, stepMs);
      };
      loop();
    });
  }

  // Mutação do dia: o mapa/dificuldade/regras vêm de uma função interna do menu, então
  // navega pela própria interface: card "Mutação" → Jogar → (seleção de Pokémon) → Ir.
  async function startMutationViaMenu(app) {
    // Até a v0.10.2x havia um card próprio (button.mm-item.mutation). Agora a Mutação fica
    // dentro do botão "Modos" (button.mm-item.hub), que abre a lista .mh com .mh-pill:
    // [Revezamento, Mutação, Expedição]. A pílula não tem id: acha pelo texto "Muta…"
    // (Mutação/Mutation/Mutación…) e, se não achar, pela posição (2ª).
    const findMutationPill = () => {
      const pills = [...document.querySelectorAll(".mh .mh-pill:not(.off)")];
      if (!pills.length) return null;
      return pills.find((p) => /muta/i.test(p.querySelector("small")?.textContent || "")) || pills[1] || null;
    };
    const entry = await waitFor(
      () => document.querySelector("button.mm-item.mutation") || document.querySelector("button.mm-item.hub"),
      5000
    );
    if (!entry) return _t("Daily Mutation card / Modes button not found in the main menu.");
    await humanPause();
    if (entry.classList.contains("hub")) {
      if (!document.querySelector(".mh")) entry.click();
      const pill = await waitFor(findMutationPill, 5000);
      if (!pill) return _t("Daily Mutation not found in the Modes menu.");
      await humanPause();
      pill.click();
    } else {
      entry.click();
    }
    const play = await waitFor(() => document.querySelector("button.mu-play"), 5000);
    if (!play) return _t("The Mutation Play button didn't appear.");
    await humanPause();
    play.click();
    const go = await waitFor(() => document.querySelector("button.ls-go"), 5000);
    if (!go) return _t("The Pokémon selection screen didn't appear.");
    await humanPause();
    go.click();
    const started = await waitFor(() => app.run && app.run.state !== "over", 20000, 250);
    return started ? null : _t("The Mutation didn't start (the Pokémon may not be allowed today).");
  }

  // Bônus da Mochila para a partida. Variocolor pendente → Piedra Alba (garante um na Zona 1).
  // Se não houver na Mochila e o usuário permitir, compra na Loja com Pó Estelar.
  // Nada de preço/limite fixo aqui: meta.buyShop() aplica as regras ATUAIS do jogo (preço do
  // momento, limite diário, Mochila cheia, saldo) e devolve null (comprou) ou o motivo da recusa.
  // O preço pago é medido pela diferença de Pó Estelar antes/depois.
  async function prepareBoosts(app, action) {
    const meta = app.meta;
    const lg = state.config.league || {};
    const want = new Set(action.boosts || []);
    if (action.mode === "standard" && (action.wants || []).includes("shiny")) {
      const have = Number(meta.profile?.bag?.["shiny-stone"]) || 0;
      if (have > 0) want.add("shiny-stone");
      else if (lg.buyShinyStone === true && typeof meta.buyShop === "function") {
        const lr = state.leagueRunner;
        // Uma tentativa por dia de jogo se a Loja recusar (evita insistir a cada partida)
        const today = new Date().toDateString();
        if (lr.shinyBuyRefusedDay !== today) {
          await humanPause();
          const before = Number(meta.profile?.stardust) || 0;
          let err = _t("Purchase failed");
          try {
            err = meta.buyShop("shiny-stone");
          } catch (e) {
            err = String(e?.message || e);
          }
          if (err == null) {
            const paid = before - (Number(meta.profile?.stardust) || 0);
            want.add("shiny-stone");
            lr.events.push({ at: Date.now(), text: _t("🛒 Bought a Dawn Stone ({0})", paid > 0 ? `${paid} Stardust` : "Shop price") });
            await new Promise((r) => setTimeout(r, 600));
          } else {
            lr.shinyBuyRefusedDay = today;
            lr.events.push({ at: Date.now(), text: _t("🛒 The Shop refused the Dawn Stone: {0}", err) });
          }
        }
      }
    }
    if (lg.autoBag === true && (action.mode === "standard" || action.mode === "endless")) {
      await fillBag(meta, action, want, lg);
    }
    // Só envia o que realmente existe na Mochila (e, no Sobrevivência, o que o modo aceita)
    return [...want].filter((k) => (Number(meta.profile?.bag?.[k]) || 0) > 0 && (action.mode !== "endless" || BAG_ENDLESS_OK.has(k)));
  }

  // ---------------------------------------------------------------------------
  // Mochila automática: completa os espaços livres com os itens escolhidos no painel, na ordem
  // de prioridade. Só itens que não pedem escolha (Master Ball, Cebo e Piedra Eterna ficam de fora).
  // Espaços = 2 + melhoria "Mochila" do Laboratório. Preço base e limite diário são só para
  // estimar a reserva: quem decide de verdade é meta.buyShop() (null = comprou, senão o motivo).
  // ---------------------------------------------------------------------------
  const BAG_AUTO = new Set(["clover-sweet", "lucky-egg", "rare-candy", "amulet-coin", "honey"]);
  const BAG_ENDLESS_OK = new Set(["rare-candy", "lucky-egg", "amulet-coin", "everstone", "clover-sweet"]);
  const BAG_SHOP = { "rare-candy": [150, 4], "lucky-egg": [250, 4], "amulet-coin": [250, 4], honey: [450, 3], "clover-sweet": [350, 3] };
  const BAG_NAMES = {
    "clover-sweet": ["Confite Trébol", "Clover Sweet"],
    "lucky-egg": ["Huevo Suerte", "Lucky Egg"],
    "rare-candy": ["Caramelo Raro", "Rare Candy"],
    "amulet-coin": ["Moneda Amuleto", "Amulet Coin"],
    honey: ["Miel", "Honey"]
  };
  const bagName = (k) => (BAG_NAMES[k] ? _t(BAG_NAMES[k][1]) : k);

  async function fillBag(meta, action, want, lg) {
    const prof = meta.profile;
    if (!prof) return;
    const slots = Math.max(1, Math.min(8, 2 + (Number(prof.lab?.bag) || 0)));
    const order = (Array.isArray(lg.bagItems) ? lg.bagItems : ["clover-sweet", "lucky-egg", "rare-candy"]).filter((k) => BAG_AUTO.has(k));
    const lr = state.leagueRunner;
    const today = new Date().toDateString();
    if (lr.bagRefusedDay !== today) {
      lr.bagRefusedDay = today;
      lr.bagRefused = {};
    }
    const reserve = Math.max(0, Number(lg.buyReserve) || 0);
    const perDay = Math.max(1, Number(lg.buyPerDay) || 1);
    const used = [];
    const bought = [];
    for (const k of order) {
      if (want.size >= slots) break;
      if (want.has(k)) continue;
      if (action.mode === "endless" && !BAG_ENDLESS_OK.has(k)) continue;
      let have = Number(prof.bag?.[k]) || 0;
      if (have <= 0 && lg.autoBuy === true && typeof meta.buyShop === "function" && !lr.bagRefused[k]) {
        const [base, daily] = BAG_SHOP[k] || [0, 0];
        let n = 0;
        try {
          n = Number(meta.shopBought?.()?.[k]) || 0;
        } catch {}
        const price = Math.round(base * (1 + 0.5 * n));
        const dust = Number(prof.stardust) || 0;
        if (n < Math.min(daily, perDay) && dust - price >= reserve) {
          await humanPause();
          let err = _t("Purchase failed");
          try {
            err = meta.buyShop(k);
          } catch (e) {
            err = String(e?.message || e);
          }
          if (err == null) {
            const paid = dust - (Number(meta.profile?.stardust) || 0);
            bought.push([bagName(k), paid > 0 ? paid : price]);
            have = Number(meta.profile?.bag?.[k]) || 1;
            await new Promise((r) => setTimeout(r, 400));
          } else {
            lr.bagRefused[k] = true; // não insiste hoje
            lr.events.push({ at: Date.now(), text: _t("🛒 The Shop refused {0}: {1}", bagName(k), err) });
          }
        }
      }
      if (have > 0) {
        want.add(k);
        used.push(bagName(k));
      }
    }
    if (bought.length) lr.events.push({ at: Date.now(), text: _t("🛒 Bought {0}", bought.map(([n, p]) => `${n} (${p} Stardust)`).join(", ")) });
    if (used.length) lr.events.push({ at: Date.now(), text: _t("🎒 Bag: {0}", used.join(" · ")) });
  }

  async function launchLeagueAction(app, action) {
    const meta = app.meta;
    try {
      meta.profile.lastSpecies = action.species;
    } catch {}
    if (action.mode === "mutation") {
      if (action.source === "mutation") {
        const tr = state.mutationTrack;
        if (tr) tr.tries++;
      }
      return startMutationViaMenu(app);
    }
    if (action.mode === "expedition") {
      const prepErr = await prepareExpedition(app, action);
      if (prepErr) return prepErr;
      await humanPause();
      const ok = await app.startRun({ species: action.species, biome: "wilds", tier: 0, mode: "expedition" });
      return ok ? null : _t("The Expedition didn't start (event closed, PC overflowing or no connection).");
    }
    if (action.mode === "bossrush") {
      // O jogo força Isla Nueva, nível 0 e sem Mochila; exige Pokémon da Liga
      await humanPause();
      const ok = await app.startRun({ species: action.species, mode: "bossrush" });
      return ok ? null : _t("The Boss Rush didn't start (event closed, Pokémon not in the League or a saved run pending).");
    }
    try {
      if (action.biome) meta.profile.lastBiome = action.biome;
    } catch {}
    const boosts = await prepareBoosts(app, action);
    await humanPause(); // "clicar em Jogar"
    const ok = await app.startRun({
      species: action.species,
      biome: action.biome,
      tier: action.mode === "endless" ? 0 : action.tier,
      boosts,
      mode: action.mode
    });
    return ok ? null : _t("The game refused to start the run.");
  }

  const MODE_LABELS_EN = {
    standard: "Classic",
    endless: "Survival",
    mutation: "Daily Mutation",
    expedition: "Expedition (Event)",
    bossrush: "Boss Rush (Event)"
  };
  const modeLabel = (m) => _t(MODE_LABELS_EN[m] || m);

  // Ação que originou a partida atual (fixa durante a partida); se o usuário iniciou a
  // partida à mão, cai no plano corrente.
  function getRunAction() {
    const lr = state.leagueRunner;
    return lr.activeAction || lr.lastPlan?.action || null;
  }

  // ============================================================================
  // LABORATÓRIO, ITENS E CONQUISTAS (Stardust) — só no menu, com AUTO ligado
  // ----------------------------------------------------------------------------
  // O jogo expõe no perfil (app.meta): buyLab(id) · buyItem(key) · claimQuest({id}) ·
  // claimable(). Os catálogos (melhorias, itens, conquistas) vêm dos próprios módulos do
  // jogo, lidos em tempo de execução pelo formato dos dados (os nomes exportados mudam a
  // cada versão). As listas abaixo só servem de reserva se a leitura falhar.
  // ============================================================================
  const QUEST_IDS_FALLBACK = ["win1","win2","win4","win6","winj","win8","runs10","runs100","tasks20","chest20","chest500","altar100","comet25","play10h","evo1","evo10","evo100","lvl30","lvl50","time20","k100","k1000","k10000","k100k","k1m","run5k","run10k","kj10k","ult1","ult1000","chain1k","alpha10","alpha250","react50","react1000","react10k","crit50k","boss1","boss100","leg1","leg25","legs4","zapdos3","mirror","flameout","mewdown","bell","celebi","hooh","tracks","legs8","hard1","hard4","night1","night4","champ1","champ4","hard8","night8","champ8","minimal","novit","lowhits","clutch","ascetic","roars","cap1","cap10","cap50","ally1","ally25","species20","shiny10","shiny50","fossils","dex151","league","dexj","dex251","catchk","catchj","catch251","birds","beasts","legends","startersj","babies","forms11","species50","species100","shinyj","looks25","looks100","crystal100","fuse1","fuseown","fuse3","fuse50","end10","end30","endmt","end60","rift1","rift25","rift100","riftlg","relic50","reliclg","surge10","surgelg","jackpot","cursed","bonk","foresight","missingno","gyarados","returned"];
  const ITEM_PRICES_FALLBACK = {"soda-pop":150,"repel":150,"white-flute":150,"binding-band":200,"metronome":200,"smooth-rock":250,"adrenaline-orb":250,"awakening":250,"old-rod":300,"burn-heal":300,"ice-heal":300,"metal-powder":300,"lemonade":250,"secret-key":300,"gold-teeth":300,"max-repel":300,"x-accuracy":250,"macho-brace":350,"focus-band":350,"kings-rock":400,"eviolite":400,"black-sludge":400,"lum-berry":450,"stick":500,"shed-shell":500,"razor-fang":550,"cell-battery":600,"bicycle":500,"iron-ball":500,"fresh-water":550,"full-heal":550,"guard-spec":600,"coin-case":600,"poke-doll":550,"dowsing-machine":600,"card-key":500,"focus-sash":900,"comet-shard":900,"fire-stone":1000,"thunder-stone":1000,"ice-stone":1000,"leaf-stone":1000,"protector":1100,"electirizer":1100,"revive":1200,"griseous-orb":1200,"reaper-cloth":1400,"thick-club":1100,"rage-candy-bar":1100,"silph-scope":1200,"ss-ticket":1200,"max-ether":1200,"water-stone":1000,"dome-fossil":1100,"moon-stone":2200,"silver-wing":2500,"sun-stone":2500,"adamant-orb":2800,"lustrous-orb":2800,"soul-dew":3000,"dawn-stone":3200,"rainbow-wing":3500,"poke-flute":3000,"tm-case":3200,"old-amber":3000};
  const gameCat = { lab: null, items: null, quests: null, loading: false, triedAt: -1e9 };

  function moduleUrls() {
    const urls = new Set();
    for (const el of document.querySelectorAll("script[type='module'][src], link[rel='modulepreload'][href]")) {
      const u = el.getAttribute("src") || el.getAttribute("href");
      if (u) urls.add(new URL(u, document.baseURI).href);
    }
    try {
      for (const e of performance.getEntriesByType("resource")) {
        if (/\/assets\/[^/?#]+\.js(\?|$)/.test(e.name) && new URL(e.name).origin === location.origin) urls.add(e.name);
      }
    } catch {}
    return [...urls].filter((u) => !/three-/i.test(u));
  }

  const isLabCat = (a) =>
    Array.isArray(a) && a.length >= 10 && a.every((e) => e && typeof e.id === "string" && Number.isFinite(e.max) && typeof e.cost === "function");
  const isItemCat = (a) =>
    Array.isArray(a) && a.length >= 20 && a.every((e) => e && typeof e.key === "string" && Number.isFinite(e.price) && Object.keys(e).length === 2);
  // Vitaminas (rules chunk): { key, name, icon, stat, per, kind: "mul"|"add", desc }
  const isVitCat = (a) =>
    Array.isArray(a) && a.length >= 10 && a.every((e) => e && typeof e.key === "string" && typeof e.stat === "string" && Number.isFinite(e.per) && (e.kind === "mul" || e.kind === "add"));
  const isQuestCat = (a) =>
    Array.isArray(a) && a.length >= 50 && a.every((e) => e && typeof e.id === "string" && Number.isFinite(e.goal) && Number.isFinite(e.reward));

  // Função do jogo que monta o menu principal (o jogo só lê Stardust/conquistas/Laboratório ao montar a tela).
  const isMainMenuFn = (v) => {
    if (typeof v !== "function" || v.length !== 1) return false;
    try {
      const s = Function.prototype.toString.call(v);
      return s.includes("mm-item") && s.includes(".claimable()") && s.includes(".tasksReady()");
    } catch {
      return false;
    }
  };

  // Depois de resgatar/comprar no menu, redesenha o menu principal para o saldo exibido ficar certo.
  // Só quando a tela atual É o menu principal (não tira o jogador de outra tela que ele abriu).
  function refreshMainMenu(app) {
    const lr = state.leagueRunner;
    if (!lr.menuDirty || !app?.meta?.profile || app.run || app.starting) return;
    if (!document.querySelector(".mm-item")) return;
    if (!gameCat.mainMenu) return;
    lr.menuDirty = false;
    try {
      gameCat.mainMenu(app);
    } catch (err) {
      console.warn("[PokéBonk] Could not refresh the menu:", err);
    }
  }

  // Catálogo p/ o editor de perfis do painel: espécies (até Hoenn), ataques, o que cada
  // espécie aprende e as vitaminas. Tudo lido do próprio jogo (nomes no idioma do jogo).
  async function buildGameCatalog() {
    const dex = state.dex;
    if (!dex?.moves || typeof dex.get !== "function") {
      return { ok: false, reason: _t("The game hasn't loaded its data yet. Open pokebonk.com and wait for the menu.") };
    }
    if (!gameCat.vits) {
      // Módulos já carregados pela página: import() devolve do cache
      await Promise.race([
        Promise.all(moduleUrls().map((u) => import(u).catch(() => null))).then((mods) => {
          for (const mod of mods) for (const v of Object.values(mod || {})) if (!gameCat.vits && isVitCat(v)) gameCat.vits = v;
        }),
        new Promise((r) => setTimeout(r, 1500))
      ]);
    }
    const list = Array.isArray(dex.pokemon) && dex.pokemon.length ? dex.pokemon : dex.all || [];
    const species = [];
    const learn = {};
    for (const p of list) {
      if (!p || !Number.isInteger(p.id) || p.id > 386) continue;
      species.push({ id: p.id, name: String(p.name || `#${p.id}`), types: Array.isArray(p.types) ? p.types : [], evoFrom: p.evoFrom ?? null });
      try {
        const ls = typeof dex.learnset === "function" ? dex.learnset(p.id) : dex.learnsets?.[p.id];
        if (Array.isArray(ls) && ls.length) learn[p.id] = ls.map((e) => (Array.isArray(e) ? [e[0], e[1]] : [e, 1]));
      } catch {}
    }
    const moves = [];
    for (const m of dex.moves.values()) {
      if (!m || !Number.isInteger(m.id)) continue;
      moves.push({ id: m.id, key: m.key || "", name: String(m.name || m.key || `#${m.id}`), type: m.type || "", cls: m.cls || "", power: Number(m.power) || 0, fusion: Boolean(m.fusion) });
    }
    const vitamins = (gameCat.vits || []).map((v) => ({ key: v.key, name: String(v.name || v.key), desc: String(v.desc || v.stat || "") }));
    return { ok: true, at: Date.now(), species, moves, learn, vitamins };
  }

  function loadGameCatalogs(now) {
    if (gameCat.loading || (gameCat.lab && gameCat.items && gameCat.quests && gameCat.mainMenu) || now - gameCat.triedAt < 60000) return;
    gameCat.loading = true;
    gameCat.triedAt = now;
    Promise.all(moduleUrls().map((u) => import(u).catch(() => null)))
      .then((mods) => {
        for (const mod of mods) {
          if (!mod) continue;
          for (const v of Object.values(mod)) {
            if (!gameCat.lab && isLabCat(v)) gameCat.lab = v;
            else if (!gameCat.items && isItemCat(v)) gameCat.items = v;
            else if (isQuestCat(v) && (!gameCat.quests || v.length > gameCat.quests.length)) gameCat.quests = v;
            else if (!gameCat.mainMenu && isMainMenuFn(v)) gameCat.mainMenu = v;
            else if (!gameCat.vits && isVitCat(v)) gameCat.vits = v;
          }
        }
      })
      .finally(() => {
        gameCat.loading = false;
      });
  }

  const labLevel = (meta, id) => Number(meta.profile?.lab?.[id]) || 0;
  const labEntry = (id) => gameCat.lab?.find((e) => e.id === id) || null;
  function labCost(id, lv) {
    try {
      const e = labEntry(id);
      return e ? Number(e.cost(lv)) : null;
    } catch {
      return null;
    }
  }
  function itemList() {
    if (gameCat.items) return gameCat.items.map((e) => ({ key: e.key, price: e.price }));
    return Object.entries(ITEM_PRICES_FALLBACK).map(([key, price]) => ({ key, price }));
  }
  function nextItem(meta) {
    const owned = new Set(meta.profile?.itemsOwned || []);
    return itemList()
      .filter((e) => !owned.has(e.key))
      .sort((a, b) => a.price - b.price)[0] || null;
  }

  // Primeiro passo da árvore ainda não concluído. A árvore é seguida em ordem: junta
  // Stardust para o passo atual em vez de gastar com os seguintes.
  function nextLabStep(meta, tree) {
    for (const st of tree || []) {
      if (!st || typeof st.id !== "string") continue;
      if (st.id === "items") {
        const it = nextItem(meta);
        if (it) return { kind: "item", id: it.key, cost: it.price };
        continue;
      }
      const e = labEntry(st.id);
      const max = e ? e.max : Infinity;
      const want = Math.min(Number(st.lv) || 1, max);
      const cur = labLevel(meta, st.id);
      if (cur < want) return { kind: "lab", id: st.id, lv: cur + 1, want, cost: labCost(st.id, cur) };
    }
    return null;
  }

  const questList = () => gameCat.quests || QUEST_IDS_FALLBACK.map((id) => ({ id }));

  // Devolve true quando agiu (ou está esperando o tempo humano para agir).
  function labChores(app, now) {
    const meta = app?.meta;
    const cfg = state.config.lab || {};
    if (!meta?.profile) return false;
    loadGameCatalogs(now);
    const lr = state.leagueRunner;
    const log = (t) => {
      lr.events.push({ at: Date.now(), text: t });
      if (lr.events.length > 30) lr.events.splice(0, lr.events.length - 30);
    };

    // 1) Conquistas prontas → Stardust
    if (cfg.claimQuests !== false && typeof meta.claimQuest === "function") {
      let ready = 0;
      try {
        ready = Number(meta.claimable?.()) || 0;
      } catch {}
      if (ready > 0 && now >= (lr.questFailUntil || 0)) {
        if (!uiReady(now)) return true;
        const before = Number(meta.profile.stardust) || 0;
        for (const q of questList()) {
          let ok = false;
          try {
            ok = meta.claimQuest(q);
          } catch {}
          if (ok) {
            const got = (Number(meta.profile.stardust) || 0) - before;
            const name = typeof q.name === "string" ? q.name : q.id;
            state.lastDecision = _t("Achievement claimed: {0}", name);
            log(_t("🏅 Achievement: {0}{1}", name, got > 0 ? ` (+${got} Stardust)` : ""));
            lr.menuDirty = true;
            uiDone(now);
            return true;
          }
        }
        // O jogo diz que há conquista pronta, mas nenhuma da lista conhecida foi aceita
        lr.questFailUntil = now + 10 * 60000;
      }
    }

    // 2) Próximo passo da árvore do Laboratório
    if (cfg.enabled === false || !Array.isArray(cfg.tree)) {
      lr.labNext = null;
      return false;
    }
    const step = nextLabStep(meta, cfg.tree);
    lr.labNext = step;
    if (!step) return false;
    const dust = Number(meta.profile.stardust) || 0;
    if (step.cost != null && dust < step.cost) return false; // juntando Stardust para este passo
    if (now < (lr.labFailUntil || 0)) return false;
    if (!uiReady(now)) return true;
    let ok = false;
    try {
      ok = step.kind === "item" ? meta.buyItem(step.id) : meta.buyLab(step.id);
    } catch {}
    if (ok) {
      const spent = dust - (Number(meta.profile.stardust) || 0);
      if (step.kind === "item") {
        state.lastDecision = _t("Lab: unlocked item {0}", step.id);
        log(_t("🧪 Item unlocked: {0} ({1} Stardust)", step.id, spent));
      } else {
        state.lastDecision = _t("Lab: {0} → Lv. {1}", step.id, step.lv);
        log(_t("🧪 Lab: {0} Lv. {1} ({2} Stardust)", step.id, step.lv, spent));
      }
      lr.menuDirty = true;
      uiDone(now);
      return true;
    }
    // Custo desconhecido e o jogo recusou: provavelmente falta Stardust; tenta de novo depois
    lr.labFailUntil = now + 60000;
    return false;
  }

  function labSnapshot(meta) {
    if (!meta?.profile) return null;
    const p = meta.profile;
    let claimable = 0;
    try {
      claimable = Number(meta.claimable?.()) || 0;
    } catch {}
    const items = itemList();
    const owned = new Set(p.itemsOwned || []);
    return {
      stardust: Number(p.stardust) || 0,
      levels: { ...(p.lab || {}) },
      costs: gameCat.lab ? Object.fromEntries(gameCat.lab.map((e) => [e.id, Array.from({ length: e.max }, (_, i) => labCost(e.id, i))])) : null,
      itemsOwned: items.filter((e) => owned.has(e.key)).length,
      itemsTotal: items.length,
      nextItem: nextItem(meta),
      claimable,
      next: state.leagueRunner.labNext || null,
      live: Boolean(gameCat.lab)
    };
  }

  function leagueTick(now) {
    const lr = state.leagueRunner;
    const lg = state.config.league || {};
    const app = state.app;
    if (!app?.run || !activeManualAction()) updateManualPill(null);

    if (now - lr.lastEmitAt > 2000) {
      lr.lastEmitAt = now;
      const p = computeLeaguePlan(now);
      if (p) {
        try {
          emit("LEAGUE", {
            ...window.__pbLeague.toPanel(p),
            runner: {
              status: lr.status,
              autoRun: Boolean(lg.autoRun),
              runsStarted: lr.runsStarted,
              activeAction: lr.activeAction,
              events: lr.events.slice(-12)
            },
            lab: labSnapshot(app?.meta)
          });
        } catch {}
      }
    }

    // No menu: Laboratório, conquistas e tarefas rodam SEMPRE (o AUTO PARTIDA só controla iniciar partidas).
    // Só o Alt + A (Auto-Play pausado) desliga tudo.
    if (state.config.autoPlayEnabled && app?.meta?.profile && !app.run && !app.starting && !lr.busy) {
      if (!lr.menuSince) {
        lr.menuSince = now;
        uiDone(now);
      }
      if (now - lr.menuSince > 1200) {
        if (labChores(app, now)) {
          lr.status = _t("In menu: Lab and achievements…");
          return;
        }
        if (!lg.autoRun && !(typeof app.saved === "function" && app.saved())) {
          const plan = computeLeaguePlan(now, true);
          if (plan && claimAndRerollTasks(app, plan, now)) {
            lr.status = _t("In menu: claiming rewards…");
            return;
          }
        }
        refreshMainMenu(app);
      }
    }

    if (!lg.autoRun || !state.config.autoPlayEnabled) {
      if (app?.meta?.profile && !app.run && !app.starting) refreshMainMenu(app);
      lr.status = !lg.autoRun
        ? _t("AUTO RUN off: won't start runs")
        : _t("Auto-Play paused (Alt + A)");
      lr.overSince = 0;
      return;
    }
    if (!app?.meta?.profile || lr.busy) return;

    const run = app.run;
    // Fim de partida: espera a tela de resumo e volta ao menu
    if (run && run.state === "over") {
      if (!lr.overSince) lr.overSince = now;
      const summary = document.querySelector(".sm-modal, .sm-foot");
      const waited = now - lr.overSince;
      lr.status = _t("Run over → returning to the menu...");
      if (!lr.overWaitMs) lr.overWaitMs = 1500 + humanDelayMs(); // olha o resumo antes de sair
      if ((summary && waited > lr.overWaitMs) || waited > 20000) {
        lr.overWaitMs = 0;
        lr.overSince = 0;
        lr.menuSince = now;
        const ma = activeManualAction();
        if (ma) {
          const sum = manualGoalsSummary(run, ma.goals);
          const ok = sum.allOk && (!ma.goals.win || run.victory);
          lr.events.push({
            at: Date.now(),
            text: ok ? _t("✓ Goals met: {0}", sum.text) : _t("✗ Goals not met: {0}", sum.text)
          });
        }
        // Última partida manual da contagem terminou: desliga a opção
        if (lr.activeAction?.source === "manual") {
          const mc = manualCfg();
          if (mc.enabled && mc.repeat > 0 && mc.played >= mc.repeat) {
            const m = state.config.league?.manual;
            if (m) m.enabled = false;
            emit("MANUAL_PLAYED", { played: mc.played, finished: true });
            lr.events.push({ at: Date.now(), text: _t("⏹ Manual run done: option turned off") });
          }
        }
        lr.activeAction = null;
        try {
          if (typeof app.hud?.onQuit === "function") app.hud.onQuit();
          else app.toMenu();
        } catch (err) {
          console.warn("[PokéBonk League] Error returning to the menu:", err);
        }
      }
      return;
    }
    lr.overSince = 0;
    if (run) {
      lr.menuSince = 0;
      lr.menuWaitMs = 0;
      const ma = activeManualAction();
      if (ma) {
        const sum = updateManualPill(run);
        if (manualAbandonCheck(run, now, sum)) return;
        lr.status = _t("In manual run: {0}", sum?.text || ma.why);
        return;
      }
      const p = lr.lastPlan;
      lr.status = p?.action ? _t("In run: {0}", p.action.why) : _t("In run");
      return;
    }

    if (app.starting) return;
    if (!lr.menuSince) {
      lr.menuSince = now;
      uiDone(now); // chegou ao menu: a 1ª interação também espera o tempo humano
    }
    if (!lr.menuWaitMs) lr.menuWaitMs = 1200; // só o menu terminar de carregar (a pausa humana vem antes de clicar em Jogar)
    if (now - lr.menuSince < lr.menuWaitMs) {
      lr.status = _t("In menu: preparing the next run...");
      return;
    }
    if (now < lr.failUntil) return;
    if (typeof app.saved === "function" && app.saved()) {
      lr.status = _t("There's a saved run: continue or discard it in the menu so the Auto-League can go on.");
      return;
    }

    const plan = computeLeaguePlan(now, true);
    if (!plan) return;
    if (claimAndRerollTasks(app, plan, now)) {
      lr.status = _t("In menu: claiming rewards…");
      return;
    }
    refreshMainMenu(app);
    if (!plan.action) {
      lr.status = plan.done ? `✓ ${plan.reason}` : plan.reason;
      return;
    }
    if (plan.action.blocked) {
      lr.status = _t("Blocked: {0}", plan.action.blocked);
      lr.failUntil = now + 15000;
      return;
    }

    lr.busy = true;
    const a = plan.action;
    lr.status = _t("Starting: {0} · {1} · {2} · {3}", modeLabel(a.mode), a.biomeName, a.tierName, a.speciesName);
    launchLeagueAction(app, a)
      .then((err) => {
        if (err) {
          lr.status = _t("Failed: {0}", err);
          lr.failUntil = performance.now() + 30000;
        } else {
          lr.runsStarted++;
          lr.menuSince = 0;
          lr.activeAction = a;
          if (a.source === "manual") {
            const m = state.config.league?.manual;
            const played = (Number(m?.played) || 0) + 1;
            if (m) m.played = played; // evita repetir antes do storage sincronizar
            emit("MANUAL_PLAYED", { played });
          }
          lr.events.push({ at: Date.now(), text: `▶ ${modeLabel(a.mode)} · ${a.biomeName} · ${a.speciesName} — ${a.why}` });
        }
      })
      .catch((err) => {
        lr.status = _t("Failed: {0}", String(err?.message || err));
        lr.failUntil = performance.now() + 30000;
      })
      .finally(() => {
        lr.busy = false;
      });
  }

  // ============================================================================
  // OVERLAY DA EXPEDIÇÃO (janela flutuante no jogo, arrastável, posição salva)
  // ----------------------------------------------------------------------------
  // • Ícones: assets do próprio jogo — assets/gear/<ícone>.png (lendários) ou
  //   assets/items/<ícone>.png, com fallback na Poké Ball (mesma regra do jogo).
  // • Nomes: a chave de texto do jogo (espanhol) passa pelo TRADUTOR DO PRÓPRIO JOGO:
  //   importamos o mesmo módulo i18n que a página já carregou (o navegador devolve a mesma
  //   instância, com o idioma escolhido). Item desconhecido → Pokédex de itens → chave.
  // • Raridade: cores do jogo (Comum, Incomum, Raro, Épico, Lendário; variocolor rosa).
  // ============================================================================
  const EXP_ITEM_INFO = {"choice-band":["Cinta Elegida"],"choice-specs":["Gafas Elegidas"],"quick-claw":["Garra Rápida"],"scope-lens":["Periscopio"],"wide-lens":["Lupa"],"life-orb":["Vidasfera"],"muscle-band":["Cinta Fuerte"],"razor-claw":["Garra Afilada"],"zoom-lens":["Telescopio"],"expert-belt":["Cinta Experto"],"kings-rock":["Roca del Rey"],"metronome":["Metrónomo"],"loaded-dice":["Dado Trucado"],"razor-fang":["Colmillo Agudo"],"focus-band":["Cinta Focus"],"assault-vest":["Chaleco Asalto"],"rocky-helmet":["Casco Dentado"],"leftovers":["Restos"],"shell-bell":["Campana Concha"],"bright-powder":["Polvo Brillo"],"metal-powder":["Polvo Metálico"],"eviolite":["Mineral Evolutivo"],"protector":["Protector"],"big-root":["Raíz Grande"],"light-clay":["Refleluz"],"amulet-coin":["Moneda Amuleto"],"lucky-egg":["Huevo Suerte"],"soothe-bell":["Cascabel Alivio"],"smoke-ball":["Bola Humo"],"dowsing-machine":["Zahorí"],"exp-share":["Repartir Exp"],"silph-scope":["Visor Silph"],"choice-scarf":["Pañuelo Elegido"],"poke-radar":["Pokéradar"],"coin-case":["Monedero"],"leg-moltres":["Pluma de Moltres","leg-moltres",1],"leg-zapdos":["Pluma de Zapdos","leg-zapdos",1],"leg-articuno":["Pluma de Articuno","leg-articuno",1],"leg-mewtwo":["Ojo de Mewtwo","leg-mewtwo",1],"leg-mew":["Cola de Mew","leg-mew",1],"leg-gyarados":["Colmillo de Gyarados","leg-gyarados",1],"leg-lapras":["Caparazón de Lapras","leg-lapras",1],"leg-kabutops":["Hoz de Kabutops","leg-kabutops",1],"leg-dragonite":["Escama de Dragonite","leg-dragonite",1],"leg-chansey":["Huevo de Chansey","leg-chansey",1],"leg-rhydon":["Cuerno de Rhydon","leg-rhydon",1],"leg-snorlax":["Baya de Snorlax","leg-snorlax",1],"leg-alakazam":["Cucharas de Alakazam","leg-alakazam",1],"leg-ditto":["Masa de Ditto","leg-ditto",1],"leg-arcanine":["Melena de Arcanine","leg-arcanine",1],"leg-cloyster":["Concha de Cloyster","leg-cloyster",1],"leg-aerodactyl":["Ámbar de Aerodactyl","leg-aerodactyl",1],"leg-gengar":["Esfera de Gengar","leg-gengar",1],"potion":["Poción"],"super-potion":["Hiperpoción"],"x-attack":["Ataque X"],"x-speed":["Velocidad X"],"revive":["Revivir"],"max-potion":["Poción Máxima"],"x-defense":["Defensa X"],"dire-hit":["Directo"],"full-heal":["Cura Total"],"escape-rope":["Cuerda Huida"],"stardust":["Polvo Estelar"],"nugget":["Pepita"],"star-piece":["Trozo Estrella"],"gold-teeth":["Dentadura de Oro"],"big-nugget":["Maxipepita"],"comet-shard":["Fragmento Cometa"]};
  const RARITY_COLORS = ["#c8ccd8", "#4ad86a", "#3aa0ff", "#b45aff", "#ff9a1a"];
  const SHINY_COLOR = "#ff6ad8";
  const SLOT_ORDER = [
    ["held", "Objeto"],
    ["band", "Banda"],
    ["charm", "Amuleto"],
    ["gem", "Potenciador"]
  ];
  const SLOT_EN = { held: "Held item", band: "Band", charm: "Charm", gem: "Booster" };
  const OVL_POS_KEY = "pbCompanion.expOverlay";
  const ovl = { el: null, body: null, sig: "", tr: null, trLoading: false, lastAt: 0 };

  // Tradutor do jogo (mesma instância do módulo i18n já carregado pela página)
  function loadGameTranslator() {
    if (ovl.tr || ovl.trLoading) return;
    ovl.trLoading = true;
    const link = [...document.querySelectorAll("link[href*='i18n-'], script[src*='i18n-']")][0];
    const href = link?.getAttribute("href") || link?.getAttribute("src");
    if (!href) {
      ovl.trLoading = false;
      return;
    }
    import(new URL(href, document.baseURI).href)
      .then((mod) => {
        // Acha a função de tradução SEM chamá-la às cegas (o módulo também exporta a função que
        // troca o idioma, que não pode ser acionada): é a de 1 parâmetro que monta RegExp de
        // modelos "{n}"; senão, a de 2 parâmetros que só consulta o dicionário (sem atribuições).
        const fns = Object.values(mod).filter((f) => typeof f === "function");
        const src = (f) => {
          try {
            return Function.prototype.toString.call(f);
          } catch {
            return "";
          }
        };
        const pick =
          fns.find((f) => f.length === 1 && /RegExp\(/.test(src(f)) && /\.exec\(/.test(src(f))) ||
          fns.find((f) => f.length === 2 && /\.replace\(/.test(src(f)) && !/=\s*null/.test(src(f)));
        if (pick) {
          ovl.tr = (s) => {
            try {
              const r = pick(s);
              return typeof r === "string" && r ? r : s;
            } catch {
              return s;
            }
          };
        }
      })
      .catch(() => {})
      .finally(() => {
        ovl.trLoading = false;
      });
  }

  function itemName(it) {
    const info = EXP_ITEM_INFO[it.b];
    if (info) return ovl.tr ? ovl.tr(info[0]) : info[0];
    try {
      const n = state.dex?.items?.[it.b]?.name;
      if (n) return n;
    } catch {}
    return String(it.b || "?").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function itemIcon(it) {
    const info = EXP_ITEM_INFO[it.b];
    const icon = info?.[1] || it.b;
    const folder = info?.[2] ? "gear" : "items";
    return new URL(`assets/${folder}/${icon}.png`, document.baseURI).href;
  }

  function ovlSavePos() {
    try {
      const r = ovl.el.getBoundingClientRect();
      localStorage.setItem(OVL_POS_KEY, JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top), min: ovl.el.classList.contains("pbx-min") }));
    } catch {}
  }

  function ovlCreate() {
    if (ovl.el?.isConnected) return;
    const style = document.createElement("style");
    style.id = "pb-exp-ovl-css";
    style.textContent = `
      #pb-exp-ovl{position:fixed;left:12px;top:120px;z-index:2147483000;width:250px;max-height:72vh;display:flex;flex-direction:column;
        background:rgba(14,20,34,.92);border:1px solid rgba(94,184,255,.35);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.45);
        color:#e6ebf5;font:12px/1.35 "Segoe UI",system-ui,sans-serif;user-select:none;backdrop-filter:blur(4px)}
      #pb-exp-ovl .pbx-hd{display:flex;align-items:center;gap:6px;padding:7px 9px;cursor:move;border-bottom:1px solid rgba(255,255,255,.08)}
      #pb-exp-ovl .pbx-hd b{flex:1;font-size:11px;letter-spacing:.6px;text-transform:uppercase;color:#8fd0ff}
      #pb-exp-ovl .pbx-hd span{font-size:11px;color:#8b97ad}
      #pb-exp-ovl .pbx-hd button{all:unset;cursor:pointer;color:#8b97ad;font-size:14px;line-height:1;padding:0 3px}
      #pb-exp-ovl .pbx-hd button:hover{color:#fff}
      #pb-exp-ovl .pbx-bd{overflow-y:auto;padding:4px 6px 8px}
      #pb-exp-ovl.pbx-min .pbx-bd{display:none}
      #pb-exp-ovl .pbx-sec{margin:8px 3px 3px;font-size:10px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:#5d6a82}
      #pb-exp-ovl .pbx-row{display:flex;align-items:center;gap:7px;padding:4px 5px;border-radius:8px}
      #pb-exp-ovl .pbx-row:nth-child(even){background:rgba(255,255,255,.03)}
      #pb-exp-ovl .pbx-ic{box-sizing:border-box;width:28px;height:28px;flex:0 0 28px;margin:0;padding:0;border-radius:7px;background:rgba(255,255,255,.05);display:grid;place-items:center;border:1px solid transparent;position:relative;overflow:hidden;animation:none;transform:none;box-shadow:none}
      #pb-exp-ovl .pbx-ic img{position:static;display:block;margin:0;width:24px;height:24px;max-width:none;max-height:none;object-fit:contain;image-rendering:pixelated;transform:none;filter:none;animation:none}
      #pb-exp-ovl .pbx-tx{min-width:0;flex:1}
      #pb-exp-ovl .pbx-nm{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      #pb-exp-ovl .pbx-mt{font-size:10.5px;color:#8b97ad;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      #pb-exp-ovl .pbx-tg{font-size:9.5px;font-weight:800;padding:1px 5px;border-radius:5px;white-space:nowrap}
      #pb-exp-ovl .pbx-tg.pbx-safe{background:rgba(61,220,132,.16);color:#3ddc84}
      #pb-exp-ovl .pbx-tg.pbx-risk{background:rgba(255,93,108,.16);color:#ff8a95}
      #pb-exp-ovl .pbx-empty{color:#5d6a82;font-style:italic;padding:3px 6px}
      #pb-exp-ovl .pbx-ft{padding:6px 9px;border-top:1px solid rgba(255,255,255,.08);font-size:11px;color:#8b97ad;display:flex;justify-content:space-between}
    `;
    if (!document.getElementById("pb-exp-ovl-css")) document.head.append(style);
    const el = document.createElement("div");
    el.id = "pb-exp-ovl";
    el.innerHTML = `<div class="pbx-hd"><b>${_t("Bag · Expedition")}</b><span class="pbx-cnt"></span><button class="pbx-tgl" title="${_t("Collapse/expand")}">▾</button></div><div class="pbx-bd"></div><div class="pbx-ft"><span class="pbx-val"></span><span class="pbx-pk"></span></div>`;
    document.body.append(el);
    ovl.el = el;
    ovl.body = el.querySelector(".pbx-bd");
    try {
      const pos = JSON.parse(localStorage.getItem(OVL_POS_KEY) || "null");
      if (pos) {
        el.style.left = `${Math.max(0, Math.min(innerWidth - 60, pos.x))}px`;
        el.style.top = `${Math.max(0, Math.min(innerHeight - 40, pos.y))}px`;
        if (pos.min) el.classList.add("pbx-min");
      }
    } catch {}
    // não deixa cliques/arrastes chegarem ao jogo
    for (const ev of ["mousedown", "pointerdown", "click", "wheel", "contextmenu"]) {
      el.addEventListener(ev, (e) => e.stopPropagation());
    }
    el.querySelector(".pbx-tgl").addEventListener("click", () => {
      el.classList.toggle("pbx-min");
      el.querySelector(".pbx-tgl").textContent = el.classList.contains("pbx-min") ? "▸" : "▾";
      ovlSavePos();
    });
    // arrastar pelo cabeçalho
    const hd = el.querySelector(".pbx-hd");
    hd.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      const r = el.getBoundingClientRect();
      const ox = e.clientX - r.left;
      const oy = e.clientY - r.top;
      hd.setPointerCapture(e.pointerId);
      const move = (m) => {
        el.style.left = `${Math.max(0, Math.min(innerWidth - 60, m.clientX - ox))}px`;
        el.style.top = `${Math.max(0, Math.min(innerHeight - 40, m.clientY - oy))}px`;
      };
      const up = () => {
        hd.removeEventListener("pointermove", move);
        hd.removeEventListener("pointerup", up);
        ovlSavePos();
      };
      hd.addEventListener("pointermove", move);
      hd.addEventListener("pointerup", up);
    });
    if (el.classList.contains("pbx-min")) el.querySelector(".pbx-tgl").textContent = "▸";
    loadGameTranslator();
  }

  function ovlRow(exp, inv, extra) {
    const it = inv.it;
    const col = it.sh ? SHINY_COLOR : RARITY_COLORS[it.r] ?? "#e6ebf5";
    const rn = EXP_RARITY_NAMES_EN.map((x) => _t(x));
    const meta = [];
    if (it.r != null) meta.push(it.sh ? _t("Shiny") : rn[it.r]);
    if (it.lv) meta.push(_t("Lv {0}", it.lv));
    if ((it.q ?? 1) > 1) meta.push(`×${it.q}`);
    const v = expValueOf(exp, inv);
    if (v > 0) meta.push(_t("value {0}", Math.round(v)));
    if (extra?.slot) meta.unshift(extra.slot);
    const row = document.createElement("div");
    row.className = "pbx-row";
    const ic = document.createElement("div");
    ic.className = "pbx-ic";
    ic.style.borderColor = it.r != null ? col : "transparent";
    const img = document.createElement("img");
    img.src = itemIcon(it);
    img.alt = "";
    img.onerror = () => {
      img.onerror = null;
      img.src = new URL("assets/items/poke-ball.png", document.baseURI).href;
    };
    ic.append(img);
    const tx = document.createElement("div");
    tx.className = "pbx-tx";
    const nm = document.createElement("div");
    nm.className = "pbx-nm";
    nm.style.color = col;
    nm.textContent = itemName(it);
    const mt = document.createElement("div");
    mt.className = "pbx-mt";
    mt.textContent = meta.join(" · ");
    tx.append(nm, mt);
    row.append(ic, tx);
    if (extra?.tag) {
      const tg = document.createElement("span");
      tg.className = `pbx-tg pbx-${extra.tag[0]}`;
      tg.textContent = extra.tag[1];
      row.append(tg);
    }
    return row;
  }

  function updateExpOverlay(now) {
    const lg = state.config.league || {};
    const run = state.app?.run || state.run;
    const exp = run && run.state !== "over" ? run.expedition : null;
    if (!exp || exp.out || lg.expOverlay === false) {
      if (ovl.el) ovl.el.style.display = "none";
      return;
    }
    if (now - ovl.lastAt < 400) return;
    ovl.lastAt = now;
    ovlCreate();
    ovl.el.style.display = "";
    const gear = exp.gear || {};
    const bag = exp.bag || [];
    const sig = JSON.stringify([
      SLOT_ORDER.map(([s]) => gear[s]?.ref || ""),
      exp.pocket?.ref || "",
      bag.map((b) => (b ? `${b.ref}:${b.it?.q ?? 1}:${b.it?.d ?? 100}` : "")),
      Boolean(ovl.tr),
      (state.app?.meta?.profile?.exp?.ins || []).length
    ]);
    if (sig === ovl.sig) return;
    ovl.sig = sig;
    const body = ovl.body;
    body.replaceChildren();
    const sec = (t) => {
      const d = document.createElement("div");
      d.className = "pbx-sec";
      d.textContent = t;
      body.append(d);
    };
    const empty = (t) => {
      const d = document.createElement("div");
      d.className = "pbx-empty";
      d.textContent = t;
      body.append(d);
    };
    sec(_t("Equipped"));
    let anyGear = false;
    for (const [slot, label] of SLOT_ORDER) {
      const g = gear[slot];
      if (!g?.it) continue;
      anyGear = true;
      const insured = expIsInsured(g);
      body.append(ovlRow(exp, g, { slot: _t(SLOT_EN[slot] || label), tag: insured ? ["safe", _t("insured")] : g.it.r >= 3 ? ["risk", _t("unprotected")] : null }));
    }
    if (!anyGear) empty(_t("none"));
    sec(_t("Safe pocket"));
    if (exp.pocket?.it) body.append(ovlRow(exp, exp.pocket, { tag: ["safe", _t("always returns")] }));
    else empty(_t("empty"));
    const used = bag.filter(Boolean);
    sec(_t("Bag ({0}/{1})", used.length, bag.length));
    if (!used.length) empty(_t("empty"));
    for (const b of used) body.append(ovlRow(exp, b, expIsInsured(b) ? { tag: ["safe", _t("insured")] } : null));
    ovl.el.querySelector(".pbx-cnt").textContent = `${used.length}/${bag.length}`;
    let total = 0;
    try {
      total = exp.carriedValue();
    } catch {}
    ovl.el.querySelector(".pbx-val").textContent = _t("Loot: {0}", Math.round(total));
    const pv = exp.pocket ? expValueOf(exp, exp.pocket) : 0;
    ovl.el.querySelector(".pbx-pk").textContent = pv ? _t("Pocket: {0}", Math.round(pv)) : "";
  }

  function tick(now) {
    if (hookDisposed) return;
    requestAnimationFrame(tick);

    try {
      leagueTick(now);
    } catch (err) {
      console.warn("[PokéBonk League] Runner error:", err);
    }
    try {
      updateExpOverlay(now);
    } catch (err) {
      console.warn("[PokéBonk] Expedition overlay error:", err);
    }

    const run = getActiveRun();
    if (run && !run.__pbRunStepRef) {
      stepAutoPlayForRun(run, now);
    }

    if (now - lastTelemetryAt >= 250) {
      lastTelemetryAt = now;
      emit("TELEMETRY", buildTelemetrySnapshot(now));
    }
  }

  // Atalho rápido no jogo: Alt + A liga/desliga o Auto-Play instantaneamente!
  const onKeyDown = (e) => {
    if (e.altKey && e.code === "KeyA" && !e.repeat) {
      e.preventDefault();
      state.config.autoPlayEnabled = !state.config.autoPlayEnabled;
      if (!state.config.autoPlayEnabled) {
        resetStick(getActiveRun());
      }
      emit("HOTKEY_TOGGLE", { enabled: state.config.autoPlayEnabled });
      try {
        state.app?.ui?.toast?.(
          state.config.autoPlayEnabled ? _t("🤖 Auto-Play ON (Alt+A)") : _t("⏸ Auto-Play OFF (Alt+A)"),
          null
        );
      } catch {}
    }
  };
  window.addEventListener("keydown", onKeyDown);

  // Recebe configurações e comandos da ponte (Side Panel -> Bridge -> Main)
  const onWindowMessage = (ev) => {
    if (ev.source !== window || !ev.data || ev.data.source !== CHANNEL_TO_MAIN) return;
    const { command, data } = ev.data;

    if (command === "SYNC_STATE") {
      if (data?.config) {
        const wasEnabled = state.config.autoPlayEnabled;
        state.config = {
          ...state.config,
          ...data.config,
          classicStrategy: {
            ...state.config.classicStrategy,
            ...(data.config.classicStrategy || {})
          }
        };
        if (wasEnabled && !state.config.autoPlayEnabled) {
          resetStick(getActiveRun());
        }
        const prevLang = I18N.lang;
        I18N.lang = I18N.resolve(state.config.lang);
        if (prevLang !== I18N.lang) {
          // Textos iniciais criados antes de saber o idioma do painel
          const retr = (v, k) => (v === I18N.t(prevLang, k, []) ? _t(k) : v);
          state.objective = retr(state.objective, "Waiting for a run...");
          state.leagueRunner.status = retr(state.leagueRunner.status, "Off");
        }
      }
      if (data?.customProfiles) {
        state.customProfiles = data.customProfiles;
      }
      return;
    }

    if (command === "GAME_CATALOG") {
      buildGameCatalog().then((result) => {
        emit("COMMAND_RESULT", { reqId: data?.reqId, result });
      }).catch((err) => {
        emit("COMMAND_RESULT", { reqId: data?.reqId, result: { ok: false, reason: String(err?.message || err) } });
      });
    }

    if (command === "SYNC_BUILD_PLAN") {
      syncNativeBuildPlan(data?.profileId).then((result) => {
        emit("COMMAND_RESULT", { reqId: data?.reqId, result });
      }).catch((err) => {
        emit("COMMAND_RESULT", { reqId: data?.reqId, result: { ok: false, reason: String(err?.message || err) } });
      });
    }
  };
  window.addEventListener("message", onWindowMessage);

  window.__pbMainCleanup = () => {
    // Shut down by another copy: flag it (a same-build reload clears the flag right after).
    try {
      document.documentElement.setAttribute("data-pb-dup", "1");
    } catch {}
    hookDisposed = true;
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("message", onWindowMessage);
  };

  // Preserva instâncias já capturadas em recarregamentos da extensão
  if (window.__pbApp) state.app = window.__pbApp;
  if (window.__pbRun) state.run = window.__pbRun;
  if (window.__pbDex) state.dex = window.__pbDex;

  // Clicking another app makes the game open its pause menu. While the game is still visible
  // on screen (second monitor, side by side) and Auto-Play is on, close it and keep playing.
  // Only when the window is NOT focused: a pause you open yourself with Esc stays open. A hidden
  // or minimised tab is left alone; nothing here changes what the page reports to the game.
  let pausedSince = 0;
  const focusPauseTimer = setInterval(() => {
    if (hookDisposed) return clearInterval(focusPauseTimer);
    const run = state.app?.run;
    const ok =
      run &&
      run.state === "paused" &&
      state.config.autoPlayEnabled &&
      state.licensed !== false &&
      document.visibilityState === "visible" &&
      !document.hasFocus() &&
      !run.coop &&
      !run.versus;
    if (!ok) {
      pausedSince = 0;
      return;
    }
    if (!pausedSince) pausedSince = performance.now();
    if (performance.now() - pausedSince < 1500) return;
    pausedSince = 0;
    try {
      if (typeof run.resume === "function") run.resume();
      if (run.state === "play") {
        state.objective = _t("Pause menu closed: the game window lost focus but is still visible");
        console.info("[PokéBonk] Pause menu closed (window unfocused, still visible).");
      }
    } catch (err) {
      console.warn("[PokéBonk] Could not close the pause menu:", err);
    }
  }, 1000);

  emit("MAIN_READY", { ts: performance.now() });
  requestAnimationFrame(tick);
})();
