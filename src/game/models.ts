import * as THREE from 'three';
import {
  DEFAULT_CHARACTER_APPEARANCE,
  HAIR_COLORS,
  OUTFIT_COLORS,
  SKIN_TONES,
  VISOR_GLOWS,
} from './character';
import { ProceduralTextureSet } from './textures';
import { CharacterAppearance, TeamId, WeaponId } from './types';

function makeMaterials(accentHex: number, textures?: ProceduralTextureSet) {
  return {
    steel: new THREE.MeshPhysicalMaterial({
      color: 0x26303e,
      normalMap: textures?.gunMetalNormal ?? null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: textures?.gunMetalRoughness ?? null,
      metalness: 0.9,
      roughness: 0.28,
      clearcoat: 0.35,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.45,
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: 0x131b2b,
      normalMap: textures?.gunMetalNormal ?? null,
      normalScale: new THREE.Vector2(0.35, 0.35),
      metalness: 0.84,
      roughness: 0.34,
      envMapIntensity: 1.25,
    }),
    polymer: new THREE.MeshStandardMaterial({
      color: 0x334155,
      normalMap: textures?.carbonGripNormal ?? null,
      normalScale: new THREE.Vector2(0.7, 0.7),
      metalness: 0.14,
      roughness: 0.72,
      envMapIntensity: 0.9,
    }),
    chrome: new THREE.MeshPhysicalMaterial({
      color: 0xe6edf5,
      normalMap: textures?.gunMetalNormal ?? null,
      normalScale: new THREE.Vector2(0.25, 0.25),
      metalness: 0.96,
      roughness: 0.12,
      clearcoat: 0.75,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.75,
    }),
    wood: new THREE.MeshStandardMaterial({
      color: 0x8f4c1c,
      normalMap: textures?.crateNormal ?? null,
      normalScale: new THREE.Vector2(0.35, 0.35),
      metalness: 0.05,
      roughness: 0.68,
      envMapIntensity: 0.8,
    }),
    accent: new THREE.MeshPhysicalMaterial({
      color: accentHex,
      metalness: 0.42,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.09,
      envMapIntensity: 1.55,
    }),
    glow: new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 2.35,
      roughness: 0.15,
      metalness: 0.1,
      toneMapped: false,
    }),
    glove: new THREE.MeshStandardMaterial({
      color: 0x1c2536,
      normalMap: textures?.carbonGripNormal ?? null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      metalness: 0.1,
      roughness: 0.78,
      envMapIntensity: 0.85,
    }),
    sleeve: new THREE.MeshPhysicalMaterial({
      color: 0x1d4ed8,
      normalMap: textures?.carbonGripNormal ?? null,
      normalScale: new THREE.Vector2(0.35, 0.35),
      metalness: 0.14,
      roughness: 0.58,
      clearcoat: 0.25,
      envMapIntensity: 1.05,
    }),
  };
}

function buildMuzzleFlashGroup(): THREE.Group {
  const group = new THREE.Group();
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.98,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.8,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  // Bright core
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), coreMat);
  group.add(core);

  // 3 crossed elongated flame spikes forward along -Z
  for (let i = 0; i < 3; i++) {
    const spike = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.28), flameMat);
    spike.position.set(0, 0, -0.095);
    spike.rotation.x = Math.PI / 2;
    spike.rotation.z = (i * Math.PI) / 3;
    group.add(spike);
  }

  // Crossed radial flash star perpendicular to barrel
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.068), outerMat);
    fin.rotation.z = (i * Math.PI) / 4;
    group.add(fin);
  }

  group.visible = false;
  return group;
}

export interface WeaponViewmodelRig {
  root: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Group;
  ejectionPoint: THREE.Object3D;
  basePos: THREE.Vector3;
  adsPos: THREE.Vector3;
  accentMaterial: THREE.MeshPhysicalMaterial;
  glowMaterial: THREE.MeshStandardMaterial;
  sleeveMaterial: THREE.MeshPhysicalMaterial;
  defaultAccentHex: number;
  // Moving mechanical firearm parts for realistic firing animation
  boltPart?: THREE.Object3D;
  boltRestZ?: number;
  pumpPart?: THREE.Object3D;
  pumpRestZ?: number;
  cylinderPart?: THREE.Object3D;
  hammerPart?: THREE.Object3D;
  spinBarrelPart?: THREE.Object3D;
  secondaryMuzzlePoint?: THREE.Object3D;
  secondaryMuzzleFlash?: THREE.Group;
  leftGunGroup?: THREE.Group;
  rightGunGroup?: THREE.Group;
}

export function buildWeaponViewmodel(
  weaponId: WeaponId,
  accentHex: number,
  textures?: ProceduralTextureSet,
): WeaponViewmodelRig {
  const root = new THREE.Group();
  const m = makeMaterials(accentHex, textures);

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    parent: THREE.Object3D = root,
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
  };

  const muzzlePoint = new THREE.Object3D();
  const ejectionPoint = new THREE.Object3D();
  ejectionPoint.position.set(0.055, 0.02, -0.02);

  let basePos = new THREE.Vector3(0.25, -0.22, -0.44);
  let adsPos = new THREE.Vector3(0, -0.145, -0.34);

  let boltPart: THREE.Object3D | undefined;
  let boltRestZ: number | undefined;
  let pumpPart: THREE.Object3D | undefined;
  let pumpRestZ: number | undefined;
  let cylinderPart: THREE.Object3D | undefined;
  let hammerPart: THREE.Object3D | undefined;
  let spinBarrelPart: THREE.Object3D | undefined;
  let secondaryMuzzlePoint: THREE.Object3D | undefined;
  let secondaryMuzzleFlash: THREE.Group | undefined;
  let leftGunGroup: THREE.Group | undefined;
  let rightGunGroup: THREE.Group | undefined;

  if (weaponId === 'ar') {
    addPart(new THREE.BoxGeometry(0.075, 0.095, 0.44), m.steel, 0, 0, 0);
    addPart(new THREE.BoxGeometry(0.082, 0.025, 0.38), m.accent, 0, 0.032, -0.02);
    // Moving reciprocating bolt carrier on right ejection side
    boltPart = addPart(new THREE.BoxGeometry(0.022, 0.026, 0.11), m.chrome, 0.036, 0.015, -0.01);
    boltRestZ = -0.01;
    addPart(new THREE.BoxGeometry(0.055, 0.055, 0.24), m.polymer, 0, -0.005, -0.28);
    addPart(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 12), m.darkMetal, 0, 0.01, -0.44, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.021, 0.018, 0.05, 10), m.chrome, 0, 0.01, -0.56, Math.PI / 2);
    addPart(new THREE.BoxGeometry(0.048, 0.16, 0.075), m.darkMetal, 0, -0.11, -0.07, 0.18);
    addPart(new THREE.BoxGeometry(0.046, 0.13, 0.06), m.polymer, 0, -0.1, 0.12, -0.25);
    addPart(new THREE.BoxGeometry(0.058, 0.085, 0.22), m.polymer, 0, -0.01, 0.28);
    addPart(new THREE.BoxGeometry(0.058, 0.052, 0.09), m.darkMetal, 0, 0.072, 0.02);
    addPart(new THREE.BoxGeometry(0.042, 0.036, 0.095), m.steel, 0, 0.076, 0.02);
    addPart(new THREE.SphereGeometry(0.005, 8, 8), m.glow, 0, 0.076, 0.02);
    addPart(new THREE.BoxGeometry(0.078, 0.078, 0.11), m.glove, 0, -0.12, 0.13);
    addPart(new THREE.BoxGeometry(0.072, 0.072, 0.11), m.glove, -0.02, -0.05, -0.23);
    addPart(new THREE.BoxGeometry(0.084, 0.084, 0.18), m.sleeve, 0.02, -0.16, 0.26, 0.2, -0.15);

    muzzlePoint.position.set(0, 0.01, -0.6);
    basePos = new THREE.Vector3(0.24, -0.21, -0.44);
    adsPos = new THREE.Vector3(0, -0.095, -0.3);
  } else if (weaponId === 'burst') {
    // Bullpup 3-round burst tactical rifle with top carry rail & glowing reflex optic
    addPart(new THREE.BoxGeometry(0.072, 0.1, 0.5), m.polymer, 0, 0, 0.04);
    addPart(new THREE.BoxGeometry(0.078, 0.026, 0.42), m.accent, 0, 0.038, 0.02);
    // Carry handle rail bridge
    addPart(new THREE.BoxGeometry(0.044, 0.018, 0.34), m.steel, 0, 0.098, 0.01);
    addPart(new THREE.BoxGeometry(0.036, 0.048, 0.04), m.darkMetal, 0, 0.068, -0.13);
    addPart(new THREE.BoxGeometry(0.036, 0.048, 0.04), m.darkMetal, 0, 0.068, 0.14);
    addPart(new THREE.SphereGeometry(0.0055, 8, 8), m.glow, 0, 0.118, 0.0);
    addPart(new THREE.BoxGeometry(0.044, 0.034, 0.08), m.darkMetal, 0, 0.118, 0.0);
    // Reciprocating side charging bolt
    boltPart = addPart(new THREE.BoxGeometry(0.022, 0.022, 0.09), m.chrome, 0.038, 0.02, -0.08);
    boltRestZ = -0.08;
    // Barrel & compensator
    addPart(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 12), m.darkMetal, 0, 0.015, -0.34, Math.PI / 2);
    addPart(new THREE.BoxGeometry(0.032, 0.032, 0.07), m.chrome, 0, 0.015, -0.49);
    // Rear bullpup magazine + forward pistol grip
    addPart(new THREE.BoxGeometry(0.046, 0.15, 0.078), m.darkMetal, 0, -0.105, 0.18, -0.12);
    addPart(new THREE.BoxGeometry(0.044, 0.12, 0.056), m.polymer, 0, -0.095, -0.04, -0.2);
    addPart(new THREE.BoxGeometry(0.076, 0.076, 0.105), m.glove, 0, -0.11, -0.03);
    addPart(new THREE.BoxGeometry(0.07, 0.07, 0.1), m.glove, -0.02, -0.045, -0.21);
    addPart(new THREE.BoxGeometry(0.082, 0.082, 0.18), m.sleeve, 0.02, -0.15, 0.15, 0.2, -0.14);

    muzzlePoint.position.set(0, 0.015, -0.54);
    basePos = new THREE.Vector3(0.24, -0.22, -0.43);
    adsPos = new THREE.Vector3(0, -0.125, -0.31);
  } else if (weaponId === 'minigun') {
    // 6-barrel rotary Gatling cannon with heavy motor housing, ammo drum & spinning barrels!
    addPart(new THREE.CylinderGeometry(0.088, 0.088, 0.28, 14), m.steel, 0, -0.01, 0.08, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.094, 0.094, 0.06, 14), m.accent, 0, -0.01, -0.05, Math.PI / 2);
    // Top chainsaw carry bar
    addPart(new THREE.BoxGeometry(0.16, 0.022, 0.028), m.darkMetal, 0, 0.125, -0.02);
    addPart(new THREE.BoxGeometry(0.024, 0.11, 0.028), m.steel, -0.075, 0.07, -0.02);
    addPart(new THREE.BoxGeometry(0.024, 0.11, 0.028), m.steel, 0.075, 0.07, -0.02);
    // Underslung heavy ammo drum
    addPart(new THREE.CylinderGeometry(0.082, 0.082, 0.16, 14), m.darkMetal, -0.04, -0.14, 0.06, 0, 0, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.086, 0.086, 0.03, 14), m.accent, -0.04, -0.14, 0.06, 0, 0, Math.PI / 2);
    // Spinning 6-barrel cluster
    const barrelCluster = new THREE.Group();
    barrelCluster.position.set(0, -0.01, -0.08);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const bx = Math.cos(a) * 0.046;
      const by = Math.sin(a) * 0.046;
      addPart(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 8), m.chrome, bx, by, -0.28, Math.PI / 2, 0, 0, barrelCluster);
    }
    addPart(new THREE.CylinderGeometry(0.064, 0.064, 0.028, 14), m.darkMetal, 0, 0, -0.18, Math.PI / 2, 0, 0, barrelCluster);
    addPart(new THREE.CylinderGeometry(0.064, 0.064, 0.028, 14), m.accent, 0, 0, -0.46, Math.PI / 2, 0, 0, barrelCluster);
    root.add(barrelCluster);
    spinBarrelPart = barrelCluster;

    addPart(new THREE.BoxGeometry(0.085, 0.085, 0.12), m.glove, 0.04, -0.08, 0.24);
    addPart(new THREE.BoxGeometry(0.08, 0.08, 0.11), m.glove, -0.07, 0.12, -0.02);
    addPart(new THREE.BoxGeometry(0.09, 0.09, 0.18), m.sleeve, 0.06, -0.12, 0.36, 0.18, -0.12);

    muzzlePoint.position.set(0, -0.01, -0.68);
    basePos = new THREE.Vector3(0.27, -0.28, -0.44);
    adsPos = new THREE.Vector3(0.12, -0.22, -0.38);
  } else if (weaponId === 'railgun') {
    // Futuristic twin-rail electromagnetic energy rifle with glowing plasma core
    addPart(new THREE.BoxGeometry(0.085, 0.105, 0.42), m.steel, 0, 0, 0.06);
    addPart(new THREE.BoxGeometry(0.092, 0.032, 0.36), m.accent, 0, 0.04, 0.04);
    // Twin parallel accelerator rails
    addPart(new THREE.BoxGeometry(0.022, 0.034, 0.52), m.chrome, -0.032, 0.016, -0.38);
    addPart(new THREE.BoxGeometry(0.022, 0.034, 0.52), m.chrome, 0.032, 0.016, -0.38);
    // Glowing central plasma energy core & accelerator rings
    addPart(new THREE.BoxGeometry(0.024, 0.018, 0.48), m.glow, 0, 0.016, -0.36);
    for (let i = 0; i < 4; i++) {
      addPart(new THREE.BoxGeometry(0.092, 0.064, 0.018), m.darkMetal, 0, 0.016, -0.18 - i * 0.11);
      addPart(new THREE.BoxGeometry(0.096, 0.012, 0.012), m.glow, 0, 0.048, -0.18 - i * 0.11);
    }
    // Digital holo sight
    addPart(new THREE.BoxGeometry(0.056, 0.046, 0.1), m.darkMetal, 0, 0.082, 0.04);
    addPart(new THREE.BoxGeometry(0.038, 0.028, 0.01), m.glow, 0, 0.086, 0.04);
    addPart(new THREE.BoxGeometry(0.052, 0.11, 0.065), m.polymer, 0, -0.095, 0.14, -0.24);
    addPart(new THREE.BoxGeometry(0.076, 0.076, 0.1), m.glove, 0, -0.105, 0.15);
    addPart(new THREE.BoxGeometry(0.072, 0.072, 0.1), m.glove, -0.02, -0.055, -0.2);
    addPart(new THREE.BoxGeometry(0.084, 0.084, 0.18), m.sleeve, 0.02, -0.15, 0.28, 0.2, -0.14);

    muzzlePoint.position.set(0, 0.016, -0.68);
    basePos = new THREE.Vector3(0.25, -0.22, -0.45);
    adsPos = new THREE.Vector3(0, -0.1, -0.3);
  } else if (weaponId === 'sniper') {
    addPart(new THREE.BoxGeometry(0.07, 0.09, 0.56), m.steel, 0, 0, 0.02);
    addPart(new THREE.BoxGeometry(0.076, 0.028, 0.42), m.accent, 0, 0.028, -0.04);
    addPart(new THREE.CylinderGeometry(0.016, 0.02, 0.54, 12), m.darkMetal, 0, 0.02, -0.5, Math.PI / 2);
    addPart(new THREE.BoxGeometry(0.042, 0.038, 0.085), m.chrome, 0, 0.02, -0.78);
    addPart(new THREE.CylinderGeometry(0.026, 0.022, 0.34, 14), m.darkMetal, 0, 0.092, -0.05, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.033, 0.026, 0.07, 14), m.steel, 0, 0.092, -0.23, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.028, 0.028, 0.01, 14), m.glow, 0, 0.092, -0.265, Math.PI / 2);

    // Articulated Sniper Bolt Group (lifts & pulls back after each shot!)
    const boltGroup = new THREE.Group();
    boltGroup.position.set(0.032, 0.018, 0.1);
    addPart(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 10), m.chrome, 0, 0, -0.02, Math.PI / 2, 0, 0, boltGroup);
    addPart(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 8), m.chrome, 0.028, -0.005, 0, 0, 0, Math.PI / 2, boltGroup);
    addPart(new THREE.SphereGeometry(0.016, 10, 10), m.chrome, 0.058, -0.005, 0, 0, 0, 0, boltGroup);
    root.add(boltGroup);
    boltPart = boltGroup;
    boltRestZ = 0.1;

    addPart(new THREE.BoxGeometry(0.048, 0.11, 0.09), m.darkMetal, 0, -0.085, -0.06);
    addPart(new THREE.BoxGeometry(0.058, 0.1, 0.25), m.polymer, 0, -0.015, 0.34);
    addPart(new THREE.BoxGeometry(0.076, 0.076, 0.1), m.glove, 0, -0.1, 0.16);
    addPart(new THREE.BoxGeometry(0.072, 0.072, 0.1), m.glove, -0.015, -0.05, -0.24);
    addPart(new THREE.BoxGeometry(0.082, 0.082, 0.18), m.sleeve, 0.02, -0.15, 0.28, 0.18, -0.14);

    muzzlePoint.position.set(0, 0.02, -0.84);
    basePos = new THREE.Vector3(0.25, -0.22, -0.45);
    adsPos = new THREE.Vector3(0, -0.092, -0.22);
  } else if (weaponId === 'shotgun') {
    addPart(new THREE.BoxGeometry(0.084, 0.096, 0.34), m.steel, 0, 0, 0.04);
    addPart(new THREE.CylinderGeometry(0.024, 0.024, 0.48, 12), m.darkMetal, 0, 0.024, -0.34, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.02, 0.02, 0.44, 12), m.steel, 0, -0.022, -0.32, Math.PI / 2);

    // Moving pump-action forend + left support hand!
    const pumpGroup = new THREE.Group();
    pumpGroup.position.set(0, -0.024, -0.26);
    addPart(new THREE.BoxGeometry(0.074, 0.064, 0.22), m.accent, 0, 0, 0, 0, 0, 0, pumpGroup);
    addPart(new THREE.BoxGeometry(0.08, 0.075, 0.11), m.glove, 0, -0.041, 0, 0, 0, 0, pumpGroup);
    root.add(pumpGroup);
    pumpPart = pumpGroup;
    pumpRestZ = -0.26;

    for (let i = 0; i < 4; i++) {
      addPart(new THREE.CylinderGeometry(0.009, 0.009, 0.048, 8), m.accent, -0.048, 0.005, -0.02 + i * 0.028);
    }
    addPart(new THREE.BoxGeometry(0.068, 0.098, 0.28), m.wood, 0, -0.035, 0.3, 0.14);
    addPart(new THREE.BoxGeometry(0.078, 0.078, 0.1), m.glove, 0, -0.09, 0.18);
    addPart(new THREE.BoxGeometry(0.082, 0.082, 0.18), m.sleeve, 0.02, -0.14, 0.3, 0.2, -0.14);

    muzzlePoint.position.set(0, 0.024, -0.6);
    basePos = new THREE.Vector3(0.24, -0.22, -0.42);
    adsPos = new THREE.Vector3(0, -0.1, -0.32);
  } else if (weaponId === 'revolver') {
    addPart(new THREE.BoxGeometry(0.056, 0.082, 0.18), m.chrome, 0, 0, 0.04);
    // Rotating 6-chamber revolver cylinder!
    const cylGroup = new THREE.Group();
    cylGroup.position.set(0, 0.006, -0.01);
    addPart(new THREE.CylinderGeometry(0.038, 0.038, 0.095, 6), m.steel, 0, 0, 0, Math.PI / 2, 0, 0, cylGroup);
    addPart(new THREE.BoxGeometry(0.082, 0.014, 0.085), m.darkMetal, 0, 0, 0, 0, 0, 0, cylGroup);
    root.add(cylGroup);
    cylinderPart = cylGroup;

    // Articulated firing hammer
    hammerPart = addPart(new THREE.BoxGeometry(0.016, 0.042, 0.028), m.darkMetal, 0, 0.046, 0.12, -0.2);

    addPart(new THREE.BoxGeometry(0.042, 0.058, 0.25), m.chrome, 0, 0.025, -0.17);
    addPart(new THREE.BoxGeometry(0.046, 0.016, 0.24), m.accent, 0, 0.054, -0.17);
    addPart(new THREE.BoxGeometry(0.012, 0.022, 0.018), m.glow, 0, 0.068, -0.27);
    addPart(new THREE.BoxGeometry(0.048, 0.14, 0.07), m.wood, 0, -0.095, 0.1, -0.28);
    addPart(new THREE.BoxGeometry(0.076, 0.078, 0.11), m.glove, 0, -0.105, 0.11);
    addPart(new THREE.BoxGeometry(0.082, 0.082, 0.16), m.sleeve, 0.02, -0.15, 0.23, 0.2, -0.1);

    muzzlePoint.position.set(0, 0.026, -0.32);
    basePos = new THREE.Vector3(0.22, -0.2, -0.44);
    adsPos = new THREE.Vector3(0, -0.09, -0.34);
  } else if (weaponId === 'deagle') {
    // Heavy .50 cal Desert Eagle with big reciprocating chrome slide!
    addPart(new THREE.BoxGeometry(0.056, 0.044, 0.26), m.darkMetal, 0, -0.012, -0.06);
    // Heavy reciprocating top slide
    const slideGroup = new THREE.Group();
    slideGroup.position.set(0, 0.032, -0.08);
    addPart(new THREE.BoxGeometry(0.058, 0.056, 0.31), m.chrome, 0, 0, 0, 0, 0, 0, slideGroup);
    addPart(new THREE.BoxGeometry(0.062, 0.014, 0.26), m.accent, 0, 0.028, -0.01, 0, 0, 0, slideGroup);
    addPart(new THREE.BoxGeometry(0.012, 0.018, 0.016), m.glow, 0, 0.038, -0.135, 0, 0, 0, slideGroup);
    root.add(slideGroup);
    boltPart = slideGroup;
    boltRestZ = -0.08;

    addPart(new THREE.CylinderGeometry(0.016, 0.016, 0.08, 10), m.darkMetal, 0, 0.028, -0.24, Math.PI / 2);
    addPart(new THREE.BoxGeometry(0.05, 0.145, 0.078), m.polymer, 0, -0.095, 0.04, -0.22);
    addPart(new THREE.BoxGeometry(0.078, 0.08, 0.11), m.glove, 0, -0.105, 0.05);
    addPart(new THREE.BoxGeometry(0.084, 0.084, 0.16), m.sleeve, 0.02, -0.15, 0.19, 0.2, -0.1);

    muzzlePoint.position.set(0, 0.032, -0.3);
    basePos = new THREE.Vector3(0.22, -0.2, -0.44);
    adsPos = new THREE.Vector3(0, -0.088, -0.34);
  } else if (weaponId === 'uzi') {
    addPart(new THREE.BoxGeometry(0.076, 0.095, 0.28), m.steel, 0, 0.01, 0);
    addPart(new THREE.BoxGeometry(0.082, 0.024, 0.24), m.accent, 0, 0.045, -0.01);
    // Fast reciprocating top bolt handle
    boltPart = addPart(new THREE.BoxGeometry(0.024, 0.026, 0.045), m.chrome, 0, 0.066, -0.02);
    boltRestZ = -0.02;
    addPart(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 10), m.darkMetal, 0, 0.015, -0.19, Math.PI / 2);
    addPart(new THREE.BoxGeometry(0.048, 0.12, 0.062), m.polymer, 0, -0.08, 0.03, -0.1);
    addPart(new THREE.BoxGeometry(0.036, 0.19, 0.046), m.darkMetal, 0, -0.15, 0.02, -0.1);
    addPart(new THREE.BoxGeometry(0.076, 0.076, 0.1), m.glove, 0, -0.095, 0.04);
    addPart(new THREE.BoxGeometry(0.08, 0.08, 0.16), m.sleeve, 0.02, -0.15, 0.18, 0.2, -0.1);

    muzzlePoint.position.set(0, 0.015, -0.28);
    basePos = new THREE.Vector3(0.23, -0.2, -0.44);
    adsPos = new THREE.Vector3(0, -0.095, -0.33);
  } else if (weaponId === 'dual_pistols') {
    // Akimbo Dual Tactical Pistols held symmetrically left & right
    const buildPistol = (side: -1 | 1) => {
      const g = new THREE.Group();
      g.position.set(side * 0.21, 0, 0);
      addPart(new THREE.BoxGeometry(0.044, 0.048, 0.22), m.steel, 0, 0.02, -0.06, 0, 0, 0, g);
      addPart(new THREE.BoxGeometry(0.048, 0.014, 0.2), m.accent, 0, 0.044, -0.06, 0, 0, 0, g);
      addPart(new THREE.BoxGeometry(0.042, 0.032, 0.19), m.darkMetal, 0, -0.01, -0.04, 0, 0, 0, g);
      addPart(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 8), m.chrome, 0, 0.022, -0.19, Math.PI / 2, 0, 0, g);
      addPart(new THREE.BoxGeometry(0.04, 0.125, 0.062), m.polymer, 0, -0.08, 0.03, -0.22, 0, 0, g);
      addPart(new THREE.BoxGeometry(0.068, 0.07, 0.095), m.glove, 0, -0.09, 0.04, 0, 0, 0, g);
      addPart(new THREE.BoxGeometry(0.074, 0.074, 0.16), m.sleeve, side * 0.015, -0.14, 0.17, 0.18, -side * 0.1, 0, g);
      root.add(g);
      return g;
    };
    leftGunGroup = buildPistol(-1);
    rightGunGroup = buildPistol(1);

    muzzlePoint.position.set(0.21, 0.024, -0.24);
    secondaryMuzzlePoint = new THREE.Object3D();
    secondaryMuzzlePoint.position.set(-0.21, 0.024, -0.24);
    root.add(secondaryMuzzlePoint);
    secondaryMuzzleFlash = buildMuzzleFlashGroup();
    secondaryMuzzleFlash.position.copy(secondaryMuzzlePoint.position);
    root.add(secondaryMuzzleFlash);

    basePos = new THREE.Vector3(0, -0.21, -0.44);
    adsPos = new THREE.Vector3(0, -0.14, -0.37);
  } else if (weaponId === 'katana') {
    addPart(new THREE.CylinderGeometry(0.018, 0.02, 0.24, 10), m.darkMetal, 0, -0.12, 0);
    addPart(new THREE.BoxGeometry(0.095, 0.018, 0.065), m.accent, 0, 0.01, 0);
    addPart(new THREE.BoxGeometry(0.014, 0.66, 0.044), m.chrome, 0, 0.35, -0.005);
    addPart(new THREE.BoxGeometry(0.006, 0.66, 0.012), m.glow, 0, 0.35, -0.028);
    addPart(new THREE.ConeGeometry(0.024, 0.09, 4), m.chrome, 0, 0.72, -0.005, 0, Math.PI / 4);
    addPart(new THREE.BoxGeometry(0.082, 0.086, 0.095), m.glove, 0, -0.09, 0.01);
    addPart(new THREE.BoxGeometry(0.088, 0.09, 0.17), m.sleeve, 0.03, -0.17, 0.11, 0.45, -0.2);

    root.rotation.set(0.32, -0.28, 0.22);
    muzzlePoint.position.set(0, 0.5, -0.1);
    basePos = new THREE.Vector3(0.32, -0.26, -0.46);
    adsPos = new THREE.Vector3(0.02, -0.16, -0.36);
  } else if (weaponId === 'scythe') {
    addPart(new THREE.CylinderGeometry(0.018, 0.018, 0.92, 10), m.darkMetal, 0, 0.18, 0);
    addPart(new THREE.BoxGeometry(0.06, 0.09, 0.06), m.accent, 0, 0.58, 0);
    addPart(new THREE.BoxGeometry(0.018, 0.11, 0.36), m.chrome, 0, 0.58, -0.19, 0.18);
    addPart(new THREE.BoxGeometry(0.012, 0.08, 0.26), m.glow, 0, 0.51, -0.42, 0.55);
    addPart(new THREE.BoxGeometry(0.084, 0.084, 0.095), m.glove, 0, -0.06, 0.01);

    root.rotation.set(0.24, -0.22, 0.18);
    muzzlePoint.position.set(0, 0.5, -0.2);
    basePos = new THREE.Vector3(0.34, -0.28, -0.5);
    adsPos = new THREE.Vector3(0.14, -0.22, -0.42);
  } else if (weaponId === 'axe') {
    // Heavy Tactical Battleaxe with double beveled edge & glowing core
    addPart(new THREE.CylinderGeometry(0.022, 0.024, 0.72, 10), m.wood, 0, 0.12, 0);
    addPart(new THREE.CylinderGeometry(0.028, 0.028, 0.16, 10), m.darkMetal, 0, -0.08, 0);
    addPart(new THREE.BoxGeometry(0.054, 0.11, 0.085), m.steel, 0, 0.42, 0);
    // Front curved blade + rear spike
    addPart(new THREE.BoxGeometry(0.018, 0.24, 0.18), m.chrome, 0, 0.42, -0.11, 0.08);
    addPart(new THREE.BoxGeometry(0.008, 0.25, 0.036), m.glow, 0, 0.42, -0.21, 0.08);
    addPart(new THREE.ConeGeometry(0.035, 0.14, 4), m.accent, 0, 0.43, 0.1, Math.PI / 2, 0, Math.PI / 4);
    addPart(new THREE.BoxGeometry(0.086, 0.088, 0.1), m.glove, 0, -0.08, 0.01);
    addPart(new THREE.BoxGeometry(0.09, 0.09, 0.18), m.sleeve, 0.03, -0.17, 0.12, 0.42, -0.2);

    root.rotation.set(0.26, -0.24, 0.16);
    muzzlePoint.position.set(0, 0.42, -0.2);
    basePos = new THREE.Vector3(0.32, -0.27, -0.47);
    adsPos = new THREE.Vector3(0.12, -0.2, -0.4);
  } else if (weaponId === 'grenade') {
    addPart(new THREE.SphereGeometry(0.072, 14, 12), m.steel, 0, 0, 0);
    addPart(new THREE.CylinderGeometry(0.075, 0.075, 0.026, 14), m.accent, 0, 0, 0);
    addPart(new THREE.CylinderGeometry(0.026, 0.032, 0.048, 10), m.chrome, 0, 0.075, 0);
    addPart(new THREE.TorusGeometry(0.022, 0.005, 8, 16), m.glow, 0.032, 0.085, 0);
    addPart(new THREE.BoxGeometry(0.082, 0.082, 0.095), m.glove, 0, -0.08, 0.03);
    muzzlePoint.position.set(0, 0.05, -0.15);
    basePos = new THREE.Vector3(0.24, -0.22, -0.42);
    adsPos = new THREE.Vector3(0.22, -0.2, -0.4);
  } else if (weaponId === 'flashbang') {
    // Cylindrical tactical stun/flash grenade canister with bright cyan bands
    addPart(new THREE.CylinderGeometry(0.044, 0.044, 0.165, 14), m.chrome, 0, 0.01, 0);
    addPart(new THREE.CylinderGeometry(0.047, 0.047, 0.028, 14), m.glow, 0, 0.04, 0);
    addPart(new THREE.CylinderGeometry(0.047, 0.047, 0.028, 14), m.accent, 0, -0.025, 0);
    addPart(new THREE.CylinderGeometry(0.024, 0.028, 0.042, 10), m.darkMetal, 0, 0.105, 0);
    addPart(new THREE.TorusGeometry(0.02, 0.005, 8, 16), m.glow, 0.03, 0.115, 0);
    addPart(new THREE.BoxGeometry(0.082, 0.082, 0.095), m.glove, 0, -0.07, 0.03);
    muzzlePoint.position.set(0, 0.05, -0.15);
    basePos = new THREE.Vector3(0.24, -0.22, -0.42);
    adsPos = new THREE.Vector3(0.22, -0.2, -0.4);
  } else {
    addPart(new THREE.BoxGeometry(0.2, 0.15, 0.09), m.chrome, 0, 0, 0);
    addPart(new THREE.BoxGeometry(0.21, 0.022, 0.095), m.accent, 0, 0.055, 0);
    addPart(new THREE.BoxGeometry(0.075, 0.024, 0.016), m.glow, 0, -0.01, -0.046);
    addPart(new THREE.BoxGeometry(0.024, 0.075, 0.016), m.glow, 0, -0.01, -0.046);
    addPart(new THREE.BoxGeometry(0.08, 0.08, 0.095), m.glove, -0.1, -0.06, 0.03);
    addPart(new THREE.BoxGeometry(0.08, 0.08, 0.095), m.glove, 0.1, -0.06, 0.03);
    muzzlePoint.position.set(0, 0, -0.1);
    basePos = new THREE.Vector3(0.22, -0.23, -0.44);
    adsPos = new THREE.Vector3(0.18, -0.2, -0.4);
  }

  root.add(muzzlePoint);
  root.add(ejectionPoint);

  const muzzleFlash = buildMuzzleFlashGroup();
  muzzleFlash.position.copy(muzzlePoint.position);
  root.add(muzzleFlash);

  return {
    root,
    muzzlePoint,
    muzzleFlash,
    ejectionPoint,
    basePos,
    adsPos,
    accentMaterial: m.accent,
    glowMaterial: m.glow,
    sleeveMaterial: m.sleeve,
    defaultAccentHex: accentHex,
    boltPart,
    boltRestZ,
    pumpPart,
    pumpRestZ,
    cylinderPart,
    hammerPart,
    spinBarrelPart,
    secondaryMuzzlePoint,
    secondaryMuzzleFlash,
    leftGunGroup,
    rightGunGroup,
  };
}

export interface FighterAvatarRig {
  root: THREE.Group;
  bodyRoot: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightLeg: THREE.Group;
  rightKnee: THREE.Group;
  gunGroup: THREE.Group;
  gunMuzzleFlash: THREE.Group;
  muzzlePoint: THREE.Object3D;
  hitMeshes: THREE.Mesh[];
  flashMaterials: THREE.MeshStandardMaterial[];
  sniperLaser: THREE.Line;
  shieldAura: THREE.Mesh;
}

export function buildFighterAvatar(
  team: TeamId,
  faceTexture: THREE.CanvasTexture,
  contactShadowTex: THREE.CanvasTexture,
  fighterId: string,
  textures?: ProceduralTextureSet,
  appearance?: CharacterAppearance,
): FighterAvatarRig {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const app = appearance ?? DEFAULT_CHARACTER_APPEARANCE;
  const teamHex = team === 'blue' ? 0x2563eb : 0xdc2626;
  const customOutfitNum = OUTFIT_COLORS[app.outfitColor]?.num ?? null;
  const vestHex = customOutfitNum ?? teamHex;
  const trimHex = VISOR_GLOWS[app.visorGlow]?.num ?? (team === 'blue' ? 0x38bdf8 : 0xf97316);
  const skinHexNum = SKIN_TONES[app.skinTone]?.num ?? 0xefc098;
  const hairHexNum = HAIR_COLORS[app.hairColor]?.num ?? 0x231a14;

  const skinMat = new THREE.MeshStandardMaterial({
    color: skinHexNum,
    roughness: 0.56,
    metalness: 0.02,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTexture,
    roughness: 0.52,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairHexNum,
    roughness: 0.82,
    metalness: 0.05,
  });
  const armorMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    normalMap: textures?.gunMetalNormal ?? null,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.34,
    metalness: 0.52,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.35,
  });
  const gearDarkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    normalMap: textures?.carbonGripNormal ?? null,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.66,
    metalness: 0.18,
    envMapIntensity: 0.95,
  });
  const teamMat = new THREE.MeshPhysicalMaterial({
    color: vestHex,
    normalMap: textures?.carbonGripNormal ?? null,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.28,
    metalness: 0.24,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.3,
  });
  const iffTeamMat = new THREE.MeshStandardMaterial({
    color: teamHex,
    emissive: teamHex,
    emissiveIntensity: 0.65,
    roughness: 0.24,
    metalness: 0.3,
  });
  const goggleLensMat = new THREE.MeshPhysicalMaterial({
    color: trimHex,
    emissive: trimHex,
    emissiveIntensity: 1.65,
    roughness: 0.08,
    metalness: 0.9,
    clearcoat: 1.0,
    toneMapped: false,
  });
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xfacc15,
    metalness: 0.94,
    roughness: 0.16,
    clearcoat: 0.9,
    envMapIntensity: 1.6,
  });
  const gunMat = new THREE.MeshPhysicalMaterial({
    color: 0x293342,
    normalMap: textures?.gunMetalNormal ?? null,
    roughness: 0.22,
    metalness: 0.9,
    clearcoat: 0.4,
    envMapIntensity: 1.5,
  });

  const flashMaterials: THREE.MeshStandardMaterial[] = [skinMat, faceMat, armorMat, teamMat, gearDarkMat];

  // Ground contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 1.55),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // Articulated 2-segment legs (Hip + Knee joint for natural human walking/running stride!)
  const makeArticulatedLeg = (xOff: number) => {
    const hip = new THREE.Group();
    hip.position.set(xOff, 0.86, 0);

    // Upper thigh (y = 0 .. -0.43)
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.44, 0.32), gearDarkMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    hip.add(thigh);

    const thighHolster = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.18, 0.2), armorMat);
    thighHolster.position.set(0, -0.2, 0.02);
    hip.add(thighHolster);

    // Knee joint at y = -0.42
    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);

    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.1), armorMat);
    kneePad.position.set(0, 0.02, 0.16);
    knee.add(kneePad);

    // Lower shin + combat boot
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.34, 0.29), gearDarkMat);
    shin.position.y = -0.17;
    shin.castShadow = true;
    knee.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.19, 0.42), armorMat);
    boot.position.set(0, -0.35, 0.05);
    boot.castShadow = true;
    knee.add(boot);

    const bootTrim = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.06, 0.43), teamMat);
    bootTrim.position.set(0, -0.27, 0.05);
    knee.add(bootTrim);

    hip.add(knee);
    return { hip, knee };
  };

  const lLeg = makeArticulatedLeg(-0.2);
  const rLeg = makeArticulatedLeg(0.2);
  bodyRoot.add(lLeg.hip, rLeg.hip);

  // Pelvis belt
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.38), armorMat);
  belt.position.y = 0.88;
  bodyRoot.add(belt);

  // Articulated Upper Body (pivots at waist y = 0.92 for walking twist, sprint lean, and recoil!)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.92, 0);
  bodyRoot.add(torsoGroup);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.78, 0.4), armorMat);
  torso.position.y = 0.36;
  torso.castShadow = true;
  torso.receiveShadow = true;
  torsoGroup.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.56, 0.45), teamMat);
  vest.position.y = 0.38;
  vest.castShadow = true;
  torsoGroup.add(vest);

  for (let i = -1; i <= 1; i++) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.09), gearDarkMat);
    pouch.position.set(i * 0.21, 0.24, 0.25);
    torsoGroup.add(pouch);
  }

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.22), armorMat);
  pack.position.set(0, 0.39, -0.29);
  torsoGroup.add(pack);

  // Tactical comms antenna & glowing team IFF chest beacon on vest
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.44, 8), gearDarkMat);
  antenna.position.set(0.18, 0.78, -0.34);
  torsoGroup.add(antenna);

  const chestBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.04), goggleLensMat);
  chestBeacon.position.set(0, 0.54, 0.23);
  torsoGroup.add(chestBeacon);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.14, 10), skinMat);
  neck.position.set(0, 0.78, 0);
  torsoGroup.add(neck);

  // HEAD GROUP WITH VISIBLE EXPRESSIVE FACE (local y = 0.82 -> world y = 1.74)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.82, 0);

  const headMaterials = [skinMat, skinMat, hairMat, skinMat, faceMat, hairMat];
  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.5, 0.48), headMaterials);
  headMesh.position.y = 0.25;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.06), skinMat);
  nose.position.set(0, 0.23, 0.25);
  headGroup.add(nose);

  const earL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.1), skinMat);
  earL.position.set(-0.25, 0.24, 0);
  const earR = earL.clone();
  earR.position.x = 0.25;
  headGroup.add(earL, earR);

  // Customized 3D Headgear (5 Distinct Styles)
  if (app.headgear === 'helmet') {
    const helmetTop = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.55), armorMat);
    helmetTop.position.set(0, 0.46, -0.02);
    helmetTop.castShadow = true;
    headGroup.add(helmetTop);

    const helmetBack = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.28, 0.14), armorMat);
    helmetBack.position.set(0, 0.32, -0.23);
    headGroup.add(helmetBack);

    const helmetStripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.19, 0.56), teamMat);
    helmetStripe.position.set(0, 0.465, -0.02);
    headGroup.add(helmetStripe);

    const goggleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.09), gearDarkMat);
    goggleFrame.position.set(0, 0.44, 0.27);
    headGroup.add(goggleFrame);

    const goggleLensL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.03), goggleLensMat);
    goggleLensL.position.set(-0.1, 0.44, 0.31);
    const goggleLensR = goggleLensL.clone();
    goggleLensR.position.x = 0.1;
    headGroup.add(goggleLensL, goggleLensR);
  } else if (app.headgear === 'visor') {
    // Stylized sculpted hair top + glowing cyber wrap-around visor over brow
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.52), hairMat);
    hairTop.position.set(0, 0.51, -0.01);
    hairTop.castShadow = true;
    headGroup.add(hairTop);

    const hairCrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.44), hairMat);
    hairCrest.position.set(0, 0.58, 0.03);
    headGroup.add(hairCrest);

    const visorBand = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.11, 0.52), gearDarkMat);
    visorBand.position.set(0, 0.39, 0.02);
    headGroup.add(visorBand);

    const cyberLens = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.06), goggleLensMat);
    cyberLens.position.set(0, 0.39, 0.27);
    headGroup.add(cyberLens);
  } else if (app.headgear === 'beret') {
    // Angled tactical commando beret + visible side hair + glowing crest emblem
    const hairSide = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.5), hairMat);
    hairSide.position.set(0, 0.46, -0.01);
    headGroup.add(hairSide);

    const beretGroup = new THREE.Group();
    beretGroup.position.set(0.03, 0.53, -0.01);
    beretGroup.rotation.z = -0.18;
    const beretCap = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.27, 0.13, 14), teamMat);
    beretCap.castShadow = true;
    const beretBand = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 14), gearDarkMat);
    beretBand.position.y = -0.06;
    const beretBadge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.04), goggleLensMat);
    beretBadge.position.set(-0.1, 0.0, 0.28);
    beretGroup.add(beretCap, beretBand, beretBadge);
    headGroup.add(beretGroup);
  } else if (app.headgear === 'bandana') {
    // Spiky hair + forehead combat bandana + twin trailing knot tails
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.14, 0.51), hairMat);
    hairTop.position.set(0, 0.52, -0.01);
    hairTop.castShadow = true;
    headGroup.add(hairTop);

    for (let i = -1; i <= 1; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 5), hairMat);
      spike.position.set(i * 0.13, 0.62, 0.02);
      spike.rotation.x = -0.25;
      headGroup.add(spike);
    }

    const band = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.11, 0.52), teamMat);
    band.position.set(0, 0.43, 0);
    headGroup.add(band);

    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, 0.04), goggleLensMat);
    plate.position.set(0, 0.43, 0.27);
    headGroup.add(plate);

    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.03), teamMat);
    tailL.position.set(-0.06, 0.34, -0.3);
    tailL.rotation.set(0.42, 0, 0.22);
    const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.03), teamMat);
    tailR.position.set(0.06, 0.33, -0.3);
    tailR.rotation.set(0.48, 0, -0.22);
    headGroup.add(tailL, tailR);
  } else {
    // Champion Crown + stylized hair
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.13, 0.51), hairMat);
    hairTop.position.set(0, 0.5, -0.01);
    headGroup.add(hairTop);

    const crownRing = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.12, 8), goldMat);
    crownRing.position.set(0, 0.59, 0);
    crownRing.castShadow = true;
    headGroup.add(crownRing);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const point = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 4), goldMat);
      point.position.set(Math.sin(a) * 0.22, 0.7, Math.cos(a) * 0.22);
      headGroup.add(point);
    }
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), goggleLensMat);
    jewel.position.set(0, 0.6, 0.25);
    headGroup.add(jewel);
  }

  // Team IFF comm earpieces so Blue vs Red teams stay instantly readable even with custom outfits
  const commL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 10), gearDarkMat);
  commL.rotation.z = Math.PI / 2;
  commL.position.set(-0.28, 0.26, -0.01);
  const commLedL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 8), iffTeamMat);
  commLedL.rotation.z = Math.PI / 2;
  commLedL.position.set(-0.29, 0.26, -0.01);
  const commR = commL.clone();
  commR.position.x = 0.28;
  const commLedR = commLedL.clone();
  commLedR.position.x = 0.29;
  headGroup.add(commL, commLedL, commR, commLedR);

  torsoGroup.add(headGroup);

  // Articulated Arms attached to Torso
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.5, 0.64, 0);
  const lShoulder = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.32), armorMat);
  lShoulder.position.y = -0.06;
  const lSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.56, 0.25), teamMat);
  lSleeve.position.y = -0.32;
  lSleeve.castShadow = true;
  const lGlove = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.18, 0.24), gearDarkMat);
  lGlove.position.y = -0.62;
  leftArm.add(lShoulder, lSleeve, lGlove);
  leftArm.rotation.x = -0.72;
  leftArm.rotation.z = -0.22;
  torsoGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.5, 0.64, 0);
  const rShoulder = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.32), armorMat);
  rShoulder.position.y = -0.06;
  const rSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.56, 0.25), teamMat);
  rSleeve.position.y = -0.32;
  rSleeve.castShadow = true;
  const rGlove = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.18, 0.24), gearDarkMat);
  rGlove.position.y = -0.62;
  rightArm.add(rShoulder, rSleeve, rGlove);
  rightArm.rotation.x = -1.25;
  torsoGroup.add(rightArm);

  // Composite 3D Rifle in right hand + 3rd-person muzzle flash
  const gunGroup = new THREE.Group();
  gunGroup.position.set(-0.08, -0.6, 0.12);
  gunGroup.rotation.x = Math.PI / 2;
  const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.72), gunMat);
  gunBody.position.z = 0.22;
  const gunBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 0.32, 8),
    gearDarkMat,
  );
  gunBarrel.rotation.x = Math.PI / 2;
  gunBarrel.position.set(0, 0.02, 0.68);
  const gunStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.5), teamMat);
  gunStripe.position.set(0, 0.04, 0.22);
  const gunMag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.1), gearDarkMat);
  gunMag.position.set(0, -0.14, 0.28);
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.02, 0.88);
  const gunMuzzleFlash = buildMuzzleFlashGroup();
  gunMuzzleFlash.position.copy(muzzlePoint.position);
  gunMuzzleFlash.rotation.y = Math.PI; // orient forward along +Z of third-person rifle
  gunMuzzleFlash.scale.setScalar(1.35);
  gunGroup.add(gunBody, gunBarrel, gunStripe, gunMag, muzzlePoint, gunMuzzleFlash);
  rightArm.add(gunGroup);

  // Dedicated invisible hitboxes tagged with fighterId & hitZone
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const headHitbox = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.64, 0.68), hitMat);
  headHitbox.position.set(0, 0.26, 0);
  headHitbox.userData = { hitZone: 'head', fighterId };
  headGroup.add(headHitbox);

  const bodyHitbox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.58, 0.76), hitMat);
  bodyHitbox.position.set(0, 0.85, 0);
  bodyHitbox.userData = { hitZone: 'body', fighterId };
  bodyRoot.add(bodyHitbox);

  // Sniper telegraph laser
  const laserGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 1),
  ]);
  const laserMat = new THREE.LineBasicMaterial({
    color: 0xff2a2a,
    transparent: true,
    opacity: 0.85,
  });
  const sniperLaser = new THREE.Line(laserGeo, laserMat);
  sniperLaser.visible = false;
  sniperLaser.frustumCulled = false;

  // Parry / Heal aura
  const shieldAura = new THREE.Mesh(
    new THREE.CylinderGeometry(0.82, 0.82, 2.25, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: team === 'blue' ? 0x38bdf8 : 0x10b981,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  shieldAura.position.y = 1.12;
  shieldAura.visible = false;
  bodyRoot.add(shieldAura);

  return {
    root,
    bodyRoot,
    torsoGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg: lLeg.hip,
    leftKnee: lLeg.knee,
    rightLeg: rLeg.hip,
    rightKnee: rLeg.knee,
    gunGroup,
    gunMuzzleFlash,
    muzzlePoint,
    hitMeshes: [headHitbox, bodyHitbox],
    flashMaterials,
    sniperLaser,
    shieldAura,
  };
}
