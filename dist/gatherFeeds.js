import { parseFeed } from 'feedsmith';
// sourcesObj = {commondreams: sourcesObj.commondreams}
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
    var sourcesObj = {
        // the_nation: {url: 'https://thenation.com/feed/?post_type=article', origin: 'US'},
        // npr: {url: 'https://feeds.npr.org/1014/rss.xml', origin: 'US'},
        // the_guardian: {url: 'https://www.theguardian.com/world/rss', origin: 'Britain'}, // ughh, it keepts being racist
        the_electronic_intifada: { url: 'https://electronicintifada.net/rss.xml', origin: 'Palestine' },
        drop_site_news: { url: 'https://www.dropsitenews.com/feed', origin: 'US' },
        // takes like 10s on my laptop :0 -- in_these_times: {url: 'https://inthesetimes.com/rss', origin: 'US'},
        dissent_magazine: { url: 'https://dissentmagazine.org/feed/', origin: 'US' },
        mother_jones: { url: 'https://www.motherjones.com/feed', origin: 'US' },
        // al_jazeera: {url: 'https://www.aljazeera.com/xml/rss/all.xml', origin: 'International'},
        human_rights_watch: { url: 'https://www.hrw.org/rss/news', origin: 'International' },
        haitian_times: { url: 'https://haitiantimes.com/feed/', origin: 'Haiti' }, //clarify that it's Haiti & US
        // haitilibre: {url: 'https://www.haitilibre.com/rss-flash-en.php', origin: 'Haiti'},
        truthout: { url: 'https://truthout.org/latest/feed/', origin: 'US' },
        democracy_now: { url: 'https://www.democracynow.org/democracynow.rss', origin: 'US' },
        the_intercept: { url: 'https://theintercept.com/feed/', origin: 'US' },
        // p972_mag: {url: 'http://www.972mag.com/rss', origin: ['Israel', 'Palestine']},
        jacobin: { url: 'http://jacobin.com/rss', origin: 'International' },
        propublica: { url: 'https://www.propublica.org/rss', origin: 'US' },
        dabanga: { url: 'https://www.dabangasudan.org/rss', origin: 'Sudan' },
        jewish_currents: { 'url': 'https://jewishcurrents.org/feed', origin: 'US' },
        crimethinc: { 'url': 'https://crimethinc.com/rss', 'origin': 'US' },
        newlinesmag: { 'url': 'https://newlinesmag.com/feed', origin: 'US' },
        novara: { 'url': 'https://novaramedia.com/rss/', origin: 'Britain' },
        derspekter: { 'url': 'https://www.derspekter.org/rss', origin: 'International' },
        burningspear: { 'url': 'https://theburningspear.com/rss/', origin: 'US' },
        blackagendareport: { 'url': 'https://www.blackagendareport.com/feeds-story', origin: 'US' },
        bulatlat: { 'url': 'https://www.bulatlat.com/rss', origin: 'Philipines' },
        // feminisminindia: {'url': 'https://feminisminindia.com/rss', origin: 'India', noimg: true}, // weird image loading
        lausancollective: { url: 'https://lausancollective.com/rss', origin: 'China' },
        junputh: { url: 'https://english.junputh.com/rss', origin: 'India' },
        himalmag: { url: 'https://www.himalmag.com/rss', origin: 'International' },
        hcn: { url: 'https://www.hcn.org/rss', origin: 'US' },
        amnesty: { url: 'https://www.amnesty.org/en/rss', origin: 'International' },
        _404media: { url: 'https://www.404media.co/rss', origin: 'US' },
        commondreams: { url: 'https://www.commondreams.org/feeds/news.rss', origin: 'US' },
        leftycartoons: { url: 'https://leftycartoons.com/rss', origin: 'US' },
        unicornriot: { url: "https://www.unicornriot.ninja/rss", origin: "US" },
        leftvoice: { url: 'https://www.leftvoice.org/rss', origin: 'International' },
        africaisacountry: { 'url': 'https://africasacountry.com/feed', origin: 'International' },
        icij: { 'url': 'https://www.icij.org/rss', origin: 'International' },
        uyghurnews: { 'url': 'https://uyghurnews.org/rss', origin: 'East Turkistan' },
        uyghurtimes: { 'url': 'https://uyghurtimes.com/rss', origin: 'East Turkistan', noimg: true },
        uyghurcongress: { 'url': 'https://www.uyghurcongress.org/en/news/rss', origin: 'East Turkistan' },
        rohingyakhobor: { 'url': 'https://rohingyakhobor.com/rss', origin: 'Arakan' },
        rohingyavision: { url: 'https://rohingyavision.com/rss', origin: 'Arakan' },
        global_arakan_network: { url: 'https://www.globalarakannetwork.com/blog-feed.xml', origin: 'Arakan', noimg: true },
        // hyperallergic: {'url': 'https://hyperallergic.com/rss', 'origin': 'US'},
        // aljazeera: {url: 'http://aljazeera.com/rss', origin: 'International'},
        cpj: { url: 'https://cpj.org/rss', origin: 'International' },
        freedom: { url: 'http://freedomnews.org.uk/rss', origin: 'Britain' },
        commons: { url: 'https://commons.com.ua/en/rss', origin: 'Ukraine' },
        anticapitalistresistance: { url: 'https://anticapitalistresistance.org/rss', origin: 'Britain' },
        indiginews: { url: 'https://indiginews.com/rss', origin: 'Canada' },
        'greenleft': { url: 'https://www.greenleft.org.au/feed', origin: 'Australia' },
        'firstnationsnews': { url: 'https://firstnationsnews.com.au/rss', origin: 'Australia' },
        mondoweiss: { url: 'https://mondoweiss.net/rss', origin: 'US' },
        tibetanreview: { url: 'https://www.tibetanreview.net/rss', origin: 'Tibet' },
        'fridaytimes-culture': { url: 'https://www.thefridaytimes.com/rss/culture', origin: 'Pakistan', noimg: true },
        'fridaytimes-analysis': { url: 'https://www.thefridaytimes.com/rss/analysis', origin: 'Pakistan', noimg: true },
        'fridaytimes-citizensvoice': { url: 'https://www.thefridaytimes.com/rss/citizens-voice', origin: 'Pakistan', noimg: true },
        'fridaytimes-climatecrisis': { url: 'https://www.thefridaytimes.com/rss/climate-crisis', origin: 'Pakistan', noimg: true },
        theprogressive: { url: 'https://progressive.org/api/rss/content.rss', origin: 'US' },
        leftviews: { url: 'https://www.leftviews.in/feeds', origin: 'India' },
        jcp: { url: 'https://www.jcp.or.jp/english/rss', origin: 'Japan' },
        anarchistlibrary: { url: 'https://theanarchistlibrary.org/feed', origin: 'US' },
        indoleft: { url: 'https://www.indoleft.org/rss/indoleft-news-feed.xml', origin: 'Indonesia' },
        havanatimes: { url: 'https://havanatimes.org/rss', origin: 'Cuba' },
        ict: { url: 'https://ictnews.org/rss', origin: 'US' },
        palestinechronicle: { url: 'https://www.palestinechronicle.com/rss', origin: 'Palestine' },
        borderchronicle: { url: "https://www.theborderchronicle.com/rss", origin: 'US' },
        proteanmag: { url: "https://proteanmag.com/rss", origin: "US" },
        underscorenews: { url: "https://www.underscore.news/rss", origin: "Pacific NW" },
        anarchistfederation: { url: "https://www.anarchistfederation.net/rss", origin: "International" }
        // elfaro: {url: "https://beta.elfaro.net/en/rss.xml", origin: "International"}
        // convergencemag: {url: 'https://convergencemag.com/rss', origin: 'US'}
    };
    // sourcesObj = {'greenleft': {url: 'https://www.greenleft.org.au/feed', origin: 'Australia'}}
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
