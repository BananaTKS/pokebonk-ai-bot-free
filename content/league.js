// ============================================================================
// PLANEJADOR DA LIGA (MAIN world)
// ----------------------------------------------------------------------------
// Lê o progresso REAL dos desafios direto do perfil do jogo e decide qual é a
// próxima partida a jogar para liberar (e capturar) um Pokémon alvo.
//
// Mecânica do PokéBonk (extraída do bundle do jogo):
//  • meta.challengeProgress(id) → { parts:[{desc,counter,goal,value}], frac, done }
//  • meta.leagueReady()          → ids com todos os desafios cumpridos e ainda fora da Liga
//  • meta.inLeague(id)           → já capturado
//  • meta.biomeTier(bioma)       → -1 bloqueado; senão a maior dificuldade jogável (0 Normal,
//                                  1 Difícil, 2 Pesadilla). Vencer na dificuldade T libera T+1.
//  • Contadores especiais: league / kantoLeague / johtoLeague (nº de membros), birds (144-146),
//    beasts (243-245), tier_<bioma> (= biomeTier), tier_<bioma>_j / win_<bioma>[_j] /
//    boss_<bioma> / kills_<bioma>[_j] / beast_<id>_j, best_* (numa só partida), *_j (com
//    Pokémon de Johto). Os demais são cumulativos (kills, runs, slept, frozen...).
//  • Cada partida gera 1 encontro de captura aleatório entre os ids de leagueReady()
//    (exceto Mewtwo). Lendários aparecem no Santuário do bioma deles.
// ============================================================================
(() => {
  if (window.__pbLeague) return;

  const BIOME_CHAIN = ["forest", "desert", "coast", "glacier", "canela", "cave", "encina", "iris", "furia", "plateado", "mumu", "remolino", "arborada", "arrecipolis"];
  const BIOME_NAMES_EN = {
    forest: "Viridian Forest",
    desert: "Rocky Desert",
    coast: "Storm Coast",
    glacier: "Sky Glacier",
    canela: "Cinnabar Island",
    cave: "Cerulean Cave",
    encina: "Ilex Forest",
    iris: "Iris City",
    furia: "Lake of Rage",
    plateado: "Mt. Silver",
    mumu: "Moomoo Farm",
    remolino: "Whirl Grotto",
    arborada: "Route 119 & Fortree",
    arrecipolis: "Sootopolis City",
    wilds: "Wild Valley"
  };
  // Idioma: definido pelo page-hook.js (window.__pbI18n), que roda antes deste arquivo
  const _fill = (s, a) => (a.length && typeof s === "string" ? s.replace(/\{(\d+)\}/g, (m, i) => (Number(i) < a.length ? String(a[i]) : m)) : s);
  const _t = (s, ...a) => _fill(window.__pbI18n.t(window.__pbI18n.lang, s, a), a);
  // Game-written text (task descriptions, names) in the panel language; see gameText in page-hook.js.
  const _g = (s) => (typeof window.__pbI18n.game === "function" ? window.__pbI18n.game(s) : s);
  const TIER_NAMES_EN = ["Normal", "Hard", "Nightmare"];
  const tierName = (t) => (TIER_NAMES_EN[t] != null ? _t(TIER_NAMES_EN[t]) : String(t));
  // Lendário do Santuário de cada bioma
  const SANCTUARY_LEGEND = {
    forest: 151,
    desert: 146,
    coast: 145,
    glacier: 144,
    canela: 6,
    cave: 150,
    encina: 251,
    iris: 250,
    furia: 245,
    plateado: 244,
    mumu: 243,
    remolino: 249,
    arborada: 382,
    arrecipolis: 384
  };
  const LEGEND_BIOME = Object.fromEntries(
    Object.entries(SANCTUARY_LEGEND).map(([b, id]) => [id, b])
  );
  const BIRDS = [144, 145, 146];
  const BEASTS = [243, 244, 245];
  const MAX_DEX = 386; // Kanto + Johto + Hoenn (Temporada 5)
  const JOHTO_MAX = 251;

  // Tipo de Pokémon que mais ajuda em cada contador de status
  const COUNTER_TYPES = {
    slept: ["psychic", "grass", "fairy"],
    frozen: ["ice"],
    burned: ["fire"],
    paralyzed: ["electric"],
    electro: ["electric", "water"],
    soaked: ["water"],
    rainKills: ["water"],
    poisoned: ["poison"],
    confused: ["psychic"],
    reactions: ["water", "electric", "fire", "ice"],
    healed: ["water", "grass", "fairy", "normal"],
    berries: ["normal", "grass"]
  };

  const isJohto = (id) => id >= 152 && id <= JOHTO_MAX;
  const isHoenn = (id) => id > JOHTO_MAX && id <= MAX_DEX;
  // Sufixo de texto para requisitos "com Pokémon de Johto/Hoenn"
  const regionNote = (c) => (c.hoenn ? _t(" with a Hoenn Pokémon") : c.johto ? _t(" with a Johto Pokémon") : "");
  const biomeName = (b) => _t(BIOME_NAMES_EN[b] || b);

  function speciesName(dex, id) {
    try {
      return dex?.get?.(id)?.name || `#${id}`;
    } catch {
      return `#${id}`;
    }
  }

  function speciesTypes(dex, id) {
    try {
      const t = dex?.get?.(id)?.types;
      return Array.isArray(t) ? t : [];
    } catch {
      return [];
    }
  }

  // --------------------------------------------------------------------------
  // Snapshot dos membros da Liga com desafio
  // --------------------------------------------------------------------------
  function readMembers(meta, dex) {
    const ready = new Set(safe(() => meta.leagueReady(), []));
    const out = new Map();
    for (let id = 1; id <= MAX_DEX; id++) {
      let prog;
      try {
        prog = meta.challengeProgress(id);
      } catch {
        continue;
      }
      if (!prog || !Array.isArray(prog.parts) || !prog.parts.length) continue;
      const inLeague = safe(() => meta.inLeague(id), false);
      out.set(id, {
        id,
        name: speciesName(dex, id),
        inLeague,
        ready: !inLeague && ready.has(id),
        frac: Number(prog.frac) || 0,
        parts: prog.parts.map((p) => ({
          desc: typeof p.desc === "string" ? _g(p.desc) : String(p.counter),
          counter: String(p.counter),
          goal: Number(p.goal) || 0,
          value: Math.min(Number(p.goal) || 0, Number(p.value) || 0)
        }))
      });
    }
    return out;
  }

  function safe(fn, fallback) {
    try {
      const v = fn();
      return v === undefined ? fallback : v;
    } catch {
      return fallback;
    }
  }

  // --------------------------------------------------------------------------
  // Classificação de cada requisito
  // --------------------------------------------------------------------------
  function classify(counter, goal) {
    const r = classifyBase(counter, goal);
    // "_h" = jogando com um Pokémon de Hoenn (Temporada 5), como "_j" é com um de Johto
    return { ...r, hoenn: counter.endsWith("_h") || counter === "hoenn" };
  }

  function classifyBase(counter, goal) {
    const johto = counter.endsWith("_j") || counter === "johto";
    const base = /_[jh]$/.test(counter) ? counter.slice(0, -2) : counter;
    if (counter === "league") return { kind: "members", pool: "all" };
    if (counter === "kantoLeague") return { kind: "members", pool: "kanto" };
    if (counter === "johtoLeague") return { kind: "members", pool: "johto" };
    if (counter === "hoennLeague") return { kind: "members", pool: "hoenn" };
    if (counter === "johto" || counter === "hoenn") return { kind: "grind", johto, types: null, focus: "runs" };
    if (counter === "birds") return { kind: "species", list: BIRDS };
    if (counter === "beasts") return { kind: "species", list: BEASTS };
    let m = /^tier_([a-z]+)$/.exec(base);
    if (m) return { kind: "winTier", biome: m[1], tier: Math.max(0, goal - 1), johto };
    m = /^win_([a-z]+)$/.exec(base);
    if (m) return { kind: "winTier", biome: m[1], tier: 0, johto };
    m = /^(?:boss|kills)_([a-z]+)$/.exec(base);
    if (m) return { kind: "playBiome", biome: m[1], johto };
    m = /^beast_(\d+)$/.exec(base);
    if (m) return { kind: "playBiome", biome: "iris", johto: true };
    if (base === "maxTime" || base === "endlessTime" || base.startsWith("best_")) {
      const stat = base.replace(/^best_/, "");
      return { kind: "longRun", johto, types: COUNTER_TYPES[stat] || null, focus: stat };
    }
    if (base === "maxLevel") return { kind: "longRun", johto, types: null, prefer: "standard" };
    return { kind: "grind", johto, types: COUNTER_TYPES[base] || null, focus: base };
  }

  function biomeTier(meta, b) {
    return safe(() => meta.biomeTier(b), -1);
  }

  // Dificuldade pedida: a da tarefa; se a tarefa não exige nenhuma ("genérica"), a escolhida
  // pelo usuário em "Dificuldade p/ requisitos genéricos". Sempre limitada ao que o bioma já liberou.
  function wantTier(ctx, task) {
    if (task.tier) return task.tier;
    return task.generic ? Math.max(0, Math.min(2, Number(ctx.prefs.farmTier) || 0)) : 0;
  }

  // --------------------------------------------------------------------------
  // Resolve recursivamente o que falta para um membro entrar na Liga.
  // Retorna tarefas concretas (partidas) e a trilha de sub-alvos.
  // --------------------------------------------------------------------------
  function resolveMember(ctx, id, depth, visiting) {
    const m = ctx.members.get(id);
    if (!m || m.inLeague) return [];
    if (depth > 5 || visiting.has(id)) return [];
    visiting = new Set(visiting).add(id);

    if (m.ready) {
      const legendBiome = LEGEND_BIOME[id];
      if (legendBiome && id !== 150) {
        return resolveBiomeAccess(ctx, legendBiome, 0, false, depth, visiting, {
          type: "run",
          mode: "standard",
          biome: legendBiome,
          tier: 0,
          johto: false,
          captureTarget: id,
          mustWin: true,
          priority: 1,
          why: _t("Catch {0} at the Sanctuary ({1})", m.name, biomeName(legendBiome))
        });
      }
      return [{
        type: "run",
        mode: id === 150 ? "standard" : ctx.prefs.farmMode,
        biome: id === 150 && biomeTier(ctx.meta, "cave") >= 0 ? "cave" : null,
        tier: 0,
        generic: id !== 150,
        johto: false,
        captureTarget: id,
        priority: 1,
        why: id === 150
          ? _t("Catch {0} (Zone 2/3 event or the Cave Sanctuary)", m.name)
          : _t("Catch {0} (random encounter among the unlocked ones)", m.name)
      }];
    }

    const tasks = [];
    for (const part of m.parts) {
      if (part.value >= part.goal) continue;
      const c = classify(part.counter, part.goal);
      const label = `${m.name}: ${part.desc} (${fmt(part.value)}/${fmt(part.goal)})`;

      if (c.kind === "members") {
        const need = part.goal - part.value;
        const pool = [...ctx.members.values()].filter(
          (o) =>
            !o.inLeague &&
            o.id !== id &&
            !visiting.has(o.id) &&
            o.id !== 151 &&
            o.id !== 251 &&
            (c.pool === "all" || (c.pool === "johto" ? isJohto(o.id) : c.pool === "hoenn" ? isHoenn(o.id) : o.id <= 151))
        );
        pool.sort((a, b) => Number(b.ready) - Number(a.ready) || b.frac - a.frac);
        ctx.trail.push({ id, text: _t("{0} — {1} members to go", label, need) });
        for (const cand of pool.slice(0, Math.max(1, Math.min(need, 3)))) {
          tasks.push(...resolveMember(ctx, cand.id, depth + 1, visiting));
          if (tasks.length) break;
        }
        continue;
      }

      if (c.kind === "species") {
        ctx.trail.push({ id, text: label });
        for (const sid of c.list) {
          if (safe(() => ctx.meta.inLeague(sid), false)) continue;
          tasks.push(...resolveMember(ctx, sid, depth + 1, visiting));
          if (tasks.length) break;
        }
        continue;
      }

      if (c.kind === "winTier") {
        ctx.trail.push({ id, text: label });
        tasks.push(
          ...resolveBiomeAccess(ctx, c.biome, c.tier, c.johto, depth, visiting, {
            type: "run",
            mode: "standard",
            biome: c.biome,
            tier: c.tier,
            johto: c.johto,
            hoenn: c.hoenn,
            mustWin: true,
            priority: 3,
            why: _t("Win {0} on {1}{2} ({3})", biomeName(c.biome), tierName(c.tier), regionNote(c), m.name)
          })
        );
        continue;
      }

      if (c.kind === "playBiome") {
        ctx.trail.push({ id, text: label });
        tasks.push(
          ...resolveBiomeAccess(ctx, c.biome, 0, c.johto, depth, visiting, {
            type: "run",
            mode: "standard",
            biome: c.biome,
            tier: 0,
            johto: c.johto,
            hoenn: c.hoenn,
            priority: 4,
            why: _t("Play in {0}{1} ({2})", biomeName(c.biome), regionNote(c), m.name)
          })
        );
        continue;
      }

      if (c.kind === "longRun") {
        ctx.trail.push({ id, text: label });
        const mode = c.prefer || (ctx.prefs.farmMode === "mutation" ? "endless" : ctx.prefs.farmMode === "standard" ? "standard" : "endless");
        tasks.push({
          type: "run",
          mode,
          biome: null,
          tier: 0,
          generic: true,
          johto: c.johto,
          hoenn: c.hoenn,
          types: c.types,
          focus: c.focus,
          priority: 5,
          why: _t("Long run: {0} ({1})", part.desc, m.name)
        });
        continue;
      }

      ctx.trail.push({ id, text: label });
      tasks.push({
        type: "run",
        mode: ctx.prefs.farmMode,
        biome: null,
        tier: 0,
        generic: true,
        johto: c.johto,
        hoenn: c.hoenn,
        types: c.types,
        focus: c.focus,
        priority: 6,
        why: _t("Progress: {0} ({1})", part.desc, m.name)
      });
    }
    return tasks;
  }

  // Garante que o bioma (e a dificuldade) estejam liberados antes de usá-los
  function resolveBiomeAccess(ctx, biome, tier, johto, depth, visiting, task) {
    const bt = biomeTier(ctx.meta, biome);
    if (bt < 0) {
      const idx = BIOME_CHAIN.indexOf(biome);
      const prev = idx > 0 ? BIOME_CHAIN[idx - 1] : null;
      if (!prev || depth > 8) return [];
      ctx.trail.push({ id: null, text: _t("{0} locked → win {1} first", biomeName(biome), biomeName(prev)) });
      return resolveBiomeAccess(ctx, prev, 0, false, depth + 1, visiting, {
        type: "run",
        mode: "standard",
        biome: prev,
        tier: 0,
        johto: false,
        mustWin: true,
        priority: 2,
        why: _t("Unlock {0}: win {1} (Normal)", biomeName(biome), biomeName(prev))
      });
    }
    if (bt < tier) {
      ctx.trail.push({ id: null, text: _t("{0} in {1} locked → win on {2}", tierName(tier), biomeName(biome), tierName(tier - 1)) });
      return resolveBiomeAccess(ctx, biome, tier - 1, johto, depth + 1, visiting, {
        ...task,
        tier: tier - 1,
        mustWin: true,
        priority: 2,
        why: _t("Unlock {0} in {1}: win on {2}", tierName(tier), biomeName(biome), tierName(tier - 1))
      });
    }
    return [task];
  }

  function fmt(n) {
    return Number(n || 0).toLocaleString(window.__pbI18n.lang);
  }

  // --------------------------------------------------------------------------
  // Escolha do Pokémon para a partida
  // --------------------------------------------------------------------------
  // Status que o KIT INICIAL de cada membro da Liga aplica (gerado dos dados do jogo:
  // tabela de efeitos por ataque + status padrão por tipo — Gelo→congela, Fogo→queima,
  // Água→molha, Elétrico→paralisa, Psíquico→confunde, Veneno/Inseto→envenena).
  // F=freeze B=burn P=paralysis S=sleep T=poison C=confusion W=wet
  const KIT_STATUS = {"10":"T","13":"T","23":"T","25":"P","29":"T","35":"C","37":"BC","41":"T","43":"T","48":"T","54":"CW","58":"B","60":"CW","63":"C","72":"TW","77":"B","79":"BCS","81":"P","84":"C","86":"FW","88":"T","90":"F","96":"C","98":"W","100":"P","106":"B","107":"F","108":"P","109":"T","116":"W","118":"W","120":"CW","122":"C","123":"T","124":"F","125":"P","126":"B","127":"T","128":"C","129":"W","131":"FW","137":"P","138":"W","140":"W","142":"P","144":"F","145":"P","146":"B","150":"C","151":"C","155":"B","158":"FW","163":"C","165":"T","167":"T","170":"PW","172":"P","173":"C","174":"S","177":"C","179":"P","183":"CW","187":"CT","191":"BS","193":"T","194":"W","200":"B","201":"C","202":"C","203":"C","206":"P","207":"T","209":"P","211":"T","213":"CT","214":"T","215":"F","218":"BT","220":"F","222":"W","223":"W","225":"F","226":"W","228":"B","231":"BF","234":"C","237":"C","238":"F","239":"P","240":"B","241":"C","243":"P","244":"B","245":"FW","249":"W","250":"B"};
  // Contador de status → letra do kit + tipo que aplica o mesmo status no jogo
  const FOCUS_STATUS = {
    frozen: { code: "F", types: ["ice"] },
    burned: { code: "B", types: ["fire"] },
    paralyzed: { code: "P", types: ["electric"] },
    electro: { code: "P", types: ["electric"], also: "W" },
    slept: { code: "S", types: [] },
    poisoned: { code: "T", types: ["poison", "bug"] },
    confused: { code: "C", types: ["psychic"] },
    soaked: { code: "W", types: ["water"] },
    rainKills: { code: "W", types: ["water"] }
  };
  const STRENGTH_TASK = (task) => Boolean(task.mustWin || task.captureTarget != null && task.biome);

  function speciesData(dex, id) {
    try {
      return dex?.get?.(id) || null;
    } catch {
      return null;
    }
  }

  // Maior soma de atributos (BST) da linha evolutiva a partir desta espécie
  function lineBst(dex, id, depth = 0) {
    const d = speciesData(dex, id);
    let best = Number(d?.bst) || 0;
    if (depth > 3) return best;
    for (const map of [dex?.evolutions, dex?.johtoEvolutions]) {
      const next = map?.get?.(id);
      if (Array.isArray(next)) for (const n of next) best = Math.max(best, lineBst(dex, n.id ?? n, depth + 1));
    }
    return best;
  }

  // Quantas vezes a espécie evolui DENTRO de uma partida (0–2). No jogo, a evolução da partida
  // só segue dex.evolutions; as de Johto (ex.: Onix → Steelix) só "crescem" no Nv. 44, se a forma
  // já foi liberada, e não servem para encargos de evoluir.
  function runEvoDepth(dex, id, depth = 0) {
    if (depth >= 2) return 0;
    const next = dex?.evolutions?.get?.(id);
    if (!Array.isArray(next) || !next.length) return 0;
    return 1 + Math.max(...next.map((n) => runEvoDepth(dex, n.id ?? n, depth + 1)));
  }

  // Tipos de ATAQUE (dano) do kit inicial de cada membro da Liga (dados do jogo)
  const KIT_TYPES = {"10":"bug,flying","13":"poison,bug","16":"normal,flying","19":"normal,dark","21":"flying,normal,ground","23":"normal,poison","25":"electric","27":"normal,rock,ground","29":"fighting,poison","32":"normal,ground","35":"fairy,psychic","37":"fire,psychic","39":"normal","41":"bug,flying,poison","43":"grass","46":"normal,grass","48":"bug","50":"normal,ground","52":"normal,dark,fairy","54":"psychic,water","56":"fighting,ghost,ground","58":"fire,normal","60":"water,fighting","63":"psychic","66":"fighting","69":"normal,dark,grass","72":"water,poison","74":"rock,ground","77":"fire,flying","79":"water,psychic","81":"steel","83":"normal,flying,fighting","84":"flying,normal","86":"ice,water","88":"poison,ghost","90":"water,ice","92":"ghost","95":"rock,steel","96":"psychic,fighting","98":"normal,water","100":"electric","102":"normal,grass","104":"ground,ghost","106":"fighting,fire","107":"normal,ice,fighting","108":"normal,steel","109":"poison,normal","111":"rock,ground","113":"normal","114":"normal,grass","115":"normal,fighting","116":"water,dragon","118":"water,steel,grass","120":"water,steel,psychic","122":"fairy","123":"bug,flying","124":"ice,psychic","125":"electric","126":"fire","127":"fighting,bug","128":"dark,normal,ground","129":"normal,water","131":"water,ice","133":"normal,dark","137":"electric,normal","138":"normal,water,rock","140":"water,fighting,rock","142":"electric,flying,steel","143":"normal","144":"ice,flying","145":"electric","146":"fire,flying","147":"dragon","150":"psychic","151":"psychic,fighting,rock,fairy","152":"grass","155":"fire","158":"ice,water,dark","161":"normal,dark","163":"dark,ghost,flying","165":"fighting,bug","167":"bug,poison","170":"electric","172":"electric","173":"fairy,steel","174":"normal","175":"fairy","177":"psychic","179":"electric","183":"water,fairy","185":"fighting,rock","187":"bug,grass","190":"normal,dark","191":"grass","193":"normal,bug","194":"ground","198":"dark","200":"ghost","201":"normal,psychic","202":"fighting,psychic","203":"psychic,normal","204":"normal,bug,steel","206":"normal,dragon","207":"poison,flying,fighting,ground","209":"normal,fairy,fighting","211":"poison,normal","213":"bug","214":"fighting,bug","215":"dark,ice","216":"normal","218":"fire","220":"ice","222":"rock","223":"water,grass","225":"normal,ice","226":"water","227":"steel","228":"dark,fire","231":"ice,steel,ground","234":"psychic,normal","235":"normal","236":"fighting,normal","237":"fighting","238":"ice,psychic","239":"electric","240":"fire","241":"fighting,steel","243":"electric","244":"ground,fire","245":"water","246":"dark,rock","249":"normal,flying","250":"fire,flying","251":"grass"};

  // Inimigos por bioma (bundle): tipos comuns, tipos que aparecem no fim da partida,
  // os 3 guardiões e o lendário do Santuário.
  const BIOME_DATA = {
    forest: { types: ["grass", "bug", "normal", "flying"], late: ["fairy", "poison"], bosses: [123, 127, 34], legend: 151 },
    desert: { types: ["ground", "rock", "fighting"], late: ["steel", "fire"], bosses: [28, 105, 149], legend: 146 },
    coast: { types: ["water", "electric", "flying"], late: ["dragon", "steel"], bosses: [99, 130, 121], legend: 145 },
    glacier: { types: ["ice", "water", "psychic"], late: ["fairy", "dragon"], bosses: [87, 91, 131], legend: 144 },
    canela: { types: ["fire", "poison", "rock"], late: ["psychic", "water"], bosses: [78, 126, 136], legend: 6 },
    cave: { types: ["psychic", "rock", "ground"], late: ["poison", "electric"], bosses: [108, 113, 3], legend: 150 },
    encina: { types: ["bug", "fairy", "psychic"], late: ["grass", "dark"], bosses: [168, 214, 205], legend: 251 },
    iris: { types: ["ghost", "fire", "normal"], late: ["dark", "psychic"], bosses: [217, 229, 178], legend: 250 },
    furia: { types: ["water", "dragon", "poison"], late: ["dark", "flying"], bosses: [195, 171, 130], legend: 245 },
    plateado: { types: ["rock", "dark", "steel"], late: ["ice", "fighting"], bosses: [215, 227, 248], legend: 244 },
    mumu: { types: ["electric", "normal", "grass"], late: ["fighting", "fairy"], bosses: [241, 210, 181], legend: 243 },
    remolino: { types: ["water", "flying", "ice"], late: ["psychic", "fairy"], bosses: [186, 160, 199], legend: 249 },
    arborada: { types: ["grass", "water", "flying"], late: ["dark", "normal"], bosses: [289, 334, 254], legend: 382 },
    arrecipolis: { types: ["water", "dragon", "psychic"], late: ["ice", "steel"], bosses: [340, 350, 373], legend: 384 },
    wilds: { types: ["normal", "grass", "bug", "flying", "water", "ground", "rock", "fighting", "poison", "electric", "fire", "psychic", "ice"], late: ["dragon", "ghost"], bosses: [123, 127, 34], legend: null }
  };

  // Efetividade com a tabela do próprio jogo (dex.types.chart)
  function typeEff(dex, atk, defTypes) {
    const tt = dex?.types;
    const list = tt?.types;
    const chart = tt?.chart;
    if (!Array.isArray(list) || !Array.isArray(chart)) return 1;
    const ai = list.indexOf(atk);
    if (ai < 0) return 1;
    let m = 1;
    for (const d of defTypes) {
      const di = list.indexOf(d);
      if (di >= 0) m *= chart[ai]?.[di] ?? 1;
    }
    return m;
  }

  // Forma final da linha evolutiva (maior BST)
  function finalForm(dex, id, depth = 0) {
    let best = speciesData(dex, id);
    if (depth > 3) return best;
    for (const map of [dex?.evolutions, dex?.johtoEvolutions]) {
      const next = map?.get?.(id);
      if (!Array.isArray(next)) continue;
      for (const n of next) {
        if ((n.id ?? n) > MAX_DEX) continue; // só formas que existem no jogo (Kanto, Johto e Hoenn)
        const f = finalForm(dex, n.id ?? n, depth + 1);
        if (f && (!best || (f.bst || 0) > (best.bst || 0))) best = f;
      }
    }
    return best;
  }

  // Confronto contra os inimigos do bioma: ataque (efetividade dos tipos do kit) e defesa
  // (efetividade dos tipos inimigos contra os tipos do Pokémon). 1.0 = neutro.
  function biomeMatchup(ctx, id, biome, task) {
    const bd = BIOME_DATA[biome];
    if (!bd) return null;
    const dex = ctx.dex;
    const ff = finalForm(dex, id);
    const ownTypes = ff?.types || speciesTypes(dex, id);
    const atkTypes = [...new Set([...(KIT_TYPES[id] ? KIT_TYPES[id].split(",") : []), ...ownTypes])];
    const foes = [];
    for (const t of bd.types) foes.push({ types: [t], w: 1 });
    for (const t of bd.late) foes.push({ types: [t], w: 0.6 });
    const bossW = task.mustWin ? 2 : 1;
    for (const b of bd.bosses) {
      const bt = speciesTypes(dex, b);
      if (bt.length) foes.push({ types: bt, w: 1.2 * bossW, boss: true });
    }
    if (bd.legend && (task.mustWin || task.captureTarget === bd.legend)) {
      const lt = speciesTypes(dex, bd.legend);
      if (lt.length) foes.push({ types: lt, w: 2.5, boss: true });
    }
    let off = 0;
    let def = 0;
    let sw = 0;
    let bossOff = 0;
    let bossW2 = 0;
    for (const f of foes) {
      const o = Math.max(...atkTypes.map((a) => typeEff(dex, a, f.types)));
      const d = Math.max(...f.types.map((t) => typeEff(dex, t, ownTypes)));
      off += o * f.w;
      def += d * f.w;
      sw += f.w;
      if (f.boss) {
        bossOff += o * f.w;
        bossW2 += f.w;
      }
    }
    return {
      off: sw ? off / sw : 1,
      def: sw ? def / sw : 1,
      bossOff: bossW2 ? bossOff / bossW2 : 1
    };
  }

  // Nota de cada Pokémon da Liga para a tarefa (maior = melhor) + motivo legível
  function scoreSpecies(ctx, task, id) {
    const meta = ctx.meta;
    const dex = ctx.dex;
    const focus = task.focus || null;
    const why = [];
    let sc = 0;

    const ff = finalForm(dex, id);
    const st = ff?.stats || {};
    const offStat = Math.max(st.atk || 0, st.spa || 0);
    const bulk = ((st.hp || 0) + (st.def || 0) + (st.spd || 0)) / 3;
    const combat = offStat * 0.55 + bulk * 0.35 + (st.spe || 0) * 0.1; // ~50 a ~130
    const W = task.mustWin ? 2 : task.priority === 5 ? 1.4 : 1;
    sc += (combat - 60) * 1.6 * W;
    if (combat >= 95) why.push(_t("strong in combat ({0})", ff?.name || _t("final form")));

    // Lendários e míticos: atributos muito acima + kit próprio
    if (ff?.legendary || ff?.mythical || speciesData(dex, id)?.legendary || speciesData(dex, id)?.mythical) {
      sc += 70 * W;
      why.push(_t("legendary"));
    }

    // Confronto de tipos com o bioma da partida (inimigos, guardiões e lendário)
    const mu = task.biome ? biomeMatchup(ctx, id, task.biome, task) : null;
    if (mu) {
      sc += (mu.off - 1) * 140 * W + (mu.bossOff - 1) * 60 * W - (mu.def - 1) * 110 * W;
      if (mu.off >= 1.25) why.push(_t("type advantage in {0}", biomeName(task.biome)));
      if (mu.bossOff >= 1.4) why.push(_t("strong against the guardians"));
      if (mu.def >= 1.3) why.push(_t("weak to the biome's types"));
    }

    // O bot joga melhor com quem tem perfil cadastrado
    if ((ctx.prefs.profileSpecies || []).includes(id)) {
      sc += 35 * W;
      why.push(_t("has a saved profile"));
    }

    // Foco de status: kit inicial que aplica o status vale muito; tipo certo vale um pouco
    const fs = focus ? FOCUS_STATUS[focus] : null;
    if (fs) {
      const kit = KIT_STATUS[id] || "";
      const types = speciesTypes(dex, id);
      if (kit.includes(fs.code)) {
        sc += 220;
        why.push(_t("starting kit applies the requested status"));
      } else if (fs.types.some((t) => types.includes(t))) {
        sc += 110;
        why.push(_t("type applies the requested status"));
      } else {
        sc -= 80;
      }
      if (fs.also && kit.includes(fs.also)) sc += 60;
    } else if (task.types) {
      if (speciesTypes(dex, id).some((t) => task.types.includes(t))) {
        sc += 60;
        why.push(_t("suitable type"));
      }
    }

    // Requisitos de coleção
    if (focus === "speciesPlayed") {
      const played = safe(() => meta.profile.played, []) || [];
      if (!played.includes(id)) {
        sc += 400;
        why.push(_t("not played yet (counts toward distinct species)"));
      } else {
        sc -= 300;
      }
    }
    if (focus === "evolutions") {
      const evo = runEvoDepth(dex, id);
      if (evo >= 2) {
        sc += 320;
        why.push(_t("evolves twice in a run"));
      } else if (evo === 1) {
        sc += 140;
        why.push(_t("evolves in a run"));
      } else {
        sc -= 200;
      }
    }
    if (focus === "healed" || focus === "berries") {
      const d = speciesData(dex, id);
      sc += ((d?.stats?.hp || 50) - 50) * 0.8;
    }

    // Preferências: a do painel pesa muito; o último usado só desempata
    if (ctx.prefs.species === id) {
      sc += 500;
      why.unshift(_t("preferred in the panel"));
    }
    if (safe(() => meta.profile.lastSpecies, null) === id) sc += 8;

    return { id, score: sc, why };
  }

  function pickSpecies(ctx, task) {
    const meta = ctx.meta;
    const leagueIds = (safe(() => meta.profile.league, []) || []).filter((id) => Number.isInteger(id));
    const owned = [...new Set(leagueIds)].filter((id) => safe(() => meta.inLeague(id), false));
    const eligible = owned.filter((id) => (!task.johto || isJohto(id)) && (!task.hoenn || isHoenn(id)));
    if (!eligible.length) return { id: null, why: [] };
    // Partida manual com Pokémon escolhido: usa ele se estiver na Liga
    if (Number.isInteger(task.species) && eligible.includes(task.species)) {
      return { id: task.species, score: 0, why: [_t("picked for the manual run")] };
    }
    let best = null;
    for (const id of eligible) {
      const s = scoreSpecies(ctx, task, id);
      if (!best || s.score > best.score) best = s;
    }
    return best;
  }

  function pickBiome(ctx, task) {
    if (task.biome) return task.biome;
    const last = safe(() => ctx.meta.profile.lastBiome, null);
    if (last && biomeTier(ctx.meta, last) >= 0 && (task.mode !== "endless" || BIOME_CHAIN.includes(last))) {
      return last;
    }
    return "forest";
  }

  // --------------------------------------------------------------------------
  // Plano principal
  // --------------------------------------------------------------------------
  function chooseAutoTarget(members) {
    const locked = [...members.values()].filter((m) => !m.inLeague);
    if (!locked.length) return null;
    // 1º já liberados (só falta capturar); depois os mais perto de liberar
    locked.sort(
      (a, b) =>
        Number(b.ready) - Number(a.ready) ||
        b.frac - a.frac ||
        a.parts.length - b.parts.length
    );
    return locked[0].id;
  }

  function planLeague(meta, dex, prefs) {
    const members = readMembers(meta, dex);
    const ctx = { meta, dex, members, prefs: { farmMode: "standard", ...prefs }, trail: [] };
    const lockedList = [...members.values()].filter((m) => !m.inLeague);
    const readyList = lockedList.filter((m) => m.ready);

    let targetId = Number.isInteger(prefs?.targetId) ? prefs.targetId : null;
    if (targetId != null && (!members.has(targetId) || members.get(targetId).inLeague)) {
      const done = members.get(targetId)?.inLeague;
      return {
        members,
        targetId,
        targetName: speciesName(dex, targetId),
        done: Boolean(done),
        trail: [],
        action: null,
        reason: done ? _t("The target is already in your League!") : _t("The target has no known League challenge.")
      };
    }
    if (targetId == null) targetId = chooseAutoTarget(members);
    if (targetId == null) {
      return { members, targetId: null, done: true, trail: [], action: null, reason: _t("League complete!") };
    }

    const tasks = resolveMember(ctx, targetId, 0, new Set());
    // Se não há tarefa resolvível p/ o alvo, mas existem liberados, uma partida comum já
    // captura um deles (sobe a contagem da Liga, que costuma ser requisito do alvo).
    if (!tasks.length && readyList.length) {
      tasks.push({
        type: "run",
        mode: ctx.prefs.farmMode,
        biome: null,
        tier: 0,
        generic: true,
        johto: false,
        priority: 1,
        why: _t("Catch one of the {0} already unlocked Pokémon", readyList.length)
      });
    }
    tasks.sort((a, b) => a.priority - b.priority);
    // Toda partida já sorteia 1 encontro entre os liberados: se o melhor item é uma captura
    // "genérica" (sem bioma específico), joga a partida que também avança outro requisito.
    let task = tasks[0] || null;
    if (task?.captureTarget != null && !task.biome) {
      const productive = tasks.find((t) => t.captureTarget == null);
      if (productive) {
        task = { ...productive, why: `${productive.why} · ${_t("and try to catch {0}", speciesName(dex, task.captureTarget))}` };
      }
    }

    let action = null;
    if (task) {
      const mode = task.mode === "mutation" ? "mutation" : task.mode === "endless" ? "endless" : "standard";
      const biome = mode === "mutation" ? null : pickBiome(ctx, task);
      const pick = pickSpecies(ctx, { ...task, biome });
      const species = pick.id;
      const tier = mode === "standard" ? Math.min(wantTier(ctx, task), Math.max(0, biomeTier(meta, biome))) : 0;
      action = {
        mode,
        biome,
        biomeName: biome ? biomeName(biome) : _t("Mutation map"),
        tier,
        tierName: tierName(tier),
        species,
        speciesName: species != null ? speciesName(dex, species) : null,
        speciesWhy: species != null ? (pick.why || []).slice(0, 4).join(" · ") : "",
        johto: Boolean(task.johto),
        hoenn: Boolean(task.hoenn),
        mustWin: Boolean(task.mustWin),
        captureTarget: task.captureTarget ?? null,
        focus: task.focus || null,
        why: task.why,
        blocked: species == null
          ? task.hoenn
            ? _t("No Hoenn Pokémon in your League for this task.")
            : task.johto
            ? _t("No Johto Pokémon in your League for this task.")
            : _t("No Pokémon available in your League.")
          : null
      };
    }

    return {
      members,
      targetId,
      targetName: speciesName(dex, targetId),
      done: false,
      trail: ctx.trail.slice(0, 12),
      readyIds: readyList.map((m) => m.id),
      action,
      reason: action ? action.why : _t("Nothing to do right now.")
    };
  }

  // ==========================================================================
  // ENCARGOS DIÁRIOS / SEMANAIS
  // profile.daily|weekly = { idx, ids[3], prog[3], claimed[4], rerolls }
  // meta.task(period, slot) → { id, name, desc, metric, goal }. Slot 3 = bônus por fechar os 3.
  // ==========================================================================
  const TASK_METRICS = {
    kills: {}, runs: {}, chests: {}, gold: {}, playtime: {}, ultimates: {}, reactions: {},
    crits: {}, alphas: {}, alphaCaught: {}, level: {}, stage: {}, bosses: {},
    rocks: { want: "rocks" },
    time: { long: true },
    runKills: { long: true },
    evolutions: { focus: "evolutions" },
    challenges: { want: "challenge" },
    wins: { mustWin: true },
    legendaries: { mustWin: true },
    mutation: { mode: "mutation" },
    mutationWins: { mode: "mutation", mustWin: true },
    johtoRuns: { johto: true },
    johtoStage: { johto: true },
    johtoWins: { johto: true, mustWin: true },
    burned: { focus: "burned" },
    paralyzed: { focus: "paralyzed" },
    soaked: { focus: "soaked" },
    frozen: { focus: "frozen" },
    poisoned: { focus: "poisoned" },
    dojo: { want: "dojo" },
    dojoBlack: { want: "dojoBlack" },
    // Variocolor: 8% por zona (+ até 8% com Sorte, × Amuleto Brilho); a Piedra Alba da Mochila
    // garante um na Zona 1. Partida longa no Clássico = mais sorteios.
    shinies: { want: "shiny", shiny: true, mustWin: true },
    // Grietas: o bot abre com Incenso (que cai de Dominantes, Invocadores, desafios, guardiões e
    // alguns Alfas), entra, vence as ondas e o Alfa. Só no Clássico/Mutação.
    riftsOpened: { want: "rifts", rift: true },
    rifts: { want: "rifts", rift: true },
    riftsRun: { want: "rifts", rift: true, long: true },
    relics: { want: "rifts", rift: true }
  };
  const PERIOD_NAMES_EN = { daily: "Daily", weekly: "Weekly" };

  function readTasks(meta) {
    const out = [];
    for (const period of ["daily", "weekly"]) {
      const p = safe(() => meta.profile[period], null);
      if (!p || !Array.isArray(p.prog)) continue;
      for (let slot = 0; slot < 3; slot++) {
        const def = safe(() => meta.task(period, slot), null);
        if (!def) continue;
        const goal = Number(def.goal) || 0;
        const prog = Math.min(goal, Number(p.prog[slot]) || 0);
        const rule = TASK_METRICS[def.metric];
        out.push({
          period,
          slot,
          id: def.id,
          name: (typeof window.__pbI18n.game === "function" ? window.__pbI18n.game(def.name, true) : def.name) || def.id,
          desc: _g(def.desc) || def.metric,
          metric: def.metric,
          goal,
          prog,
          done: prog >= goal,
          claimed: Boolean(p.claimed?.[slot]),
          rule: rule || null,
          supported: Boolean(rule && !rule.unsupported),
          why: rule?.unsupported || (rule ? "" : _t("Unknown metric: {0}", def.metric)),
          canReroll: (Number(p.rerolls) || 0) < 1 && !p.claimed?.[slot] && prog < goal
        });
      }
      const bonusReady = p.claimed?.[0] === 1 && p.claimed?.[1] === 1 && p.claimed?.[2] === 1 && !p.claimed?.[3];
      out.push({ period, slot: 3, bonus: true, name: _t("{0} bonus", _t(PERIOD_NAMES_EN[period])), claimed: Boolean(p.claimed?.[3]), done: bonusReady || Boolean(p.claimed?.[3]) });
    }
    return out;
  }

  function planTasks(ctx, tasks) {
    const pending = tasks.filter((t) => !t.bonus && !t.done && t.supported);
    if (!pending.length) return null;
    const rules = pending.map((t) => ({ t, r: t.rule }));
    const mut = rules.find((x) => x.r.mode === "mutation");
    const johto = rules.some((x) => x.r.johto);
    const focusR = rules.find((x) => x.r.focus);
    const mustWin = rules.some((x) => x.r.mustWin);
    const long = rules.some((x) => x.r.long);
    const wants = [...new Set(rules.map((x) => x.r.want).filter(Boolean))];
    const shiny = rules.some((x) => x.r.shiny);
    const stones = Number(safe(() => ctx.meta.profile.bag?.["shiny-stone"], 0)) || 0;
    const needsRift = rules.some((x) => x.r.rift);
    // Mutação não usa Mochila: se há variocolor pendente e Piedra Alba, joga Clássico primeiro
    const preferShinyRun = shiny && (stones > 0 || ctx.prefs.buyShinyStone);
    const mode = mut && !preferShinyRun ? "mutation" : long && !needsRift && !shiny && ctx.prefs.farmMode === "endless" ? "endless" : "standard";
    return {
      type: "run",
      mode,
      biome: null,
      tier: 0,
      generic: true,
      johto,
      mustWin: mustWin && mode !== "endless",
      focus: focusR?.r.focus || null,
      wants,
      boosts: shiny && mode === "standard" && stones > 0 ? ["shiny-stone"] : [],
      priority: 1,
      why: `${_t("Tasks")}: ${pending.slice(0, 3).map((t) => t.desc).join(" · ")}${pending.length > 3 ? ` (+${pending.length - 3})` : ""}${shiny && mode === "standard" ? (stones > 0 ? _t(" · using a Dawn Stone (guaranteed shiny in Z1)") : _t(" · prioritizing Luck for shinies")) : ""}`
    };
  }

  // ==========================================================================
  // EVENTOS (ex.: La Gran Expedición). O evento ativo vem de app.backend.events()
  // e o progresso de profile.events[id].c; contratos de profile.exp.con.list.
  // ==========================================================================
  const EVENT_CATALOG = {
    expedicion26: {
      mode: "expedition",
      quests: [
        { id: "out1", counter: "out", goal: 1, get desc() { return _t("Extract for the first time"); } },
        { id: "out10", counter: "out", goal: 10, get desc() { return _t("Extract 10 times"); } },
        { id: "crates", counter: "crates", goal: 100, get desc() { return _t("Loot 100 Rocket crates"); } },
        { id: "vault", counter: "vaults", goal: 1, get desc() { return _t("Open an Ancient Chamber and extract alive"); } },
        { id: "night", counter: "night", goal: 1, get desc() { return _t("Extract during the Red Night"); } },
        { id: "deep", counter: "deep", goal: 25, get desc() { return _t("Extract 25 danger III items"); } },
        { id: "rich", counter: "value", goal: 1500, get desc() { return _t("Extract 1,500 loot in one expedition"); } }
      ]
    },
    // El Contraataque de Mewtwo: Desafio de Jefes (5 clones + Mewtwo, contra o relógio)
    rush26: {
      mode: "bossrush",
      quests: [
        { id: "first", counter: "bosses", goal: 1, get desc() { return _t("Defeat your first clone"); } },
        { id: "hunter", counter: "bosses", goal: 30, get desc() { return _t("Defeat 30 clones"); } },
        { id: "legend", counter: "legends", goal: 10, get desc() { return _t("Defeat 10 legendary clones"); } },
        { id: "original", counter: "clears", goal: 1, get desc() { return _t("Beat Mewtwo on his throne"); } },
        { id: "five", counter: "clears", goal: 5, get desc() { return _t("Complete the Challenge 5 times"); } },
        { id: "silver", counter: "medal", goal: 2, get desc() { return _t("Silver medal"); } },
        { id: "gold", counter: "medal", goal: 3, get desc() { return _t("Gold medal"); } },
        { id: "swift", counter: "swift", goal: 1, get desc() { return _t("Complete with under 4 min in prep rooms"); } }
      ]
    },
    // La Navidad de Delibird: as missões são todas da PokéDefensa (tower defense, app à parte).
    // As partidas normais rendem Campanillas (1 a cada 250 abates, até 10 por partida).
    xmas26: {
      mode: "td",
      manual: true,
      quests: [
        { id: "first", counter: "wins", goal: 1, get desc() { return _t("Win your first PokéDefense level"); } },
        { id: "mamoswine", counter: "boss1", goal: 1, get desc() { return _t("Beat Mamoswine in the Fir Forest"); } },
        { id: "elites", counter: "elites", goal: 10, get desc() { return _t("Beat the campaign's 10 elites"); } },
        { id: "bosses", counter: "bosses", goal: 5, get desc() { return _t("Beat the 5 bosses"); } },
        { id: "rescues", counter: "rescues", goal: 14, get desc() { return _t("Rescue the 14 Pokémon trapped in ice"); } },
        { id: "stars50", counter: "stars", goal: 50, get desc() { return _t("50 campaign stars"); } },
        { id: "stars105", counter: "stars", goal: 105, get desc() { return _t("All 105 campaign stars"); } },
        { id: "hard", counter: "hard", goal: 10, get desc() { return _t("Win 10 levels on Hard"); } },
        { id: "copos", counter: "copos", goal: 10, get desc() { return _t("Clear 10 challenges (Heroic or Iron)"); } },
        { id: "wave30", counter: "wave", goal: 30, get desc() { return _t("Wave 30 of the Great Blizzard"); } },
        { id: "wave60", counter: "wave", goal: 60, get desc() { return _t("Wave 60 of the Great Blizzard"); } }
      ]
    }
  };
  // O que o bot sabe fazer em cada modo de evento
  const EVENT_MODES = { expedition: true, bossrush: true };
  // Desafio de Jefes: contadores que saem só de jogar e vencer; medalhas/"swift" dependem de tempo
  const RUSH_COUNTERS = { bosses: "play", legends: "play", clears: "play", medal: "time", swift: "time" };
  const EXP_COUNTERS = {
    out: "extract",
    crates: "crates",
    vaults: "vault",
    night: "night",
    deep: "deep",
    value: "value"
  };
  const EXP_CONTRACTS = {
    extract: { get label() { return _t("Extract {n} times"); }, need: "extract" },
    rare: { get label() { return _t("Extract {n} Rare+ items"); }, need: "loot" },
    crates: { get label() { return _t("Loot {n} crates and extract"); }, need: "crates" },
    boss: { get label() { return _t("Defeat {n} Dominants/Summoners and extract"); }, need: "boss" },
    value: { get label() { return _t("Extract {n} Tokens of loot"); }, need: "value" },
    deep: { get label() { return _t("Extract {n} danger III items"); }, need: "deep" },
    level: { get label() { return _t("Extract a level {n}+ item"); }, need: "deep" }
  };

  function planEvent(ctx, info) {
    if (!info) return { summary: null, task: null, alerts: [] };
    if (typeof info.name === "string") info = { ...info, name: _g(info.name) };
    const alerts = [];
    const cat = EVENT_CATALOG[info.id] || null;
    const mode = info.mode || cat?.mode || null;
    if (cat?.manual) {
      // Evento de outro modo de jogo (ex.: PokéDefensa): só mostra o progresso, sem tarefa
      const quests = cat.quests.map((q) => {
        const v = Math.min(q.goal, Number(info.counters?.[q.counter]) || 0);
        return { id: q.id, desc: _g(q.desc), counter: q.counter, goal: q.goal, value: v, done: v >= q.goal, known: false };
      });
      const open = quests.filter((q) => !q.done).length;
      return {
        summary: { id: info.id, name: info.name, mode, live: Boolean(info.live), end: info.end || null, pts: info.pts ?? null, quests, contracts: [], supported: false, manual: true },
        task: null,
        alerts: info.live && open
          ? [_t("Event \"{0}\": its missions are in PokéDefense (tower defense), which you play yourself. The bot's runs still earn Bells for the Christmas Pass (1 per 250 KOs, up to 10 per run).", info.name)]
          : []
      };
    }
    const quests = (Array.isArray(info.quests) && info.quests.length ? info.quests : cat?.quests || []).map((q) => {
      const v = Math.min(Number(q.goal) || 0, Number(info.counters?.[q.counter]) || 0);
      const known = mode === "expedition" ? Boolean(EXP_COUNTERS[q.counter]) : mode === "bossrush" ? Boolean(RUSH_COUNTERS[q.counter]) : false;
      if (!known && v < q.goal) alerts.push(_t("Event \"{0}\": unrecognized objective \"{1}\" ({2})", info.name, q.desc || q.counter, q.counter));
      return { id: q.id, desc: _g(q.desc) || q.counter, counter: q.counter, goal: Number(q.goal) || 0, value: v, done: v >= (Number(q.goal) || 0), known };
    });
    if (!quests.length) alerts.push(_t("Event \"{0}\": couldn't find the objective list (Stamp Book).", info.name));

    const contracts = (Array.isArray(info.contracts) ? info.contracts : []).map((c, i) => {
      const def = EXP_CONTRACTS[c.k];
      if (!def && !c.done) alerts.push(_t("Event \"{0}\": unknown contract \"{1}\"", info.name, c.k));
      return {
        i,
        k: c.k,
        desc: def ? def.label.replace("{n}", fmt(c.n)) : _t("Contract {0} ({1})", c.k, fmt(c.n)),
        n: Number(c.n) || 0,
        got: Number(c.got) || 0,
        done: Boolean(c.done),
        paid: Boolean(c.paid),
        known: Boolean(def),
        need: def?.need || null
      };
    });

    const summary = {
      id: info.id,
      name: info.name,
      mode,
      live: Boolean(info.live),
      end: info.end || null,
      pts: info.pts ?? null,
      quests,
      contracts,
      supported: Boolean(mode && EVENT_MODES[mode])
    };

    if (!info.live) return { summary, task: null, alerts };
    if (!summary.supported) {
      alerts.push(_t("Event \"{0}\" uses the \"{1}\" mode, which the bot can't play yet.", info.name, mode || "?"));
      return { summary, task: null, alerts };
    }
    if (mode === "bossrush") return { summary, alerts, task: planRushTask(ctx, info, quests) };
    if (info.overflow > 0) {
      alerts.push(_t("Expedition blocked: Bill's PC is overflowing ({0} items). Sell, recycle or store them before leaving.", info.overflow));
      return { summary, task: null, alerts, blocked: true };
    }

    const openQuests = quests.filter((q) => !q.done && q.known);
    const openContracts = contracts.filter((c) => !c.done && c.known);
    const needs = new Set([
      ...openQuests.map((q) => EXP_COUNTERS[q.counter]),
      ...openContracts.map((c) => c.need)
    ]);
    if (!openQuests.length && !openContracts.length && !ctx.prefs.eventFarm) return { summary, task: null, alerts };

    const parts = [...openQuests.map((q) => q.desc), ...openContracts.map((c) => c.desc)];
    return {
      summary,
      alerts,
      task: {
        type: "run",
        mode: "expedition",
        biome: "wilds",
        tier: 0,
        johto: false,
        mustWin: true,
        priority: 1,
        exp: {
          // Noite Vermelha é arriscada: só depois de já ter extraído ao menos uma vez
          night: needs.has("night") && (Number(info.counters?.out) || 0) >= 1,
          vault: needs.has("vault"),
          deep: needs.has("deep"),
          boss: needs.has("boss"),
          value: needs.has("value") || needs.has("loot"),
          crates: needs.has("crates")
        },
        why: parts.length
          ? _t("Event {0}: {1}{2}", info.name, parts.slice(0, 3).join(" · "), parts.length > 3 ? ` (+${parts.length - 3})` : "")
          : _t("Event {0}: farm Stamps", info.name)
      }
    };
  }

  function planRushTask(ctx, info, quests) {
    const open = quests.filter((q) => !q.done && q.known);
    const playOpen = open.filter((q) => RUSH_COUNTERS[q.counter] === "play");
    const timeOpen = open.filter((q) => RUSH_COUNTERS[q.counter] === "time");
    // Medalhas e "swift" dependem de velocidade: sozinhas só seguram o bot no evento com
    // "farmar evento" ligado, para não prendê-lo se a build não for rápida o bastante.
    if (!playOpen.length && !ctx.prefs.eventFarm) return null;
    const clears = Number(info.counters?.clears) || 0;
    // Salas curtas (< 4 min no total) só depois de já ter vencido Mewtwo ao menos uma vez
    const fast = clears >= 1 && timeOpen.some((q) => q.counter === "swift");
    const shown = playOpen.length ? playOpen : timeOpen;
    const parts = shown.map((q) => `${q.desc} (${fmt(q.value)}/${fmt(q.goal)})`);
    const tail = `${parts.length > 3 ? ` (+${parts.length - 3})` : ""}`;
    return {
      type: "run",
      mode: "bossrush",
      biome: null,
      tier: 0,
      johto: false,
      mustWin: true,
      priority: 1,
      rush: { fast },
      why: parts.length
        ? _t("Event {0}: {1}{2}{3}", info.name, parts.slice(0, 3).join(" · "), tail, fast ? _t(" · fast rooms") : "")
        : _t("Event {0}: farm Trophies", info.name)
    };
  }

  // ==========================================================================
  // ORQUESTRADOR: [Manual "agora"] → Encargos → Mutação do dia → Evento → Liga → [Manual "ao acabar"] (cada fonte pode ser desligada)
  // ==========================================================================
  function buildAction(ctx, task, source) {
    const meta = ctx.meta;
    const mode = ["mutation", "endless", "expedition", "bossrush"].includes(task.mode) ? task.mode : "standard";
    let biome = mode === "mutation" || mode === "bossrush" ? null : mode === "expedition" ? "wilds" : pickBiome(ctx, task);
    const pick = pickSpecies(ctx, { ...task, biome });
    const tier = mode === "standard" ? Math.min(wantTier(ctx, task), Math.max(0, biomeTier(meta, biome))) : 0;
    return {
      source,
      mode,
      biome,
      biomeName: biome ? biomeName(biome) : mode === "bossrush" ? _t("New Island") : _t("Mutation map"),
      tier,
      tierName: tierName(tier),
      species: pick.id,
      speciesName: pick.id != null ? speciesName(ctx.dex, pick.id) : null,
      speciesWhy: pick.id != null ? (pick.why || []).slice(0, 4).join(" · ") : "",
      johto: Boolean(task.johto),
      hoenn: Boolean(task.hoenn),
      mustWin: Boolean(task.mustWin),
      captureTarget: task.captureTarget ?? null,
      focus: task.focus || null,
      wants: task.wants || [],
      boosts: task.boosts || [],
      exp: task.exp || null,
      rush: task.rush || null,
      goals: task.goals || null,
      onDone: task.onDone || null,
      ignoreSwarm: task.ignoreSwarm === true,
      why: task.why,
      blocked: task.blocked ? task.blocked : pick.id == null
        ? task.hoenn
          ? _t("No Hoenn Pokémon in your League for this task.")
          : task.johto
          ? _t("No Johto Pokémon in your League for this task.")
          : _t("No Pokémon available in your League.")
        : null
    };
  }

  const GOAL_KEYS = ["tasks", "mutation", "event", "league"];
  // Ordem dos objetivos escolhida no painel; chaves desconhecidas são ignoradas e as que
  // faltarem entram no fim, na ordem padrão.
  function goalOrder(order) {
    const got = Array.isArray(order) ? order.filter((k, i) => GOAL_KEYS.includes(k) && order.indexOf(k) === i) : [];
    return [...got, ...GOAL_KEYS.filter((k) => !got.includes(k))];
  }

  function plan(meta, dex, prefs = {}) {
    const goals = { tasks: true, mutation: true, event: true, league: true, ...(prefs.goals || {}) };
    const league = planLeague(meta, dex, prefs);
    const ctx = { meta, dex, members: league.members, prefs: { farmMode: "standard", ...prefs }, trail: [] };
    const alerts = [];

    const tasks = safe(() => readTasks(meta), []);
    for (const t of tasks) {
      if (!t.bonus && !t.done && !t.supported) alerts.push(_t("{0} task \"{1}\": {2}", _t(PERIOD_NAMES_EN[t.period]), t.desc, t.why));
    }
    const ev = planEvent(ctx, prefs.eventInfo || null);
    alerts.push(...ev.alerts);

    let action = null;
    let source = null;
    // Partida manual: "agora" passa na frente de tudo; "ao acabar" entra depois da Liga
    const man = prefs.manual?.active ? prefs.manual : null;
    const manualAction = () => {
      const bt = man.biome ? biomeTier(meta, man.biome) : 0;
      return buildAction(ctx, {
        type: "run",
        mode: man.mode,
        biome: man.biome || null,
        tier: man.tier || 0,
        species: man.species ?? null,
        mustWin: Boolean(man.goals?.win),
        goals: man.goals || null,
        onDone: man.onDone || "continue",
        ignoreSwarm: man.ignoreSwarm === true,
        blocked: man.biome && (man.mode === "standard" || man.mode === "endless") && bt < 0
          ? _t("{0} isn't unlocked yet.", biomeName(man.biome))
          : null,
        why: man.why
      }, "manual");
    };
    if (man && man.when === "now") {
      action = manualAction();
      source = "manual";
    }
    // Fontes de partida, na ordem que o usuário arrastou no painel (padrão: Encargos →
    // Mutação → Evento → Liga). A primeira que tiver o que fazer vence.
    const mu = prefs.mutation;
    const SOURCES = {
      tasks: () => {
        const tt = planTasks(ctx, tasks);
        return tt ? buildAction(ctx, tt, "tasks") : null;
      },
      mutation: () =>
        mu && !mu.won && !mu.gaveUp
          ? buildAction(ctx, {
              type: "run",
              mode: "mutation",
              tier: 0,
              mustWin: true,
              why: mu.paid
                ? _t("Daily Mutation: reached {0}, still needs the win", mu.paid < 4 ? `Zone ${mu.paid}` : "the Shrine")
                : _t("Daily Mutation: not played today yet")
            }, "mutation")
          : null,
      event: () => (ev.task ? buildAction(ctx, ev.task, "event") : null),
      league: () => (league.action ? { ...league.action, source: "league", wants: [], exp: null } : null)
    };
    for (const key of goalOrder(prefs.goalOrder)) {
      if (action) break;
      if (!goals[key]) continue;
      const a = SOURCES[key]();
      if (a) {
        action = a;
        source = key;
      }
    }
    if (!action && man) {
      action = manualAction();
      source = "manual";
    }

    return {
      ...league,
      action,
      source,
      reason: action ? action.why : league.reason,
      tasks,
      event: ev.summary,
      alerts: [...new Set(alerts)]
    };
  }

  // Versão serializável p/ o painel lateral
  function toPanel(p) {
    const locked = [...p.members.values()].filter((m) => !m.inLeague);
    const total = p.members.size;
    return {
      total,
      inLeague: total - locked.length,
      targetId: p.targetId,
      targetName: p.targetName,
      done: p.done,
      reason: p.reason,
      source: p.source || null,
      trail: (p.trail || []).map((t) => t.text),
      action: p.action,
      tasks: (p.tasks || []).map((t) => ({
        period: t.period,
        slot: t.slot,
        bonus: Boolean(t.bonus),
        name: t.name,
        desc: t.desc || t.name,
        prog: t.prog ?? 0,
        goal: t.goal ?? 0,
        done: Boolean(t.done),
        claimed: Boolean(t.claimed),
        supported: t.bonus ? true : Boolean(t.supported)
      })),
      event: p.event || null,
      alerts: p.alerts || [],
      locked: locked
        .sort((a, b) => Number(b.ready) - Number(a.ready) || b.frac - a.frac)
        .map((m) => ({
          id: m.id,
          name: m.name,
          ready: m.ready,
          frac: Math.round(m.frac * 1000) / 1000,
          parts: m.parts.map((x) => ({ d: x.desc, v: x.value, g: x.goal }))
        }))
    };
  }

  window.__pbLeague = { plan, toPanel, isJohto, isHoenn, readTasks, BIOME_NAMES: BIOME_NAMES_EN, TIER_NAMES: TIER_NAMES_EN, BIOME_DATA };
})();
