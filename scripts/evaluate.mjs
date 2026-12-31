/** Compile a separate, reviewed model cohort. Never use the catalog or its scores as evidence. */
import core from '../assets/score-core.js';

const { keys, composite } = core;
const text = x => typeof x === 'string' && !!x.trim();
const positive = x => Number.isSafeInteger(x) && x > 0;
const ratio = x => Number.isFinite(x) && x >= 0 && x <= 1;
const names = ['swe','fix','terminal','bfcl','livebench','reason','functional','blind','responsive_a11y','simpleqa','grounded_suite'];
const unique = xs => Array.isArray(xs) && xs.length && xs.every(text) && new Set(xs).size === xs.length;
const https = x => text(x) && URL.canParse(x) && new URL(x).protocol === 'https:';

export function normalize(x, { low, high, direction }) {
  if (!ratio(x) || ![1,-1].includes(direction) || !Number.isFinite(low) || !Number.isFinite(high) || low >= high)
    throw new RangeError('Invalid relative scale');
  return Math.max(0, Math.min(100, 100 * (direction * x - low) / (high - low)));
}

function check(s, r, row, p, seen, id) {
  if (!r || r.raw == null) return 'unmeasured';
  if (r.status !== 'verified' || !text(r.reviewer) || !https(r.sourceUrl) || !https(r.artifactUrl) ||
      !text(r.runAt) || !Number.isFinite(Date.parse(r.runAt)) || !text(r.artifactHash)) return 'unverified';
  if (r.modelRevision !== row.revision || r.protocolId !== p.protocolId ||
      r.referenceSet !== p.referenceSet || !s ||
      !['datasetVersion','manifestHash','promptHash','agentVersion','toolsHash','budgetHash','judgeVersion','harnessCommit']
        .every(k => text(s[k]) && r[k] === s[k])) return 'incompatible';
  if (!positive(s.tasks) || !positive(s.repeats) || s.repeats < p.minimumRepeats ||
      r.nUnique !== s.tasks || r.nValid !== s.tasks * s.repeats || r.nExpected !== r.nValid ||
      !Number.isFinite(r.costUsd) || r.costUsd < 0) return 'incomplete';
  if (!unique(r.observationIds) || r.observationIds.length !== r.nValid || r.observationIds.some(u => seen.has(u)))
    return 'duplicate_or_missing_evidence';
  if (id === 'simpleqa' || id === 'grounded_suite') {
    const strata = id === 'simpleqa' ? ['simpleqa'] : ['answerable','insufficient','must_refuse'];
    const groups = strata.map(k => r.outcomes?.[k]);
    if (groups.some(g => !g || !positive(g.n) || !['correct','wrong','unattempted','refusals'].every(k =>
      Number.isSafeInteger(g[k]) && g[k] >= 0 && g[k] <= g.n) ||
      g.correct + g.wrong + g.unattempted !== g.n) ||
      groups.reduce((a,g) => a + g.n, 0) !== r.nValid ||
      Math.abs(groups.reduce((a,g) => a + g.correct / g.n, 0) / groups.length - r.raw) > 1e-8)
      return 'invalid_outcomes';
  }
  for (const u of r.observationIds) seen.add(u);
  return null;
}

export function evaluate(p) {
  const groups = p.components;
  if (!Array.isArray(p.submissions) || !Array.isArray(p.targets) || Object.keys(groups).length !== keys.length)
    throw new Error('Invalid cohort');
  const inputs = keys.flatMap(k => Object.keys(groups[k] ?? {}));
  if (!text(p.protocolId) || p.track !== 'model' || !positive(p.minimumRepeats) || p.minimumRepeats < 3 ||
      inputs.length !== names.length || names.some(n => !inputs.includes(n)) ||
      keys.some(k => !Object.values(groups[k]).every(positive) || Object.values(groups[k]).reduce((a,b) => a+b,0) !== 100))
    throw new Error('Invalid protocol definition');
  const ready = p.status === 'approved' && text(p.snapshotId) && text(p.referenceSet) &&
    unique(p.referenceModels) && p.referenceModels.length >= 20 && unique(p.targets) &&
    !p.targets.some(id => p.referenceModels.includes(id));
  if (p.status !== 'draft' && !ready) throw new Error('Missing frozen reference set or targets');
  const registry = new Map();
  for (const row of p.submissions) {
    if (!text(row.revision) || !p.targets.includes(row.revision) || registry.has(row.revision))
      throw new Error('Ambiguous or unknown model revision');
    registry.set(row.revision, row);
  }
  const rows = p.targets.map(revision => {
    const row = registry.get(revision);
    const seen = new Set(), errors = {}, normalized = {}, axes = {};
    for (const id of inputs) {
      const raw = row?.results?.[id];
      const reason = !ready ? 'draft' : check(p.specs[id], raw, row, p, seen, id);
      if (reason) errors[id] = reason;
      else {
        try { normalized[id] = normalize(raw.raw, p.specs[id]); }
        catch { errors[id] = 'invalid_scale'; }
      }
    }
    for (const axis of keys) {
      const terms = Object.entries(groups[axis]);
      axes[axis] = terms.every(([k]) => Number.isFinite(normalized[k]))
        ? terms.reduce((sum, [k, weight]) => sum + normalized[k] * weight, 0) / 100 : null;
    }
    const { scores, algo } = composite(axes, null);
    const eligible = !!algo && !Object.keys(errors).length;
    return { revision, eligible, scores, algo, normalized, errors, interval: null };
  });
  return { protocolId: p.protocolId, snapshotId: p.snapshotId, status: p.status, track: p.track,
    source: '/data/evals/v2.json', targetCount: rows.length, eligibleCount: rows.filter(r => r.eligible).length, rows };
}
