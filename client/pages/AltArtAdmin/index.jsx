import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button, Tabs } from '@heroui/react';

import AdminPage from '../AdminPage';
import ArtsTab from './ArtsTab';
import CodesDialog from './CodesDialog';
import SendTab from './SendTab';
import TrackingTab from './TrackingTab';
import { navigate, setUrl } from '../../redux/reducers/navigation';
import { createMockSendableArts, isDevMock, mockSearch } from '../../dev/mockData';

const TabIds = ['arts', 'send', 'tracking'];

const AltArtAdmin = ({ initialTab }) => {
    const permissions = useSelector((state) => state.auth.user?.permissions);
    const [isMock] = useState(isDevMock);
    const [tab, setTabState] = useState(
        TabIds.includes(initialTab) ? initialTab : isMock ? 'send' : 'arts'
    );
    const [sendArtId, setSendArtId] = useState(isMock ? createMockSendableArts()[0]._id : null);
    const [trackingArtId, setTrackingArtId] = useState(null);
    const [startedSendIds, setStartedSendIds] = useState([]);
    const [generated, setGenerated] = useState();
    const [isCodesOpen, setIsCodesOpen] = useState(false);

    const dispatch = useDispatch();
    const setTab = (id) => {
        setTabState(id);
        dispatch(setUrl(`/admin/alt-arts${mockSearch(`?tab=${id}`)}`));
    };
    const openEditor = (art) =>
        dispatch(navigate(art ? `/admin/alt-arts/${art._id}` : '/admin/alt-arts/add'));

    const sendArt = (art) => {
        setSendArtId(art._id);
        setTab('send');
    };

    const showSend = (art, send) => {
        setStartedSendIds((current) => [...current, send._id]);
        setTrackingArtId(art._id);
        setTab('tracking');
    };

    const showCodes = (result) => {
        setGenerated(result);
        setIsCodesOpen(true);
        setTrackingArtId(result.art._id);
        setTab('tracking');
    };

    const tabs = [
        {
            id: 'arts',
            label: 'Arts',
            panel: <ArtsTab onEdit={openEditor} onSend={sendArt} />
        },
        {
            id: 'send',
            label: 'Send',
            panel: (
                <SendTab
                    artId={sendArtId}
                    onArtChange={setSendArtId}
                    canAddAccounts={!!permissions?.canManageUsers}
                    onCodes={showCodes}
                    onSent={showSend}
                />
            )
        },
        {
            id: 'tracking',
            label: 'Tracking',
            panel: (
                <TrackingTab
                    artId={trackingArtId}
                    onArtChange={setTrackingArtId}
                    startedSendIds={startedSendIds}
                />
            )
        }
    ];

    return (
        <AdminPage
            section='altarts'
            title='Alt Arts'
            description='Premium alternate art for single cards. Create an art, activate it, then send it to accounts or as single-use codes.'
            actions={
                tab === 'arts' && (
                    <Button variant='primary' onPress={() => openEditor(undefined)}>
                        New art
                    </Button>
                )
            }
        >
            <Tabs selectedKey={tab} onSelectionChange={setTab}>
                <Tabs.ListContainer>
                    <Tabs.List aria-label='Alt Arts'>
                        {tabs.map((tab) => (
                            <Tabs.Tab key={tab.id} id={tab.id}>
                                {tab.label}
                                <Tabs.Indicator />
                            </Tabs.Tab>
                        ))}
                    </Tabs.List>
                </Tabs.ListContainer>
                {tabs.map((tab) => (
                    <Tabs.Panel key={tab.id} id={tab.id} className='px-0 pt-5'>
                        {tab.panel}
                    </Tabs.Panel>
                ))}
            </Tabs>
            <CodesDialog
                codes={generated?.codes}
                art={generated?.art}
                isOpen={isCodesOpen}
                onClose={() => setIsCodesOpen(false)}
            />
        </AdminPage>
    );
};

export default AltArtAdmin;
