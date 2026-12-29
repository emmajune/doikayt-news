import { parseFeed } from 'feedsmith';
import * as sourcesObj_ from '../components/sources.json' with { type: 'json' };
var sourcesObj = { ...sourcesObj_ };
async function fetchRawFeeds(sourcesObj) {
    // const rawFeeds = []
    for (const source in sourcesObj) {
        const sourceObj = sourcesObj[source];
        const url = sourceObj.url;
        try {
            var t1 = performance.now();
            const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
            if (!response.ok) {
                throw new Error(`Response status: ${response.status}`);
            }
            const result = await response.text();
            // console.log({result})
            sourceObj.rss = result;
            var t2 = performance.now();
            console.log(`fetching raw ${source} feed took ${(t2 - t1) / 1000}`);
        }
        catch (error) {
            console.error(`Error fetching ${url}: ${error.message}`);
        }
    }
}
function parseFeeds(sourcesObj) {
    for (const source in sourcesObj) {
        const sourceObj = sourcesObj[source];
        try {
            sourceObj.feedObj = parseFeed(sourceObj.rss);
            delete sourceObj.rss;
        }
        catch {
            delete sourcesObj[source];
            console.log(`unable to parse feed for ${source}!`);
        }
    }
    console.log(sourcesObj.lef);
}
function gatherImgUrls(sourcesObj) {
    for (let source in sourcesObj) {
        try {
            const sourceObj = sourcesObj[source];
            const feed = sourceObj.feedObj.feed;
            if (Object.hasOwn(feed, 'entries')) {
                feed.items = feed.entries;
                delete feed.entries;
            }
            if (Object.hasOwn(sourceObj, 'noimg')) {
                continue;
            }
            for (const item of feed.items) {
                let imgUrl = "";
                if (!imgUrl && item?.media?.contents) {
                    const contents = item.media.contents;
                    if (Array.isArray(contents) && contents[0]?.url) {
                        imgUrl = contents[0].url;
                    }
                }
                if (!imgUrl && Array.isArray(item?.enclosures)) {
                    const enclosures = item.enclosures;
                    if (Array.isArray(enclosures) && enclosures[0]?.url) {
                        if (enclosures[0].url.match(/http(s)?:\/\/.+?(png|jpg|jpeg)/)) {
                            imgUrl = enclosures[0].url;
                        }
                    }
                }
                if (!imgUrl && item?.description) {
                    const descMatch = item.description.match(/http(s)?:\/\/.+?(png|jpg|jpeg)/);
                    if (descMatch) {
                        imgUrl = descMatch[0];
                    }
                }
                if (!imgUrl && item?.content) {
                    const content = item.content?.encoded || item.content;
                    const contentMatch = content.match(/http(s)?:\/\/(.){1,100}(png|jpg|jpeg)/);
                    if (contentMatch && !contentMatch[0].includes('tracking')) {
                        imgUrl = contentMatch[0];
                    }
                }
                if (!imgUrl && feed?.image?.url) {
                    imgUrl = feed.image.url;
                }
                item.imgUrl = imgUrl;
            }
        }
        catch { }
    }
}
function cleanDescription(description) {
    //remove annoying tag: "The post [x] first appeared on [y]"
    description = description.split('The post')[0];
    //remove html elements and new lines
    description = description.replace(/(<[\s\S]*?>)+/g, '').replace(/\n/g, '').replaceAll('"', "'").replaceAll('/', '').replaceAll('  ', ' ').replaceAll('[...]', '');
    return description;
}
function cleanSourcesObj(sourcesObj) {
    let maxPubDate = 0;
    let minPubDate = Date.now();
    for (const source in sourcesObj) {
        try {
            const sourceObj = sourcesObj[source];
            const items = sourceObj.feedObj.feed.items;
            for (let i = 0; i < items.length; i++) {
                let item = items[i];
                var { title, imgUrl } = item;
                title = title.replaceAll('"', '"');
                var pubDate = item?.pubDate || item?.published;
                // pubDate = (new Date(pubDate)).toTimeString()
                if (pubDate && source != 'greenleft') {
                    let offsetHours = 0;
                    let offsetMins = 0;
                    if (pubDate.includes('+')) {
                        const offsetStr = pubDate.split('+')[1];
                        offsetHours = +(offsetStr.slice(0, 2));
                        offsetMins = +(offsetStr.slice(2, 4));
                    }
                    pubDate = new Date(pubDate);
                    // pubDate.setUTCHours(4);
                    pubDate = pubDate.getTime();
                    if (pubDate > maxPubDate) {
                        maxPubDate = pubDate;
                    }
                    if (pubDate < minPubDate) {
                        minPubDate = pubDate;
                    }
                }
                else {
                    pubDate = 0;
                }
                // console.log({pubDate})
                if (Object.hasOwn(item, 'link')) {
                    var link = item.link;
                }
                else if (Object.hasOwn(item, 'links')) {
                    var link = item.links[0].href;
                }
                else {
                    var link = item.id;
                }
                let description = item?.description;
                if (!description && Object.hasOwn(item, 'content')) {
                    description = item.content.replace(/(<[\s\S]*?>)+/g, '').replace(/\//g, '');
                }
                else if (description && description.replace(/(<[\s\S]*?>)+/g, '').length < 200 && item?.content?.encoded) {
                    description = item.content.encoded.replace(/(<[\s\S]*?>)+/g, ' / ').replace(/\/ \//g, '');
                }
                item = { title, link, pubDate, imgUrl };
                if (description) {
                    item.description = cleanDescription(description);
                }
                // let categories = item?.categories;
                // if (categories) {
                //     item.categories = categories;
                // } 
                items[i] = item;
            }
            sourcesObj[source] = { items: items, url: sourceObj.url, origin: sourceObj.origin };
        }
        catch { }
    }
    for (const source in sourcesObj) {
        try {
            const sourceObj = sourcesObj[source];
            for (const item of sourceObj.items) {
                item.normPubDate = (item.pubDate - minPubDate) / (maxPubDate - minPubDate);
                if (Number.isNaN(item.normPubDate)) {
                    item.normPubDate = .5;
                }
                // console.log({'normpubdate': item.normPubDate})
            }
        }
        catch { }
    }
}
export async function gatherFeeds() {
    var t1 = performance.now();
    await fetchRawFeeds(sourcesObj);
    var t2 = performance.now();
    console.log(`fetching raw feeds took ${(t2 - t1) / 1000}s`);
    var t1 = performance.now();
    parseFeeds(sourcesObj);
    var t2 = performance.now();
    gatherImgUrls(sourcesObj);
    cleanSourcesObj(sourcesObj);
    const json = JSON.stringify(sourcesObj);
    console.log(`json lenght: ${json.length}`);
    console.log(`gathering feeds took ${(t2 - t1) / 1000}s`);
    return json;
}
/*

how to find images:

(nation, dissentmag, haitiantimes, dabanga) - src of first html image in description

(propublica, democracynow) - src of first html image in content:encoded

(intercept, guardian, ei) - item.media.contents[0].url

(dropsitenews, truthout) - item.enclosures[0].url

(npr, motherj, aljazeera) - feed.image.url [global image]

(hrw, jacobin) - none


-- test all urls --


TODO: think abt alt tags

*/ 
