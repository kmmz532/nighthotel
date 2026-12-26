import { reducedMotion } from 'metaroom/reduced-motion.js';
import {
  adjustableExpressions, availableExpressions, CUSTOM_EXPRESSION,
  getActiveExpression, getCustomExpression, setCustomExpression, setExpression
} from '../../vendor/metaroom/avatar-expression-api.js';
import { surpriseMode, surpriseWeights } from './face.js';

export { surpriseMode, surpriseWeights } from './face.js';

export const lang = {
  ja_jp: {
    'nighthotel.expression.surprised': '驚き',
    'nighthotel.expression.surprisedUnavailable': '驚き（このアバターでは非対応）'
  },
  en_us: {
    'nighthotel.expression.surprised': 'Surprised',
    'nighthotel.expression.surprisedUnavailable': 'Surprised (unavailable for this avatar)'
  }
};

export default function surprised({ player }) {
  return {
    id: 'surprised',
    lang,
    setup(context) {
      let previous = null;
      let current = {};
      let time = 0;
      const parts = () => new Set(adjustableExpressions().map(({ id }) => id));
      const native = () => availableExpressions().some(({ id }) => id === 'surprised');
      const mode = () => surpriseMode(parts(), native());
      const ownsCustom = () => previous !== null &&
        Object.keys(current).length > 0 &&
        Object.entries(current).every(([id, weight]) => getCustomExpression()[id] === weight);
      const apply = () => {
        current = surpriseWeights(parts(), time, reducedMotion.matches);
        setCustomExpression(current);
      };
      const isActive = () =>
        getActiveExpression() === 'surprised' ||
        (getActiveExpression() === CUSTOM_EXPRESSION && ownsCustom());

      function toggle() {
        if (isActive()) {
          const active = getActiveExpression();
          setExpression(active);
          if (ownsCustom()) setCustomExpression(previous);
          previous = null;
          current = {};
          return;
        }
        if (mode() === 'native') {
          setExpression('surprised');
          return;
        }
        if (mode() !== 'custom') return;
        previous = getCustomExpression();
        time = 0;
        apply();
        if (getActiveExpression() !== CUSTOM_EXPRESSION) setExpression(CUSTOM_EXPRESSION);
      }

      const breath = () => context.input.controls.run('surpriseBreath');
      const gaze = () => isActive() ? 0.8 : 0;
      context.hooks.on('player:update', (dt) => {
        if (previous !== null && !isActive()) {
          if (ownsCustom()) setCustomExpression(previous);
          previous = null;
          current = {};
          return;
        }
        if (previous !== null && getActiveExpression() === CUSTOM_EXPRESSION && ownsCustom()) {
          time += Math.max(0, Number.isFinite(dt) ? dt : 0);
          apply();
        }
      }, { active: () => previous !== null });
      context.hooks.filter('render:rate', (rate) => isActive() ? Math.max(rate, 30) : rate);
      context.hooks.filter('player:pose-context', (pose) => ({
        ...pose,
        anxiousGaze: Math.max(pose.anxiousGaze ?? 0, gaze() * (reducedMotion.matches ? 0.35 : 1))
      }));
      context.hooks.filter('multiplayer:action', (action) => gaze() > (action.hotelGaze ?? 0)
        ? { ...action, hotelGaze: gaze(), hotelGazeTime: Math.round(player.controller.eyes.time * 1000) / 1000 }
        : action);

      // 標準の驚き Expression があれば標準項目の動作を差し替える。
      // それ以外は expression グループに追加する。対応部位がないアバターでも
      // 無言で項目を消さず、非対応であることをメニュー上に表示する。
      context.hooks.filter('player:expression-items', (items) =>
        mode() === 'native'
          ? items.map((item) => item.id === 'surprised'
            ? { ...item, active: isActive(), run: toggle, hold: breath }
            : item)
          : items
      );
      context.menu.add('expression', () => {
        const currentMode = mode();
        if (currentMode === 'native') return [];
        const supported = currentMode === 'custom';
        return [{
          label: context.t(supported
            ? 'nighthotel.expression.surprised'
            : 'nighthotel.expression.surprisedUnavailable'),
          icon: 'face-surprise',
          order: 50,
          active: isActive(),
          disabled: !supported,
          run: () => { if (mode() === 'custom') toggle(); },
          hold: breath
        }];
      });
    }
  };
}
