const {listingFor} = require('./listings.cjs');

module.exports = listingFor(process.env.STORE_INSTRUMENT || 'guitar', process.env.STORE_LOCALE || 'en-US');
