import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '@heroui/react';
import { toast } from 'react-toastify';

import Dialog from './Dialog';
import NavigationLink from './NavigationLink';
import PendingButton from './PendingButton';
import { useAcceptTermsMutation } from '../../redux/middleware/api';
import { termsAccepted } from '../../redux/reducers/auth';
import { navigate } from '../../redux/reducers/navigation';

const ReadablePaths = ['/terms', '/privacy', '/logout'];

const TermsNotice = () => {
    const dispatch = useDispatch();
    const user = useSelector((state) => state.auth.user);
    const path = useSelector((state) => state.navigation.path);
    const [acceptTerms, { isLoading }] = useAcceptTermsMutation();

    if (!user?.mustAcceptTerms || ReadablePaths.includes(path)) {
        return null;
    }

    const accept = async () => {
        try {
            await acceptTerms().unwrap();
            dispatch(termsAccepted());
        } catch {
            toast.error('Something went wrong, please try again');
        }
    };

    return (
        <Dialog
            isOpen
            isDismissable={false}
            onOpenChange={() => {}}
            closeClassName='hidden'
            title='Terms of use'
            footer={
                <div className='flex justify-end gap-2'>
                    <Button variant='tertiary' onPress={() => dispatch(navigate('/logout'))}>
                        Logout
                    </Button>
                    <PendingButton isPending={isLoading} onPress={accept}>
                        I agree
                    </PendingButton>
                </div>
            }
        >
            <div className='flex flex-col gap-3 pb-2 text-sm text-ink'>
                <p>Before you carry on, please agree to our terms of use.</p>
                <ul className='list-disc pl-5'>
                    <li>
                        Be respectful. Harassment, hate speech, sexual content and anything that
                        encourages self-harm aren&apos;t allowed in chat, usernames, game names or
                        deck names.
                    </li>
                    <li>
                        Use the flag beside a message or player to report them, and block anyone you
                        don&apos;t want to hear from.
                    </li>
                    <li>
                        Moderators can remove messages, stop players chatting and close accounts
                        that break these rules.
                    </li>
                </ul>
                <p>
                    Please read the{' '}
                    <NavigationLink href='/terms' className='text-gold underline'>
                        terms of use
                    </NavigationLink>{' '}
                    and the{' '}
                    <NavigationLink href='/privacy' className='text-gold underline'>
                        privacy policy
                    </NavigationLink>
                    .
                </p>
            </div>
        </Dialog>
    );
};

export default TermsNotice;
