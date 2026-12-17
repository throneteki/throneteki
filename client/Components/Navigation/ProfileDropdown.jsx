import React from 'react';
import { useSelector } from 'react-redux';
import NavDropdown from './NavDropdown';
import UserAvatar from '../Site/UserAvatar';
import AltArtBadge from '../AltArts/AltArtBadge';
import { useAltArts } from '../AltArts/useAltArts';

const ProfileDropdown = ({ user, menu }) => {
    const avatarVersion = useSelector((state) => state.auth.avatarVersion);
    const waiting = useAltArts().pending.length;

    if (!user) {
        return null;
    }

    return (
        <NavDropdown
            items={menu.map((item) =>
                item.path === '/alt-arts'
                    ? { ...item, badge: <AltArtBadge count={waiting} className='ms-auto' /> }
                    : item
            )}
            triggerLabel={
                waiting > 0 ? `Profile menu, ${waiting} alt arts to redeem` : 'Profile menu'
            }
            trigger={
                <span className='relative'>
                    <UserAvatar
                        username={user.username}
                        version={avatarVersion}
                        size='sm'
                        className='ring-2 ring-edge transition-transform'
                    />
                    <AltArtBadge count={waiting} className='absolute -right-1.5 -top-1' />
                </span>
            }
        />
    );
};

export default ProfileDropdown;
