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
