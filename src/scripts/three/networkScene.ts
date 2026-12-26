/**
 * NetworkScene: the Saral network in 3D.
 *
 * The clusters (Foundation, Public, Private) with an illustrative number of nodes, around a crystal core
 * wrapped by the F/P/R ring (Share 1 = F + P + R), plus "your device".
 * Share packets flow from the clusters and the device into the core, and
 * nodes chatter inside each cluster (DKG). The full key is never drawn: the
 * core is hollow on purpose.
 *
 * Built only from points, lines, small icosahedra and additive glow sprites,
 * so it runs well on mobile GPUs without post-processing.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  EdgesGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  QuadraticBezierCurve3,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { DOTS } from '../../content/illustration';

export interface SceneCluster {
  id: string;
  name: string;
  letter: string;
  color: string;
}

export interface NodeHit {
  cluster: number;
  node: number;
}

export interface NetworkSceneOptions {
  canvas: HTMLCanvasElement;
  host: HTMLElement;
  clusters: SceneCluster[];
  layout: 'hero' | 'explorer';
  labels?: HTMLElement | null;
  reducedMotion?: boolean;
  onNodeHover?: (hit: NodeHit | null, screen: { x: number; y: number } | null) => void;
}

interface ClusterMats {
  node: MeshBasicMaterial;
  glow: PointsMaterial;
  mesh: LineBasicMaterial;
  ring: LineBasicMaterial;
  link: LineBasicMaterial;
}

interface Particle {
  kind: 'flow' | 'chatter';
  path: number;
  cluster: number;
  from: number;
  to: number;
  t: number;
  speed: number;
  color: Color;
}

const TAU = Math.PI * 2;
const GLOW_SIZE = 0.85;

function glowTexture(stops: [number, string][]): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [offset, color] of stops) g.addColorStop(offset, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function circlePoints(radius: number, segments = 96): Vector3[] {
  const pts: Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * TAU;
    pts.push(new Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
  }
  return pts;
}

function arcPoints(radius: number, a0: number, a1: number, segments = 48): Vector3[] {
  const pts: Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = a0 + ((a1 - a0) * i) / segments;
    pts.push(new Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
  }
  return pts;
}

/** Resolve a `var(--token)` colour for the current theme. */
function cssColor(value: string): string {
  const name = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
  return name ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : value;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class NetworkScene {
  private readonly opts: NetworkSceneOptions;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(42, 1, 0.1, 100);
  private readonly tilt = new Group();
  private readonly root = new Group();
  private readonly core = new Group();
  private readonly fprRing = new Group();
  private readonly orbitA: LineLoop;
  private readonly orbitB: LineLoop;
  private readonly crystal: Group;
  private readonly shell: Mesh;
  private readonly coreGlow: Sprite;
  private readonly deviceGroup = new Group();
  private readonly deviceMat: MeshBasicMaterial;
  private readonly deviceGlowMat: SpriteMaterial;
  private readonly deviceLinkMat: LineBasicMaterial;
  private readonly coreMats: { mat: LineBasicMaterial | MeshBasicMaterial | SpriteMaterial; base: number }[] = [];

  private readonly clusterGroups: Group[] = [];
  private readonly clusterMats: ClusterMats[] = [];
  private readonly clusterCenters: Vector3[] = [];
  private readonly nodeLocal: Vector3[][] = [];
  /** One instanced mesh per cluster: all its nodes in a single draw call. */
  private readonly nodeMeshes: InstancedMesh[] = [];
  private readonly nodeOffsets: Vector3[][] = [];
  private readonly matrix = new Matrix4();
  private readonly hitMeshes: Mesh[] = [];
  private readonly curves: QuadraticBezierCurve3[] = [];

  private readonly particles: Particle[] = [];
  private readonly particleGeo = new BufferGeometry();
  private particlePos!: Float32Array;
  private particleCol!: Float32Array;
  private readonly dust: Points;

  private readonly dim: number[] = [1, 1, 1];
  private coreDim = 1;
  private focus: number | null = null;
  private hovered: NodeHit | null = null;

  private readonly pointer = new Vector2(0, 0);
  private readonly pointerTarget = new Vector2(0, 0);
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly tmp = new Vector3();
  private readonly tmp2 = new Vector3();
  private readonly camPos = new Vector3(0, 0, 12);
  private readonly camLook = new Vector3();
  private readonly camPosTarget = new Vector3(0, 0, 12);
  private readonly camLookTarget = new Vector3();
  private baseZ = 12;
  private swing = 0.45;

  private width = 1;
  private height = 1;
  private running = false;
  private visible = false;
  private destroyed = false;
  private last = 0;
  private elapsed = 0;
  private readonly labelEls: Map<string, HTMLElement> = new Map();
  /** Half-sizes of the HTML labels, measured once and reset on resize. */
  private readonly labelHalf: Map<string, [number, number]> = new Map();
  private readonly observers: (IntersectionObserver | ResizeObserver)[] = [];
  private isSmall: boolean;
  /** Materials that glow (additive) in the dark theme. */
  private readonly glowing: Material[] = [];
  private readonly themed: { color: Color; token: string }[] = [];
  /** Opacity factors: light mode needs softer halos and stronger lines. */
  private frames = 0;
  private frameTime = 0;
  private halo = 1;
  private lines = 1;

  constructor(opts: NetworkSceneOptions) {
    this.opts = opts;
    this.isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;

    this.renderer = new WebGLRenderer({
      canvas: opts.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isSmall ? 1.5 : 2));

    const glow = glowTexture([
      [0, 'rgba(255,255,255,1)'],
      [0.16, 'rgba(255,255,255,0.7)'],
      [0.42, 'rgba(255,255,255,0.16)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    const dot = glowTexture([
      [0, 'rgba(255,255,255,1)'],
      [0.3, 'rgba(255,255,255,0.65)'],
      [1, 'rgba(255,255,255,0)'],
    ]);

    this.scene.add(this.tilt);
    this.tilt.add(this.root);

    const coreColor = new Color(cssColor('var(--scene-core)'));

    // ---- Core: hollow shell + crystal + F/P/R ring -------------------------
    const shellMat = new MeshBasicMaterial({
      color: coreColor,
      wireframe: true,
      transparent: true,
      opacity: 0.2,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.shell = new Mesh(new IcosahedronGeometry(0.95, 1), shellMat);
    this.core.add(this.shell);
    this.coreMats.push({ mat: shellMat, base: 0.2 });

    const crystalGeo = new IcosahedronGeometry(0.46, 0);
    const crystalFill = new MeshBasicMaterial({ color: cssColor('var(--scene-fill)'), transparent: true, opacity: 0.85 });
    const crystalEdgeMat = new LineBasicMaterial({
      color: cssColor('var(--scene-edge)'),
      transparent: true,
      opacity: 0.95,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.crystal = new Group();
    this.crystal.add(new Mesh(crystalGeo, crystalFill));
    this.crystal.add(new LineSegments(new EdgesGeometry(crystalGeo), crystalEdgeMat));
    this.core.add(this.crystal);
    this.coreMats.push({ mat: crystalEdgeMat, base: 0.95 });

    const coreGlowMat = new SpriteMaterial({
      map: glow,
      color: coreColor,
      transparent: true,
      opacity: 0.42,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.coreGlow = new Sprite(coreGlowMat);
    this.coreGlow.scale.setScalar(4.6);
    this.core.add(this.coreGlow);
    this.coreMats.push({ mat: coreGlowMat, base: 0.42 });

    // F / P / R arcs: three slices that together make Share 1.
    const gap = 0.12;
    opts.clusters.forEach((cluster, i) => {
      const start = Math.PI / 2 + (i * TAU) / 3 - TAU / 6 + gap;
      const end = start + TAU / 3 - gap * 2;
      const arcMat = new LineBasicMaterial({
        color: cssColor(cluster.color),
        transparent: true,
        opacity: 0.95,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      for (const r of [1.3, 1.33, 1.36, 1.39]) {
        this.fprRing.add(new Line(new BufferGeometry().setFromPoints(arcPoints(r, start, end)), arcMat));
      }
      this.coreMats.push({ mat: arcMat, base: 0.95 });
    });
    this.core.add(this.fprRing);

    const orbitMat = new LineBasicMaterial({
      color: cssColor('var(--scene-edge)'),
      transparent: true,
      opacity: 0.12,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.orbitA = new LineLoop(new BufferGeometry().setFromPoints(circlePoints(1.85)), orbitMat);
    this.orbitA.rotation.set(1.15, 0.25, 0);
    this.orbitB = new LineLoop(new BufferGeometry().setFromPoints(circlePoints(2.15)), orbitMat);
    this.orbitB.rotation.set(-0.7, 1.0, 0);
    this.core.add(this.orbitA, this.orbitB);
    this.coreMats.push({ mat: orbitMat, base: 0.12 });
    this.root.add(this.core);

    // ---- Clusters ------------------------------------------------------------
    const nodeGeo = new IcosahedronGeometry(0.11, this.isSmall ? 1 : 2);
    const hitGeo = new IcosahedronGeometry(0.34, 1);
    const hitMat = new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
    const R = 3.3;

    opts.clusters.forEach((cluster, ci) => {
      const angle = Math.PI / 2 + (ci * TAU) / 3;
      const center = new Vector3(Math.cos(angle) * R, Math.sin(angle) * R, 0);
      this.clusterCenters.push(center);

      const group = new Group();
      group.position.copy(center);
      this.root.add(group);
      this.clusterGroups.push(group);

      const color = new Color(cssColor(cluster.color));
      const mats: ClusterMats = {
        node: new MeshBasicMaterial({ color, transparent: true, opacity: 1 }),
        glow: new PointsMaterial({
          map: glow,
          size: GLOW_SIZE,
          color,
          transparent: true,
          opacity: 0.9,
          blending: AdditiveBlending,
          depthWrite: false,
        }),
        mesh: new LineBasicMaterial({ color, transparent: true, opacity: 0.34, blending: AdditiveBlending, depthWrite: false }),
        ring: new LineBasicMaterial({ color, transparent: true, opacity: 0.2, blending: AdditiveBlending, depthWrite: false }),
        link: new LineBasicMaterial({ color, transparent: true, opacity: 0.26, blending: AdditiveBlending, depthWrite: false }),
      };
      this.clusterMats.push(mats);

      const local: Vector3[] = [];
      const offsets: Vector3[] = [];
      for (let ni = 0; ni < DOTS; ni++) {
        const a = Math.PI / 2 + (ni * TAU) / DOTS + ci * 0.35;
        const offset = new Vector3(Math.cos(a) * 1.0, Math.sin(a) * 1.0, Math.sin(ni * 1.7 + ci * 2.1) * 0.45);
        local.push(center.clone().add(offset));

        offsets.push(offset);

        if (opts.layout === 'explorer') {
          const hit = new Mesh(hitGeo, hitMat);
          hit.position.copy(offset);
          hit.userData = { cluster: ci, node: ni };
          group.add(hit);
          this.hitMeshes.push(hit);
        }
      }
      this.nodeLocal.push(local);
      this.nodeOffsets.push(offsets);
      const nodes = new InstancedMesh(nodeGeo, mats.node, DOTS);
      nodes.frustumCulled = false;
      group.add(nodes);
      this.nodeMeshes.push(nodes);
      group.add(new Points(new BufferGeometry().setFromPoints(offsets), mats.glow));

      // Full mesh inside the cluster: every node talks to every node (DKG).
      const seg: number[] = [];
      for (let a = 0; a < DOTS; a++) {
        for (let b = a + 1; b < DOTS; b++) {
          const pa = offsets[a];
          const pb = offsets[b];
          seg.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
        }
      }
      const segGeo = new BufferGeometry();
      segGeo.setAttribute('position', new BufferAttribute(new Float32Array(seg), 3));
      group.add(new LineSegments(segGeo, mats.mesh));

      const ring = new LineLoop(new BufferGeometry().setFromPoints(circlePoints(1.42)), mats.ring);
      group.add(ring);

      // Arc from the cluster into the core.
      const control = center.clone().multiplyScalar(0.5).add(new Vector3(0, 0, 1.6));
      const curve = new QuadraticBezierCurve3(center.clone().multiplyScalar(0.78), control, new Vector3(0, 0, 0));
      this.curves.push(curve);
      this.root.add(new Line(new BufferGeometry().setFromPoints(curve.getPoints(64)), mats.link));
    });

    // ---- Your device (Share 2) ----------------------------------------------
    const deviceColor = new Color(cssColor('var(--c-device)'));
    this.deviceGroup.position.set(0, -3.05, 1.9);
    this.deviceMat = new MeshBasicMaterial({ color: deviceColor, transparent: true, opacity: 1 });
    const device = new Mesh(new IcosahedronGeometry(0.17, 2), this.deviceMat);
    this.deviceGlowMat = new SpriteMaterial({
      map: glow,
      color: deviceColor,
      transparent: true,
      opacity: 0.75,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    const deviceGlow = new Sprite(this.deviceGlowMat);
    deviceGlow.scale.setScalar(1.3);
    const deviceRingMat = new LineBasicMaterial({ color: deviceColor, transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false });
    const deviceRing = new LineLoop(new BufferGeometry().setFromPoints(circlePoints(0.42)), deviceRingMat);
    this.deviceGroup.add(device, deviceGlow, deviceRing);
    this.root.add(this.deviceGroup);
    this.coreMats.push({ mat: deviceRingMat, base: 0.3 });

    const deviceCurve = new QuadraticBezierCurve3(this.deviceGroup.position.clone(), new Vector3(0, -1.3, 2.5), new Vector3(0, 0, 0));
    this.curves.push(deviceCurve);
    this.deviceLinkMat = new LineBasicMaterial({ color: deviceColor, transparent: true, opacity: 0.28, blending: AdditiveBlending, depthWrite: false });
    this.root.add(new Line(new BufferGeometry().setFromPoints(deviceCurve.getPoints(64)), this.deviceLinkMat));

    // ---- Particles: share packets ------------------------------------------
    const perCluster = this.isSmall ? 7 : 11;
    const chatterPerCluster = this.isSmall ? 4 : 6;
    opts.clusters.forEach((cluster, ci) => {
      const color = new Color(cssColor(cluster.color));
      for (let k = 0; k < perCluster; k++) {
        this.particles.push({ kind: 'flow', path: ci, cluster: ci, from: 0, to: 0, t: Math.random(), speed: 0.1 + Math.random() * 0.16, color });
      }
      for (let k = 0; k < chatterPerCluster; k++) {
        const from = Math.floor(Math.random() * DOTS);
        this.particles.push({ kind: 'chatter', path: -1, cluster: ci, from, to: (from + 1 + Math.floor(Math.random() * (DOTS - 1))) % DOTS, t: Math.random(), speed: 0.45 + Math.random() * 0.5, color });
      }
    });
    for (let k = 0; k < (this.isSmall ? 5 : 8); k++) {
      this.particles.push({ kind: 'flow', path: 3, cluster: -1, from: 0, to: 0, t: Math.random(), speed: 0.12 + Math.random() * 0.12, color: deviceColor });
    }
    this.particlePos = new Float32Array(this.particles.length * 3);
    this.particleCol = new Float32Array(this.particles.length * 4);
    this.particleGeo.setAttribute('position', new BufferAttribute(this.particlePos, 3));
    this.particleGeo.setAttribute('color', new BufferAttribute(this.particleCol, 4));
    const packets = new Points(
      this.particleGeo,
      new PointsMaterial({
        size: 0.19,
        map: dot,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        sizeAttenuation: true,
      }),
    );
    packets.frustumCulled = false;
    this.root.add(packets);
    this.updateParticles(0);

    // ---- Dust ---------------------------------------------------------------
    const dustCount = this.isSmall ? 260 : 520;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const r = 6 + Math.random() * 12;
      const theta = Math.random() * TAU;
      const phi = Math.acos(2 * Math.random() - 1);
      dustPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      dustPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.7;
      dustPos[i * 3 + 2] = r * Math.cos(phi) - 4;
    }
    const dustGeo = new BufferGeometry();
    dustGeo.setAttribute('position', new BufferAttribute(dustPos, 3));
    this.dust = new Points(
      dustGeo,
      new PointsMaterial({
        size: 0.05,
        map: dot,
        color: cssColor('var(--scene-dust)'),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: AdditiveBlending,
        sizeAttenuation: true,
      }),
    );
    this.scene.add(this.dust);

    // ---- Labels ------------------------------------------------------------
    opts.labels?.querySelectorAll<HTMLElement>('[data-anchor]').forEach((el) => {
      this.labelEls.set(el.dataset.anchor || '', el);
    });

    this.collectThemed(shellMat.color, crystalFill.color, crystalEdgeMat.color, orbitMat.color);
    this.applyTheme();
    this.bindEvents();
    this.resize();
  }

  /** Remember every colour with its token, so the scene can switch theme live. */
  private collectThemed(core: Color, fill: Color, edge: Color, orbit: Color) {
    const add = (color: Color, token: string) => this.themed.push({ color, token });
    add(core, 'var(--scene-core)');
    add(fill, 'var(--scene-fill)');
    add(edge, 'var(--scene-edge)');
    add(orbit, 'var(--scene-edge)');
    add((this.coreGlow.material as SpriteMaterial).color, 'var(--scene-core)');
    add((this.dust.material as PointsMaterial).color, 'var(--scene-dust)');
    this.fprRing.children.forEach((line, i) => {
      const cluster = this.opts.clusters[Math.floor(i / (this.fprRing.children.length / this.opts.clusters.length))];
      add(((line as Line).material as LineBasicMaterial).color, cluster.color);
    });
    this.clusterMats.forEach((mats, ci) => {
      Object.values(mats).forEach((mat) => add((mat as LineBasicMaterial).color, this.opts.clusters[ci].color));
    });
    this.deviceGroup.children.forEach((child) => add(((child as Mesh).material as MeshBasicMaterial).color, 'var(--c-device)'));
    add(this.deviceLinkMat.color, 'var(--c-device)');
    const packetColors = new Map<Color, string>();
    this.particles.forEach((p) => packetColors.set(p.color, p.cluster < 0 ? 'var(--c-device)' : this.opts.clusters[p.cluster].color));
    packetColors.forEach((token, color) => add(color, token));

    this.scene.traverse((object) => {
      const mat = (object as Mesh).material as Material | undefined;
      if (mat?.blending === AdditiveBlending && !this.glowing.includes(mat)) this.glowing.push(mat);
    });
  }

  /** Additive light is invisible on a pale page, so light mode blends normally. */
  private applyTheme() {
    const light = document.documentElement.dataset.theme === 'light';
    this.halo = light ? 0.4 : 1;
    this.lines = light ? 1.7 : 1;
    this.themed.forEach(({ color, token }) => color.set(cssColor(token)));
    this.glowing.forEach((mat) => {
      mat.blending = light ? NormalBlending : AdditiveBlending;
      mat.needsUpdate = true;
    });
  }

  /** Dim every cluster except `index` and fly the camera to it. `null` shows all. */
  setFocus(index: number | null) {
    this.focus = index;
    if (!this.running) this.renderFrame(0);
  }

  /** Release the GPU context and listeners. */
  destroy() {
    this.destroyed = true;
    this.stop();
    this.observers.forEach((o) => o.disconnect());
    this.renderer.dispose();
  }

  private bindEvents() {
    const { host, canvas, layout } = this.opts;

    const io = new IntersectionObserver(
      ([entry]) => {
        this.visible = entry.isIntersecting;
        if (this.visible && !document.hidden) this.start();
        else this.stop();
      },
      { rootMargin: '120px 0px' },
    );
    io.observe(host);
    this.observers.push(io);

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(host);
    this.observers.push(ro);

    window.addEventListener('saral:theme', () => {
      this.applyTheme();
      if (!this.running) this.renderFrame(0);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stop();
      else if (this.visible) this.start();
    });

    const target: HTMLElement | Window = layout === 'hero' ? window : host;
    target.addEventListener('pointermove', (event) => {
      const e = event as PointerEvent;
      if (e.pointerType === 'touch') return; // scrolling, not pointing
      if (layout === 'hero') {
        this.pointerTarget.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
      } else {
        const rect = host.getBoundingClientRect();
        this.pointerTarget.set(((e.clientX - rect.left) / rect.width) * 2 - 1, ((e.clientY - rect.top) / rect.height) * 2 - 1);
        this.hoverTest(e);
      }
    });
    if (layout === 'explorer') {
      host.addEventListener('pointerleave', () => {
        this.pointerTarget.set(0, 0);
        this.setHovered(null, null);
      });
    }

    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.stop();
      host.classList.add('is-webgl-lost');
    });
  }

  private hoverTest(e: PointerEvent) {
    if (!this.hitMeshes.length) return;
    const rect = this.opts.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = this.raycaster.intersectObjects(this.hitMeshes, false)[0];
    if (hit) {
      const data = hit.object.userData as NodeHit;
      if (this.focus !== null && this.dim[data.cluster] < 0.5) {
        this.setHovered(null, null);
        return;
      }
      this.setHovered({ cluster: data.cluster, node: data.node }, { x: e.clientX - rect.left, y: e.clientY - rect.top });
    } else {
      this.setHovered(null, null);
    }
  }

  private setHovered(hit: NodeHit | null, screen: { x: number; y: number } | null) {
    const prev = this.hovered;
    const changed = !hit !== !prev || Boolean(hit && prev && (hit.cluster !== prev.cluster || hit.node !== prev.node));
    this.hovered = hit;
    if (!hit && !changed) return;
    this.opts.canvas.style.cursor = hit ? 'pointer' : '';
    this.opts.onNodeHover?.(hit, screen);
    if (!this.running) this.renderFrame(0);
  }

  private resize() {
    const { host, layout } = this.opts;
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    this.isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;
    this.width = w;
    this.height = h;
    this.labelHalf.clear();
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;

    if (layout === 'hero') {
      if (window.innerWidth > 1100 && aspect > 1.15) {
        // Wide screens: the network sits to the right of the headline.
        this.root.position.set(Math.min(4.1, 1.2 + aspect * 1.6), -0.2, 0);
        this.root.scale.setScalar(0.82);
        this.baseZ = 13.5;
      } else {
        // Phones and tablets: the canvas is a band below the headline (see
        // Hero.astro). Fit the whole network inside it.
        const scale = 0.84;
        const halfTan = Math.tan((this.camera.fov * Math.PI) / 360);
        const halfWidth = 4.1 * scale * 1.06;
        const topExtent = 4.55 * scale; // top cluster, from the core
        const bottomRatio = 0.8; // device extent below the core, relative to topExtent
        const topPx = 6;
        const bottomPx = h - 32;
        const corePx = (bottomPx + bottomRatio * topPx) / (1 + bottomRatio);
        const fitWidth = halfWidth / (halfTan * aspect);
        const fitHeight = (topExtent * h) / (2 * Math.max(60, corePx - topPx) * halfTan);
        this.baseZ = Math.max(11, fitWidth, fitHeight);
        const halfH = this.baseZ * halfTan;
        this.root.scale.setScalar(scale);
        this.root.position.set(0, (0.5 - corePx / h) * 2 * halfH, 0);
      }
    } else {
      this.root.position.set(0, 0.25, 0);
      this.baseZ = Math.max(11.6, 12.2 / aspect);
      if (window.innerWidth <= 960) {
        // Stacked layout: leave 40px above the top cluster for its label.
        const topLabel = 5.3; // its height above the core, in scene units
        const halfTan = Math.tan((this.camera.fov * Math.PI) / 360);
        this.baseZ = Math.max(this.baseZ, (topLabel * h) / ((h - 80) * halfTan));
      }
    }
    this.camPos.set(0, 0, this.baseZ);
    this.camPosTarget.copy(this.camPos);
    this.camera.position.copy(this.camPos);
    this.camera.updateProjectionMatrix();
    if (!this.running) this.renderFrame(0);
  }

  private start() {
    if (this.running || this.destroyed) return;
    if (this.opts.reducedMotion) {
      this.renderFrame(0);
      return;
    }
    this.running = true;
    this.last = performance.now();
    this.renderer.setAnimationLoop(this.tick);
  }

  private stop() {
    if (!this.running) return;
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  private readonly tick = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.elapsed += dt;
    this.renderFrame(dt);
    this.adaptResolution(dt);
  };

  /** Lower the drawing resolution if this device cannot keep up. */
  private adaptResolution(dt: number) {
    this.frames += 1;
    this.frameTime += dt;
    if (this.frames < 60) return;
    const average = this.frameTime / this.frames;
    this.frames = 0;
    this.frameTime = 0;
    const ratio = this.renderer.getPixelRatio();
    if (average > 1 / 40 && ratio > 1) {
      this.renderer.setPixelRatio(Math.max(1, ratio * 0.8));
      this.renderer.setSize(this.width, this.height, false);
    }
  }

  private updateParticles(dt: number) {
    const pos = this.particlePos;
    const col = this.particleCol;
    this.particles.forEach((p, i) => {
      p.t += p.speed * dt;
      if (p.t >= 1) {
        p.t -= 1;
        if (p.kind === 'chatter') {
          p.from = p.to;
          p.to = (p.from + 1 + Math.floor(Math.random() * (DOTS - 1))) % DOTS;
        }
      }
      let fade: number;
      if (p.kind === 'flow') {
        this.curves[p.path].getPoint(p.t, this.tmp);
        fade = Math.sin(Math.PI * p.t);
      } else {
        const a = this.nodeLocal[p.cluster][p.from];
        const b = this.nodeLocal[p.cluster][p.to];
        this.tmp.lerpVectors(a, b, p.t);
        fade = Math.sin(Math.PI * p.t) * 0.85;
      }
      const dimFactor = p.cluster >= 0 ? this.dim[p.cluster] : this.coreDim;
      const k = fade * dimFactor;
      pos[i * 3] = this.tmp.x;
      pos[i * 3 + 1] = this.tmp.y;
      pos[i * 3 + 2] = this.tmp.z;
      col[i * 4] = p.color.r;
      col[i * 4 + 1] = p.color.g;
      col[i * 4 + 2] = p.color.b;
      col[i * 4 + 3] = k;
    });
    (this.particleGeo.attributes.position as BufferAttribute).needsUpdate = true;
    (this.particleGeo.attributes.color as BufferAttribute).needsUpdate = true;
  }

  private renderFrame(dt: number) {
    const t = this.elapsed;
    const ease = 1 - Math.pow(0.0025, dt || 0.016);

    // Focus: dim other clusters, ease camera.
    const focusing = this.focus !== null;
    for (let i = 0; i < this.dim.length; i++) {
      const target = !focusing || this.focus === i ? 1 : 0.14;
      this.dim[i] = dt ? lerp(this.dim[i], target, ease) : target;
    }
    this.coreDim = dt ? lerp(this.coreDim, focusing ? 0.45 : 1, ease) : focusing ? 0.45 : 1;
    this.swing = dt ? lerp(this.swing, focusing ? 0.12 : 0.45, ease) : focusing ? 0.12 : 0.45;

    this.pointer.lerp(this.pointerTarget, dt ? Math.min(1, dt * 3) : 1);
    // Phones: turn far less, or the clusters look squashed and overlap the device.
    const calm = this.isSmall ? 0.3 : 1;
    this.tilt.rotation.x = this.pointer.y * 0.16 * calm;
    this.tilt.rotation.y = this.pointer.x * 0.28 * calm;
    this.root.rotation.y = Math.sin(t * 0.13) * this.swing * calm;
    this.root.rotation.x = Math.sin(t * 0.09) * 0.07;

    // Camera
    if (focusing && this.focus !== null) {
      this.clusterGroups[this.focus].getWorldPosition(this.tmp2);
      this.camPosTarget.set(this.tmp2.x * 0.8, this.tmp2.y * 0.8, this.baseZ * 0.66);
      this.camLookTarget.set(this.tmp2.x * 0.92, this.tmp2.y * 0.92, 0);
    } else {
      this.camPosTarget.set(0, 0, this.baseZ);
      this.camLookTarget.set(0, 0, 0);
    }
    if (dt) {
      this.camPos.lerp(this.camPosTarget, ease * 0.9);
      this.camLook.lerp(this.camLookTarget, ease * 0.9);
    } else {
      this.camPos.copy(this.camPosTarget);
      this.camLook.copy(this.camLookTarget);
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Core motion
    this.fprRing.rotation.z = t * 0.22;
    this.crystal.rotation.set(t * 0.21, t * 0.37, 0);
    this.shell.rotation.set(-t * 0.08, -t * 0.14, 0);
    this.orbitA.rotation.z = t * 0.18;
    this.orbitB.rotation.z = -t * 0.12;
    this.coreGlow.scale.setScalar(4.6 + Math.sin(t * 1.4) * 0.25);
    this.coreMats.forEach(({ mat, base }) => {
      const k = mat instanceof SpriteMaterial ? this.halo : this.lines;
      mat.opacity = Math.min(1, base * k) * this.coreDim;
    });
    this.deviceMat.opacity = Math.max(0.3, this.coreDim);
    this.deviceGlowMat.opacity = 0.75 * this.halo * this.coreDim;
    this.deviceLinkMat.opacity = 0.28 * this.lines * this.coreDim;

    // Clusters
    this.clusterMats.forEach((m, ci) => {
      const d = this.dim[ci];
      m.node.opacity = Math.max(0.12, d);
      m.glow.opacity = 0.9 * this.halo * d;
      m.mesh.opacity = 0.34 * this.lines * d;
      m.ring.opacity = 0.2 * this.lines * d;
      m.link.opacity = 0.26 * this.lines * d;
      m.glow.size = GLOW_SIZE * (1 + Math.sin(t * 2.2 + ci) * 0.1);
      const nodes = this.nodeMeshes[ci];
      this.nodeOffsets[ci].forEach((offset, ni) => {
        const isHover = this.hovered?.cluster === ci && this.hovered.node === ni;
        const scale = isHover ? 2 : 1 + Math.sin(t * 2.2 + ni * 1.3 + ci) * 0.16;
        this.matrix.makeScale(scale, scale, scale).setPosition(offset);
        nodes.setMatrixAt(ni, this.matrix);
      });
      nodes.instanceMatrix.needsUpdate = true;
    });

    this.updateParticles(dt);
    this.dust.rotation.y = t * 0.012;

    this.renderer.render(this.scene, this.camera);
    this.updateLabels();
  }

  private updateLabels() {
    if (!this.labelEls.size) return;
    const place = (key: string, world: Vector3, opacity: number) => {
      const el = this.labelEls.get(key);
      if (!el) return;
      this.tmp.copy(world).project(this.camera);
      const x = (this.tmp.x * 0.5 + 0.5) * this.width;
      const y = (-this.tmp.y * 0.5 + 0.5) * this.height;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      // Fade labels out as they approach the canvas edge so they are never
      // shown half-clipped (for example while the camera is focused on a cluster).
      let half = this.labelHalf.get(key);
      if (!half) {
        half = [el.offsetWidth / 2 + 6, el.offsetHeight / 2 + 6];
        this.labelHalf.set(key, half);
      }
      const edgeX = Math.min(x - half[0], this.width - x - half[0]);
      const edgeY = Math.min(y - half[1], this.height - y - half[1]);
      const edge = Math.max(0, Math.min(1, Math.min(edgeX, edgeY) / 16));
      el.style.opacity = this.tmp.z > 1 ? '0' : (opacity * edge).toFixed(2);
    };
    this.clusterCenters.forEach((center, ci) => {
      this.tmp2.copy(center).normalize().multiplyScalar(center.length() + 1.95);
      this.root.localToWorld(this.tmp2);
      place(`cluster-${ci}`, this.tmp2, Math.max(0.25, this.dim[ci]));
    });
    this.tmp2.set(0, -1.75, 0);
    this.root.localToWorld(this.tmp2);
    place('core', this.tmp2, this.coreDim);
    this.tmp2.copy(this.deviceGroup.position);
    this.tmp2.y -= 0.62;
    this.root.localToWorld(this.tmp2);
    place('device', this.tmp2, Math.max(0.35, this.coreDim));
  }
}

/** True if this browser can create a WebGL context. */
export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
