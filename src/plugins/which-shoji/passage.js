// Going through the inn's entrance: walk up, take hold of the door, slide it open and pass the curtain.
// On the other side the same door slides open for the visitor and closes behind them.
// Neither side snaps the door: entering and leaving both show the sliding motion.
//
// The visitor is turned to face the door while it slides. Without that, the
// arrival side opens behind the visitor (they teleport in facing the room),
// and on the leaving side the camera can be looking anywhere, so the motion
// plays unseen even though the wiring is correct.
//
//   const passage = createPassage({ walkTo, reach, sound, face })
//   portal.add({ ..., prepare: passage.leave(entrance, approach, through), finish: passage.arrive(entrance, target) })
//     entrance() returns the door (rooms/which-shoji/entrance.js), or null while it is not built
//     face(point, dt) turns the visitor (and camera) toward a point; optional
import * as THREE from 'three';

const REACH_SECONDS = .27, OPEN_SECONDS = .95, ARRIVE_OPEN_SECONDS = .95;
// The slide itself takes .8s. Wait for it to finish, but never hang the
// transition if the door update somehow stalls.
const OPEN_WAIT_CAP = 2.2;

export function createPassage({ walkTo, reach, sound, face = () => {} }) {
  let phase = '', time = 0;
  const enter = next => { phase = next; time = 0; };
  const doorPoint = door => door?.root
    ? door.root.getWorldPosition(new THREE.Vector3())
    : { x: 0, z: 0 };
  const opened = door => !door || typeof door.moving !== 'function' || !door.moving() || time >= OPEN_WAIT_CAP;
  return {
    // Keep the frame loop alive during reach/open too; otherwise the door animation never advances in idle rendering.
    walking: () => Boolean(phase),
    leave: (entrance, approach, through) => dt => {
      const door = entrance();
      if (!door) { enter(''); return true; }
      if (!phase) enter('approach');
      time += dt;
      if (phase === 'approach') {
        if (walkTo(approach, dt)) { enter('reach'); reach(door.handle); }
      } else if (phase === 'reach') {
        face(doorPoint(door), dt);
        if (time >= REACH_SECONDS) { enter('open'); door.slide(true); sound(approach); }
      } else if (phase === 'open') {
        face(doorPoint(door), dt);
        if (time >= OPEN_SECONDS && opened(door)) { enter('through'); door.brush(); }
      } else if (walkTo(through, dt)) {
        // 通り抜けたら扉は滑って閉まる（瞬時に閉じない）。
        enter(''); door.slide(false);
        return true;
      }
      return false;
    },
    arrive: (entrance, target) => dt => {
      const door = entrance();
      if (phase !== 'arrive' && phase !== 'arrive-walk') {
        // 帰着側でも扉が滑って開くところから始める。
        enter('arrive');
        if (door) { door.slide(true); sound(target); }
      }
      time += dt;
      if (phase === 'arrive') {
        // 到着時は部屋を向いているので、開く扉の方へ向き直して見せる。
        if (door) face(doorPoint(door), dt);
        if (time < ARRIVE_OPEN_SECONDS || !opened(door)) return false;
        enter('arrive-walk');
        door?.brush();
      }
      if (!walkTo(target, dt)) return false;
      enter('');
      if (door) { door.slide(false); sound(target); }
      return true;
    }
  };
}
