import * as THREE from 'three';
import { MapId } from './types';
import { ProceduralTextureSet } from './textures';

export interface ArenaBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  steppable?: boolean;
}

export interface JumpPad {
  x: number;
  y: number;
  z: number;
  radius: number;
  boostY: number;
  ringMesh: THREE.Mesh;
}

export interface BuiltArena {
  root: THREE.Group;
  colliders: ArenaBox[];
  worldMeshes: THREE.Object3D[];
  jumpPads: JumpPad[];
  coverNodes: THREE.Vector3[];
  blueSpawns: THREE.Vector3[];
  redSpawns: THREE.Vector3[];
  boundsHalf: number;
  waterTexture?: THREE.CanvasTexture;
  cloudGroup?: THREE.Group;
}

export function buildArena(mapId: MapId, textures: ProceduralTextureSet): BuiltArena {
  const root = new THREE.Group();
  const colliders: ArenaBox[] = [];
  const worldMeshes: THREE.Object3D[] = [];
  const jumpPads: JumpPad[] = [];
  const coverNodes: THREE.Vector3[] = [];
  const boundsHalf = 30;

  const floorTexMap: Record<MapId, THREE.CanvasTexture> = {
    arena: textures.arenaFloor,
    rooftop: textures.rooftopFloor,
    docks: textures.dockFloor,
    desert: textures.desertFloor,
    snow: textures.snowFloor,
    factory: textures.factoryFloor,
  };

  // Paired PBR materials with real tangent-space normal maps & roughness variation
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTexMap[mapId],
    normalMap: textures.floorNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.floorRoughness,
    roughness: mapId === 'snow' ? 0.72 : mapId === 'factory' ? 0.7 : 0.84,
    metalness: mapId === 'factory' ? 0.22 : 0.05,
    envMapIntensity: mapId === 'snow' ? 0.55 : 0.48,
  });

  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.wallConcrete,
    normalMap: textures.wallNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.78,
    metalness: 0.05,
    envMapIntensity: 0.48,
  });

  const sandstoneMat = new THREE.MeshStandardMaterial({
    map: textures.sandstoneWall,
    normalMap: textures.sandstoneNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.88,
    metalness: 0.03,
    envMapIntensity: 0.42,
  });

  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.brickWall,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.84,
    metalness: 0.06,
    envMapIntensity: 0.48,
  });

  const snowWallMat = new THREE.MeshStandardMaterial({
    map: textures.snowWall,
    normalMap: textures.wallNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.66,
    metalness: 0.16,
    envMapIntensity: 0.55,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1b2434,
    normalMap: textures.gunMetalNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.36,
    metalness: 0.68,
    envMapIntensity: 1.25,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    map: textures.steelPlate,
    normalMap: textures.steelPlateNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.32,
    metalness: 0.82,
    envMapIntensity: 1.35,
  });

  const blueTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d4ed8,
    roughness: 0.26,
    metalness: 0.32,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.2,
  });

  const redTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    roughness: 0.26,
    metalness: 0.32,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.2,
  });

  // HDR emissive neon strips (intensity > 1.0 triggers crisp Rivals bloom on GPU)
  const blueNeonMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.85,
    roughness: 0.2,
    metalness: 0.1,
    toneMapped: false,
  });

  const redNeonMat = new THREE.MeshStandardMaterial({
    color: 0xfb7185,
    emissive: 0xf43f5e,
    emissiveIntensity: 1.85,
    roughness: 0.2,
    metalness: 0.1,
    toneMapped: false,
  });

  const amberNeonMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.7,
    roughness: 0.2,
    metalness: 0.1,
    toneMapped: false,
  });

  const crateMat = new THREE.MeshStandardMaterial({
    map: textures.crateWood,
    normalMap: textures.crateNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.82,
    metalness: 0.06,
    envMapIntensity: 0.75,
  });

  const containerRedMat = new THREE.MeshStandardMaterial({
    map: textures.containerRed,
    normalMap: textures.containerNormal,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: 0.38,
    metalness: 0.58,
    envMapIntensity: 1.15,
  });

  const containerBlueMat = new THREE.MeshStandardMaterial({
    map: textures.containerBlue,
    normalMap: textures.containerNormal,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: 0.38,
    metalness: 0.58,
    envMapIntensity: 1.15,
  });

  const containerAmberMat = new THREE.MeshStandardMaterial({
    map: textures.containerAmber,
    normalMap: textures.containerNormal,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: 0.38,
    metalness: 0.58,
    envMapIntensity: 1.15,
  });

  const hazardMat = new THREE.MeshStandardMaterial({
    map: textures.hazardStripe,
    roughness: 0.52,
    metalness: 0.22,
  });

  const addSolidBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    steppable = false,
    addCollider = true,
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    if (addCollider) {
      worldMeshes.push(mesh);
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y,
        maxY: y + h,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        steppable,
      });
    }
    return mesh;
  };

  const addCylinderPillar = (
    radius: number,
    h: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
  ) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, h, 24), mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);

    // Base & capital collar rings for architectural realism (non-colliding visual trim)
    const collarGeo = new THREE.CylinderGeometry(radius * 1.12, radius * 1.16, 0.32, 24);
    const baseCollar = new THREE.Mesh(collarGeo, darkTrimMat);
    baseCollar.position.set(x, y + 0.16, z);
    baseCollar.receiveShadow = true;
    const topCollar = new THREE.Mesh(collarGeo, darkTrimMat);
    topCollar.position.set(x, y + h - 0.16, z);
    root.add(baseCollar, topCollar);

    worldMeshes.push(mesh);
    colliders.push({
      minX: x - radius * 0.9,
      maxX: x + radius * 0.9,
      minY: y,
      maxY: y + h,
      minZ: z - radius * 0.9,
      maxZ: z + radius * 0.9,
    });
    return mesh;
  };

  const addStairRamp = (
    x: number,
    z: number,
    width: number,
    length: number,
    totalHeight: number,
    dir: 'px' | 'nx' | 'pz' | 'nz',
    mat: THREE.Material,
  ) => {
    const steps = 6;
    const stepH = totalHeight / steps;
    const stepLen = length / steps;
    for (let i = 0; i < steps; i++) {
      const h = stepH * (i + 1);
      const offset = -length / 2 + stepLen * (i + 0.5);
      if (dir === 'pz') {
        addSolidBox(width, h, stepLen + 0.04, x, 0, z + offset, mat, true);
        // High-contrast steel stair nosing strip
        addSolidBox(width + 0.04, 0.04, 0.08, x, h - 0.02, z + offset - stepLen / 2, darkTrimMat, false, false);
      } else if (dir === 'nz') {
        addSolidBox(width, h, stepLen + 0.04, x, 0, z - offset, mat, true);
        addSolidBox(width + 0.04, 0.04, 0.08, x, h - 0.02, z - offset + stepLen / 2, darkTrimMat, false, false);
      } else if (dir === 'px') {
        addSolidBox(stepLen + 0.04, h, width, x + offset, 0, z, mat, true);
        addSolidBox(0.08, 0.04, width + 0.04, x + offset - stepLen / 2, h - 0.02, z, darkTrimMat, false, false);
      } else {
        addSolidBox(stepLen + 0.04, h, width, x - offset, 0, z, mat, true);
        addSolidBox(0.08, 0.04, width + 0.04, x - offset + stepLen / 2, h - 0.02, z, darkTrimMat, false, false);
      }
    }
  };

  const addJumpPad = (x: number, y: number, z: number, boostY = 14.8) => {
    // Beveled metallic outer housing
    const padBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.58, 1.84, 0.24, 24),
      darkTrimMat,
    );
    padBase.position.set(x, y + 0.12, z);
    padBase.receiveShadow = true;
    padBase.castShadow = true;
    root.add(padBase);

    // Metallic bolted collar ring
    const padRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.52, 0.085, 10, 28),
      steelMat,
    );
    padRim.rotation.x = Math.PI / 2;
    padRim.position.set(x, y + 0.24, z);
    root.add(padRim);

    // Glowing turbine core
    const padTop = new THREE.Mesh(
      new THREE.CylinderGeometry(1.38, 1.38, 0.08, 24),
      new THREE.MeshStandardMaterial({
        map: textures.jumpPad,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.25,
        roughness: 0.18,
        metalness: 0.45,
        toneMapped: false,
      }),
    );
    padTop.position.set(x, y + 0.24, z);
    root.add(padTop);

    // Floating holographic boost ring
    const ringMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.22, 0.055, 10, 28),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.92,
        toneMapped: false,
      }),
    );
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.set(x, y + 0.42, z);
    root.add(ringMesh);

    // Subtle upward vertical energy glow cylinder
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.34, 1.1, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    beam.position.set(x, y + 0.8, z);
    root.add(beam);

    jumpPads.push({ x, y, z, radius: 1.7, boostY, ringMesh });
  };

  // Main playable arena floor
  const floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(boundsHalf * 2, 1.0, boundsHalf * 2),
    floorMat,
  );
  floorMesh.position.set(0, -0.5, 0);
  floorMesh.receiveShadow = true;
  root.add(floorMesh);
  worldMeshes.push(floorMesh);

  // Crisp esports tactical court markings (polygonOffset prevents any Z-fighting)
  const courtLineMat = new THREE.MeshStandardMaterial({
    color: mapId === 'snow' ? 0x64748b : 0xf8fafc,
    roughness: 0.45,
    metalness: 0.1,
    transparent: true,
    opacity: 0.42,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const midLine = new THREE.Mesh(new THREE.PlaneGeometry(boundsHalf * 1.9, 0.36), courtLineMat);
  midLine.rotation.x = -Math.PI / 2;
  midLine.position.set(0, 0.022, 0);
  root.add(midLine);

  const centerRing = new THREE.Mesh(new THREE.RingGeometry(8.6, 9.0, 48), courtLineMat);
  centerRing.rotation.x = -Math.PI / 2;
  centerRing.position.set(0, 0.023, 0);
  root.add(centerRing);

  // Glowing Team Spawn Zone Strips
  const blueStrip = new THREE.Mesh(new THREE.PlaneGeometry(20, 1.15), blueTrimMat);
  blueStrip.rotation.x = -Math.PI / 2;
  blueStrip.position.set(0, 0.025, 24.2);
  root.add(blueStrip);

  const blueGlowLine = new THREE.Mesh(new THREE.PlaneGeometry(20.4, 0.18), blueNeonMat);
  blueGlowLine.rotation.x = -Math.PI / 2;
  blueGlowLine.position.set(0, 0.03, 23.5);
  root.add(blueGlowLine);

  const redStrip = new THREE.Mesh(new THREE.PlaneGeometry(20, 1.15), redTrimMat);
  redStrip.rotation.x = -Math.PI / 2;
  redStrip.position.set(0, 0.025, -24.2);
  root.add(redStrip);

  const redGlowLine = new THREE.Mesh(new THREE.PlaneGeometry(20.4, 0.18), redNeonMat);
  redGlowLine.rotation.x = -Math.PI / 2;
  redGlowLine.position.set(0, 0.03, -23.5);
  root.add(redGlowLine);

  // Perimeter tactical parapets themed per map
  const wallMat =
    mapId === 'desert'
      ? sandstoneMat
      : mapId === 'factory'
        ? brickMat
        : mapId === 'snow'
          ? snowWallMat
          : concreteMat;

  const railH = 2.6;
  const railT = 1.2;
  addSolidBox(boundsHalf * 2 + railT * 2, railH, railT, 0, 0, boundsHalf + railT / 2, wallMat);
  addSolidBox(boundsHalf * 2 + railT * 2, railH, railT, 0, 0, -boundsHalf - railT / 2, wallMat);
  addSolidBox(railT, railH, boundsHalf * 2, boundsHalf + railT / 2, 0, 0, wallMat);
  addSolidBox(railT, railH, boundsHalf * 2, -boundsHalf - railT / 2, 0, 0, wallMat);

  // Beveled steel cap coping & architectural buttress pilasters along perimeter walls
  addSolidBox(boundsHalf * 2 + 2.6, 0.28, 1.48, 0, railH, boundsHalf + railT / 2, darkTrimMat, false, false);
  addSolidBox(boundsHalf * 2 + 2.6, 0.28, 1.48, 0, railH, -boundsHalf - railT / 2, darkTrimMat, false, false);
  addSolidBox(1.48, 0.28, boundsHalf * 2 + 2.6, boundsHalf + railT / 2, railH, 0, darkTrimMat, false, false);
  addSolidBox(1.48, 0.28, boundsHalf * 2 + 2.6, -boundsHalf - railT / 2, railH, 0, darkTrimMat, false, false);

  for (let p = -20; p <= 20; p += 10) {
    addSolidBox(0.95, railH + 0.15, 1.62, p, 0, boundsHalf + railT / 2, darkTrimMat, false, false);
    addSolidBox(0.95, railH + 0.15, 1.62, p, 0, -boundsHalf - railT / 2, darkTrimMat, false, false);
    addSolidBox(1.62, railH + 0.15, 0.95, boundsHalf + railT / 2, 0, p, darkTrimMat, false, false);
    addSolidBox(1.62, railH + 0.15, 0.95, -boundsHalf - railT / 2, 0, p, darkTrimMat, false, false);
  }

  // Composite Stadium Floodlight Towers with HDR glowing LED arrays & volumetric cones
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: mapId === 'factory' ? 0xfed7aa : 0xf0f9ff,
    emissive: mapId === 'factory' ? 0xfb923c : 0xe0f2fe,
    emissiveIntensity: 2.3,
    roughness: 0.1,
    toneMapped: false,
  });
  const coneMat = new THREE.MeshBasicMaterial({
    color: mapId === 'factory' ? 0xfdba74 : 0xbae6fd,
    transparent: true,
    opacity: mapId === 'factory' ? 0.08 : 0.045,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const corners = [
    [-29, -29, redTrimMat, redNeonMat],
    [29, -29, redTrimMat, redNeonMat],
    [-29, 29, blueTrimMat, blueNeonMat],
    [29, 29, blueTrimMat, blueNeonMat],
  ] as const;

  for (const [cx, cz, accentM, neonM] of corners) {
    // Concrete footing + tapered steel mast + accent collar + angled LED floodlight bank
    addSolidBox(2.0, 1.0, 2.0, cx, 0, cz, concreteMat, false, false);
    addSolidBox(1.15, 9.4, 1.15, cx, 1.0, cz, darkTrimMat, false, false);
    addSolidBox(1.5, 1.1, 1.5, cx, 7.0, cz, accentM, false, false);
    addSolidBox(1.58, 0.18, 1.58, cx, 7.55, cz, neonM, false, false);

    const headGroup = new THREE.Group();
    headGroup.position.set(cx * 0.96, 9.9, cz * 0.96);
    headGroup.lookAt(0, 1.5, 0);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.95, 0.72), darkTrimMat);
    const ledFace = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.62, 0.12), lampGlowMat);
    ledFace.position.z = 0.36;
    const beamCone = new THREE.Mesh(new THREE.ConeGeometry(5.2, 16, 16, 1, true), coneMat);
    beamCone.rotation.x = -Math.PI / 2;
    beamCone.position.z = 8.4;

    headGroup.add(housing, ledFace, beamCone);
    root.add(headGroup);
  }

  // --- 6 DISTINCT TACTICAL ARENA LAYOUTS ---
  if (mapId === 'arena') {
    addSolidBox(12, 2.2, 10, 0, 0, 0, concreteMat, true);
    addSolidBox(12.35, 0.22, 10.35, 0, 2.15, 0, darkTrimMat, false, false);
    // Rivals glowing team accent strips along center platform sides
    addSolidBox(12.42, 0.14, 0.12, 0, 2.04, 5.18, blueNeonMat, false, false);
    addSolidBox(12.42, 0.14, 0.12, 0, 2.04, -5.18, redNeonMat, false, false);

    addStairRamp(0, 7.2, 5.4, 4.4, 2.2, 'nz', concreteMat);
    addStairRamp(0, -7.2, 5.4, 4.4, 2.2, 'pz', concreteMat);

    addSolidBox(3.6, 1.35, 0.9, -2.8, 2.2, 2.6, blueTrimMat);
    addSolidBox(3.68, 0.12, 0.96, -2.8, 3.48, 2.6, blueNeonMat, false, false);
    addSolidBox(3.6, 1.35, 0.9, 2.8, 2.2, -2.6, redTrimMat);
    addSolidBox(3.68, 0.12, 0.96, 2.8, 3.48, -2.6, redNeonMat, false, false);

    addSolidBox(2.2, 4.4, 2.2, -7.5, 0, 17.5, concreteMat);
    addSolidBox(2.2, 4.4, 2.2, 7.5, 0, 17.5, concreteMat);
    addSolidBox(17.2, 1.2, 2.4, 0, 4.4, 17.5, blueTrimMat);
    addSolidBox(16.8, 0.18, 2.52, 0, 4.95, 17.5, blueNeonMat, false, false);

    addSolidBox(2.2, 4.4, 2.2, -7.5, 0, -17.5, concreteMat);
    addSolidBox(2.2, 4.4, 2.2, 7.5, 0, -17.5, concreteMat);
    addSolidBox(17.2, 1.2, 2.4, 0, 4.4, -17.5, redTrimMat);
    addSolidBox(16.8, 0.18, 2.52, 0, 4.95, -17.5, redNeonMat, false, false);

    addSolidBox(3.2, 3.3, 8.6, -17.5, 0, 0, containerBlueMat);
    addSolidBox(3.2, 3.3, 8.6, 17.5, 0, 0, containerRedMat);

    addSolidBox(2.4, 2.1, 2.4, -12.5, 0, 11, crateMat);
    addSolidBox(2.1, 1.5, 2.1, -10.0, 0, 12, crateMat);
    addSolidBox(2.4, 2.1, 2.4, 12.5, 0, -11, crateMat);
    addSolidBox(2.1, 1.5, 2.1, 10.0, 0, -12, crateMat);
    addSolidBox(2.6, 2.3, 2.6, 13.0, 0, 11, crateMat);
    addSolidBox(2.6, 2.3, 2.6, -13.0, 0, -11, crateMat);

    addJumpPad(-23.5, 0, 0, 15.2);
    addJumpPad(23.5, 0, 0, 15.2);

    coverNodes.push(
      new THREE.Vector3(0, 2.3, 0),
      new THREE.Vector3(-11, 0, 11),
      new THREE.Vector3(11, 0, 11),
      new THREE.Vector3(-11, 0, -11),
      new THREE.Vector3(11, 0, -11),
      new THREE.Vector3(-21, 0, 0),
      new THREE.Vector3(21, 0, 0),
      new THREE.Vector3(-13, 0, 0),
      new THREE.Vector3(13, 0, 0),
      new THREE.Vector3(0, 0, -15),
      new THREE.Vector3(0, 0, 15),
    );
  } else if (mapId === 'rooftop') {
    addSolidBox(11, 2.6, 12, 0, 0, 0, darkTrimMat, true);
    addSolidBox(10.2, 0.2, 11.2, 0, 2.6, 0, hazardMat, false, false);
    // Helipad 'H' glowing beacon outline
    addSolidBox(10.4, 0.1, 0.14, 0, 2.74, 5.6, amberNeonMat, false, false);
    addSolidBox(10.4, 0.1, 0.14, 0, 2.74, -5.6, amberNeonMat, false, false);

    addStairRamp(-7.7, 0, 4.4, 4.4, 2.6, 'px', steelMat);
    addStairRamp(7.7, 0, 4.4, 4.4, 2.6, 'nx', steelMat);

    addSolidBox(5.6, 2.8, 3.2, -14, 0, 12.5, concreteMat);
    addSolidBox(5.8, 0.22, 3.4, -14, 2.8, 12.5, steelMat, false, false);
    addSolidBox(5.6, 2.8, 3.2, 14, 0, 12.5, concreteMat);
    addSolidBox(5.8, 0.22, 3.4, 14, 2.8, 12.5, steelMat, false, false);
    addSolidBox(5.6, 2.8, 3.2, -14, 0, -12.5, concreteMat);
    addSolidBox(5.8, 0.22, 3.4, -14, 2.8, -12.5, steelMat, false, false);
    addSolidBox(5.6, 2.8, 3.2, 14, 0, -12.5, concreteMat);
    addSolidBox(5.8, 0.22, 3.4, 14, 2.8, -12.5, steelMat, false, false);

    addSolidBox(2.6, 4.4, 2.6, -18.5, 0, 0, containerAmberMat);
    addSolidBox(2.6, 4.4, 2.6, 18.5, 0, 0, containerAmberMat);

    addSolidBox(7.0, 1.5, 1.2, 0, 0, 15.5, blueTrimMat);
    addSolidBox(7.08, 0.12, 1.26, 0, 1.44, 15.5, blueNeonMat, false, false);
    addSolidBox(7.0, 1.5, 1.2, 0, 0, -15.5, redTrimMat);
    addSolidBox(7.08, 0.12, 1.26, 0, 1.44, -15.5, redNeonMat, false, false);

    addSolidBox(1.2, 1.6, 4.6, -3.8, 2.6, 0, containerAmberMat);
    addSolidBox(1.2, 1.6, 4.6, 3.8, 2.6, 0, containerAmberMat);

    addJumpPad(-21.5, 0, 15, 15.8);
    addJumpPad(21.5, 0, -15, 15.8);
    addJumpPad(21.5, 0, 15, 15.8);
    addJumpPad(-21.5, 0, -15, 15.8);

    coverNodes.push(
      new THREE.Vector3(0, 2.7, 0),
      new THREE.Vector3(-14, 0, 7),
      new THREE.Vector3(14, 0, 7),
      new THREE.Vector3(-14, 0, -7),
      new THREE.Vector3(14, 0, -7),
      new THREE.Vector3(0, 0, -11),
      new THREE.Vector3(0, 0, 11),
      new THREE.Vector3(-22, 0, 0),
      new THREE.Vector3(22, 0, 0),
    );
  } else if (mapId === 'docks') {
    addSolidBox(8.6, 3.2, 3.2, -10, 0, 8, containerBlueMat);
    addSolidBox(8.6, 3.2, 3.2, 10, 0, -8, containerRedMat);
    addSolidBox(3.2, 3.2, 8.6, 14.5, 0, 9, containerAmberMat);
    addSolidBox(3.2, 3.2, 8.6, -14.5, 0, -9, containerAmberMat);

    addSolidBox(3.2, 3.2, 9.5, -22.5, 0, 0, containerBlueMat);
    addSolidBox(3.2, 3.2, 9.5, -22.5, 3.2, 0, containerAmberMat);
    addSolidBox(3.2, 3.2, 9.5, 22.5, 0, 0, containerRedMat);
    addSolidBox(3.2, 3.2, 9.5, 22.5, 3.2, 0, containerAmberMat);

    addSolidBox(8.8, 2.0, 8.8, 0, 0, 0, steelMat, true);
    addSolidBox(9.0, 0.16, 9.0, 0, 1.92, 0, darkTrimMat, false, false);
    addStairRamp(0, 6.4, 4.4, 4.0, 2.0, 'nz', hazardMat);
    addStairRamp(0, -6.4, 4.4, 4.0, 2.0, 'pz', hazardMat);

    addSolidBox(2.2, 2.0, 2.2, -2.7, 2.0, -2.5, crateMat);
    addSolidBox(2.2, 2.0, 2.2, 2.7, 2.0, 2.5, crateMat);
    addSolidBox(2.8, 2.2, 2.8, 0, 0, 16.5, crateMat);
    addSolidBox(2.8, 2.2, 2.8, 0, 0, -16.5, crateMat);

    addJumpPad(-15, 0, 0, 15.5);
    addJumpPad(15, 0, 0, 15.5);

    coverNodes.push(
      new THREE.Vector3(0, 2.1, 0),
      new THREE.Vector3(-10, 0, 14),
      new THREE.Vector3(10, 0, 14),
      new THREE.Vector3(-10, 0, -14),
      new THREE.Vector3(10, 0, -14),
      new THREE.Vector3(-16, 0, 3),
      new THREE.Vector3(16, 0, -3),
      new THREE.Vector3(0, 0, -12),
      new THREE.Vector3(0, 0, 12),
    );
  } else if (mapId === 'desert') {
    addSolidBox(7.2, 1.6, 7.2, 0, 0, 0, sandstoneMat, true);
    addCylinderPillar(0.7, 5.2, -2.8, 1.6, -2.8, sandstoneMat);
    addCylinderPillar(0.7, 5.2, 2.8, 1.6, -2.8, sandstoneMat);
    addCylinderPillar(0.7, 5.2, -2.8, 1.6, 2.8, sandstoneMat);
    addCylinderPillar(0.7, 5.2, 2.8, 1.6, 2.8, sandstoneMat);
    addSolidBox(7.8, 0.9, 7.8, 0, 6.8, 0, sandstoneMat, false, false);
    addSolidBox(8.2, 0.24, 8.2, 0, 7.7, 0, darkTrimMat, false, false);

    addSolidBox(6.4, 2.6, 12, -19.5, 0, 0, sandstoneMat, true);
    addStairRamp(-19.5, 8.2, 4.4, 4.4, 2.6, 'nz', sandstoneMat);
    addStairRamp(-19.5, -8.2, 4.4, 4.4, 2.6, 'pz', sandstoneMat);
    addSolidBox(1.0, 1.25, 6.0, -16.8, 2.6, 0, sandstoneMat);

    addSolidBox(6.4, 2.6, 12, 19.5, 0, 0, sandstoneMat, true);
    addStairRamp(19.5, 8.2, 4.4, 4.4, 2.6, 'nz', sandstoneMat);
    addStairRamp(19.5, -8.2, 4.4, 4.4, 2.6, 'pz', sandstoneMat);
    addSolidBox(1.0, 1.25, 6.0, 16.8, 2.6, 0, sandstoneMat);

    addSolidBox(8.2, 2.4, 1.6, -8.5, 0, 13.5, sandstoneMat);
    addSolidBox(8.2, 2.4, 1.6, 8.5, 0, -13.5, sandstoneMat);
    addSolidBox(2.4, 2.1, 2.4, 9.5, 0, 12, crateMat);
    addSolidBox(2.4, 2.1, 2.4, -9.5, 0, -12, crateMat);
    addSolidBox(2.2, 1.5, 2.2, 7.2, 0, 12.4, crateMat);
    addSolidBox(2.2, 1.5, 2.2, -7.2, 0, -12.4, crateMat);

    addJumpPad(0, 0, 11.5, 14.2);
    addJumpPad(0, 0, -11.5, 14.2);

    coverNodes.push(
      new THREE.Vector3(-19.5, 2.7, 0),
      new THREE.Vector3(19.5, 2.7, 0),
      new THREE.Vector3(0, 1.7, 0),
      new THREE.Vector3(-9, 0, 10),
      new THREE.Vector3(9, 0, 10),
      new THREE.Vector3(-9, 0, -10),
      new THREE.Vector3(9, 0, -10),
      new THREE.Vector3(-10, 0, 0),
      new THREE.Vector3(10, 0, 0),
    );
  } else if (mapId === 'snow') {
    addSolidBox(11, 2.8, 9, 0, 0, 0, snowWallMat, true);
    addSolidBox(11.3, 0.16, 9.3, 0, 2.72, 0, darkTrimMat, false, false);
    addStairRamp(-7.7, 0, 4.4, 4.4, 2.8, 'px', steelMat);
    addStairRamp(7.7, 0, 4.4, 4.4, 2.8, 'nx', steelMat);
    addCylinderPillar(0.85, 5.2, 0, 2.8, 0, steelMat);
    addSolidBox(4.2, 0.35, 0.9, 0, 7.8, 0, containerAmberMat, false, false);
    addSolidBox(0.32, 0.32, 0.32, 0, 8.2, 0, amberNeonMat, false, false);

    addSolidBox(7.2, 3.0, 2.4, -12.5, 0, 12, snowWallMat);
    addSolidBox(7.2, 3.0, 2.4, 12.5, 0, 12, snowWallMat);
    addSolidBox(7.2, 3.0, 2.4, -12.5, 0, -12, snowWallMat);
    addSolidBox(7.2, 3.0, 2.4, 12.5, 0, -12, snowWallMat);

    addSolidBox(6.4, 1.45, 1.2, 0, 0, 15.5, containerBlueMat);
    addSolidBox(6.48, 0.12, 1.26, 0, 1.4, 15.5, blueNeonMat, false, false);
    addSolidBox(6.4, 1.45, 1.2, 0, 0, -15.5, containerRedMat);
    addSolidBox(6.48, 0.12, 1.26, 0, 1.4, -15.5, redNeonMat, false, false);

    addSolidBox(3.4, 2.8, 6.2, -21, 0, 0, containerAmberMat);
    addSolidBox(3.4, 2.8, 6.2, 21, 0, 0, containerAmberMat);

    addJumpPad(-15.5, 0, 0, 15.6);
    addJumpPad(15.5, 0, 0, 15.6);

    coverNodes.push(
      new THREE.Vector3(0, 2.9, 2.5),
      new THREE.Vector3(0, 2.9, -2.5),
      new THREE.Vector3(-12, 0, 8),
      new THREE.Vector3(12, 0, 8),
      new THREE.Vector3(-12, 0, -8),
      new THREE.Vector3(12, 0, -8),
      new THREE.Vector3(-17, 0, 0),
      new THREE.Vector3(17, 0, 0),
      new THREE.Vector3(0, 0, 13),
      new THREE.Vector3(0, 0, -13),
    );
  } else {
    addSolidBox(26, 0.55, 4.4, 0, 2.6, 0, steelMat, true);
    addSolidBox(26, 0.2, 4.6, 0, 3.1, 0, hazardMat, false, false);
    addSolidBox(25.6, 0.1, 0.12, 0, 2.56, 2.25, amberNeonMat, false, false);
    addSolidBox(25.6, 0.1, 0.12, 0, 2.56, -2.25, amberNeonMat, false, false);

    addSolidBox(1.8, 2.6, 4.4, -12, 0, 0, brickMat);
    addSolidBox(1.8, 2.6, 4.4, 12, 0, 0, brickMat);
    addSolidBox(2.2, 2.6, 2.2, 0, 0, 0, brickMat);
    addStairRamp(-16.2, 0, 4.0, 6.4, 2.6, 'px', steelMat);
    addStairRamp(16.2, 0, 4.0, 6.4, 2.6, 'nx', steelMat);

    addCylinderPillar(2.3, 6.4, -12.5, 0, 11.5, steelMat);
    addCylinderPillar(2.3, 6.4, 12.5, 0, 11.5, steelMat);
    addCylinderPillar(2.3, 6.4, -12.5, 0, -11.5, steelMat);
    addCylinderPillar(2.3, 6.4, 12.5, 0, -11.5, steelMat);

    addSolidBox(6.8, 2.2, 1.5, 0, 0, 14.5, brickMat);
    addSolidBox(6.8, 2.2, 1.5, 0, 0, -14.5, brickMat);
    addSolidBox(2.6, 2.2, 2.6, -21, 0, 9.5, crateMat);
    addSolidBox(2.6, 2.2, 2.6, 21, 0, -9.5, crateMat);
    addSolidBox(2.6, 2.2, 2.6, 21, 0, 9.5, crateMat);
    addSolidBox(2.6, 2.2, 2.6, -21, 0, -9.5, crateMat);

    addJumpPad(-6.5, 0, 7.5, 14.8);
    addJumpPad(6.5, 0, -7.5, 14.8);

    coverNodes.push(
      new THREE.Vector3(-6, 3.2, 0),
      new THREE.Vector3(6, 3.2, 0),
      new THREE.Vector3(-12, 0, 6),
      new THREE.Vector3(12, 0, 6),
      new THREE.Vector3(-12, 0, -6),
      new THREE.Vector3(12, 0, -6),
      new THREE.Vector3(0, 0, 11),
      new THREE.Vector3(0, 0, -11),
      new THREE.Vector3(-19, 0, 0),
      new THREE.Vector3(19, 0, 0),
    );
  }

  // Natural outdoor horizon, shimmering water & volumetric clouds
  const { waterTexture, cloudGroup } = buildOutdoorSurroundings(root, mapId, textures);

  const blueSpawns = [
    new THREE.Vector3(0, 0.05, 24.2),
    new THREE.Vector3(-4.8, 0.05, 24.8),
    new THREE.Vector3(4.8, 0.05, 24.8),
    new THREE.Vector3(-9.5, 0.05, 25.2),
    new THREE.Vector3(9.5, 0.05, 25.2),
  ];

  const redSpawns = [
    new THREE.Vector3(0, 0.05, -24.2),
    new THREE.Vector3(4.8, 0.05, -24.8),
    new THREE.Vector3(-4.8, 0.05, -24.8),
    new THREE.Vector3(9.5, 0.05, -25.2),
    new THREE.Vector3(-9.5, 0.05, -25.2),
  ];

  return {
    root,
    colliders,
    worldMeshes,
    jumpPads,
    coverNodes,
    blueSpawns,
    redSpawns,
    boundsHalf,
    waterTexture,
    cloudGroup,
  };
}

function buildOutdoorSurroundings(
  root: THREE.Group,
  mapId: MapId,
  textures: ProceduralTextureSet,
): { waterTexture?: THREE.CanvasTexture; cloudGroup: THREE.Group } {
  const isWaterMap = mapId === 'docks' || mapId === 'arena';
  const lowerColors: Record<MapId, number> = {
    arena: 0x0ea5e9,
    rooftop: 0x475569,
    docks: 0x0369a1,
    desert: 0xd4a36a,
    snow: 0xdce6f2,
    factory: 0x1e293b,
  };

  let waterTexture: THREE.CanvasTexture | undefined;
  const seaMat = isWaterMap
    ? new THREE.MeshPhysicalMaterial({
        color: lowerColors[mapId],
        normalMap: textures.waterNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.14,
        metalness: 0.25,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.5,
      })
    : new THREE.MeshStandardMaterial({
        color: lowerColors[mapId],
        roughness: 0.9,
        metalness: 0.04,
      });

  if (isWaterMap) {
    waterTexture = textures.waterNormal;
  }

  const sea = new THREE.Mesh(new THREE.PlaneGeometry(580, 580), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y =
    mapId === 'rooftop'
      ? -28
      : mapId === 'desert' || mapId === 'snow' || mapId === 'factory'
        ? -1.4
        : -7.5;
  root.add(sea);

  const baseDepth = mapId === 'rooftop' ? 28 : 9;
  const foundation = new THREE.Mesh(
    new THREE.BoxGeometry(66, baseDepth, 66),
    new THREE.MeshStandardMaterial({
      color: mapId === 'desert' ? 0x9c7244 : 0x2a3648,
      normalMap: textures.wallNormal,
      roughness: 0.84,
      metalness: 0.14,
    }),
  );
  foundation.position.y = -baseDepth / 2 - 0.8;
  root.add(foundation);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  if (mapId === 'snow') {
    // Multi-layered pine forest + towering alpine mountain peaks
    const treeCount = 72;
    const trunkGeo = new THREE.CylinderGeometry(0.42, 0.68, 3.6, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);

    const foliageGeo = new THREE.ConeGeometry(2.8, 9.2, 7);
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
    const foliages = new THREE.InstancedMesh(foliageGeo, foliageMat, treeCount);

    for (let i = 0; i < treeCount; i++) {
      const angle = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.07;
      const dist = 42 + (i % 5) * 11;
      const sc = 0.85 + (i % 4) * 0.24;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      dummy.position.set(x, 0.4, z);
      dummy.scale.set(sc, sc, sc);
      dummy.rotation.set(0, angle, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 4.9 * sc, z);
      dummy.updateMatrix();
      foliages.setMatrixAt(i, dummy.matrix);
      color.setHex(i % 2 === 0 ? 0x1e4d3b : 0x2c664f);
      foliages.setColorAt(i, color);
    }
    trunks.instanceMatrix.needsUpdate = true;
    foliages.instanceMatrix.needsUpdate = true;
    if (foliages.instanceColor) foliages.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    foliages.computeBoundingSphere();
    root.add(trunks, foliages);

    // Distant snow-capped peaks
    const peakCount = 28;
    const peakGeo = new THREE.ConeGeometry(26, 48, 6);
    const peakMat = new THREE.MeshStandardMaterial({ color: 0xe2ecf7, roughness: 0.78 });
    const peaks = new THREE.InstancedMesh(peakGeo, peakMat, peakCount);
    for (let i = 0; i < peakCount; i++) {
      const a = (i / peakCount) * Math.PI * 2;
      const d = 115 + (i % 3) * 24;
      const sc = 0.9 + (i % 4) * 0.35;
      dummy.position.set(Math.cos(a) * d, 18 * sc, Math.sin(a) * d);
      dummy.scale.set(sc, sc, sc);
      dummy.rotation.set(0, a, 0);
      dummy.updateMatrix();
      peaks.setMatrixAt(i, dummy.matrix);
    }
    peaks.instanceMatrix.needsUpdate = true;
    peaks.computeBoundingSphere();
    root.add(peaks);
  } else {
    // Illuminated urban skyline / desert sandstone mesas / industrial yard towers
    const count = 52;
    const towerGeo =
      mapId === 'desert' ? new THREE.CylinderGeometry(0.62, 1.32, 1, 7) : new THREE.BoxGeometry(1, 1, 1);
    const useWindows = mapId === 'rooftop' || mapId === 'arena' || mapId === 'docks';
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: useWindows ? textures.windowFacade : undefined,
      roughness: useWindows ? 0.32 : 0.82,
      metalness: useWindows ? 0.55 : mapId === 'factory' ? 0.38 : 0.1,
      envMapIntensity: useWindows ? 1.3 : 0.8,
    });
    const towers = new THREE.InstancedMesh(towerGeo, towerMat, count);

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.04;
      const dist = 62 + (i % 5) * 18;
      const w = 10 + (i % 4) * 5.5;
      const h =
        mapId === 'rooftop'
          ? 34 + (i % 6) * 14
          : mapId === 'desert'
            ? 14 + (i % 5) * 7
            : 18 + (i % 5) * 10;
      const d = 10 + ((i + 2) % 4) * 5.5;
      const baseY = mapId === 'rooftop' ? -28 : mapId === 'desert' || mapId === 'factory' ? -2 : -8;

      dummy.position.set(Math.cos(angle) * dist, baseY + h / 2, Math.sin(angle) * dist);
      dummy.scale.set(w, h, d);
      dummy.rotation.y = (i % 4) * (Math.PI / 8);
      dummy.updateMatrix();
      towers.setMatrixAt(i, dummy.matrix);

      if (mapId === 'desert') {
        color.setHex(i % 3 === 0 ? 0xc89660 : i % 3 === 1 ? 0xb47f4b : 0xd6aa76);
      } else if (mapId === 'factory') {
        color.setHex(i % 3 === 0 ? 0x334155 : i % 3 === 1 ? 0x1e293b : 0x475569);
      } else {
        color.setHex(i % 3 === 0 ? 0x94a3b8 : i % 3 === 1 ? 0xcbd5e1 : 0x64748b);
      }
      towers.setColorAt(i, color);
    }
    towers.instanceMatrix.needsUpdate = true;
    if (towers.instanceColor) towers.instanceColor.needsUpdate = true;
    towers.computeBoundingSphere();
    root.add(towers);
  }

  // Soft layered cumulus cloud cards drifting across the high sky
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    map: textures.cloudPuff,
    color: mapId === 'factory' ? 0x94a3b8 : mapId === 'desert' ? 0xfffbeb : 0xffffff,
    transparent: true,
    opacity: mapId === 'factory' ? 0.48 : 0.78,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });

  const cloudGeo = new THREE.PlaneGeometry(1, 0.5);
  const cloudCount = 26;
  for (let i = 0; i < cloudCount; i++) {
    const angle = (i / cloudCount) * Math.PI * 2;
    const dist = 72 + (i % 4) * 32;
    const w = 34 + (i % 4) * 14;
    const mesh = new THREE.Mesh(cloudGeo, cloudMat);
    mesh.position.set(Math.cos(angle) * dist, 34 + (i % 3) * 10, Math.sin(angle) * dist);
    mesh.scale.set(w, w, 1);
    mesh.lookAt(0, 26, 0);
    cloudGroup.add(mesh);
  }
  root.add(cloudGroup);

  return { waterTexture, cloudGroup };
}
