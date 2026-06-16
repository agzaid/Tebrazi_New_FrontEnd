/**
 * Medical Knowledge Service — Agent #9
 *
 * Connects to free medical databases to retrieve evidence-based
 * clinical information for the Clinical Reference agent.
 *
 * Sources:
 *  - PubMed (NIH E-utilities) — peer-reviewed articles & guidelines
 *  - OpenFDA — drug labeling, adverse events, recalls
 *  - RxNorm (NLM) — drug interactions, brand↔generic mapping
 *  - ClinicalTrials.gov — active clinical trials
 *
 * All functions return normalized { source, title, content, url, citation } objects.
 */

const TIMEOUT_MS = 8000;

// ── LRU Cache with periodic sweep (24h TTL) ──
const knowledgeCache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours
const CACHE_MAX_SIZE = 200;

function getCached(key) {
    const entry = knowledgeCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.ts > CACHE_TTL) { knowledgeCache.delete(key); return null; }
    // LRU: move to end (most recently used)
    knowledgeCache.delete(key);
    knowledgeCache.set(key, entry);
    return entry.data;
}

function setCache(key, data) {
    if (knowledgeCache.has(key)) knowledgeCache.delete(key);
    knowledgeCache.set(key, { data, ts: Date.now() });
    while (knowledgeCache.size > CACHE_MAX_SIZE) {
        const oldest = knowledgeCache.keys().next().value;
        knowledgeCache.delete(oldest);
    }
}

// Periodic sweep — remove expired entries every 10 minutes
setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of knowledgeCache) {
        if (now - entry.ts > CACHE_TTL) knowledgeCache.delete(key);
    }
}, 10 * 60 * 1000).unref();

// ── Fetch with timeout ──
async function fetchWithTimeout(url, options = {}, timeout = TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        const res = await fetch(url, { ...options, signal: controller.signal });
        return res;
    } finally {
        clearTimeout(timer);
    }
}

// ══════════════════════════════════════════════════════════════
// PUBMED — NIH E-utilities (ESearch + EFetch)
// ══════════════════════════════════════════════════════════════

/**
 * Search PubMed for articles/guidelines matching a clinical query.
 *
 * @param {string} query - Clinical search query
 * @param {number} maxResults - Max results to return (default 5)
 * @returns {Array<{ source, title, content, url, citation, pmid }>}
 */
async function searchPubMed(query, maxResults = 5) {
    const cacheKey = `pubmed:${query}:${maxResults}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    try {
        // Step 1: ESearch — get PMIDs
        const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=${maxResults}&sort=relevance&retmode=json`;
        const searchRes = await fetchWithTimeout(searchUrl);
        if (!searchRes.ok) return [];

        const searchData = await searchRes.json();
        const pmids = searchData?.esearchresult?.idlist || [];
        if (pmids.length === 0) return [];

        // Step 2: EFetch — get article details
        const fetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${pmids.join(',')}&rettype=abstract&retmode=xml`;
        const fetchRes = await fetchWithTimeout(fetchUrl);
        if (!fetchRes.ok) return [];

        const xml = await fetchRes.text();

        // Parse XML manually (lightweight — no dependency needed)
        const articles = [];
        const articleBlocks = xml.split('<PubmedArticle>').slice(1);

        for (const block of articleBlocks) {
            const pmid = extractXml(block, 'PMID');
            const title = extractXml(block, 'ArticleTitle');
            const abstractText = extractAllXml(block, 'AbstractText');
            const journal = extractXml(block, 'Title'); // Journal title
            const year = extractXml(block, 'Year');
            const authorLast = extractXml(block, 'LastName');

            articles.push({
                source: 'PubMed',
                pmid,
                title: cleanHtml(title),
                content: cleanHtml(abstractText),
                url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
                citation: `${authorLast || 'Unknown'} et al. ${cleanHtml(journal)}. ${year || ''}. PMID: ${pmid}`,
            });
        }

        setCache(cacheKey, articles);
        return articles;
    } catch (err) {
        console.error('[MedKnowledge] PubMed search error:', err.message);
        return [];
    }
}

// ══════════════════════════════════════════════════════════════
// OPENFDA — Drug Labeling (Prescribing Information)
// ══════════════════════════════════════════════════════════════

/**
 * Get FDA-approved drug labeling data (indications, warnings, dosage).
 *
 * @param {string} drugName - Drug name (generic or brand)
 * @returns {Array<{ source, title, content, url, citation }>}
 */
async function getDrugLabel(drugName) {
    const cacheKey = `fda_label:${drugName.toLowerCase()}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    try {
        const url = `https://api.fda.gov/drug/label.json?search=openfda.generic_name:"${encodeURIComponent(drugName)}"+OR+openfda.brand_name:"${encodeURIComponent(drugName)}"&limit=1`;
        const res = await fetchWithTimeout(url);
        if (!res.ok) return [];

        const data = await res.json();
        const label = data.results?.[0];
        if (!label) return [];

        const genericName = label.openfda?.generic_name?.[0] || drugName;
        const brandName = label.openfda?.brand_name?.[0] || '';

        const sections = [];

        if (label.indications_and_usage) {
            sections.push(`**Indications:** ${truncate(label.indications_and_usage[0], 500)}`);
        }
        if (label.dosage_and_administration) {
            sections.push(`**Dosage:** ${truncate(label.dosage_and_administration[0], 500)}`);
        }
        if (label.warnings) {
            sections.push(`**Warnings:** ${truncate(label.warnings[0], 500)}`);
        }
        if (label.adverse_reactions) {
            sections.push(`**Adverse Reactions:** ${truncate(label.adverse_reactions[0], 500)}`);
        }
        if (label.contraindications) {
            sections.push(`**Contraindications:** ${truncate(label.contraindications[0], 500)}`);
        }
        if (label.drug_interactions) {
            sections.push(`**Drug Interactions:** ${truncate(label.drug_interactions[0], 500)}`);
        }

        const result = [{
            source: 'OpenFDA',
            title: `${genericName} (${brandName}) — FDA Drug Label`,
            content: sections.join('\n\n'),
            url: `https://www.accessdata.fda.gov/scripts/cder/daf/`,
            citation: `FDA Drug Label: ${genericName}. U.S. Food and Drug Administration.`,
        }];

        setCache(cacheKey, result);
        return result;
    } catch (err) {
        console.error('[MedKnowledge] OpenFDA label error:', err.message);
        return [];
    }
}

// ══════════════════════════════════════════════════════════════
// RXNORM — Drug Interaction Checking (NLM)
// ══════════════════════════════════════════════════════════════

/**
 * Look up drug interactions via the RxNorm REST API.
 *
 * @param {string} drugName - Drug name to check
 * @returns {Array<{ source, title, content, url, citation }>}
 */
async function getRxNormInteractions(drugName) {
    const cacheKey = `rxnorm:${drugName.toLowerCase()}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    try {
        // Step 1: Get RxCUI (concept unique identifier)
        const idUrl = `https://rxnav.nlm.nih.gov/REST/rxcui.json?name=${encodeURIComponent(drugName)}&search=1`;
        const idRes = await fetchWithTimeout(idUrl);
        if (!idRes.ok) return [];

        const idData = await idRes.json();
        const rxcui = idData?.idGroup?.rxnormId?.[0];
        if (!rxcui) return [];

        // Step 2: Get interactions for this RxCUI
        const intUrl = `https://rxnav.nlm.nih.gov/REST/interaction/interaction.json?rxcui=${rxcui}&sources=DrugBank`;
        const intRes = await fetchWithTimeout(intUrl);
        if (!intRes.ok) return [];

        const intData = await intRes.json();
        const groups = intData?.interactionTypeGroup || [];

        const interactions = [];
        for (const group of groups) {
            for (const type of (group.interactionType || [])) {
                for (const pair of (type.interactionPair || []).slice(0, 8)) {
                    interactions.push(pair.description || '');
                }
            }
        }

        if (interactions.length === 0) return [];

        const result = [{
            source: 'RxNorm',
            title: `${drugName} — Known Drug Interactions`,
            content: interactions.map((d, i) => `${i + 1}. ${d}`).join('\n'),
            url: `https://rxnav.nlm.nih.gov/REST/interaction/interaction.json?rxcui=${rxcui}`,
            citation: `RxNorm Interaction Data. National Library of Medicine. RxCUI: ${rxcui}`,
        }];

        setCache(cacheKey, result);
        return result;
    } catch (err) {
        console.error('[MedKnowledge] RxNorm error:', err.message);
        return [];
    }
}

// ══════════════════════════════════════════════════════════════
// CLINICALTRIALS.GOV — Active Clinical Trials
// ══════════════════════════════════════════════════════════════

/**
 * Search for active clinical trials related to a condition or drug.
 *
 * @param {string} query - Condition or drug name
 * @param {number} maxResults - Max results (default 3)
 * @returns {Array<{ source, title, content, url, citation }>}
 */
async function searchClinicalTrials(query, maxResults = 3) {
    const cacheKey = `trials:${query}:${maxResults}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    try {
        const url = `https://clinicaltrials.gov/api/v2/studies?query.term=${encodeURIComponent(query)}&filter.overallStatus=RECRUITING&pageSize=${maxResults}&format=json`;
        const res = await fetchWithTimeout(url);
        if (!res.ok) return [];

        const data = await res.json();
        const studies = data?.studies || [];

        const results = studies.map(study => {
            const proto = study.protocolSection || {};
            const id = proto.identificationModule || {};
            const status = proto.statusModule || {};
            const desc = proto.descriptionModule || {};

            return {
                source: 'ClinicalTrials.gov',
                title: id.officialTitle || id.briefTitle || 'Untitled Study',
                content: truncate(desc.briefSummary || '', 600),
                url: `https://clinicaltrials.gov/study/${id.nctId}`,
                citation: `${id.nctId}. ClinicalTrials.gov. Status: ${status.overallStatus || 'Unknown'}`,
            };
        });

        setCache(cacheKey, results);
        return results;
    } catch (err) {
        console.error('[MedKnowledge] ClinicalTrials error:', err.message);
        return [];
    }
}

// ══════════════════════════════════════════════════════════════
// EUROPE PMC — Broader Research Papers
// ══════════════════════════════════════════════════════════════

/**
 * Search Europe PMC for research papers (covers PubMed + PMC + preprints + patents).
 * Provides broader coverage than PubMed alone, including European research.
 *
 * @param {string} query - Clinical search query
 * @param {number} maxResults - Max results to return (default 4)
 * @returns {Array<{ source, title, content, url, citation }>}
 */
async function searchEuropePMC(query, maxResults = 4) {
    const cacheKey = `europepmc:${query}:${maxResults}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    try {
        const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(query)}&resultType=core&pageSize=${maxResults}&format=json&sort=RELEVANCE`;
        const res = await fetchWithTimeout(url);
        if (!res.ok) return [];

        const data = await res.json();
        const results = data?.resultList?.result || [];

        const articles = results.map(r => ({
            source: 'Europe PMC',
            title: cleanHtml(r.title || 'Untitled'),
            content: truncate(cleanHtml(r.abstractText || ''), 600),
            url: r.doi ? `https://doi.org/${r.doi}` : `https://europepmc.org/article/${r.source}/${r.id}`,
            citation: `${r.authorString || 'Unknown'}. ${r.journalTitle || ''}. ${r.pubYear || ''}. ${r.doi ? 'DOI: ' + r.doi : (r.pmid ? 'PMID: ' + r.pmid : '')}`,
            pmid: r.pmid || null,
        }));

        setCache(cacheKey, articles);
        return articles;
    } catch (err) {
        console.error('[MedKnowledge] Europe PMC error:', err.message);
        return [];
    }
}

// ══════════════════════════════════════════════════════════════
// MEDLINEPLUS — NLM Health Topic Summaries
// ══════════════════════════════════════════════════════════════

/**
 * Search MedlinePlus for health topic summaries. Provides authoritative
 * patient-friendly and clinician-useful overviews from the National Library of Medicine.
 *
 * @param {string} query - Health topic or condition
 * @param {number} maxResults - Max results (default 3)
 * @returns {Array<{ source, title, content, url, citation }>}
 */
async function searchMedlinePlus(query, maxResults = 3) {
    const cacheKey = `medlineplus:${query}:${maxResults}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    try {
        const url = `https://wsearch.nlm.nih.gov/ws/query?db=healthTopics&term=${encodeURIComponent(query)}&retmax=${maxResults}`;
        const res = await fetchWithTimeout(url);
        if (!res.ok) return [];

        const xml = await res.text();
        const documents = xml.split('<document').slice(1);

        const results = documents.map(doc => {
            const title = extractXmlAttr(doc, 'content', 'name="title"');
            const snippet = extractXmlAttr(doc, 'content', 'name="FullSummary"');
            const docUrl = extractXmlAttr(doc, 'content', 'name="altTitle"') || '';
            // Extract URL from the document tag
            const urlMatch = doc.match(/url="([^"]+)"/);
            const topicUrl = urlMatch ? urlMatch[1] : 'https://medlineplus.gov/';

            return {
                source: 'MedlinePlus',
                title: cleanHtml(title || 'Health Topic'),
                content: truncate(cleanHtml(snippet || ''), 600),
                url: topicUrl,
                citation: `MedlinePlus Health Topic: ${cleanHtml(title)}. National Library of Medicine.`,
            };
        }).filter(r => r.content.length > 20);

        setCache(cacheKey, results);
        return results;
    } catch (err) {
        console.error('[MedKnowledge] MedlinePlus error:', err.message);
        return [];
    }
}

// ══════════════════════════════════════════════════════════════
// NCBI BOOKSHELF — StatPearls & Medical Textbooks
// ══════════════════════════════════════════════════════════════

/**
 * Search NCBI Bookshelf for free medical reference content, including StatPearls
 * (continuously updated peer-reviewed medical resource).
 *
 * @param {string} query - Medical topic
 * @param {number} maxResults - Max results (default 3)
 * @returns {Array<{ source, title, content, url, citation }>}
 */
async function searchBookshelf(query, maxResults = 3) {
    const cacheKey = `bookshelf:${query}:${maxResults}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    try {
        // Search NCBI Bookshelf via E-utilities
        const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=books&term=${encodeURIComponent(query)}&retmax=${maxResults}&retmode=json`;
        const searchRes = await fetchWithTimeout(searchUrl);
        if (!searchRes.ok) return [];

        const searchData = await searchRes.json();
        const ids = searchData?.esearchresult?.idlist || [];
        if (ids.length === 0) return [];

        // Fetch summaries
        const fetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=books&id=${ids.join(',')}&retmode=json`;
        const fetchRes = await fetchWithTimeout(fetchUrl);
        if (!fetchRes.ok) return [];

        const fetchData = await fetchRes.json();
        const bookResults = fetchData?.result || {};

        const results = ids.map(id => {
            const item = bookResults[id];
            if (!item) return null;

            const title = item.title || 'Medical Reference';
            const bookTitle = item.booktitle || '';
            const authors = item.authors?.map(a => a.name).join(', ') || 'Unknown';
            const rid = item.rid || id;

            return {
                source: 'NCBI Bookshelf',
                title: cleanHtml(title),
                content: `${cleanHtml(bookTitle)}. ${authors}. Available from NCBI Bookshelf.`,
                url: `https://www.ncbi.nlm.nih.gov/books/${rid}/`,
                citation: `${authors}. ${cleanHtml(title)}. In: ${cleanHtml(bookTitle)}. NCBI Bookshelf ID: ${rid}`,
            };
        }).filter(Boolean);

        setCache(cacheKey, results);
        return results;
    } catch (err) {
        console.error('[MedKnowledge] Bookshelf error:', err.message);
        return [];
    }
}

// ══════════════════════════════════════════════════════════════
// DAILYMED — NLM Structured Drug Labels (SPL)
// ══════════════════════════════════════════════════════════════

/**
 * Search DailyMed for structured drug label data from NLM.
 * More detailed than OpenFDA — includes structured SPL sections,
 * pill images, and packaging info.
 *
 * @param {string} drugName - Drug name (generic or brand)
 * @returns {Array<{ source, title, content, url, citation }>}
 */
async function searchDailyMed(drugName) {
    const cacheKey = `dailymed:${drugName.toLowerCase()}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    try {
        // Search for the drug
        const searchUrl = `https://dailymed.nlm.nih.gov/dailymed/services/v2/spls.json?drug_name=${encodeURIComponent(drugName)}&page=1&pagesize=1`;
        const searchRes = await fetchWithTimeout(searchUrl);
        if (!searchRes.ok) return [];

        const searchData = await searchRes.json();
        const spl = searchData?.data?.[0];
        if (!spl) return [];

        const setId = spl.setid;
        const splTitle = spl.title || drugName;

        // Fetch full label sections
        const detailUrl = `https://dailymed.nlm.nih.gov/dailymed/services/v2/spls/${setId}.json`;
        const detailRes = await fetchWithTimeout(detailUrl);

        let sections = [];
        if (detailRes.ok) {
            const detail = await detailRes.json();
            const metadata = detail?.data || {};

            // Build content from available metadata
            if (metadata.published_date) sections.push(`**Published:** ${metadata.published_date}`);
            if (metadata.active_ingredients) {
                const ingredients = metadata.active_ingredients.map(
                    ai => `${ai.name} (${ai.strength})`
                ).join(', ');
                sections.push(`**Active Ingredients:** ${ingredients}`);
            }
            if (metadata.dosage_form) sections.push(`**Dosage Form:** ${metadata.dosage_form}`);
            if (metadata.route) sections.push(`**Route:** ${metadata.route}`);
            if (metadata.product_type) sections.push(`**Product Type:** ${metadata.product_type}`);
        }

        const result = [{
            source: 'DailyMed',
            title: cleanHtml(splTitle),
            content: sections.length > 0
                ? sections.join('\n')
                : `Structured product label for ${drugName}. See DailyMed for full prescribing information.`,
            url: `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${setId}`,
            citation: `DailyMed Drug Label: ${cleanHtml(splTitle)}. National Library of Medicine. SetID: ${setId}`,
        }];

        setCache(cacheKey, result);
        return result;
    } catch (err) {
        console.error('[MedKnowledge] DailyMed error:', err.message);
        return [];
    }
}

// ══════════════════════════════════════════════════════════════
// OPENAL EX — High-Impact Scholarly Papers
// ══════════════════════════════════════════════════════════════

/**
 * Search OpenAlex for the most-cited, highest-impact research papers.
 * Unlike PubMed which sorts by relevance, OpenAlex can sort by citation count
 * to surface landmark studies and seminal papers.
 *
 * @param {string} query - Clinical search query
 * @param {number} maxResults - Max results (default 3)
 * @returns {Array<{ source, title, content, url, citation }>}
 */
async function searchOpenAlex(query, maxResults = 3) {
    const cacheKey = `openalex:${query}:${maxResults}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    try {
        const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&filter=type:article,is_oa:true&sort=cited_by_count:desc&per_page=${maxResults}&mailto=tebrazi@app.local`;
        const res = await fetchWithTimeout(url);
        if (!res.ok) return [];

        const data = await res.json();
        const works = data?.results || [];

        const articles = works.map(w => {
            const authors = w.authorships?.slice(0, 3).map(a => a.author?.display_name).filter(Boolean).join(', ') || 'Unknown';
            const year = w.publication_year || '';
            const journal = w.primary_location?.source?.display_name || '';
            const citations = w.cited_by_count || 0;
            const doi = w.doi?.replace('https://doi.org/', '') || '';

            return {
                source: 'OpenAlex',
                title: cleanHtml(w.title || 'Untitled'),
                content: truncate(cleanHtml(
                    w.abstract_inverted_index
                        ? reconstructAbstract(w.abstract_inverted_index)
                        : `Cited by ${citations} papers. ${journal}. ${year}.`
                ), 600),
                url: w.doi || w.id || '',
                citation: `${authors}. ${journal}. ${year}. Cited by: ${citations}. ${doi ? 'DOI: ' + doi : ''}`,
                pmid: w.ids?.pmid?.replace('https://pubmed.ncbi.nlm.nih.gov/', '') || null,
            };
        });

        setCache(cacheKey, articles);
        return articles;
    } catch (err) {
        console.error('[MedKnowledge] OpenAlex error:', err.message);
        return [];
    }
}

/**
 * Reconstruct abstract from OpenAlex's inverted index format.
 * OpenAlex stores abstracts as { word: [position1, position2, ...] }
 */
function reconstructAbstract(invertedIndex) {
    if (!invertedIndex || typeof invertedIndex !== 'object') return '';
    const words = [];
    for (const [word, positions] of Object.entries(invertedIndex)) {
        for (const pos of positions) {
            words[pos] = word;
        }
    }
    return words.filter(Boolean).join(' ');
}

// ══════════════════════════════════════════════════════════════
// CDC — Content Services API (Health Topics & Guidelines)
// ══════════════════════════════════════════════════════════════

/**
 * Search CDC Content Services API for health topics, clinical guidelines,
 * immunization schedules, and public health recommendations.
 *
 * @param {string} query - Health topic or clinical question
 * @param {number} maxResults - Max results (default 3)
 * @returns {Array<{ source, title, content, url, citation }>}
 */
async function searchCDC(query, maxResults = 3) {
    const cacheKey = `cdc:${query}:${maxResults}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    try {
        const url = `https://tools.cdc.gov/api/v2/resources/media?q=${encodeURIComponent(query)}&max=${maxResults}&fmt=json`;
        const res = await fetchWithTimeout(url);
        if (!res.ok) return [];

        const data = await res.json();
        const items = data?.results || [];

        const results = items.map(item => {
            const title = cleanHtml(item.name || item.title || 'CDC Health Topic');
            const description = cleanHtml(item.description || '');
            const sourceUrl = item.sourceUrl || item.persistentUrl || 'https://www.cdc.gov/';
            const datePublished = item.datePublished || item.dateModified || '';

            return {
                source: 'CDC',
                title,
                content: truncate(description, 600),
                url: sourceUrl,
                citation: `CDC: ${title}. Centers for Disease Control and Prevention. ${datePublished ? datePublished.substring(0, 10) : ''}`,
            };
        }).filter(r => r.content.length > 20);

        setCache(cacheKey, results);
        return results;
    } catch (err) {
        console.error('[MedKnowledge] CDC error:', err.message);
        return [];
    }
}

// ══════════════════════════════════════════════════════════════
// GUIDELINE ORG SEARCH — AHA, ACC, NICE, WHO, ESC, etc.
// ══════════════════════════════════════════════════════════════

/**
 * Search PubMed specifically for guidelines authored by major clinical
 * organizations: AHA, ACC, NICE, WHO, ESC, ACOG, ADA, IDSA, ASCO, NCCN.
 *
 * These organizations don't have their own public APIs, but their guidelines
 * are published in peer-reviewed journals indexed by PubMed.
 *
 * @param {string} question - The clinical question
 * @param {number} maxResults - Max results (default 4)
 * @returns {Array<{ source, title, content, url, citation, pmid }>}
 */
async function searchGuidelineOrgs(question, maxResults = 4) {
    const cacheKey = `guideline_orgs:${question}:${maxResults}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    try {
        // Build a PubMed query targeting major guideline organizations
        const orgFilter = [
            '"American Heart Association"[Corporate Author]',
            '"American College of Cardiology"[Corporate Author]',
            '"National Institute for Health and Care Excellence"[Corporate Author]',
            '"World Health Organization"[Corporate Author]',
            '"European Society of Cardiology"[Corporate Author]',
            '"American College of Obstetricians and Gynecologists"[Corporate Author]',
            '"American Diabetes Association"[Corporate Author]',
            '"Infectious Diseases Society of America"[Corporate Author]',
            '"American Society of Clinical Oncology"[Corporate Author]',
            '"American Academy of Pediatrics"[Corporate Author]',
            '"Centers for Disease Control and Prevention"[Corporate Author]',
            '"U.S. Preventive Services Task Force"[Corporate Author]',
        ].join(' OR ');

        const pubmedQuery = `(${question}) AND (${orgFilter})`;

        const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(pubmedQuery)}&retmax=${maxResults}&sort=relevance&retmode=json`;
        const searchRes = await fetchWithTimeout(searchUrl);
        if (!searchRes.ok) return [];

        const searchData = await searchRes.json();
        const pmids = searchData?.esearchresult?.idlist || [];
        if (pmids.length === 0) return [];

        const fetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${pmids.join(',')}&rettype=abstract&retmode=xml`;
        const fetchRes = await fetchWithTimeout(fetchUrl, {}, 10000);
        if (!fetchRes.ok) return [];

        const xml = await fetchRes.text();
        const articles = [];
        const articleBlocks = xml.split('<PubmedArticle>').slice(1);

        for (const block of articleBlocks) {
            const pmid = extractXml(block, 'PMID');
            const title = extractXml(block, 'ArticleTitle');
            const abstractText = extractAllXml(block, 'AbstractText');
            const journal = extractXml(block, 'Title');
            const year = extractXml(block, 'Year');
            const authorLast = extractXml(block, 'LastName');

            // Try to identify the guideline org from the corporate author
            const corpAuthorMatch = block.match(/<CollectiveName>([^<]+)<\/CollectiveName>/i);
            const corpAuthor = corpAuthorMatch ? corpAuthorMatch[1] : '';

            let orgLabel = 'Guideline Org';
            if (/heart association/i.test(corpAuthor)) orgLabel = 'AHA';
            else if (/college of cardiology/i.test(corpAuthor)) orgLabel = 'ACC';
            else if (/health and care excellence|nice/i.test(corpAuthor)) orgLabel = 'NICE';
            else if (/world health/i.test(corpAuthor)) orgLabel = 'WHO';
            else if (/european.*cardiology/i.test(corpAuthor)) orgLabel = 'ESC';
            else if (/obstetricians|acog/i.test(corpAuthor)) orgLabel = 'ACOG';
            else if (/diabetes association/i.test(corpAuthor)) orgLabel = 'ADA';
            else if (/infectious diseases/i.test(corpAuthor)) orgLabel = 'IDSA';
            else if (/clinical oncology/i.test(corpAuthor)) orgLabel = 'ASCO';
            else if (/pediatrics/i.test(corpAuthor)) orgLabel = 'AAP';
            else if (/centers for disease|cdc/i.test(corpAuthor)) orgLabel = 'CDC';
            else if (/preventive services/i.test(corpAuthor)) orgLabel = 'USPSTF';

            articles.push({
                source: `${orgLabel} Guideline`,
                pmid,
                title: cleanHtml(title),
                content: truncate(cleanHtml(abstractText), 600),
                url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
                citation: `${corpAuthor || authorLast || 'Unknown'} et al. ${cleanHtml(journal)}. ${year || ''}. PMID: ${pmid}`,
            });
        }

        setCache(cacheKey, articles);
        return articles;
    } catch (err) {
        console.error('[MedKnowledge] Guideline Org search error:', err.message);
        return [];
    }
}

// ══════════════════════════════════════════════════════════════
// SMART QUERY ROUTER
// ══════════════════════════════════════════════════════════════

/**
 * Intelligently routes a clinical question to the right data sources.
 *
 * @param {string} question - The clinical question
 * @returns {{ pubmed, fda, rxnorm, trials, europepmc, medlineplus, bookshelf, dailymed, openalex }}
 */
async function gatherEvidence(question) {
    const q = question.toLowerCase();

    // Determine which sources to query based on question content
    const isDrugRelated = /drug|medication|dose|dosage|dosing|prescri|side effect|adverse|interaction|contraindic|warning|pharma|tablet|capsule|injection|infusion|oral|topical|inhale|suppository/i.test(q)
        || extractDrugNames(q).length > 0;
    const isGuidelineRelated = /guideline|recommend|protocol|screening|prevention|management|treatment|therapy|standard of care|first.?line|second.?line|step.?therapy|algorithm|ada |aha |acc |nice |who |esc |acog |uspstf|dsm|icd|aap |idsa |asco |nccn /i.test(q);
    const isTrialRelated = /trial|study|research|experimental|recruiting|clinical trial|phase [1-4]|rct|randomized|randomised/i.test(q);
    const isConditionRelated = /disease|disorder|syndrome|condition|diagnosis|diagnos|symptom|sign|pathol|prognosis|epidemiol|etiology|complication|criteria|classif|staging|grading/i.test(q)
        || /diabetes|hypertension|asthma|cancer|heart failure|copd|stroke|obesity|depression|anxiety|bipolar|schizo|epilepsy|migraine|cirrhosis|hepatitis|pneumonia|sepsis|anemia|thyroid|lupus|rheumatoid|gout|osteoporosis|parkinsons|alzheimer|dementia|ckd|aki|dvt|pe |afib|cad|mi |aml|all|cll|cml|nsclc|sclc|melanoma|lymphoma|myeloma/i.test(q);

    // ── Robust drug name extraction ──
    const drugNames = extractDrugNames(q);
    const primaryDrug = drugNames[0] || null;
    const secondaryDrug = drugNames[1] || null;

    // For guideline queries, run TWO PubMed searches: filtered + plain
    const pubmedPromises = isGuidelineRelated
        ? [
            searchPubMed(`${question} AND ("Practice Guideline"[Publication Type] OR "Guideline"[Publication Type] OR "Review"[Publication Type])`, 3),
            searchPubMed(question, 3),
        ]
        : [searchPubMed(question, 5)];

    // Run all queries in parallel
    const [pubmedResults, fda, fda2, rxnorm, rxnorm2, trials, europepmc, medlineplus, bookshelf, dailymed, dailymed2, openalex, cdc, guidelineOrgs] = await Promise.all([
        // PubMed — merge dual searches for guidelines
        Promise.all(pubmedPromises).then(results => {
            const merged = results.flat();
            const seen = new Set();
            return merged.filter(r => {
                const key = r.pmid || r.title;
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            }).slice(0, 5);
        }),
        // OpenFDA — primary drug
        isDrugRelated && primaryDrug ? getDrugLabel(primaryDrug) : Promise.resolve([]),
        // OpenFDA — secondary drug (for comparisons)
        isDrugRelated && secondaryDrug ? getDrugLabel(secondaryDrug) : Promise.resolve([]),
        // RxNorm — primary drug
        isDrugRelated && primaryDrug ? getRxNormInteractions(primaryDrug) : Promise.resolve([]),
        // RxNorm — secondary drug
        isDrugRelated && secondaryDrug ? getRxNormInteractions(secondaryDrug) : Promise.resolve([]),
        // ClinicalTrials.gov — trial-related only
        isTrialRelated ? searchClinicalTrials(question, 3) : Promise.resolve([]),
        // Europe PMC — always query for broader coverage
        searchEuropePMC(question, 4),
        // MedlinePlus — condition/disease/general queries
        isConditionRelated || isGuidelineRelated ? searchMedlinePlus(question, 3) : Promise.resolve([]),
        // NCBI Bookshelf — guideline/treatment/pathophysiology queries
        isGuidelineRelated || isConditionRelated ? searchBookshelf(question, 3) : Promise.resolve([]),
        // DailyMed — primary drug
        isDrugRelated && primaryDrug ? searchDailyMed(primaryDrug) : Promise.resolve([]),
        // DailyMed — secondary drug
        isDrugRelated && secondaryDrug ? searchDailyMed(secondaryDrug) : Promise.resolve([]),
        // OpenAlex — always query for high-impact landmark papers
        searchOpenAlex(question, 3),
        // CDC — health topics, immunization, public health (condition/guideline queries)
        isConditionRelated || isGuidelineRelated ? searchCDC(question, 3) : Promise.resolve([]),
        // Guideline Org Search — AHA, ACC, NICE, WHO, ESC, etc. (guideline queries)
        isGuidelineRelated ? searchGuidelineOrgs(question, 4) : Promise.resolve([]),
    ]);

    return {
        pubmed: pubmedResults,
        fda: [...fda, ...fda2],
        rxnorm: [...rxnorm, ...rxnorm2],
        trials,
        europepmc,
        medlineplus,
        bookshelf,
        dailymed: [...dailymed, ...dailymed2],
        openalex,
        cdc,
        guidelineOrgs,
    };
}

/**
 * Extract drug names from a clinical question.
 * Uses: regex patterns, 200+ generic drugs, 80+ brand names, drug class keywords.
 * Returns: [primaryDrug, secondaryDrug?] — up to 2 drugs for comparison queries.
 */
function extractDrugNames(text) {
    const q = text.toLowerCase();
    const found = [];

    // ── Common generic drug names (200+) ──
    const genericDrugs = [
        // Cardiovascular
        'metoprolol','atenolol','propranolol','carvedilol','bisoprolol','nebivolol',
        'amlodipine','nifedipine','diltiazem','verapamil',
        'lisinopril','enalapril','ramipril','captopril','perindopril','benazepril',
        'losartan','valsartan','irbesartan','telmisartan','candesartan','olmesartan','azilsartan',
        'sacubitril','entresto',
        'hydrochlorothiazide','chlorthalidone','indapamide',
        'furosemide','bumetanide','torsemide',
        'spironolactone','eplerenone','finerenone',
        'digoxin','amiodarone','flecainide','sotalol','dronedarone','dofetilide',
        'hydralazine','minoxidil','nitroprusside',
        'nitroglycerin','isosorbide',
        // Anticoagulants / Antiplatelets
        'warfarin','heparin','enoxaparin','dalteparin','fondaparinux',
        'rivaroxaban','apixaban','edoxaban','dabigatran',
        'aspirin','clopidogrel','ticagrelor','prasugrel','dipyridamole','cilostazol',
        // Lipid-lowering
        'atorvastatin','rosuvastatin','simvastatin','pravastatin','lovastatin','fluvastatin','pitavastatin',
        'ezetimibe','evolocumab','alirocumab','inclisiran',
        'fenofibrate','gemfibrozil','icosapent',
        // Diabetes
        'metformin','glipizide','glyburide','glimepiride','glibenclamide',
        'sitagliptin','saxagliptin','linagliptin','alogliptin','vildagliptin',
        'empagliflozin','dapagliflozin','canagliflozin','ertugliflozin',
        'liraglutide','semaglutide','dulaglutide','exenatide','tirzepatide',
        'insulin','insulin glargine','insulin detemir','insulin aspart','insulin lispro','insulin degludec',
        'pioglitazone','rosiglitazone','acarbose','miglitol',
        // Respiratory
        'albuterol','salbutamol','ipratropium','tiotropium','umeclidinium',
        'fluticasone','budesonide','beclomethasone','mometasone','ciclesonide',
        'montelukast','zafirlukast','theophylline','roflumilast',
        'formoterol','salmeterol','vilanterol','indacaterol','olodaterol',
        'omalizumab','mepolizumab','benralizumab','dupilumab','tezepelumab',
        // GI
        'omeprazole','pantoprazole','esomeprazole','lansoprazole','rabeprazole','dexlansoprazole',
        'ranitidine','famotidine','cimetidine',
        'metoclopramide','ondansetron','prochlorperazine','promethazine',
        'mesalamine','sulfasalazine','infliximab','adalimumab','vedolizumab','ustekinumab',
        'lactulose','polyethylene glycol','linaclotide','lubiprostone',
        // Antibiotics
        'amoxicillin','amoxicillin-clavulanate','ampicillin','penicillin',
        'azithromycin','clarithromycin','erythromycin',
        'ciprofloxacin','levofloxacin','moxifloxacin',
        'doxycycline','tetracycline','minocycline',
        'ceftriaxone','cefazolin','cephalexin','cefepime','ceftazidime','cefdinir','cefuroxime',
        'trimethoprim','sulfamethoxazole',
        'metronidazole','clindamycin','vancomycin','linezolid','daptomycin',
        'nitrofurantoin','fosfomycin',
        'piperacillin','tazobactam','meropenem','imipenem','ertapenem',
        'gentamicin','tobramycin','amikacin',
        // Antifungals
        'fluconazole','itraconazole','voriconazole','posaconazole',
        'amphotericin','caspofungin','micafungin','anidulafungin','terbinafine',
        // Antivirals
        'acyclovir','valacyclovir','oseltamivir','remdesivir','molnupiravir','nirmatrelvir','ritonavir',
        // Pain / Anti-inflammatory
        'ibuprofen','naproxen','diclofenac','celecoxib','meloxicam','indomethacin','ketorolac',
        'acetaminophen','paracetamol',
        'tramadol','morphine','oxycodone','hydrocodone','fentanyl','methadone','buprenorphine','naloxone','naltrexone',
        'gabapentin','pregabalin','carbamazepine','oxcarbazepine',
        'colchicine','allopurinol','febuxostat','probenecid',
        // Psychiatric
        'sertraline','fluoxetine','paroxetine','citalopram','escitalopram','fluvoxamine',
        'venlafaxine','desvenlafaxine','duloxetine','milnacipran','levomilnacipran',
        'bupropion','mirtazapine','trazodone','nefazodone','vilazodone','vortioxetine',
        'amitriptyline','nortriptyline','imipramine','desipramine','clomipramine','doxepin',
        'lithium','valproate','valproic acid','divalproex','lamotrigine','topiramate',
        'aripiprazole','quetiapine','olanzapine','risperidone','paliperidone','ziprasidone','lurasidone','clozapine','cariprazine','brexpiprazole',
        'alprazolam','lorazepam','clonazepam','diazepam','midazolam',
        'zolpidem','eszopiclone','suvorexant','lemborexant',
        'methylphenidate','amphetamine','lisdexamfetamine','atomoxetine','guanfacine','clonidine',
        'naltrexone','acamprosate','disulfiram','varenicline',
        // Endocrine
        'levothyroxine','methimazole','propylthiouracil',
        'prednisone','prednisolone','methylprednisolone','dexamethasone','hydrocortisone','fludrocortisone',
        'testosterone','estradiol','progesterone','medroxyprogesterone','norethindrone','letrozole','anastrozole','tamoxifen',
        'alendronate','risedronate','zoledronic acid','denosumab','teriparatide','raloxifene',
        // Neurology
        'levodopa','carbidopa','pramipexole','ropinirole','selegiline','rasagiline','entacapone',
        'donepezil','rivastigmine','galantamine','memantine',
        'sumatriptan','rizatriptan','zolmitriptan','eletriptan','fremanezumab','erenumab','galcanezumab',
        'phenytoin','levetiracetam',
        // Oncology (common)
        'tamoxifen','letrozole','anastrozole','exemestane',
        'imatinib','erlotinib','osimertinib','pembrolizumab','nivolumab','ipilimumab','trastuzumab','rituximab','bevacizumab',
        'methotrexate','cyclophosphamide','cisplatin','carboplatin','doxorubicin','paclitaxel','docetaxel',
        // Immunology / Rheumatology
        'hydroxychloroquine','sulfasalazine','leflunomide','tofacitinib','baricitinib','upadacitinib',
        'adalimumab','etanercept','infliximab','golimumab','certolizumab','tocilizumab','abatacept','secukinumab','ixekizumab',
        'azathioprine','mycophenolate','cyclosporine','tacrolimus','sirolimus',
        // Misc
        'sildenafil','tadalafil','finasteride','dutasteride','tamsulosin','alfuzosin',
        'desmopressin','vasopressin','octreotide',
        'epinephrine','norepinephrine','dobutamine','dopamine','milrinone','phenylephrine',
    ];

    // ── Brand name → generic mapping ──
    const brandToGeneric = {
        'ozempic': 'semaglutide', 'wegovy': 'semaglutide', 'rybelsus': 'semaglutide',
        'mounjaro': 'tirzepatide', 'zepbound': 'tirzepatide',
        'trulicity': 'dulaglutide', 'victoza': 'liraglutide', 'saxenda': 'liraglutide',
        'jardiance': 'empagliflozin', 'farxiga': 'dapagliflozin', 'invokana': 'canagliflozin',
        'januvia': 'sitagliptin', 'tradjenta': 'linagliptin', 'onglyza': 'saxagliptin',
        'glucophage': 'metformin',
        'lipitor': 'atorvastatin', 'crestor': 'rosuvastatin', 'zocor': 'simvastatin',
        'eliquis': 'apixaban', 'xarelto': 'rivaroxaban', 'pradaxa': 'dabigatran',
        'plavix': 'clopidogrel', 'brilinta': 'ticagrelor', 'effient': 'prasugrel',
        'coumadin': 'warfarin', 'lovenox': 'enoxaparin',
        'norvasc': 'amlodipine', 'lopressor': 'metoprolol', 'toprol': 'metoprolol',
        'diovan': 'valsartan', 'cozaar': 'losartan', 'avapro': 'irbesartan', 'micardis': 'telmisartan',
        'zestril': 'lisinopril', 'prinivil': 'lisinopril', 'altace': 'ramipril',
        'lasix': 'furosemide', 'aldactone': 'spironolactone',
        'nexium': 'esomeprazole', 'prilosec': 'omeprazole', 'protonix': 'pantoprazole', 'prevacid': 'lansoprazole',
        'synthroid': 'levothyroxine', 'levoxyl': 'levothyroxine',
        'zoloft': 'sertraline', 'prozac': 'fluoxetine', 'lexapro': 'escitalopram', 'celexa': 'citalopram',
        'effexor': 'venlafaxine', 'cymbalta': 'duloxetine', 'pristiq': 'desvenlafaxine',
        'wellbutrin': 'bupropion', 'remeron': 'mirtazapine', 'desyrel': 'trazodone',
        'xanax': 'alprazolam', 'ativan': 'lorazepam', 'klonopin': 'clonazepam', 'valium': 'diazepam',
        'ambien': 'zolpidem', 'lunesta': 'eszopiclone',
        'seroquel': 'quetiapine', 'zyprexa': 'olanzapine', 'risperdal': 'risperidone', 'abilify': 'aripiprazole',
        'depakote': 'divalproex', 'lamictal': 'lamotrigine', 'topamax': 'topiramate',
        'adderall': 'amphetamine', 'ritalin': 'methylphenidate', 'concerta': 'methylphenidate', 'vyvanse': 'lisdexamfetamine', 'strattera': 'atomoxetine',
        'lyrica': 'pregabalin', 'neurontin': 'gabapentin',
        'advil': 'ibuprofen', 'motrin': 'ibuprofen', 'aleve': 'naproxen', 'tylenol': 'acetaminophen',
        'celebrex': 'celecoxib', 'voltaren': 'diclofenac',
        'humira': 'adalimumab', 'enbrel': 'etanercept', 'remicade': 'infliximab', 'stelara': 'ustekinumab',
        'keytruda': 'pembrolizumab', 'opdivo': 'nivolumab', 'herceptin': 'trastuzumab', 'rituxan': 'rituximab', 'avastin': 'bevacizumab',
        'viagra': 'sildenafil', 'cialis': 'tadalafil',
        'augmentin': 'amoxicillin-clavulanate', 'zithromax': 'azithromycin', 'zpack': 'azithromycin',
        'cipro': 'ciprofloxacin', 'levaquin': 'levofloxacin',
        'diflucan': 'fluconazole', 'flagyl': 'metronidazole',
        'flomax': 'tamsulosin', 'proscar': 'finasteride', 'propecia': 'finasteride',
        'singulair': 'montelukast', 'advair': 'fluticasone', 'symbicort': 'budesonide',
        'paxlovid': 'nirmatrelvir', 'tamiflu': 'oseltamivir',
        'lantus': 'insulin glargine', 'humalog': 'insulin lispro', 'novolog': 'insulin aspart', 'tresiba': 'insulin degludec',
        'prolia': 'denosumab', 'fosamax': 'alendronate',
        'entresto': 'sacubitril',
    };

    // ── Drug class keywords → representative drug for FDA lookup ──
    const classToRepresentative = {
        'glp-1': 'semaglutide', 'glp1': 'semaglutide', 'glp-1 ra': 'semaglutide', 'glp-1 agonist': 'semaglutide', 'glp-1 receptor agonist': 'semaglutide', 'incretin': 'semaglutide',
        'sglt2': 'empagliflozin', 'sglt2i': 'empagliflozin', 'sglt2 inhibitor': 'empagliflozin', 'gliflozin': 'empagliflozin',
        'dpp-4': 'sitagliptin', 'dpp4': 'sitagliptin', 'dpp-4 inhibitor': 'sitagliptin', 'gliptin': 'sitagliptin',
        'ace inhibitor': 'lisinopril', 'acei': 'lisinopril', 'ace-i': 'lisinopril',
        'arb': 'losartan', 'angiotensin receptor blocker': 'losartan',
        'beta blocker': 'metoprolol', 'beta-blocker': 'metoprolol', 'bb': 'metoprolol',
        'ccb': 'amlodipine', 'calcium channel blocker': 'amlodipine',
        'statin': 'atorvastatin', 'hmg-coa': 'atorvastatin',
        'ssri': 'sertraline', 'snri': 'venlafaxine', 'tca': 'amitriptyline', 'tricyclic': 'amitriptyline',
        'maoi': 'phenelzine', 'mao inhibitor': 'phenelzine',
        'benzodiazepine': 'lorazepam', 'benzo': 'lorazepam',
        'opioid': 'morphine', 'opiate': 'morphine', 'narcotic': 'morphine',
        'nsaid': 'ibuprofen', 'nsaids': 'ibuprofen',
        'anticoagulant': 'warfarin', 'blood thinner': 'warfarin', 'doac': 'apixaban', 'noac': 'apixaban',
        'antiplatelet': 'clopidogrel',
        'ppi': 'omeprazole', 'proton pump inhibitor': 'omeprazole',
        'thiazide': 'hydrochlorothiazide', 'loop diuretic': 'furosemide', 'diuretic': 'furosemide',
        'antipsychotic': 'quetiapine', 'neuroleptic': 'quetiapine',
        'mood stabilizer': 'lithium', 'mood stabiliser': 'lithium',
        'biologic': 'adalimumab', 'tnf inhibitor': 'adalimumab', 'anti-tnf': 'adalimumab',
        'jak inhibitor': 'tofacitinib', 'jaki': 'tofacitinib',
        'pcsk9': 'evolocumab', 'pcsk9 inhibitor': 'evolocumab',
        'checkpoint inhibitor': 'pembrolizumab', 'immunotherapy': 'pembrolizumab',
    };

    // 1. Check brand names first (exact match)
    for (const [brand, generic] of Object.entries(brandToGeneric)) {
        if (q.includes(brand) && !found.includes(generic)) {
            found.push(generic);
            if (found.length >= 2) return found;
        }
    }

    // 2. Check drug classes
    for (const [cls, representative] of Object.entries(classToRepresentative)) {
        if (q.includes(cls) && !found.includes(representative)) {
            found.push(representative);
            if (found.length >= 2) return found;
        }
    }

    // 3. Check generic drug names
    for (const drug of genericDrugs) {
        // Word boundary check to avoid partial matches (e.g., "metformin" in "metformin-like")
        const regex = new RegExp(`\\b${drug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (regex.test(q) && !found.includes(drug)) {
            found.push(drug);
            if (found.length >= 2) return found;
        }
    }

    // 4. Regex patterns for unknown drugs
    if (found.length === 0) {
        // "side effects of X", "dosage of X", "interactions between X and Y"
        const prepPattern = /(?:about|for|of|with|called|named)\s+([\w-]+)/i;
        const prepMatch = q.match(prepPattern);
        if (prepMatch && prepMatch[1].length > 3) found.push(prepMatch[1]);

        // "X side effects", "X dosage"
        const leadPattern = /^([\w-]+)\s+(?:side effect|adverse|interact|contraindic|warning|dosage|dosing|dose|indication|mechanism|pharmacol|overdose|toxicity|half.?life)/i;
        const leadMatch = q.match(leadPattern);
        if (leadMatch && leadMatch[1].length > 3 && !found.includes(leadMatch[1])) found.push(leadMatch[1]);

        // "X vs Y", "X versus Y", "X and Y interaction"
        const vsPattern = /\b([\w-]+)\s+(?:vs\.?|versus|compared to|or)\s+([\w-]+)/i;
        const vsMatch = q.match(vsPattern);
        if (vsMatch) {
            if (vsMatch[1].length > 3 && !found.includes(vsMatch[1])) found.push(vsMatch[1]);
            if (vsMatch[2].length > 3 && !found.includes(vsMatch[2])) found.push(vsMatch[2]);
        }
    }

    return found.slice(0, 2);
}

// ══════════════════════════════════════════════════════════════
// UTILITIES
// ══════════════════════════════════════════════════════════════

function extractXml(xml, tag) {
    const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
    const match = xml.match(regex);
    return match ? match[1].trim() : '';
}

function extractAllXml(xml, tag) {
    const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'gi');
    const matches = [];
    let m;
    while ((m = regex.exec(xml)) !== null) {
        matches.push(m[1].trim());
    }
    return matches.join(' ');
}

function extractXmlAttr(xml, tag, attr) {
    const regex = new RegExp(`<${tag}\\s+${attr}[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
    const match = xml.match(regex);
    return match ? match[1].trim() : '';
}

function cleanHtml(text) {
    return (text || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function truncate(text, maxLen) {
    if (!text) return '';
    return text.length > maxLen ? text.substring(0, maxLen) + '...' : text;
}

// ══════════════════════════════════════════════════════════════
// EXPORTS
// ══════════════════════════════════════════════════════════════

module.exports = {
    searchPubMed,
    getDrugLabel,
    getRxNormInteractions,
    searchClinicalTrials,
    searchEuropePMC,
    searchMedlinePlus,
    searchBookshelf,
    searchDailyMed,
    searchOpenAlex,
    searchCDC,
    searchGuidelineOrgs,
    gatherEvidence,
};
