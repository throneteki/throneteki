import React, { useState } from 'react';
import { forwardRef } from 'react';
import { Formik } from 'formik';
import { useDispatch, useSelector } from 'react-redux';
import * as yup from 'yup';
import Frame from '../Site/Frame';
import Notice from '../Site/Notice';
import { sendNewGameMessage } from '../../redux/reducers/lobby';
import NewGameForm from './NewGameForm';

export const GameNameMaxLength = 64;
const RecentNamesKey = 'recentGameNames';
const RecentNamesCount = 5;

const recentNames = () => {
    try {
        const names = JSON.parse(localStorage.getItem(RecentNamesKey) || '[]');
        return Array.isArray(names) ? names.filter((name) => typeof name === 'string') : [];
    } catch {
        return [];
    }
};

const rememberName = (name, defaultName) => {
    const trimmed = name.trim();
    if (!trimmed || trimmed === defaultName) {
        return;
    }
    try {
        localStorage.setItem(
            RecentNamesKey,
            JSON.stringify(
                [trimmed, ...recentNames().filter((other) => other !== trimmed)].slice(
                    0,
                    RecentNamesCount
                )
            )
        );
    } catch {
        // Remembering names is a nicety
    }
};

const NewGame = forwardRef(function NewGame(
    {
        quickJoin = false,
        defaultGameType,
        defaultPrivate,
        defaultTimeLimit,
        defaultEventId,
        onClosed
    },
    ref
) {
    const dispatch = useDispatch();
    const connected = useSelector((state) => state.lobby.connected);
    const user = useSelector((state) => state.auth.user);
    const [recent] = useState(recentNames);
    const defaultName = `${user?.username}'s game`;

    const schema = yup.object({
        name: yup
            .string()
            .required('You must specify a name for the game')
            .max(GameNameMaxLength, `Game name must be less than ${GameNameMaxLength} characters`),
        gameFormat: yup.string().required(),
        gameVariant: yup.string().required(),
        gameLegality: yup.string().required(),
        gameType: yup.string().required(),
        gamePrivate: yup.boolean(),
        spectators: yup.boolean().default(false),
        muteSpectators: yup.boolean().default(false),
        showHand: yup.boolean().default(false),
        useGameTimeLimit: yup.boolean().default(false),
        gameTimeLimit: yup
            .number()
            .integer('Must be a whole number')
            .min(10, 'Games must be at least 10 minutes long')
            .max(120, 'Games must be less than 2 hours')
            .when('useGameTimeLimit', {
                is: true,
                then: (s) => s.required('Game time limit is required'),
                otherwise: (s) => s.nullable().default(null)
            }),
        useChessClocks: yup.boolean().default(false),
        chessClockTimeLimit: yup
            .number()
            .integer('Must be a whole number')
            .min(1, 'Clock must be at least 1 minute long')
            .when('useChessClocks', {
                is: true,
                then: (s) => s.required('Chess clock time limit is required'),
                otherwise: (s) => s.nullable().default(null)
            }),
        chessClockDelay: yup
            .number()
            .min(0, 'Delay cannot be less than 0')
            .when('useChessClocks', {
                is: true,
                then: (s) => s.required('Chess clock delay is required'),
                otherwise: (s) => s.nullable().default(null)
            }),
        password: yup.string().nullable().optional(),
        maxPlayers: yup.number().when('gameFormat', {
            is: 'melee',
            then: (s) =>
                s
                    .required('You must specify a number of players')
                    .min(2, 'Melee must have at least 2 players')
                    .max(8, 'Melee cannot have more than 8 players')
        }),
        randomSeats: yup.boolean().when('gameFormat', {
            is: 'melee',
            then: (s) => s.required()
        }),
        allowMultipleWinners: yup.boolean().when('gameFormat', {
            is: 'melee',
            then: (s) => s.required()
        })
    });

    const initialValues = {
        name: quickJoin ? defaultName : (recent[0] ?? defaultName),
        password: '',
        eventId: null,
        allowSpectators: true,
        gameFormat: 'joust',
        gameVariant: 'standard',
        gameLegality: 'latest',
        gameType: defaultGameType || 'casual',
        useGameTimeLimit: !!defaultTimeLimit,
        gameTimeLimit: defaultTimeLimit || 55,
        gamePrivate: defaultPrivate,
        useChessClocks: false,
        chessClockTimeLimit: 30,
        chessClockDelay: 5,
        maxPlayers: 4,
        randomSeats: true,
        allowMultipleWinners: false
    };

    const title = quickJoin ? 'Quick join' : 'New game';

    if (!connected) {
        return (
            <Frame title={title} ref={ref}>
                <Notice kind='error' title='Lost connection to the lobby'>
                    Waiting for it to come back. If this stays, refresh the page.
                </Notice>
            </Frame>
        );
    }

    return (
        <Frame
            title={title}
            description={
                quickJoin
                    ? "Pick a type of game. You'll join the next one that's open, or a new game starts with the usual options."
                    : 'Set up a game, then wait for players to join it.'
            }
            ref={ref}
        >
            <Formik
                validationSchema={schema}
                onSubmit={(values, { setSubmitting }) => {
                    if (!quickJoin) {
                        rememberName(values.name, defaultName);
                    }
                    dispatch(sendNewGameMessage(values));
                    setSubmitting(false);
                }}
                initialValues={initialValues}
            >
                <NewGameForm
                    quickJoin={quickJoin}
                    nameChoices={recent.length > 0 ? [...new Set([...recent, defaultName])] : []}
                    defaultEventId={defaultEventId}
                    onClosed={onClosed}
                />
            </Formik>
        </Frame>
    );
});

export default NewGame;
