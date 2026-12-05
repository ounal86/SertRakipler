import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { buildArena, BuiltArena } from './arenas';
import { SoundEngine } from './audio';
import {
  DEFAULT_CHARACTER_APPEARANCE,
  getPresetAppearanceByIndex,
  OUTFIT_COLORS,
  sanitizeAppearance,
} from './character';
import { applyVictoryDancePose, resetRigAfterDance, VICTORY_DANCES } from './dances';
import { REWARDS, WEAPON_SKINS } from './economy';
import {
  buildFighterAvatar,
  buildWeaponViewmodel,
  FighterAvatarRig,
  WeaponViewmodelRig,
} from './models';
import {
  CombatDamagePacket,
  CombatHealPacket,
  CombatParryPacket,
  MapVoteResultPacket,
  MapVoteStartPacket,
  MapVoteUpdatePacket,
  PeerGrenadePacket,
  PeerShootPacket,
  PeerStatePacket,
  PlayerLeftPacket,
  RoundEndPacket,
  RoundStartPacket,
} from './netClient';
import {
  createCustomFaceTexture,
  createProceduralTextures,
  createSkyTexture,
  ProceduralTextureSet,
} from './textures';
import {
  CharacterAppearance,
  CoinToast,
  DamagePopup,
  DifficultyId,
  FighterHudMarker,
  GameMode,
  GamePhase,
  HudSnapshot,
  Loadout,
  MapId,
  MapVoteState,
  MatchStats,
  SkinId,
  TeamId,
  TeamRosterMember,
  TeamSize,
  VictoryDanceId,
  WeaponDef,
  WeaponId,
  WeaponSlot,
} from './types';
import {
  DEFAULT_LOADOUT,
  DIFFICULTIES,
  getWeaponForSlot,
  MAP_LIST,
  MAPS,
  WEAPONS,
} from './weapons';

// Module-scope scratch math objects (Zero GC inside render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _raycaster = new THREE.Raycaster();
const _up = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _mat4 = new THREE.Matrix4();
const _mat3 = new THREE.Matrix3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

interface Tracer {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Vector3;
  rotVel: THREE.Vector3;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
  gravity: number;
}

interface ActiveGrenade {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  beepTimer: number;
  ownerTeam: TeamId;
  ownerIsLocal: boolean;
  ownerBotId?: string;
  ownerName: string;
  kind: 'frag' | 'flash';
  active: boolean;
}

interface FighterActor {
  id: string;
  name: string;
  team: TeamId;
  slotIndex: number;
  faceIndex: number;
  appearance: CharacterAppearance;
  customFaceTexture?: THREE.CanvasTexture;
  isRemote: boolean;
  isBot: boolean;
  rig: FighterAvatarRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  grounded: boolean;
  hitFlash: number;
  walkPhase: number;
  // Remote peer sync fields
  targetPos: THREE.Vector3;
  targetYaw: number;
  sliding: boolean;
  parrying: boolean;
  // Solo AI fields
  fireCooldown: number;
  burstLeft: number;
  burstPause: number;
  strafeDir: number;
  strafeTimer: number;
  targetNode: THREE.Vector3;
  nodeTimer: number;
  sniperCharge: number;
  sniperCooldown: number;
  grenadeCooldown: number;
  healsLeft: number;
  healTimer: number;
  telegraph: 'none' | 'sniper' | 'healing';
  losTimer: number;
  jumpCooldown: number;
  // Articulated locomotion & combat feedback
  shootKick: number;
  muzzleFlashTimer: number;
  hitFlinch: number;
  prevY: number;
}

const BLUE_BOT_NAMES = ['AYAZ', 'KARTAL', 'BORA', 'KURT'];
const RED_BOT_NAMES = ['GÖLGE', 'ATMACA', 'KAPLAN', 'YILDIRIM', 'AKREP'];

const MAX_PARTICLES = 180;
const MAX_DECALS = 36;
const ROUNDS_TO_WIN = 5;
const ROUND_TIME_LIMIT = 90;
const GRAVITY = 28;
const PLAYER_RADIUS = 0.55;
const PLAYER_HEIGHT = 1.9;
const EYE_STAND = 1.66;
const EYE_SLIDE = 0.98;

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRewardCredits: (amount: number, reason: string) => void;
  onSendNet: (payload: Record<string, unknown>) => void;
  onContextLost?: () => void;
}

export class RivalsGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private sound = new SoundEngine();

  private skyDome!: THREE.Mesh;
  private sunGroup!: THREE.Group;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private muzzleLight!: THREE.PointLight;
  private ambientPoints: THREE.Points | null = null;
  private ambientVelocities = new Float32Array(0);

  private arena!: BuiltArena;
  private showcaseRig!: FighterAvatarRig;
  private showcaseFaceTexture: THREE.CanvasTexture | null = null;
  private showcaseFocus = false;
  private showcaseBlend = 0;
  private fighters = new Map<string, FighterActor>();
  private viewmodelGroup = new THREE.Group();
  private viewmodels: Partial<Record<WeaponId, WeaponViewmodelRig>> = {};
  private activeViewmodel: WeaponViewmodelRig | null = null;

  // Pooled FX
  private tracers: Tracer[] = [];
  private particles: Particle[] = [];
  private particleMesh!: THREE.InstancedMesh;
  private decals: THREE.Mesh[] = [];
  private decalCursor = 0;
  private grenades: ActiveGrenade[] = [];
  private shockwaveMesh!: THREE.Mesh;
  private shockwaveAge = 99;

  // Loop & lifecycle
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private hudEmitAccum = 0;
  private netSyncAccum = 0;
  private titleClock = 0;
  private animClock = 0;
  private spectatorAngle = 0;
  private hitstopTimer = 0;

  // Match & Mode state
  private mode: GameMode = 'solo';
  private teamSize: TeamSize = 1;
  private playerId = 'local_player';
  private playerTeam: TeamId = 'blue';
  private playerName = 'SEN';
  private playerFaceIndex = 0;
  private playerAppearance: CharacterAppearance = { ...DEFAULT_CHARACTER_APPEARANCE };
  private playerAlive = true;
  private isOnlineHost = false;
  private botSyncAccum = 0;
  private spectatingName = '';
  private phase: GamePhase = 'title';
  private mapId: MapId = 'arena';
  private difficulty: DifficultyId = 'pro';
  private loadout: Loadout = { ...DEFAULT_LOADOUT };
  private equippedSkin: SkinId = 'default';
  private equippedDance: VictoryDanceId = 'salute';
  private previewDance: VictoryDanceId | null = null;
  private danceClock = 0;
  private danceBurstAccum = 0;
  private victoryDanceActive = false;
  private victoryStagePos = new THREE.Vector3();
  private victoryBaseYaw = 0;
  private credits = 350;
  private coinToasts: { id: number; amount: number; reason: string; ttl: number }[] = [];
  private nextToastId = 1;

  private scores: { blue: number; red: number } = { blue: 0, red: 0 };
  private roundNumber = 1;
  private roundTimer = ROUND_TIME_LIMIT;
  private countdownTimer = 0;
  private countdownLastInt = 0;
  private roundEndTimer = 0;
  private roundBanner: { winner: 'player' | 'enemy' | 'draw' | null; reason: string } = {
    winner: null,
    reason: '',
  };
  private killFeed: { text: string; ttl: number }[] = [];
  private stats: MatchStats = this.emptyStats();
  private mapVote: MapVoteState = {
    active: false,
    options: [],
    votes: {},
    myVote: null,
    timeLeft: 0,
    winnerMapId: null,
    totalVoters: 0,
  };
  private soloBotVoteQueue: { delay: number; mapId: MapId }[] = [];
  private mapVoteResolveTimer = 0;

  // Player state
  private playerPos = new THREE.Vector3(0, 0.05, 24.2);
  private playerVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private playerHp = 100;
  private playerMaxHp = 100;
  private grounded = true;
  private wasGrounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private isSliding = false;
  private slideTimer = 0;
  private slideCooldown = 0;
  private slideDir = new THREE.Vector3();
  private currentEyeHeight = EYE_STAND;
  private walkBobPhase = 0;
  private walkIntensity = 0;
  private lastStepCosSign = 1;
  private landingDip = 0;
  private landingDipVel = 0;
  private swayX = 0;
  private swayY = 0;
  private strafeInput = 0;

  // Weapons & combat state
  private activeSlot: WeaponSlot = 0;
  private ammo: [number, number, number, number] = [28, 6, 1, 2];
  private maxAmmo: [number, number, number, number] = [28, 6, 1, 2];
  private fireCooldown = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1.4;
  private isAds = false;
  private adsBlend = 0;
  private recoilOffset = 0;
  private recoilPitchRecover = 0;
  // Second-order damped spring weapon recoil & mechanical action state
  private recoilZ = 0;
  private recoilZVel = 0;
  private recoilPitch = 0;
  private recoilPitchVel = 0;
  private recoilRoll = 0;
  private recoilRollVel = 0;
  private recoilYaw = 0;
  private recoilYawVel = 0;
  private boltKick = 0;
  private actionAnimTimer = 0;
  private actionAnimDuration = 0.01;
  private actionWeaponId: WeaponId | null = null;
  private revolverCylAngle = 0;
  private revolverCylTarget = 0;
  private hammerKick = 0;
  private barrelSpinVel = 0;
  private burstQueue = 0;
  private burstStepTimer = 0;
  private dualSideToggle = false;
  private leftPistolKick = 0;
  private rightPistolKick = 0;
  private equipAnim = 0;
  private muzzleFlashTimer = 0;
  private secondaryFlashTimer = 0;
  private meleeSwingTimer = 0;
  private parryTimer = 0;
  private parryCooldown = 0;
  private dashCooldown = 0;
  private cameraShake = 0;
  private cameraRoll = 0;
  private damageFlash = 0;
  private damageAngle = 0;
  private healFlash = 0;
  private parryFlash = 0;
  private blindFlash = 0;
  private hitmarker = { active: false, headshot: false, kill: false, age: 0 };
  private popups: DamagePopup[] = [];
  private nextPopupId = 1;

  // Input state
  private keys = new Set<string>();
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private mouseJustPressedLeft = false;
  private mouseJustPressedRight = false;
  private pointerLocked = false;
  private draggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private touchMode = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchFireDown = false;
  private touchFireJustPressed = false;
  private touchAltJustPressed = false;
  private touchAdsToggled = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      76,
      (container.clientWidth || window.innerWidth) /
        Math.max(1, container.clientHeight || window.innerHeight),
      0.08,
      440,
    );
    this.scene.add(this.camera);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    this.setupLighting();
    this.setupSkyDome();
    this.setupAmbientParticles();
    this.setupParticlePool();
    this.setupDecalPool();
    this.setupViewmodels();
    this.setupShowcaseHero();
    this.setupPostProcessing();
    this.loadArena(this.mapId);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private emptyStats(): MatchStats {
    return {
      shotsFired: 0,
      shotsHit: 0,
      headshots: 0,
      kills: 0,
      totalDamage: 0,
      bestStreak: 0,
      currentStreak: 0,
      parries: 0,
      creditsEarned: 0,
    };
  }

  private setupLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x94a3b8, 0.58);
    this.hemiLight.position.set(0, 50, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5dc, 1.65);
    this.sunLight.position.set(30, 48, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    const d = 36;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 135;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.sunLight.shadow.radius = 2.4;
    this.scene.add(this.sunLight);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.32);
    rim.position.set(-28, 22, -26);
    this.scene.add(rim);

    this.muzzleLight = new THREE.PointLight(0xffd27d, 0, 8.5, 2);
    this.muzzleLight.position.set(0.2, -0.1, -0.9);
    this.camera.add(this.muzzleLight);
  }

  private setupPostProcessing(): void {
    if (this.isSoftwareGl) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);

    const composer = new EffectComposer(this.renderer);
    composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    composer.setSize(w, h);

    composer.addPass(new RenderPass(this.scene, this.camera));

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      0.2, // subtle glow strictly on HDR neon/flashes without brightening daylight surfaces
      0.34,
      1.45,
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    this.composer = composer;
    this.bloomPass = bloomPass;
  }

  private setupAmbientParticles(): void {
    const count = 160;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 62;
      positions[i * 3 + 1] = 0.4 + Math.random() * 14;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 62;
      velocities[i * 3] = (Math.random() - 0.5) * 0.55;
      velocities[i * 3 + 1] = (Math.random() - 0.5) * 0.25;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.55;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.14,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ambientPoints = new THREE.Points(geo, mat);
    this.ambientPoints.frustumCulled = false;
    this.ambientVelocities = velocities;
    this.scene.add(this.ambientPoints);
  }

  private setupSkyDome(): void {
    const skyGeo = new THREE.SphereGeometry(280, 32, 20);
    const skyMat = new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Realistic HDR glowing sun disc + dual atmospheric corona
    this.sunGroup = new THREE.Group();
    const sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(9.5, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false }),
    );
    const sunHalo = new THREE.Mesh(
      new THREE.SphereGeometry(22, 18, 14),
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.sunGroup.add(sunCore, sunHalo);
    this.scene.add(this.sunGroup);
  }

  private setupParticlePool(): void {
    const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.45,
    });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        scaleX: 0,
        scaleY: 0,
        scaleZ: 0,
        life: 0,
        maxLife: 1,
        color: new THREE.Color(0xffffff),
        gravity: 18,
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    this.shockwaveMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 16),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      }),
    );
    this.shockwaveMesh.visible = false;
    this.scene.add(this.shockwaveMesh);
  }

  private setupDecalPool(): void {
    const geo = new THREE.PlaneGeometry(0.28, 0.28);
    const mat = new THREE.MeshBasicMaterial({
      map: this.textures.bulletHole,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    for (let i = 0; i < MAX_DECALS; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this.decals.push(m);
    }
  }

  private clearDecals(): void {
    for (const d of this.decals) d.visible = false;
    this.decalCursor = 0;
  }

  private placeBulletDecal(hit: THREE.Intersection): void {
    if (!hit.face) return;
    const decal = this.decals[this.decalCursor];
    this.decalCursor = (this.decalCursor + 1) % MAX_DECALS;

    _mat3.getNormalMatrix(hit.object.matrixWorld);
    _normal.copy(hit.face.normal).applyMatrix3(_mat3).normalize();

    decal.position.copy(hit.point).addScaledVector(_normal, 0.015);
    decal.quaternion.setFromUnitVectors(_zAxis, _normal);
    decal.rotateZ(Math.random() * Math.PI * 2);
    const sc = 0.75 + Math.random() * 0.45;
    decal.scale.setScalar(sc);
    decal.visible = true;
  }

  private setupViewmodels(): void {
    this.camera.add(this.viewmodelGroup);
    const allIds = Object.keys(WEAPONS) as WeaponId[];
    for (const id of allIds) {
      const rig = buildWeaponViewmodel(id, WEAPONS[id].accentHex, this.textures);
      rig.root.visible = false;
      this.viewmodelGroup.add(rig.root);
      this.viewmodels[id] = rig;
    }
    this.syncActiveViewmodel();
  }

  private setupShowcaseHero(): void {
    this.rebuildShowcaseHero();
  }

  private rebuildShowcaseHero(): void {
    if (this.showcaseRig) {
      this.scene.remove(this.showcaseRig.root);
    }
    if (this.showcaseFaceTexture) {
      this.showcaseFaceTexture.dispose();
      this.showcaseFaceTexture = null;
    }

    this.showcaseFaceTexture = createCustomFaceTexture(this.playerAppearance, 4);
    this.showcaseRig = buildFighterAvatar(
      'blue',
      this.showcaseFaceTexture,
      this.textures.contactShadow,
      'showcase_hero',
      this.textures,
      this.playerAppearance,
    );
    this.scene.add(this.showcaseRig.root);
    if (this.arena) {
      this.positionShowcaseHero();
    }
  }

  private positionShowcaseHero(): void {
    const platY =
      this.mapId === 'rooftop'
        ? 2.6
        : this.mapId === 'docks'
          ? 2.0
          : this.mapId === 'desert'
            ? 1.6
            : this.mapId === 'snow'
              ? 2.8
              : this.mapId === 'factory'
                ? 3.15
                : 2.2;
    this.showcaseRig.root.position.set(1.8, platY, 2.2);
    this.showcaseRig.root.rotation.y = -0.35;
    this.showcaseRig.root.visible = this.phase === 'title';
  }

  private clearFighters(): void {
    for (const f of this.fighters.values()) {
      this.scene.remove(f.rig.root);
      this.scene.remove(f.rig.sniperLaser);
      if (f.customFaceTexture) {
        f.customFaceTexture.dispose();
      }
    }
    this.fighters.clear();
  }

  private spawnFighterActor(params: {
    id: string;
    name: string;
    team: TeamId;
    slotIndex: number;
    isRemote: boolean;
    isBot?: boolean;
    faceIndex: number;
    appearance?: CharacterAppearance;
  }): FighterActor {
    const spawns = params.team === 'blue' ? this.arena.blueSpawns : this.arena.redSpawns;
    const spawn = spawns[params.slotIndex % spawns.length];
    const startYaw = params.team === 'blue' ? Math.PI : 0;

    const normalizedFace = Math.abs(params.faceIndex) % this.textures.faces.length;
    const resolvedAppearance = params.appearance
      ? sanitizeAppearance(params.appearance)
      : getPresetAppearanceByIndex(normalizedFace);
    const customFaceTexture = params.appearance
      ? createCustomFaceTexture(resolvedAppearance, 4)
      : undefined;
    const faceTex = customFaceTexture ?? this.textures.faces[normalizedFace];
    const rig = buildFighterAvatar(
      params.team,
      faceTex,
      this.textures.contactShadow,
      params.id,
      this.textures,
      resolvedAppearance,
    );
    rig.root.position.copy(spawn);
    rig.root.rotation.y = startYaw;
    this.scene.add(rig.root);
    this.scene.add(rig.sniperLaser);

    const actor: FighterActor = {
      id: params.id,
      name: params.name,
      team: params.team,
      slotIndex: params.slotIndex,
      faceIndex: normalizedFace,
      appearance: resolvedAppearance,
      customFaceTexture,
      isRemote: params.isRemote,
      isBot: Boolean(params.isBot),
      rig,
      pos: spawn.clone(),
      vel: new THREE.Vector3(),
      yaw: startYaw,
      hp: 100,
      maxHp: 100,
      alive: true,
      grounded: true,
      hitFlash: 0,
      walkPhase: Math.random() * 6,
      targetPos: spawn.clone(),
      targetYaw: startYaw,
      sliding: false,
      parrying: false,
      fireCooldown: 0.6 + Math.random() * 0.6,
      burstLeft: 4,
      burstPause: 0,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      strafeTimer: 1.0 + Math.random(),
      targetNode: this.pickCoverNode(spawn, false),
      nodeTimer: 1.8 + Math.random() * 1.6,
      sniperCharge: 0,
      sniperCooldown: 4.5 + Math.random() * 3.5,
      grenadeCooldown: 7.5 + Math.random() * 5.0,
      healsLeft: 1,
      healTimer: 0,
      telegraph: 'none',
      losTimer: 0,
      jumpCooldown: 1.5,
      shootKick: 0,
      muzzleFlashTimer: 0,
      hitFlinch: 0,
      prevY: spawn.y,
    };

    this.fighters.set(actor.id, actor);
    return actor;
  }

  public loadArena(mapId: MapId): void {
    this.mapId = mapId;
    const cfg = MAPS[mapId];

    if (this.arena) {
      this.scene.remove(this.arena.root);
    }
    this.clearDecals();
    this.arena = buildArena(mapId, this.textures);
    this.scene.add(this.arena.root);

    const skyMat = this.skyDome.material as THREE.MeshBasicMaterial;
    if (skyMat.map) skyMat.map.dispose();
    const sunHexStr = '#' + cfg.sunColor.toString(16).padStart(6, '0');
    skyMat.map = createSkyTexture(cfg.skyTop, cfg.skyHorizon, sunHexStr);
    skyMat.needsUpdate = true;

    this.scene.background = new THREE.Color(cfg.fogColor);
    this.scene.fog = new THREE.Fog(cfg.fogColor, cfg.fogNear, cfg.fogFar);
    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity * 0.72;
    this.sunLight.position.set(cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]);
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);

    if (this.bloomPass) {
      this.bloomPass.strength = mapId === 'factory' ? 0.3 : mapId === 'snow' ? 0.14 : 0.2;
    }

    if (this.ambientPoints) {
      const pMat = this.ambientPoints.material as THREE.PointsMaterial;
      if (mapId === 'snow') {
        pMat.color.setHex(0xffffff);
        pMat.size = 0.22;
        pMat.opacity = 0.78;
      } else if (mapId === 'factory') {
        pMat.color.setHex(0xfb923c);
        pMat.size = 0.16;
        pMat.opacity = 0.72;
      } else if (mapId === 'desert') {
        pMat.color.setHex(0xfde68a);
        pMat.size = 0.14;
        pMat.opacity = 0.45;
      } else {
        pMat.color.setHex(0xe0f2fe);
        pMat.size = 0.11;
        pMat.opacity = 0.36;
      }
    }

    // Place visible sun disc along directional sun vector
    _v1.set(cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]).normalize().multiplyScalar(225);
    this.sunGroup.position.copy(_v1);
    const sunHaloMat = (this.sunGroup.children[1] as THREE.Mesh)
      .material as THREE.MeshBasicMaterial;
    sunHaloMat.color.setHex(cfg.sunColor);

    this.positionShowcaseHero();
    this.emitHud();
  }

  // --- ECONOMY & SKIN HELPERS ---

  public setCredits(credits: number): void {
    this.credits = credits;
    this.emitHud();
  }

  public applySkin(skinId: SkinId): void {
    this.equippedSkin = skinId;
    const skin = WEAPON_SKINS[skinId];
    const allIds = Object.keys(this.viewmodels) as WeaponId[];
    for (const id of allIds) {
      const rig = this.viewmodels[id];
      if (!rig) continue;
      if (skinId === 'default') {
        rig.accentMaterial.color.setHex(rig.defaultAccentHex);
        rig.accentMaterial.metalness = 0.42;
        rig.accentMaterial.roughness = 0.18;
        rig.glowMaterial.color.setHex(rig.defaultAccentHex);
        rig.glowMaterial.emissive.setHex(rig.defaultAccentHex);
      } else {
        rig.accentMaterial.color.setHex(skin.accentHex);
        rig.accentMaterial.metalness = skin.metalness;
        rig.accentMaterial.roughness = skin.roughness;
        rig.glowMaterial.color.setHex(skin.accentHex);
        rig.glowMaterial.emissive.setHex(skin.accentHex);
      }
    }
    this.emitHud();
  }

  private syncTeamSleeveColor(): void {
    const outfitNum = OUTFIT_COLORS[this.playerAppearance.outfitColor]?.num ?? null;
    const sleeveHex =
      outfitNum !== null ? outfitNum : this.playerTeam === 'blue' ? 0x1d4ed8 : 0xb91c1c;
    const allIds = Object.keys(this.viewmodels) as WeaponId[];
    for (const id of allIds) {
      const rig = this.viewmodels[id];
      if (rig) rig.sleeveMaterial.color.setHex(sleeveHex);
    }
  }

  public playPurchaseSound(): void {
    this.sound.unlock();
    this.sound.playPurchase();
  }

  private awardCredits(amount: number, reason: string): void {
    if (amount <= 0) return;
    this.stats.creditsEarned += amount;
    this.credits += amount;
    this.coinToasts.push({
      id: this.nextToastId++,
      amount,
      reason,
      ttl: 2.3,
    });
    if (this.coinToasts.length > 4) this.coinToasts.shift();
    this.sound.playCoinEarned();
    this.callbacks.onRewardCredits(amount, reason);
  }

  private pushKillFeed(text: string): void {
    this.killFeed.unshift({ text, ttl: 4.2 });
    if (this.killFeed.length > 4) this.killFeed.pop();
  }

  // --- PUBLIC CONTROL API ---

  public setLoadout(loadout: Loadout): void {
    this.loadout = { ...loadout };
    this.resetAmmoForLoadout();
    this.syncActiveViewmodel();
    this.emitHud();
  }

  public setDifficulty(diff: DifficultyId): void {
    this.difficulty = diff;
    this.emitHud();
  }

  public setTeamSize(size: TeamSize): void {
    this.teamSize = size;
    this.emitHud();
  }

  public setPlayerName(name: string): void {
    const cleaned = name.trim().slice(0, 16);
    this.playerName = cleaned || 'SEN';
    this.emitHud();
  }

  public setPlayerAppearance(appearance: CharacterAppearance): void {
    this.playerAppearance = sanitizeAppearance(appearance);
    this.rebuildShowcaseHero();
    this.syncTeamSleeveColor();
    this.emitHud();
  }

  public setCharacterShowcaseFocus(focused: boolean): void {
    this.showcaseFocus = focused;
  }

  public setEquippedDance(danceId: VictoryDanceId): void {
    this.equippedDance = danceId;
    this.emitHud();
  }

  public setDancePreview(danceId: VictoryDanceId | null): void {
    if (danceId !== this.previewDance) {
      this.danceClock = 0;
      this.danceBurstAccum = 0;
    }
    this.previewDance = danceId;
    if (danceId === null && this.showcaseRig) {
      resetRigAfterDance(this.showcaseRig);
    }
  }

  private startVictoryDanceCelebration(): void {
    this.victoryDanceActive = true;
    this.danceClock = 0;
    this.danceBurstAccum = 0;
    this.viewmodelGroup.visible = false;

    if (this.playerAlive) {
      this.showcaseRig.root.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      this.victoryBaseYaw = this.yaw + Math.PI;
    } else {
      this.positionShowcaseHero();
      this.victoryBaseYaw = -0.35;
    }
    this.victoryStagePos.copy(this.showcaseRig.root.position);
    this.showcaseRig.root.rotation.y = this.victoryBaseYaw;
    this.showcaseRig.root.visible = true;

    const accent = VICTORY_DANCES[this.equippedDance].accentNum;
    this.spawnBurst(
      this.victoryStagePos.x,
      this.victoryStagePos.y + 1.5,
      this.victoryStagePos.z,
      accent,
      20,
      7.5,
    );
    this.spawnBurst(
      this.victoryStagePos.x,
      this.victoryStagePos.y + 1.8,
      this.victoryStagePos.z,
      0xfacc15,
      14,
      6.5,
    );
  }

  private stopVictoryDanceCelebration(): void {
    this.victoryDanceActive = false;
    if (this.showcaseRig) {
      resetRigAfterDance(this.showcaseRig);
      this.showcaseRig.root.visible = this.phase === 'title';
    }
  }

  public toggleMute(): boolean {
    const muted = this.sound.toggleMute();
    this.emitHud();
    return muted;
  }

  public startSoloMatch(playerName = 'SEN', teamSize: TeamSize = this.teamSize): void {
    this.sound.unlock();
    this.mode = 'solo';
    this.teamSize = teamSize;
    this.playerId = 'local_player';
    this.playerTeam = 'blue';
    this.playerName = playerName || 'SEN';
    this.playerFaceIndex = 0;
    this.scores = { blue: 0, red: 0 };
    this.roundNumber = 1;
    this.stats = this.emptyStats();
    this.killFeed = [];
    this.syncTeamSleeveColor();
    this.startSoloMapVote();
  }

  private pickVoteCandidates(): MapId[] {
    const pool = [...MAP_LIST];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 3);
  }

  private startSoloMapVote(): void {
    this.phase = 'mapVote';
    this.keys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.resetTouchInputs();
    this.isAds = false;
    this.viewmodelGroup.visible = false;
    this.stopVictoryDanceCelebration();
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

    const options = this.pickVoteCandidates();
    const votes: Partial<Record<MapId, number>> = {};
    for (const id of options) votes[id] = 0;

    const totalVoters = this.teamSize * 2;
    const botCount = Math.max(1, totalVoters - 1);
    this.soloBotVoteQueue = [];
    for (let i = 0; i < botCount; i++) {
      this.soloBotVoteQueue.push({
        delay: 0.7 + Math.random() * 2.8,
        mapId: options[Math.floor(Math.random() * options.length)],
      });
    }

    this.mapVoteResolveTimer = 0;
    this.mapVote = {
      active: true,
      options,
      votes,
      myVote: null,
      timeLeft: 7.5,
      winnerMapId: null,
      totalVoters,
    };
    this.emitHud();
  }

  public castPlayerMapVote(mapId: MapId): void {
    if (this.phase !== 'mapVote' || !this.mapVote.active || this.mapVote.winnerMapId) return;
    if (!this.mapVote.options.includes(mapId)) return;
    this.sound.unlock();
    this.sound.playVoteClick();

    if (this.mode === 'online') {
      this.mapVote = { ...this.mapVote, myVote: mapId };
      this.callbacks.onSendNet({ type: 'match:voteMap', mapId });
      this.emitHud();
      return;
    }

    const nextVotes = { ...this.mapVote.votes };
    if (this.mapVote.myVote && (nextVotes[this.mapVote.myVote] ?? 0) > 0) {
      nextVotes[this.mapVote.myVote] = (nextVotes[this.mapVote.myVote] ?? 1) - 1;
    }
    nextVotes[mapId] = (nextVotes[mapId] ?? 0) + 1;
    this.mapVote = {
      ...this.mapVote,
      votes: nextVotes,
      myVote: mapId,
    };
    this.emitHud();
  }

  public skipSoloMapVote(): void {
    if (this.mode !== 'solo' || this.phase !== 'mapVote' || this.mapVote.winnerMapId) return;
    // Apply any remaining bot votes immediately and tally winner
    const nextVotes = { ...this.mapVote.votes };
    for (const b of this.soloBotVoteQueue) {
      nextVotes[b.mapId] = (nextVotes[b.mapId] ?? 0) + 1;
    }
    this.soloBotVoteQueue = [];
    this.mapVote = { ...this.mapVote, votes: nextVotes };
    this.resolveSoloMapVote();
  }

  private resolveSoloMapVote(): void {
    if (this.mapVote.winnerMapId) return;
    let maxVotes = -1;
    let leaders: MapId[] = [];
    for (const id of this.mapVote.options) {
      const c = this.mapVote.votes[id] ?? 0;
      if (c > maxVotes) {
        maxVotes = c;
        leaders = [id];
      } else if (c === maxVotes) {
        leaders.push(id);
      }
    }
    let winner: MapId;
    if (this.mapVote.myVote && leaders.includes(this.mapVote.myVote)) {
      winner = this.mapVote.myVote;
    } else {
      winner = leaders[Math.floor(Math.random() * leaders.length)] || this.mapVote.options[0] || this.mapId;
    }

    this.mapVote = {
      ...this.mapVote,
      winnerMapId: winner,
      timeLeft: 0,
    };
    this.mapVoteResolveTimer = 1.45;
    this.sound.playVoteWin();
    if (winner !== this.mapId) {
      this.loadArena(winner);
    }
    this.emitHud();
  }

  // --- ONLINE MULTIPLAYER HOOKS (1v1 TO 5v5) ---

  public onOnlineMapVoteStart(
    pkt: MapVoteStartPacket,
    myPlayerId: string,
    myTeam: TeamId,
    playerName: string,
    teamSize: TeamSize,
  ): void {
    this.sound.unlock();
    this.mode = 'online';
    this.playerId = myPlayerId;
    this.playerTeam = myTeam;
    this.teamSize = teamSize;
    this.playerName = playerName || 'SEN';
    this.roundNumber = pkt.roundNumber;
    this.scores = { blue: pkt.scores.blue, red: pkt.scores.red };
    this.phase = 'mapVote';
    this.keys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.resetTouchInputs();
    this.isAds = false;
    this.viewmodelGroup.visible = false;
    this.stopVictoryDanceCelebration();
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.mapVote = {
      active: true,
      options: pkt.options,
      votes: { ...pkt.votes },
      myVote: null,
      timeLeft: pkt.durationSec,
      winnerMapId: null,
      totalVoters: pkt.totalVoters,
    };
    this.emitHud();
  }

  public onOnlineMapVoteUpdate(pkt: MapVoteUpdatePacket): void {
    if (this.mode !== 'online' || this.phase !== 'mapVote') return;
    this.mapVote = {
      ...this.mapVote,
      votes: { ...pkt.votes },
      timeLeft: pkt.timeLeft,
      totalVoters: pkt.totalVoters,
    };
    this.emitHud();
  }

  public onOnlineMapVoteResult(pkt: MapVoteResultPacket): void {
    if (this.mode !== 'online') return;
    this.mapVote = {
      ...this.mapVote,
      votes: { ...pkt.votes },
      winnerMapId: pkt.winnerMapId,
      timeLeft: 0,
    };
    this.sound.playVoteWin();
    if (pkt.winnerMapId !== this.mapId) {
      this.loadArena(pkt.winnerMapId);
    }
    this.emitHud();
  }

  public setOnlineHost(isHost: boolean): void {
    this.isOnlineHost = isHost;
    if (this.mode !== 'online') return;
    for (const f of this.fighters.values()) {
      if (f.isBot) {
        f.isRemote = !isHost;
      }
    }
  }

  public onOnlineRoundStart(
    pkt: RoundStartPacket,
    myPlayerId: string,
    myTeam: TeamId,
    playerName: string,
    isHost = false,
  ): void {
    this.sound.unlock();
    this.mode = 'online';
    this.playerId = myPlayerId;
    this.playerTeam = myTeam;
    this.teamSize = pkt.teamSize;
    this.playerName = playerName || 'SEN';
    this.isOnlineHost = pkt.hostId ? pkt.hostId === myPlayerId : isHost;
    this.botSyncAccum = 0;
    this.syncTeamSleeveColor();

    if (pkt.mapId !== this.mapId) {
      this.loadArena(pkt.mapId);
    }
    if (pkt.roundNumber === 1) {
      this.stats = this.emptyStats();
      this.killFeed = [];
    }

    this.roundNumber = pkt.roundNumber;
    this.scores = { blue: pkt.scores.blue, red: pkt.scores.red };

    this.resetCommonRoundState();
    this.clearFighters();

    const meSummary = pkt.players.find((p) => p.id === myPlayerId);
    const mySlotIndex = meSummary?.slotIndex ?? 0;
    this.playerFaceIndex =
      (mySlotIndex + (this.playerTeam === 'red' ? 1 : 0)) % this.textures.faces.length;
    const mySpawns = this.playerTeam === 'blue' ? this.arena.blueSpawns : this.arena.redSpawns;
    this.playerPos.copy(mySpawns[mySlotIndex % mySpawns.length]);
    this.yaw = this.playerTeam === 'blue' ? 0 : Math.PI;

    for (const p of pkt.players) {
      if (p.id === myPlayerId) continue;
      const isBot = Boolean(p.isBot);
      this.spawnFighterActor({
        id: p.id,
        name: p.name,
        team: p.team,
        slotIndex: p.slotIndex,
        isRemote: !(isBot && this.isOnlineHost),
        isBot,
        faceIndex: (p.slotIndex + (p.team === 'red' ? 1 : 0)) % this.textures.faces.length,
        appearance: p.appearance,
      });
    }

    this.updateCameraTransform(0.016);
    this.emitHud();
    this.requestPointerLockSafe();
  }

  public onOnlineMatchGo(roundTimer: number): void {
    if (this.mode !== 'online') return;
    this.phase = 'playing';
    this.roundTimer = roundTimer;
    this.sound.playCountdownTick(true);
    this.emitHud();
  }

  public onOnlineMatchTimer(roundTimer: number): void {
    if (this.mode !== 'online') return;
    this.roundTimer = roundTimer;
  }

  public onOnlinePeerState(pkt: PeerStatePacket): void {
    if (this.mode !== 'online') return;
    const f = this.fighters.get(pkt.id);
    if (!f) return;
    f.targetPos.set(pkt.x, pkt.y, pkt.z);
    f.targetYaw = pkt.yaw + Math.PI;
    f.sliding = pkt.sliding;
    f.parrying = pkt.parrying;
    f.rig.shieldAura.visible = pkt.parrying && f.alive;
  }

  public onOnlinePeerShoot(pkt: PeerShootPacket): void {
    if (this.mode !== 'online') return;
    const shooter = this.fighters.get(pkt.id);
    if (shooter && shooter.alive) {
      const heavy = pkt.weaponId === 'sniper' || pkt.weaponId === 'shotgun';
      shooter.shootKick = heavy ? 1.0 : 0.72;
      shooter.muzzleFlashTimer = 0.058;
      shooter.rig.gunMuzzleFlash.visible = true;
      shooter.rig.gunMuzzleFlash.rotation.z = Math.random() * Math.PI * 2;
      shooter.rig.gunMuzzleFlash.scale.setScalar(heavy ? 1.8 : 1.25);
    }
    const from = new THREE.Vector3(pkt.from[0], pkt.from[1], pkt.from[2]);
    const to = new THREE.Vector3(pkt.to[0], pkt.to[1], pkt.to[2]);
    const dist = from.distanceTo(this.camera.position);
    const vol = THREE.MathUtils.clamp(1.08 - dist / 52, 0.2, 0.92);
    this.sound.playShoot((pkt.weaponId as WeaponId) || 'ar', vol);
    this.spawnTracer(from, to, pkt.colorHex || 0xf97316);
    this.spawnBurst(to.x, to.y, to.z, 0xfef08a, 4, 5);
  }

  public onOnlinePeerGrenade(pkt: PeerGrenadePacket): void {
    if (this.mode !== 'online') return;
    const shooter = this.fighters.get(pkt.id);
    this.spawnGrenadeObject(
      new THREE.Vector3(pkt.pos[0], pkt.pos[1], pkt.pos[2]),
      new THREE.Vector3(pkt.vel[0], pkt.vel[1], pkt.vel[2]),
      pkt.team,
      false,
      shooter?.name || 'Oyuncu',
      pkt.kind === 'flash' ? 'flash' : 'frag',
    );
  }

  public onOnlineCombatDamage(pkt: CombatDamagePacket): void {
    if (this.mode !== 'online') return;

    const attackerName =
      pkt.attackerId === this.playerId
        ? this.playerName
        : this.fighters.get(pkt.attackerId)?.name || 'Oyuncu';
    const targetFighter = this.fighters.get(pkt.targetId);
    const targetName =
      pkt.targetId === this.playerId ? this.playerName : targetFighter?.name || 'Oyuncu';

    if (pkt.targetId === this.playerId) {
      this.playerHp = pkt.targetHp;
      this.playerAlive = pkt.targetAlive;
      this.damageFlash = Math.min(1, this.damageFlash + 0.68);
      this.cameraShake = Math.max(this.cameraShake, 0.34);
      this.sound.playHurt();

      const attacker = this.fighters.get(pkt.attackerId);
      if (attacker) {
        const dx = attacker.pos.x - this.playerPos.x;
        const dz = attacker.pos.z - this.playerPos.z;
        this.damageAngle = Math.atan2(dx, -dz) + this.yaw;
      }

      if (!this.playerAlive) {
        this.isAds = false;
        this.viewmodelGroup.visible = false;
        this.pushKillFeed(`${attackerName} [${pkt.weaponName}] ${this.playerName}`);
      }
    } else if (targetFighter) {
      targetFighter.hp = pkt.targetHp;
      targetFighter.alive = pkt.targetAlive;
      targetFighter.hitFlash = 0.14;
      targetFighter.hitFlinch = pkt.headshot ? 1.0 : 0.65;

      if (pkt.attackerId === this.playerId) {
        this.stats.totalDamage += pkt.damage;
        const killed = !pkt.targetAlive;
        this.hitmarker = { active: true, headshot: pkt.headshot, kill: killed, age: 0 };
        this.sound.playHitmarker(pkt.headshot, killed);

        if (pkt.headshot) {
          this.awardCredits(REWARDS.headshot, 'Kafa Vuruşu');
        }
        if (killed) {
          this.stats.kills++;
          this.awardCredits(20, 'Eleme Bonusu');
        }
        if (pkt.headshot || killed) {
          this.hitstopTimer = killed ? 0.06 : 0.03;
        }

        _v4
          .copy(targetFighter.pos)
          .add(new THREE.Vector3(0, pkt.headshot ? 1.95 : 1.25, 0))
          .project(this.camera);
        const sx = ((_v4.x + 1) / 2) * 100;
        const sy = ((-_v4.y + 1) / 2) * 100;
        this.spawnPopup(pkt.damage, pkt.headshot, sx, sy);
      }

      if (!pkt.targetAlive) {
        targetFighter.rig.root.visible = false;
        targetFighter.rig.sniperLaser.visible = false;
        targetFighter.rig.shieldAura.visible = false;
        this.spawnBurst(targetFighter.pos.x, targetFighter.pos.y + 1.2, targetFighter.pos.z, 0xef4444, 22, 11);
        this.spawnBurst(targetFighter.pos.x, targetFighter.pos.y + 1.4, targetFighter.pos.z, 0xfbbf24, 12, 9);
        this.pushKillFeed(
          `${attackerName} [${pkt.weaponName}${pkt.headshot ? ' · KAFA' : ''}] ${targetName}`,
        );
      }
    }

    this.emitHud();
  }

  public onOnlineCombatParry(pkt: CombatParryPacket): void {
    if (this.mode !== 'online') return;
    this.sound.playParry();

    const parrierName =
      pkt.parrierId === this.playerId
        ? this.playerName
        : this.fighters.get(pkt.parrierId)?.name || 'Oyuncu';
    const attacker = this.fighters.get(pkt.attackerId);

    if (pkt.attackerId === this.playerId) {
      this.playerHp = pkt.attackerHp;
      this.playerAlive = pkt.attackerAlive;
      this.damageFlash = 0.72;
      this.cameraShake = 0.35;
      this.pushKillFeed(`${parrierName} [KATANA PARRY] -${pkt.reflectDmg}`);
    } else if (attacker) {
      attacker.hp = pkt.attackerHp;
      attacker.alive = pkt.attackerAlive;
      if (!attacker.alive) {
        attacker.rig.root.visible = false;
        this.spawnBurst(attacker.pos.x, attacker.pos.y + 1.2, attacker.pos.z, 0xfef08a, 20, 10);
      }
    }

    if (pkt.parrierId === this.playerId) {
      this.parryTimer = 0;
      this.parryFlash = 1.0;
      this.stats.parries++;
      this.hitstopTimer = 0.055;
      this.awardCredits(REWARDS.parry, 'Katana Parry');
      this.pushKillFeed(`KATANA PARRY! (-${pkt.reflectDmg})`);
    }
    this.emitHud();
  }

  public onOnlineCombatHeal(pkt: CombatHealPacket): void {
    if (this.mode !== 'online') return;
    if (pkt.id === this.playerId) {
      this.playerHp = pkt.hp;
      this.healFlash = 0.9;
      this.sound.playHeal();
      this.spawnPopup(pkt.amount, false, 50, 58, true);
    } else {
      const f = this.fighters.get(pkt.id);
      if (f) {
        f.hp = pkt.hp;
        this.spawnBurst(f.pos.x, f.pos.y + 1.2, f.pos.z, 0x10b981, 10, 6);
      }
    }
    this.emitHud();
  }

  public onOnlinePlayerLeft(pkt: PlayerLeftPacket): void {
    const f = this.fighters.get(pkt.id);
    if (f) {
      this.scene.remove(f.rig.root);
      this.scene.remove(f.rig.sniperLaser);
      this.fighters.delete(pkt.id);
    }
    if (pkt.newHostId) {
      this.setOnlineHost(pkt.newHostId === this.playerId);
    }
    this.pushKillFeed(pkt.message);
    if (pkt.returnedToLobby) {
      this.returnToTitle();
    } else {
      this.emitHud();
    }
  }

  public onOnlineRoundEnd(pkt: RoundEndPacket): void {
    if (this.mode !== 'online') return;
    this.scores = { blue: pkt.scores.blue, red: pkt.scores.red };

    const winner: 'player' | 'enemy' | 'draw' =
      pkt.winnerTeam === null
        ? 'draw'
        : pkt.winnerTeam === this.playerTeam
          ? 'player'
          : 'enemy';

    if (winner === 'player') {
      this.stats.currentStreak++;
      this.stats.bestStreak = Math.max(this.stats.bestStreak, this.stats.currentStreak);
      this.sound.playRoundResult(true);
      this.awardCredits(REWARDS.roundWinOnline, 'Online Raund Zaferi');
    } else if (winner === 'enemy') {
      this.stats.currentStreak = 0;
      this.sound.playRoundResult(false);
      this.awardCredits(REWARDS.roundLoss, 'Raund Ödülü');
    }

    if (pkt.matchOver && winner === 'player') {
      this.awardCredits(REWARDS.matchWinOnline, 'Online Maç Zaferi!');
    }

    this.roundBanner = { winner, reason: pkt.reason };
    this.phase = pkt.matchOver ? 'matchEnd' : 'roundEnd';
    if (winner === 'player') {
      this.startVictoryDanceCelebration();
    } else {
      this.stopVictoryDanceCelebration();
    }
    if (pkt.matchOver && document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.emitHud();
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.requestPointerLockSafe();
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.keys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.resetTouchInputs();
    this.isAds = false;
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.emitHud();
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.mode = 'solo';
    this.keys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.resetTouchInputs();
    this.isAds = false;
    this.clearGrenades();
    this.clearFighters();
    this.clearDecals();
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.viewmodelGroup.visible = false;
    this.stopVictoryDanceCelebration();
    this.positionShowcaseHero();
    this.emitHud();
  }

  public setTouchMode(enabled: boolean): void {
    this.touchMode = enabled;
    if (!enabled) {
      this.resetTouchInputs();
    } else if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
    if (Math.abs(x) > 0.05 || Math.abs(y) > 0.05) {
      this.sound.unlock();
    }
  }

  public addTouchLookDelta(dx: number, dy: number): void {
    if ((this.phase !== 'playing' && this.phase !== 'countdown') || !this.playerAlive) return;
    this.sound.unlock();
    const sens = this.isAds ? 0.0024 : 0.0048;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - dy * sens,
      -Math.PI / 2 + 0.08,
      Math.PI / 2 - 0.08,
    );
    const swayScale = this.isAds ? 0.00025 : 0.00085;
    this.swayX = THREE.MathUtils.clamp(this.swayX - dx * swayScale, -0.042, 0.042);
    this.swayY = THREE.MathUtils.clamp(this.swayY + dy * swayScale, -0.032, 0.032);
  }

  public setTouchFire(pressed: boolean): void {
    if (pressed) {
      this.sound.unlock();
      if (!this.touchFireDown) {
        this.touchFireJustPressed = true;
      }
    }
    this.touchFireDown = pressed;
  }

  public triggerTouchSecondary(): void {
    if (this.phase !== 'playing' || !this.playerAlive) return;
    this.sound.unlock();
    const weapon = this.getActiveWeapon();
    if (weapon.rightClickAction === 'ads' || weapon.rightClickAction === 'scope') {
      if (!this.isReloading) {
        this.touchAdsToggled = !this.touchAdsToggled;
        this.emitHud();
      }
    } else if (weapon.rightClickAction === 'parry' || weapon.rightClickAction === 'dash') {
      this.touchAltJustPressed = true;
    }
  }

  public triggerTouchJump(): void {
    if (this.phase !== 'playing' || !this.playerAlive) return;
    this.sound.unlock();
    this.jumpBufferTimer = 0.14;
  }

  public triggerTouchSlide(): void {
    if (this.phase !== 'playing' || !this.playerAlive) return;
    this.sound.unlock();
    this.tryStartSlide(true);
  }

  public triggerTouchReload(): void {
    if (this.phase !== 'playing' || !this.playerAlive) return;
    this.sound.unlock();
    this.tryStartReload();
  }

  private resetTouchInputs(): void {
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchFireDown = false;
    this.touchFireJustPressed = false;
    this.touchAltJustPressed = false;
    this.touchAdsToggled = false;
  }

  private clearJustPressed(): void {
    this.mouseJustPressedLeft = false;
    this.mouseJustPressedRight = false;
    this.touchFireJustPressed = false;
    this.touchAltJustPressed = false;
  }

  public requestPointerLockSafe(): void {
    if (this.touchMode) return;
    try {
      const el = this.renderer.domElement;
      if (el.requestPointerLock) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Fallback drag/arrow look stays available
    }
  }

  public selectSlot(slot: WeaponSlot): void {
    if ((this.phase !== 'playing' && this.phase !== 'countdown') || !this.playerAlive) return;
    if (this.activeSlot === slot) return;
    this.activeSlot = slot;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.isAds = false;
    this.touchAdsToggled = false;
    this.parryTimer = 0;
    this.meleeSwingTimer = 0;
    this.actionAnimTimer = 0;
    this.actionWeaponId = null;
    this.boltKick = 0;
    this.hammerKick = 0;
    this.recoilZ = 0;
    this.recoilZVel = 0;
    this.recoilPitch = 0;
    this.recoilPitchVel = 0;
    this.recoilRoll = 0;
    this.recoilRollVel = 0;
    this.recoilYaw = 0;
    this.recoilYawVel = 0;
    this.burstQueue = 0;
    this.burstStepTimer = 0;
    this.leftPistolKick = 0;
    this.rightPistolKick = 0;
    this.equipAnim = 1.0;
    this.fireCooldown = Math.max(this.fireCooldown, 0.16);
    this.syncActiveViewmodel();
    this.sound.playWeaponSwitch();
    this.emitHud();
  }

  private resetAmmoForLoadout(): void {
    for (let s = 0; s < 4; s++) {
      const def = getWeaponForSlot(this.loadout, s as WeaponSlot);
      this.ammo[s] = def.magSize;
      this.maxAmmo[s] = def.magSize;
    }
  }

  private syncActiveViewmodel(): void {
    const allIds = Object.keys(this.viewmodels) as WeaponId[];
    for (const id of allIds) {
      const rig = this.viewmodels[id];
      if (rig) rig.root.visible = false;
    }
    const weapon = this.getActiveWeapon();
    const active = this.viewmodels[weapon.id] || null;
    this.activeViewmodel = active;
    if (active) {
      active.root.visible = true;
      active.root.position.copy(active.basePos);
    }
  }

  private getActiveWeapon(): WeaponDef {
    return getWeaponForSlot(this.loadout, this.activeSlot);
  }

  private resetCommonRoundState(): void {
    this.phase = 'countdown';
    this.countdownTimer = 2.6;
    this.countdownLastInt = 3;
    this.roundTimer = ROUND_TIME_LIMIT;
    this.roundBanner = { winner: null, reason: '' };
    this.clearGrenades();
    this.clearDecals();
    this.popups = [];
    this.resetTouchInputs();
    this.stopVictoryDanceCelebration();

    this.playerVel.set(0, 0, 0);
    this.pitch = 0;
    this.playerHp = this.playerMaxHp;
    this.playerAlive = true;
    this.spectatingName = '';
    this.grounded = true;
    this.wasGrounded = true;
    this.walkIntensity = 0;
    this.landingDip = 0;
    this.landingDipVel = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.strafeInput = 0;
    this.isSliding = false;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.currentEyeHeight = EYE_STAND;
    this.activeSlot = 0;
    this.resetAmmoForLoadout();
    this.syncActiveViewmodel();
    this.viewmodelGroup.visible = true;
    this.isReloading = false;
    this.isAds = false;
    this.fireCooldown = 0;
    this.recoilOffset = 0;
    this.recoilZ = 0;
    this.recoilZVel = 0;
    this.recoilPitch = 0;
    this.recoilPitchVel = 0;
    this.recoilRoll = 0;
    this.recoilRollVel = 0;
    this.recoilYaw = 0;
    this.recoilYawVel = 0;
    this.boltKick = 0;
    this.actionAnimTimer = 0;
    this.actionWeaponId = null;
    this.hammerKick = 0;
    this.equipAnim = 0.7;
    this.parryTimer = 0;
    this.parryCooldown = 0;
    this.dashCooldown = 0;
    this.damageFlash = 0;
    this.healFlash = 0;
    this.parryFlash = 0;
    this.blindFlash = 0;
    this.burstQueue = 0;
    this.burstStepTimer = 0;
    this.barrelSpinVel = 0;
    this.leftPistolKick = 0;
    this.rightPistolKick = 0;
    this.mapVote = {
      active: false,
      options: [],
      votes: {},
      myVote: null,
      timeLeft: 0,
      winnerMapId: null,
      totalVoters: 0,
    };
  }

  private startSoloRoundInternal(): void {
    this.resetCommonRoundState();
    this.clearFighters();

    this.playerPos.copy(this.arena.blueSpawns[0]);
    this.yaw = 0;

    // Spawn Blue AI Teammates (for 2v2..5v5)
    for (let i = 1; i < this.teamSize; i++) {
      this.spawnFighterActor({
        id: `blue_bot_${i}`,
        name: BLUE_BOT_NAMES[(i - 1) % BLUE_BOT_NAMES.length],
        team: 'blue',
        slotIndex: i,
        isRemote: false,
        faceIndex: i,
      });
    }

    // Spawn Red AI Enemies (1..5)
    for (let i = 0; i < this.teamSize; i++) {
      this.spawnFighterActor({
        id: `red_bot_${i}`,
        name: RED_BOT_NAMES[i % RED_BOT_NAMES.length],
        team: 'red',
        slotIndex: i,
        isRemote: false,
        faceIndex: i + 1,
      });
    }

    this.updateCameraTransform(0.016);
    this.emitHud();
  }

  private countTeamStatus(): {
    blueAlive: number;
    blueTotal: number;
    redAlive: number;
    redTotal: number;
  } {
    let blueAlive = this.playerTeam === 'blue' && this.playerAlive ? 1 : 0;
    let blueTotal = this.playerTeam === 'blue' ? 1 : 0;
    let redAlive = this.playerTeam === 'red' && this.playerAlive ? 1 : 0;
    let redTotal = this.playerTeam === 'red' ? 1 : 0;

    for (const f of this.fighters.values()) {
      if (f.team === 'blue') {
        blueTotal++;
        if (f.alive) blueAlive++;
      } else {
        redTotal++;
        if (f.alive) redAlive++;
      }
    }
    return { blueAlive, blueTotal, redAlive, redTotal };
  }

  private checkSoloRoundVictory(): void {
    if (this.phase !== 'playing' || this.mode !== 'solo') return;
    const { blueAlive, redAlive } = this.countTeamStatus();
    if (redAlive <= 0) {
      this.endSoloRound('player', this.teamSize > 1 ? 'Mavi Takım Rakip Ekibi Eledi!' : 'Rakip Elendi!');
    } else if (blueAlive <= 0) {
      this.endSoloRound('enemy', this.teamSize > 1 ? 'Kırmızı Takım Raundu Aldı' : 'Elendin');
    }
  }

  private endSoloRound(winner: 'player' | 'enemy' | 'draw', reason: string): void {
    if (this.phase !== 'playing' || this.mode !== 'solo') return;
    for (const f of this.fighters.values()) {
      f.rig.sniperLaser.visible = false;
      f.rig.shieldAura.visible = false;
      f.telegraph = 'none';
    }

    if (winner === 'player') {
      this.scores.blue++;
      this.stats.currentStreak++;
      this.stats.bestStreak = Math.max(this.stats.bestStreak, this.stats.currentStreak);
      this.sound.playRoundResult(true);
      this.awardCredits(REWARDS.roundWinSolo, 'Raund Zaferi');
    } else if (winner === 'enemy') {
      this.scores.red++;
      this.stats.currentStreak = 0;
      this.sound.playRoundResult(false);
      this.awardCredits(REWARDS.roundLoss, 'Raund Ödülü');
    }

    this.roundBanner = { winner, reason };

    if (this.scores.blue >= ROUNDS_TO_WIN || this.scores.red >= ROUNDS_TO_WIN) {
      if (this.scores.blue >= ROUNDS_TO_WIN) {
        this.awardCredits(REWARDS.matchWinSolo, 'Maç Zaferi Bonusu!');
      }
      this.phase = 'matchEnd';
      if (winner === 'player') {
        this.startVictoryDanceCelebration();
      } else {
        this.stopVictoryDanceCelebration();
      }
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
      this.emitHud();
      return;
    }

    this.phase = 'roundEnd';
    this.roundEndTimer = winner === 'player' ? 3.2 : 2.7;
    if (winner === 'player') {
      this.startVictoryDanceCelebration();
    } else {
      this.stopVictoryDanceCelebration();
    }
    this.emitHud();
  }

  // --- EVENT BINDING ---

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.code === 'Escape') {
      if (this.phase === 'playing') {
        this.pauseGame();
      } else if (this.phase === 'paused') {
        this.resumeGame();
      }
      return;
    }

    if (e.code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }

    if (this.phase !== 'playing' && this.phase !== 'countdown') return;

    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }

    if (!this.keys.has(e.code)) {
      if (e.code === 'Space') {
        this.jumpBufferTimer = 0.14;
      } else if (e.code === 'Digit1') {
        this.selectSlot(0);
      } else if (e.code === 'Digit2') {
        this.selectSlot(1);
      } else if (e.code === 'Digit3') {
        this.selectSlot(2);
      } else if (e.code === 'Digit4') {
        this.selectSlot(3);
      } else if (e.code === 'KeyR') {
        this.tryStartReload();
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyC') {
        this.tryStartSlide();
      } else if (e.code === 'KeyQ') {
        this.selectSlot(this.activeSlot === 0 ? 1 : 0);
      }
    }

    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing' && this.phase !== 'countdown') return;
    if (this.pointerLocked) {
      const sens =
        this.isAds && this.getActiveWeapon().rightClickAction === 'scope' ? 0.0011 : 0.0022;
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - e.movementY * sens,
        -Math.PI / 2 + 0.08,
        Math.PI / 2 - 0.08,
      );
      const swayScale = this.isAds ? 0.00018 : 0.00062;
      this.swayX = THREE.MathUtils.clamp(this.swayX - e.movementX * swayScale, -0.042, 0.042);
      this.swayY = THREE.MathUtils.clamp(this.swayY + e.movementY * swayScale, -0.032, 0.032);
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.yaw -= dx * 0.0038;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - dy * 0.0038,
        -Math.PI / 2 + 0.08,
        Math.PI / 2 - 0.08,
      );
      const swayScale = this.isAds ? 0.00025 : 0.00085;
      this.swayX = THREE.MathUtils.clamp(this.swayX - dx * swayScale, -0.042, 0.042);
      this.swayY = THREE.MathUtils.clamp(this.swayY + dy * swayScale, -0.032, 0.032);
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing' && this.phase !== 'countdown') return;
    if (e.target !== this.renderer.domElement) return;
    this.sound.unlock();

    if (!this.pointerLocked) {
      this.requestPointerLockSafe();
      this.draggingLook = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    }

    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.mouseJustPressedLeft = true;
    } else if (e.button === 2) {
      this.mouseDownRight = true;
      this.mouseJustPressedRight = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    this.draggingLook = false;
    if (e.button === 0) this.mouseDownLeft = false;
    if (e.button === 2) this.mouseDownRight = false;
  };

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing' && this.phase !== 'countdown') return;
    const delta = e.deltaY > 0 ? 1 : -1;
    const next = ((this.activeSlot + delta + 4) % 4) as WeaponSlot;
    this.selectSlot(next);
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked && this.phase === 'playing') {
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
    }
    this.emitHud();
  };

  private onWindowBlur = () => {
    this.keys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.draggingLook = false;
    this.resetTouchInputs();
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  };

  private onWebGlContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onWebGlContextLost);
  }

  // --- MAIN RENDER & SIMULATION LOOP ---

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateArenaAnimations(dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
    } else {
      this.stepSimulation(dt);
    }

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.032) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  private updateArenaAnimations(dt: number): void {
    const t = performance.now() * 0.003;
    for (const pad of this.arena.jumpPads) {
      pad.ringMesh.position.y = pad.y + 0.36 + Math.sin(t + pad.x) * 0.12;
      pad.ringMesh.rotation.z += dt * 1.6;
    }

    // Gentle sunlit ocean ripple scroll
    if (this.arena.waterTexture) {
      this.arena.waterTexture.offset.x = (this.arena.waterTexture.offset.x + dt * 0.04) % 1;
      this.arena.waterTexture.offset.y = (this.arena.waterTexture.offset.y + dt * 0.025) % 1;
    }

    // Slow atmospheric cloud drift
    if (this.arena.cloudGroup) {
      this.arena.cloudGroup.rotation.y += dt * 0.008;
    }

    // Volumetric ambient motes (falling snow / rising factory sparks / sunlit dust)
    if (this.ambientPoints) {
      const posAttr = this.ambientPoints.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const vels = this.ambientVelocities;
      const isSnow = this.mapId === 'snow';
      const isFactory = this.mapId === 'factory';
      const isDesert = this.mapId === 'desert';
      for (let i = 0; i < arr.length; i += 3) {
        const vx = isDesert ? vels[i] * 2.6 + 1.4 : vels[i];
        const vy = isSnow ? -2.4 : isFactory ? 1.55 : vels[i + 1];
        arr[i] += vx * dt;
        arr[i + 1] += vy * dt;
        arr[i + 2] += vels[i + 2] * dt;

        if (arr[i] > 31) arr[i] = -31;
        else if (arr[i] < -31) arr[i] = 31;
        if (arr[i + 2] > 31) arr[i + 2] = -31;
        else if (arr[i + 2] < -31) arr[i + 2] = 31;
        if (arr[i + 1] < 0.2) arr[i + 1] = 14.5;
        else if (arr[i + 1] > 15) arr[i + 1] = 0.4;
      }
      posAttr.needsUpdate = true;
    }
  }

  private stepSimulation(dt: number): void {
    this.animClock += dt;
    this.updateTracers(dt);
    this.updateParticles(dt);
    this.updateShockwave(dt);
    this.updatePopups(dt);

    for (let i = this.coinToasts.length - 1; i >= 0; i--) {
      this.coinToasts[i].ttl -= dt;
      if (this.coinToasts[i].ttl <= 0) this.coinToasts.splice(i, 1);
    }
    for (let i = this.killFeed.length - 1; i >= 0; i--) {
      this.killFeed[i].ttl -= dt;
      if (this.killFeed[i].ttl <= 0) this.killFeed.splice(i, 1);
    }

    if (this.phase === 'title') {
      // Hero Showcase Camera: smoothly zooms to full-body dance preview or close-up Karakter framing
      this.titleClock += dt;
      const isDancing = this.previewDance !== null;
      const targetBlend = this.showcaseFocus || isDancing ? 1 : 0;
      this.showcaseBlend += (targetBlend - this.showcaseBlend) * Math.min(1, dt * 6);
      const b = this.showcaseBlend;

      const hero = this.showcaseRig.root.position;
      const swayX = Math.sin(this.titleClock * 0.45) * 0.85 * (1 - b * 0.72);
      const swayY = Math.cos(this.titleClock * 0.6) * 0.14 * (1 - b * 0.65);

      const focusCamX = isDancing ? hero.x - 1.2 : hero.x - 1.05;
      const focusCamY = isDancing ? hero.y + 1.38 : hero.y + 1.48;
      const focusCamZ = isDancing ? hero.z + 2.95 : hero.z + 2.38;

      const camX = THREE.MathUtils.lerp(hero.x - 1.35 + swayX * 0.4, focusCamX, b);
      const camY = THREE.MathUtils.lerp(hero.y + 1.85 + swayY, focusCamY, b);
      const camZ = THREE.MathUtils.lerp(hero.z + 3.6, focusCamZ, b);
      this.camera.position.set(camX, camY, camZ);

      const focusLookX = isDancing ? hero.x - 0.78 : hero.x - 0.68;
      const focusLookY = isDancing ? hero.y + 1.08 : hero.y + 1.32;
      const lookX = THREE.MathUtils.lerp(hero.x - 1.05, focusLookX, b);
      const lookY = THREE.MathUtils.lerp(hero.y + 1.45, focusLookY, b);
      const lookZ = THREE.MathUtils.lerp(hero.z - 0.5, hero.z, b);
      this.camera.lookAt(lookX, lookY, lookZ);

      if (this.previewDance !== null) {
        this.danceClock += dt;
        applyVictoryDancePose(this.showcaseRig, this.previewDance, this.danceClock, -0.24);
        this.danceBurstAccum += dt;
        if (this.danceBurstAccum >= 0.9) {
          this.danceBurstAccum = 0;
          const accent = VICTORY_DANCES[this.previewDance].accentNum;
          this.spawnBurst(hero.x, hero.y + 1.35, hero.z, accent, 8, 4.5);
        }
      } else {
        // Subtle combat-ready stance & attentive head-turn so character looks alive
        this.showcaseRig.gunGroup.visible = true;
        this.showcaseRig.bodyRoot.position.set(0, Math.sin(this.titleClock * 2.2) * 0.022, 0);
        this.showcaseRig.bodyRoot.rotation.set(0, 0, 0);
        this.showcaseRig.torsoGroup.rotation.set(
          Math.sin(this.titleClock * 2.2) * 0.025,
          Math.sin(this.titleClock * 0.7) * 0.06,
          0,
        );
        this.showcaseRig.leftArm.rotation.set(-0.72, 0, -0.22);
        this.showcaseRig.rightArm.rotation.set(-1.25, 0, 0);
        this.showcaseRig.leftLeg.rotation.set(-0.06, 0, 0);
        this.showcaseRig.leftKnee.rotation.set(0.1, 0, 0);
        this.showcaseRig.rightLeg.rotation.set(0.08, 0, 0);
        this.showcaseRig.rightKnee.rotation.set(0.08, 0, 0);
        this.showcaseRig.headGroup.rotation.set(
          Math.sin(this.titleClock * 1.3) * 0.04,
          Math.sin(this.titleClock * 0.9) * (0.18 - b * 0.06),
          0,
        );
        const idleRotY = -0.32 + Math.sin(this.titleClock * 0.35) * 0.08;
        const inspectRotY = -0.22 + Math.sin(this.titleClock * 0.75) * 0.52;
        this.showcaseRig.root.rotation.y = THREE.MathUtils.lerp(idleRotY, inspectRotY, b);
      }

      this.viewmodelGroup.visible = false;
      this.clearJustPressed();
      return;
    }

    if (this.phase === 'mapVote') {
      // Orbit smoothly over the current arena while players vote for the next map
      this.titleClock += dt;
      this.camera.position.set(
        Math.sin(this.titleClock * 0.25) * 20,
        13.5,
        Math.cos(this.titleClock * 0.25) * 20,
      );
      this.camera.lookAt(0, 2.2, 0);
      this.viewmodelGroup.visible = false;

      if (this.mode === 'solo' && this.mapVote.active) {
        if (this.mapVote.winnerMapId) {
          this.mapVoteResolveTimer -= dt;
          if (this.mapVoteResolveTimer <= 0) {
            this.startSoloRoundInternal();
            this.requestPointerLockSafe();
          }
        } else {
          // Process simulated bot votes
          let changed = false;
          for (let i = this.soloBotVoteQueue.length - 1; i >= 0; i--) {
            this.soloBotVoteQueue[i].delay -= dt;
            if (this.soloBotVoteQueue[i].delay <= 0) {
              const chosen = this.soloBotVoteQueue[i].mapId;
              this.soloBotVoteQueue.splice(i, 1);
              this.mapVote = {
                ...this.mapVote,
                votes: {
                  ...this.mapVote.votes,
                  [chosen]: (this.mapVote.votes[chosen] ?? 0) + 1,
                },
              };
              changed = true;
            }
          }

          this.mapVote.timeLeft = Math.max(0, this.mapVote.timeLeft - dt);
          if (changed) this.emitHud();

          if (
            this.mapVote.timeLeft <= 0 ||
            (this.mapVote.myVote !== null && this.soloBotVoteQueue.length === 0 && this.mapVote.timeLeft < 5.5)
          ) {
            this.resolveSoloMapVote();
          }
        }
      }

      this.clearJustPressed();
      return;
    }

    if (this.phase === 'paused' || this.phase === 'matchEnd') {
      if (this.mode === 'online' && this.phase === 'paused') {
        this.updateRemoteFighters(dt);
        this.updateGrenades(dt);
      }
      if (this.phase === 'matchEnd' && this.victoryDanceActive) {
        this.danceClock += dt;
        applyVictoryDancePose(
          this.showcaseRig,
          this.equippedDance,
          this.danceClock,
          this.victoryBaseYaw,
        );
        const orbitAngle = this.victoryBaseYaw + Math.sin(this.danceClock * 0.55) * 0.45;
        const dist = 3.5;
        this.camera.position.set(
          this.victoryStagePos.x + Math.sin(orbitAngle) * dist,
          this.victoryStagePos.y + 1.5,
          this.victoryStagePos.z + Math.cos(orbitAngle) * dist,
        );
        this.camera.lookAt(
          this.victoryStagePos.x,
          this.victoryStagePos.y + 1.15,
          this.victoryStagePos.z,
        );
        this.danceBurstAccum += dt;
        if (this.danceBurstAccum >= 0.75) {
          this.danceBurstAccum = 0;
          const accent = VICTORY_DANCES[this.equippedDance].accentNum;
          this.spawnBurst(
            this.victoryStagePos.x,
            this.victoryStagePos.y + 1.55,
            this.victoryStagePos.z,
            accent,
            10,
            5.5,
          );
        }
      }
      this.clearJustPressed();
      return;
    }

    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      const sec = Math.ceil(this.countdownTimer);
      if (sec < this.countdownLastInt && sec >= 1) {
        this.countdownLastInt = sec;
        this.sound.playCountdownTick(false);
      }
      if (this.mode === 'solo' && this.countdownTimer <= 0) {
        this.phase = 'playing';
        this.sound.playCountdownTick(true);
        this.emitHud();
      }
      this.updateCameraTransform(dt);
      this.updateViewmodel(dt);
      if (this.mode === 'online') {
        this.updateRemoteFighters(dt);
      }
      this.clearJustPressed();
      return;
    }

    if (this.phase === 'roundEnd') {
      this.roundEndTimer -= dt;
      this.updateGrenades(dt);
      if (this.victoryDanceActive) {
        this.danceClock += dt;
        applyVictoryDancePose(
          this.showcaseRig,
          this.equippedDance,
          this.danceClock,
          this.victoryBaseYaw,
        );
        const orbitAngle = this.victoryBaseYaw + Math.sin(this.danceClock * 0.65) * 0.4;
        const dist = 3.35;
        this.camera.position.set(
          this.victoryStagePos.x + Math.sin(orbitAngle) * dist,
          this.victoryStagePos.y + 1.45,
          this.victoryStagePos.z + Math.cos(orbitAngle) * dist,
        );
        this.camera.lookAt(
          this.victoryStagePos.x,
          this.victoryStagePos.y + 1.1,
          this.victoryStagePos.z,
        );
        this.viewmodelGroup.visible = false;
        this.danceBurstAccum += dt;
        if (this.danceBurstAccum >= 0.72) {
          this.danceBurstAccum = 0;
          const accent = VICTORY_DANCES[this.equippedDance].accentNum;
          this.spawnBurst(
            this.victoryStagePos.x,
            this.victoryStagePos.y + 1.45,
            this.victoryStagePos.z,
            accent,
            9,
            5.2,
          );
        }
      } else {
        this.updateCameraTransform(dt);
        this.updateViewmodel(dt);
      }
      if (this.mode === 'solo' && this.roundEndTimer <= 0) {
        this.roundNumber++;
        this.startSoloMapVote();
      }
      this.clearJustPressed();
      return;
    }

    // --- ACTIVE MATCH PLAYING ---
    if (this.mode === 'solo') {
      this.roundTimer -= dt;
      if (this.roundTimer <= 0) {
        this.roundTimer = 0;
        const { blueAlive, redAlive } = this.countTeamStatus();
        if (blueAlive > redAlive) {
          this.endSoloRound('player', 'Süre Doldu — Mavi Takım Üstün');
        } else if (redAlive > blueAlive) {
          this.endSoloRound('enemy', 'Süre Doldu — Kırmızı Takım Üstün');
        } else {
          this.endSoloRound('draw', 'Süre Doldu — Berabere');
        }
        return;
      }
    }

    if (this.playerAlive) {
      this.updatePlayerMovement(dt);
      this.updateWeaponsAndCombat(dt);
    } else {
      this.isAds = false;
      this.viewmodelGroup.visible = false;
      this.spectatorAngle += dt * 0.4;
    }

    this.updateGrenades(dt);

    if (this.mode === 'solo') {
      this.updateAllSoloAI(dt);
    } else {
      this.updateRemoteFighters(dt);
      if (this.isOnlineHost) {
        this.updateAllSoloAI(dt);
        this.botSyncAccum += dt;
        if (this.botSyncAccum >= 0.05) {
          this.botSyncAccum = 0;
          for (const f of this.fighters.values()) {
            if (!f.alive || !f.isBot || f.isRemote) continue;
            this.callbacks.onSendNet({
              type: 'bot:state',
              botId: f.id,
              x: Number(f.pos.x.toFixed(3)),
              y: Number(f.pos.y.toFixed(3)),
              z: Number(f.pos.z.toFixed(3)),
              yaw: Number((f.yaw - Math.PI).toFixed(3)),
              sliding: false,
              parrying: f.parrying,
              weaponId: f.sniperCharge > 0 ? 'sniper' : 'ar',
            });
          }
        }
      }
      if (this.playerAlive) {
        this.netSyncAccum += dt;
        if (this.netSyncAccum >= 0.04) {
          this.netSyncAccum = 0;
          this.callbacks.onSendNet({
            type: 'player:state',
            x: Number(this.playerPos.x.toFixed(3)),
            y: Number(this.playerPos.y.toFixed(3)),
            z: Number(this.playerPos.z.toFixed(3)),
            yaw: Number(this.yaw.toFixed(3)),
            sliding: this.isSliding,
            parrying: this.parryTimer > 0,
            weaponId: this.getActiveWeapon().id,
          });
        }
      }
    }

    this.updateCameraTransform(dt);
    if (this.playerAlive) {
      this.updateViewmodel(dt);
    }

    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
    this.healFlash = Math.max(0, this.healFlash - dt * 2.1);
    this.parryFlash = Math.max(0, this.parryFlash - dt * 2.6);
    this.blindFlash = Math.max(0, this.blindFlash - dt * 0.42);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 4.2);
    if (this.hitmarker.active) {
      this.hitmarker.age += dt * 4.5;
      if (this.hitmarker.age >= 1) this.hitmarker.active = false;
    }

    this.clearJustPressed();
  }

  private animateFighterLocomotionAndCombat(
    f: FighterActor,
    speed: number,
    isGrounded: boolean,
    isSliding: boolean,
    dt: number,
  ): void {
    const rig = f.rig;
    f.shootKick = THREE.MathUtils.damp(f.shootKick, 0, 18, dt);
    f.hitFlinch = THREE.MathUtils.damp(f.hitFlinch, 0, 13, dt);

    if (f.muzzleFlashTimer > 0) {
      f.muzzleFlashTimer -= dt;
      if (f.muzzleFlashTimer <= 0) {
        rig.gunMuzzleFlash.visible = false;
      } else {
        rig.gunMuzzleFlash.rotation.z += dt * 45;
      }
    }

    const speedNorm = THREE.MathUtils.clamp((speed - 0.45) / 8.5, 0, 1);

    if (isSliding) {
      rig.bodyRoot.position.y = THREE.MathUtils.damp(rig.bodyRoot.position.y, -0.44, 14, dt);
      rig.torsoGroup.rotation.x = THREE.MathUtils.damp(
        rig.torsoGroup.rotation.x,
        -0.3 - f.hitFlinch * 0.25,
        14,
        dt,
      );
      rig.torsoGroup.rotation.y = THREE.MathUtils.damp(rig.torsoGroup.rotation.y, 0.14, 12, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -1.05, 14, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, 0.18, 14, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -0.15, 14, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, 1.25, 14, dt);
      rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, -0.1, 12, dt);
    } else if (!isGrounded) {
      // Airborne athletic leg tuck
      rig.bodyRoot.position.y = THREE.MathUtils.damp(rig.bodyRoot.position.y, 0.04, 10, dt);
      rig.torsoGroup.rotation.x = THREE.MathUtils.damp(
        rig.torsoGroup.rotation.x,
        0.12 - f.hitFlinch * 0.34,
        10,
        dt,
      );
      rig.torsoGroup.rotation.y = THREE.MathUtils.damp(rig.torsoGroup.rotation.y, 0, 10, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.48, 10, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, 0.78, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.28, 10, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, 0.52, 10, dt);
      rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, 0, 10, dt);
    } else if (speedNorm > 0.04) {
      // Articulated 2-segment human running stride with natural knee flexion & waist counter-twist
      f.walkPhase += dt * Math.min(13.5, Math.max(3.5, speed)) * 1.18;
      const p = f.walkPhase;

      const leftHipTarget = -Math.sin(p) * 0.74 * speedNorm;
      const rightHipTarget = Math.sin(p) * 0.74 * speedNorm;
      const leftKneeTarget = (0.06 + Math.max(0, -Math.sin(p - 1.1)) * 1.12) * speedNorm;
      const rightKneeTarget = (0.06 + Math.max(0, Math.sin(p - 1.1)) * 1.12) * speedNorm;

      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, leftHipTarget, 18, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, rightHipTarget, 18, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, leftKneeTarget, 18, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, rightKneeTarget, 18, dt);

      const bounceY = Math.abs(Math.cos(p)) * 0.095 * speedNorm;
      rig.bodyRoot.position.y = THREE.MathUtils.damp(rig.bodyRoot.position.y, bounceY, 18, dt);

      const torsoTwist = Math.sin(p) * 0.13 * speedNorm;
      const torsoLean = 0.11 * speedNorm - f.hitFlinch * 0.36;
      rig.torsoGroup.rotation.y = THREE.MathUtils.damp(rig.torsoGroup.rotation.y, torsoTwist, 16, dt);
      rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, torsoLean, 16, dt);
      rig.headGroup.rotation.y = THREE.MathUtils.damp(
        rig.headGroup.rotation.y,
        -torsoTwist * 0.85,
        16,
        dt,
      );
    } else {
      // Grounded combat-ready idle breathing
      const breath = Math.sin(this.animClock * 2.4 + f.slotIndex * 1.3);
      rig.bodyRoot.position.y = THREE.MathUtils.damp(rig.bodyRoot.position.y, breath * 0.018, 10, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.05, 10, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, 0.08, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.06, 10, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, 0.08, 10, dt);
      rig.torsoGroup.rotation.y = THREE.MathUtils.damp(rig.torsoGroup.rotation.y, 0, 10, dt);
      rig.torsoGroup.rotation.x = THREE.MathUtils.damp(
        rig.torsoGroup.rotation.x,
        breath * 0.02 - f.hitFlinch * 0.36,
        12,
        dt,
      );
      rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, 0, 10, dt);
    }

    // Rifle arms bob subtly with stride + crisp kickback & climb on firing
    const armStride = speedNorm > 0.04 && isGrounded && !isSliding ? Math.sin(f.walkPhase) * 0.14 * speedNorm : 0;
    const kickClimb = f.shootKick * 0.32;
    rig.leftArm.rotation.x = THREE.MathUtils.damp(
      rig.leftArm.rotation.x,
      -0.72 + armStride - kickClimb * 0.75,
      22,
      dt,
    );
    rig.rightArm.rotation.x = THREE.MathUtils.damp(
      rig.rightArm.rotation.x,
      -1.25 - armStride * 0.5 - kickClimb,
      24,
      dt,
    );
    rig.gunGroup.position.y = THREE.MathUtils.damp(
      rig.gunGroup.position.y,
      -0.6 + f.shootKick * 0.15,
      26,
      dt,
    );
  }

  private updateRemoteFighters(dt: number): void {
    for (const f of this.fighters.values()) {
      if (!f.alive || !f.isRemote) continue;

      const prevX = f.pos.x;
      const prevZ = f.pos.z;
      const prevY = f.pos.y;
      f.pos.x = THREE.MathUtils.damp(f.pos.x, f.targetPos.x, 16, dt);
      f.pos.y = THREE.MathUtils.damp(f.pos.y, f.targetPos.y, 16, dt);
      f.pos.z = THREE.MathUtils.damp(f.pos.z, f.targetPos.z, 16, dt);

      let dYaw = f.targetYaw - f.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      f.yaw += dYaw * Math.min(1, dt * 16);

      f.rig.root.position.copy(f.pos);
      f.rig.root.rotation.y = f.yaw;

      this.decayFighterHitFlash(f, dt);

      const moveDist = Math.hypot(f.pos.x - prevX, f.pos.z - prevZ);
      const estSpeed = moveDist / Math.max(0.001, dt);
      const estVelY = Math.abs(f.pos.y - prevY) / Math.max(0.001, dt);
      const estGrounded = estVelY < 2.2;
      f.prevY = f.pos.y;

      this.animateFighterLocomotionAndCombat(f, estSpeed, estGrounded, f.sliding, dt);

      if (f.parrying) {
        f.rig.shieldAura.rotation.y += dt * 5;
      }
    }
  }

  private decayFighterHitFlash(f: FighterActor, dt: number): void {
    if (f.hitFlash > 0) {
      f.hitFlash -= dt;
      const intensity = f.hitFlash > 0 ? 0.55 : 0;
      for (const mat of f.rig.flashMaterials) {
        mat.emissive.setHex(intensity > 0 ? 0xffffff : 0x000000);
        mat.emissiveIntensity = intensity;
      }
    }
  }

  // --- PLAYER MOVEMENT & PHYSICS ---

  private tryStartSlide(allowForwardFallback = false): void {
    if (
      this.phase !== 'playing' ||
      !this.playerAlive ||
      !this.grounded ||
      this.isSliding ||
      this.slideCooldown > 0
    ) {
      return;
    }

    const kbFwd = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const kbRight = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    let fwd = THREE.MathUtils.clamp(kbFwd + this.touchMoveY, -1, 1);
    let right = THREE.MathUtils.clamp(kbRight + this.touchMoveX, -1, 1);
    if (Math.hypot(fwd, right) < 0.12) {
      if (!allowForwardFallback) return;
      fwd = 1;
      right = 0;
    }

    this.isSliding = true;
    this.slideTimer = 0.52;
    this.slideCooldown = 1.05;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    this.slideDir.set(-sinY * fwd + cosY * right, 0, -cosY * fwd - sinY * right).normalize();
    this.playerVel.x = this.slideDir.x * 18.5;
    this.playerVel.z = this.slideDir.z * 18.5;
    this.sound.playSlide();
  }

  private updatePlayerMovement(dt: number): void {
    if (this.keys.has('ArrowLeft')) this.yaw += 2.2 * dt;
    if (this.keys.has('ArrowRight')) this.yaw -= 2.2 * dt;
    if (this.keys.has('ArrowUp')) this.pitch = Math.min(Math.PI / 2 - 0.1, this.pitch + 1.5 * dt);
    if (this.keys.has('ArrowDown')) this.pitch = Math.max(-Math.PI / 2 + 0.1, this.pitch - 1.5 * dt);

    this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    this.coyoteTimer = this.grounded ? 0.11 : Math.max(0, this.coyoteTimer - dt);

    const weapon = this.getActiveWeapon();
    const adsSlow = this.isAds ? 0.72 : 1.0;
    const baseSpeed = 10.6 * weapon.moveSpeedMult * adsSlow;

    const kbFwd = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const kbRight = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const fwd = THREE.MathUtils.clamp(kbFwd + this.touchMoveY, -1, 1);
    const right = THREE.MathUtils.clamp(kbRight + this.touchMoveX, -1, 1);
    this.strafeInput = THREE.MathUtils.damp(this.strafeInput, right, 10, dt);

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    _v1.set(-sinY * fwd + cosY * right, 0, -cosY * fwd - sinY * right);
    const moveLenSq = _v1.lengthSq();
    if (moveLenSq > 1) _v1.divideScalar(Math.sqrt(moveLenSq));

    if (this.isSliding) {
      this.slideTimer -= dt;
      const slideSpd = 12.5 + (this.slideTimer / 0.52) * 6.5;
      this.playerVel.x = this.slideDir.x * slideSpd;
      this.playerVel.z = this.slideDir.z * slideSpd;
      if (this.slideTimer <= 0) {
        this.isSliding = false;
      }
    } else {
      const accel = this.grounded ? 16 : 6.5;
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, _v1.x * baseSpeed, accel, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, _v1.z * baseSpeed, accel, dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.playerVel.y = 10.6;
      if (this.isSliding) {
        this.playerVel.x *= 1.12;
        this.playerVel.z *= 1.12;
        this.isSliding = false;
      }
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.sound.playJump();
    }

    this.playerVel.y -= GRAVITY * dt;
    const preLandingVelY = this.playerVel.y;

    this.moveCharacterWithCollision(
      this.playerPos,
      this.playerVel,
      PLAYER_RADIUS,
      PLAYER_HEIGHT,
      dt,
      (g) => {
        this.grounded = g;
      },
    );

    // Detect touchdown and inject crisp knee-compression landing spring dip
    if (!this.wasGrounded && this.grounded && preLandingVelY < -3.0) {
      const impact = Math.min(1.0, Math.abs(preLandingVelY) / 15.5);
      this.landingDipVel -= 1.85 * impact;
      this.sound.playFootstep();
    }
    this.wasGrounded = this.grounded;

    // Step second-order landing dip spring
    const dipAccel = -135 * this.landingDip - 16 * this.landingDipVel;
    this.landingDipVel += dipAccel * dt;
    this.landingDip = THREE.MathUtils.clamp(this.landingDip + this.landingDipVel * dt, -0.24, 0.1);

    for (const pad of this.arena.jumpPads) {
      const dx = this.playerPos.x - pad.x;
      const dz = this.playerPos.z - pad.z;
      if (dx * dx + dz * dz < pad.radius * pad.radius && Math.abs(this.playerPos.y - pad.y) < 1.2) {
        this.playerVel.y = pad.boostY;
        this.grounded = false;
        this.wasGrounded = false;
        this.isSliding = false;
        this.sound.playJumpPad();
        this.spawnBurst(pad.x, pad.y + 0.5, pad.z, 0x38bdf8, 8, 5);
      }
    }

    const targetEye = this.isSliding ? EYE_SLIDE : EYE_STAND;
    this.currentEyeHeight = THREE.MathUtils.damp(this.currentEyeHeight, targetEye, 14, dt);

    // Realistic rhythmic stride phase with footfalls synced to exact step troughs
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const targetWalk =
      this.grounded && !this.isSliding
        ? THREE.MathUtils.clamp((horizSpeed - 0.55) / 9.2, 0, 1)
        : 0;
    this.walkIntensity = THREE.MathUtils.damp(this.walkIntensity, targetWalk, 11, dt);

    if (this.walkIntensity > 0.05) {
      this.walkBobPhase += dt * Math.max(4.4, horizSpeed) * 0.92;
      const cosSign = Math.cos(this.walkBobPhase) >= 0 ? 1 : -1;
      if (cosSign !== this.lastStepCosSign && this.grounded && !this.isSliding && horizSpeed > 1.8) {
        this.lastStepCosSign = cosSign;
        this.sound.playFootstep();
      }
    }

    const targetRoll = this.isSliding ? 0.068 : -right * 0.022;
    this.cameraRoll = THREE.MathUtils.damp(this.cameraRoll, targetRoll, 11, dt);
  }

  private moveCharacterWithCollision(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    radius: number,
    height: number,
    dt: number,
    setGrounded: (g: boolean) => void,
  ): void {
    const limit = this.arena.boundsHalf - radius - 0.1;

    pos.x += vel.x * dt;
    pos.x = THREE.MathUtils.clamp(pos.x, -limit, limit);
    this.resolveHorizontalColliders(pos, vel, radius, height, 'x');

    pos.z += vel.z * dt;
    pos.z = THREE.MathUtils.clamp(pos.z, -limit, limit);
    this.resolveHorizontalColliders(pos, vel, radius, height, 'z');

    pos.y += vel.y * dt;
    let isGrounded = false;

    if (pos.y <= 0) {
      pos.y = 0;
      if (vel.y < 0) vel.y = 0;
      isGrounded = true;
    }

    for (const box of this.arena.colliders) {
      if (
        pos.x + radius > box.minX &&
        pos.x - radius < box.maxX &&
        pos.z + radius > box.minZ &&
        pos.z - radius < box.maxZ
      ) {
        if (vel.y <= 0 && pos.y <= box.maxY + 0.08 && pos.y >= box.maxY - 0.65) {
          pos.y = box.maxY;
          vel.y = 0;
          isGrounded = true;
        } else if (vel.y > 0 && pos.y + height >= box.minY && pos.y < box.minY) {
          pos.y = box.minY - height;
          vel.y = 0;
        }
      }
    }

    setGrounded(isGrounded);
  }

  private resolveHorizontalColliders(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    radius: number,
    height: number,
    axis: 'x' | 'z',
  ): void {
    for (const box of this.arena.colliders) {
      if (pos.y + height <= box.minY + 0.05 || pos.y >= box.maxY - 0.05) continue;

      if (
        pos.x + radius > box.minX &&
        pos.x - radius < box.maxX &&
        pos.z + radius > box.minZ &&
        pos.z - radius < box.maxZ
      ) {
        const stepDelta = box.maxY - pos.y;
        if (stepDelta > 0 && stepDelta <= (box.steppable ? 0.58 : 0.36)) {
          pos.y = box.maxY;
          continue;
        }

        if (axis === 'x') {
          if (vel.x > 0) pos.x = box.minX - radius;
          else if (vel.x < 0) pos.x = box.maxX + radius;
          vel.x = 0;
        } else {
          if (vel.z > 0) pos.z = box.minZ - radius;
          else if (vel.z < 0) pos.z = box.maxZ + radius;
          vel.z = 0;
        }
      }
    }
  }

  // --- WEAPONS & COMBAT ---

  private tryStartReload(): void {
    if (!this.playerAlive) return;
    const weapon = this.getActiveWeapon();
    if (weapon.kind !== 'hitscan' || this.isReloading) return;
    if (this.ammo[this.activeSlot] >= weapon.magSize) return;
    this.isReloading = true;
    this.isAds = false;
    this.touchAdsToggled = false;
    this.reloadDuration = weapon.reloadTime;
    this.reloadTimer = weapon.reloadTime;
    this.sound.playReload(false);
  }

  private updateWeaponsAndCombat(dt: number): void {
    const weapon = this.getActiveWeapon();

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.parryTimer = Math.max(0, this.parryTimer - dt);
    this.parryCooldown = Math.max(0, this.parryCooldown - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.meleeSwingTimer = Math.max(0, this.meleeSwingTimer - dt);

    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.ammo[this.activeSlot] = weapon.magSize;
        this.sound.playReload(true);
      }
    }

    if (weapon.rightClickAction === 'ads' || weapon.rightClickAction === 'scope') {
      if (this.isReloading) {
        this.isAds = false;
        this.touchAdsToggled = false;
      } else {
        this.isAds = this.mouseDownRight || this.touchAdsToggled;
      }
    } else {
      this.isAds = false;
      this.touchAdsToggled = false;
      if (this.mouseJustPressedRight || this.touchAltJustPressed) {
        if (weapon.rightClickAction === 'parry' && this.parryCooldown <= 0) {
          this.parryTimer = 0.42;
          this.parryCooldown = 1.25;
          this.sound.playParry();
        } else if (weapon.rightClickAction === 'dash' && this.dashCooldown <= 0) {
          this.dashCooldown = 1.9;
          this.camera.getWorldDirection(_dir);
          _dir.y = Math.max(0.12, _dir.y * 0.45);
          _dir.normalize();
          this.playerVel.x = _dir.x * 22;
          this.playerVel.y = Math.max(this.playerVel.y, 5.2);
          this.playerVel.z = _dir.z * 22;
          this.grounded = false;
          this.sound.playDash();
          this.cameraShake = Math.max(this.cameraShake, 0.25);
        }
      }
    }

    const targetAds = this.isAds ? 1 : 0;
    this.adsBlend = THREE.MathUtils.damp(this.adsBlend, targetAds, 16, dt);
    const slideFovAdd = this.isSliding ? 9 : 0;
    const targetFov = THREE.MathUtils.lerp(76 + slideFovAdd, weapon.adsFov, this.adsBlend);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    const fireHeld = this.mouseDownLeft || this.touchFireDown;
    const fireTap = this.mouseJustPressedLeft || this.touchFireJustPressed;
    const wantsFire = weapon.automatic ? fireHeld : fireTap;
    if (wantsFire && this.fireCooldown <= 0 && !this.isReloading && this.burstQueue <= 0) {
      this.triggerWeaponAction(weapon);
    }

    // 3-round burst follow-up shots for 'burst' rifle
    if (this.burstQueue > 0 && !this.isReloading) {
      this.burstStepTimer -= dt;
      if (this.burstStepTimer <= 0) {
        if (this.ammo[this.activeSlot] > 0 && weapon.id === 'burst') {
          this.ammo[this.activeSlot]--;
          this.fireHitscanWeapon(weapon);
          this.burstQueue--;
          this.burstStepTimer = 0.068;
          if (this.ammo[this.activeSlot] === 0) {
            this.burstQueue = 0;
            this.tryStartReload();
          }
        } else {
          this.burstQueue = 0;
        }
      }
    }

    this.recoilOffset = THREE.MathUtils.damp(this.recoilOffset, 0, 14, dt);
    if (this.recoilPitchRecover > 0) {
      const rec = Math.min(this.recoilPitchRecover, dt * 0.28);
      this.recoilPitchRecover -= rec;
    }

    // Step damped second-order weapon recoil springs
    const springSubDt = Math.min(dt, 0.033);
    const zAcc = -245 * this.recoilZ - 21 * this.recoilZVel;
    this.recoilZVel += zAcc * springSubDt;
    this.recoilZ = THREE.MathUtils.clamp(this.recoilZ + this.recoilZVel * springSubDt, -0.04, 0.24);

    const pAcc = -210 * this.recoilPitch - 18 * this.recoilPitchVel;
    this.recoilPitchVel += pAcc * springSubDt;
    this.recoilPitch = THREE.MathUtils.clamp(
      this.recoilPitch + this.recoilPitchVel * springSubDt,
      -0.12,
      0.55,
    );

    const rAcc = -180 * this.recoilRoll - 15 * this.recoilRollVel;
    this.recoilRollVel += rAcc * springSubDt;
    this.recoilRoll = THREE.MathUtils.clamp(
      this.recoilRoll + this.recoilRollVel * springSubDt,
      -0.32,
      0.32,
    );

    const yAcc = -195 * this.recoilYaw - 16 * this.recoilYawVel;
    this.recoilYawVel += yAcc * springSubDt;
    this.recoilYaw = THREE.MathUtils.clamp(
      this.recoilYaw + this.recoilYawVel * springSubDt,
      -0.16,
      0.16,
    );

    this.boltKick = THREE.MathUtils.damp(this.boltKick, 0, 26, dt);
    this.hammerKick = THREE.MathUtils.damp(this.hammerKick, 0, 22, dt);
    this.barrelSpinVel = THREE.MathUtils.damp(this.barrelSpinVel, 0, 4.5, dt);
    this.leftPistolKick = THREE.MathUtils.damp(this.leftPistolKick, 0, 22, dt);
    this.rightPistolKick = THREE.MathUtils.damp(this.rightPistolKick, 0, 22, dt);
    this.equipAnim = THREE.MathUtils.damp(this.equipAnim, 0, 13, dt);
    this.swayX = THREE.MathUtils.damp(this.swayX, 0, 11, dt);
    this.swayY = THREE.MathUtils.damp(this.swayY, 0, 11, dt);
    if (this.actionAnimTimer > 0) {
      this.actionAnimTimer = Math.max(0, this.actionAnimTimer - dt);
      if (this.actionAnimTimer === 0) this.actionWeaponId = null;
    }

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleLight.intensity = 0;
        if (this.activeViewmodel) this.activeViewmodel.muzzleFlash.visible = false;
      } else {
        this.muzzleLight.intensity = (this.muzzleFlashTimer / 0.055) * 3.6;
        if (this.activeViewmodel) {
          this.activeViewmodel.muzzleFlash.rotation.z += dt * 42;
        }
      }
    }

    if (this.secondaryFlashTimer > 0) {
      this.secondaryFlashTimer -= dt;
      if (this.secondaryFlashTimer <= 0) {
        if (this.activeViewmodel?.secondaryMuzzleFlash) {
          this.activeViewmodel.secondaryMuzzleFlash.visible = false;
        }
      } else if (this.activeViewmodel?.secondaryMuzzleFlash) {
        this.activeViewmodel.secondaryMuzzleFlash.rotation.z += dt * 42;
      }
    }
  }

  private triggerWeaponAction(weapon: WeaponDef): void {
    if (weapon.kind === 'hitscan') {
      if (this.ammo[this.activeSlot] <= 0) {
        this.tryStartReload();
        return;
      }
      this.ammo[this.activeSlot]--;
      this.fireCooldown = 1 / weapon.fireRate;
      this.fireHitscanWeapon(weapon);
      if (weapon.id === 'burst' && this.ammo[this.activeSlot] > 0) {
        this.burstQueue = Math.min(2, this.ammo[this.activeSlot]);
        this.burstStepTimer = 0.068;
      }
      if (this.ammo[this.activeSlot] === 0) {
        this.tryStartReload();
      }
    } else if (weapon.kind === 'melee') {
      this.fireCooldown = 1 / weapon.fireRate;
      this.meleeSwingTimer = 0.32;
      this.sound.playShoot(weapon.id);
      this.performMeleeStrike(weapon);
    } else if (weapon.kind === 'grenade') {
      if (this.ammo[this.activeSlot] <= 0) return;
      this.ammo[this.activeSlot]--;
      this.fireCooldown = 0.75;
      this.throwPlayerGrenade(weapon.id === 'flashbang' ? 'flash' : 'frag');
      this.sound.playShoot('katana', 0.8);
    } else if (weapon.kind === 'medkit') {
      if (this.ammo[this.activeSlot] <= 0 || this.playerHp >= this.playerMaxHp) return;
      this.ammo[this.activeSlot]--;
      this.fireCooldown = 0.8;
      if (this.mode === 'online') {
        this.callbacks.onSendNet({ type: 'player:heal', amount: weapon.damage });
      } else {
        const healAmt = Math.min(weapon.damage, this.playerMaxHp - this.playerHp);
        this.playerHp += healAmt;
        this.healFlash = 0.9;
        this.sound.playHeal();
        this.spawnPopup(healAmt, false, 50, 58, true);
      }
    }
  }

  private getEnemyHitMeshes(): THREE.Mesh[] {
    const meshes: THREE.Mesh[] = [];
    for (const f of this.fighters.values()) {
      if (f.alive && f.team !== this.playerTeam) {
        meshes.push(f.rig.hitMeshes[0], f.rig.hitMeshes[1]);
      }
    }
    return meshes;
  }

  private ejectShellCasing(): void {
    if (!this.activeViewmodel) return;
    this.activeViewmodel.ejectionPoint.getWorldPosition(_v5);
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.pos.copy(_v5);
        p.vel.set(
          cosY * (2.6 + Math.random() * 1.4),
          1.8 + Math.random() * 1.2,
          -sinY * (2.6 + Math.random() * 1.4),
        );
        p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        p.rotVel.set(16, 22, 18);
        p.scaleX = 0.16;
        p.scaleY = 0.16;
        p.scaleZ = 0.42;
        p.maxLife = 0.85;
        p.life = p.maxLife;
        p.color.setHex(0xe5b84b);
        p.gravity = 19;
        break;
      }
    }
  }

  private fireHitscanWeapon(weapon: WeaponDef): void {
    this.sound.playShoot(weapon.id);
    this.recoilOffset = Math.min(0.24, this.recoilOffset + weapon.recoilKick);
    this.pitch = Math.min(Math.PI / 2 - 0.08, this.pitch + weapon.recoilPitch);
    this.recoilPitchRecover += weapon.recoilPitch;
    this.cameraShake = Math.max(this.cameraShake, weapon.recoilKick * 2.15);

    // Weapon-specific physical spring recoil & mechanical cycling
    const adsStability = 1 - this.adsBlend * 0.36;
    const randSign = Math.random() > 0.5 ? 1 : -1;
    if (weapon.id === 'sniper') {
      this.recoilZVel += 2.65 * adsStability;
      this.recoilPitchVel += 4.35 * adsStability;
      this.recoilRollVel += randSign * 2.2 * adsStability;
      this.recoilYawVel += (Math.random() - 0.5) * 0.9 * adsStability;
      this.actionWeaponId = 'sniper';
      this.actionAnimDuration = 0.72;
      this.actionAnimTimer = 0.72;
    } else if (weapon.id === 'shotgun') {
      this.recoilZVel += 2.4 * adsStability;
      this.recoilPitchVel += 4.0 * adsStability;
      this.recoilRollVel += randSign * 2.8 * adsStability;
      this.recoilYawVel += (Math.random() - 0.5) * 1.1 * adsStability;
      this.actionWeaponId = 'shotgun';
      this.actionAnimDuration = 0.52;
      this.actionAnimTimer = 0.52;
    } else if (weapon.id === 'revolver') {
      this.recoilZVel += 1.55 * adsStability;
      this.recoilPitchVel += 4.65 * adsStability;
      this.recoilRollVel += (Math.random() - 0.5) * 2.1 * adsStability;
      this.recoilYawVel += (Math.random() - 0.5) * 0.85 * adsStability;
      this.revolverCylTarget += Math.PI / 3;
      this.hammerKick = 1.0;
    } else if (weapon.id === 'deagle') {
      this.recoilZVel += 1.95 * adsStability;
      this.recoilPitchVel += 5.2 * adsStability;
      this.recoilRollVel += (Math.random() - 0.5) * 2.6 * adsStability;
      this.recoilYawVel += (Math.random() - 0.5) * 1.0 * adsStability;
      this.boltKick = 1.15;
    } else if (weapon.id === 'minigun') {
      this.recoilZVel += 0.78 * adsStability;
      this.recoilPitchVel += 1.15 * adsStability;
      this.recoilRollVel += (Math.random() - 0.5) * 2.4 * adsStability;
      this.recoilYawVel += (Math.random() - 0.5) * 1.3 * adsStability;
      this.barrelSpinVel = Math.min(34, this.barrelSpinVel + 16);
    } else if (weapon.id === 'railgun') {
      this.recoilZVel += 2.35 * adsStability;
      this.recoilPitchVel += 3.2 * adsStability;
      this.recoilRollVel += randSign * 1.6 * adsStability;
      this.recoilYawVel += (Math.random() - 0.5) * 0.6 * adsStability;
    } else if (weapon.id === 'dual_pistols') {
      this.dualSideToggle = !this.dualSideToggle;
      if (this.dualSideToggle) this.leftPistolKick = 1.0;
      else this.rightPistolKick = 1.0;
      this.recoilZVel += 0.9 * adsStability;
      this.recoilPitchVel += 1.75 * adsStability;
      this.recoilRollVel += (this.dualSideToggle ? -1.4 : 1.4) * adsStability;
    } else if (weapon.id === 'uzi') {
      this.recoilZVel += 0.92 * adsStability;
      this.recoilPitchVel += 1.55 * adsStability;
      this.recoilRollVel += (Math.random() - 0.5) * 2.6 * adsStability;
      this.recoilYawVel += (Math.random() - 0.5) * 1.45 * adsStability;
      this.boltKick = 1.0;
    } else {
      // Assault rifle & burst crisp kick & reciprocating bolt
      this.recoilZVel += 1.25 * adsStability;
      this.recoilPitchVel += 2.05 * adsStability;
      this.recoilRollVel += (Math.random() - 0.5) * 2.1 * adsStability;
      this.recoilYawVel += (Math.random() - 0.5) * 1.0 * adsStability;
      this.boltKick = 1.0;
    }

    const useSecondaryMuzzle =
      weapon.id === 'dual_pistols' &&
      this.dualSideToggle &&
      Boolean(this.activeViewmodel?.secondaryMuzzlePoint);

    this.muzzleLight.intensity = weapon.id === 'railgun' ? 4.4 : 3.6;
    if (useSecondaryMuzzle && this.activeViewmodel?.secondaryMuzzleFlash) {
      this.secondaryFlashTimer = 0.055;
      this.activeViewmodel.secondaryMuzzleFlash.visible = true;
      this.activeViewmodel.secondaryMuzzleFlash.rotation.z = Math.random() * Math.PI * 2;
      this.activeViewmodel.secondaryMuzzleFlash.scale.setScalar(0.88 + Math.random() * 0.22);
    } else {
      this.muzzleFlashTimer = 0.055;
      if (this.activeViewmodel) {
        this.activeViewmodel.muzzleFlash.visible = true;
        this.activeViewmodel.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
        const baseScale =
          weapon.id === 'sniper' || weapon.id === 'shotgun' || weapon.id === 'railgun' ? 1.48 : 0.96;
        this.activeViewmodel.muzzleFlash.scale.setScalar(baseScale * (0.88 + Math.random() * 0.28));
      }
    }

    if (weapon.id !== 'revolver' && weapon.id !== 'railgun') {
      this.ejectShellCasing();
    }

    const spread = THREE.MathUtils.lerp(weapon.spreadHip, weapon.spreadAds, this.adsBlend);
    const moveSpread = this.grounded ? 0 : 0.018;
    const totalSpread = spread + moveSpread;

    this.camera.getWorldPosition(_v1);
    const muzzleWorld = new THREE.Vector3();
    if (this.activeViewmodel && !(this.isAds && weapon.rightClickAction === 'scope')) {
      const mp =
        useSecondaryMuzzle && this.activeViewmodel.secondaryMuzzlePoint
          ? this.activeViewmodel.secondaryMuzzlePoint
          : this.activeViewmodel.muzzlePoint;
      mp.getWorldPosition(muzzleWorld);
      this.spawnMuzzleSmoke(muzzleWorld, weapon.id === 'shotgun' || weapon.id === 'sniper' ? 3 : 2);
    } else {
      muzzleWorld.copy(_v1).add(new THREE.Vector3(0, -0.1, 0));
    }

    const skinColor =
      this.equippedSkin === 'default'
        ? weapon.accentHex
        : WEAPON_SKINS[this.equippedSkin].accentHex;

    const enemyMeshes = this.getEnemyHitMeshes();
    const hitsByTarget = new Map<
      string,
      { damage: number; headshot: boolean; point: THREE.Vector3 }
    >();
    const lastEndPoint = new THREE.Vector3();
    this.stats.shotsFired++;

    for (let p = 0; p < weapon.pellets; p++) {
      this.camera.getWorldDirection(_dir);
      if (totalSpread > 0) {
        _dir.x += (Math.random() - 0.5) * totalSpread * 2;
        _dir.y += (Math.random() - 0.5) * totalSpread * 2;
        _dir.z += (Math.random() - 0.5) * totalSpread * 2;
        _dir.normalize();
      }

      _raycaster.set(_v1, _dir);
      _raycaster.far = weapon.range;

      const worldHits = _raycaster.intersectObjects(this.arena.worldMeshes, false);
      const worldDist = worldHits.length > 0 ? worldHits[0].distance : weapon.range;

      const enemyHits =
        enemyMeshes.length > 0 ? _raycaster.intersectObjects(enemyMeshes, false) : [];

      if (enemyHits.length > 0 && enemyHits[0].distance < worldDist) {
        const hit = enemyHits[0];
        const fighterId = String(hit.object.userData.fighterId || '');
        const isHead = hit.object.userData.hitZone === 'head';
        const dmg = Math.round(weapon.damage * (isHead ? weapon.headshotMultiplier : 1));
        const prev = hitsByTarget.get(fighterId);
        if (prev) {
          prev.damage += dmg;
          if (isHead) prev.headshot = true;
          prev.point.copy(hit.point);
        } else {
          hitsByTarget.set(fighterId, {
            damage: dmg,
            headshot: isHead,
            point: hit.point.clone(),
          });
        }
        lastEndPoint.copy(hit.point);
        this.spawnTracer(muzzleWorld, hit.point, skinColor, weapon.id === 'railgun' ? 0.055 : 0.018);
        this.spawnBurst(hit.point.x, hit.point.y, hit.point.z, isHead ? 0xfbbf24 : 0xef4444, 6, 7);
      } else if (worldHits.length > 0) {
        const wHit = worldHits[0];
        lastEndPoint.copy(wHit.point);
        this.spawnTracer(muzzleWorld, wHit.point, skinColor, weapon.id === 'railgun' ? 0.055 : 0.018);
        this.spawnBurst(wHit.point.x, wHit.point.y, wHit.point.z, weapon.id === 'railgun' ? 0x22d3ee : 0xfef08a, 4, 5);
        this.placeBulletDecal(wHit);
      } else {
        _v2.copy(_v1).addScaledVector(_dir, weapon.range);
        lastEndPoint.copy(_v2);
        this.spawnTracer(muzzleWorld, _v2, skinColor, weapon.id === 'railgun' ? 0.055 : 0.018);
      }
    }

    if (this.mode === 'online') {
      this.callbacks.onSendNet({
        type: 'player:shoot',
        weaponId: weapon.id,
        from: [
          Number(muzzleWorld.x.toFixed(2)),
          Number(muzzleWorld.y.toFixed(2)),
          Number(muzzleWorld.z.toFixed(2)),
        ],
        to: [
          Number(lastEndPoint.x.toFixed(2)),
          Number(lastEndPoint.y.toFixed(2)),
          Number(lastEndPoint.z.toFixed(2)),
        ],
        colorHex: skinColor,
      });
    }

    if (hitsByTarget.size > 0) {
      this.stats.shotsHit++;
      let anyHead = false;
      for (const [targetId, info] of hitsByTarget.entries()) {
        if (info.headshot) anyHead = true;
        if (this.mode === 'online') {
          this.callbacks.onSendNet({
            type: 'player:hit',
            targetId,
            damage: info.damage,
            headshot: info.headshot,
            weaponName: weapon.name,
          });
        } else {
          const f = this.fighters.get(targetId);
          if (f) {
            this.applySoloDamageToFighter(
              f,
              info.damage,
              info.headshot,
              info.point,
              weapon.name,
              true,
              this.playerName,
            );
          }
        }
      }
      if (anyHead) this.stats.headshots++;
    }
  }

  private performMeleeStrike(weapon: WeaponDef): void {
    this.camera.getWorldPosition(_v1);
    this.camera.getWorldDirection(_dir);

    let closest: FighterActor | null = null;
    let closestDist = weapon.range;
    for (const f of this.fighters.values()) {
      if (!f.alive || f.team === this.playerTeam) continue;
      _v2.copy(f.pos).add(new THREE.Vector3(0, 1.2, 0));
      const dist = _v1.distanceTo(_v2);
      if (dist <= closestDist) {
        _v3.copy(_v2).sub(_v1).normalize();
        if (_v3.dot(_dir) > 0.55) {
          closest = f;
          closestDist = dist;
        }
      }
    }

    if (!closest) return;
    _v2.copy(closest.pos).add(new THREE.Vector3(0, 1.2, 0));
    this.stats.shotsFired++;
    this.stats.shotsHit++;
    this.spawnBurst(_v2.x, _v2.y, _v2.z, weapon.accentHex, 12, 9);

    if (this.mode === 'online') {
      this.callbacks.onSendNet({
        type: 'player:hit',
        targetId: closest.id,
        damage: weapon.damage,
        headshot: false,
        weaponName: weapon.name,
      });
    } else {
      this.applySoloDamageToFighter(
        closest,
        weapon.damage,
        false,
        _v2,
        weapon.name,
        true,
        this.playerName,
      );
    }
  }

  private applySoloDamageToFighter(
    target: FighterActor,
    amount: number,
    headshot: boolean,
    worldPos: THREE.Vector3,
    weaponName: string,
    byLocalPlayer: boolean,
    attackerName: string,
  ): void {
    if (!target.alive) return;

    target.hp = Math.max(0, target.hp - amount);
    target.hitFlash = 0.14;
    target.hitFlinch = headshot ? 1.0 : 0.65;
    const killed = target.hp <= 0;

    if (byLocalPlayer) {
      this.stats.totalDamage += amount;
      this.hitmarker = { active: true, headshot, kill: killed, age: 0 };
      this.sound.playHitmarker(headshot, killed);

      if (headshot) {
        this.awardCredits(REWARDS.headshot, 'Kafa Vuruşu');
      }
      if (killed) {
        this.stats.kills++;
        if (this.teamSize > 1) {
          this.awardCredits(15, 'Eleme Bonusu');
        }
      }
      if (headshot || killed) {
        this.hitstopTimer = killed ? 0.06 : 0.032;
      }

      _v4.copy(worldPos).project(this.camera);
      const sx = ((_v4.x + 1) / 2) * 100;
      const sy = ((-_v4.y + 1) / 2) * 100;
      this.spawnPopup(amount, headshot, sx, sy);
    }

    if (killed) {
      target.alive = false;
      target.rig.root.visible = false;
      target.rig.sniperLaser.visible = false;
      target.rig.shieldAura.visible = false;
      this.spawnBurst(target.pos.x, target.pos.y + 1.2, target.pos.z, 0xef4444, 22, 11);
      this.spawnBurst(target.pos.x, target.pos.y + 1.4, target.pos.z, 0xfbbf24, 12, 9);
      this.pushKillFeed(
        `${attackerName} [${weaponName}${headshot ? ' · KAFA' : ''}] ${target.name}`,
      );
      this.checkSoloRoundVictory();
    }
  }

  private applySoloDamageToPlayer(
    amount: number,
    attacker: FighterActor | null,
    attackerPos: THREE.Vector3,
    sourceName: string,
  ): void {
    if (this.phase !== 'playing' || !this.playerAlive) return;

    if (this.parryTimer > 0 && sourceName !== 'El Bombası' && sourceName !== 'Flaş Bombası') {
      this.parryTimer = 0;
      this.parryFlash = 1.0;
      this.stats.parries++;
      this.hitstopTimer = 0.055;
      this.sound.playParry();
      this.awardCredits(REWARDS.parry, 'Katana Parry');
      this.pushKillFeed('KATANA PARRY! Mermi yansıtıldı (-32)');

      if (attacker && attacker.alive) {
        this.camera.getWorldPosition(_v1);
        _v2.copy(attacker.pos).add(new THREE.Vector3(0, 1.3, 0));
        this.spawnTracer(_v1, _v2, 0xfef08a);
        this.spawnBurst(_v2.x, _v2.y, _v2.z, 0xfef08a, 14, 8);
        this.applySoloDamageToFighter(
          attacker,
          32,
          false,
          _v2,
          'Katana Yansıtma',
          true,
          this.playerName,
        );
      }
      return;
    }

    this.playerHp = Math.max(0, this.playerHp - amount);
    this.damageFlash = Math.min(1, this.damageFlash + 0.65);
    this.cameraShake = Math.max(this.cameraShake, 0.32);
    this.sound.playHurt();

    const dx = attackerPos.x - this.playerPos.x;
    const dz = attackerPos.z - this.playerPos.z;
    const angleToAttacker = Math.atan2(dx, -dz);
    this.damageAngle = angleToAttacker + this.yaw;

    if (this.playerHp <= 0) {
      this.playerAlive = false;
      this.isAds = false;
      this.viewmodelGroup.visible = false;
      this.pushKillFeed(`${attacker?.name || 'Rakip'} [${sourceName}] ${this.playerName}`);
      this.checkSoloRoundVictory();
    }
  }

  // --- GRENADE PHYSICS ---

  private spawnGrenadeObject(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    ownerTeam: TeamId,
    ownerIsLocal: boolean,
    ownerName: string,
    kind: 'frag' | 'flash' = 'frag',
    ownerBotId?: string,
  ): void {
    const group = new THREE.Group();
    const isFlash = kind === 'flash';
    const body = new THREE.Mesh(
      isFlash ? new THREE.CylinderGeometry(0.11, 0.11, 0.34, 12) : new THREE.SphereGeometry(0.18, 12, 10),
      new THREE.MeshStandardMaterial({
        color: isFlash ? 0xe2e8f0 : 0x1e293b,
        roughness: 0.3,
        metalness: 0.72,
      }),
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(isFlash ? 0.12 : 0.19, 0.038, 8, 16),
      new THREE.MeshBasicMaterial({
        color: isFlash ? 0x38bdf8 : ownerTeam === 'blue' ? 0x38bdf8 : 0xef4444,
      }),
    );
    group.add(body, ring);
    group.position.copy(pos);
    this.scene.add(group);

    this.grenades.push({
      mesh: group,
      pos: pos.clone(),
      vel: vel.clone(),
      fuse: isFlash ? 1.25 : 1.65,
      beepTimer: 0.25,
      ownerTeam,
      ownerIsLocal,
      ownerBotId,
      ownerName,
      kind,
      active: true,
    });
  }

  private throwPlayerGrenade(kind: 'frag' | 'flash' = 'frag'): void {
    const pos = new THREE.Vector3();
    const vel = new THREE.Vector3();
    this.camera.getWorldPosition(pos);
    this.camera.getWorldDirection(_dir);
    pos.addScaledVector(_dir, 0.7);
    vel.copy(_dir).multiplyScalar(kind === 'flash' ? 23 : 21);
    vel.y += 4.5;

    if (this.mode === 'online') {
      this.callbacks.onSendNet({
        type: 'player:grenade',
        pos: [Number(pos.x.toFixed(2)), Number(pos.y.toFixed(2)), Number(pos.z.toFixed(2))],
        vel: [Number(vel.x.toFixed(2)), Number(vel.y.toFixed(2)), Number(vel.z.toFixed(2))],
        kind,
      });
    }

    this.spawnGrenadeObject(pos, vel, this.playerTeam, true, this.playerName, kind);
  }

  private throwBotGrenade(bot: FighterActor, targetPos: THREE.Vector3): void {
    const pos = bot.pos.clone().add(new THREE.Vector3(0, 1.5, 0));
    _dir.copy(targetPos).sub(bot.pos);
    const dist = _dir.length();
    _dir.normalize();
    const vel = _dir.clone().multiplyScalar(Math.min(20, dist * 0.95));
    vel.y += 6.2;

    if (this.mode === 'online' && this.isOnlineHost && bot.isBot) {
      this.callbacks.onSendNet({
        type: 'bot:grenade',
        botId: bot.id,
        pos: [Number(pos.x.toFixed(2)), Number(pos.y.toFixed(2)), Number(pos.z.toFixed(2))],
        vel: [Number(vel.x.toFixed(2)), Number(vel.y.toFixed(2)), Number(vel.z.toFixed(2))],
        kind: 'frag',
      });
    }

    this.spawnGrenadeObject(pos, vel, bot.team, false, bot.name, 'frag', bot.isBot ? bot.id : undefined);
  }

  private updateGrenades(dt: number): void {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      if (!g.active) continue;

      g.fuse -= dt;
      g.beepTimer -= dt;
      if (g.beepTimer <= 0) {
        g.beepTimer = Math.max(0.1, g.fuse * 0.24);
        this.sound.playGrenadeBeep();
      }

      g.vel.y -= GRAVITY * 0.85 * dt;
      g.pos.addScaledVector(g.vel, dt);

      if (g.pos.y < 0.2) {
        g.pos.y = 0.2;
        if (Math.abs(g.vel.y) > 2.2) this.sound.playGrenadeBounce();
        g.vel.y = -g.vel.y * 0.48;
        g.vel.x *= 0.78;
        g.vel.z *= 0.78;
      }

      const b = this.arena.boundsHalf - 0.3;
      if (Math.abs(g.pos.x) > b) {
        g.pos.x = Math.sign(g.pos.x) * b;
        g.vel.x = -g.vel.x * 0.55;
        this.sound.playGrenadeBounce();
      }
      if (Math.abs(g.pos.z) > b) {
        g.pos.z = Math.sign(g.pos.z) * b;
        g.vel.z = -g.vel.z * 0.55;
        this.sound.playGrenadeBounce();
      }
      for (const box of this.arena.colliders) {
        if (
          g.pos.x > box.minX - 0.2 &&
          g.pos.x < box.maxX + 0.2 &&
          g.pos.y > box.minY - 0.2 &&
          g.pos.y < box.maxY + 0.2 &&
          g.pos.z > box.minZ - 0.2 &&
          g.pos.z < box.maxZ + 0.2
        ) {
          if (g.pos.y > box.maxY - 0.35) {
            g.pos.y = box.maxY + 0.2;
            g.vel.y = Math.abs(g.vel.y) * 0.48;
          } else {
            g.vel.x = -g.vel.x * 0.5;
            g.vel.z = -g.vel.z * 0.5;
          }
        }
      }

      g.mesh.position.copy(g.pos);
      g.mesh.rotation.x += dt * 7;
      g.mesh.rotation.z += dt * 5;

      if (g.fuse <= 0) {
        this.detonateGrenade(g);
        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);
      }
    }
  }

  private detonateGrenade(g: ActiveGrenade): void {
    const isFlash = g.kind === 'flash';
    if (isFlash) {
      this.sound.playFlashbang();
      this.spawnBurst(g.pos.x, g.pos.y + 0.3, g.pos.z, 0xffffff, 28, 12);
      this.spawnBurst(g.pos.x, g.pos.y + 0.4, g.pos.z, 0x38bdf8, 18, 9);
      (this.shockwaveMesh.material as THREE.MeshBasicMaterial).color.setHex(0xe0f2fe);
    } else {
      this.sound.playExplosion();
      this.spawnBurst(g.pos.x, g.pos.y + 0.3, g.pos.z, 0xf97316, 26, 13);
      this.spawnBurst(g.pos.x, g.pos.y + 0.4, g.pos.z, 0xfef08a, 14, 10);
      (this.shockwaveMesh.material as THREE.MeshBasicMaterial).color.setHex(0xf97316);
    }

    this.shockwaveMesh.position.copy(g.pos);
    this.shockwaveMesh.visible = true;
    this.shockwaveAge = 0;

    const blastRadius = isFlash ? 11.5 : 7.8;
    const baseDmg = isFlash ? 22 : 78;
    const wName = isFlash ? 'Flaş Bombası' : 'El Bombası';

    if (this.mode === 'online') {
      if (g.ownerIsLocal) {
        for (const f of this.fighters.values()) {
          if (!f.alive || f.team === this.playerTeam) continue;
          const dist = g.pos.distanceTo(_v1.copy(f.pos).add(new THREE.Vector3(0, 1, 0)));
          if (dist < blastRadius) {
            const dmg = Math.max(8, Math.round(baseDmg * (1 - (dist / blastRadius) * 0.65)));
            this.callbacks.onSendNet({
              type: 'player:hit',
              targetId: f.id,
              damage: dmg,
              headshot: false,
              weaponName: wName,
            });
          }
        }
      } else if (g.ownerBotId && this.isOnlineHost) {
        for (const f of this.fighters.values()) {
          if (!f.alive || f.team === g.ownerTeam) continue;
          const dist = g.pos.distanceTo(_v1.copy(f.pos).add(new THREE.Vector3(0, 1, 0)));
          if (dist < blastRadius) {
            const dmg = Math.max(8, Math.round(baseDmg * (1 - (dist / blastRadius) * 0.65)));
            this.callbacks.onSendNet({
              type: 'bot:hit',
              botId: g.ownerBotId,
              targetId: f.id,
              damage: dmg,
              headshot: false,
              weaponName: wName,
            });
          }
        }
        if (this.playerAlive && this.playerTeam !== g.ownerTeam) {
          const distMe = g.pos.distanceTo(_v1.copy(this.playerPos).add(new THREE.Vector3(0, 1, 0)));
          if (distMe < blastRadius) {
            const dmg = Math.max(8, Math.round(baseDmg * (1 - (distMe / blastRadius) * 0.65)));
            this.callbacks.onSendNet({
              type: 'bot:hit',
              botId: g.ownerBotId,
              targetId: this.playerId,
              damage: dmg,
              headshot: false,
              weaponName: wName,
            });
          }
        }
      }
      const distP = g.pos.distanceTo(_v1.copy(this.playerPos).add(new THREE.Vector3(0, 1, 0)));
      if (isFlash && distP < blastRadius && (!g.ownerIsLocal || distP < 5.5)) {
        const strength = (1 - distP / blastRadius) * (g.ownerIsLocal ? 0.55 : 1.0);
        this.blindFlash = Math.min(1, Math.max(this.blindFlash, strength));
      }
      if (distP < 18) {
        this.cameraShake = Math.max(this.cameraShake, distP < blastRadius ? 0.65 : 0.24);
      }
      return;
    }

    // Solo mode blast damage against opposing team (no friendly fire on bots)
    for (const f of this.fighters.values()) {
      if (!f.alive || f.team === g.ownerTeam) continue;
      const dist = g.pos.distanceTo(_v1.copy(f.pos).add(new THREE.Vector3(0, 1, 0)));
      if (dist < blastRadius) {
        const dmg = Math.max(8, Math.round(baseDmg * (1 - (dist / blastRadius) * 0.65)));
        if (isFlash) {
          f.burstPause = Math.max(f.burstPause, 2.3);
          f.sniperCharge = 0;
          f.rig.sniperLaser.visible = false;
        }
        this.applySoloDamageToFighter(f, dmg, false, _v1, wName, g.ownerIsLocal, g.ownerName);
      }
    }

    if (this.playerAlive) {
      const distP = g.pos.distanceTo(_v1.copy(this.playerPos).add(new THREE.Vector3(0, 1, 0)));
      if (isFlash) {
        if (distP < blastRadius && (!g.ownerIsLocal || distP < 5.0)) {
          const strength = (1 - distP / blastRadius) * (g.ownerIsLocal ? 0.5 : 0.95);
          this.blindFlash = Math.min(1, Math.max(this.blindFlash, strength));
          this.cameraShake = Math.max(this.cameraShake, 0.38);
        }
      } else if (distP < blastRadius && (g.ownerTeam !== this.playerTeam || g.ownerIsLocal)) {
        const mult = g.ownerIsLocal ? 0.5 : 0.92;
        const dmg = Math.round(74 * mult * (1 - (distP / blastRadius) * 0.72));
        this.cameraShake = Math.max(this.cameraShake, 0.65);
        this.applySoloDamageToPlayer(dmg, null, g.pos, 'El Bombası');
      } else if (distP < 18) {
        this.cameraShake = Math.max(this.cameraShake, 0.25);
      }
    }
  }

  private clearGrenades(): void {
    for (const g of this.grenades) {
      this.scene.remove(g.mesh);
    }
    this.grenades = [];
  }

  // --- MULTI-FIGHTER TEAM AI (SOLO 1v1 TO 5v5) ---

  private pickCoverNode(fromPos: THREE.Vector3, retreat: boolean): THREE.Vector3 {
    const nodes = this.arena.coverNodes;
    if (nodes.length === 0) return new THREE.Vector3(0, 0, 0);
    let best = nodes[0];
    let bestScore = -9999;
    for (const n of nodes) {
      const dSelf = n.distanceTo(fromPos);
      let score = Math.random() * 8;
      score += retreat ? dSelf * 0.4 : -Math.abs(dSelf - 13) * 0.5 + n.y * 2.2;
      if (score > bestScore) {
        bestScore = score;
        best = n;
      }
    }
    return best;
  }

  private hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    _dir.copy(to).sub(from);
    const dist = _dir.length();
    if (dist < 0.1) return true;
    _dir.divideScalar(dist);
    _raycaster.set(from, _dir);
    _raycaster.far = dist - 0.4;
    const hits = _raycaster.intersectObjects(this.arena.worldMeshes, false);
    return hits.length === 0;
  }

  private findClosestEnemyForBot(bot: FighterActor): {
    isPlayer: boolean;
    fighter: FighterActor | null;
    pos: THREE.Vector3;
    eye: THREE.Vector3;
    dist: number;
  } | null {
    let best: {
      isPlayer: boolean;
      fighter: FighterActor | null;
      pos: THREE.Vector3;
      eye: THREE.Vector3;
      dist: number;
    } | null = null;

    if (bot.team !== this.playerTeam && this.playerAlive) {
      const d = bot.pos.distanceTo(this.playerPos);
      best = {
        isPlayer: true,
        fighter: null,
        pos: this.playerPos,
        eye: new THREE.Vector3(
          this.playerPos.x,
          this.playerPos.y + this.currentEyeHeight - 0.15,
          this.playerPos.z,
        ),
        dist: d,
      };
    }

    for (const other of this.fighters.values()) {
      if (!other.alive || other.team === bot.team) continue;
      const d = bot.pos.distanceTo(other.pos);
      if (!best || d < best.dist) {
        best = {
          isPlayer: false,
          fighter: other,
          pos: other.pos,
          eye: new THREE.Vector3(other.pos.x, other.pos.y + 1.55, other.pos.z),
          dist: d,
        };
      }
    }
    return best;
  }

  private updateAllSoloAI(dt: number): void {
    const diff = DIFFICULTIES[this.difficulty];
    const ramp = 1 + Math.min(0.2, this.scores.blue * 0.04);

    for (const bot of this.fighters.values()) {
      if (!bot.alive || bot.isRemote) continue;
      this.decayFighterHitFlash(bot, dt);

      const target = this.findClosestEnemyForBot(bot);
      if (!target) {
        bot.rig.sniperLaser.visible = false;
        continue;
      }

      const botEye = _v1.copy(bot.pos).add(new THREE.Vector3(0, 1.6, 0));
      const hasLos = this.hasLineOfSight(botEye, target.eye);

      if (hasLos) bot.losTimer += dt;
      else bot.losTimer = Math.max(0, bot.losTimer - dt * 1.5);

      const lookTarget = hasLos ? target.pos : bot.targetNode;
      const desiredYaw = Math.atan2(lookTarget.x - bot.pos.x, lookTarget.z - bot.pos.z);
      let diffYaw = desiredYaw - bot.yaw;
      while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
      while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
      bot.yaw += diffYaw * Math.min(1, dt * 10);

      if (bot.healTimer > 0) {
        bot.healTimer -= dt;
        bot.telegraph = 'healing';
        bot.rig.shieldAura.visible = true;
        bot.rig.shieldAura.rotation.y += dt * 3;
        if (bot.healTimer <= 0) {
          bot.rig.shieldAura.visible = false;
          bot.telegraph = 'none';
          if (this.mode === 'online' && this.isOnlineHost && bot.isBot) {
            this.callbacks.onSendNet({
              type: 'bot:heal',
              botId: bot.id,
              amount: 38,
            });
          } else {
            bot.hp = Math.min(bot.maxHp, bot.hp + 38);
            this.spawnBurst(bot.pos.x, bot.pos.y + 1.2, bot.pos.z, 0x10b981, 8, 5);
          }
        }
      } else if (bot.hp < 36 && bot.healsLeft > 0 && !hasLos) {
        bot.healsLeft--;
        bot.healTimer = 1.4;
        bot.targetNode.copy(this.pickCoverNode(bot.pos, true));
      }

      bot.nodeTimer -= dt;
      bot.strafeTimer -= dt;
      bot.jumpCooldown = Math.max(0, bot.jumpCooldown - dt);

      if (bot.nodeTimer <= 0 || bot.pos.distanceTo(bot.targetNode) < 2.1) {
        bot.targetNode.copy(this.pickCoverNode(bot.pos, bot.hp < 40));
        bot.nodeTimer = 2.1 + Math.random() * 1.8;
      }

      if (bot.strafeTimer <= 0) {
        bot.strafeDir = Math.random() > 0.5 ? 1 : -1;
        bot.strafeTimer = (0.65 + Math.random() * 0.9) / diff.strafeAgility;
      }

      _v3.set(0, 0, 0);
      if (hasLos && bot.healTimer <= 0) {
        const toX = (target.pos.x - bot.pos.x) / Math.max(0.1, target.dist);
        const toZ = (target.pos.z - bot.pos.z) / Math.max(0.1, target.dist);
        const strafeX = -toZ * bot.strafeDir;
        const strafeZ = toX * bot.strafeDir;
        const push = target.dist > 17 ? 0.65 : target.dist < 7 ? -0.65 : 0.1;
        _v3.set(strafeX + toX * push, 0, strafeZ + toZ * push).normalize();

        if (bot.grounded && bot.jumpCooldown <= 0 && Math.random() < dt * 0.55 * diff.strafeAgility) {
          bot.vel.y = 10.2;
          bot.grounded = false;
          bot.jumpCooldown = 2.3;
        }
      } else {
        _v3.copy(bot.targetNode).sub(bot.pos);
        _v3.y = 0;
        if (_v3.lengthSq() > 0.1) _v3.normalize();
      }

      // Soft separation from allied fighters so squads fan out realistically
      for (const other of this.fighters.values()) {
        if (other === bot || !other.alive) continue;
        const sx = bot.pos.x - other.pos.x;
        const sz = bot.pos.z - other.pos.z;
        const dSq = sx * sx + sz * sz;
        if (dSq > 0.01 && dSq < 4.5) {
          const inv = 1 / Math.sqrt(dSq);
          _v3.x += sx * inv * 0.7;
          _v3.z += sz * inv * 0.7;
        }
      }
      if (_v3.lengthSq() > 0.01) _v3.normalize();

      const moveSpeed = diff.moveSpeed * (bot.sniperCharge > 0 ? 0.45 : 1.0);
      bot.vel.x = THREE.MathUtils.damp(bot.vel.x, _v3.x * moveSpeed, 9, dt);
      bot.vel.z = THREE.MathUtils.damp(bot.vel.z, _v3.z * moveSpeed, 9, dt);
      bot.vel.y -= GRAVITY * dt;

      this.moveCharacterWithCollision(bot.pos, bot.vel, 0.55, 2.0, dt, (g) => {
        bot.grounded = g;
      });

      for (const pad of this.arena.jumpPads) {
        const dx = bot.pos.x - pad.x;
        const dz = bot.pos.z - pad.z;
        if (dx * dx + dz * dz < pad.radius * pad.radius && Math.abs(bot.pos.y - pad.y) < 1.2) {
          bot.vel.y = pad.boostY;
          bot.grounded = false;
        }
      }

      bot.sniperCooldown = Math.max(0, bot.sniperCooldown - dt);
      bot.grenadeCooldown = Math.max(0, bot.grenadeCooldown - dt);
      bot.fireCooldown = Math.max(0, bot.fireCooldown - dt);

      if (bot.healTimer <= 0) {
        if (bot.sniperCharge > 0) {
          bot.sniperCharge -= dt;
          bot.telegraph = 'sniper';
          bot.rig.sniperLaser.visible = true;

          const muzzleWorld = new THREE.Vector3();
          bot.rig.muzzlePoint.getWorldPosition(muzzleWorld);
          const posAttr = bot.rig.sniperLaser.geometry.getAttribute(
            'position',
          ) as THREE.BufferAttribute;
          posAttr.setXYZ(0, muzzleWorld.x, muzzleWorld.y, muzzleWorld.z);
          posAttr.setXYZ(1, target.eye.x, target.eye.y - 0.12, target.eye.z);
          posAttr.needsUpdate = true;

          if (!hasLos) {
            bot.sniperCharge = 0;
            bot.rig.sniperLaser.visible = false;
            bot.telegraph = 'none';
          } else if (bot.sniperCharge <= 0) {
            bot.rig.sniperLaser.visible = false;
            bot.telegraph = 'none';
            this.fireBotShot(bot, muzzleWorld, target, true, diff.accuracy * ramp);
          }
        } else if (
          hasLos &&
          bot.sniperCooldown <= 0 &&
          target.dist > 15 &&
          bot.losTimer > diff.reactionTime
        ) {
          bot.sniperCharge = 0.72;
          bot.sniperCooldown = 8.0 / diff.fireRateMult;
        } else if (bot.grenadeCooldown <= 0 && target.dist > 10 && target.dist < 25) {
          bot.grenadeCooldown = 12.5;
          this.throwBotGrenade(bot, target.pos);
        } else if (hasLos && bot.losTimer > diff.reactionTime) {
          if (bot.burstPause > 0) {
            bot.burstPause -= dt;
          } else if (bot.fireCooldown <= 0) {
            const muzzleWorld = new THREE.Vector3();
            bot.rig.muzzlePoint.getWorldPosition(muzzleWorld);
            this.fireBotShot(bot, muzzleWorld, target, false, diff.accuracy * ramp);
            bot.fireCooldown = 0.21 / diff.fireRateMult;
            bot.burstLeft--;
            if (bot.burstLeft <= 0) {
              bot.burstLeft = 3 + Math.floor(Math.random() * 3);
              bot.burstPause = 0.62 / diff.fireRateMult;
            }
          }
        }
      }

      bot.rig.root.position.copy(bot.pos);
      bot.rig.root.rotation.y = bot.yaw;

      const spd = Math.hypot(bot.vel.x, bot.vel.z);
      this.animateFighterLocomotionAndCombat(bot, spd, bot.grounded, false, dt);
    }
  }

  private fireBotShot(
    bot: FighterActor,
    muzzle: THREE.Vector3,
    target: {
      isPlayer: boolean;
      fighter: FighterActor | null;
      pos: THREE.Vector3;
      eye: THREE.Vector3;
    },
    isHeavySniper: boolean,
    accuracy: number,
  ): void {
    bot.shootKick = isHeavySniper ? 1.0 : 0.68;
    bot.muzzleFlashTimer = 0.058;
    bot.rig.gunMuzzleFlash.visible = true;
    bot.rig.gunMuzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    bot.rig.gunMuzzleFlash.scale.setScalar(isHeavySniper ? 1.9 : 1.3);

    const distToCam = muzzle.distanceTo(this.camera.position);
    const vol = THREE.MathUtils.clamp(0.82 - distToCam / 55, 0.16, 0.72);
    this.sound.playShoot(isHeavySniper ? 'sniper' : 'ar', vol);

    const targetSpeed = target.isPlayer
      ? Math.hypot(this.playerVel.x, this.playerVel.z)
      : target.fighter
        ? Math.hypot(target.fighter.vel.x, target.fighter.vel.z)
        : 0;
    const evasionPenalty = targetSpeed > 12 ? 0.22 : targetSpeed > 6 ? 0.1 : 0;
    const hitChance = THREE.MathUtils.clamp(
      (isHeavySniper ? accuracy * 0.68 : accuracy * 0.48) - evasionPenalty,
      0.12,
      0.82,
    );

    const hits = Math.random() < hitChance;
    const endPoint = target.eye.clone();
    if (!hits) {
      endPoint.x += (Math.random() > 0.5 ? 1 : -1) * (0.85 + Math.random() * 1.1);
      endPoint.y += (Math.random() - 0.5) * 1.1;
    }

    const tracerColor =
      bot.team === 'blue' ? 0x38bdf8 : isHeavySniper ? 0xff2a2a : 0xf97316;
    this.spawnTracer(muzzle, endPoint, tracerColor);

    if (this.mode === 'online' && this.isOnlineHost && bot.isBot) {
      this.callbacks.onSendNet({
        type: 'bot:shoot',
        botId: bot.id,
        weaponId: isHeavySniper ? 'sniper' : 'ar',
        from: [Number(muzzle.x.toFixed(2)), Number(muzzle.y.toFixed(2)), Number(muzzle.z.toFixed(2))],
        to: [Number(endPoint.x.toFixed(2)), Number(endPoint.y.toFixed(2)), Number(endPoint.z.toFixed(2))],
        colorHex: tracerColor,
      });
    }

    if (hits) {
      const dmg = isHeavySniper ? 34 : 11;
      const wName = isHeavySniper ? 'Keskin Nişancı' : 'Taarruz Tüfeği';
      if (this.mode === 'online' && this.isOnlineHost && bot.isBot) {
        const targetId = target.isPlayer ? this.playerId : target.fighter?.id;
        if (targetId) {
          this.callbacks.onSendNet({
            type: 'bot:hit',
            botId: bot.id,
            targetId,
            damage: dmg,
            headshot: false,
            weaponName: wName,
          });
        }
      } else if (target.isPlayer) {
        this.applySoloDamageToPlayer(dmg, bot, bot.pos, wName);
      } else if (target.fighter) {
        this.applySoloDamageToFighter(target.fighter, dmg, false, endPoint, wName, false, bot.name);
      }
    } else {
      this.spawnBurst(endPoint.x, endPoint.y, endPoint.z, 0xfef08a, 3, 4);
    }
  }

  // --- CAMERA & VIEWMODEL KINEMATICS ---

  private updateCameraTransform(dt: number): void {
    if (!this.playerAlive && this.phase === 'playing') {
      // 3rd-person spectator camera following a live teammate
      let ally: FighterActor | null = null;
      for (const f of this.fighters.values()) {
        if (f.alive && f.team === this.playerTeam) {
          ally = f;
          break;
        }
      }
      if (ally) {
        this.spectatingName = ally.name;
        const radius = 5.4;
        const targetCamX = ally.pos.x - Math.sin(ally.yaw) * radius;
        const targetCamY = ally.pos.y + 3.4;
        const targetCamZ = ally.pos.z - Math.cos(ally.yaw) * radius;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 7, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 7, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 7, dt);
        this.camera.lookAt(ally.pos.x, ally.pos.y + 1.5, ally.pos.z);
        return;
      } else {
        this.spectatingName = '';
        this.camera.position.set(
          Math.sin(this.spectatorAngle) * 18,
          12,
          Math.cos(this.spectatorAngle) * 18,
        );
        this.camera.lookAt(0, 2, 0);
        return;
      }
    }

    const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.14;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.14;

    const bobScale = (1 - this.adsBlend * 0.78) * this.walkIntensity;
    const camBobY = -Math.abs(Math.sin(this.walkBobPhase)) * 0.056 * bobScale;
    const camBobLateral = Math.cos(this.walkBobPhase) * 0.026 * bobScale;
    const stepRoll = Math.cos(this.walkBobPhase) * 0.0085 * bobScale;
    const landCamDip = this.landingDip * 0.55;

    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);

    this.camera.position.set(
      this.playerPos.x + cosY * camBobLateral + shakeX,
      this.playerPos.y + this.currentEyeHeight + camBobY + landCamDip + shakeY,
      this.playerPos.z - sinY * camBobLateral,
    );

    _euler.set(
      this.pitch + this.recoilPitch * 0.09,
      this.yaw,
      this.cameraRoll + stepRoll + this.recoilRoll * 0.04,
      'YXZ',
    );
    this.camera.quaternion.setFromEuler(_euler);
  }

  private updateViewmodel(dt: number): void {
    const rig = this.activeViewmodel;
    if (!rig) return;

    const weapon = this.getActiveWeapon();
    const fullyScoped = weapon.rightClickAction === 'scope' && this.adsBlend > 0.72;
    this.viewmodelGroup.visible = !fullyScoped && this.phase !== 'title' && this.playerAlive;

    const targetPos = _v1.lerpVectors(rig.basePos, rig.adsPos, this.adsBlend);
    const adsDamp = 1 - this.adsBlend * 0.84;

    // Weighted figure-8 walk bob + subtle idle breathing + landing dip
    const bobAmp = adsDamp * this.walkIntensity;
    const bobX = Math.cos(this.walkBobPhase) * 0.02 * bobAmp;
    const bobY = Math.sin(this.walkBobPhase * 2) * 0.015 * bobAmp;
    const bobPitch = Math.sin(this.walkBobPhase * 2) * 0.022 * bobAmp;
    const bobRoll = Math.cos(this.walkBobPhase) * 0.036 * bobAmp;
    const idleBreathY = Math.sin(this.animClock * 2.3) * 0.0032 * adsDamp;
    const equipDrop = -this.equipAnim * 0.16;
    const equipRotX = -this.equipAnim * 0.45;
    const landDrop = this.landingDip * 0.24 * adsDamp;

    let reloadDrop = 0;
    let reloadRotX = 0;
    let reloadRotZ = 0;
    if (this.isReloading) {
      const progress = 1 - this.reloadTimer / Math.max(0.01, this.reloadDuration);
      const curve = Math.sin(progress * Math.PI);
      reloadDrop = -0.17 * curve;
      reloadRotX = -0.52 * curve;
      reloadRotZ = 0.28 * curve;
    }

    // Mechanical weapon cycling (Sniper bolt, Shotgun pump, AR/Uzi bolt, Revolver cylinder/hammer)
    let mechRotX = 0;
    let mechRotZ = 0;
    if (rig.boltPart && rig.boltRestZ !== undefined) {
      if (weapon.id === 'sniper') {
        if (this.actionWeaponId === 'sniper' && this.actionAnimTimer > 0) {
          const p = 1 - this.actionAnimTimer / Math.max(0.01, this.actionAnimDuration);
          let lift = 0;
          let pull = 0;
          if (p > 0.2 && p <= 0.38) {
            lift = (p - 0.2) / 0.18;
          } else if (p > 0.38 && p <= 0.62) {
            lift = 1;
            pull = (p - 0.38) / 0.24;
          } else if (p > 0.62 && p <= 0.84) {
            lift = 1;
            pull = 1 - (p - 0.62) / 0.22;
          } else if (p > 0.84) {
            lift = 1 - (p - 0.84) / 0.16;
          }
          rig.boltPart.rotation.z = lift * 0.95;
          rig.boltPart.position.z = rig.boltRestZ + pull * 0.11;
          mechRotZ = lift * 0.16;
          mechRotX = pull * 0.06;
        } else {
          rig.boltPart.rotation.z = THREE.MathUtils.damp(rig.boltPart.rotation.z, 0, 18, dt);
          rig.boltPart.position.z = THREE.MathUtils.damp(
            rig.boltPart.position.z,
            rig.boltRestZ,
            18,
            dt,
          );
        }
      } else {
        // AR / Uzi fast reciprocating bolt
        rig.boltPart.position.z = rig.boltRestZ + this.boltKick * 0.085;
      }
    }

    if (rig.pumpPart && rig.pumpRestZ !== undefined) {
      if (this.actionWeaponId === 'shotgun' && this.actionAnimTimer > 0) {
        const p = 1 - this.actionAnimTimer / Math.max(0.01, this.actionAnimDuration);
        let rack = 0;
        if (p > 0.22 && p <= 0.58) {
          rack = (p - 0.22) / 0.36;
        } else if (p > 0.58) {
          rack = Math.max(0, 1 - (p - 0.58) / 0.42);
        }
        rig.pumpPart.position.z = rig.pumpRestZ + rack * 0.13;
        mechRotX = rack * 0.12;
        mechRotZ = -rack * 0.14;
      } else {
        rig.pumpPart.position.z = THREE.MathUtils.damp(
          rig.pumpPart.position.z,
          rig.pumpRestZ,
          20,
          dt,
        );
      }
    }

    if (rig.cylinderPart) {
      this.revolverCylAngle = THREE.MathUtils.damp(
        this.revolverCylAngle,
        this.revolverCylTarget,
        22,
        dt,
      );
      rig.cylinderPart.rotation.z = this.revolverCylAngle;
    }

    if (rig.hammerPart) {
      rig.hammerPart.rotation.x = -0.2 - this.hammerKick * 0.68;
    }

    if (rig.spinBarrelPart) {
      rig.spinBarrelPart.rotation.z += this.barrelSpinVel * dt;
    }

    if (rig.leftGunGroup && rig.rightGunGroup) {
      rig.leftGunGroup.position.z = this.leftPistolKick * 0.075;
      rig.leftGunGroup.rotation.x = this.leftPistolKick * 0.28;
      rig.rightGunGroup.position.z = this.rightPistolKick * 0.075;
      rig.rightGunGroup.rotation.x = this.rightPistolKick * 0.28;
    }

    // Upgraded 3-phase melee slash arc (wind-up -> fast diagonal cleave -> follow-through)
    let swingRotX = 0;
    let swingRotY = 0;
    let swingRotZ = 0;
    let swingPosX = 0;
    let swingPosY = 0;
    let swingPosZ = 0;
    if (this.meleeSwingTimer > 0) {
      const p = 1 - this.meleeSwingTimer / 0.32;
      if (p < 0.22) {
        const w = p / 0.22;
        swingPosX = w * 0.11;
        swingPosY = w * 0.09;
        swingRotY = -w * 0.45;
        swingRotZ = -w * 0.35;
      } else if (p < 0.62) {
        const s = (p - 0.22) / 0.4;
        const ease = 1 - (1 - s) * (1 - s) * (1 - s);
        swingPosX = THREE.MathUtils.lerp(0.11, -0.34, ease);
        swingPosY = THREE.MathUtils.lerp(0.09, -0.1, ease);
        swingPosZ = -Math.sin(s * Math.PI) * 0.16;
        swingRotX = -ease * 0.55;
        swingRotY = THREE.MathUtils.lerp(-0.45, 1.65, ease);
        swingRotZ = THREE.MathUtils.lerp(-0.35, 1.15, ease);
      } else {
        const r = (p - 0.62) / 0.38;
        const inv = 1 - r * r;
        swingPosX = -0.34 * inv;
        swingPosY = -0.1 * inv;
        swingRotX = -0.55 * inv;
        swingRotY = 1.65 * inv;
        swingRotZ = 1.15 * inv;
      }
    } else if (this.parryTimer > 0) {
      swingRotZ = 1.15;
      swingPosX = -0.26;
      swingPosY = 0.04;
    }

    const desiredX = targetPos.x + bobX + this.swayX * adsDamp + swingPosX;
    const desiredY =
      targetPos.y + bobY + idleBreathY + landDrop + this.swayY * adsDamp + equipDrop + reloadDrop + swingPosY;
    const desiredZ = targetPos.z + this.recoilZ + swingPosZ;

    rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, desiredX, 22, dt);
    rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, desiredY, 22, dt);
    rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, desiredZ, 28, dt);

    const baseRx = weapon.kind === 'melee' ? 0.28 : 0;
    const baseRy = weapon.kind === 'melee' ? -0.25 : 0;
    const baseRz = weapon.kind === 'melee' ? 0.2 : 0;
    const strafeWeaponRoll = -this.strafeInput * 0.055 * adsDamp;

    rig.root.rotation.x = THREE.MathUtils.damp(
      rig.root.rotation.x,
      baseRx + this.recoilPitch + bobPitch + equipRotX + reloadRotX + mechRotX + swingRotX,
      24,
      dt,
    );
    rig.root.rotation.y = THREE.MathUtils.damp(
      rig.root.rotation.y,
      baseRy + this.recoilYaw - this.swayX * 1.45 * adsDamp + swingRotY,
      22,
      dt,
    );
    rig.root.rotation.z = THREE.MathUtils.damp(
      rig.root.rotation.z,
      baseRz +
        this.recoilRoll +
        bobRoll +
        strafeWeaponRoll +
        reloadRotZ +
        mechRotZ +
        swingRotZ +
        (this.isSliding ? 0.16 : 0),
      22,
      dt,
    );
  }

  // --- FX HELPERS ---

  private spawnTracer(
    start: THREE.Vector3,
    end: THREE.Vector3,
    colorHex: number,
    radius = 0.018,
  ): void {
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;
    const geo = new THREE.CylinderGeometry(radius, radius, dist, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: radius > 0.03 ? 0.98 : 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    _dir.copy(end).sub(start).normalize();
    mesh.quaternion.setFromUnitVectors(_up, _dir);
    this.scene.add(mesh);
    const life = radius > 0.03 ? 0.22 : 0.12;
    this.tracers.push({ mesh, life, maxLife: life });
  }

  private updateTracers(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = (t.life / t.maxLife) * 0.85;
      }
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed: number,
  ): void {
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.pos.set(x, y, z);
        p.vel.set(
          (Math.random() - 0.5) * speed * 1.8,
          Math.random() * speed * 1.1 + 1.5,
          (Math.random() - 0.5) * speed * 1.8,
        );
        p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        p.rotVel.set(Math.random() * 9, Math.random() * 9, Math.random() * 9);
        const sc = 0.65 + Math.random() * 0.95;
        p.scaleX = sc;
        p.scaleY = sc;
        p.scaleZ = sc;
        p.maxLife = 0.35 + Math.random() * 0.45;
        p.life = p.maxLife;
        p.color.setHex(colorHex);
        p.gravity = 22;
        spawned++;
      }
    }
  }

  private spawnMuzzleSmoke(origin: THREE.Vector3, count: number): void {
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.pos.copy(origin);
        p.vel.set(
          (Math.random() - 0.5) * 0.9,
          0.45 + Math.random() * 0.55,
          (Math.random() - 0.5) * 0.9,
        );
        p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        p.rotVel.set(2.2, 2.5, 2.0);
        const sc = 0.32 + Math.random() * 0.28;
        p.scaleX = sc;
        p.scaleY = sc;
        p.scaleZ = sc;
        p.maxLife = 0.28 + Math.random() * 0.18;
        p.life = p.maxLife;
        p.color.setHex(0xcbd5e1);
        p.gravity = -1.6;
        spawned++;
      }
    }
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
      } else {
        p.vel.y -= p.gravity * dt;
        p.pos.addScaledVector(p.vel, dt);
        if (p.pos.y < 0.08) {
          p.pos.y = 0.08;
          p.vel.y = Math.abs(p.vel.y) * 0.4;
          p.vel.x *= 0.7;
          p.vel.z *= 0.7;
        }
        p.rot.addScaledVector(p.rotVel, dt);
        const f = p.life / p.maxLife;
        _euler.set(p.rot.x, p.rot.y, p.rot.z);
        _quat.setFromEuler(_euler);
        _scale.set(p.scaleX * f, p.scaleY * f, p.scaleZ * f);
        _mat4.compose(p.pos, _quat, _scale);
        this.particleMesh.setMatrixAt(i, _mat4);
        this.particleMesh.setColorAt(i, p.color);
      }
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateShockwave(dt: number): void {
    if (!this.shockwaveMesh.visible) return;
    this.shockwaveAge += dt * 3.2;
    if (this.shockwaveAge >= 1) {
      this.shockwaveMesh.visible = false;
    } else {
      const s = 0.6 + this.shockwaveAge * 7.2;
      this.shockwaveMesh.scale.setScalar(s);
      (this.shockwaveMesh.material as THREE.MeshBasicMaterial).opacity =
        (1 - this.shockwaveAge) * 0.55;
    }
  }

  private spawnPopup(
    amount: number,
    headshot: boolean,
    screenX: number,
    screenY: number,
    heal = false,
  ): void {
    this.popups.push({
      id: this.nextPopupId++,
      amount,
      headshot,
      screenX: THREE.MathUtils.clamp(screenX + (Math.random() - 0.5) * 4, 15, 85),
      screenY: THREE.MathUtils.clamp(screenY, 15, 80),
      age: 0,
      heal,
    });
    if (this.popups.length > 8) this.popups.shift();
  }

  private updatePopups(dt: number): void {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].age += dt * 1.45;
      this.popups[i].screenY -= dt * 8;
      if (this.popups[i].age >= 1) {
        this.popups.splice(i, 1);
      }
    }
  }

  // --- HUD SNAPSHOT EMISSION ---

  private emitHud(): void {
    const markers: FighterHudMarker[] = [];
    if (this.phase === 'playing') {
      for (const f of this.fighters.values()) {
        if (!f.alive) continue;
        const isEnemy = f.team !== this.playerTeam;
        _v4.copy(f.pos).add(new THREE.Vector3(0, 2.55, 0));
        const dist = _v4.distanceTo(this.camera.position);
        _v4.project(this.camera);
        if (_v4.z < 1 && _v4.x >= -1.02 && _v4.x <= 1.02 && _v4.y >= -1.02 && _v4.y <= 1.02) {
          const eye = _v1.copy(f.pos).add(new THREE.Vector3(0, 1.5, 0));
          // Teammates always visible on HUD; enemies only when in line of sight
          const visible = !isEnemy || this.hasLineOfSight(this.camera.position, eye);
          if (visible) {
            markers.push({
              id: f.id,
              name: f.name,
              team: f.team,
              isEnemy,
              hp: Math.ceil(f.hp),
              maxHp: f.maxHp,
              x: ((_v4.x + 1) / 2) * 100,
              y: ((-_v4.y + 1) / 2) * 100,
              distance: Math.round(dist),
              telegraph: f.telegraph,
            });
          }
        }
      }
    }

    const weapon = this.getActiveWeapon();
    const moveFactor = Math.min(1, Math.hypot(this.playerVel.x, this.playerVel.z) / 11);
    const crosshairSpread = Math.round(
      (weapon.spreadHip * 420 + moveFactor * 10 + this.recoilOffset * 90) *
        (1 - this.adsBlend * 0.72),
    );

    const toasts: CoinToast[] = this.coinToasts.map((t) => ({
      id: t.id,
      amount: t.amount,
      reason: t.reason,
    }));

    const counts = this.countTeamStatus();
    const myTeamScore = this.playerTeam === 'blue' ? this.scores.blue : this.scores.red;
    const enemyTeamScore = this.playerTeam === 'blue' ? this.scores.red : this.scores.blue;

    const myTeamRoster: TeamRosterMember[] = [
      {
        id: this.playerId,
        name: this.playerName,
        team: this.playerTeam,
        faceIndex: this.playerFaceIndex,
        appearance: { ...this.playerAppearance },
        hp: Math.max(0, Math.ceil(this.playerHp)),
        maxHp: this.playerMaxHp,
        alive: this.playerAlive,
        isLocal: true,
        hitFlash: this.damageFlash > 0.25,
      },
    ];
    const enemyTeamRoster: TeamRosterMember[] = [];

    const sortedFighters = Array.from(this.fighters.values()).sort(
      (a, b) => a.slotIndex - b.slotIndex,
    );
    for (const f of sortedFighters) {
      const entry: TeamRosterMember = {
        id: f.id,
        name: f.name,
        team: f.team,
        faceIndex: f.faceIndex,
        appearance: { ...f.appearance },
        hp: f.alive ? Math.max(0, Math.ceil(f.hp)) : 0,
        maxHp: f.maxHp,
        alive: f.alive,
        isLocal: false,
        hitFlash: f.hitFlash > 0,
      };
      if (f.team === this.playerTeam) {
        myTeamRoster.push(entry);
      } else {
        enemyTeamRoster.push(entry);
      }
    }

    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      teamSize: this.teamSize,
      playerTeam: this.playerTeam,
      playerName: this.playerName,
      playerFaceIndex: this.playerFaceIndex,
      playerAppearance: { ...this.playerAppearance },
      playerAlive: this.playerAlive,
      spectatingName: this.spectatingName,
      playerHp: Math.ceil(this.playerHp),
      playerMaxHp: this.playerMaxHp,
      blueAlive: counts.blueAlive,
      blueTotal: counts.blueTotal,
      redAlive: counts.redAlive,
      redTotal: counts.redTotal,
      myTeamRoster,
      enemyTeamRoster,
      markers,
      myTeamScore,
      enemyTeamScore,
      roundsToWin: ROUNDS_TO_WIN,
      roundNumber: this.roundNumber,
      roundTimer: Math.ceil(this.roundTimer),
      countdownTimer: Math.ceil(this.countdownTimer),
      roundBanner: { ...this.roundBanner },
      activeSlot: this.activeSlot,
      loadout: { ...this.loadout },
      ammo: [...this.ammo] as [number, number, number, number],
      maxAmmo: [...this.maxAmmo] as [number, number, number, number],
      isReloading: this.isReloading,
      reloadProgress: this.isReloading
        ? 1 - this.reloadTimer / Math.max(0.01, this.reloadDuration)
        : 0,
      isAds: this.isAds,
      isScoped: weapon.rightClickAction === 'scope' && this.adsBlend > 0.72,
      isSliding: this.isSliding,
      isParrying: this.parryTimer > 0,
      slideCharge: 1 - Math.min(1, this.slideCooldown / 1.05),
      dashCooldown: 1 - Math.min(1, this.dashCooldown / 1.9),
      crosshairSpread: Math.max(4, Math.min(44, crosshairSpread)),
      hitmarker: { ...this.hitmarker },
      damageFlash: this.damageFlash,
      damageAngle: this.damageAngle,
      healFlash: this.healFlash,
      parryFlash: this.parryFlash,
      blindFlash: this.blindFlash,
      popups: this.popups.map((p) => ({ ...p })),
      pointerLocked: this.pointerLocked,
      killFeed: this.killFeed.map((k) => k.text),
      stats: { ...this.stats },
      mapId: this.mapId,
      mapVote: {
        ...this.mapVote,
        options: [...this.mapVote.options],
        votes: { ...this.mapVote.votes },
      },
      difficulty: this.difficulty,
      muted: this.sound.isMuted(),
      credits: this.credits,
      equippedDance: this.equippedDance,
      coinToasts: toasts,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onWebGlContextLost);

    this.clearFighters();
    if (this.showcaseFaceTexture) {
      this.showcaseFaceTexture.dispose();
      this.showcaseFaceTexture = null;
    }
    if (this.ambientPoints) {
      this.ambientPoints.geometry.dispose();
      (this.ambientPoints.material as THREE.Material).dispose();
    }
    if (this.composer) {
      this.composer.dispose();
    }
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
