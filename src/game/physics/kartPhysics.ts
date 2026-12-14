import * as THREE from 'three';
import { ControllerInputPayload, PlayerSlot, PowerUpType } from '../../types/controller';
import { BakedTrack, projectOntoTrack } from '../tracks/trackDefinitions';
import { getVehicleSpec } from '../vehicles/vehicleCatalog';

export interface KartRuntimeState {
  slot: number;
  controllerId: string;
  name: string;
  colorHex: string;
  vehicleId: string;
  vehicleColor: string;
  position: THREE.Vector3;
  heading: number;
  speed: number;
  steerAngle: number;
  driftActive: boolean;
  driftDir: number;
  driftCharge: number;
  nitroFuel: number;
  boostTimer: number;
  itemHeld: PowerUpType | null;
  shieldTimer: number;
  slowTimer: number;
  spinOutTimer: number;
  hornPulse: number;
  prevHornButton: boolean;
  prevItemButton: boolean;
  lap: number;
  checkpointStage: number; // 0 -> 1 -> 2 -> 3
  lastSampleIdx: number;
  curveT: number;
  raceProgress: number;
  rank: number;
  lapStartTimeMs: number;
  bestLapMs: number;
  finished: boolean;
  finishTimeMs: number;
}

export interface HazardObject {
  id: string;
  type: 'oil_trap' | 'rocket';
  ownerControllerId: string;
  position: THREE.Vector3;
  heading: number;
  curveT: number;
  ttl: number;
}

export interface ItemBoxNode {
  id: string;
  t: number;
  position: THREE.Vector3;
  respawnTimer: number;
}

export function createInitialKarts(
  players: PlayerSlot[],
  baked: BakedTrack
): KartRuntimeState[] {
  const startSample = baked.samples[0];
  const heading = Math.atan2(-startSample.tangent.x, -startSample.tangent.z);

  return players.map((p, idx) => {
    const row = Math.floor(idx / 2);
    const col = idx % 2 === 0 ? -1 : 1;
    const lateral = col * 2.6;
    const backOffset = row * 4.5 + 3.0;

    const pos = startSample.point
      .clone()
      .addScaledVector(startSample.right, lateral)
      .addScaledVector(startSample.tangent, -backOffset);

    return {
      slot: p.slot,
      controllerId: p.controllerId,
      name: p.name,
      colorHex: p.colorHex,
      vehicleId: p.vehicleId,
      vehicleColor: p.vehicleColor,
      position: pos,
      heading,
      speed: 0,
      steerAngle: 0,
      driftActive: false,
      driftDir: 0,
      driftCharge: 0,
      nitroFuel: 100,
      boostTimer: 0,
      itemHeld: null,
      shieldTimer: 0,
      slowTimer: 0,
      spinOutTimer: 0,
      hornPulse: 0,
      prevHornButton: false,
      prevItemButton: false,
      lap: 1,
      checkpointStage: 0,
      lastSampleIdx: 0,
      curveT: 0,
      raceProgress: 0,
      rank: idx + 1,
      lapStartTimeMs: 0,
      bestLapMs: 0,
      finished: false,
      finishTimeMs: 0,
    };
  });
}

export function createItemBoxes(baked: BakedTrack): ItemBoxNode[] {
  const boxes: ItemBoxNode[] = [];
  baked.definition.itemBoxTs.forEach((t, idx) => {
    const sampleIdx = Math.floor(t * baked.samples.length) % baked.samples.length;
    const s = baked.samples[sampleIdx];
    for (const side of [-2.8, 2.8]) {
      const pos = s.point.clone().addScaledVector(s.right, side);
      pos.y += 1.05;
      boxes.push({
        id: `box-${idx}-${side}`,
        t,
        position: pos,
        respawnTimer: 0,
      });
    }
  });
  return boxes;
}

const POWER_UPS: PowerUpType[] = [
  'speed_boost',
  'shield',
  'oil_trap',
  'rocket',
  'slow_down',
];

const _projPoint = new THREE.Vector3();
const _projTangent = new THREE.Vector3();
const _projRight = new THREE.Vector3();

export interface StepPhysicsCallbacks {
  onHorn?: (kart: KartRuntimeState) => void;
  onItemPickup?: (kart: KartRuntimeState, item: PowerUpType) => void;
  onItemUse?: (kart: KartRuntimeState, item: PowerUpType) => void;
  onBoost?: (kart: KartRuntimeState) => void;
  onFinishLap?: (kart: KartRuntimeState, isFinalLap: boolean) => void;
  onCollision?: (kart: KartRuntimeState, intensity: number) => void;
  onHazardHit?: (kart: KartRuntimeState) => void;
}

export function stepRacePhysics(
  karts: KartRuntimeState[],
  inputsByPlayer: Record<string, ControllerInputPayload | undefined>,
  baked: BakedTrack,
  itemBoxes: ItemBoxNode[],
  hazards: HazardObject[],
  totalLaps: number,
  raceElapsedMs: number,
  raceStarted: boolean,
  dt: number,
  callbacks: StepPhysicsCallbacks
) {
  const clampedDt = Math.min(dt, 0.05);
  const roadHalfW = baked.definition.roadHalfWidth;

  // Update item box respawns
  for (const box of itemBoxes) {
    if (box.respawnTimer > 0) {
      box.respawnTimer = Math.max(0, box.respawnTimer - clampedDt);
    }
  }

  // Update active hazards (rockets & oil traps)
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i];
    h.ttl -= clampedDt;
    if (h.ttl <= 0) {
      hazards.splice(i, 1);
      continue;
    }
    if (h.type === 'rocket') {
      const forwardX = -Math.sin(h.heading);
      const forwardZ = -Math.cos(h.heading);
      h.position.x += forwardX * 68 * clampedDt;
      h.position.z += forwardZ * 68 * clampedDt;
      const proj = projectOntoTrack(baked, h.position, _projPoint, _projTangent, _projRight);
      h.position.y = proj.closestPoint.y + 0.8;
      // Gently steer rocket along track tangent
      const targetHeading = Math.atan2(-proj.tangent.x, -proj.tangent.z);
      let diff = targetHeading - h.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      h.heading += diff * Math.min(1, clampedDt * 6);
    }
  }

  // Update each kart
  for (const kart of karts) {
    const spec = getVehicleSpec(kart.vehicleId);
    const input = inputsByPlayer[kart.controllerId];
    const buttons = input?.buttons;
    const rawSteer = input?.analog?.steering ?? input?.analog?.x ?? 0;

    // Timers
    if (kart.boostTimer > 0) kart.boostTimer = Math.max(0, kart.boostTimer - clampedDt);
    if (kart.shieldTimer > 0) kart.shieldTimer = Math.max(0, kart.shieldTimer - clampedDt);
    if (kart.slowTimer > 0) kart.slowTimer = Math.max(0, kart.slowTimer - clampedDt);
    if (kart.spinOutTimer > 0) kart.spinOutTimer = Math.max(0, kart.spinOutTimer - clampedDt);
    if (kart.hornPulse > 0) kart.hornPulse = Math.max(0, kart.hornPulse - clampedDt * 1.8);

    // Horn edge trigger (works even during countdown!)
    const hornNow = Boolean(buttons?.horn);
    if (hornNow && !kart.prevHornButton) {
      kart.hornPulse = 1;
      callbacks.onHorn?.(kart);
    }
    kart.prevHornButton = hornNow;

    if (!raceStarted || kart.finished) {
      kart.speed *= Math.max(0, 1 - clampedDt * 4);
      continue;
    }

    // Vehicle stat scalars
    const topSpeed = 34 + (spec.stats.maxSpeed / 100) * 16; // 34..50 units/s
    const accelRate = 22 + (spec.stats.acceleration / 100) * 16;
    const turnRate = 1.65 + (spec.stats.handling / 100) * 0.9;
    const driftBonus = 0.45 + (spec.stats.drift / 100) * 0.55;
    const nitroPower = 12 + (spec.stats.nitro / 100) * 8;

    // Spinout lock
    if (kart.spinOutTimer > 0) {
      kart.speed *= Math.max(0, 1 - clampedDt * 3.5);
    } else {
      const accelPressed = Boolean(buttons?.accelerate) || (input?.analog?.y ?? 0) > 0.35;
      const brakePressed = Boolean(buttons?.brake) || (input?.analog?.y ?? 0) < -0.45;
      const driftPressed = Boolean(buttons?.drift || buttons?.leftTrigger);
      const boostPressed = Boolean(buttons?.boost || buttons?.rightTrigger);

      // Nitro boost consumption & recharge
      if (boostPressed && kart.nitroFuel > 5 && kart.speed > 5) {
        if (kart.boostTimer <= 0.05) {
          callbacks.onBoost?.(kart);
        }
        kart.boostTimer = Math.max(kart.boostTimer, 0.25);
        kart.nitroFuel = Math.max(0, kart.nitroFuel - 34 * clampedDt);
      } else {
        kart.nitroFuel = Math.min(100, kart.nitroFuel + 7.5 * clampedDt);
      }

      // Item activation edge trigger (X button)
      const itemNow = Boolean(buttons?.item);
      if (itemNow && !kart.prevItemButton && kart.itemHeld) {
        const usedItem = kart.itemHeld;
        kart.itemHeld = null;
        callbacks.onItemUse?.(kart, usedItem);
        if (usedItem === 'speed_boost') {
          kart.boostTimer = 2.4;
          callbacks.onBoost?.(kart);
        } else if (usedItem === 'shield') {
          kart.shieldTimer = 6.5;
        } else if (usedItem === 'oil_trap') {
          const dropPos = kart.position.clone();
          dropPos.x += Math.sin(kart.heading) * 3.0;
          dropPos.z += Math.cos(kart.heading) * 3.0;
          hazards.push({
            id: `oil-${Date.now()}-${kart.slot}`,
            type: 'oil_trap',
            ownerControllerId: kart.controllerId,
            position: dropPos,
            heading: kart.heading,
            curveT: kart.curveT,
            ttl: 14,
          });
        } else if (usedItem === 'rocket') {
          const launchPos = kart.position.clone();
          launchPos.x -= Math.sin(kart.heading) * 3.0;
          launchPos.z -= Math.cos(kart.heading) * 3.0;
          hazards.push({
            id: `rocket-${Date.now()}-${kart.slot}`,
            type: 'rocket',
            ownerControllerId: kart.controllerId,
            position: launchPos,
            heading: kart.heading,
            curveT: kart.curveT,
            ttl: 5.5,
          });
        } else if (usedItem === 'slow_down') {
          for (const other of karts) {
            if (other.controllerId !== kart.controllerId && other.shieldTimer <= 0) {
              other.slowTimer = 3.5;
            }
          }
        }
      }
      kart.prevItemButton = itemNow;

      // Speed calculation
      const slowMult = kart.slowTimer > 0 ? 0.58 : 1;
      const effectiveMax = (topSpeed + (kart.boostTimer > 0 ? nitroPower : 0)) * slowMult;

      if (accelPressed) {
        kart.speed += accelRate * (kart.boostTimer > 0 ? 1.45 : 1) * clampedDt;
      } else if (brakePressed) {
        if (kart.speed > 1.5) {
          kart.speed -= 42 * clampedDt;
        } else {
          kart.speed -= 18 * clampedDt; // Reverse
        }
      } else {
        // Natural rolling friction
        kart.speed *= Math.max(0, 1 - clampedDt * 1.4);
      }

      kart.speed = Math.max(-16, Math.min(effectiveMax, kart.speed));

      // Drifting + Mini-Turbo Charge
      if (driftPressed && kart.speed > 14 && Math.abs(rawSteer) > 0.15) {
        if (!kart.driftActive) {
          kart.driftActive = true;
          kart.driftDir = Math.sign(rawSteer);
        }
        kart.driftCharge = Math.min(2.0, kart.driftCharge + clampedDt * driftBonus);
      } else {
        if (kart.driftActive && kart.driftCharge > 0.85) {
          kart.boostTimer = Math.max(kart.boostTimer, kart.driftCharge > 1.5 ? 1.6 : 0.95);
          callbacks.onBoost?.(kart);
        }
        kart.driftActive = false;
        kart.driftDir = 0;
        kart.driftCharge = 0;
      }

      // Steering
      const steerFactor = kart.driftActive
        ? rawSteer * 0.85 + kart.driftDir * 0.45
        : rawSteer;
      kart.steerAngle = THREE.MathUtils.lerp(kart.steerAngle, steerFactor, Math.min(1, clampedDt * 12));

      const speedTurnMult = Math.min(1, Math.abs(kart.speed) / 10);
      const reverseSign = kart.speed < -0.5 ? -1 : 1;
      kart.heading -= kart.steerAngle * turnRate * speedTurnMult * reverseSign * clampedDt;
    }

    // Advance world position
    const moveX = -Math.sin(kart.heading) * kart.speed * clampedDt;
    const moveZ = -Math.cos(kart.heading) * kart.speed * clampedDt;
    kart.position.x += moveX;
    kart.position.z += moveZ;

    // Project onto track curve for elevation & boundary clamping
    const proj = projectOntoTrack(baked, kart.position, _projPoint, _projTangent, _projRight);
    kart.position.y = THREE.MathUtils.lerp(
      kart.position.y,
      proj.closestPoint.y,
      Math.min(1, clampedDt * 15)
    );

    // Wall boundary clamp (keeps kart inside road curbs smoothly)
    const maxLat = roadHalfW - 0.8;
    if (Math.abs(proj.lateralOffset) > maxLat) {
      const sign = Math.sign(proj.lateralOffset);
      const excess = Math.abs(proj.lateralOffset) - maxLat;
      kart.position.addScaledVector(proj.right, -sign * excess);
      if (Math.abs(kart.speed) > 12) {
        callbacks.onCollision?.(kart, Math.min(1, Math.abs(kart.speed) / 40));
      }
      kart.speed *= 0.88;
    }

    // Boost pads check
    for (const bpT of baked.definition.boostPadTs) {
      const distT = Math.min(Math.abs(proj.t - bpT), 1 - Math.abs(proj.t - bpT));
      if (distT < 0.016 && Math.abs(proj.lateralOffset) < 3.4) {
        if (kart.boostTimer < 0.5) {
          callbacks.onBoost?.(kart);
        }
        kart.boostTimer = Math.max(kart.boostTimer, 1.35);
      }
    }

    // Item box pickup
    for (const box of itemBoxes) {
      if (box.respawnTimer <= 0) {
        const dx = kart.position.x - box.position.x;
        const dz = kart.position.z - box.position.z;
        if (dx * dx + dz * dz < 4.5) {
          box.respawnTimer = 4.0;
          if (!kart.itemHeld) {
            const picked = POWER_UPS[Math.floor(Math.random() * POWER_UPS.length)];
            kart.itemHeld = picked;
            callbacks.onItemPickup?.(kart, picked);
          }
        }
      }
    }

    // Hazard collision check
    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      if (h.ownerControllerId === kart.controllerId && h.ttl > (h.type === 'oil_trap' ? 12.5 : 5.0)) {
        continue; // Grace period so owner doesn't hit own hazard on spawn
      }
      const dx = kart.position.x - h.position.x;
      const dz = kart.position.z - h.position.z;
      if (dx * dx + dz * dz < 4.0) {
        hazards.splice(i, 1);
        if (kart.shieldTimer <= 0) {
          kart.spinOutTimer = 1.25;
          kart.speed *= 0.4;
          callbacks.onHazardHit?.(kart);
        } else {
          callbacks.onCollision?.(kart, 0.5);
        }
      }
    }

    // Checkpoints & Lap Progress
    kart.curveT = proj.t;
    if (kart.checkpointStage === 0 && proj.t > 0.2 && proj.t < 0.35) {
      kart.checkpointStage = 1;
    } else if (kart.checkpointStage === 1 && proj.t > 0.45 && proj.t < 0.62) {
      kart.checkpointStage = 2;
    } else if (kart.checkpointStage === 2 && proj.t > 0.7 && proj.t < 0.88) {
      kart.checkpointStage = 3;
    } else if (kart.checkpointStage === 3 && (proj.t < 0.08 || proj.t > 0.94)) {
      const lapTime = raceElapsedMs - kart.lapStartTimeMs;
      if (kart.bestLapMs === 0 || lapTime < kart.bestLapMs) {
        kart.bestLapMs = lapTime;
      }
      kart.lapStartTimeMs = raceElapsedMs;
      kart.checkpointStage = 0;

      if (kart.lap >= totalLaps) {
        kart.finished = true;
        kart.finishTimeMs = raceElapsedMs;
        callbacks.onFinishLap?.(kart, false);
      } else {
        kart.lap += 1;
        callbacks.onFinishLap?.(kart, kart.lap === totalLaps);
      }
    }

    // Continuous progress metric for live ranking
    const stageWeight = kart.checkpointStage === 0 && proj.t > 0.85 ? 0 : proj.t;
    kart.raceProgress = kart.finished
      ? totalLaps + 10 - kart.finishTimeMs / 1_000_000
      : kart.lap - 1 + stageWeight;
  }

  // Kart-to-kart elastic collision
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.position.x - a.position.x;
      const dz = b.position.z - a.position.z;
      const distSq = dx * dx + dz * dz;
      const minDist = 2.15;
      if (distSq > 0.001 && distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        const push = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const nz = dz / dist;
        a.position.x -= nx * push;
        a.position.z -= nz * push;
        b.position.x += nx * push;
        b.position.z += nz * push;
        if (Math.abs(a.speed) + Math.abs(b.speed) > 10) {
          callbacks.onCollision?.(a, 0.75);
        }
      }
    }
  }

  // Update live rank (1..N)
  const sorted = [...karts].sort((a, b) => b.raceProgress - a.raceProgress);
  sorted.forEach((k, idx) => {
    k.rank = idx + 1;
  });
}
