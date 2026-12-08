(function () {
  "use strict";

  const shapes = {
    square: '<rect x="5" y="5" width="14" height="14"/>',
    circle: '<circle cx="12" cy="12" r="7"/>',
    triangle: '<path d="M12 4 L20 19 H4 Z"/>',
    triangleDown: '<path d="M4 5 H20 L12 20 Z"/>',
    diamond: '<path d="M12 3 L20 12 L12 21 L4 12 Z"/>',
    plus: '<path d="M12 4 V20 M4 12 H20"/>',
    cross: '<path d="M5 5 L19 19 M19 5 L5 19"/>',
    rectangle: '<rect x="3" y="7" width="18" height="10"/>',
    pentagon: '<path d="M12 3 L21 10 L18 20 H6 L3 10 Z"/>',
    hexagon: '<path d="M7 4 H17 L21 12 L17 20 H7 L3 12 Z"/>',
    star: '<path d="M12 2 L14.6 8.6 L21.6 9 L16.2 13.5 L18 20.5 L12 16.7 L6 20.5 L7.8 13.5 L2.4 9 L9.4 8.6 Z"/>',
    bullet: '<circle cx="12" cy="12" r="4.5"/>'
  };
  const entries = [
    [0, "Square", "square"], [1, "Circle", "circle"], [2, "Triangle up", "triangle"],
    [3, "Plus", "plus"], [4, "Cross", "cross"], [5, "Diamond", "diamond"],
    [6, "Triangle down", "triangleDown"], [7, "Square with cross", "square cross"],
    [8, "Asterisk", "plus cross"], [9, "Diamond with plus", "diamond plus"],
    [10, "Circle with plus", "circle plus"], [11, "Triangles up and down", "triangle triangleDown"],
    [12, "Square with plus", "square plus"], [13, "Circle with cross", "circle cross"],
    [14, "Square with triangle", "square triangle"], [15, "Solid square", "square", "solid"],
    [16, "Solid circle", "circle", "solid"], [17, "Solid triangle up", "triangle", "solid"],
    [18, "Solid diamond", "diamond", "solid"], [19, "Filled circle", "circle", "solid"],
    [20, "Bullet", "bullet", "solid"], [21, "Circle with fill", "circle", "filled"],
    [22, "Square with fill", "square", "filled"], [23, "Diamond with fill", "diamond", "filled"],
    [24, "Triangle up with fill", "triangle", "filled"], [25, "Triangle down with fill", "triangleDown", "filled"],
    ["rectangle-open", "Rectangle", "rectangle"], ["rectangle-solid", "Solid rectangle", "rectangle", "solid"],
    ["rectangle-plus", "Rectangle with plus", "rectangle plus"],
    ["pentagon-open", "Pentagon", "pentagon"], ["pentagon-solid", "Solid pentagon", "pentagon", "solid"],
    ["pentagon-plus", "Pentagon with plus", "pentagon plus"],
    ["hexagon-open", "Hexagon", "hexagon"], ["hexagon-solid", "Solid hexagon", "hexagon", "solid"],
    ["hexagon-cross", "Hexagon with cross", "hexagon cross"],
    ["star-open", "Star", "star"], ["star-solid", "Solid star", "star", "solid"],
    ["star-plus", "Star with plus", "star plus"],
    ["geocodile-logo", "GeoCodile logo", ""]
  ].map(([value, label, parts, fill]) => ({value, label, parts: parts.split(" "), fill: fill || "open"}));

  const lookup = new Map(entries.map(entry => [String(entry.value), entry]));
  const aliases = {circle: 19, square: 15, "triangle-up": 17, "triangle-down": 25,
    diamond: 18, cross: 3, x: 4, pentagon: "pentagon-solid", star: "star-solid"};

  function roman(number) {
    if (!Number.isInteger(number) || number < 1 || number > 3999) return null;
    const numerals = [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],
      [50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]];
    let result = "";
    for (const [amount, glyph] of numerals) while (number >= amount) { result += glyph; number -= amount; }
    return result;
  }

  function textSymbol(kind, value) {
    const text = String(value);
    const valid = kind === "upper" ? /^[A-Z]$/.test(text) : kind === "lower" ? /^[a-z]$/.test(text)
      : kind === "number" ? /^(?:0|[1-9][0-9]{0,3})$/.test(text) && Number(text) <= 3999
      : kind === "roman" ? /^(?=.)M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(text) : false;
    return valid ? {value: `text:${kind}:${text}`, label: `${kind} ${text}`, text} : null;
  }

  function resolve(value) {
    if (value === null || value === undefined || value === "") return null;
    const raw = String(value).trim();
    const match = /^text:(upper|lower|number|roman):(.+)$/.exec(raw);
    if (match) return textSymbol(match[1], match[2]);
    const key = raw.toLowerCase();
    return lookup.get(key) || lookup.get(String(aliases[key])) || null;
  }

  function svg(entry) {
    if (!entry) return "";
    if (entry.value === "geocodile-logo") return '<svg viewBox="320 100 980 780" aria-hidden="true" focusable="false"><image href="./Style/geocodile-reference.png" width="1536" height="1024"/></svg>';
    if (entry.text) {
      const isRoman = entry.value.startsWith("text:roman:");
      const size = entry.text.length > 3 ? 11 : entry.text.length > 1 ? 15 : 20;
      const fit = entry.text.length > 2 ? ' textLength="20" lengthAdjust="spacingAndGlyphs"' : "";
      const font = isRoman ? 'Georgia, "Times New Roman", serif' : "system-ui, sans-serif";
      return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><text x="12" y="17.5" text-anchor="middle" font-family='${font}' font-size="${size}" font-weight="600" fill="currentColor"${fit}>${entry.text}</text></svg>`;
    }
    const body = entry.parts.map((part, index) => {
      const fill = index ? "none" : entry.fill === "solid" ? "currentColor"
        : entry.fill === "filled" ? "var(--symbol-fill, #9ab8b4)" : "none";
      return `<g fill="${fill}">${shapes[part]}</g>`;
    }).join("");
    return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  }

  window.SymbolLibrary = {entries, resolve, svg, textSymbol, roman};
})();
