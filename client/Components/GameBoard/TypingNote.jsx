import classNames from 'classnames';
import React from 'react';

import { useTyping } from './typingStore';

const TypingNote = ({ className }) => {
    const typing = useTyping();

    if (typing.length === 0) {
        return null;
    }

    return (
        <div role='status' className={classNames('truncate text-xs italic', className)}>
            {typing.length === 1 ? `${typing[0]} is typing…` : 'Several people are typing…'}
        </div>
    );
};

export default TypingNote;
