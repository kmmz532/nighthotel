import * as THREE from 'three';

const DIRECTIONS = Object.freeze({
  'z+': 0,
  'z-': Math.PI,
  'x+': Math.PI / 2,
  'x-': -Math.PI / 2
});
const clamp01 = (value) => Math.max(0, Math.min(1, value));

function positive(value, name) {
  if (!Number.isFinite(value) || value <= 0) throw new TypeError(name + ' は 0 より大きい数が必要です');
  return value;
}

function pointBounds(root, minX, maxX, minZ, maxZ) {
  const corners = [
    new THREE.Vector3(minX, 0, minZ),
    new THREE.Vector3(minX, 0, maxZ),
    new THREE.Vector3(maxX, 0, minZ),
    new THREE.Vector3(maxX, 0, maxZ)
  ].map((point) => root.localToWorld(point));
  return {
    minX: Math.min(...corners.map((point) => point.x)),
    maxX: Math.max(...corners.map((point) => point.x)),
    minZ: Math.min(...corners.map((point) => point.z)),
    maxZ: Math.max(...corners.map((point) => point.z))
  };
}

function addRailSegment(parent, start, end, radius, material) {
  const direction = end.clone().sub(start);
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, direction.length(), 10),
    material
  );
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Build one walkable staircase.
 *
 * origin is the centre of the first step at floor level. The staircase runs along
 * its local +Z axis; direction rotates that axis into world space.
 */
export function createStaircase({
  parent,
  origin = { x: 0, y: 0, z: 0 },
  width = 1.8,
  height = 2.8,
  run = 4.8,
  steps = 24,
  direction = 'z+',
  treadDepth,
  treadThickness = 0.09,
  treadMaterial,
  riserMaterial,
  railMaterial,
  handrails = true,
  railHeight = 0.92,
  railInset = 0.07,
  railPostSpacing = 0.9,
  topLanding = null,
  initialProgress = 1,
  onInvalidate = () => {}
} = {}) {
  if (!parent?.add) throw new TypeError('parent は THREE.Object3D が必要です');
  const x = Number(origin.x ?? origin[0] ?? 0);
  const y = Number(origin.y ?? origin[1] ?? 0);
  const z = Number(origin.z ?? origin[2] ?? 0);
  if (![x, y, z].every(Number.isFinite)) throw new TypeError('origin の x・y・z は有限の数が必要です');
  positive(width, 'width');
  positive(height, 'height');
  positive(run, 'run');
  positive(treadThickness, 'treadThickness');
  if (!Number.isInteger(steps) || steps < 1 || steps > 200) {
    throw new RangeError('steps は 1〜200 の整数が必要です');
  }
  if (!Object.hasOwn(DIRECTIONS, direction)) throw new TypeError('direction は z+・z-・x+・x- のいずれかです');
  const stepRun = run / steps;
  const depth = positive(treadDepth ?? (stepRun + 0.025), 'treadDepth');
  const rise = height / steps;
  const ownsTread = !treadMaterial;
  const ownsRiser = !riserMaterial;
  const ownsRail = !railMaterial;
  const materials = {
    tread: treadMaterial ?? new THREE.MeshStandardMaterial({ color: 0x624632, roughness: 0.78 }),
    riser: riserMaterial ?? new THREE.MeshStandardMaterial({ color: 0x39291f, roughness: 0.82 }),
    rail: railMaterial ?? new THREE.MeshStandardMaterial({ color: 0xb9955c, metalness: 0.68, roughness: 0.38 })
  };

  const root = new THREE.Group();
  root.name = 'staircase';
  root.position.set(x, y, z);
  root.rotation.y = DIRECTIONS[direction];
  parent.add(root);
  root.updateMatrixWorld(true);

  const stepGroups = [];
  const stepColliders = [];
  const railColliders = [];
  const ownedGeometries = new Set();
  const remember = (geometry) => { ownedGeometries.add(geometry); return geometry; };
  const mesh = (target, geometry, material, px, py, pz) => {
    const object = new THREE.Mesh(remember(geometry), material);
    object.position.set(px, py, pz);
    object.castShadow = true;
    object.receiveShadow = true;
    target.add(object);
    return object;
  };
  const topAt = (index) => y + (index + 1) * rise;

  for (let index = 0; index < steps; index++) {
    const group = new THREE.Group();
    group.name = 'stair-step-' + (index + 1);
    group.position.z = (index + 0.5) * stepRun;
    const top = topAt(index);
    const previous = y + index * rise;
    mesh(group, new THREE.BoxGeometry(width, treadThickness, depth), materials.tread,
      0, (index + 1) * rise - treadThickness / 2, 0);
    mesh(group, new THREE.BoxGeometry(width, rise + 0.012, Math.max(0.035, treadThickness * 0.7)),
      materials.riser, 0, previous + rise / 2, stepRun / 2 - treadThickness * 0.28);
    root.add(group);
    stepGroups.push(group);
    stepColliders.push({
      ...pointBounds(root, -width / 2, width / 2, index * stepRun, (index + 1) * stepRun),
      minY: previous,
      height: top,
      topY: top,
      stairStep: index + 1
    });
  }

  const railGroup = new THREE.Group();
  railGroup.name = 'stair-handrails';
  root.add(railGroup);
  if (handrails) {
    const sideX = width / 2 - railInset;
    const postCount = Math.max(2, Math.ceil(run / railPostSpacing) + 1);
    for (const side of [-1, 1]) {
      const railBase = sideX * side;
      for (let index = 0; index < postCount; index++) {
        const localZ = run * index / (postCount - 1);
        const baseY = y + height * (localZ / run);
        const start = new THREE.Vector3(railBase, baseY, localZ);
        const end = new THREE.Vector3(railBase, baseY + railHeight, localZ);
        addRailSegment(railGroup, start, end, 0.035, materials.rail);
      }
      const startY = y + railHeight;
      const endY = y + height + railHeight;
      addRailSegment(railGroup,
        new THREE.Vector3(railBase, startY, 0),
        new THREE.Vector3(railBase, endY, run),
        0.045, materials.rail);
      railColliders.push({
        ...pointBounds(root, railBase - 0.045, railBase + 0.045, 0, run),
        minY: y,
        height: y + height + railHeight
      });
    }
  }

  let landingGroup = null;
  let landingCollider = null;
  if (topLanding) {
    const landingDepth = positive(topLanding.depth ?? 1.2, 'topLanding.depth');
    const landingWidth = positive(topLanding.width ?? width + 0.5, 'topLanding.width');
    const landingThickness = positive(topLanding.thickness ?? 0.14, 'topLanding.thickness');
    const landingMaterial = topLanding.material ?? materials.tread;
    landingGroup = new THREE.Group();
    landingGroup.name = 'stair-top-landing';
    mesh(landingGroup, new THREE.BoxGeometry(landingWidth, landingThickness, landingDepth),
      landingMaterial, 0, height - landingThickness / 2, run + landingDepth / 2);
    root.add(landingGroup);
    landingCollider = {
      ...pointBounds(root, -landingWidth / 2, landingWidth / 2, run, run + landingDepth),
      minY: y + height - landingThickness,
      height: y + height,
      topY: y + height,
      stairLanding: true
    };
  }

  let progress = 1;
  let animation = null;
  function setProgress(value) {
    progress = clamp01(value);
    const visibleCount = Math.ceil(progress * steps);
    for (let index = 0; index < stepGroups.length; index++) {
      stepGroups[index].visible = index < visibleCount;
    }
    railGroup.visible = progress >= 0.98;
    if (landingGroup) landingGroup.visible = progress >= 1;
    onInvalidate();
    return progress;
  }
  function animateTo(target = 1, { duration = 1.2, easing = 'smooth' } = {}) {
    positive(duration, 'duration');
    const to = clamp01(target);
    animation = { from: progress, to, duration, elapsed: 0, easing };
    return api;
  }
  function update(dt) {
    if (!animation) return false;
    animation.elapsed = Math.min(animation.duration, animation.elapsed + Math.max(0, Number(dt) || 0));
    const t = clamp01(animation.elapsed / animation.duration);
    const eased = animation.easing === 'linear' ? t : t * t * (3 - 2 * t);
    setProgress(animation.from + (animation.to - animation.from) * eased);
    if (t >= 1) animation = null;
    return Boolean(animation);
  }
  const api = {
    group: root,
    get progress() { return progress; },
    get colliders() {
      const visibleCount = Math.ceil(progress * steps);
      return [
        ...stepColliders.slice(0, visibleCount),
        ...(progress >= 0.98 ? railColliders : []),
        ...(landingCollider && progress >= 1 ? [landingCollider] : [])
      ];
    },
    get supports() {
      const visibleCount = Math.ceil(progress * steps);
      return [
        ...stepColliders.slice(0, visibleCount),
        ...(landingCollider && progress >= 1 ? [landingCollider] : [])
      ];
    },
    animating: () => animation !== null,
    setProgress,
    animateTo,
    update,
    dispose() {
      parent.remove(root);
      for (const geometry of ownedGeometries) geometry.dispose();
      if (ownsTread) materials.tread.dispose();
      if (ownsRiser && materials.riser !== materials.tread) materials.riser.dispose();
      if (ownsRail) materials.rail.dispose();
      animation = null;
    }
  };
  setProgress(initialProgress);
  return api;
}

export default function stairs() {
  return {
    id: 'stairs',
    setup(context) {
      const instances = new Set();
      const releases = new Map();
      function release(instance) {
        const dispose = releases.get(instance);
        if (dispose) dispose();
        releases.delete(instance);
      }
      const api = {
        create(options) {
          const instance = createStaircase({ ...options, onInvalidate: context.invalidate });
          instances.add(instance);
          const animate = instance.animateTo;
          instance.animateTo = (...args) => {
            animate(...args);
            if (instance.animating() && !releases.has(instance)) {
              releases.set(instance, context.keepRendering('staircase animation'));
            }
            return instance;
          };
          const dispose = instance.dispose;
          instance.dispose = () => {
            release(instance);
            instances.delete(instance);
            dispose();
          };
          if (options?.animateOnCreate) {
            instance.setProgress(0);
            instance.animateTo(1, options.animation);
          }
          return instance;
        },
        list: () => [...instances]
      };
      context.hooks.on('frame', (dt) => {
        for (const instance of instances) {
          instance.update(dt);
          if (!instance.animating()) release(instance);
        }
      }, { active: () => [...instances].some((instance) => instance.animating()) });
      context.onDispose(() => {
        for (const instance of [...instances]) instance.dispose();
      });
      return api;
    }
  };
}
