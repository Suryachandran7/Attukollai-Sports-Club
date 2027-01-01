export const siteConfig = {
  city: 'Bicketty, Tamil Nadu',
  foundedYear: 2021,
  groundName: 'Attukollai Sports Club',
  groundAddress: '9QH2+F6, Bicketty, Tamil Nadu 643202',
  phone: '099403 35529',
  email: '',
  instagram: '',
  whatsapp: '917868927511',
  nextMatch: {
    opponent: '',
    dateTime: '',
    ground: '',
  },
  tournament: {
    dates: '',
    ground: '',
    entryFee: '',
    whatsapp: '',
  },
}

export const clubStats = {
  founded: 2021,
}

export const SHOW_PHOTOS = false

export const players = [
  { name: 'Sanjay', number: '7', position: '', jerseyColor: 'blue', photo: '/images/players/sanjay-new.webp' },
  { name: 'Arun', number: '30', position: '', jerseyColor: 'blue', photo: '/images/players/arun.webp' },
  { name: 'Niru', number: '11', position: '', jerseyColor: 'blue', photo: '/images/players/niru-new.webp' },
  { name: 'Abi', number: '17', position: '', jerseyColor: 'blue', photo: '/images/players/abi.webp' },
  { name: 'Surya', number: '3', position: '', jerseyColor: 'blue', photo: '' },
  { name: 'Karthi', number: '2', position: 'Goalkeeper', jerseyColor: 'red', photo: '/images/players/karthi.webp' },
  { name: 'Bhushan', number: '1', position: 'Goalkeeper', jerseyColor: 'red', photo: '/images/players/bhushan.webp' },
]

export const matches = {
  fixtures: [],
  results: [],
  table: [],
}

export const news = []

export const sponsors = []

export const gallery = [
  ...[
    '619514299_18077705372350940_7237867223230913618_n',
    '619904197_18052150172441683_1676466503229862361_n',
    '623835995_18090040892095922_2795177927683564251_n',
    '624660558_18141870172464634_6388195059177626105_n',
    '625169835_18191170201347310_852174207739316876_n',
    '625279120_18081563168187022_8298619109771119893_n',
    '651486674_18069051593274353_4597959245675855217_n',
    '651876650_18094417628085725_6071232861201154412_n',
    '651907174_18087947680939512_856095086391014480_n',
    '652799348_18130047739532527_5420780432291565843_n',
    '655031812_18079796153627185_4143131863474538458_n',
    '655237668_18091167284158660_1937032640406495327_n',
    '656274361_18099928435758431_6794095534153947637_n',
    '658349432_18320269330248501_7593071168609790870_n',
    '866315995_18112495553585519_9003314425182367059_n',
    '866453880_18112495562585519_1785629015084091680_n',
  ].map((filename, index) => ({
    type: 'photo',
    src: `/images/gallery/${filename}.webp`,
    alt: `ATK FC gallery photo ${String(index + 1).padStart(2, '0')}`,
    caption: `ATK FC · Photo ${String(index + 1).padStart(2, '0')}`,
  })),
  {
    type: 'video',
    src: '/videos/atk-fc-club-video.mp4',
    poster: '/images/gallery/652799348_18130047739532527_5420780432291565843_n.webp',
    alt: 'ATK FC club video',
    caption: 'ATK FC · Club video',
  },
]
