import * as THREE from 'three';

// Shared hotel-lobby chandelier: brass radial arms, warm glass shades and a point light.
export function createHotelChandelier(parent, {
  x = 0, y = 2.42, z = 0, ceiling = 2.8, scale = 1,
  metalMaterial = null, shadeMaterial = null, lightIntensity = null
} = {}) {
  const metal = metalMaterial ?? new THREE.MeshStandardMaterial({ color: 0xc6a36a, metalness: 0.72, roughness: 0.34 });
  const shade = shadeMaterial ?? new THREE.MeshStandardMaterial({
    color: 0xfce1b2, emissive: 0xffbc73, emissiveIntensity: 0.7, roughness: 0.3
  });
  // Match the lobby's old overhead() helper: ceiling fixtures do not cast
  // shadows over the whole room. Clone materials so shared palettes stay intact.
  const overhead = material => {
    const copy = material.clone();
    copy.userData.castShadow = false;
    return copy;
  };
  const fixtureMetal = overhead(metal);
  const fixtureShade = overhead(shade);
  const root = new THREE.Group();
  root.position.set(x, y, z);
  parent.add(root);
  const add = (geometry, material, px, py, pz) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(px, py, pz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  const gap = Math.max(0.2, ceiling - y);
  add(new THREE.CylinderGeometry(0.2 * scale, 0.24 * scale, 0.05 * scale, 32),
    fixtureMetal, 0, gap - 0.025 * scale, 0);
  // ステムは貧弱にならない太さにし、節輪（カラー）で区切る。
  const stemHeight = Math.max(0.08, gap - 0.05 * scale);
  add(new THREE.CylinderGeometry(0.04 * scale, 0.04 * scale, stemHeight, 14),
    fixtureMetal, 0, stemHeight / 2, 0);
  for (const t of [0.18, 0.52, 0.86]) {
    add(new THREE.CylinderGeometry(0.065 * scale, 0.065 * scale, 0.045 * scale, 14),
      fixtureMetal, 0, stemHeight * t, 0);
  }
  add(new THREE.SphereGeometry(0.095 * scale, 20, 14), fixtureMetal, 0, 0, 0);
  // 中央球の下の吊り飾り。
  add(new THREE.CylinderGeometry(0.016 * scale, 0.016 * scale, 0.09 * scale, 8),
    fixtureMetal, 0, -0.11 * scale, 0);
  add(new THREE.SphereGeometry(0.045 * scale, 14, 10), fixtureMetal, 0, -0.18 * scale, 0);
  const ring = add(new THREE.TorusGeometry(0.52 * scale, 0.027 * scale, 10, 48), fixtureMetal, 0, 0, 0);
  ring.rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) {
    const angle = i / 6 * Math.PI * 2;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const armStart = new THREE.Vector3(dx * 0.27 * scale, 0, dz * 0.27 * scale);
    const armEnd = new THREE.Vector3(dx * 0.52 * scale, 0, dz * 0.52 * scale);
    const direction = armEnd.clone().sub(armStart);
    const arm = add(new THREE.CylinderGeometry(0.019 * scale, 0.019 * scale, direction.length(), 8),
      fixtureMetal, (armStart.x + armEnd.x) / 2, 0, (armStart.z + armEnd.z) / 2);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    add(new THREE.SphereGeometry(0.06 * scale, 12, 8), fixtureMetal,
      dx * 0.52 * scale, 0.025 * scale, dz * 0.52 * scale);
    add(new THREE.CylinderGeometry(0.05 * scale, 0.085 * scale, 0.14 * scale, 20), fixtureShade,
      dx * 0.52 * scale, 0.13 * scale, dz * 0.52 * scale);
    // シェード上下の真鍮縁取り。
    for (const [rimY, rimRadius] of [[0.062, 0.086], [0.198, 0.051]]) {
      const rim = add(new THREE.TorusGeometry(rimRadius * scale, 0.009 * scale, 8, 24),
        fixtureMetal, dx * 0.52 * scale, rimY * scale, dz * 0.52 * scale);
      rim.rotation.x = Math.PI / 2;
    }
  }
  const centreLight = new THREE.PointLight(
    0xffddaf, lightIntensity ?? 13 * scale, 12 * scale, 2);
  centreLight.position.set(0, -0.24 * scale, 0);
  root.add(centreLight);
  return { group: root, light: centreLight };
}
