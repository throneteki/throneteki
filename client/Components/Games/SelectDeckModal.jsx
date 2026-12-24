import React from 'react';
import { Tabs } from '@heroui/react';
import Dialog from '../Site/Dialog';
import DeckList from '../Decks/DeckList';
import { useGetDecksQuery, useGetStandaloneDecksQuery } from '../../redux/middleware/api';

const SelectDeckModal = ({ isOpen, onClose, onDeckSelected, game }) => {
    const deckTabs = [
        { title: 'My Decks', dataQuery: useGetDecksQuery, showTags: true },
        { title: 'Standalone Decks', dataQuery: useGetStandaloneDecksQuery, showTags: false }
    ];
    return (
        <Dialog
            isOpen={isOpen}
            onOpenChange={(open) => !open && onClose()}
            title='Select deck'
            size='lg'
            bodyClassName='flex min-h-0 flex-1 flex-col overflow-hidden'
            className='w-full max-w-[calc(100vw-1rem)] sm:max-w-152 md:max-w-184 lg:max-w-248 xl:max-w-312 2xl:max-w-376'
        >
            <Tabs className='flex min-h-0 flex-1 flex-col'>
                <Tabs.ListContainer>
                    <Tabs.List aria-label='Deck lists'>
                        {deckTabs.map((item) => (
                            <Tabs.Tab
                                key={item.title}
                                id={item.title}
                                className='whitespace-nowrap px-2 max-sm:text-sm'
                            >
                                {item.title}
                                <Tabs.Indicator />
                            </Tabs.Tab>
                        ))}
                    </Tabs.List>
                </Tabs.ListContainer>
                {deckTabs.map((item) => (
                    <Tabs.Panel
                        key={item.title}
                        id={item.title}
                        className='flex min-h-0 flex-1 flex-col'
                    >
                        <DeckList
                            deckLoadFn={item.dataQuery}
                            onDeckSelected={onDeckSelected}
                            readOnly={true}
                            showTags={item.showTags}
                            format={game.gameFormat}
                            variant={game.gameVariant}
                            legality={game.restrictedList?._id}
                            eventId={game.event?._id}
                        />
                    </Tabs.Panel>
                ))}
            </Tabs>
        </Dialog>
    );
};

export default SelectDeckModal;
