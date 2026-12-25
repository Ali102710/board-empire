export const BOARD = [
  { t:'go', name:'GO' },
  { t:'prop', name:'Salvador', ar:'السلفادور', code:'SV', g:'brown', price:60, house:50, rent:[2,10,30,90,160,250] },
  { t:'chest', name:'Community Chest' },
  { t:'prop', name:'Rio', ar:'ريو', code:'BR', g:'brown', price:60, house:50, rent:[4,20,60,180,320,450] },
  { t:'tax', name:'Income Tax', amount:200 },
  { t:'rail', name:'TLV', ar:'مطار بن غوريون', code:'TLV', price:200 },
  { t:'prop', name:'Tel Aviv', ar:'تل أبيب', code:'IL', g:'lightblue', price:100, house:50, rent:[6,30,90,270,400,550] },
  { t:'chance', name:'Chance' },
  { t:'prop', name:'Haifa', ar:'حيفا', code:'IL', g:'lightblue', price:100, house:50, rent:[6,30,90,270,400,550] },
  { t:'prop', name:'Jerusalem', ar:'القدس', code:'IL', g:'lightblue', price:120, house:50, rent:[8,40,100,300,450,600] },
  { t:'jail', name:'Jail / Just Visiting' },
  { t:'prop', name:'Paris', ar:'باريس', code:'FR', g:'pink', price:140, house:100, rent:[10,50,150,450,625,750] },
  { t:'util', name:'Power Company', ar:'شركة الكهرباء', code:'', price:150 },
  { t:'prop', name:'Toulouse', ar:'تولوز', code:'FR', g:'pink', price:140, house:100, rent:[10,50,150,450,625,750] },
  { t:'prop', name:'Lyon', ar:'ليون', code:'FR', g:'pink', price:160, house:100, rent:[12,60,180,500,700,900] },
  { t:'rail', name:'JFK', ar:'مطار جون كنيدي', code:'JFK', price:200 },
  { t:'prop', name:'Frankfurt', ar:'فرانكفورت', code:'DE', g:'orange', price:180, house:100, rent:[14,70,200,550,750,950] },
  { t:'chest', name:'Community Chest' },
  { t:'prop', name:'Munich', ar:'ميونخ', code:'DE', g:'orange', price:180, house:100, rent:[14,70,200,550,750,950] },
  { t:'prop', name:'Berlin', ar:'برلين', code:'DE', g:'orange', price:200, house:100, rent:[16,80,220,600,800,1000] },
  { t:'parking', name:'Free Parking' },
  { t:'prop', name:'Venice', ar:'البندقية', code:'IT', g:'red', price:220, house:150, rent:[18,90,250,700,875,1050] },
  { t:'chance', name:'Chance' },
  { t:'prop', name:'Milan', ar:'ميلانو', code:'IT', g:'red', price:220, house:150, rent:[18,90,250,700,875,1050] },
  { t:'prop', name:'Rome', ar:'روما', code:'IT', g:'red', price:240, house:150, rent:[20,100,300,750,925,1100] },
  { t:'rail', name:'CDG', ar:'مطار شارل ديغول', code:'CDG', price:200 },
  { t:'prop', name:'Shanghai', ar:'شنغهاي', code:'CN', g:'yellow', price:260, house:150, rent:[22,110,330,800,975,1150] },
  { t:'prop', name:'Beijing', ar:'بكين', code:'CN', g:'yellow', price:260, house:150, rent:[22,110,330,800,975,1150] },
  { t:'util', name:'Water Company', ar:'شركة المياه', code:'', price:150 },
  { t:'prop', name:'Shenzhen', ar:'شنتشن', code:'CN', g:'yellow', price:280, house:150, rent:[24,120,360,850,1025,1200] },
  { t:'gotojail', name:'Go To Jail' },
  { t:'prop', name:'Manchester', ar:'مانشستر', code:'GB', g:'green', price:300, house:200, rent:[26,130,390,900,1100,1275] },
  { t:'prop', name:'Liverpool', ar:'ليفربول', code:'GB', g:'green', price:300, house:200, rent:[26,130,390,900,1100,1275] },
  { t:'chest', name:'Community Chest' },
  { t:'prop', name:'London', ar:'لندن', code:'GB', g:'green', price:320, house:200, rent:[28,150,450,1000,1200,1400] },
  { t:'rail', name:'LHR', ar:'مطار هيثرو', code:'LHR', price:200 },
  { t:'chance', name:'Chance' },
  { t:'prop', name:'San Francisco', ar:'سان فرانسيسكو', code:'US', g:'darkblue', price:350, house:200, rent:[35,175,500,1100,1300,1500] },
  { t:'tax', name:'Luxury Tax', amount:100 },
  { t:'prop', name:'New York', ar:'نيو يورك', code:'US', g:'darkblue', price:400, house:200, rent:[50,200,600,1400,1700,2000] }
];

export const GROUP_COLORS = {
  brown:'#8b5a2b', lightblue:'#a8d8ea', pink:'#d64f9b', orange:'#e8873a',
  red:'#d93a3a', yellow:'#e8c83a', green:'#2fa84f', darkblue:'#2b5fd9'
};

export const CHANCE = [
  { text:'Advance to GO. Collect $200.', act:'go' },
  { text:'Advance to Rome.', act:'move', to:24 },
  { text:'Advance to Paris.', act:'move', to:11 },
  { text:'Bank pays you dividend of $50.', act:'money', amount:50 },
  { text:'Get Out of Jail Free. Keep this card.', act:'jailcard' },
  { text:'Go back 3 spaces.', act:'back', steps:3 },
  { text:'Go to Jail. Do not pass GO.', act:'jail' },
  { text:'Make general repairs: $25 per house, $100 per hotel.', act:'repairs', house:25, hotel:100 },
  { text:'Speeding fine. Pay $15.', act:'money', amount:-15 },
  { text:'Take a trip to CDG Airport.', act:'move', to:5 },
  { text:'You have been elected Chairman. Pay each player $50.', act:'each', amount:-50 },
  { text:'Your building loan matures. Collect $150.', act:'money', amount:150 }
];

export const CHEST = [
  { text:'Advance to GO. Collect $200.', act:'go' },
  { text:'Bank error in your favor. Collect $200.', act:'money', amount:200 },
  { text:"Doctor's fee. Pay $50.", act:'money', amount:-50 },
  { text:'From sale of stock you get $50.', act:'money', amount:50 },
  { text:'Get Out of Jail Free. Keep this card.', act:'jailcard' },
  { text:'Go to Jail. Do not pass GO.', act:'jail' },
  { text:'Holiday fund matures. Receive $100.', act:'money', amount:100 },
  { text:'Income tax refund. Collect $20.', act:'money', amount:20 },
  { text:'It is your birthday. Collect $10 from each player.', act:'each', amount:10 },
  { text:'Life insurance matures. Collect $100.', act:'money', amount:100 },
  { text:'Pay hospital fees of $100.', act:'money', amount:-100 },
  { text:'Receive $25 consultancy fee.', act:'money', amount:25 }
];

export const MAPS = {
  world: {
    id: 'world', label: 'World Cities', theme: 'theme-world',
    cities: [['Salvador','SV'],['Rio','BR'],['Tel Aviv','IL'],['Haifa','IL'],['Jerusalem','IL'],['Paris','FR'],['Toulouse','FR'],['Lyon','FR'],['Frankfurt','DE'],['Munich','DE'],['Berlin','DE'],['Venice','IT'],['Milan','IT'],['Rome','IT'],['Shanghai','CN'],['Beijing','CN'],['Shenzhen','CN'],['Manchester','GB'],['Liverpool','GB'],['London','GB'],['San Francisco','US'],['New York','US']],
    rails: [['TLV','TLV'],['JFK','JFK'],['CDG','CDG'],['LHR','LHR']],
    utils: ['Power Company','Water Company']
  },
  neon: {
    id: 'neon', label: 'Neon Nights', theme: 'theme-neon',
    cities: [['Macau','MO'],['Hanoi','VN'],['Bangkok','TH'],['Jakarta','ID'],['Manila','PH'],['Kuala Lumpur','MY'],['Taipei','TW'],['Seoul','KR'],['Osaka','JP'],['Kyoto','JP'],['Tokyo','JP'],['Mumbai','IN'],['Delhi','IN'],['Bangalore','IN'],['Dubai','AE'],['Doha','QA'],['Riyadh','SA'],['Singapore','SG'],['Hong Kong','HK'],['Shanghai','CN'],['New York','US'],['London','GB']],
    rails: [['HND','HND'],['SIN','SIN'],['HKG','HKG'],['DXB','DXB']],
    utils: ['Neon Grid','Night Water']
  },
  paper: {
    id: 'paper', label: 'Old Town Paper', theme: 'theme-paper',
    cities: [['Porto','PT'],['Seville','ES'],['Valencia','ES'],['Marseille','FR'],['Naples','IT'],['Lyon','FR'],['Geneva','CH'],['Zurich','CH'],['Vienna','AT'],['Prague','CZ'],['Budapest','HU'],['Copenhagen','DK'],['Stockholm','SE'],['Oslo','NO'],['Dublin','IE'],['Edinburgh','GB'],['Glasgow','GB'],['Amsterdam','NL'],['Brussels','BE'],['Berlin','DE'],['Paris','FR'],['Rome','IT']],
    rails: [['GDN','Nord'],['KX','King\'s Cross'],['AMS','Centraal'],['TER','Termini']],
    utils: ['Gas Works','Water Works']
  }
};

export function boardFor(mapId) {
  const m = MAPS[mapId] || MAPS.world;
  let ci = 0, ri = 0, ui2 = 0;
  return BOARD.map((t) => {
    const copy = Object.assign({}, t);
    if (t.t === 'prop' && m.cities[ci]) { copy.name = m.cities[ci][0]; copy.code = m.cities[ci][1]; ci++; }
    if (t.t === 'rail' && m.rails[ri]) { copy.code = m.rails[ri][0]; copy.name = m.rails[ri][1]; ri++; }
    if (t.t === 'util' && m.utils[ui2]) { copy.name = m.utils[ui2]; ui2++; }
    return copy;
  });
}
