import React from 'react';

import Frame from '../Components/Site/Frame';
import Page from './Page';

export const AppealsEmail = 'admin@thecrucible.online';

const Terms = () => {
    return (
        <Page>
            <Frame
                title='Terms of use'
                description='What is and isn’t allowed on the site, and what happens when someone breaks the rules.'
            >
                <div className='prose-site'>
                    <section>
                        <p>
                            The Iron Throne is a free site, run by volunteers, for playing A Game of
                            Thrones: The Card Game online. By making an account you agree to these
                            terms.
                        </p>
                    </section>

                    <section>
                        <h2>What isn&apos;t allowed</h2>
                        <p>
                            In chat, and in usernames, game names and deck names, don&apos;t post:
                        </p>
                        <ul>
                            <li>harassment, bullying, threats or intimidation</li>
                            <li>
                                hate speech, racism, or abuse of anyone for who they are, including
                                their religion
                            </li>
                            <li>sexual content, or unwelcome sexual attention</li>
                            <li>anything that encourages suicide, self-harm or eating disorders</li>
                            <li>
                                unwelcome personal remarks, or following a player around the site
                            </li>
                            <li>spam, scams or links to harmful sites</li>
                            <li>
                                anything about drugs or other illegal activity, or anything else
                                that is illegal
                            </li>
                        </ul>
                        <p>
                            Don&apos;t pretend to be someone else, and don&apos;t make another
                            account to get around a ban.
                        </p>
                    </section>

                    <section>
                        <h2>Be a good sport</h2>
                        <p>
                            Win or lose, treat your opponent with respect. Don&apos;t be disruptive:
                            flooding the chat, constant negativity and spoiling other people&apos;s
                            games make the site worse for everyone. Moderators can stop players who
                            keep doing this from chatting.
                        </p>
                    </section>

                    <section>
                        <h2>Reporting and blocking</h2>
                        <p>
                            Use the flag beside a chat message or a player&apos;s name to report
                            them to the moderators. Moderators see what you reported, the chat
                            before it and who sent the report. They never tell a player who reported
                            them.
                        </p>
                        <p>
                            You can also block a player, from the report or from your block list.
                            You won&apos;t see their chat or their games, and they can&apos;t join
                            or watch yours.
                        </p>
                    </section>

                    <section>
                        <h2>What moderators do</h2>
                        <p>
                            Moderators look at every report. They can remove messages, stop a player
                            chatting, change an offensive username, or close an account. Reports are
                            kept for six months once dismissed, and for a year once acted on.
                        </p>
                    </section>

                    <section>
                        <h2>Appeals</h2>
                        <p>
                            If you think a moderator got it wrong, email us with your username and
                            what happened: <a href={`mailto:${AppealsEmail}`}>{AppealsEmail}</a>
                        </p>
                    </section>
                </div>
            </Frame>
        </Page>
    );
};

export default Terms;
