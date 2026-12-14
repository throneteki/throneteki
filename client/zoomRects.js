const zoomedPart = '.hud-zoom';

const rectsIgnoreZoom = () => {
    const probe = document.createElement('div');
    probe.style.cssText =
        'position:fixed;left:0;top:0;width:100px;height:1px;zoom:0.5;visibility:hidden';
    document.body.append(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width > 75;
};

const zoomOf = (element) => {
    let zoom = 1;
    for (
        let part = element.closest(zoomedPart);
        part;
        part = part.parentElement?.closest(zoomedPart)
    ) {
        zoom *= parseFloat(getComputedStyle(part).zoom) || 1;
    }
    return zoom;
};

const scaled = (rect, zoom) =>
    new DOMRect(rect.x * zoom, rect.y * zoom, rect.width * zoom, rect.height * zoom);

// WebKit before iOS 26 gives the rects of anything inside a zoomed element in that element's own unzoomed units,
// where other engines give them on the screen, as the code measuring the board expects
export const keepZoomedRectsOnScreen = () => {
    if (!rectsIgnoreZoom()) {
        return;
    }
    const { getBoundingClientRect, getClientRects } = Element.prototype;
    Element.prototype.getBoundingClientRect = function () {
        const rect = getBoundingClientRect.call(this);
        const zoom = zoomOf(this);
        return zoom === 1 ? rect : scaled(rect, zoom);
    };
    Element.prototype.getClientRects = function () {
        const rects = getClientRects.call(this);
        const zoom = zoomOf(this);
        return zoom === 1 ? rects : [...rects].map((rect) => scaled(rect, zoom));
    };
};
