const textDecoder = new TextDecoder();
const asText = bytes => textDecoder.decode(bytes);
const first = value => Array.isArray(value) ? value[0] : value;
const list = value => Array.isArray(value) ? value : value == null ? [] : [value];
const clean = value => value == null ? null : String(first(value)).trim() || null;
const numeric = value => {
  const n = Number(first(value));
  return Number.isFinite(n) ? n : null;
};
const readJson = (archive, path) => {
  const bytes = archive[path];
  if (!bytes) return null;
  try { return JSON.parse(asText(bytes)); } catch { return null; }
};

/**
 * Reads slicer project metadata from Bambu Studio / OrcaSlicer 3MF packages.
 * Configuration and first-layer measurements are deliberately not promoted
 * to full-slice time/material estimates: those require sliced G-code metadata.
 */
export function parse3MFProjectMetadataEntries(archive) {
  const modelBytes = archive['3D/3dmodel.model'];
  if (!modelBytes) throw new Error('Pacote 3MF sem 3D/3dmodel.model.');
  const settings = readJson(archive, 'Metadata/project_settings.config') || {};
  const platePaths = Object.keys(archive)
    .filter(path => /^Metadata\/plate_\d+\.json$/i.test(path))
    .sort((a, b) => Number(a.match(/plate_(\d+)/i)[1]) - Number(b.match(/plate_(\d+)/i)[1]));
  const plates = platePaths.map(path => {
    const data = readJson(archive, path) || {};
    const match = path.match(/plate_(\d+)/i);
    return {
      index: match ? Number(match[1]) : null,
      objectCount: Array.isArray(data.bbox_objects) ? data.bbox_objects.length : 0,
      objects: (data.bbox_objects || []).map(object => ({
        name: clean(object.name),
        id: object.id == null ? null : String(object.id),
        areaMm2: numeric(object.area),
        layerHeightMm: numeric(object.layer_height),
      })),
      firstLayerTimeSeconds: numeric(data.first_layer_time),
      nozzleDiameterMm: numeric(data.nozzle_diameter),
      filamentIds: list(data.filament_ids).map(Number).filter(Number.isFinite),
      filamentColors: list(data.filament_colors).map(clean).filter(Boolean),
      sequential: data.is_seq_print === true,
    };
  });

  const filamentTypes = list(settings.filament_type);
  const filamentVendors = list(settings.filament_vendor);
  const filamentDensities = list(settings.filament_density);
  const filamentCosts = list(settings.filament_cost);
  const filamentColors = list(settings.filament_colour || settings.filament_color);
  const filamentCount = Math.max(filamentTypes.length, filamentVendors.length, filamentDensities.length, filamentCosts.length, filamentColors.length);
  const filaments = Array.from({ length: filamentCount }, (_, index) => ({
    index,
    type: clean(filamentTypes[index]),
    vendor: clean(filamentVendors[index]),
    densityGcm3: numeric(filamentDensities[index]),
    pricePerKg: numeric(filamentCosts[index]),
    color: clean(filamentColors[index]),
  }));

  const profile = {
    printerModel: clean(settings.printer_model || settings.printer_model_id || settings.machine_name),
    printerProfile: clean(settings.printer_settings_id),
    processProfile: clean(settings.print_settings_id),
    layerHeightMm: numeric(settings.layer_height),
    firstLayerHeightMm: numeric(settings.initial_layer_print_height),
    nozzleDiameterMm: numeric(settings.nozzle_diameter),
    infillPercent: (() => {
      const raw = clean(settings.sparse_infill_density);
      if (!raw) return null;
      const n = Number(raw.replace('%', ''));
      return Number.isFinite(n) ? n : null;
    })(),
    wallLoops: numeric(settings.wall_loops),
    supportsEnabled: clean(settings.enable_support),
    purgeTowerEnabled: clean(settings.prime_tower_enable),
  };

  const metadata = asText(modelBytes).match(/<metadata\s+name=["']Application["']\s*>([^<]*)<\/metadata>/i);
  const appName = metadata ? metadata[1].trim() : null;
  const slicerVersion = clean(settings.slicer_version || settings.orca_slicer_version);

  return {
    source: '3MF project metadata',
    application: appName,
    slicerVersion,
    plates,
    plateCount: plates.length,
    filaments,
    profile,
    sliced: false,
    firstLayerOnly: plates.some(plate => plate.firstLayerTimeSeconds != null),
    printTimeSeconds: null,
    filamentGrams: null,
    note: 'Configurações do projeto; tempo total e consumo efetivo só ficam disponíveis após fatiamento (G-code ou metadados de fatiagem).',
  };
}

export function parse3MFProjectMetadata(arrayBuffer, unzip) {
  if (typeof unzip !== 'function') throw new TypeError('A função de descompactação ZIP é obrigatória.');
  let archive;
  try { archive = unzip(new Uint8Array(arrayBuffer)); }
  catch (error) { throw new Error('Pacote 3MF inválido ou corrompido: ' + error.message); }
  return parse3MFProjectMetadataEntries(archive);
}
