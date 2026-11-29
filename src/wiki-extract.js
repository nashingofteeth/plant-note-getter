const { stripArticle, isAbbreviatedBinomial, isPlantNoun, isLatinEpithet } = require('./utils');

// Parse a single GBIF vernacular-name string into zero or more common names.
function parseGbifVernacularName(raw) {
  if (!raw) return [];
  const clean = raw.replace(/\s*\[.*?\]\s*/g, ' ').trim();
  return clean
    .split(/\s*,\s*/)
    .filter(Boolean)
    .map(stripArticle)
    .filter(Boolean);
}

// ─────────────────────────────────────────────────────────────────────────────
// extractNamesFromCapture
// ─────────────────────────────────────────────────────────────────────────────

const FILLER_SEGMENT_PATTERNS = [
  /^among\s+(?:many|other|several)?\s*(?:regional|common)?\s*names?$/i,
  /^(?:most|more)?\s*commonly\s+(?:known|called|named|referred\s+to)(?:\s+as)?$/i,
  /^most\s+commonly$/i,
  /^less\s+commonly$/i,
  /^such\s+as\s+mealberry$/i,
  /^depending\s+on\s+region$/i,
  /^often\s+used\s+to\b/i,
  /^used\s+to\b/i,
  /^other\s+species\s+of\s+/i,
  /^\w+\s+english\s+(?:regional\s+)?name$/i,
  /^\w+\s+(?:regional|rare\s+regional)\s+name$/i,
];

const LEADING_PREFIX_PATTERNS = [
  /^common\s+names?\s+/i,
  // "<Lang> the species goes by the common names X" — the label prefixes the
  // first list item (Polytrichum piliferum's == Common names == section).
  /^in\s+[A-Za-z]+\s+the\s+species\s+goes\s+by\s+the\s+common\s+names?\s+/i,
  /^(?:other|additional)\s+(?:english\s+)?names?\s+(?:include|are|is)\s+/i,
  /^other\s+names?\s+/i,
  /^as\s+/i,
  /^also\s+/i,
  /^sometimes\s+/i,
  /^occasionally\s+/i,
  /^by\s+the\s+names?\s+/i,
  /^simply\s+/i,
  /^the\s+name\s+/i,
  /^called\s+/i,
  // Copula-led naming scaffolding ("are also known as mimosa" -> "mimosa")
  // — the remainder faces all downstream classifiers.
  /^(?:is|are|was|were)\s+(?:also\s+)?(?:known\s+as|called)\s+/i,
  // "known as" with an intervening lowercase adverb ("known locally as",
  // "known also as") — genuine names never start with "known", so the
  // adverb slot is safe.
  /^known\s+(?:[a-zà-ÿ]+\s+)?as\s+/i,
  /^commonly\s+known\s+as\s+/i,
  /^commonly\s+named\s+/i,
  /^generally\s+known\s+as\s+/i,
  /^widely\s+known\s+as\s+/i,
  /^more\s+commonly\s+known\s+as/i,
  /^more\s+commonly\s+/i,
  /^with\s+common\s+name\s+/i,
  /^with\s+common\s+names\s+/i,
  /^include\s+/i,
  /^including\s+/i,
  /^such\s+as\s+/i,
  /^depending\s+on\s+region\s*,?\s*/i,
  /^pinyin:\s*/i,
  /^simplified\s+Chinese:\s*/i,
  /^traditional\s+Chinese:\s*/i,
  /^lit\b\.?\s*/i,
  /^often\s+known\s+as\s+/i,
  /^commonly\s+called\s+/i,
  /^commonly\s+named\s+/i,
  /^the\s+fruit\s+as\s+/i,
  /^with\s+the\s+flowers\s+as\s+/i,
  // Location-headed "in <Place> ... as X" (e.g. Lunaria "in Dutch-speaking
  // countries as judaspenning") — the place phrase is a qualifier, the name
  // follows "as". Requires a capitalized place word so lowercase descriptive
  // phrases ("in bloom as ...") are untouched.
  /^[Ii]n\s+[A-Z\u00C0-\u024F][^,]*?\s+as\s+/,
  /^both\s+/i,
];

const STOPWORD_SEGMENTS = new Set([
  'species', 'genus', 'family', 'or', 'and', 'the', 'in', 'of',
  'primarily', 'especially', 'including', 'such as',
  'tree', 'shrub', 'herb', 'plant', 'trees', 'shrubs', 'herbs', 'plants',
  'possibly', 'perhaps',
  'it', 'its', 'they', 'them', 'he', 'she', 'we', 'you',
  'this', 'that', 'these', 'those', 'which', 'what', 'a', 'an',
  'but'
]);

const QUOTE_CHARS = /^['"\u2018\u2019\u201C\u201D]+/g;
const QUOTE_CHARS_END = /['"\u2018\u2019\u201C\u201D]+$/g;

// IPA phonetic characters that legitimately appear inside common names from
// native-language transliterations (e.g. "psíŋ" in Wild rice), distinguishing
// them from pinyin-style romanization (gāosǔn) which should be rejected.
const PHONETIC_IPA = /[əɛɪɒʊʌæɑɔɵʃʒθðŋɾɻɹɭɺ]/;

function stripOuterParens(text) {
  let prev;
  let result = text;
  do {
    prev = result;
    result = result.replace(/\([^()]*\)/g, ' ');
  } while (result !== prev);
  // Also strip unmatched trailing parens
  result = result.replace(/\)\s*$/, ' ').trim();
  return result;
}

// Split slash-variant names sharing a head into separate names, e.g.
// "Rocky Mountain beeplant/beeweed" -> ["Rocky Mountain beeplant",
// "Rocky Mountain beeweed"] (both halves carry the shared head), and a bare
// "X/Y" -> ["X", "Y"]. Non-variant clauses (spaces around the slash,
// "and/or", digits, etc.) are returned unchanged.
function splitSlashVariants(clause) {
  if (!clause.includes('/')) return [clause];
  const sharedHead = clause.match(/^(.+?)\s+([\w'\u2019-]+)\/([\w'\u2019-]+)$/);
  if (sharedHead) return [`${sharedHead[1]} ${sharedHead[2]}`, `${sharedHead[1]} ${sharedHead[3]}`];
  const bare = clause.match(/^([\w'\u2019-]+)\/([\w'\u2019-]+)$/);
  if (bare) return [bare[1], bare[2]];
  return [clause];
}

function extractNamesFromCapture(captured, trace, rule, opts = {}) {
  if (!captured || !captured.trim()) return [];

  let text = captured.trim();

  // Extract alternate spellings from parentheticals before stripping parens
  // e.g. "chamomile (also spelled camomile)" -> "chamomile, camomile"
  text = text.replace(/\(\s*(?:also\s+)?spelled?\s+(.+?)\)/gi, (match, spellings) => {
    return ', ' + spellings;
  });

  // Expand an "(a.k.a. X, Y, or Z)" alias parenthetical before stripping
  // parens — the paren is a genuine alternate-name list, not an aside
  // (Aegle marmelos: "commonly known as bael (a.k.a. bel, beli, or bhel)").
  // Content must start lowercase: an uppercase continuation is an author
  // abbreviation ("(aka Maxim.)" — Onoclea sensibilis), which keeps its
  // existing aka-author rejection path untouched.
  text = text.replace(/\(\s*a\.?\s?k\.?\s?a\.?\s+([^()]+?)\s*\)/gi, (m0, list) =>
    /^[a-z\u00E0-\u00F6\u00F8-\u00FF]/.test(list.trim()) ? ', ' + list : m0
  );

  // Expand a TRAILING parenthetical single-alternative gloss before stripping
  // parens, e.g. "witloof (or witlof)" -> "witloof, witlof". Anchored to the
  // end of the capture: mid-phrase "X (or Y) head" alternatives (the Erica
  // test's "winter (or spring) heather") are distributed by R50 instead, and
  // expanding them here would leak the bare qualifier ("winter"). Likewise
  // multi-item glosses like the Abies test's "(or Picea rubens, the red
  // spruce)" still drop via stripOuterParens instead of leaking the contrast
  // taxon's name ("red spruce").
  text = text.replace(/\(\s*or\s+([^(),]+?)\)\s*[.,]?\s*$/gi, ', $1');

  // Expand a TRAILING "(also X [in <place>])" alias gloss before stripping
  // parens, e.g. "red pine (also Norway pine in Minnesota)" -> "red pine,
  // Norway pine in Minnesota" (the trailing "in <Place>" qualifier strip
  // below reduces it to "Norway pine"). Anchored to the end of the capture
  // like the (or Y) rule so mid-phrase contrast glosses still drop; single
  // item only (no commas), and "also known as / called / spelled"
  // parentheticals are left for their own handlers.
  text = text.replace(/\(\s*also\s+(?!(?:known\s+as|called|spelled?)\b)([^(),]+?)\)\s*[.,]?\s*$/gi, ', $1');

  // Place-phrase gloss parentheticals: "from Verona (radicchio di Verona)"
  // or "Chioggia (radicchio di Chioggia)" — the place is a qualifier, the
  // paren holds a multi-word vernacular name. Keep only the name. Must run
  // before stripOuterParens below (which wipes all parens). Tightly
  // shaped: X = optional "from" + capitalized words only; Y = multi-word,
  // Latin-script starting lowercase, no &/=, not a see/cf/syn gloss — so
  // author citations ("Mack. & Bush"), tribal alternates ("Ho-Chunk
  // (Winnebago)"), contrast taxa, and single-word proper nouns pass
  // through to stripOuterParens instead.
  text = text.replace(/((?:from\s+)?[A-Z][A-Za-z-]*(?:\s+[A-Z][A-Za-z-]*)*)\s+\(([^()]+)\)/g, (m0, x, y) => {
    const name = y.trim();
    if (!/^(?:see|cf\.?|syn\.?|botanical\s+name)\b/i.test(name)
        && /^["']?[a-z\u00E0-\u00F6\u00F8-\u00FF]/.test(name)
        && /\s/.test(name)
        && !/[&=/]/.test(name)) {
      return name;
    }
    return m0;
  });

  text = stripOuterParens(text);

  // A stripped parenthetical between two members of a comma-separated name
  // list leaves a run of 2+ spaces (the text-level normalization collapses
  // every other double space): the article omitted the comma around the
  // aside, e.g. Inga edulis "…, cuaniquil (both from Nahuatl: …) guama, or
  // guaba…". Turn the artifact into the comma it stands for — but only
  // when the bridged pair is comma-bracketed on both sides, so paren-wipe
  // adjacencies inside plain prose (Erica's R11 'referred to as "winter
  // (or spring) heather" to distinguish…', Claytonia's '(Cahuilla) people
  // of Southern California') stay whole and keep dying at the length caps.
  text = text.replace(/(,\s*[^,]*?) {2,}([^,]*?,)/g, '$1, $2');

  text = text
    .split(';')
    .filter(part => {
      if (/^\s*syn\.?\s/i.test(part)) {
        if (trace) trace.rejected.push({ name: part.trim(), rule, by: 'syn-clause' });
        return false;
      }
      return true;
    })
    .join(',');

  // Clause-level DROP: drop entire comma-separated clauses that start with
  // DROP markers (formerly, previously, synonym)
  const DROP_CLAUSE = /^(?:formerly|previously|synonym|based\s+on)\s+/i;
  const clauses = text.split(',').map(c => c.trim()).filter(Boolean);
  const keptClauses = [];
  for (const clause of clauses) {
    if (DROP_CLAUSE.test(clause)) {
      if (trace) trace.rejected.push({ name: clause, rule, by: 'drop-clause' });
      continue;
    }
    keptClauses.push(clause);
  }
  text = keptClauses.join(', ');

  // Strip hedge interjections: "or, possibly, Y" → "or Y"
  text = text.replace(/,\s*(?:possibly|perhaps),/gi, ',');

  // Distribute a shared head noun over a quoted "X" or "Y" alternation:
  // '"Service" or "Sarvice" berries' -> '"Service berries", "Sarvice
  // berries"'. Only when a head word follows the second quote; bare
  // '"X" or "Y"' pairs stay two separate names. Must run before the
  // and/or-to-comma normalization below, which would otherwise split the
  // alternation apart and leave a bare headless fragment ("Service").
  text = text.replace(/"([^"]+)"\s+or\s+"([^"]+)"\s+([A-Za-zÀ-ÿ][\w''\u2019-]*)/gi, '"$1 $3", "$2 $3"');

  // Distribute a shared head noun over a longer quoted list, e.g. Pinus
  // echinata's 'referred to as the "old field", "spruce", "rosemary",
  // "yellow", "two-leaf" and "heart" pine' -> one name per quoted modifier
  // with the trailing head ("old field pine", "spruce pine", ...). Anchored to
  // the end of the capture so only a list that ends in a bare head word is
  // expanded; bare '"X" or "Y"' pairs without a head stay two names, and a
  // trailing function word ("... and "heart" are") never becomes a head.
  const quotedHeadList = text.match(/((?:"[^"]+"\s*(?:,\s*|\s+(?:and|or)\s+))+"[^"]+")\s+([A-Za-zÀ-ÿ][\w''\u2019-]*)$/);
  if (quotedHeadList) {
    const head = quotedHeadList[2];
    const items = [...quotedHeadList[1].matchAll(/"([^"]+)"/g)].map((m) => m[1].trim());
    const headless = /^(?:is|are|was|were|and|or|the|a|an|in|of|to|for|with|on|at|by|from|as)$/i.test(head);
    if (!headless && items.length >= 2 && items.every((it) => it && it.split(/\s+/).length <= 3)) {
      const prefix = text.slice(0, quotedHeadList.index);
      text = prefix + items.map((it) => `"${it} ${head}"`).join(', ');
    }
  }

  text = text.replace(/\s*,?\s+(?:and|or)\s+/gi, (match, offset, string) => {
    // Don't split "X or Y family/genus/species" patterns, but only when the
    // parts are short (not long descriptive phrases ending with "species")
    const after = string.slice(offset + match.length);
    const before = string.slice(0, offset).trim();
    // Only preserve if after ends with family/genus/species and both parts are short
    const afterMatch = after.match(/^(.+?)\s+(family|genus|species)\s*$/i);
    if (afterMatch) {
      const afterPart = afterMatch[1].trim();
      if (afterPart.split(/\s+/).length <= 3 && before.split(/\s+/).length <= 3) {
        return match; // Keep the "or" intact
      }
    }
    return ', ';
  });

  // Shared-head expansion: "the coffee, madder, or bedstraw family" →
  // "the coffee family, madder family, bedstraw family". Distributes the
  // trailing rank head (family/genus/species) onto every comma-separated
  // list item so the 2-item post-process at the caller can handle 3+ items.
  const sharedHead = text.match(/^(.+?)\s+(?:or|and)\s+([^,]+?)\s+(family|genus|species)\s*$/i);
  if (sharedHead) {
    const head = sharedHead[3];
    const items = [...sharedHead[1].split(','), sharedHead[2]]
      .map(s => s.trim())
      .filter(Boolean);
    if (items.length >= 2 && items.every(it => it.split(/\s+/).length <= 3)) {
      text = items.map(it => `${it} ${head}`).join(', ');
    }
  }

  const results = [];
  const seenKeys = new Set();

  for (let raw of text.split(',').flatMap(splitSlashVariants)) {
    let segment = raw.trim();
    if (!segment) continue;

    let stripped;
    do {
      stripped = segment;
      for (const pattern of LEADING_PREFIX_PATTERNS) {
        segment = segment.replace(pattern, '');
      }
      segment = segment.trim();
    } while (segment !== stripped && segment);

    if (!segment) continue;

    // Subject-led naming scaffolding ("the plant is called X", "it is also
    // known as X") left whole by a comma-split — the subject + copula +
    // naming verb name the construction, not the plant; the name follows.
    // Reduce to the name so pronoun-led indigenous names ("In the Ojibwe
    // language, it is called mnidoo-biimaakwad bebaamooded") survive the
    // descriptive-clause classifier below, and category-led scaffolding
    // ("the plant is called kontiráthens") can't leak through as junk
    // (Parthenocissus quinquefolia). The remainder faces all downstream
    // classifiers. Subjects mirror R67's category set plus the it/they
    // pronouns R67 leaves for this shared path; "named" is excluded —
    // "named after/for X" etymologies would otherwise resurrect person
    // names the descriptive-clause classifier currently eats.
    segment = segment.replace(/^(?:the\s+)?(?:plant|species|tree|shrub|herb|vine|fern|grass|flower|it|they)\s+(?:is|are|was|were)\s+(?:(?:also|usually|commonly|often|generally|sometimes|frequently|widely)\s+)?(?:called|known\s+as|referred\s+to\s+as)\s+(.+)$/i, '$1').trim();

    // "aka X." is a taxonomic author abbreviation, never a common name.
    if (/^aka\s+/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'aka-author' });
      continue;
    }
    // Hypothetical / narrative phrasing ("Elder Mother would be released")
    // is not a plant common name.
    if (/\b(?:would|could|should|might)\s+be\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'hypothetical' });
      continue;
    }
    // Descriptive trait clauses ("with white flowers", "bearing pink fruit")
    // are not names.
    if (/^(?:with|having|has|bearing|producing|produces?|grows?|growing)\s+\w[\w\s-]*\s+(?:\w[\w\s-]*)?\s+(?:flowers?|leaves?|fruit|fruits?|seeds?|stems?|bark|roots?|petals?|foliage|branches?)\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'descriptive-trait' });
      continue;
    }
    // Descriptive appositives ("a member of the white pine group", "part of the
    // X family") are taxonomic descriptions, not common names.
    if (/^(?:a\s+|an\s+|the\s+)?(?:member|part|kind|type|form|sort|version|example|species|genus|group|variety|subspecies|cultivar|hybrid|section)\s+of\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'descriptive-of' });
      continue;
    }
    // Relationship/role clauses ("the primary ancestor of X", "a wild relative
    // of Y") describe genealogy, not a common name.
    if (/\b(?:ancestor|progenitor|descendant|relative|relation|kin)\s+of\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'relation-of' });
      continue;
    }
    // Preparation-manner clauses ("mainly boiled", "usually eaten fresh") leaking
    // from an "and"-split name list (e.g. the Chicory article's "known as radiki
    // and mainly boiled in salads") describe how the plant is cooked, not a name.
    if (/^(?:mainly|mostly|usually|often|typically|generally|commonly|frequently|traditionally|primarily|predominantly)\s+(?:boiled|fried|baked|roasted|grilled|steamed|stewed|saut[ée]ed|eaten|consumed|served|cooked|prepared|blanched|pickled|fermented|dried)\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'preparation-manner' });
      continue;
    }
    // Segments that still carry the "common name(s)" label are list headers,
    // not actual names (e.g. R1 capturing "with the common names Engelmann
    // spruce, ...").
    if (/\bcommon\s+names?\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'common-name-header' });
      continue;
    }

    // Strip a trailing language qualifier ("in the Igbo language",
    // "in the French language") — the name is the word before it.
    // Trailing sentence punctuation is tolerated: the final name in a
    // language list ("... and varkensbrood in Dutch." — Cyclamen) reaches
    // this strip with the period still attached, unlike its comma-separated
    // neighbours.
    segment = segment.replace(/\s+in\s+(?:the\s+)?[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ-]*\s+language\b\s*[.,;:!?]*/i, '').trim();
    segment = segment.replace(/\s+in\s+(?:the\s+)?[A-Z][a-zA-Z]*(?:\s+[A-Z][a-zA-Z]*)*\s*[.,;:!?]*$/, '');
    // Reject segments that are purely geographic qualifiers (case-insensitive
    // so sentence-initial "In French" from comma-splits is caught too —
    // Lunaria "In French, it is known as monnaie du pape"). "from <Place>"
    // fragments ("from Verona") are likewise qualifiers, never names.
    if (/^in\s+[A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)*$/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'geographic-qualifier' });
      continue;
    }
    if (/^from\s+[A-Z]/.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'from-place-fragment' });
      continue;
    }

    // Strip a trailing participial descriptor ("haft mēwa eaten during
    // Nowruz" -> "haft mēwa"), including copula-led tails ("blue daisy,
    // is used throughout Italy" -> "blue daisy"). Bare trailing
    // participles never end a genuine common name; adverb-led variants
    // ("mainly boiled ...") keep flowing to the preparation-manner reject
    // below (no leading space). Paren-aware: a participle inside parens
    // ("West Indian vanilla (which is also used for ...)") must not
    // truncate the segment.
    segment = segment.replace(/\s+(?:(?:is|are|was|were|be|been|being|has|have|had|do|does|did)\s+)?(?:eaten|served|grown|used|found|made|prepared|cooked|followed)\b.*$/i, (m0, off, str) => {
      const before = str.slice(0, off);
      const depth = (before.match(/\(/g) || []).length - (before.match(/\)/g) || []).length;
      return depth > 0 ? m0 : '';
    }).trim();
    if (!segment) continue;
    // Bare auxiliaries left by the strip above ("is") are not names.
    if (/^(?:is|are|was|were|be|been|being|has|have|had|do|does|did)\s*$/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'auxiliary-fragment' });
      continue;
    }
    // Relative-pronoun remnants of the strip above ("John Fraser who made
    // ..." -> "...who") are clause fragments, not names; and segments that
    // ARE relative clauses ("who made ...", "which means ...") are not
    // names either.
    segment = segment.replace(/\s+(?:who|which|that)\s*$/i, '').trim();
    if (!segment) continue;
    if (/^(?:who|which|that)\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'relative-clause' });
      continue;
    }
    // Demonstrative-led fragments ("this grass is used in ..." truncated by
    // the participial strip to "this grass", Cynodon dactylon) describe the
    // plant rather than name it — no genuine common name starts with
    // this/that/these/those.
    if (/^(?:this|that|these|those)\s+/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'demonstrative-fragment' });
      continue;
    }
    // Leading infinitive purpose clauses ("To add to the confusion") and
    // meaning-verbs ("symbolizes a happy couple in bed") are explanations,
    // not names. No genuine common name starts this way.
    if (/^to\s+/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'infinitive-clause' });
      continue;
    }
    if (/^(?:symbolizes?|signifies?|represents?|denotes?|connotes?|means?)\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'meaning-verb' });
      continue;
    }
    // "notably <Taxon>" example-list intros — the segment names a DIFFERENT
    // taxon being contrasted ("...several species of Acacia, notably Acacia
    // baileyana..."), never the subject. Reject whole (stripping the
    // "notably" would leak the other taxon's binomial).
    if (/^notably\s+/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'example-intro' });
      continue;
    }
    // Adverb-led side notes inside a name list ("sweet maple, or,
    // particularly in reference to the wood, hard maple") are asides, not
    // names. No common name starts with a focusing or degree adverb —
    // degree adverbs also lead quantifier phrases misread as taxonomic
    // back-references ("a variety of fairly ambiguous and confusing ..."
    // — Agastache).
    if (/^(?:particularly|especially|specifically|mainly|mostly|primarily|fairly|quite|rather|very|extremely|somewhat|relatively|unusually|remarkably|incredibly|highly|slightly|moderately|exceedingly|exceptionally|awfully|terribly)\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'aside-clause' });
      continue;
    }
    // Segments naming a disease ("Massaria disease") are about a pathogen,
    // not a plant common name. Likewise bracket-fungus terms ("hemlock
    // varnish shelf") — "shelf"/"shelves" never occur in plant names.
    if (/\bdiseases?\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'disease-term' });
      continue;
    }
    if (/\bshel(?:f|ves)\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'shelf-fungus' });
      continue;
    }
    // Segments naming other organisms (symbiont fungi, bacteria) are about
    // those organisms, not a plant common name (Lolium arundinaceum:
    // "Novel endophytes, also referred to as 'friendly' endophytes, are
    // symbiotic fungi..." — "friendly endophytes" names the fungal
    // endophyte, not the grass). Cf. 'disease-term', 'shelf-fungus' above.
    if (/\b(?:endophytes?|fung(?:us|i)|bacteri(?:um|a)|microbes?|pathogens?)\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'other-organism' });
      continue;
    }
    // Reject "Genus epithet 'Cultivar'" strings ("Salix alba
    // 'Vitellina-Tristis") — botanical nomenclature format, never a
    // vernacular name. The paren-held cultivar vernacular ("golden weeping
    // willow") is unaffected.
    if (/^[A-Z][a-z]+\s+[a-z]+\s+'/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'cultivar-string' });
      continue;
    }
    // Strip a trailing "because" explanation ("Sarvice berries because
    // their blooms mean ..." -> "Sarvice berries"). A because-clause is
    // never part of a name.
    segment = segment.replace(/\s+because\b.*$/i, '').trim();
    if (!segment) continue;
    // Strip a trailing top-level "which" relative clause ("nenenoki which
    // all mean sleeping tree" -> "nenenoki"). Paren-aware like the
    // participial strip above: a "which" inside parens stays.
    segment = segment.replace(/\s+which\b.*$/i, (m0, off, str) => {
      const before = str.slice(0, off);
      const depth = (before.match(/\(/g) || []).length - (before.match(/\)/g) || []).length;
      return depth > 0 ? m0 : '';
    }).trim();
    if (!segment) continue;
    // Subordinator-led clause fragments ("although the term is also",
    // "since 1990", "due to its unusual inflorescences", "in contrast to
    // the he balsam", "after a village on Salisbury Plain" — Agrostis
    // "often called Orcheston long grass, after a village...") are
    // explanations, not names. No genuine common name starts with "after".
    if (/^(?:although|though|while|whereas|because|since|if|when|where|after|due\s+to|in\s+contrast\s+to)\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'subordinate-clause' });
      continue;
    }

    // Strip trailing orphan connectors ("elm or", "poppy and")
    segment = segment.replace(/\s+(?:or|and)\s*$/, '').trim();

    // Strip trailing "amongst/among other names" phrases (with an optional
    // quantifier: "among many other names")
    segment = segment.replace(/\s*,?\s*(?:amongst|among|as\s+well\s+as)\s+(?:many|several|numerous|various|countless)?\s*other\s+names?\s*$/i, '').trim();

    // Strip trailing parens and their content
    segment = segment.replace(/\s*\([^)]*\)\s*$/, '').trim();
    // Strip trailing em-dash etymology glosses (e.g. "cole crops—derived from...")
    segment = segment.replace(/\s*[—–]\s*.*$/, '').trim();
    // Reject "X of a plant" descriptive fragments (e.g. "stalk of a plant")
    if (/\bof\s+a\s+plant\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'of-a-plant' });
      continue;
    }

    // Strip an unmatched trailing ")" left over when a capture's terminator
    // fell inside a binomial's parenthetical gloss (e.g. "kiwiberries)" from
    // "...also known as kiwiberries), A. foo (...)").
    if (/\)\s*$/.test(segment) && !segment.includes('(')) {
      segment = segment.replace(/\)\s*$/, '').trim();
    }

    segment = segment.replace(QUOTE_CHARS, '').trim();
    segment = segment.replace(QUOTE_CHARS_END, '').trim();
    // Strip stray inner double-quotes (capture artifacts, e.g. `"French Green"
    // lentils` → "French Green lentils") — quotes never belong inside a common
    // name. Apostrophes are preserved (possessive names like "Adam's needle").
    segment = segment.replace(/["\u201C\u201D]+/g, '').trim();
    segment = segment.replace(/\.+$/, '').trim();
    segment = segment.replace(/[:;]+$/, '').trim();

    segment = stripArticle(segment).trim();
    // Strip articles iteratively (e.g. "just a nettle" -> "a nettle" -> "nettle"),
    // interleaving quote stripping so a leading quote that sits "under" an article
    // (e.g. `the "curd"`) is still removed on a subsequent pass.
    let prevArticle;
    do {
      prevArticle = segment;
      segment = stripArticle(segment).trim();
      segment = segment.replace(QUOTE_CHARS, '').trim();
      segment = segment.replace(QUOTE_CHARS_END, '').trim();
    } while (segment !== prevArticle && segment);

    if (!segment) continue;
    if (FILLER_SEGMENT_PATTERNS.some(pattern => pattern.test(segment))) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'filler-segment' });
      continue;
    }
    if (STOPWORD_SEGMENTS.has(segment.toLowerCase())) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'stopword' });
      continue;
    }
    if (segment.length <= 1) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'too-short' });
      continue;
    }
    if (isHumanJunk(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'human-junk' });
      continue;
    }
    if (isClimateJunk(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'climate-junk' });
      continue;
    }
    if (isLatinJunk(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'latin-junk' });
      continue;
    }
    if (/\d/.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'numeric' });
      continue;
    }
    if (isAbbreviatedBinomial(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'abbreviated-binomial' });
      continue;
    }
    // Reject segments with CJK characters
    if (hasCJK(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'cjk' });
      continue;
    }
    // Reject segments that are just pinyin/romanization markers
    if (/^(?:pinyin|simplified\s+chinese|traditional\s+chinese):\s*/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'pinyin-marker' });
      continue;
    }
    // Reject pinyin-style romanized words (lowercase with diacritics, no spaces).
    // Allow words with ñ (common in Spanish common names like "cuaresmeñas").
    // Allow words containing IPA characters (e.g. "psíŋ" — Wild rice) that
    // appear in native-language transliterations.
    // Allow words whose every non-ASCII character is a macron vowel
    // (ā ē ī ō ū): IAST/Sanskrit and Dravidian transliterations (Cynodon
    // dūrvāyugma, garikēhullu) are genuine vernacular names, while pinyin
    // tone marks (acute/grave/caron/breve, e.g. ù í ǒ) still reject.
    // Allow words with exactly ONE non-ASCII character that is a
    // Spanish/Portuguese-style acute vowel (á é í ó ú — e.g. "cushín",
    // Inga edulis): Romance orthography writes at most one accent per word,
    // while pinyin marks tone on every syllable, so all-accent words like
    // "míhóutáo" still reject.
    // Bypassed for captures from explicit naming sentences (R68's
    // allowPhonetic): "its Chinese name is dìtáng" asserts the token IS the
    // taxon's name, unlike bare pinyin fragments floating in parens (Acer
    // buergerianum's "pinyin: sānjiǎofēng" still rejects via the paren
    // rules, which don't set the flag).
    const nonAsciiChars = [...segment].filter((ch) => ch.codePointAt(0) > 0x7F);
    const singleRomanceAccent = nonAsciiChars.length === 1 && /^[áéíóú]$/.test(nonAsciiChars[0]);
    if (!opts.allowPhonetic && /^[a-z\u00C0-\u024F]+$/i.test(segment) && /[^\x00-\x7F]/.test(segment) && !/\s/.test(segment) && !/[\u00F1\u00D1]/.test(segment) && !PHONETIC_IPA.test(segment) && !singleRomanceAccent && ![...segment].every((ch) => /[\x00-\x7F]/.test(ch) || /[āēīōūĀĒĪŌŪ]/.test(ch))) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'phonetic-only' });
      continue;
    }
    // Reject bare acronym/abbreviation segments (e.g. "RAHB" from a
    // pronunciation gloss "raab; RAHB") — common names are not written in
    // all-caps, so a lone all-uppercase word is jargon rather than a name.
    if (/^[A-Z]{2,}$/.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'all-caps-acronym' });
      continue;
    }
    // Reject full binomials (Capitalized-lowercase) that look like Latin scientific names,
    // but allow common English descriptors (European, American, wild, etc.)
    const segWords = segment.split(/\s+/);
    if (segWords.length === 2 && /^[A-ZÀ-Ÿ]/.test(segWords[0]) && /^[a-z]/.test(segWords[1])) {
      // Allow names with non-ASCII characters (accented letters are common in foreign-language common names)
      if (/[^\x00-\x7F]/.test(segment)) { /* skip binomial check */ }
      // Allow possessive common names like "Adam's needle" and "Douglas' spirea" (with or without s)
      else if (/^[A-ZÀ-Ÿ][\w.''\u2019-]*['\u2019]s?$/i.test(segWords[0])) { /* skip binomial check */ }
      // Allow hyphenated proper-name compounds like "Joe-Pye weeds" (genera never have hyphens)
      else if (/^[A-ZÀ-Ÿ][A-Za-zÀ-ÿ]*-[A-ZÀ-Ÿ][A-Za-zÀ-ÿ]*$/.test(segWords[0])) { /* skip binomial check */ }
      // Allow quoted common-name captures (R7 "known by the common name(s) X")
      // that may be Capitalized-lowercase like a binomial (e.g. "Ginger wort").
      else if (opts.allowBinomialLike) { /* skip binomial check */ }
      // Allow "Proper-name + generic plant noun" compounds like "Fraser fir"
      // (real binomial epithets are never bare English plant nouns).
      else if (isPlantNoun(segWords[1])) { /* skip binomial check */ }
      else {
        // Inverted: reject only if second word looks like a Latin epithet
        // (externalized list + suffix heuristics). Otherwise allow — this
        // replaces the unbounded englishPrefixes allowlist (206 entries) that
        // required per-taxon patches (Portuguese, Cornish, etc.).
        if (isLatinEpithet(segWords[1])) {
          if (trace) trace.rejected.push({ name: segment, rule, by: 'binomial-lookalike' });
          continue;
        }
      }
    }
    // Reject subspecific/varietal scientific notation ("Vicia lens subsp.
    // culinaris") that leaks from taxonomic passages — not common names.
    // The optional dot matters: a trailing \b after "var\." can never match
    // (both characters are non-word), so the dotted forms need an explicit
    // following epithet instead.
    if (/\b(?:subsp\.?|ssp\.?|varietas|var\.?)\s+[A-Za-zÀ-ÿ]/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'subspecific-name' });
      continue;
    }
    // A lone colour word (e.g. "red" for cotyledon colour) is a trait, not a
    // common name.
    if (segWords.length === 1 && /^(?:red|yellow|green|blue|black|white|brown|grey|gray|orange|purple|pink|tan|maroon|beige|mauve|violet|cream|gold)$/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'single-colour' });
      continue;
    }
    // "respectively" marks a descriptive trait list (cotyledon colours), not a name.
    if (/\brespectively\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'respectively' });
      continue;
    }
    // Market/cultivar classifications ending in "-type(s)" (e.g. "Eston-types",
    // "Laird-types") describe classes, not common names.
    if (/-types?\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'market-type' });
      continue;
    }
    if (segment.split(/\s+/).length > 6) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'too-long' });
      continue;
    }
    // Reject hybrid scientific names containing the × character (e.g. "Populus × canescens")
    if (/\s×\s/i.test(segment) || segment.startsWith('× ')) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'hybrid-notation' });
      continue;
    }
    // Reject leftover verb-phrase fragments (e.g. "is widely found", "are grown",
    // "is famous") left after a comma-split — copula-starting segments describe
    // the plant rather than name it.
    if (/^(?:is|are|was|were|being|been)\s+(?:widely|commonly|often|particularly|typically|especially|found|distributed|known|used|native|common|famous|said|reported|considered|regarded|thought|believed|claimed|called|classified|grown|cultivated|harvested|eaten|edible|poisonous|toxic|endangered|widespread|popular|rare|valued|praised|sold|shipped|exported|imported)/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'verb-phrase' });
      continue;
    }
    // Reject pronoun-subject descriptive clauses (e.g. "it contains two seeds",
    // "they produce fruit", Lunaria 'which "truthfully" reveal their contents')
    // left after a comma-split — they describe the plant rather than name it.
    // An optional -ly adverb may sit between subject and verb, and disclosure
    // verbs (reveal/show/display) join the production verbs.
    if (/^(?:it|they|these|those|which|that)\s+(?:\w+ly\s+)?(?:contains?|contain|produces?|produce|gives?|give|yields?|yield|bears?|bear|grows?|grow|forms?|form|reveals?|shows?|displays?|has|have|is|are|was|were)\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'descriptive-clause' });
      continue;
    }
    // Reject time-frame lead-ins left over from whole-sentence captures
    // (e.g. "In the past" from "In the past, it was also known as...").
    if (/^in\s+(?:the\s+)?(?:past|ancient|antiquity|early|late|recent|modern|times?)\b/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'time-frame' });
      continue;
    }
    // Reject dangling participial clauses left over from whole-sentence
    // captures (e.g. "inviting confusion with A. balsamea").
    if (/^(?:inviting|causing|leading|meaning|making|leaving|producing|resulting|including|naming|describing|constituting)\s+/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'participle-clause' });
      continue;
    }
    // Reject habitat/terrain descriptive phrases misidentified as quoted
    // names (e.g. "dry swamps" from "...sometimes referred to as 'dry
    // swamps', these areas are better drained...").
    if (/^(?:dry|wet|moist|swampy|boggy|sandy|rocky|stony|gravelly|muddy|peaty|mossy)\s+(?:swamps?|bogs?|marshes?|fens?|meadows?|woodlands?|forests?|heaths?|moors?|habitats?)$/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'habitat-phrase' });
      continue;
    }
    // Reject taxonomic rank-prefixed fragments (e.g. "subspecies L. f. ssp. aspleniifolius")
    if (/^(?:subspecies|ssp\.?|subsp\.?|variety|var\.?|subvariety|subvar\.?|forma|form\.?|subform|section|subsection|cultivar|cv\.?)\s+/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'rank-prefix' });
      continue;
    }
    // Reject "Genus subgenus X", "Genus section X", "Genus subsection X", etc.
    // These are taxonomic classifications, not common names.
    if (/^[A-ZÀ-Ÿ][a-zà-ÿ]+\s+(?:subgenus|section|subsection|series|subseries|superspecies)\s+/i.test(segment)) {
      if (trace) trace.rejected.push({ name: segment, rule, by: 'taxonomic-rank-infix' });
      continue;
    }

    const key = segment.toLowerCase();
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    results.push(segment);
  }

  return results;
}

// ─────────────────────────────────────────────────────────────────────────────
// extractWikipediaCommonNames
// ─────────────────────────────────────────────────────────────────────────────

const TAXONOMIC_PREDICATE = /\b(?:is|was|are|were)\s+(?:a|an|the|some|one)\b/i;

const GENERIC_JUNK = new Set([
  'apple', 'apples', 'orange', 'oranges', 'pickle', 'pickles',
  'lianas', 'herbs', 'shrubs', 'flowers', 'orange flowers',
  'seeds', 'fruit', 'fruits', 'leaves', 'bark', 'roots', 'stems',
  'wood', 'lumber', 'timber', 'cross', 'hybrid',
  'terminal bud', 'cabbage', 'alpines',
  // Nomenclature vocabulary from variety lists ("Actinidia arguta var. arguta
  // (autonym)"), not a vernacular name.
  'autonym',
  // Fruit-type botanical vocabulary, not plant common names (Lunaria "called a
  // sillicle"; cf. 'curd' above for cauliflower).
  'sillicle', 'silicle', 'silique', 'silicula',
  'dioecious species', 'monoecious species',
  'smoking mixture', 'dried leaves', 'dried bark',
  'spurs', 'landscape', 'garden plant', 'such', 'curd',
  'taxa', 'taxon',
]);

const GEOGRAPHIC_JUNK = /^(?:found\s+in|native\s+to|subcontinent|asia|europe|boreal|temperate|tropical|regions|northern|southern|eastern|africa|americas|eurasia|oceania|australia|antarctica|atlantic|mediterranean|brazil|japan|china|india|mexico|canada|new\s+zealand|european|american|african|asian|arctic|alpine|subtropical|south\s+america|north\s+america|central\s+america|south\s+africa|south-east\s+asia|south-eastern\s+asia|southeast\s+asia|southeastern\s+asia|england|scotland|wales|britain|great\s+britain|united\s+kingdom|uk)$/i;

const PROCEDURE_WORDS = /^(?:consists|grows|ranging|occurs|includes|especially|within|found|cultivated|grown|harvested|used|produced|distributed|sold|shipped|marketed|selected|applied|obtained|derived|extracted|processed|manufactured|imported|exported|introduced|naturalized|endemic|originating|hailing|coming|native\s+to|referred\s+to\s+as\s+a|of\s+flowering\s+plants|of\s+plants|denoting|often)/i;

function isGenericJunk(name) {
  const lower = name.toLowerCase().trim();
  if (GENERIC_JUNK.has(lower)) return true;
  // Ecological/taxonomic role descriptors whose head noun is the rank word
  // "species" ("pioneer species" from Pinus rigida's "known as a pioneer
  // species", "invasive species", "dioecious species") describe the plant,
  // not name it. No plant common name ends in the bare head noun "species".
  if (/(?:^|\s)species$/.test(lower)) return true;
  if (/^[a-z]+s?$/.test(lower) && lower.length <= 4) {
    if (/^(?:tree|shrub|herb|plant|grass|weed|vine|fern|moss|bush|crop|flower|leaf|seed|root|stem|fruit|bark|wood)$/.test(lower)) return true;
  }
  return false;
}

// A captured slot that reads as a vernacular name (letters, spaces, hyphens,
// apostrophes) rather than a descriptive clause. Used by sentence-level rules
// that would otherwise accept subject/predicate fragments.
function isNameLike(name) {
  const s = (name || '').trim();
  return s.length > 1 && s.length <= 40 && /^[A-Za-zÀ-ÿ][\wÀ-ÿ''\u2019 .-]*$/.test(s) && !isGenericJunk(s);
}

function isGeographicJunk(name) {
  const lower = name.toLowerCase().trim();
  if (GEOGRAPHIC_JUNK.test(lower)) return true;
  if (/^(?:european|american|african|asian|australian|canadian|mexican|chinese|japanese|indian)\s+(holly|basswood|juniper|bluebell|elm|oak|pine|birch|cedar|fir|maple|walnut|poplar|cherry|pear|apple|rose|lily|iris)$/i.test(lower)) return false;
  // Named geographic features — "Bight of Biafra", "Palm oil coast" (Elaeis
  // article). The head-of pattern requires "X of" so plant nouns like "bay
  // rum" and "mountain laurel" are untouched; the trailing-coast pattern only
  // matches at the end so "coast redwood" and "Coast live oak" survive.
  if (/\b(?:bight|gulf|bay|cape|peninsula|island|isle|mount|mountain|lake|falls|strait|channel|sound)\s+of\b/i.test(name)) return true;
  if (/\bcoast$/i.test(name.trim())) return true;
  return false;
}

function isProcedural(name) {
  const s = name.trim();
  // Chemical/product names ("Gamma Linolenic Acid", "Evening Primrose Oil")
  // describe a substance derived from the plant, not the plant itself.
  if (/\b(?:acid|oil)$/i.test(s)) return true;
  return PROCEDURE_WORDS.test(s);
}

function isHumanJunk(name) {
  return /\b(?:President|Senator|Governor|Mayor)\b/i.test(name) || /\bU\.S\./.test(name);
}

function isClimateJunk(name) {
  return /^(?:prolonged|severe|extreme|intolerant|wet|dry|intense)\s+(?:cold|heat|warmth|dryness|humidity|drought)\b/i.test(name.trim()) || /^(?:wet|dry|cold|hot|humid|arid)(?:,\s*(?:wet|dry|cold|hot|humid|arid))*\s*$/i.test(name.trim());
}

function isLatinJunk(name) {
  return /\b(?:foliis|calyce|radii|petalis|pistillatis|ovato-acutis|hirsutis|oppositis|imbricatus)\b/i.test(name);
}

// Reject names that denote OTHER organisms (insect pests, diseases) rather than
// the plant itself — e.g. "fruit-tree leafroller", "giant bark aphid".
// Plural variants included (following the larva/larvae, looper/loopers
// precedent): model-proposed "Bagworm moths" and "Oryctes beetles" must match.
function isOtherOrganismJunk(name) {
  return /\b(?:leaf[- ]?rollers?|leafroller|aphids?|lecanium|caterpillars?|larva|larvae|moths?|beetles?|weevils?|mites?|sawfl(?:y|ies)|whitefl(?:y|ies)|thrips|borers?|leafhoppers?|webworms?|loopers?|armyworms?|scale\s*(?:insect|bug|mite))\b/i.test(name);
}

// Reject taxonomic-rank references that slipped through (e.g. "legume or bean
// family") — multiword phrases whose head is a rank word, not a plant common name.
function isTaxonRankRef(name) {
  const s = name.trim();
  // A bare rank word ("order", from "the same family and order") is a rank
  // reference, never a common name.
  if (/^(?:family|genus|species|subfamily|tribe|order|class|division|variety|subspecies)$/i.test(s)) return true;
  if (!/\b(?:family|genus|species|subfamily|tribe|order|class|division)\b/i.test(s)) return false;
  const words = s.split(/\s+/);
  // Allow genuine 2-word expanded names (e.g. "coffee family" from a list
  // expansion); reject 3+ word rank references and any containing "or"/"and".
  if (words.length >= 3 || /\b(?:or|and)\b/.test(s)) return true;
  return false;
}

// A "known as" gloss that merely restates a botanical family name — e.g.
// "...the flowering plant family Fabaceae or commonly known as legume or bean
// family" — is a taxonomic synonym of the family, not a species common name,
// and must be dropped. Detected by a rank word followed by a scientific name,
// then "or (commonly) known as".
function isFamilyRestatement(sentence) {
  return /\b(?:family|families|genus|genera|order|subfamily|tribe|division|class)\s+[A-Z][a-z]+(?:\s+[a-z]+)*\s+or\s+(?:commonly\s+)?known\s+as\b/i.test(sentence);
}

// A sentence that explicitly describes ANOTHER taxon while listing its names
// — "Coleus amboinicus, known as Cuban oregano, ..., is also of the mint
// family (Lamiaceae)" (Origanum vulgare's "Other plants called oregano"
// section). The leading full binomial + a naming verb + "is also of the ...
// family" scopes the names to that other plant, not the article subject.
// The binomial-lead requirement keeps the article's own lead ("Origanum
// vulgare, known as oregano, is a species of...") untouched, since that
// uses "is a species of", not "is also of the".
function isOtherTaxonDescription(sentence) {
  return /^[A-Z][a-zà-ÿ]+\s+[a-zà-ÿ][\w-]*\b[^.]*?\b(?:known\s+as|called)\b[^.]*?\bis\s+also\s+of\s+the\s+/i.test(sentence);
}

// The taxon the article is about, taken from the lead sentence:
//   "Acer saccharum, the sugar maple, ..."      → "Acer saccharum"
//   "The sugar maple (Acer saccharum) is ..."   → "Acer saccharum"
//   "Agrostis (bent, bentgrass) is ..."         → "Agrostis"
//   "Malpighiaceae is a family ..."             → "Malpighiaceae"
function subjectTaxonFromLead(lead) {
  // Prefer the binomial in the lead parenthetical ("The peanut (Arachis
  // hypogaea) ...") — for common-name-led articles that is the scientific
  // name, and a bare first pair ("coast live") is not.
  const paren = lead.match(/\(([A-Z][a-zà-ÿ]+\s+[a-zà-ÿ][\w-]*)\b/);
  if (paren && isSubjectBinomial(paren[1])) return paren[1];
  const start = lead.match(/^([A-Z][a-zà-ÿ]+\s+[a-zà-ÿ][\w-]*)\b/);
  if (start && isSubjectBinomial(start[1])) return start[1];
  // A single capitalized word is a genus/family taxon only when the lead
  // presents it as one ("Fuchsia (FEW-shə) is a genus ...", "Malpighiaceae is
  // a family ..."). Otherwise the lead is a common name ("Wild rice, also
  // called ...", "The olive (Olea europaea)") and there is no binomial to
  // scope to.
  const genus = lead.match(/^([A-Z][a-zà-ÿ]{2,})\s*(?:\(|(?:is|was)\s+(?:a|an)\s+(?:genus|family|species|subgenus|tribe)\b)/);
  if (genus) return genus[1];
  // "Erysimum, or wallflower, is a genus ..." — the appositive form still
  // presents a single capitalized word as the genus.
  const genusAppositive = lead.match(/^([A-Z][a-zà-ÿ]{2,}),\s+or\s+[^,]+,\s+(?:is|was)\s+(?:a|an)\s+(?:genus|family|species|subgenus|tribe)\b/);
  return genusAppositive ? genusAppositive[1] : '';
}

function sameTaxon(a, b) {
  const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  return norm(a) === norm(b);
}

// A capture whose name is immediately defined by a parenthetical binomial
// other than the article subject belongs to that other taxon:
// "The western sugar maple (Acer grandidentatum) ...". Comparing against the
// lead taxon keeps the article's own lead ("The peanut (Arachis hypogaea)")
// and hyphenated/author-cited forms intact.
function definesOtherTaxon(sentence, capture, subjectTaxon) {
  if (!subjectTaxon) return false;
  const m = sentence.match(new RegExp(`${escapeRegExp(capture)}\\s*\\(([A-Z][a-zà-ÿ]+\\s+[a-zà-ÿ][\\w-]*)`, 'i'));
  return !!(m && isSubjectBinomial(m[1]) && !sameTaxon(m[1], subjectTaxon));
}

// A sentence whose naming construction describes another taxon, or a product
// derived from the plant, rather than the article subject. Sentence-scoped
// (not capture-scoped) because the whole naming clause belongs to the other
// referent:
//   - "Datura stramonium (commonly known as thornapple or jimson weed)" and
//     "Malpighia emarginata, often called acerola" name the other species
//     (Atropa bella-donna, Malpighiaceae).
//   - "a species called Oenothera biennis" names a different member of the
//     genus (Oenothera villosa).
//   - "This salt substitute, also called zakankau" and "the entheogenic brew
//     known as ayahuasca" name a product, not the plant.
// Names defined by another binomial in an otherwise useful sentence
// ("... subspecies of northern sugar maple") are filtered per capture by
// definesOtherTaxon instead.
// The other binomial is validated with isSubjectBinomial so capitalized common
// names ("Black walnut, also known as ...") are not mistaken for taxa.
function isOtherTaxonSentence(sentence, subjectTaxon) {
  if (!subjectTaxon) return false;
  // A sentence whose subject is a full binomial other than the article taxon
  // describes that member species ("Erysimum crepidifolium (pale wallflower)
  // is toxic to ..." in the Erysimum genus article). Only in genus-rank
  // articles (single-word subject) so ordinary prose leads ("Common names
  // for varieties ...", "In the plant trade ...") are never mistaken for
  // binomials.
  const leadBinom = sentence.match(/^([A-Z][a-zà-ÿ]+\s+[a-zà-ÿ][\w-]*)\b/);
  if (leadBinom && isSubjectBinomial(leadBinom[1]) && !sameTaxon(leadBinom[1], subjectTaxon)
      && !/\s/.test(subjectTaxon) && subjectTaxon.length >= 4
      && /^[A-Z][a-zà-ÿ]+$/.test(subjectTaxon) && leadBinom[1].startsWith(`${subjectTaxon} `)) return true;
  // "The species Tagetes lucida, known as pericón, is used ..." — an explicit
  // species subject, even when the binomial is not parenthetical.
  const speciesSubject = sentence.match(/^The\s+species\s+([A-Z][a-zà-ÿ]+\s+[a-zà-ÿ][\w-]*)\b/);
  if (speciesSubject && isSubjectBinomial(speciesSubject[1]) && !sameTaxon(speciesSubject[1], subjectTaxon)) return true;
  const binomParen = sentence.match(/\b([A-Z][a-zà-ÿ]+\s+[a-zà-ÿ][\w-]*)\s*\([^)]*\b(?:known\s+as|called)\b/i);
  if (binomParen && isSubjectBinomial(binomParen[1]) && !sameTaxon(binomParen[1], subjectTaxon)) return true;
  const otherSpecies = sentence.match(/\b(?:species|plant|taxon|tree|shrub|herb)\s+(?:called|known\s+(?:[a-zà-ÿ]+\s+)?as)\s+(?:the\s+)?([A-Z][a-zà-ÿ]+\s+[a-zà-ÿ][\w-]*)/);
  if (otherSpecies && isSubjectBinomial(otherSpecies[1]) && !sameTaxon(otherSpecies[1], subjectTaxon)) return true;
  // A family/genus article introducing a member species and its name: "One
  // useful species in the family is Malpighia emarginata, often called
  // acerola." (Malpighiaceae). The explicit "species in/of the family" frame
  // keeps this from swallowing shared names in species articles (Dicentra's
  // related-plant "bleeding heart").
  if (/\b(?:species|member)\s+(?:in|of)\s+the\s+(?:family|genus)\b[^.]*\b(?:known\s+as|called)\b/i.test(sentence)) return true;
  if (/\b(?:acids?|brews?|teas?|dishes?|drinks?|beverages?|substitutes?|oils?|extracts?|powders?|flours?|syrups?|juices?|resins?|latex|saps?|salts?)\s*,?\s*(?:also\s+)?(?:known\s+as|called)\s+/i.test(sentence)) return true;
  return false;
}

// A naming clause whose immediate prologue is a plant PART/feature ("The bark
// has resin pockets (sometimes called pitch patches)") glosses the part, not
// the plant — the name is not a vernacular for the taxon. Requires the naming
// verb to sit inside a parenthetical: a bare "a fruit salad called haft mēwa"
// (Elaeagnus) names a preparation, not a part. The immediate clause (after
// the last comma) is checked so a part word elsewhere in the sentence can't
// veto a genuine name. Shared by R24/R51.
const PLANT_PART_WORDS = /\b(?:fruit|fruits|leaf|leaves|flower|flowers|seed|seeds|bark|root|roots|stem|stems|wood|branch|branches|foliage|nut|nuts|cone|cones|petal|petals|sap|resin|tuber|bulb|thorn|spine|husk|peel|rind|grain|kernel)\b/i;

function isPartNamingClause(sentence, index) {
  if (!isInsideParens(sentence, index)) return false;
  const prologue = sentence.slice(0, index);
  return PLANT_PART_WORDS.test(prologue.slice(prologue.lastIndexOf(',') + 1));
}

// A naming clause whose grammatical subject is a plant PART names that part,
// not the taxon: Canna indica's "where the seeds are known as hota seeds"
// (the seeds are the rattle filling). Contrast a preparation subject —
// "Smoked jujubes ... are referred to as black jujubes" (Ziziphus jujuba) —
// which is a genuine food name and carries no part word. Used by R43.
const PART_SUBJECT_NAMING = new RegExp(
  `\\b(?:the|these|those|its|their)\\s+${PLANT_PART_WORDS.source}\\s+(?:are|is|was|were)\\s+(?:also\\s+)?(?:known\\s+as|referred\\s+to\\s+as|called)\\b`,
  'i'
);

// A sentence that defines a biological mechanism/process rather than naming the
// taxon — "<Term> ( <gloss> ) is a characteristic of ...", "is a mechanism of",
// "is a mode of", etc. The parenthetical gloss is a definition of the term (e.g.
// "Anemophily (wind pollination) is a characteristic of some members this genus"
// in Thalictrum), so R5/R6c captures from it (the term and the gloss) are biology
// vocabulary, not plant common names. Detected by a closing paren followed by a
// copula, an article, a mechanism noun, and "of". The mechanism nouns are
// deliberately limited so plant-descriptor predicates ("is a green cruciferous
// vegetable", "is a type of Chinese cabbage", "is a vegetable belonging to") are
// NOT rejected. Drives the Thalictrum regression test.
function isMechanismDefinition(sentence) {
  return /\)\s+(?:is|was|are|were)\s+(?:a|an)\s+(?:characteristic|process|mechanism|mode|means|strategy|adaptation|phenomenon)\s+of\b/i.test(sentence);
}

function isPronunciationNotation(text) {
  return /\b(?:PLAT|THEW)\b/i.test(text) || /[əɛɪɒʊʌæɑɔɵʃʒθðŋɾɻɹɭɭɹɺɹɻ]/.test(text);
}

function isMeaningParen(text) {
  // Only match if the text is a pure etymology/meaning phrase (no comma-separated names)
  if (/,/.test(text)) return false;
  return /\b(?:meaning|from\s+(?:the\s+)?(?:ancient\s+)?greek|latin|derived\s+from)\b/i.test(text);
}

function isEtiologyParen(text) {
  return /\b(?:named\s+(?:after|for)|honour|homage|commemorat|eponym|in\s+reference\s+to|allusion\s+to)\b/i.test(text);
}

// Etymology-notation glosses of the form "'word'=gloss" (e.g. Delosperma
// ('delos'=evident, 'sperma'=seed)) — dictionary-style definitions of the
// name's parts, not common names. R6c captures the parenthetical as a bare
// name list; the leading quote is stripped by the pipeline, so match an
// optional leading quote before the word.
function isEtymologyGloss(name) {
  return /^[''\u2018\u2019]?[\w''\u2019-]+[''\u2018\u2019]?\s*=\s*\S+/.test(name.trim());
}

function isAbbreviatedBinomialLike(text) {
  return /^[A-Z]\.\s+[a-z]+/.test(text.trim());
}

function hasCJK(text) {
  return /[\u4e00-\u9fff\u3400-\u4dbf]/.test(text);
}

function isSubjectBinomial(subject) {
  const normalized = subject.replace(/\s*×\s*/g, ' ').trim();
  const words = normalized.split(/\s+/);
  if (words.length < 2 || words.length > 4) return false;
  if (!/^[A-Z]/.test(words[0])) return false;
  // A binomial never contains a finite verb. R1's subject span is greedy, so
  // a sentence like "Black walnut is allelopathic, releasing ... is a ..."
  // would otherwise treat the whole clause as the appositive subject.
  if (words.some((w) => /^(?:is|are|was|were|has|have|had|does|do|did|can|could|may|might|will|would|should)$/i.test(w.replace(/[.,;:)]/g, '')))) return false;
  for (let i = 1; i < words.length; i++) {
    const w = words[i].replace(/^[\s\(\)\[\]\{\}"']/, '');
    if (!/^[a-z]/.test(w)) return false;
  }
  for (let i = 1; i < words.length; i++) {
    const clean = words[i].replace(/[.,;:)]/g, '');
    if (isPlantNoun(clean)) return false;
  }
  return true;
}

// A period does not end a sentence when it follows a known abbreviation or a
// personal-name initial. Initials may be single ("John C. Frémont") or paired
// ("J. C. Frémont"); without this guard the split strands an unclosed
// parenthetical on the name (Berberis fremontii: "known by the common name
// Frémont's mahonia (after John C. Frémont)" split after "C.", capturing
// "Frémont's mahonia (after John C").
function isNonTerminalPeriod(before) {
  return /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|vs|etc|approx|ca|cf|e\.g|i\.e|viz|al|fig|vol|no|pp|pg|ed|rev|subsp|ssp|var|f|sp|syn|L)\.\s*$/.test(before)
    || /\b[A-Z]\.\s*$/.test(before);
}

function sentenceEnds(text) {
  const ends = [];
  // Split at newlines (section headers, paragraph breaks)
  const nlRe = /\n/g;
  let m;
  while ((m = nlRe.exec(text)) !== null) {
    ends.push(m.index);
  }
  // Split at sentence-ending punctuation followed by space + uppercase
  const re = /(?<=[.!?])\s+(?=[A-Z])/g;
  while ((m = re.exec(text)) !== null) {
    const before = text.slice(Math.max(0, m.index - 40), m.index + 1);
    if (!isNonTerminalPeriod(before)) {
      ends.push(m.index);
    }
  }
  // Also split at ".) " followed by uppercase (e.g. "parviflora.) However,")
  const parenRe = /\.\)\s+(?=[A-Z])/g;
  while ((m = parenRe.exec(text)) !== null) {
    ends.push(m.index + 1); // +1 to point after the dot (before the paren)
  }
  // Also split at ". (" — a parenthetical sentence following a period (e.g.
  // the Cichorium test's '...regional names. ("Cornflower" is also commonly
  // applied to Centaurea cyanus.)'). Without this, the parenthetical merges
  // into the preceding naming sentence and R25's end-anchored terminators
  // ([.;]$) never match, dropping the whole name list. Same abbreviation
  // guard as the main split so citations like "et al. (2004)" stay intact.
  const parenSentRe = /(?<=[.!?])\s+(?=\()/g;
  while ((m = parenSentRe.exec(text)) !== null) {
    const before = text.slice(Math.max(0, m.index - 40), m.index + 1);
    if (!isNonTerminalPeriod(before)) {
      ends.push(m.index);
    }
  }
  ends.sort((a, b) => a - b);
  // Deduplicate
  const unique = [];
  for (const e of ends) {
    if (unique.length === 0 || e > unique[unique.length - 1] + 1) unique.push(e);
  }
  if (unique.length === 0) return [text.length];
  return unique;
}

function getSentences(text) {
  const ends = sentenceEnds(text);
  const sentences = [];
  let start = 0;
  for (const end of ends) {
    const s = text.slice(start, end + 1).trim();
    if (s) sentences.push(s);
    start = end + 1;
    while (start < text.length && text[start] === ' ') start++;
  }
  const rest = text.slice(start).trim();
  if (rest) sentences.push(rest);
  return sentences;
}

function isInsideParens(text, index) {
  let depth = 0;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') depth--;
  }
  return depth > 0;
}

function isTaxonomicSentence(sentence, isFirst) {
  if (isFirst) return true;
  if (/^It\s/.test(sentence) || /^It's\s/.test(sentence)) return true;
  if (/^[A-Z]\.\s+[a-z]\.\s/i.test(sentence)) return true;
  if (TAXONOMIC_PREDICATE.test(sentence)) return true;
  if (/common\s+name/i.test(sentence)) return true;
  if (/vernacular\s+names?\s+among\s+(?:which|them)\b/i.test(sentence)) return true;
  if (/names?\s+(?:variously\s+)?(?:applied|used)/i.test(sentence)) return true;
  if (/referred\s+to\s+as/i.test(sentence)) return true;
  if (/(?:alternative|additional|other|local|regional)(?:\s+[A-Z][a-z]+)?(?:\s+vernacular)?\s+names?\s/i.test(sentence)) return true;
  if (/name\s+.+\s+is\s+(?:often|also|commonly|frequently|widely)\s+applied\s+to/i.test(sentence)) return true;
  // Mirrors R8's "known as" forms: pre-"known" adverb (plus "in <language>")
  // or post-"known" "colloquially".
  if (/(?:(?:commonly|generally|widely|often)\s+known|known\s+colloquially)\s+(?:in\s+[A-Za-z]+\s+)?as\b/i.test(sentence)) return true;
  if (/known\s+(?:by|as)\s/i.test(sentence)) return true;
  // Language-gloss parenthetical ("known in <lang> as X") — mirrors R6e.
  // The construction is a naming gloss regardless of surrounding prose
  // (Aegle marmelos: "... sacred trees of Hindus, (known in Sanskrit as
  // बिल्व bilva), ...").
  if (/\(\s*known\s+in\s+[A-Za-zÀ-ÿ-]+\s+as\b/i.test(sentence)) return true;
  // Bare binomial lead with a gloss paren ("Salix alba var. serica (silver
  // willow)") — mirrors R64. Case-sensitive: the capitalized lead is
  // load-bearing.
  if (/^[A-Z][a-zà-ÿ]+(?:\s+[a-zà-ÿ×.x'-]+){1,3}\s+\([^()]+\)/.test(sentence)) return true;
  // Provenance glosses ("from Verona (radicchio di Verona)") — mirrors R72.
  // No /i flag: the capitalized-words shape is load-bearing.
  if (/(?:\b[Ff]rom\s+[A-Z][\w-]*(?:\s+[A-Z][\w-]*)*|,\s*[Aa]nd\s+[A-Z][\w-]+)\s+\(/.test(sentence)) return true;
  // Narrow "called" gates mirroring R67/R70 cores — a bare
  // "(is|are) called" gate admits sentences whose "called" is incidental
  // (e.g. "...bok choy is called baby bok choy" inside a lit-gloss
  // sentence that R9b then misreads). "usually" admitted alongside "also"
  // (Kerria japonica: "the plant is usually called Yellow Rose of Texas").
  if (/(?:^|\s)The\s+(?:species|tree|plant|shrub|herb|vine|fern|grass|flower|bush|bushes)\s+(?:is|are|was|were)\s+(?:(?:also|usually)\s+)?called\b/i.test(sentence)) return true;
  if (/^Some\s+(?:[A-Za-zÀ-ÿ][\w''\u2019-]*\s+){0,2}species\s+are\s+called\b/i.test(sentence)) return true;
  if (/\bas\s+it\s+is\s+known\s+to\b/i.test(sentence)) return true;
  if (/(?:Its|Their|The)\s+(?:[A-Za-zÀ-ÿ\u0100-\u017F][\wÀ-ÿ\u0100-\u017F‘’-]*\s+){0,2}names?\s+[A-Za-zÀ-ÿ\u0100-\u017F]/i.test(sentence)) return true;
  if (/\bnames?\s+that\s+is\s+(?:now\s+)?[a-z]+\s+is\b/i.test(sentence)) return true;
  if (/^The\s+(?:fruits?|trees?|plants?|shrubs?|herbs?|flowers?|leaves?|seeds?|roots?|bark|wood|nuts?|berr(?:y|ies)|vines?|bushes)\s+[A-Za-zÀ-ÿ].+?\s+(?:is|was)\b/i.test(sentence)) return true;
  // Definite-description re-statements ("The areca palm is also used as ...",
  // "... where the areca palm is native") — mirrors R75. The plant-form head
  // noun is load-bearing: bare "The fruit is ..." part-descriptions stay out.
  if (/(?:^|,\s*|\bwhere\s+|\band\s+)the\s+[A-Za-z][\w'-]*(?:\s+[A-Za-z][\w'-]*){0,2}\s+(?:palms?|trees?|shrubs?|bushes|vines?|herbs?|grasses?|ferns?)\s+(?:is|are|was|were)\s+(?:also\s+)?(?:native|endemic|distributed|found|common|widely\s+found|cultivated|grown|used|valued|eaten|harvested)\b/i.test(sentence)) return true;
  if (/\balso\s+called\b/i.test(sentence)) return true;
  if (/\b(?:is|are)\s+(?:native|endemic|distributed|found|common|widely\s+found)\b/i.test(sentence)) return true;
  if (/\b(?:often|sometimes|frequently|usually|commonly)\s+called\b/i.test(sentence)) return true;
  // "will often be called X" — product/part naming (Quercus robur: "its
  // timber will often be called French oak, Polish oak, Slavonian oak").
  if (/\b(?:will|would|may|might|can)\s+(?:often|sometimes|usually|frequently|also)?\s*be\s+called\b/i.test(sentence)) return true;
  // Language-first naming: "In French it is called chêne pédonculé"
  // (Quercus robur). Restricted to a pronoun subject so indigenous/CJK
  // name lists handled by the section extractors stay out.
  if (/^\s*In\s+(?:the\s+)?[A-Z][a-z]+\b[^.]*?\b(?:it|they)\s+(?:is|are)\s+called\b/i.test(sentence)) return true;
  // "Southern or annual wild rice (Z. aquatica), also an annual, grows..." —
  // "X or Y (abbreviated binomial)" alternative-name constructions (R59).
  // Generalized to allow optional article "The" and capitalized second element (e.g., "Northern wild rice (Z. palustris) is ...").
  if (/^(?:The\s+)?[A-ZÀ-Ÿ][a-zà-ÿ''\u2019-]+(?:\s+[A-ZÀ-Ÿa-zà-ÿ][\w''\u2019-]*)*\s+or\s+[A-ZÀ-Ÿa-zà-ÿ][\w''\u2019-]*(?:\s+[A-ZÀ-Ÿa-zà-ÿ][\w''\u2019-]*)*\s*\([A-Z]\.\s+[a-z]+/i.test(sentence)) return true;
  // "... where it is called X" (Gunnera-style subordinate naming clause) — generalized to they/are and known as variant
  if (/\bwhere\s+(?:it|they)\s+(?:is|are)\s+(?:called|known\s+as)\b/i.test(sentence)) return true;
  // "... (hence the name X)" etymological common-name clauses
  if (/\b(?:hence|whence|thus|whereby)\s+the\s+name\b/i.test(sentence)) return true;
  // Multilingual/indigenous naming list: "The plant is called waaʼ in the Navajo
  // language, tumi in the Hopi language, and both aʼpilalu and ado꞉we in the Zuni
  // language." — unquoted "called X in the <Lang> language" (Cleomella serrulata).
  if (/called\s+.+?\s+in\s+(?:the\s+)?[A-Za-zÀ-ÿ-]+\s+language\b/i.test(sentence)) return true;
  // "<Language> word for this species is X" — "The Hawaiian word for this
  // species is kō" (Saccharum officinarum).
  if (/^The\s+[A-Z][a-z]+\s+word\s+for\s+(?:this|the)\s+(?:species|plant)\s+is\b/.test(sentence)) return true;
  // "known in English as marigolds" — language-qualified naming without an
  // adverb (Tagetes).
  if (/\bknown\s+in\s+[A-Za-z][\w-]*\s+as\b/i.test(sentence)) return true;
  // "Originally called cempōhualxōchitl, by the Nahua people" (Tagetes) —
  // historical naming lead-in.
  if (/^Originally\s+called\s+/i.test(sentence)) return true;
  // "In Ukraine, chornobryvtsi (...) are regarded as ..." — country-scoped
  // vernacular without a naming verb (Tagetes).
  if (/^In\s+[A-Z][\w-]+,\s+[a-zà-ÿ][\w''\u2019-]*\s*\([^)]*\)\s+(?:is|are)\b/.test(sentence)) return true;
  // "Serbo-Croatian uses the same word, čičak, for burdock" (Arctium).
  if (/\buses\s+the\s+same\s+word,/.test(sentence)) return true;
  // "In Norwegian burdock is borre" and "The German word for burdock is
  // Klette" (Arctium) — language-scoped copula naming.
  if (/^In\s+[A-Z][a-z]+\s+[a-zà-ÿ][\w''\u2019-]*\s+is\s+[A-Za-zÀ-ÿ]/.test(sentence)) return true;
  if (/^The\s+[A-Z][a-z]+\s+word\s+for\s+[a-zà-ÿ][\w''\u2019-]*\s+is\b/.test(sentence)) return true;
  // "The Wiradjuri people ... use the name gundhay for the species"
  // (Eucalyptus cinerea) — people-scoped naming assertion.
  if (/\buse\s+the\s+name\s+\S+\s+for\s+(?:the|this)\s+species\b/i.test(sentence)) return true;
  // "The old Roman name of the Primrose was Paralisos" (Primula vulgaris).
  if (/^The\s+(?:old|ancient|historical|former)\s+[A-Z][a-z]+\s+name\s+of\s+the\b/.test(sentence)) return true;
  // "<Name> is an archaic variant of the name" (Amaranthus's "Amarant").
  if (/^[A-Z][\w''\u2019-]+\s+(?:is|was)\s+an?\s+(?:archaic|obsolete|older|old-fashioned|alternate|alternative)\s+(?:variant|form|spelling)\s+of\s+the\s+name\b/i.test(sentence)) return true;
  // "Known to the Aztecs as huāuhtli, ..." — people-scoped historical naming.
  if (/^Known\s+to\s+the\s+[A-Z][\w-]*(?:\s+[A-Z][\w-]*)*\s+as\b/.test(sentence)) return true;
  // "... deriving from the Greek word for the tree (μουριά, mouria)" (Morus).
  if (/\b[A-Z][a-z]+\s+word\s+for\s+the\s+(?:tree|plant|species)\s*\(/.test(sentence)) return true;
  return false;
}

// Truncate a capture at the first comma that introduces a descriptive/explanatory
// clause ("also known as X, gives the tree...", "..., since this...", "..., because...").
// Descriptive continuations introduce non-name content (verbs, "the", articles+descriptors).
// A pronoun+verb continuation (", it includes ...", ", they are ...") also marks a
// new independent clause after a name — e.g. "referred to as sage, it includes two
// widely used herbs, Salvia officinalis ..." — so the name capture stops at the comma.
// A comma followed by a bare copula (", and is used ...") likewise starts a new
// clause, not another name — e.g. Okra's "referred to as quimbombó, and is used in
// dishes such as quimbombó guisado ..., a dish similar to gumbo" must stop at
// "quimbombó" so the dish description never becomes a capture.
const DESCRIPTIVE_CONTINUATION = /,\s+(?:gives|since|because|where|tastes|in\s+which|such\s+as|as\s+the|as\s+a|which\s+|that\s+the|(?:and\s+)?(?:is|are|was|were)\b|(?:and\s+)?(?:it|they|these|those)\s+(?:includes?|include|contains?|contain|produces?|produce|gives?|give|yields?|yield|has|have|is|are|was|were)\b)/i;
function truncateAtDescriptiveClause(capture) {
  const m = capture.match(DESCRIPTIVE_CONTINUATION);
  if (m) return capture.slice(0, m.index).trim();
  return capture;
}

// Truncate a capture at a "which" that sits outside any parenthetical:
// "A, B and C which all mean D" -> "A, B and C", while a "which" inside
// parens ("X (a name which is shared with hundreds of other species)")
// does not terminate — the list continues after the aside.
function truncateAtTopLevelWhich(capture) {
  let depth = 0;
  const lower = capture.toLowerCase();
  for (let i = 0; i < capture.length; i++) {
    const ch = capture[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (
      depth === 0 &&
      lower.startsWith('which', i) &&
      (i === 0 || /\s/.test(capture[i - 1])) &&
      /[\s,.;:]/.test(capture[i + 5] || '')
    ) {
      return capture.slice(0, i).trim();
    }
  }
  return capture;
}

// Strip trailing sentence punctuation from a capture and enforce a length cap.
// Returns the cleaned capture, or null when it exceeds maxLen.
function finalizeCapture(capture, maxLen) {
  const cleaned = capture.replace(/\s*[.,]\s*$/, '');
  return cleaned.length < maxLen ? cleaned : null;
}

// Record an accepted name (or a duplicate skip) into results/seenKeys and the
// optional trace. `rule` is the capture-rule label that produced the name.
function pushResult(results, seenKeys, name, trace, rule) {
  const key = name.toLowerCase();
  if (seenKeys.has(key)) {
    if (trace) trace.rejected.push({ name, rule, by: 'duplicate' });
    return;
  }
  seenKeys.add(key);
  results.push(name);
  if (trace) trace.captures.push({ name, rule });
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Leading modifiers that shorten a common name without changing its referent
// ("eastern American black walnut" → "black walnut", "eastern black walnut").
const DIRECTIONAL_MODIFIERS = new Set([
  'eastern', 'western', 'northern', 'southern', 'central',
  'american', 'european', 'african', 'asian', 'australian', 'canadian',
  'mexican', 'chinese', 'japanese', 'indian', 'pacific', 'atlantic',
]);

// Derived head forms: a multi-word name whose leading directional/demonym
// modifiers are dropped yields a shorter name, but only when the article uses
// that shorter form independently (never merely as a substring of the full
// name). "eastern American black walnut" + "Black walnut is allelopathic" →
// "black walnut"; + "the eastern black walnut overlaps" → "eastern black
// walnut" (Juglans nigra).
function addDerivedHeadForms(results, seenKeys, trace, text) {
  for (const name of [...results]) {
    const words = name.split(/\s+/);
    const modifiers = words.slice(0, -2);
    // Two or more modifier words ("eastern American black walnut") — a single
    // modifier ("western white fir") is too weak a signal to invent a head.
    if (modifiers.length < 2 || !modifiers.every((w) => DIRECTIONAL_MODIFIERS.has(w.toLowerCase()))) continue;
    // Search outside the full name itself so a dropped-modifier suffix that
    // only occurs inside the full phrase is not treated as independent usage.
    const independent = text.replace(new RegExp(escapeRegExp(name), 'gi'), ' ');
    const candidates = new Set([words.slice(-2).join(' ')]);
    for (let i = 0; i < words.length - 2; i++) {
      candidates.add(words.filter((_, j) => j !== i).join(' '));
    }
    for (const candidate of candidates) {
      if (candidate.split(/\s+/).length < 2) continue;
      const cap = candidate[0].toUpperCase() + candidate.slice(1);
      const used = new RegExp(`\\b${escapeRegExp(cap)}\\b`).test(independent)
        || new RegExp(`\\b[Tt]he\\s+${escapeRegExp(candidate)}\\b`).test(independent);
      if (used) pushResult(results, seenKeys, candidate, trace, 'head-form');
    }
  }
}

// Derived compound-head forms: a name whose last word is a closed compound
// ending in a plant-form noun ("broom forkmoss" → "fork" + "moss") yields the
// simpler compound head ("broom moss") only when the article independently
// uses that shorter form as a name (capitalized, or after a definite article).
// Dicranum scoparium names "the broom forkmoss" in the lead and re-uses
// "Broom moss grows in clumps ..." in body prose; without the independent-use
// check the shortened form would just be an invention.
const COMPOUND_HEAD_BASES = new Set([
  'moss', 'fern', 'grass', 'tree', 'shrub', 'herb', 'vine', 'palm', 'weed',
  'wort', 'flower', 'lily', 'sedge', 'rush', 'reed', 'bush', 'cactus',
  'orchid', 'clover',
]);

function addCompoundHeadForms(results, seenKeys, trace, text) {
  for (const name of [...results]) {
    const words = name.split(/\s+/);
    if (words.length < 2) continue;
    const last = words[words.length - 1].toLowerCase();
    const base = [...COMPOUND_HEAD_BASES].find((b) => last.length > b.length && last.endsWith(b));
    if (!base) continue;
    const candidate = [...words.slice(0, -1), base].join(' ');
    const cap = candidate[0].toUpperCase() + candidate.slice(1);
    const used = new RegExp(`\\b${escapeRegExp(cap)}\\b`).test(text)
      || new RegExp(`\\bthe\\s+${escapeRegExp(candidate)}\\b`).test(text);
    if (used) pushResult(results, seenKeys, candidate, trace, 'compound-head');
  }
}

// A genus/family article that uses the taxon name as a lowercase common noun
// ("The fuchsias are most closely related to ...", Fuchsia) contributes that
// vernacular form. Only for single-word lead taxa; the case-sensitive match
// keeps the capitalized scientific name out.
function addGenusVernacular(subjectTaxon, results, seenKeys, trace, text) {
  if (!subjectTaxon || /\s/.test(subjectTaxon)) return;
  const base = subjectTaxon.toLowerCase();
  const re = new RegExp(`\\b${escapeRegExp(base)}(?:e?s)?\\b`, 'g');
  let m;
  while ((m = re.exec(text)) !== null) {
    // Skip etymological/nomenclatural mentions ("derives from Latin salvia",
    // "The Latin form amaranthus") — the etymon is not a vernacular usage.
    const before = text.slice(Math.max(0, m.index - 30), m.index).toLowerCase();
    if (/\b(?:(?:latin|greek|neo-latin|ancient\s+greek)\s+(?:form|name|word|spelling|term)|latin|greek|neo-latin|ancient\s+greek|scientific\s+name|botanical\s+name|from|derives?\s+from|borrowed\s+from)\s+$/.test(before)) continue;
    pushResult(results, seenKeys, base, trace, 'genus-vernacular');
    return;
  }
}

// `captures` is an array of { rule, capture } tuples (one per pushed capture,
// including whole sentences for section-based extraction). Runs each capture
// through the junk classifiers and records every decision on the trace.
// `sentence` is the source sentence for sentence-level caps (null for section
// callers that already pass the sentence as capture); used for capture-level
// classifiers like family-restatement that need sentence context.
function addNames(captures, results, seenKeys, trace, sentence = null, subjectTaxon = null) {
  for (const { rule, capture, allowBinomialLike, allowPhonetic } of captures) {
    if (!capture || !capture.trim()) continue;
    // A name defined by its own parenthetical binomial belongs to that
    // binomial, not to the article subject ("The western sugar maple (Acer
    // grandidentatum) ..."). Capture-level so the rest of the sentence can
    // still yield the subject's own name ("... subspecies of northern sugar
    // maple").
    if (sentence && definesOtherTaxon(sentence, capture, subjectTaxon)) {
      if (trace) trace.rejected.push({ name: capture, rule, by: 'other-taxon-definition' });
      continue;
    }
    // Capture-level: family-name restatements (e.g. "family Fabaceae or commonly
    // known as legume or bean family") are taxonomic synonyms of the family,
    // not species common names. Centralized here so R8/R14/etc don't each need
    // a guard; covers the Vicia/Rutaceae clash.
    if (sentence && isFamilyRestatement(sentence)) {
      if (trace) trace.rejected.push({ name: capture, rule, by: 'family-restatement' });
      continue;
    }
    // Sentences that explicitly state the names belong to a different taxon
    // (e.g. "Valeriana rubra, red valerian, ... is also sometimes referred to as ... but is a different species.")
    // should not contribute names to the current taxon's alias list.
    if (sentence && /but\s+is\s+a\s+different\s+species/i.test(sentence)) {
      if (trace) trace.rejected.push({ name: capture, rule, by: 'different-species' });
      continue;
    }
    // Sentences that define a biological mechanism ("X (gloss) is a
    // characteristic of ...") yield biology vocabulary, not plant common names.
    if (sentence && isMechanismDefinition(sentence)) {
      if (trace) trace.rejected.push({ name: capture, rule, by: 'mechanism-definition' });
      continue;
    }
    // Sentences describing another plant taxon and its names ("Coleus
    // amboinicus, known as Cuban oregano, ..., is also of the mint family").
    if (sentence && isOtherTaxonDescription(sentence)) {
      if (trace) trace.rejected.push({ name: capture, rule, by: 'other-taxon-description' });
      continue;
    }
    // Whole-capture pronunciation check: reject only when the capture has no
    // commas, so comma-separated native-language name lists like "manoomin,
    // mnomen, psíŋ, Canada rice, Indian rice, or water oats" survive to the
    // per-segment classifiers (where "psíŋ" passes via the IPA allowance).
    if (isPronunciationNotation(capture) && !/,/.test(capture)) {
      if (trace) trace.rejected.push({ name: capture, rule, by: 'isPronunciationNotation' });
      continue;
    }
    if (isMeaningParen(capture)) {
      if (trace) trace.rejected.push({ name: capture, rule, by: 'isMeaningParen' });
      continue;
    }
    // Reject provenance/descriptive captures wholesale (e.g. "from the Amur River region...")
    if (/^(?:from\s+the|where\s+the|it\s+occurs\s+in|in\s+(?:northeastern|southern|northern|western|eastern|central)|native\s+to|prevalent\s+in)/i.test(capture)) {
      if (trace) trace.rejected.push({ name: capture, rule, by: 'provenance' });
      continue;
    }
    // Captures spanning a relative-clause boundary ("the fruit of which is
    // commonly called ...") — the "of which" belongs to the plant part,
    // and segment cleaning downstream mangles the span into fragments
    // ("fruit of"). Dedicated rules (R22) handle this sentence shape.
    if (/of\s+which\b/i.test(capture)) {
      if (trace) trace.rejected.push({ name: capture, rule, by: 'of-which-relative' });
      continue;
    }
    const names = extractNamesFromCapture(capture, trace, rule, { allowBinomialLike, allowPhonetic });
    for (const name of names) {
      if (isGenericJunk(name)) { if (trace) trace.rejected.push({ name, rule, by: 'isGenericJunk' }); continue; }
      if (isGeographicJunk(name)) { if (trace) trace.rejected.push({ name, rule, by: 'isGeographicJunk' }); continue; }
      if (isProcedural(name)) { if (trace) trace.rejected.push({ name, rule, by: 'isProcedural' }); continue; }
      if (isOtherOrganismJunk(name)) { if (trace) trace.rejected.push({ name, rule, by: 'isOtherOrganismJunk' }); continue; }
      if (isTaxonRankRef(name)) { if (trace) trace.rejected.push({ name, rule, by: 'isTaxonRankRef' }); continue; }
      if (isHumanJunk(name)) { if (trace) trace.rejected.push({ name, rule, by: 'isHumanJunk' }); continue; }
      if (isClimateJunk(name)) { if (trace) trace.rejected.push({ name, rule, by: 'isClimateJunk' }); continue; }
      if (isLatinJunk(name)) { if (trace) trace.rejected.push({ name, rule, by: 'isLatinJunk' }); continue; }
      if (isEtymologyGloss(name)) { if (trace) trace.rejected.push({ name, rule, by: 'isEtymologyGloss' }); continue; }
      if (hasCJK(name)) { if (trace) trace.rejected.push({ name, rule, by: 'hasCJK' }); continue; }
      pushResult(results, seenKeys, name, trace, rule);
    }
  }
}

function extractSection(text, header) {
  const re = new RegExp(`={2,}\\s*${header}\\s*={2,}`, 'i');
  const match = text.match(re);
  if (!match) return '';
  const start = match.index + match[0].length;
  const after = text.slice(start);
  const nextSection = after.match(/\n={2,}\s/);
  return nextSection ? after.slice(0, nextSection.index) : after;
}

// Extract quoted names that are followed by "in <Language>" or
// "in (<Language>)" — signals indigenous/multilingual common names
// in naming sentences like "called 'X' in the Western Mono language".
function extractQuotedLanguageNames(sentence) {
  const results = [];
  const seenKeys = new Set();
  const re = /['"\u2018\u2019]([^'"\u2018\u2019]+)['"\u2018\u2019]\s+(?:in\b|\([^)]*language[^)]*\))/gi;
  let m;
  while ((m = re.exec(sentence)) !== null) {
    const name = m[1].trim();
    if (!name) continue;
    if (isGenericJunk(name)) continue;
    if (isGeographicJunk(name)) continue;
    if (isProcedural(name)) continue;
    const key = name.toLowerCase();
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      results.push(name);
    }
  }
  return results;
}

// Extract romanized names glossed by a CJK parenthetical in a naming
// sentence — "are called mùguā (木瓜)", "and the fruit mogwa (모과; …)".
// The name is anchored to a naming verb ("called") or a list connector
// ("and the fruit") so the lazy capture can't swallow the whole sentence.
// Mirrors extractQuotedLanguageNames' classifier checks (generic/geographic/
// procedural only — no phonetic-only rejection, since romanized glosses
// like "mùguā" carry diacritics and would otherwise be dropped).
function extractCjkAnnotatedNames(sentence) {
  const results = [];
  const seenKeys = new Set();
  const re = /(?:is|are|was|were)\s+(?:commonly|sometimes|often|frequently|usually|also\s+)?(?:called|named)\s+([A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F' -]{1,40}?)\s*\(\s*[\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af]|(?:and|or)\s+(?:the\s+)?(?:fruit|tree|plant|species|flower|leaf|leaves|seed|bark|root)\s+(?!is|are|was|were)([A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F' -]{1,40}?)\s*\(\s*[\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af]/gi;
  let m;
  while ((m = re.exec(sentence)) !== null) {
    const raw = (m[1] || m[2] || '').trim();
    const name = stripArticle(raw).trim();
    if (!name || name.length > 40) continue;
    if (isGenericJunk(name)) continue;
    if (isGeographicJunk(name)) continue;
    if (isProcedural(name)) continue;
    if (hasCJK(name)) continue;
    const key = name.toLowerCase();
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      results.push(name);
    }
  }
  return results;
}

function _extractWikipediaCommonNames(text, trace) {
  if (!text || !text.trim()) return [];

  const results = [];
  const seenKeys = new Set();
  const normalized = text.replace(/\r\n/g, '\n').replace(/\n+/g, '\n').replace(/[ \t]+/g, ' ').trim();

  // Expand parenthetical example lists: "(e.g. X, Y)" → ", X, Y"
  // This converts example parentheticals into inline name lists that the
  // sentence-level rules can capture naturally.
  const processed = normalized.replace(/\(\s*e\.g\.?\s+([^()]+?)\)/g, ', $1');

  const sentences = getSentences(processed);
  const isFirst = new Set();
  if (sentences.length > 0) isFirst.add(sentences[0]);
  const subjectTaxon = sentences.length > 0 ? subjectTaxonFromLead(sentences[0]) : '';

  // --- Section-based extraction ---
  const commonSection = extractSection(processed, 'Common names');
  if (commonSection) {
    const commonSentences = getSentences(commonSection);
    for (const s of commonSentences) {
      // Handle "The name X is often applied" directly
      const nameApplied = s.match(/(?:the\s+)?name\s+(.+?)\s+is\s+(?:often|also|commonly|frequently|widely)\s+applied\s+to/i);
      if (nameApplied) {
        pushResult(results, seenKeys, nameApplied[1].trim(), trace, 'Section:Common names');
      }
      // Check for quoted indigenous-language names and CJK-annotated romanized
      // names first; when either is found, skip the whole-sentence comma-split
      // fallback (which would otherwise leak sentence-fragment junk).
      const quotedNames = extractQuotedLanguageNames(s);
      const cjkNames = extractCjkAnnotatedNames(s);
      if (quotedNames.length > 0 || cjkNames.length > 0) {
        for (const name of quotedNames) {
          pushResult(results, seenKeys, name, trace, 'Section:Common names:quoted');
        }
        for (const name of cjkNames) {
          pushResult(results, seenKeys, name, trace, 'Section:Common names:cjk');
        }
      } else {
        addNames([{ rule: 'Section:Common names', capture: s }], results, seenKeys, trace, s);
      }
    }
  }
  const namesSection = extractSection(processed, 'Names');
  if (namesSection) {
    const namesSentences = getSentences(namesSection);
    for (const s of namesSentences) {
      if (/common\s+name/i.test(s) || /(?:called|known|named|referred)/i.test(s) || /names?\s+(?:include|are|for)/i.test(s) || /the\s+name\s+.+\s+is\s+(?:often\s+)?applied/i.test(s)) {
        // Handle "The name X is often applied" directly
        const nameApplied = s.match(/the\s+name\s+(.+?)\s+is\s+(?:often\s+)?applied/i);
        if (nameApplied) {
          pushResult(results, seenKeys, nameApplied[1].trim(), trace, 'Section:Names');
        }
        // Check for quoted indigenous-language names and CJK-annotated romanized
        // names first; when either is found, skip the whole-sentence comma-split
        // fallback (which would otherwise leak sentence-fragment junk).
        const quotedNames = extractQuotedLanguageNames(s);
        const cjkNames = extractCjkAnnotatedNames(s);
        if (quotedNames.length > 0 || cjkNames.length > 0) {
          for (const name of quotedNames) {
            pushResult(results, seenKeys, name, trace, 'Section:Names:quoted');
          }
          for (const name of cjkNames) {
            pushResult(results, seenKeys, name, trace, 'Section:Names:cjk');
          }
        } else {
          addNames([{ rule: 'Section:Names', capture: s }], results, seenKeys, trace, s);
        }
      }
    }
  }

  // "Selected species" lists individual species with their own common names
  // (e.g., "Callicarpa japonica (Japanese beautyberry)"). Those names are
  // species-level, not genus-level, so skip sentences that fall inside that
  // section to avoid polluting genus aliases (e.g., "Murasakishikibu" for
  // C. japonica should not become a Callicarpa genus alias). Do NOT skip
  // generic "Species" sections — e.g., Zizania's "Species" section lists
  // Northern/Southern/Manchurian wild rice which ARE expected as genus-level
  // aliases in the test suite (wild rice types).
  const selectedSpeciesSection = extractSection(processed, 'Selected species');
  const selectedSpeciesSentences = selectedSpeciesSection ? new Set(getSentences(selectedSpeciesSection)) : new Set();

  // "See also" entries are cross-references to other taxa, never aliases for
  // the subject ("Schizachyrium scoparium (little bluestem)" under
  // Andropogon gerardi).
  const seeAlsoSection = extractSection(processed, 'See also');
  const seeAlsoSentences = seeAlsoSection ? new Set(getSentences(seeAlsoSection)) : new Set();

  // --- Sentence-by-sentence pattern matching ---
  // ─── RULE INDEX (construction → rule; category banners below) ─────────────
  // Sentence-open constructions:      R1, R2, R3, R4, R4b, R4c, R4d, R5, R5b, R5c, R33, R37, R38, R44, R53, R56, R57, R59, R60
  // "known as / called / referred to": R7, R8, R8b, R8c, R9, R10, R11, R11b, R11c, R11d, R11e,
  //                                    R15, R16, R21, R23, R24, R25, R25b, R26, R30, R39, R41, R43, R46, R58, R63, R65, R67, R68, R94
  // Parenthetical glosses:            R6, R6b, R6b2, R6c, R6d, R6e, R28, R29, R36, R47, R64, R72, R84, R85
  // Common-name list constructions:   R12, R13, R14, R18, R19, R20, R32, R32b, R34, R35, R35b, R54
  // Misc / special-case:              R17, R22, R31, R40, R42, R45, R66, R69, R70, R71, R73, R74, R75, R81, R82, R83, R86, R87, R88, R89, R90, R91, R92, R93
  // No-ops (handled elsewhere):       R27, R40, R42, R45
  // ──────────────────────────────────────────────────────────────────────────
  let anaphoricOtherTaxon = null;
  for (const sentence of sentences) {
    // Track a member-species binomial introduced as a sentence subject so a
    // follow-up anaphoric naming sentence ("Historically, it was often called
    // ...") stays scoped to it. Reset at section boundaries.
    if (/^\s*={2,}/.test(sentence)) anaphoricOtherTaxon = null;
    const anaphoricTarget = anaphoricOtherTaxon;
    const sentenceBinom = sentence.match(/^([A-Z][a-zà-ÿ]+\s+[a-zà-ÿ][\w-]*)\s+(?:is|was|are|were)\b/);
    if (sentenceBinom && isSubjectBinomial(sentenceBinom[1])) {
      anaphoricOtherTaxon = sameTaxon(sentenceBinom[1], subjectTaxon) ? null : sentenceBinom[1];
    } else {
      // Only the sentence immediately after the member-species statement
      // inherits its scope; anything further must not stay suppressed.
      anaphoricOtherTaxon = null;
    }
    // Skip species-list sections for genus alias extraction
    if (selectedSpeciesSentences.has(sentence)) {
      if (trace) trace.skippedSentences.push({ sentence });
      continue;
    }
    // Skip "See also" cross-references (other taxa, not aliases).
    if (seeAlsoSentences.has(sentence)) {
      if (trace) trace.skippedSentences.push({ sentence });
      continue;
    }
    const first = isFirst.has(sentence);
    if (!isTaxonomicSentence(sentence, first)) {
      if (trace) trace.skippedSentences.push({ sentence });
      continue;
    }

    // Skip sentences that attribute common names to a specific species rather
    // than to the taxon the note is about (e.g. "The yucca, specifically
    // Yucca gigantea, ... is known as flor de izote").
    if (/\b(?:[Ss]pecifically|namely)\s+[A-Z][a-zà-ÿ]*\s+[a-zà-ÿ]+/.test(sentence)) {
      if (trace) trace.skippedSentences.push({ sentence });
      continue;
    }

    // A naming sentence whose subject is an abbreviated binomial ("V. condensata
    // is commonly known as X") attributes those names to that specific species,
    // not to the broader taxon (e.g. genus) the note describes. Claytonia's
    // "C. perfoliata is called 'piyada̠'" is unaffected — it is captured by the
    // section-based quoted-language extractor, not this loop.
    if (/(?:^|,\s*)[A-Z]\.\s+[a-z][a-z-]*\s+(?:is|are|was|were)\s+(?:commonly|generally|widely)?\s+known\s+as\b/i.test(sentence)) {
      if (trace) trace.skippedSentences.push({ sentence });
      continue;
    }

    // "Common names for these/those species" uses a deictic reference to species
    // enumerated earlier in the article, so the names are species-scoped, not
    // genus-scoped (e.g. "Common names for these species include bitterleaf...").
    if (/common\s+names?\s+for\s+(?:these|those)\s+species\b/i.test(sentence)) {
      if (trace) trace.skippedSentences.push({ sentence });
      continue;
    }

    // A sentence whose subject is a cultivar generically ("the most common
    // cultivar is known as ...", "a cultivar is known as ...") yields cultivar
    // names, not species common names. Skip those. (Specific "X, a cultivar,
    // also known as Y" sentences are NOT skipped, so Y is still captured.)
    if (/\b(?:the\s+most\s+common\s+cultivar|a\s+cultivar\s+is|the\s+cultivar\s+is)\b/i.test(sentence)) {
      if (trace) trace.skippedSentences.push({ sentence });
      continue;
    }

    // "…another specimen, called the 'Kongeegen' ('Kings Oak'), … grows in
    // Jægerspris, Denmark" — the naming construction's subject is an
    // individual organism (a famous specimen tree), so both the individual's
    // name and its locality are junk for the taxon note. Mirrors the
    // reviewer's "never add individual specimen trees" rule (Quercus robur
    // review gap: "Kongeegen" [cultivar] + "Denmark" [geographic]).
    if (/\b(?:specimen|individual)(?:s)?\s*,\s+(?:also\s+)?(?:known\s+as|called)\b/i.test(sentence)) {
      if (trace) trace.skippedSentences.push({ sentence });
      continue;
    }

    // An anaphoric naming sentence ("Historically, it was often called X",
    // "It is also known as Y") after a sentence that introduced another
    // binomial belongs to that member species (Agrostis' "Creeping bent"
    // section: Orcheston long grass names A. stolonifera, not the genus).
    if (anaphoricTarget
        && /^(?:It|They|Historically|Traditionally|Currently|Today|Formerly|Previously|In\s+the\s+past)\b/i.test(sentence)
        && /\b(?:called|known\s+as|referred\s+to\s+as)\b/i.test(sentence)) {
      if (trace) trace.skippedSentences.push({ sentence });
      continue;
    }

    // Names attached to another taxon or to a plant product ("Datura
    // stramonium (commonly known as thornapple)", "This salt substitute, also
    // called zakankau") do not belong to the article subject.
    if (isOtherTaxonSentence(sentence, subjectTaxon)) {
      if (trace) trace.skippedSentences.push({ sentence });
      continue;
    }

    const caps = [];

    // ─── Sentence-open constructions ─────────────────────────────────────
    // R1: Leading appositive — "Genus species, <names>, is/was a..."
    const r1 = sentence.match(/^([A-ZÀ-Ÿ][\w.''\u2019×-]+(?:\s+[×\w.''\u2019×-]+){0,3})(?:\s*\([^)]*\))?,\s+(.+?)(?:\s+(?:is|was)\s+(?:a|an|the|some|one)\b)/i);
    if (r1) {
      const subject = r1[1];
      const nameList = r1[2];
      // Reject prepositional/framing subjects ("In the other half", "In particular")
      // so non-appositive commas aren't mistaken for common-name lists.
      const prepositionalSubject = /^(?:in|on|at|of|for|with|as|by|to|from|while|although|though|because|since|when|where|if|despite|unlike|among|between|during|throughout|including|such)\s+/i;
      // Reject disease/pathogen appositives ("Botrytis cinerea, or gray mold,
      // is a common fungal infection of...") — the alias names a disease of
      // the plant, not the plant itself.
      const diseaseRemainder = /\b(?:fungal|bacterial|viral|infection|disease|pathogen)\b/i.test(sentence.slice(r1[0].length));
      if ((isSubjectBinomial(subject) || /^The\s+/i.test(subject)) && !prepositionalSubject.test(subject) && !diseaseRemainder) {
        // Etymology glosses restate the Latin term being defined ("The genus
        // name, Parthenocissus, is a Latinisation of ..." — Parthenocissus
        // quinquefolia): a lone capitalized word in appositive position
        // there is the Latin name, never a vernacular. Genuine R1
        // vernacular lists are lowercase-led or multi-word, so the guard
        // requires both the single-capitalized-word shape and the
        // Latinisation predicate in the sentence.
        const etymologyLatin = /^[A-ZÀ-Ÿ][\w''\u2019-]*,?\s*$/.test(nameList) && /\blatinis(?:ation|ation)\b/i.test(sentence);
        if (etymologyLatin) {
          if (trace) trace.rejected.push({ name: nameList.replace(/,\s*$/, '').trim(), rule: 'R1', by: 'etymology-latin' });
        } else {
          caps.push({ rule: 'R1', capture: nameList });
        }
      }
    }

    // R76: family/group appositive with a definite article — "Gesneriaceae,
    // the gesneriad family, is a family of flowering plants...". R1 matches
    // this shape but isSubjectBinomial rejects the "the"-led appositive, so
    // the name is dropped. The ", the <name>, is/was a <rank>" frame keeps
    // non-appositive commas out (name assertions in appositive position —
    // never an incidental comma clause).
    const r76 = sentence.match(/^[A-ZÀ-Ÿ][\w.''\u2019×-]+(?:\s+[×\w.''\u2019×-]+){0,3}(?:\s*\([^)]*\))?,\s+the\s+([A-Za-zÀ-ÿ][\w''\u2019-]*(?:\s+[A-Za-zÀ-ÿ][\w''\u2019-]*){0,4}?)\s*,?\s+(?:is|was|are|were)\s+(?:a|an|the)\s+(?:family|genus|species|subfamily|tribe|order|class|division)\b/);
    if (r76) {
      // Reject disease/pathogen appositives, mirroring R1.
      const diseaseRemainder = /\b(?:fungal|bacterial|viral|infection|disease|pathogen)\b/i.test(sentence.slice(r76[0].length));
      if (!diseaseRemainder) caps.push({ rule: 'R76', capture: r76[1] });
    }

    // R2: "X or Y is a..." — alternative name at sentence start
    const r2 = sentence.match(/^([A-ZÀ-Ÿ][\w.''-]+(?:\s+[\w.''-]+){0,3})\s+or\s+(.+?)(?:\s+(?:is|was)\s+(?:a|an|the|some|one)\b)/i);
    if (r2) {
      // A parenthetical scientific gloss may sit between the alternative name
      // and the copula: "Tatsoi or tat soi (Brassica rapa subsp. narinosa ...)
      // is an Asian variety" (Tatsoi). The gloss is not a common name.
      const r2Alt = r2[2].replace(/\s*\([^)]*\)\s*$/, '').trim();
      if (isSubjectBinomial(r2[1])) {
        if (r2Alt) caps.push({ rule: 'R2', capture: r2Alt });
      } else if (isSubjectBinomial(r2Alt)) {
        // Reverse lead: "The shortleaf pine or Pinus echinata is a species..."
        // names the taxon in the first slot and gives the binomial in the
        // second. Capture the common name (article stripped); the binomial
        // check keeps "A or B" common-name pairs out of this branch.
        const leadName = stripArticle(r2[1]).trim();
        if (leadName && !isAbbreviatedBinomialLike(leadName) && !isGenericJunk(leadName)) {
          caps.push({ rule: 'R2', capture: leadName });
        }
      } else if (
        // "Tatsoi or tat soi is an Asian variety..." — neither slot is a
        // binomial, so both are vernacular names of the article subject.
        // Restricted to the lead sentence (later prose "X or Y is a..." is
        // usually descriptive: "the fruit or seed is a...") and to slots that
        // read as names rather than determiner-led noun phrases.
        first &&
        !/^(?:the|a|an|its|their|his|her|this|that|these|those|it|they)\b/i.test(r2[1]) &&
        isNameLike(r2[1]) &&
        isNameLike(r2Alt)
      ) {
        caps.push({ rule: 'R2', capture: stripArticle(r2[1]).trim() });
        caps.push({ rule: 'R2', capture: r2Alt });
      }
    }

    // R3: "The X (Binomial), also called/known as..." — leading name + parenthetical binomial + alias
    const r3 = sentence.match(/^(The\s+.+?)\s+\(([A-Z][a-z]+\s+[a-z]+[^)]*)\)\s*(?:,\s*)?(also\s+(?:called|known\s+as))\s+(.+?)(?:\s+is\b|$)/i);
    if (r3) {
      const leadName = stripArticle(r3[1]).trim();
      const genericSubjects = /^(?:olive|onion|pine|oak|elm|maple|palm|ivy|rose|lily|poplar|birch|cedar|fir|spruce|willow|ash|beech|cherry|apple|pear|plum|fig|grape|berry|nut|bean|pea|corn|rice|wheat|barley|oat|rye|cane|reed|bamboo|grass|fern|moss|algae|flower|tree|shrub|herb|plant|vine|bush|cactus|orchid|tulip|daisy|iris|lilac|jasmine|magnolia|eucalyptus|acacia|thistle)$/i;
      if (leadName && !isAbbreviatedBinomialLike(leadName) && !genericSubjects.test(leadName)) {
        caps.push({ rule: 'R3', capture: leadName });
      }
      caps.push({ rule: 'R3', capture: r3[4] });
    }

    // R4: "The X (Binomial) is..." — leading common name only
    const r4 = sentence.match(/^(The\s+)(.+?)\s+\(([A-Z][a-z]+\s+[a-z]+[^)]*?)\)\s+(?:is|was|are|were)/i);
    if (r4 && !r3) {
      const leadName = r4[2].trim();
      const parenContent = r4[3].trim();
      // The parenthetical must be a proper binomial (capitalized genus), not a
      // descriptive aside like "(felled in 2015 at approximately 316 years old)"
      // (the /i flag lets the regex match lowercase, so require an uppercase start)
      if (!/^[A-ZÀ-Ÿ]/.test(parenContent)) {
        if (trace) trace.rejected.push({ name: parenContent, rule: 'R4', by: 'non-binomial-paren' });
      } else {
        // If parenthetical contains a quoted common name, extract it
        const quotedName = parenContent.match(/["']([^"']+)["']/);
        if (quotedName) {
          caps.push({ rule: 'R4', capture: quotedName[1].trim() });
        }
        // Reject single-word generic subjects (e.g. "olive" in "The olive (botanical name...)")
        const genericSubjects = /^(?:olive|onion|pine|oak|elm|maple|palm|ivy|rose|lily|poplar|birch|cedar|fir|spruce|willow|ash|beech|cherry|apple|pear|plum|fig|grape|berry|nut|bean|pea|corn|rice|wheat|barley|oat|rye|cane|reed|bamboo|grass|fern|moss|algae|flower|tree|shrub|herb|plant|vine|bush|cactus|orchid|tulip|daisy|iris|lilac|jasmine|magnolia|eucalyptus|acacia|thistle)$/i;
        // The lead must be one noun phrase, not a clause: a semicolon or finite
        // verb before the paren means an earlier referent ("The state flower
        // of Minnesota is the showy lady's slipper (Cypripedium reginae); the
        // pink lady's slipper (Cypripedium acaule) is ..." — pink lady's
        // slipper is a member species, not a Cypripedioideae alias).
        const clauseLead = /;|\b(?:is|are|was|were|has|have|had)\b/.test(leadName);
        if (leadName && !clauseLead && !isAbbreviatedBinomialLike(leadName) && leadName.length > 1 && !genericSubjects.test(leadName)) {
          caps.push({ rule: 'R4', capture: leadName });
        }
      }
    }

    // R4b: "The X (Binomial L., ...) is..." or "The X (Binomial L., ...), also known as Y, is..."
    // (R4b's broad ", clause," tail is only safe because the paren must carry an author citation "L.")
    const r4b = sentence.match(/^(The\s+)(.+?)\s+\(([A-Z][a-z]+\s+[a-z]+\s+L\.[^)]*)\)(?:\s*,\s*[^,]+)?\s*,?\s+(?:is|was|are|were)/i);
    if (r4b && !r4 && !r3) {
      const leadName = r4b[2].trim();
      const parenContent = r4b[3].trim();
      // Extract quoted common name
      const quotedName = parenContent.match(/["']([^"']+)["']/);
      if (quotedName) {
        caps.push({ rule: 'R4b', capture: quotedName[1].trim() });
      }
      // Reject single-word generic subjects
      const genericSubjects = /^(?:olive|onion|pine|oak|elm|maple|palm|ivy|rose|lily|poplar|birch|cedar|fir|spruce|willow|ash|beech|cherry|apple|pear|plum|fig|grape|berry|nut|bean|pea|corn|rice|wheat|barley|oat|rye|cane|reed|bamboo|grass|fern|moss|algae|flower|tree|shrub|herb|plant|vine|bush|cactus|orchid|tulip|daisy|iris|lilac|jasmine|magnolia|eucalyptus|acacia|thistle)$/i;
      if (leadName && !isAbbreviatedBinomialLike(leadName) && leadName.length > 1 && !genericSubjects.test(leadName)) {
        caps.push({ rule: 'R4b', capture: leadName });
      }
    }

    // R4c: "X (etymology), or Y, is a Z" — leading name with parenthetical etymology + alternative name
    const r4c = sentence.match(/^([A-ZÀ-Ÿ][\w''\u2019-]+)\s+\([^)]*(?:\([^)]*\)[^)]*)*(?:meaning|from|derived|Greek|Latin|ancient)[^)]*(?:\([^)]*\)[^)]*)*\)\s*,?\s*or\s+(.+?)\s*,?\s*(?:is|was|are)/i);
    if (r4c && !r4 && !r3) {
      caps.push({ rule: 'R4c', capture: r4c[2] });
    }

    // R4d: "X is a genus of plants commonly known as Y" — lead name at sentence start
    const r4d = sentence.match(/^([A-ZÀ-Ÿ][\w''\u2019-]+)\s+(?:is|was)\s+(?:a|an)\s+(?:genus|species|family|plant|tree|shrub)\s+of\s+(?:plants?\s+)?(?:commonly|generally|widely)\s+known\s+as/i);
    if (r4d && !r4 && !r3 && !r4c) {
      // The lead is a vernacular name only when the sentence itself glosses
      // it with alternative names ("Hosta (also known as hostas, ...) is a
      // genus of plants commonly known as hostas"). A bare "X is a genus of
      // plants commonly known as Y" lead states X's scientific name, not a
      // common name (Amaranthus review-gap removal).
      const leadGloss = new RegExp(`^${escapeRegExp(r4d[1])}\\s*\\([^)]*\\b(?:also\\s+|commonly\\s+|generally\\s+|widely\\s+)?known\\s+as\\b`, 'i');
      if (leadGloss.test(sentence)) {
        caps.push({ rule: 'R4d', capture: r4d[1] });
      } else if (trace) {
        trace.rejected.push({ name: r4d[1], rule: 'R4d', by: 'scientific-lead' });
      }
    }

    // R5: "X (Binomial) is..." — no article (common name before parenthetical)
    // Only match when the parenthetical starts with a proper binomial (not "also known as")
    const r5 = sentence.match(/^([A-ZÀ-Ÿ][\w''\u2019-]+(?:\s+[\w''\u2019-]+){0,3})\s+\(([A-Z][a-z]+\s+[a-z]+[^)]*|[A-Z]\.\s+[a-z]+[^)]*)\)\s+(?:is|was|are|were)/i);
    if (r5) {
      const parenContent = r5[2].trim();
      // If parenthetical starts with naming markers, fall through to R5b
      if (/^(?:also|commonly|generally|widely|known|called|named|syn\.?|botanical)\s/i.test(parenContent)) {
        // Fall through to R5b
      } else {
        const lead = r5[1];
        const words = lead.split(/\s+/);
        // Reject article-led subjects (e.g. "The olive")
        if (/^(?:The|A|An)\s+/i.test(lead)) { /* skip, handled by R4 */ }
        else if (words.length >= 2 && !/^[A-Z]\.\s/.test(lead)) {
          // Skip "X or Y (abbrev.)" alternative-name constructions, which R59 handles
          if (/\s+or\s+/i.test(lead)) { /* skip, handled by R59 */ }
          // Accept if it's not a Latin binomial (common names like "Spanish moss" OK)
          else if (!isSubjectBinomial(lead)) {
            caps.push({ rule: 'R5', capture: lead });
          } else {
            // For binomial-like subjects, check epithet blocklist
            const epithetBlock = /^(?:fruit|leaf|tree|bark|root|seed|flower|wood|plant|moss)$/i;
            if (!epithetBlock.test(words[words.length - 1])) {
              caps.push({ rule: 'R5', capture: lead });
            }
          }
        }
        else if (words.length === 1 && !/^[A-Z]\.\s/.test(lead)) {
          // Single-word common names like "Cauliflower" before a binomial parenthetical
          const genericSubjects = /^(?:olive|onion|pine|oak|elm|maple|palm|ivy|rose|lily|poplar|birch|cedar|fir|spruce|willow|ash|beech|cherry|apple|pear|plum|fig|grape|berry|nut|bean|pea|corn|rice|wheat|barley|oat|rye|cane|reed|bamboo|grass|fern|moss|algae|flower|tree|shrub|herb|plant|vine|bush|cactus|orchid|tulip|daisy|iris|lilac|jasmine|magnolia|eucalyptus|acacia|thistle)$/i;
          if (!genericSubjects.test(lead)) {
            caps.push({ rule: 'R5', capture: lead });
          }
        }
      }
    }

    // R5b: "X (also known as/called Y, Z) is..." — single-word name before parenthetical alias list
    const r5b = sentence.match(/^([A-ZÀ-Ÿ][\w''\u2019-]+)\s+\(\s*(?:also\s+)?(?:known\s+as|called)\s+(.+?)\)\s+(?:is|was|are)/i);
    if (r5b) {
      caps.push({ rule: 'R5b', capture: r5b[1] });
      caps.push({ rule: 'R5b', capture: r5b[2] });
    }

    // R5c: "CommonName (pronunciation) ..." — the standard Wikipedia lead
    // with a pronunciation parenthetical, optionally followed by the
    // binomial: "Okra (US: , UK: ), Abelmoschus esculentus, known ... as
    // lady's fingers, is a flowering plant ..." and "Oregano (US: , UK: ;
    // Origanum vulgare), sometimes called ...". The paren must carry a
    // pronunciation marker (US:/UK:/IPA slashes) so binomial-only or
    // descriptive parentheticals stay with R4/R5, and the lead must not be
    // a binomial or article-led.
    const r5c = sentence.match(/^([A-ZÀ-Ÿ][\w''\u2019-]+(?:\s+[\w''\u2019-]+){0,2})\s*\(([^)]*(?:US:|UK:|\/[^/]+\/)[^)]*)\)/);
    if (r5c) {
      const lead = r5c[1];
      if (!/^(?:The|A|An)\s+/i.test(lead) && !isSubjectBinomial(lead) && !isAbbreviatedBinomialLike(lead)) {
        caps.push({ rule: 'R5c', capture: lead });
      }
    }

    // ─── Parenthetical glosses ───────────────────────────────────────────
    // R6: Parenthetical common names — "ScientificName (known as/called/commonly known as X, Y, Z) is"
    // Only when the gloss directly follows a scientific name (uppercase-initial word, optionally + epithet),
    // so mechanism/other English heads like "Secondary pollen presentation (also known as ...)" are excluded.
    // A quoted lead ("'Ernest Wilson' (also known as 'E.H.Wilson' or 'Rosea')")
    // is a cultivar epithet, not a scientific name — skip (the quoted
    // person/Latin epithets inside are not vernacular either).
    const r6 = sentence.match(/([A-Za-zÀ-ÿ][\w''\u2019-]+(?:\s+[a-z][\w''\u2019-]+)?)\s*\(\s*(?:(?:also|commonly)\s+)?(?:known\s+as|called|named|referred\s+to\s+as)\s+(.+?)\)\s+(?:is|was|are)/i);
    if (r6 && /^[A-ZÀ-Ÿ]/.test(r6[1]) && !/['"“”]/.test(r6[1])) {
      caps.push({ rule: 'R6', capture: r6[2] });
    }

    // R6b: Parenthetical with "common names" prefix — "(common names X, Y, Z) is"
    const r6b = sentence.match(/\(\s*common\s+names?\s+(.+?)\)\s+(?:is|was|are)/i);
    if (r6b) {
      caps.push({ rule: 'R6b', capture: r6b[1] });
    }

    // R6b2: Parenthetical with "botanical name Binomial, "name"" — extract the quoted/common name
    const r6b2 = sentence.match(/\(\s*botanical\s+name\s+[A-Z][a-z]+\s+[a-z]+[^,]*,\s*["']?([^"')]+?)["']?\s*\)\s+(?:is|was|are)/i);
    if (r6b2) {
      caps.push({ rule: 'R6b2', capture: r6b2[1].trim() });
    }

    // R6c: Parenthetical bare name list — "(X, Y, Z or W) is a species" (Rosa, Rubus)
    // The comma between paren and copula is optional ("(X or Y), is a ...").
    const r6c = sentence.match(/\(\s*([^)]+?)\)\s*,?\s+(?:is|was|are)\s+(?:a|an|the|some|native|endemic)/i);
     if (r6c && !r6 && !r6b && !r6b2
         && !/acid\b/i.test(sentence.slice(0, sentence.indexOf(r6c[0])).trim())) {
      // The paren must gloss the taxon name, not a plant part or an
      // epithet: "The inflorescence (cluster of flowers) is a raceme"
      // (Andropogon gerardi) and "The specific epithet (cinerea) is a Latin
      // word" (Eucalyptus cinerea) both fit R6c's surface shape.
      const r6cBefore = sentence.slice(0, r6c.index).trim();
      const r6cHead = (r6cBefore.match(/([A-Za-zÀ-ÿ][\w''\u2019-]*)$/) || [])[1] || '';
      const r6cPartGloss = PLANT_PART_WORDS.test(r6cHead)
        || /^(?:inflorescence|panicle|raceme|spike|cyme|umbel|corolla|calyx|stamen|ovary|leaf|stem|root)$/i.test(r6cHead)
        || /\b(?:specific|generic|species)\s+epithet\b/i.test(r6cBefore);
      if (r6cPartGloss) {
        if (trace) trace.rejected.push({ name: r6c[1], rule: 'R6c', by: 'part-or-epithet-gloss' });
      } else {
      // Semicolon tails ("...; syn. ...", "; Chinese: ...") are stripped
      // before the guards so translations/synonym lists don't veto the head.
      const content = r6c[1].split(';')[0].trim();
      const isBotanicalSeq = /^(?:[A-Z][a-z]+\.?\s&?\s*)+/.test(content);
      // Filter out synonym-only, botanical-name, author-abbreviation content,
      // cross-reference asides ("(see ...)"), "cf." glosses, naming-verb
      // glosses ("(also known as / called / spelled ...)") left for their
      // own handlers, non-Latin-script parens (Greek/CJK glosses, author
      // citations with "&"/"=", measurements, "Welsh: X" tags — the gloss
      // must be Latin-script vernacular text), and pure botanical-name
      // sequences with no comma (these are binomials, not common-name
      // lists). Comma-containing lists are name lists.
      if (!/^\s*syn\.?\s/i.test(content)
          && !/^\s*botanical\s+name\s/i.test(content)
          && !/^\s*see\b/i.test(content)
          && !/^\s*cf\.?\s/i.test(content)
          && !/^\s*also\s+(?:known\s+as|called|spelled?)\b/i.test(content)
          && /^[\p{Script=Latin}"'\u2019\s,.-]+$/u.test(content.trim())
          && !isAbbreviatedBinomialLike(content)
          && !(isBotanicalSeq && !content.includes(','))) {
        caps.push({ rule: 'R6c', capture: content });
      }
      }
    }

    // R6d: "(name), syn. X, is a species" — parenthetical name with syn. annotation
    const r6d = sentence.match(/\(\s*([^)]+?)\)\s*,\s*syn\.?\s+\S+\s+\S+,?\s+(?:is|was|are)\s+(?:a|an|the|some)/i);
    if (r6d && !r6c) {
      const content = r6d[1];
      if (!/^\s*syn\.?\s/i.test(content) && !/^\s*botanical\s+name\s/i.test(content)) {
        caps.push({ rule: 'R6d', capture: content });
      }
    }

    // R6e: language-gloss parenthetical "(known in <Language> as <gloss>)" —
    // "Bael is considered ... (known in Sanskrit as बिल्व bilva), ...". The
    // gloss may prefix the native-script word (Devanagari, CJK, ...): the
    // trailing Latin-script run is the romanized name, mirroring
    // extractCjkAnnotatedNames' romanized-gloss handling. No copula
    // requirement — a gloss paren is naming evidence wherever it sits.
    const r6e = sentence.match(/\(\s*known\s+in\s+[A-Za-zÀ-ÿ-]+\s+as\s+([^()<>,;]+?)\s*\)/i);
    if (r6e) {
      const latinTail = (r6e[1].match(/[A-Za-zÀ-ÿ][\w''\u2019-]*(?:\s+[A-Za-zÀ-ÿ][\w''\u2019-]*)*$/) || [])[0];
      if (latinTail) caps.push({ rule: 'R6e', capture: latinTail });
    }

    // R85: family-rank restatement in a parenthetical — "Acanthaceae () is a
    // family (the acanthus family) of dicotyledonous flowering plants" and
    // "Podostemaceae (riverweed family), a family in the order Malpighiales".
    // The gloss must be one bare family phrase ("<vernacular> family");
    // " or "/" and " compounds ("(the mustard or cabbage family)"), Latin
    // parens ("(Saururaceae)"), and descriptive asides are excluded. Shape
    // (a) anchors the paren to the sentence-leading taxon name and requires
    // the rank restatement "a family" after it; shape (b) requires the paren
    // to follow an explicit "is/are a family", so species-article glosses
    // like "in the family Brassicaceae (the mustard or cabbage family)" stay
    // out.
    const r85Gloss = /^(?:the\s+)?[a-zà-ÿ][\p{Script=Latin}''’.-]*(?:\s+[\p{Script=Latin}''’.-]+){0,3}\s+family$/u;
    const r85a = sentence.match(/^[A-Z][\w''’.-]*(?:\s+[A-Z][\w''’.-]*){0,3}\s+\(([^()]+)\)\s*,?\s+(?:(?:is|was|are|were)\s+)?(?:a|an)\s+family\b/);
    const r85b = sentence.match(/\b(?:is|was|are|were)\s+(?:a|an)\s+family\s+\(([^()]+)\)/);
    for (const content of [r85a && r85a[1], r85b && r85b[1]]) {
      if (!content) continue;
      const gloss = content.trim();
      if (r85Gloss.test(gloss) && !/\b(?:or|and|of)\b/.test(gloss)) {
        caps.push({ rule: 'R85', capture: gloss });
      }
    }

    // R86: "Its common name in English is the bong tree" (Nothaphoebe
    // umbelliflora) and "The common name of this plant is primrose, or
    // occasionally common primrose or English primrose to distinguish it..."
    // (Primula vulgaris) — an explicit name-of copula. The capture stops at a
    // purpose clause ("to distinguish/avoid") or sentence end.
    const r86 = sentence.match(/(?:Its|Their|The)\s+(?:(?:common|vernacular|English)\s+name(?:\s+in\s+[A-Za-z]+)?|common\s+name\s+of\s+this\s+plant)\s+is\s+(?!also\s+(?:spelled|written|known))(?:(?:the)\s+)?(.+?)(?:\s+to\s+(?:distinguish|avoid|separate)\b|\s*[.;]|$)/i);
    if (r86) {
      const capture = finalizeCapture(r86[1], 200);
      if (capture) caps.push({ rule: 'R86', capture });
    }

    // R87: "Erysimum, or wallflower, is a genus..." — a single-word
    // scientific name plus a lowercase alternative in appositive position.
    // R1 drops the sentence because its subject is not a binomial, so the
    // vernacular is missed.
    const r87 = sentence.match(/^([A-Z][\w''\u2019.-]+),\s+or\s+([a-z][\w''\u2019.-]*(?:\s+[\w''\u2019.-]+){0,3}),\s+(?:is|was)\s+(?:a|an)\s+(?:genus|family|species|subgenus|tribe|order)\b/);
    if (r87) caps.push({ rule: 'R87', capture: r87[2] });

    // R88: "Buckwheat (Fagopyrum esculentum) or common buckwheat is a..."
    // (Fagopyrum esculentum) — common-name-first lead where an alternative
    // follows the binomial parenthetical. R5 needs the copula immediately
    // after the paren, so both names are otherwise lost.
    const r88 = sentence.match(/^([A-Z][\w''\u2019.-]+(?:\s+[A-Za-z][\w''\u2019.-]*){0,2})\s+\([A-Z][a-z]+\s+[a-z]+[^)]*\)\s+or\s+([a-z][\w''\u2019.-]*(?:\s+[\w''\u2019.-]+){0,3})\s+(?:is|was)\s+(?:a|an)\b/);
    if (r88) {
      caps.push({ rule: 'R88', capture: r88[1] });
      caps.push({ rule: 'R88', capture: r88[2] });
    }

    // R89: language- and people-scoped naming — "The German word for burdock
    // is Klette", "In Norwegian burdock is borre", "Serbo-Croatian uses the
    // same word, čičak, for burdock" (Arctium), "The old Roman name of the
    // Primrose was Paralisos" (Primula vulgaris), "The Wiradjuri people ...
    // use the name gundhay for the species" (Eucalyptus cinerea), and
    // "deriving from the Greek word for the tree (μουριά, mouria)" (Morus).
    // Each asserts a name in another language/history, so the phonetic gate
    // is bypassed (as with R81).
    const r89a = sentence.match(/^In\s+[A-Z][a-z]+\s+([a-zà-ÿ][\w''\u2019.-]*)\s+is\s+([A-Za-zÀ-ÿ][\w''\u2019.-]*)(?=[\s,.;]|$)/);
    const r89b = sentence.match(/\buses\s+the\s+same\s+word,\s*([^,();]+?),/i);
    const r89c = sentence.match(/^The\s+(?:old|ancient|historical|former)\s+[A-Z][a-z]+\s+name\s+of\s+the\s+[A-Z][\w-]*\s+was\s+([A-Z][\w''\u2019.-]*)/);
    const r89d = sentence.match(/\buse\s+the\s+name\s+([A-Za-zÀ-ÿ][\w''\u2019.-]*)\s+for\s+(?:the|this)\s+species\b/i);
    const r89e = sentence.match(/\b[A-Z][a-z]+\s+word\s+for\s+the\s+(?:tree|plant|species)\s*\(([^()]+)\)/);
    const r89Candidates = [];
    if (r89a && !/^(?:it|they|this|these|that|those)$/i.test(r89a[1])) r89Candidates.push(r89a[2]);
    if (r89b) r89Candidates.push(r89b[1]);
    if (r89c) r89Candidates.push(r89c[1]);
    if (r89d) r89Candidates.push(r89d[1]);
    for (const candidate of r89Candidates) {
      const capture = finalizeCapture(candidate.trim(), 100);
      if (capture) caps.push({ rule: 'R89', capture, allowPhonetic: true });
    }
    if (r89e) {
      const latinTail = (r89e[1].match(/[A-Za-zÀ-ÿ][\w''\u2019.-]*(?:\s+[A-Za-zÀ-ÿ][\w''\u2019.-]*)*$/) || [])[0];
      if (latinTail) caps.push({ rule: 'R89', capture: latinTail, allowPhonetic: true });
    }

    // R90: regional/historical naming without a copula — "Originally called
    // cempōhualxōchitl, by the Nahua people" and "In Ukraine, chornobryvtsi
    // (T. erecta, ...) are regarded as one of the national symbols" (Tagetes).
    const r90a = sentence.match(/^Originally\s+called\s+([\p{Script=Latin}][\p{Script=Latin}\w''\u2019.-]*(?:\s+[\p{Script=Latin}\w''\u2019.-]+){0,2})(?=\s*,\s+by\b|\s+by\s+the\b|[,.;]|$)/u);
    if (r90a) caps.push({ rule: 'R90', capture: r90a[1] });
    const r90b = sentence.match(/\bIn\s+[A-Z][\w-]+,\s+([a-zà-ÿ][\w''\u2019.-]*)\s*\([^)]*\)\s+(?:is|are)\s+(?:regarded|known|called|considered|used|valued)\b/);
    if (r90b) caps.push({ rule: 'R90', capture: r90b[1] });

    // R91: "while in German it is called Glashaar-Frauenhaarmoos, ..." — a
    // second language clause in the same sentence (Polytrichum piliferum's
    // == Common names == list; R68 owns only the first language's name).
    const r91 = sentence.match(/\bwhile\s+in\s+[A-Z][a-z]+\s+it\s+is\s+called\s+([^.;]+?)(?:\s*[.;]|$)/i);
    if (r91) {
      const capture = finalizeCapture(r91[1], 300);
      if (capture) caps.push({ rule: 'R91', capture });
    }

    // R92: "<Name> is an archaic variant of the name" (Amaranthus's
    // "Amarant is an archaic variant of the name.") — a historical spelling
    // variant presented as a name, without a naming verb. Sentence-open, so
    // the capitalized lead is the name.
    const r92 = sentence.match(/^([A-Z][\w''\u2019-]+)\s+(?:is|was)\s+an?\s+(?:archaic|obsolete|older|old-fashioned|alternate|alternative)\s+(?:variant|form|spelling)\s+of\s+the\s+name\b/i);
    if (r92) caps.push({ rule: 'R92', capture: r92[1] });

    // R93: "Known to the <People> as <name>, ..." (Amaranthus's "Known to
    // the Aztecs as huāuhtli"). The people-scoped naming clause asserts the
    // following word IS the taxon's name; the comma/semicolon ends the
    // clause. Macron spellings pass the phonetic gate already.
    const r93 = sentence.match(/^Known\s+to\s+the\s+[A-Z][\w-]*(?:\s+[A-Z][\w-]*)*\s+as\s+([^,.;]+?)(?:\s*,|\s*[.;]|$)/);
    if (r93) {
      const capture = finalizeCapture(r93[1], 200);
      if (capture) caps.push({ rule: 'R93', capture });
    }

    // R84: region-tagged name list in a parenthetical — "It (achira in
    // Hispanic America, cana-da-índia in Brazil) has been a minor food crop"
    // (Canna indica). Each comma-separated item is "<lowercase name> in
    // <Capitalized place>"; the place tags mark a regional vernacular list,
    // while descriptive glosses ("native in Brazil", "ripe in autumn") fail
    // the lowercase-name + capitalized-place shape, and two items are
    // required. Downstream the trailing "in <place>" qualifier is stripped,
    // leaving one name per region.
    const r84 = sentence.match(/\(([^()]+?)\)\s+(?:is|was|are|were|has|have|had)\b/i);
    if (r84) {
      const r84Items = r84[1].split(',').map((s) => s.trim()).filter(Boolean).map((item) => {
        const m = item.match(/^([a-zà-ÿ][\p{Script=Latin}''\u2019 .-]*?)\s+in\s+([A-ZÀ-Ÿ][\w-]*(?:\s+[A-ZÀ-Ÿ][\w-]*)*)$/u);
        return m ? { name: m[1], place: m[2] } : null;
      });
      // A bare status word is a distribution gloss ("(native in Brazil,
      // found in Chile)"), not a name; a modified name ("common canna in
      // France") still passes.
      const r84Descriptor = /^(?:native|found|grown|common|rare|used|eaten|seen|cultivated|naturali[sz]ed|introduced|widespread|abundant|endemic|invasive|present|known|called|reported|recorded|occurring|distributed|absent|frequent|occasional)$/i;
      if (r84Items.length >= 2 && r84Items.every((it) => it && !r84Descriptor.test(it.name))) {
        caps.push({ rule: 'R84', capture: r84[1] });
      }
    }

    // R64: bare binomial lead with a gloss parenthetical — "Salix alba var.
    // serica (silver willow) grows in wet soils", or the predicate-less
    // variety-list fragment "Salix alba var. serica (silver willow)". The binomial-lead gate
    // (not "The X", not a phrase — isSubjectBinomial) keeps descriptive
    // asides like "The olive (large fruit) grows..." silent, and
    // mechanism/process heads ("Secondary pollen presentation (...) ...",
    // cf. R6) are excluded; gloss guards mirror R6c. Predicates extend past
    // the copula because a glossed lead often continues with a growth verb.
    // Article-led subjects are rejected explicitly: isSubjectBinomial
    // accepts any capitalized lead, so "The tillers (non-flowering stems)
    // are..." (Lolium arundinaceum — a parenthetical gloss of an anatomical
    // term, not a name) would otherwise pass as a binomial lead.
    const r64 = sentence.match(/^([A-Z][a-zà-ÿ]+(?:\s+[a-zà-ÿ×.x'-]+){1,3})\s+\(([^()]+)\)(?:,?\s+(?:is|was|are|were|grows?|grew|flowers?|reaches?|occurs?|has\s+been|have\s+been|had\s+been)\b|\s*[.,]?\s*$)/i);
    if (r64 && isSubjectBinomial(r64[1]) && !/^(?:the|a|an)\s+/i.test(r64[1]) && !/\b(?:presentation|mechanism|process|syndrome|phenomenon|mode|method|system)\b/i.test(r64[1]) && !/\bacid\b/i.test(r64[1])) {
      // Semicolon tails stripped before guards (see R6c). The gloss must
      // start lowercase (vernacular: "silver willow") — capitalized glosses
      // are places ("Cyprus"), regions ("western Mediterranean region"),
      // or Latin epithets, never vernacular names in this position.
      const content = r64[2].split(';')[0].trim();
      const isBotanicalSeq = /^(?:[A-Z][a-z]+\.?\s&?\s*)+/.test(content);
      if (!/^["']?[a-z\u00E0-\u00F6\u00F8-\u00FF]/.test(content)) {
        if (trace) trace.rejected.push({ name: content, rule: 'R64', by: 'capitalized-gloss' });
      } else if (!/^\s*syn\.?\s/i.test(content)
          && !/^\s*botanical\s+name\s/i.test(content)
          && !/^\s*see\b/i.test(content)
          && !/^\s*cf\.?\s/i.test(content)
          && !/^\s*also\s+(?:known\s+as|called|spelled?)\b/i.test(content)
          && /^[\p{Script=Latin}"'\u2019\s,.-]+$/u.test(content.trim())
          && !/\b(?:region|area|zone|province|valley|basin)\b/i.test(content)
          && !isAbbreviatedBinomialLike(content)
          && !(isBotanicalSeq && !content.includes(','))) {
        caps.push({ rule: 'R64', capture: content });
      }
    }

    // R72: "from <Place> (<Name>)" / ", and <Place> (<Name>)" provenance
    // glosses — "from Verona (radicchio di Verona)", "and Chioggia
    // (radicchio di Chioggia)". Every qualifying paren in the sentence is
    // captured (global), with R6c-style guards plus a lowercase-start
    // requirement on the content: vernacular glosses start lowercase
    // ("radicchio di Verona"), while tribal alternate names ("Ho-Chunk
    // (Winnebago)"), binomials, and author citations start uppercase.
    // NOTE: no /i flag — the capitalized-words shape is load-bearing
    // ("from late spring to the end of summer (...)" must not match);
    // only the keywords carry case alternatives.
    const r72All = sentence.matchAll(/(?:[Ff]rom\s+[A-Z][\w-]*(?:\s+[A-Z][\w-]*)*|,\s*[Aa]nd\s+[A-Z][\w-]+)\s+\(([^()]+)\)/g);
    for (const m of r72All) {
      const content = m[1].split(';')[0].trim();
      // Date/season alternatives ("from March (or as early as February) to
      // May" — Plectranthus ecklonii) gloss the flowering window, not a name.
      const r72Temporal = /^(?:as\s+(?:early|late)\s+as|early|late|mid)\b/i.test(content)
        || /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/.test(content);
      if (!r72Temporal
          && !/^\s*(?:syn\.?|botanical\s+name|see|cf\.?|also\s+(?:known\s+as|called|spelled?))\b/i.test(content)
          && /^["']?[a-z\u00E0-\u00F6\u00F8-\u00FF]/.test(content)
          // An article-led descriptive gloss ("a federally recognized tribe
          // from Tollhouse, California") is prose, not a vernacular name.
          && !/^\s*(?:a|an)\s+/i.test(content)
          && !/[&=/]/.test(content)
          && !/^[A-Z][a-z]+\s+[a-z]+$/.test(content)
          && !isAbbreviatedBinomialLike(content)) {
        caps.push({ rule: 'R72', capture: content });
      }
    }

    // R61: "The X (also known as Y, Z, ...) is a..." — leading name plus an
    // alias-list parenthetical that is not a binomial (handled separately by
    // R4/R4b), e.g. "The bell pepper (also known as sweet pepper, paprika,
    // pepper, capsicum or ... mango) is the fruit of...".
    const r61 = sentence.match(/^The\s+([A-ZÀ-Ÿa-zà-ÿ][\w''\u2019-]*(?:\s+[\w''\u2019-]+){0,2})\s*\(\s*(?:also\s+)?known\s+as\s+(.+?)\)\s+(?:is|was|are|were)\b/i);
    if (r61) {
      caps.push({ rule: 'R61', capture: r61[1] });
      caps.push({ rule: 'R61', capture: r61[2] });
    }

    // R62: "X (often/sometimes shortened to Y), or Z (...), is a..." —
    // leading name with a shortened-form parenthetical and an alternative
    // name before the copula, e.g. "Kiwifruit (often shortened to kiwi), or
    // Chinese gooseberry (traditional Chinese: ...), is the edible berry...".
    const r62 = sentence.match(/^([A-ZÀ-Ÿ][\w''\u2019-]+(?:\s+[\w''\u2019-]+){0,3})\s*\(\s*(?:often|sometimes)\s+shortened\s+to\s+([A-Za-zà-ÿ][\w''\u2019-]+)\s*\)\s*,\s*or\s+([A-Za-zà-ÿ][\w''\u2019-]+(?:\s+[\w''\u2019-]+){0,2})\s*\([^)]*\)\s*,?\s+(?:is|was|are|were)\b/i);
    if (r62) {
      caps.push({ rule: 'R62', capture: r62[1] });
      caps.push({ rule: 'R62', capture: r62[2] });
      caps.push({ rule: 'R62', capture: r62[3] });
    }

    // R7: "known by the common name[s]" / "known by the name[s]" / "referred to by the common name[s]" — stop at copula or end.
    // Allows an intervening geographic qualifier ("known in the West by the common name X",
    // "known in English by the common name X"). Quoted names (e.g. "Ginger wort",
    // "Malaysian ginger") may be Capitalized-lowercase like a binomial, so R7 marks
    // its captures with allowBinomialLike to bypass that classifier.
    // The optional "variants of" covers "Some species are known by variants
    // of the common name 'pigweed'" (Amaranthus) — the base name is shared by
    // the group, while the variants themselves are usually species scoped.
    // The head allows any one qualifier before name/term ("slang term" —
    // Venus flytrap's historical "tipitiwitchet" / "tippity twitchet"), but
    // not nomenclature labels whose object is a scientific name.
    const r7 = sentence.match(/(?:(?:known)(?:\s+in\s+(?:the\s+)?\w+)?|referred\s+to)\s+by\s+(?:variants?\s+of\s+)?the\s+(?!(?:scientific|botanical|latin|binomial|genus|species|specific|generic)\b)(?:\w+\s+)?(?:names?|terms?)\s+(.+?)(?:\s+(?:is|was|are|were)\s+(?:a|an|the|some|one)\b|$)/i);
    if (r7) {
      const capture = finalizeCapture(r7[1], 300);
      if (capture) caps.push({ rule: 'R7', capture: capture, allowBinomialLike: true });
    }

    // ─── "known as / called / referred to as" ────────────────────────────
    // R8: "commonly known as" / "generally known as" / "often known as" — stop at copula, an
    // explanatory "because" clause, or end. An "in <language>" qualifier may
    // sit between "known" and "as" ("often known in English as planes"), as
    // may a post-"known" adverb ("known colloquially as X").
    // Skipped when the prologue names a disease/pathogen ("a disease,
    // commonly known as Massaria disease, has attacked..." names the
    // disease, not the plant — cf. R10's prologue guards, R1's
    // diseaseRemainder).
    // The comma-terminator list also stops at a comma followed by a bare copula (is/are/was/were), so a name
    // list like "rosinweeds, are herbaceous perennial plants growing to ..."
    // (Silphium genus) terminates at "rosinweeds," instead of swallowing the
    // whole descriptive tail ("with yellow flowerheads that resemble
    // sunflowers").
    // Note: family-restatement filtering (e.g. "Fabaceae or commonly known as
    // legume or bean family") is centralized in addNames via isFamilyRestatement.
    // The inner-clause terminator fires only at a comma followed by a
    // copula/adverb ("..., is a ...", "..., called ..."), or at a
    // comma + ["the" +] a subject noun + copula ("..., the other being
    // Tmesipteris"; Psilotum) — a comma followed by a bare noun otherwise
    // belongs to the name list ("..., many-footed fern, ...") and must not
    // truncate the capture.
    const r8 = sentence.match(/(?:(?:commonly|generally|widely|often)\s+known|known\s+colloquially)\s+(?:in\s+[A-Za-z]+\s+)?as\s+(?:the\s+)?(.+?)(?:\s+(?:is|was|are|were)\s+(?:a|an|the|some|one)\b|\s+(?:that|which|who|whose)\b|\s*,\s+(?:of|usually|typically|placed|classified|a\s+(?:species|genus|plant|tree|subspecies|variety)|is|are|was|were)\b|\s*,\s+(?:the\s+|its\s+|their\s+|another\s+)?\w+(?:\s+\w+){0,2}\s+(?:being|are|is|was|were|include|includes|including)\b|\s*,\s+(?:growing|originating|found|occurring|native|distributed)\b|\s*,\s+with\s+(?:numerous|some|many)\b|\s*,\s+and\s+not\b|\s*,\s+not\s+necessarily\b|\s+because\b|$)/i);
    if (r8 && !/\b(?:disease|diseases|pathogen|blight)\b/i.test(sentence.slice(0, r8.index))) {
      const capture = finalizeCapture(r8[1], 300);
      if (capture) caps.push({ rule: 'R8', capture: capture });
    }

    // R8b: "known as the X" — without commonly/generally, only match in taxonomic context
    const r8b = sentence.match(/,\s+known\s+as\s+(?:the\s+)?(.+?)(?:\s+(?:is|was|are|were)\s+(?:a|an|the)\b|$)/i);
    if (r8b && !r8) {
      // Safety: sentence must have a taxonomic predicate or mention hybrid/genus/species/plant
      const hasTaxonomicPredicate = /is\s+(?:a|an)\s+(?:flowering\s+)?(?:plant|tree|shrub|herb|vine|fern|grass|species|genus|subspecies|variety|cultivar|weed|flower|bush|moss|alga|crop|vegetable|palm)\b/i.test(sentence)
        || /was\s+(?:a|an)\s+(?:flowering\s+)?(?:plant|tree|shrub|herb|vine|fern|species|genus)\b/i.test(sentence)
        || /\b(?:hybrid|genus|species)\b/i.test(sentence);
      if (hasTaxonomicPredicate) {
        const capture = finalizeCapture(r8b[1], 300);
        if (capture) caps.push({ rule: 'R8b', capture: capture });
      }
    }

    // R8c: "known in <place/region> as X" without an adverb — Okra's
    // "known in some English-speaking countries as lady's fingers, is a
    // flowering plant". R8 requires an adverb (commonly/often/...) and R8b
    // requires "known as" with no qualifier; this covers the bare
    // "known in <multi-word region> as <name>" lead. Terminates at a comma
    // followed by a copula or at the end, so a trailing relative clause is
    // not swallowed.
    const r8c = sentence.match(/\bknown\s+in\s+([^,;]+?)\s+as\s+(?:the\s+)?(.+?)(?:\s*,\s*(?:is|was|are|were)\b|\s+(?:is|was|are|were)\s+(?:a|an|the)\b|\s*;|$)/i);
    if (r8c
        // The "known in ..." aside may itself sit inside a parenthetical
        // gloss — R6e owns those (Aegle marmelos: "(known in Sanskrit as
        // बिल्व bilva)"); R8c's open-ended capture would swallow the rest
        // of the sentence ("... bilva), and thus they are used in Hindu
        // rites."). Okra's "known in some English-speaking countries as
        // lady's fingers" stands outside parens and still flows through.
        && !isInsideParens(sentence, r8c.index)
        // "a disease, known in English as kerria twig and leaf blight"
        // (Kerria japonica) names the disease, not the plant (cf. R8).
        && !/\b(?:disease|diseases|pathogen|blight|infection)\b/i.test(sentence.slice(0, r8c.index))) {
      const capture = finalizeCapture(r8c[2], 300);
      if (capture) caps.push({ rule: 'R8c', capture: capture });
    }

    // R9: "commonly called" — stop at copula or end. Also stops at a
    // resumptive subject ("...or mountain maple the species is native...",
    // Acer heldreichii): the copula's complement there is an adjective
    // ("is native"), not an article, so the plain copula terminator misses
    // and the distribution text leaks into the capture.
    const r9 = sentence.match(/commonly\s+called\s+(?:the\s+)?(.+?)(?:\s+(?:is|was|are|were)\s+(?:a|an|the|some|one)\b|\s+the\s+(?:species|tree|plant|shrub|herb|vine|fern|grass|flower)\s+(?:is|was|are|were)\b|$)/i);
    if (r9) {
      const capture = finalizeCapture(r9[1], 300);
      if (capture) caps.push({ rule: 'R9', capture: capture });
    }

    // R9b: Parenthetical literal-gloss — "(lit. 'Alishan azalea')" yields the
    // translated common name. A gloss split across "or"-joined alternatives
    // (lit. "mountain butterbur" or "mountain breeze") lists alternative
    // dictionary meanings of a foreign word (Kerria japonica glosses
    // yamabuki), not a stable translated name — skip those, while single
    // glosses (Sorbaria sorbifolia: lit. 'pearl plum') still yield theirs.
    const r9b = sentence.match(/lit\.?\s*['"“]([^'"]+)['"”]/i);
    const r9bOrGloss = /lit\.?\s*['"“][^'"“”]+['"”]\s+or\s+['"“]/i.test(sentence);
    // Skip when the gloss translates the scientific name itself: Okra's "The
    // scientific name can be broken down and translated: Abelmoschus is
    // Neo-Latin from the Arabic (romanized: abu l-misk, lit. 'father of
    // musk')" is a literal meaning of the genus name, not a vernacular name.
    // Genuine translated names (Sorbaria "lit. 'pearl plum'", Rhododendron
    // "lit. 'Alishan azalea'") sit in ordinary naming sentences, not
    // scientific-name etymologies.
    const scientificNameGloss =
      /\bscientific\s+name\b/i.test(sentence) || /\b(?:Neo-)?Latin\s+for\b/i.test(sentence);
    if (r9b && !r9bOrGloss && !scientificNameGloss) {
      const capture = finalizeCapture(r9b[1], 200);
      if (capture && !isGenericJunk(capture)) caps.push({ rule: 'R9b', capture: capture });
    }

    // R9c: "hence the name X" / "whence the name X" — etymological common name
    // inside a parenthetical or clause (e.g. "May (hence the name mayapple)").
    // Greedy over words with a terminator lookahead so multi-word names
    // ("hence the name hardy kiwi") capture whole instead of first-word-only;
    // a preposition-led capture ("the name of the …") is not a name.
    const r9c = sentence.match(/(?:hence|whence|thus|whereby)\s+the\s+(?:common\s+)?name\s+["'\u201C\u2018]?([A-Za-z][\w''\u2019-]+(?:\s+[\w''\u2019-]+){0,4})(?=[.,;:)\u201d"'\u2019]|\s+(?:and|or|is|was|are|were|to|of|for|in|on|by|with|from|that|which)\b|\s*$)/i);
    if (r9c && !/^(?:of|for|to|in|on|by|with|from|the)\b/i.test(r9c[1])) {
      const capture = finalizeCapture(r9c[1], 200);
      if (capture && !isGenericJunk(capture)) caps.push({ rule: 'R9c', capture: capture });
    }

    // R9d: "Other common names [recorded] include X, Y, and Z" — explicit list.
    // Restricted to forms with "recorded" or an "Other" lead so it does not
    // overlap with R12 ("Common names include ..."), which is already labeled R12.
    // A trailing "because" explanation is cut before the length cap so long
    // asides don't void the whole list.
    const r9d = sentence.match(/(?:(?:other\s+)?common\s+names?\s+recorded|other\s+common\s+names?)\s+(?:include|are)\s+(.+?)(?:\.|$)/i);
    if (r9d) {
      const capture = finalizeCapture(r9d[1].replace(/\s+because\b.*$/i, ''), 300);
      if (capture) caps.push({ rule: 'R9d', capture: capture });
    }

    // R9e: Genus common-name from free text — "Xs are plants of the genus Y"
    // (X is the plural vernacular; strip trailing 's' to singular) and
    // "the fruit of the X is the Y" (both X and Y are vernacular names).
    const r9e = sentence.match(/^([A-Za-zÀ-ÿ]+s)\s+are\s+(?:plants?|trees?|shrubs?|species)\s+of\s+the\s+genus\b/i);
    if (r9e) {
      const singular = r9e[1].replace(/s$/i, '');
      if (singular.length > 2 && !isGenericJunk(singular)) caps.push({ rule: 'R9e', capture: singular.toLowerCase() });
    }
    const r9f = sentence.match(/\bthe\s+fruit\s+of\s+the\s+([A-Za-zÀ-ÿ][\w''\u2019-]*)\s+is\s+(?:the\s+)?([A-Za-zÀ-ÿ][\w''\u2019-]*)/i);
    if (r9f) {
      if (!isGenericJunk(r9f[1])) caps.push({ rule: 'R9f', capture: r9f[1] });
      if (!isGenericJunk(r9f[2])) caps.push({ rule: 'R9f', capture: r9f[2] });
    }

    // R66: bare category appositive — "The fruit luk-yo is added as...".
    // "The <category> <Name> is/was": the name slot must look like a name
    // (hyphenated borrowing, capitalized, or multi-word) — a bare
    // lowercase single word there is a compound-noun subject ("The bark
    // tannin was used ..."), not an appositive — and must not start with
    // a preposition ("The bark on trunks is smooth" -> "on trunks"). The
    // copula requirement keeps "The bark is thick" (no name slot) and "The
    // leaves are green" (no copula after the slot) silent; downstream junk
    // classifiers vet the name itself.
    const r66 = sentence.match(/^The\s+(?:fruits?|trees?|plants?|shrubs?|herbs?|flowers?|leaves?|seeds?|roots?|bark|wood|nuts?|berr(?:y|ies)|vines?|bushes)\s+([A-Za-zÀ-ÿ][\w''\u2019-]*(?:\s+[A-Za-zÀ-ÿ][\w''\u2019-]*)?)\s+(?:is|was)\b/i);
    if (r66 && /(?:-|^[A-ZÀ-Ÿ]|\s)/.test(r66[1]) && !/^(?:on|in|at|to|for|with|by|of|from|as|into|over|under|against|between|among)\b/i.test(r66[1])) {
      caps.push({ rule: 'R66', capture: r66[1] });
    }
    // R10: "known as" / "called" — at sentence start ("It is..." or any named
    // subject, e.g. the Cichorium test's "Common chicory is also known as
    // blue daisy, ...") or mid-sentence (after a comma, with or without
    // "also") — stop at copula. Sentence-initial only (not bare "is also
    // known as" anywhere): subordinate "where it is also known as"
    // cultivar clauses like the Valencia test's 'Italy (where it is also
    // known as "Liscio")' stay silent, as do R51b's "is also called" cases.
    const r10 = sentence.match(/(?:\s*,\s+(?:also\s+)?(?:known\s+as|called)\s+|^(?:It|[A-ZÀ-Ÿ][\w''\u2019-]*(?:\s+[A-Za-zÀ-ÿ][\w''\u2019-]*){0,3})\s+(?:is|was)\s+also\s+(?:known\s+as|called)\s+)(.+?)(?:\s+(?:is|was|are|were)\s+(?:a|an|the|some|one|any|native|endemic|found|distributed)\b|\s+(?:has|have)\b|$)/i);
    if (r10) {
      const r10Prologue = sentence.slice(0, r10.index);
      // Reject attribution sentences naming a people/nation/tribe ("...Anishinaabe
      // people, also known as the Chippewa, Ojibwa and Ojibwe.")
      // Also reject when "known as" modifies a plant PART (fruit/leaf/flower/...)
      // rather than the whole plant — the gloss is about the part, not a species
      // common name (e.g. "Cecropia fruit, known as snake fingers, ...").
      if (/\b(?:people|nation|tribes?|tribal)\b/i.test(r10Prologue)
          // A naming clause whose prologue lists people with lifespans and
          // resumes with "he/she" names a person ("... also called Hieronymus
          // Tragus, he is today considered ..."), not the plant.
          || (/\(\d{3,4}[–-]\d{3,4}\)/.test(sentence) && /\b(?:he|she)\b/i.test(sentence))
          // A ", also called" clause whose prologue is a made/prepared-into
          // construction glosses the PREPARATION, not the plant (Aegle
          // marmelos: "The juice can be made into sharbat, also called
          // bela pana" — bela pana is the sharbat's name, not the tree's).
          // The fireweed contrast ("fireweed is made into a tea known as
          // Ivan-Chai") runs through R41 instead — no comma-breaks the
          // product from its naming verb there.
          || /\b(?:made|produced|processed|turned|cooked)\s+(?:from\s+\S+\s+)?(?:in|out\s+of\s+\S+\s+)?into\s+[A-Za-z'][\s\S]*$/i.test(r10Prologue)
          // "The paper was used to make books, known as kraing" (Morus) —
          // the name belongs to the product, not the plant.
          || /\b(?:used|cut|ground|processed)\b[^,]{0,40}\b(?:to\s+make|into)\b/i.test(r10Prologue)
          || /\b(?:fruit|fruits|leaf|leaves|flower|flowers|seed|seeds|bark|root|roots|stem|stems|wood|branch|branches|foliage|nut|nuts|cone|cones|petal|petals|sap|tuber|bulb|thorn|spine|husk|peel|rind|grain|kernel)\b/i.test(r10Prologue.slice(r10Prologue.lastIndexOf(',') + 1))) { /* skip */ }
      else {
        let capture = truncateAtDescriptiveClause(r10[1].replace(/\s*[.,]\s*$/, ''));
        // Reject attribution context: "by the indigenous people", "by the Cahuilla"
        if (capture.length < 300 && !/\s+by\s+(?:the\s+)?(?:indigenous|native|local|aboriginal|tribe|people)/i.test(capture)) {
          caps.push({ rule: 'R10', capture: capture });
        }
      }
    }

    // R63: ", and in <place> as <names>" tail after a naming list — "also
    // known as A, B, or C, and in the French-speaking regions of Canada as
    // pruche du Canada, is a ...". Gated on a naming verb before the tail
    // so non-naming "and in X as Y" spans (habitat descriptions, uses)
    // stay silent.
    const r63 = sentence.match(/,\s*and\s+in\s+(.+?)\s+as\s+(.+?)(?:,\s*(?:is|was)\s+(?:a|an|the)\b|\s*[.,]\s*$)/i);
    if (r63 && /\b(?:known\s+as|called|common\s+names?)\b/i.test(sentence.slice(0, r63.index))) {
      const capture = finalizeCapture(r63[2], 200);
      if (capture) caps.push({ rule: 'R63', capture: capture });
    }

    // R11: "referred to as" mid-sentence — capture to end
    const r11 = sentence.match(/referred\s+to\s+as\s+(?:a\s+)?(.+?)(?:\s+(?:is|was|are|were)\s+(?:a|an|the)\b|$)/i);
    if (r11) {
      // Morphological tails ("white, red, and black, originating from the
      // colour ..., with numerous cultivars and some taxa currently
      // unchecked and awaiting taxonomic scrutiny" — Morus) describe the
      // species, not further names.
      const r11Head = r11[1].replace(/\s*,\s+(?:originating|with\s+(?:numerous|some|many)|and\s+not\s+necessarily|not\s+necessarily)\b.*$/i, '');
      const capture = finalizeCapture(truncateAtDescriptiveClause(r11Head), 300);
      // Reject anatomical structures, lumber-industry jargon, and provenance
      if (capture
          && !/\b(?:structures?|anatomical|spurs|peduncles?|stamens?|pistils?|stigma|ovary|ovules?|anthers?|filaments?|petals?|sepals?|leaves?|roots?|stems?|bark|wood|tissues?|cells?|organs?)\b/i.test(sentence)
          // A part that is "referred to as" something names the part, not
          // the plant: "capsules referred to as a unilocular pixdio"
          // (Amaranthus). Immediate-predecessor check so a name elsewhere in
          // a sentence that merely mentions a part is unaffected.
          && !/\b(?:fruits?|capsules?|seeds?|flowers?|leaves?|roots?|stems?|bark|wood|tissues?|cells?|organs?|structures?)\s+(?:(?:is|are|was|were|be|been)\s+)?referred\s+to\s+as\b/i.test(sentence)
          && !/\b(?:logging|industry|lumber|timber|shipped|intergrades?|variety)\b/i.test(sentence)
          && !/\b(?:specific\s+epithet|generic\s+epithet|species\s+epithet|common\s+names?\s+are\s+from|etymology|named\s+(?:after|for))\b/i.test(sentence)
          && !/\btransliterat/i.test(sentence)) {
        caps.push({ rule: 'R11', capture: capture });
      }
    }

    // R11b: "The name X is often applied to" — extract the name before "is often applied"
    const r11b = sentence.match(/^(?:The\s+)?name\s+(.+?)\s+is\s+(?:often|also|commonly|frequently|widely)\s+applied\s+to/i);
    if (r11b) {
      let capture = r11b[1].trim();
      if (capture.length < 200) caps.push({ rule: 'R11b', capture: capture });
    }

    // R68: "<possessive/lang> [adjectives] name(s) <Name>" — "Its modern
    // Persian name shabkhosb ... means", "the Chinese common name hehuan,
    // which means ...". Single-token name right after "name(s)", or after
    // a copula ("its Chinese name is dìtáng" — Kerria japonica); meaning
    // tails never enter the capture. The name token allows diacritics
    // (dìtáng) matching the CJK-annotated extractor's range. The lookahead
    // requires the name to be followed by punctuation, end, or a
    // verb/preposition — a following bare noun ("Siskiyou lewisia",
    // "Peruvian lily") means the name continues and the list rules own it,
    // so R68 stays silent. Skipped for scientific/botanical/Latin names
    // (the captured word would be Latin, not vernacular) and for stopword
    // captures ("names are X"). Global: a sentence can state two names
    // ("its Japanese name yamabuki ...; its Chinese name is dìtáng" —
    // Kerria japonica), so every match is evaluated, not just the first.
    const r68All = sentence.matchAll(/(?:Its|Their|The)\s+((?:[A-Za-zÀ-ÿ\u0100-\u017F][\wÀ-ÿ\u0100-\u017F‘’-]*\s+){0,2})names?\s+(?:is\s+)?([A-Za-zÀ-ÿ\u0100-\u017F][\wÀ-ÿ\u0100-\u017F‘’-]*)(?=\s*(?:[,();.]|$|\s+(?:which|who|means?|is|are|was|were)\b))/gi);
    for (const r68 of r68All) {
      if (
        !/\bother\s+than\b/i.test(sentence)
        && !/\bBotanical\s+Latin\b/i.test(sentence)
        // "The name Schufia is a taxonomic anagram derived from Fuchsia" — a
        // coined sectional name, not a vernacular alias.
        && !/\banagram\b/i.test(sentence)
        && !/\b(?:scientific|botanical|latin|binomial|specific|epithet|genus|generic|species|family|order|tribe|taxon)\b/i.test(r68[1])
        // A plant PART of a named member species ("The seeds of A. lappa are
        // used in traditional Chinese medicine under the name niubangzi" —
        // Arctium) names the part/product, not the genus.
        && !/\b(?:seeds?|roots?|leaves?|bark|wood|fruits?|flowers?|stems?)\s+of\s+[A-Z]\.\s?[a-z]+/.test(sentence)
        && !/^(?:is|are|was|were|be|been|being|a|an|the|and|or|also|often|sometimes|usually|commonly|generally|widely|rarely|mainly|mostly|typically|frequently|therefore|however|instead|indeed|already|never|ever|always|quite|rather|largely|chiefly|primarily|broadly|loosely|strictly|formally|apparently|actually|index|list|page|section|table|figure|database|known|called|named|given|considered)\b/i.test(r68[2])) {
        // Explicit naming sentence ("its Chinese name is dìtáng") — the
        // captured token is asserted as the taxon's name, so the
        // pinyin-style phonetic gate is bypassed for it (cf. R7's
        // allowBinomialLike).
        caps.push({ rule: 'R68', capture: r68[2], allowPhonetic: true });
      }
    }

    // R81: "<Language> word for this species is X" — "The Hawaiian word for
    // this species is kō" (Saccharum officinarum). The language adjective is
    // capitalized and the copula is required, so ordinary "word for ..." prose
    // stays out; the explicit naming assertion bypasses the phonetic gate.
    const r81 = sentence.match(/^The\s+[A-Z][a-z]+\s+word\s+for\s+(?:(?:this|the)\s+(?:species|plant)|[a-zà-ÿ][\w''\u2019.-]*)\s+is\s+([A-Za-zÀ-ÿ\u0100-\u017F][\w''\u2019\u0100-\u017F-]*)(?=[.,;:)\s]|$)/);
    if (r81) {
      caps.push({ rule: 'R81', capture: r81[1], allowPhonetic: true });
    }

    // R82: "treated as a variety/varieties or subspecies of <common name>" —
    // the broader taxon's vernacular name back-references the article subject
    // ("... subspecies of northern sugar maple", Acer saccharum). Lowercase-led
    // so a binomial after "of" (a different taxon) stays with the binomial
    // filters.
    const r82 = sentence.match(/(?:[Vv]ariet(?:y|ies)|[Ss]ubspecies|[Ff]orms?)\s+of\s+([a-z][\w''-]*(?:\s+[\w''-]+){1,3})(?=[.,;:]|\s+(?:by|in|on|for|from|and|or)\b|$)/);
    if (r82) {
      const capture = finalizeCapture(r82[1], 200);
      if (capture && !isGenericJunk(capture) && !isTaxonRankRef(capture)) caps.push({ rule: 'R82', capture: capture });
    }

    // R83: quoted culinary nickname — "brought back a taste for the 'pizza
    // herb'" (Origanum vulgare). Restricted to popularity/affection frames
    // and multi-word quotes so single quoted words (dish names, jargon) and
    // R50's naming-verb cases stay separate.
    const r83 = sentence.match(/\b(?:taste\s+for|nicknamed|dubbed|popularly|affectionately|moniker)\s+(?:the\s+)?["'\u201C\u2018]([^"'\u201D\u2019]*\s[^"'\u201D\u2019]*)["'\u201D\u2019]/i);
    if (r83) {
      const capture = finalizeCapture(r83[1], 200);
      if (capture && !isGenericJunk(capture) && !isProcedural(capture)) caps.push({ rule: 'R83', capture: capture });
    }

    // R11c: "Members are commonly known as X, Y, or Z" and "Some species of
    // this genus are known as ironweeds" — plural subject with naming pattern.
    // "commonly" is optional ("are known as" alone), and an "of this/the genus"
    // qualifier may sit between the subject noun and the copula.
    const r11c = sentence.match(/(?:members|species|plants?|trees?|shrubs?)\s+(?:of\s+(?:this|the)\s+genus\s+)?(?:are|is)\s+(?:commonly\s+)?known\s+as\s+(.+?)(?:\s*\.|$)/i);
    if (r11c) {
      const capture = finalizeCapture(r11c[1], 300);
      if (capture) caps.push({ rule: 'R11c', capture: capture });
    }

    // R11d: "known by <quantifier> common names [including] X, Y" — the
    // quantifier is optional and may be several/various/many/numerous/other;
    // "known by the common name(s)" (definite, singular head) is left to R7.
    // Amorpha fruticosa "known by several common names, including desert
    // false indigo, false indigo-bush, and bastard indigobush".
    const r11d = sentence.match(/known\s+by\s+(?:several|various|many|numerous|other|countless|a\s+number\s+of)\s+common\s+names?\s*,?\s*(?:including\s+)?(.+?)(?:\s*[,]?\s*(?:among|amongst|as well as)\s+other\s+names?\b|$)/i);
    if (r11d) {
      const capture = finalizeCapture(r11d[1], 300);
      if (capture) caps.push({ rule: 'R11d', capture: capture });
    }

    // R11e: "plants known as X" — extraction for "known as" after a plant/crop
    // noun subject, allowing an intervening parenthetical (e.g. "split lentils
    // (often with their hulls removed) known as dal are...").
    const r11e = sentence.match(/(?:plants?|trees?|lentils?|legumes?|pulses?|beans?|peas?|grains?|cereals?|herbs?|shrubs?|vines?|grasses?|seeds?|fruits?|berries?|crops?)\s+(?:\([^)]*\)\s*)?known\s+as\s+(?:the\s+)?(.+?)(?:\s*\.|\s*(?:with|in|that|which|is|are|has|have)\b|$)/i);
    if (r11e) {
      // Skip "List of plants known as X" see-also titles — not a naming statement.
      if (/^list\s+of\b/i.test(sentence)) continue;
      const capture = finalizeCapture(r11e[1], 200);
      if (capture && !isGenericJunk(capture)) caps.push({ rule: 'R11e', capture: capture });
    }

    // ─── Common-name list constructions ──────────────────────────────────
    // R12: "common names include" / "Common names for X include" — capture full list, stop at though/despite
    const r12 = sentence.match(/common\s+names?\s+(?:for\s+.+?\s+)?(?:usually\s+)?(?:include|are)\s+(.+?)(?:\s*,\s*(?:though|despite|but|although)\b|$)/i);
    if (r12) {
      const capture = finalizeCapture(truncateAtTopLevelWhich(r12[1]).replace(/\s+because\b.*$/i, ''), 300);
      if (capture) caps.push({ rule: 'R12', capture: capture });
    }

    // R13: "English names include" / "names include" / "Other names include" / "English names variously applied to... include"
    const r13 = sentence.match(/(?:(?:English|Other|additional|alternate|alternative)\s+)?(?:vernacular\s+)?names?\s+.*?include\s+(.+)/i);
    if (r13) {
      const capture = finalizeCapture(r13[1], 300);
      // Reject provenance clauses: "from the Amur River region..."
      // Reject "the word X" meta-statements: "...names which include the
      // word "gooseberry"" describes names containing a word, it is not a
      // name itself.
      if (capture && !/^(?:from\s+the|in\s+(?:northeastern|southern|northern|western|eastern|central))/i.test(capture)
          && !/^the\s+word\s+/i.test(capture)) {
        caps.push({ rule: 'R13', capture: capture });
      }
    }

    // R14: "with the common name[s]"
    // Note: family-restatement filtering is centralized in addNames.
    const r14 = sentence.match(/with\s+the\s+common\s+names?\s+(.+?)(?:\s+(?:is|was|are|were)\s+(?:a|an|the)\b|\s+(?:applied|used|given)\b|$)/i);
    if (r14) {
      const capture = finalizeCapture(r14[1], 200);
      if (capture) caps.push({ rule: 'R14', capture: capture });
    }

    // R15: "known commonly as" — capture to copula, "because" clause, or end.
    // The `because` terminator mirrors R8 (line 1185): the Chilopsis intro "known
    // commonly as desert willow or desert-willow because of its willow-like leaves"
    // must stop at "because" so the explanatory tail doesn't leak as a name.
    const r15 = sentence.match(/known\s+commonly\s+as\s+(?:the\s+)?(.+?)(?:\s+(?:is|was|are|were)\s+(?:a|an|the|some|one)\b|\s+because\b|$)/i);
    if (r15) {
      const capture = finalizeCapture(r15[1], 300);
      if (capture) caps.push({ rule: 'R15', capture: capture });
    }

    // R16: "commonly named"
    const r16 = sentence.match(/commonly\s+named\s+(?:the\s+)?(.+?)(?:\s+(?:is|was)\s|$)/i);
    if (r16) {
      const capture = finalizeCapture(r16[1], 200);
      if (capture) caps.push({ rule: 'R16', capture: capture });
    }

    // R17: "The name X is often applied" / "The name X is a common name"
    const r17 = sentence.match(/The\s+name\s+(.+?)\s+is\s+(?:often\s+)?(?:applied|used)/i);
    if (r17) {
      caps.push({ rule: 'R17', capture: r17[1] });
    }

    // R49: "The English common names X and Y are shared by closely related genera"
    const r49 = sentence.match(/(?:The\s+)?(?:English\s+)?common\s+names?\s+(.+?)\s+are\s+shared\s+by/i);
    if (r49) {
      caps.push({ rule: 'R49', capture: r49[1] });
    }

    // R18: "Alternative names ... are X and Y" — capture full list
    const r18 = sentence.match(/Alternative\s+names\s+(?:in\s+.+?\s+)?are\s+(.+)/i);
    if (r18) {
      const capture = finalizeCapture(r18[1], 300);
      if (capture) caps.push({ rule: 'R18', capture: capture });
    }

    // R19: "has/have the common names X and Y" — capture full list; terminate at
    // an explanatory "because" clause (e.g. Arnoglossum "They have the common
    // name Indian plantain because they resemble the unrelated common plantain")
    // so the gloss tail isn't swallowed as part of the name.
    const r19 = sentence.match(/(?:has|have)\s+the\s+common\s+names?\s+(.+?)(?:\s+because\b|$)/i);
    if (r19) {
      const capture = finalizeCapture(r19[1], 300);
      if (capture) caps.push({ rule: 'R19', capture: capture });
    }

    // R20: "with the common English name X"
    const r20 = sentence.match(/with\s+the\s+common\s+(?:English\s+)?name\s+(.+?)(?:\s+(?:is|was|are)\s|,)/i);
    if (r20) {
      const capture = finalizeCapture(r20[1], 200);
      if (capture) caps.push({ rule: 'R20', capture: capture });
    }

    // R21: "simply referred to as"
    const r21 = sentence.match(/simply\s+referred\s+to\s+as\s+(.+?)(?:\s*[.,]|$)/i);
    if (r21) {
      const capture = finalizeCapture(r21[1], 200);
      if (capture) caps.push({ rule: 'R21', capture: capture });
    }

    // R22: "X is a species... also called Y" in same sentence (Rubus parviflorus)
    const r22 = sentence.match(/the\s+fruit\s+of\s+which\s+is\s+commonly\s+called\s+(?:the\s+)?(.+?)(?:\s*,\s+is\b|\s*[.,]\s*$)/i);
    if (r22) {
      const capture = finalizeCapture(r22[1], 200);
      if (capture) caps.push({ rule: 'R22', capture: capture });
    }

    // ─── "known as / called / referred to as" ────────────────────────────
    // R23: "more commonly X" / "more commonly known as X"
    const r23 = sentence.match(/,\s+more\s+commonly\s+(?:known\s+as\s+)?(?:the\s+)?(.+?)(?:\s*,\s+is\b|\s+(?:is|was)\b|\s*[.,]\s*$)/i);
    if (r23) {
      const capture = finalizeCapture(r23[1], 200);
      if (capture) caps.push({ rule: 'R23', capture: capture });
    }

    // R24: "called X, Y, or Z" after comma, before "is" (Lilium regale), and
    // "curd called Romanesco broccoli." (Cauliflower). Negative lookbehind keeps
    // "also called"/"is called"/"was called"/"being called" constructions for
    // other rules. Terminates at "by <agent>" so attributions ("called the X
    // by local woodworkers") don't leak into the name; R50 captures the quote.
    // Exempts "by the <People>" (capitalized) so Latin-name attributions
    // ("called Salvia by the Romans") still reach the People guard below.
    // Also stops at a resumptive subject ("...or mountain maple the species
    // is native...", Acer heldreichii — shared with R9): without it the
    // distribution text leaks in and splits into geographic junk.
    const r24 = sentence.match(/(?<!(?:also|is|are|was|were|being)\s)called\s+(?:the\s+)?(.+?)(?:\s+(?:is|was)\s+(?:a|an|the)\b|\s+the\s+(?:species|tree|plant|shrub|herb|vine|fern|grass|flower)\s+(?:is|was)\b|\s+by\b(?!\s+the\s+[A-Z])|\s*[.,]\s*$)/i);
    if (r24) {
      const capture = finalizeCapture(r24[1], 200);
      // A naming gloss attached to a plant PART ("The bark has resin pockets
      // (sometimes called pitch patches)") names the part/feature, not the
      // plant (Pinus echinata). Sentence-scoped like R10's part guard: the
      // clause before the naming verb decides the referent, so the subject's
      // own names elsewhere in the article are unaffected.
      const partGloss = isPartNamingClause(sentence, r24.index);
      // Reject historical/etymological attribution: "called Salvia by the Romans"
      // is the Latin name used by an ancient people, not a common name. The bare
      // "by the <People>" (no indigenous/people qualifier) is a Latin-name
      // marker; indigenous-name attributions ("by the indigenous Cahuilla") are
      // preserved by R10/R25 elsewhere. Likewise "called salicin, after the
      // Latin name Salix" marks a derivation (usually a chemical/product),
      // not a vernacular — drop the whole capture, including the head name.
      // A mistake adverb ("It is often mistakenly called a corm" — Cyclamen)
      // explicitly disclaims the designation, so the sentence names what the
      // plant is NOT; the whole R24 span (including trailing same-sentence
      // fragments) is dropped.
      if (capture && !partGloss && !/\b(?:mistakenly|incorrectly|wrongly|erroneously|falsely|improperly)\s+(?:also\s+)?called\b/i.test(sentence) && !/\s+by\s+the?\s+[A-Z][a-z]+\b/.test(capture) && !/\bafter\s+the\s+Latin\b/i.test(capture)) {
        caps.push({ rule: 'R24', capture: capture });
      }
    }

    // R67: "The <category> is called X, Y or Z" — bare "is called" with a
    // species/tree/plant subject (R24's lookbehind deliberately leaves
    // these for a dedicated rule). Captures to sentence end so lists stay
    // whole, but stops at a subordinate ", which" clause ("...in the
    // United States, which is misleading") and at "and the <part> X"
    // part-names ("...called mogwa-namu and the fruit mogwa" — fruit names
    // name the part, not the plant, cf. R10). Trailing "in <Place>"
    // qualifiers are stripped downstream; leading-preposition captures
    // ("into question") are rejected.
    const r67 = sentence.match(/(?:^|\s)The\s+(?:species|tree|plant|shrub|herb|vine|fern|grass|flower|bush|bushes)\s+(?:is|are|was|were)\s+(?:also\s+)?called\s+(?:the\s+)?(.+?)(?:\s+and\s+the\s+(?:fruit|fruits|leaf|leaves|flower|flowers|seed|seeds|bark|root|roots|wood|nut|nuts|berry|berries)\b|,\s*which\b|\.\s*$|$)/i);
    if (r67) {
      const capture = finalizeCapture(r67[1], 300);
      if (capture && !/^(?:into|in|on|at|to|for|with|by|of|from)\b/i.test(capture)) {
        caps.push({ rule: 'R67', capture: capture });
      }
    }

    // R69: "X is a (partial) translation of Y" — the subject is the
    // vernacular calque ("Nemu tree is a partial translation of
    // nemunoki"). Guarded against pronoun/generic subjects ("The name",
    // "It") which would leak non-names.
    const r69 = sentence.match(/^([A-ZÀ-Ÿ][\w''\u2019-]*(?:\s+[A-Za-zÀ-ÿ][\w''\u2019-]*){0,3})\s+is\s+a\s+(?:partial\s+)?translation\s+of\b/i);
    if (r69 && !/^(?:the\s+)?names?\b/i.test(r69[1]) && !/^(?:it|this|that|these|those|he|she|they)\b/i.test(r69[1])) {
      caps.push({ rule: 'R69', capture: r69[1].trim() });
    }

    // R70: "Some ... species are called X" — sentence-start plural-species
    // naming ("Some North American species are called sycamores"). Kept
    // deliberately narrow (sentence start, "species", "are called", capture
    // to end): the general "are called" shape is too noisy for a shared
    // rule (R11c), and mid-sentence variants stay silent. Stops at a
    // subordinate ", although" clause like R12.
    const r70 = sentence.match(/^Some\s+(?:[A-Za-zÀ-ÿ][\w''\u2019-]*\s+){0,2}species\s+are\s+called\s+(.+?)(?:\s*,\s*although\b|\s*\.\s*|$)/i);
    if (r70) {
      const capture = finalizeCapture(r70[1], 300);
      if (capture) caps.push({ rule: 'R70', capture: capture });
    }

    // R73: variety appositive — "Ribes divaricatum var. divaricatum, or
    // spreading gooseberry is found in ...". The ", or <Name> is found in"
    // tail names the variety; the place list after it is stripped
    // downstream. Guarded against contrast binomials ("Abies alba, or Picea
    // rubens is found ..." must not emit "Picea rubens"): the name must
    // not be a bare Cap+lower binomial.
    const r73 = sentence.match(/,\s*or\s+([A-Za-zÀ-ÿ][\w''\u2019-]*(?:\s+[A-Za-zÀ-ÿ][\w''\u2019-]*){0,3})\s+is\s+found\s+in\b/i);
    if (r73 && !/^[A-Z][a-z]+\s+[a-z]+$/.test(r73[1].trim())) {
      caps.push({ rule: 'R73', capture: r73[1].trim() });
    }

    // R74: "give (it/them) the name (of) X" — gardener's-nickname construction
    // (Cynodon dactylon: "leads some gardeners to give it the name of devil
    // grass") and the pronoun-less quoted form ("To this surprising plant I
    // have given the name of Fly trap Sensitive" — Venus flytrap). Captures to
    // clause/sentence end; downstream classifiers vet the name itself. A
    // bare-binomial capture ("gave it the name Ziziphus jujuba" — a botanist's
    // genus placement, Ziziphus jujuba test) is a taxonomic act, not a
    // vernacular name, so it is skipped here.
    const r74 = sentence.match(/\b(?:give|gives|gave|given|giving)\s+(?:(?:it|them)\s+)?the\s+name\s+(?:of\s+)?(.+?)(?:\s*[.,;]\s*|$)/i);
    if (r74) {
      const capture = finalizeCapture(r74[1], 200);
      // Paren-stripped for the shape test: the binomial may carry a gloss
      // ("Ziziphus jujuba (using Tournefort's spelling ...)").
      if (capture && !/^[A-Z][a-zà-ÿ]+\s+[a-zà-ÿ]+$/.test(stripOuterParens(capture).trim())) caps.push({ rule: 'R74', capture: capture });
    }

    // R71: "A ... name(s) that is now <adj> is X" — name predicate with a
    // relative clause between "name" and the copula ("A formerly used name
    // that is now rare is plantain tree"). The "now <adj>" slot keeps bare
    // "name is X" etymology sentences ("The name is derived from ...")
    // silent. Stops at an opening paren so explanatory asides ("(not to
    // be confused with ...)") don't unbalance the capture downstream.
    const r71 = sentence.match(/\bnames?\s+that\s+is\s+(?:now\s+)?[a-z]+\s+is\s+(.+?)(?:\s+\(|\s*[.,]\s*|$)/i);
    if (r71) {
      const capture = finalizeCapture(r71[1], 200);
      if (capture && !/^(?:into|in|on|at|to|for|with|by|of|from|derived|comes?|means?|refers?)\b/i.test(capture)) {
        caps.push({ rule: 'R71', capture: capture });
      }
    }

    // R75: definite-description re-statements — "The areca palm is also used
    // as an interior landscaping", "... where the areca palm is native"
    // (Areca catechu). Articles whose lead never states the vernacular still
    // re-use it as a definite referring NP with a distribution/use
    // predicate. The plant-form head noun (never a part word like
    // fruit/leaf/seed, never bare "plant"/"species") plus the predicate set
    // keeps part-descriptions ("The fruit is green ...", "The resin is also
    // used ...") silent; the trait-descriptor denylist keeps "The young tree
    // is ..." out. The sentence gate above mirrors this shape. Downstream
    // junk classifiers vet the name itself.
    const r75 = sentence.match(/(?:^|,\s*|\bwhere\s+|\band\s+)the\s+([A-Za-z][\w''\u2019-]*(?:\s+[A-Za-z][\w''\u2019-]*){0,2})\s+(palms?|trees?|shrubs?|bushes|vines?|herbs?|grasses?|ferns?)\s+(?:is|are|was|were)\s+(?:also\s+)?(?:native|endemic|distributed|found|common|widely\s+found|cultivated|grown|used|valued|eaten|harvested)\b/i);
    if (r75) {
      const mods = r75[1].split(/\s+/);
      const traitDescriptor = /^(?:whole|entire|young|mature|matured|old|dead|living|fallen|flowering|fruiting|dried|fresh|deciduous|evergreen|annual|perennial|biennial|woody|herbaceous|tall|short|large|small|big|little|host|parent|mother|neighboring|neighbouring|nearby|surrounding|adjacent|shade)$/i;
      if (!mods.some((w) => traitDescriptor.test(w)) && !PLANT_PART_WORDS.test(mods[0])) {
        caps.push({ rule: 'R75', capture: `${r75[1]} ${r75[2]}` });
      } else if (trace) {
        trace.rejected.push({ name: `${r75[1]} ${r75[2]}`, rule: 'R75', by: 'trait-descriptor' });
      }
    }

    // R25: "is known as X" — passive form (also "is also known as X":
    // Kerria japonica's "it is also known as Japanese marigold bush or
    // miracle marigold bush in northern New England" fires here; R10 owns
    // only the sentence-initial and bare-comma shapes). Skipped inside
    // parens: subordinate "where it is also known as" cultivar clauses
    // (Valencia orange's 'Italy (where it is also known as "Liscio")')
    // name cultivar/infraspecific forms, not the taxon — cf. R41/R46's
    // isInsideParens guards. The head also covers the
    // perfect tense ("has/have/had been known as", e.g. Cynodon dactylon's
    // "it has been known as crabgrass"). The tail terminates the capture at
    // a place/language qualifier ("in <Place>"), a subordinate-clause
    // introducer (because/which/where/…), a shared-name aside (", also a
    // name for <Other taxon>" — the alias belongs to the subject; the other
    // taxon is not emitted), or a clause/sentence end, so that
    // name-list connectors ("and"/"or") and multi-word names ("mañío hembra")
    // are never treated as truncation points.
    // The past/plural tense joins the head only in the "also known as" form
    // (Agrostis "it was also known as Orcheston long grass"), so bare
    // "are known as" part/product predications ("the dried drupes are known
    // as annab" — Ziziphus) stay out; the ", after <explanation>" tail
    // (provenance: "after a village on Salisbury Plain") is a terminator,
    // like a subordinate clause.
    const r25 = sentence.match(/(?:(?:is|has\s+been|have\s+been|had\s+been)\s+(?:also\s+)?|(?:are|was|were)\s+also\s+)known\s+as\s+(?:the\s+)?(.+?)(?:\s+in\s+[A-Z\u00C0-\u024F][\w.''\u2019-]*(?:\s+[A-Z\u00C0-\u024F][\w.''\u2019-]*)*|\s+(?:because|since|which|who|whose|that|where|when|while|although|though|if|unless|until|but)\b|,\s+(?:which|who|whose|that|because|since|where|when|while|although|though|if|unless|but|after)\b|,\s+also\s+a\s+name\s+for\b|\s+and\s+(?:has|have|had|is|are|was|were)\b|[.;]\s*$)/i);
    // A use-specific form of the plant ("common reed used for this purpose is
    // known as Norfolk reed or water reed" — Phragmites) is named in a
    // thatching/horticultural role, not as a taxon alias.
    const r25Prologue = r25 ? sentence.slice(0, r25.index) : '';
    const r25UseSpecific = /\b(?:used|grown|cultivated|harvested|kept)\s+(?:for|as|in)\b/i.test(r25Prologue);
    // Language-first naming ("In Quechua, it is known as kiwicha and ataĉo")
    // asserts the following tokens ARE the taxon's names, like R68's "its
    // Chinese name is X" — so phonetic-only rejection must not veto them
    // (Amaranthus's "ataĉo").
    const r25LanguageFirst = /^\s*In\s+(?:the\s+)?[A-Z][a-zà-ÿ]+(?:\s+[a-zà-ÿ-]+)?\s*,\s*(?:it|they)\s+(?:is|are)\s+(?:also\s+)?known\s+as\b/i.test(sentence);
    if (r25 && !isInsideParens(sentence, r25.index) && !r25UseSpecific) {
      let capture = r25[1].trim();
      const bare = capture.replace(/["']/g, '').trim();
      const isSingleWord = bare.length > 0 && !/\s/.test(bare);
      // The matched phrase may swallow trailing stop words ("because some"), so
      // examine the text that follows the captured name itself.
      const nameEnd = r25.index + r25[0].indexOf(capture) + capture.length;
      const isExplanatory = /\b(?:because|since)\s+/i.test(sentence.slice(nameEnd));
      if (!(isSingleWord && isExplanatory)) {
        capture = capture.replace(/\s*[.,]\s*$/, '');
        if (capture.length < 200) caps.push({ rule: 'R25', capture: capture, allowPhonetic: r25LanguageFirst });
      }
    }

    // R25b: multilingual name lists — "is known as X in <A>, Y in <B> (and Z
    // in <C>)" (Cynodon dactylon: "arugampull in Tamil, garikēhullu in
    // Kannada and karuka in Malayalam"). R25's "in <Place>" terminator keeps
    // only the first item, so this rule captures the whole list when the
    // post-"known as" text carries two or more "in <Capitalized>" qualifiers
    // with a comma. Terminators mirror R25 (minus the "in <Place>" cut) plus
    // a ", and is/are" clause stop (cf. DESCRIPTIVE_CONTINUATION) so
    // non-name tails ("and is part of ...") stay out; the per-segment
    // trailing "in <Place>" strip downstream reduces each item to its name.
    const r25bKnownAsIdx = sentence.search(/known\s+as\s+/i);
    if (r25bKnownAsIdx !== -1) {
      const r25bAfter = sentence.slice(r25bKnownAsIdx);
      const r25bQuals = r25bAfter.match(/\sin\s+[A-Z][A-Za-z-]*/g) || [];
      if (r25bQuals.length >= 2 && /,/.test(r25bAfter)) {
        const r25b = sentence.match(/known\s+as\s+(?:the\s+)?(.+?)(?:,\s+and\s+(?:is|are|was|were|usually|typically|generally|commonly|widely|often)\b|\s+(?:because|since|which|who|whose|that|where|when|while|although|though|if|unless|until|but)\b|,\s+(?:which|who|whose|that|because|since|where|when|while|although|though|if|unless|but)\b|[.;]\s*$)/i);
        if (r25b) {
          const capture = finalizeCapture(r25b[1], 300);
          if (capture) caps.push({ rule: 'R25b', capture: capture });
        }
      }
    }

    // R26: "called X in Y" — language qualifier
    const r26 = sentence.match(/called\s+(.+?)\s+in\s+(?:Japanese|Afrikaans|Greek|Welsh|Spanish|French|German|Italian|Portuguese|Dutch|Russian|Chinese|Korean|Hindi|Arabic|Turkish|Persian|Thai|Vietnamese|Indonesian|Malay|Tagalog|Swahili|Zulu|Xhosa|Yoruba|Hausa|Amharic)/i);
    if (r26) {
      const capture = finalizeCapture(r26[1], 200);
      if (capture) caps.push({ rule: 'R26', capture: capture });
    }

    // R-lang: unquoted multilingual/indigenous naming list — "called X in the
    // <Lang> language, Y in the <Lang2> language, and both Z and W in the <Lang3>
    // language" (e.g. Cleomella serrulata: "The plant is called waaʼ in the Navajo
    // language, tumi in the Hopi language, and both aʼpilalu and ado꞉we in the Zuni
    // language."). extractNamesFromCapture strips each "in the <Lang> language"
    // qualifier per clause; the "both" lead-in is dropped via LEADING_PREFIX_PATTERNS.
    if (/(?:is|are|was|were)\s+called\s+.+?\s+in\s+(?:the\s+)?[A-Z][A-Za-zÀ-ÿ-]+\s+language\b/i.test(sentence)) {
      const rLang = sentence.match(/(?:is|are|was|were)\s+called\s+(.+?)\s*\.\s*$/i);
      if (rLang) {
        const capture = finalizeCapture(rLang[1], 300);
        if (capture) caps.push({ rule: 'R-lang', capture: capture });
      }
    }

    // R46: "where it is called X" / "called X" in subordinate clause (Farfugium "tsuwabuki")
    const r46 = sentence.match(/(?:where|in)\s+(?:it|this|the)(?:\s+(?:plant|species|tree))?\s+is\s+called\s+(.+?)(?:\s*[.,;]|$)/i);
    if (r46) {
      const r46Raw = r46[1];
      // CJK-annotated romanizations ("thaq-khu-tshe (塌棵菜) or wūtācài (乌塌菜,
      // 'dark drooping veggie')" — Tatsoi) — drop the native-script gloss but
      // keep every romanized name in the list; the annotation paren is not a
      // capture terminator. The explicit naming assertion lets the annotated
      // name's pinyin-style diacritics through the phonetic gate.
      const cjkGloss = /\s*\(\s*[^()]*[\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af][^()]*\)/g;
      const hadCjkGloss = new RegExp(cjkGloss.source).test(r46Raw);
      const capture = r46Raw
        .replace(cjkGloss, ' ')
        .replace(/\s*[(),].*$/, '')
        .trim();
      if (capture && capture.length < 200 && !hasCJK(capture) && !isInsideParens(sentence, r46.index)) {
        caps.push({ rule: 'R46', capture: capture, allowPhonetic: hadCjkGloss });
      }
    }

    // R79: language-first naming — "In French it is called chêne
    // pédonculé" (Quercus robur). The name follows the copula; the
    // language lead is a qualifier. Restricted to a pronoun subject and a
    // CJK-free capture so the section extractors keep owning the
    // multilingual/CJK name lists (Pseudocydonia).
    const r79 = sentence.match(/^\s*In\s+(?:the\s+)?[A-Z][a-z]+(?:\s+[a-z-]+)?\s*,?\s*(?:it|they)\s+(?:is|are)\s+called\s+(?:the\s+)?(.+?)(?:\s*[.,;]|$)/i);
    if (r79) {
      const capture = finalizeCapture(r79[1], 200);
      if (capture && !hasCJK(capture)) caps.push({ rule: 'R79', capture: capture });
    }

    // R47: "the pickle, Bogori aachar (বগৰি আচাৰ), is famous" — proper food-name
    // compound named after a generic food descriptor, before a parenthetical gloss.
    const r47 = sentence.match(/\b(?:pickles?|jam(?:s)?|preserves?|chutneys?|dishes?|drinks?|teas?|sauces?|curries?|stews?|soups?|breads?|cakes?)\s*,\s*([A-Z][A-Za-z-]*(?:\s+[A-Za-z-]+)*)\s*\(\s*[^)]*\s*\)/i);
    if (r47) {
      let capture = r47[1].replace(/\s*[.,]\s*$/, '').trim();
      if (capture && capture.length < 200) {
        caps.push({ rule: 'R47', capture: capture });
      }
    }

    // R27: "X (syn. Y) is..." — skip synonym, check for trailing common names
    // Already handled by extractNamesFromCapture filtering "syn." segments

    // R28: Parenthetical after binomial with "common names" inside
    const r28 = sentence.match(/\([A-Z][a-z]+\s+[a-z]+[^)]*,\s*(?:also\s+)?(?:called|known\s+as|commonly\s+known\s+as)\s+(.+?)\)/i);
    if (r28 && !r3 && !r6) {
      caps.push({ rule: 'R28', capture: r28[1] });
    }

    // R29: "called" after binomial parenthetical, comma before "is"
    const r29 = sentence.match(/\([A-Z][a-z]+\s+[a-z]+[^)]*\)\s*,\s*(?:also\s+)?(?:called|known\s+as)\s+(.+?)(?:\s+(?:is|was)\s+[a]\b|,)/i);
    if (r29) {
      caps.push({ rule: 'R29', capture: r29[1] });
    }

    // R29b: trailing item of a "known as A, …, and C is a …" intro list —
    // the lazy R29 capture stops at the first comma, dropping final items
    // (e.g. "and garden stonecrop is a succulent …")
    const r29b = sentence.match(/(?:called|known\s+as)\s+.+?,\s+and\s+([^()]+?)\s+(?:is|was)\s+(?:a|an|the)\b/i);
    if (r29b && r29b[1]) {
      caps.push({ rule: 'R29b', capture: r29b[1].trim() });
    }

    // R30: "are referred to as X" — passive plural
    const r30 = sentence.match(/are\s+referred\s+to\s+as\s+(?:a\s+)?(.+?)\.\s*$/i);
    if (r30) {
      // Same morphological-tail trim as R11 (Morus's colour sentence).
      const r30Head = r30[1].replace(/\s*,\s+(?:originating|with\s+(?:numerous|some|many)|and\s+not\s+necessarily|not\s+necessarily)\b.*$/i, '');
      const capture = finalizeCapture(r30Head, 300);
      if (capture && !/\b(?:dioecious|species|monoecious)\b/i.test(capture)) {
        caps.push({ rule: 'R30', capture: capture });
      }
    }

    // R31: "is a common name" / "is commonly called" / "is also a common
    // name for" — the subject is the name (Kerria japonica: "The genus
    // name Kerria is also a common name for the species" yields Kerria;
    // the "genus name" framing is stripped). Thalictrum's end-anchored
    // "Meadow-rue is a common name for plants in this genus" still matches.
    const r31 = sentence.match(/(?:is|are)\s+(?:also\s+)?(?:a\s+)?common\s+name\b/i);
    if (r31) {
      const subject = sentence.split(/\s+(?:is|are)\s+/i)[0].trim().replace(/^(?:the\s+)?(?:genus\s+)?name\s+/i, '');
      if (subject && !isSubjectBinomial(subject)) {
        caps.push({ rule: 'R31', capture: subject });
      }
    }

    // R32: "Numerous common names exist... such as X, Y, Z"
    const r32 = sentence.match(/common\s+names?\s+exist[^,]*,\s*(?:such\s+as\s+)?(.+?)\.\s*$/i);
    if (r32) {
      caps.push({ rule: 'R32', capture: r32[1] });
    }

    // R32b: "depending on region, such as X, Y, Z"
    const r32b = sentence.match(/depending\s+on\s+region\s*,\s*(?:such\s+as\s+)?(.+?)\.\s*$/i);
    if (r32b) {
      caps.push({ rule: 'R32b', capture: r32b[1] });
    }

    // R33: "The common name (ScientificName), also called..." 
    const r33 = sentence.match(/^(The\s+.+?)\s+\([^)]+\)\s*,\s*also\s+called\s+(?:the\s+)?(.+?)(?:\s+(?:is|was)\s+[a]\b|,)/i);
    if (r33) {
      caps.push({ rule: 'R33', capture: stripArticle(r33[1]).trim() });
      caps.push({ rule: 'R33', capture: r33[2] });
    }

    // ─── Common-name list constructions ──────────────────────────────────
    // R34: "with common names including" / "with common name" / "with various common names, such as" — capture to copula or end
    const r34 = sentence.match(/with\s+(?:various\s+)?common\s+names?\s*(?:,\s*suc+h\s+as\s*|including\s*)?(.+?)(?:\s+(?:is|was|are|were)\s+(?:a|an|the)\b|$)/i);
    if (r34) {
      const capture = finalizeCapture(r34[1], 300);
      if (capture) caps.push({ rule: 'R34', capture: capture });
    }

    // R35: "Common names include X, though..." — truncate at "though"
    const r35 = sentence.match(/common\s+names?\s+(?:for\s+.+?\s+)?(?:usually\s+)?(?:include|are)\s+(.+?)(?:\s*,\s*though\b|\s*[.,]|$)/i);
    if (r35) {
      const capture = finalizeCapture(r35[1], 200);
      if (capture) caps.push({ rule: 'R35', capture: capture });
    }

    // R35b: "Alternative names ... are X and Y" — alternative name list
    const r35b = sentence.match(/(?:alternative|other|local|regional)\s+names?\s+(?:for\s+.+?\s+)?(?:in\s+.+?\s+)?(?:are|include)\s+(.+?)(?:\s*[.,]|$)/i);
    if (r35b) {
      const capture = finalizeCapture(r35b[1], 300);
      if (capture) caps.push({ rule: 'R35b', capture: capture });
    }

    // R36: "(common name) is a genus" — parenthetical before "is a genus/species/plant"
    const r36 = sentence.match(/\)\s+\((.+?)\)\s+is\s+(?:a\s+)?(?:genus|species|plant)/i);
    if (r36) {
      caps.push({ rule: 'R36', capture: r36[1] });
    }

    // R37: "Chives, scientific name X, is" — leading name before "scientific name"
    const r37 = sentence.match(/^([A-ZÀ-Ÿ][\w.''-]+(?:\s+[\w.''-]+){0,3}),\s+scientific\s+name\s+/i);
    if (r37) {
      caps.push({ rule: 'R37', capture: r37[1] });
    }

    // R38: "X, often known as Y, Z, or W, is..." — appositive with "often known as"
    const r38 = sentence.match(/^([A-ZÀ-Ÿ][\w.''-]+(?:\s+[\w.''-]+){0,3})\s*,\s*(?:often\s+)?known\s+as\s+(.+?)(?:\s+(?:is|was)\s+(?:a|an|the)\b)/i);
    if (r38 && isSubjectBinomial(r38[1])) {
      caps.push({ rule: 'R38', capture: r38[2] });
    }

    // R39: "are commonly known as X, Y, or Z" — mid-sentence plural
    const r39 = sentence.match(/are\s+commonly\s+known\s+as\s+(.+?)(?:\s*[.,]|$)/i);
    if (r39) {
      const capture = finalizeCapture(r39[1], 200);
      if (capture) caps.push({ rule: 'R39', capture: capture });
    }

    // R80: "<plant plural> are (also) known as X" — a plant-form plural
    // subject (never a part word: "the dried drupes are known as annab"
    // stays out, cf. R25's restricted tense). Actinidia arguta: "In Korea,
    // kiwiberries are known as darae (다래)". The subject must be a plural
    // word (or "the plant/tree/...") to keep this from swallowing generic
    // "X is/are known as" prose.
    const r80 = sentence.match(/\b(?:the\s+)?(?:plants?|trees?|shrubs?|herbs?|vines?|grasses?|ferns?|(?!fruit|fruits|drupes?|leaf|leaves|flower|flowers|seed|seeds|bark|roots?|stems?|wood|nuts?|berries|bands?|strands?|veins?|sclerenchyma|girders?|tissues?|cells?|organs?|spurs|peduncles?|stamens?|pistils?|petals?|sepals?)[A-Za-z][\w'-]*(?:ies|s))\s+(?:are|were)\s+(?:also\s+)?known\s+as\s+(?:the\s+)?(.+?)(?:\s*[.,;]|$)/i);
    if (r80) {
      const capture = finalizeCapture(r80[1], 200);
      if (capture && !hasCJK(capture)) caps.push({ rule: 'R80', capture: capture });
    }

    // R40: "is also widely cultivated as an ornamental" — skip
    // (not a name extraction, no action needed)

    // R41: "In Russia, fireweed is made into a tea known as Ivan-Chai"
    // Match "known as" with or without preceding comma, but NOT when preceded
    // by a copula (is/are/was/were) which would indicate explanatory context
    // like "It is known as X because..." rather than a naming context.
    // The ",\s+a\s+term..." terminator stops a trailing shared-term clause from
    // leaking other genera as names (Echinocereus: "known as hedgehog cacti,
    // a term also used for the Pediocactus and Echinopsis" -> [hedgehog cacti]).
    const r41Match = sentence.match(/((?:,\s*|\s)(\w+)\s+known\s+as\s+)(.+?)(?:\s+\(|\s+because\s+|,\s+a\s+term\s+(?:also\s+)?(?:used|applied)\s+(?:for|to)\b|,\s*and\s+as\s+(?:a|an)\b|\s+(?:would|will|can|could|may|might|must|should)\b|(?:,?\s*(?:and\s+)?there\s+|\s+)(?:is|are|was|were)\b|$)/i);
    if (r41Match && !r8 && !r8b && !r6) {
      const preWord = r41Match[2].toLowerCase();
      // "a mode known as X" / "a condition known as X" name the mode or
      // condition, not the plant (Lolium arundinaceum: "a mode known as
      // vertical transmission", 'a condition known as "fescue foot" might
      // afflict cattle'). Preceding a custom/rite noun ("a fertility ritual
      // for girls known as the Bel Bibaaha" — Aegle marmelos) the naming
      // clause attaches to the custom, never the plant; plant-name
      // constructions in R41 keep generic vehicles like "a tea known as
      // Ivan-Chai" (fireweed) so those contrast cases stay live. Catching the
      // custom noun in the pre-match tail matters because the surface token
      // before "known as" can be an intermediate participant ("girls"), not
      // the custom itself. Variety/cultivar preWords are NOT excluded —
      // variety-level names still name the taxon.
      // An other-organism preWord ("a caterpillar known as the worst pest for
      // this plant" — Canna indica) makes that organism the naming subject,
      // not the plant; the pest nouns are the same ones the whole-name
      // classifier already rejects. The leading-whitespace copula terminators
      // above keep captures from stopping mid-word ("for th|is").
      if (!/^(?:is|are|was|were|be|been|also)$/.test(preWord) && !/^(?:mode|manner|process|mechanism|method|condition|phenomenon|syndrome|disease|spirit|deity|god|goddess)$/.test(preWord)
          // Plant substances named by "known as" are not the plant itself
          // ("natural amaranth pigments known as betalains" — Amaranthus).
          && !/^(?:pigments?|dyes?|resins?|saps?|waxes?|oils?|fibres?|fibers?)$/.test(preWord)
          && !isOtherOrganismJunk(preWord)
          && !/(?:ritual|rites?|ceremon(?:y|ies)|festival|celebration|customs?|traditions?)\b[^.]{0,60}$/.test(sentence.slice(0, r41Match.index).slice(-120))
          && !isInsideParens(sentence, r41Match.index)) {
        let capture = r41Match[3].replace(/\s*\(.*$/, '').trim();
        // Strip surrounding quotes and a trailing period ("Agave Noah". -> Agave Noah)
        capture = capture.replace(/^["'\u2018\u2019\u201C\u201D]+/, '').replace(/["'\u2018\u2019\u201C\u201D]+\.?\s*$/, '').trim();
        // "The species was formerly known as Dacrydium biforme" (Halocarpus
        // biformis) — a former binomial synonym, not a vernacular name.
        const formerBinomial = /\b(?:formerly|previously|once|originally)\s+(?:known|described|classified)\s+as\b/i.test(sentence)
          && /^[A-Z][a-z]+ [a-z]+[.,;]?$/.test(capture);
        if (!formerBinomial && capture && capture.length < 200 && capture.length > 2) {
          let trimmed = capture;
          // Trim at "and/or commonly as" even in comma lists (Wisteria: "Agrobacterium and commonly as crown gall, is...")
          if (/\b(?:and|or)\s+commonly\s+as\b/i.test(capture)) {
            trimmed = capture.replace(/\s+(?:and|or)\s+commonly\s+as\b.*/i, '').trim();
          }
          if (trimmed && !isGenericJunk(trimmed)) caps.push({ rule: 'R41', capture: trimmed });
        }
      }
    }

    // R65: "of X, as it is known to <group>" aside — "the roots and bark of
    // djundom, as it is known to them, to dye...". Single-token name after
    // "of"; downstream junk classifiers (generic/other-organism) filter
    // non-names ("of plants, as it is known..." -> "plants" dies there).
    const r65 = sentence.match(/\bof\s+([A-Za-zÀ-ÿ][\w''\u2019-]*)\s*,\s*as\s+it\s+is\s+known\s+to\b/i);
    if (r65) {
      caps.push({ rule: 'R65', capture: r65[1] });
    }

    // R48: regional common-name distribution —
    // "called X in <place>, Y, Z, or W in <place>, and V in <place>"
    // e.g. "being called flor de izote in Mexico, ... flores de palma (palm flowers)
    //       in Hidalgo and San Luis Potosí, guayas, cuaresmeñas, or chochos in Veracruz,
    //       and chochas in Tamaulipas"
    const r48 = sentence.match(/(?:being\s+)?(?:also\s+)?called\s+(.+?)\s*[.;]\s*$/i);
    const r48Places = (r48 && r48[1].match(/\sin\s+[A-ZÀ-Ÿ][A-Za-zÀ-ÿ-]*(?:\s+[A-ZÀ-Ÿ][A-Za-zÀ-ÿ-]*)*(?:\s+(?:and|&)\s+[A-ZÀ-Ÿ][A-Za-zÀ-ÿ-]*(?:\s+[A-ZÀ-Ÿ][A-Za-zÀ-ÿ-]*)*)*/g)) || [];
    if (r48 && r48Places.length >= 2) {
      let clause = r48[1];
      // Remove embedded sentence restarts ("yucca flowers are also called")
      clause = clause.replace(/\b[A-Za-z' -]+?\s+(?:flowers?|plants?|trees?|shrubs?)\s+are\s+(?:also\s+)?(?:called|known\s+as)\s+/gi, ' ');
      // Remove " in <Place>( and <Place>)*" qualifiers
      clause = clause.replace(/\s+in\s+[A-ZÀ-Ÿ][A-Za-zÀ-ÿ-]*(?:\s+[A-ZÀ-Ÿ][A-Za-zÀ-ÿ-]*)*(?:\s+(?:and|&)\s+[A-ZÀ-Ÿ][A-Za-zÀ-ÿ-]*(?:\s+[A-ZÀ-Ÿ][A-Za-zÀ-ÿ-]*)*)*/g, ' ');
      caps.push({ rule: 'R48', capture: clause });
    }

    // R50: quoted names after a naming verb — referred to as "winter (or spring) heather"
    const r50 = sentence.match(/(?:referred\s+to\s+as|called|known\s+as)\s+["'\u201C\u2018]([^"'\u201D\u2019]+)["'\u201D\u2019]/i);
    if (r50) {
      const inner = r50[1].trim();
      const bare = inner.replace(/["'\u201C\u201D]/g, '').trim();
      const isSingleWord = bare.length > 0 && !/\s/.test(bare);
      const nameEnd = r50.index + r50[0].length;
      const isExplanatory = /\b(?:because|since)\s+/i.test(sentence.slice(nameEnd));
      const hasJargon = /\b(?:logging|industry|lumber|timber|shipped|intergrades?|variety|anatomical|structures?|peduncles?|spurs|stamens?|pistils?|petals?|sepals?|leaves?|roots?|stems?|bark|wood|tissues?)\b/i.test(sentence);
      // A naming verb whose SUBJECT is a morphological structure names that
      // structure, not the plant (Festuca: "Bands of confluent strands that
      // reach veins are known as 'pillars'"). Scoped to the prologue so a
      // genuine plant name elsewhere in a sentence mentioning anatomy stays.
      const beforeR50 = sentence.slice(0, r50.index);
      const structuralSubject = /\b(?:bands?|strands?|veins?|sclerenchyma|girders?|epidermis|epidermal)\b/i.test(beforeR50);
      // Reject aliases bundled in a parenthetical directly after a scientific
      // binomial — they belong to that other taxon, not the article subject
      // (e.g. "Coffea canephora (known as \"Robusta\")").
      const beforeMatch = sentence.slice(0, r50.index);
      const otherTaxonAlias = /\([^()]*$/.test(beforeMatch)
        && /\b[A-Z][a-z]+\s+[a-z]+\s*\($/.test(beforeMatch);
      // Reject historical/etymological attribution after the quote: 'called
      // "Salvia" by the Romans' — the quoted name is the Latin name used by an
      // ancient people, not a common name. Bare "by the <People>" (no
      // "indigenous"/"people" qualifier) signals Latin-name usage; indigenous
      // attributions ("by the indigenous Cahuilla") use bare/qualified forms.
      const isPeopleAttribution = /\s+by\s+the?\s+[A-Z][a-z]+\b/.test(sentence.slice(nameEnd));
      // Cultivar prologues ("The selected cultivar X 'Ernest Wilson' (...)"):
      // the quoted names are cultivar epithets, not vernacular names.
      const cultivarPrologue = /\bcultivar\b/i.test(beforeMatch);
      // A naming verb governed by an ailment noun ('a condition known as
      // "fescue foot" might afflict cattle', Lolium arundinaceum) names the
      // ailment, not the plant — cf. R8's prologue disease guard, R1's
      // diseaseRemainder.
      const ailmentPrologue = /\b(?:condition|disease|disorder|syndrome|symptom|infection)\s+(?:referred\s+to\s+as|called|known\s+as)\s+["'\u201C\u2018]/i.test(sentence);
      // The quoted word is an epithet of another organism, not a name of
      // the taxon ("also referred to as 'friendly' endophytes" — the
      // endophyte is a symbiotic fungus). A vernacular name never needs a
      // following organism noun to complete it.
      const otherOrganismHead = /^\s+(?:endophytes?|fung(?:us|i)|bacteri(?:um|a)|microbes?|pathogens?)\b/i.test(sentence.slice(nameEnd));
      if (!(isSingleWord && isExplanatory) && !hasJargon && !structuralSubject && !otherTaxonAlias && !isPeopleAttribution && !cultivarPrologue && !ailmentPrologue && !otherOrganismHead) {
        // Expand "winter (or spring) heather" → "winter heather", "spring heather"
        const alt = inner.match(/^(.+?)\s+\(\s*(?:also\s+)?(?:or|and)\s+(.+?)\s*\)\s+(.+)$/i);
        if (alt) {
          caps.push({ rule: 'R50', capture: `${alt[1]} ${alt[3]}` });
          caps.push({ rule: 'R50', capture: `${alt[2]} ${alt[3]}` });
        } else {
          caps.push({ rule: 'R50', capture: inner });
        }
      }
    }

    // R51: "often/sometimes/frequently (also) called (the) X" — "often called the Cape heaths",
    // "sometimes also called Virgilia" (adverb and "called" may be separated by "also").
    // Terminates at "by <agent>" so attributions ("called the X by local
    // woodworkers") don't leak into the name; R50 captures the quoted name.
    // Exempts "by the <People>" (capitalized Latin-name marker, cf. R24).
    const r51 = sentence.match(/(?:often|sometimes|frequently)\s+(?:also\s+)?called\s+(?:the\s+)?(.+?)(?:\s+by\b(?!\s+the\s+[A-Z])|\s*[,.;]\s*|$)/i);
    if (r51) {
      const capture = finalizeCapture(r51[1], 200);
      // Part/feature gloss ("The bark has resin pockets (sometimes called
      // pitch patches)") names the part, not the taxon — see the R24 guard.
      if (capture && !isPartNamingClause(sentence, r51.index)) caps.push({ rule: 'R51', capture: capture });
    }

    // R51b: "is also called X" — e.g. "Valerian is also called cat's love due to..."
    const r51b = sentence.match(/is\s+also\s+called\s+(?:the\s+)?(.+?)(?:\s+by\s+the\b|\s+due\s+to\b|\s*\.\s*|$)/i);
    if (r51b) {
      const capture = finalizeCapture(r51b[1], 200);
      if (capture) caps.push({ rule: 'R51b', capture: capture });
    }

    // R94: sentence-initial adverbial naming clause — "Also called tat choy,
    // it is closely related to ..." (Tatsoi). R10 only handles "is also
    // called" / ", also called" and R24's lookbehind deliberately leaves
    // "also called" alone, so a lead clause with no preceding subject fell
    // through. The resumed anaphoric/definite subject ("it", "the plant") is
    // required so person or object attributions ("Also called Hieronymus
    // Tragus, he ...") stay out.
    const r94 = sentence.match(/^(?:Also|Commonly|Popularly)\s+(?:called|known\s+as|referred\s+to\s+as)\s+(?:the\s+)?(.+?),\s+(?:it|they|these|this|the\s+(?:plant|species|tree|shrub|herb|genus|family|vegetable|crop))\b/i);
    if (r94) {
      const capture = finalizeCapture(r94[1], 200);
      if (capture) caps.push({ rule: 'R94', capture: capture });
    }

    // R95: "borrowed the former name as X" — an explicit renaming assertion
    // ("Mandarin borrowed the former name as tākēcài", Tatsoi). The
    // qualifier-led "name as <Name>" shape names the taxon; a bare
    // "name as used/known" (no former-name qualifier) stays silent. The
    // asserted name may carry pinyin diacritics, so allowPhonetic.
    const r95 = sentence.match(/\b(?:former|old|original|earlier|previous)\s+names?\s+as\s+([A-Za-zÀ-ÿ\u0100-\u017F][\wÀ-ÿ\u0100-\u017F’-]*)/);
    if (r95) {
      caps.push({ rule: 'R95', capture: r95[1], allowPhonetic: true });
    }

    // R78: "will often be called X, Y, or Z" — a product/part subject
    // ("As a wood product its timber will often be called French oak,
    // Polish oak, Slavonian oak") names the taxon's timber names. Terminates
    // at ", or similar/other ..." (the trailing catch-all after the list).
    const r78 = sentence.match(/\bwill\s+(?:often|sometimes|usually|frequently)\s+be\s+called\s+(?:the\s+)?(.+?)(?:\s*,?\s+(?:or|and)\s+(?:similar|other|several|many)\b|[.;]\s*$|$)/i);
    if (r78) {
      const capture = finalizeCapture(r78[1], 300);
      if (capture) caps.push({ rule: 'R78', capture: capture });
    }

    // R52: native-script name paired with romanized transliteration in a naming
    // sentence — "the Standard Chinese name 七子花 qī zi huā" (bare) and
    // "common name in Standard Chinese 七子花 (qī zi huā)" (parenthetical).
    // Skipped when "color" precedes the pair: the CJK+roman names a COLOR
    // derived from the plant, not the plant itself (Kerria japonica: "they
    // call the golden yellow color ... yamabuki color (山吹色 yamabuki-iro)").
    const r52 = sentence.match(/([\u4e00-\u9fff\u3400-\u4dbf]+)\s*(?:\(\s*([A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F' -]{1,40})\s*\)|([A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F' -]{1,40})(?=[\s.,;)\u2014-]|$))/);
    if (r52 && /\bnames?\b/i.test(sentence) && !/\bcolou?r\b/i.test(sentence.slice(0, r52.index))) {
      const roman = (r52[2] || r52[3] || '').trim();
      if (roman && roman.length > 1 && !hasCJK(roman)) {
        caps.push({ rule: 'R52', capture: roman });
      }
    }

    // R42: "and native to Asia" / "previously known as" filtering
    // Handled by extractNamesFromCapture's DROP markers

    // R43: "are consumed... referred to as X" — food context (Ziziphus jujuba)
    // `\b` on the trigger keeps "used" from matching inside "focused" (Wild rice).
    const r43 = sentence.match(/\b(?:consumed|eaten|used)\b\s+.*?(?:referred\s+to\s+as|known\s+as)\s+(?:a\s+)?(.+?)\.\s*$/i);
    if (r43 && !/\b(?:species|dioecious|genus)\b/i.test(sentence)) {
      // A second, use clause after the name ("... known as tagette or
      // "marigold oil", and as a flavourant in the food and tobacco
      // industries" — Tagetes) is not another name.
      const r43Raw = r43[1].replace(/,\s*and\s+as\s+(?:a|an)\b.*$/i, '');
      const capture = finalizeCapture(r43Raw, 200);
      // A part-word subject ("where the seeds are known as hota seeds") names
      // the part; the trigger prefix ends where the capture begins.
      const r43Prologue = sentence.slice(0, r43.index + r43[0].length - r43[1].length);
      // A use-specific form ("common reed used for this purpose is known as
      // Norfolk reed or water reed" — Phragmites) and a product name ("The
      // paper was used to make books, known as kraing" — Morus) are not
      // taxon aliases.
      const r43UseSpecific = /\bused\s+(?:for\s+this\s+purpose|to\s+make)\b/i.test(r43Prologue);
      if (capture && !isGenericJunk(capture) && !r43UseSpecific && !PART_SUBJECT_NAMING.test(r43Prologue)) {
        caps.push({ rule: 'R43', capture: capture });
      }
    }

    // R44: "Borage (pronunciation; Binomial), also known as starflower" — leading name before complex parenthetical
    const r44 = sentence.match(/^([A-ZÀ-Ÿ][\w.''-]+(?:\s+[\w.''-]+){0,2})\s+\(\s*(?:[;|/]|or)\s*;/i);
    if (r44) {
      caps.push({ rule: 'R44', capture: r44[1] });
    }

    // R45: "and the subspecies" — stop extraction at subspecies mention (Lyonothamnus)
    // Handled by boundary in regex patterns

    // R53: "P. d. monilifera (Aiton) Eckenw., the plains cottonwood (syn. ...) ranges from..." —
    //      subspecies appositive naming a common name in a Variation/Taxonomy section
    const r53 = sentence.match(/^[A-Z]\.\s+[a-z]\.\s+[^,]+,\s+(?:the\s+)?([A-Za-z][a-z]+(?:[ '\u2019-][a-zA-Z]+)*)(?=\s+(?:\(\s*syn\.|(?:is|are|was|were|ranges|grows|occurs|spreads|extends|is\s+found|is\s+native|is\s+endemic)\b))/i);
    if (r53) {
      caps.push({ rule: 'R53', capture: r53[1] });
    }

    // R54: "It has many vernacular names among which are X, Y, Z" — vernacular name list
    const r54 = sentence.match(/(?:has|having|with)\s+(?:many|several|numerous|various)\s+(?:vernacular|common|local|regional|alternative|indigenous|traditional)\s+names?\s+among\s+(?:which|them)\s+(?:are|include)\s+(.+?)(?:\s*[.,]\s*$|$)/i);
    if (r54) {
      const capture = finalizeCapture(r54[1], 300);
      if (capture) caps.push({ rule: 'R54', capture: capture });
    }

    // R55: "known by its genus name, or sometimes as X and Y" — alternative
    // name list following an "or sometimes as" construction (Saxegothaea).
    const r55 = sentence.match(/\bor\s+sometimes\s+as\s+(.+?)(?=[.;]|$)/i);
    if (r55) {
      const capture = finalizeCapture(r55[1], 200);
      if (capture) caps.push({ rule: 'R55', capture: capture });
    }

    // R56: "Zinnia elegans (syn. Zinnia violacea) known as youth-and-age, common
    // zinnia or elegant zinnia, is an annual..." — parenthetical synonym then a
    // "known as" name list (Zinnia elegans).
    const r56 = sentence.match(/^([A-ZÀ-Ÿ][\w''\u2019-]+(?:\s+[\w''\u2019-]+){0,3})\s*\(\s*syn\.?\s+[^)]+\)\s+(?:also\s+)?known\s+as\s+(.+?)(?:\s+(?:is|was)\s+(?:a|an|the|some|one)\b|$)/i);
    if (r56) {
      const capture = finalizeCapture(r56[2], 200);
      if (capture) caps.push({ rule: 'R56', capture: capture });
    }

    // R57: "Bok choy (Am. Eng., ...), pak choi (Br. Eng., ...) or pok choi is a
    // type of..." — leading dialect-annotated name list (Bok choy).
    const r57 = sentence.match(/^([A-ZÀ-Ÿ][\w''\u2019-]+(?:\s+[\w''\u2019-]+){0,2})\s*\([^)]*\)\s*,\s*([A-ZÀ-Ÿa-zà-ÿ][\w''\u2019-]+(?:\s+[\w''\u2019-]+){0,2})\s*\([^)]*\)\s*,?\s+or\s+([a-zà-ÿ][\w''\u2019-]+(?:\s+[\w''\u2019-]+){0,2})\s+(?:is|was)\s+(?:a|an|the)\b/i);
    if (r57) {
      caps.push({ rule: 'R57', capture: r57[1] });
      caps.push({ rule: 'R57', capture: r57[2] });
      caps.push({ rule: 'R57', capture: r57[3] });
    }

    // R58: "It is also sometimes spelled as pak choi, bok choi, and pak choy." or
    // "The common name is also spelled false spirea." — alternate spellings list
    // (Bok choy, Sorbaria sorbifolia). The [^()] guard keeps it from also firing
    // on parenthetical "(also spelled camomile)" glosses, which are expanded
    // separately during capture cleanup.
    const r58 = sentence.match(/spelled\s+(?:as\s+)?([^()]+?)\.\s*$/i);
    if (r58) {
      const capture = finalizeCapture(r58[1], 200);
      if (capture) caps.push({ rule: 'R58', capture: capture });
    }

    // R59: "Southern or annual wild rice (Z. aquatica), also an annual, grows..." —
    // "X or Y (abbreviated binomial)" alternative names (Wild rice).
    const r59 = sentence.match(/^([A-ZÀ-Ÿ][\w''\u2019-]+)\s+or\s+(.+?)\s+\(([A-Z]\.\s+[a-z]+[^)]*)\)/i);
    if (r59) {
      const alt = r59[2].trim();
      const words = alt.split(/\s+/);
      if (words.length > 1) {
        caps.push({ rule: 'R59', capture: `${r59[1]} ${words.slice(1).join(' ')}` });
      }
      caps.push({ rule: 'R59', capture: alt });
    }

    // R60: "Jujube (UK ; US  or ), sometimes jujuba, scientific name Ziziphus
    // jujuba..." — leading name plus a secondary alternative name (Jujube).
    const r60 = sentence.match(/^([A-ZÀ-Ÿ][\w''\u2019-]+)\s*\([^)]*\)\s*,?\s*(?:sometimes|also)\s+([a-zà-ÿ][\w''\u2019-]*)\s*,\s*scientific\s+name\b/i);
    if (r60) {
      caps.push({ rule: 'R60', capture: r60[1] });
      caps.push({ rule: 'R60', capture: r60[2] });
    }

    addNames(caps, results, seenKeys, trace, sentence, subjectTaxon);
  }

  // --- Post-process: expand "the X or Y family" → "X family, Y family" ---
  const expanded = [];
  for (const name of results) {
    const familyMatch = name.match(/^(.+?)\s+or\s+(.+?)\s+(family|genus|species)\s*$/i);
    if (familyMatch) {
      const shared = familyMatch[3];
      const a = `${familyMatch[1]} ${shared}`.trim();
      const b = `${familyMatch[2]} ${shared}`.trim();
      for (const n of [a, b]) {
        const key = n.toLowerCase();
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          expanded.push(n);
          if (trace) trace.captures.push({ name: n, rule: 'Post-process: family' });
        }
      }
    } else {
      expanded.push(name);
    }
  }

  // Names grounded in the article's own usage: shorter head forms of
  // modifier-led names, and the lowercase vernacular of a genus/family taxon.
  addDerivedHeadForms(expanded, seenKeys, trace, processed);
  addCompoundHeadForms(expanded, seenKeys, trace, processed);
  addGenusVernacular(subjectTaxon, expanded, seenKeys, trace, processed);

  return expanded;
}

function extractWikipediaCommonNames(text) {
  return _extractWikipediaCommonNames(text, null);
}

// Debug helper: runs the full extraction pipeline while recording every
// decision. Returns { names, captures, rejected, skippedSentences }.
//   - names:            identical to extractWikipediaCommonNames(text)
//   - captures:         accepted names, labeled with the rule that produced them
//   - rejected:         names/captures dropped, labeled with the classifier
//                       (isGenericJunk, isGeographicJunk, isProcedural, hasCJK,
//                       isPronunciationNotation, isMeaningParen, provenance, duplicate)
//   - skippedSentences: sentences gated out by isTaxonomicSentence
function traceExtraction(text) {
  const trace = { captures: [], rejected: [], skippedSentences: [] };
  const names = _extractWikipediaCommonNames(text, trace);
  return Object.assign({ names }, trace);
}

module.exports = {
  parseGbifVernacularName,
  extractNamesFromCapture,
  extractWikipediaCommonNames,
  traceExtraction
};
