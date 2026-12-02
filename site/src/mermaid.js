// Renders each ```mermaid block of the page as a diagram, in the stylesheet's
// colors, and again when the color scheme changes. Without JavaScript the
// block stays as its source; with it, the source stays one click away.
import mermaid from 'mermaid';

const figures = [...document.querySelectorAll('figure.diagram')];
const sources = figures.map((figure) => figure.querySelector('code').textContent);
const dark = matchMedia('(prefers-color-scheme: dark)');
let generation = 0;

function themeVariables() {
  const style = getComputedStyle(document.documentElement);
  const token = (name) => style.getPropertyValue(`--${name}`).trim();
  const [bg, fg, muted, border, surface, accent, accentSoft] =
    ['bg', 'fg', 'muted', 'border', 'surface', 'accent', 'accent-soft'].map(token);
  return {
    darkMode: dark.matches,
    fontFamily: token('sans'),
    fontSize: '15px',
    background: bg,
    textColor: fg,
    lineColor: muted,
    primaryColor: surface,
    primaryTextColor: fg,
    primaryBorderColor: border,
    secondaryColor: surface,
    tertiaryColor: bg,
    clusterBkg: bg,
    clusterBorder: border,
    titleColor: fg,
    edgeLabelBackground: bg,
    actorBkg: surface,
    actorBorder: border,
    actorTextColor: fg,
    actorLineColor: border,
    signalColor: fg,
    signalTextColor: fg,
    labelBoxBkgColor: surface,
    labelBoxBorderColor: border,
    labelTextColor: fg,
    loopTextColor: fg,
    noteBkgColor: accentSoft,
    noteBorderColor: accent,
    noteTextColor: fg,
    sequenceNumberColor: bg,
  };
}

async function renderAll() {
  const current = ++generation;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    themeVariables: themeVariables(),
    flowchart: { nodeSpacing: 24, rankSpacing: 36, padding: 10 },
    sequence: { actorMargin: 24, width: 120, boxMargin: 8, noteMargin: 8, messageMargin: 32, mirrorActors: false },
  });
  for (const [i, figure] of figures.entries()) {
    let svg;
    try {
      ({ svg } = await mermaid.render(`diagram-${current}-${i}`, sources[i]));
    } catch (error) {
      console.error(error);
      continue;
    }
    if (current !== generation) return;
    let view = figure.querySelector('.diagram-view');
    if (!view) {
      view = document.createElement('div');
      view.className = 'diagram-view';
      const details = document.createElement('details');
      details.innerHTML = '<summary>Diagram source</summary>';
      details.append(figure.querySelector('pre'));
      figure.replaceChildren(view, details);
    }
    view.innerHTML = svg;
    // Mermaid scales a diagram down to fit; below 60% of its size the labels
    // get too small to read, so the view scrolls instead.
    const drawn = view.querySelector('svg');
    const natural = parseFloat(drawn.style.maxWidth);
    if (natural) drawn.style.minWidth = `${Math.round(natural * 0.6)}px`;
  }
}

renderAll();
dark.addEventListener('change', renderAll);
