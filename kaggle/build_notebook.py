"""Generate the distributable Kaggle bootstrap notebook from worker.py."""
from __future__ import annotations

import base64
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
worker_b64 = base64.b64encode((HERE / "worker.py").read_bytes()).decode("ascii")

setup = r'''# AD5X Studio 2.9.0 — bootstrap Wonder3D on a Kaggle GPU
import os, subprocess, sys, pathlib, textwrap

os.environ["MPLBACKEND"] = "Agg"
os.environ["PYTHONUNBUFFERED"] = "1"
WORK = pathlib.Path("/kaggle/working")
ENV = WORK / "ad5x-env"
REPO = WORK / "Wonder3D"

# The default Kaggle Python can be newer than the pinned Wonder3D stack.
subprocess.check_call([sys.executable, "-m", "pip", "install", "-q", "uv"])
subprocess.check_call([sys.executable, "-m", "uv", "python", "install", "3.10.22"])
if not ENV.exists():
    subprocess.check_call([sys.executable, "-m", "uv", "venv", str(ENV), "--python", "3.10.22"])
PY = ENV / "bin" / "python"

subprocess.check_call([str(PY), "-m", "ensurepip", "--upgrade"])
subprocess.check_call([str(PY), "-m", "pip", "install", "--upgrade", "pip", "setuptools==69.5.1", "wheel"])
subprocess.check_call([
    str(PY), "-m", "pip", "install", "--extra-index-url", "https://download.pytorch.org/whl/cu117",
    "torch==1.13.1+cu117", "torchvision==0.14.1+cu117",
])
packages = [
    "numpy==1.24.4", "scipy==1.15.3", "matplotlib==3.10.9", "omegaconf==2.4.0",
    "pytorch-lightning==1.9.5", "torchmetrics==0.11.4", "einops==0.8.2", "trimesh==5.2.1",
    "lxml", "networkx", "fast-simplification==0.2.0",
    "opencv-python-headless==4.8.1.78", "Pillow==12.3.0", "PyYAML==6.0.3", "packaging==26.3",
    "tqdm==4.70.1", "safetensors==0.8.0", "huggingface_hub==0.16.4", "diffusers==0.19.3",
    "transformers==4.30.2", "accelerate==0.20.3", "scikit-image==0.22.0", "PyMCubes==0.1.6",
    "rich==15.0.0", "jsonschema==4.26.0", "rembg==2.0.57", "onnxruntime",
    "nerfacc==0.3.3", "pyhocon==0.3.57", "icecream==2.1.0", "ftfy", "piq",
    "imageio", "imageio-ffmpeg", "pyransac3d", "tensorboard", "torch_efficient_distloss==0.1.3",
    "requests",
]
subprocess.check_call([str(PY), "-m", "pip", "install", *packages])

if not REPO.exists():
    subprocess.check_call(["git", "clone", "--depth", "1", "https://github.com/xxlong0/Wonder3D.git", str(REPO)])
else:
    assert (REPO / "test_mvdiffusion_seq.py").exists(), "A pasta Wonder3D existente está incompleta. Apague-a e execute novamente."

# Prefer a persistent Kaggle Dataset attached under /kaggle/input. This keeps
# the multi-gigabyte checkpoint across notebook sessions. Fall back to the
# official Hugging Face snapshot only when no compatible dataset is attached.
input_root = pathlib.Path("/kaggle/input")
checkpoint_candidates = []
if input_root.exists():
    for marker in input_root.rglob("model_index.json"):
        candidate = marker.parent
        if (candidate / "unet" / "config.json").is_file() and (candidate / "scheduler" / "scheduler_config.json").is_file():
            checkpoint_candidates.append(candidate)
checkpoint_candidates.sort(key=lambda p: str(p))
if checkpoint_candidates:
    checkpoint = checkpoint_candidates[0]
    print("Checkpoint persistente encontrado:", checkpoint)
else:
    checkpoint = REPO / "ckpts"
    if not (checkpoint / "model_index.json").is_file():
        from huggingface_hub import snapshot_download
        snapshot_download(repo_id="flamehaze1115/wonder3d-v1.0", local_dir=str(checkpoint), local_dir_use_symlinks=False)
    print("Checkpoint baixado para a sessão Kaggle:", checkpoint)
(WORK / "ad5x-checkpoint-path.txt").write_text(str(checkpoint), encoding="utf-8")

# Kaggle does not provide xFormers or tiny-cuda-nn by default. Patch the inference
# entry point and select Instant-NSR's documented pure-PyTorch encoding/MLP paths.
test_file = REPO / "test_mvdiffusion_seq.py"
src = test_file.read_text(encoding="utf-8")
old = "    pipeline.unet.enable_xformers_memory_efficient_attention()"
new = "    if is_xformers_available():\n        pipeline.unet.enable_xformers_memory_efficient_attention()\n    else:\n        pipeline.enable_attention_slicing('max')"
if old in src:
    test_file.with_suffix(".py.ad5x-original").write_text(src, encoding="utf-8")
    test_file.write_text(src.replace(old, new, 1), encoding="utf-8")
elif "pipeline.enable_attention_slicing('max')" not in src:
    raise RuntimeError("Não foi possível aplicar fallback de memória ao Wonder3D.")

config = REPO / "configs" / "mvdiffusion-joint-ortho-6views.yaml"
yaml = config.read_text(encoding="utf-8")
yaml = yaml.replace("pretrained_model_name_or_path: 'flamehaze1115/wonder3d-v1.0'", f"pretrained_model_name_or_path: '{checkpoint}'")
yaml = yaml.replace("enable_xformers_memory_efficient_attention: true", "enable_xformers_memory_efficient_attention: false")
yaml = yaml.replace("dataloader_num_workers: 64", "dataloader_num_workers: 2")
config.write_text(yaml, encoding="utf-8")

for rel in ("instant-nsr-pl/models/utils.py", "instant-nsr-pl/models/network_utils.py"):
    path = REPO / rel
    body = path.read_text(encoding="utf-8")
    body = body.replace("import tinycudann as tcnn", "try:\n    import tinycudann as tcnn\nexcept ImportError:\n    tcnn = None")
    if rel.endswith("models/utils.py"):
        body = body.replace("    tcnn.free_temporary_memory()", "    if tcnn is not None:\n        tcnn.free_temporary_memory()")
    path.write_text(body, encoding="utf-8")

# Disable tiny-cuda-nn-only encodings for this GPU-compatible path.
nsr = REPO / "instant-nsr-pl/configs/neuralangelo-ortho-wmask.yaml"
body = nsr.read_text(encoding="utf-8")
body = body.replace("otype: ProgressiveBandHashGrid", "otype: VanillaFrequency\n      n_frequencies: 10")
body = body.replace("otype: SphericalHarmonics\n      degree: 4", "otype: VanillaFrequency\n      n_frequencies: 4")
nsr.write_text(body, encoding="utf-8")

print("Wonder3D e Instant-NSR preparados em", REPO)
'''

verify = r'''import os, subprocess
os.environ["MPLBACKEND"] = "Agg"
PY = "/kaggle/working/ad5x-env/bin/python"
check = r"""import torch, torchvision, diffusers, nerfacc, trimesh, rembg, fast_simplification, lxml, networkx
print('Python stack:', torch.__version__, torchvision.__version__, diffusers.__version__)
print('CUDA:', torch.cuda.is_available(), torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'OFF')
print('NerfAcc:', nerfacc.__version__)
"""
subprocess.check_call([PY, "-c", check], env={**os.environ, "MPLBACKEND": "Agg"})
checkpoint = pathlib.Path(open("/kaggle/working/ad5x-checkpoint-path.txt", encoding="utf-8").read().strip())
assert (checkpoint / "model_index.json").is_file(), f"Checkpoint incompleto: {checkpoint}"
print("Preparação validada. O worker usará AD5X_BACKUP_URL e AD5X_BACKUP_SECRET dos Kaggle Secrets anexados ao notebook.")
'''

launch = f'''# O worker atende a fila e encerra após três minutos ocioso para preservar a cota GPU.
import base64, os, pathlib, subprocess
from kaggle_secrets import UserSecretsClient
os.environ["MPLBACKEND"] = "Agg"
os.environ["PYTHONUNBUFFERED"] = "1"
os.environ["AD5X_WONDER3D_ROOT"] = "/kaggle/working/Wonder3D"
secrets = UserSecretsClient()
worker_env = os.environ.copy()
worker_env["AD5X_BACKUP_URL"] = secrets.get_secret("AD5X_BACKUP_URL")
worker_env["AD5X_BACKUP_SECRET"] = secrets.get_secret("AD5X_BACKUP_SECRET")
worker = base64.b64decode("{worker_b64}")
worker_path = pathlib.Path("/kaggle/working/ad5x_worker.py")
worker_path.write_bytes(worker)
subprocess.run(["/kaggle/working/ad5x-env/bin/python", str(worker_path)], check=False, env=worker_env)
'''

def cell(source: str, cell_type="code"):
    out = {"cell_type": cell_type, "metadata": {}, "source": source.splitlines(keepends=True)}
    if cell_type == "code":
        out.update({"execution_count": None, "outputs": []})
    return out

notebook = {
    "cells": [
        cell("# AD5X Studio 2.9.0 — preparação do worker GPU\n\nExecute as células em ordem. A preparação procura primeiro o checkpoint Wonder3D persistente anexado em `/kaggle/input`; se não o encontrar, baixa os pesos oficiais (cerca de 2,6 GB).\n", "markdown"),
        cell(setup),
        cell(verify),
        cell(launch),
    ],
    "metadata": {
        "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
        "language_info": {"name": "python", "version": "3.10"},
    },
    "nbformat": 4,
    "nbformat_minor": 5,
}
out = HERE / "AD5X_Studio_2_9_0_worker.ipynb"
out.write_text(json.dumps(notebook, ensure_ascii=False, indent=1), encoding="utf-8")
print(out)
