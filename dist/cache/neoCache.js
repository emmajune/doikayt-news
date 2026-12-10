import NeoCities from 'neocities';
import { writeFile } from 'fs/promises';
import dotenv from 'dotenv';
import { jsonrepair } from 'jsonrepair';
dotenv.config();
export async function neoCache(jsonStr) {
    jsonStr = jsonrepair(jsonStr);
    await writeFile('/tmp/cache.json', jsonStr);
    var api = new NeoCities(process.env.NEOCITIES_SITE, process.env.NEOCITIES_PW);
    const promObj = Promise.withResolvers();
    api.upload([
        { name: 'cache.json', path: '/tmp/cache.json' }
    ], function (resp) {
        promObj.resolve(resp);
    });
    return promObj.promise;
}
export default neoCache;
