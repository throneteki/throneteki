import React from 'react';
import { useSelector } from 'react-redux';
import { Tabs } from '@heroui/react';

import LoadingSpinner from '../../Components/Site/LoadingSpinner';
import Notice from '../../Components/Site/Notice';
import { useGetAltArtsQuery } from '../../redux/middleware/api';
import AdminPage from '../AdminPage';
import ArtsTab from './ArtsTab';
import SendTab from './SendTab';
import TrackingTab from './TrackingTab';

const VaultAdmin = () => {
    const permissions = useSelector((state) => state.auth.user?.permissions);
    const canManage = !!permissions?.canManageAltArts;
    const { data: arts, isLoading, isError } = useGetAltArtsQuery();

    let content;
    if (isLoading) {
        content = <LoadingSpinner className='py-10' />;
    } else if (isError) {
        content = <Notice kind='error'>The alt arts couldn&apos;t be loaded.</Notice>;
    } else {
        const tabs = [
            canManage && { id: 'arts', label: 'Arts', panel: <ArtsTab arts={arts} /> },
            { id: 'send', label: 'Send', panel: <SendTab arts={arts} /> },
            {
                id: 'tracking',
                label: 'Tracking',
                panel: <TrackingTab arts={arts} canRevoke={canManage} />
            }
        ].filter(Boolean);

        content = (
            <Tabs>
                <Tabs.ListContainer>
                    <Tabs.List aria-label='Vault'>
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
        );
    }

    return (
        <AdminPage
            section='vault'
            title='Vault'
            description='Premium alternate art for single cards. Create an art, activate it, then send it to accounts or as single-use codes.'
        >
            {content}
        </AdminPage>
    );
};

export default VaultAdmin;
