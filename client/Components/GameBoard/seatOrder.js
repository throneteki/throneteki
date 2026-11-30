export const aroundTheTable = (from, players) => {
    const ordered = [...players].sort((a, b) => b.seatNo - a.seatNo);
    const start = Math.max(0, ordered.indexOf(from));
    return [...ordered.slice(start), ...ordered.slice(0, start)];
};

export const tableRows = (from, players) => {
    const order = aroundTheTable(from, players);
    const bottomCount = Math.floor(order.length / 2);
    return {
        top: order.slice(bottomCount).reverse(),
        bottom: order.slice(0, bottomCount)
    };
};
