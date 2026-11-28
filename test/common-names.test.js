const { test } = require('node:test');
const assert = require('node:assert');
const { extractWikipediaCommonNames, parseGbifVernacularName } = require('../src/wiki-extract');

const TESTS = [
  {
    name: 'Lavandula latifolia (appositive "known as" list with "or" connector, demonym "Portuguese" prefix)',
    extract: 'Lavandula latifolia, known as broadleaved lavender, spike lavender, aspic lavender or Portuguese lavender, is a flowering plant in the family Lamiaceae, native to the western Mediterranean basin.',
    expected: ['broadleaved lavender', 'spike lavender', 'aspic lavender', 'Portuguese lavender'],
  },
  {
    name: 'Callicarpa (genus Selected species names filtered — species-level names not genus aliases)',
    extract: 'Callicarpa, commonly known as beautyberry, is a genus of shrubs and small trees in the family Lamiaceae.\n\n== Selected species ==\n\nCallicarpa americana (American beautyberry) is native to the southeastern United States.\nCallicarpa japonica (Japanese beautyberry), native to Japan, is also cultivated in gardens. It is called Murasakishikibu in Japanese, in honor of Murasaki Shikibu.\nCallicarpa dichotoma (Purple beautyberry), native to Japan, China, and Korea.',
    expected: ['beautyberry'],
  },
  {
    name: 'Eschscholzia californica (appositive with article, or connector)',
    extract: 'Eschscholzia californica, the California poppy, golden poppy, Mexican poppy, California sunlight or cup of gold, is a species of flowering plant in the family Papaveraceae, native to the United States and Mexico.',
    expected: ['California poppy', 'golden poppy', 'Mexican poppy', 'California sunlight', 'cup of gold'],
  },
  {
    name: 'Erica vagans (appositive, place-name prefix "Cornish" not binomial-lookalike)',
    extract: 'Erica vagans, the Cornish heath or wandering heath, is a species of flowering plant in the family Ericaceae, native to Ireland, Cornwall, western France and Spain.',
    expected: ['Cornish heath', 'wandering heath'],
  },
  {
    name: 'Stellaria media (appositive without article, single name)',
    extract: 'Stellaria media, chickweed, is an annual flowering plant in the family Caryophyllaceae.',
    expected: ['chickweed'],
  },
  {
    name: 'Lactuca serriola (also called, with parenthetical aside)',
    extract: 'Lactuca serriola, also called prickly lettuce, milk thistle (not to be confused with Silybum marianum, also called milk thistle), compass plant, and scarole, is an annual or biennial plant in the tribe Cichorieae within the family Asteraceae.',
    expected: ['prickly lettuce', 'milk thistle', 'compass plant', 'scarole'],
  },
  {
    name: 'Origanum onites (appositive with article, or connector, language qualifier, Greek parenthetical)',
    extract: 'Origanum onites, the Cretan oregano, Greek oregano, pot marjoram or Ellinikí rίgani in Greek (Ελληνική ρίγανη), is a plant species in the genus Origanum found in Sicily, Greece and Turkey.',
    expected: ['Cretan oregano', 'Greek oregano', 'pot marjoram', 'Ellinikí rίgani'],
  },
  {
    name: 'Malephora crocea (known by the common names)',
    extract: "Malephora crocea is a species of succulent perennial flowering plant in the ice plant family known by the common names 'coppery mesemb' and 'red ice plant'.",
    expected: ['coppery mesemb', 'red ice plant'],
  },
  {
    name: 'Lewisia cotyledon (known by the common names)',
    extract: 'Lewisia cotyledon is a species of flowering plant in the family Montiaceae known by the common names Siskiyou lewisia and cliff maids.',
    expected: ['Siskiyou lewisia', 'cliff maids'],
  },
  {
    name: 'Mimulus ringens (known by the common names — place-name prefix "Allegheny")',
    extract: 'Mimulus ringens is a species of monkeyflower known by the common names Allegheny monkeyflower and square-stemmed monkeyflower.',
    expected: ['Allegheny monkeyflower', 'square-stemmed monkeyflower'],
  },
  {
    name: 'Catharanthus roseus (place-name prefix "Madagascar" not binomial-lookalike)',
    extract: 'Catharanthus roseus, commonly known as bright eyes, Cape periwinkle, graveyard plant, Madagascar periwinkle, old maid, pink periwinkle, rose periwinkle, is a perennial species of flowering plant in the family Apocynaceae.',
    expected: ['bright eyes', 'Cape periwinkle', 'graveyard plant', 'Madagascar periwinkle', 'old maid', 'pink periwinkle', 'rose periwinkle'],
  },
  {
    name: 'Catharanthus roseus (has many vernacular names among which are X, Y, Z)',
    extract: 'Catharanthus roseus, commonly known as bright eyes, Cape periwinkle, graveyard plant, Madagascar periwinkle, old maid, pink periwinkle, rose periwinkle, is a perennial species of flowering plant in the family Apocynaceae. It has many vernacular names among which are arivotaombelona or rivotambelona, tonga, tongatse or trongatse, tsimatiririnina, and vonenina.',
    expected: ['bright eyes', 'Cape periwinkle', 'graveyard plant', 'Madagascar periwinkle', 'old maid', 'pink periwinkle', 'rose periwinkle', 'arivotaombelona', 'rivotambelona', 'tonga', 'tongatse', 'trongatse', 'tsimatiririnina', 'vonenina'],
  },
  {
    name: 'Oreomecon crocea (appositive without article, common name prefix)',
    extract: 'Oreomecon crocea, common name ice poppy, is a species of flowering plant in the poppy family.',
    expected: ['ice poppy'],
  },
  {
    name: 'Delosperma (etymology gloss parenthetical "(\'delos\'=evident, \'sperma\'=seed)" not common names)',
    extract: "Delosperma ('delos'=evident, 'sperma'=seed) is a genus of around 170 species of succulent plants, formerly included in Mesembryanthemum in the family Aizoaceae.",
    expected: [],
  },
  {
    name: 'Viburnum edule (appositive with article, long list, no comma before verb)',
    extract: 'Viburnum edule, the squashberry, mooseberry, moosomin, moosewood viburnum, pembina, pimina, highbush cranberry, or lowbush cranberry is a species of shrub.',
    expected: ['squashberry', 'mooseberry', 'moosomin', 'moosewood viburnum', 'pembina', 'pimina', 'highbush cranberry', 'lowbush cranberry'],
  },
  {
    name: 'Ulmus americana (generally known as)',
    extract: 'Ulmus americana, generally known as the American elm or, less commonly, as the white elm or water elm, is a species of elm native to eastern North America.',
    expected: ['American elm', 'white elm', 'water elm'],
  },
  {
    name: 'Populus (English names include, with empty parens)',
    extract: 'Populus is a genus of 25\u201330 species of deciduous flowering plants in the family Salicaceae, native to most of the Northern Hemisphere. English names variously applied to different species include poplar ( ), aspen, and cottonwood.',
    expected: ['poplar', 'aspen', 'cottonwood'],
  },
  {
    name: 'Sambucus nigra (Common names include)',
    extract: 'Sambucus nigra is a temperate species of tree or shrub in the family Viburnaceae native to the Azores, Europe, and the Middle East. Common names include elder, elderberry, black elder, European elder, European elderberry, and European black elderberry.',
    expected: ['elder', 'elderberry', 'black elder', 'European elder', 'European elderberry', 'European black elderberry'],
  },
  {
    name: 'Allium tricoccum (parenthetical with commonly known as)',
    extract: 'Allium tricoccum (commonly known as ramps, ramson, wild leek, wood leek, or wild garlic) is a bulbous perennial flowering plant in the amaryllis family Amaryllidaceae.',
    expected: ['ramps', 'ramson', 'wild leek', 'wood leek', 'wild garlic'],
  },
  {
    name: 'Allium tricoccum full (larger extract — no indigenous cuisines)',
    extract: 'Allium tricoccum (commonly known as ramps, ramson, wild leek, wood leek, or wild garlic) is a bulbous perennial flowering plant in the amaryllis family Amaryllidaceae. It is a North American species of wild onion or garlic found in eastern North America. Many of the common English names for this plant are also used for other Allium species, particularly the similar Allium ursinum, which is native to Eurasia.  An edible plant, Allium tricoccum is used in a variety of North American and indigenous cuisines, and has also been used by Native Americans in traditional medicine. A French rendering (chicagou) of a Miami–Illinois name for this plant is the namesake of the American city of Chicago.',
    expected: ['ramps', 'ramson', 'wild leek', 'wood leek', 'wild garlic'],
  },
  {
    name: 'Rubus idaeus ("also called" in middle segment)',
    extract: 'Rubus idaeus (raspberry, also called red raspberry or occasionally European red raspberry to distinguish it from other raspberry species) is a red-fruited species of Rubus native to Eurasia and commonly cultivated in other temperate regions.',
    expected: ['raspberry', 'red raspberry'],
  },
  {
    name: 'Quercus robur (comma-separated list without article)',
    extract: 'Quercus robur, pedunculate oak, European oak, or English oak, is a species of flowering plant in the beech and oak family, Fagaceae.',
    expected: ['pedunculate oak', 'European oak', 'English oak'],
  },
  {
    name: 'Olea europaea ("botanical name" prefix stripped)',
    extract: 'The olive (botanical name Olea europaea, "European olive") is a species of subtropical evergreen tree in the family Oleaceae.',
    expected: ['European olive'],
  },
  {
    name: 'Rubus parviflorus (relative clause not matched — no "fruit of which")',
    extract: 'Rubus parviflorus, the fruit of which is commonly called the thimbleberry or redcap, is a species of Rubus with large hairy leaves and no thorns.',
    expected: ['thimbleberry', 'redcap'],
  },
  {
    name: 'Asimina triloba (appositive with article, among many regional names filler)',
    extract: 'Asimina triloba, the American papaw, pawpaw, paw paw, or paw-paw, among many regional names, is a species of small deciduous tree.',
    expected: ['American papaw', 'pawpaw', 'paw paw', 'paw-paw'],
  },
  {
    name: 'Rosa rubiginosa (parenthetical with syn. filter)',
    extract: 'Rosa rubiginosa (sweet briar, sweetbriar rose, sweet brier or eglantine; syn. R. eglanteria) is a species of rose native to Europe and western Asia.',
    expected: ['sweet briar', 'sweetbriar rose', 'sweet brier', 'eglantine'],
  },
  {
    name: 'Jasminum officinale (also known as in second paragraph)',
    extract: 'Jasminum officinale, known as the common jasmine or simply jasmine, is a species of flowering plant in the olive family Oleaceae. It is native to the Caucasus and parts of Asia, also widely naturalized.\nIt is also known as summer jasmine, poet\'s jasmine, white jasmine, true jasmine or jessamine, and is particularly valued by gardeners throughout the temperate world for the intense fragrance of its flowers in summer. It is also the National flower of Pakistan.',
    expected: ['common jasmine', 'jasmine', 'summer jasmine', 'poet\'s jasmine', 'white jasmine', 'true jasmine', 'jessamine'],
  },
  {
    name: 'Crataegus rhipidophylla (no over-consumption — no geographic terms)',
    extract: 'Crataegus rhipidophylla is a species of hawthorn which occurs naturally from southern Scandinavia and the Baltic region to France, the Balkan Peninsula, Turkey, Caucasia, and Ukraine. It is poorly known as a landscape and garden plant, but seems to have potential for those uses.',
    expected: [],
  },
  {
    name: 'Abies balsamea ("X or Y is" construction)',
    extract: 'Abies balsamea or balsam fir is a North American fir, native to most of eastern and central Canada (Newfoundland west to central Alberta) and the northeastern United States (Minnesota east to Maine, and south in the Appalachian Mountains to West Virginia).',
    expected: ['balsam fir'],
  },
  {
    name: 'Abronia latifolia ("known commonly as X, or Y. It is")',
    extract: 'The perennial flower Abronia latifolia or Abronia arenaria is a species of sand-verbena known commonly as the coastal sand-verbena, or yellow sand-verbena. It is native to the west coast of North America.',
    expected: ['coastal sand-verbena', 'yellow sand-verbena'],
  },
  {
    name: 'Acer buergerianum (parenthetical with semicolons and Chinese translations)',
    extract: 'Acer buergerianum (trident maple; simplified Chinese: 三角枫; traditional Chinese: 三角楓; pinyin: sānjiǎofēng) is a species of maple native to eastern China (from Shandong west to southeastern Gansu, south to Guangdong, and southwest to Sichuan), Taiwan and Japan.',
    expected: ['trident maple'],
  },
  {
    name: 'Farfugium japonicum (parenthetical "syn." filtered out)',
    extract: 'Farfugium japonicum (syn. Ligularia tussilaginea) is a species of flowering plant in the family Asteraceae, also known as leopard plant, green leopard plant or tractor seat plant. It is native to streams and seashores of Japan, where it is called tsuwabuki (石蕗).\n\n',
    expected: ['leopard plant', 'green leopard plant', 'tractor seat plant', 'tsuwabuki'],
  },
  {
    name: 'Iris foetidissima (no cross-sentence overreach — no "bruised")',
    extract: 'Iris foetidissima, the stinking iris, gladdon, Gladwin iris, roast-beef plant, or stinking gladwin, is a species of flowering plant in the family Iridaceae, found in open woodland, hedgebanks and on sea-cliffs.\nIts natural range is Western Europe, including England (south of Durham) and also Ireland, and from France south and east to N. Africa, Italy and Greece. \n\nIt is one of two iris species native to Britain, the other being the yellow iris (Iris pseudacorus).\nIt has tufts of dark green leaves. Its flowers are usually of a dull, leaden-blue colour, or dull buff-yellow tinged with blue. The petals have delicate veining. It blooms between June and July, but the flowers only last a day or so.\nThe green seed capsules, which remain attached to the plant throughout the winter, are 5\u20138 cm (2\u20133 in) long; and the seeds are scarlet.\nIt is known as "stinking" because some people find the smell of its leaves unpleasant when crushed or bruised, an odour that has been described as "beefy". Its common names of \'gladdon\' and \'gladwyn\' or \'gladwin\', are in reference to an old word for a sword (Latin gladius) due to the shape of the iris\'s leaves.\nThis plant is cultivated in gardens in the temperate zones. Both the species and its cultivar \'Variegata\' have gained the Royal Horticultural Society\'s Award of Garden Merit.',
    expected: ['stinking iris', 'gladdon', 'Gladwin iris', 'roast-beef plant', 'stinking gladwin'],
  },
  {
    name: 'Pelargonium ("commonly called" with period before next sentence)',
    extract: 'Pelargonium () is a genus of flowering plants commonly called geraniums, pelargoniums, or storksbills. It includes about 280 species of perennials, succulents, and shrubs.',
    expected: ['geraniums', 'pelargoniums', 'storksbills', 'pelargonium'],
  },
  {
    name: 'Erigeron glaucus (singular "common name" not just "common names")',
    extract: 'Erigeron glaucus is a species of flowering plant in the family Asteraceae known by the common name seaside fleabane, beach aster, or seaside daisy. It is native to the  West Coast of the United States.',
    expected: ['seaside fleabane', 'beach aster', 'seaside daisy'],
  },
  {
    name: 'Quercus agrifolia ("The common name (ScientificName)")',
    extract: 'The coast live oak (Quercus agrifolia), also called the California live oak, is a live oak (an semi-evergreen oak) native to the California Floristic Province.',
    expected: ['coast live oak', 'California live oak'],
  },
  {
    name: 'Narcissus pseudonarcissus ("commonly named" prefix stripped)',
    extract: 'Narcissus pseudonarcissus, commonly named the wild daffodil or Lent lily (Welsh: Cennin Pedr), is a perennial flowering plant.',
    expected: ['wild daffodil', 'Lent lily'],
  },
  {
    name: 'Tillandsia usneoides (common name before parenthetical, not scientific name inside)',
    extract: 'Spanish moss (Tillandsia usneoides) is an epiphytic flowering plant that often grows upon large trees in tropical and subtropical climates.',
    expected: ['Spanish moss'],
  },
  {
    name: 'Oreomecon nudicaulis ("synonym" prefix filtered)',
    extract: 'Oreomecon nudicaulis, synonym Papaver nudicaule, the Iceland poppy, is a boreal flowering plant.',
    expected: ['Iceland poppy'],
  },
  {
    name: 'Alstroemeria aurea ("The name X is often applied to")',
    extract: 'Alstroemeria aurea is a species of flowering plant in the family Alstroemeriaceae, native to Chile and Argentina, but naturalised in Australia, New Zealand and the United Kingdom. It is also widely cultivated as an ornamental.\n\n\n== Common names ==\nCommon names include yellow alstroemeria, though cultivars have been selected in a range of colours. The name Peruvian lily is often applied to this and other species of Alstroemeriaceae, despite the fact that most are not native to that country.',
    expected: ['yellow alstroemeria', 'Peruvian lily'],
  },
  {
    name: 'Leucanthemum ("Common names for X usually include" with parenthetical examples)',
    extract: 'Leucanthemum is a genus of flowering plants in the aster family, Asteraceae. Species range naturally from Europe through the Caucasus, Turkey, Iran, Central Asia, and Siberia to the Russian Far East. Some species are known on other continents as introduced species, and some are cultivated as ornamental plants. The name Leucanthemum derives from the Greek words λευκός – leukos ("white") and ἄνθεμον – anthemon ("flower").  Common names for Leucanthemum species usually include the name daisy (e.g. ox-eye daisy, Shasta daisy), but "daisy" can also refer to numerous other genera in the Asteraceae family.',
    expected: ['daisy', 'ox-eye daisy', 'Shasta daisy'],
  },
  {
    name: 'Clematis montana ("also" prefix in middle segment)',
    extract: 'Clematis montana, the mountain clematis, also Himalayan clematis or anemone clematis, is a flowering plant in the buttercup family Ranunculaceae.',
    expected: ['mountain clematis', 'Himalayan clematis', 'anemone clematis'],
  },
  {
    name: 'Arachis hypogaea (geographic qualifiers in parentheticals)',
    extract: 'The peanut (Arachis hypogaea), also known as the groundnut, goober (US, via Kikongo), goober pea, pindar (US, via Kikongo) or monkey nut (UK), is a legume crop grown mainly for its edible seeds.',
    expected: ['peanut', 'groundnut', 'goober', 'goober pea', 'pindar', 'monkey nut'],
  },
  {
    name: 'Chamaecyparis obtusa (CJK characters filtered)',
    extract: 'Chamaecyparis obtusa is a species of Chamaecyparis, native to central Japan. It is an important tree in Japanese forestry, called hinoki. Common names include Japanese cypress, hinoki cypress, hinoki, and 桧.',
    expected: ['Japanese cypress', 'hinoki cypress', 'hinoki'],
  },
  {
    name: 'Arctostaphylos uva-ursi (name before descriptive parenthetical; "exist...such as")',
    extract: 'Arctostaphylos uva-ursi is a plant species of the genus Arctostaphylos widely distributed across circumboreal regions of the subarctic Northern Hemisphere. Kinnikinnick (from the Unami language for smoking "mixture") is a common name in Canada and the United States. Growing up to 30 centimetres (12 inches) in height, the leaves are evergreen. The flowers are white to pink and the fruit is a red berry.\nOne of several related species referred to as bearberry, its specific epithet uva-ursi means "grape of the bear" in Latin, similar to the meaning of the generic epithet Arctostaphylos (Greek for "bear grapes").\n\n== Etymology ==\nThe genus name of Arctostaphylos uva-ursi comes from the Greek words arctos (meaning bear) and staphyle (meaning "bunch of grapes") in reference to the fruits which form grape-like clusters. In the wild, the fruits are commonly eaten by bears. The specific epithet, uva-ursi, comes from the Latin words uva (meaning grape) and ursus (bear), reflected by the bearberry nickname.\nThe common name, kinnikinnick, is an Algonquin word meaning "smoking mixture". Native Americans and early pioneers smoked the dried uva-ursi leaves and bark alone or mixed with other herbs, tobacco or dried dogwood bark in pipes. Numerous common names exist, depending on region, such as mealberry, sandberry, mountain-box, fox-plum, hog-crawberry, and barren myrtle.',
    expected: ['Kinnikinnick', 'mealberry', 'sandberry', 'mountain-box', 'fox-plum', 'hog-crawberry', 'barren myrtle'],
  },
  {
    name: 'Arisaema triphyllum (appositive + "referred to as")',
    extract: 'Arisaema triphyllum, the Jack-in-the-pulpit, is a species of flowering plant in the arum family Araceae. It is a member of the Arisaema triphyllum complex, a group of four or five closely related taxa in eastern North America. The specific name triphyllum means "three-leaved", a characteristic feature of the species, which is also referred to as Indian turnip, bog onion, and brown dragon.',
    expected: ['Jack-in-the-pulpit', 'Indian turnip', 'bog onion', 'brown dragon'],
  },
  {
    name: 'Coffea (pronoun descriptive clauses after "referred to as" rejected)',
    extract: 'The fruit is often referred to as a "coffee cherry", and it contains two seeds, called "coffee beans".',
    expected: ['coffee cherry', 'coffee beans'],
  },
  {
    name: 'Coffea (aliases of other species in parenthetical binomial rejected)',
    extract: 'The coffee trade relies heavily on two of the over 120 species, Coffea arabica (commonly known simply as "Arabica"), which accounts for around 55% of the world\'s coffee production, and Coffea canephora (known as "Robusta"), which accounts for around 45%.',
    expected: [],
  },
  {
    name: 'Wisteria frutescens (no "previously known as")',
    extract: 'Wisteria frutescens (common names American wisteria, swamp wisteria, Mississippi wisteria, and Atlantic wisteria) is a woody, deciduous, perennial climbing vine.\nRhizobium radiobacter, previously known as Agrobacterium tumefaciens and commonly as crown gall, is a soil-borne bacterium that occasionally infects wisteria.',
    expected: ['American wisteria', 'swamp wisteria', 'Mississippi wisteria', 'Atlantic wisteria'],
  },
  {
    name: 'Aegagropila brownii (single-word name before parenthetical)',
    extract: 'Marimo (also known as Cladophora ball, moss ball, moss ball pet, or lake ball) is a rare growth form of Aegagropila brownii (a species of filamentous green algae) in which the algae grow into large green spheres with a velvety appearance.\nThe species can be found in a number of lakes and rivers in Japan and Northern Europe. Colonies of marimo balls are known to form in Japan and Iceland, but their population has been declining.',
    expected: ['Marimo', 'Cladophora ball', 'moss ball', 'moss ball pet', 'lake ball'],
  },
  {
    name: 'Lilium regale (geographic qualifier "in New Zealand" filtered)',
    extract: "Lilium regale, called the regal lily, royal lily, king's lily,or, in New Zealand, the Christmas lily, is a species of flowering plant in the lily family Liliaceae, with trumpet-shaped flowers.",
    expected: ['regal lily', 'royal lily', "king's lily", 'Christmas lily'],
  },
  {
    name: 'Pinus palustris (scientific name in parenthetical not leaked)',
    extract: 'The longleaf pine (Pinus palustris) is a pine species native to the Southeastern United States, found along the coastal plain from East Texas to southern Virginia, extending into northern and central Florida.',
    expected: ['longleaf pine'],
  },
  {
    name: 'Cornus controversa (taxonomic annotation between ) and verb)',
    extract: 'Cornus controversa (wedding cake tree), syn. Swida controversa, is a species of flowering plant in the dogwood family Cornaceae.',
    expected: ['wedding cake tree'],
  },
  {
    name: 'Picea engelmannii ("with the common names" lists names directly)',
    extract: 'Picea engelmannii, with the common names Engelmann spruce, mountain spruce, and silver spruce, is a species of spruce native to western North America.',
    expected: ['Engelmann spruce', 'mountain spruce', 'silver spruce'],
  },
  {
    name: 'Elegia tectorum ("more commonly X" construction)',
    extract: 'Elegia tectorum, previously Chondropetalum tectorum or Restio tectorum, more commonly Cape thatching reed, or dakriet (in Afrikaans), is a member of the restio family, Restionaceae.',
    expected: ['Cape thatching reed', 'dakriet'],
  },
  {
    name: 'Phedimus spurius ("formerly" prefix stripped from segments)',
    extract: 'Phedimus spurius, formerly Sedum spurium, the Caucasian stonecrop or two-row stonecrop, is a species of flowering plant in the family Crassulaceae.',
    expected: ['Caucasian stonecrop', 'two-row stonecrop'],
  },
  {
    name: 'Arrhenatherum elatius (intro with abbreviation period, habitat with other species in parens)',
    extract: "Arrhenatherum elatius is a species of flowering plant in the grass family Poaceae, commonly known as false oat-grass, and also bulbous oat grass (subsp. bulbosum), tall oat-grass, tall meadow oat, onion couch and tuber oat-grass. It is native throughout Europe (including Iceland), and also western and southwestern Asia (south to Jordan and Iran), and northwestern Africa (Morocco to Tunisia). This tufted grass is sometimes used as an ornamental grass and is sometimes marketed as \"cat grass\".\nOutside of its native range it can be found elsewhere as an introduced species. It is found especially in prairies, at the side of roads and in uncultivated fields. The bulbous subspecies can be a weed of arable land. It is palatable grass for livestock and is used both as forage (pasture) and fodder (hay and silage).\n\n\n== Description ==\nThis coarse grass can grow to 1.80 m (6 ft) tall. The leaves are 4\u201310 mm (0\u20130 in) wide, bright green, broad, slightly hairy, and rough. The ligule is 1\u20133 mm (0\u20130 in) long and smooth edged. The panicle is up to 30 cm (12 in), and the bunched spikelets have projecting and angled awns up to 17 mm (1 in) long, green or purplish. The panicles often remain into winter. The spikelets are oblong or gaping. It flowers from June to September.  The roots are yellow.\nFour subspecies are currently accepted by Kew's Plants of the World:\n\nArrhenatherum elatius subsp. elatius, the typical (nominate) subspecies.\nArrhenatherum elatius subsp. bulbosum (syn. Arrhenatherum tuberosum), onion couch or tuber oat-grass, distinguished by the presence of corms at the base of the stem, by which it propagates. It occurs in vegetated shingle and arable land.\nArrhenatherum elatius subsp. cypricola (Cyprus, endemic).\nArrhenatherum elatius subsp. sardoum (western Mediterranean region).\n\n\n== Habitat ==\nArrhenatherum elatius is a principal species in two UK National Vegetation Classification habitat communities: the very widespread MG1 (Arrhenatherum elatius grassland) and the much rarer MG2 (Arrhenatherum elatius - Filipendula ulmaria tall-herb grassland). This means that it can be found with species such as Dactylis glomerata (also known as cock's-foot and orchard grass), and Filipendula ulmaria (also known as meadow-sweet).\nIt is found on road verges, along hedges and riverbanks.\nIt can colonise and stabilise limestone scree, bare calcareous cliffs, maritime shingle and coastal dunes.",
    expected: ['false oat-grass', 'bulbous oat grass', 'tall oat-grass', 'tall meadow oat', 'onion couch', 'tuber oat-grass'],
  },
  {
    name: 'Hibiscus mutabilis ("Alternative names ... are X and Y")',
    extract: 'Hibiscus mutabilis, also known as the cotton rose or rosemallow, a plant long cultivated for its showy flowers. Originally native to southern China, where it is known as 木芙蓉, ("Mùfúróng")[1]it is now found on all continents except Antarctica. It is a mallow (family Malvaceae) not a true rose (family Rosaceae). Alternative names in parts of the United States are Confederate rose and Dixie rosemallow.',
    expected: ['cotton rose', 'rosemallow', 'Confederate rose', 'Dixie rosemallow'],
  },
  {
    name: 'Calystegia silvatica (parens not mistaken for scientific name; section list)',
    extract: 'Calystegia silvatica (large bindweed) is the largest species of bindweed and is a strong rampant climber. It is native to southern Europe but has been introduced to many other areas because it is an attractive garden plant. Calystegia silvatica subsp. fraterniflora (Mack. & Bush) Brummitt (short-stalked false bindweed) is native to North America.\nIt has large, arrow-shaped leaves and showy white trumpet-shaped flowers up to 9 centimeters in diameter. It is considered a weed in some areas where it has escaped cultivation and now grows wild. It spreads easily via hardy rhizomes. There are several subspecies.\n\n\n== Description ==\nLarge bindweed is a glabrous herbaceous perennial that twines in a counter-clockwise direction to a height of up to 5 m. The leaves are arranged alternately on the spiralling stem on petioles up to 15 cm. The leaves are dull green above and paler below, simple and sagittate (arrowhead shaped), up to 15 cm long and up to 9 cm wide.\nThe flowers are white, sometimes narrowly pink on the outside only, produced from late spring to the end of summer (between July and September in northern Europe). The buds are enclosed by large (4.8 cm long), ovate, green bracteoles pouched at the base; during anthesis they strongly overlap. The open flowers are trumpet-shaped and 6\u20139 cm diameter. After flowering, the fruit develops as an almost spherical capsule, which is hidden by the bracts. It is 1 cm in diameter, containing two to four large, dark brown or black seeds that are shaped like quartered oranges.\n\n\n== Identification ==\nThe best way to separate large bindweed from hedge bindweed (C. sepium) in flower is by the bracteoles, which subtend the flower and wholly or partially encompass the sepals. Large bindweed has short, wider bracteoles which overlap where they meet, whereas hedge bindweed has narrower, longer ones which leave a gap between them, allowing a glimpse of the sepals.\n\nVegetatively, large bindweed can be distinguished from hedge bindweed by the shape of the sinus - the gap between the lobes at the base of the leaves. The former has a U-shaped sinus, in contrast to the usually V-shaped one in the latter.\n\n\n== Taxonomy ==\nCommon names include "morning glory" (a name which is shared with hundreds of other species) and "giant bindweed".',
    expected: ['large bindweed', 'short-stalked false bindweed', 'morning glory', 'giant bindweed'],
  },
  {
    name: 'Dicentra formosa ("and native to Asia" geographic filter)',
    extract: 'Dicentra formosa (western, wild or Pacific bleeding-heart) is a species of flowering plant in the poppy family, Papaveraceae. The popular related plant, Lamprocapnos spectabilis, also called "bleeding heart" and native to Asia, was formerly placed in the same genus.',
    expected: ['western', 'wild', 'Pacific bleeding-heart', 'bleeding heart'],
  },
  {
    name: '("species of" and "native to" descriptive overflow filtered)',
    extract: 'Eucalyptus camaldulensis, commonly known as river red gum, a species of tree in the family Myrtaceae, native to Australia. It is grown in many parts of the world.',
    expected: ['river red gum'],
  },
  {
    name: 'Chamaenerion angustifolium (descriptive junk filtered, Ivan-Chai kept)',
    extract: 'In Russia, fireweed is made into a tea known as Ivan-Chai (Ivan-Tea) or Koporsky tea (from the town of Koporye, where it has been produced since the 13th century). They use it as highly prized medicinal herb too. The popularity of fireweed tea perhaps stems from the similarity of its production to that of common black tea (Camellia sinensis), leading to a richly flavoured and deeply coloured herbal tea, with no caffeine. It is commercially sold in a blend with mint or thyme.',
    expected: ['Ivan-Chai'],
  },
  {
    name: 'Lyonothamnus (abbreviation period + rank-prefix filter)',
    extract: 'Lyonothamnus floribundus, which is known by the common name Channel Island ironwood, and the subspecies L. f. ssp. aspleniifolius and L. f. ssp. floribundus.\n\n== Description ==',
    expected: ['Channel Island ironwood'],
  },
  {
    name: 'Eucalyptus marginata (family name "Myrtaceae" filtered)',
    extract: 'Eucalyptus marginata, commonly known as jarrah, is a plant in the myrtle family, Myrtaceae and is endemic to the south-west of Western Australia. It is a tree with rough, fibrous bark.',
    expected: ['jarrah'],
  },
  {
    name: 'Crassula ovata (country name "Mozambique" filtered)',
    extract: 'Crassula ovata, commonly known as jade plant, lucky plant, money plant or money tree, is a succulent plant with small pink or white flowers that is native to the KwaZulu-Natal and Eastern Cape provinces of South Africa, and Mozambique.',
    expected: ['jade plant', 'lucky plant', 'money plant', 'money tree'],
  },
  {
    name: 'Betula pubescens (cross-sentence boundary fix, no geographic junk)',
    extract: 'Betula pubescens (syn. Betula alba), commonly known as downy birch and also as moor birch, white birch, European white birch or hairy birch, is a species of deciduous tree, native and abundant throughout northern Europe and northern Asia, growing further north than any other broadleaf tree. It is closely related to, and often confused with, the silver birch (B. pendula), but grows in wetter places with heavier soils and poorer drainage; smaller trees can also be confused with the dwarf birch (B. nana).',
    expected: ['downy birch', 'moor birch', 'white birch', 'European white birch', 'hairy birch'],
  },
  {
    name: 'Cosmic Crisp (cross-sentence fix, no "cross between" or "apple")',
    extract: 'Cosmic Crisp is an American apple with the cultivar designation WA 38, a cross between Honeycrisp and Enterprise apples. Breeding began in 1997 at Washington State University, and the apple was commercially released in 2019. The Cosmic Crisp has seen strong and growing sales since its launch.',
    expected: [],
  },
  {
    name: 'Yucca brevifolia (language qualifier "Spanish" filtered from parenthetical)',
    extract: 'Yucca brevifolia (also known as the Joshua tree, yucca palm, tree yucca, and palm tree yucca) is a plant species belonging to the genus Yucca. It is tree-like in appearance, which is reflected in its common names.\n\nIt is also called izote de desierto (Spanish, "desert dagger"). It is also called hunuvat chiy\'a or humwichawa by the indigenous Cahuilla.',
    expected: ['Joshua tree', 'yucca palm', 'tree yucca', 'palm tree yucca', 'izote de desierto', "hunuvat chiy'a", 'humwichawa'],
  },
  {
    name: 'Pinus attenuata (scientific name in apposition rejected; parenthetical synonym rejected)',
    extract: 'The knobcone pine, Pinus attenuata (also called Pinus tuberculata), is a tree that grows in mild climates on poor soils. It ranges from the mountains of southern Oregon to Baja California with the greatest concentration in northern California and the Oregon-California border.',
    expected: [],
  },
  {
    name: 'Pyrus pyrifolia ("known by many names" not "common names", no extraction)',
    extract: 'Pyrus pyrifolia is a species of pear tree native to southern China and northern Indochina that has been introduced to Korea, Japan and other parts of the world. The tree\'s edible fruit is known by many names, including Asian pear, Persian pear, Japanese pear, Chinese pear, Korean pear, Taiwanese pear, apple pear, zodiac pear, three-halves pear, papple, naspati, and sand pear.',
    expected: [],
  },
  {
    name: 'Carduus pycnocephalus ("with common names including" prefix)',
    extract: 'Carduus pycnocephalus, with common names including Italian thistle, Italian plumeless thistle, and Plymouth thistle, is a species of thistle.',
    expected: ['Italian thistle', 'Italian plumeless thistle', 'Plymouth thistle'],
  },
  {
    name: 'Nepenthes ampullaria (etymology parenthetical filtered — "meaning")',
    extract: 'Nepenthes ampullaria (; Latin ampulla meaning "flask") is a very distinctive and widespread species of tropical pitcher plant, present in Borneo, the Maluku Islands, New Guinea, Peninsular Malaysia, Singapore, Sumatra, and Thailand.',
    expected: [],
  },
  {
    name: 'Valencia orange (cultivar list junk filtered — trade names not extracted)',
    extract: 'Biondo Comune ("ordinary blond"): widely grown in the Mediterranean basin, especially in North Africa, Egypt, Greece (where it is called "koines"), Italy (where it is also known as "Liscio"), and Spain; it also is called "Beledi" and "Nostrale"; in Italy, this variety ripens in December, earlier than the competing Tarocco variety',
    expected: [],
  },
  {
    name: 'Digitalis ("commonly called X." capitalized word fallback)',
    extract: 'Digitalis is a genus of about 20 species of herbaceous perennial plants, shrubs, and biennials, commonly called foxgloves.\nDigitalis is native to Europe, Western Asia, and northwestern Africa.',
    expected: ['foxgloves'],
  },
  {
    name: 'Juglans regia ("known by various common names")',
    extract: 'Juglans regia, known by various common names including the common walnut, English walnut, or Persian walnut amongst other names, is a species of walnut.',
    expected: ['English walnut', 'Persian walnut', 'common walnut'],
  },
  {
    name: 'Camellia sasanqua ("with common name" prefix strip)',
    extract: 'Camellia sasanqua, with common name Sasanqua camellia or Christmas camellia, is a species of Camellia.',
    expected: ['Sasanqua camellia', 'Christmas camellia'],
  },
  {
    name: 'Galanthus (etymology parenthetical "from Ancient Greek" skipped)',
    extract: 'Galanthus (from Ancient Greek γάλα, (gála, "milk") + ἄνθος (ánthos, "flower")), or snowdrop, is a small genus of bulbous perennial herbaceous plants.',
    expected: ['snowdrop'],
  },
  {
    name: 'Allium cepa ("from Latin" epithet stripped)',
    extract: 'The onion (Allium cepa L., from Latin cepa), also known as the bulb onion or common onion, is a vegetable that is the most widely cultivated species of the genus Allium.',
    expected: ['bulb onion', 'common onion'],
  },
  {
    name: 'Platanus (pronunciation notation "PLAT-ən-əss" filtered)',
    extract: 'Platanus ( PLAT-ən-əss) is a genus consisting of a small number of tree species.',
    expected: [],
  },
  {
    name: 'Sabal palmetto (botanical phrase "terminal bud" filtered)',
    extract: 'The growing heart of the new fronds, also known as the terminal bud, gives the tree its "cabbage" name, since this is extracted as a food and tastes like other undifferentiated plant meristem tissue, such as the heart of a cabbage or artichoke.',
    expected: [],
  },
  {
    name: 'Hosta (parenthetical — "alpines" generic term filtered)',
    extract: 'Hosta (also known as hostas, plantain lilies, and alpines) is a genus of plants commonly known as hostas.',
    expected: ['Hosta', 'hostas', 'plantain lilies'],
  },
  {
    name: 'Agrostis (provenance tail after historical name dropped; member-species anaphoric name dropped)',
    extract: 'Agrostis (bent, bentgrass) is a large and very nearly cosmopolitan genus of plants in the grass family, found in nearly all the countries in the world.\nAgrostis stolonifera is the most commonly used species of Agrostis. Historically, it was often called Orcheston long grass, after a village on Salisbury Plain, England.',
    expected: ['bent', 'bentgrass'],
    // Species-scoped name ("Orcheston long grass" names A. stolonifera) is now
    // dropped deterministically by the anaphoric member-species guard.
  },
  {
    name: 'Psilotum (family-scoped "commonly known as" clause without a preceding comma must yield only the name)',
    extract: 'Psilotum is a genus of fern-like vascular plants. It is one of two genera in the family Psilotaceae commonly known as whisk ferns, the other being Tmesipteris.',
    expected: ['whisk ferns'],
  },
  {
    name: 'Amorpha fruticosa ("known by several common names, including" list without a preceding "various")',
    extract: 'Amorpha fruticosa is a species of flowering plant in the legume family Fabaceae, known by several common names, including desert false indigo, false indigo-bush, and bastard indigobush. It is native to North America.',
    expected: ['desert false indigo', 'false indigo-bush', 'bastard indigobush'],
  },
  {
    name: 'Gesneriaceae (family appositive "X, the <name> family, is a family of...")',
    extract: 'Gesneriaceae, the gesneriad family, is a family of flowering plants consisting of about 152 genera and ca. 3,540 species in the tropics and subtropics of the Old World.',
    expected: ['gesneriad family'],
  },
  {
    name: 'Pistia stratiotes (single-quoted regional name after "commonly called")',
    extract: "In Nigeria and Gambia, the leaf is infused in water to create an eyewash to treat allergic conjunctivitis. Therefore, the plant is commonly called 'eye-pity' in Africa.",
    expected: ['eye-pity'],
  },
  {
    name: 'Agrostis (name in an "also known as" aside stops before the trailing "after <place>" provenance clause)',
    extract: 'Agrostis stolonifera is the most commonly used species of Agrostis. Historically, it was also known as Orcheston long grass, after a village on Salisbury Plain, England.',
    expected: ['Orcheston long grass'],
  },
  {
    name: 'Quercus robur ("will often be called" list after a plant-product subject)',
    extract: 'Quercus robur, pedunculate oak, European oak, or English oak, is a species of flowering plant in the beech and oak family, Fagaceae.\n=== Names ===\nQuercus robur has numerous common names including pedunculate oak, common oak, European oak, or English oak. In French it is called chêne pédonculé. As a wood product its timber will often be called French oak, Polish oak, Slavonian oak, or similar names based upon its geographic origin.',
    expected: ['pedunculate oak', 'common oak', 'European oak', 'English oak', 'chêne pédonculé', 'French oak', 'Polish oak', 'Slavonian oak'],
  },
  {
    name: 'Fuchsia ("commonly known as" leading clause and its recapitulation)',
    extract: 'Fuchsia ( FEW-shə) is a genus of flowering plants commonly known as fuchsias that consists mostly of shrubs or small trees. Almost 110 species of Fuchsia are recognized.',
    expected: ['fuchsias', 'fuchsia'],
  },
  {
    name: 'Actinidia arguta ("<plant plural> are known as X" without "commonly"; part name darae-sun excluded)',
    extract: 'In Korea, kiwiberries are known as darae (다래). Young leaves, called darae-sun, are often consumed as namul vegetable.',
    expected: ['darae'],
  },
  {
    name: 'Origanum vulgare ("Other plants called oregano" section names another taxon — not extracted)',
    extract: 'Oregano (US: , UK: ; Origanum vulgare), sometimes called wild marjoram, is a species of flowering plant in the mint family, Lamiaceae.\n\n== Other plants called "oregano" ==\nColeus amboinicus, known as Cuban oregano, orégano poleo (\'pennyroyal oregano\'), orégano francés (\'French oregano\'), Mexican mint, Mexican thyme, and many other names, is also of the mint family (Lamiaceae).',
    expected: ['Oregano', 'wild marjoram'],
  },
  {
    name: 'Festuca (quoted morphological structure after a structure subject is not a name)',
    extract: 'These longitudinal strands occasionally merge into interrupted or continuous bands. Bands of confluent strands that reach veins are known as "pillars". The adaxial sclerenchyma tissue sometimes forms strands that are opposite or extend to epidermal veins. Some strands form "girders" together with the sclerenchyma.',
    expected: ['fescue'].slice(0, 0),
  },
  {
    name: 'Quercus robur (individual specimen-tree naming sentence skipped: Kongeegen + its locality Denmark)',
    extract: "Two individuals of notable longevity are the Stelmužė Oak in Lithuania and the Granit Oak in Bulgaria, which are believed to be more than 1500 years old, possibly making them the oldest oaks in Europe; another specimen, called the 'Kongeegen' ('Kings Oak'), estimated to be about 1,200 years old, grows in Jægerspris, Denmark. Yet another can be found in Kvilleken, Sweden, that is over 1000 years old and 14 m (46 ft) around.",
    expected: [],
  },
  {
    name: 'Actinidia arguta (variety-list autonym is nomenclature, not a common name)',
    extract: 'The species consists of three varieties:\n\nActinidia arguta var. arguta (autonym)\nActinidia arguta var. giraldii (Diels) Vorosch.\nActinidia arguta var. hypoleuca (Nakai) Kitam.',
    expected: [],
  },
  {
    name: 'Actinidia arguta (R9c "hence the name" captures the full multi-word name, not just its first word)',
    extract: 'The fast-growing, climbing, twining vine (bine) is very hardy (hence the name hardy kiwi), and is capable of surviving slow temperature drops to −45 °C (−49 °F), and summer temperatures exceeding 37 °C (99 °F), although young shoots can be vulnerable to frost in the spring.',
    expected: ['hardy kiwi'],
  },
  {
    name: 'Populus tremula (hybrid "×" notation filtered; captures grey poplar)',
    extract: 'Populus tremula (commonly called aspen, common aspen) is a species. Its hybrid with Populus alba, known as grey poplar, Populus × canescens, is widely found in Europe.',
    expected: ['aspen', 'common aspen', 'grey poplar'],
  },
  {
    name: 'Centaurea cyanus ("Other names include" without "common")',
    extract: "Centaurea cyanus, commonly known as cornflower or bachelor's button (among other names), is an annual flowering plant in the family Asteraceae native to Europe. In the past, it often grew as a weed in cornfields (in the broad sense of \"corn\", referring to grains, such as wheat, barley, rye, or oats), hence its name.\nC. cyanus is now endangered in its native habitat by agricultural intensification, particularly by over-use of herbicides. However, it is now also naturalized in many other parts of the world, including North America and parts of Australia.\n\n== Description ==\n\nCentaurea cyanus is an annual plant growing to 20\u2013100 centimetres (8\u201339 in) tall, with grey-green branched stems. The leaves are lanceolate and 3\u201310 cm (1\u20134 in) long. The flowers are most commonly an intense blue colour and arranged in flowerheads (capitula) of 1.5\u20133 cm diameter, with a ring of a few large, spreading ray florets surrounding a central cluster of disc florets. The blue pigment is protocyanin, which in roses is red. Fruits are approx. 3.5 mm long with 2\u20133 mm-long pappus bristles. It flowers all summer.\n\n== Taxonomy ==\nCentaurea cyanus was given its scientific name in 1753 by Carl Linnaeus. It is classified in the genus Centaurea as part of the Asteraceae family. The species has no accepted subspecies, but has one among its 21 synonyms.\n\n=== Genetics ===\nCentaurea cyanus is a diploid flower (2n = 24). The genetic diversity within populations is high, although there could be a future decline in\n\n== Names ===\nThe genus name, Centaurea, is derived from the Greek \u03ba\u03ad\u03bd\u03c4\u03b1\u03c5\u03c1\u03bf\u03c2 (k\u00e9ntaura) meaning \"centaur\". The species name, cyanus, is Botanical Latin also taken from the Ancient Greek \u03ba\u03cd\u03b1\u03bd\u03bf\u03c2 (k\u00faanos) meaning \"dark blue\" as a reference to the color of the flowers. \nThe common name bachelor's button is an allusion to the shape of the flowers. Originally the bachelor's buttons was applied to the double form of the common buttercup (Ranunculus acris), but it has been applied to various round flowers. The name cornflower is often used for this species in particular, but is also used for other weedy species that grow among corn in the sense of any grain crop such as the common corncockle. The name bluebottle continues in common use, having been coined in the form blewbothel around 1450.\nOther names include blue cap, a rare English regional name, blue blobs, blue bonnet, bluet, cornbottle, boutonierre flower, ragged robin, and gogglebuster. Though the name ragged sailor is applied to the species, it is also sometimes used for chicory (Cichorium intybus). The name hurtsickle or hurt-sickle, dates to the late 1500s. This name came from farmers believing that it would blunt their sickles when cutting fields.",
    expected: ["bachelor's button", 'blue blobs', 'blue bonnet', 'blue cap', 'bluet', 'boutonierre flower', 'cornbottle', 'cornflower', 'gogglebuster', 'ragged robin', 'ragged sailor'],
  },
  {
    name: 'Hevea brasiliensis ("most commonly" fragment filtered)',
    extract: 'Hevea brasiliensis, the Pará rubber tree, sharinga tree, seringueira, or, most commonly, rubber tree or rubber plant, is a flowering plant belonging to the spurge family.',
    expected: ['Pará rubber tree', 'sharinga tree', 'seringueira', 'rubber tree', 'rubber plant'],
  },
  {
    name: 'Vanilla planifolia (unmatched paren from abbreviated binomial; single-letter filtered; "often simply referred to as")',
    extract: 'Vanilla planifolia is a species of vanilla orchid native to Mexico, Central America, Colombia, and Brazil. It is one of the primary sources for vanilla flavouring, due to its high vanillin content. Common names include flat-leaved vanilla and  West Indian vanilla (which is also used for the Pompona vanilla, V. pompona), though it is often simply referred to as vanilla. It was first scientifically named in 1808.',
    expected: ['flat-leaved vanilla', 'West Indian vanilla', 'vanilla'],
  },
  {
    name: 'Abies grandis (quoted lumber-jargon "referred to as" rejected)',
    extract: 'Abies grandis (grand fir, giant fir, lowland white fir, great silver fir, western white fir, Vancouver fir, or Oregon fir) is a fir native to northwestern North America.\nIn the North American logging industry, the grand fir is often referred to as "hem fir", with hem fir being a number of species with interchangeable types of wood (specifically the California red fir, noble fir, Pacific silver fir, white fir, and western hemlock). Grand fir is often shipped along with these other species. It can also referred to as "white fir" lumber, an umbrella term also referring to Abies amabilis (Pacific silver fir), Abies concolor (White fir), and Abies magnifica (Red fir).\nThe intergrades are often referred to as "Abies grandis x concolor", a variety which itself intergrades into Abies concolor lowiana farther south, around the California state line.',
    expected: ['grand fir', 'giant fir', 'lowland white fir', 'great silver fir', 'western white fir', 'Vancouver fir', 'Oregon fir'],
  },
  {
    name: 'Chamaemelum nobile ("with various common names, such as"; "(also spelled X)" parenthetical)',
    extract: "Chamaemelum nobile, commonly known as chamomile (also spelled camomile), is a low perennial plant found in dry fields and around gardens and cultivated grounds in Europe, North America, and South America. Its synonym is Anthemis nobilis, with various common names, such as Roman chamomile, English chamomile, garden chamomile, ground apple, low chamomile, mother's daisy or whig plant.",
    expected: ['chamomile', 'camomile', 'Roman chamomile', 'English chamomile', 'garden chamomile', 'ground apple', 'low chamomile', "mother's daisy", 'whig plant'],
  },
  {
    name: 'Hoya carnosa (anatomical term "spurs" rejected; bare "referred to as" single lowercase word not a common name)',
    extract: 'Hoya carnosa, the porcelain flower or wax plant, is a species of flowering plant in the family Apocynaceae, native to East Asia.\nThe inflorescence is made up of numerous flowers, hanging or more upright, which are grouped in an umbel.\nLike most species of Hoya, H. carnosa flowers grow from specialised perennial peduncles; sometimes these structures are referred to as spurs. These appear from the axils of the leaves and stem; flowers may not be produced when the spurs first appear, but in time buds emerge from their tips.',
    expected: ['porcelain flower', 'wax plant'],
  },
  {
    name: 'Ziziphus jujuba (bare "referred to as", e.g., "are referred to as black jujubes")',
    extract: 'Smoked jujubes are consumed in Vietnam and are referred to as black jujubes. A drink can be made by crushing the pulp in water.',
    expected: ['black jujubes'],
  },
  {
    name: 'Ziziphus jujuba (food gloss "pickle" filtered out; keeps Bogori and Bogori aachar)',
    extract: 'They are used for making pickles (কুলের আচার) in west Bengal and Bangladesh. In Assam it is known as "Bogori" and the pickle, Bogori aachar (বগৰি আচাৰ), is famous.',
    expected: ['Bogori', 'Bogori aachar'],
  },
  {
    name: 'Borago officinalis (leading name before pronunciation/synonym parenthetical)',
    extract: 'Borage (  or ; Borago officinalis), also known as starflower, is an annual herb in the flowering plant family Boraginaceae native to the Mediterranean region.',
    expected: ['Borage', 'starflower'],
  },
  {
    name: 'Arctostaphylos manzanita ("has the common names X and Y")',
    extract: 'One of many species of manzanita, Arctostaphylos manzanita has the common names common manzanita and whiteleaf manzanita.\nArctostaphylos manzanita is endemic to California.',
    expected: ['common manzanita', 'whiteleaf manzanita'],
  },
  {
    name: 'Cedrus ("with the common English name X")',
    extract: 'Cedrus, with the common English name cedar, is a genus of coniferous trees in the plant family Pinaceae (subfamily Abietoideae).',
    expected: ['cedar'],
  },
  {
    name: 'Rutaceae ("commonly known as the rue or citrus family" expands to both)',
    extract: 'The Rutaceae () is a family, commonly known as the rue or citrus family, of flowering plants, usually placed in the order Sapindales.',
    expected: ['rue family', 'citrus family'],
  },
  {
    name: 'Rubiaceae ("the coffee, madder, or bedstraw family" — 3-item shared head expands to all)',
    extract: 'Rubiaceae is a family of flowering plants, commonly known as the coffee, madder, or bedstraw family. It consists of terrestrial trees, shrubs, lianas, or herbs that are recognizable by simple, opposite leaves.',
    expected: ['coffee family', 'madder family', 'bedstraw family'],
  },
  {
    name: 'Rubiaceae (mechanism gloss "Secondary pollen presentation (also known as stylar pollen presentation or ixoroid pollen mechanism)" not extracted as common names)',
    extract: 'Rubiaceae is a family of flowering plants, commonly known as the coffee, madder, or bedstraw family. Secondary pollen presentation (also known as stylar pollen presentation or ixoroid pollen mechanism) is especially known from the Gardenieae and related tribes.',
    expected: ['coffee family', 'madder family', 'bedstraw family'],
  },
  {
    name: 'Silphium (genus) ("commonly known as rosinweeds, are herbaceous..." — R8 must stop at the comma+copula, not swallow the descriptive tail)',
    extract: 'Silphium is a genus of North American plants in the tribe Heliantheae within the family Asteraceae.\nMembers of the genus, commonly known as rosinweeds, are herbaceous perennial plants growing to 0.2 m (8 in) to more than 2.5 m (8 ft 2 in) tall, with yellow (rarely white) flowerheads that resemble sunflowers. In the rosinweeds, the ray florets in the head are female and the disc florets are male; this differs from sunflowers, where ray florets are sterile and disc florets are perfect, capable of producing both pollen and seeds.\nThe name of the genus comes from the Ancient Greek word for a North African plant whose identity has been lost, though it is known its gum or juice was prized by the ancients as a medicine and a condiment.',
    expected: ['rosinweeds'],
  },
  {
    name: 'Cyperaceae ("a family of ... plants known as sedges" with no true-sedges leak)',
    extract: 'The Cyperaceae () are a family of  graminoid (grass-like), monocotyledonous flowering plants known as sedges. The family contains around 5,500 described species in about 90 genera \u2013 the largest being the "true sedges" (Carex), with over 2,000 species.',
    expected: ['sedges'],
  },
  {
    name: 'Erigeron speciosus ("known by the common names" before a == Description == section)',
    extract: 'Erigeron speciosus is a widespread North American species of flowering plants in the family Asteraceae known by the common names aspen fleabane, garden fleabane, and showy fleabane.\n\n\n== Description ==\nE. speciosus can exceed 60 cm (24 in) in height.',
    expected: ['aspen fleabane', 'garden fleabane', 'showy fleabane'],
  },
  {
    name: 'Thuja ("Members are commonly known as X, Y, or Z" with parenthetical aside)',
    extract: 'Thuja ( THEW-y\u0259) is a genus of coniferous tree or shrub in the Cupressaceae (cypress family). There are five species in the genus. Members are commonly known as arborvitaes (from the Latin term for \'tree of life\'), thujas, or New World false cedars.\n\n== Description ==',
    expected: ['arborvitaes', 'thujas', 'New World false cedars', 'thuja'],
  },
  {
    name: 'Philadelphus ("() (mock-orange) is a genus")',
    extract: 'Philadelphus () (mock-orange) is a genus of about 60 species of shrubs from 3\u201320 ft (1\u20136 m) tall, native to North America and southern Europe.',
    expected: ['mock-orange'],
  },
  {
    name: 'Allium schoenoprasum ("Chives, scientific name Allium schoenoprasum, is")',
    extract: 'Chives, scientific name Allium schoenoprasum, is a species of flowering plant in the family Amaryllidaceae.',
    expected: ['Chives'],
  },
  {
    name: 'Urtica dioica ("or just a nettle or stinger" strips article iteratively)',
    extract: 'Urtica dioica, often known as common nettle, burn nettle, stinging nettle, nettle leaf, or just a nettle or stinger, is an herbaceous perennial flowering plant in the family Urticaceae.',
    expected: ['common nettle', 'burn nettle', 'stinging nettle', 'nettle leaf', 'nettle', 'stinger'],
  },
  {
    name: 'Cecropia false positive — "referred to as a dioecious species" rejected',
    extract: 'Cecropia species have staminate and pistillate flowers on separate trees, more commonly referred to as a dioecious species. The fruits are achenes enveloped by a fleshy perianths.',
    expected: [],
  },
  {
    name: 'Cecropia false positive — fruit "known as snake fingers" rejected',
    extract: 'Cecropia fruit, known as snake fingers, are a popular food of diverse animals, including bats.',
    expected: [],
  },
  {
    name: 'Ruscus aculeatus (must not cross sentence boundary into "seeds are bird-distributed")',
    extract: 'Ruscus aculeatus, known as butcher\'s-broom, is a low evergreen dioecious Eurasian shrub, with flat shoots known as cladodes that give the appearance of stiff, spine-tipped leaves. Small greenish flowers appear in spring, and are borne singly in the centre of the cladodes. The female flowers are followed by a red berry, and the seeds are bird-distributed, but the plant also spreads vegetatively by means of rhizomes. It is native to Eurasia and some northern parts of Africa.',
    expected: ["butcher's-broom"],
  },
  {
    name: 'Maackia amurensis ("common names are from..." provenance junk filtered)',
    extract: 'Maackia amurensis, commonly known as the Amur maackia, is a species of tree in the family Fabaceae that can grow 15 metres (49 ft) tall. The species epithet and common names are from the Amur River region, where the tree originated; it occurs in northeastern China, Korea, and Russia.',
    expected: ['Amur maackia'],
  },
  {
    name: 'Erica (English common names X and Y are shared by closely related genera)',
    extract: 'Erica is a genus of roughly 857 species of flowering plants in the family Ericaceae. The English common names heath and heather are shared by some closely related genera of similar appearance.',
    expected: ['heath', 'heather'],
  },
  {
    name: 'Erica ("winter (or spring) heather" quoted distinction; Cape heaths collective name)',
    extract: 'Erica is sometimes referred to as "winter (or spring) heather" to distinguish it from Calluna "summer (or autumn) heather". Around 690 of the species are endemic to South Africa, and these are often called the Cape heaths, forming the largest genus in the fynbos.',
    expected: ['winter heather', 'spring heather', 'Cape heaths'],
  },
  {
    name: 'Erica (species-specific names excluded: tree heather/broom heather/tree heath/besom heath)',
    extract: 'Most European species are dwarf shrubs, growing 20–80 cm tall. The largest are the tree heather (Erica arborea) and the broom heather (Erica scoparia), which can reach 6–10 meters. Most of the species of Erica are small shrubs from 20–150 centimetres (8–59 inches) high, though some are taller; the tallest are E. arborea (tree heath) and E. scoparia (besom heath), both of which can reach up to 7 metres (23 feet) tall.',
    expected: [],
  },
  {
    name: 'Erica (full article: heath, heather, winter/spring heather, Cape heaths)',
    extract: 'Erica is a genus of roughly 857 species of flowering plants in the family Ericaceae. The English common names heath and heather are shared by some closely related genera of similar appearance. Erica is sometimes referred to as "winter (or spring) heather" to distinguish it from Calluna "summer (or autumn) heather". Around 690 of the species are endemic to South Africa, and these are often called the Cape heaths, forming the largest genus in the fynbos.',
    expected: ['heath', 'heather', 'winter heather', 'spring heather', 'Cape heaths'],
  },
  {
    name: 'Yucca (Names section: common names list, Adam\'s needle possessive binomial)',
    extract: 'In addition to yucca, they are also known as Adam\'s needle or Spanish-bayonet. The name yucca is used as an English common name for plant species in the genus. It is also known as Adam\'s needle or as Spanish-bayonet. Other common names for some species include Spanish dagger, shin dagger, soapweed, or soaptree. In the plant trade they are sometimes known as palm lilies.',
    expected: ['yucca', "Adam's needle", 'Spanish-bayonet', 'Spanish dagger', 'shin dagger', 'soapweed', 'soaptree', 'palm lilies'],
  },
  {
    name: 'Yucca (no "it" from "In the other half", no "discovery that Yucca", no "like plants")',
    extract: 'In the other half, it is a fleshy fruit. In particular, the discovery that Yucca, like plants in Agave, has 5 large and 20 small chromosomes was a large factor in reconsidering their relationship.',
    expected: [],
  },
  {
    name: 'Yucca (flor de izote attributed to the specific species Yucca gigantea, not the genus — not extracted)',
    extract: 'The yucca, specifically Yucca gigantea, is the national flower of El Salvador, where it is known as flor de izote.',
    expected: [],
  },
  {
    name: 'Yucca (regional flower names: yucca flowers broadly called flor de izote in Mexico, flores de palma, guayas, cuaresmeñas, chochos, chochas)',
    extract: 'In addition to being called flor de izote in Mexico, yucca flowers are also called flores de palma (palm flowers) in Hidalgo and San Luis Potosí, guayas, cuaresmeñas, or chochos in Veracruz, and chochas in Tamaulipas.',
    expected: ['flor de izote', 'flores de palma', 'guayas', 'cuaresmeñas', 'chochos', 'chochas'],
  },
  {
    name: 'Agave ovatifolia ("Agave Noah" quoted name, no stray trailing quote)',
    extract: 'Agave ovatifolia, the whale\'s tongue agave, is a species of flowering plant in the family Asparagaceae. Plants were first found by nickel (1870) and known as "Agave Noah".',
    expected: ['whale\'s tongue agave', 'Agave Noah'],
  },
  {
    name: 'Claytonia perfoliata (indigenous-language quoted names, R25 hedge interjection "or, possibly,")',
    extract: 'Claytonia perfoliata, commonly known as miner\'s lettuce or winter purslane, is a flowering plant in the family Montiaceae.\n\n\n=== Names ===\nC. perfoliata is called \'piyada̠\' in the Western Mono language and \'palsingat\' in Ivilyuat — two Native American languages of California or \'rooreh\' in (Ohlone language) The name Rooreh has been adopted by the Jepson Herbarium at University of California, Berkeley.\n\n\n== Uses ==\nThe plant is known as palsingat or, possibly, lahchumeek in Ivilyuat and it was eaten fresh or boiled as a green by the Ivilyuqaletem (Cahuilla) people of Southern California.',
    expected: ["miner's lettuce", 'winter purslane', 'piyada̠', 'palsingat', 'rooreh', 'lahchumeek'],
  },
  {
    name: 'Eutrochium (hyphenated proper-name compound "Joe-Pye weeds"; "such" rejected)',
    extract: 'Eutrochium is a North American genus of herbaceous flowering plants in the family Asteraceae. They are commonly referred to as Joe-Pye weeds. They are native to the United States and Canada, and have non-dissected foliage and pigmented flowers.',
    expected: ['Joe-Pye weeds'],
  },
  {
    name: 'Heptacodium miconioides (Standard Chinese regional name "qī zi huā" from naming sentences)',
    extract: 'Heptacodium miconioides, the seven-son flower, is a species of flowering plant. It is the sole species in the monotypic genus Heptacodium, of the honeysuckle family Caprifoliaceae. The common name "seven-son flower" is a direct translation of the Standard Chinese name 七子花 qī zi huā.\n\n\n== Etymology ==\nThe common name in Standard Chinese 七子花 (qī zi huā) is composed of the characters 七 (qī) \'seven\', 子 (zi) \'son\' / \'child\' and 花 (huā) \'flower\' - whence \'Seven Son(s) Flower\' (\'Flower with seven children\').',
    expected: ['seven-son flower', 'qī zi huā'],
  },
  {
    name: 'Hylotelephium telephium (intro "known as …, and garden stonecrop is a …" trailing list item; section repeats the rest)',
    extract: 'Hylotelephium telephium (synonym Sedum telephium), known as orpine, livelong, frog\'s-stomach, harping Johnny, life-everlasting, live-forever, midsummer-men, Orphan John, witch\'s moneybags, and garden stonecrop is a succulent perennial plant of the family Crassulaceae native to Eurasia.\n\n== Common names ==\nHylotelephium telephium has earned many common names in English, including orpine, livelong, life-everlasting, live-forever, frog\'s-stomach, harping Johnny, midsummer-men, orphan John and witch\'s moneybags.',
    expected: ['orpine', 'livelong', 'frog\'s-stomach', 'harping Johnny', 'life-everlasting', 'live-forever', 'midsummer-men', 'orphan John', 'witch\'s moneybags', 'garden stonecrop'],
  },
  {
    name: 'Populus deltoides (subspecies appositives in Variation section; individual tree "Balmville Tree" not a common name)',
    extract: 'Populus deltoides, the eastern cottonwood or necklace poplar, is a species of cottonwood poplar native to North America.\n\n== Variation ==\nThe species is divided into three subspecies or up to five varieties.\nPopulus deltoides subsp. deltoides, eastern cottonwood is found in southeastern Canada and the eastern United States.\nP. d. monilifera (Aiton) Eckenw., the plains cottonwood (syn. P. deltoides var. occidentalis Rydb.; P. sargentii Dode) ranges from southcentral Canada to the central United States.\nP. d. wislizeni (S.Watson) Eckenw., the Rio Grande cottonwood (syn. P. wislizeni (S.Watson) Sarg.; P. fremontii var. wislizeni S.Watson) grows from southern Colorado south through Texas to northeastern Mexico.\n\n== Oldest and largest ==\nThe Balmville Tree (felled in 2015 at approximately 316 years old) was the oldest eastern cottonwood in the United States.',
    expected: ['eastern cottonwood', 'necklace poplar', 'plains cottonwood', 'Rio Grande cottonwood'],
  },
  {
    name: 'Saxegothaea conspicua (or sometimes as X and Y; R25 must not truncate name list at connectors)',
    extract: 'Saxegothaea is a genus comprising a single species, Saxegothaea conspicua. It is a conifer in the podocarp family Podocarpaceae, native to southern South America. It grows in Chile and Argentina from 35\u00b0 to 46\u00b0 South latitude; in its northernmost natural distribution it grows between 800 and 1000 (2600\u20133300 ft) m above sea level and in the south it lives at sea level. The species is most often known by its genus name, or sometimes as female maniu (a translation of its name in Spanish) and Prince Albert\'s yew; in South America it is known as ma\u00f1\u00edo hembra or mani\u00fa hembra.',
    expected: ['female maniu', "Prince Albert's yew", 'ma\u00f1\u00edo hembra', 'mani\u00fa hembra'],
  },
  {
    name: 'Tamarix chinensis (referred to by the common names X and Y or Z)',
    extract: 'Tamarix chinensis is a species of flowering plant in the family Tamaricaceae. It is sometimes referred to by the common names five-stamen tamarisk and Chinese tamarisk or saltcedar. It is native to China and Korea.',
    expected: ['five-stamen tamarisk', 'Chinese tamarisk', 'saltcedar'],
  },
  {
    name: 'Phyllostachys aurea (It is commonly known by the names X, Y, Z, and W (place qualifier))',
    extract: 'Phyllostachys aurea is a species of bamboo, and is of the \'running bamboo\' type, belonging to the diverse Bambuseae tribe. It is native to Fujian and Zhejiang in China. It is commonly known by the names fishpole bamboo, golden bamboo, monk\'s belly bamboo, and fairyland bamboo (Australia).',
    expected: ['fishpole bamboo', 'golden bamboo', 'monk\'s belly bamboo', 'fairyland bamboo'],
  },
  {
    name: 'Asclepias tuberosa (commonly known as X because of explanatory clause; R8 must stop at "because")',
    extract: 'Asclepias tuberosa, commonly known as butterfly weed or pleurisy root, is a species of milkweed native to eastern and southwestern North America. It is commonly known as butterfly weed because of the butterflies that are attracted to the plant by its color and its copious production of nectar.',
    expected: ['butterfly weed', 'pleurisy root'],
  },
  {
    name: 'Asclepias tuberosa (Common names section; geographic place-name prefix "Canada")',
    extract: '== Common names ==\nCommon names include butterfly weed, Canada root, chieger flower, chiggerflower, fluxroot, Indian paintbrush, Indian posy, orange milkweed, orange root, orange swallow-wort, pleurisy root, silky swallow-wort, tuber root, yellow milkweed, white-root, windroot, butterfly love, butterflyweed, and butterfly milkweed.',
    expected: ['butterfly weed', 'Canada root', 'chieger flower', 'chiggerflower', 'fluxroot', 'Indian paintbrush', 'Indian posy', 'orange milkweed', 'orange root', 'orange swallow-wort', 'pleurisy root', 'silky swallow-wort', 'tuber root', 'yellow milkweed', 'white-root', 'windroot', 'butterfly love', 'butterflyweed', 'butterfly milkweed'],
  },
  {
    name: 'Lilium candidum (appositive "the X or Y", title-prefix "Madonna" not binomial-lookalike)',
    extract: 'Lilium candidum, the Madonna lily or white lily, is a plant in the true lily family.',
    expected: ['Madonna lily', 'white lily'],
  },
  {
    name: 'Pseudocydonia sinensis (Names section: CJK-annotated names mùguā, mogwa-namu, mogwa, karin, wa-mokka; no sentence-fragment junk)',
    extract: 'Pseudocydonia sinensis or Chinese quince (Chinese: 木瓜; pinyin: mùguā) is a deciduous or semi-evergreen tree in the family Rosaceae, native to southern and eastern China. It is the sole species in the genus Pseudocydonia. Its hard, astringent fruit is used in traditional Chinese medicine and as a food in East Asia. Trees are generally 10\u201318 metres (33\u201359 ft) tall.\nThe tree is closely related to the east Asian genus Chaenomeles, and is sometimes placed as Chaenomeles sinensis, but lacks thorns and has single, not clustered, flowers. Chinese quince is further distinguished from quince, Cydonia oblonga, by its serrated leaves and lack of fuzz.\n\n== Names ==\nIn China, both the tree and its fruit are called mùguā (木瓜), which also refers to papaya and the flowering quince (Chaenomeles speciosa). In Korea the tree is called mogwa-namu (모과나무) and the fruit mogwa (모과; from mokgwa (Korean: 목과; Hanja: 木瓜), the Korean reading of the Chinese characters). In Japan, both tree and fruit are called karin (花梨; rarely 榠樝) except in medicine where the fruit is called wa-mokka (和木瓜) from the Chinese and Korean names.',
    expected: ['Chinese quince', 'mùguā', 'mogwa-namu', 'mogwa', 'karin', 'wa-mokka'],
  },
  {
    name: 'Zizania (Wild rice: R10, R59, R25, R1, R2, R33)',
    extract: "Wild rice, also called manoomin, mnomen, psíŋ, Canada rice, Indian rice, or water oats, is any of four species of grasses that form the genus Zizania, and the grain that can be harvested from them. The grain was historically and is still gathered and eaten in North America and, to a lesser extent, China, where the plant's stem is used as a vegetable.\nWild rice and domesticated rice (Oryza sativa and Oryza glaberrima) are in the same botanical tribe Oryzeae. Wild-rice grains have a chewy outer sheath with a tender inner grain that has a slightly vegetal taste.\nThe plants grow in shallow water in small lakes and slow-flowing streams; often, only the flowering head of wild rice rises above the water. The grain is eaten by dabbling ducks and other aquatic wildlife.\n\n\n== Etymology ==\nThe name manoomin comes from the Ojibwe term ᒪᓅᒥᓐ manoomin meaning 'harvesting grain' (commonly translated 'good grain').\n\n\n== Species ==\nThree species of wild rice are native to North America:\n\nNorthern wild rice (Zizania palustris) is an annual plant native to the Great Lakes region of North America, the aquatic areas of the Boreal Forest regions of Northern Ontario, Alberta, Saskatchewan and Manitoba in Canada and Minnesota, Wisconsin, Michigan and Idaho in the US.\nSouthern or annual wild rice (Z. aquatica), also an annual, grows in the Saint Lawrence River, the state of Florida, and on the Atlantic and Gulf coasts of the United States.\nTexas wild rice (Z. texana) is a perennial plant found only in a small area along the San Marcos River in central Texas.\nOne species is native to Asia:\n\nManchurian wild rice (Z. latifolia; incorrect synonym: Z. caduciflora) is a perennial native to China.\nTexas wild rice is in danger of extinction due to pollution and loss of suitable habitat in its limited range. The pollen of Texas wild rice can only travel about 30 in (76 cm) away from a parent plant. If a receptive female flower receives no pollen, no seeds are produced. Manchurian wild rice has almost disappeared from the wild in its native range, but has been accidentally introduced into the wild in New Zealand and is considered an invasive species there.\nThe genomes of northern and Manchurian wild rices have been sequenced. There appears to be a whole genome duplication after the genus split from Oryza.\n\n\n== Culinary use ==\n\nThe species most commonly harvested as grain are the annual species: Zizania palustris and Zizania aquatica. The former, though now domesticated and grown commercially, is still often gathered from lakes in the traditional manner, especially by indigenous peoples in North America; the latter was also used extensively in the past. The stems and root shoots also contain an edible portion on the interior.\n\n\n=== Use by Native Americans ===\nNative Americans and others harvest wild rice by canoeing into a stand of plants, and bending the ripe grain heads with two small wooden poles/sticks called \"knockers\" or \"flails\", so as to thresh the seeds into the canoe. One person vans (or \"knocks\") rice into the canoe while the other paddles slowly or uses a push pole. The plants are not beaten with the knockers, but require only a gentle brushing to dislodge the mature grain. Some seeds fall to the muddy bottom and germinate later in the year. The size of the knockers, as well as other details, are prescribed in state and tribal law. By Minnesota statute, knockers must be at most 1 in (2.5 cm) diameter, 30 in (76 cm) long, and 1 lb (450 g) weight.\n\nSeveral Native American cultures, such as the Ojibwe, consider wild rice to be a sacred component of their culture.\nIn 2018, the White Earth Nation of Ojibwe granted manoomin certain rights (sometimes compared to rights of nature or to granting it legal personhood), including the right to exist and flourish; in August 2021, the Ojibwe filed a lawsuit on behalf of wild rice to stop the Enbridge Line 3 oil sands pipeline, which puts the plant's habitat at risk.\nTribes that are recorded as historically harvesting Zizania aquatica are the Dakota, Menominee, Meskwaki, Ojibwe, Cree, Omaha, Ponca, Thompson, and Ho-Chunk (Winnebago). Native people who utilized Zizania palustris are the Ojibwe, Ottawa/Odawa and Potawatomi. Ways of preparing it varied from stewing the grains with venison stock and/or maple syrup, making it into stuffings for wild birds, or even steaming it into sweets like puffed rice, or rice pudding sweetened with maple syrup. For these groups, the harvest of wild rice is an important cultural (and often economic) event. The Omǣqnomenēwak tribe take their name, and the name Omanoominii that the neighboring Ojibwa use for them, from this plant. Many places in Illinois, Indiana, Manitoba, Michigan, Minnesota, Ontario, Saskatchewan, and Wisconsin are named after this plant, including Mahnomen, Minnesota, and Menomonie, Wisconsin; many lakes and streams bear the name \"Rice\", \"Wildrice\", \"Wild Rice\", or \"Zizania\".\n\n\n=== Commercialisation ===\n\nBecause of its nutritional value and taste, wild rice increased in popularity in the late 20th century, and commercial cultivation began in the U.S. and Canada to supply the increased demand. In 1950, James and Gerald Godward started experimenting with wild rice in a one-acre meadow north of Brainerd, Minnesota. They constructed dikes around the acre, dug ditches for drainage, and put in water controls. In the fall, they tilled the soil. Then, in the spring of 1951, they acquired 50 lb (23 kg) of seed from Wildlife Nurseries Inc. They scattered the seed onto the soil, diked it in, and flooded the paddy. Much to their surprise, since they were told wild rice needs flowing water to grow well, the seeds sprouted and produced a crop. They continued to experiment with wild rice throughout the early 1950s and were the first to officially cultivate the previously wild crop.\nIn the United States, the main producers are California and Minnesota (where it is the official state grain), and it is mainly cultivated in paddy fields. In Canada, it is usually harvested from natural bodies of water; the largest producer is Saskatchewan. Wild rice is also produced in Hungary and Australia. In Hungary, cultivation started in 1989.\n\n\n=== Manchurian wild rice ===\nManchurian wild rice (Chinese: 菰; pinyin: gū), gathered from the wild, was once an important grain in ancient China. It is now very rare in the wild, and its use as a grain has completely disappeared in China, though it continues to be cultivated for its stems.\n\nThe swollen crisp white stems of Manchurian wild rice are grown as a vegetable, popular in East and Southeast Asia. The swelling occurs because of infection with the smut fungus Ustilago esculenta. The fungus prevents the plant from flowering, so the crop is propagated asexually, the infection being passed from mother plant to daughter plant. Harvest must be made between about 120 days and 170 days after planting, after the stem begins to swell, but before the infection reaches its reproductive stage, when the stem will begin to turn black and eventually disintegrate into fungal spores.\nThe vegetable is especially common in China, where it is known as gāosǔn (高筍) or jiāobái (茭白). In Japan it is known as makomodake (マコモダケ). Other names which may be used in English include coba and water bamboo. Importation of the vegetable to the United States is prohibited in order to protect North American species from the smut fungus.\n\n\n=== Nutrition ===\n\nWild rice is relatively high in protein, the amino acid lysine and dietary fiber, and low in fat. Nutritional analysis shows wild rice to be the grain second only to oats in protein content per 100 calories. Like true rice, it does not contain gluten. It is also a good source of certain minerals and B vitamins. One cup of cooked wild rice provides 5% or more of the daily value of thiamin, riboflavin, iron, and potassium; 10% or more of the daily value of niacin, vitamin B6, folate, magnesium, phosphorus; 15% of zinc; and over 20% of manganese.\n\n\n=== Dishes in Minnesotan cuisine ===\nWild rice is a common ingredient in Minnesotan cooking, it is a main ingredient in Manoomin porridge, wild rice pancakes, hotdish, wild rice soup, cranberry wild rice bread, and wild rice salad.\n\n\n=== Safety ===\nWild rice seeds can be infected by the highly toxic fungus ergot, which is dangerous if eaten. Infected grains have pink or purplish blotches or growths of the fungus, from the size of a seed to several times larger.\n\n\n== Archaeology of wild rice ==\n\n\n=== Food source ===\nAnthropologists since the early 1900s have focused on wild rice as a food source, often with an emphasis on the harvesting of the aquatic plant in the Lake Superior region by the Menominee, Woodland Dakota, and Anishinaabe people, also known as the Chippewa, Ojibwa and Ojibwe. The Smithsonian Institution's Bureau of American Ethnology published The Wild Rice Gatherers in the Upper Great Lakes: A Study in American Primitive Economics by Albert Ernest Jenks in 1901. In addition to his fieldwork interviewing members of various tribal communities, Jenks examined the accounts of explorers, fur traders and government agents from the early 1600s to the late 1800s to detail an \"aboriginal economic activity which is absolutely unique, and in which no article is employed not of aboriginal conception and workmanship\". His study further notes wild rice's importance in the fur-trading era because the region would have been nearly inaccessible if not for the availability of wild rice and the ability to store it for long periods of time. Wild rice's social and economic importance has continued into present times for the Anishinaabe and other north woods tribal members despite the availability of more easily obtainable food sources.\n\n\n=== Processing by various cultures ===\n\nThe continued use of wild rice from ancient to modern times has provided opportunities to examine the plant's processing by various cultures through the archaeological record they left behind during their occupation of seasonal ricing camps. Early ethnographic reports, tribal accounts and historical writings also inform archaeological research in the human use of wild rice. For example, geographer and ethnologist Henry Schoolcraft in the mid-1800s wrote about depressions in the ground on the shore of a lake with wild rice growing in the water. He wrote that wild rice processors placed animal hides in the holes, filled them with rice and stomped on the rice to thresh it. These jigging pits are part of the husking needed to process wild rice, and archaeologists see these holes in the soil stratigraphy in archaeological excavations today. Such historical records from the post-contact period in the Lake Superior region focus on Anishinaabe harvesting and processing techniques. Archaeological investigations of wild rice processing from the American era, before and after the creation of federal Indian reservations, also provide information on the loss of traditional harvesting areas, as 1800s fur trader and Indian interpreter Benjamin G. Armstrong wrote about outsiders \"who claimed to have acquired title to all the swamps and overflowed lakes on the reservations, depriving the Indians of their rice fields, cranberry marshes and hay meadows\".\nDespite the close association of the Anishinaabe and wild rice today, indigenous use of this food for subsistence also predates their arrival in the Lake Superior region. The Anishinaabe today were part of a larger Algonquian group who left eastern North America on a centuries-long journey to the west along the St. Lawrence River and Great Lakes. The Anishinaabe migration story details a vision to follow a giant clam shell in the sky to a place where the food grows on the water. This journey ended between the late 1400s and early 1600s in the Lake Superior wild rice country when they encountered the plant.\n\n\n=== Prehistory ===\nArchaeological and other scientific investigations have focused on the prehistoric exploitation of wild rice by humans, including: \n\nthe Menominee, named by the Anishinaabe for their intensive focus on wild rice harvesting,\nthe Anishinaabe,\nthe so-called proto-Anishinaabe, who may have later transformed into this culture from an earlier form,\nother indigenous groups who exist today, such as the Sioux people, and\narchaeological-categorized cultures from the Initial and Terminal Woodland periods, whose living lineages today are more difficult to identify.\nA seminal 1969 archaeological study indicated the prehistoric nature of indigenous wild rice harvesting and processing through radiocarbon dating, putting to rest the argument made by some European-Americans that wild rice production did not begin until post-contact times. Researchers tested clay linings of thermal features and jigging pits associated with parching and threshing of the plant.\nBut a more precise dating of the antiquity of human use of wild rice and the appearance of the plant itself in lakes and streams have been the subjects of continuing academic debates. These disputes may be framed around these questions: When did wild rice first appear in various areas of the region? When was it plentiful enough to be harvested in quantities to be a significant food source? What is the relationship of wild rice to the introduction of pottery and to increases in indigenous populations in the past 2,000 years? \"The use of wild rice by and its influence on prehistoric people in northeast Minnesota has led to much argument among archaeologists and paleoecologists\".\nAs an example, archaeologists divide human occupation of northeast Minnesota into numerous time periods. They are: \n\nthe Paleo-Indian period from 7,000 years ago (5000 BC) extending back to an uncertain time, after the glaciers receded from the last Ice Age;\nthe Archaic period, from 2,500 to 7,000 years ago (5000–500 BC);\nthe Initial Woodland period, from 2,500 to 1,300 years ago (500 BC–700 AD);\nthe Terminal Woodland period, from 1,300 to 400 years ago (700–1600 AD); and\nthe historical period after that time.\nThese rough dates are open to debate and vary by location in the state. In general, two lines of inquiry have focused on archaeological wild rice: \n\nThe radiocarbon dating of charred wild rice seeds or the associated charcoal left behind during the parching stage of rice production, and\nExamination of preserved wild rice seeds associated with specific prehistoric pottery styles found in excavations of processing sites.\nDifferent pottery styles in northern Minnesota are linked to certain times in the Initial and Terminal Woodland periods stretching from around 500 BC to the time of contact between indigenous peoples and Europeans. To place this in context, \"Although ceramics may have appeared as early as 2,000 BC in the southeastern United States, it is about 1,500 years later that they became evident in the Midwest\". After European contact, indigenous wild rice processors generally abandoned ceramic vessels in favor of metal kettles.\n\n\n=== Woodland period ===\n\nThe Initial Woodland period in northeast Minnesota marks the beginning of the use of pottery and burial mound building in the archaeological record. The Initial Woodland also experienced an increase in indigenous population. One hypothesis is that wild rice as a food source was related to these three developments. An example of a northeast Minnesota wild rice location, the Big Rice site in the Superior National Forest, considered a classic Initial and Terminal Woodland period type site, illustrates the methods of archaeological investigations into the plant's use by humans through time. Archaeological techniques along with ethnographic records and tribal oral testimony, when taken together, suggest use of this particular lakeside site since 50 BCE.\nOn its own, accelerator mass spectrometry (AMS) radiocarbon dating of wild rice seeds and charcoal samples from the Big Rice itself indicated indigenous use of this site dating to 2,050 years ago.\nFurthermore, all excavation levels that solely contained ceramics only used during the Initial Woodland period (known as Laurel pottery complex) also included wild rice seeds. This indicated the use of wild rice during the Initial Woodland period, according to the study.\nExcavators have documented more than 50,000 pottery shards from the site from the Initial and Terminal Woodland periods. Specifically, researchers analyzed ceramic rimsherds of Laurel pottery from the Initial Woodland period and Blackduck, Sandy Lake and Selkirk pottery styles from the Terminal Woodland period. Each pottery type had wild rice seeds associated with it in the soil layers of archaeological deposits. These soil layers were not contaminated with pottery from other eras.\nThis suggests intensive exploitation of the site for wild rice processing through these time periods by different cultures. For example, archaeologists often associate Sandy Lake pottery with the Sioux people, who were later displaced by the Anishinaabe and possibly other Algonquian migrants. Archaeologists often associate Selkirk pottery with the Cree people, an Algonquian group.\nAn examination of the pollen sequence at Big Rice indicates that wild rice existed in \"harvestable quantities\" 3,600 years ago during the Archaic period. This date is 1,600 years before the AMS radiocarbon date of human-processed charred wild rice seeds at the site during the Initial Woodland period, although there is no archaeological evidence of human use of the wild rice at the site that far back in time as of yet.\n\n\n== See also ==\nCamargue red rice\nOryza barthii\n\n\n== References ==\n\n\n== External links ==\n\nUSDA Plants Profile for Zizania palustris\nUSDA Plants Profile for Zizania aquatica\nUSDA Plants Profile for Zizania texana",
    expected: ["Canada rice","Indian rice","Manchurian wild rice","Northern wild rice","Southern wild rice","Texas wild rice","annual wild rice","coba","makomodake","manoomin","mnomen","psíŋ","water bamboo","water oats"],
  },
  {
    name: 'Zingiber spectabile ("known in the West by the common name" + referred-to-as quote names)',
    extract: "Zingiber spectabile is a species of true ginger, native to Maritime Southeast Asia.  It is primarily grown in the West as an ornamental plant, although it has been used in South-East Asia as a medicinal herb.\n\n\n== Name ==\nThe scientific name of the species is Zingiber spectabile.  \"Zingiber\" is originally from a Sanskrit word that means \"shaped like a horn\" and refers to the horn-shaped leaves of most species of ginger.  \"Spectabile\" is derived from the Latin spectabilis, meaning 'visible' or 'spectacular'.\nThe plant is commonly known in the West by the common name \"beehive ginger\", due to its unusual inflorescences which resemble a skep beehive.  It is also referred to by the common names \"Ginger wort\" or \"Malaysian ginger\".\n\n\n== Description ==\n\nIn common with most plants in genus Zingiber, the leaves of the plant are long and mostly oblong shaped, tapering to a single point at their tip.  Under ideal circumstances, the plant can reach a height of 4.5 metres (15 ft), or even more.\nThe plant's inflorescence is set atop a spike and can measure up to 30 centimetres (12 in) in height.  The bracts attached to the structure can differ in colour, from white, to yellow, orange, or even red, often darkening as the bracts mature and develop.  The flowers themselves are small, with purple petals and yellow spots, and a fragile, papery texture.\n\n\n== Uses ==\nIn Indonesia, the plant has been used in traditional medicine to treat inflammation of the eyes.  It is prepared for use by pounding the leaves of the plant into a thick paste, and then topically applying it to the required part of the body.  It has also been recorded being used to treat burns, as a treatment for headaches and back pain, and as an agent for food preservation.\nAcademic research has found that the plant has antimicrobial properties, and significant concentrations of the Zerumbone synthase enzyme, which may be effective in treating colon cancer.\n\n\n== References ==",
    expected: ["beehive ginger","Ginger wort","Malaysian ginger"],
  },
  {
    name: 'Zinnia elegans (syn. + known-as list; R56; "youth-and-age" preserved)',
    extract: "Zinnia elegans (syn. Zinnia violacea) known as youth-and-age, common zinnia or elegant zinnia, is an annual flowering plant in the family Asteraceae. It is native to Mexico but grown as an ornamental in many places and naturalised in several places, including scattered locations in South and Central America, the West Indies, the United States, Australia, and Italy.\n\n\n== Description ==\nThe uncultivated plant grows to about 15 cm (5.27 in) in height. It has solitary flower heads about 5 cm (2 in) across. The purple ray  florets surround black and yellow discs. The lanceolate leaves are opposite the flower heads. Flowering occurs during the summer months.\n\n\n== History ==\nThe species was first collected in 1789 at Tixtla, Guerrero, by Sessé and Mociño. It was formally described as Zinnia violacea by Cavanilles in 1791. Jacquin described it again in 1792 as Zinnia elegans, which was the name that Sessé and Moçiño had used in their manuscript of Plantae Novae Hispaniae, which was not published until 1890. The genus was named by Carl von Linné after the German botanist Johann Gottfried Zinn, who described the species now known as Zinnia peruviana in 1757 as Rudbeckia foliis oppositis hirsutis ovato-acutis, calyce imbricatus, radii petalis pistillatis. Linné realised that it was not a Rudbeckia.\n\n\n== Cultivation ==\nThe garden zinnia was bred via hybridisation from the wild form. Zinnias are popular garden plants with hundreds of cultivars in many flower colours, sizes and forms. There are giant forms with flower heads up to 15 cm (6 in) in diameter.\nFlower colours range from white and cream to pinks, reds, and purples, to green, yellow, apricot, orange, salmon, and bronze. Some are striped, speckled or bicoloured. There are \"pom-pom\" forms that resemble dahlias. Sizes range from dwarf varieties of less than 15 cm (6 in) in height to 90 cm (3 ft) tall. The powdery mildew common to zinnias in humid climates is less common in recently developed varieties, which are resistant.\nThe following have won the Royal Horticultural Society's Award of Garden Merit:\n\nOther cultivars include 'Magellan', 'Envy Double', 'Fireworks', 'Blue Point Purple', 'Profusion Cherry', 'Profusion Orange', 'Star Gold', 'Star Orange', and several white-flowered types such as 'Crystal White', 'Purity', and 'Profusion White'. Mixed-colour seed selections are available.\n\n\n=== Growth ===\nZinnias grow easily and prefer well-drained, loamy soil and full sun. They grow best in dry, warm, frost-free regions, and many kinds are drought-tolerant. As they do not tolerate freezing temperatures, in temperate zones they must be sown after all danger of frost has passed. Alternatively, they may be sown under cover and carefully transplanted into their final positions when the soil warms up.\n\n\n== Gallery ==\n\n\n== References ==\n\n\n== General sources ==\nFloridata: Zinnia elegans\nPlant of the week: Zinnia elegans\nGarden Guides: Zinnia elegans\nWildflower Information: Zinnia elegans Archived 2016-09-16 at the Wayback Machine\nNorth Carolina State University: Zinnia elegans Archived 2013-09-03 at the Wayback Machine\nFlowers of India: Zinnia elegans\nKew Plant List\nThe International Plant Names Index\n\n\n== External links ==\n Media related to Zinnia elegans at Wikimedia Commons\n Data related to Zinnia at Wikispecies",
    expected: ["common zinnia","elegant zinnia","youth-and-age"],
  },
  {
    name: 'Brassica rapa subsp. chinensis (dialect-annotated list; R57; R58 spellings)',
    extract: "Bok choy (American English, Canadian English, and Australian English), pak choi (British English, South African English, and Caribbean English) or pok choi is a type of Chinese cabbage (Brassica rapa subsp. chinensis) cultivated as a leaf vegetable to be used as food. Varieties do not form heads and have green leaf blades with lighter bulbous bottoms instead, forming a cluster reminiscent of mustard greens. Its flavor is described as being between spinach and water chestnuts but slightly sweeter, with a mildly peppery undertone. The green leaves have a stronger flavor than the white bulb.\nChinensis varieties are popular in southern China, East Asia, and Southeast Asia. Originally classified as Brassica chinensis by Carl Linnaeus, they are now considered a subspecies of Brassica rapa. They are a member of the family Brassicaceae.\n\n\n== Spelling and naming variations ==\n\nOther than the term \"Chinese cabbage\", the most widely used name in North America for the chinensis variety is bok choy (Cantonese for \"white vegetable\") or siu bok choy (Cantonese, for \"small white vegetable\", as opposed to dai bok choy meaning \"big white vegetable\", referring to the larger napa cabbage). It is also sometimes spelled as pak choi, bok choi, and pak choy. In the UK, South Africa, and the Caribbean the term pak choi is used. Less commonly, the names Chinese chard, Chinese mustard, celery mustard, and spoon cabbage are also used.\nThere are two main types of bok choy, collectively called 小白菜 xiǎo bái cài (\"small white vegetable\") in Mandarin. One is white bok choy (Chinese: 奶白菜; lit. 'milky white vegetable') with dark green blades and white stalks, which is primarily cultivated in South China, and in Cantonese it is simply called baak choi (Chinese: 白菜; lit. 'white vegetable'; the same characters pronounced bái cài by Mandarin speakers are preferably used for napa cabbage). The other is green bok choy (Chinese: 青白菜; lit. 'green white vegetable'; Chinese: 青菜; lit. 'green vegetable'; Chinese: 上海青; lit. 'Shanghai green'; Chinese: 青梗菜; lit. 'green-stalk vegetable'; Chinese: 小唐菜; lit. 'small Chinese vegetable') with light green stalks, which is more common in East China; the young and tender plants of green bok choy is called baby bok choy (Chinese: 雞毛菜; lit. 'chicken-feather vegetable'), which is less crisp and therefore may become too soft if overcooked.\nIn Australia, the New South Wales Department of Primary Industries has redefined many transcribed names to refer to specific cultivars. They have introduced the word buk choy to refer to white bok choy and redefined pak choy to refer to green bok choy.\n\n\n== Uses ==\n\n\n=== Cooking ===\n\nBok choy cooks in 2 to 3 minutes by steaming, stir-frying, or simmering in water (8 minutes if steamed whole). The leaves cook faster than the stem. It is often used in similar ways to other leafy vegetables such as spinach and cabbage. It can also be eaten raw. It is commonly used in salads.\n\n\n=== Preserving ===\nDried bok choy is saltier and sweeter. Pickled bok choy remains edible for months. Immature plants have the sweetest, tenderest stems and leaves.\n\n\n== Nutritional value ==\n\nThe raw vegetable is 95% water, 2% carbohydrates, 1% protein and less than 1% fat. In a 100-gram (3+1⁄2-ounce) reference serving, raw bok choy provides 54 kilojoules (13 food calories) of food energy and is a rich source (20% or more of the Daily Value, DV) of vitamin A (30% DV), vitamin C (54% DV) and vitamin K (44% DV), while providing folate, vitamin B6 and calcium in moderate amounts (10–17% DV).\n\n\n== Growing Preferences ==\nBok choy prefers fertile, well-draining soil, high in organic matter with a pH of 6.0 to 7.5.  amend with compost or well-rotted manure before planting.  it's a heavy feeder, especially nitrogen, and needs consistently moist soil throughout the season. Drying out or temperatures above 70° Fahrenheit (21 °C) will trigger bolting. Ideal temperature range is 55° to 70° Fahrenheit and most varieties mature in 30 to 60 days.\n\n\n== History ==\n\nBok choy evolved from the mustard plant in China, where it has been cultivated since the 5th century CE. It can be traced to the Yangtze River delta area, one of the world's oldest agricultural regions. It also has been traced to the Yellow River Valley where archaeologists found Chinese cabbage seeds dating back 6,000 years.\nAs bok choy grew in use, it spread to other parts of Asia and was eventually cultivated in countries such as Japan, Malaysia, Indonesia, and the Philippines. Bok choy plantations were present in Japan and Malaya by the early 19th century. In Malaya, bok choy was not commonly consumed by the poor.\nThe vegetable was introduced to Europe in the mid-18th century. A Swede named Osbeck brought bok choy seeds to Europe during the same time period Jesuit missionaries brought similar strains of the vegetable to German scientists working in Russia. Bok choy was introduced to North America in the 19th century, but did not gain in use for another century.\n\n\n== Gallery ==\n\n\n== See also ==\nChoy sum\nGai lan\nList of leaf vegetables\n Food portal\n\n\n== References ==\n\n\n== External links ==\nSchuh, Marissa. \"Growing Chinese cabbage and bok choy in home gardens\".\n Media related to Brassica rapa subsp. chinensis at Wikimedia Commons",
    expected: ["Bok choy","bok choi","pak choi","pak choy","pok choi"],
  },
  {
    name: 'Cauliflower (R5 single-word appositive; R24 comma-less "curd called"; R51)',
    extract: "Cauliflower (Brassica oleracea var. botrytis) is a vegetable belonging to the species Brassica oleracea in the family Brassicaceae (the mustard or cabbage family). It is one of several cultivated forms of the species along with cabbage, broccoli, Brussels sprouts, kale, kohlrabi, and others. The edible portion of the plant is its dense head of undeveloped flower buds known as the \"curd\". The head is usually white but may also be green, orange, or purple. Several cultivars exist, including the Romanesco variety, whose spiral curds grow in fractal patterns.\nCauliflower was domesticated in the Mediterranean region during antiquity, most likely by selective breeding of wild cabbage. It is grown worldwide as a cool-season crop and is widely used in cooking, where it may be eaten raw, steamed, roasted, or incorporated into other dishes. World cauliflower production (combined with broccoli) in 2024 was 27 million tonnes, led by China and India with 73% of the total.\n\n\n== Description ==\nThere are four major groups of cauliflower.\n\nItalian: This specimen is diverse in appearance, biennial, and annual in type. This group includes white, Romanesco, and various brown, green, purple, and yellow cultivars. This type is the ancestral form from which the others were derived.\nNorthern European annuals: These are used in Europe and North America for summer and fall harvests. They were developed in Germany in the 18th century and include the old cultivars Erfurt and Snowball.\nNorthwest biennial: Used in Europe for winter and early spring harvest, developed in France in the 19th century and includes the old cultivars Angers and Roscoff.\nAsian: A tropical cauliflower used in China and India, it was developed in India during the 19th century from the now-abandoned Cornish type and includes old varieties Early Benaras and Early Patna.\n\n\n=== Domestication ===\nCauliflowers are an \"arrested inflorescence\" subspecies of B. oleracea that arose around 2,500 years ago. Genomic analysis finds initially evolved from broccoli with three MADS-box genes, playing roles in its curd formation. Nine loci and candidate genes are linked with morphological and biological characters.\n\n\n=== Varieties ===\nThere are hundreds of historic and current commercial varieties used around the world. A comprehensive list of about 80 North American varieties is maintained at North Carolina State University.\n\n\n=== Colors ===\nWhite cauliflower is the most common color of cauliflower, having a contrasting white head (also called \"curd\", having a similar appearance to cheese curd), surrounded by green leaves.\nOrange cauliflower contains beta-carotene as the orange pigment, a provitamin A compound. This orange trait originated from a natural mutant found in a cauliflower field in Canada. Cultivars include 'Cheddar' and 'Orange Bouquet'.\nGreen cauliflower in the B. oleracea Botrytis Group is sometimes called broccoflower. It is available in the normal curd (head) shape and with a fractal spiral curd called Romanesco broccoli. Both have been commercially available in the U.S. and Europe since the early 1990s. Green-headed varieties include 'Alverda, 'Green Goddess', and 'Vorda'. Romanesco varieties include 'Minaret' and 'Veronica'.\nThe purple color is caused by the presence of anthocyanins, water-soluble pigments that are found in many other plants and plant-based products, such as red cabbage and red wine. Varieties include 'Graffiti' and 'Purple Cape'.\n\n\n=== Phytochemicals ===\nCauliflower contains several non-nutrient phytochemicals common in the cabbage family that are under preliminary research for their potential properties, including isothiocyanates and glucosinolates. Boiling reduces the levels of cauliflower glucosinolates, while other cooking methods, such as steaming, microwaving, and stir frying, have no significant effect on glucosinolate levels.\n\n\n== Etymology ==\nThe word \"cauliflower\" derives from the Italian cavolfiore, meaning \"cabbage flower\". The ultimate origin of the name is from the Latin words caulis (cabbage) and flōs (flower).\n\n\n== Nutrition ==\n\nRaw cauliflower is 92% water, 5% carbohydrates, 2% protein, and contains negligible fat (table). In a reference amount of 100 grams (3.5 oz), raw cauliflower provides 25 calories of food energy, and has a high content (20% or more of the Daily Value, DV) of vitamin C (54% DV) and moderate levels of several B vitamins, vitamin K, and potassium (10–14% DV; table). Contents of other micronutrients are low (below 5% DV).\n\n\n== Cultivation ==\n\n\n=== History ===\nCauliflower is the result of selective breeding and likely arose in the Mediterranean region, possibly from broccoli.\nPliny the Elder  included cyma among cultivated plants he described in Natural History: \"Ex omnibus brassicae generibus suavissima est cyma\" (\"Of all the varieties of cabbage the most pleasant-tasted is cyma\"). Pliny's description likely refers to the flowering heads of an earlier cultivated variety of Brassica oleracea.\nIn the Middle Ages, early forms of cauliflower were associated with the island of Cyprus, with the 12th- and 13th-century Arab botanists Ibn al-'Awwam and Ibn al-Baitar claiming its origin to be Cyprus. This association continued into Western Europe, where cauliflowers were sometimes known as Cyprus colewort, and there was extensive trade in Western Europe in cauliflower seeds from Cyprus, under the French Lusignan rulers of the island, until well into the 16th century.\nIt is thought to have been introduced into Italy from Cyprus or the east coast of the Mediterranean around 1490 and then spread to other European countries in the following centuries.\nFrançois Pierre La Varenne employed chouxfleurs in Le cuisinier françois. They were introduced to France from Genoa in the 16th century and are featured in Olivier de Serres' Théâtre de l'agriculture (1600), as cauli-fiori \"as the Italians call it, which are still rather rare in France; they hold an honorable place in the garden because of their delicacy\", but they did not commonly appear on grand tables until the time of Louis XIV. It was introduced to India in 1822 by the British.\n\n\n=== Horticulture ===\nCauliflower is relatively difficult to grow compared to cabbage, with common problems such as an underdeveloped head and poor curd quality.\n\n\n==== Climate ===\nBecause the weather is a limiting factor for producing cauliflower, the plant grows best in moderate daytime temperatures 21–29 °C (70–85 °F), with plentiful sun and moist soil conditions high in organic matter and sandy soils. The earliest maturity possible for cauliflower is 7 to 12 weeks from transplanting. In the northern hemisphere, fall season plantings in July may enable harvesting before autumn frost.\nLong periods of sun exposure in hot summer weather may cause cauliflower heads to discolor with a red-purple hue.\n\n\n==== Seeding and transplanting ===\nTransplantable cauliflowers can be produced in containers such as flats, hotbeds, or fields. In soil that is loose, well-drained, and fertile, field seedlings are shallow-planted 1 cm (1⁄2 in) and thinned by ample space – about 12 plants per 30 cm (1 ft). Ideal growing temperatures are about 18 °C (65 °F) when seedlings are 25 to 35 days old. Applications of fertilizer to developing seedlings begin when leaves appear, usually with a starter solution weekly.\nTransplanting to the field normally begins in late spring and may continue until mid-summer. Row spacing is about 38–46 cm (15–18 in). Rapid vegetative growth after transplanting may benefit from such procedures as avoiding spring frosts, using starter solutions high in phosphorus, irrigating weekly, and applying fertilizer.\n\n\n==== Disorders, pests, and diseases ===\nThe most important disorders affecting cauliflower quality are a hollow stem, stunted head growth or buttoning, ricing, browning, and leaf-tip burn. Among major pests affecting cauliflower are aphids, root maggots, cutworms, moths, flea beetles, and the seedcorn maggot, Delia platura. The plant is susceptible to black rot, black leg, club root, black leaf spot, and downy mildew.\n\n\n==== Harvesting ===\nWhen cauliflower is mature, heads appear clear white, compact, and 15–20 cm (6–8 in) in diameter, and should be cooled shortly after harvest. Forced air cooling to remove heat from the field during hot weather may be needed for optimal preservation. Short-term storage is possible using cool, high-humidity storage conditions.\n\n\n==== Pollination ===\nMany species of blowflies, including Calliphora vomitoria, are known pollinators of cauliflower.\n\n\n=== Production ===\nIn 2024, world production of cauliflower (combined for production reports with broccoli) was 27 million tonnes, led by China and India which together had 73% of the total (table). Secondary producers were the United States, Mexico, and Spain.\n\n\n== Culinary ==\nCauliflower heads can be roasted, grilled, boiled, fried, steamed, pickled, or eaten raw. When cooking, the outer leaves and thick stalks are typically removed, leaving only the florets (the edible \"curd\" or \"head\"). The leaves are also edible but are often discarded.\nCauliflower can be used as a low-calorie, gluten-free alternative to rice and flour. Between 2012 and 2016, cauliflower production in the United States increased by 63%, and cauliflower-based product sales increased by 71% between 2017 and 2018. Cauliflower rice is made by pulsing cauliflower florets and cooking the result in oil. Cauliflower pizza crust is made from cauliflower flour. Mashed cauliflower is a low-carbohydrate alternative to mashed potatoes.\n\n\n== In culture ==\n\nCauliflower has been noticed by mathematicians for its distinct fractal dimension, calculated to be roughly 2.8. One of the fractal properties of cauliflower is that every branch, or \"module\", is similar to the entire cauliflower. Another quality, also present in other plant species, is that the angle between \"modules\", as they become more distant from the center, is 360 degrees divided by the golden ratio.\nThe fancied resemblance of the shape of a boxer's ear to a cauliflower gave rise to the term \"cauliflower ear\".\n\n\n== References ==\n\n\n== Further reading ==\nS. R. Sharma, Praveen K. Singh, Veronique Chable, et al. (2004). \"A Review of Hybrid Cauliflower Development\". Journal of New Seeds. 6 (2–3): 151. doi:10.1300/J153v06n02_08. S2CID 85136416.\n\n\n== External links ==\n\nPROTAbase on Brassica oleracea (cauliflower and broccoli)\nOrange Cauliflower Development",
    expected: ["Cauliflower","Cyprus colewort","Romanesco broccoli","broccoflower"],
  },
  {
    name: 'Ziziphus jujuba (R60 leading name + "sometimes"; R1/R7/R8/R10 lists; R43 food)',
    extract: "Jujube (UK ; US  or ), sometimes jujuba, scientific name Ziziphus jujuba, and also called red date, Chinese date, and Chinese jujube, is a species in the genus Ziziphus in the buckthorn family Rhamnaceae. It is often confused with the closely related Indian jujube, Z. mauritiana. The jujube tolerates a diverse range of climates, from temperate to tropical. Its origin is thought to be in eastern Asia, but it has been widely dispersed through cultivation, and is today cultivated in gardens as a shrub as well as in agriculture as a food crop. Its fruit is eaten freshly harvested as well as dried and candied.\n\n\n== Description ==\nIt is a small deciduous tree or shrub reaching a height of 5–10 metres (16–33 feet), usually with thorny branches. The leaves are shiny-green, ovate-acute, 2–7 centimetres (3⁄4–2+3⁄4 inches) long and 1–3 cm (3⁄8–1+1⁄8 in) wide, with three conspicuous veins at the base, and a finely toothed margin. Leaves of trees grown in the climate region in Turkey measure average between 3.8–4.28 cm in length and 1.79–1.98 cm in width. The flowers are small, 5 millimetres (1⁄4 in) wide, with five inconspicuous yellowish-green petals.\n\nThe fruit is an edible oval drupe 1.5–3 cm (5⁄8–1+1⁄8 in) deep; when immature it is smooth-green, with the consistency and taste of an apple with lower acidity, maturing brown to purplish-black, and eventually wrinkled, looking like a small date. There is a single hard kernel, similar to an olive stone, containing two seeds. Modern cultivated jujubes have kernels up to 3.8 times larger than those of wild jujubes.\n\n\n=== Chemistry ===\nThe leaves contain saponin and ziziphin, which suppresses the ability to perceive sweet taste.\nFlavinoids found in the fruits include Kaempferol 3-O-rutinoside, Quercetine 3-O-robinobioside, Quercetine 3-O-rutinoside. Terpenoids such as colubrinic acid, zizyberenalic acid, and alphitolic acid were found in the fruits.\n\n\n== Taxonomy ==\nThe ultimate source of the name is Ancient Greek ζίζυφον zízyphon. This was borrowed into Classical Latin as zizyphum (used for the fruit) and zizyphus (the tree). A descendant of the Latin word into a Romance language, which may have been French jujube or medieval Latin jujuba, in turn gave rise to the common English jujube. The name jujube is not related to jojoba referring to a different unrelated species Simmondsia chinensis, which is a loan from Spanish jojoba, itself borrowed from hohohwi, the name of that plant in the Oʼodham language.\nThe binomial name has a complex history, due to a combination of botanical naming regulations, and variations in spelling. It was first named in the binomial system by Carl Linnaeus as Rhamnus zizyphus, in Species Plantarum (1753). Philip Miller, in his Gardener's Dictionary, considered that the jujube and its relatives were sufficiently distinct from Rhamnus to be placed in a separate genus (as it had already been by the pre-Linnaean author Tournefort in 1700), and in the 1768 edition he gave it the name Ziziphus jujuba (using Tournefort's spelling for the genus name). For the species name, he used a different name, as tautonyms (repetition of exactly the same name in the genus and species) are not permitted in botanical naming. However, because of Miller's slightly different spelling, the combination of the earlier species name (from Linnaeus) with the new genus, Ziziphus zizyphus, is not a tautonym, and was therefore permitted as a botanical name. This combination was made by Hermann Karsten in 1882. In 2006, a proposal was made to suppress the name Ziziphus zizyphus in favour of Ziziphus jujuba, and this proposal was accepted in 2011. Ziziphus jujuba is thus the correct scientific name for this species.\nThe fruit is also commonly known as red date, Chinese date, and Chinese jujube. It is often confused with the closely related Indian jujube, Z. mauritiana.\n\n\n== Distribution and habitat ==\nIts precise natural distribution is uncertain due to extensive cultivation. However, its origin is thought to be in eastern Asia, in southern and central China, India, Korea, and Japan, and possibly also southwestern Asia between Lebanon, and southeastern Europe, though more likely introduced there.\nThe Chinese jujube enjoys a diverse range of climates from temperate to tropical (whereas the Indian jujube is restricted to warmer subtropical and tropical climates). The tree tolerates a wide range of temperatures and rainfall, though it requires hot summers and sufficient water for acceptable fruiting. Unlike most of the other species in the genus, it tolerates fairly cold winters, surviving temperatures down to about −15 °C (5 °F), and the tree is, for instance, commonly cultivated in Beijing. This wide tolerance enables the jujube to grow in mountain or desert habitats, provided there is access to underground water throughout the summer. The jujube or Z. jujuba grows in cool regions of Asia; five or more other species of Ziziphus on the other hand are widely distributed in milder climates to warmer deserts of Asia and Africa.\nThis plant has been introduced in Madagascar and grows as an invasive species in the western part of the island, threatening mostly protected areas. It is cultivated in parts of southern California.\n\n\n== Ecology ==\nIn Madagascar, it is widely eaten by free-ranging zebus, and its seeds grow easily in zebu faeces.\n\n\n== Cultivation ==\nChinese jujubes have been grown in parts of Asia for thousands of years. Wild jujube kernels have been found in three sites on the Qi River basin of northern China dating to the Neolithic period. It may have originated in Syria, but was distributed across the Mediterranean region at least 3,000 years ago. Today, it is most widely grown in China. The tree is tolerant of droughts and flooding, and can be cultivated on a large scale.\nJujubes are grown as a garden shrub throughout most of the southern half of North America, doing particularly well in parts of California. Cultivars include Li, Lang, Sherwood, Silverhill (also known as Tiger Tooth), So, Shui Men, and GA 866.\nAgricultural growers have started to plant Chinese jujubes in Australia since around 2000. A family farm in Renmark, South Australia has been growing the fruit since 2015. Seeka, the largest producer of kiwi fruit and nashi pears in Australia, produces abundant crops of jujubes, and was looking at exporting some of its output as the dried product. In 2023 the company was planning to expand its production by planting around 40,000 jujube trees on its land near Shepparton, Victoria. By mid-2025, there were about 60 growers and around 50,000 trees planted in Australia, according to AgriFutures Australia. Growers said that a national body was needed to establish export markets and create more public awareness of the fruit domestically.\n\n\n== Pests ==\n\nWitch's broom, prevalent in China and Korea, is the main disease affecting jujubes, though plantings in North America currently are not affected by any pests or diseases. In Europe, the last several years have seen some 80%–90% of the jujube crop eaten by insect larvae, including those of the false codling moth (Thaumatotibia leucotreta).\n\n\n== Uses ==\n\n\n=== Culinary ===\nFreshly harvested and candied dried fruit are often eaten as a snack or with coffee. Smoked jujubes are consumed in Vietnam and are referred to as black jujubes. A drink can be made by crushing the pulp in water. Both China and Korea produce a sweetened tea syrup containing jujube fruit in glass jars, and canned jujube tea or jujube tea in the form of teabags. To a lesser extent, jujube fruit is made into juice and jujube vinegar (called 枣醋 or 紅枣醋 in Chinese). They are used for making pickles (কুলের আচার) in west Bengal and Bangladesh. In Assam it is known as \"Bogori\" and the pickle, Bogori aachar (বগৰি আচাৰ), is famous. In China, a wine made from jujube fruit is called hong zao jiu (紅枣酒).\nSometimes pieces of jujube fruit are preserved by storing them in a jar filled with baijiu (Chinese liquor), which allows them to be kept fresh for a long time, especially through the winter. Such jujubes are called zui zao (醉枣; literally \"drunk jujube\"). The fruit is also a significant ingredient in a wide variety of Chinese delicacies (e.g. 甑糕 jing gao, a steamed rice cake).\nIn Vietnam and Taiwan, fully mature, nearly ripe fruit is harvested and sold on the local markets and also exported to Southeast Asian countries. The dried fruit is used in desserts in China and Vietnam, such as ching bo leung, a cold beverage that includes the dried jujube, longan, fresh seaweed, barley, and lotus seeds.\nIn Korea, jujubes are called daechu (대추) and are used in daechucha, yakshik and samgyetang.\nOn his visit to Medina, the 19th-century English explorer, Sir Richard Burton, observed that the local varieties of the fruit were widely eaten. He describes its taste as like \"a bad plum, an unripe cherry, and an insipid apple\". He gives the local names for three varieties as \"Hindi (Indian), Baladi (native), Tamri (date-like).\" A hundred years ago, a close variety was common in the Jordan valley and around Jerusalem. The bedouin valued the fruit, calling it nabk. It could be dried and kept for winter or made into a paste which was used as bread.\nIn Persian cuisine, the dried drupes are known as annab, while in neighboring Armenia, it is commonly eaten as a snack, and is known as unab. Confusion in the common name apparently is widespread. The unab is Z. jujuba. Rather, ber is used for three other cultivated or wild species, e.g., Z. spina-christi, Z. mauritiana and Z. nummularia in parts of India and is eaten both fresh and dried. The Arabic name sidr is used for Ziziphus species other than Z. jujuba.\nTraditionally in India, the fruits are dried in the sun and the hard seeds removed, after which the dried flesh is pounded with tamarind, red chillies, salt, and jaggery. In some parts of the Indian state of Tamil Nadu, fresh whole ripe fruit is crushed with the above ingredients and sun-dried to make cakes called ilanthai vadai or regi vadiyalu (Telugu). It is also commonly consumed as a snack.\nIn Northern and Northeastern India the fruit is eaten fresh with salt and chilli flakes and also preserved as candy, jam or pickle with oil and spices.\nIn Madagascar, jujube fruit is eaten fresh or dried. People also use it to make jam. A jujube honey is produced in the Atlas Mountains of Morocco.\nItaly has an alcoholic syrup called brodo di giuggiole.\nIn Croatia, especially Dalmatia, jujubes are used in marmalades, juices, and rakija (fruit brandy).\nIn Senegal and The Gambia, jujube is called Sii dem or Ceedem, and the fruit is used as snack, and also turned into a dried paste favoured as a sweetmeat by schoolchildren.\nIn Australia jujube beer is made.\nThe commercial jujube candy popular in movie theaters originally contained jujube juice but now uses other flavorings.\nIn Laoling, China, jujube juice and wine are made.\n\n\n=== Traditional Chinese medicine ===\nThe fruit and its seeds are used in Traditional Chinese Medicine, Traditional Korean Medicine and Kampo for many purposes. Some investigational research indicates possibilities related to their traditional use to alleviate stress and for sedation. In these systems, it is also believed to have uses as an antiseptic/antifungal agent, anti-inflammatory, contraceptive, and muscle relaxer. It is also thought to help in regulation of blood pressure, stimulate the immune system, prevent ulcers and aid in wound healing. Jujube fruit is also combined with other herbs to treat colds and influenza. It is used to protect and heal the kidneys, heart, and spleen. Jujube is also one of the ingredients used in Chinese medicine to modulate the effects of other herbs, preventing overpowering effects or clashing properties.\nThe fruit contains many different healthy properties like vitamins and amino acids.\n\n\n=== Other uses ===\nIn Japan, the natsume has given its name to a style of tea caddy used in the Japanese tea ceremony, due to the similar shape. Its hard, oily wood was, along with pear, used for woodcuts to print books starting in the 8th century and continuing through the 19th in China and neighboring countries. As many as 2000 copies could be produced from one jujube woodcut.\nThe timber is sometimes used for small items, such as tuning pegs for instruments. Select grade Jujube timber is often used in traditional Asian instruments for fingerboard, pegs, rests & soundposts, ribs & necks etc. It has a medium to hard density similar to luthier grade European maple and has excellent tonal qualities. Jujube Wood can be found in local folk instruments from Ceylon/India thru to China/Korea; it is also commonly used in China in violin & cello making for overseas export, though usually stained black to imitate the look of ebony.\n\n\n== Culture ==\nIn Arabic-speaking regions the jujube and alternatively the species Z. lotus are closely related to the lote-trees (sing. سدرة sidrah, pl.  سدر sidr) which are mentioned in the Quran, while in Palestine the species Z. spina-christi is called sidr.\nAn ancient jujube tree in the city Al-Qurnah, Iraq, is claimed by locals as the Tree of Knowledge mentioned in the Bible. Local tradition holds that the place where the city was built was the original site of the Garden of Eden (a passage in the Book of Genesis creation narrative says that a river flowed from the garden and split into Tigris and Euphrates rivers, where the city is currently). The tree is a tourist spot in the town.\nJujube tree is important in Hinduism too as Vishnu is worshipped in a major temple, in Badrinath, from the Sanskrit compound Badarīnātha, consisting of the terms badarī (jujube tree) and nātha (lord), an epithet of Vishnu. It is also known as Badarikashrama.\n\n\n== See also ==\nDate palm – Palm tree cultivated for its sweet fruit\n\n\n== References ==\n\n\n== Further reading ==\nFruits of Warm Climates. Julia. F. Morton, Yan Lin Aung, FL: 1986.\n\n\n== External links ==\n\nNutritional data for the jujube",
    expected: ["Badarikashrama","Bogori","Bogori aachar","Chinese date","Chinese jujube","Jujube","black jujubes","jujuba","red date","unab"],
  },
  {
    name: 'Capsicum annuum / Bell pepper (R61 leading name + non-binomial alias-list parenthetical)',
    extract: 'The bell pepper (also known as sweet pepper, paprika, pepper, capsicum  or, in some parts of the U.S. Midwest, mango) is the fruit of plants in the Grossum Group of the species Capsicum annuum.',
    expected: ['bell pepper', 'sweet pepper', 'paprika', 'pepper', 'capsicum', 'mango'],
  },
  {
    name: 'Actinidia deliciosa / Kiwifruit (R62 "X (shortened to Y), or Z (...), is"; transliteration/has-have terminators)',
    extract: "Kiwifruit (often shortened to kiwi), or Chinese gooseberry (traditional Chinese: 獼猴桃; simplified Chinese: 猕猴桃; pinyin: míhóutáo), is the edible berry of several species of woody vines in the genus Actinidia.\nIn modern-day Chinese, the fruit is often referred to as qíyìguǒ (Chinese: 奇异果), a transliteration from English.\nAmong these are Hongyang, a red-fleshed kiwifruit selected in Sichuan from seedlings raised from wild-collected seeds, Jinyan, a yellow-fleshed variety, and Donghong, another red-fleshed cultivar, also known as Oriental Red.\nOther species that are commonly eaten include A. arguta (hardy kiwifruit, also known as kiwiberries).\nThey are referred to as kiwi berry, baby kiwi, dessert kiwi, grape kiwi, or cocktail kiwi.\nThe gold kiwifruit, also known as the yellow kiwi or golden kiwifruit, has smooth, bronze skin, with a beak shape at the stem attachment.",
    expected: ['Kiwifruit', 'kiwi', 'Chinese gooseberry', 'Oriental Red', 'kiwiberries', 'kiwi berry', 'baby kiwi', 'dessert kiwi', 'grape kiwi', 'cocktail kiwi', 'yellow kiwi', 'golden kiwifruit'],
  },
  {
    name: 'Brassica rapa / Rapini (R5 lead + R6c pronunciation-gloss list; all-caps acronym rejected)',
    extract: 'Rapini  (broccoli rabe or raab;  RAHB) is a green cruciferous vegetable, with the leaves, buds, and stems all being edible; the buds somewhat resemble broccoli. Rapini is known for its bitter taste, and is particularly associated with Mediterranean cuisine.\nNative to Europe, the plant is a member of the tribe Brassiceae of the Brassicaceae (mustard family). Rapini is classified scientifically as Brassica rapa var. ruvo, or Brassica rapa subsp. sylvestris var. esculenta. It is also known as broccoletti, broccoli raab, broccoli rabe, spring raab, and ruvo kale. Turnip and bok choy are different varieties (or subspecies) of this species.',
    expected: ['Rapini', 'broccoli rabe', 'raab', 'broccoletti', 'broccoli raab', 'spring raab', 'ruvo kale'],
  },
  {
    name: 'Rubus idaeus / Raspberry (R10 "also called" clause-remainder rejects verb-phrase/colon-stopword; R1 disease-remainder rejected)',
    extract: 'The raspberry is the edible fruit of several plant species in the genus Rubus of the rose family, most of which are in the subgenus Idaeobatus.\nSeveral species of Rubus, also called raspberries, are classified in other subgenera, including:\nBotrytis cinerea, or gray mold, is a common fungal infection of raspberries and other soft fruit under wet conditions.',
    expected: ['raspberries'],
  },
  {
    name: 'Abies fraseri / Fraser fir (Section:Names time-frame/participle rejects; R41 "because" terminator; "Fraser fir" generic-last-word exemption)',
    extract: "Abies fraseri, commonly known as Fraser's fir, or Fraser fir, is an endangered species of fir in the order Pinales native to the Appalachian Mountains of the southeastern United States.\n\n\n== Names ==\n\nThe species Abies fraseri is named after the Scottish botanist John Fraser (1750–1811), who made numerous botanical collections in the region.\nIn the past, it was also sometimes known as \"she-balsam\" because resin could be \"milked\" from its bark blisters, in contrast to the \"he balsam\" (or Picea rubens, the red spruce) which could not be milked. It has also been called southern balsam fir, inviting confusion with A. balsamea.",
    expected: ["Fraser's fir", 'Fraser fir', 'she-balsam', 'southern balsam fir'],
  },
  {
    name: 'Abies balsamea / Balsam fir (R11 quoted habitat phrase rejected at segment level for both R11 and R50)',
    extract: 'Abies balsamea or balsam fir is a North American fir, native to most of eastern and central Canada.\nFlat – sometimes referred to as "dry swamps", these areas are better drained than swamps but still retain moisture well.',
    expected: ['balsam fir'],
  },
  {
    name: 'Sorbaria sorbifolia ("common name also spelled X" spelling variant; "lit. \'pearl plum\'" gloss stripped to pearl plum)',
    extract: "Sorbaria sorbifolia, the false spiraea, is a species of flowering plant in the family Rosaceae. The common name is also spelled false spirea. Other common names include false goat's beard, sorb-leaved schizonotus, Ural false spirea, and in Chinese: 珍珠梅; pinyin: zhen zhu mei; lit. 'pearl plum'.",
    expected: ['false spiraea', 'false spirea', 'false goat\'s beard', 'sorb-leaved schizonotus', 'Ural false spirea', 'zhen zhu mei', 'pearl plum'],
  },
  {
    name: 'Pinus strobiformis (taxonomic rank "subgenus" rejected from appositive)',
    extract: 'Pinus strobiformis, also known as Chihuahua white pine, is a medium-sized white pine tree. Pinus strobiformis, a member of the white pine group, Pinus subgenus Strobus, is a straight, slender tree.',
    expected: ['Chihuahua white pine'],
  },
  {
    name: 'Quercus (taxonomic ranks section, subsection, series rejected)',
    extract: 'Quercus alba, the white oak, is a tree. Quercus section Lobatae is a taxonomic section. Quercus subsection Caninae is a subsection. Quercus series Phacocystis is a series.',
    expected: ['white oak'],
  },
  /* === REFINEMENT BATCH (28 species) — red tests; engine NOT yet fixed === */

  {
    name: 'Sambucus (commonly referred to as elder / elderflower / elderberry)',
    extract: 'Sambucus is a genus of between 20 and 30 species of flowering plants in the family Viburnaceae. The various species are commonly referred to as elder, with the flowers as elderflower, and the fruit as elderberry. Native to Europe and West Asia, the plant is distributed to northwest Africa.',
    expected: ['elder', 'elderflower', 'elderberry'],
  },
  {
    name: 'Sambucus (folklore "Elder Mother" is not a common name)',
    extract: 'If an elder tree was cut down, a spirit known as the Elder Mother would be released and take her revenge.',
    expected: [],
  },
  {
    name: 'Rhododendron pseudochrysanthum (lit. gloss "Alishan azalea" + appositive "false-gold-flower rhododendron")',
    extract: 'Rhododendron pseudochrysanthum (Chinese: 阿里山杜鵑; pinyin: Ālǐshān dùjuān; lit. \'Alishan azalea\'), the false-gold-flower rhododendron, is a species of flowering plant in the heath family Ericaceae, native to Taiwan.',
    expected: ['Alishan azalea', 'false-gold-flower rhododendron'],
  },
  {
    name: 'Podophyllum delavayi (appositive "Chinese mayapple" + standalone "mayapple")',
    extract: 'Podophyllum delavayi, the Chinese mayapple, is a herbaceous perennial plant in the family Berberidaceae native to South-Central China. Deep red flowers appear in May (hence the name mayapple) and are somewhat foul-scented to attract its pollinators.',
    expected: ['Chinese mayapple', 'mayapple'],
  },
  {
    name: 'Photinia × fraseri (known as X and Y — hybrid × not blocking)',
    extract: 'Photinia × fraseri, known as red tip photinia and Christmas berry, is a nothospecies in the rose family, Rosaceae. It is a hybrid between Photinia glabra and Photinia serratifolia.',
    expected: ['red tip photinia', 'Christmas berry'],
  },
  {
    name: 'Phlox carolina (cultivar clause "as known as wedding phlox, with white flowers" is not a species common name)',
    extract: "The most common cultivar is known as the 'Miss Lingard,' as known as wedding phlox, with white flowers and is a popular floral arrangement used for weddings.",
    expected: [],
  },
  {
    name: 'Onoclea sensibilis ("aka Maxim." taxonomic abbreviation is not a common name)',
    extract: 'Onoclea sensibilis has two geographically disjunctive varieties. Onoclea sensibilis var. sensibilis is native to North America. Onoclea sensibilis var. interrupta Maximowicz (aka Maxim.) is native to Southeast Siberia, Japan and China.',
    expected: [],
  },
  {
    name: 'Lonicera ligustrina (appositive "privet-like honeysuckle")',
    extract: 'Lonicera ligustrina (女贞叶忍冬, nü zhen ye ren dong), the privet-like honeysuckle, is a species of honeysuckle found in the central and eastern Himalayas of Bhutan, India, Nepal, and in southern and central China.',
    expected: ['privet-like honeysuckle'],
  },
  {
    name: 'Chamaecyparis formosensis (parenthetical "Formosan cypress, Taiwan cypress, Taiwan red cypress")',
    extract: 'Chamaecyparis formosensis (Formosan cypress, Taiwan cypress, Taiwan red cypress; Chinese: 紅檜/红桧 hóngguì, Taiwan pron. hóngkuài) is a species of large conifer, endemic to Taiwan, where it grows in the central mountains at moderate to high altitudes of 1000–2900 m.',
    expected: ['Formosan cypress', 'Taiwan cypress', 'Taiwan red cypress'],
  },
  {
    name: 'Alchemilla (genus common name "lady\'s mantle")',
    extract: 'Alchemilla is a genus of herbaceous perennial plants in the family Rosaceae, with the common name lady\'s mantle applied generically as well as specifically to Alchemilla mollis when referred to as a garden plant.',
    expected: ['lady\'s mantle'],
  },
  {
    name: 'Corylus (genus common names "hazel" / "hazelnut")',
    extract: 'Hazels are plants of the genus Corylus of deciduous trees and large shrubs native to the temperate Northern Hemisphere. The fruit of the hazel is the hazelnut; the trees are also grown as ornaments in hedges or gardens.',
    expected: ['hazel', 'hazelnut'],
  },
  {
    name: 'Vicia lens (family "commonly known as legume or bean family" is not a common name)',
    extract: 'The genus Vicia is part of the subfamily Faboideae which is contained in the flowering plant family Fabaceae or commonly known as legume or bean family, of the order Fabales in the kingdom Plantae.',
    expected: [],
  },
  {
    name: 'Helleborus viridis (appositive + "Other common names include" list)',
    extract: 'Helleborus viridis, commonly called green hellebore, is a species of flowering plant in the buttercup family Ranunculaceae, native to central and western Europe, including southern England. All parts of the plant are poisonous. Other common names recorded include bastard hellebore, bear\'s foot, and boar\'s foot.',
    expected: ['green hellebore', 'bastard hellebore', 'bear\'s foot', 'boar\'s foot'],
  },
  {
    name: 'Geranium psilostemon ("commonly called Armenian cranesbill" prefix stripped)',
    extract: 'Geranium psilostemon, commonly called Armenian cranesbill, is a species of hardy flowering herbaceous perennial plant in the genus Geranium, family Geraniaceae.',
    expected: ['Armenian cranesbill'],
  },
  {
    name: 'Carya tomentosa (insect pests "fruit-tree leafroller" etc. are not the plant\'s common names)',
    extract: 'The fruit-tree leafroller (Archips argyrospila) and the hickory leafroller (Argyrotaenia juglandana) are the most common leaf feeders. The giant bark aphid (Longistigma caryae) is common on hickory bark. The European fruit lecanium (Parthnolecanium corni) is common on hickories.',
    expected: [],
  },
  {
    name: 'Cardamine flexuosa ("known as chaantruk ... often used to garnish eromba" trailing junk)',
    extract: 'In the Northeast Indian state of Manipur, where it is known as chaantruk, C. flexuosa is eaten as an aromatic herb, often used to garnish eromba.',
    expected: ['chaantruk'],
  },
  {
    name: 'Amaryllis belladonna ("List of plants known as lily" see-also yields bare "lily" junk)',
    extract: '== See also ==\nList of plants known as lily\nA Jersey Lily, an 1878 painting by John Everett Millais',
    expected: [],
  },
  {
    name: 'Maianthemum racemosum (appositive list "feathery false lily of the valley" missed)',
    extract: 'Maianthemum racemosum, the treacleberry, feathery false lily of the valley, false Solomon\'s seal, Solomon\'s plume or false spikenard, is a species of flowering plant native to North America.',
    expected: ['treacleberry', 'feathery false lily of the valley', 'false Solomon\'s seal', 'Solomon\'s plume', 'false spikenard'],
  },
  {
    name: 'Gunnera tinctoria (misses "Chilean rhubarb"/"pangue"; wrongly keeps "nalqueros" people)',
    extract: 'Gunnera tinctoria, known as giant-rhubarb, Chilean rhubarb, quirusilla or nalca, is a flowering plant species native to southern Chile. In its native Chile, where it is called nalca or pangue, it is used in a similar way to European rhubarb.',
    expected: ['giant-rhubarb', 'Chilean rhubarb', 'quirusilla', 'nalca', 'pangue'],
  },
  {
    name: 'Lentil (rejects subspecific scientific names and descriptive "ancestor of" phrase)',
    extract: 'The primary ancestor of cultivated lentils (Vicia lens, previously Lens culinaris or Lens esculentis) is the wild taxa Lens orientalis. Following reassignment to genus Vicia, they may also be referred to as Vicia lens subsp. culinaris and Vicia lens subsp. orientalis.',
    expected: [],
  },
  {
    name: 'Lentil (rejects single colour words and "respectively" trait list)',
    extract: 'Common cotyledon colours are an orange-red colour and a light yellow, usually just called "red" (occasionally "orange") and "yellow" respectively.',
    expected: [],
  },
  {
    name: 'Lentil (rejects generic "taxa" quoted term)',
    extract: 'The seven members are often referred to as "taxa" instead of "species" and/or "subspecies", as while it is broadly agreed there are seven of them, whether they constitute distinct species is not broadly agreed on.',
    expected: [],
  },
  {
    name: 'Lentil (captures "dal" — plant noun + parenthetical + known as + verb)',
    extract: 'In cuisines of the Indian subcontinent, where lentils are a staple, split lentils (often with their hulls removed) known as dal are often cooked into a thick curry.',
    expected: ['dal'],
  },
  {
    name: 'Lentil (rejects market/cultivar "-types" classifications)',
    extract: 'These lentils are sometimes referred to by notable historic cultivars instead of by size, especially in North America: for example, small green lentils may be referred to as Eston-types, large green lentils as Laird-types, and large brown lentils as Brewer-types.',
    expected: [],
  },
  {
    name: 'Cladrastis kentukea ("sometimes also called" with adverb+also insert; appositive or-pair)',
    extract: 'Cladrastis kentukea, the Kentucky yellowwood or American yellowwood (syn. C. lutea, C. tinctoria), is a species of Cladrastis native to the Southeastern United States. The tree is sometimes also called Virgilia.',
    expected: ['Kentucky yellowwood', 'American yellowwood', 'Virgilia'],
  },
  {
    name: 'Halesia carolina (little silverbells — lit. prefix must not truncate "little")',
    extract: 'Halesia carolina, commonly called Carolina silverbells or little silverbells, is a species of flowering plant in the family Styracaceae, native to the southeastern United States.',
    expected: ['Carolina silverbells', 'little silverbells'],
  },
  {
    name: 'Anemopsis (with the common names X or Y. — terminator at sentence end)',
    extract: 'The monotypic genus Anemopsis has only one species, Anemopsis californica, with the common names yerba mansa or lizard tail. It is a perennial herb in the lizard tail family (Saururaceae) and prefers very wet soil or shallow water.',
    expected: ['yerba mansa', 'lizard tail'],
  },
  {
    name: 'Symphyotrichum hallii (commonly known as Hall\'s aster — reject pronoun "it")',
    extract: 'Symphyotrichum hallii (formerly Aster hallii) is a species of flowering plant in the family Asteraceae endemic to western Oregon and Washington states. Commonly known as Hall\'s aster, it is a perennial, herbaceous plant with a long rhizome that creates colonies of itself.',
    expected: ["Hall's aster"],
  },
  {
    name: 'Koeleria macrantha (prairie Junegrass in North America — geographic qualifier stripped)',
    extract: 'Koeleria macrantha is a species of grass known by the common name prairie Junegrass in North America and crested hair-grass in the UK. It is widespread across much of Eurasia and North America.',
    expected: ['prairie Junegrass', 'crested hair-grass'],
  },
  {
    name: 'Parthenocissus tricuspidata (by the name woodbine — prefix stripped)',
    extract: 'Parthenocissus tricuspidata is a species of flowering plant in the grape family (Vitaceae) native to eastern Asia (Korea, Japan, and northern and eastern China), where it thrives in floodplain bushes, riverside woodland and moist mountain mixed forests. Although unrelated to true ivy, it is commonly known as Boston ivy, grape ivy, Japanese ivy, and also as Japanese creeper, and by the name woodbine (though the latter may refer to a number of different vine species).',
    expected: ['Boston ivy', 'grape ivy', 'Japanese ivy', 'Japanese creeper', 'woodbine'],
  },
  {
    name: 'Halenia deflexa (also known as green gentian or spurred gentian — reject "a")',
    extract: 'Halenia deflexa, also known as green gentian or spurred gentian, is a plant in the gentian family (Gentianaceae). This species grows in wetlands and moist forests across much of the northern United States and Canada.',
    expected: ['green gentian', 'spurred gentian'],
  },
  {
    name: 'Washingtonia (desert fan palm only — reject "first U.S. President" and "prolonged cold")',
    extract: 'Washingtonia is a monotypic genus of monoecious palms, native to the southwestern United States (in Arizona, California, and Nevada) and northwest Mexico (in Baja California, Baja California Sur, and Sonora). Commonly known as the desert fan palm, the genus was named in honor of George Washington, the first U.S. President, by the German botanist Hermann Wendland in 1879. Intolerance of wet, prolonged cold is the main reason the Washingtonia palms do not grow in many temperate climates.',
    expected: ['desert fan palm'],
  },
  {
    name: 'Salix scouleriana (Other names occasionally used include — fire willow etc.)',
    extract: 'Salix scouleriana (Scouler\'s willow; syn. S. brachystachys Benth., S. capreoides Anderss., S. flavescens Nutt., S. nuttallii Sarg., S. stagnalis Nutt.) is a species of willow native to northwestern North America. Other names occasionally used include fire willow, Nuttall willow, mountain willow, and black willow.',
    expected: ["Scouler's willow", 'fire willow', 'Nuttall willow', 'mountain willow', 'black willow'],
  },
  {
    name: 'Betonica officinalis (Other vernacular names include — wood betony etc.)',
    extract: 'Betonica officinalis, common name betony is a species of flowering plant in the mint family Lamiaceae, native to Europe, western Asia, and northern Africa. Other vernacular names include wood betony, common hedgenettle, purple betony, bishopwort, or bishop\'s wort.',
    expected: ['betony', 'wood betony', 'common hedgenettle', 'purple betony', 'bishopwort', "bishop's wort"],
  },
  {
    name: 'Caryopteris × clandonensis (hybrid appositive the bluebeard etc.)',
    extract: 'Caryopteris × clandonensis, the bluebeard, blue mist, blue-mist shrub, or blue spirea, is an artificial hybrid species of flowering plant in the family Lamiaceae. Its parents are Caryopteris incana (from southern China, Taiwan, Korea, and Japan) and Caryopteris mongholica (from southern Siberia, Mongolia, and northern China).',
    expected: ['bluebeard', 'blue mist', 'blue-mist shrub', 'blue spirea'],
  },
  {
    name: 'Brassica (informally known as cruciferous vegetables etc. — reject etymology)',
    extract: 'Brassica () is a genus of plants in the cabbage and mustard family (Brassicaceae). The members of the genus are informally known as cruciferous vegetables, cabbages, mustard plants, or simply brassicas. Crops from this genus are sometimes called cole crops—derived from the Latin caulis, denoting the stem or stalk of a plant.',
    expected: ['cruciferous vegetables', 'cabbages', 'mustard plants', 'brassicas', 'cole crops', 'brassica'],
  },
  {
    name: 'Valeriana officinalis (Other names include garden valerian etc. — reject "often grown in gardens"/"but"/"red valerian")',
    extract: 'Valeriana officinalis is an herbaceous perennial flowering plant in the family Caprifoliaceae, native to Europe and southwestern Asia. Other names used for this plant include garden valerian (to distinguish it from other Valeriana species), garden heliotrope (although not related to Heliotropium), setwall (though this originally meant zedoary, from which it is etymologically derived) and all-heal (which is also used for plants in the genus Stachys). Valeriana rubra, red valerian, often grown in gardens, is also sometimes referred to as "valerian", but is a different species. Valerian is also called cat\'s love due to its catnip-like effects.',
    expected: ['garden valerian', 'garden heliotrope', 'setwall', 'all-heal', "cat's love"],
  },
  {
    name: 'Spiraea douglasii (Douglas\' spirea with possessive apostrophe)',
    extract: 'Spiraea douglasii is a species of flowering plant in the rose family. Common names include hardhack, hardhack steeplebush, Douglas\' spirea, douglasspirea, steeplebush, and rose spirea.',
    expected: ['hardhack', 'hardhack steeplebush', "Douglas' spirea", 'douglasspirea', 'steeplebush', 'rose spirea'],
  },
  {
    name: 'Vernonia (intro plural passive "are known as ironweeds" + "in the Igbo language" list qualifier; species-scoped names excluded)',
    extract: 'Vernonia is a genus of about 350 species of forbs and shrubs in the family Asteraceae. Some species of this genus are known as ironweeds. Some species are edible and of economic value.\n\n== Uses ==\n\n=== Food, medicine and oilseed ===\nSeveral species of Vernonia, including V. calvoana, V. amygdalina, and V. colorata, are eaten as leaf vegetables. Common names for these species include bitterleaf, onugbu in the Igbo language, ewuro and ndole. In Brazil, V. condensata is commonly known as "figatil" or "necroton" and used in local traditional medicine.',
    expected: ['ironweeds'],
  },
  {
    name: 'Vernonia (plural subject "are known as" passive naming statement)',
    extract: 'Some species of this genus are known as ironweeds.',
    expected: ['ironweeds'],
  },
  {
    name: 'Vernonia (species-scoped names excluded — "Common names for these species" + abbreviated-binomial subject)',
    extract: 'Several species of Vernonia, including V. calvoana, V. amygdalina, and V. colorata, are eaten as leaf vegetables. Common names for these species include bitterleaf, onugbu, ewuro and ndole. In Brazil, V. condensata is commonly known as "figatil" or "necroton" and used in local traditional medicine.',
    expected: [],
  },
  {
    name: 'Thalictrum (R5 single-word lead + R6c parenthetical on a mechanism-definition Ecology sentence rejected; only Meadow-rue extracted)',
    extract: 'Thalictrum ( ) is a genus of 120–200 species of herbaceous perennial flowering plants in the buttercup family, Ranunculaceae, native mostly to temperate regions. Meadow-rue is a common name for plants in this genus.\nDespite their common name of "meadow-rue", Thalictrum species are not closely related to the true rue (family Rutaceae), but resemble its members in having compound leaves twice or thrice divided.\n\n== Ecology ==\nAnemophily (wind pollination) is a characteristic of some members this genus, as seen in Thalictrum fendleri and Thalictrum dioicum.',
    expected: ['Meadow-rue'],
  },
  {
    name: 'Salvia (intro "referred to as" tail clause junk + Latin-name quotes rejected; only "sage" extracted)',
    extract: 'Salvia () is the largest genus of plants in the sage family Lamiaceae, with just under 1,000 species of shrubs, herbaceous perennials, and annuals. Within the Lamiaceae, Salvia is part of the tribe Mentheae within the subfamily Nepetoideae.  One of several genera commonly referred to as sage, it includes two widely used herbs, Salvia officinalis (common sage, or just "sage") and Salvia rosmarinus (rosemary, formerly Rosmarinus officinalis). \nThe genus is distributed throughout the Old World and the Americas (over 900 total species), with three distinct regions of diversity: Central America and South America (approximately 600 species); Central Asia and the Mediterranean (250 species); Eastern Asia (90 species).\n\n== Etymology ==\nThe name Salvia derives from Latin salvia (sage), from salvus (safe, secure, healthy), an adjective related to salūs (health, well-being, prosperity or salvation), and salvēre (to feel healthy, to heal). Pliny the Elder was the first author known to describe a plant called "Salvia" by the Romans, likely describing the type species for the genus Salvia, Salvia officinalis.\nThe common modern English name sage derives from Middle English sawge, which was borrowed from Old French sauge, from Latin salvia (the source of the botanical name). When used without modifiers, the name "sage" generally refers to Salvia officinalis ("common sage" or "culinary sage"), although it is used with modifiers to refer to any member of the genus. The ornamental species are commonly referred to by their genus name Salvia.',
    expected: ['sage'],
  },
  {
    name: 'Arnoglossum (genus) ("They have the common name X because..." — plural-subject have-variant of R19)',
    extract: 'Arnoglossum is a North American genus of plants in the family Asteraceae, described as a genus in 1817. They have the common name Indian plantain because they resemble the unrelated common plantain (Plantago spp.).',
    expected: ['Indian plantain'],
  },
  {
    name: 'Chilopsis (R15 "known commonly as X or Y because of..." — R15 must stop at "because", mirroring R8)',
    extract: 'Chilopsis is a monotypic genus of flowering plants containing the single species Chilopsis linearis. It is known commonly as desert willow or desert-willow because of its willow-like leaves, but it is not a true willow – being instead a member of the catalpa family.',
    expected: ['desert willow', 'desert-willow'],
  },
  {
    name: 'Echinocereus (R41 "sometimes known as X, a term also used for Y and Z" — trailing shared-term clause must not leak Y/Z as names)',
    extract: 'Echinocereus is a genus of ribbed, usually small to medium-sized, cylindrical shaped cacti, comprising about 70 species native to the southern United States and Mexico in very sunny, rocky places. Usually the flowers are large and the fruit edible.\nThe name comes from the Ancient Greek ἐχῖνος (echinos), meaning "sea urchin", and the Latin cereus meaning "candle". They are sometimes known as hedgehog cacti, a term also used for the Pediocactus and Echinopsis.',
    expected: ['hedgehog cacti'],
  },
  {
    name: 'Cleomella serrulata (unquoted indigenous "called X in the <Lang> language" list; intro + Navajo/Hopi/Zuni names)',
    extract: "Cleomella serrulata (syns. Cleome serrulata and Peritoma serrulata), commonly known as Rocky Mountain beeplant/beeweed, stinking-clover, bee spider-flower, skunk weed, Navajo spinach, and guaco, is a species of annual plant in the genus Cleomella. Many species of insects are attracted to it, especially bees, which helps in the pollination of nearby plants. It is native to southern Canada and the western and central United States. The plant has often been used for food, to make dyes for paint, and as a treatment in traditional medicine.\n\n\n== Description ==\nThe plant is called waaʼ in the Navajo language, tumi in the Hopi language, and both aʼpilalu and ado꞉we in the Zuni language.",
    expected: ['Rocky Mountain beeplant', 'Rocky Mountain beeweed', 'stinking-clover', 'bee spider-flower', 'skunk weed', 'Navajo spinach', 'guaco', 'waaʼ', 'tumi', 'aʼpilalu', 'ado꞉we'],
  },
  {
    name: 'Lunaria annua (Names-section list header, In-language qualifier, in-X-as prefix, which-clause junk, sometimes-called prefix, sillicle fruit term)',
    extract: "Lunaria annua, commonly called honesty or annual honesty, is a species of flowering plant in the cabbage and mustard family Brassicaceae. It is native to southern Europe, and cultivated throughout the temperate world.\n\n\n== Description ==\nIt is an annual or biennial growing to 90 cm (35 in) tall by 30 cm (12 in) broad, with large, coarse, pointed oval leaves with marked serrations. The leaves are hairy, the lower ones long-stalked, the upper ones stalkless. In spring and summer it bears terminal racemes of white, pink or violet flowers, followed by a kind of showy, green-through-light-brown, translucent, disc-shaped silique called a sillicle (not true botanical seedpods), sometimes called moonpennies.  When a silique is ripe and dry, a valve on each of its sides readily falls off, and its seeds fall off a central membrane which has a silvery sheen, 3–8 cm (1–3 in) in diameter; the membrane can persist on a plant throughout a winter depending on the weather. These sillicles are much used in dry floral arrangements.\n\n\n== Distribution ==\nLunaria annua is native to southern Europe from Spain to Romania, and has been introduced to many other parts of the world with temperate climates.\n\n\n== Names ==\nThe Latin name lunaria means 'moon-shaped' and refers to the shape and appearance of this species' siliques. The common name \"honesty\" arose in the 16th century and relates to the translucence of its silique membranes, which \"truthfully\" reveal their contents. Additional English names include money plant, moneywort, penny flower, silver dollar, and money-in-both-pockets, Chinese money, or Chinese coins. These, too, reference the silique membranes, which have the appearance of silvery coins. In French, it is known as monnaie du pape (\"Pope's money\").  In Denmark it is known as judaspenge and in Dutch-speaking countries as judaspenning (both meaning \"coins of Judas\"), an allusion to the story of Judas Iscariot and the thirty pieces of silver he was paid for betraying Christ.\n\n\n== Symbolism ==\nAccording to the Victorian era language of flowers published by American Sarah Josepha Hale, the plant represents fascination or sentiment. In other systems its meanings include honesty and money. In witchcraft, the honesty plant is considered protective, being thought to keep away monsters, evil spirits, and demons. The plant is also used in spells for prosperity, the flat pods (when ripe and silvery) resembling coins and therefore being seen as symbolising promises of wealth. In the earliest surviving recipe for a flying ointment (recorded by Bavarian physician Johannes Hartlieb circa 1440), Lunaria is included as the herbal ingredient corresponding astrologically to the moon and therefore to be picked on the lunar day of Monday.\n\n\n== Cultivation ==\nThis plant is easy to grow from seed and tends to naturalize. It is usually grown as a biennial, being sown one year to flower the next. It is suitable for cultivation in a shady or dappled area, or in a wildflower garden, and the flowers and dried siliques are often seen in flower arrangements. Numerous varieties and cultivars are available, of which the white-flowered L. annua var. albiflora and the variegated white L. annua var. albiflora 'Alba Variegata' have won the Royal Horticultural Society's Award of Garden Merit.\n\n\n== Gallery ==\n\n\n== See also ==\n\nDame's violet, Hesperis matronalis, a similar and related plant, but with long cylindrical seedpods instead of flat papery disks\nLunaria rediviva, perennial honesty\nPilea peperomioides, another plant known colloquially as the Chinese money plant\n\n\n== References ==\n\n\n== External links ==\n\nJepson Manual Treatment\nUSDA Plants Profile\nPhoto gallery",
    expected: ['honesty', 'annual honesty', 'moonpennies', 'money plant', 'moneywort', 'penny flower', 'silver dollar', 'money-in-both-pockets', 'Chinese money', 'Chinese coins', 'monnaie du pape', 'judaspenge', 'judaspenning'],
  },
  {
    name: 'Cichorium intybus (named-subject "is also known as" list; "(or witlof)" paren alternative; Cornflower Gloss for Centaurea rejected)',
    extract: 'Common chicory is also known as blue daisy, blue dandelion, blue sailors, blue weed, and wild endive, among other regional names. ("Cornflower" is also commonly applied to Centaurea cyanus.) Common names for varieties of var. foliosum include endive, radicchio, radichetta, Belgian endive, French endive, red endive, sugarloaf, and witloof (or witlof).',
    expected: ['blue daisy', 'blue dandelion', 'blue sailors', 'blue weed', 'wild endive', 'endive', 'radicchio', 'radichetta', 'Belgian endive', 'French endive', 'red endive', 'sugarloaf', 'witloof', 'witlof'],
  },
  {
    name: 'R51 by-agent terminator (often called the "boundary oak" by local woodworkers)',
    extract: 'Quercus robur is a species of flowering plant. In North America it is often called the "boundary oak" by local woodworkers.',
    expected: ['boundary oak'],
  },
  {
    name: 'Amelanchier arborea (parenthetical gloss after binomial lead)',
    extract: 'Amelanchier arborea (downy serviceberry or common serviceberry), is a small tree native to eastern North America.',
    expected: ['downy serviceberry', 'common serviceberry'],
  },
  {
    name: 'Amelanchier arborea ("Other common names are" list with quoted X-or-Y-headnoun alternation)',
    extract: 'Other common names are "shadberries", "Juneberries", and "Service" or "Sarvice" berries.',
    expected: ['shadberries', 'Juneberries', 'Service berries', 'Sarvice berries'],
  },
  {
    name: 'Salix alba (infraspecific binomial gloss in parens, fragment and predicate forms)',
    extract: 'Salix alba var. serica (silver willow)\nSalix alba var. serica (silver willow) grows in wet soils.',
    expected: ['silver willow'],
  },
  {
    name: 'Morinda citrifolia ("known as X are" with plural predicate)',
    extract: 'In Thai cuisine, the leaves known as bai-yo are used as a leaf vegetable.',
    expected: ['bai-yo'],
  },
  {
    name: 'Morinda citrifolia (bare category appositive "The fruit X is")',
    extract: 'The fruit luk-yo is added as a salad ingredient.',
    expected: ['luk-yo'],
  },
  {
    name: 'Morinda citrifolia ("of X, as it is known to them" aside)',
    extract: 'Yolngu artists use the roots and bark of djundom, as it is known to them, to dye the fibres of pandanus.',
    expected: ['djundom'],
  },
  {
    name: 'Elaeagnus angustifolia ("known locally as X" adverbial known-as)',
    extract: 'The dried fruit, known locally as senjed, is one of seven served.',
    expected: ['senjed'],
  },
  {
    name: 'Elaeagnus angustifolia ("called X" with trailing participle phrase)',
    extract: 'The dried fruit is served in its own syrup in a fruit salad called haft mēwa eaten during Nowruz in Afghanistan.',
    expected: ['haft mēwa'],
  },
  {
    name: 'Albizia julibrissin ("is called X, Y or Z in <place>" list)',
    extract: 'The species is called Chinese silk tree, silk tree or mimosa in the United States.',
    expected: ['Chinese silk tree', 'silk tree', 'mimosa'],
  },
  {
    name: 'Albizia julibrissin ("<language> name X means" construction)',
    extract: 'Its modern Persian name shabkhosb (شب\u200cخسب) means "night sleeper".',
    expected: ['shabkhosb'],
  },
  {
    name: 'Albizia julibrissin ("<language> common name X, which means" construction)',
    extract: 'The Chinese common name hehuan, which means "shut happy", symbolizes happiness.',
    expected: ['hehuan'],
  },
  {
    name: 'Albizia julibrissin ("common names are X, Y and Z which all mean" tail)',
    extract: 'In Japan its common names are nemunoki, nemurinoki and nenenoki which all mean "sleeping tree".',
    expected: ['nemunoki', 'nemurinoki', 'nenenoki'],
  },
  {
    name: 'Albizia julibrissin ("X is a partial translation of Y" subject)',
    extract: 'Nemu tree is a partial translation of nemunoki.',
    expected: ['Nemu tree'],
  },
  {
    name: 'Tsuga canadensis ("and in <place> as Y" tail after known-as list)',
    extract: 'Tsuga canadensis, also known as Canadian hemlock, eastern hemlock-spruce, or eastern hemlock, and in the French-speaking regions of Canada as pruche du Canada, is a coniferous tree.',
    expected: ['Canadian hemlock', 'eastern hemlock-spruce', 'eastern hemlock', 'pruche du Canada'],
  },
  {
    name: 'Pinus resinosa ("(also X in <place>)" parenthetical gloss)',
    extract: 'Pinus resinosa, known as red pine (also Norway pine in Minnesota), is a pine native to Eastern North America.',
    expected: ['red pine', 'Norway pine'],
  },
  {
    name: 'Platanus ("are often known in English as X or Y")',
    extract: 'They are often known in English as planes or plane trees.',
    expected: ['planes', 'plane trees'],
  },
  {
    name: 'Platanus (plural-subject "are called X" naming)',
    extract: 'Some North American species are called sycamores.',
    expected: ['sycamores'],
  },
  {
    name: 'Platanus ("name ... is X" predicate)',
    extract: 'A formerly used name that is now rare is plantain tree.',
    expected: ['plantain tree'],
  },
  {
    name: 'Platanus R70 stops at subordinate although-clause (no "although the term is also" junk)',
    extract: 'Some North American species are called sycamores (especially Platanus occidentalis), although the term is also used for several unrelated species of trees.',
    expected: ['sycamores'],
  },
  {
    name: 'Morinda citrifolia ("among many other names" tail stripped)',
    extract: 'It is commonly known as noni or Indian mulberry, among many other names.',
    expected: ['noni', 'Indian mulberry'],
  },
  {
    name: 'Cichorium intybus ("from <Place> (<Name>)" glosses; no "from Verona"/"Chioggia" fragments)',
    extract: 'The most famous being the ones from Treviso (known as radicchio rosso di Treviso), from Verona (radicchio di Verona), and Chioggia (radicchio di Chioggia), which are classified as an IGP.',
    expected: ['radicchio rosso di Treviso', 'radicchio di Verona', 'radicchio di Chioggia'],
  },
  {
    name: 'Camellia ("The name X is a compound" Botanical-Latin gloss yields nothing)',
    extract: 'The name sinensis is a compound meaning "from China" in Botanical Latin.',
    expected: [],
  },
  {
    name: 'Camellia ("The generic name X" is a genus name, not vernacular)',
    extract: 'The generic name Camellia is taken from the Latinized name of Rev. Kamel.',
    expected: [],
  },
  {
    name: 'Camellia ("The bark on trunks is smooth" prepositional phrase yields nothing)',
    extract: 'The bark on trunks is smooth and gray.',
    expected: [],
  },
  {
    name: 'R10 copula-participle tail ("known as blue daisy, is used throughout Italy" drops the tail, no bare "is")',
    extract: 'Common chicory, known as blue daisy, is used throughout Italy.',
    expected: ['blue daisy'],
  },
  {
    name: 'R8 disease-subject guard ("a disease, commonly known as Massaria disease, has attacked" yields nothing)',
    extract: 'In the 21st century a disease, commonly known as Massaria disease, has attacked plane trees across Europe.',
    expected: [],
  },
  {
    name: 'Salix alba var. serica fragment admitted past the gate in multi-sentence text',
    extract: 'Salix alba is a willow native to Europe.\nSalix alba var. serica (silver willow)',
    expected: ['silver willow'],
  },
  {
    name: 'Leading infinitive clause rejected ("To add to the confusion" yields nothing)',
    extract: 'To add to the confusion, several species of Acacia are also known as "mimosa".',
    expected: ['mimosa'],
  },
  {
    name: 'Section which-tail stripped ("nenenoki which all mean" yields clean name)',
    extract: '== Names ==\nIn Japan its common names are nemunoki and nenenoki which all mean "sleeping tree".',
    expected: ['nemunoki', 'nenenoki'],
  },
  {
    name: 'Section meaning-verb rejected ("symbolizes a happy couple in bed" yields nothing)',
    extract: '== Names ==\nThe Chinese common name hehuan, which means "shut happy" and symbolizes a happy couple in bed.',
    expected: ['hehuan'],
  },
  {
    name: 'Tsuga shelf fungus rejected ("hemlock varnish shelf" yields nothing)',
    extract: 'Ganoderma tsugae, which has the common name hemlock varnish shelf, grows on hemlocks.',
    expected: [],
  },
  {
    name: 'Salix cultivar-string rejected ("Salix alba \'Vitellina-Tristis\'" yields nothing, paren kept)',
    extract: 'Salix alba \'Vitellina-Tristis\' (golden weeping willow, synonym \'Tristis\') is a weeping cultivar.',
    expected: ['golden weeping willow'],
  },
  {
    name: 'R6 cultivar-prologue guard ("also known as E.H.Wilson or Rosea" after cultivar subject yields nothing)',
    extract: 'The selected cultivar A. julibrissin \'Ernest Wilson\' (also known as \'E.H.Wilson\' or \'Rosea\') is a cold-tolerant tree.',
    expected: [],
  },
  {
    name: 'Person-initials rejected ("E.H.Wilson" yields nothing)',
    extract: 'The tree E.H.Wilson is planted in gardens.',
    expected: [],
  },
  {
    name: 'R64 chemical-compound guard ("Acetylsalicylic acid (aspirin)" yields nothing)',
    extract: 'Acetylsalicylic acid (aspirin) is a chemical that does not occur in nature.',
    expected: [],
  },
  {
    name: '"notably <Taxon>" example intros rejected (contrast taxon not emitted)',
    extract: 'To add to the confusion, several species of Acacia, notably Acacia baileyana and Acacia dealbata, are also known as "mimosa".',
    expected: ['mimosa'],
  },
  {
    name: 'Ribes divaricatum ("which include the word gooseberry" meta yields nothing)',
    extract: 'The three accepted varieties have various common names which include the word "gooseberry".',
    expected: [],
  },
  {
    name: 'Ribes divaricatum (", or spreading gooseberry is found in" variety appositive)',
    extract: 'Ribes divaricatum var. divaricatum, or spreading gooseberry is found in Oregon, Washington, and British Columbia.',
    expected: ['spreading gooseberry'],
  },
  {
    name: 'Ribes divaricatum ("known as straggly gooseberry is native to" terminates, no Oregon)',
    extract: 'Ribes divaricatum var. pubiflorum, known as straggly gooseberry is native to both California and Oregon.',
    expected: ['straggly gooseberry'],
  },
  {
    name: 'Lolium arundinaceum (anatomy gloss, transmission mode, cattle condition, endophyte names yield nothing)',
    extract: 'Lolium arundinaceum, commonly known as tall fescue, is a cool-season, perennial C3 grass species native to Europe and introduced to North America and other parts of the world. The tillers (non-flowering stems) are typically shorter but otherwise similar to the culms. Recent DNA studies have shown that it should indeed be considered a ryegrass (Lolium) rather than a fescue (Festuca) because these species are more closely related to each other, despite the fact that ryegrasses have inflorescences of spikes rather than panicles. The fungus is asexual, and is transmitted to new generations of tall fescue only through seed, a mode known as vertical transmission. In the winter, a condition known as "fescue foot" might afflict cattle. Novel endophytes, also referred to as "friendly" endophytes, are symbiotic fungi that are associated with tall fescue, but do not produce target alkaloids in toxic concentrations.',
    expected: ['tall fescue'],
  },
  {
    name: 'Acer heldreichii ("Commonly called A, B, C, or D the species is native" resumptive subject terminates, no distribution junk)',
    extract: 'Acer heldreichii is a species of maple in the flowering plant family Sapindaceae.  Commonly called Balkan maple, Greek maple, Heldreich\'s maple, or mountain maple the species is native to the Balkan Peninsula east along the southern and eastern coasts of the Black Sea. \nAcer heldreichii is a tree up to 20 m (65.6 ft) tall with smooth bark. Leaves are 5–14 cm (2.0–5.5 in) long, deeply cut into three to five lobes which turn yellow to golden brown during the fall.\n\n\n== References ==\n\n\n== External links ==\nPlant Systematics photo',
    expected: ['Balkan maple', 'Greek maple', 'Heldreich\'s maple', 'mountain maple'],
  },
  {
    name: 'Cynodon dactylon (R25 "has been known as" + "also a name for" terminator; R25b multilingual "X in Tamil, Y in Kannada" list; R74 "give it the name of"; macron vernaculars durva-yugma/garikehullu kept; "New Zealand"/"this grass" rejected)',
    extract: 'Cynodon dactylon, commonly known as Bermuda grass or as couch grass in Australia and New Zealand, is a warm season grass found worldwide in warm and tropical climates. It is native to Europe, Africa, Australia, and much of Asia and has been introduced to the Americas. \nDespite its common name, C. dactylon is not native to Bermuda but is an abundant invasive species there. In Bermuda, it has been known as crabgrass, also a name for Digitaria sanguinalis. Other names include dhoob, dūrvā grass, ethana grass, dubo, dog grass, dog\'s tooth grass, Bahama grass, devil\'s grass, couch grass, Indian doab, arugampul, grama, wiregrass, and scutch grass.\nHybrids with Cynodon transvaalensis are known. These interspecific hybrids occur naturally through cross-pollination, but cultivars are also developed by selecting individual plants with desirable traits from seeded or vegetatively propagated stands. These cultivars are typically triploids with three sets of chromosomes.\n\n\n== Description ==\n\nThe blades are grey-green in color and short, usually 2–15 cm (0.79–5.91 in) long with rough edges. The erect stems can grow 1–30 cm (0.39–11.81 in) tall. The stems are slightly flattened, often white or green, and occasionally tinged purple in colour.\nThe seed heads are produced in a cluster of two to six spikes together at the top of the stem, each spike 2–5 cm (0.79–1.97 in) long.\nCynodon dactylon has a deep root system. When grown in penetrable soil under drought conditions, its roots can grow to over 2 metres (6.6 ft) deep, though most of the root mass is less than 60 centimetres (24 in) under the surface. The grass creeps along the ground with its stolons and roots wherever a node touches the ground, forming a dense mat. C. dactylon reproduces through seeds, stolons, and rhizomes. \nThe grass starts actively growing at temperatures above 15 °C (59 °F) with ideal growth between 24 and 37 °C (75 and 99 °F); in winter or in the dry season, the grass becomes dormant and turns light brown. Optimal development also occurs in areas of full sun exposure, while dense shade, especially near tree bases, generally suppresses it.\n\n\n== Cultivation ==\nCynodon dactylon is widely cultivated in warm climates all over the world between about 30° S and 30° N latitude, and in regions that receive between 625 and 1,750 mm (24.6 and 68.9 in) of rainfall a year, or less, if irrigation is available. For example, in the United States, it is grown mostly in the southern half of the country.\n\n\n=== Cultivars ===\nHundreds of cultivars have been created specifically for environmental tolerance and stakeholder requirements. New cultivars are released annually.\n\n\n== Uses ==\n\n\n=== Religious ===\nCommonly known as durva or dūrvāyugma in India, this grass is used in the Ayurveda system of medicine. Performing a rite called "the consecration of Rudra  (Sanskrit Rudrabhisheka)" described in the Purāṇas while offering durva 11 times bestows long life. \nIn Hinduism, it is considered important in the worship of Lord Ganesha. A clump of 21 shoots of this grass is usually offered during puja (worship). It has been a part of Hindu rituals since Vedic times. A unique festival called Durga Ashtami, dedicated to this grass, is celebrated on the eighth day of the Navratri festival.\nIt is known as arugampull in Tamil, garikēhullu in Kannada and karuka in Malayalam, and is part of the Dashapushpam (ten sacred flowers) in Kerala.\n\nIn Nepal, the grass is known as dubo. For Nepalese Hindus, it symbolizes long life and is essential for the Naga Panchami and Gaura festivals. In a Nepalese Hindu wedding, a garland made of this grass is worn by the bride and groom.\nThis grass is a Yoruba herb used for Esu or Elegba in the Ifá system of orishas.\n\n\n=== Medicinal value ===\nThe rhizomes are reported to act as a diuretic in humans, and the grass juice can act as an astringent.\nIt has been observed that Cynodon dactylon may be selectively eaten by dogs to swiftly induce vomiting when they have gastrointestinal problems. The effect may be due to irritation caused by bristles on the leaf margin.\n\n\n=== Other ===\n\nBermuda grass is fast-growing and tough, making it a popular choice for sports fields because it will recover quickly when damaged. It is a highly desirable turfgrass in warm temperate climates, particularly in hot and dry regions where it will survive while other grass species cannot. \nThe combination of heat and drought tolerance makes Bermuda grass a frequent choice for golf courses in the southern and southeastern United States and South Africa. Bermuda grass is also commonly used for football and baseball fields. It has a relatively coarse-bladed form with numerous cultivars selected for different turf requirements.\nBermuda grass has been cultivated in saline soils in California\'s Central Valley, which are too salt-damaged to support agricultural crops; it was successfully irrigated with saline water and used to graze cattle.\n\n\n== Ecology ==\n\n\n=== Invasive species ===\nBermuda grass can be a highly aggressive invasive species, crowding out most other grasses and invading other habitats, and has become a hard-to-eradicate weed in some areas. It can be controlled somewhat with triclopyr, mesotrione, fluazifop-p-butyl, and glyphosate. \nThis weedy nature leads some gardeners to give it the name of devil grass. Bermuda grass is incredibly difficult to control in flower beds, and most herbicides do not work. However, Ornamec, Ornamec 170, Turflon ester (tricyclopyr), and Imazapyr have shown some effectiveness. All of these items are difficult to find in retail stores, as they are primarily marketed to professional landscapers.\n\n\n=== Toxicity ===\nThe hybrid variety Tifton 85, like some other grasses (e.g. sorghum), produces cyanide under certain conditions, and has been implicated in several livestock deaths.\n\n\n=== Density of Cynodon ===\nCynodon dactylon is an aggressive grass that can be difficult to remove once established, so it is best suited for areas where a permanent, fast-growing ground cover is wanted. It can also regrow if planted again in fertile soil. Once established, it creates a durable, dense turf that can withstand heavy traffic.\n\n\n== References ==\n\n\n== External links ==\n\nFAO.org factsheet: Cynodon dactylon Archived 30 August 2010 at the Wayback Machine\nCim Antalya factsheet: Bermuda Çim',
    expected: ['Bermuda grass', 'couch grass', 'crabgrass', 'dhoob', 'dūrvā grass', 'ethana grass', 'dubo', 'dog grass', 'dog\'s tooth grass', 'Bahama grass', 'devil\'s grass', 'Indian doab', 'arugampul', 'grama', 'wiregrass', 'scutch grass', 'durva', 'dūrvāyugma', 'arugampull', 'garikēhullu', 'karuka', 'devil grass'],
  },
  {
    name: 'Inga edulis (R1 list with mid-list parenthetical aside: "cuaniquil (etymology) guama" splits; Spanish single-accent "cushín (short variety)" kept without qualifier)',
    extract: 'Inga edulis, known as ice-cream bean, paterna, whitey, padoo, cushín (short variety), joaquiniquil, cuaniquil (both from Nahuatl: cuahuxinicuile combining cuahuitl "tree"; icxitl "feet" and necuilli "crooked") guama, or guaba, is a fruit native to Central and South America. It is in the mimosoid tribe of the legume family Fabaceae. It is widely grown, especially by Indigenous Amazonians, for shade, food, timber, medicines, and production of the alcoholic beverage cachiri. It is popular in Peru, Ecuador, Pernambuco-Brazil, Venezuela, Guyana, Costa Rica   and Colombia. The taxonomic generic name Inga is derived from its name with the Tupí people of South America (ingá) while the specific name edulis is Latin for "edible". The common name "ice-cream bean" alludes to the sweet flavor and smooth texture of the pulp.',
    expected: ['ice-cream bean', 'paterna', 'whitey', 'padoo', 'cushín', 'joaquiniquil', 'cuaniquil', 'guama', 'guaba'],
  },
  {
    name: 'Kerria japonica (regional usually-called name, genus-as-common-name, also-known-as list with place qualifier, CJK-annotated romanized name; lit-translation or-gloss and color name excluded)',
    extract: "Kerria japonica, commonly known as Japanese kerria or Japanese rose, is a deciduous, yellow-flowering shrub in the rose family (Rosaceae), native to China and Japan. It is the only species in the genus Kerria. In the wild, it grows in thickets on mountain slopes. Japanese kerria has been used for medicine and is also planted in gardens. A double-flowered cultivar, K. japonica 'Pleniflora', is commonly called bachelor's buttons. When cultivated in the Central-Southern U.S., the plant is usually called Yellow Rose of Texas. Although the genus Kerria is in the rose family, it is not a true rose.\n\n\n== Name ==\nThe genus name Kerria is also a common name for the species (Kerria). It is named after Scottish gardener William Kerr, who introduced the Japanese kerria cultivar 'Pleniflora'.\nIn addition to the common names mentioned above, it is also known as Japanese marigold bush or miracle marigold bush in northern New England, although K. japonica is not closely related to the true marigolds (Calendula spp.), which are asterids.\nIt is sometimes known by its Japanese name yamabuki (山吹/ヤマブキ) lit. \"mountain butterbur\" or \"mountain breeze\"); its Chinese name is dìtáng (huā) (棣棠[花]).\n\n\n== Description ==\nKerria japonica grows to 1–3 m (3–10 ft) tall, with weak arching stems often scrambling over other vegetation or rocks. In the wild it grows in thickets on mountain slopes. The leaves are alternate, simple, 3–10 cm (1–4 in) long, with a doubly serrated margin. The flowers are golden yellow, with five petals, and evenly-spaced along branches of new green growth. The fruit is a dry single-seeded achene 4–4.5 mm (0.16–0.18 in) long.\n\n\n== Cultivation ==\nKerria is valued in gardens for its golden yellow flowers, which appear in the spring. It is best grown with some shade from full sunlight to avoid blanching the flowers, and needs to be pruned after flowering to maintain health and vigour. Two cultivars have gained the Royal Horticultural Society's Award of Garden Merit, K. japonica 'Golden guinea' and the double-flowered K. japonica 'Pleniflora', commonly known as bachelor's buttons.\n\n\n== Pests and diseases ==\nSince 2014 the UK's Royal Horticultural Society has been receiving reports from gardeners and horticulturalists of damage to plants of the shrub Kerria japonica. Symptoms include multiple red spots on leaves, and lesions on the stems, resulting in defoliation and eventual death. It has been determined that this infection is caused by the fungus Blumeriella kerriae, which is specific to the kerria. This highly contagious disease, known in English as kerria twig and leaf blight, was known in the U.S. but has not previously been observed on British plants. It is regarded as a serious threat to the cultivated kerria plants, which are popular garden shrubs.\n\n\n== Medicinal use ==\nThe plant has anti-inflammatory properties and a decoction of the flowering shoots with honey has been used in China in the treatment of coughs and gynecological disorders.\n\n\n== Chemistry ==\nThe leaves and roots contain 0.002% hydrogen cyanide, while the tender shoots are a rich source of vitamin C (200 mg per 100 g) and the seeds contain 44.9% protein and 45.3% fat. The flower petals contain the O-methylated flavonoid pectolinarin, (5,7-dihydroxy-4,6-dimethoxyflavone-7-rutinoside), a cytotoxic compound known also as Neolinarin and found also in Linaria species, Kickxia elatine and the Duranta species D. plumieri.\n\n\n== In culture ==\n\nKerria japonica is mentioned frequently in the Man'yōshū, the oldest extant collection of Japanese poetry from the AD first millennium.  In addition, the Japanese call the golden yellow color (variously #FFA400, #FFBF00, #F8B500) between orange and yellow yamabuki color (山吹色 yamabuki-iro), from the name of the plant.\nQing Dynasty poet Chen Hao (陳淏) celebrated the beauty of Kerria japonica in his agricultural treatise the Flower Mirror (花鏡).\n\n\n== References ==\n\n\n== External links ==\n Media related to Kerria japonica at Wikimedia Commons\n Data related to Kerria at Wikispecies",
    expected: ["Japanese kerria","Japanese rose","bachelor's buttons","Yellow Rose of Texas","Kerria","Japanese marigold bush","miracle marigold bush","yamabuki","dìtáng"],
  },
  {
    name: 'Parthenocissus quinquefolia (indigenous it-is-called name kept; plant-is-called scaffolding reduced; R1 Latin-term etymology appositive rejected; other-taxon confusion names excluded)',
    extract: "Parthenocissus quinquefolia, commonly known as Virginia creeper, woodbine, five-leaved ivy, or five-finger, is a species of flowering vine in the grape family Vitaceae.\nThe species is native to eastern and central North America, with its range extending from south-eastern Canada and the eastern United States, west to Manitoba and Utah, and as far south as eastern Mexico and Guatemala. It has been introduced globally and is considered an invasive species to varying degrees in the European Union, the United Kingdom, China, Australia, and Cuba.\n\n\n== Names ==\nThe genus name, Parthenocissus, is a Latinisation of the Greek παρθένος (parthénos, \"virgin, maiden\") + κισσός (kissós, \"ivy\"). The specific epithet, quinquefolia, derives from the Latin quinque (\"five\") + folia (\"leaf\"), referring to the leaflets on each compound (palmate) leaf.\nThe name Virginia creeper, referring to both the plant's \"virgin\" epithet and to part of its native range in the U.S. state of Virginia, is also used for the whole genus Parthenocissus, as well as for other species within the genus.\nThis plant is also known as woodbine in North America, although the term can refer to other plant species. Other names, such as five-leaved ivy and five-finger, refer to the leaves' characteristic palmately compound structure.\nParthenocissus quinquefolia has long been familiar to indigenous peoples in the Americas. In the Mohawk language, the plant is called kontiráthens. In the Ojibwe language, it is called mnidoo-biimaakwad bebaamooded. The French, who would have encountered the plant by the seventeenth century, gave it the name vigne vierge (\"virgin vine\").\nParthenocissus quinquefolia is not closely related to the true ivy (genus Hedera), but instead to other members of the Vitaceae family, including the grapevine.\n\n\n== Description ==\n\nParthenocissus quinquefolia is a prolific deciduous climber, reaching heights of 20–30 m (70–100 ft) in the wild. It climbs smooth surfaces using small forked tendrils tipped with small strongly adhesive pads 5 mm (3⁄16 in) in size.\n\n\n=== Leaves ===\nThe leaves are palmately compound, composed of five leaflets (rarely three leaflets, particularly on younger vines, and sometimes seven) joined from a central point on the leafstalk, and range from 3 to 20 cm (1 to 8 in) (rarely to 30 cm or 12 in) across. The leaflets have a toothed margin.  Seedlings have heart-shaped cotyledon leaves. The species is often confused with P. vitacea or \"False Virginia creeper\", which has the same leaves, but does not have the adhesive pads at the end of its tendrils.\nIt is sometimes mistaken for Toxicodendron radicans (poison ivy), despite having five leaflets (poison ivy has three). While the leaves of P. quinquefolia do not produce urushiol, the sap within the leaves and stem contains raphides (needle-shaped crystals of calcium oxalate) which can puncture the skin causing irritation and blisters similar to poison ivy in sensitive people. The reactions are generally less severe than those of poison ivy.\nThe leaves sometimes turn a decorative bright red in the fall.\n\n\n=== Flowers and berries ===\nThe flowers are small and greenish, produced in inconspicuous clusters in late spring, and mature in late summer or early fall into small hard purplish-black berries 5 to 7 mm (3⁄16 to 1⁄4 in) diameter. These berries contain toxic amounts of oxalic acid and have been known to cause kidney damage and death  to humans. The berries are not toxic to birds and provide an important winter food source for many bird species.\n\n\n== Cultivation and uses ==\n\nParthenocissus quinquefolia is grown as an ornamental plant, because of its ability to rapidly cover walls and buildings, and its deep red to burgundy fall (autumn) foliage. It can easily be propagated by stem cuttings taken in spring. \t\nIt is frequently seen covering telephone poles or trees. It may kill other plants it covers by shading its support and thus limiting the supporting plants' ability to photosynthesize. With its aggressive growth, it can overburden slower-growing understory trees with its weight, damaging them. Its ability to propagate via its extensive root system makes it difficult to eradicate.\nParthenocissus quinquefolia can be used as a shading vine for buildings on masonry walls.  Because the vine, like its relative P. tricuspidata (Boston ivy), adheres to the surface by disks rather than penetrating roots, it does not harm the masonry but will keep a building cooler by shading the wall surface during the summer. As with ivy, ripping the plant from the wall will leave the adhesive disks behind. If the plant clings to fragile surfaces it can first be killed by severing the vine from the root. The adhesive pads will then eventually deteriorate and release their grip.  \nThe plant should be trimmed regularly to keep it from growing into areas where it is not wanted. If allowed to penetrate into the wall of a frame house, it will grow upward within the wall until it finds a place to emerge.\n\n\n== Invasive status ==\nInitially cultivated as an ornamental, Parthenocissus quinquefolia escaped from gardens to become naturalized and invasive around the globe. According to the Global Biodiversity Information Facility, as of 2025, the plant has become established on all continents except Antarctica.\nIn the United Kingdom, Parthenocissus quinquefolia is listed on Schedule 9 of the Wildlife and Countryside Act 1981 as an invasive non-native species. While this does not prevent it from being sold in the UK, or from being grown in gardens, the Royal Horticultural Society (RHS) encourages those who grow it to take great care with managing it and with disposing of unwanted material. The RHS also encourages gardeners to find alternative plants to grow to those listed on Schedule 9.\nParthenocissus quinquefolia is listed as an environmental weed in Australia. It is also listed as an invasive species in several countries in Europe, China, and Cuba. In 2024, the plant (along with the closely related P. inserta) was listed as an invasive alien in Switzerland, which banned its sale, gifting, renting, and import.\n\n\n== See also ==\nP. inserta or P. vitacea, thicket creeper or false Virginia creeper\nP. tricuspidata or Ampelopsis veitchii, Boston ivy or Japanese creeper\n\n\n== Gallery ==\n\n\n== References ==\n\n\n== External links ==\n\nCABI's Invasive Species Compendium at Centre for Agriculture and Bioscience International\nIn USDA Plant Database\nIn US Forest Service database\nImages at Vanderbilt University website\n\"Parthenocissus quinquefolia\". Germplasm Resources Information Network. Agricultural Research Service, United States Department of Agriculture.\n\"Parthenocissus quinquefolia\". Plants for a Future.",
    expected: ['Virginia creeper', 'woodbine', 'five-leaved ivy', 'five-finger', 'kontiráthens', 'mnidoo-biimaakwad bebaamooded', 'vigne vierge'],
  },
  {
    name: 'Areca catechu (definite-description re-statements: The areca palm is also used / where the areca palm is native)',
    extract: "Areca catechu is a species of palm native to the Philippines. It was later introduced to much of tropical South and Southeast Asia, South-central China and Taiwan, West Africa and Madagascar, some of the Pacific Islands, and the West Indies. It is widely cultivated for its seeds, which are used in along with betel leaves and slaked lime for chewing.\n\n\n== Taxonomy ==\nThe species belongs to the family Arecaceae and was first described by Carl Linnaeus in his book Species Plantarum in 1753. The genus name Areca is derived from Neo-Latin, which came from Malayalam \"aṭaykka\" (\"areca nut\") via Portuguese. The species name catechu is derived from Neo-Latin, which came from Malay \"kachu\", originating from Dravidian roots. \"Kachu\" in Tamil and Malayalam is used to refer to the resin of the tree.\n\n\n== Description ==\n\nAreca catechu is a medium-sized palm, growing straight to about 20 m (66 ft) tall. The trunk measures 10–20 cm (3.9–7.9 in) in diameter, and is wider at the base. The mature trunk is generally greyish brown and is greener towards the top. The leaves are up to 2 m (6 ft 7 in) long with short stalks measuring 15 m (49 ft). About 8 to 10 leaves are arranged like a crown. There are about 20 to 30 dark green leaflets on either side of the central shaft that are densely and pinnately arranged. The leaflets vary in size and are longest in the middle, measuring 70 cm (28 in) in length. They are the shortest at the tip, measuring 15–25 cm (5.9–9.8 in) and the leaflets at the base of the leaf measure 40–50 cm (16–20 in) in length. The individual leaflets measure 3–7 cm (1.2–2.8 in) at its widest point near the center. The leaflets may dry at the edges and droop.\nThe inflorescence consists of several branches that measure up to 25 cm (9.8 in) long and extend up to 60 cm (24 in) wide. Clusters of white flowers are borne on the yellowish white rachillae distributed on a peduncle measuring up to 20 cm (7.9 in) in length. The flowers consist of three petals and very small sepals. The female flowers have larger petals measuring 1.4 cm (0.55 in) long and 0.9 cm (0.35 in) wide compared to the male flowers whose petals measure 0.5 cm (0.20 in) in length and 0.2 cm (0.079 in) in width. The male flower consists of six stamens with each stamen consisting of a short filament and ovoid anthers measuring 4 mm (0.16 in) and 0.8 mm (0.031 in) along the axes. The gynoecium consists of a white stigma with a spherical ovary measuring 8 mm (0.31 in) in diameter.\nThe flowers mature to produce bunches of fruits, each of which measures up to 8 cm (3.1 in) in length and 6 cm (2.4 in) in width. The fruit is green earlier while turning yellow and later to red after maturation. Each berry consists of a single seed which is rounded and tapering towards one of the ends. The reddish brown seeds are hard and measure up to 2 cm (0.79 in) in diameter.\n\n\n== Distribution and habitat ==\nAreca catechu is native to the Philippines. It has since been introduced South and Southeast Asia, South-central China and Taiwan, Western Africa, some of the Pacific Islands, and in the West Indies.\n\n\n=== Cultivation ===\nIt is widely cultivated for its seed (areca nut). Though the tree grows in a variety of habitats and soils, it prefers moist, well drained soils. While it is grown in tropical areas with high annual average temperatures, they are generally planted with other trees to protect the young plants initially and the fruits from the sun later. The plants are usually sprouted directly from the seeds and are transplanted later. Other spices are often grown along with areca trees. Trees mature in about five years. The matured and ripe fruits are harvested and are dried in the sun for 40 to 45 days.\nVarious parts of the trees are affected by mites, nematodes and caterpillars. Plant diseases that may affect areca trees include Collar rot, Stem rot, and yellow leaf spot.\n\n\n== Chemical composition and effects ==\nPhenols (31.1%) including phenolic acid and flavanoids, form the main constituent of the fruit. It also contains polysaccharides (18.7%), fat (14.0%), fiber (10.8%), and alkaloids (0.5%). The fruit and seed contain flavanoids such as isorhamnetin, chrysoeriol, luteolin, quercetin, and liquiritigenin. Fatty acids found in the seeds include lauric acid, myristic acid, palmitic acid, stearic acid, oleic acid, linoleic acid, alpha-lipoic acid, and decanoic acid. Apart from these, amino acids such as phenylalanine, and arginin, and several triterpenes and steroids such as ursolic acid, sitosterol, isoarborinol, ergosterol, cylindrin, fernenol, arundoin, cycloatanol, and beta-sitostenone have been extracted from leaves and fruits.\nAreca nut contains alkaloids such as arecaidine arecoline, and guvacine, and procyanidins called arecatannins. The alkaloids, specifically arecoline, has been shown to exhibit anthelmintic and antimicrobial activity against various parasites, bacteria, fungi, and certain viruses. Arecoline stimulates muscarinic receptors and influences the nervous system, thereby affecting the behaviour and psychology of human beings. It also causes relaxation of blood vessels thereby reducing the blood pressure, stimulation of smooth-muscle contraction in the gastrointestinal tract and salivation to aid digestion, and stimulation endocrine activity. The polyphenols and flavonoids in areca nut have certain anti-inflammatory and antioxidant effects. While studies have shown that arecoline exhibits effects which inhibit certain type of cancers, it is widely considered as an addictive substance and a carcinogen, having direct link to oral cancer.\n\n\n== Uses ==\n\n\n=== Betel nut chewing ===\n\nAreca nut is used along with slaked lime and betel leaf, a leaf from a vine of the family Piperaceae. It is fourth most common psychoactive substance used globally after caffeine, nicotine, and alcohol. It is widely used in traditional medicine.\nThe practice of chewing areca nuts originated in Maritime Southeast Asia, where the areca palm is native. The oldest known evidence of areca nut chewing was found in a burial pit in the Duyong Cave site in the Philippines, which dates to around 4,630±250 BP. Its diffusion is closely tied to the Neolithic expansion of the Austronesian peoples. It was spread to the Indo-Pacific during prehistoric times, reaching Micronesia at 3,500 to 3,000 BP, Near Oceania at 3,400 to 3,000 BP; South India and Sri Lanka by 3,500 BP; Mainland Southeast Asia by 3,000 to 2,500 BP; Northern India by 1500 BP; and Madagascar by 600 BP. From India, it was also spread westwards to Persia and the Mediterranean. It was also previously present in the Lapita culture, based on archaeological remains dated from 3,600 to 2,500 BP, but it was not carried into Polynesia.\n\n\n=== Other uses ===\nThe areca palm is also used as an interior landscaping. Tannin obtained from the dried nuts are used as an adhesive, wall paint, food colour, and for dyeing clothes. The resin is also used for making oils used for coating wood. The edible fat obtained from the nuts is used in food products. The husk from the dried fruits are used for making cushions, ornaments, handicrafts, and fabrics. Dried leaves are pressed and moulded into disposable plates and bowls.\n\n\n== Gallery ==\n\n\n== See also ==\nDomesticated plants and animals of Austronesia\n\n\n== Nots ==\n\n\n== References ==\n\n\n== External links ==\n\nPlant Cultures: Betelnut botany and history Archived 2008-08-27 at the Wayback Machine\nAreca catechu List of Chemicals (Dr. Duke's)\nNames in different Languages",
    expected: ['areca palm'],
  },
  {
    name: 'Pinus rigida ("known as a pioneer species" role descriptor rejected, not a common name)',
    extract: "Pinus rigida, the pitch pine, is a small-to-medium-sized conifer in the family Pinaceae. It is a pine native to eastern North America, primarily from central Maine south to Georgia and as far west as Kentucky. It is found in environments which other species would find unsuitable for growth, such as acidic, sandy, and low-nutrient soils.\n\n\n== Description ==\nThe pitch pine is irregular in shape, but grows to 6–30 metres (20–98 ft). Branches are usually twisted, and it does a poor job at self-pruning. The needles are in fascicles (bundles) of three, about 6–13 centimetres (2+1⁄4–5 inches) in length, and are stout, with breadth over 1 millimetre (1⁄16 in), and often slightly twisted. The cones are 4–7 cm (1+1⁄2–2+3⁄4 in) long and oval, with prickles on the scales. Trunks are usually straight with a slight curve, covered in large, thick, irregular plates of bark. Pitch pine has a high regenerative ability; if the main trunk is cut or damaged by fire, it can re-sprout using epicormic shoots. This is one of its many adaptations to fire, which also include a thick bark to protect the sensitive cambium layer from heat. Burnt pitch pines often form stunted, twisted trees with multiple trunks as a result of the resprouting. This characteristic makes it a popular species for bonsai.\nPitch pine is rapid-growing when young, gaining around 30 cm (12 in) height per year under optimal conditions, until growth slows at 50–60 years. By 90 years of age, the amount of annual height gain is minimal. Open-growth trees begin bearing cones in as little as three years, with shade-inhabiting pines taking a few years longer. The cones take two years to mature. Seed dispersal occurs over the fall and winter, and trees cannot self-pollinate. The lifespan of a pitch pine is about 200 years or longer; the maximum recorded age is 398 years (as of January 2026).\n\n\n== Taxonomy ==\nIt was given its scientific name, Pinus rigida, by the British botanist Philip Miller. It belongs to the family Pinaceae and the subgenus Pinus, along with other hard pines.\n\n\n== Distribution and habitat ==\nPitch pine is found mainly in the southern areas of the northeastern United States, from coastal Maine and Ohio to Kentucky and northern Georgia. A few stands occur in southern Quebec and Ontario, mostly in two pockets along the St. Lawrence River. It is known as a pioneer species and is often the first tree to vegetate a site after it has been cleared away. It is a climax vegetation type in extreme conditions, but in most cases it is replaced by oaks and other hardwoods. This pine occupies a variety of habitats, from dry, acidic sandy uplands to swampy lowlands, and can survive in very poor conditions. It is the primary tree of the Atlantic coastal pine barrens ecoregion.\n\n\n== Hybrids ==\nThis species occasionally hybridizes with other pine species, such as loblolly pine (Pinus taeda), shortleaf pine (Pinus echinata), and pond pine (Pinus serotina); the last is treated as a subspecies of pitch pine by some botanists.\nThe pitlolly pine (Pinus × rigitaeda) is a natural hybrid with the loblolly pine which combines the tall size of the loblolly pine and the cold-hardiness of the pitch pine. This hybrid was used as substitute of loblolly pine and has been extensively planted in South Korea.\n\n\n== Ecology ==\nPitch pines provide habitat and food for many wildlife species. They are used for cover and nesting by birds such as the pine warbler, wild turkey, red-cockaded woodpecker, great-crested flycatcher, blue jay, black-capped chickadee, black-and-white warbler, Nashville warbler, and chestnut-sided warbler. Deer consume seedlings and new sprouts, and small mammals and birds eat the seeds.\n\n\n== Uses ==\nBecause it frequently grows multiple or crooked trunks, pitch pine is not a major timber tree, nor is it as fast-growing as other eastern American pines. However, it grows well on unfavorable sites. In the past, it was a major source of pitch and timber for ship building, mine timbers, and railroad ties because the wood's high resin content preserves it from decay. As such, it has also been used for elaborate wood constructions, e. g. radio towers.\nPitch pine is currently used mainly for rough construction, pulp, crating, and fuel. However, due to its uneven growth, quantities of high quality can be difficult to obtain, and long lengths of pitch pine can be very costly.\nArchaeology indicates that the Iroquois, Shinnecock, and Cherokee all utilized pitch pine. The Iroquois used the pitch to treat rheumatism, burns, cuts, and boils. Pitch also worked as a laxative. A pitch pine poultice was used by both the Iroquois and the Shinnecock to open boils and to treat abscesses. The Cherokee used pitch pine wood in canoe construction and for decorative carvings.\n\n\n== Gallery ==\n\n\n== References ==",
    expected: ['pitch pine'],
  },
  {
    name: 'Abelmoschus esculentus / Okra (pronunciation-paren lead name; "known in <region> as"; "referred to as" clause terminator; scientific-name lit. gloss rejected)',
    extract: "Okra (US: , UK: ), Abelmoschus esculentus, known in some English-speaking countries as lady's fingers, is a flowering plant in the mallow family native to West Africa. Cultivated in tropical, subtropical, and warm temperate regions around the world for its edible green (red in some cultivars) seed pods, okra is used in the cuisines of many countries.\n\n\n== Description ==\nAbelmoschus esculentus is a perennial, often cultivated as an annual in temperate climates, often growing to around 2 metres (6 ft 7 in) tall. As a member of the Malvaceae, it is related to such species as cotton, cocoa, and hibiscus. The leaves are 10–20 centimetres (4–8 in) long and broad, palmately lobed with 5–7 lobes. The flowers are 4–8 cm (1+5⁄8–3+1⁄8 in) in diameter, with five white to yellow petals, often with a red or purple spot at the base. The pollen grains are spherical and approximately 188 microns in diameter. The fruit is a capsule up to 18 cm (7 in) long with pentagonal cross-section, containing numerous seeds.\n\n\n== Taxonomy ==\nAbelmoschus esculentus was first described as Hibiscus esculentus by the Swedish botanist Carl Linnaeus in 1753. Linnaeus based his diagnosis on a specimen collected in India. The German botanist Conrad Moench placed the species in genus Abelmoschus in 1794.\n\n\n=== Etymology ===\nThe word okra derives from a West African language, probably Igbo: ọ́kwụ̀rụ̀, appearing first in English in 1679 in the Colony of Virginia.\nThe scientific name can be broken down and translated: Abelmoschus is Neo-Latin from the Arabic (Arabic: أبو المسك, romanized: abu l-misk, lit. 'father of musk'), which was likely derived from the plant's seeds displaying a sweet, musky aroma when crushed; esculentus is Latin for 'edible' or 'being fit for human consumption'.\n\n\n== Origin and distribution ==\nOkra is an allopolyploid of uncertain parentage. However, proposed parents include Abelmoschus ficulneus, A. tuberculatus and a reported diploid form of okra. Truly wild (as opposed to naturalised) populations are not known with certainty, and the West African variety has been described as a cultigen.\nOkra originated in East Africa in Ethiopia, Eritrea and eastern Sudan. From Arabia, the plant spread around the shores of the Mediterranean Sea and eastward. Okra was introduced to Europe by the Umayyad conquest of Hispania. One of the earliest accounts is by Abu al-Abbas al-Nabati, who visited Ayyubid Egypt in 1216 and described the plant under cultivation by the locals who ate the tender young pods with meal.\nThe plant was introduced to the Americas by ships plying the Atlantic slave trade by 1658, when its presence was recorded in Brazil. It was further documented in Suriname in 1686. Okra may have been introduced to southeastern North America from Africa in the early 18th century. By 1748 it was being grown as far north as Philadelphia. Thomas Jefferson noted it was well established in Virginia by 1781. It was commonplace throughout the Southern United States by 1800, and the first mention of different cultivars was in 1806.\n\n\n== Cultivation ==\nAbelmoschus esculentus is cultivated throughout the tropical and warm temperate regions of the world for its fibrous fruits or pods containing round, white seeds. It is among the most heat- and drought-tolerant vegetable species in the world and will tolerate soils with heavy clay and intermittent moisture, but frost can damage the pods. In cultivation, the seeds are soaked overnight prior to planting to a depth of 1–2 cm (3⁄8–13⁄16 in). It prefers a soil temperature of at least 20 °C (68 °F) for germination, which occurs between six days (soaked seeds) and three weeks. As a tropical plant, it also requires a lot of sunlight, and it should also be cultivated in soil that has a pH between 5.8 and 7, ideally on the acidic side. Seedlings require ample water. The seed pods rapidly become fibrous and woody and, to be edible as a vegetable, must be harvested when immature, usually within a week of pollination. The first harvest will typically be ready about 2 months after planting, and the pods will be approximately 2–3 inches (51–76 mm) long.\nThe most common disease afflicting the okra plant is verticillium wilt, often causing a yellowing and wilting of the leaves. Other diseases include powdery mildew in dry tropical regions, leaf spots, yellow mosaic and root-knot nematodes. Resistance to yellow mosaic virus in A. esculentus was transferred through a cross with Abelmoschus manihot and resulted in a new variety called Parbhani kranti.\n\nIn 2023, world production of okra was 11.5 million tonnes, led by India with 62% of the total, and Nigeria and Mali as secondary producers. In the U.S. much of the supply is grown in Florida, especially around Dade in southern Florida. Okra is grown throughout the state to some degree, so okra is available ten months of the year. Yields range from less than 18,000 pounds per acre (20,000 kg/ha) to over 30,000 pounds per acre (34,000 kg/ha). Wholesale prices can go as high as $18/bushel which is $0.60 per pound ($1.3/kg). The Regional IPM Centers provide integrated pest management plans for use in the state.\n\n\n== Uses ==\n\n\n=== Culinary ===\nOkra is one of three thickeners that may be used in gumbo soup from Louisiana. Fried okra is a dish from the Cuisine of the Southern United States. In Cuba and Puerto Rico, the vegetable is referred to as quimbombó, and is used in dishes such as quimbombó guisado (stewed okra), a dish similar to gumbo. It is also used in traditional dishes in the Dominican Republic, where it is called molondrón. In Brazil, it is an important component of several regional dishes, such as caruru, made with shrimp, in the Northeastern region, and frango com quiabo (chicken with okra) and carne refogada com quiabo (stewed meat with okra) in Minas Gerais.\nIn South Asia, the pods are used in many spicy vegetable preparations as well as cooked with beef, mutton, lamb and chicken.\n\n\n==== Pods ====\n\nThe pods of the plant are mucilaginous, resulting in the characteristic \"goo\" or slime when the seed pods are cooked; the mucilage contains soluble fiber. One possible way to de-slime okra is to cook it with an acidic food, such as tomatoes, to minimize the mucilage. Pods are cooked, pickled, eaten raw, or included in salads. Okra may be used in developing countries to mitigate malnutrition and alleviate food insecurity.\n\n\n==== Leaves and seeds ====\nYoung okra leaves may be cooked similarly to the greens of beets or dandelions, or used in salads. Okra seeds may be roasted and ground to form a caffeine-free substitute for coffee. When importation of coffee was disrupted by the American Civil War in 1861, the Austin State Gazette said, \"An acre of okra will produce seed enough to furnish a plantation with coffee in every way equal to that imported from Rio.\"\nGreenish-yellow edible okra oil is pressed from okra seeds; it has a pleasant taste and odor, and is high in unsaturated fats such as oleic acid and linoleic acid. The oil content of some varieties of the seed is about 40%. At 794 kilograms per hectare (708 lb/acre), the yield was exceeded only by that of sunflower oil in one trial.\n\n\n=== Nutrition ===\nRaw okra is 90% water, 7% carbohydrates, 2% protein, and has negligible fat (table). In a reference amount of 100 g (3.5 oz), raw okra supplies 33 calories, and is a rich source (20% or more of the Daily Value, DV) of vitamin C and vitamin K (table). It has moderate content (10–19% DV) of thiamine, folate, magnesium, and potassium (table).\n\n\n=== Folk medicine ===\nAn infusion of the immature pods or leaves may be used with intent as folk medicine to treat various illnesses.\n\n\n=== Industrial ===\nBast fibre from the stem of the plant has industrial uses such as the reinforcement of polymer composites. The mucilage produced by the okra plant can be used for the removal of turbidity from wastewater by virtue of its flocculant properties. Having composition similar to a thick polysaccharide film, okra mucilage is under development as a biodegradable food packaging, as of 2018. A 2009 study found okra oil suitable for use as a biofuel. A 2025 study suggests that okra polymers, along with fenugreek, may be successful as treatments for removing microplastics from water.\n\n\n== Gallery ==\n\n\n== References ==\n\n\n== Bibliography ==\nLinnaeus C (1753). Species Plantarum: exhibentes plantas rite cognitas, ad genera relatas, cum differentiis specificis, nominibus trivialibus, synonymis selectis, locis natalibus, secundum systema sexuale digestas (1st ed.). Stockholm: Impensis Laurentii Salvii. Retrieved 1 September 2026.\n\n\n== External links ==\n\nSwamy K (March 2023). \"Origin, distribution, taxonomy, botanical description, cytogenetics, genetic diversity and breeding of okra (Abelmoschus esculentus (L.) Moench.)\" (PDF). International Journal of Development Research. 13 (3): 62026–62046. Retrieved 29 September 2026.\n\"Okra Nutrition: Improve Heart Health, Eyesight & Cholesterol Levels\". Dr. Axe. 2025. Retrieved 29 September 2026.\nAbelmoschus esculentus in West African plants – A Photo Guide.",
    expected: ['Okra', "lady's fingers", 'quimbombó', 'molondrón'],
  },
  {
    name: 'Acer saccharum (mid-list "particularly in reference to" aside rejected; other-taxon names in the similar-species sentence dropped, hard maple and the "subspecies of northern sugar maple" back-reference kept)',
    extract: 'Acer saccharum, the sugar maple, is a species of flowering plant in the soapberry and lychee family, Sapindaceae. It may also be called rock maple, sugar tree, sweet maple, or, particularly in reference to the wood, hard maple. The western sugar maple (Acer grandidentatum) and southern sugar maple (Acer floridanum) are also treated as a varieties or subspecies of northern sugar maple by some botanists.',
    expected: ['sugar maple', 'rock maple', 'sugar tree', 'sweet maple', 'hard maple', 'northern sugar maple'],
  },
  {
    name: 'Atropa bella-donna (varietal name rejected; related-species names and the "have occasionally" tail dropped)',
    extract: 'Atropa bella-donna, commonly known as deadly nightshade or belladonna, is a toxic perennial herbaceous plant in the nightshade family Solanaceae. There is a rare variant featuring pale-yellow flowers with pale yellow fruit called Atropa bella-donna var. lutea. Atropa bella-donna and related plants, such as Datura stramonium (commonly known as thornapple or jimson weed), have occasionally been used as recreational drugs because of the vivid hallucinations and delirium they produce.',
    expected: ['deadly nightshade', 'belladonna'],
  },
  {
    name: 'Malpighiaceae (member-species names and brew name rejected; family has no common-name aliases here)',
    extract: 'Malpighiaceae is a family of flowering plants in the order Malpighiales. One useful species in the family is Malpighia emarginata, often called acerola. Another member of the family, caapi or yagé (Banisteriopsis caapi), is used in the entheogenic brew known as ayahuasca.',
    expected: [],
  },
  {
    name: 'Oenothera villosa (other-species binomial and bare rank word dropped; "called" chemical compound dropped)',
    extract: 'Oenothera villosa, the hairy evening primrose, is a species of flowering plant in the family Onagraceae. A thing to state is that some of my sources come from a species called Oenothera biennis which is in the same family and order, this is a subspecies of this plant with a few differences such as the hair (trichomes) on the stems. The plant has a chemical compound omega fatty-acid called Gamma Linolenic Acid (GLA) that is found in the oil called Evening Primrose Oil (EPO).',
    expected: ['hairy evening primrose'],
  },
  {
    name: 'Pistia stratiotes (derived-product "salt substitute" name rejected)',
    extract: 'This salt substitute, also called zakankau, was of high importance, especially when imported salt was unavailable.',
    expected: [],
  },
  {
    name: 'Pennisetum alopecuroides ("hence the common name \\"fountain grass\\"" captured)',
    extract: 'Cenchrus alopecuroides, previously Pennisetum alopecuroides, commonly known as the Chinese pennisetum, Chinese fountaingrass, dwarf fountain grass, foxtail fountain grass, or swamp foxtail grass, is a species of perennial grass native to Asia and Australia. Showy, silvery to pinkish-white, bristly, bottle brush-like flower spikes arch outward from the clump in late summer like water spraying from a fountain (hence the common name "fountain grass").',
    expected: ['Chinese pennisetum', 'Chinese fountaingrass', 'dwarf fountain grass', 'foxtail fountain grass', 'swamp foxtail grass', 'fountain grass'],
  },
  {
    name: 'Saccharum officinarum ("The Hawaiian word for this species is kō" captured)',
    extract: 'Saccharum officinarum is a large, strong-growing species of grass in the sugarcane genus. The Hawaiian word for this species is kō.',
    expected: ['kō'],
  },
  {
    name: 'Rhus trilobata (R72 descriptive provenance gloss rejected; "the bush is called ece" captured)',
    extract: 'Rhus trilobata is a North American shrub in the sumac genus (Rhus) with the common names skunkbush sumac, sourberry, skunkbush, and three-leaf sumac. According to Marvin Johnson Jr, a Mono native from Cold Springs Rancheria (a federally recognized tribe from Tollhouse, California), the fruit will last all year long. The Uncompahgre Ute name for the berries is mah wup, and the bush is called ece.',
    expected: ['skunkbush sumac', 'sourberry', 'skunkbush', 'three-leaf sumac', 'ece'],
  },
  {
    name: 'Juglans nigra (R1 appositive subject cannot contain a finite verb: no "releasing chemicals" / "give the tree" captures; shorter head forms used independently in the article are added)',
    extract: 'Juglans nigra, the eastern American black walnut, is a species of deciduous tree in the walnut family, Juglandaceae, native to central and eastern North America, growing mostly in riparian zones. Black walnut is allelopathic, releasing chemicals from its roots and other tissues that may harm other organisms and give the tree a competitive advantage, but there is no scientific consensus that this is a primary competitive factor. Where the range of the eastern black walnut overlaps that of the Texas black walnut (J. microcarpa), the two species sometimes interbreed.',
    expected: ['eastern American black walnut', 'black walnut', 'eastern black walnut'],
  },
  {
    name: 'Fuchsia (R68 taxonomic-anagram name and R10 person alias rejected; lowercase genus vernacular from "The fuchsias are" added)',
    extract: 'Fuchsia (FEW-shə) is a genus of flowering plants that consists mostly of shrubs or small trees. The fuchsias are most closely related to the northern hemisphere genus Circaea, the two lineages having diverged around 41 million years ago. Along with Otto Brunfels (1489–1534) and Hieronymus Bock (1498–1554), also called Hieronymus Tragus, he is today considered one of the three fathers of botany. === Section Schufia === The name Schufia is a taxonomic anagram derived from Fuchsia.',
    expected: ['fuchsia'],
  },
  {
    name: 'Agrostis (member-species anaphoric naming dropped: "Historically, it was often called" refers to Agrostis stolonifera)',
    extract: 'Agrostis (bent, bentgrass) is a large and very nearly cosmopolitan genus of plants in the grass family, found in nearly all the countries in the world.\n\n=== Creeping bent ===\nAgrostis stolonifera is the most commonly used species of Agrostis. Historically, it was often called Orcheston long grass, after a village on Salisbury Plain, England. It is cultivated almost exclusively on golf courses, especially on putting greens.',
    expected: ['bent', 'bentgrass'],
  },
  {
    name: 'Origanum vulgare (quoted culinary nickname "pizza herb" captured)',
    extract: 'Oregano (US: , UK: ; Origanum vulgare), sometimes called wild marjoram, is a species of flowering plant in the mint family, Lamiaceae. It became popular in the U.S. after soldiers returning from World War II brought back a taste for the "pizza herb", which had probably been eaten in Southern Italy for centuries.',
    expected: ['Oregano', 'wild marjoram', 'pizza herb'],
  },
  {
    name: 'Acer saccharum ("subspecies of <common name>" back-reference captured; names defined by another binomial rejected)',
    extract: 'Acer saccharum, the sugar maple, is a species of flowering plant in the soapberry and lychee family, Sapindaceae. The western sugar maple (Acer grandidentatum) and southern sugar maple (Acer floridanum) are also treated as a varieties or subspecies of northern sugar maple by some botanists.',
    expected: ['sugar maple', 'northern sugar maple'],
  },
  {
    name: "Berberis fremontii (etymology paren after a person's middle initial: initial \"C.\" must not split the sentence; trailing \"(after John C. Frémont)\" stripped)",
    extract: `Berberis fremontii is a species of barberry known by the common name Frémont's mahonia (after John C. Frémont).


== Description ==
Berberis fremontii is an erect evergreen shrub growing up to 4.5 meters tall. The leaves are several centimeters long and are made up of several holly-leaf-shaped leaflets, each most often 1–2.6 centimeters long and edged with spiny teeth. The leaves are purplish when new, green when mature, and greenish blue when aged.
The abundant inflorescences each bear 8 to 12 bright yellow flowers, blooming in the spring. Each flower is made up of nine sepals and six petals all arranged in whorls of three. The fruit is a berry up to 1.5 centimeters wide, ranging in color from yellowish to purple to nearly black.


== Taxonomy ==
Berberis fremontii was scientifically described and named by John Torrey. For many years it has been part of the controversy on if parts of the Berberis genus should be classified as Mahonia. Friedrich Karl Georg Fedde classified it as Mahonia fremontii in 1901. However, as of 2023 Plants of the World Online (POWO) classifies it as part of Berberis.


=== Names ===
The plant was named in honor of John C. Frémont.


== Distribution and habitat ==
Berberis fremontii is native to mountainous regions of the US states of Arizona, Nevada, California, Colorado, New Mexico and Utah. It grows in desert grassland and pinyon-juniper woodland.


== Uses ==
The Zuni people use the crushed berries as a purple coloring for the skin and for objects employed in ceremonies.


== References ==


== External links ==

Calflora Database: Berberis fremontii (Fremont barberry)—formerly Mahonia fremontii.
Jepson Manual eFlora (TJM2) treatment Berberis fremontii  (Fremont barberry)—formerly Mahonia fremontii.
USDA Plants Profile for Mahonia fremontii (Fremont barberry)
Colorado Wildflowers Mahonia Fact Sheet
U.C. Photos gallery of Berberis fremontii`,
    expected: ["Frémont's mahonia"],
  },
  {
    name: 'Aegle marmelos ("a.k.a." alias parenthetical splits, Sanskrit-script gloss, drink + ritual rejection)',
    extract: `Aegle marmelos, commonly known as bael (a.k.a. bel, beli, or bhel), also Bengal quince, golden apple, Japanese bitter orange, stone apple or wood apple, is a species of tree native to the Indian subcontinent and Southeast Asia. It is present in India, Pakistan, Bangladesh, Sri Lanka, and Nepal as a naturalized species. The tree is considered to be sacred by Hindus and Buddhists. Bael is the only member of the monotypic genus Aegle.


== Common names ==
The fruit has various common names, such as bael fruit, Indian bael, golden apple, elephant apple, Indian quince, and stone apple.


== Description ==
Aegle marmelos is a deciduous shrub or small to medium-sized tree, up to 13 metres (43 feet) tall with slender drooping branches and rather open, irregular crown.


== Uses ==


=== Culinary ===
Rich in vitamin C, the fruits can be eaten either fresh from trees or after being dried and produced into candy, toffee, pulp powder or nectar. If fresh, the juice is strained and sweetened to make a drink similar to lemonade. The juice can be made into sharbat, also called bela pana.


== In culture ==

Bael is considered to be one of the sacred trees of Hindus, (known in Sanskrit as बिल्व bilva), and thus they are used in Hindu rites. Earliest evidence of the religious importance of bael appears in the Sri Sukta of the Rigveda, which reveres this plant as the residence of goddess Lakshmi, the deity of wealth and prosperity. Bael trees are also considered an incarnation of the goddess Sati. Bael trees can be usually seen near Hindu temples and home gardens. It is believed that Shiva is fond of bael trees, to a point of having earned the epithet बिल्वदण्ड Bilvadaṇḍa or "bel-staffed". Its leaves and fruit still play a main role in his worship, because the leaf's trifoliate shape is seen to symbolise his trident. Another belief is that the trifoliate shape of Bael leaf is symbolic representation of three eyes of Lord Shiva.
In the traditional practice of the Hindu and Buddhist religions by people of the Newar culture of Nepal, the bael tree is part of a fertility ritual for girls known as the Bel Bibaaha. Girls are "married" to the bael fruit; as long as the fruit is kept safe and never cracks, the girl can never become widowed, even if her human husband dies. This is a ritual that guarantees the high status of widows in the Newar community compared to other women in Nepal.`,
    expected: [
      'bael', 'bel', 'beli', 'bhel',
      'Bengal quince', 'golden apple', 'Japanese bitter orange',
      'stone apple', 'wood apple',
      'bael fruit', 'Indian bael', 'elephant apple', 'Indian quince',
      'bilva',
    ],
  },
  {
    name: 'Pinus echinata (common-name-first "X or <binomial>" lead captured; quoted shared-head list "old field", "spruce", "rosemary", "yellow", "two-leaf" and "heart" pine expanded; bark-feature gloss "pitch patches" rejected)',
    extract: "The shortleaf pine or Pinus echinata is a species of coniferous tree in the family Pinaceae, a pine endemic to the United States. The shortleaf pine is sometimes referred to as the \"old field\", \"spruce\", \"rosemary\", \"yellow\", \"two-leaf\" and \"heart\" pine. The common name \"shortleaf pine\" may refer to other species like loblolly pine (Pinus taeda), based on a custom in the Southeastern United States to only refer to pines as either \"long-leaf\" or \"short-leaf\". However, P. echinata can be distinguished from other pines by examining its short leaves and small cones.\n\n\n== Description ==\nThe tree is variable in form, sometimes straight, sometimes crooked, with an irregular crown. The tree reaches heights of 80–100 feet (24–30 m). In areas that have optimal growing conditions, the height reached is between 100–120 feet (30–37 m). The trunk diameter ranges between 1.5–3 feet (0.46–0.91 m) and averages between 2–3 feet (0.61–0.91 m).\nThe leaves are needle-like, in fascicles (bundles) of two and three mixed together, and from 7–11 centimetres (2+3⁄4–4+1⁄4 inches) long. The cones are 4–7 cm (1+1⁄2–2+3⁄4 in) long, with thin scales with a transverse keel and a short prickle.  They open at maturity but are persistent. Shortleaf pine seedlings develop a persistent J-shaped crook near the ground surface. Axillary and other buds form near the crook and initiate growth if the upper stem is killed by fire or is severed.\nThe bark has resin pockets (sometimes called pitch patches), which form small depressions, less than 1 millimetre (1⁄32 in) in diameter. This feature can be used to distinguish P. echinata from all other Pinus species within its native range. For example, the bark of a loblolly tree is slightly darker, thicker, and more furrowed and rigged in comparison to the shortleaf pine at the beginning of its lifespan, but when it starts maturing these differences fade; however, the resin pockets are still visible on shortleaf pine and can be used for identification.\nThe crown is a pyramidal head that contains several small branches. It does not change much throughout the tree's lifetime.\nThe tree has very strong roots, and thus it is able to withstand high winds; additionally, the tree can survive in very dry conditions. The roots are able to reach great depths to search for water. It is believed the roots are this long due to the wide range of the species that consequently experiences varying climate.\nShortleaf pine can be found in a variety of soils including, stiff clay, gravel, and sand. Although the species is not soil-specific, they do not thrive in wet or very poorly drained conditions.\n\n\n== Taxonomy ==\nThe shortleaf pine is in the Pinus subgenus. The epithet of echinata means \"spiny\" and refers to \"hedgehog\", from echinus. It naturally hybridizes with Pinus taeda; the hybrid typically has a closer resemblance to P. echinata. It was named by Phillip Miller, and the date of publication was April 16, 1768.\n\n\n== Distribution and habitat ==\nShortleaf pine has the largest range of the southern US yellow pines. It is found from southernmost New York, south to northern Florida, west to eastern Texas and Oklahoma. This pine occupies a variety of habitats from rocky uplands to wet flood plains.\nSince the shortleaf pine has such a large range, it can use many different soils. Most shortleaf pines grow in soils that have low organic matter in subsurface horizons and are relatively moist. The shortleaf pine grows in altitudes of up to 3,000 feet in the Southern Appalachians.\nThere are 85 different forest types that the shortleaf pine is a component, spanning 22 states in the U.S. Generally speaking, the volume of shortleaf pines has decreased over time across the U.S.\n\n\n== Ecology ==\nThe shortleaf pine occurs in various habitats such as hardwood forests and open woodlands. The soils, geology, hydrology, and interaction with fire all influence the community structure of the species. It is able to grow in several different hydrological gradients, including sand hills, sandstone hills, and slopes. It occurs in rolling uplands and mesic lowlands. It also occurs in several different forest types; these forest types depend on the classification scheme. According to the Society of American Foresters, the shortleaf pine is found in eighteen different forest cover types and sixty NatureServe plant communities.\nFire plays a key role in shortleaf pines ecology, fire influences their maintenance, structure, composition, regeneration, and establishment. Fire reduces competition with different tree species which increases shortleaf pine survival, and it also prepares the soil for regeneration. Shortleaf pine typically respond well to prescribed fire. With frequent fire, the species can occur in savanna environments, with a very diverse understory and prime habitat for the red-cockaded woodpecker.\nThe tree frequently hybridizes naturally with loblolly pine and pitch pine where their ranges intersect. Hybridization with loblolly pine has become increasingly frequent in recent decades and results in hybrids with lower fire tolerance.\n\n\n== Uses ==\nShortleaf pine is a source of wood pulp, plywood veneer, and lumber for a variety of uses. The shortleaf pine is one of the southern US \"southern yellow pines\"; it is also occasionally called southern yellow pine or the shortstraw pine. The wood from the shortleaf pine is used commercially for creating flooring and beams. In the past, it was used in building ship masts, and during the Revolutionary War and into the 1800s, it was a major timber source for homes.  The shortleaf pine is famous for lightwood, also known as fat wood: a resinous wood that is well known for lighting fires. A strong fire with this wood only requires a kitchen match.\nThe turpentine that is found in the resin of the tree can be used for treatment of the kidney and bladder. It can be used for treating rheumatic infections as a rub or steam bath; it can also be used internally. It has proven useful for treating respiratory illnesses, such as influenza, coughs, colds, and TB. It can also be used dermally for burns, sores, wounds, and boils.\n\n\n== Conservation ==\nThere has been a 53% decline of the shortleaf pine since 1980 due to a lack of disturbance required for regeneration of the species, and impacts of farming and extensive logging. Fire exclusion, land conversion, and land development have negative impacts on shortleaf pine.\nThe Shortleaf Pine Initiative (SPI) was launched in the spring of 2013 to help combat this issue. SPI is composed of state and federal agencies, as well as public and private organizations. There was a range-wide conservation plan released in June 2016 that aimed to increase coordination with shortleaf proponents and maximize current conservation strategies to optimize restoration strategies. This plan has a primary focus on restoring woodlands that were either dominated or co-dominated by shortleaf pines in the past. It is intended to be utilized by natural resource managers, wildlife and conservation biologists, and foresters, as well as policymakers and landowners.\nAccording to NatureServe, the Pinus echinata conservation status is \"critically imperiled\" in New York, Pennsylvania, and Illinois. Conversely, it is \"secure\" in North Carolina and Virginia.\n\n\n== Genetics ==\nThe shortleaf pine is a diploid organism that has twelve pairs of chromosomes. The genome of the shortleaf is comparatively similar to that of other pine species. The C value of the shortleaf pine, or the amount of DNA of a species chromosome, is 21.73 pg when measured utilizing laser flow cytometry.\nThe genome of the shortleaf pine is not sequenced; however, loblolly pine genomic information can be used in comparative genetic studies regarding the shortleaf pine.\nThe United States Department of Agriculture (USDA) launched a genetic improvement program in the 1960s that aimed to increase the genetic diversity of the species, which is crucial for effective restoration of the species, by breeding trees and conducting progeny tests. This program posed inadvertent effects, as it opened the opportunity of crossbreeding with the loblolly pine. Fast growth is a desirable trait among trees, and this is usually a characteristic of hybrid trees; in turn, breeders are inclined to select these traits. Shortleaf pine orchards are also often adjacent to loblolly pine orchards, which could cause hybrid breeding to occur as well.\n\n\n== References ==\n\n\n== External links ==\n Media related to Pinus echinata at Wikimedia Commons\nGymnosperm Database: Pinus echinata",
    expected: ['shortleaf pine', 'old field pine', 'spruce pine', 'rosemary pine', 'yellow pine', 'two-leaf pine', 'heart pine', 'southern yellow pine', 'shortstraw pine'],
  },
  {
    name: 'Vaccinium vitis-idaea ("known colloquially as" list; "locally known as X or Y" enumeration)',
    extract: 'Vaccinium vitis-idaea is a small evergreen shrub in the heath family, Ericaceae. It is known colloquially as the lingonberry, partridgeberry, foxberry, mountain cranberry, or cowberry. It is native to the boreal forest and Arctic tundra throughout the Northern Hemisphere.\nThe edible berries are commercially cultivated in the United States and the Netherlands. They are also picked in the wild and used in various cuisines.\n\n\n== Etymology ==\nVaccinium vitis-idaea is most commonly known in English as \'lingonberry\' or \'cowberry\'. The name \'lingonberry\' originates from the Swedish name lingon ([ˈlɪŋɔn] ) for the species deriving from Old Norse lyngr, a cognate (thus also a doublet) to \'ling\'.\n\n\n== Uses ==\nThe berries are also popular as a wild picked fruit or fruit crop in Newfoundland and Labrador, where they are locally known as partridgeberries or redberries.',
    expected: ['lingonberry', 'partridgeberry', 'foxberry', 'mountain cranberry', 'cowberry', 'lingon', 'partridgeberries', 'redberries'],
  },
  {
    name: 'Canna indica (binomial-lead regional gloss; "name in place" parenthetical; pest and seed-part captures rejected)',
    extract: 'Canna indica, commonly known as Indian shot, African arrowroot, edible canna, purple arrowroot, Sierra Leone arrowroot, is a plant species in the family Cannaceae. It is native to the Americas and naturalized elsewhere. The edible rhizomes are a source of starch.\n\n\n=== Seeds ===\nThe seeds are small, globular, black pellets, hard and dense enough to sink in water. They resemble shotgun pellets giving rise to the plant\'s common name of Indian shot. They are hard enough to shoot through wood and still survive and later germinate.\n\n\n== Cultivation ==\nCanna indica (achira) has been cultivated by indigenous peoples of the Americas in tropical America for thousands of years. The place of the first domestication may have been the northern Andes, as may be true of other similar root crops such as Calathea allouia and M. arundinacea.\n\n\n=== Pests ===\nThe canna leaf roller butterfly (Calpodes ethlius) has been seen on Canna plants in the US. It is a caterpillar known as the worst pest for this plant and primarily found in the Southern United States. This pest causes damages by laying its eggs in the bud of developing stalks.\n\n\n==== History ====\nIt (achira in Hispanic America, cana-da-índia in Brazil) has been a minor food crop cultivated by indigenous peoples of the Americas for thousands of years. In modern times, achira is rarely grown for food, although in the 1960s it was still an important crop in Paruro Province on the upper Apurimac River near Cusco.\n\n\n=== Other uses ===\nThe seeds are widely used for jewellery, being pierced in some areas and used as pearls. They are also used as a filling of rattles, such as the kayamb, a musical instrument from Réunion, as well as the hosho, a gourd rattle from Zimbabwe, where the seeds are known as hota seeds.\n',
    expected: ['Indian shot', 'African arrowroot', 'edible canna', 'purple arrowroot', 'Sierra Leone arrowroot', 'achira', 'cana-da-índia'],
  },
  {
    name: 'Acanthaceae (family-rank paren gloss)',
    extract: "Acanthaceae () is a family (the acanthus family) of dicotyledonous flowering plants containing almost 250 genera and about 2500 species. Most are tropical herbs, shrubs, or twining vines; some are epiphytes. Only a few species are distributed in temperate regions. The four main centres of distribution are Indonesia and Malaysia, Africa, Brazil, and Central America. Representatives of the family can be found in nearly every habitat, including dense or open forests, scrublands, wet fields and valleys, sea coast and marine areas, swamps, and mangrove forests.\n\n\n== Description ==\nPlants in this family have simple, opposite, decussated leaves with entire (or sometimes toothed, lobed, or spiny) margins, and without stipules. The leaves may contain cystoliths, calcium carbonate concretions, seen as streaks on the surface.\nThe flowers are perfect, zygomorphic to nearly actinomorphic, and arranged in an inflorescence that is either a spike, raceme, or cyme. Typically, a colorful bract subtends each flower; in some species, the bract is large and showy. The calyx usually has four or five lobes; the corolla tubular, two-lipped or five-lobed; stamens number either two or four, arranged in pairs and inserted on the corolla, and the ovary is superior and bicarpellated, with axile placentation.\nThe fruit is a two-celled capsule, dehiscing somewhat explosively. In most species, the seeds are attached to a small, hooked stalk (a modified funiculus called a jaculator or a retinaculum) that ejects them from the capsule. This trait is shared by all members of the clade Acanthoideae. A 1995 study of seed expulsion in Acanthaceae used high speed video pictures to show that retinacula propel seeds away from the parent plant when the fruits dehisce, thereby helping the plant gain maximum seed dispersal range.\nA species well known to temperate gardeners is bear's breeches (Acanthus mollis), a herbaceous perennial plant with big leaves and flower spikes up to 2 m tall. Tropical genera familiar to gardeners include Thunbergia and Justicia.\nAvicennia, a genus of mangrove trees, usually placed in Verbenaceae or in its own family, Avicenniaceae, is included in Acanthaceae by the Angiosperm Phylogeny Group on the basis of molecular phylogenetic studies that show it to be associated with this family.\n\n\n== Medicinal uses ==\nTraditionally the most important part use in Acanthaceae is the leaves and they are used externally for wounds.\nSome research has indicated that Acanthaceae possess antifungal, cytotoxic, anti-inflammatory, anti-pyretic, antioxidant, insecticidal, hepatoprotective, immunomodulatory, anti-platelet aggregation and anti-viral potential.\nFor instance, Acanthus ilicifolius, whose chemical composition has been heavily researched, is widely used in ethnopharmaceutical applications, including in Indian and Chinese traditional medicine. Various parts of Acanthus ilicifolius have been used to treat asthma, diabetes, leprosy, hepatitis, snake bites, and rheumatoid arthritis. The leaves of Acanthus ebracteatus, noted for their antioxidant properties, are used for making Thai herbal tea in Thailand and Indonesia.\n\n\n== Phytochemistry ==\nPhytochemical reports on family Acanthaceae are glycosides, flavonoids, benzonoids, phenolic compounds, naphthoquinone and triterpenoids.\n\n\n== Overview of systematics ==\nSince the first comprehensive classification of Acanthaceae in 1847 by Nees, there have been a few major revisions presented since for the whole family.\nLindau, in 1895, divided the family into the subfamilies Mendoncioideae, Thunbergioideae, Nelsonioideae, and Acanthoideae. Critically, Mendoncioideae, Thunbergioideae, and Nelsonioideae do not possess retinaculate fruits—and it is this distinction, between classifying Acanthaceae into a family that includes those clades with non-retinaculate fruits and one that excludes them, that still persists to the modern day.\nBremekamp, in 1965, presented a classification of Acanthaceae that differed from that of Lindau, for his Acanthaceae excluded genera that lack retinaculate fruits. He placed Nelsonioideae within Scrophulariaceae, classified Thunbergiaceae and Mendonciaceae as distinct families and divided his Acanthaceae into two groups (Acanthoideae and Ruelloideae) based on the presence or absence of cystoliths, articulate stems, monothecate anthers, and colpate pollen.\nIn Scotland and Vollesen's 2000 study, they accepted 221 genera and detailed five major groups within Acanthaceae s.s. (that is, those possessing retinaculate fruits), which is equivalent to Acanthoideae Link sensu Lindau 1895. Out of those 221 genera, they placed 201 of them into seven infrafamilial taxa of Acanthaceae, leaving only 20 unplaced.\nIn the current understanding of Acanthaceae, Acanthaceae s.s. includes only those clades with retinaculate fruits (that is, Acantheae, Barlerieae, Andrographideae, Whitfieldeae, Ruellieae, and Justiceae), while Acanthaceae s.l. includes those clades as well as Thunbergioideae, Nelsonioideae, and Avicennia.\n\n\n== Dating the Acanthaceae lineage ==\nMuch research, using both molecular data and fossils, has been conducted in recent years regarding the dating and distribution of the Acanthaceae and Lamiales lineage, although there still remains some ambiguity.\nIn a 2004 study on the molecular phylogenetic dating of asterid flowering plants, researchers estimated 106 million years (MY) for the stem lineage of Lamiales, 67 MY for the stem lineage of Acanthaceae, and 54 MY for the crown node of Acanthaceae (that is, the age of extant lineages with the family). These estimates are older than those based on fossils that can confidently be assigned to Lamiales, which are middle Eocene in age, c. 48–37 MY. Palynomorphs that definitively show the existence of Acanthaceae are known from the upper Miocene, with the oldest c. 22 MY.\n\n\n== Genera ==\n\nAs of 2 December 2021, the Germplasm Resources Information Network accepts 217 genera. As of July 2025, Plants of the World Online accepts 208 genera.\n\n\n=== Excluded genera ===\nThomandersia Baill. → Thomandersiaceae\n\n\n== Gallery ==\n\n\n== References ==\n\nSchwarzbach, Andrea E.; McDade, Lucinda A. (2002). \"Phylogenetic relationships of the mangrove family Avicenniaceae based on chloroplast and nuclear ribosomal DNA sequences\". Systematic Botany. 27 (1): 84–98. doi:10.1043/0363-6445-27.1.84 (inactive 11 July 2025). JSTOR 3093897.{{cite journal}}:  CS1 maint: DOI inactive as of July 2025 (link)\n\n\n== External links ==\n\nTree of Life Acanthaceae\nFamily Acanthaceae Flowers in Israel.\nAcanthaceae in BoDD – Botanical Dermatology Database",
    expected: ['acanthus family'],
  },
  {
    name: 'Podostemaceae (family-rank paren gloss)',
    extract: "Podostemaceae (riverweed family), a family in the order Malpighiales, comprise about 50 genera and c. 300 species of more or less thalloid aquatic herbs.\n\n\n== Distribution and habitat ==\nThey are found mostly in tropical and subtropical areas worldwide. Many species are found in a very small geographic area, often even just a single river or waterfall. Because of their small range, many species are seriously threatened, especially from habitat loss (for example, due to dams flooding their habitat).\nRiverweeds adhere to hard surfaces (generally rock) in rapids and waterfalls of rivers. They are submerged when water levels are high, but during the dry season they live a terrestrial existence, flowering at this time. Their root anatomy is specialized for the purpose of clinging to rocks, and in fact, details of the root structure are one of the ways of classifying riverweeds.\n\n\n== Ecology ==\nIn many rivers, Podostemaceae are an important food source for a wide range of animals. For example, the tadpoles of the African goliath frog (world's largest frog) feed only on Dicraeia warmingii, and in South America several serrasalmid fish (Mylesinus, Ossubtus, Tometes and Utiaritichthys) mainly feed on Podostemaceae.\n\n\n== Taxonomy ==\n\nThe Podostemaceae are related to the families Clusiaceae, Hypericaceae (the St. John's wort family, which is sometimes treated as a subfamily of Clusiaceae), and Bonnetiaceae. In the classification system of Dahlgren, Podostemaceae were placed as a single family in the Podostemales order, which was the only order in the superorder Podostemiflorae (also called Podostemanae).\nThe family is divided into three subfamilies, Podostemoideae, Tristichoideae, and Weddellinoideae. Tristichoideae is the most basally diverged, and is sister to the other two subfamilies.\n\n\n=== Genera ===\n52 genera are accepted.\n\n\n==== Moved to other families ====\nHydrostachys from Madagascar. This genus seems to have relatively little in common with any other, and no affinity to the Podostemaceae except being aquatic; moved to its own family in the Cornales.\n\n\n== See also ==\nEugenius Warming, a botanist who studied the family\n\n\n== References ==\n\n\n== Further reading ==\nKato, Masahiro (2003). \"The vague form created by the environment: Podostemaceae\". Biohistory. 40 (Spring). Archived from the original on 16 March 2022.",
    expected: ['riverweed family'],
  },
];

const GBIF_TESTS = [
  {
    name: 'Zinnia elegans: simple single name',
    raw: 'Common Zinnia',
    expected: ['Common Zinnia'],
  },
  {
    name: 'Zinnia elegans: compound "or" name never split into fragments',
    raw: 'Elegant Or Garden Zinnia',
    expected: ['Elegant Or Garden Zinnia'],
  },
  {
    name: 'Zinnia elegans: compound "and" name never split into fragments',
    raw: 'Youth and old age',
    expected: ['Youth and old age'],
  },
  {
    name: 'Zinnia elegans: bracketed source annotation stripped',
    raw: 'Youth-and-age [TAXREF]',
    expected: ['Youth-and-age'],
  },
  {
    name: 'comma-separated bundle splits on commas only',
    raw: 'youth-and-age, youth-and-old-age',
    expected: ['youth-and-age', 'youth-and-old-age'],
  },
  {
    name: 'leading article stripped',
    raw: 'The common zinnia',
    expected: ['common zinnia'],
  },
];

for (const { name, raw, expected } of GBIF_TESTS) {
  test(`parseGbifVernacularName: ${name}`, () => {
    const actual = parseGbifVernacularName(raw);
    assert.deepStrictEqual(
      actual.sort(),
      expected.slice().sort(),
      `Mismatch for "${name}"\n  actual:   ${JSON.stringify(actual)}\n  expected: ${JSON.stringify(expected)}`
    );
  });
}

for (const { name, extract, expected } of TESTS) {
  test(`extractWikipediaCommonNames: ${name}`, () => {
    const actual = extractWikipediaCommonNames(extract);
    assert.deepStrictEqual(
      actual.sort(),
      expected.slice().sort(),
      `Mismatch for "${name}"\n  actual:   ${JSON.stringify(actual)}\n  expected: ${JSON.stringify(expected)}`
    );
  });
}
