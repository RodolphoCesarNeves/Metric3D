"""Dependency-free regression tests for the OrcaSlicer command builder."""
import json
import os
from pathlib import Path
import tempfile
import unittest

from app.slicer import build_slice_command, parse_gcode_statistics, slicer_status
from app.security import valid_bearer_token


class SlicerCommandTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="ad5x-slicer-")
        self.root = Path(self.temp.name)
        self.original_env = {key: os.environ.get(key) for key in (
            "ORCASLICER_BIN", "ORCA_MACHINE_PROFILE", "ORCA_PROCESS_PROFILE", "ORCA_FILAMENT_PROFILE"
        )}
        self.binary = self.root / ("orca-slicer.exe" if os.name == "nt" else "orca-slicer")
        self.binary.write_bytes(b"test placeholder; command builder does not execute this file")
        self.binary.chmod(0o755)
        self.profiles = {}
        for name in ("machine", "process", "filament"):
            profile = self.root / f"{name}.json"
            payload = {"name": "Flashforge AD5X 0.4 nozzle", "printer_model": "Flashforge AD5X", "nozzle_diameter": ["0.4"]} if name == "machine" else {}
            profile.write_text(json.dumps(payload), encoding="utf-8")
            self.profiles[name] = profile
        os.environ["ORCASLICER_BIN"] = str(self.binary)
        os.environ["ORCA_MACHINE_PROFILE"] = str(self.profiles["machine"])
        os.environ["ORCA_PROCESS_PROFILE"] = str(self.profiles["process"])
        os.environ["ORCA_FILAMENT_PROFILE"] = str(self.profiles["filament"])

    def tearDown(self):
        for key, value in self.original_env.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        self.temp.cleanup()

    def test_command_applies_ad5x_profiles_and_safe_settings(self):
        output = self.root / "output"
        command = build_slice_command(self.root / "input.3mf", output, output / "sliced.3mf", 0.2, 15, True, True)
        self.assertEqual(command[0], str(self.binary))
        for expected in (
            "--slice=0", "--layer-height=0.20", "--sparse-infill-density=15%",
            "--enable-support=1", "--arrange=1", "--load-filaments",
        ):
            self.assertIn(expected, command)
        self.assertEqual(slicer_status()["machine"], "Flashforge AD5X 0.4 nozzle")

    def test_missing_profiles_report_not_ready(self):
        for key in ("ORCA_MACHINE_PROFILE", "ORCA_PROCESS_PROFILE", "ORCA_FILAMENT_PROFILE"):
            os.environ.pop(key, None)
        status = slicer_status()
        self.assertFalse(status["ready"])
        self.assertEqual(len(status["missing"]), 3)

    def test_wrong_nozzle_profile_is_rejected(self):
        self.profiles["machine"].write_text(json.dumps({
            "name": "Flashforge AD5X 0.6 nozzle", "printer_model": "Flashforge AD5X", "nozzle_diameter": ["0.6"]
        }), encoding="utf-8")
        status = slicer_status()
        self.assertFalse(status["ready"])
        self.assertIn("ORCA_MACHINE_PROFILE (perfil Flashforge AD5X com bico 0.4 mm)", status["missing"])

    def test_parse_gcode_print_time_material_and_layer_count(self):
        path = self.root / "sample.gcode"
        path.write_text(
            "; estimated printing time (normal mode) = 1h 2m 3s\n"
            "; filament used [g] = 12.50\n; filament used [mm] = 4100.00\n"
            "; total layer number: 2\n;LAYER_CHANGE\nG28\n",
            encoding="utf-8",
        )
        stats = parse_gcode_statistics(path)
        self.assertEqual(stats["estimated_time_text"], "1h 2m 3s")
        self.assertEqual(stats["filament_g"], 12.5)
        self.assertEqual(stats["filament_mm"], 4100.0)
        self.assertEqual(stats["layer_count"], 2)

    def test_backend_bearer_authentication_uses_configured_long_token(self):
        token = "test-token-that-is-longer-than-32-characters"
        self.assertTrue(valid_bearer_token(f"Bearer {token}", token))
        self.assertFalse(valid_bearer_token("Bearer wrong-token", token))
        self.assertFalse(valid_bearer_token(token, token))
        self.assertFalse(valid_bearer_token(f"Bearer {token}", "too-short"))


if __name__ == "__main__":
    unittest.main()
