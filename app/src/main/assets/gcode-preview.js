const META_TIME = /(?:estimated printing time(?:\s*\([^)]*\))?|model printing time|print time)\s*[:=]\s*([^\r\n]+)/i;
const META_GRAMS = /(?:total\s+)?filament used\s*\[g\]\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)/i;
const META_MM = /(?:total\s+)?filament used\s*\[mm\]\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)/i;
const META_LAYERS = /total\s+layer\s+number\s*[:=]\s*(\d+)/i;
const MAX_DECLARED_LAYER_COUNT = 1_000_000;

function parseSafeMetadataNumber(match) {
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER ? value : null;
}

function parseSafeMetadataList(match) {
  if (!match) return [];
  return match[1].split(/[;,]/).map(value => {
    const n = Number(value.trim());
    return Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER ? n : null;
  });
}

function extractPerFilamentMetadata(header, unit) {
  const values = [];
  const expectedUnit = unit.toLowerCase();
  const linePattern = /^\s*;\s*(?:total\s+)?filament used\s*\[([^\]]+)\]\s*[:=]\s*([^\r\n]+)$/i;
  for (const line of header.split(/\r?\n/)) {
    const match = line.match(linePattern);
    if (!match || match[1].trim().toLowerCase() !== expectedUnit) continue;
    for (const raw of match[2].split(/[;,]/)) {
      const n = Number(raw.trim());
      values.push(Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER ? n : null);
    }
  }
  return values;
}

export function parseDurationSeconds(value) {
  if (!value) return null;
  const s = String(value).trim();
  const clock = s.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (clock) {
    const seconds = Number(clock[1] || 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
    return Number.isSafeInteger(seconds) ? seconds : null;
  }
  const parts = s.match(/^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+(?:\.\d+)?)\s*m)?\s*(?:(\d+(?:\.\d+)?)\s*s)?$/i);
  if (parts && (parts[1] !== undefined || parts[2] !== undefined || parts[3] !== undefined)) {
    const seconds = Number(parts[1] || 0) * 3600 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0);
    return Number.isSafeInteger(Math.round(seconds)) ? Math.round(seconds) : null;
  }
  const raw = s.match(/^\d+(?:\.\d+)?$/);
  const seconds = raw ? Number(s) : NaN;
  return Number.isSafeInteger(Math.round(seconds)) && seconds > 0 ? Math.round(seconds) : null;
}

export function formatDuration(seconds) {
  if (!Number.isSafeInteger(Math.round(seconds)) || seconds <= 0) return 'Não informado pelo OrcaSlicer';
  const totalSeconds = Math.round(seconds);
  const h = Math.floor(totalSeconds / 3600), m = Math.floor((totalSeconds % 3600) / 60), s = totalSeconds % 60;
  return h ? `${h} h ${m} min` : m ? `${m} min ${s} s` : `${s} s`;
}

function interpolateArcPoints(x, y, nx, ny, values, clockwise, unit) {
  let cx, cy;
  if (values.I !== undefined || values.J !== undefined) {
    cx = x + (values.I || 0) * unit;
    cy = y + (values.J || 0) * unit;
  } else if (values.R !== undefined) {
    const radius = Math.abs(values.R * unit);
    const dx = nx - x, dy = ny - y;
    const chord = Math.hypot(dx, dy);
    if (!(radius > 0) || chord < 1e-8 || chord > radius * 2 + 1e-6) return null;
    const half = chord / 2;
    const height = Math.sqrt(Math.max(0, radius * radius - half * half));
    const mx = (x + nx) / 2, my = (y + ny) / 2;
    const px = -dy / chord, py = dx / chord;
    const candidates = [
      [mx + px * height, my + py * height],
      [mx - px * height, my - py * height],
    ];
    const sweepFor = (center) => {
      const start = Math.atan2(y - center[1], x - center[0]);
      const end = Math.atan2(ny - center[1], nx - center[0]);
      let sweep = end - start;
      if (clockwise) { while (sweep >= 0) sweep -= Math.PI * 2; }
      else { while (sweep <= 0) sweep += Math.PI * 2; }
      return sweep;
    };
    const wantMajor = values.R < 0;
    const scored = candidates.map(center => ({ center, sweep: sweepFor(center) }));
    const chosen = scored.find(item => (Math.abs(item.sweep) > Math.PI + 1e-6) === wantMajor) || scored[0];
    [cx, cy] = chosen.center;
  } else {
    return null;
  }

  const radius = Math.hypot(x - cx, y - cy);
  if (!(radius > 0) || !Number.isFinite(radius)) return null;
  const startAngle = Math.atan2(y - cy, x - cx);
  const endAngle = Math.atan2(ny - cy, nx - cx);
  let sweep = endAngle - startAngle;
  if (Math.hypot(nx - x, ny - y) < 1e-8) sweep = clockwise ? -Math.PI * 2 : Math.PI * 2;
  else if (clockwise) { while (sweep >= 0) sweep -= Math.PI * 2; }
  else { while (sweep <= 0) sweep += Math.PI * 2; }

  const steps = Math.max(1, Math.min(720, Math.max(
    Math.ceil(Math.abs(sweep) / (Math.PI / 36)),
    Math.ceil(radius * Math.abs(sweep) / 1) || 1
  )));
  const points = [];
  for (let i = 1; i <= steps; i++) {
    if (i === steps) points.push([nx, ny]);
    else {
      const angle = startAngle + sweep * i / steps;
      points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
    }
  }
  return points;
}

export function parseGcodePreview(text, maxSegments = 120000) {
  if (!Number.isSafeInteger(maxSegments) || maxSegments < 0) {
    throw new RangeError('maxSegments must be a non-negative safe integer');
  }
  const header = String(text).slice(0, 250000);
  const timeMatch = header.match(META_TIME);
  const gramsMatch = header.match(META_GRAMS);
  const mmMatch = header.match(META_MM);
  const layersMatch = header.match(META_LAYERS);
  const parsedLayerCount = layersMatch ? Number(layersMatch[1]) : 0;
  // Limite defensivo contra metadados corrompidos que inflariam a UI.
  const declaredLayerCount = Number.isSafeInteger(parsedLayerCount) && parsedLayerCount >= 0 && parsedLayerCount <= MAX_DECLARED_LAYER_COUNT ? parsedLayerCount : 0;
  const filamentGrams = parseSafeMetadataNumber(gramsMatch);
  const filamentMm = parseSafeMetadataNumber(mmMatch);
  const filamentGramsByTool = extractPerFilamentMetadata(header, 'g');
  const filamentMmByTool = extractPerFilamentMetadata(header, 'mm');
  const layers = [[]];
  let x = 0, y = 0, z = 0, e = 0, tool = 0, absoluteXY = true, absoluteE = true, unit = 1;
  let offsetX = 0, offsetY = 0, offsetZ = 0;
  const extruderE = new Map();
  const toolUsage = {};
  let totalExtrusionMm = 0;
  let segmentCount = 0, layerMarkers = 0, minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, truncated = false;
  const lines = String(text).split(/\r?\n/);
  for (const rawLine of lines) {
    // Muitos firmwares exportam linhas numeradas com checksum: N123 G1 X...*45.
    // O preview não valida o checksum; remove apenas o enquadramento serial.
    const line = rawLine.trim().replace(/^N\d+\s*/i, '').replace(/\*\s*-?\d+\s*$/, '').trim();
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
    const motion = code.match(/^G\s*(\d+)\b/i);
    if (!motion) continue;
    const motionCode = Number(motion[1]);
    if (![0, 1, 2, 3].includes(motionCode)) continue;
    const values = {};
    for (const m of code.matchAll(/([XYZEFIJR])\s*(-?(?:\d+\.?\d*|\.\d+))/gi)) values[m[1].toUpperCase()] = Number(m[2]);
    const nx = values.X === undefined ? x : (absoluteXY ? values.X * unit + offsetX : x + values.X * unit);
    const ny = values.Y === undefined ? y : (absoluteXY ? values.Y * unit + offsetY : y + values.Y * unit);
    const startZ = z;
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
    if ((values.X !== undefined || values.Y !== undefined || motionCode === 2 || motionCode === 3) &&
        (Math.abs(nx - x) > 0.0001 || Math.abs(ny - y) > 0.0001 || motionCode === 2 || motionCode === 3)) {
      let points = [[nx, ny]];
      if (motionCode === 2 || motionCode === 3) {
        const arcPoints = interpolateArcPoints(x, y, nx, ny, values, motionCode === 2, unit);
        if (arcPoints) points = arcPoints;
      }
      let px = x, py = y;
      for (let pointIndex = 0; pointIndex < points.length; pointIndex++) {
        const [qx, qy] = points[pointIndex];
        const segmentZ = (motionCode === 2 || motionCode === 3) && values.Z !== undefined
          ? startZ + (z - startZ) * ((pointIndex + 1) / points.length)
          : z;
        if (segmentCount < maxSegments) {
          layers[layers.length - 1].push([px, py, qx, qy, extruding ? 1 : 0, segmentZ, tool]);
          segmentCount++;
        } else {
          truncated = true;
        }
        minX = Math.min(minX, px, qx); maxX = Math.max(maxX, px, qx);
        minY = Math.min(minY, py, qy); maxY = Math.max(maxY, py, qy);
        px = qx; py = qy;
      }
    }
    x = nx; y = ny;
  }
  while (layers.length > 1 && !layers[layers.length - 1].length) layers.pop();
  const markerCount = (String(text).match(/^;\s*LAYER_CHANGE\b/gim) || []).length;
  return {
    layers, layerCount: Math.max(layers.length, markerCount || 0, declaredLayerCount), segmentCount,
    bounds: Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null,
    printTimeSeconds: timeMatch ? parseDurationSeconds(timeMatch[1]) : null,
    filamentGrams,
    filamentMm,
    filamentGramsByTool,
    filamentMmByTool,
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
