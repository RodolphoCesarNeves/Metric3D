const META_TIME = /(?:estimated printing time(?:\s*\([^)]*\))?|model printing time|print time)\s*[:=]\s*([^\r\n]+)/i;
const META_GRAMS = /(?:total\s+)?filament used\s*\[g\]\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)/i;
const META_MM = /(?:total\s+)?filament used\s*\[mm\]\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)/i;

export function parseDurationSeconds(value) {
  if (!value) return null;
  const s = String(value).trim();
  const clock = s.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (clock) return Number(clock[1] || 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
  const parts = s.match(/^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+(?:\.\d+)?)\s*m)?\s*(?:(\d+(?:\.\d+)?)\s*s)?$/i);
  if (parts && (parts[1] !== undefined || parts[2] !== undefined || parts[3] !== undefined)) {
    return Math.round(Number(parts[1] || 0) * 3600 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0));
  }
  const raw = s.match(/^\d+(?:\.\d+)?$/);
  return raw && Number(s) > 0 ? Math.round(Number(s)) : null;
}

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'Não informado pelo OrcaSlicer';
  const totalSeconds = Math.round(seconds);
  const h = Math.floor(totalSeconds / 3600), m = Math.floor((totalSeconds % 3600) / 60), s = totalSeconds % 60;
  return h ? `${h} h ${m} min` : m ? `${m} min ${s} s` : `${s} s`;
}

export function parseGcodePreview(text, maxSegments = 120000) {
  if (!Number.isSafeInteger(maxSegments) || maxSegments < 0) {
    throw new RangeError('maxSegments must be a non-negative safe integer');
  }
  const header = String(text).slice(0, 250000);
  const timeMatch = header.match(META_TIME);
  const gramsMatch = header.match(META_GRAMS);
  const mmMatch = header.match(META_MM);
  const layers = [[]];
  let x = 0, y = 0, z = 0, e = 0, tool = 0, absoluteXY = true, absoluteE = true, unit = 1;
  let offsetX = 0, offsetY = 0, offsetZ = 0;
  const extruderE = new Map();
  const toolUsage = {};
  let totalExtrusionMm = 0;
  let segmentCount = 0, layerMarkers = 0, minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, truncated = false;
  const lines = String(text).split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (/^;\s*LAYER_CHANGE\b/i.test(line)) {
      layerMarkers++;
      if (layers[layers.length - 1].length) layers.push([]);
      continue;
    }
    const toolMatch = line.match(/^T(\d+)\b/i); if (toolMatch) { tool = Number(toolMatch[1]); e = extruderE.get(tool) ?? 0; continue; }
    if (/^G20\b/i.test(line)) { unit = 25.4; continue; }
    if (/^G21\b/i.test(line)) { unit = 1; continue; }
    if (/^G90\b/i.test(line)) { absoluteXY = true; continue; }
    if (/^G91\b/i.test(line)) { absoluteXY = false; continue; }
    if (/^M82\b/i.test(line)) { absoluteE = true; continue; }
    if (/^M83\b/i.test(line)) { absoluteE = false; continue; }
    if (/^G92\b/i.test(line)) {
      for (const match of line.matchAll(/(?:^|\s)([XYZE])\s*(-?(?:\d+\.?\d*|\.\d+))/gi)) {
        const axis = match[1].toUpperCase();
        const value = Number(match[2]) * unit;
        if (axis === 'X') offsetX = x - value;
        else if (axis === 'Y') offsetY = y - value;
        else if (axis === 'Z') offsetZ = z - value;
        else { e = value; extruderE.set(tool, value); }
      }
      continue;
    }
    const code = line.split(';', 1)[0].trim();
    if (!/^G0?\s*[01]\b/i.test(code)) continue;
    const values = {};
    for (const m of code.matchAll(/([XYZEF])\s*(-?(?:\d+\.?\d*|\.\d+))/gi)) values[m[1].toUpperCase()] = Number(m[2]);
    const nx = values.X === undefined ? x : (absoluteXY ? values.X * unit + offsetX : x + values.X * unit);
    const ny = values.Y === undefined ? y : (absoluteXY ? values.Y * unit + offsetY : y + values.Y * unit);
    if (values.Z !== undefined) {
      const nz = absoluteXY ? values.Z * unit + offsetZ : z + values.Z * unit;
      if (!layerMarkers && Math.abs(nz - z) > 0.015 && layers[layers.length - 1].length) layers.push([]);
      z = nz;
    }
    let extruding = false;
    if (values.E !== undefined) {
      const previousE = absoluteE ? (extruderE.has(tool) ? extruderE.get(tool) : 0) : e;
      const eValue = values.E * unit;
      const nextE = absoluteE ? eValue : previousE + eValue;
      extruding = nextE > previousE + 0.00001;
      if (extruding) {
        const delta = absoluteE ? nextE - previousE : eValue;
        if (delta > 0) { totalExtrusionMm += delta; toolUsage[tool] = (toolUsage[tool] || 0) + delta; }
      }
      e = nextE;
      extruderE.set(tool, nextE);
    }
    if ((values.X !== undefined || values.Y !== undefined) && (Math.abs(nx - x) > 0.0001 || Math.abs(ny - y) > 0.0001)) {
      if (segmentCount < maxSegments) {
        layers[layers.length - 1].push([x, y, nx, ny, extruding ? 1 : 0, z, tool]);
        segmentCount++;
      } else {
        truncated = true;
      }
      minX = Math.min(minX, x, nx); maxX = Math.max(maxX, x, nx);
      minY = Math.min(minY, y, ny); maxY = Math.max(maxY, y, ny);
    }
    x = nx; y = ny;
  }
  while (layers.length > 1 && !layers[layers.length - 1].length) layers.pop();
  const markerCount = (String(text).match(/^;\s*LAYER_CHANGE\b/gim) || []).length;
  return {
    layers, layerCount: Math.max(layers.length, markerCount || 0), segmentCount,
    bounds: Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null,
    printTimeSeconds: timeMatch ? parseDurationSeconds(timeMatch[1]) : null,
    filamentGrams: gramsMatch ? Number(gramsMatch[1]) : null,
    filamentMm: mmMatch ? Number(mmMatch[1]) : null,
    truncated, toolUsage, totalExtrusionMm,
  };
}


/**
 * Estimates filament mass and material cost.
 * Slicer-reported grams take precedence over length-based estimation.
 * Length conversion assumes a circular filament cross-section.
 */
export function estimateFilamentCost({
  filamentGrams = null,
  filamentMm = null,
  density = 1.24,
  diameterMm = 1.75,
  pricePerKg = 0,
  wastePercent = 0,
} = {}) {
  const finiteOrNull = value => value == null || value === '' ? null : Number(value);
  const gramsInput = finiteOrNull(filamentGrams);
  const lengthInput = finiteOrNull(filamentMm);
  const rho = Number(density);
  const diameter = Number(diameterMm);
  const price = Number(pricePerKg);
  const waste = Number(wastePercent);

  for (const [name, value] of [['filamentGrams', gramsInput], ['filamentMm', lengthInput], ['density', rho], ['diameterMm', diameter], ['pricePerKg', price], ['wastePercent', waste]]) {
    if (value !== null && !Number.isFinite(value)) throw new TypeError(name + ' must be a finite number');
  }
  if (gramsInput !== null && gramsInput < 0) throw new RangeError('filamentGrams cannot be negative');
  if (lengthInput !== null && lengthInput < 0) throw new RangeError('filamentMm cannot be negative');
  if (!(rho > 0)) throw new RangeError('density must be greater than zero');
  if (!(diameter > 0)) throw new RangeError('diameterMm must be greater than zero');
  if (price < 0) throw new RangeError('pricePerKg cannot be negative');
  if (waste < 0 || waste > 500) throw new RangeError('wastePercent must be between 0 and 500');

  const source = gramsInput > 0 ? 'slicer' : lengthInput > 0 ? 'length' : 'unavailable';
  const baseGrams = source === 'slicer'
    ? gramsInput
    : source === 'length'
      ? (lengthInput * Math.PI * (diameter / 2) ** 2 / 1000) * rho
      : null;
  const grams = baseGrams === null ? null : baseGrams * (1 + waste / 100);
  const cost = grams === null || price === 0 ? null : grams * price / 1000;

  return {
    source,
    baseGrams,
    wasteGrams: grams === null ? null : grams - baseGrams,
    grams,
    kilograms: grams === null ? null : grams / 1000,
    cost,
  };
}
