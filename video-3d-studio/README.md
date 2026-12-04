# CreateFlow 3D Video Studio (100% Grátis na cota Modal)

Pipeline modular de vídeos 3D reais em **Blender + Cycles**, com cards de UI em **Playwright**, SFX procedurais em **Python/NumPy** e montagem final via **FFmpeg** — rodando o render pesado na nuvem gratuita da Modal em perfil isolado (`createflow`), sem pesar o PC e sem tocar na conta `fittcalapp`.

## 1. Conectar a nova conta Modal (1x apenas)

Faça login no navegador com a nova conta em [modal.com](https://modal.com) e rode:

```powershell
modal token new --profile createflow --no-activate
```

## 2. Gerar preview rápido (5 frames-chave)

```powershell
.\video-3d-studio\run.ps1 -Mode preview
```

Os frames aparecem em `video-3d-studio/out/createflow_launch_preview/frames/`.

## 3. Renderizar vídeo completo com áudio

Rascunho rápido (`1280x720`):
```powershell
.\video-3d-studio\run.ps1 -Mode draft
```

Final (`1920x1080` a `64` samples, opcionalmente com trilha MP3/WAV):
```powershell
.\video-3d-studio\run.ps1 -Mode final
# ou com música livre de direitos:
.\video-3d-studio\run.ps1 -Mode final -Music "C:\caminho\trilha.mp3"
```
