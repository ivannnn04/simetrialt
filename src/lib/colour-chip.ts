/**
 * A colour chip for an option value ("VA powder coated anthracite", "Natural oak", "Chromed"…), so the
 * product page can show colours and finishes as colour dots instead of text only.
 * Works on the English supplier text (before translation). Returns a CSS background or null when the
 * value names no recognisable colour or finish.
 */

const METAL = (a: string, b: string, mid = "#ffffff") => `linear-gradient(135deg, ${a} 0%, ${mid} 45%, ${b} 100%)`;

/** longest/most specific names first: "dove grey" before "grey", "air-force blue" before "blue" */
const COLOURS: [RegExp, string][] = [
  // metals and metallic finishes
  [/black alumin|black metal|black chrom|black[^,]*ni(ck|ch)el|nickel black/i, METAL("#4a4a4c", "#1e1e20", "#8a8a8d")],
  [/polished alumin|chrom|inox|stainless|silver|anodi[sz]ed alumin|natural alumin/i, METAL("#9ea3a8", "#7c8187")],
  [/satin brass|brass|matt gold|\bgold\b/i, METAL("#b8913f", "#8c6a24")],
  [/copper/i, METAL("#b8734a", "#8a4f2c")],
  [/bronze/i, METAL("#8a6a45", "#5e4528")],
  [/nickel|nichel/i, METAL("#a9a59c", "#85817a")],
  [/zinc/i, METAL("#b9bcbf", "#8f9396")],
  [/corten/i, "#8b4a2b"],
  // woods
  [/wenge/i, "#4a3528"],
  [/walnut|noce/i, "#6b4a33"],
  [/black stained|black ash|ebon/i, "#2b2622"],
  [/white stained|bleached/i, "#e6ddd0"],
  [/blond|natural (oak|\bash\b|beech)|natural wood/i, "#c9a77c"],
  // greys and neutrals
  [/anthracite|antracite|graphite|charcoal|dark grey|dark gray/i, "#3d3f42"],
  [/dove grey|dove gray|\btortora\b|taupe/i, "#a39b8f"],
  [/light grey|light gray|pearl grey|silver grey/i, "#c8c8c6"],
  [/grey|gray|grigio|cement|concrete|stone/i, "#8d8f91"],
  [/black|\bnero\b|onyx/i, "#1f1f1f"],
  [/\bau lait\b|latte/i, "#c8b096"],
  [/greige/i, "#b4aa9c"],
  [/off.?white|ivory|cream|ecru|winter white|\bmilk\b|\bpanna\b/i, "#f1ebde"],
  [/white|bianco|blanco/i, "#ffffff"],
  [/linen|\bsand\b|beige|natural|\blino\b|\bdune\b/i, "#d9ccb4"],
  [/mocha|moka|coffee|chocolate|brown|marrone|cognac|tobacco|tabacco/i, "#6a4a3a"],
  [/caramel|camel|honey|\btan\b|cuoio/i, "#b0814f"],
  [/butter/i, "#f0dea0"],
  // colours
  [/terracotta|terra cotta|\brust\b/i, "#b45a3c"],
  [/brick red|bordeaux|burgundy|carmine|\bwine\b/i, "#8e2f2a"],
  [/\bred\b|rosso|poppy/i, "#c0392b"],
  [/pink|\brose\b|blush/i, "#e3b5b0"],
  [/orange|arancio/i, "#e07b39"],
  [/ochre|ocra|mustard|saffron/i, "#c9952e"],
  [/yellow|giallo|lemon/i, "#e8c547"],
  [/olive/i, "#7c7a46"],
  [/sage/i, "#9caf88"],
  [/forest|bottle green|dark green/i, "#2f4a35"],
  [/aquamarine|turquoise|teal|petrol/i, "#3f8f8c"],
  [/green|verde|mint|cactus/i, "#5f8a5a"],
  [/air.?force blue|avio/i, "#5b7a99"],
  [/navy|marine|dark blue|blu notte/i, "#24324f"],
  [/light blue|\bsky\b|celeste/i, "#a8c6df"],
  [/blue|\bblu\b|azzurro|indigo|denim|grotto/i, "#3b5f8f"],
  [/plum|purple|violet|aubergine|lilac|lavender/i, "#6c4a6e"],
  // plain wood last, so "grey lacquered beech" reads as grey
  [/\boak\b|\bash\b|\bbeech\b|\bbirch\b|\bteak\b|iroko|acacia|bamboo|rattan|wicker|\bcane\b/i, "#c9a77c"],
];

/** "Fabric group 1C", "Leather cat. P", "Basic", "LED White"… are price grades or features, not colours */
const NOT_A_COLOUR = /group|cat\.|category|grade|price|LED|RGB|self.?watering|^basic$|^simple|^lacquered$|^item$|\bCOM\b|customer|optional|cushion/i;

export function colourChip(value: string): string | null {
  if (!value || NOT_A_COLOUR.test(value)) return null;
  for (const [re, css] of COLOURS) if (re.test(value)) return css;
  return null;
}

/** option axes whose values are colours or finishes */
export const COLOUR_AXES = /^(colour|color|frame|finish|seat|top|base|legs|structure|shell|metal|wood|upholstery colour|fabric colour)$/i;
