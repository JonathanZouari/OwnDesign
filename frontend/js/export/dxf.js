// Writes a drawing as ASCII DXF R12, in centimetres. CAD draws y upward, so every y is negated.
// R12 has no reliable way to carry Hebrew, so the file holds geometry and an English notice only.
const LAYERS = [["WALLS", 7], ["OPENINGS", 1], ["FURNITURE", 3], ["NOTES", 5]]; // name, AutoCAD colour index
export const DXF_NOTICE = "Conceptual plan only. Not for construction.";
const NOTE_HEIGHT = 15; // cm

const number = (value) => String(Math.round(value * 1000) / 1000 || 0);
const turn = (degrees) => ((degrees % 360) + 360) % 360;

export function toDxf({ shapes, bounds }) {
  const out = [];
  const add = (...values) => out.push(...values); // alternating group codes and values
  const line = (layer, x1, y1, x2, y2) =>
    add(0, "LINE", 8, layer, 10, number(x1), 20, number(-y1), 30, 0, 11, number(x2), 21, number(-y2), 31, 0);

  add(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1009", 9, "$INSUNITS", 70, 5, 0, "ENDSEC");
  add(0, "SECTION", 2, "TABLES");
  add(0, "TABLE", 2, "LTYPE", 70, 1, 0, "LTYPE", 2, "CONTINUOUS", 70, 0, 3, "Solid line", 72, 65, 73, 0, 40, 0, 0, "ENDTAB");
  add(0, "TABLE", 2, "LAYER", 70, LAYERS.length);
  for (const [name, colour] of LAYERS) add(0, "LAYER", 2, name, 70, 0, 62, colour, 6, "CONTINUOUS");
  add(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");

  const known = new Set(LAYERS.map(([name]) => name));
  for (const shape of shapes) {
    if (!known.has(shape.layer)) continue; // room fills are a visual aid, not part of the CAD handoff
    if (shape.type === "line") line(shape.layer, shape.x1, shape.y1, shape.x2, shape.y2);
    if (shape.type === "polygon") {
      shape.points.forEach(([x, y], i) => line(shape.layer, x, y, ...shape.points[(i + 1) % shape.points.length]));
    }
    if (shape.type === "arc") {
      // Mirroring y reverses the direction: the sweep from `from` to `from + 90` becomes -from-90 to -from.
      add(0, "ARC", 8, shape.layer, 10, number(shape.cx), 20, number(-shape.cy), 30, 0, 40, number(shape.r),
        50, number(turn(-shape.from - 90)), 51, number(turn(-shape.from)));
    }
  }
  const noteY = -(bounds.y + bounds.h + 3 * NOTE_HEIGHT);
  add(0, "TEXT", 8, "NOTES", 10, number(bounds.x), 20, number(noteY), 30, 0, 40, NOTE_HEIGHT, 1, DXF_NOTICE);
  add(0, "ENDSEC", 0, "EOF");
  return `${out.join("\r\n")}\r\n`;
}
