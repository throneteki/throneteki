import React from 'react';
import { useSelector } from 'react-redux';
import NavDropdown from './NavDropdown';
import UserAvatar from '../Site/UserAvatar';
import VaultBadge from '../Vault/VaultBadge';
import { useVault } from '../Vault/useVault';

const ProfileDropdown = ({ user, menu }) => {
    const avatarVersion = useSelector((state) => state.auth.avatarVersion);
    const waiting = useVault().pending.length;

    if (!user) {
        return null;
    }

    return (
        <NavDropdown
            items={menu.map((item) =>
                item.path === '/vault'
                    ? { ...item, badge: <VaultBadge count={waiting} className='ms-auto' /> }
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
                    <VaultBadge count={waiting} className='absolute -right-1.5 -top-1' />
                </span>
            }
        />
    );
};

export default ProfileDropdown;
