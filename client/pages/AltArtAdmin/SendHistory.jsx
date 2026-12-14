import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Button } from '@heroui/react';

import AdminPage from '../AdminPage';
import LoadingSpinner from '../../Components/Site/LoadingSpinner';
import Pager from '../../Components/Site/Pager';
import { mockSearch } from '../../dev/mockData';
import { navigate } from '../../redux/reducers/navigation';
import SendRow from './SendRow';
import { useAltArtSends } from './useAltArtSends';

const PageSize = 20;

const SendHistory = () => {
    const dispatch = useDispatch();
    const [page, setPage] = useState(1);
    const { sends, total, isLoading, onRetry, onRetryEmails, pendingFor } = useAltArtSends({
        page,
        pageSize: PageSize
    });
    const pages = Math.ceil(total / PageSize);

    return (
        <AdminPage
            section='altarts'
            title='Send history'
            description='Every send of an alt art to accounts, newest first.'
            actions={
                <Button
                    variant='tertiary'
                    onPress={() =>
                        dispatch(navigate('/admin/alt-arts', mockSearch('?tab=tracking')))
                    }
                >
                    Back to tracking
                </Button>
            }
        >
            {isLoading && <LoadingSpinner className='py-10' />}
            {!isLoading && sends.length === 0 && (
                <p className='py-6 text-center text-sm text-ink-dim'>No sends yet.</p>
            )}
            {sends.length > 0 && (
                <div className='flex flex-col gap-4'>
                    <ul className='flex flex-col gap-2'>
                        {sends.map((send) => (
                            <li key={send._id}>
                                <SendRow
                                    send={send}
                                    pending={pendingFor(send)}
                                    onRetry={onRetry}
                                    onRetryEmails={onRetryEmails}
                                />
                            </li>
                        ))}
                    </ul>
                    {pages > 1 && (
                        <Pager
                            page={page}
                            total={pages}
                            onChange={setPage}
                            className='self-center'
                        />
                    )}
                </div>
            )}
        </AdminPage>
    );
};

export default SendHistory;
