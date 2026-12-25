// Shows a choice in the flat drawing: the open part stands out, and so does what
// the chosen option adds. An option the drawing does not know changes nothing.
export function showFlat(stage, { view, part, option }) {
  stage.dataset.showing = view;
  for (const drawing of stage.querySelectorAll('[data-drawing]')) {
    const mark = (nodes, is) => {
      nodes.forEach((n) => n.classList.toggle('is-on', is(n)));
      return nodes.some(is);
    };
    const mine = drawing.dataset.drawing === view;
    drawing.classList.toggle('has-part', mark([...drawing.querySelectorAll('[data-part]')], (n) => n.dataset.part === part));
    drawing.classList.toggle('has-choice', mark([...drawing.querySelectorAll('[data-for]')], (n) => mine && n.dataset.for === option));
  }
}

// Shows which layers of computation are open, and which have no source for this sample form.
export function showLayers(stage, layers) {
  for (const { id, open, empty } of layers) {
    for (const shape of stage.querySelectorAll(`svg [data-plate="${id}"]`)) {
      shape.classList.toggle('is-on', open);
      shape.classList.toggle('is-empty', empty);
    }
    const name = stage.querySelector(`#stacks-layers [data-layer="${id}"]`);
    name.setAttribute('aria-expanded', open);
    name.classList.toggle('is-empty', empty);
  }
}
