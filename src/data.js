export const siteConfig = {
  city: 'Bicketty, Tamil Nadu',
  foundedYear: 2021,
  groundName: 'Attukollai Sports Club',
  groundAddress: '9QH2+F6, Bicketty, Tamil Nadu 643202',
  phone: '099403 35529',
  googleRating: '4.67',
  email: '[EMAIL]',
  instagram: '[INSTAGRAM]',
  whatsapp: '[WHATSAPP NUMBER]',
}

export const clubStats = {
  founded: 2021,
  players: null,
  trophies: null,
}

export const players = [
  { name: 'Sanjay', number: '7', position: '[POSITION]', jerseyColor: 'blue', photo: '/images/players/sanjay-new.jpg', stats: null },
  { name: 'Niru', number: '11', position: '[POSITION]', jerseyColor: 'blue', photo: '/images/players/niru-new.jpg', stats: null },
  { name: 'Abi', number: '17', position: '[POSITION]', jerseyColor: 'blue', photo: '/images/players/abi.png', stats: null },
  { name: 'Bhushan', number: '1', position: 'Goalkeeper', jerseyColor: 'red', photo: '/images/players/bhushan.png', stats: null },
  { name: 'Karthi', number: '2', position: 'Goalkeeper', jerseyColor: 'red', photo: '/images/players/karthi.png', stats: null },
  { name: 'Arun', number: '30', position: '[POSITION]', jerseyColor: 'blue', photo: '/images/players/arun.png', stats: null },
]

export const matches = {
  fixtures: [],
  results: [],
  table: [],
}

export const news = []

export const gallery = [
  ...[
    '619514299_18077705372350940_7237867223230913618_n.webp',
    '619904197_18052150172441683_1676466503229862361_n.jpg',
    '623835995_18090040892095922_2795177927683564251_n.jpg',
    '624660558_18141870172464634_6388195059177626105_n.webp',
    '625169835_18191170201347310_852174207739316876_n.webp',
    '625279120_18081563168187022_8298619109771119893_n.webp',
    '651486674_18069051593274353_4597959245675855217_n.jpg',
    '651876650_18094417628085725_6071232861201154412_n.webp',
    '651907174_18087947680939512_856095086391014480_n.jpg',
    '652799348_18130047739532527_5420780432291565843_n.jpg',
    '655031812_18079796153627185_4143131863474538458_n.webp',
    '655237668_18091167284158660_1937032640406495327_n.webp',
    '656274361_18099928435758431_6794095534153947637_n.webp',
    '658349432_18320269330248501_7593071168609790870_n.webp',
    '866315995_18112495553585519_9003314425182367059_n.jpg',
    '866453880_18112495562585519_1785629015084091680_n.jpg',
  ].map((filename, index) => ({
    type: 'photo',
    src: `/images/gallery/${filename}`,
    alt: `ATK FC gallery photo ${String(index + 1).padStart(2, '0')}`,
    caption: `ATK FC · Photo ${String(index + 1).padStart(2, '0')}`,
  })),
  {
    type: 'video',
    src: '/videos/atk-fc-club-video.mp4',
    poster: '/images/gallery/652799348_18130047739532527_5420780432291565843_n.jpg',
    alt: 'ATK FC club video',
    caption: 'ATK FC · Club video',
  },
]
