import MessageService from './MessageService.js';
import PatreonService from './PatreonService.js';
import ThronesDbService from './ThronesDbService.js';
import ConfigService from './ConfigService.js';
import UserService from './UserService.js';
import BanlistService from './BanlistService.js';
import AbuseService from './AbuseService.js';
import EventService from './EventService.js';
import DraftCubeService from './DraftCubeService.js';
import DisposableEmailService from './DisposableEmailService.js';
import IPQualityScoreService from './IPQualityScoreService.js';
import ProxyCheckService from './ProxyCheckService.js';
import MaintenanceService from './MaintenanceService.js';
import EmailService from './EmailService.js';
import CardService from './CardService.js';
import DeckService from './DeckService.js';
import GameService from './GameService.js';
import NewsService from './NewsService.js';
import ProblemReportService from './ProblemReportService.js';
import ReportService from './ReportService.js';
import BannerService from './BannerService.js';
import AltArtService from './AltArtService.js';
import AltArtEmailService from './AltArtEmailService.js';
import AltArtStorageService from './AltArtStorageService.js';

let services = {};

const factory = {
    messageService: () => {
        if (!services.messageService) {
            services.messageService = new MessageService();
        }

        return services.messageService;
    },
    configService: () => {
        if (!services.configService) {
            services.configService = new ConfigService();
        }

        return services.configService;
    },
    emailService: (configService) => {
        if (!services.emailService) {
            services.emailService = new EmailService(configService);
        }

        return services.emailService;
    },
    userService: (configService = factory.configService()) => {
        if (!services.userService) {
            services.userService = new UserService(configService);
        }

        return services.userService;
    },
    patreonService: (clientId, secret, userService, callbackUrl) => {
        if (!services.patreonService) {
            services.patreonService = new PatreonService(
                clientId,
                secret,
                userService,
                callbackUrl
            );
        }

        return services.patreonService;
    },
    thronesDbService: (configService = factory.configService()) => {
        if (!services.thronesDbService) {
            const origin = (configService.getValue('origin') || '').replace(/\/+$/, '');

            services.thronesDbService = new ThronesDbService(
                configService.getValue('thronesDbClientId'),
                configService.getValue('thronesDbSecret'),
                configService.getValue('thronesDbCallbackUrl') || (origin && `${origin}/thronesdb`),
                factory.userService(configService)
            );
        }

        return services.thronesDbService;
    },
    banlistService: () => {
        if (!services.banlistService) {
            services.banlistService = new BanlistService();
        }

        return services.banlistService;
    },
    abuseService: (configService = factory.configService()) => {
        if (!services.abuseService) {
            services.abuseService = new AbuseService(
                configService,
                factory.userService(configService)
            );
        }

        return services.abuseService;
    },
    cardService: () => {
        if (!services.cardService) {
            services.cardService = new CardService();
        }

        return services.cardService;
    },
    deckService: () => {
        if (!services.deckService) {
            services.deckService = new DeckService(factory.cardService(), factory.eventService());
        }

        return services.deckService;
    },
    eventService: () => {
        if (!services.eventService) {
            services.eventService = new EventService();
        }

        return services.eventService;
    },
    draftCubeService: () => {
        if (!services.draftCubeService) {
            services.draftCubeService = new DraftCubeService();
        }

        return services.draftCubeService;
    },
    gameService: () => {
        if (!services.gameService) {
            services.gameService = new GameService();
        }

        return services.gameService;
    },
    problemReportService: () => {
        if (!services.problemReportService) {
            services.problemReportService = new ProblemReportService();
        }

        return services.problemReportService;
    },
    reportService: () => {
        if (!services.reportService) {
            services.reportService = new ReportService();
        }

        return services.reportService;
    },
    bannerService: () => {
        if (!services.bannerService) {
            services.bannerService = new BannerService();
        }

        return services.bannerService;
    },
    altArtService: (configService = factory.configService()) => {
        if (!services.altArtService) {
            services.altArtService = new AltArtService(configService);
        }

        return services.altArtService;
    },
    altArtStorageService: (configService = factory.configService()) => {
        if (!services.altArtStorageService) {
            services.altArtStorageService = new AltArtStorageService(configService);
        }

        return services.altArtStorageService;
    },
    altArtEmailService: (configService = factory.configService()) => {
        if (!services.altArtEmailService) {
            services.altArtEmailService = new AltArtEmailService(
                configService,
                factory.emailService(configService),
                factory.altArtService(configService)
            );
        }

        return services.altArtEmailService;
    },
    newsService: () => {
        if (!services.newsService) {
            services.newsService = new NewsService();
        }

        return services.newsService;
    },
    disposableEmailService: (configService) => {
        if (!services.disposableEmailService) {
            services.disposableEmailService = new DisposableEmailService(configService);
        }

        return services.disposableEmailService;
    },
    ipQualityScoreService: (configService) => {
        if (!services.ipQualityScoreService) {
            services.ipQualityScoreService = new IPQualityScoreService(configService);
        }

        return services.ipQualityScoreService;
    },
    proxyCheckService: (configService) => {
        if (!services.proxyCheckService) {
            services.proxyCheckService = new ProxyCheckService(configService);
        }

        return services.proxyCheckService;
    },
    maintenanceService: (userService, abuseService, configService) => {
        if (!services.maintenanceService) {
            services.maintenanceService = new MaintenanceService(
                userService,
                abuseService,
                factory.altArtService(configService),
                configService
            );
        }

        return services.maintenanceService;
    }
};

export default factory;
