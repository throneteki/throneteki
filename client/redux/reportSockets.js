const sockets = { lobby: undefined, game: undefined };
const ReportTimeout = 20000;

export const setReportSocket = (kind, socket) => {
    sockets[kind] = socket;
};

export const sendReport = (request, { inGame = false } = {}) => {
    const socket = inGame ? sockets.game : sockets.lobby;
    if (!socket?.connected) {
        return Promise.resolve({ success: false });
    }

    return new Promise((resolve) => {
        socket.timeout(ReportTimeout).emit('report', request, (err, response) => {
            resolve(err || !response ? { success: false } : response);
        });
    });
};
