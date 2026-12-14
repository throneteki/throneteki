import Server from './server.js';
import Lobby from './lobby.js';
import pmx from 'pmx';
import ServiceFactory from './services/ServiceFactory.js';
import { checkSecrets } from './configCheck.js';

let configService = ServiceFactory.configService();

async function runServer() {
    checkSecrets(configService);

    let options = {
        instance: configService.getValue('instance') || {}
    };

    options.cardService = ServiceFactory.cardService();
    let server = new Server(process.env.NODE_ENV !== 'production');
    let httpServer = await server.init(options);
    let lobby = new Lobby(httpServer, options);
    let userService = ServiceFactory.userService(configService);
    let abuseService = ServiceFactory.abuseService(configService);
    let maintenanceService = ServiceFactory.maintenanceService(
        userService,
        abuseService,
        configService
    );

    await lobby.init();
    lobby.resumeAltArtSends();
    maintenanceService.start();

    pmx.action('status', (reply) => {
        var status = lobby.getStatus();

        reply(status);
    });

    pmx.action('disable', (param, reply) => {
        if (!param) {
            reply({ error: 'Need to specify node to disable' });

            return;
        }

        reply({ success: lobby.disableNode(param) });
    });

    pmx.action('enable', (param, reply) => {
        if (!param) {
            reply({ error: 'Need to specify node to enable' });

            return;
        }

        reply({ success: lobby.enableNode(param) });
    });

    pmx.action('debug', (reply) => {
        reply(lobby.debugDump());
    });

    server.run();
}

export default runServer;
