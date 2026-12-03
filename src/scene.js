import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export class ModelScene {
  constructor(host, onTime) {
    this.host = host;
    this.onTime = onTime;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#deded8');
    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.01, 10000);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setSize(960, 540, false);
    host.appendChild(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = false;
    this.controls.addEventListener('change', () => this.render());
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.04);
    this.scene.environment = this.environment.texture;
    room.dispose(); pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x6c7068, 2));
    const key = new THREE.DirectionalLight(0xffffff, 3);
    key.position.set(4, 7, 5); this.scene.add(key);
    this.grid = new THREE.GridHelper(10, 20, 0x82877c, 0xa6aba0);
    this.grid.visible = false; this.scene.add(this.grid);
    this.draco = new DRACOLoader().setDecoderPath('./build/draco/');
    this.ktx = new KTX2Loader().setTranscoderPath('./build/basis/').detectSupport(this.renderer);
    this.loader = new GLTFLoader().setDRACOLoader(this.draco).setKTX2Loader(this.ktx).setMeshoptDecoder(MeshoptDecoder);
    this.time = 0; this.duration = 3; this.playing = false; this.exporting = false;
    this.camera.position.set(3, 2, 4); this.controls.update();
    let previous = performance.now();
    this.renderer.setAnimationLoop(now => {
      const delta = Math.min((now - previous) / 1000, 0.1); previous = now;
      if (this.exporting) return;
      if (this.playing && this.root) { this.seek((this.time + delta) % this.duration); this.onTime(this.time); }
      this.render();
    });
  }
  async load(file) {
    const buffer = await file.arrayBuffer();
    const view = new DataView(buffer);
    if (buffer.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) {
      throw new Error('Choose a valid glTF 2.0 binary (.glb) file.');
    }
    const jsonLength = view.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)));
    if ([...(json.buffers || []), ...(json.images || [])].some(item => item.uri && !item.uri.startsWith('data:'))) {
      throw new Error('This GLB references external assets. Re-export it with textures and buffers embedded.');
    }
    const gltf = await this.loader.parseAsync(buffer, '');
    if (this.root) {
      this.scene.remove(this.root);
      this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.root);
      this.release(this.root);
    }
    this.root = gltf.scene; this.scene.add(this.root);
    const clipEntries = gltf.animations.map((clip, index) => ({ clip, originalName: json.animations?.[index]?.name?.trim() || '' }))
      .filter(({ clip }) => Number.isFinite(clip.duration) && clip.duration > 0);
    this.clips = clipEntries.map(({ clip }) => clip);
    this.mixer = new THREE.AnimationMixer(this.root);
    this.selectClip(0);
    this.fit();
    return clipEntries.map(({ clip, originalName }, index) => ({ name: originalName || `Animation ${index + 1}`, originalName, duration: clip.duration }));
  }
  release(root) {
    const textures = new Set(), materials = new Set(), geometries = new Set();
    root.traverse(node => {
      if (node.geometry) geometries.add(node.geometry);
      for (const material of (Array.isArray(node.material) ? node.material : [node.material])) {
        if (!material) continue;
        materials.add(material);
        for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      }
      node.skeleton?.dispose();
    });
    textures.forEach(t => { t.source?.data?.close?.(); t.dispose(); });
    materials.forEach(m => m.dispose()); geometries.forEach(g => g.dispose());
  }
  selectClip(index) {
    this.mixer?.stopAllAction();
    this.action = this.clips?.[index] ? this.mixer.clipAction(this.clips[index]) : null;
    this.duration = this.clips?.[index]?.duration || 3;
    if (this.action) { this.action.reset().setLoop(THREE.LoopOnce, 1).play(); this.action.clampWhenFinished = true; }
    this.seek(0);
  }
  seek(time) {
    this.time = time;
    if (this.action) { this.action.paused = false; this.action.enabled = true; this.mixer.setTime(time); }
    this.root?.updateMatrixWorld(true);
    this.render();
  }
  fit(direction) {
    if (!this.root) return;
    const box = new THREE.Box3().setFromObject(this.root, true);
    if (box.isEmpty()) throw new Error('The model has no visible geometry.');
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const radius = Math.max(sphere.radius, 0.01);
    const halfFov = Math.min(THREE.MathUtils.degToRad(this.camera.fov / 2), Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect));
    const distance = radius / Math.sin(halfFov) * 1.12;
    const vector = direction || new THREE.Vector3(0.7, 0.35, 1);
    this.camera.position.copy(sphere.center).add(vector.clone().normalize().multiplyScalar(distance));
    this.camera.near = Math.max(radius / 1000, 0.00001); this.camera.far = radius * 1000;
    this.camera.updateProjectionMatrix();
    this.controls.target.copy(sphere.center); this.controls.maxDistance = radius * 500;
    this.controls.minDistance = radius * 0.02; this.controls.update();
    this.grid.position.y = box.min.y; this.grid.scale.setScalar(radius / 2);
    this.render();
  }
  view(name) { this.fit({ front: new THREE.Vector3(0, 0, 1), side: new THREE.Vector3(1, 0, 0), top: new THREE.Vector3(0, 1, 0.0001) }[name]); }
  size(width, height) {
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false); this.render();
  }
  render() { this.renderer.render(this.scene, this.camera); }
  async png() {
    this.render();
    // Synchronous readback also works when Windows occludes/minimizes the window.
    const url = this.renderer.domElement.toDataURL('image/png');
    if (!url.startsWith('data:image/png;base64,')) throw new Error('Could not capture a frame. Try a smaller export size.');
    return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), character => character.charCodeAt(0));
  }
  dispose() {
    this.renderer.setAnimationLoop(null); this.controls.dispose(); this.draco.dispose(); this.ktx.dispose();
    if (this.root) this.release(this.root);
    this.environment.dispose(); this.grid.geometry.dispose(); this.grid.material.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
