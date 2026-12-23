// ========================================
// NORMALIZE DONATION URL
// ========================================

function normalizeDonationUrl(value) {

    if (
        typeof value !== 'string' ||
        value.length > 2048
    ) {
        return null;
    }

    try {

        const url = new URL(value.trim());

        if (
            url.protocol !== 'https:' ||
            !url.hostname ||
            url.username ||
            url.password ||
            url.hash
        ) {

            return null;

        }

        return url.href;

    } catch {

        return null;

    }

}

// ========================================
// GET APPROVED DONATION URLS
// ========================================

function getApprovedDonationUrls() {

    const configuredUrls =
        process.env.APPROVED_DONATION_URLS || '';

    return configuredUrls
        .split(',')
        .map(value => normalizeDonationUrl(value))
        .filter(Boolean);

}

// ========================================
// CHECK DONATION URL
// ========================================

function isApprovedDonationUrl(value) {

    // Donation links are optional

    if (value === null || value === undefined) {
        return true;
    }

    const normalizedUrl =
        normalizeDonationUrl(value);

    if (!normalizedUrl) {
        return false;
    }

    const approvedUrls =
        getApprovedDonationUrls();

    return approvedUrls.includes(normalizedUrl);

}

// ========================================
// EXPORT FUNCTIONS
// ========================================

module.exports = {

    normalizeDonationUrl,
    getApprovedDonationUrls,
    isApprovedDonationUrl

};