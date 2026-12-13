from pathlib import Path
import sys
from types import SimpleNamespace
from fastapi.testclient import TestClient
# OpenAI is unrelated to the slicer endpoint; keep this isolated test runnable without the optional API SDK.
sys.modules.setdefault("openai", SimpleNamespace(OpenAI=object))
from app import main


def test_slice_endpoint_runs_cli_and_returns_gcode(tmp_path, monkeypatch):
    fake = sys.executable
    profiles = {}
    for name in ('machine', 'process', 'filament'):
        f = tmp_path / f'{name}.json'
        f.write_text('{"name":"Flashforge AD5X 0.4 nozzle","printer_model":"Flashforge AD5X","nozzle_diameter":["0.4"]}' if name == 'machine' else '{}')
        profiles[name] = f
    monkeypatch.setenv('ORCASLICER_BIN', str(fake))
    monkeypatch.setenv('ORCA_MACHINE_PROFILE', str(profiles['machine']))
    monkeypatch.setenv('ORCA_PROCESS_PROFILE', str(profiles['process']))
    monkeypatch.setenv('ORCA_FILAMENT_PROFILE', str(profiles['filament']))
    monkeypatch.setenv('AD5X_API_TOKEN', 'test-token-that-is-longer-than-32-characters')
    monkeypatch.setattr(main, 'OUT', tmp_path / 'outputs')

    def fake_run(command, **_kwargs):
        output_dir = Path(command[command.index('--outputdir') + 1])
        output_dir.mkdir(parents=True, exist_ok=True)
        export = Path(command[command.index('--export-3mf') + 1])
        (output_dir / 'fake_plate.gcode').write_text(
            '; AD5X fake test\n; estimated printing time (normal mode) = 1h 2m 3s\n'
            '; filament used [g] = 12.50\n; filament used [mm] = 4100.00\n'
            '; total layer number: 2\n;LAYER_CHANGE\nG28\n', encoding='utf-8'
        )
        export.write_bytes(b'PK\x03\x04fake-sliced-3mf')
        return SimpleNamespace(returncode=0, stdout='', stderr='')

    monkeypatch.setattr(main.subprocess, 'run', fake_run)
    client = TestClient(main.app)
    response = client.post('/v1/slice', files={'model': ('test.3mf', b'PK\\x03\\x04test', 'application/octet-stream')},
                           data={'layer_height': '0.20', 'infill_density': '15', 'supports': 'false', 'arrange': 'false'},
                           headers={'Authorization': 'Bearer test-token-that-is-longer-than-32-characters'})
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload['engine'] == 'OrcaSlicer CLI'
    assert payload['printer_profile'] == 'Flashforge AD5X 0.4 nozzle'
    gcode = client.get(payload['download_url'], headers={'Authorization': 'Bearer test-token-that-is-longer-than-32-characters'})
    assert gcode.status_code == 200
    assert b'G28' in gcode.content
    assert payload['sliced_3mf_url']
    assert payload['statistics']['estimated_time_text'] == '1h 2m 3s'
    assert payload['statistics']['filament_g'] == 12.5
    assert payload['statistics']['layer_count'] == 2


def test_data_routes_require_backend_token(monkeypatch):
    monkeypatch.setenv('AD5X_API_TOKEN', 'test-token-that-is-longer-than-32-characters')
    response = TestClient(main.app).get('/v1/slicer/status')
    assert response.status_code == 401


def test_data_routes_reject_wrong_backend_token(monkeypatch):
    monkeypatch.setenv('AD5X_API_TOKEN', 'test-token-that-is-longer-than-32-characters')
    response = TestClient(main.app).get('/v1/slicer/status', headers={'Authorization': 'Bearer wrong-token'})
    assert response.status_code == 401


def test_api_fails_closed_when_token_is_missing(monkeypatch):
    monkeypatch.delenv('AD5X_API_TOKEN', raising=False)
    response = TestClient(main.app).get('/v1/slicer/status')
    assert response.status_code == 503
