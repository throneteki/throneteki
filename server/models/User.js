import Settings from '../settings.js';
import { DefaultBackground } from '../../shared/backgrounds.js';
import { mustAcceptTerms } from '../terms.js';

class User {
    constructor(userData) {
        this.userData = userData;
    }

    get _id() {
        return this.userData._id;
    }

    get disabled() {
        return this.userData.disabled;
    }

    get chatBanned() {
        return !!this.userData.chatBanned;
    }

    set chatBanned(value) {
        this.userData.chatBanned = value;
    }

    get mustAcceptTerms() {
        return mustAcceptTerms(this.userData.termsVersion);
    }

    get username() {
        return this.userData.username;
    }

    get tokens() {
        return this.userData.tokens;
    }

    get activationToken() {
        return this.userData.activationToken;
    }

    get activationTokenHash() {
        return this.userData.activationTokenHash;
    }

    get activationTokenExpiry() {
        return this.userData.activationTokenExpiry;
    }

    get resetToken() {
        return this.userData.resetToken;
    }

    get resetTokenHash() {
        return this.userData.resetTokenHash;
    }

    get tokenExpires() {
        return this.userData.tokenExpires;
    }

    get blockList() {
        return this.userData.blockList || [];
    }

    set blockList(value) {
        this.userData.blockList = value;
    }

    get password() {
        return this.userData.password;
    }

    get permissions() {
        return this.userData.permissions || [];
    }

    get email() {
        return this.userData.email;
    }

    get enableGravatar() {
        return this.userData.enableGravatar;
    }

    get verified() {
        return this.userData.verified;
    }

    get trustState() {
        return this.userData.trustState || 'trusted';
    }

    get riskFlags() {
        return this.userData.riskFlags || [];
    }

    get riskScore() {
        return this.userData.riskScore || 0;
    }

    get restrictedUntil() {
        return this.userData.restrictedUntil;
    }

    get emailDomain() {
        return this.userData.emailDomain;
    }

    get modNotes() {
        return this.userData.modNotes;
    }

    get registered() {
        return this.userData.registered;
    }

    get isAdmin() {
        return this.userData.permissions && this.userData.permissions.isAdmin;
    }

    get isContributor() {
        return this.userData.permissions && this.userData.permissions.isContributor;
    }

    get isSupporter() {
        return this.userData.permissions && this.userData.permissions.isSupporter;
    }

    get role() {
        if (this.isAdmin) {
            return 'admin';
        }

        if (this.isContributor) {
            return 'contributor';
        }

        if (this.isSupporter) {
            return 'supporter';
        }

        return 'user';
    }

    get patreon() {
        return this.userData.patreon;
    }

    set patreon(value) {
        this.userData.patreon = value;
    }

    get thronesDb() {
        return this.userData.thronesDb;
    }

    set thronesDb(value) {
        this.userData.thronesDb = value;
    }

    block(otherUser) {
        this.userData.blockList = this.userData.blockList || [];
        this.userData.blockList.push(otherUser.username.toLowerCase());
    }

    hasUserBlocked(otherUser) {
        return this.blockList.includes(otherUser.username.toLowerCase());
    }

    getFullDetails() {
        let user = Object.assign({}, this.userData);

        delete user.password;
        delete user.thronesDb;
        delete user.patreon;
        delete user.activationTokenHash;
        delete user.resetTokenHash;
        user.tokens = (user.tokens || []).map(({ _id, ip, exp, lastUsed }) => ({
            _id,
            ip,
            exp,
            lastUsed
        }));

        user = Settings.getUserWithDefaultsSet(user);

        return user;
    }

    getWireSafeDetails() {
        let user = {
            _id: this.userData._id,
            username: this.userData.username,
            email: this.userData.email,
            settings: this.userData.settings,
            promptedActionWindows: this.userData.promptedActionWindows,
            permissions: this.userData.permissions,
            verified: this.userData.verified,
            enableGravatar: this.userData.enableGravatar,
            emailUpdates: this.userData.emailUpdates !== false,
            customBackground: this.userData.customBackground || null,
            mustAcceptTerms: this.mustAcceptTerms
        };

        user = Settings.getUserWithDefaultsSet(user);

        return user;
    }

    setCustomBackground(token) {
        this.userData.customBackground = token || undefined;

        if (!token && this.userData.settings?.background === 'custom') {
            this.userData.settings = { ...this.userData.settings, background: DefaultBackground };
        }
    }

    getShortSummary() {
        return {
            username: this.username,
            name: this.username,
            role: this.role
        };
    }

    // Only what a game node needs to run a game; game nodes should never see emails, tokens etc.
    getGameNodeDetails() {
        let user = Settings.getUserWithDefaultsSet({
            _id: this.userData._id,
            username: this.userData.username,
            settings: this.userData.settings,
            promptedActionWindows: this.userData.promptedActionWindows,
            permissions: this.userData.permissions,
            blockList: this.userData.blockList,
            chatBanned: this.chatBanned
        });

        user.role = this.role;

        return user;
    }

    getDetails() {
        let user = Object.assign({}, this.userData);

        delete user.password;
        delete user.tokens;

        user = Settings.getUserWithDefaultsSet(user);
        user.role = this.role;

        return user;
    }
}

export default User;
