import React, { useRef } from 'react';
import { Button } from '@heroui/react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';

import Dialog from '../../Components/Site/Dialog';
import { downloadBlob } from '../../util';

const CodesDialog = ({ codes = [], art, isOpen, onClose }) => {
    const codesRef = useRef();

    const downloadCsv = () => {
        const csvText = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
        const rows = codes.map((code) =>
            [code, csvText(art.cardName), csvText(art.occasion)].join(',')
        );
        downloadBlob(
            new Blob([`code,card,occasion\n${rows.join('\n')}\n`], { type: 'text/csv' }),
            `alt-art-codes-${art._id}.csv`
        );
    };

    // The clipboard API only exists on HTTPS pages and localhost. Without it, copy the codes
    // selected in place: the dialog keeps focus inside itself, so they can't be copied from a
    // field added elsewhere.
    const copyBySelecting = () => {
        window.getSelection().selectAllChildren(codesRef.current);
        try {
            return document.execCommand('copy');
        } catch {
            return false;
        }
    };

    const copy = async () => {
        let copied;
        try {
            await navigator.clipboard.writeText(codes.join('\n'));
            copied = true;
        } catch {
            copied = copyBySelecting();
        }

        if (copied) {
            toast.success(codes.length === 1 ? 'Code copied' : `${codes.length} codes copied`);
        } else {
            toast.error(
                'Couldn’t copy the codes. They’re selected: press Ctrl+C, or download them.'
            );
        }
    };

    return (
        <Dialog
            isOpen={isOpen}
            size='lg'
            className='sm:max-w-xl'
            isDismissable={false}
            onOpenChange={(open) => !open && onClose()}
            title={`${codes.length} ${codes.length === 1 ? 'code' : 'codes'} for ${art?.cardName}`}
            footer={
                <div className='flex w-full flex-wrap justify-end gap-2'>
                    <Button variant='tertiary' onPress={copy}>
                        Copy to clipboard
                    </Button>
                    <Button variant='tertiary' onPress={downloadCsv}>
                        Download CSV
                    </Button>
                    <Button variant='primary' onPress={onClose}>
                        I have saved them
                    </Button>
                </div>
            }
        >
            <div
                role='status'
                className='border border-warning/40 bg-warning/8 px-3.5 py-2.5 text-sm'
            >
                <p className='font-medium text-warning'>
                    <FontAwesomeIcon icon={faTriangleExclamation} className='me-2' />
                    Shown only once
                </p>
                <p className='mt-1 text-ink-dim'>
                    Copy or download them before closing. Afterwards only the last four characters
                    of each can be seen.
                </p>
            </div>
            <pre
                ref={codesRef}
                className='mt-3 max-h-72 overflow-auto rounded bg-well p-3 font-mono text-sm leading-7 text-ink'
            >
                {codes.join('\n')}
            </pre>
        </Dialog>
    );
};

export default CodesDialog;
