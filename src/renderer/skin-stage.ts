/** Any player's skin in 3D, like the Skins tab: the same light, a slow walk, and drag to turn it left or right. */
import { SkinViewer, WalkingAnimation } from 'skinview3d';

export function playerStage(uuid: string, name: string, width = 200, height = 280) {
  const stage = document.createElement('div');
  stage.className = 'player-stage';
  const canvas = document.createElement('canvas');
  const fallback = document.createElement('span');
  fallback.className = 'player-stage-empty';
  fallback.textContent = name.slice(0, 1).toUpperCase();
  stage.append(canvas, fallback);
  let viewer: SkinViewer | undefined;
  try {
    const animation = new WalkingAnimation();
    animation.headBobbing = false;
    animation.speed = 0.35;
    animation.progress = 0.125;
    viewer = new SkinViewer({ canvas, width, height, pixelRatio: 'match-device', fov: 36, zoom: 0.9, enableControls: true, animation });
    viewer.globalLight.intensity = 1.5;
    const key = viewer.cameraLight.clone();
    key.position.set(45, 35, 30);
    key.intensity = 6500;
    viewer.scene.add(key);
    const fill = viewer.cameraLight.clone();
    fill.position.set(-35, 10, 25);
    fill.intensity = 1800;
    viewer.scene.add(fill);
    viewer.playerObject.rotation.set(0, Math.PI / 10, 0);
    viewer.autoRotate = false;
    // Only left and right, like the Skins tab.
    viewer.controls.enableRotate = true;
    viewer.controls.minPolarAngle = Math.PI / 2;
    viewer.controls.maxPolarAngle = Math.PI / 2;
    viewer.controls.enableZoom = false;
    viewer.controls.enablePan = false;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    void window.launcher.getPlayerSkinUrl(uuid).then(async (url) => {
      if (!url || !viewer) return;
      await viewer.loadSkin(url, { model: 'auto-detect' });
      viewer.playerObject.ears.visible = false;
      stage.classList.add('ready');
    }).catch(() => undefined);
  } catch {
    stage.classList.add('no-3d');
  }
  // The viewer stops when the stage leaves the page, so nothing keeps drawing.
  const watch = new MutationObserver(() => {
    if (stage.isConnected) return;
    watch.disconnect();
    viewer?.dispose();
    viewer = undefined;
  });
  requestAnimationFrame(() => { if (stage.isConnected) watch.observe(document.body, { childList: true, subtree: true }); else viewer?.dispose(); });
  return stage;
}
