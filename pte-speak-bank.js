// pte-speak-bank.js — expanded speaking bank (v62).
// Original practice material written for this project: 48 extra Read Aloud
// passages, 25 extra Describe Image charts and 50 extra Repeat Sentence items.
// Nothing here is copied from a real exam. This file only appends to the banks
// that pte-ra.js / pte-di.js / pte-rs.js already define, so every existing
// screen, timer and evaluator keeps working unchanged. Load it AFTER those
// three files (index.html does).
(function () {
  'use strict';

  // --- Read Aloud: [title, text] -------------------------------------------
  // Exam-style academic/general topics, 60-90 words each, with numbers,
  // commas and contrast words to practise pausing and stress.
  var RA_EXTRA = [
    ['Urban Green Spaces 城市绿地', 'Urban green spaces do far more than decorate a city. Parks and tree-lined streets cool the surrounding air, absorb rainwater that would otherwise flood drains, and give residents a free place to exercise and meet. Studies in several large cities show that people who live within five hundred metres of a park report lower stress and better sleep than those who do not.'],
    ['The Printing Press 印刷机', 'When Johannes Gutenberg developed movable type in the fifteenth century, books stopped being rare luxury objects copied by hand. Within fifty years, presses across Europe had produced more volumes than scribes had managed in the previous thousand years. Cheaper books spread new ideas about science, religion and government, and literacy slowly became a skill for ordinary people rather than a privilege of the church.'],
    ['Sleep and Memory 睡眠与记忆', 'Sleep is not simply a period of rest for the brain. During deep sleep, the hippocampus replays the day\'s experiences and gradually transfers important memories to long-term storage. Experiments show that students who sleep after studying remember roughly thirty percent more than students who stay awake, even when both groups spend the same total time reviewing the material before the test.'],
    ['Ocean Currents 洋流', 'Ocean currents act like a giant conveyor belt, carrying warm water from the tropics towards the poles and cold water back towards the equator. The Gulf Stream, for example, keeps western Europe several degrees warmer than other regions at the same latitude. If these currents weaken, weather patterns, rainfall and fisheries on several continents could change within a single generation.'],
    ['Artificial Intelligence in Hospitals 医院里的AI', 'Hospitals are beginning to use artificial intelligence to read medical scans, predict which patients may deteriorate, and organise busy appointment schedules. Supporters argue that these systems reduce waiting times and catch patterns that tired doctors might miss. Critics, however, warn that an algorithm trained on one population may perform badly on another, so human judgement must remain part of every important decision.'],
    ['The History of Coffee 咖啡史', 'Coffee began its journey in the highlands of Ethiopia, where farmers first noticed that goats became unusually energetic after eating the red berries. By the sixteenth century, coffee houses had spread through the Middle East, and a hundred years later they were the centre of business and debate in London. Today, more than two billion cups are consumed around the world every single day.'],
    ['Renewable Energy Storage 可再生能源储存', 'The biggest weakness of solar and wind power is timing: the sun does not always shine when people switch on their lights. Large batteries now store surplus electricity during the day and release it in the evening peak. As battery prices fall, storing energy for a few hours has become cheaper than building new gas plants in many sunny regions.'],
    ['How Bridges Are Built 桥梁建造', 'Modern suspension bridges can span more than a kilometre because their weight is carried by steel cables anchored deep into rock on both sides. Engineers first build two tall towers, then spin thousands of thin wires into main cables, and finally hang the road deck from vertical suspenders. Every stage must allow for wind, earthquakes and the slow expansion of steel in summer heat.'],
    ['Language Loss 语言消亡', 'A language disappears somewhere in the world roughly every two weeks. When the last speakers of a small language die, unique knowledge about local plants, weather and history often disappears with them. Linguists are therefore recording endangered languages and training young community members to teach them, although reversing the trend requires children to use the language at home every day.'],
    ['The Economics of Tourism 旅游经济', 'Tourism brings income and jobs to many coastal towns, but it also creates seasonal work, rising house prices and pressure on water supplies. In some popular cities, residents now outnumber visitors only in winter, and local shops have been replaced by souvenir stores. Governments are experimenting with visitor taxes and limits on short-term rentals to restore a better balance.'],
    ['Volcano Monitoring 火山监测', 'Scientists monitor active volcanoes with seismometers, gas sensors and satellite images that can detect ground swelling of only a few centimetres. Before an eruption, magma rising towards the surface usually causes small earthquakes and releases more sulphur dioxide. These warning signs allow authorities to evacuate nearby towns, although predicting the exact day of an eruption remains extremely difficult.'],
    ['Child Development 儿童发展', 'Children learn language most rapidly before the age of five, when the brain forms connections at a speed it will never match again. Talking, reading and playing with adults matter far more than expensive toys or educational videos. Research consistently shows that the number of words a child hears each day predicts later success at school better than family income alone.'],
    ['Space Telescopes 太空望远镜', 'Telescopes placed in space avoid the blurring effect of Earth\'s atmosphere, so they can photograph distant galaxies with remarkable sharpness. The latest generation can also detect infrared light, allowing astronomers to study objects too cold or too far away for ordinary instruments. These observations are revealing how the first stars formed, less than four hundred million years after the universe began.'],
    ['Food Waste 食物浪费', 'Roughly one third of all food produced for humans is never eaten. Some is lost during harvest and transport, but in wealthy countries most waste happens in shops and homes, where perfectly good food is thrown away because of confusing date labels. Reducing this waste would cut greenhouse gas emissions more than taking every car in the world off the road.'],
    ['The Human Microbiome 人体微生物组', 'Trillions of bacteria live in and on the human body, especially in the gut, where they help digest food and train the immune system. Scientists now link an unbalanced microbiome to conditions ranging from obesity to depression. Although probiotic products are widely sold, researchers caution that diet, sleep and exercise probably influence these microbes more than any single supplement.'],
    ['Public Libraries 公共图书馆', 'Public libraries have quietly reinvented themselves for the digital age. Alongside books, they now lend tools, host language classes, provide free internet access and offer warm, safe spaces for people who have nowhere else to go. In many towns, the library is the only public building where nobody is expected to buy anything, which makes it a rare kind of community living room.'],
    ['Earthquake Engineering 抗震工程', 'Buildings in earthquake zones are designed to bend rather than break. Steel frames, flexible joints and rubber bearings at the base allow a tower to sway safely when the ground moves. Engineers test these designs on shaking tables that reproduce real earthquakes, because a structure that is too rigid may crack suddenly, while one that moves in a controlled way survives.'],
    ['The Gig Economy 零工经济', 'Digital platforms have created a workforce of drivers, couriers and freelancers who are paid per task rather than receiving a regular salary. This arrangement offers flexibility, especially for students and parents, but it also means no sick leave, no holiday pay and income that can change from week to week. Several governments are now debating whether these workers should be classified as employees.'],
    ['Photosynthesis 光合作用', 'Photosynthesis is the process by which green plants convert sunlight, water and carbon dioxide into sugars and oxygen. Almost all life on Earth depends on it, either directly or by eating organisms that do. The oxygen in our atmosphere accumulated over billions of years because photosynthetic bacteria released it as a waste product long before animals existed to breathe it.'],
    ['Museum Design 博物馆设计', 'Modern museums are designed as journeys rather than warehouses of objects. Architects use light, height and carefully planned routes to guide visitors from one story to the next, while interactive displays invite children to touch, build and experiment. The challenge is balance: a building spectacular enough to attract crowds must not overshadow the quiet objects it was built to protect.'],
    ['Water Scarcity 水资源短缺', 'Although the Earth is covered mostly by water, less than one percent is fresh water that people can easily reach. Growing cities, irrigated farming and a warming climate are putting this small supply under severe pressure. Engineers respond with recycling, desalination and drip irrigation, but experts agree that using water more carefully is cheaper than finding new sources.'],
    ['The Psychology of Habits 习惯心理学', 'Habits form when the brain links a cue, a routine and a reward into an automatic loop. Brushing teeth after breakfast requires almost no willpower because the cue is always the same. People who want to build a new habit succeed more often when they attach it to an existing routine and make the first step so small that it feels effortless.'],
    ['Ancient Trade Routes 古代贸易路线', 'For centuries, silk, spices, glass and ideas travelled between China and Europe along a network of roads later called the Silk Road. Few merchants walked the whole distance; goods changed hands many times, growing more expensive at every stage. Along with luxury products came technologies such as paper and gunpowder, as well as diseases that reshaped entire populations.'],
    ['Electric Vehicles 电动汽车', 'Electric cars convert about eighty percent of battery energy into motion, while petrol engines waste most of their fuel as heat. Their running costs are therefore lower, and they produce no exhaust in crowded streets. The remaining obstacles are charging speed, battery weight and the environmental cost of mining lithium, problems that manufacturers are racing to solve with new chemistries.'],
    ['Coral Reefs 珊瑚礁', 'Coral reefs cover less than one percent of the ocean floor, yet they support roughly a quarter of all marine species. The corals themselves are animals that host colourful algae, which provide food through photosynthesis. When sea temperatures rise too far, corals expel these algae, turn white and may starve, a process known as bleaching that now threatens reefs worldwide.'],
    ['The Art of Negotiation 谈判艺术', 'Successful negotiation rarely means defeating the other side. Experienced negotiators first identify what each party truly needs, which is often different from what they initially demand. By trading items that cost little but matter greatly to the other person, both sides can leave with more than a simple compromise would have given them. Listening, in other words, is a form of power.'],
    ['Genetic Testing 基因检测', 'A simple saliva sample can now reveal hundreds of genetic variants linked to disease risk, ancestry and even how a person responds to certain medicines. Doctors welcome the chance to prevent illness earlier, but they also worry about anxiety, privacy and insurance discrimination. Knowing a risk is not the same as knowing a destiny, because lifestyle and environment still shape most outcomes.'],
    ['Urban Transport 城市交通', 'Cities that invest in frequent buses, safe cycling lanes and reliable trains usually move more people with less pollution than cities built only for cars. The key is not any single project but a network: a station is useful only if people can walk to it safely. When journeys become predictable, even car owners begin to leave their vehicles at home.'],
    ['The Discovery of Penicillin 青霉素的发现', 'In 1928, Alexander Fleming returned from holiday to find that mould had contaminated one of his bacterial cultures, and that the bacteria around the mould had died. Instead of throwing the dish away, he investigated the substance the mould produced. That accident led to penicillin, the first widely used antibiotic, which has since saved hundreds of millions of lives.'],
    ['Remote Work 远程工作', 'Working from home became normal for millions of office employees almost overnight, and many companies have kept the arrangement. Employees save commuting time and report better concentration, while employers can hire from a wider pool. The costs are subtler: new staff find it harder to learn informally, and managers must judge results rather than hours spent at a desk.'],
    ['Glacier Retreat 冰川退缩', 'Mountain glaciers are retreating on every continent, and some have lost half their ice within a century. Their meltwater feeds rivers that irrigate farms and supply cities during dry summers, so shrinkage threatens food production far downstream. Photographs taken from the same spot decades apart show the change more clearly than any graph: white valleys have become bare rock.'],
    ['How Vaccines Work 疫苗原理', 'A vaccine trains the immune system by presenting it with a harmless version of a germ, or a small part of one. The body responds by producing antibodies and memory cells, so that a later real infection is recognised and defeated quickly. Because vaccinated people are less likely to spread disease, high coverage also protects those who cannot be vaccinated themselves.'],
    ['The Film Industry 电影产业', 'Streaming services have transformed how films are financed, distributed and watched. A movie can now reach a global audience on its first day, without cinemas, posters or physical copies. Yet the same abundance makes discovery harder: thousands of titles compete for attention, and recommendation algorithms quietly decide which stories most viewers will ever encounter.'],
    ['Soil Health 土壤健康', 'Healthy soil is alive. A single teaspoon can contain more micro-organisms than there are people on Earth, all breaking down dead material and releasing nutrients for plants. Intensive ploughing and heavy fertiliser use can destroy this structure within a few seasons, while cover crops and reduced tillage rebuild it, storing carbon and holding water at the same time.'],
    ['Architecture and Climate 建筑与气候', 'Traditional buildings often handled climate better than modern glass towers. Thick walls, shaded courtyards and small windows kept desert houses cool without electricity, while steep roofs shed snow in northern villages. Architects are rediscovering these passive techniques and combining them with modern materials, because cooling buildings already consumes a large share of global energy.'],
    ['The Science of Taste 味觉科学', 'Taste begins on the tongue, but flavour is created in the brain, where smell, texture, temperature and even sound are combined. That is why food seems bland when we have a cold, and why the crunch of a crisp chip makes it taste fresher. Chefs exploit these interactions, balancing salt, acid and fat so that no single sensation dominates the dish.'],
    ['Migration and Cities 移民与城市', 'Cities have always grown through migration. New arrivals bring labour, skills, food and languages, and their children often move into professions their parents could not enter. The process is not always smooth: housing shortages and cultural misunderstandings can create tension. Historians note, however, that neighbourhoods once considered foreign frequently become the most valued parts of a city.'],
    ['Robotics in Warehouses 仓库机器人', 'In modern warehouses, fleets of small robots glide beneath shelves, lifting entire racks and carrying them to human workers who pick the items. This reverses the old system, in which people walked kilometres each day searching for products. The result is faster delivery, although it also changes the nature of warehouse jobs towards monitoring machines and solving exceptions.'],
    ['The Moon Landing 登月', 'On 20 July 1969, two astronauts landed on the Moon while a third remained in orbit above them. The landing craft had only seconds of fuel to spare, and its computer sounded alarms during the descent. An estimated six hundred million people watched the broadcast, making it one of the largest shared experiences in human history.'],
    ['Biodiversity Loss 生物多样性丧失', 'Species are disappearing at a rate far above the natural background level, mainly because habitats are cleared for farms, roads and cities. Each loss weakens the web of pollination, pest control and nutrient cycling that human societies quietly depend on. Conservationists argue that protecting land is not a luxury for nature lovers but insurance for food and water security.'],
    ['Learning a Second Language 学第二语言', 'Adults rarely learn a new language as effortlessly as children, but they bring advantages of their own: better memory strategies, literacy and clear motivation. Progress depends less on talent than on regular exposure and willingness to make mistakes in public. Even twenty minutes of daily conversation, sustained for a year, usually produces more fluency than occasional intensive courses.'],
    ['The History of Maps 地图史', 'Early maps were as much art as science, decorated with sea monsters and guesswork coastlines. The invention of accurate clocks finally allowed sailors to calculate longitude, and satellite photography later revealed every shoreline in detail. Today digital maps update in real time, yet they still involve choices: every projection distorts something, and every route suggestion quietly shapes how people move.'],
    ['Nutrition Myths 营养误区', 'Nutrition advice often swings between extremes, declaring one food a miracle and another a poison. In reality, overall dietary patterns matter far more than single ingredients. Diets rich in vegetables, whole grains and minimally processed foods are consistently linked to better health, while expensive supplements rarely reproduce the benefits of the foods they claim to replace.'],
    ['Wind Energy 风能', 'A modern wind turbine can stand taller than a thirty-storey building, with blades longer than a passenger aircraft wing. Offshore farms benefit from stronger, steadier winds and avoid many land disputes, although building and maintaining them at sea is expensive. As technology improves, wind has become one of the cheapest sources of new electricity in many countries.'],
    ['The Psychology of Colour 色彩心理学', 'Colours influence mood and behaviour in subtle ways. Blue environments are associated with calm and concentration, which is why hospitals and offices often use them, while red can raise heart rates and signal urgency or danger. Designers exploit these effects, but responses vary across cultures: white symbolises purity in some societies and mourning in others.'],
    ['Fisheries Management 渔业管理', 'When fish are caught faster than they can reproduce, stocks collapse, sometimes within a decade. Quotas, closed seasons and marine reserves allow populations to recover, but only if rules are enforced across borders, because fish do not respect national boundaries. Successful examples show that well-managed fisheries can produce more food in the long run than unregulated ones.'],
    ['The Internet of Things 物联网', 'Billions of everyday objects, from refrigerators to factory sensors, now connect to the internet and exchange data without human involvement. This network can warn of equipment failures, adjust heating to save energy and track shipments in real time. It also creates new security risks, because a poorly protected device can become an entry point into an entire home or company network.'],
    ['Ancient Egyptian Writing 古埃及文字', 'Egyptian hieroglyphs combined pictures of birds, eyes and waves with symbols representing sounds. For centuries after the script died out, nobody could read it, until the Rosetta Stone provided the same text in hieroglyphs and ancient Greek. Deciphering it opened a window onto three thousand years of history, from royal decrees to ordinary letters about grain and taxes.']
  ];

  // Closing sentences bring every extra passage into the 60-90 word exam band.
  var RA_CLOSERS = [
    'For students, the topic is a useful reminder that small daily choices can have surprisingly large long-term effects.',
    'Researchers therefore argue that understanding the issue matters not only for specialists, but for anyone making everyday decisions.',
    'The example also shows why careful evidence, rather than first impressions, should guide public discussion of complicated questions.',
    'In short, the subject rewards patience: the more closely we examine it, the more connected its parts appear.',
    'That is why teachers return to the topic so often, using it to link science, society and personal responsibility.',
    'Whatever the future holds, the basic lesson remains the same: informed choices usually produce better outcomes than habits.'
  ];
  if (typeof PTE_RA !== 'undefined' && PTE_RA && Array.isArray(PTE_RA.passages)) {
    RA_EXTRA.forEach(function (row, i) {
      var text = row[1] + ' ' + RA_CLOSERS[i % RA_CLOSERS.length];
      PTE_RA.passages.push({
        id: 'ra-x' + (i + 1),
        sourceId: '自制' + (i + 1),
        sourceKind: '自制练习段落',
        title: row[0],
        note: '本项目自写的练习段落，不是考场原文。',
        text: text,
        words: text.split(/\s+/).filter(Boolean).length
      });
    });
    PTE_RA.note = '前 12 段取自 SST 讲座转写，其余为本项目自写的练习段落（标为「自制练习段落」），不是考场原文。';
  }

  // --- Describe Image: 25 extra charts -------------------------------------
  // Same shape as pte-di.js; PTELogic.svgChart() draws them at runtime.
  // Overview / key features / conclusion / model are generated from the data
  // so the numbers in the hints always match the chart.
  function fmt(n) { return Number(n).toLocaleString('en-AU'); }
  function chartFrom(spec) {
    var c = {
      id: spec.id, type: spec.type, title: spec.title, zh: spec.zh,
      unit: spec.unit || '', note: '示例数据，本项目自制；不是考场原图。'
    };
    if (spec.labels) { c.labels = spec.labels; c.values = spec.values; }
    if (spec.cols) { c.cols = spec.cols; c.rows = spec.rows; }
    if (spec.nodes) { c.nodes = spec.nodes; }
    var kindName = { bar: 'bar chart', line: 'line graph', pie: 'pie chart', table: 'table', flow: 'flow chart' }[spec.type];
    var overview = 'The ' + kindName + ' shows ' + spec.about + '.';
    var features = [], conclusion = '', model = '';
    if (spec.labels && spec.type !== 'line') {
      var pairs = spec.labels.map(function (label, i) { return { label: label, value: spec.values[i] }; });
      var sorted = pairs.slice().sort(function (a, b) { return b.value - a.value; });
      var top = sorted[0], second = sorted[1], bottom = sorted[sorted.length - 1];
      var u = spec.unit === '%' ? '%' : ' ' + spec.unit;
      features = [
        top.label + ' is the highest at ' + fmt(top.value) + u + '.',
        second.label + ' comes second with ' + fmt(second.value) + u + '.',
        bottom.label + ' is the lowest at ' + fmt(bottom.value) + u + '.'
      ];
      conclusion = 'Overall, ' + top.label + ' clearly leads, while ' + bottom.label + ' stays well behind the others.';
      model = overview + ' ' + features.join(' ') + ' ' + conclusion;
    } else if (spec.type === 'line') {
      var vals = spec.values, labs = spec.labels;
      var peak = Math.max.apply(null, vals), peakAt = labs[vals.indexOf(peak)];
      var low = Math.min.apply(null, vals), lowAt = labs[vals.indexOf(low)];
      var dir = vals[vals.length - 1] > vals[0] ? 'rises' : 'falls';
      features = [
        'It starts at ' + fmt(vals[0]) + ' in ' + labs[0] + ' and ' + dir + ' to ' + fmt(vals[vals.length - 1]) + ' by ' + labs[labs.length - 1] + '.',
        'The peak is ' + fmt(peak) + ' in ' + peakAt + '.',
        'The lowest point is ' + fmt(low) + ' in ' + lowAt + '.'
      ];
      conclusion = 'Overall, the trend is ' + (dir === 'rises' ? 'upward' : 'downward') + ', with the highest figure in ' + peakAt + '.';
      model = overview + ' ' + features.join(' ') + ' ' + conclusion;
    } else if (spec.type === 'table') {
      features = spec.features;
      conclusion = spec.conclusion;
      model = overview + ' ' + features.join(' ') + ' ' + conclusion;
    } else if (spec.type === 'flow') {
      features = [
        'The process begins with ' + spec.nodes[0].toLowerCase() + '.',
        'It then moves through ' + spec.nodes.slice(1, -1).join(', ').toLowerCase() + '.',
        'The final stage is ' + spec.nodes[spec.nodes.length - 1].toLowerCase() + '.'
      ];
      conclusion = 'Overall, the process has ' + spec.nodes.length + ' stages and moves in a clear order from start to finish.';
      model = overview + ' ' + features.join(' ') + ' ' + conclusion;
    }
    c.structure = { overview: overview, features: features, conclusion: conclusion };
    c.model = model;
    return c;
  }

  var DI_EXTRA = [
    { id: 'di-x-bar-coffee', type: 'bar', title: 'Cups of coffee sold per day in five cafes', zh: '五家咖啡馆每天卖出的咖啡杯数', unit: 'cups', about: 'how many cups of coffee five cafes sell each day', labels: ['Central', 'Station', 'Campus', 'Harbour', 'Suburb'], values: [640, 520, 480, 390, 260] },
    { id: 'di-x-bar-rain', type: 'bar', title: 'Average rainfall in four cities (mm per year)', zh: '四个城市的年均降雨量', unit: 'mm', about: 'average yearly rainfall in four cities', labels: ['City A', 'City B', 'City C', 'City D'], values: [1250, 980, 760, 430] },
    { id: 'di-x-bar-sport', type: 'bar', title: 'Students joining school sports clubs', zh: '参加学校体育社团的学生人数', unit: 'students', about: 'how many students joined each school sports club', labels: ['Football', 'Basketball', 'Swimming', 'Tennis', 'Running'], values: [180, 150, 120, 85, 95] },
    { id: 'di-x-bar-energy', type: 'bar', title: 'Electricity generated by source in 2024 (TWh)', zh: '2024年各来源发电量', unit: 'TWh', about: 'electricity generated from different sources in 2024', labels: ['Coal', 'Gas', 'Solar', 'Wind', 'Hydro'], values: [95, 70, 55, 48, 32] },
    { id: 'di-x-bar-books', type: 'bar', title: 'Books borrowed from the library by category', zh: '图书馆各类别借阅量', unit: 'books', about: 'books borrowed from a library in each category', labels: ['Fiction', 'Children', 'Science', 'History', 'Cooking'], values: [3200, 2600, 1400, 1100, 900] },
    { id: 'di-x-line-temp', type: 'line', title: 'Average temperature by month in a coastal city', zh: '沿海城市逐月平均气温', unit: '°C', about: 'average monthly temperatures in a coastal city', labels: ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Nov'], values: [26, 24, 19, 15, 18, 22] },
    { id: 'di-x-line-sales', type: 'line', title: 'Online sales of a clothing store, 2019 to 2024', zh: '一家服装店2019到2024年线上销售额', unit: 'million dollars', about: 'online sales of a clothing store from 2019 to 2024', labels: ['2019', '2020', '2021', '2022', '2023', '2024'], values: [12, 18, 26, 24, 31, 38] },
    { id: 'di-x-line-visitors', type: 'line', title: 'Tourists visiting a national park each year (thousands)', zh: '国家公园每年游客量（千人）', unit: 'thousand visitors', about: 'yearly tourist numbers at a national park', labels: ['2018', '2019', '2020', '2021', '2022', '2023'], values: [420, 455, 210, 260, 480, 530] },
    { id: 'di-x-line-price', type: 'line', title: 'Price of a train ticket over six years', zh: '六年间火车票价变化', unit: 'dollars', about: 'how a train ticket price changed over six years', labels: ['2019', '2020', '2021', '2022', '2023', '2024'], values: [42, 44, 44, 48, 52, 55] },
    { id: 'di-x-line-gym', type: 'line', title: 'Gym members attending each week, January to June', zh: '健身房1到6月每周到场会员数', unit: 'members', about: 'weekly gym attendance from January to June', labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'], values: [900, 820, 760, 720, 690, 640] },
    { id: 'di-x-pie-time', type: 'pie', title: 'How students spend their free time', zh: '学生空闲时间的分配', unit: '%', about: 'how students spend their free time', labels: ['Social media', 'Sport', 'TV and film', 'Reading', 'Other'], values: [34, 21, 19, 11, 15] },
    { id: 'di-x-pie-transport', type: 'pie', title: 'How commuters travel to work in a city', zh: '城市通勤方式占比', unit: '%', about: 'how commuters in a city travel to work', labels: ['Car', 'Train', 'Bus', 'Walking', 'Cycling'], values: [46, 24, 14, 9, 7] },
    { id: 'di-x-pie-waste', type: 'pie', title: 'What households throw away', zh: '家庭垃圾构成', unit: '%', about: 'the contents of household waste', labels: ['Food', 'Paper', 'Plastic', 'Glass', 'Other'], values: [38, 24, 17, 8, 13] },
    { id: 'di-x-pie-study', type: 'pie', title: 'Where university students study', zh: '大学生学习地点占比', unit: '%', about: 'where university students prefer to study', labels: ['Home', 'Library', 'Cafe', 'Campus rooms'], values: [44, 31, 14, 11] },
    { id: 'di-x-pie-land', type: 'pie', title: 'Land use in a farming region', zh: '某农业地区土地用途', unit: '%', about: 'land use in a farming region', labels: ['Crops', 'Pasture', 'Forest', 'Towns', 'Water'], values: [41, 29, 18, 7, 5] },
    { id: 'di-x-table-exam', type: 'table', title: 'Average exam scores in three subjects, 2022 to 2024', zh: '三门学科2022到2024年平均分', unit: 'points', about: 'average exam scores in three subjects from 2022 to 2024', cols: ['Subject', '2022', '2023', '2024'], rows: [['Maths', '68', '71', '74'], ['English', '72', '73', '73'], ['Science', '65', '69', '70']],
      features: ['Maths rises every year, from 68 to 74, and ends as the highest subject.', 'English is steady, moving only from 72 to 73.', 'Science improves from 65 to 70 but stays below the other two.'],
      conclusion: 'Overall, scores improve in Maths and Science, while English hardly changes.' },
    { id: 'di-x-table-hotel', type: 'table', title: 'Hotel occupancy rate by season (%)', zh: '酒店各季节入住率', unit: '%', about: 'hotel occupancy rates across the seasons in two years', cols: ['Season', '2023', '2024'], rows: [['Summer', '88', '91'], ['Autumn', '72', '75'], ['Winter', '58', '63'], ['Spring', '79', '82']],
      features: ['Summer is the busiest season in both years, reaching 91 percent in 2024.', 'Winter is the quietest, although it rises from 58 to 63 percent.', 'Every season improves slightly in 2024.'],
      conclusion: 'Overall, occupancy follows the seasons and grows a little in every period.' },
    { id: 'di-x-table-course', type: 'table', title: 'Course fees at three colleges (dollars per year)', zh: '三所学院年学费', unit: 'dollars', about: 'yearly course fees at three colleges', cols: ['College', 'Business', 'Design', 'Computing'], rows: [['North', '18,000', '16,500', '19,200'], ['Central', '21,000', '19,800', '22,400'], ['South', '15,600', '14,900', '16,800']],
      features: ['Central College is the most expensive for every course.', 'Computing costs the most at all three colleges.', 'South College is the cheapest option across the board.'],
      conclusion: 'Overall, prices differ more between colleges than between courses.' },
    { id: 'di-x-table-rain-days', type: 'table', title: 'Rainy days per month in two towns', zh: '两个小镇每月下雨天数', unit: 'days', about: 'rainy days per month in two towns', cols: ['Town', 'June', 'July', 'August'], rows: [['Hilltown', '14', '16', '12'], ['Seaside', '9', '11', '10']],
      features: ['Hilltown is wetter than Seaside in every month.', 'July is the wettest month for both towns.', 'The gap is widest in June, at fourteen days against nine.'],
      conclusion: 'Overall, Hilltown receives more rainy days throughout the winter.' },
    { id: 'di-x-flow-recycle', type: 'flow', title: 'How plastic bottles are recycled', zh: '塑料瓶回收流程', about: 'the stages in recycling plastic bottles', nodes: ['Collection', 'Sorting', 'Washing', 'Shredding', 'Melting', 'New products'] },
    { id: 'di-x-flow-admission', type: 'flow', title: 'Applying to a university', zh: '大学申请流程', about: 'the steps in applying to a university', nodes: ['Choose course', 'Submit application', 'Provide documents', 'Interview', 'Receive offer', 'Enrol'] },
    { id: 'di-x-flow-bread', type: 'flow', title: 'How bread is made in a bakery', zh: '面包房做面包的流程', about: 'how bread is made in a bakery', nodes: ['Mix ingredients', 'Knead dough', 'Let it rise', 'Shape loaves', 'Bake', 'Cool and sell'] },
    { id: 'di-x-flow-water', type: 'flow', title: 'How drinking water is treated', zh: '饮用水处理流程', about: 'how drinking water is treated before it reaches homes', nodes: ['River intake', 'Screening', 'Settling', 'Filtration', 'Disinfection', 'Distribution'] },
    { id: 'di-x-bar-languages', type: 'bar', title: 'Students learning five languages at a school', zh: '学校学习五种语言的学生人数', unit: 'students', about: 'how many students learn each of five languages', labels: ['Spanish', 'French', 'Japanese', 'German', 'Italian'], values: [210, 165, 140, 90, 75] },
    { id: 'di-x-line-bike', type: 'line', title: 'Bicycles rented per month from a city scheme', zh: '城市共享单车每月租用量', unit: 'rentals', about: 'monthly bicycle rentals from a city scheme', labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'], values: [3200, 3600, 4400, 5100, 5600, 5900] }
  ];

  if (typeof PTE_DI !== 'undefined' && PTE_DI && Array.isArray(PTE_DI.charts)) {
    DI_EXTRA.forEach(function (spec) { PTE_DI.charts.push(chartFrom(spec)); });
  }

  // --- Repeat Sentence: 50 extra original sentences ------------------------
  var RS_EXTRA = [
    'The assignment must be submitted through the online portal before midnight on Friday.',
    'Students are encouraged to attend the workshop on academic writing next week.',
    'The new library will open to the public at the beginning of next semester.',
    'Please remember to bring your identification card to the examination hall.',
    'The lecture on climate policy has been moved to a larger room.',
    'Our research team published the results in a leading scientific journal.',
    'The university offers scholarships to students with outstanding academic records.',
    'You should back up your files regularly to avoid losing important data.',
    'The committee will announce its decision after reviewing all the applications.',
    'Regular exercise improves both physical health and concentration in class.',
    'The museum will host an exhibition of photographs from the last century.',
    'Passengers are advised to arrive at the airport at least two hours early.',
    'The professor asked us to read the second chapter before the tutorial.',
    'Healthy eating habits can reduce the risk of many chronic diseases.',
    'The company plans to open three new offices in regional cities next year.',
    'Please switch off your mobile phones during the performance.',
    'The results suggest that sleep quality affects memory more than sleep length.',
    'All visitors must register at the front desk before entering the building.',
    'The garden was designed to attract bees and other pollinating insects.',
    'You can borrow up to ten books from the library at one time.',
    'The government has promised to invest more money in public transport.',
    'Learning a musical instrument requires patience and daily practice.',
    'The hotel offers a discount to guests who stay for more than a week.',
    'Scientists are studying how ocean temperatures influence rainfall patterns.',
    'The final examination will cover all topics discussed in the lectures.',
    'Please check the timetable carefully, as some classes have changed rooms.',
    'The city council voted to plant more trees along the main streets.',
    'Effective communication is essential for success in any professional career.',
    'The documentary explores the daily lives of fishermen in coastal villages.',
    'Students who miss the deadline must apply for an extension in writing.',
    'The new software allows teachers to track student progress in real time.',
    'Fresh vegetables from local farms are sold at the market every Saturday.',
    'The bridge was closed for repairs after engineers discovered serious cracks.',
    'You will receive your results by email within two weeks of the test.',
    'The orchestra will perform works by three famous composers this evening.',
    'Plastic waste in the ocean threatens turtles, seabirds and other marine animals.',
    'The course includes a field trip to a national park in the final week.',
    'Applicants should have at least two years of relevant work experience.',
    'The recipe requires two cups of flour and a teaspoon of baking powder.',
    'Our flight was delayed because of heavy fog at the destination airport.',
    'The author will sign copies of her new novel after the talk.',
    'Regular feedback helps employees understand how to improve their performance.',
    'The ancient castle attracts thousands of tourists from around the world.',
    'Please keep your receipt as proof of purchase in case of a refund.',
    'The study found that children who read daily perform better at school.',
    'Volunteers are needed to help organise the charity run next month.',
    'The price of the ticket includes admission to all the galleries.',
    'Engineers are testing a new material that is both light and extremely strong.',
    'The meeting has been rescheduled to Thursday afternoon at three o\'clock.',
    'Clean drinking water remains unavailable to millions of people worldwide.'
  ];

  if (typeof PTE_RS !== 'undefined' && Array.isArray(PTE_RS)) {
    RS_EXTRA.forEach(function (text, i) {
      PTE_RS.push({
        id: 'rs-x' + (i + 1),
        seq: PTE_RS.length + 1,
        sourceNumber: '自制' + (i + 1),
        text: text
      });
    });
  }

  // Exposed for the mock module and for tests.
  window.PTE_SPEAK_BANK = { raExtra: RA_EXTRA.length, diExtra: DI_EXTRA.length, rsExtra: RS_EXTRA.length };
})();
