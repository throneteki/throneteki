// A ring's animation starts when its class is added, so each is put on the page's clock to breathe in step
const inStep = new Set(['ring-glow']);

export const keepPulsesInStep = () =>
    document.addEventListener('animationstart', ({ target, animationName, pseudoElement }) => {
        if (!inStep.has(animationName)) {
            return;
        }
        const animation = target
            .getAnimations({ subtree: !!pseudoElement })
            .find(
                (each) =>
                    each.animationName === animationName &&
                    each.effect?.target === target &&
                    (each.effect?.pseudoElement ?? '') === (pseudoElement ?? '')
            );
        if (animation) {
            animation.startTime = 0;
        }
    });
