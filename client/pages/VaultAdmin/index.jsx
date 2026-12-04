import React, { useState } from 'react';
import { useSelector } from 'react-redux';
import { Button, Tabs } from '@heroui/react';

import AdminPage from '../AdminPage';
import ArtsTab from './ArtsTab';
import SendTab from './SendTab';
import TrackingTab from './TrackingTab';

const VaultAdmin = () => {
    const permissions = useSelector((state) => state.auth.user?.permissions);
    const canManage = !!permissions?.canManageAltArts;
    const [tab, setTab] = useState(canManage ? 'arts' : 'send');
    const [editing, setEditing] = useState();
    const [sendArtId, setSendArtId] = useState(null);

    const sendArt = (art) => {
        setSendArtId(art._id);
        setTab('send');
    };

    const tabs = [
        canManage && {
            id: 'arts',
            label: 'Arts',
            panel: <ArtsTab editing={editing} onEdit={setEditing} onSend={sendArt} />
        },
        {
            id: 'send',
            label: 'Send',
            panel: <SendTab artId={sendArtId} onArtChange={setSendArtId} />
        },
        { id: 'tracking', label: 'Tracking', panel: <TrackingTab canRevoke={canManage} /> }
    ].filter(Boolean);

    return (
        <AdminPage
            section='vault'
            title='Vaults'
            description='Premium alternate art for single cards. Create an art, activate it, then send it to accounts or as single-use codes.'
            actions={
                tab === 'arts' && (
                    <Button
                        variant='primary'
                        isDisabled={!!editing}
                        onPress={() => setEditing('new')}
                    >
                        New art
                    </Button>
                )
            }
        >
            <Tabs selectedKey={tab} onSelectionChange={setTab}>
                <Tabs.ListContainer>
                    <Tabs.List aria-label='Vaults'>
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
        </AdminPage>
    );
};

export default VaultAdmin;
