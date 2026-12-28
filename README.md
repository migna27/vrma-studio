# VRMA Studio

Aplicación de escritorio multiplataforma (Electron + React + Three.js) para convertir animaciones **FBX**, **BVH**, **GLB / glTF** y **VMD (MikuMikuDance)** al formato estándar **VRMA 1.0 (`VRMC_vrm_animation`)**, con visor 3D interactivo y prueba en vivo sobre avatares `.vrm`.

## Características principales

- **Formatos de entrada**: `.fbx` (Mixamo, Unity, Unreal, Blender), `.bvh` (motion capture), `.glb` / `.gltf` / `.vrma`, y `.vmd` (MikuMikuDance con decodificación Shift-JIS, curvas Bézier y expresiones faciales).
- **Exportación VRMA 1.0 estándar**: Genera archivos `.vrma` (glTF 2.0 Binary con extensión `VRMC_vrm_animation` v1.0) normalizados en VRM T-Pose, sin canales `scale`, traslación exclusiva en `hips` y continuidad de cuaterniones. Compatible con `@pixiv/three-vrm-animation`, UniVRM (Unity), VMagicMirror, VRoid Hub y Blender VRM Add-on.
- **Visor 3D en vivo**: Previsualiza en tiempo real el archivo `.vrma` generado (validado en vivo mediante `VRMAnimationLoaderPlugin`) sobre el maniquí VRM integrado con overlay de esqueleto o directamente sobre cualquier avatar `.vrm` 0.x / 1.0.
- **Mapeo automático + editor manual**: Reconoce los 55 huesos humanoides VRM 1.0 en convenciones Mixamo, Unreal Engine, Unity, Blender Rigify, 3ds Max Biped, BVH y MMD japonés, con editor manual y buscador.
- **Ajustes de salida**: Remuestreo de FPS (24/30/60 o personalizado), recorte de inicio/fin, escala de unidades, ajuste vertical de cadera, fijación horizontal (in-place XZ) o vertical (Y), rotación 180° en Y, suavizado de loop continuo y control de dedos/expresiones.

## Uso y desarrollo

```bash
npm install

# Ejecutar como aplicación de escritorio (Electron + Vite)
npm run dev:electron

# Ejecutar en navegador (Vite)
npm run dev

# Ejecutar pruebas automatizadas
npm test

# Compilar y empaquetar instaladores de escritorio (Windows / macOS / Linux)
npm run build:electron
```

## Instaladores automáticos (GitHub Actions)

El workflow [`.github/workflows/build-installers.yml`](.github/workflows/build-installers.yml) ejecuta las pruebas y compila instaladores para **Windows** (`.exe` NSIS y portable), **macOS** (`.dmg` y `.zip`) y **Linux** (`.AppImage` y `.deb`):

- **Ejecución manual**: desde la pestaña **Actions** en GitHub (`Build Desktop Installers` → *Run workflow*).
- **Release automática**: al subir un tag de versión:
  ```bash
  git tag v1.0.0
  git push origin v1.0.0
  ```
  Los instaladores se adjuntan automáticamente a la release en GitHub.
