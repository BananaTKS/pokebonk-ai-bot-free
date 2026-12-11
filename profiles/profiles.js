/**
 * Catálogo de perfis estratégicos por Pokémon e regras de progressão por Slots.
 * Projetado para expansão modular (novos Pokémon podem ser adicionados aqui ou via UI no storage).
 */

export const MOVE_META = {
  // Totodile (#158)
  423: { id: 423, key: "ice-fang", name: "Ice Fang",  type: "ice", cls: "physical", unlockLv: 1, source: "Own kit (Starter)" },
  518: { id: 518, key: "water-pledge", name: "Water Pledge",  type: "water", cls: "physical-conv", unlockLv: 4, source: "Own kit · Lv. 4" },
  746: { id: 746, key: "jaw-lock", name: "Jaw Lock",  type: "dark", cls: "physical", unlockLv: 7, source: "Own kit · Lv. 7" },
  276: { id: 276, key: "superpower", name: "Superpower",  type: "fighting", cls: "physical", unlockLv: 14, source: "Own line · Lv. 14 (★ Favorite #1)" },
  857: { id: 857, key: "jet-punch", name: "Jet Punch",  type: "water", cls: "physical", unlockLv: 1, source: "Squirtle kit (★ Favorite #2)" },
  812: { id: 812, key: "flip-turn", name: "Flip Turn",  type: "water", cls: "physical", unlockLv: 2, source: "Own kit · Lv. 2" },
  401: { id: 401, key: "aqua-tail", name: "Aqua Tail",  type: "water", cls: "physical", unlockLv: 12, source: "Own line · Lv. 12" },
  44: { id: 44, key: "bite", name: "Bite",  type: "dark", cls: "physical", unlockLv: 4, source: "Own line · Lv. 4" },
  242: { id: 242, key: "crunch", name: "Crunch",  type: "dark", cls: "physical", unlockLv: 7, source: "Own line · Lv. 7" },

  // Articuno (#144) & Voadores Especiais Compartilhados
  573: { id: 573, key: "freeze-dry", name: "Freeze-Dry",  type: "ice", cls: "special", unlockLv: 1, source: "Articuno kit (Starter)" },
  54: { id: 54, key: "mist", name: "Mist",  type: "ice", cls: "special", unlockLv: 2, source: "Articuno kit · Lv. 2" },
  846: { id: 846, key: "bleakwind-storm", name: "Bleakwind Storm",  type: "flying", cls: "special", unlockLv: 4, source: "Articuno kit · Lv. 4" },
  549: { id: 549, key: "glaciate", name: "Glaciate",  type: "ice", cls: "special", unlockLv: 7, source: "Articuno kit · Lv. 7" },
  329: { id: 329, key: "sheer-cold", name: "Sheer Cold",  type: "ice", cls: "special", unlockLv: 24, source: "Articuno line · Lv. 24" },
  739: { id: 739, key: "freezy-frost", name: "Freezy Frost",  type: "ice", cls: "special", unlockLv: 4, source: "Smoochum kit · Lv. 4" },
  58: { id: 58, key: "ice-beam", name: "Ice Beam",  type: "ice", cls: "special", unlockLv: 2, source: "Lapras kit · Lv. 2 / line Lv. 14" },
  59: { id: 59, key: "blizzard", name: "Blizzard",  type: "ice", cls: "special", unlockLv: 7, source: "Lapras kit · Lv. 7 / line Lv. 22" },
  542: { id: 542, key: "hurricane", name: "Hurricane",  type: "flying", cls: "special", unlockLv: 7, source: "Pidgey kit · Lv. 7 / line Lv. 18" },
  314: { id: 314, key: "air-cutter", name: "Air Cutter",  type: "flying", cls: "special", unlockLv: 7, source: "Zubat kit · Lv. 7" },
  403: { id: 403, key: "air-slash", name: "Air Slash",  type: "flying", cls: "special", unlockLv: 4, source: "Scyther kit · Lv. 4 / line Lv. 10" },
  177: { id: 177, key: "aeroblast", name: "Aeroblast",  type: "flying", cls: "special", unlockLv: 7, source: "Lugia kit · Lv. 7" },
  16: { id: 16, key: "gust", name: "Gust",  type: "flying", cls: "special", unlockLv: 1, source: "Line · Lv. 1" },

  // Zapdos (#145)
  754: { id: 754, key: "bolt-beak", name: "Bolt Beak",  type: "electric", cls: "special-conv", unlockLv: 1, source: "Zapdos kit (Starter · Special conv.)" },
  847: { id: 847, key: "wildbolt-storm", name: "Wildbolt Storm",  type: "electric", cls: "special", unlockLv: 2, source: "Zapdos kit · Lv. 2" },
  909: { id: 909, key: "thunderclap", name: "Thunderclap",  type: "electric", cls: "special", unlockLv: 4, source: "Zapdos kit · Lv. 4" },
  905: { id: 905, key: "electro-shot", name: "Electro Shot",  type: "electric", cls: "special", unlockLv: 7, source: "Zapdos kit · Lv. 7" },
  85: { id: 85, key: "thunderbolt", name: "Thunderbolt",  type: "electric", cls: "special", unlockLv: 4, source: "Pikachu kit · Lv. 4" },
  87: { id: 87, key: "thunder", name: "Thunder",  type: "electric", cls: "special", unlockLv: 7, source: "Pikachu kit · Lv. 7 / line Lv. 18" },
  435: { id: 435, key: "discharge", name: "Discharge",  type: "electric", cls: "special", unlockLv: 7, source: "Voltorb kit · Lv. 7 / line Lv. 14" },
  734: { id: 734, key: "buzzy-buzz", name: "Buzzy Buzz",  type: "electric", cls: "special", unlockLv: 1, source: "Elekid kit · Lv. 1" },
  86: { id: 86, key: "thunder-wave", name: "Thunder Wave",  type: "electric", cls: "special", unlockLv: 1, source: "Zapdos line / Magnemite kit · Lv. 1" },
  192: { id: 192, key: "zap-cannon", name: "Zap Cannon",  type: "electric", cls: "special", unlockLv: 7, source: "Chinchou kit · Lv. 7 / line Lv. 24" },

  // Moltres (#146)
  510: { id: 510, key: "incinerate", name: "Incinerate",  type: "fire", cls: "special", unlockLv: 1, source: "Moltres kit (Starter)" },
  19: { id: 19, key: "fly", name: "Fly",  type: "flying", cls: "special-conv", unlockLv: 2, source: "Moltres kit · Lv. 2 (Special conv.)" },
  545: { id: 545, key: "searing-shot", name: "Searing Shot",  type: "fire", cls: "special", unlockLv: 4, source: "Moltres kit · Lv. 4" },
  315: { id: 315, key: "overheat", name: "Overheat",  type: "fire", cls: "special", unlockLv: 7, source: "Moltres kit · Lv. 7" },
  284: { id: 284, key: "eruption", name: "Eruption",  type: "fire", cls: "special", unlockLv: 7, source: "Magmar kit · Lv. 7" },
  436: { id: 436, key: "lava-plume", name: "Lava Plume",  type: "fire", cls: "special", unlockLv: 4, source: "Magmar kit · Lv. 4" },
  552: { id: 552, key: "fiery-dance", name: "Fiery Dance",  type: "fire", cls: "special", unlockLv: 1, source: "Ho-Oh kit · Lv. 1" },
  261: { id: 261, key: "will-o-wisp", name: "Will-O-Wisp",  type: "fire", cls: "special", unlockLv: 1, source: "Vulpix kit · Lv. 1" },
  307: { id: 307, key: "blast-burn", name: "Blast Burn",  type: "fire", cls: "special", unlockLv: 7, source: "Cyndaquil kit · Lv. 7" },
  558: { id: 558, key: "fusion-flare", name: "Fusion Flare",  type: "fire", cls: "special", unlockLv: 4, source: "Entei kit · Lv. 4" },
  463: { id: 463, key: "magma-storm", name: "Magma Storm",  type: "fire", cls: "special", unlockLv: 4, source: "Slugma kit · Lv. 4" },

  // Mewtwo (#150) & Mew (#151)
  427: { id: 427, key: "psycho-cut", name: "Psycho Cut",  type: "psychic", cls: "special-conv", unlockLv: 1, source: "Mewtwo kit (Starter · Special conv.)" },
  540: { id: 540, key: "psystrike", name: "Psystrike",  type: "psychic", cls: "special", unlockLv: 2, source: "Mewtwo kit · Lv. 2" },
  711: { id: 711, key: "prismatic-laser", name: "Prismatic Laser",  type: "psychic", cls: "special", unlockLv: 4, source: "Mewtwo kit · Lv. 4" },
  354: { id: 354, key: "psycho-boost", name: "Psycho Boost",  type: "psychic", cls: "special", unlockLv: 7, source: "Mewtwo kit · Lv. 7" },
  94: { id: 94, key: "psychic", name: "Psychic",  type: "psychic", cls: "special", unlockLv: 1, source: "Mew kit (Starter) / Abra kit · Lv. 1" },
  396: { id: 396, key: "aura-sphere", name: "Aura Sphere",  type: "fighting", cls: "special", unlockLv: 2, source: "Mew kit · Lv. 2 / Mewtwo line · Lv. 12" },
  246: { id: 246, key: "ancient-power", name: "Ancient Power",  type: "rock", cls: "special", unlockLv: 4, source: "Mew kit · Lv. 4" },
  585: { id: 585, key: "moonblast", name: "Moonblast",  type: "fairy", cls: "special", unlockLv: 7, source: "Mew kit · Lv. 7" },
  826: { id: 826, key: "eerie-spell", name: "Eerie Spell",  type: "psychic", cls: "special", unlockLv: 4, source: "Unown kit · Lv. 4 / Mew universal pool" },
  138: { id: 138, key: "dream-eater", name: "Dream Eater",  type: "psychic", cls: "special", unlockLv: 4, source: "Drowzee kit · Lv. 4 (Lifesteal)" },
  248: { id: 248, key: "future-sight", name: "Future Sight",  type: "psychic", cls: "special", unlockLv: 7, source: "Abra kit · Lv. 7 / Mewtwo line" },
  888: { id: 888, key: "twin-beam", name: "Twin Beam",  type: "psychic", cls: "special", unlockLv: 1, source: "Girafarig kit · Lv. 1" },
  840: { id: 840, key: "esper-wing", name: "Esper Wing",  type: "psychic", cls: "special", unlockLv: 1, source: "Natu kit · Lv. 1" },
  485: { id: 485, key: "synchronoise", name: "Synchronoise",  type: "psychic", cls: "special", unlockLv: 7, source: "Girafarig kit · Lv. 7" },
  825: { id: 825, key: "astral-barrage", name: "Astral Barrage",  type: "ghost", cls: "special", unlockLv: 1, source: "Mew universal pool · Lv. 1" },
  506: { id: 506, key: "hex", name: "Hex",  type: "ghost", cls: "special", unlockLv: 1, source: "Mew universal pool · Lv. 1" },
  247: { id: 247, key: "shadow-ball", name: "Shadow Ball",  type: "ghost", cls: "special", unlockLv: 1, source: "Mew universal pool · Lv. 1" },
  399: { id: 399, key: "dark-pulse", name: "Dark Pulse",  type: "dark", cls: "special", unlockLv: 1, source: "Mew universal pool · Lv. 1" }
};

export const VITAMIN_META = {
  "protein": { key: "protein", name: "Protein",  desc: "+10% Physical Damage per level" },
  "ether": { key: "ether", name: "Ether",  desc: "+8% Attack Speed per level" },
  "stardust": { key: "stardust", name: "Stardust",  desc: "+10% Attack Area per level" },
  "pp-up": { key: "pp-up", name: "PP Up",  desc: "+0.5 Projectiles / Waves per level" },
  "max-potion": { key: "max-potion", name: "Max Potion",  desc: "+2% Lifesteal per level" },
  "dire-hit": { key: "dire-hit", name: "Dire Hit",  desc: "+5% Crit Chance per level" },
  "carbos": { key: "carbos", name: "Carbos",  desc: "+7% Movement Speed" },
  "hp-up": { key: "hp-up", name: "HP Up",  desc: "+12% Max HP" },
  "zinc": { key: "zinc", name: "Zinc",  desc: "+12 regenerating Shield per level" },
  "calcium": { key: "calcium", name: "Calcium",  desc: "+10% Special Damage per level" },
  "x-attack": { key: "x-attack", name: "X Attack",  desc: "+Chance to Apply Status Effects" }
};

export const FUSION_META = {
  "fu-158": {
    id: "fu-158",
    name: "Jaw Tide",
    kind: "signature",
    parents: ["water-pledge", "jaw-lock"],
    parentIds: [518, 746],
    note: "Totodile's Signature Fusion: concentric waves + a rooting bite (root ignores Sheer Force) that scales 100% with Physical!"
  },
  "fu-r-shatter": {
    id: "fu-r-shatter",
    name: "Shattered Glacier",
    kind: "reaction",
    parents: ["ice-fang", "superpower"],
    parentIds: [423, 276],
    note: "Ice + Fighting Reaction Fusion: shatters everything around with a massive physical multiplier."
  },
  "fu-t-dark": {
    id: "fu-t-dark",
    name: "Dark Night",
    kind: "type",
    parents: ["bite", "crunch"],
    parentIds: [44, 242],
    note: "3rd Fusion (only for 4 Move Slot builds): fuses the two physical Dark moves."
  },
  "fu-144": {
    id: "fu-144",
    name: "Glacial Era",
    kind: "signature",
    parents: ["bleakwind-storm", "glaciate"],
    parentIds: [846, 549],
    note: "Articuno's Signature Fusion: a gale of ice feathers + a glacial wave that freezes everything in its path (Special)."
  },
  "fu-145": {
    id: "fu-145",
    name: "Supreme Storm",
    kind: "signature",
    parents: ["wildbolt-storm", "electro-shot"],
    parentIds: [847, 905],
    note: "Zapdos's Signature Fusion: a piercing electro-beam that unleashes a lightning storm along its whole path (Special)."
  },
  "fu-146": {
    id: "fu-146",
    name: "Phoenix Sun",
    kind: "signature",
    parents: ["searing-shot", "overheat"],
    parentIds: [545, 315],
    note: "Moltres's Signature Fusion: a fire phoenix dives into enemies and explodes into a small blazing sun (Special)."
  },
  "fu-150": {
    id: "fu-150",
    name: "Genetic Supremacy",
    kind: "signature",
    parents: ["psystrike", "psycho-boost"],
    parentIds: [540, 354],
    note: "Mewtwo's Signature Fusion: orbiting psychic shards + a star-shaped crossing mind strike (Special)."
  },
  "fu-151": {
    id: "fu-151",
    name: "Primordial Bubble",
    kind: "signature",
    parents: ["psychic", "moonblast"],
    parentIds: [94, 585],
    note: "Mew's Signature Fusion: a pink bubble traps enemies and bursts with psychic energy and moonlight (Special)."
  },
  "fu-r-wildfire": {
    id: "fu-r-wildfire",
    name: "Wildfire Gale",
    kind: "reaction",
    parents: ["incinerate", "fly"],
    parentIds: [510, 19],
    note: "Fire + Flying Reaction Fusion (QR 5.04): a blazing gale that leaves 3 burning ground zones (100% Special on Moltres!)."
  },
  "fu-r-nightmare": {
    id: "fu-r-nightmare",
    name: "Eternal Slumber",
    kind: "reaction",
    parents: ["eerie-spell", "astral-barrage"],
    parentIds: [826, 825],
    note: "Psychic + Ghost/Dark Reaction Fusion (QR 7.20): hypnotic pendulum + massive shadow hands + heals 1.5% of max HP!"
  },
  "fu-t-flying": {
    id: "fu-t-flying",
    name: "Typhoon",
    kind: "type",
    parents: ["hurricane", "air-cutter"],
    parentIds: [542, 314],
    note: "Flying Type Fusion (QR 4.24): a special tornado that drags enemies while firing sharp piercing feathers."
  },
  "fu-t-psychic": {
    id: "fu-t-psychic",
    name: "Mind Distortion",
    kind: "type",
    parents: ["prismatic-laser", "psychic"],
    parentIds: [711, 94],
    note: "Psychic Type Fusion: three psychic waves in a row that pull, confuse and crush enemies (Special)."
  },
  "fu-t-ice": {
    id: "fu-t-ice",
    name: "Eternal Blizzard",
    kind: "type",
    parents: ["freeze-dry", "mist"],
    parentIds: [573, 54],
    note: "Ice Type Fusion: a freezing orbital blizzard that sprouts and shatters ice crystals under frozen enemies (Special)."
  },
  "fu-t-electric": {
    id: "fu-t-electric",
    name: "Electric Storm",
    kind: "type",
    parents: ["bolt-beak", "thunderbolt"],
    parentIds: [754, 85],
    note: "Electric Type Fusion: a steady rain of paralyzing bolts around the Pokémon (Special)."
  },
  "fu-t-fire": {
    id: "fu-t-fire",
    name: "Scorching Sun",
    kind: "type",
    parents: ["eruption", "lava-plume"],
    parentIds: [284, 436],
    note: "Fire Type Fusion: a small sun hovers raining flames on enemies and explodes in a ring of fire (Special)."
  }
};

export const BUILTIN_PROFILES = {
  "totodile-158": {
    profileId: "totodile-158",
    rootSpeciesId: 158,
    familyIds: [158, 159, 160],
    pokemonName: "Totodile",
    evolutionLine: "Totodile (#158) → Croconaw (Lv. 26) → Feraligatr (Lv. 40)",
    roleSummary: "Physical Bruiser / Surfer (Water) · Passive Sheer Force (+20% Global Damage)",
    passiveKey: "brute-jaws",
    passiveNotes: [
      "Sheer Force (+20% total damage) removes common status effects, except Wet, Knockback and the Root from Jaw Lock / Jaw Tide.",
      "Totodile's whole native kit (including Water Pledge and Jaw Tide) is converted to scale with Physical Attack (Protein).",
      "Never take Calcium (Special) or X Attack (Status Chance)."
    ],
    forbiddenVitamins: ["calcium", "x-attack"],
    forbiddenStats: ["special", "statusChance"],

    // Estratégia adaptativa conforme a quantidade de Slots de Ataque (3 padrão vs 4 com Lab)
    slotStrategies: {
      3: {
        label: "3 Move Slots Mode (Uses 5 moves · 2 Fusions)",
        reserveEmptySlotsUntilLv: 7,
        priorityMoves: [423, 518, 746, 276, 857],
        fallbackMoves: [812, 401, 242, 44],
        fusions: [
          { id: "fu-158", a: 518, b: 746, mode: "fuse", priority: 1 },
          { id: "fu-r-shatter", a: 423, b: 276, mode: "fuse", priority: 2 }
        ],
        links: [],
        steps: [
          "1st Ice Fang (Lv. 1): fixed starting move in Slot 1 → focus upgrades up to Lv. 8.",
          "Reserve Lv. 2–3: do NOT fill Slots 2 and 3 with off-plan moves; prioritize Ice Fang upgrades and Vitamins.",
          "2nd Water Pledge (Lv. 4+): takes Slot 2 → level up to Lv. 8.",
          "3rd Jaw Lock (Lv. 7+): takes Slot 3 → level up to Lv. 8 and go to Bill's Machine to fuse Jaw Tide (frees 1 slot!).",
          "4th Superpower (Lv. 14+ ★ Favorite #1): get it via Hypno's Lesson or Level-Up in the freed slot → Lv. 8 and fuse Shattered Glacier with Ice Fang (frees 1 slot!).",
          "5th Jet Punch (★ Favorite #2) [or Flip Turn / Aqua Tail]: locks in the final 3rd slot!"
        ]
      },
      4: {
        label: "4 Move Slots Mode (Uses up to 8 moves · 3 Fusions + Link)",
        reserveEmptySlotsUntilLv: 6,
        priorityMoves: [423, 518, 746, 276, 857, 44, 242, 812],
        fallbackMoves: [401],
        fusions: [
          { id: "fu-158", a: 518, b: 746, mode: "fuse", priority: 1 },
          { id: "fu-r-shatter", a: 423, b: 276, mode: "fuse", priority: 2 },
          { id: "fu-t-dark", a: 44, b: 242, mode: "fuse", priority: 3 }
        ],
        links: [
          { a: 857, b: 812, mode: "link", priority: 4 }
        ],
        steps: [
          "1st to 4th: same backbone (Ice Fang + Water Pledge + Jaw Lock → Jaw Tide; Superpower + Ice Fang → Shattered Glacier).",
          "5th Jet Punch (★ Favorite #2): secures fast physical Water DPS.",
          "6th Bite + 7th Crunch: raise both to Lv. 8 and create the 3rd fusion Dark Night (fu-t-dark).",
          "8th Flip Turn: completes the 8-move plan and can be Linked to Jet Punch at Bill's Machine!"
        ]
      }
    },

    // Ordem de prioridade das 5 vitaminas (corta automaticamente para 3, 4 ou 5 conforme player.vitaminSlots)
    vitaminsSustain: ["protein", "ether", "stardust", "pp-up", "max-potion"],
    vitaminsCrit: ["protein", "ether", "stardust", "pp-up", "dire-hit"],
    fallbackVitamins: ["carbos", "hp-up"],

    // Plano completo p/ sincronizar no Planejador nativo do PokéBonk (8 ataques, 2 favoritos, 5 vitaminas, 3 fusões)
    nativeBuildPlan: {
      moves: [423, 518, 746, 276, 857, 44, 242, 812],
      favs: [276, 857],
      vits: ["protein", "ether", "stardust", "pp-up", "max-potion"],
      fus: ["fu-158", "fu-r-shatter", "fu-t-dark"],
      items: ["muscle-band", "choice-band", "shell-bell", "scope-lens", "leftovers"]
    },

    // Pesos para avaliar Bênçãos (Altar Unown / Snorlax), Sub-upgrades e Itens de Baú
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
    evolutionLine: "Articuno (#144 · Legendary) · Maturity Lv. 24 and Lv. 44 (+12% Damage/HP)",
    roleSummary: "Glacial Controller / Special Gunner (Ice · Flying) · Passive Frozen Pressure",
    passiveKey: "ice-pressure",
    passiveNotes: [
      "Frozen Pressure (+10% Damage, HP and Speed): every second progressively freezes all enemies within 6 m.",
      "Since SpA (95) and Atk (85) are close (neutral kitCls), Articuno does NOT convert physical moves: use only Special moves and focus 100% on Calcium!",
      "Huge synergy with Ice Heal (×1.6 damage when shattering frozen enemies), Ice Stone (glacial blast when defeating frozen enemies) and Binding Band (×1.2 damage on controlled targets)."
    ],
    forbiddenVitamins: ["protein"],
    forbiddenStats: ["physical"],

    slotStrategies: {
      3: {
        label: "3 Move Slots Mode (Uses 5 moves · 2 Fusions)",
        reserveEmptySlotsUntilLv: 6,
        priorityMoves: [573, 846, 549, 542, 314],
        fallbackMoves: [54, 403, 739, 329, 58, 177, 59, 16],
        fusions: [
          { id: "fu-144", a: 846, b: 549, mode: "fuse", priority: 1 },
          { id: "fu-t-flying", a: 542, b: 314, mode: "fuse", priority: 2 }
        ],
        links: [],
        steps: [
          "1st Freeze-Dry (Lv. 1): starting explosive Ice projectile (40% freeze) in Slot 1.",
          "2nd Bleakwind Storm (Lv. 4+) + 3rd Glaciate (Lv. 7+): raise both to Lv. 8 and fuse Glacial Era (fu-144) at Bill's Machine (frees 1 slot!).",
          "4th Hurricane (★ Favorite #1) + 5th Air Cutter (★ Favorite #2): raise to Lv. 8 and fuse Typhoon (fu-t-flying, QR 4.24 — frees 1 slot!).",
          "The remaining slot keeps a maxed Freeze-Dry (or Mist / Sheer Cold if replaced)."
        ]
      },
      4: {
        label: "4 Move Slots Mode (Uses up to 8 moves · 3 Fusions + Link)",
        reserveEmptySlotsUntilLv: 5,
        priorityMoves: [573, 54, 846, 549, 542, 314, 329, 739],
        fallbackMoves: [403, 58, 177, 59, 16],
        fusions: [
          { id: "fu-144", a: 846, b: 549, mode: "fuse", priority: 1 },
          { id: "fu-t-flying", a: 542, b: 314, mode: "fuse", priority: 2 },
          { id: "fu-t-ice", a: 573, b: 54, mode: "fuse", priority: 3 }
        ],
        links: [
          { a: 329, b: 739, mode: "link", priority: 4 }
        ],
        steps: [
          "1st Fusion: Bleakwind Storm + Glaciate → Glacial Era (fu-144).",
          "2nd Fusion: Hurricane (★ Fav #1) + Air Cutter (★ Fav #2) → Typhoon (fu-t-flying).",
          "3rd Fusion: Freeze-Dry (Lv. 1) + Mist (Lv. 2) → Eternal Blizzard (fu-t-ice).",
          "4th final Slot: Sheer Cold (90% area freeze) Linked to Freezy Frost (or Ice Beam)!"
        ]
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
    evolutionLine: "Zapdos (#145 · Legendary) · Maturity Lv. 24 and Lv. 44 (+12% Damage/HP + Rain on Ult)",
    roleSummary: "Special Storm Gunner (Electric · Flying) · Passive Electric Pressure",
    passiveKey: "volt-pressure",
    passiveNotes: [
      "Electric Pressure (+10% Damage, HP and Speed): every 5 s fires 3 sky bolts at nearby enemies, dealing Special damage and Paralysis (80%).",
      "Bolt Beak (starter) is automatically converted to Special by Zapdos's high SpA (125 vs 90 Atk).",
      "Thunderclap (kit Lv. 4) has one of the highest solo DPS in the game (3 fast sky strikes) — keep it active instead of spending it on a weak fusion!"
    ],
    forbiddenVitamins: ["protein"],
    forbiddenStats: ["physical"],

    slotStrategies: {
      3: {
        label: "3 Move Slots Mode (Uses 5 moves · 2 Fusions)",
        reserveEmptySlotsUntilLv: 6,
        priorityMoves: [754, 847, 905, 909, 85],
        fallbackMoves: [87, 435, 734, 86, 542, 314, 192, 403],
        fusions: [
          { id: "fu-145", a: 847, b: 905, mode: "fuse", priority: 1 },
          { id: "fu-t-electric", a: 754, b: 85, mode: "fuse", priority: 2 }
        ],
        links: [],
        steps: [
          "1st Bolt Beak (Lv. 1): electric dash converted to Special in Slot 1.",
          "2nd Wildbolt Storm (Lv. 2+) + 3rd Electro Shot (Lv. 7+): raise to Lv. 8 and fuse Supreme Storm (fu-145) at Bill's Machine (frees 1 slot!).",
          "4th Thunderclap (Lv. 4+): takes the final lightning DPS slot (3 sky strikes!).",
          "5th Thunderbolt (★ Favorite #1) [or Thunder ★ Fav #2 / Discharge]: fuse with Bolt Beak into Electric Storm (fu-t-electric), locking in all 3 slots!"
        ]
      },
      4: {
        label: "4 Move Slots Mode (Uses up to 8 moves · 3 Fusions + Link)",
        reserveEmptySlotsUntilLv: 5,
        priorityMoves: [754, 847, 909, 905, 85, 542, 314, 87],
        fallbackMoves: [435, 734, 86, 192, 403, 177],
        fusions: [
          { id: "fu-145", a: 847, b: 905, mode: "fuse", priority: 1 },
          { id: "fu-t-flying", a: 542, b: 314, mode: "fuse", priority: 2 },
          { id: "fu-t-electric", a: 754, b: 85, mode: "fuse", priority: 3 }
        ],
        links: [
          { a: 909, b: 87, mode: "link", priority: 4 }
        ],
        steps: [
          "1st Fusion: Wildbolt Storm + Electro Shot → Supreme Storm (fu-145).",
          "2nd Fusion: Hurricane + Air Cutter → Typhoon (fu-t-flying, QR 4.24 with Flying STAB!).",
          "3rd Fusion: Bolt Beak (Lv. 1) + Thunderbolt (★ Fav #1) → Electric Storm (fu-t-electric).",
          "4th final Slot: Thunderclap Linked to Thunder (★ Fav #2) for a double rain of sky thunder!"
        ]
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
    evolutionLine: "Moltres (#146 · Legendary) · Maturity Lv. 24 and Lv. 44 (+12% Damage/HP + 30% Heal on Ult)",
    roleSummary: "Special Solar Bomber (Fire · Flying) · Passive Blazing Pressure",
    passiveKey: "flame-pressure",
    passiveNotes: [
      "Blazing Pressure (+10% Damage, HP and Speed): every 6 s releases a 6 m ring of flames that burns everything around (90% burn).",
      "The 4 moves of its own native kit complete TWO elite fusions (Phoenix Sun + Wildfire Gale), since Fly (Lv. 2) is converted to Special!",
      "The Reborn Phoenix Ultimate heals 30% of max HP on each activation — huge synergy with Soul Dew, Poké Flute, Fire Stone and Burn Heal."
    ],
    forbiddenVitamins: ["protein"],
    forbiddenStats: ["physical"],

    slotStrategies: {
      3: {
        label: "3 Move Slots Mode (Uses 5 moves · 2 Fusions)",
        reserveEmptySlotsUntilLv: 7,
        priorityMoves: [510, 19, 545, 315, 284],
        fallbackMoves: [436, 552, 261, 307, 542, 314, 558, 463],
        fusions: [
          { id: "fu-146", a: 545, b: 315, mode: "fuse", priority: 1 },
          { id: "fu-r-wildfire", a: 510, b: 19, mode: "fuse", priority: 2 }
        ],
        links: [],
        steps: [
          "1st Incinerate (Lv. 1) + 2nd Fly (Lv. 2 · converted to Special): secure early clearing and set up Wildfire Gale.",
          "3rd Searing Shot (Lv. 4+) + 4th Overheat (Lv. 7+): raise both to Lv. 8 and fuse Phoenix Sun (fu-146) at Bill's Machine (frees 1 slot!).",
          "Raise Incinerate + Fly to Lv. 8 and fuse the Wildfire Gale reaction (fu-r-wildfire, QR 5.04 — frees 1 more slot without relying on outside RNG!).",
          "5th Eruption (★ Favorite #1) [or Lava Plume ★ Fav #2 / Fiery Dance / Blast Burn]: locks in the 3rd slot with a volcanic meteor!"
        ]
      },
      4: {
        label: "4 Move Slots Mode (Uses up to 8 moves · 3 Fusions + Link)",
        reserveEmptySlotsUntilLv: 5,
        priorityMoves: [510, 19, 545, 315, 284, 436, 542, 552],
        fallbackMoves: [261, 307, 314, 558, 463, 403],
        fusions: [
          { id: "fu-146", a: 545, b: 315, mode: "fuse", priority: 1 },
          { id: "fu-r-wildfire", a: 510, b: 19, mode: "fuse", priority: 2 },
          { id: "fu-t-fire", a: 284, b: 436, mode: "fuse", priority: 3 }
        ],
        links: [
          { a: 542, b: 552, mode: "link", priority: 4 }
        ],
        steps: [
          "1st and 2nd Fusions are the same, with the 4 native kit moves (Phoenix Sun + Wildfire Gale).",
          "3rd Fusion: Eruption (★ Fav #1) + Lava Plume (★ Fav #2) → Scorching Sun (fu-t-fire).",
          "4th final Slot: Hurricane Linked to Fiery Dance (or Will-O-Wisp / Blast Burn)!"
        ]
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
    evolutionLine: "Mewtwo (#150 · Legendary BST 680) · Maturity Lv. 24 and Lv. 44 (+25% Shield on Ult)",
    roleSummary: "Psychic Fusion Special Cannon · Repeats with Projectiles · Passive Genome",
    passiveKey: "genome",
    passiveNotes: [
      "Genome (+10% Damage, HP and Speed): every 6 s, your next crit releases a psychic wave that stuns 100%. Radius 5 m × √Area (max 10 m at Area ×4).",
      "A fusion inherits both moves' upgrades (damage adds up, cooldown multiplies), so the plan fuses every Psychic move. Two Psychic moves always make Mind Distortion, never MissingNo.",
      "Genetic Supremacy and Mind Distortion repeat the cast with Projectiles: at +2 you get 2 copies at 70% (×2.4 damage). Moon Stone, PP Max, Lustrous Orb and PP Up get you there.",
      "Kit moves turn Special thanks to 154 SpA; moves borrowed from other members don't. Heart Stamp and Psychic Fangs are Physical and stay out of the plan.",
      "Psystrike and Psycho Boost are reserved for Genetic Supremacy: the bot never spends them on another fusion."
    ],
    forbiddenVitamins: ["protein"],
    forbiddenStats: ["physical"],

    slotStrategies: {
      3: {
        label: "3 Move Slots Mode (Signature first · up to 3 Fusions)",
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
        links: [],
        steps: [
          "Starting slots: Psycho Cut (Lv. 1) + Psystrike (Lv. 2); the 3rd slot stays free until Psycho Boost (Lv. 7).",
          "1st Fusion: Psystrike + Psycho Boost at Lv. 8 → Genetic Supremacy (fu-150), which frees 1 slot.",
          "In the free slot: Prismatic Laser (or Eerie Spell / Psychic). With Psycho Cut at Lv. 8 → Mind Distortion (fu-t-psychic).",
          "Remaining slot: Eerie Spell, Psychic or Synchronoise; if there's time, another Mind Distortion."
        ]
      },
      4: {
        label: "4 Move Slots Mode (Signature + 2 Mind Distortions)",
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
        links: [],
        steps: [
          "Starting slots: Psycho Cut, Psystrike, Prismatic Laser and Psycho Boost (Lv. 7).",
          "1st Fusion: Psystrike + Psycho Boost → Genetic Supremacy (fu-150).",
          "2nd Fusion: Prismatic Laser + Eerie Spell (★ Fav) or Psychic (★ Fav) → Mind Distortion.",
          "3rd Fusion: Psycho Cut + the leftover Psychic move → another Mind Distortion; 4th slot for Synchronoise or Future Sight."
        ]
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
    evolutionLine: "Mew (#151 · Mythical BST 600) · Maturity Lv. 24 and Lv. 44 (Copies up to 3 Ultimates in a row!)",
    roleSummary: "Special Universal Arcanist (Psychic · All Types) · Passive Ancestral Gene",
    passiveKey: "mew",
    passiveNotes: [
      "Ancestral Gene (+10% Damage, Speed, Area and HP): unlocks all 425 damaging moves (Power ≥ 60) in the game from Lv. 1!",
      "Since Atk and SpA are equal (100/100), Mew does NOT convert physical moves: prioritize only Special moves and mark the 2 Favorites to filter the universal pool.",
      "The key fusion Eternal Slumber (Psychic + Ghost/Dark) has a massive multiplier (QR 7.20) and heals 1.5% of max HP per shot!"
    ],
    forbiddenVitamins: ["protein"],
    forbiddenStats: ["physical"],

    slotStrategies: {
      3: {
        label: "3 Move Slots Mode (Uses 5 moves · 2 Fusions)",
        reserveEmptySlotsUntilLv: 6,
        priorityMoves: [94, 585, 826, 825, 396],
        fallbackMoves: [506, 247, 399, 540, 354, 138, 246, 248],
        fusions: [
          { id: "fu-151", a: 94, b: 585, mode: "fuse", priority: 1 },
          { id: "fu-r-nightmare", a: 826, b: 825, mode: "fuse", priority: 2 }
        ],
        links: [],
        steps: [
          "1st Psychic (Lv. 1 · Starter) + 2nd Moonblast (kit Lv. 7+): raise both to Lv. 8 and fuse Primordial Bubble (fu-151) at Bill's Machine.",
          "3rd Eerie Spell (★ Favorite #2) + 4th Astral Barrage (★ Favorite #1) [or Hex / Shadow Ball / Dark Pulse]: raise to Lv. 8 and fuse Eternal Slumber (fu-r-nightmare, QR 7.20 + healing!).",
          "5th Aura Sphere (kit Lv. 2, never-miss homing) [or Psystrike / Dream Eater]: locks in the final 3rd slot!"
        ]
      },
      4: {
        label: "4 Move Slots Mode (Uses up to 8 moves · 3 Fusions + Link)",
        reserveEmptySlotsUntilLv: 5,
        priorityMoves: [94, 585, 826, 825, 540, 354, 396, 138],
        fallbackMoves: [506, 247, 399, 248, 246, 888],
        fusions: [
          { id: "fu-151", a: 94, b: 585, mode: "fuse", priority: 1 },
          { id: "fu-r-nightmare", a: 826, b: 825, mode: "fuse", priority: 2 },
          { id: "fu-t-psychic", a: 540, b: 354, mode: "fuse", priority: 3 }
        ],
        links: [
          { a: 396, b: 138, mode: "link", priority: 4 }
        ],
        steps: [
          "1st Fusion: Psychic + Moonblast → Primordial Bubble (fu-151).",
          "2nd Fusion: Eerie Spell (★ Fav #2) + Astral Barrage (★ Fav #1) → Eternal Slumber (fu-r-nightmare).",
          "3rd Fusion: Psystrike + Psycho Boost (shared with Mewtwo) → Mind Distortion (fu-t-psychic).",
          "4th final Slot: Aura Sphere Linked to Dream Eater for homing damage + steady lifesteal!"
        ]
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

// ============================================================================
// LABORATÓRIO (Stardust): catálogo espelhado do jogo. O motor no jogo lê o catálogo
// real em tempo de execução; este serve para o painel mostrar nomes e custos.
// Custo do jogo: valor × 0,85, arredondado de 5 em 5.
// ============================================================================
const labRound = (v) => Math.round((v * 0.85) / 5) * 5;
const labGeo = (base, mult) => (lv) => labRound(base * mult ** lv);
const labFixed = (v) => () => labRound(v);
const labSteps = (list) => (lv) => labRound(list[Math.min(lv, list.length - 1)]);

export const LAB_CATALOG = [
  { id: "slot-move", group: "team", max: 1, cost: labFixed(1500), en: "4th move", den: "Unlocks the 4th move slot." },
  { id: "slot-vit", group: "team", max: 2, cost: labSteps([1200, 3000]), en: "Vitamin slots", den: "+1 vitamin slot per level." },
  { id: "choice4", group: "team", max: 1, cost: labFixed(3000), en: "Fourth choice", den: "Level-ups offer 4 choices." },
  { id: "reroll", group: "team", max: 6, cost: labGeo(120, 1.4), en: "Refresh", den: "+1 offer Refresh per run." },
  { id: "banish", group: "team", max: 6, cost: labGeo(150, 1.4), en: "Banish", den: "+1 Banish per run." },
  { id: "skip", group: "team", max: 6, cost: labGeo(80, 1.4), en: "Skip", den: "+1 upgrade Skip per run." },
  { id: "dmg", group: "stats", max: 8, cost: labGeo(100, 1.4), en: "Training", den: "+4% damage per level." },
  { id: "hp", group: "stats", max: 8, cost: labGeo(100, 1.4), en: "Endurance", den: "+8 max HP per level." },
  { id: "atkspd", group: "stats", max: 5, cost: labGeo(220, 1.5), en: "Celerity", den: "+2% attack speed per level." },
  { id: "area", group: "stats", max: 5, cost: labGeo(200, 1.5), en: "Expansion", den: "+3% area per level." },
  { id: "crit", group: "stats", max: 5, cost: labGeo(200, 1.5), en: "Precision", den: "+1% crit per level." },
  { id: "ult", group: "stats", max: 5, cost: labGeo(250, 1.5), en: "Attunement", den: "Ultimate charges 4% faster per level." },
  { id: "spd", group: "stats", max: 6, cost: labGeo(120, 1.45), en: "Agility", den: "+2.5% speed per level." },
  { id: "xp", group: "stats", max: 6, cost: labGeo(120, 1.45), en: "Study", den: "+5% experience per level." },
  { id: "magnet", group: "stats", max: 5, cost: labGeo(80, 1.45), en: "Magnetism", den: "+0.6 pickup range per level." },
  { id: "armor", group: "stats", max: 6, cost: labGeo(120, 1.45), en: "Armor", den: "+2 armor per level." },
  { id: "regen", group: "stats", max: 5, cost: labGeo(120, 1.45), en: "Leftovers", den: "+0.2 regeneration per level." },
  { id: "luck", group: "stats", max: 6, cost: labGeo(140, 1.45), en: "Fortune", den: "+5 luck per level." },
  { id: "gold", group: "stats", max: 6, cost: labGeo(100, 1.45), en: "Commerce", den: "+8% Pokédollars per level." },
  { id: "revive", group: "extra", max: 1, cost: labFixed(5000), en: "Revive", den: "Start each run with a Max Revive." },
  { id: "party", group: "extra", max: 1, cost: labFixed(3500), en: "Support team", den: "+1 slot for caught Alphas (2 to 3)." },
  { id: "bag", group: "extra", max: 1, cost: labFixed(4000), en: "Big bag", den: "Take 3 Bag items into each run." },
  { id: "research", group: "extra", max: 4, cost: labGeo(250, 1.6), en: "Research", den: "+25% research progress per level." },
  { id: "affinity", group: "extra", max: 18, cost: labGeo(280, 1.13), en: "Affinity", den: "Rarer favorite moves show up more often." },
  { id: "archive", group: "extra", max: 6, cost: labSteps([600, 1200, 2000, 3000, 4000, 5500]), en: "Archive", den: "+5 Archive slots per level." }
];

// Passo especial: desbloquear todos os itens do pool (do mais barato ao mais caro)
export const LAB_ITEMS_STEP = "items";

// Árvore padrão: primeiro mais ataques e vitaminas (o que mais muda a força da build),
// depois a 4ª opção e as ferramentas que o bot usa para acertar o plano (Atualizar/Banir),
// então dano e sobrevivência, e por último o que só acelera (XP, ouro, sorte) e os itens.
export const LAB_DEFAULT_TREE = [
  { id: "slot-move", lv: 1 },
  { id: "slot-vit", lv: 1 },
  { id: "slot-vit", lv: 2 },
  { id: "dmg", lv: 2 },
  { id: "choice4", lv: 1 },
  { id: "reroll", lv: 2 },
  { id: "banish", lv: 2 },
  { id: "dmg", lv: 4 },
  { id: "hp", lv: 3 },
  { id: "atkspd", lv: 2 },
  { id: "area", lv: 2 },
  { id: "crit", lv: 2 },
  { id: "revive", lv: 1 },
  { id: "xp", lv: 3 },
  { id: "magnet", lv: 2 },
  { id: "party", lv: 1 },
  { id: "dmg", lv: 6 },
  { id: "hp", lv: 5 },
  { id: "atkspd", lv: 4 },
  { id: "area", lv: 4 },
  { id: "crit", lv: 4 },
  { id: "armor", lv: 3 },
  { id: "regen", lv: 3 },
  { id: "ult", lv: 3 },
  { id: "spd", lv: 3 },
  { id: "dmg", lv: 8 },
  { id: "hp", lv: 8 },
  { id: "atkspd", lv: 5 },
  { id: "area", lv: 5 },
  { id: "crit", lv: 5 },
  { id: "ult", lv: 5 },
  { id: "xp", lv: 6 },
  { id: "magnet", lv: 5 },
  { id: "armor", lv: 6 },
  { id: "regen", lv: 5 },
  { id: "spd", lv: 6 },
  { id: "reroll", lv: 6 },
  { id: "banish", lv: 6 },
  { id: "skip", lv: 6 },
  { id: "luck", lv: 6 },
  { id: "gold", lv: 6 },
  { id: "bag", lv: 1 },
  { id: "research", lv: 4 },
  { id: "affinity", lv: 18 },
  { id: LAB_ITEMS_STEP, lv: 1 }
];

export const DEFAULT_CONFIG = {
  strategyVersion: 2,
  // Laboratório: compra melhorias na ordem da árvore e resgata conquistas (Stardust)
  lab: { enabled: true, claimQuests: true, tree: LAB_DEFAULT_TREE },
  // Jogar dentro da partida: sempre ligado (opção em Ajustes / Alt + A). O botão do topo é o league.autoRun.
  autoPlayEnabled: true,
  controlsVersion: 2,
  activeProfileId: "totodile-158",
  autoDetectPokemon: true,
  slotOverride: "auto", // "auto" | 3 | 4
  vitaminFiveMode: "sustain", // "sustain" (max-potion) | "crit" (dire-hit)
  // Ritmo humano: atraso aleatório antes de cada interação com menus/escolhas (sem travar a tela)
  humanize: { enabled: true, minMs: 2000, maxMs: 3000 },
  league: {
    autoRun: false, // Auto-Liga: volta ao menu e inicia a próxima partida do plano sozinha
    targetId: null, // Pokémon alvo (null = automático, pela ordem dos pendentes)
    farmMode: "standard", // standard (Clássico) | endless (Sobrevivência) | mutation (Mutação do dia)
    species: null, // Pokémon preferido p/ jogar (null = último usado)
    goals: { tasks: true, mutation: true, event: true, league: true }, // ordem: Encargos → Mutação → Evento → Liga
    autoClaim: true, // resgata encargos, bônus e contratos prontos
    autoReroll: true, // troca encargos que o bot não sabe cumprir (1 por período)
    eventFarm: false, // continua no evento mesmo com os objetivos concluídos
    expMinWindow: 2, // Expedição: nunca sai antes deste voo do Pidgeot
    expMaxWindow: 4, // Expedição: sai neste voo mesmo sem cumprir a meta
    expGoalRarity: 4, // meta: 4 Lendário · 3 Épico · 2 Raro · -1 sem meta
    expGoalValue: 0, // meta de valor do botim (0 = sem)
    expUseRope: true, // Corda de Escape em emergência ou meta cumprida
    expHuntBosses: true, // caçar Dominantes/Invocadores (vários itens)
    expPocketEquipped: true, // pôr no bolso seguro um equipado Épico+/variocolor (perde o bônus dele)
    expLeaveNoRevive: "used", // sem como reviver → extrair já: off | used (após gastar) | none (também sem levar)
    expOverlay: true, // janela flutuante no jogo com equipados, bolso e mochila (Expedição)
    riftPolicy: "smart", // Grietas: off | smart (encargos ou Incenso cheio) | always
    buyShinyStone: false, // Encargo de variocolor: comprar Piedra Alba na Loja (preço/limite vêm do jogo)
    expAutoGear: true, // Expedição: equipar o melhor item, levar poções
    expInsure: true, // Expedição: fazer seguro do equipamento (guarda 25% das fichas)
    expSellOverflow: false // Expedição: vender excedente do PC se o depósito estiver cheio
  },
  classicStrategy: {
    minLevelZone1: 16,
    minLevelZone2: 28,
    minLevelZone3: 40,
    maxZoneSeconds: 480, // 08:00 de 10:00 (deixa 2 min de margem segura antes do Enxame Final!)
    minHpPctForBoss: 75,
    healHpPct: 65,
    bossOrbitRadius: 6.2,
    requireAltarsCleared: true,
    requireUltForBoss: true,
    buyChests: true,
    useHypnoLesson: true,
    forgetOffPlanAtHypno: true,
    autoUltimate: true,
    autoMaxForm: true,
    avoidCursedInteractables: true,
    useRerollsAndBanish: true,
    useChallengeAltars: true, // Altar de Desafio só com build/HP folgados (vence = Super Ball)
    rhydonRoars: 1, // 0–3 gritos de Rhydon antes do Guardião (+30% PS nele, +1 Super Ball cada)
    acceptGengarGreed: false, // Altar de Gengar: +20% dificuldade permanente (+25% XP/₽)
    freeCages: true, // Jaulas: 20+10×Zona ₽ por xpNext×0,5×xpGain de XP (≈0,5×xpGain níveis)
    cageTiming: "late" // "late": guarda as jaulas p/ o fim do mapa (pós-Guardião / portal de migração) · "asap": abre na hora
  }
};
