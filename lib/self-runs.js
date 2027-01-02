// 自测记录的校验、合并与存盘格式。后端接口和命令行脚本共用。
// 分类与 assets/blend.js 的 AXIS_OF 一致，由测试保证。
export const SCHEMA = 'gouzikit-self/1';
export const CATS = ['code', 'agent', 'tools', 'chat', 'instruct', 'safety', 'logic', 'math', 'long', 'honest', 'works'];
const KEEP = 800;

/** 校验并只保留需要的字段。任何一条不合格就整体拒绝，避免存入一半。 */
export function check(runs, now = Date.now()) {
  if (!Array.isArray(runs) || !runs.length || runs.length > 400) throw new Error('没有可用的自测记录');
  return runs.map((r) => {
    const t = Date.parse(r?.at);
    if (Number.isNaN(t) || t > now + 6e5) throw new Error('记录时间不对');
    if (typeof r.model !== 'string' || r.model.length > 120 || !/^[a-z0-9][\w.-]*\/[\w.:-]+$/i.test(r.model)) throw new Error('型号格式不对');
    if (!Array.isArray(r.items) || !r.items.length || r.items.length > 120) throw new Error('题目数量不对');
    return { at: new Date(t).toISOString(), model: r.model, items: r.items.map((i) => {
      if (typeof i?.id !== 'string' || !/^[\w-]{1,60}$/.test(i.id) || !CATS.includes(i.cat) || ![1, 2, 3, 4].includes(i.level) || typeof i.ok !== 'number' || !(i.ok >= 0 && i.ok <= 1)) throw new Error('题目成绩格式不对');
      return { id: i.id, cat: i.cat, level: i.level, ok: Math.round(i.ok * 1000) / 1000 };
    }) };
  });
}
/** 同一时间、同一型号只保留一份，重复提交不会重复计分。 */
export function merge(old, fresh) {
  const all = new Map([...old, ...fresh].map((r) => [r.at + '|' + r.model, r]));
  return [...all.values()].sort((a, b) => a.at.localeCompare(b.at) || a.model.localeCompare(b.model)).slice(-KEEP);
}
export const serialize = (runs) => `{"schema":"${SCHEMA}","runs":[\n${runs.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`;
