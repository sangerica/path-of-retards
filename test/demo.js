// Made-up items and answers for the pictures only.
const L = '\n--------\n', it = (c, r, n, b, ...s) => [`Item Class: ${c}\nRarity: ${r}\n${n}\n${b}`, ...s].join(L);
exports.duel = [
  it('Bows', 'Rare', 'Storm Thirst', 'Dualstring Bow', 'Physical Damage: 41-78 (augmented)\nLightning Damage: 6-141 (lightning)\nCritical Hit Chance: 5.00%\nAttacks per Second: 1.25 (augmented)', 'Requirements:\nLevel: 58', 'Item Level: 63', '+18% to Cold Resistance (rune)', 'Adds 6 to 141 Lightning Damage\n9% increased Attack Speed\n+61 to Dexterity\n+22% to Critical Damage Bonus'),
  it('Bows', 'Rare', 'Dragon Wing', 'Gemini Bow', 'Physical Damage: 52-96 (augmented)\nLightning Damage: 12-262 (lightning)\nCritical Hit Chance: 6.10%\nAttacks per Second: 1.38 (augmented)', 'Requirements:\nLevel: 66', 'Item Level: 74', 'Adds 12 to 262 Lightning Damage\n17% increased Attack Speed\n+3 to Level of all Projectile Skills\n+24 to Dexterity'),
];
const pob = (r, n, b, props, ...mods) => `Rarity: ${r}
${n}
${b}
${props}
Implicits: 0
${mods.join('\n')}`;
exports.build = { level: 67, className: 'Ranger', ascend: 'Deadeye', nodes: 92,
  stats: { CombinedDPS: 48210.4, TotalDPS: 41876.2, AverageDamage: 16489.1, Speed: 2.54, PreEffectiveCritChance: 38.6, CritMultiplier: 2.94, HitChance: 96, Str: 71, ReqStr: 48, Dex: 246, ReqDex: 163, Int: 88, ReqInt: 61,
    PhysicalMaximumHitTaken: 2874, FireMaximumHitTaken: 5210, ColdMaximumHitTaken: 7466, LightningMaximumHitTaken: 6032, ChaosMaximumHitTaken: 2119, Spirit: 142, SpiritUnreserved: 12, Life: 1964, LifeRegenRecovery: 31.2, Mana: 512, ManaRegenRecovery: 44.7, EnergyShield: 218,
    TotalEHP: 14320, Armour: 184, PhysicalDamageReduction: 3, Evasion: 9412, EvadeChance: 61, FireResist: 61, ColdResist: 75, ColdResistOverCap: 0, LightningResist: 68, ChaosResist: 12 },
  skills: [['Lightning Arrow', 'Martial Tempo', 'Scattershot', 'Lightning Infusion'], ['Lightning Rod', 'Rapid Attacks', 'Overcharge'], ['Herald of Thunder', 'Magnified Effect'], ["Sniper's Mark", 'Mark for Death'], ['Orb of Storms', 'Overabundance'], ['Wind Dancer'], ['Escape Shot', 'Cold Infusion']],
  items: { 'Weapon 1': pob('RARE', 'Storm Thirst', 'Dualstring Bow', 'LevelReq: 58', 'Adds 6 to 141 Lightning Damage', '9% increased Attack Speed', '+61 to Dexterity'),
    'Weapon 2': pob('RARE', 'Hawk Flight', 'Primed Quiver', 'LevelReq: 55', 'Adds 3 to 70 Lightning Damage to Attacks', '12% increased Attack Speed'),
    Helmet: pob('RARE', 'Raven Visor', 'Hunter Hood', 'Evasion: 412', '+84 to maximum Life', '+31% to Fire Resistance', '+22% to Cold Resistance'), 'Body Armour': pob('RARE', 'Woe Pelt', "Scout's Vest", 'Evasion: 890', '+96 to maximum Life', '+27% to Lightning Resistance', '+35 to Dexterity'),
    Gloves: pob('MAGIC', 'Swift Suede Bracers', 'Suede Bracers', 'Evasion: 96', '11% increased Attack Speed').replace('Suede Bracers\nEvasion', 'Evasion'), Boots: pob('UNIQUE', 'Wanderlust', 'Wrapped Sandals', 'Energy Shield: 28', '20% increased Movement Speed'),
    Amulet: pob('RARE', 'Gale Locket', 'Amber Amulet', 'LevelReq: 60', '+42 to Spirit', '+18% to all Elemental Resistances', '+55 to maximum Life'), 'Ring 1': pob('RARE', 'Ember Coil', 'Ruby Ring', 'LevelReq: 50', '+25% to Fire Resistance', '+40 to maximum Life'),
    'Ring 2': pob('RARE', 'Dusk Loop', 'Topaz Ring', 'LevelReq: 48', '+28% to Lightning Resistance', '+61 to maximum Life'), Belt: pob('RARE', 'Oath Clasp', 'Rawhide Belt', 'LevelReq: 52', '+88 to maximum Life', '+24% to Cold Resistance') } };
exports.chat = [
  ['What should I upgrade next?', 'Your bow. Everything else carries its weight, and Lightning Arrow scales with whatever damage is on the weapon.\n\nLook for high added lightning damage, attack speed and levels to projectile skills. While you shop, find 14% fire resistance: you\'re at 61%.'],
  ['Compare Storm Thirst and Dragon Wing for my build. Which should I wear, and why?', 'Wear Dragon Wing. It hits much harder with lightning, attacks faster, and the three projectile levels help every arrow skill you use.\n\nYou give up 18% cold resistance and 37 Dexterity. You\'ll drop to 57% cold, so pick up cold resistance elsewhere.'],
];
exports.scene = 'radial-gradient(60% 45% at 44% 55%,rgba(196,132,62,.38),transparent 70%),radial-gradient(18% 14% at 72% 30%,rgba(214,120,40,.35),transparent),repeating-linear-gradient(28deg,rgba(0,0,0,.20) 0 3px,transparent 3px 96px),repeating-linear-gradient(-28deg,rgba(0,0,0,.24) 0 3px,transparent 3px 96px),radial-gradient(100% 90% at 46% 52%,#4a3a28,#1c1712 55%,#070605)';
