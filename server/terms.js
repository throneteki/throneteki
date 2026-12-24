// Raise this when the terms change in a way players must agree to again
export const CurrentTermsVersion = 1;

export const mustAcceptTerms = (termsVersion) => (termsVersion || 0) < CurrentTermsVersion;
