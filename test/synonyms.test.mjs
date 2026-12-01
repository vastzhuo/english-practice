import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '..');

// The synonym bank grew in thirteen appended content batches, none of which
// touches the groups that were already there:
//   content/synonym-batch-1 — 25 semantic groups holding 97 headwords
//   content/synonym-batch-2 — 25 semantic groups holding 96 headwords
//   content/synonym-batch-3 — 25 semantic groups holding 100 headwords
//   content/synonym-batch-4 — 25 semantic groups holding 100 headwords
//   content/synonym-batch-5 — 25 semantic groups holding 100 headwords
//   content/synonym-batch-6 — 25 semantic groups holding 100 headwords, all
//     headwords taken from the 雅思听力场景词汇 collections (IELTS listening scenes)
//   content/synonym-batch-7 — 75 semantic groups holding 300 headwords, again
//     all from the 雅思听力场景词汇 collections and each group exactly 4 words
//   content/synonym-batch-8 — 75 semantic groups holding 300 headwords, taken
//     from the remaining 其他 / 课业及活动 / 讲座讲课 scene pools
//   content/synonym-batch-9 — 75 semantic groups holding 300 headwords, the
//     旅游 / 医疗 / 事件安排 scene pools plus library, map and appearance edge words
//   content/synonym-batch-10 — 60 semantic groups holding 240 headwords, the
//     scene-vocabulary close-out: every remaining scene word that can form a
//     defensible group (the rest are slash records or 1-2 word fragments)
//   content/synonym-batch-11 — 75 semantic groups holding 300 headwords from the
//     雅思听力1000词 collection (a different collection from the scene batches)
//   content/synonym-batch-12 — 75 semantic groups holding 300 headwords, mixed
//     from 雅思官方词汇速背 and Simon (Simon's `term = gloss` rows are not headwords)
//   content/synonym-batch-13 — 75 semantic groups holding 300 headwords, the final
//     batch: 其他 / Vocabulary in Use / Simon / 官方速背 / 1000词 pools
// GROUPS_BEFORE is the count of groups that existed before batch 1.
const GROUPS_BEFORE = 439;
const BATCH1 = [
  ['diminish', 'deplete', 'abate', 'curtail'],
  ['halt', 'suspend', 'terminate', 'stifle'],
  ['evoke', 'elicit', 'rouse', 'stir'],
  ['perplex', 'baffle', 'muddle', 'mislead'],
  ['assumption', 'fallacy', 'misconception', 'fantasy'],
  ['contemplate', 'deliberate', 'envision', 'meditate'],
  ['contentment', 'serenity', 'fulfilment', 'gratification'],
  ['equitable', 'disinterested', 'neutral'],
  ['advocate', 'endorse', 'foster', 'propel'],
  ['integrate', 'dismantle', 'diversify', 'stabilise'],
  ['derelict', 'deserted', 'refurbished', 'fortified'],
  ['distinctive', 'stylish', 'glamorous', 'conspicuous'],
  ['taciturn', 'easy-going', 'effusive', 'awkward'],
  ['archaic', 'antique', 'immemorial'],
  ['slight', 'trivial', 'absolute', 'extreme'],
  ['prime', 'imperative', 'integral', 'superior'],
  ['dilemma', 'deadlock', 'adversity', 'conundrum'],
  ['calamity', 'disaster', 'doom', 'fatality'],
  ['fatal', 'adverse', 'hostile', 'alarming'],
  ['lag', 'linger', 'procrastinate'],
  ['cramming', 'procrastination', 'multitasking', 'tutoring'],
  ['culprit', 'misdeed', 'delinquency', 'embezzlement'],
  ['irrefutable', 'unequivocal', 'speculative', 'sceptical'],
  ['criticize', 'reproach', 'condemn', 'accuse'],
  ['paycheck', 'current account', 'direct debit', 'overdraft']
];
const BATCH2 = [
  ['statute', 'decree', 'clause', 'provision'],
  ['tribunal', 'solicitor', 'prosecution', 'verdict'],
  ['sovereign', 'royal', 'imperial'],
  ['criterion', 'norm', 'precedent', 'prototype'],
  ['annotate', 'underline', 'summarise', 'transcribe'],
  ['plagiarism', 'plagiarise', 'cite', 'originality'],
  ['scholarship', 'bursary', 'stipend', 'allowance'],
  ['abode', 'dwelling', 'mansion', 'residential'],
  ['proximity', 'radius', 'outskirt', 'threshold'],
  ['emission', 'smog', 'sewage', 'landfill'],
  ['habitat', 'ecosystem', 'flora', 'vegetation'],
  ['breeze', 'gale', 'drizzle', 'frost'],
  ['bud', 'bloom', 'blossom', 'ripen'],
  ['commute', 'pedestrian', 'overpass', 'jaywalk'],
  ['cruise', 'aviation', 'shipment'],
  ['renowned', 'celebrated', 'notorious', 'reputable'],
  ['studious', 'laborious', 'painstaking'],
  ['fascinate', 'intrigue', 'capture', 'entertain'],
  ['residue', 'remainder', 'debris', 'remnants'],
  ['epidemic', 'infection', 'quarantine', 'prescription'],
  ['inhale', 'exhale', 'respiratory'],
  ['revenue', 'turnover', 'outlay', 'expenditure'],
  ['refund', 'debt', 'mortgage', 'pension'],
  ['basic', 'rough', 'shallow', 'primitive'],
  ['restriction', 'barrier', 'requirement', 'prerequisite']
];
const BATCH3 = [
  ['predator', 'prey', 'scavenger', 'omnivore'],
  ['embryo', 'larva', 'hatchling', 'juvenile'],
  ['snout', 'fang', 'antlers', 'mane'],
  ['exoskeleton', 'endoskeleton', 'hooves', 'talons'],
  ['conifers', 'deciduous', 'evergreen', 'sapling'],
  ['lichen', 'ferns', 'ivy', 'toadstool'],
  ['riverbank', 'reeds', 'weir', 'floodplain'],
  ['hail', 'snowflakes', 'icicles', 'puddles'],
  ['frequent', 'occasionally', 'consecutive', 'alternate'],
  ['deforestation', 'overfishing', 'contaminate', 'unsustainable'],
  ['photosynthesis', 'wavelength', 'pigment', 'quantify'],
  ['nocturnal', 'mammal', 'reptile', 'fungus'],
  ['terrain', 'eruption', 'subsoil', 'iceberg'],
  ['dilute', 'dissolve', 'volatile', 'congeal'],
  ['combustion', 'synthesis', 'alloy', 'corrosive'],
  ['flash', 'glimmer', 'radiation', 'thermal'],
  ['constellation', 'interstellar', 'universe', 'astronaut'],
  ['circumference', 'perimeter', 'decimal', 'geometry'],
  ['infrastructure', 'sanitation', 'dysfunctional', 'straining'],
  ['adolescence', 'adolescent', 'infancy', 'fatherhood'],
  ['egalitarian', 'individualistic', 'altruistic', 'unethical'],
  ['immersive', 'rechargeable', 'programmable', 'controllable'],
  ['anecdote', 'treatise', 'synopsis', 'quotation'],
  ['literally', 'rhetoric', 'irony', 'epitomise'],
  ['corpus', 'phonetic', 'lexical', 'verbal']
];
const BATCH4 = [
  ['colander', 'ladle', 'peeler', 'sieve'],
  ['hammer', 'screwdriver', 'pliers', 'drill'],
  ['guava', 'lychees', 'papaya', 'starfruit'],
  ['hazelnut', 'walnut', 'peanut', 'raisin'],
  ['bark', 'meow', 'quack', 'purr'],
  ['asparagus', 'broccoli', 'cauliflower', 'lettuce'],
  ['fennel', 'garlic', 'parsley', 'thyme'],
  ['physician', 'surgeon', 'dietitian', 'vet'],
  ['pill', 'capsule', 'syrup', 'ointment'],
  ['catalogue', 'index', 'periodical', 'encyclopedia'],
  ['freshman', 'sophomore', 'junior', 'upperclassman'],
  ['curriculum', 'syllabus', 'module', 'tutorial'],
  ['kidney', 'nerve', 'skeleton', 'muscle'],
  ['symptom', 'diagnose', 'prescribe', 'curative'],
  ['republic', 'federation', 'senate', 'bureaucracy'],
  ['judicial', 'arbitral', 'enact', 'implementation'],
  ['asset', 'audit', 'auction', 'logistics'],
  ['advertise', 'censor', 'mainstream', 'newsreel'],
  ['engrave', 'handicraft', 'sketch', 'photography'],
  ['audacious', 'enterprising', 'intrepid', 'shrewd'],
  ['puppy', 'foal', 'cub', 'duckling'],
  ['oak', 'maple', 'fir', 'redwood'],
  ['wheat', 'barley', 'oats', 'millet'],
  ['intern', 'internship', 'probation', 'vocational'],
  ['choir', 'orchestra', 'concert', 'flute']
];
const BATCH5 = [
  ['fry', 'broil', 'simmer', 'poach'],
  ['grate', 'mince', 'mash', 'peel'],
  ['mustard', 'ketchup', 'mayonnaise', 'vinegar'],
  ['basil', 'mint', 'coriander', 'chives'],
  ['cod', 'mackerel', 'salmon', 'trout'],
  ['cheek', 'chin', 'waist', 'thigh'],
  ['grin', 'wink', 'nod', 'shrug'],
  ['sneeze', 'snore', 'sigh', 'yawn'],
  ['measles', 'mumps', 'chickenpox', 'eczema'],
  ['ambulance', 'inhaler', 'plaster', 'tweezers'],
  ['eagle', 'hawk', 'owl', 'vulture'],
  ['ant', 'bee', 'wasp', 'moth'],
  ['buzz', 'hoot', 'croak', 'bleat'],
  ['donkey', 'goose', 'turkey', 'pig'],
  ['cliff', 'glacier', 'geyser', 'oasis'],
  ['bracelet', 'necklace', 'earrings', 'cufflinks'],
  ['wallet', 'purse', 'handbag', 'briefcase'],
  ['lipstick', 'mascara', 'eyeliner', 'eyeshadow'],
  ['jumper', 'blouse', 'tights', 'leggings'],
  ['zip', 'buckle', 'cuff', 'pocket'],
  ['sofa', 'couch', 'chair', 'armchair'],
  ['broom', 'duster', 'dustpan', 'cloth'],
  ['overtake', 'seatbelt', 'headlight', 'wipers'],
  ['stapler', 'scanner', 'projector', 'photocopier'],
  ['clipboard', 'notepad', 'highlighter', 'eraser']
];
const BATCH6 = [
  ['abscess', 'allergy', 'asthma', 'arthritis'],
  ['antibiotic', 'aspirin', 'bandage', 'syringe'],
  ['dizzy', 'drowsy', 'fatigue', 'exhaustion'],
  ['internist', 'oculist', 'optician', 'psychologist'],
  ['cashier', 'teller', 'signature', 'documentation'],
  ['open an account', 'activate a card', 'withdraw money', 'cash the check'],
  ['detour', 'milestone', 'signpost', 'landmark'],
  ['red light', 'green light', 'amber light', 'traffic light'],
  ['no entry', 'no through traffic', 'no turns', 'one way only'],
  ['directly opposite', 'be located behind', 'be in the corner of', 'cross over'],
  ['cloudy', 'rainy', 'heat wave', 'precipitation'],
  ['hiking', 'boating', 'skating', 'surfing'],
  ['bungee jumping', 'rock climbing', 'scuba diving', 'bridge climbing'],
  ['souvenir', 'brochure', 'booklet', 'guidebook'],
  ['caravan site', 'rainforest lodge', 'farming accommodation', 'portable tent'],
  ['gift shop', 'grocery store', 'high-street shop', 'flower shop'],
  ['renew', 'back issue', 'out on loan', 'for reference only'],
  ['fiction', 'bibliography', 'micro-film', 'reference book'],
  ['classmate', 'schoolmate', 'roommate', 'housemate'],
  ['dean', 'principal', 'headmaster', 'headmistress'],
  ['assistant professor', 'associate professor', 'guest professor', 'visiting professor'],
  ['boarder', 'auditor', 'non-resident student', 'off-campus student'],
  ['presentation', 'demonstration', 'group discussion', 'course work'],
  ['appetizer', 'main course', 'dessert', 'refreshment'],
  ['vacancy', 'opening', 'applicant', 'interviewer']
];
// Batch 7: the IELTS listening scene vocabulary again, 75 groups of 4 words.
const BATCH7 = [
  ['package tour', 'four-wheel-drive tour', 'observation tour', 'charity tour'],
  ['bush walk', 'beach walk', 'bridge walk', 'cliff walk'],
  ['outing', 'casual tour', 'special trip', 'explorer\'s trip'],
  ['go camping', 'go fishing', 'bird-watching', 'survival course'],
  ['kangaroo', 'ostrich', 'parrot', 'crocodile'],
  ['reptile animal', 'domestic animal', 'wild animal', 'sea creature'],
  ['reef', 'coral', 'marine life', 'underwater life'],
  ['scenic spot', 'scenic resort', 'place of interest', 'main attraction'],
  ['racing bicycle', 'touring bicycle', 'mountain bicycle', 'ordinary bicycle'],
  ['single trip', 'round trip', 'return trip', 'length of trip'],
  ['rear entrance', 'rear door', 'side door', 'entrance gate'],
  ['sleeping bag', 'hiking boots', 'riding helmet', 'first-aid kit'],
  ['essay', 'research paper', 'project', 'tutorial paper'],
  ['enrolment', 'enrollment', 'registration', 'participation'],
  ['drop out', 'dropout', 'play hooky', 'play truant'],
  ['compulsory course', 'optional course', 'basic course', 'specialized course'],
  ['course requirement', 'course description', 'course arrangement', 'teaching program'],
  ['bachelor\'s degree', 'master\'s degree', 'degrees', 'associate bachelor'],
  ['elementary education', 'secondary education', 'adult education', 'compulsory education'],
  ['institution of higher education', 'comprehensive university', 'university of liberal arts', 'multiversity'],
  ['mid-term exam', 'final exam', 'open-book exam', 'pop quiz'],
  ['make-up examination', 'resit', 'exemption', 'credit hours'],
  ['academic record', 'school report', 'report card', 'transcript'],
  ['cheating', 'fabrication', 'falsification of records', 'double submission of papers'],
  ['grants', 'fellowship', 'subsidy', 'monetary grants'],
  ['board expenses', 'food allowance', 'living expenses', 'incidental expenses'],
  ['handbook', 'prospectus', 'information package', 'welcome package'],
  ['lecture theatre', 'lecture room', 'computer lab', 'art studio'],
  ['student union building', 'campus theatre', 'dance studio', 'squash courts'],
  ['outdoor sports', 'martial arts', 'aerobics', 'club'],
  ['medical centre', 'college clinic', 'counseling centre', 'welfare officer'],
  ['placement test', 'multiple choice questions', 'subjective test', 'objective test'],
  ['campus clinic', 'community clinic', 'community hospital', 'mental hospital'],
  ['practitioner', 'nurse', 'warden', 'health expert'],
  ['check up', 'dental care', 'take one\'s blood pressure', 'take one\'s temperature'],
  ['see a doctor', 'send for a doctor', 'make an appointment', 'give a prescription'],
  ['have a stomachache', 'have a sore throat', 'have a headache', 'have a toothache'],
  ['have a fever', 'high temperature', 'feel chilly', 'feel dizzy'],
  ['have a cough', 'stuffed nose', 'have a stuffed nose', 'phlegm'],
  ['vomit', 'throw up', 'puke', 'nauseate'],
  ['insomnia', 'sleeplessness', 'drowsiness', 'homesickness'],
  ['tablet', 'mixture', 'cold cure', 'febrifuge'],
  ['circulation desk', 'loan desk', 'return area', 'reference section'],
  ['self-taught room', 'typewriter room', 'audio-visual resource centre', 'micro-computer lab'],
  ['current issue', 'current magazines', 'bound periodical', 'local newspaper'],
  ['get the hold of', 'put on a hold for', 'a telephone request', 'inter-library card'],
  ['be due', 'date of expiry', 'loan period', 'two-week extension'],
  ['audio player', 'video player', 'headphone', 'audio lab'],
  ['magnetize', 'demagnetize', 'magnetically coded', 'identification card'],
  ['plump', 'stout', 'stocky', 'overweight'],
  ['well-built', 'broad-shouldered', 'slim and tall', 'tallish'],
  ['medium-built', 'medium weight', 'average weight', 'below average'],
  ['short hair', 'long hair', 'thick hair', 'brown hair'],
  ['wavy', 'curly', 'dyed', 'bald'],
  ['ponytail', 'pigtail', 'with plaits', 'swept back'],
  ['beard', 'moustache', 'unshaven', 'clean-shaven'],
  ['with a scar', 'a beauty-spot', 'with dimple', 'with spots'],
  ['round', 'high cheekbones', 'double chin', 'forehead'],
  ['big nose', 'long nose', 'straight nose', 'turned-up nose'],
  ['bushy eyebrows', 'thin eyebrows', 'double eyelids', 'long eyelashes'],
  ['a fork on the road', 'a t-road', 'clover-leaf junction', 'road junction'],
  ['single line', 'double white lines', 'dual carriage-way', 'carriage-way'],
  ['zebra stripes', 'traffic line marker', 'lane auxiliary', 'two-way traffic'],
  ['traffic post', 'police box', 'traffic police', 'pantomime'],
  ['guide post', 'speed limit', 'restricted stop', 'restricted waiting'],
  ['caution pedestrian crossing', 'caution animals', 'road works', 'careless pedestrian'],
  ['joint account', 'separate account', 'saving account', 'cash account'],
  ['cash card', 'debit card', 'atm card', 'charge card'],
  ['platinum card', 'classic card', 'value card', 'supplementary card'],
  ['affinity card', 'co-branded card', 'corporate card', 'student card'],
  ['annual fee', 'annual interest rate', 'interest free', 'no-interest loan'],
  ['meeting room', 'seminar room', 'dining hall', 'ball room'],
  ['representative', 'delegate', 'session chairman', 'organizer'],
  ['opening speech', 'closing speech', 'agenda', 'session'],
  ['canyon', 'cavern', 'channel', 'crest']
];
// Batch 8: the remaining 其他 / 课业及活动 / 讲座讲课 scene pools, 75 groups of 4.
const BATCH8 = [
  ['horse', 'mare', 'pony', 'thoroughbred'],
  ['ox', 'buffalo', 'bull', 'cow'],
  ['antelope', 'gazelle', 'deer', 'reindeer'],
  ['giraffe', 'elephant', 'rhinoceros', 'hippopotamus'],
  ['cat', 'puma', 'leopard', 'wildcat'],
  ['otter', 'fox', 'squirrel', 'ferret'],
  ['dormouse', 'beaver', 'marmot', 'chinchilla'],
  ['monkey', 'chimpanzee', 'gorilla', 'orangutan'],
  ['anteater', 'koala', 'bat', 'walrus'],
  ['amphibian', 'aquatic', 'invertebrate', 'vertebrate'],
  ['cold-blooded animal', 'warm-blooded animal', 'spineless', 'mollusk'],
  ['carnivore', 'herbivore', 'carnivorous', 'herbivorous'],
  ['omnivorous', 'predatory', 'primate', 'beast'],
  ['animal adaptation', 'animal cognition', 'rear', 'cross breed'],
  ['evergreen plant', 'marsh plant', 'aquatic plant', 'tundra plant'],
  ['conservatory', 'plantation', 'aquaculture', 'commercially grow'],
  ['broadleaf', 'fern', 'chlorophyll', 'botanical'],
  ['root', 'sucker', 'spring up', 'parent plant'],
  ['specimen', 'antibody', 'carbohydrate', 'one-celled'],
  ['latitude', 'longitude', 'hemisphere', 'horizon'],
  ['plain', 'basin', 'sea floor', 'riverbed'],
  ['lava', 'crater', 'crust', 'mantle'],
  ['maritime', 'nautical', 'terrestrial', 'glacial'],
  ['evaporate', 'vapor', 'water wave', 'dust'],
  ['meteorology', 'arctic', 'tropical condition', 'shady'],
  ['vacant position', 'full-time job', 'part-time job', 'bonus'],
  ['interview', 'respondent', 'interviewee', 'interpretation'],
  ['research assistant', 'consultant', 'coordinator', 'student officer'],
  ['dorm-mate', 'team mate', 'floor senior', 'floor coordinator'],
  ['dorm president', 'student accommodation', 'storeroom', 'school square'],
  ['administrating office', 'language centre', 'academic conference hall', 'data centre'],
  ['tennis courts', 'entertainment centre', 'student bank', 'paper shop'],
  ['stationery', 'coloured pens', 'cardboard', 'clip'],
  ['black coffee', 'white coffee', 'coffee pot', 'caffeine'],
  ['dairy', 'liquor', 'alcoholic', 'convenience food'],
  ['doughnut', 'toast', 'pastry', 'bakery'],
  ['salad', 'sea food', 'speciality', 'cuisine'],
  ['bitter', 'spicy', 'canned', 'malnourished'],
  ['recipe', 'calorie', 'aromatizer', 'flavor'],
  ['input in education', 'financial allocation', 'tax revenue', 'service trade'],
  ['efficiency in school management', 'optimize the teaching staff', 'basic framework', 'practice regional planning'],
  ['incoming labor force', 'exhaustion of human resources', 'communal participation', 'professional ethics'],
  ['literacy class', 'inculcate', 'project hope', 'demonstration pilot project'],
  ['key university', 'polytechnic university', 'agricultural university', 'medical university'],
  ['engineering institute', 'agricultural college', 'colleges of art', 'teachers\' college'],
  ['institute of traditional chinese medicine', 'conservatory of music', 'academy of fine arts', 'physical culture institute'],
  ['state college', 'junior college', 'residential college', 'community college'],
  ['branch school', 'key school', 'parking metre', 'parking regulations'],
  ['research project', 'heavy load', 'big assignment', 'word limit'],
  ['submit', 'turn in', 'hand in date', 'due'],
  ['a required course', 'an elective course', 'extra-curricular activity', 'instruction after class'],
  ['pre-school education', 'pre-elementary education', 'primary education', 'tertiary education'],
  ['universal education', 'free education', 'general education', 'public education'],
  ['higher education', 'private education', 'continuing education', 'in-service training course'],
  ['junior high school', 'senior high school', 'secondary school', 'attached middle school'],
  ['day school', 'day nursery', 'preschool', 'kindergarten'],
  ['elementary school', 'grade school', 'grammar school', 'school-ager'],
  ['public school', 'private school', 'boarding school', 'technical school'],
  ['night school', 'adult school', 'vocational school', 'spare-time school'],
  ['correspondence school', 'night school for adults', 'part-work and part-study school', 'self-taught examination'],
  ['class for advanced studies', 'short-term training course', 'open class', 'school timetable'],
  ['the credit system', 'the trimester system', 'a double ba degree system', 'term'],
  ['period of schooling', 'record of formal schooling', 'school record', 'graduation appraisal'],
  ['graduation field work', 'graduation ceremony', 'graduation certificate', 'alma mater'],
  ['teaching and administrative staff', 'dean of studies', 'chairperson', 'vice-chairman'],
  ['full-time teacher', 'part-time teacher', 'teaching group', 'guest speaker'],
  ['underclassman', 'graduate student', 'graduating student', 'this year\'s graduate'],
  ['president of student union', 'vice-president of student union', 'student union officer', 'student union'],
  ['fellow student', 'peer adviser', 'attendant', 'candidate'],
  ['take notes', 'pose a question', 'class discussion', 'speak before class'],
  ['outside reading', 'individual guidance', 'meet lecturer', 'ask for extention'],
  ['review the draft', 'write up', 'rough picture', 'flow chart'],
  ['choose your topic', 'tutorial topics', 'a brief account', 'a brief rundown'],
  ['botany', 'zoology', 'sociology', 'linguistics'],
  ['engineering', 'accounting', 'banking', 'biochemistry']
];
// Batch 9: 旅游 / 医疗 / 事件安排 scene pools plus library, map and appearance edge words.
const BATCH9 = [
  ['make a reservation', 'book', 'book the ticket', 'enlist'],
  ['full refund', 'partially refund', 'with full refund', 'optional extra'],
  ['eat out', 'dine out', 'bite out', 'go out for brunch'],
  ['school bus', 'large coach', 'subway station', 'glass-bottomed boat'],
  ['single-rail', 'single-track', 'bus system map', 'cycling route'],
  ['mountain climbing', 'mountain walk', 'high street walk', 'hill tour'],
  ['spectacular view', 'admire the sunset', 'view the reef', 'soak up the sun'],
  ['wild-life zoo', 'reptile park', 'rare-animal area', 'crocodile cruise'],
  ['falcon', 'wolf', 'insect', 'jellyfish'],
  ['share room', 'share kitchen', 'stay through', 'accommodation directory'],
  ['local guide', 'entertainment officer', 'recreation officer', 'agent'],
  ['hand-out', 'give-out', 'brief account', 'give a brief account of'],
  ['weekday', 'workday', 'morning to midnoon', 'only afternoon'],
  ['morning discount', 'higher rate', 'dependent on distance', 'underused facilities'],
  ['education centre', 'administration building', 'teaching building', 'office building'],
  ['wing building', 'annex', 'reception area', 'service desk'],
  ['population', 'main industry', 'metal industry', 'raw material'],
  ['relic', 'historical places', 'sculpture', 'the sydney tower'],
  ['resort town', 'retreat', 'central area', 'on the bend of the river'],
  ['white sand', 'opal', 'local craftsman', 'mineral'],
  ['full-licensed restaurant', 'coastal restaurant', 'fish and chips', 'sushi'],
  ['pastime', 'walking club', 'play chess', 'sleep outdoors'],
  ['readmitted', 'admittance', 'sign one\'s name', 'sign in advance'],
  ['flight number', 'driving license', 'passport photo', 'confirmation letter'],
  ['union card', 'non-open time', 'bulletin board', 'newsletter'],
  ['free parking lot', 'wheel chair', 'cross road', 'marked with signs'],
  ['boots and socks', 'glove', 'tape measure', 'slippery'],
  ['tropical forest', 'forest area', 'in the wood', 'fast flowing water'],
  ['stinger', 'sting', 'alarm system', 'buzzer'],
  ['balanced diet', 'right food', 'sensible eating', 'regular intake'],
  ['eat moderate portions', 'eat in moderation', 'regular daily intake', 'calory'],
  ['nutrient', 'multi-vitamin', 'vitamin', 'mineral supplement'],
  ['pork', 'lamb', 'beef', 'ostrich meat'],
  ['white meat', 'red meat', 'lean meat', 'fat meat'],
  ['milk product', 'butter', 'milk powder', 'milk shake'],
  ['milk bar', 'yogurt', 'care package', 'vegetarian food'],
  ['in-patient department', 'ward', 'intensive care', 'hold a surgery'],
  ['health system', 'consulting hours', 'relax therapy', 'case history'],
  ['stethoscope', 'preventive injection', 'gauze', 'pad'],
  ['eyedrop', 'twist', 'cramp', 'sprained'],
  ['back trouble', 'bad back', 'liver trouble', 'stiff neck'],
  ['internal clock', 'be allergic to', 'allergic to dust', 'chronic disease'],
  ['pneumonia', 'hay fever', 'yellow fever', 'diarrhea'],
  ['extract a tooth', 'have an operation', 'feel one\'s pulse', 'blood pressure'],
  ['medical card', 'good condition', 'unhealthy lifestyle', 'sweating medicine'],
  ['premises', 'choice of place', 'arrangements', 'environmental conservation'],
  ['a speech by a representative', 'student leader', 'suggested amount', 'bring snacks'],
  ['sponsor', 'mentor', 'chancellor', 'faculty head'],
  ['expert', 'scholar', 'course convener', 'counsellor'],
  ['lentil curry', 'roast', 'greasy', 'fried rice'],
  ['short-lived energy', 'nourishing food', 'well-done', 'half-done'],
  ['lemonade', 'seven-up', 'non-alcoholic', 'soft drink'],
  ['brewed coffee', 'instant coffee', 'blue mountain coffee', 'coffee maker'],
  ['cold water', 'purified water', 'tea break', 'reception desk'],
  ['tomato', 'cucumber', 'potato', 'pumpkin'],
  ['vegetable', 'bean', 'broad bean', 'french bean'],
  ['beet', 'pimiento', 'marrow', 'melon'],
  ['cabbage', 'chive', 'onion', 'leek'],
  ['radish', 'turnip', 'celery', 'kohlrabi'],
  ['cress', 'watercress', 'pea', 'cos lettuce'],
  ['fat-soluble vitamin', 'water-soluble vitamin', 'fat-soluble vitamine', 'water-soluble vitamine'],
  ['pizza', 'barbeque', 'candy bar', 'desert'],
  ['touchscreen information service', 'word processor', 'copier', 'cd-rom'],
  ['specialist library', 'librarian', 'library service', 'inter-library service'],
  ['pay fines', 'extra fee', 'registration fee', 'post or courier'],
  ['prescribed textbooks', 'supplementary reading material', 'special interest', 'narrow down'],
  ['title index', 'publication date', 'publication', 'street map'],
  ['go back', 'turn left', 'turn right', 'stair'],
  ['wing', 'twin building', 'step', 'wheelchair access'],
  ['private car park', 'public car only', 'parking on-street', 'parking off-street'],
  ['formal dress', 'suit and tie', 'casual dress', 'sports wear'],
  ['t-shirt', 'pullover', 'sweater', 'down jacket'],
  ['slippers', 'sneakers', 'gym shoes', 'jogging shoes'],
  ['stockings', 'accessory', 'brooch', 'pearl'],
  ['loose clothes', 'tight clothes', 'neat', 'untidy']
];
// Batch 10: the scene-vocabulary close-out, 60 groups of 4 (240 headwords).
const BATCH10 = [
  ['receptionist', 'personnel manager', 'potential customer', 'training session'],
  ['fill in the form', 'fill out the form', 'leave it blank', 'in capital letter'],
  ['television channel', 'comedy shows', 'news bulletins board', 'sound system'],
  ['good quality stuff', 'specific advice', 'mailing list', 'on average'],
  ['mustang', 'mule', 'goat', 'bison'],
  ['hog', 'gilt', 'piglet', 'poultry'],
  ['zebra', 'bear', 'dog', 'rabbit'],
  ['baboon', 'chipmunk', 'hare', 'plankton'],
  ['coelenterate', 'form-changing animal', 'reproductive system', 'respiratory system'],
  ['pepper', 'chilli', 'horseradish', 'laurel'],
  ['artichoke', 'jerusalem artichoke', 'cardoon', 'salsify'],
  ['caper', 'chervil', 'sorrel', 'dandelion'],
  ['chick-pea', 'lentil', 'parsnip', 'rhubarb'],
  ['gherkin', 'kale', 'truffle', 'brussels sprout'],
  ['give off gas', 'reproduce', 'grow hillside', 'grow uphill'],
  ['architect', 'ambience', 'blast', 'cluster'],
  ['letter of recommendation', 'english proficiency', 'office hour', 'orientation talk'],
  ['school', 'graduate school', 'school of arts and sciences', 'land-grant college'],
  ['bird course', 'rate the peers', 'giveout', 'faculty'],
  ['statistically valid', 'quantitative', 'significant difference', 'theoretical'],
  ['health issue', 'study matters', 'dietary problem', 'legal problem'],
  ['sports facilities', 'leisure centre', 'fitness room', 'hi-tech fitness centre'],
  ['refectory', 'convenient shop', 'ticket shop', 'main square'],
  ['pre-service education', 'job-specific training', 'rural cooperative', 'international labor organization'],
  ['key disciplinary areas or priority fields of study', 'patriotic personage', 'national invention prize', 'centre for post-doctoral studies'],
  ['incorporate', 'mobilize', 'confer', 'label'],
  ['duration of presentation', 'technical subject', 'information source', 'content of courses'],
  ['read conclusion', 'small-scale study', 'special features', 'limited value'],
  ['beginners\' class', 'intermediate level', 'a grant-aided student', 'pupil'],
  ['traffic regulation', 'artery traffic', 'cyclists only', 'mark car stop'],
  ['narrow road', 'rough road', 'winding road', 'safety island'],
  ['automatic traffic signal light', 'loading off-street', 'be on the corner of a street and b street', 'signposted by green arrows'],
  ['sheffield', 'glasgow', 'wales', 'belfast'],
  ['ireland', 'dublin', 'new zealand', 'wellington'],
  ['brisbane', 'new south wales', 'south australia', 'victoria'],
  ['western australia', 'british columbia', 'alberta', 'edmonton'],
  ['ontario', 'the united states of america', 'washington', 'new york'],
  ['boston', 'atlanta', 'seattle', 'chicago'],
  ['oceanography', 'medical science', 'the fundamentals', 'multi-disciplinary'],
  ['tape', 'electric', 'hand drill', 'nail'],
  ['can', 'scored opening', 'tab', 'seal'],
  ['facility', 'social facilities', 'satellite tv receiver', 'ice-skating facilities'],
  ['direct mail', 'passport-sized photo', 'residential number', 'normal loan period'],
  ['fundamental', 'elementary', 'preliminary', 'vantage'],
  ['squash', 'badminton', 'indoor sports', 'leisure activities'],
  ['resident student', 'local student', 'exchange student', 'overseas student'],
  ['international student', 'student in state', 'student out of state', 'assistantship'],
  ['hitch-hike', 'bag-packer', 'river boating', 'cook service'],
  ['feed animals', 'watch the swans', 'lecturer', 'clipping'],
  ['standard class', 'morning and afternoon', 'open every day except monday', 'not use at the same time'],
  ['single-speed bicycle', 'size of wheels', 'green arrows', 'sunny'],
  ['common sense', 'the abundance of', 'student newspaper', 'commence the tour'],
  ['parted on the right side', 'weather-beaten face', 'red cheeks', 'twinkling eyes'],
  ['blond', 'a big smile', 'a jolly man', 'in one\'s late teens'],
  ['wash-and-wear fabric', 'leisurewear', 'costume', 'garment'],
  ['contact lenses', 'ivory', 'thin lips', 'full lips'],
  ['student banking', 'campus banking service', 'issuing bank', 'automatic teller machine'],
  ['financial', 'individual circumstances', 'financial circumstances', 'healthcare'],
  ['monthly statement', 'balance transfer', 'cash advance', 'reward program'],
  ['local food', 'kangaroo meat', 'carrot', 'junk food']
];

// Batch 11: 雅思听力1000 words, 75 groups of 4 (300 headwords).
const BATCH11 = [
  ['acquisition', 'basis', 'rationale', 'perspective'],
  ['argue', 'compete', 'compromise', 'confuse'],
  ['attentive', 'rigorous', 'pliable', 'excusable'],
  ['cultivation', 'modification', 'addition', 'allocation'],
  ['deception', 'fraud', 'scandal', 'pretension'],
  ['doctorate', 'exam', 'fluency', 'refresher'],
  ['download', 'embed', 'transmit', 'sharpen'],
  ['epic', 'ideal', 'intrinsic', 'inspiring'],
  ['eradicate', 'erode', 'undermine', 'devastate'],
  ['footer', 'header', 'typo', 'sample'],
  ['forgo', 'revert', 'reorient', 'succeed'],
  ['frustrate', 'horrify', 'threaten', 'spoil'],
  ['grip', 'impulse', 'intelligence', 'opportunity'],
  ['marsh', 'plateau', 'outcrop', 'sandstone'],
  ['naturalistic', 'rectangular', 'dimensional', 'parallel'],
  ['nourish', 'pollinate', 'fertilize', 'graze'],
  ['recommendation', 'response', 'guidance', 'assistance'],
  ['sphere', 'topography', 'pattern', 'case'],
  ['blame', 'incur', 'counteract', 'enforce'],
  ['burglar', 'exile', 'illegal', 'intentional'],
  ['cabinet', 'congress', 'councilor', 'corporate'],
  ['consensus', 'loyalty', 'morality', 'faith'],
  ['conventional', 'exotic', 'far-reaching', 'regional'],
  ['creep', 'gallop', 'onward', 'scatter'],
  ['depression', 'disruption', 'dormancy', 'isolated'],
  ['electrical', 'static', 'stuffy', 'stainless'],
  ['gear', 'device', 'material', 'stock'],
  ['mass', 'medium', 'miniature', 'margin'],
  ['abundance', 'possession', 'disposal', 'claim'],
  ['awesome', 'marvelous', 'pricey', 'nominal'],
  ['deprive', 'enclose', 'surround', 'confine'],
  ['exhaust', 'interrupt', 'intensify', 'jumble'],
  ['extendable', 'portable', 'refundable', 'traceable'],
  ['haul', 'stack', 'snap', 'crack'],
  ['pellet', 'saucer', 'bubble', 'plate'],
  ['postcode', 'whereabouts', 'situated', 'signage'],
  ['aborigine', 'retailer', 'spectator', 'administrator'],
  ['acclaim', 'sensation', 'screening', 'symphony'],
  ['decorate', 'depict', 'ornament', 'historic'],
  ['destination', 'distance', 'diversion', 'stretch'],
  ['lodging', 'reservation', 'reunion', 'service'],
  ['monolith', 'spire', 'sanctuary', 'tropical'],
  ['sledge', 'bent', 'migratory', 'gamble'],
  ['trap', 'activity', 'flexibility', 'eye-opener'],
  ['capable', 'consistency', 'discretion', 'precision'],
  ['capacity', 'responsibility', 'privilege', 'ambition'],
  ['correspondence', 'duplicate', 'reconfigure', 'template'],
  ['employ', 'enhance', 'promote', 'exert'],
  ['manual', 'hand', 'detail', 'record'],
  ['remind', 'vouch', 'entitle', 'pledge'],
  ['vacant', 'suspicious', 'promising', 'miserable'],
  ['undertake', 'cope', 'oversee', 'manipulate'],
  ['aggravation', 'spasm', 'irritation', 'therapy'],
  ['beneficial', 'soluble', 'cellular', 'optical'],
  ['surgery', 'remedy', 'medical', 'psychiatric'],
  ['equip', 'incapacitate', 'mishandle', 'penetrate'],
  ['maturity', 'vitality', 'energetic', 'stamina'],
  ['moderation', 'reliance', 'conditioner', 'implication'],
  ['delicate', 'exclusive', 'decent', 'generally'],
  ['exaggerate', 'underlying', 'identifiable', 'ignorance'],
  ['majority', 'maximum', 'plus', 'twofold'],
  ['farewell', 'tribute', 'profitable', 'impossible'],
  ['department', 'division', 'divisional', 'trimester'],
  ['cater', 'enquire', 'introduce', 'fill'],
  ['prepare', 'specialize', 'orientate', 'familiarize'],
  ['conversation', 'pardon', 'expectancy', 'reassurance'],
  ['beforehand', 'meantime', 'otherwise', 'provided'],
  ['bump', 'bypass', 'lower', 'underneath'],
  ['cosmic', 'comparative', 'certainly', 'whatever'],
  ['enable', 'utilize', 'instrumental', 'priority'],
  ['admission', 'selection', 'subscription', 'association'],
  ['contact', 'cooperative', 'interactive', 'cultural'],
  ['curvy', 'frantically', 'distraction', 'expire'],
  ['departmental', 'exploit', 'union', 'charity'],
  ['dinosaur', 'serpent', 'mite', 'infest']
];

// Batch 12: 雅思官方词汇速背 + Simon, 75 groups of 4 (300 headwords).
const BATCH12 = [
  ['domain', 'realm', 'array', 'plethora'],
  ['feat', 'triumph', 'accomplishment', 'prominence'],
  ['outdo', 'surpass', 'overwhelm', 'accelerate'],
  ['amass', 'procure', 'replenish', 'revive'],
  ['ancestor', 'antecedent', 'posterity', 'offspring'],
  ['inherent', 'innate', 'inbuilt', 'habitual'],
  ['fame', 'genius', 'immortal', 'vigorous'],
  ['agony', 'sorrow', 'grieve', 'rage'],
  ['indignant', 'irritate', 'panic', 'loath'],
  ['lethal', 'mortality', 'perish', 'slaughter'],
  ['famine', 'dearth', 'barren', 'pest'],
  ['virus', 'bacterial', 'germ', 'parasitic'],
  ['inflammation', 'paralysis', 'bruise', 'scar'],
  ['psychiatrist', 'cardiology', 'pharmaceutical', 'pregnancy'],
  ['pesticide', 'fertiliser', 'topsoil', 'estuary'],
  ['hydropower', 'ecotourism', 'naturalist', 'botanist'],
  ['urbanization', 'socioeconomic', 'absenteeism', 'housework'],
  ['utopia', 'modernity', 'vernacular', 'multiculturalism'],
  ['revoke', 'resign', 'truce', 'riot'],
  ['hijack', 'homicide', 'loot', 'corrupt'],
  ['revenge', 'punitive', 'malice', 'malignant'],
  ['odds', 'incidence', 'life expectancy', 'variation'],
  ['sheer', 'gross', 'abnormal', 'drastic'],
  ['elastic', 'tensile', 'compact', 'compression'],
  ['flavour', 'yummy', 'tasty', 'steak'],
  ['cumbersome', 'startling', 'unexpected', 'prohibitive'],
  ['ascribe', 'arise', 'pose', 'devise'],
  ['obsession', 'introspection', 'subconscious', 'subliminal'],
  ['significance', 'ascertain', 'discern', 'conform'],
  ['compliment', 'assure', 'enlighten', 'nominate'],
  ['amused', 'judicious', 'recreational', 'stringent'],
  ['accountability', 'commitment', 'equity', 'urgency'],
  ['explicit', 'compelling', 'dramatic', 'holistic'],
  ['optimum', 'defect', 'disgusting', 'evil'],
  ['scan', 'laser', 'telescope', 'resonance'],
  ['ultrasonic', 'echolocation', 'vacuum', 'orbital'],
  ['atom', 'hydrogen', 'monoxide', 'gaseous'],
  ['moisture', 'chill', 'capricious', 'horizontal'],
  ['strait', 'geology', 'jungle', 'scrub'],
  ['seedling', 'perennial', 'hatch', 'incubator'],
  ['excrete', 'digest', 'blink', 'reflex'],
  ['inhalation', 'fume', 'foam', 'smelt'],
  ['centigrade', 'martian', 'orbiter', 'spaceflight'],
  ['harmonious', 'instrument', 'theatrical', 'improvise'],
  ['rendition', 'scenario', 'scene', 'acrobatic'],
  ['puppet', 'pagoda', 'stairway', 'tile'],
  ['telecommunication', 'audiovisual', 'audible', 'hearing'],
  ['scent', 'utterance', 'metaphor', 'notation'],
  ['extrovert', 'charismatic', 'ingenuity', 'intellectual'],
  ['benevolence', 'humanitarian', 'sympathetic', 'afflict'],
  ['oddly', 'weird', 'eccentric', 'seclusion'],
  ['troop', 'asymmetry', 'semi-circle', 'cube'],
  ['curve', 'pictorial', 'configuration', 'improbable'],
  ['sew', 'textile', 'sleeve', 'banquet'],
  ['alcohol', 'yolk', 'cookbook', 'spices'],
  ['finite', 'finitude', 'legacy', 'memento'],
  ['initiate', 'inaugurate', 'embark', 'descend'],
  ['balk', 'situate', 'engage', 'infant'],
  ['constituent', 'ingredient', 'eventuality', 'intimidate'],
  ['vantage point', 'tourist attraction', 'travel agent', 'campsite'],
  ['arrivals', 'return ticket', 'expiry date', 'mealtime'],
  ['ethnic', 'integration', 'dominant', 'enrich'],
  ['vandalism', 'antisocial behaviour', 'materialism', 'spirituality'],
  ['disconnection', 'peer pressure', 'stage in life', 'chores'],
  ['unemployment', 'population growth', 'variability', 'sustain life'],
  ['scattering', 'oceanographic', 'tagging', 'exertion'],
  ['suction cup', 'data logger', 'experimenter', 'qualitative'],
  ['sedentary', 'metabolism', 'sleep deprivation', 'impairment'],
  ['smoking ban', 'passive smoking', 'antioxidant', 'resilience'],
  ['handedness', 'left-handed', 'imitation', 'inadvertently'],
  ['postgraduate', 'literature review', 'lecture', 'blended learning'],
  ['time management', 'rehearse', 'study abroad', 'homesick'],
  ['campus tour', 'open day', 'probing question', 'concisely'],
  ['language acquisition', 'pedagogical', 'pedagogy', 'philology'],
  ['cover letter', 'elevator pitch', 'job satisfaction', 'recruiter']
];

// Batch 13: 其他 + Vocabulary in Use + Simon + 官方速背 + 1000词, 75 groups of 4 (300 headwords).
const BATCH13 = [
  ['lease', 'bond', 'landlord', 'real estate agent'],
  ['flatmate', 'move house', 'utility bill', 'internet plan'],
  ['public transport', 'top up', 'tap on', 'tap off'],
  ['traffic jam', 'footpath', 'parking fine', 'driver\'s licence'],
  ['bin night', 'recycling', 'weather forecast', 'heatwave'],
  ['barbecue', 'sunscreen', 'public holiday', 'long weekend'],
  ['gym membership', 'library card', 'community centre', 'takeaway'],
  ['night shift', 'roster', 'swap shifts', 'clock in'],
  ['clock out', 'penalty rates', 'payslip', 'handover'],
  ['break room', 'meal break', 'annual leave', 'sick leave'],
  ['call in sick', 'cover a shift', 'casual worker', 'full-time'],
  ['safety gear', 'hi-vis vest', 'incident report', 'deadline'],
  ['workload', 'running late', 'on time', 'in charge'],
  ['team leader', 'stock take', 'restock', 'loading dock'],
  ['forklift', 'sleep schedule', 'jet-lagged', 'fair go'],
  ['invoice', 'receipt', 'cash flow', 'supplier'],
  ['wholesale', 'retail price', 'brand', 'competitor'],
  ['in stock', 'out of stock', 'upsell', 'word of mouth'],
  ['speaking', 'hold on', 'put you through', 'call back'],
  ['leave a message', 'voicemail', 'missed call', 'the line is busy'],
  ['confront', 'confused', 'confusing', 'controlled'],
  ['disappoint', 'disappointing', 'disappointment', 'dissatisfaction'],
  ['embarrass', 'embarrassed', 'embarrassing', 'embarrassment'],
  ['excite', 'excitement', 'exciting', 'enthusiasm'],
  ['enjoyable', 'enjoyment', 'entertaining', 'entertainer'],
  ['disapprove', 'disapproval', 'disapproving', 'disagreement'],
  ['favor', 'faithful', 'faithfully', 'devoted'],
  ['fashion', 'fashionable', 'elegant', 'cute'],
  ['elect', 'election', 'executive', 'federal'],
  ['educate', 'educational', 'schooling', 'truancy'],
  ['float', 'flow', 'flood', 'fly'],
  ['fold', 'folding', 'fasten', 'fixed'],
  ['cracked', 'crash', 'crushed', 'punctured'],
  ['considerably', 'constantly', 'currently', 'directly'],
  ['entirely', 'equally', 'essentially', 'effectively'],
  ['forever', 'formerly', 'elsewhere', 'ever'],
  ['contrasting', 'difference', 'equivalent', 'exception'],
  ['construction', 'cottage', 'fence', 'covering'],
  ['court', 'crown', 'crowd', 'football'],
  ['contest', 'fight', 'criminal', 'enemy'],
  ['cough', 'disease', 'disability', 'faint'],
  ['corner', 'counter', 'drawer', 'elbow'],
  ['dish', 'envelope', 'flour', 'flesh'],
  ['dad', 'father', 'fellow', 'folk'],
  ['dialogue', 'expression', 'dictionary', 'critic'],
  ['discovery', 'emerge', 'encounter', 'exhibit'],
  ['existence', 'end', 'ending', 'exit'],
  ['desire', 'desperate', 'dying', 'disturbing'],
  ['freedom', 'freely', 'fairly', 'even'],
  ['emphasize', 'determine', 'deserve', 'dare'],
  ['detailed', 'diagram', 'drawing', 'figure'],
  ['urban sprawl', 'stealth marketing', 'commercialism', 'boardroom'],
  ['counterproductive', 'unproductive', 'underperforming', 'wastage'],
  ['billionaire', 'multimillionaire', 'overdrawn', 'financial responsibility'],
  ['biometrics', 'fingerprint', 'identifier', 'smart fridge'],
  ['anthropologist', 'archaeologist', 'explorer', 'cave paintings'],
  ['gatehouse', 'masonry', 'scaffolding', 'fortification'],
  ['phonograph', 'celluloid', 'cartography', 'prehistory'],
  ['customisation', 'prototyping', 'additive manufacturing', 'retractable'],
  ['megacity', 'farmland', 'resort', 'sightseeing'],
  ['rink', 'racecourse', 'championship', 'sponsorship'],
  ['cholera', 'glucose', 'acupuncture', 'burnout'],
  ['stranded', 'rift', 'opponent', 'frown'],
  ['discourse', 'narrative', 'alphabetical', 'encode'],
  ['relief', 'rescue', 'refuge', 'reclaim'],
  ['tendency', 'optional', 'advisable', 'worthwhile'],
  ['arvo', 'fortnight', 'brekkie', 'cuppa'],
  ['g\'day', 'no worries', 'heaps', 'too easy'],
  ['servo', 'bottle-o', 'thongs', 'ute'],
  ['sunnies', 'maccas', 'woolies', 'mozzie'],
  ['fair dinkum', 'bloke', 'sheila', 'aussie'],
  ['barbie', 'snag', 'esky', 'dunny'],
  ['devo', 'stoked', 'knackered', 'crook'],
  ['chuck a sickie', 'she\'ll be right', 'how ya going', 'smoko'],
  ['tradie', 'rego', 'uni', 'avo']
];

const BATCHES = [BATCH1, BATCH2, BATCH3, BATCH4, BATCH5, BATCH6, BATCH7, BATCH8, BATCH9, BATCH10, BATCH11, BATCH12, BATCH13];
const BATCH1_WORDS = BATCH1.flat();
const BATCH2_WORDS = BATCH2.flat();
const BATCH3_WORDS = BATCH3.flat();
const BATCH4_WORDS = BATCH4.flat();
const BATCH5_WORDS = BATCH5.flat();
const BATCH6_WORDS = BATCH6.flat();
const BATCH7_WORDS = BATCH7.flat();
const BATCH8_WORDS = BATCH8.flat();
const BATCH9_WORDS = BATCH9.flat();
const BATCH10_WORDS = BATCH10.flat();
const BATCH11_WORDS = BATCH11.flat();
const BATCH12_WORDS = BATCH12.flat();
const BATCH13_WORDS = BATCH13.flat();
const BATCH_WORDS = [BATCH1_WORDS, BATCH2_WORDS, BATCH3_WORDS, BATCH4_WORDS, BATCH5_WORDS, BATCH6_WORDS, BATCH7_WORDS, BATCH8_WORDS, BATCH9_WORDS, BATCH10_WORDS, BATCH11_WORDS, BATCH12_WORDS, BATCH13_WORDS];
const BATCH_SETS = BATCH_WORDS.map(words => new Set(words));

function load() {
  const context = { console };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'words.js'), 'utf8') + '\nglobalThis.WORDS = WORDS;\n', context);
  vm.runInContext(fs.readFileSync(path.join(root, 'synonyms.js'), 'utf8'), context);
  return { WORDS: context.WORDS, SYNONYMS: context.SYNONYMS };
}

const { WORDS, SYNONYMS } = load();

// The bank is compared lowercased, the same way synonyms.js keys its index.
const bank = new Set(WORDS.map(word => String(word.w).trim().toLowerCase()));

// A group belongs to a batch when all of its items are that batch's headwords.
const batchGroups = BATCH_SETS.map(set => SYNONYMS.groups.filter(group => group.items.every(item => set.has(String(item.w).toLowerCase()))));
const [batch1Groups, batch2Groups, batch3Groups, batch4Groups, batch5Groups, batch6Groups, batch7Groups, batch8Groups, batch9Groups, batch10Groups, batch11Groups, batch12Groups, batch13Groups] = batchGroups;
const allBatchGroups = batchGroups.flat();

// A sentence counts as using its headword when the headword appears as a whole
// word, optionally with one regular inflection: -s, -es, -ed, -d or -ing.
// Multi-word and hyphenated headwords must appear exactly as written.
function containsHeadword(sentence, headword) {
  const escaped = String(headword).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp('(^|[^a-z])' + escaped + '(?:s|es|ed|d|ing)?([^a-z]|$)');
  return pattern.test(String(sentence).toLowerCase());
}

function checkComposition(groups, expected, label) {
  const actual = JSON.parse(JSON.stringify(groups.map(group => group.items.map(item => String(item.w).toLowerCase()))));
  assert.deepEqual(actual, expected, label + ' group composition/order does not match the definition');
}

test('the thirteen batches add exactly 660 groups and 2633 headwords on top of the earlier ones', () => {
  assert.equal(SYNONYMS.groups.length, GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length + BATCH4.length + BATCH5.length + BATCH6.length + BATCH7.length + BATCH8.length + BATCH9.length + BATCH10.length + BATCH11.length + BATCH12.length + BATCH13.length);
  assert.equal(batch1Groups.length, BATCH1.length);
  assert.equal(batch2Groups.length, BATCH2.length);
  assert.equal(batch3Groups.length, BATCH3.length);
  assert.equal(batch4Groups.length, BATCH4.length);
  assert.equal(batch5Groups.length, BATCH5.length);
  assert.equal(batch6Groups.length, BATCH6.length);
  assert.equal(batch7Groups.length, BATCH7.length);
  assert.equal(batch8Groups.length, BATCH8.length);
  assert.equal(batch9Groups.length, BATCH9.length);
  assert.equal(batch10Groups.length, BATCH10.length);
  assert.equal(batch11Groups.length, BATCH11.length);
  assert.equal(batch12Groups.length, BATCH12.length);
  assert.equal(batch13Groups.length, BATCH13.length);
  assert.equal(BATCH1_WORDS.length, 97);
  assert.equal(BATCH2_WORDS.length, 96);
  assert.equal(BATCH3_WORDS.length, 100);
  assert.equal(BATCH4_WORDS.length, 100);
  assert.equal(BATCH5_WORDS.length, 100);
  assert.equal(BATCH6_WORDS.length, 100);
  assert.equal(BATCH7_WORDS.length, 300);
  assert.equal(BATCH8_WORDS.length, 300);
  assert.equal(BATCH9_WORDS.length, 300);
  assert.equal(BATCH10_WORDS.length, 240);
  assert.equal(BATCH11_WORDS.length, 300);
  assert.equal(BATCH12_WORDS.length, 300);
  assert.equal(BATCH13_WORDS.length, 300);
  BATCH_WORDS.forEach((words, i) => {
    assert.equal(new Set(words).size, words.length, 'batch ' + (i + 1) + ' repeats a headword');
  });
  // the six batches share no headword
  const seen = new Set();
  for (const words of BATCH_WORDS) {
    for (const word of words) {
      assert.equal(seen.has(word), false, word + ' appears in two batches');
      seen.add(word);
    }
  }
  assert.equal(seen.size, 2633);
  const itemCount = SYNONYMS.groups.reduce((sum, group) => sum + group.items.length, 0);
  assert.equal(itemCount, 1080 + 97 + 96 + 100 + 100 + 100 + 100 + 300 + 300 + 300 + 240 + 300 + 300 + 300);
  assert.equal(batch1Groups.reduce((sum, group) => sum + group.items.length, 0), 97);
  assert.equal(batch2Groups.reduce((sum, group) => sum + group.items.length, 0), 96);
  assert.equal(batch3Groups.reduce((sum, group) => sum + group.items.length, 0), 100);
  assert.equal(batch4Groups.reduce((sum, group) => sum + group.items.length, 0), 100);
  assert.equal(batch5Groups.reduce((sum, group) => sum + group.items.length, 0), 100);
  assert.equal(batch6Groups.reduce((sum, group) => sum + group.items.length, 0), 100);
  assert.equal(batch7Groups.reduce((sum, group) => sum + group.items.length, 0), 300);
  assert.equal(batch8Groups.reduce((sum, group) => sum + group.items.length, 0), 300);
  assert.equal(batch9Groups.reduce((sum, group) => sum + group.items.length, 0), 300);
  assert.equal(batch10Groups.reduce((sum, group) => sum + group.items.length, 0), 240);
  assert.equal(batch11Groups.reduce((sum, group) => sum + group.items.length, 0), 300);
  assert.equal(batch12Groups.reduce((sum, group) => sum + group.items.length, 0), 300);
  assert.equal(batch13Groups.reduce((sum, group) => sum + group.items.length, 0), 300);
  // the array only grows at the end; earlier groups are untouched
  assert.equal(SYNONYMS.groups[0].items[0].w, 'glance');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE - 1].items[0].w, 'crossing');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length - 1].items[0].w, 'paycheck');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length].items[0].w, 'statute');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length - 1].items[0].w, 'restriction');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length].items[0].w, 'predator');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length - 1].items[0].w, 'corpus');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length].items[0].w, 'colander');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length + BATCH4.length].items[0].w, 'fry');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length + BATCH4.length + BATCH5.length].items[0].w, 'abscess');
  // Batch boundary anchors. Always assert the FIRST word of the group
  // (items[0]), never the last item — batch 8 briefly broke because this
  // anchor was written with the group's final word.
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length + BATCH4.length + BATCH5.length + BATCH6.length - 1].items[0].w, 'vacancy');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length + BATCH4.length + BATCH5.length + BATCH6.length].items[0].w, 'package tour');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length + BATCH4.length + BATCH5.length + BATCH6.length + BATCH7.length - 1].items[0].w, 'canyon');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length + BATCH4.length + BATCH5.length + BATCH6.length + BATCH7.length].items[0].w, 'horse');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length + BATCH4.length + BATCH5.length + BATCH6.length + BATCH7.length + BATCH8.length - 1].items[0].w, 'engineering');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length + BATCH4.length + BATCH5.length + BATCH6.length + BATCH7.length + BATCH8.length].items[0].w, 'make a reservation');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length + BATCH4.length + BATCH5.length + BATCH6.length + BATCH7.length + BATCH8.length + BATCH9.length - 1].items[0].w, 'loose clothes');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length + BATCH4.length + BATCH5.length + BATCH6.length + BATCH7.length + BATCH8.length + BATCH9.length].items[0].w, 'receptionist');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length + BATCH4.length + BATCH5.length + BATCH6.length + BATCH7.length + BATCH8.length + BATCH9.length + BATCH10.length - 1].items[0].w, 'local food');
  assert.equal(SYNONYMS.groups[GROUPS_BEFORE + BATCH1.length + BATCH2.length + BATCH3.length + BATCH4.length + BATCH5.length + BATCH6.length + BATCH7.length + BATCH8.length + BATCH9.length + BATCH10.length].items[0].w, 'acquisition');
  assert.equal(SYNONYMS.groups[SYNONYMS.groups.length - BATCH12.length - BATCH13.length].items[0].w, 'domain');
  assert.equal(SYNONYMS.groups[SYNONYMS.groups.length - BATCH13.length].items[0].w, 'lease');
  assert.equal(SYNONYMS.groups[SYNONYMS.groups.length - 1].items[0].w, 'tradie');
});

test('every batch group is a real comparison with its own one-line rule', () => {
  for (const group of allBatchGroups) {
    assert.ok(group.items.length >= 3, group.items.map(item => item.w).join(','));
    assert.ok(group.items.length <= 6, group.items.map(item => item.w).join(','));
    assert.ok(typeof group.line === 'string' && group.line.trim().length >= 10, group.line);
    assert.ok(/[\u3400-\u9fff]/.test(group.line), group.line);
  }
  // batches 1 and 3 keep their tighter 3-4 word shape; batches 4 and 5 are four words each
  for (const group of [...batch1Groups, ...batch3Groups]) {
    assert.ok(group.items.length >= 3 && group.items.length <= 4, group.items.map(item => item.w).join(','));
  }
  for (const group of batch4Groups) {
    assert.equal(group.items.length, 4, group.items.map(item => item.w).join(','));
  }
  for (const group of batch5Groups) {
    assert.equal(group.items.length, 4, group.items.map(item => item.w).join(','));
  }
  // batch 6 is the scene-vocabulary batch: 3-4 words per group, never more than 4
  for (const group of batch6Groups) {
    assert.ok(group.items.length >= 3 && group.items.length <= 4, group.items.map(item => item.w).join(','));
    assert.ok(group.items.length <= 4, 'batch 6 must never hold more than four words');
    assert.equal(group.items.length, 4, group.items.map(item => item.w).join(','));
  }
  // batch 7 keeps the same scene-vocabulary shape, and is four words throughout
  for (const group of batch7Groups) {
    assert.ok(group.items.length >= 3 && group.items.length <= 4, group.items.map(item => item.w).join(','));
    assert.ok(group.items.length <= 4, 'batch 7 must never hold more than four words');
    assert.equal(group.items.length, 4, group.items.map(item => item.w).join(','));
  }
  // batch 8 is the same 4-word shape on the remaining scene pools
  for (const group of batch8Groups) {
    assert.ok(group.items.length >= 3 && group.items.length <= 4, group.items.map(item => item.w).join(','));
    assert.ok(group.items.length <= 4, 'batch 8 must never hold more than four words');
    assert.equal(group.items.length, 4, group.items.map(item => item.w).join(','));
  }
  // batch 9 keeps that shape on the travel / medical / administration pools
  for (const group of batch9Groups) {
    assert.ok(group.items.length >= 3 && group.items.length <= 4, group.items.map(item => item.w).join(','));
    assert.ok(group.items.length <= 4, 'batch 9 must never hold more than four words');
    assert.equal(group.items.length, 4, group.items.map(item => item.w).join(','));
  }
  // batch 10 is the scene-vocabulary close-out, same 4-word shape
  for (const group of batch10Groups) {
    assert.ok(group.items.length >= 3 && group.items.length <= 4, group.items.map(item => item.w).join(','));
    assert.ok(group.items.length <= 4, 'batch 10 must never hold more than four words');
    assert.equal(group.items.length, 4, group.items.map(item => item.w).join(','));
  }
  // batch 11 moves to the 雅思听力1000词 collection, same 4-word shape
  for (const group of batch11Groups) {
    assert.ok(group.items.length >= 3 && group.items.length <= 4, group.items.map(item => item.w).join(','));
    assert.ok(group.items.length <= 4, 'batch 11 must never hold more than four words');
    assert.equal(group.items.length, 4, group.items.map(item => item.w).join(','));
  }
  // group composition must match the batch definition, order included
  checkComposition(batch1Groups, BATCH1, 'batch 1');
  checkComposition(batch2Groups, BATCH2, 'batch 2');
  checkComposition(batch3Groups, BATCH3, 'batch 3');
  checkComposition(batch4Groups, BATCH4, 'batch 4');
  checkComposition(batch5Groups, BATCH5, 'batch 5');
  checkComposition(batch6Groups, BATCH6, 'batch 6');
  checkComposition(batch7Groups, BATCH7, 'batch 7');
  checkComposition(batch8Groups, BATCH8, 'batch 8');
  checkComposition(batch9Groups, BATCH9, 'batch 9');
  checkComposition(batch10Groups, BATCH10, 'batch 10');
  checkComposition(batch11Groups, BATCH11, 'batch 11');
  checkComposition(batch12Groups, BATCH12, 'batch 12');
  checkComposition(batch13Groups, BATCH13, 'batch 13');
});

test('every batch item carries all seven fields, non-empty and in the right script', () => {
  for (const group of allBatchGroups) {
    for (const item of group.items) {
      for (const field of ['w', 'zh', 'scene', 'tone', 'col', 'en', 'cn']) {
        assert.equal(typeof item[field], 'string', field + ' on ' + item.w);
        assert.ok(item[field].trim().length > 0, field + ' is empty on ' + item.w);
      }
      assert.equal(item.w, item.w.trim().toLowerCase());
      assert.ok(/[\u3400-\u9fff]/.test(item.zh), item.w);
      assert.ok(/[\u3400-\u9fff]/.test(item.scene), item.w);
      assert.ok(/[\u3400-\u9fff]/.test(item.cn), item.w);
      assert.ok(/[\u3400-\u9fff]/.test(item.tone), item.w);
      assert.equal(/[\u3400-\u9fff]/.test(item.en), false, item.w);
      assert.equal(/[\u3400-\u9fff]/.test(item.col), false, item.w);
    }
  }
});

test('every batch headword exists in words.js and resolves through lookup()', () => {
  for (let i = 0; i < BATCH_WORDS.length; i++) {
    const [words, set] = [BATCH_WORDS[i], BATCH_SETS[i]];
    for (const word of words) {
      assert.equal(bank.has(word), true, word + ' is missing from words.js');
      const hit = SYNONYMS.lookup(word);
      assert.ok(hit, 'lookup() missed ' + word);
      assert.equal(hit.solo, undefined, word + ' must belong to a comparison group');
      assert.equal(set.has(hit.items[0].w.toLowerCase()), true, word + ' resolved to another group');
      // lookup is case- and whitespace-insensitive
      assert.equal(SYNONYMS.lookup('  ' + word.toUpperCase() + ' '), hit);
    }
  }
});

test('no headword is duplicated anywhere in groups or solos', () => {
  const seen = new Set();
  for (const group of SYNONYMS.groups) {
    for (const item of group.items) {
      const key = String(item.w).trim().toLowerCase();
      assert.equal(seen.has(key), false, 'duplicate headword: ' + key);
      seen.add(key);
    }
  }
  for (const item of SYNONYMS.solos) {
    const key = String(item.w).trim().toLowerCase();
    assert.equal(seen.has(key), false, 'duplicate headword: ' + key);
    seen.add(key);
  }
  assert.equal(seen.size, 1080 + 97 + 96 + 100 + 100 + 100 + 100 + 300 + 300 + 300 + 240 + 300 + 300 + 300 + SYNONYMS.solos.length);
});

test('every example sentence actually uses its headword', () => {
  for (const group of allBatchGroups) {
    for (const item of group.items) {
      assert.ok(containsHeadword(item.en, item.w), item.w + ': ' + item.en);
    }
  }
  // the rule itself: inflections pass, a different word does not
  assert.equal(containsHeadword('The label misleads shoppers.', 'mislead'), true);
  assert.equal(containsHeadword('She criticised the plan.', 'criticize'), false);
  assert.equal(containsHeadword('I pay by direct debit.', 'direct debit'), true);
  assert.equal(containsHeadword('I pay by a direct debit card.', 'direct debit'), true);
  assert.equal(containsHeadword('An easygoing neighbour.', 'easy-going'), false);
  // same rule against batch-2 shapes
  assert.equal(containsHeadword('She transcribed the interview.', 'transcribe'), true);
  assert.equal(containsHeadword('They live on the outskirts.', 'outskirt'), true);
  assert.equal(containsHeadword('The cut became infected.', 'infection'), false);
  // batch-3 shapes: plural headwords, -ise verb, stem plus one inflection
  assert.equal(containsHeadword('The ponies\' hooves clattered on the road.', 'hooves'), true);
  assert.equal(containsHeadword('Ferns grow in the damp shade.', 'ferns'), true);
  assert.equal(containsHeadword('The village epitomises rural life.', 'epitomise'), true);
  assert.equal(containsHeadword('Sugar dissolves faster in hot water.', 'dissolve'), true);
  assert.equal(containsHeadword('The fat congealed as the pan cooled.', 'congeal'), true);
  assert.equal(containsHeadword('He walked occasionally in summer.', 'occasionally'), true);
  // batch-4 shapes: plural-only tools and fruit, compound and uninflected headwords
  assert.equal(containsHeadword('Pliers are useful for bending wire.', 'pliers'), true);
  assert.equal(containsHeadword('Lychees grow in the warm south.', 'lychees'), true);
  assert.equal(containsHeadword('Oats need plenty of rain.', 'oats'), true);
  assert.equal(containsHeadword('The orchestra tuned up.', 'orchestra'), true);
  assert.equal(containsHeadword('A redwood can grow very tall.', 'redwood'), true);
  assert.equal(containsHeadword('The dogs bark all night.', 'bark'), true);
  // batch-5 shapes: plural accessories and a compound-free negative case
  assert.equal(containsHeadword('She wore small gold earrings.', 'earrings'), true);
  assert.equal(containsHeadword('The wipers cleared the screen.', 'wipers'), true);
  assert.equal(containsHeadword('One headlight was broken.', 'headlights'), false);
  assert.equal(containsHeadword('She graduated from university.', 'vet'), false);
  // batch-6 shapes: scene phrases, a hyphenated headword, and verbs that inflect
  assert.equal(containsHeadword('He wants to open an account this week.', 'open an account'), true);
  assert.equal(containsHeadword('The heat wave lasted almost a week.', 'heat wave'), true);
  assert.equal(containsHeadword('That street is one way only.', 'one way only'), true);
  assert.equal(containsHeadword('The old newspapers are kept on micro-film.', 'micro-film'), true);
  assert.equal(containsHeadword('We spent the afternoon boating on the lake.', 'boating'), true);
  assert.equal(containsHeadword('The books on that shelf are for reference only.', 'for reference only'), true);
  assert.equal(containsHeadword('The sign says do not enter.', 'no entry'), false);
  // batch-7 shapes: apostrophes inside a headword, hyphenated compounds, and a
  // phrase whose verb part must not be inflected
  assert.equal(containsHeadword('She set off on an explorer\'s trip up the valley.', 'explorer\'s trip'), true);
  assert.equal(containsHeadword('He is studying for a bachelor\'s degree.', 'bachelor\'s degree'), true);
  assert.equal(containsHeadword('The nurse took one\'s blood pressure at the desk.', 'take one\'s blood pressure'), false);
  assert.equal(containsHeadword('They will take one\'s blood pressure before the jab.', 'take one\'s blood pressure'), true);
  assert.equal(containsHeadword('Slow down at the a t-road ahead.', 'a t-road'), true);
  assert.equal(containsHeadword('A clover-leaf junction joins the two motorways.', 'clover-leaf junction'), true);
  assert.equal(containsHeadword('The bank offers a no-interest loan to students.', 'no-interest loan'), true);
  assert.equal(containsHeadword('Patients who have a fever stay in bed.', 'have a fever'), true);
  assert.equal(containsHeadword('She has a fever tonight.', 'have a fever'), false);
});
