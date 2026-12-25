// Builds a Path of Building 2 code the way PoB does (see its Build.lua and ImportTab.lua), for tests and pictures.
const zlib = require('zlib');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
module.exports = ({ level = 61, className = 'Ranger', ascend = 'Deadeye', stats = {}, skills = [], items = {}, nodes = 84, root = 'PathOfBuilding2' }) => {
  const names = Object.keys(items);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<${root}><Build level="${level}" className="${className}" ascendClassName="${ascend}" mainSocketGroup="1">${Object.entries(stats).map(([k, v]) => `<PlayerStat stat="${k}" value="${v}"/>`).join('')}</Build>
<Tree activeSpec="1"><Spec title="Default" nodes="${Array.from({ length: nodes }, (_, i) => 1000 + i)}"/></Tree>
<Skills activeSkillSet="1"><SkillSet id="1">${skills.map((g) => `<Skill enabled="true" mainActiveSkill="1">${g.map((n, i) => `<Gem nameSpec="${esc(n)}" skillId="${i ? 'Support' : ''}${esc(n).replace(/ /g, '')}" enabled="true" level="15"/>`).join('')}</Skill>`).join('')}</SkillSet></Skills>
<Items activeItemSet="1">${names.map((n, i) => `<Item id="${i + 1}">\n${esc(items[n])}\n</Item>`).join('')}<ItemSet id="1">${names.map((n, i) => `<Slot name="${n}" itemId="${i + 1}"/>`).join('')}</ItemSet></Items></${root}>`;
  return zlib.deflateSync(xml).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
};
