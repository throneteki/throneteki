import passport from 'passport';
import qs from 'qs';

import { wrapAsync } from '../util.js';
import ServiceFactory from '../services/ServiceFactory.js';
import DeckTagService, { DeckTagError, MaxTagsPerUser } from '../services/DeckTagService.js';
import logger from '../log.js';

// Query values can be parsed into objects, which must never reach a database query
function stringOrUndefined(value) {
    return typeof value === 'string' ? value : undefined;
}

function getDeckQueryOptions(query) {
    const options = qs.parse(query || '', {
        allowDots: true,
        comma: true,
        arrayLimit: MaxTagsPerUser
    });

    return {
        ...options,
        eventId: stringOrUndefined(options.eventId),
        format: stringOrUndefined(options.format),
        variant: stringOrUndefined(options.variant),
        legality: stringOrUndefined(options.legality)
    };
}

function parseId(value) {
    return /^\d{1,18}$/.test(value) ? value : undefined;
}

function sendTagError(res, error) {
    if (error instanceof DeckTagError) {
        return res.status(error.status).send({ success: false, message: error.message });
    }

    throw error;
}

export const init = async function (server) {
    const deckService = ServiceFactory.deckService();
    const deckTagService = new DeckTagService();

    // The decks are already gone, so failing to tidy their tags mustn't fail the delete
    async function deleteUnusedTags(username) {
        try {
            await deckTagService.deleteUnusedTags(username);
        } catch (err) {
            logger.error('Failed to delete unused tags %s', err);
        }
    }

    await deckService.init();

    server.get(
        '/api/decks/:id',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            if (!req.params.id || req.params.id === '') {
                return res.status(404).send({ message: 'No such deck' });
            }

            const deck = await deckService.getById(req.params.id, {
                eventId: stringOrUndefined(req.query.eventId),
                format: stringOrUndefined(req.query.format),
                variant: stringOrUndefined(req.query.variant),
                legality: stringOrUndefined(req.query.legality)
            });

            if (!deck) {
                return res.status(404).send({ message: 'No such deck' });
            }

            if (deck.username !== req.user.username) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            deck.tags = await deckTagService.getTagsForDeck(deck._id);

            res.send({ success: true, data: deck });
        })
    );

    server.get(
        '/api/decks',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            let decks = await deckService.findByUserName(
                req.user.username,
                getDeckQueryOptions(decodeURIComponent(req._parsedUrl.query || ''))
            );
            res.send(decks);
        })
    );

    server.put(
        '/api/decks/:id',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const deck = await deckService.getById(req.params.id);

            if (!deck) {
                return res.status(404).send({ message: 'No such deck' });
            }

            if (deck.username !== req.user.username) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            // The id must come from the (ownership checked) url, never the body
            const data = Object.assign({}, req.body, { id: req.params.id });

            await deckService.update(data);

            res.send({ success: true });
        })
    );

    server.post(
        '/api/decks',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const deck = Object.assign(req.body, { username: req.user.username });

            if (!deck.name) {
                return res.status(400).send({ message: 'Deck name is required' });
            }

            if (!deck.faction) {
                return res.status(400).status({ message: 'Faction is required' });
            }

            await deckService.create(deck);

            res.send({ success: true });
        })
    );

    server.post(
        '/api/decks/:id/toggleFavourite',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const deck = await deckService.getById(req.params.id);

            if (!deck) {
                return res.status(404).send({ message: 'No such deck' });
            }

            if (deck.username !== req.user.username) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            deck.isFavourite = !deck.isFavourite;
            deck.id = deck._id;

            await deckService.update(deck);

            res.send({ success: true });
        })
    );

    server.delete(
        '/api/decks',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const deckIds = req.body.deckIds;

            if (!Array.isArray(deckIds) || deckIds.some((deckId) => typeof deckId !== 'string')) {
                return res.status(400).send({ success: false, message: 'Invalid deck ids' });
            }

            const decks = [];
            for (const deckId of deckIds) {
                const deck = await deckService.getById(deckId);

                if (!deck) {
                    continue;
                }

                if (deck.username !== req.user.username) {
                    return res.status(401).send({ message: 'Unauthorized' });
                }

                if (deck.locked) {
                    return res
                        .status(400)
                        .send({ success: false, message: 'Locked decks cannot be deleted' });
                }

                decks.push(deck);
            }

            for (const deck of decks) {
                await deckService.delete(deck._id);
            }
            await deleteUnusedTags(req.user.username);

            res.send({ success: true });
        })
    );

    server.delete(
        '/api/decks/:id',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const id = req.params.id;

            const deck = await deckService.getById(id);

            if (!deck) {
                return res.status(404).send({ success: false, message: 'No such deck' });
            }

            if (deck.username !== req.user.username) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            if (deck.locked) {
                return res
                    .status(400)
                    .send({ success: false, message: 'Locked decks cannot be deleted' });
            }

            await deckService.delete(id);
            await deleteUnusedTags(req.user.username);

            res.send({ success: true, data: id });
        })
    );

    server.get(
        '/api/tags',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            res.send({
                success: true,
                data: await deckTagService.getTagsForUser(req.user.username)
            });
        })
    );

    server.put(
        '/api/tags/:id',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const tagId = parseId(req.params.id);
            if (!tagId) {
                return res.status(404).send({ success: false, message: 'No such tag' });
            }

            let tag;
            try {
                tag = await deckTagService.setTagColour(req.user.username, tagId, req.body.colour);
            } catch (error) {
                return sendTagError(res, error);
            }

            if (!tag) {
                return res.status(404).send({ success: false, message: 'No such tag' });
            }

            res.send({ success: true, data: tag });
        })
    );

    server.post(
        '/api/decks/:id/tags',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const deckId = parseId(req.params.id);
            if (!deckId) {
                return res.status(404).send({ success: false, message: 'No such deck' });
            }

            try {
                const tags = await deckTagService.addTagToDeck(
                    req.user.username,
                    deckId,
                    req.body.name,
                    req.body.colour
                );

                res.send({ success: true, data: tags });
            } catch (error) {
                return sendTagError(res, error);
            }
        })
    );

    server.delete(
        '/api/decks/:id/tags/:tagId',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const deckId = parseId(req.params.id);
            const tagId = parseId(req.params.tagId);
            if (!deckId || !tagId) {
                return res.status(404).send({ success: false, message: 'No such deck' });
            }

            try {
                const tags = await deckTagService.removeTagFromDeck(
                    req.user.username,
                    deckId,
                    tagId
                );

                res.send({ success: true, data: tags });
            } catch (error) {
                return sendTagError(res, error);
            }
        })
    );

    server.get('/api/standalone-decks', function (req, res, next) {
        deckService
            .getStandaloneDecks(getDeckQueryOptions(decodeURIComponent(req._parsedUrl.query || '')))
            .then((decks) => {
                res.send({ success: true, data: decks });
            })
            .catch((err) => {
                next(err);
            });
    });
};
