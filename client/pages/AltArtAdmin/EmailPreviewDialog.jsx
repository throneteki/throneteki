import React, { useEffect, useState } from 'react';
import { Button } from '@heroui/react';

import Dialog from '../../Components/Site/Dialog';
import LoadingSpinner from '../../Components/Site/LoadingSpinner';
import Notice from '../../Components/Site/Notice';
import { errorMessage } from '../../Components/AltArts/altArtFormat';

const EmailPreviewDialog = ({ isOpen, onClose, loadEmail }) => {
    const [email, setEmail] = useState();
    const [error, setError] = useState();

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        let cancelled = false;
        setEmail(undefined);
        setError(undefined);
        loadEmail()
            .then((result) => !cancelled && setEmail(result))
            .catch(
                (err) => !cancelled && setError(errorMessage(err, 'The email could not be shown.'))
            );

        return () => {
            cancelled = true;
        };
        // The preview is made once each time it opens
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    return (
        <Dialog
            isOpen={isOpen}
            size='lg'
            className='sm:max-w-2xl'
            onOpenChange={(open) => !open && onClose()}
            title='Email preview'
            footer={
                <div className='flex w-full justify-end'>
                    <Button variant='tertiary' onPress={onClose}>
                        Close
                    </Button>
                </div>
            }
        >
            {error && <Notice kind='error'>{error}</Notice>}
            {!error && !email && <LoadingSpinner className='py-10' />}
            {email && (
                <div className='flex flex-col gap-2'>
                    <p className='text-sm text-ink-dim'>
                        <span className='text-ink-faint'>Subject:</span> {email.subject}
                    </p>
                    <iframe
                        title='Email preview'
                        sandbox=''
                        srcDoc={email.html}
                        // White, as the email is drawn for a mail client, not the site's theme
                        className='h-144 w-full border border-gold-hair bg-white'
                    />
                </div>
            )}
        </Dialog>
    );
};

export default EmailPreviewDialog;
