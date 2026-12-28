import {givenUrl, INTEGRATION_PORT} from '../support/database-url';
import {startDatabase} from '../support/start-database.mjs';

export default async function setup() {
  return givenUrl ? undefined : startDatabase(INTEGRATION_PORT);
}
