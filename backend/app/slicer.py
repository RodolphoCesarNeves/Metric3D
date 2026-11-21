"""Safe command builder and runtime discovery for OrcaSlicer CLI."""
from __future__ import annotations
import os
import shutil
import json
from pathlib import Path


def resolve_binary() -> str | None:
    raw = os.getenv("ORCASLICER_BIN", "orca-slicer").strip()
    if not raw:
        return None
    candidate = Path(raw)
    if candidate.is_absolute() or "/" in raw:
        return str(candidate) if candidate.is_file() and os.access(candidate, os.X_OK) else None
    return shutil.which(raw)


def profile_paths() -> dict[str, Path | None]:
    return {
        "machine": Path(os.getenv("ORCA_MACHINE_PROFILE", "")).expanduser() if os.getenv("ORCA_MACHINE_PROFILE") else None,
        "process": Path(os.getenv("ORCA_PROCESS_PROFILE", "")).expanduser() if os.getenv("ORCA_PROCESS_PROFILE") else None,
        "filament": Path(os.getenv("ORCA_FILAMENT_PROFILE", "")).expanduser() if os.getenv("ORCA_FILAMENT_PROFILE") else None,
    }


def slicer_status() -> dict:
    binary = resolve_binary()
    profiles = profile_paths()
    missing = []
    if not binary:
        missing.append("ORCASLICER_BIN (executável OrcaSlicer CLI)")
    for key, path in profiles.items():
        if path is None or not path.is_file():
            missing.append({"machine": "ORCA_MACHINE_PROFILE", "process": "ORCA_PROCESS_PROFILE", "filament": "ORCA_FILAMENT_PROFILE"}[key])
    machine_valid = False
    machine_label = None
    machine_path = profiles["machine"]
    if machine_path and machine_path.is_file():
        try:
            machine_data = json.loads(machine_path.read_text(encoding="utf-8"))
            machine_label = str(machine_data.get("name") or machine_data.get("printer_model") or "")
            printer_model = str(machine_data.get("printer_model") or machine_label).lower()
            nozzle = machine_data.get("nozzle_diameter", [])
            nozzle_values = nozzle if isinstance(nozzle, list) else [nozzle]
            machine_valid = "ad5x" in printer_model and any(str(v).strip() in ("0.4", "0.40") for v in nozzle_values)
        except Exception:
            machine_valid = False
        if not machine_valid:
            missing.append("ORCA_MACHINE_PROFILE (perfil Flashforge AD5X com bico 0.4 mm)")
    return {
        "ready": not missing,
        "binary_configured": bool(binary),
        "profiles_configured": {k: bool(v and v.is_file()) for k, v in profiles.items()},
        "machine": machine_label if machine_valid else None,
        "missing": missing,
        "engine": "OrcaSlicer CLI",
    }


def build_slice_command(input_file: Path, output_dir: Path, output_3mf: Path,
                        layer_height: float, infill_density: int, supports: bool,
                        arrange: bool) -> list[str]:
    binary = resolve_binary()
    profiles = profile_paths()
    status = slicer_status()
    if not status["ready"]:
        raise RuntimeError("Fatiador não configurado: " + ", ".join(status["missing"]))
    machine = profiles["machine"]
    process = profiles["process"]
    filament = profiles["filament"]
    # CLI documented by OrcaSlicer: machine/process JSONs are semicolon-separated.
    cmd = [binary, str(input_file), "--load-settings", f"{process};{machine}",
           "--load-filaments", str(filament), "--slice=0",
           f"--layer-height={layer_height:.2f}",
           f"--sparse-infill-density={infill_density}%",
           f"--enable-support={1 if supports else 0}",
           "--outputdir", str(output_dir), "--export-3mf", str(output_3mf),
           "--export-statistics"]
    if arrange:
        cmd.append("--arrange=1")
    return cmd


def parse_gcode_statistics(path: Path) -> dict:
    """Read OrcaSlicer G-code comments for print-time/material estimates."""
    import re
    time_value = None
    filament_g = None
    filament_mm = None
    layer_markers = 0
    total_layers = None
    time_re = re.compile(r"(?:estimated printing time(?:\s*\([^)]*\))?|model printing time|print time)\s*[:=]\s*([^\r\n]+)", re.I)
    grams_re = re.compile(r"(?:total\s+)?filament used\s*\[g\]\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)", re.I)
    mm_re = re.compile(r"(?:total\s+)?filament used\s*\[mm\]\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)", re.I)
    total_layers_re = re.compile(r"total layer number\s*[:=]\s*(\d+)", re.I)
    with path.open('r', encoding='utf-8', errors='ignore') as stream:
        for line in stream:
            if line.lstrip().startswith(';'):
                if time_value is None:
                    match = time_re.search(line)
                    if match: time_value = match.group(1).strip()
                if filament_g is None:
                    match = grams_re.search(line)
                    if match: filament_g = float(match.group(1))
                if filament_mm is None:
                    match = mm_re.search(line)
                    if match: filament_mm = float(match.group(1))
                if total_layers is None:
                    match = total_layers_re.search(line)
                    if match: total_layers = int(match.group(1))
                if re.match(r"^\s*;\s*LAYER_CHANGE\b", line, re.I):
                    layer_markers += 1
    return {
        'estimated_time_text': time_value,
        'filament_g': filament_g,
        'filament_mm': filament_mm,
        'layer_count': total_layers or (layer_markers + 1 if layer_markers else None),
    }
