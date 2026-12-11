import React, { useState } from 'react';
import { useSelector } from 'react-redux';
import { Button, Tabs } from '@heroui/react';

import AdminPage from '../AdminPage';
import ArtDialog from './ArtDialog';
import ArtsTab from './ArtsTab';
import CodesDialog from './CodesDialog';
import SendTab from './SendTab';
import TrackingTab from './TrackingTab';

const AltArtAdmin = () => {
    const permissions = useSelector((state) => state.auth.user?.permissions);
    const [tab, setTab] = useState('arts');
    const [editing, setEditing] = useState();
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [sendArtId, setSendArtId] = useState(null);
    const [trackingArtId, setTrackingArtId] = useState(null);
    const [generated, setGenerated] = useState();
    const [isCodesOpen, setIsCodesOpen] = useState(false);

    const openEditor = (art) => {
        setEditing(art);
        setIsEditorOpen(true);
    };

    const sendArt = (art) => {
        setSendArtId(art._id);
        setTab('send');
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
                />
            )
        },
        {
            id: 'tracking',
            label: 'Tracking',
            panel: <TrackingTab artId={trackingArtId} onArtChange={setTrackingArtId} />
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
            <ArtDialog art={editing} isOpen={isEditorOpen} onClose={() => setIsEditorOpen(false)} />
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
