import React from 'react';
import UserAvatar from '../../Site/UserAvatar';

const PlayerAvatar = ({ name, className, style }) => (
    <UserAvatar username={name} className={className} style={style} />
);

export default PlayerAvatar;
