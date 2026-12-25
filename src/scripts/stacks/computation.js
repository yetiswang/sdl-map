// The layers of computation that hold tools. A research question is no tool, and each link to experiments names its lab itself.
export const SPLIT = ['methods', 'engines', 'data', 'workflow', 'learned'];

// What a paper from an automated lab reported for the chosen sample form, then the rest. Null where a layer is not split.
export function splitLayer({ id, items }, form) {
  if (!SPLIT.includes(id)) return null;
  const own = (i) => (i.lab ?? []).some((u) => u.form === form);
  return { reported: items.filter(own), field: items.filter((i) => !own(i)) };
}

// A lab paper that is also the source of the item's sentence is not named twice.
export const namedByLab = ({ source, lab = [] }) => lab.some((u) => u.source === source);

// The lab papers of an item for the other sample forms, one group for each form.
export const otherForms = ({ lab = [] }, form) => [...new Set(lab.map((u) => u.form))].filter((f) => f !== form).map((f) => ({ form: f, uses: lab.filter((u) => u.form === f) }));
