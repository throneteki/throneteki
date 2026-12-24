import React, { useState, useEffect, useRef } from 'react';
import $ from 'jquery';
import { useDispatch, useSelector } from 'react-redux';
import * as Sentry from '@sentry/react';
import NavBar from './Components/Navigation/NavBar';
import BoardNavBar from './Components/Navigation/BoardNavBar';
import Router from './Router';
import { tryParseJSON } from './util';
import Notice from './Components/Site/Notice';
import { useVerifyAuthenticationQuery } from './redux/middleware/api';
import { renameNoticed, setAuthTokens, setUser } from './redux/reducers/auth';
import { startConnecting } from './redux/reducers/lobby';
import { navigate } from './redux/reducers/navigation';
import LoadingSpinner from './Components/Site/LoadingSpinner';
import CardHover from './Components/Images/CardHover';
import ErrorMessage from './Components/Site/ErrorMessage';
import classNames from 'classnames';
import PendingGameAlerter from './Components/Games/PendingGameAlerter';
import RedeemPrompt from './Components/AltArts/RedeemPrompt';
import TermsNotice from './Components/Site/TermsNotice';
import { toast } from 'react-toastify';
import { hidesNavbar, useAdaptiveLayoutMode } from './boardLayoutStore';
import { customBackgroundUrl } from './util';
import { builtInBackgroundUrl } from './backgrounds';

const Application = () => {
    const router = new Router();
    const dispatch = useDispatch();
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const path = useSelector((state) => state.navigation.path);
    const { user, token, refreshToken, renamedTo } = useSelector((state) => state.auth);
    const chatBannedNotices = useSelector((state) => state.lobby.chatBannedNotices);
    const bgRef = useRef();
    const adaptiveLayoutMode = useAdaptiveLayoutMode();

    const [incompatibleBrowser, setIncompatibleBrowser] = useState(false);
    const [cannotLoad, setCannotLoad] = useState(false);

    const { isLoading, data } = useVerifyAuthenticationQuery('', {
        skip: !token || !refreshToken
    });

    useEffect(() => {
        if (!localStorage) {
            setIncompatibleBrowser(true);
        } else {
            try {
                let token = localStorage.getItem('token');
                let refreshToken = localStorage.getItem('refreshToken');
                if (refreshToken) {
                    const parsedToken = tryParseJSON(refreshToken);
                    if (parsedToken) {
                        dispatch(setAuthTokens(token, parsedToken));
                    }
                }
            } catch (error) {
                setCannotLoad(true);
            }
        }

        $(document).ajaxError((event, xhr) => {
            if (xhr.status === 403) {
                dispatch(navigate('/unauth'));
            }
        });

        dispatch(startConnecting());
    }, [dispatch]);

    useEffect(() => {
        if (data) {
            dispatch(setUser(data));
        }
    }, [data, dispatch]);

    useEffect(() => {
        if (renamedTo) {
            toast.warning(
                `A moderator changed your username to ${renamedTo}. Please log in again.`,
                { autoClose: false }
            );
            dispatch(renameNoticed());
            dispatch(startConnecting());
            dispatch(navigate('/login'));
        }
    }, [dispatch, renamedTo]);

    useEffect(() => {
        if (chatBannedNotices > 0) {
            toast.error('A moderator has stopped you from chatting');
        }
    }, [chatBannedNotices]);

    // Scenario games are created by the game node rather than from the lobby, so nothing else
    // takes the players to the board.
    useEffect(() => {
        if (currentGame?.scenario && path !== '/play') {
            dispatch(navigate('/play'));
        }
    }, [currentGame, dispatch, path]);

    let component = router.resolvePath({
        pathname: path,
        user: user,
        currentGame: currentGame
    });

    if (incompatibleBrowser) {
        component = (
            <Notice kind='error' isBoxed className='mx-auto mt-10 max-w-xl'>
                Your browser can’t run this site. Please update it: the site works best with a
                recent version of Chrome, Safari or Firefox.
            </Notice>
        );
    } else if (cannotLoad) {
        component = (
            <Notice kind='error' isBoxed className='mx-auto mt-10 max-w-xl'>
                This site needs cookies and local site data to work. Please allow them for this
                site.
            </Notice>
        );
    }

    const gameBoardVisible = currentGame && currentGame.started && component.key === 'gameboard';
    const boardBackground = gameBoardVisible || component.key === 'mockboard';
    useEffect(() => {
        const element = bgRef.current;
        if (!element) {
            return;
        }

        if (boardBackground) {
            const background = user?.settings?.background;
            const url =
                background === 'custom' && user?.customBackground
                    ? customBackgroundUrl(user.customBackground)
                    : builtInBackgroundUrl(background);
            element.style.backgroundImage = `url('${url}')`;
            element.style.backgroundSize = 'cover';
        } else {
            element.style.backgroundImage = '';
            element.style.backgroundSize = '';
        }
    }, [boardBackground, user]);

    const fullScreenBoard = hidesNavbar(adaptiveLayoutMode);
    const containerClass = classNames('container h-full relative z-0', {
        'max-w-full': boardBackground || fullScreenBoard
    });
    return (
        <>
            {fullScreenBoard ? <BoardNavBar /> : <NavBar />}
            <main role='main'>
                <div
                    // On a phone the board is pinned to the edges of what is visible, so the browser sizes it as its
                    // toolbars come and go (a height in dvh can come out short of the screen on Android). While the
                    // chat is typed into it keeps its height instead (--board-height), under the keyboard.
                    className={classNames(
                        'site-bg left-0 right-0 bg-center',
                        fullScreenBoard
                            ? 'fixed inset-0 h-(--board-height,auto) overflow-hidden'
                            : 'absolute bottom-0 top-12 overflow-y-auto'
                    )}
                    ref={bgRef}
                >
                    <Sentry.ErrorBoundary
                        fallback={({ error, componentStack }) => (
                            <ErrorMessage
                                title='Unexpected Error'
                                message='Report has been automatically submitted'
                                details={
                                    import.meta.env.DEV
                                        ? `${error?.stack || error}\n${componentStack || ''}`
                                        : undefined
                                }
                            />
                        )}
                    >
                        <CardHover>
                            {isLoading ? (
                                <LoadingSpinner size='lg' />
                            ) : (
                                <div className={containerClass}>{component}</div>
                            )}
                        </CardHover>
                        {currentGame?.started === false && (
                            <PendingGameAlerter game={currentGame} user={user} />
                        )}
                        {user && <RedeemPrompt />}
                        <TermsNotice />
                    </Sentry.ErrorBoundary>
                </div>
            </main>
        </>
    );
};

export default Application;
