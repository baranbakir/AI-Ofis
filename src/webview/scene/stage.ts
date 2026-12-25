import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CameraRig } from './cameraRig.ts';
import { radialGlow } from './textures.ts';
import { mix, type Theme } from './theme.ts';

const DAY_SKY = new THREE.Color(0xdfe5e6), NIGHT_SKY = new THREE.Color(0x212c47);

/** Renderer, ortam ışığı, gölge ve gece ışıması. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig: CameraRig;
  private host: HTMLElement;
  private observer: ResizeObserver;
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private bloom: UnrealBloomPass;
  private theme: Theme;
  private ratio = Math.min(window.devicePixelRatio, 1.5);
  private bloomAllowed = true;
  private slow = 0;
  private frames = 0;

  constructor(host: HTMLElement, theme: Theme) {
    this.host = host;
    this.theme = theme;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // iki karede bir, render() içinde
    host.append(renderer.domElement);
    this.renderer = renderer;
    this.rig = new CameraRig(renderer.domElement);

    const sky = NIGHT_SKY.clone();
    this.scene.background = sky;
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xffffff, 0xb7a58d, 1);
    const sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.position.set(-9, 22, 13);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 3;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 17, bottom: -17, near: 4, far: 50 });
    this.scene.add(hemi, sun);

    // Maketin altına düşen yumuşak gölge.
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(58, 46).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: radialGlow(), color: 0x000000, transparent: true, depthWrite: false }),
    );
    ground.position.y = -0.95;
    this.scene.add(ground);

    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }));
    this.renderPass = new RenderPass(this.scene, this.rig.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.55, 0.95);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    const daySun = new THREE.Color(0xfff1dc), moon = new THREE.Color(0x8fa9e8);
    const dayHemi = new THREE.Color(0xf4f8ff), nightHemi = new THREE.Color(0x52699c);
    theme.onChange((t) => {
      sky.copy(DAY_SKY).lerp(NIGHT_SKY, t);
      sun.color.copy(daySun).lerp(moon, t);
      sun.intensity = mix(2.7, 0.55, t);
      hemi.color.copy(dayHemi).lerp(nightHemi, t);
      hemi.intensity = mix(0.75, 0.55, t);
      this.scene.environmentIntensity = mix(0.5, 0.13, t);
      renderer.toneMappingExposure = mix(0.98, 1.1, t);
      ground.material.opacity = mix(0.3, 0.6, t);
      this.bloom.strength = 0.55 * t;
    });

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
  }

  dispose(): void {
    this.observer.disconnect();
    this.renderer.setAnimationLoop(null);
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // Ekran kartındaki doku ve geometrileri de bırakır.
  }

  render(dt: number): void {
    this.rig.update(dt);
    // Işıma yalnızca gece gerekir; gündüz doğrudan çizmek daha ucuz ve keskindir.
    this.renderer.shadowMap.needsUpdate = this.frames % 2 === 0;
    if (this.theme.t > 0.02 && this.bloomAllowed) {
      this.renderPass.camera = this.rig.camera;
      this.composer.render(dt);
    } else this.renderer.render(this.scene, this.rig.camera);
    this.adapt(dt);
  }

  private resize(): void {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.ratio);
    this.composer.setSize(w, h);
    // Işıma zaten bulanık; yarım çözünürlükte hesaplamak yeterli.
    this.bloom.setSize((w * this.ratio) / 2, (h * this.ratio) / 2);
    this.rig.resize(w, h);
  }

  /** Kareler sürekli yavaşsa önce fazla çözünürlükten, sonra ışımadan vazgeçer. */
  private adapt(dt: number): void {
    if (document.hidden || ++this.frames < 90) return;
    this.slow = dt > 1 / 32 ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.slow <= 60) return;
    this.slow = 0;
    this.frames = 0;
    if (this.ratio > 1) this.ratio = Math.max(1, this.ratio * 0.8);
    else if (this.bloomAllowed && this.theme.t > 0.02) { this.bloomAllowed = false; return; }
    else if (this.ratio === 1) this.ratio = 0.85;
    else return;
    this.resize();
  }
}
