import { remSize, safeAreaHeight } from '../../cardScale';
import { computeHudScales, resolveHudSize } from '../../hud';
import { hidesNavbar } from '../../boardLayoutStore';
import { recallBoardRoom } from './boardRoom';
import {
    adaptiveInterfaceScale,
    cardRoom,
    classifyLayout,
    computeAdaptiveScales
} from './Adaptive/adaptiveScale';

export const adaptiveScales = (
    hud,
    { container, viewport, rem = 16, safeArea = 0, mode, content }
) => {
    const layout = mode ?? classifyLayout(container);
    const screen = adaptiveInterfaceScale(layout, viewport);
    const interfaceAt = (size) =>
        computeHudScales({ hud: { ...hud, interface: size }, screen }).interface;
    const interfaceScale = interfaceAt(hud.interface);
    const options = {
        mode: layout,
        ...container,
        rem,
        safeArea,
        widestRow: content?.widestRow ?? 0,
        stripExtra: content?.stripExtra ?? 0,
        rowsExtra: content?.rowsExtra,
        spectating: !!content?.spectating,
        cardsSize: resolveHudSize('cards', hud.cards),
        auto: hud.auto !== false
    };
    const normalInterface = interfaceAt('normal');
    const fitted = computeAdaptiveScales({ ...options, interfaceScale: normalInterface });
    const { tight } = fitted;
    const fits = fitted.card <= cardRoom({ ...options, interfaceScale, tight });
    const cardsTooLarge =
        fitted.card > cardRoom({ ...options, interfaceScale: normalInterface, tight });
    return {
        cards: fitted.card,
        pile: fitted.pile,
        hand: fitted.hand,
        tight,
        interface: interfaceScale,
        fits,
        overflow: fits ? null : cardsTooLarge ? 'cards' : 'interface'
    };
};

export const sliderRanges = { cards: { min: 0.5, max: 3 }, interface: { min: 0.6, max: 2 } };

export const fitSizedHud = (hud, measure) => {
    if (hud.auto !== false) {
        return hud;
    }
    const fixed = adaptiveScales(hud, measure);
    const fit = adaptiveScales({ ...hud, auto: true, cards: '1', interface: '1' }, measure);
    const sizeOf = (kind) => {
        const { min, max } = sliderRanges[kind];
        const size = Math.min(max, Math.max(min, fixed[kind] / fit[kind]));
        return String(Math.round(size * 100) / 100);
    };
    return { ...hud, auto: true, cards: sizeOf('cards'), interface: sizeOf('interface') };
};

const navbarHeight = 48;

export const estimateBoardMeasure = (viewport) => {
    const rem = remSize();
    const mode = classifyLayout(viewport);
    const fullScreen = hidesNavbar(mode);
    const room = fullScreen && recallBoardRoom(mode, viewport);
    if (room) {
        const { safeArea, ...container } = room;
        return { container, viewport: container, rem, safeArea, mode };
    }
    const container = fullScreen
        ? viewport
        : { width: viewport.width, height: viewport.height - navbarHeight };
    return { container, viewport, rem, safeArea: safeAreaHeight() };
};
