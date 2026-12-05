import { FighterAvatarRig } from './models';
import { VictoryDanceDef, VictoryDanceId } from './types';

export const VICTORY_DANCES: Record<VictoryDanceId, VictoryDanceDef> = {
  salute: {
    id: 'salute',
    name: 'Taktik Selam',
    description: 'Göğüs vuruşu ve keskin kahraman selamı',
    price: 0,
    accentHex: '#38bdf8',
    accentNum: 0x38bdf8,
    tempoBpm: 112,
  },
  floss: {
    id: 'floss',
    name: 'Floss Dansı',
    description: 'Hızlı kalça ritmi ve çapraz kol savuruşu',
    price: 280,
    accentHex: '#34d399',
    accentNum: 0x34d399,
    tempoBpm: 132,
  },
  robot: {
    id: 'robot',
    name: 'Siber Robot',
    description: 'Mekanik keskin eklem kilitleme hareketleri',
    price: 360,
    accentHex: '#a78bfa',
    accentNum: 0xa78bfa,
    tempoBpm: 118,
  },
  shuffle: {
    id: 'shuffle',
    name: 'Zafer Shuffle',
    description: 'Enerjik ayak çalışması ve yumruk temposu',
    price: 450,
    accentHex: '#fb923c',
    accentNum: 0xfb923c,
    tempoBpm: 138,
  },
  breakspin: {
    id: 'breakspin',
    name: '360° Break Spin',
    description: 'Havada tam tur dönüşlü akrobatik kutlama',
    price: 580,
    accentHex: '#f43f5e',
    accentNum: 0xf43f5e,
    tempoBpm: 128,
  },
  champion: {
    id: 'champion',
    name: 'Kral Şovu',
    description: 'Şampiyon kas pozu, zıplama ve seyirci selamı',
    price: 720,
    accentHex: '#facc15',
    accentNum: 0xfacc15,
    tempoBpm: 122,
  },
};

export const VICTORY_DANCE_LIST: VictoryDanceId[] = [
  'salute',
  'floss',
  'robot',
  'shuffle',
  'breakspin',
  'champion',
];

function resetJoints(rig: FighterAvatarRig): void {
  rig.bodyRoot.position.set(0, 0, 0);
  rig.bodyRoot.rotation.set(0, 0, 0);
  rig.torsoGroup.rotation.set(0, 0, 0);
  rig.headGroup.rotation.set(0, 0, 0);
  rig.leftArm.rotation.set(0, 0, 0);
  rig.rightArm.rotation.set(0, 0, 0);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.leftKnee.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);
  rig.rightKnee.rotation.set(0, 0, 0);
}

export function resetRigAfterDance(rig: FighterAvatarRig): void {
  resetJoints(rig);
  rig.leftArm.rotation.set(-0.72, 0, -0.22);
  rig.rightArm.rotation.set(-1.25, 0, 0);
  rig.gunGroup.visible = true;
}

/**
 * Applies a full articulated procedural 3D victory dance pose to FighterAvatarRig.
 * Zero allocations per frame.
 */
export function applyVictoryDancePose(
  rig: FighterAvatarRig,
  danceId: VictoryDanceId,
  t: number,
  baseRotY = 0,
): void {
  resetJoints(rig);
  rig.gunGroup.visible = false;

  if (danceId === 'salute') {
    const cycle = t % 2.6;
    const bounce = Math.abs(Math.sin(t * 4.2)) * 0.045;
    rig.bodyRoot.position.y = bounce;
    rig.root.rotation.y = baseRotY + Math.sin(t * 1.1) * 0.14;

    if (cycle < 1.1) {
      // Proud double chest thump
      const thump = Math.sin(cycle * Math.PI * 3.6);
      rig.torsoGroup.rotation.x = -0.05 + thump * 0.04;
      rig.rightArm.rotation.x = -1.65 + thump * 0.28;
      rig.rightArm.rotation.z = 0.65;
      rig.leftArm.rotation.x = -0.35;
      rig.leftArm.rotation.z = -0.28;
    } else {
      // Crisp tactical forehead salute + left fist pump
      const pump = Math.sin((cycle - 1.1) * 5.2);
      rig.torsoGroup.rotation.x = -0.08;
      rig.rightArm.rotation.x = -2.45;
      rig.rightArm.rotation.z = 0.42;
      rig.rightArm.rotation.y = -0.25;
      rig.leftArm.rotation.x = -0.85 - Math.max(0, pump) * 0.65;
      rig.leftArm.rotation.z = -0.35;
    }

    rig.headGroup.rotation.x = -0.06 + Math.sin(t * 4.2) * 0.08;
    rig.headGroup.rotation.y = Math.sin(t * 2.1) * 0.12;
    rig.leftLeg.rotation.z = -0.08;
    rig.rightLeg.rotation.z = 0.08;
    rig.leftKnee.rotation.x = bounce * 1.4;
    rig.rightKnee.rotation.x = bounce * 1.4;
    return;
  }

  if (danceId === 'floss') {
    const beat = t * 7.8;
    const swing = Math.sin(beat);
    const hipSway = -swing * 0.22;
    const backPass = Math.sin(beat * 0.5) > 0 ? 1 : -1;

    rig.root.rotation.y = baseRotY + Math.sin(t * 1.4) * 0.18;
    rig.bodyRoot.position.x = hipSway * 0.42;
    rig.bodyRoot.position.y = Math.abs(Math.cos(beat)) * 0.06;
    rig.bodyRoot.rotation.z = hipSway * 0.38;

    rig.torsoGroup.rotation.z = -hipSway * 0.55;
    rig.torsoGroup.rotation.y = swing * 0.26;
    rig.headGroup.rotation.z = hipSway * 0.35;
    rig.headGroup.rotation.y = -swing * 0.16;

    // Both arms sweep together across front/back of hips opposite the hip sway
    const armZ = swing * 0.88;
    const armX = backPass > 0 ? -0.42 : 0.48;
    rig.leftArm.rotation.z = -0.15 + armZ;
    rig.leftArm.rotation.x = armX + Math.abs(swing) * 0.12;
    rig.rightArm.rotation.z = 0.15 + armZ;
    rig.rightArm.rotation.x = -armX * 0.85 + Math.abs(swing) * 0.12;

    rig.leftLeg.rotation.z = -0.14 - hipSway * 0.35;
    rig.rightLeg.rotation.z = 0.14 - hipSway * 0.35;
    rig.leftKnee.rotation.x = 0.16 + Math.max(0, swing) * 0.22;
    rig.rightKnee.rotation.x = 0.16 + Math.max(0, -swing) * 0.22;
    return;
  }

  if (danceId === 'robot') {
    // Stepped / quantized mechanical beat poses (4 distinct robotic hits)
    const stepFloat = t * 2.6;
    const stepIdx = Math.floor(stepFloat) % 4;
    const frac = stepFloat - Math.floor(stepFloat);
    // Sharp snap-in curve with tiny mechanical overshoot
    const snap = Math.min(1, frac * 5.2);
    const jitter = frac < 0.22 ? Math.sin(frac * 55) * 0.045 : 0;

    rig.root.rotation.y = baseRotY + (stepIdx === 1 ? -0.25 : stepIdx === 3 ? 0.25 : 0) * snap;
    rig.bodyRoot.position.y = (stepIdx % 2 === 0 ? 0.0 : -0.05) * snap;

    if (stepIdx === 0) {
      rig.torsoGroup.rotation.y = 0.28 * snap + jitter;
      rig.headGroup.rotation.y = -0.35 * snap;
      rig.headGroup.rotation.z = 0.14 * snap;
      rig.leftArm.rotation.x = -1.55 * snap;
      rig.leftArm.rotation.z = -0.15;
      rig.rightArm.rotation.x = -0.45 * snap;
      rig.rightArm.rotation.z = 0.95 * snap;
      rig.leftLeg.rotation.x = -0.18 * snap;
      rig.leftKnee.rotation.x = 0.32 * snap;
    } else if (stepIdx === 1) {
      rig.torsoGroup.rotation.y = -0.28 * snap + jitter;
      rig.torsoGroup.rotation.z = -0.1 * snap;
      rig.headGroup.rotation.y = 0.38 * snap;
      rig.headGroup.rotation.x = -0.12 * snap;
      rig.leftArm.rotation.x = -0.4 * snap;
      rig.leftArm.rotation.z = -1.15 * snap;
      rig.rightArm.rotation.x = -1.65 * snap;
      rig.rightArm.rotation.z = 0.18;
      rig.rightLeg.rotation.x = -0.2 * snap;
      rig.rightKnee.rotation.x = 0.35 * snap;
    } else if (stepIdx === 2) {
      rig.torsoGroup.rotation.x = 0.18 * snap + jitter;
      rig.headGroup.rotation.x = -0.22 * snap;
      rig.leftArm.rotation.x = -2.35 * snap;
      rig.leftArm.rotation.z = -0.45 * snap;
      rig.rightArm.rotation.x = -2.35 * snap;
      rig.rightArm.rotation.z = 0.45 * snap;
      rig.leftLeg.rotation.x = -0.22 * snap;
      rig.rightLeg.rotation.x = -0.22 * snap;
      rig.leftKnee.rotation.x = 0.42 * snap;
      rig.rightKnee.rotation.x = 0.42 * snap;
    } else {
      rig.torsoGroup.rotation.z = 0.14 * snap + jitter;
      rig.headGroup.rotation.z = -0.26 * snap;
      rig.leftArm.rotation.x = -1.35 * snap;
      rig.leftArm.rotation.z = -0.78 * snap;
      rig.rightArm.rotation.x = -1.35 * snap;
      rig.rightArm.rotation.z = 0.78 * snap;
      rig.leftLeg.rotation.z = -0.16 * snap;
      rig.rightLeg.rotation.z = 0.16 * snap;
    }
    return;
  }

  if (danceId === 'shuffle') {
    const beat = t * 7.2;
    const s = Math.sin(beat);
    const hop = Math.abs(Math.sin(beat));

    rig.root.rotation.y = baseRotY + Math.sin(beat * 0.5) * 0.48;
    rig.bodyRoot.position.y = hop * 0.22;
    rig.bodyRoot.position.x = Math.cos(beat * 0.5) * 0.16;

    // Alternating high-energy shuffle kicks
    rig.leftLeg.rotation.x = -s * 0.85;
    rig.leftLeg.rotation.z = -0.14 - Math.max(0, s) * 0.18;
    rig.leftKnee.rotation.x = Math.max(0, -s) * 0.95 + 0.12;

    rig.rightLeg.rotation.x = s * 0.85;
    rig.rightLeg.rotation.z = 0.14 + Math.max(0, -s) * 0.18;
    rig.rightKnee.rotation.x = Math.max(0, s) * 0.95 + 0.12;

    // Pumping arms & grooving upper body
    rig.torsoGroup.rotation.y = -s * 0.34;
    rig.torsoGroup.rotation.z = s * 0.12;
    rig.torsoGroup.rotation.x = 0.1;
    rig.headGroup.rotation.y = s * 0.24;
    rig.headGroup.rotation.x = -0.06 + hop * 0.1;

    rig.leftArm.rotation.x = -1.1 + s * 0.85;
    rig.leftArm.rotation.z = -0.45 - Math.abs(s) * 0.25;
    rig.rightArm.rotation.x = -1.1 - s * 0.85;
    rig.rightArm.rotation.z = 0.45 + Math.abs(s) * 0.25;
    return;
  }

  if (danceId === 'breakspin') {
    // 2.2s acrobatic loop: crouch windup -> explosive 360° air spin -> hero landing pose!
    const period = 2.2;
    const p = (t % period) / period;

    if (p < 0.24) {
      // Wind-up crouch
      const u = p / 0.24;
      rig.root.rotation.y = baseRotY - u * 0.6;
      rig.bodyRoot.position.y = -u * 0.24;
      rig.torsoGroup.rotation.x = u * 0.35;
      rig.leftLeg.rotation.x = -u * 0.55;
      rig.rightLeg.rotation.x = -u * 0.55;
      rig.leftKnee.rotation.x = u * 1.05;
      rig.rightKnee.rotation.x = u * 1.05;
      rig.leftArm.rotation.x = 0.45 * u;
      rig.leftArm.rotation.z = -0.65 * u;
      rig.rightArm.rotation.x = -0.8 * u;
      rig.rightArm.rotation.z = 0.55 * u;
    } else if (p < 0.72) {
      // Mid-air 360° spin!
      const u = (p - 0.24) / 0.48;
      const airArc = Math.sin(u * Math.PI);
      rig.root.rotation.y = baseRotY - 0.6 + u * Math.PI * 2 + 0.6;
      rig.bodyRoot.position.y = airArc * 0.72;
      rig.bodyRoot.rotation.z = Math.sin(u * Math.PI) * 0.24;
      rig.torsoGroup.rotation.x = -0.18 * airArc;
      // Dramatic outstretched helicopter arms & tucked spinning knees
      rig.leftArm.rotation.z = -1.45 * airArc - 0.25;
      rig.leftArm.rotation.x = -0.6;
      rig.rightArm.rotation.z = 1.45 * airArc + 0.25;
      rig.rightArm.rotation.x = -0.6;
      rig.leftLeg.rotation.x = -0.85 * airArc;
      rig.leftKnee.rotation.x = 1.25 * airArc;
      rig.rightLeg.rotation.x = 0.35 * airArc;
      rig.rightKnee.rotation.x = 0.9 * airArc;
    } else {
      // Confident hero landing freeze & bounce
      const u = (p - 0.72) / 0.28;
      const settle = Math.sin(u * Math.PI) * 0.12;
      rig.root.rotation.y = baseRotY;
      rig.bodyRoot.position.y = -settle;
      rig.torsoGroup.rotation.x = -0.06;
      rig.torsoGroup.rotation.y = 0.24;
      rig.headGroup.rotation.y = -0.22;
      rig.leftArm.rotation.z = -0.95;
      rig.leftArm.rotation.x = -2.25;
      rig.rightArm.rotation.z = 0.95;
      rig.rightArm.rotation.x = -2.25;
      rig.leftLeg.rotation.z = -0.22;
      rig.rightLeg.rotation.z = 0.22;
      rig.leftKnee.rotation.x = settle * 2.5;
      rig.rightKnee.rotation.x = settle * 2.5;
    }
    return;
  }

  // 'champion' — Kral Şovu: flex, double sky-point & victory leaps
  const beat = t * 5.4;
  const phase = (t % 3.2) / 3.2;
  const hop = Math.abs(Math.sin(beat));

  rig.root.rotation.y = baseRotY + Math.sin(t * 1.6) * 0.32;
  rig.bodyRoot.position.y = hop * 0.16;

  if (phase < 0.5) {
    // Double champion bicep flex + swagger sway
    const sway = Math.sin(beat);
    rig.torsoGroup.rotation.z = sway * 0.14;
    rig.torsoGroup.rotation.x = -0.1;
    rig.headGroup.rotation.y = -sway * 0.22;
    rig.headGroup.rotation.x = -0.08;
    rig.leftArm.rotation.z = -1.35 - Math.abs(sway) * 0.2;
    rig.leftArm.rotation.x = -1.55;
    rig.rightArm.rotation.z = 1.35 + Math.abs(sway) * 0.2;
    rig.rightArm.rotation.x = -1.55;
    rig.leftLeg.rotation.z = -0.18;
    rig.rightLeg.rotation.z = 0.18;
    rig.leftKnee.rotation.x = 0.14 + hop * 0.18;
    rig.rightKnee.rotation.x = 0.14 + hop * 0.18;
  } else {
    // Alternating sky-pointing crowd hype + victory jump
    const alt = Math.sin(beat * 1.4);
    rig.torsoGroup.rotation.y = alt * 0.28;
    rig.torsoGroup.rotation.x = -0.12;
    rig.headGroup.rotation.y = -alt * 0.18;
    rig.headGroup.rotation.x = -0.15;
    rig.leftArm.rotation.x = alt > 0 ? -2.85 : -0.85;
    rig.leftArm.rotation.z = -0.55;
    rig.rightArm.rotation.x = alt <= 0 ? -2.85 : -0.85;
    rig.rightArm.rotation.z = 0.55;
    rig.leftLeg.rotation.x = alt * 0.32;
    rig.rightLeg.rotation.x = -alt * 0.32;
    rig.leftKnee.rotation.x = Math.max(0, -alt) * 0.45 + 0.1;
    rig.rightKnee.rotation.x = Math.max(0, alt) * 0.45 + 0.1;
  }
}
