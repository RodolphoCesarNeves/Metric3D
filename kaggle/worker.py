"""AD5X Studio Wonder3D queue worker for a running Kaggle GPU notebook.

The Apps Script Drive queue is the durable source of truth. Kaggle working files
are scratch only, so each result is uploaded to Drive before a job is completed.
"""
from __future__ import annotations

import base64
import io
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from pathlib import Path

import requests
import torch
from PIL import Image


POLL_SECONDS = int(os.getenv("AD5X_POLL_SECONDS", "15"))
IDLE_SHUTDOWN_SECONDS = max(60, int(os.getenv("AD5X_IDLE_SHUTDOWN_SECONDS", "180")))
CHUNK_SIZE = 1024 * 1024
MAX_RESULT_BYTES = 12 * 1024 * 1024


def kaggle_config() -> tuple[str, str, Path]:
    # Kaggle Secrets are read by the notebook's base interpreter and passed
    # to this isolated Python environment via its process environment.
    endpoint = os.getenv("AD5X_BACKUP_URL", "").strip()
    secret = os.getenv("AD5X_BACKUP_SECRET", "").strip()
    root = Path(os.getenv("AD5X_WONDER3D_ROOT", "/kaggle/working/Wonder3D")).resolve()
    if not endpoint.startswith("https://") or not endpoint.endswith("/exec"):
        raise RuntimeError("AD5X_BACKUP_URL deve ser a URL HTTPS /exec do Apps Script.")
    if not secret:
        raise RuntimeError("O segredo AD5X_BACKUP_SECRET está vazio.")
    if not (root / "test_mvdiffusion_seq.py").is_file():
        raise RuntimeError(f"Wonder3D não encontrado em {root}; configure AD5X_WONDER3D_ROOT.")
    if not torch.cuda.is_available():
        raise RuntimeError("Este worker exige GPU CUDA ativa no Kaggle.")
    return endpoint, secret, root


class DriveQueue:
    def __init__(self, endpoint: str, secret: str):
        self.endpoint = endpoint
        self.secret = secret
        self.session = requests.Session()
        self.session.headers.update({"User-Agent": "AD5XStudio-KaggleWorker/2.9.0"})

    def call(self, action: str, **values):
        response = self.session.post(
            self.endpoint, json={"action": action, "secret": self.secret, **values}, timeout=120
        )
        response.raise_for_status()
        data = response.json()
        if not data.get("ok"):
            message = data.get("error", f"Apps Script rejeitou {action}.")
            if isinstance(message, str) and "ação desconhecida" in message.casefold():
                raise RuntimeError(
                    "O Web App Apps Script publicado está desatualizado e não reconhece "
                    f"'{action}'. Atualize Code.gs com a versão local AD5X Studio 2.9.0, "
                    "publique uma nova versão do Web App e inicie esta célula novamente."
                )
            raise RuntimeError(message)
        return data

    def download(self, file_id: str, target: Path):
        data = self.call("download", fileId=file_id)
        raw = base64.b64decode(data["data"], validate=True)
        if not raw:
            raise RuntimeError("O arquivo de entrada baixado está vazio.")
        target.write_bytes(raw)
        return data

    def download_chunks(self, file_ids: list[str], target: Path, expected_size: int):
        if not file_ids or len(file_ids) > 256:
            raise RuntimeError("A tarefa 3MF deve conter entre 1 e 256 blocos.")
        written = 0
        with target.open("wb") as output:
            for index, file_id in enumerate(file_ids, 1):
                data = self.call("download", fileId=file_id)
                raw = base64.b64decode(data["data"], validate=True)
                if not raw or len(raw) > CHUNK_SIZE:
                    raise RuntimeError(f"Bloco 3MF {index} vazio ou maior que 1 MB.")
                output.write(raw)
                written += len(raw)
        if written != expected_size or target.stat().st_size != expected_size:
            raise RuntimeError("Os blocos baixados não correspondem ao tamanho do 3MF.")
        return target

    def upload(self, source: Path, folder: str):
        size = source.stat().st_size
        if size <= 0 or size > MAX_RESULT_BYTES:
            raise RuntimeError(f"O resultado deve ter entre 1 byte e {MAX_RESULT_BYTES // 1048576} MB.")
        total = (size + CHUNK_SIZE - 1) // CHUNK_SIZE
        started = self.call("start", name=source.name, folder=folder,
                            totalChunks=total, mimeType="application/octet-stream")
        upload_id = started["uploadId"]
        try:
            with source.open("rb") as stream:
                for index in range(total):
                    chunk = stream.read(CHUNK_SIZE)
                    self.call("chunk", uploadId=upload_id, index=index,
                              data=base64.b64encode(chunk).decode("ascii"))
            return self.call("finish", uploadId=upload_id)
        except Exception:
            try:
                self.call("cancel", uploadId=upload_id)
            except Exception:
                pass
            raise


def run_command(command: list[str], cwd: Path, timeout: int):
    env = os.environ.copy()
    env["MPLBACKEND"] = "Agg"
    env.setdefault("PYTHONUNBUFFERED", "1")
    result = subprocess.run(
        command, cwd=cwd, env=env, text=True, capture_output=True, timeout=timeout
    )
    if result.returncode:
        tail = (result.stderr or result.stdout)[-1800:]
        raise RuntimeError(f"Comando Wonder3D falhou ({result.returncode}): {tail}")


def make_foreground_png(source: Path, target: Path):
    """Create alpha input as recommended by Wonder3D; rembg is optional if input already has alpha."""
    with Image.open(source) as original:
        image = original.convert("RGBA")
    if image.getchannel("A").getextrema() == (255, 255):
        try:
            from rembg import remove
        except ImportError as exc:
            raise RuntimeError("Imagem sem transparência: instale rembg para remover o fundo.") from exc
        image = remove(image).convert("RGBA")
    image.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (256, 256), (255, 255, 255, 0))
    image.thumbnail((205, 205), Image.Resampling.LANCZOS)
    canvas.alpha_composite(image, ((256 - image.width) // 2, (256 - image.height) // 2))
    canvas.save(target, "PNG")


def reconstruct(root: Path, image_path: Path, work: Path, job: dict) -> Path:
    started_at = time.time()
    scene = "ad5x_" + re.sub(r"[^a-zA-Z0-9_-]", "_", str(job["id"]))[:36]
    prepared = work / "input" / f"{scene}.png"
    prepared.parent.mkdir(parents=True, exist_ok=True)
    make_foreground_png(image_path, prepared)

    views_dir = work / "views"
    views_dir.mkdir(parents=True, exist_ok=True)
    config = root / "configs" / "mvdiffusion-joint-ortho-6views.yaml"
    if not config.is_file():
        raise RuntimeError(f"Config Wonder3D não encontrada: {config}")
    run_command([
        sys.executable, "test_mvdiffusion_seq.py", "--config", str(config),
        "enable_xformers_memory_efficient_attention=false",
        f"validation_dataset.root_dir={prepared.parent}",
        f"validation_dataset.filepaths=['{prepared.name}']",
        f"save_dir={views_dir}",
    ], root, timeout=45 * 60)

    instant = root / "instant-nsr-pl"
    nsr_config = instant / "configs" / "neuralangelo-ortho-wmask.yaml"
    if not nsr_config.is_file():
        raise RuntimeError(f"Config Instant-NSR não encontrada: {nsr_config}")
    view_root = views_dir / "cropsize-192-cfg1.0"
    run_command([
        sys.executable, "launch.py", "--config", str(nsr_config), "--gpu", "0", "--train",
        f"dataset.root_dir={view_root}", f"dataset.scene={prepared.stem}",
    ], instant, timeout=60 * 60)

    candidates = []
    cutoff = started_at - 2
    for ext in ("*.obj", "*.ply", "*.stl", "*.glb"):
        candidates.extend(p for p in root.rglob(ext) if p.is_file() and p.stat().st_mtime >= cutoff)
    if not candidates:
        raise RuntimeError("Wonder3D concluiu, mas não encontrei malha OBJ/PLY/STL/GLB para exportar.")
    mesh_path = max(candidates, key=lambda p: p.stat().st_mtime)

    import trimesh
    loaded = trimesh.load(mesh_path, force="scene", process=True)
    if not isinstance(loaded, trimesh.Scene) or not loaded.geometry:
        raise RuntimeError("A malha reconstruída está vazia.")
    bounds = loaded.bounds
    extent = bounds[1] - bounds[0]
    if not all(float(v) > 0.1 for v in extent):
        raise RuntimeError("A malha reconstruída tem dimensões inválidas.")
    if job.get("outputFormat") == "glb":
        out = work / f"{scene}.glb"
        loaded.export(out, file_type="glb")
    else:
        out = work / f"{scene}.stl"
        loaded.export(out, file_type="stl")
    return out


def convert_large_3mf(queue: DriveQueue, job: dict, work: Path) -> Path:
    """Fetch a large Bambu/Orca 3MF in Drive chunks and make a phone-sized STL.

    The source stays on the remote worker: the Android WebView never expands the
    hundreds of MB of XML. A bounded triangle budget keeps the returned STL below
    the Apps Script transfer limit and mobile memory ceiling.
    """
    import trimesh
    import fast_simplification

    name = Path(str(job.get("inputName") or "model.3mf")).name
    if not name.lower().endswith(".3mf"):
        raise RuntimeError("A conversão remota aceita apenas arquivos 3MF.")
    source = work / name
    queue.download_chunks(job.get("inputChunkFileIds") or [], source, int(job.get("inputSize") or 0))
    if source.stat().st_size > 256 * 1024 * 1024:
        raise RuntimeError("O 3MF excede o limite de 256 MB para conversão remota.")

    scene = trimesh.load_scene(source, process=False)
    if not isinstance(scene, trimesh.Scene) or not scene.geometry:
        raise RuntimeError("O 3MF não contém geometria compatível.")
    instances = []
    for node in scene.graph.nodes_geometry:
        transform, geometry_name = scene.graph[node]
        mesh = scene.geometry[geometry_name].copy()
        mesh.apply_transform(transform)
        if len(mesh.faces):
            instances.append(mesh)
    if not instances:
        raise RuntimeError("O 3MF não possui peças trianguladas para converter.")

    total_faces = sum(len(mesh.faces) for mesh in instances)
    target_total = min(220_000, total_faces)
    output_meshes = []
    for mesh in instances:
        face_count = len(mesh.faces)
        target = min(face_count, max(4, round(target_total * face_count / total_faces)))
        if target < face_count:
            vertices, faces = fast_simplification.simplify(
                mesh.vertices, mesh.faces, target_count=target, agg=6.0
            )
            mesh = trimesh.Trimesh(vertices=vertices, faces=faces, process=False)
        output_meshes.append(mesh)

    merged = trimesh.util.concatenate(output_meshes)
    if not len(merged.faces):
        raise RuntimeError("A simplificação não produziu triângulos válidos.")
    out = work / (Path(name).stem[:70] + "_Fox3D_simplificado.stl")
    merged.export(out, file_type="stl")
    if out.stat().st_size > MAX_RESULT_BYTES:
        raise RuntimeError(
            "O STL ainda excedeu 12 MB após simplificar. O modelo precisa de uma redução mais agressiva."
        )
    print(
        f"3MF convertido: {total_faces} triângulos originais, "
        f"{len(merged.faces)} no STL ({out.stat().st_size} bytes)."
    )
    return out


def process_job(queue: DriveQueue, root: Path, job: dict):
    job_id = job["id"]
    work = Path(tempfile.mkdtemp(prefix=f"ad5x_{job_id[:8]}_"))
    try:
        if job.get("type") == "convert3mf":
            output = convert_large_3mf(queue, job, work)
        else:
            input_path = work / Path(job.get("inputName") or "reference.png").name
            queue.download(job["inputFileId"], input_path)
            output = reconstruct(root, input_path, work, job)
        result = queue.upload(output, "exports")
        return queue.call("complete3d", jobId=job_id, outputFileId=result["id"])
    except Exception as exc:
        try:
            queue.call("fail3d", jobId=job_id, error=str(exc)[:1000], retry=True)
        except Exception:
            pass
        raise
    finally:
        shutil.rmtree(work, ignore_errors=True)


def heartbeat_loop(queue: DriveQueue, worker_name: str, gpu_name: str, worker_state: dict):
    while True:
        try:
            queue.call(
                "workerHeartbeat",
                worker=worker_name,
                gpu=gpu_name,
                state=worker_state.get("state", "idle"),
                jobId=worker_state.get("jobId", ""),
            )
        except Exception as exc:
            print(f"Falha temporária no heartbeat do worker: {exc}")
        time.sleep(30)


def main():
    endpoint, secret, root = kaggle_config()
    queue = DriveQueue(endpoint, secret)
    worker_name = f"kaggle-{uuid.uuid4().hex[:8]}"
    gpu_name = torch.cuda.get_device_name(0)
    worker_state = {"state": "idle", "jobId": ""}
    queue.call("workerHeartbeat", worker=worker_name, gpu=gpu_name, state="idle")
    heartbeat_queue = DriveQueue(endpoint, secret)
    threading.Thread(
        target=heartbeat_loop,
        args=(heartbeat_queue, worker_name, gpu_name, worker_state),
        daemon=True,
    ).start()
    print(f"AD5X Studio 2.9.0: worker ativo na GPU {gpu_name}; repo={root}")
    idle_since = None
    while True:
        try:
            result = queue.call("claim3d", worker=worker_name)
            job = result.get("job")
            if job:
                idle_since = None
                print(f"Processando tarefa {job['id']} ({job.get('inputName')})")
                worker_state.update(state="processing", jobId=job["id"])
                try:
                    process_job(queue, root, job)
                    print(f"Tarefa {job['id']} concluída e salva no Drive.")
                except Exception as exc:
                    print(f"Tarefa {job['id']} falhou: {exc}")
                finally:
                    worker_state.update(state="idle", jobId="")
            else:
                if idle_since is None:
                    idle_since = time.monotonic()
                elif time.monotonic() - idle_since >= IDLE_SHUTDOWN_SECONDS:
                    print(f"Fila ociosa por {IDLE_SHUTDOWN_SECONDS}s; encerrando para liberar a cota GPU.")
                    return
                time.sleep(POLL_SECONDS)
        except KeyboardInterrupt:
            print("Worker encerrado pelo usuário.")
            return
        except Exception as exc:
            print(f"Falha temporária na fila: {exc}")
            time.sleep(min(60, POLL_SECONDS * 2))


if __name__ == "__main__":
    main()
