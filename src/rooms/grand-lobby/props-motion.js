// 置物の動きの純粋ロジック。描画側（index.js）とテストの両方から使う。
// ピアノの鍵・旋律・手の動きは metaroom の標準ピアノプラグインへ移した。

// 柱時計の針角度。12時を0として時計回りのラジアン。
// 秒針は滑らかに、長針・短針も下位の単位を繰り込んで動く。
export function clockAngles(date = new Date()) {
  const seconds = date.getSeconds() + date.getMilliseconds() / 1000;
  const minutes = date.getMinutes() + seconds / 60;
  const hours = (date.getHours() % 12) + minutes / 60;
  return {
    hour: hours / 12 * Math.PI * 2,
    minute: minutes / 60 * Math.PI * 2,
    second: seconds / 60 * Math.PI * 2
  };
}

// 地球儀を手で回す動き。立っている側の球面に手を当て、
// 回す向きへなぞって離す。center は球の中心、from は立っている位置、
// direction は回転の符号（+1 / -1）、time は動き始めてからの秒。
export const GLOBE_HAND_SECONDS = 0.95;
export function globeHandSweep({ center, radius = 0.3, from, direction = 1, time = 0 }) {
  const u = Math.min(1, Math.max(0, time / GLOBE_HAND_SECONDS));
  // なぞりは中盤で速く、両端で緩やかに（smoothstep）。
  const sweep = u * u * (3 - 2 * u);
  let dx = from.x - center.x;
  let dz = from.z - center.z;
  const length = Math.hypot(dx, dz) || 1;
  dx /= length;
  dz /= length;
  // 球面の点は、回転方向へ ±0.8 rad なぞる。
  const angle = (sweep - 0.5) * 1.6 * (direction < 0 ? -1 : 1);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // three.js の rotation.y と同じ向き（球の回転と手のなぞりを一致させる）。
  const rx = dx * cos + dz * sin;
  const rz = -dx * sin + dz * cos;
  // 両端では球から離れ、中盤で表面に触れる。
  const touch = Math.sin(Math.PI * u);
  const distance = radius + 0.02 + 0.17 * (1 - touch);
  return {
    target: {
      x: center.x + rx * distance,
      y: center.y + 0.05 + 0.1 * (1 - touch),
      z: center.z + rz * distance
    },
    // 手のひらは球の中心を向く。
    palm: [-rx, -0.25, -rz],
    weight: Math.min(1, u / 0.12, (1 - u) / 0.18 + 0.001)
  };
}

// 地球儀の回転。触ると角速度が乗り、摩擦で指数減速して止まる。
export function createGlobeSpin() {
  let angle = 0.6; // 日本列島が南側（手すり側）を向く初期位置
  let velocity = 0;
  return {
    angle: () => angle,
    velocity: () => velocity,
    spinning: () => Math.abs(velocity) > 0.02,
    spin(strength = 2.6) {
      velocity = Math.max(-6, Math.min(6, velocity + strength));
    },
    update(dt) {
      if (!velocity) return angle;
      angle += velocity * dt;
      velocity *= Math.exp(-0.55 * dt);
      if (Math.abs(velocity) <= 0.02) velocity = 0;
      return angle;
    }
  };
}
