# VRMA Studio

Conversor de escritorio de animaciones a formato **VRMA 1.0 (`VRMC_vrm_animation`)** con visor 3D interactivo y prueba en vivo sobre avatares `.vrm`.

## Características

- **Formatos soportados**: `FBX`, `BVH`, `GLB` / `glTF` / `VRMA` y `VMD` (con soporte de expresiones faciales).
- **Exportación VRMA 1.0**: salida binaria glTF 2.0 compatible con UniVRM, VRoid Hub, VMagicMirror y `@pixiv/three-vrm-animation`.
- **Visor 3D en vivo**: previsualización sobre maniquí T-Pose o cualquier avatar `.vrm` 0.x / 1.0.
- **Mapeo de huesos**: detección automática (Mixamo, Unity, Unreal, Rigify, BVH, MMD) y editor manual de 55 huesos.
- **Ajustes**: FPS, recorte de rango, escala, ajuste/bloqueo de cadera, rotación 180°, loop continuo, dedos y expresiones.

## Instalación

Descarga el instalador para tu sistema operativo desde la página de [Releases](https://github.com/migna27/vrma-studio/releases):

- **Windows**: `.exe`
- **macOS**: `.dmg` / `.zip`
- **Linux**: `.AppImage` / `.deb`

## Desarrollo

```bash
npm install
npm run dev:electron   # App de escritorio (Electron)
npm run dev            # Solo web (Vite)
npm test               # Pruebas
npm run build:electron # Empaquetar instalador local
```

## Licencia

MIT
