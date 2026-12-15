import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Estúdio fotográfico escuro: fundo preto com softboxes e faixas de luz.
// Gera reflexos limpos e definidos nas superfícies brilhantes (moldura, lente, cromado).
function studioScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const box = (w, h, intensity, pos, look, tint = 0xffffff) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(intensity), side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(...pos);
    m.lookAt(...look);
    scene.add(m);
  };
  // softbox principal: acima e à frente, levemente à esquerda
  box(9, 2.2, 2.4, [-1.5, 6, 5], [0, 0, 0]);
  // faixa lateral esquerda (recorte)
  box(1.1, 9, 4.5, [-8, 0.5, 1.5], [0, 0, 0]);
  // faixa traseira direita, quente
  box(1.4, 8, 3.0, [7, 1, -4], [0, 0, 0], 0xfff0d8);
  // preenchimento frontal muito fraco, para os pretos não ficarem chapados
  box(16, 8, 0.12, [0, 0, 12], [0, 0, 0]);
  // rebatedor no chão
  box(14, 10, 0.08, [0, -7, 0], [0, 0, 0]);
  return scene;
}

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.maxDpr = Infinity;
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    this.small = small;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false, // o antisserrilhado é feito no alvo de renderização (MSAA) do compositor
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const studio = studioScene();
    this.scene.environment = pmrem.fromScene(studio, 0.02).texture;
    this.scene.environmentIntensity = 0.75;
    studio.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
    this.camera.position.set(0, 0, 10);

    const key = new THREE.DirectionalLight(0xffffff, 1.2);
    key.position.set(-4, 5, 6);
    const rim = new THREE.DirectionalLight(0xfff1cc, 0.55);
    rim.position.set(5, 0.5, -5);
    const fill = new THREE.HemisphereLight(0x8899aa, 0x000000, 0.2);
    this.scene.add(key, rim, fill);

    // compositor com MSAA: sem isso o pós-processamento perde o antisserrilhado
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: small ? 2 : 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // limiar acima de 1: só LEDs e espias (valores HDR) brilham; o display fica nítido
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.28, 1.1);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.resize();
  }

  resize() {
    // tamanho do próprio canvas: no celular ele usa a altura grande da tela (100lvh),
    // então a barra de endereço aparecendo ou sumindo não obriga a refazer o 3D
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    // resolução real da tela até 2x (acima disso o ganho visual é pequeno e o custo alto)
    const dpr = Math.min(window.devicePixelRatio || 1, 2, this.maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // em telas estreitas, afasta a câmera para o painel caber
    this.camera.position.z = aspect < 1 ? 10 * Math.min(1.9, 1.05 / aspect) : 10;
    this.camera.updateProjectionMatrix();
    this.w = w;
    this.h = h;
  }

  render() {
    this.composer.render();
  }
}
