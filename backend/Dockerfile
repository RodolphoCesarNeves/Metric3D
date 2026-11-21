FROM python:3.12-slim-trixie
ARG ORCASLICER_VERSION=2.5.1
RUN apt-get update && apt-get install -y --no-install-recommends \
    blender curl ca-certificates file libgl1 libglu1-mesa libglib2.0-0 libgtk-3-0t64 \
    libwebkit2gtk-4.1-0 libdbus-1-3 libxkbcommon0 libfuse2t64 libsecret-1-0 \
    && rm -rf /var/lib/apt/lists/* \
    && curl -fsSL "https://github.com/OrcaSlicer/OrcaSlicer/releases/download/v${ORCASLICER_VERSION}/OrcaSlicer_Linux_AppImage_Ubuntu2404_V${ORCASLICER_VERSION}.AppImage" -o /tmp/orca.AppImage \
    && chmod 0755 /tmp/orca.AppImage \
    && cd /opt && /tmp/orca.AppImage --appimage-extract \
    && mv /opt/squashfs-root /opt/orcaslicer \
    && rm -f /tmp/orca.AppImage \
    && profile_root="$(find /opt/orcaslicer -type d -path '*/resources/profiles' -print -quit)" \
    && test -n "$profile_root" \
    && install -D "$profile_root/Flashforge/machine/Flashforge AD5X 0.4 nozzle.json" /srv/ad5x/profiles/machine.json \
    && install -D "$profile_root/Flashforge/process/0.20mm Standard @FF AD5X.json" /srv/ad5x/profiles/process.json \
    && install -D "$profile_root/OrcaFilamentLibrary/filament/Generic PLA @System.json" /srv/ad5x/profiles/filament.json \
    && test -x /opt/orcaslicer/AppRun
WORKDIR /srv/ad5x
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
RUN mkdir -p /srv/ad5x/outputs
ENV OUTPUT_DIR=/srv/ad5x/outputs BLENDER_BIN=blender \
    ORCASLICER_BIN=/opt/orcaslicer/AppRun \
    ORCA_MACHINE_PROFILE=/srv/ad5x/profiles/machine.json \
    ORCA_PROCESS_PROFILE=/srv/ad5x/profiles/process.json \
    ORCA_FILAMENT_PROFILE=/srv/ad5x/profiles/filament.json \
    CORS_ORIGINS=https://appassets.androidplatform.net
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
